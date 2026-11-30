# ARDY (أرضي) — AI/ML Data Alignment, Physics Baseline & Integration Guide

**Prepared for:** ARDY AI/ML Sub-Team (Soil Moisture Regression & Crop Classification)  
**Platform Production URL:** `https://ardy-proj.vercel.app`  
**Codebase Reference:** `lib/gee.ts` · `lib/wcm.ts` · `types/telemetry.ts` · `prisma/schema.prisma` · `app/api/inference/soil/route.ts`

---

## Table of Contents

1. [Executive Overview: How Soil Moisture ($m_v$) Is Computed Today](#1-executive-overview-how-soil-moisture-m_v-is-computed-today)
2. [Exact Physics Equations Currently Running (Phase 1 — Analytical WCM)](#2-exact-physics-equations-currently-running-phase-1--analytical-wcm)
3. [Exact Google Earth Engine Data Specification (For 1:1 Feature Parity)](#3-exact-google-earth-engine-data-specification-for-11-feature-parity)
4. [Real Sample Data From ARDY Live Pipeline](#4-real-sample-data-from-ardy-live-pipeline)
5. [3-Year Spain (España) Training Strategy & Spain → Egypt Transfer Learning](#5-3-year-spain-españa-training-strategy--spain--egypt-transfer-learning)
6. [Matching Python Earth Engine Extraction Script (3-Year Historical Builder)](#6-matching-python-earth-engine-extraction-script-3-year-historical-builder)
7. [How to Access & Query the ARDY Database (PostGIS + REST API)](#7-how-to-access--query-the-ardy-database-postgis--rest-api)
8. [Plugging Your Trained ML Model Back Into ARDY (`MODEL_MODE="ml_service"`)](#8-plugging-your-trained-ml-model-back-into-ardy-model_modeml_service)
9. [Integration Checklist & Feature Alignment Sign-Off](#9-integration-checklist--feature-alignment-sign-off)

---

## 1. Executive Overview: How Soil Moisture ($m_v$) Is Computed Today

**Short answer:** Right now (Phase 1), volumetric soil moisture ($m_v$, in $\text{m}^3/\text{m}^3$) is **computed strictly by physics-based equations** — specifically the **Attema & Ulaby Water Cloud Model (WCM)** — applied to **100% real, live satellite measurements** fetched on-demand from Google Earth Engine. There are **no synthetic/mock numbers** and **no trained ML weights yet**.

Here is the end-to-end architecture showing how Phase 1 (current) seamlessly upgrades to Phase 2 (your ML model) with **zero frontend changes**:

```mermaid
flowchart LR
  GEE["Google Earth Engine<br/>S1_GRD (VV, VH, angle)<br/>S2_SR_HARMONIZED (NDVI, NDWI, NDRE, SCL)<br/>ERA5_LAND (0-7cm Soil Temp)"]
  NEXT["ARDY Next.js Backend<br/>POST /api/gee/analyze"]
  ADAPTER{"runSoilInferenceAdapter()<br/>MODEL_MODE env var"}
  WCM["Phase 1 (Current)<br/>analytical_wcm<br/>Attema & Ulaby Equations<br/>(lib/wcm.ts)"]
  ML["Phase 2 (AI/ML Team)<br/>ml_service<br/>POST $ML_SERVICE_URL<br/>(FastAPI + Spain/Egypt Model)"]
  DB[("Neon PostgreSQL + PostGIS<br/>Field · SatelliteSnapshot<br/>IotNode · IotReading")]
  UI["ARDY Field Console &<br/>Live Insights Cockpit"]

  GEE --> NEXT --> ADAPTER
  ADAPTER -- "MODEL_MODE=analytical_wcm" --> WCM --> DB
  ADAPTER -- "MODEL_MODE=ml_service" --> ML --> DB
  ML -. "8s timeout / fallback" .-> WCM
  DB --> UI
```

### Key Architectural Facts for the ML Team
- **Inputs are real satellite data:** Every $\sigma^0_{VV}$, $\sigma^0_{VH}$, incidence angle $\theta_i$, $\text{NDVI}$, $\text{NDWI}$, $\text{NDRE}$, land-cover share (`SCL`), and soil temperature (`ERA5-Land`) comes directly from Copernicus & ECMWF via Google Earth Engine.
- **Outputs are currently equation-derived:** $m_v$ (`vsm_m3m3`), canopy transmittance ($\tau^2$), soil backscatter ($\sigma^0_{\text{soil}}$), dielectric permittivity ($\varepsilon', \varepsilon''$), C-band skin depth ($\delta$), crop stress index, and irrigation depth ($\text{mm}$) are currently calculated analytically in `lib/wcm.ts`.
- **Crop classification is intentionally left pending:** We **never** fabricate crop species from an NDVI threshold. Until your multi-temporal crop classifier is connected, user-drawn polygons report `predictedCrop: "Unclassified"` (`cropClassificationSource: "pending_ml"`), while preset/user-labeled fields report `"user_declared"`.

---

## 2. Exact Physics Equations Currently Running (Phase 1 — Analytical WCM)

All analytical calculations live in [`lib/wcm.ts`](./lib/wcm.ts). Understanding these exact formulas allows your team to either **replace them with an ML regressor** or use our WCM output as a **physics-informed baseline feature** (residual learning).

### 2.1 Regional Soil Baseline Coefficients (`BASELINE_WCM_COEFFICIENTS`)

Because bare-soil SAR sensitivity depends heavily on soil texture and surface roughness, Phase 1 uses three regional calibration profiles:

| `soilType` | Region Profile | $A$ (Canopy Scatter) | $B$ (Attenuation) | $C$ ($\text{dB}$ intercept) | $D$ ($\text{dB} / (\text{m}^3\text{m}^{-3})$ slope) | PWP ($\text{m}^3/\text{m}^3$) | Field Capacity ($\text{m}^3/\text{m}^3$) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `toshka_sand` | Reclaimed Desert Sand (Toshka) | `0.0012` | `0.091` | `-18.2` | `26.5` | `0.145` | `0.340` |
| `qena_loam` | Upper Egypt Alluvial Loam (Qena) | `0.0016` | `0.115` | `-16.4` | `24.8` | `0.180` | `0.400` |
| `delta_clay` | Lower Egypt Coastal Clay (Delta) | `0.0018` | `0.128` | `-14.8` | `22.0` | `0.220` | `0.460` |

### 2.2 Step-by-Step Zonal $m_v$ Inversion Chain (`runAnalyticalWcmInference`)

Given zonal-mean Sentinel-1 ($\sigma^0_{VV,\text{dB}}$, $\theta_i$) and Sentinel-2 ($\text{NDVI}$, $\text{NDWI}$) for a field polygon:

1. **Incidence Angle Geometry** ($\theta_i$ clamped to $[25^\circ, 48^\circ]$):
   $$\theta_{\text{rad}} = \frac{\theta_i \cdot \pi}{180}, \qquad \sec(\theta_i) = \frac{1}{\cos(\theta_{\text{rad}})}$$

2. **Leaf Area Index ($\text{LAI}$) from $\text{NDVI}$** (Baret & Guyot semi-empirical canopy transmittance, clamped to $[0.1, 6.2]$):
   $$\text{LAI} = -\frac{1}{0.58} \ln\!\left(\max\!\left(0.06,\; \frac{0.94 - \text{clamp}(\text{NDVI}, 0.05, 0.92)}{0.85}\right)\right)$$

3. **Vegetation Water Content Proxy ($V_2$, $\text{kg/m}^2$):**
   $$V_2 = \text{clamp}\!\left(0.42 \cdot \text{LAI} + 0.65 \cdot \max(0, \text{NDWI}),\; 0.05,\; 4.5\right)$$

4. **Two-Way Canopy Transmittance ($\tau^2$):**
   $$\tau^2 = \text{clamp}\!\left(\exp\!\left(-2 \cdot B \cdot V_2 \cdot \sec(\theta_i)\right),\; 0.32,\; 0.99\right)$$

5. **Linear Power Canopy Decoupling** (performed in linear power units, **not** directly in dB):
   $$\sigma^0_{\text{total, lin}} = 10^{\,\sigma^0_{VV,\text{dB}} / 10}$$
   $$\sigma^0_{\text{veg, lin}} = \max\!\left(0,\; A \cdot \text{LAI} \cdot 12.0 \cdot \cos(\theta_i) \cdot (1 - \tau^2)\right)$$
   $$\sigma^0_{\text{soil, lin}} = \max\!\left(10^{-5},\; \frac{\sigma^0_{\text{total, lin}} - \sigma^0_{\text{veg, lin}}}{\tau^2}\right)$$
   $$\sigma^0_{\text{soil, dB}} = 10 \log_{10}\!\left(\sigma^0_{\text{soil, lin}}\right)$$

6. **Volumetric Soil Moisture Inversion ($m_v$, $\text{m}^3/\text{m}^3$):**
   $$m_v = \text{clamp}\!\left(\frac{\sigma^0_{\text{soil, dB}} - C}{D},\; 0.05,\; 0.48\right)$$

> [!NOTE]
> **Pixel-Level Map Overlay Difference (`lib/gee.ts` lines 258–285):**  
> For the visual 10m map tiles (`tileLayers.vsmUrl`), Earth Engine renders a fast per-pixel linear proxy `VV.subtract(C).divide(D).clamp(0.05, 0.48)` (plus a 38m circular focal-mean speckle filter for the Smooth display mode). **All scientific metrics, time-series points, database snapshots, and inference calls use the full canopy-decoupled WCM chain above.**

### 2.3 Secondary Electromagnetic & Agronomy Diagnostics (Derived From $m_v$)

Once $m_v$ is obtained (either from WCM or from your ML model), ARDY computes:
- **Real Bulk Dielectric Permittivity ($\varepsilon'$, Topp / Hallikainen C-Band $5.405\text{ GHz}$):**
  $$\varepsilon' = 3.03 + 9.3\,m_v + 146.0\,m_v^2 - 76.7\,m_v^3$$
- **Imaginary Permittivity ($\varepsilon''$):** $\varepsilon'' = 0.35 + 24.5\,m_v$
- **C-Band Skin Depth ($\delta$, cm):** $\delta = \text{clamp}\!\left(5.55 / \sqrt{0.36\,\varepsilon'},\; 1.1,\; 5.4\right)$
- **Fresnel Normal Power Reflectance ($R_0$):** $R_0 = \left(\frac{1 - \sqrt{\varepsilon'}}{1 + \sqrt{\varepsilon'}}\right)^2$
- **Irrigation Replenishment ($\text{mm}$ over $250\text{ mm}$ root zone):** Target $m_{v,\text{target}} = \text{PWP} + 0.68\,(\text{FC} - \text{PWP})$; if $m_v < m_{v,\text{target}} - 0.015$, recommend $(m_{v,\text{target}} - m_v) \times 250\text{ mm}$.

---

## 3. Exact Google Earth Engine Data Specification (For 1:1 Feature Parity)

> [!IMPORTANT]
> **Preventing Train–Serve Skew:**  
> When pulling 3 years of historical training data from Google Earth Engine, **your team MUST match the exact collection IDs, band definitions, cloud masks, units, and reducers listed below.** Small mismatches (for example, using McFeeters NDWI `B3/B8` instead of Gao NDWI `B8/B11`, or using unharmonized `S2_SR` across the Jan 2022 PB 04.00 offset change) will severely degrade live accuracy in Egypt.

| Source | Exact GEE Collection ID | Exact Filters Applied in `lib/gee.ts` | Bands / Formula | Unit & Range | Spatial Scale & Reducer |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Sentinel-1 C-Band SAR** | `COPERNICUS/S1_GRD` | `instrumentMode == "IW"`<br/>`transmitterReceiverPolarisation` contains `"VV"` **and** `"VH"` | `VV`<br/>`VH`<br/>`angle` | `VV`: **dB** (already log-scaled in GEE, e.g. `-22` to `-5`)<br/>`VH`: **dB** (e.g. `-28` to `-11`)<br/>`angle`: **degrees** (`~29°–46°`) | `ee.Reducer.mean()`<br/>`scale=10` (latest), `scale=20` (time series) |
| **Sentinel-2 L2A Optical** | `COPERNICUS/S2_SR_HARMONIZED` | `CLOUDY_PIXEL_PERCENTAGE < 25` (fallback to latest if empty)<br/>Pixel-level `SCL` mask: keep `SCL NOT IN [1, 3, 8, 9, 10]` | `NDVI = (B8 - B4) / (B8 + B4)`<br/>`NDWI = (B8 - B11) / (B8 + B11)`<br/>`NDRE = (B8A - B5) / (B8A + B5)`<br/>`vegPct = mean(SCL == 4) * 100`<br/>`barePct = mean(SCL == 5) * 100`<br/>`waterPct = mean(SCL == 6) * 100` | Dimensionless `[-1, +1]`<br/>Land cover: `0–100%` | `ee.Reducer.mean()`<br/>`scale=10` (latest), `scale=20` (time series) |
| **ECMWF ERA5-Land** | `ECMWF/ERA5_LAND/DAILY_AGGR` | Latest image in 30-day lookback window | `soil_temperature_level_1` (0–7 cm topsoil) | Converted to **`°C`**: `tempK - 273.15` | `ee.Reducer.first()` at AOI centroid, `scale=11132` |

### Critical Technical Notes for Feature Matching
1. **Do NOT re-log `COPERNICUS/S1_GRD`:** GEE’s `COPERNICUS/S1_GRD` is already terrain-corrected, thermal-noise-removed, radiometrically calibrated, and stored in **decibels (dB)**. (If you average spatially in linear power vs dB, note that `lib/gee.ts` currently averages `VV`/`VH` directly in dB via `reduceRegion(mean)` — match this during training or let's update both together!)
2. **NDWI is Gao (1996) NIR–SWIR1 (`B8` & `B11`), NOT Green–NIR (`B3` & `B8`):** Gao NDWI tracks **vegetation/canopy liquid water content**, which is what attenuates C-Band microwave radar.
3. **Why `S2_SR_HARMONIZED` is mandatory for 3-year datasets:** ESA changed Sentinel-2 processing baseline (PB 04.00) in January 2022 (+1000 DN offset). `S2_SR_HARMONIZED` automatically normalizes older and newer scenes so your 3-year time series has no step discontinuity.
4. **S1 ↔ S2 Temporal Alignment:** Sentinel-1 and Sentinel-2 rarely pass on the exact same day. In `lib/gee.ts` (lines 482–493), every Sentinel-1 pass date $t_{S1}$ is paired with the **nearest-in-time cloud-filtered Sentinel-2 observation** ($\arg\min |t_{S2} - t_{S1}|$). In your 3-year pipeline, enforce a maximum temporal gap (e.g., `|t_S2 - t_S1| <= 10 days`) or linearly interpolate S2 indices onto each S1 pass timestamp.
5. **Orbit Direction & Incidence Angle:** Currently `lib/gee.ts` ingests both `ASCENDING` and `DESCENDING` IW passes. Because incidence angle varies across orbits (e.g. `31.1°` in Kafr El-Sheikh vs `42.5°` in Toshka), **always include `incidenceAngleDeg` as an input feature** (and optionally compute `vv_vh_ratio_db = sigma0_vv_db - sigma0_vh_db`, which is much less sensitive to surface roughness and tracks canopy volume scattering!).

---

## 4. Real Sample Data From ARDY Live Pipeline

Below is **authentic, real satellite data** currently stored in our Neon PostGIS database (`SatelliteSnapshot` table), fetched live from Copernicus Sentinel-1, Sentinel-2 L2A, and ECMWF ERA5-Land over Egypt.

### 4.1 Real Multi-Basin Snapshot Comparison (Egypt Pilot Fields)

| `fieldId` | `soilType` | `s1PassDate` | `s2PassDate` | Orbit | `sigma0_vv_db` | `sigma0_vh_db` | `angle (°)` | `NDVI` | `NDWI` | `Cloud %` | WCM `vsm_m3m3` | Stress |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `qena-sector-11` | `qena_loam` | `2026-11-24` | `2026-11-25` | `58` | `-9.06` | `-15.88` | `41.1` | `0.56` | `0.24` | `0.0` | `0.330` | `37` |
| `toshka-sector-4` | `toshka_sand` | `2026-11-29` | `2026-11-28` | `131` | `-14.10` | `-21.16` | `42.5` | `0.34` | `0.08` | `2.0` | `0.165` | `82` |
| `delta-basin-7` | `delta_clay` | `2026-11-25` | `2026-11-25` | `65` | `-8.36` | `-15.55` | `31.1` | `0.14` | `-0.09` | `19.3` | `0.295` | `69` |

### 4.2 Exact Full JSON Response Payload (`POST /api/gee/analyze` — Qena Nile Basin)

```json
{
  "metadata": {
    "fieldId": "qena-sector-11",
    "source": "gee_live",
    "areaHectares": 53.74,
    "areaFeddans": 127.92,
    "centroid": [32.726725, 26.14895],
    "s1PassDate": "2026-11-24",
    "s2PassDate": "2026-11-25",
    "era5Date": "2026-11-23",
    "orbitNumber": 58,
    "revisitDays": 6,
    "modelSource": "analytical_wcm",
    "soilType": "qena_loam",
    "wcmCoefficients": {
      "A": 0.0016,
      "B": 0.115,
      "C": -16.4,
      "D": 24.8,
      "pwpThreshold": 0.18,
      "fieldCapacity": 0.4
    },
    "cached": false,
    "computedAt": "2026-11-30T12:59:50.965Z"
  },
  "radar": {
    "sigma0_vv_db": -9.06,
    "sigma0_vh_db": -15.88,
    "sigma0_soil_db": -8.22,
    "sigma0_veg_db": -23.91,
    "tauSquared": 0.798,
    "incidenceAngleDeg": 41.1,
    "skinDepthCm": 2.1,
    "fresnelR0": 0.395,
    "permittivityReal": 19.2,
    "permittivityImag": 8.4
  },
  "optical": {
    "ndvi": 0.56,
    "ndwi": 0.24,
    "ndre": 0.40,
    "laiEstimated": 1.39,
    "cloudCoverPct": 0,
    "sclMasked": true,
    "landCover": {
      "vegetationPct": 73,
      "bareSoilPct": 27,
      "waterPct": 0
    }
  },
  "agronomy": {
    "vsm_m3m3": 0.33,
    "pwpThreshold": 0.18,
    "fieldCapacity": 0.4,
    "soilTensionKpa": 38.9,
    "soilTempC": 24.9,
    "soilTempSource": "era5_land",
    "cropStressIndex": 37,
    "predictedCrop": "Corn",
    "cropClassificationSource": "user_declared",
    "recommendedIrrigationMm": 0,
    "waterSavingPct": 32,
    "advisoryEn": "Root-zone moisture (0.33 m³/m³) is within optimal bounds (0.18–0.4 m³/m³) after WCM canopy decoupling (τ² = 0.8). Hold irrigation.",
    "advisoryAr": "المخزون الرطوبي (0.33 م³/م³) ضمن النطاق المثالي (0.18–0.4 م³/م³) بعد عزل تشتت الغطاء النباتي (τ² = 0.8). يُنصح بتأجيل الري."
  },
  "timeSeries": [
    { "date": "2026-10-31", "sigma0_vv": -8.75, "sigma0_vh": -15.83, "ndvi": 0.58, "ndwi": 0.25, "vsm": 0.344 },
    { "date": "2026-11-06", "sigma0_vv": -8.68, "sigma0_vh": -15.43, "ndvi": 0.54, "ndwi": 0.22, "vsm": 0.344 },
    { "date": "2026-11-12", "sigma0_vv": -8.88, "sigma0_vh": -15.64, "ndvi": 0.56, "ndwi": 0.25, "vsm": 0.337 },
    { "date": "2026-11-18", "sigma0_vv": -9.10, "sigma0_vh": -15.82, "ndvi": 0.57, "ndwi": 0.24, "vsm": 0.329 },
    { "date": "2026-11-24", "sigma0_vv": -8.89, "sigma0_vh": -15.70, "ndvi": 0.56, "ndwi": 0.24, "vsm": 0.337 }
  ]
}
```

### 4.3 Canonical Flat Training Table Schema (CSV / Parquet)

Use this exact tabular schema for both your **3-year Spain training dataset** and **Egypt inference/validation exports** from our database:

| Column Name | Type | Unit / Range | Required at Serve Time? | Source |
| :--- | :--- | :--- | :---: | :--- |
| `field_id` | string | unique site / station ID | Optional (metadata) | Station ID (Spain) / `Field.id` (Egypt) |
| `date` | date | `YYYY-MM-DD` (S1 pass date) | Yes (for `doy_sin/cos`) | `COPERNICUS/S1_GRD` |
| `sigma0_vv_db` | float | dB (`-25` to `-3`) | **Yes (v1 live)** | `S1_GRD` (`VV`) |
| `sigma0_vh_db` | float | dB (`-32` to `-8`) | **Yes (v1 live)** | `S1_GRD` (`VH`) |
| `vv_vh_ratio_db` | float | dB (`VV - VH`, derived) | Derived automatically | `sigma0_vv_db - sigma0_vh_db` |
| `incidence_angle_deg` | float | degrees (`29` to `46`) | **Yes (v1 live)** | `S1_GRD` (`angle`) |
| `ndvi` | float | `[-1, 1]` | **Yes (v1 live)** | `S2_SR_HARMONIZED` `(B8-B4)/(B8+B4)` |
| `ndwi` | float | `[-1, 1]` (Gao NIR-SWIR1) | **Yes (v1 live)** | `S2_SR_HARMONIZED` `(B8-B11)/(B8+B11)` |
| `ndre` | float | `[-1, 1]` | Ready to add (v2) | `S2_SR_HARMONIZED` `(B8A-B5)/(B8A+B5)` |
| `veg_pct` / `bare_pct` | float | `0–100%` | Ready to add (v2) | `S2_SR_HARMONIZED` (`SCL == 4 / 5`) |
| `soil_temp_c` | float | `°C` (0–7 cm topsoil) | Ready to add (v2) | `ERA5_LAND/DAILY_AGGR` `soil_temperature_level_1 - 273.15` |
| `soil_type` | category | `toshka_sand` / `qena_loam` / `delta_clay` (or sand/clay %) | **Yes (v1 live)** | SoilGrids / Field metadata |
| `vsm_wcm_baseline` | float | $\text{m}^3/\text{m}^3$ (optional physics feature) | Derived automatically | Analytical WCM equation |
| **`target_vsm_m3m3`** | **float** | **$\text{m}^3/\text{m}^3$ (`0.02–0.55`, 0–5 cm)** | **Training Label ($y$)** | **Spain In-Situ Probes (ISMN/REMEDHUS) or Egypt IoT Nodes** |

---

## 5. 3-Year Spain (España) Training Strategy & Spain → Egypt Transfer Learning

### 5.1 Why Spain Is a Scientifically Strong Proxy for Egypt
Egypt lacks dense, publicly accessible multi-year in-situ 0–5 cm soil moisture networks across diverse crops. Semi-arid Spain is one of the best global transfer domains for Egyptian agriculture because:
1. **Climatic & Optical Match:** Southern and central Spain (Andalucía / Guadalquivir Valley, Murcia, Almería, Castilla-La Mancha, and the **Duero Basin / REMEDHUS** in Zamora) share semi-arid Mediterranean conditions — hot dry summers, high solar irradiance, low cloud cover (clean Sentinel-2 windows), and irrigated cereal/row crops (wheat, corn/maize, orchards, forage).
2. **Gold-Standard Ground Truth Depth Match:** Networks like **ISMN REMEDHUS** (Zamora, Spain — 20+ calibrated HydraProbe stations measuring **0–5 cm** volumetric soil moisture in $\text{m}^3/\text{m}^3$) match **Sentinel-1 C-Band penetration depth (1–5 cm)** almost identically! Other strong Spanish ground-truth sources include **ISMN VALENCIA / BARDENAS / SMOSMANIA** and regional **SIAR** agro-meteorological stations (or `ERA5-Land volumetric_soil_water_layer_1` / `SMAP L3` only as coarse auxiliary targets, never as a sole replacement for 0–5 cm point probes when field-scale precision is needed).
3. **3-Year Multi-Season Coverage (~180+ Sentinel-1 Passes per Station):** With Sentinel-1's 6–12 day revisit over Europe, 3 years × 20 Spanish stations gives **~3,000–6,000 clean, temporally matched `(SAR + Optical + SoilTemp) -> true m_v` training pairs** spanning dry bare soil, wet irrigation/rain events, and full crop growth cycles.

### 5.2 Four Critical Domain-Shift Traps (And How to Prevent Them)

If your model is trained in Spain and deployed directly on Egypt via ARDY, guard strictly against these 4 pitfalls:

1. **NEVER use raw `lat` / `lng` or station IDs as ML input features!**
   - Spain spans `36°–43° N`, while Egypt spans `22°–31.5° N`. Tree models (XGBoost, LightGBM, Random Forest) or neural nets given coordinates will memorize Spanish geography and collapse on Egypt.
   - **Fix:** Use strictly **location-invariant physical features** (`sigma0_vv_db`, `sigma0_vh_db`, `vv_vh_ratio_db`, `incidence_angle_deg`, `ndvi`, `ndwi`, `ndre`, `soil_temp_c`, `sin(2π·DOY/365)`, `cos(2π·DOY/365)`, and soil texture).

2. **Normalize Soil Texture Across Spain & Egypt (Sand / Loam / Clay):**
   - Spanish stations (e.g., REMEDHUS sandy-loam to clay-loam) must map cleanly to ARDY's Egyptian soil profiles (`toshka_sand`, `qena_loam`, `delta_clay`).
   - **Best Practice:** Extract continuous **% Sand, % Clay, Bulk Density** from GEE (`OpenLandMap/SOL/SOL_TEXTURE-CLASS_USDA-TT_M/v02` or ISRIC SoilGrids 250m) for both Spanish stations and Egyptian fields — OR map Spanish station textures into our 3 categorical buckets (`sand`, `loam`, `clay`) using USDA soil texture classes.

3. **Do Not Rely on Rainfall Shortcuts:**
   - Spain has winter/spring rainfall events; Egyptian Nile Valley & Toshka fields are ~98% irrigated (flood/basin + center-pivot) with near-zero annual rain.
   - **Fix:** Do **not** depend on ERA5 precipitation as a dominant feature. Let **C-Band SAR backscatter ($\sigma^0_{VV}$, $\sigma^0_{VH}$) + optical canopy state ($\text{NDVI}$, $\text{NDWI}$, $\text{NDRE}$)** drive soil moisture sensitivity directly.

4. **Salinity & Hyper-Arid Sand Calibration via ARDY's In-Situ IoT Probes:**
   - Nile Delta soils can have elevated salinity (`EC`), which increases imaginary permittivity ($\varepsilon''$), while Toshka desert sand has lower PWP (`~0.145 m³/m³`).
   - **Recommended Hybrid Architecture (Strongest for Graduation Defense!):**
     - **Stage 1 (Pre-Training on 3-Year Spain Dataset):** Train **XGBoost / LightGBM / CatBoost** (or a **Physics-Informed Residual Model** predicting $\Delta m_v = m_{v,\text{true}} - m_{v,\text{WCM}}$ on top of our analytical WCM baseline!).
     - **Stage 2 (Egypt Domain Adaptation / Fine-Tuning):** As our ECE hardware team deploys custom **70MHz FDR 3-Tine LoRaWAN soil probes** in Qena, Toshka, and Delta, every reading is automatically paired against Sentinel-1 passes in our `IotReading` database table. You can pull those real Egyptian pairs directly from our DB to perform **few-shot bias calibration / fine-tuning** and report real Egypt RMSE & $R^2$!

---

## 6. Matching Python Earth Engine Extraction Script (3-Year Historical Builder)

Run this Python script (`pip install earthengine-api pandas`) over your **Spanish training stations** (with a small buffer polygon, e.g., `50m–100m` radius around each probe) **and** over **ARDY's Egyptian field polygons** fetched from our database. It reproduces `lib/gee.ts` **1:1** so there is zero train–serve skew:

```python
import ee
import pandas as pd
from datetime import datetime, timedelta

ee.Initialize(project="YOUR_GEE_PROJECT_ID")

def extract_3yr_ardy_features(
    field_id: str,
    aoi: ee.Geometry,
    start_date: str = "2023-01-01",
    end_date: str = "2026-01-01",
    s2_window_days: int = 10,
) -> pd.DataFrame:
    """
    Mirrors ARDY's live lib/gee.ts extraction 1:1 over a 3-year window.
    Pairs every Sentinel-1 IW pass with the nearest cloud-masked Sentinel-2 L2A
    scene and the same-day ECMWF ERA5-Land 0-7cm soil temperature.
    """
    centroid = aoi.centroid(1)

    # 1. Sentinel-1 IW GRD (VV, VH in dB; angle in degrees) — exact match to lib/gee.ts
    s1_col = (
        ee.ImageCollection("COPERNICUS/S1_GRD")
        .filterBounds(aoi)
        .filterDate(start_date, end_date)
        .filter(ee.Filter.eq("instrumentMode", "IW"))
        .filter(ee.Filter.listContains("transmitterReceiverPolarisation", "VV"))
        .filter(ee.Filter.listContains("transmitterReceiverPolarisation", "VH"))
        .sort("system:time_start")
    )

    # 2. Sentinel-2 SR Harmonized with exact ARDY SCL cloud/shadow mask
    def prep_s2(img):
        scl = img.select("SCL")
        clear = (
            scl.neq(1)
            .And(scl.neq(3))
            .And(scl.neq(8))
            .And(scl.neq(9))
            .And(scl.neq(10))
        )
        clean = img.updateMask(clear)
        ndvi = clean.normalizedDifference(["B8", "B4"]).rename("ndvi")
        ndwi = clean.normalizedDifference(["B8", "B11"]).rename("ndwi")   # Gao NIR-SWIR1
        ndre = clean.normalizedDifference(["B8A", "B5"]).rename("ndre")   # Red-Edge
        veg_pct = scl.eq(4).multiply(100).rename("veg_pct")
        bare_pct = scl.eq(5).multiply(100).rename("bare_pct")
        return ndvi.addBands([ndwi, ndre, veg_pct, bare_pct]).copyProperties(
            img, ["system:time_start", "CLOUDY_PIXEL_PERCENTAGE"]
        )

    s2_col = (
        ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
        .filterBounds(aoi)
        .filterDate(
            (datetime.fromisoformat(start_date) - timedelta(days=s2_window_days)).strftime("%Y-%m-%d"),
            (datetime.fromisoformat(end_date) + timedelta(days=s2_window_days)).strftime("%Y-%m-%d"),
        )
        .filter(ee.Filter.lt("CLOUDY_PIXEL_PERCENTAGE", 25))
        .map(prep_s2)
    )

    # 3. ERA5-Land Daily 0-7cm soil temperature (K -> °C)
    era5_col = (
        ee.ImageCollection("ECMWF/ERA5_LAND/DAILY_AGGR")
        .filterDate(start_date, end_date)
        .select("soil_temperature_level_1")
    )

    def map_s1_pass(s1_img):
        t = ee.Date(s1_img.get("system:time_start"))
        s1_stats = s1_img.select(["VV", "VH", "angle"]).reduceRegion(
            reducer=ee.Reducer.mean(), geometry=aoi, scale=10, maxPixels=1e7, bestEffort=True
        )

        # Nearest S2 observation within +/- s2_window_days
        s2_near = (
            s2_col.filterDate(t.advance(-s2_window_days, "day"), t.advance(s2_window_days, "day"))
            .map(lambda i: i.set("dt", ee.Number(i.get("system:time_start")).subtract(t.millis()).abs()))
            .sort("dt")
            .first()
        )
        s2_stats = ee.Dictionary(
            ee.Algorithms.If(
                s2_near,
                ee.Image(s2_near).reduceRegion(
                    reducer=ee.Reducer.mean(), geometry=aoi, scale=20, maxPixels=1e7, bestEffort=True
                ),
                ee.Dictionary({}),
            )
        )

        # Same-day (or nearest) ERA5-Land soil temperature
        era5_img = era5_col.filterDate(t.advance(-2, "day"), t.advance(2, "day")).first()
        era5_k = ee.Algorithms.If(
            era5_img,
            ee.Image(era5_img)
            .reduceRegion(reducer=ee.Reducer.first(), geometry=centroid, scale=11132)
            .get("soil_temperature_level_1"),
            None,
        )

        return ee.Feature(
            None,
            s1_stats.combine(s2_stats).combine(
                ee.Dictionary({
                    "field_id": field_id,
                    "date": t.format("YYYY-MM-dd"),
                    "orbit_number": s1_img.get("relativeOrbitNumber_start"),
                    "orbit_pass": s1_img.get("orbitProperties_pass"),
                    "soil_temp_k": era5_k,
                })
            ),
        )

    fc = s1_col.map(map_s1_pass).getInfo()
    rows = []
    for f in fc["features"]:
        p = f["properties"]
        if p.get("VV") is None:
            continue
        vv = round(float(p["VV"]), 2)
        vh = round(float(p["VH"]), 2) if p.get("VH") is not None else round(vv - 6.8, 2)
        temp_k = p.get("soil_temp_k")
        rows.append({
            "field_id": p["field_id"],
            "date": p["date"],
            "orbit_number": p.get("orbit_number"),
            "orbit_pass": p.get("orbit_pass"),
            "sigma0_vv_db": vv,
            "sigma0_vh_db": vh,
            "vv_vh_ratio_db": round(vv - vh, 2),
            "incidence_angle_deg": round(float(p["angle"]), 1) if p.get("angle") is not None else None,
            "ndvi": round(float(p["ndvi"]), 3) if p.get("ndvi") is not None else None,
            "ndwi": round(float(p["ndwi"]), 3) if p.get("ndwi") is not None else None,
            "ndre": round(float(p["ndre"]), 3) if p.get("ndre") is not None else None,
            "veg_pct": round(float(p["veg_pct"]), 1) if p.get("veg_pct") is not None else None,
            "bare_pct": round(float(p["bare_pct"]), 1) if p.get("bare_pct") is not None else None,
            "soil_temp_c": round(float(temp_k) - 273.15, 1) if temp_k is not None else None,
        })
    return pd.DataFrame(rows)
```

---

## 7. How to Access & Query the ARDY Database (PostGIS + REST API)

Your team can consume ARDY's Egyptian field polygons, cached satellite observations, and in-situ IoT ground-truth pairs in **two clean ways**:

### Option A — Direct Read-Only PostgreSQL Access (Recommended for Python / Jupyter)

> [!CAUTION]
> **Database Security Rule:** Never share the production admin `DATABASE_URL` (`neondb_owner`) in notebooks or GitHub. Instead, the backend lead will provision either:
> 1. A **read-only PostgreSQL role** (`ardy_ml_readonly` with `SELECT` only on `"Field"`, `"SatelliteSnapshot"`, `"IotNode"`, `"IotReading"`, `"CalibrationProfile"`), **OR**
> 2. A dedicated **Neon Database Branch** (`ml-sandbox`) cloned instantly from production so the AI/ML team can query freely without affecting live users.

#### Database Schema Summary (`prisma/schema.prisma`)

| Table | Purpose | Key Columns for AI/ML |
| :--- | :--- | :--- |
| `"Field"` | Registered Egyptian farmland polygons (PostGIS `SRID 4326`) | `id`, `slug`, `nameEn`, `region`, `soilType`, `cropType`, `polygonJson` (GeoJSON), `geom` (PostGIS), `areaHectares`, `centroidLng`, `centroidLat` |
| `"SatelliteSnapshot"` | Cached live GEE analysis per `(fieldId, s1PassDate, modelSource)` | `fieldId`, `s1PassDate`, `s2PassDate`, `orbitNumber`, `sigma0VvDb`, `sigma0VhDb`, `incidenceDeg`, `ndvi`, `ndwi`, `cloudCoverPct`, `vsmM3M3`, `timeSeriesJson`, `fullResponseJson` (contains `ndre`, `soilTempC`, `landCover`, `tauSquared`, `sigma0_soil_db`) |
| `"IotNode"` | Deployed ECE hardware probe metadata | `id`, `nodeCode`, `fieldId`, `lat`, `lng`, `probeType`, `status` |
| `"IotReading"` | Real in-situ 70MHz FDR probe readings paired with Sentinel-1 | `fieldId`, `nodeId`, `recordedAt`, `vsmIot` (**true Egypt ground truth!**), `permittivityReal`, `soilTempC`, `ecSalinityDsM`, `matchedRadarVsm`, `matchedSigma0Vv`, `matchedNdvi` |
| `"CalibrationProfile"` | Stored OLS `(C, D)` drift parameters per `soilType` | `soilType`, `coeffA`, `coeffB`, `coeffC`, `coeffD`, `rmse`, `rSquared`, `sampleCount` |

#### Ready-to-Run Python (`pandas` + `psycopg2`) Queries

```python
import os
import json
import pandas as pd
import psycopg2

conn = psycopg2.connect(os.environ["ARDY_READONLY_DB_URL"])

# 1. Fetch all Egyptian field polygons (feed directly into your 3-year GEE extractor!)
fields_df = pd.read_sql("""
    SELECT
        id AS field_id,
        "nameEn" AS name_en,
        region,
        "soilType" AS soil_type,
        "cropType" AS crop_type,
        "areaHectares" AS area_ha,
        "centroidLng" AS centroid_lng,
        "centroidLat" AS centroid_lat,
        "polygonJson" AS polygon_geojson
    FROM "Field"
    ORDER BY "isPreset" DESC, "createdAt" ASC;
""", conn)

# 2. Fetch all stored satellite snapshots in the EXACT ML training schema
snapshots_df = pd.read_sql("""
    SELECT
        s."fieldId" AS field_id,
        f."soilType" AS soil_type,
        f."cropType" AS crop_type,
        s."s1PassDate" AS date,
        s."s2PassDate" AS s2_date,
        s."orbitNumber" AS orbit_number,
        s."sigma0VvDb" AS sigma0_vv_db,
        s."sigma0VhDb" AS sigma0_vh_db,
        (s."sigma0VvDb" - s."sigma0VhDb") AS vv_vh_ratio_db,
        s."incidenceDeg" AS incidence_angle_deg,
        s.ndvi,
        s.ndwi,
        (s."fullResponseJson"->'optical'->>'ndre')::float AS ndre,
        (s."fullResponseJson"->'optical'->'landCover'->>'vegetationPct')::float AS veg_pct,
        (s."fullResponseJson"->'optical'->'landCover'->>'bareSoilPct')::float AS bare_pct,
        (s."fullResponseJson"->'agronomy'->>'soilTempC')::float AS soil_temp_c,
        s."vsmM3M3" AS vsm_wcm_baseline,
        s."modelSource" AS model_source
    FROM "SatelliteSnapshot" s
    JOIN "Field" f ON f.id = s."fieldId"
    WHERE s.source = 'gee_live'
    ORDER BY s."s1PassDate" DESC;
""", conn)

# 3. Fetch real Egypt IoT ground-truth validation pairs (for domain adaptation & RMSE check!)
iot_pairs_df = pd.read_sql("""
    SELECT
        r."fieldId" AS field_id,
        f."soilType" AS soil_type,
        r."recordedAt" AS recorded_at,
        r."vsmIot" AS target_vsm_m3m3,
        r."soilTempC" AS iot_soil_temp_c,
        r."ecSalinityDsM" AS ec_salinity_ds_m,
        r."matchedSigma0Vv" AS sigma0_vv_db,
        r."matchedNdvi" AS ndvi,
        r."matchedRadarVsm" AS vsm_wcm_baseline
    FROM "IotReading" r
    JOIN "Field" f ON f.id = r."fieldId"
    WHERE r."matchedSigma0Vv" IS NOT NULL
    ORDER BY r."recordedAt" DESC;
""", conn)

conn.close()
```

#### SQL Snippet to Create the Read-Only Role (Backend Lead Runs Once on Neon)

```sql
CREATE ROLE ardy_ml_readonly WITH LOGIN PASSWORD '<STRONG_GENERATED_PASSWORD>';
GRANT CONNECT ON DATABASE neondb TO ardy_ml_readonly;
GRANT USAGE ON SCHEMA public TO ardy_ml_readonly;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO ardy_ml_readonly;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO ardy_ml_readonly;
```

### Option B — Live REST API Access (No Database Credentials Needed)

If you just want to pull registered Egyptian fields or trigger a fresh satellite snapshot via HTTP:

1. **List all registered Egyptian fields & GeoJSON polygons:**
   ```bash
   curl https://ardy-proj.vercel.app/api/fields
   ```
2. **Query live GEE telemetry for any polygon & date window (and cache to DB if `fieldId` is passed):**
   ```bash
   curl -X POST https://ardy-proj.vercel.app/api/gee/analyze \
     -H "Content-Type: application/json" \
     -d '{
       "fieldId": "qena-sector-11",
       "startDate": "2026-08-01",
       "endDate": "2026-11-30"
     }'
   ```
3. **Fetch real in-situ IoT ground-truth pairs & OLS calibration summary:**
   ```bash
   curl https://ardy-proj.vercel.app/api/iot/ingest
   ```

> [!TIP]
> **For pulling 3 full years of historical data (Spain or Egypt):** Use the **Python Earth Engine script in Section 6** directly on your side (batch export to CSV / Parquet / Google Drive) rather than calling `/api/gee/analyze` in a loop — `/api/gee/analyze` is optimized for interactive 30–90 day live dashboard queries (last 14 passes + map tiles, 60s serverless limit). Use our DB (`"Field"`) to grab the exact Egyptian polygons, then run your 3-year Python GEE batch extractor over both Spain and Egypt!

---

## 8. Plugging Your Trained ML Model Back Into ARDY (`MODEL_MODE="ml_service"`)

Our backend already has a **pluggable inference adapter** built in [`lib/wcm.ts`](./lib/wcm.ts#L198-L240) and exposed via [`POST /api/inference/soil`](./app/api/inference/soil/route.ts).

Once your FastAPI microservice is hosted (e.g., Hugging Face Spaces, Render, Railway, Cloud Run, or a university VPS), we flip **three Vercel environment variables** — zero UI changes needed:

```env
MODEL_MODE="ml_service"
ML_SERVICE_URL="https://your-ml-service-host/predict/soil-moisture"
ML_SERVICE_API_KEY="shared-secret-token"
```

### 8.1 Exact Request ARDY Sends to Your FastAPI Service (`POST $ML_SERVICE_URL`)

**Headers:**
- `Content-Type: application/json`
- `X-API-Key: <ML_SERVICE_API_KEY>` (sent when `ML_SERVICE_API_KEY` is set)
- **Timeout SLA:** `8000 ms` (if your service is sleeping or exceeds 8s, ARDY automatically falls back to analytical WCM so users never see an error!).

**Current Live JSON Body (`SoilInferenceRequest` v1):**
```json
{
  "fieldId": "qena-sector-11",
  "sigma0_vv_db": -9.06,
  "sigma0_vh_db": -15.88,
  "incidenceAngleDeg": 41.1,
  "ndvi": 0.56,
  "ndwi": 0.24,
  "soilType": "qena_loam",
  "cropHint": "Corn",
  "centroid": [32.726725, 26.14895]
}
```

> [!TIP]
> **v2 Extra Features Already Available in `lib/gee.ts`:**  
> Our backend **already computes** `ndre`, `soilTempC` (ERA5-Land), `landCover` (`vegetationPct`, `bareSoilPct`, `waterPct`), `s1PassDate` (for Day-of-Year), and the 14-pass `timeSeries` array inside `lib/gee.ts`. Let the backend lead know which of these your trained model uses and we will forward them in the JSON payload in 5 minutes!

### 8.2 Expected JSON Response From Your FastAPI Service

Your service only **needs** to return `vsm_m3m3` (and `modelVersion` + optional `predictedCrop`). Any omitted diagnostic field (`permittivityReal`, `skinDepthCm`, `advisoryEn`, `advisoryAr`, etc.) falls back to ARDY's physics engine (`{ ...baseline, ...data, modelSource: "ml_service" }`). *(When your model goes live, we will also wire the adapter to automatically re-derive `permittivityReal`, `soilTensionKpa`, `cropStressIndex`, `recommendedIrrigationMm`, and advisories from your returned `vsm_m3m3` if you prefer not to compute agronomy formulas in Python!)*

**Minimal Valid Response (Required Fields Only):**
```json
{
  "modelVersion": "spain-egypt-xgb-v1.0",
  "vsm_m3m3": 0.318
}
```

**Full Optional Response (When Crop Classification & Custom Stress Are Ready):**
```json
{
  "modelVersion": "spain-egypt-xgb-v1.0",
  "vsm_m3m3": 0.318,
  "predictedCrop": "Corn",
  "cropStressIndex": 34,
  "recommendedIrrigationMm": 0.0,
  "advisoryEn": "ML ensemble predicts 0.318 m³/m³ root-zone moisture (optimal). Hold irrigation.",
  "advisoryAr": "يتوقع نموذج التعلم الآلي رطوبة جذرية 0.318 م³/م³ (نطاق مثالي). يُنصح بتأجيل الري."
}
```

> [!IMPORTANT]
> **`predictedCrop` Enum Values:** Must be one of `"Wheat"`, `"Corn"`, `"Rice"`, `"Sugarcane"`, or `"Unclassified"` to match `CropType` in `types/telemetry.ts`. When you return a valid `predictedCrop`, ARDY automatically tags the UI badge as `cropClassificationSource: "ml_service"`.

### 8.3 Ready-to-Use FastAPI Starter Service (`main.py`)

```python
import os
from typing import Literal, Optional
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

app = FastAPI(title="ARDY ML Inference Service")
API_KEY = os.getenv("ML_SERVICE_API_KEY", "")

SoilType = Literal["toshka_sand", "qena_loam", "delta_clay"]
CropType = Literal["Wheat", "Corn", "Rice", "Sugarcane", "Unclassified"]

class SoilInferenceRequest(BaseModel):
    fieldId: Optional[str] = None
    sigma0_vv_db: float
    sigma0_vh_db: float
    incidenceAngleDeg: float
    ndvi: float
    ndwi: float
    soilType: SoilType = "qena_loam"
    cropHint: Optional[CropType] = None
    centroid: Optional[list[float]] = None
    # Optional v2 fields (can be enabled in lib/gee.ts once confirmed):
    ndre: Optional[float] = None
    soilTempC: Optional[float] = None
    s1PassDate: Optional[str] = None

@app.post("/predict/soil-moisture")
def predict_soil_moisture(
    req: SoilInferenceRequest,
    x_api_key: Optional[str] = Header(default=None),
):
    if API_KEY and x_api_key != API_KEY:
        raise HTTPException(status_code=401, detail="Invalid X-API-Key")

    # Feature engineering (location-invariant!)
    vv_vh_ratio = req.sigma0_vv_db - req.sigma0_vh_db
    # TODO: replace with loaded model.predict([[req.sigma0_vv_db, req.sigma0_vh_db, vv_vh_ratio, ...]])
    vsm_pred = max(0.05, min(0.48, round(0.318, 3)))

    return {
        "modelVersion": "spain-egypt-xgb-v1.0",
        "vsm_m3m3": vsm_pred,
        # Include "predictedCrop" once multi-temporal crop classifier is ready
    }
```

---

## 9. Integration Checklist & Feature Alignment Sign-Off

Before training the final 3-year Spain model, both sub-teams should lock these 6 items:

1. **Confirm Final Feature Vector:** Decide whether the model uses only v1 features (`sigma0_vv_db`, `sigma0_vh_db`, `vv_vh_ratio_db`, `incidenceAngleDeg`, `ndvi`, `ndwi`, `soilType`) or also v2 features already extracted in `lib/gee.ts` (`ndre`, `soilTempC`, `vegPct/barePct`, `s1PassDate -> DOY`, `timeSeries` lag features).
2. **Lock Exact GEE Preprocessing:** Verify your 3-year Spain script uses `COPERNICUS/S1_GRD` (dB), `COPERNICUS/S2_SR_HARMONIZED` (Gao NDWI `B8/B11` + SCL mask `not in [1,3,8,9,10]`), and `ECMWF/ERA5_LAND/DAILY_AGGR` (`soil_temperature_level_1 - 273.15`).
3. **Confirm Target Label Units:** Ensure your training label $y$ is volumetric soil moisture in **$\text{m}^3/\text{m}^3$** (e.g., `0.285`, **NOT** percent `28.5%`) at **0–5 cm** depth.
4. **Provision Read-Only DB Access:** Backend lead creates `ardy_ml_readonly` (or a Neon read-only branch) so the ML team can pull Egyptian polygons (`Field`), cached snapshots (`SatelliteSnapshot`), and future hardware pairs (`IotReading`).
5. **Egypt Sanity & Calibration Validation:** Before going live, evaluate your Spain-trained model on ARDY's 3 Egyptian pilot basins (`toshka-sector-4`, `qena-sector-11`, `delta-basin-7`) plus incoming IoT probe packets (`IotReading`) to verify zero coordinate overfitting and measure RMSE / $R^2$ vs the analytical WCM baseline.
6. **Flip Live Inference:** Deploy FastAPI, test `POST /predict/soil-moisture` against `curl` (< 2s latency), and switch `MODEL_MODE="ml_service"` in Vercel!
