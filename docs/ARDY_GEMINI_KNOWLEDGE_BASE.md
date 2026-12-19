# ARDY (أرضي) — Master Project Knowledge Base & Gemini Co-Pilot Context

> **Purpose of this Document:** Upload this file to a **Gemini chat** or **Gemini Gem** so Gemini has complete, engineering-grade knowledge of every discipline in the **ARDY (أرضي)** project for:
> 1. Writing authentic **LinkedIn posts** (English & Egyptian / Modern Standard Arabic)
> 2. Filling **accelerator, incubator, competition, and grant applications** (e.g., Flat6Labs, Falak, AUC Venture Lab, TIEC/ITIDA, Microsoft/Google for Startups, Hult Prize)
> 3. Drafting the **Al-Azhar University ECE Graduation Project Book (كتاب مشروع التخرج)** across all 5 engineering tracks (RF/Remote Sensing, AI/ML, IoT/Embedded, Cloud/Full-Stack, and Cybersecurity)
>
> **Last Updated:** December 2026 | **Security Note:** 100% secrets-free (no API keys, DB passwords, internal hostnames, or credentials).

---

## 0. Instructions for Gemini (How to Use This Knowledge Pack)

When helping AlMonther Abdulhafeez or the ARDY team:
- **Never fabricate metrics, users, revenue, or deployed hardware.** Use ONLY the verified numbers in this document. Always clearly distinguish between what is **built & live today**, what is **validated on public datasets (ISMN REMEDHUS)**, and what is **in progress / planned**.
- **Tone & Brand Voice:** Calm, grounded, engineering-first, deeply rooted in Egyptian agriculture and water security. Avoid generic AI hype ("revolutionary AI-powered game-changer", buzzword soup, fake urgency). Let real RF physics, real Sentinel-1/2 pixels, honest domain-shift challenges, and craft speak.
- **Egyptian Agronomic Authenticity:** Always use official Egyptian land units (**Feddan / فدان**, **Qirat / قيراط**, **m² / م²**) in farmer-facing or Egyptian copy — **never Hectares** in UI/farmer messaging (`1 feddan = 4,200.833 m² = 24 qirats`, `1 qirat ≈ 175.03 m²`).
- **Represent All 5 Engineering Tracks Fairly:** Whenever writing about the project for books, applications, or team spotlights, credit the full multidisciplinary ECE architecture: **Product/Full-Stack & GEE**, **AI/ML & Grounded LLM**, **Cybersecurity**, **Cloud & DevOps**, and **IoT/Embedded Hardware**.

---

## 1. Project Identity, Academic Context & Full 7-Member Team Roster

| Field | Verified Details |
|---|---|
| **Project Name** | **ARDY (أرضي)** — meaning *"My Land"* in Arabic |
| **Tagline** | *"Sense Deeper. Irrigate Smarter."* / *"استشعار أعمق. ريّ أدق لمصر."* |
| **One-Line Definition** | Active microwave remote sensing (Sentinel-1 C-Band SAR), physics-informed AI, and in-situ IoT precision agriculture platform for root-zone soil moisture estimation and Nile water conservation at 10 m resolution. |
| **Academic Institution** | **Al-Azhar University**, Faculty of Engineering (Qena), Department of Electrical Communications & Electronics (**ECE**), **Graduation Project Class of 2026** |
| **Academic Supervisor** | **Prof. Dr. Mohamed NourElDin Sha'ban** (**أ.د. محمد نور الدين شعبان**) |
| **Primary Production URL** | `https://ardy-proj.vercel.app` (Vercel Production) |
| **Azure Cloud Hosting** | `https://ardi-platform-g9achxhah4c5d4dc.westus3-01.azurewebsites.net` (Microsoft Azure App Service) |
| **Portfolio Case Study** | `https://almonther.studio/projects/ardy` (Interactive 4-Altitude Case Study & Media Showcase) |
| **GitHub Repositories** | Web Platform: `https://github.com/Ardy-Project/platform` (`ardy-ai`) • Unified ML & AI Microservice: `https://github.com/Ardy-Project/ml-service` |
| **Target Geography** | Egypt — Nile Delta alluvial clay (Kafr El-Sheikh, Beheira), Nile Valley alluvial loam (Qena), and desert reclamation mega-projects (Toshka, New Delta, East Owainat, Fayoum, Siwa). |

### Multidisciplinary Engineering Team (7 Al-Azhar ECE Engineers)
1. **AlMonther Abdulhafeez (المنذر عبد الحفيظ)** — *Product Designer & Software Engineer* (`almonther.studio`): Product design, UX architecture, 5-color design system, Next.js 16 + MapLibre GL platform (`ardy-ai`), GEE geospatial integration, Egyptian agronomy localization, and end-to-end delivery.
2. **Hasan Rada (حسن رضا)** — *AI & ML Engineer*: Machine learning model development, ISMN/GEE data pipelines, and predictive AI engineering (`ml-service` & `chatbot_ardy_ai`).
3. **Hamed Bassam (حامد بسام)** — *AI & ML Engineer*: Machine learning model training, algorithm development, feature engineering, and AI data pipelines.
4. **Mostafa Kamel (مصطفى كامل)** — *AI & ML Engineer*: ML model architecture, algorithmic optimization, validation protocols, and predictive AI systems.
5. **Mohammed Samir (محمد سمير)** — *Cybersecurity Engineer*: System security architecture, multi-day live penetration testing, session/vulnerability assessment, encrypted telemetry protocols, and multi-tenant data protection.
6. **Mohammed Sobhi (محمد صبحي)** — *Cloud Engineer*: Cloud infrastructure architecture, Microsoft Azure App Service & GitHub Actions OIDC CI/CD pipelines, Dockerized microservices hosting, standalone Next.js server builds, and scalable cloud environments.
7. **Yousef Hussien (يوسف حسين)** — *IoT & Embedded Systems Engineer*: Custom ECE PCB design, 70 MHz 3-tine FDR dielectric soil moisture probes, and Wi-Fi / LoRaWAN / Cellular telemetry firmware syncing directly to ARDY's backend & database.

---

## 2. The Problem, National Strategic Context & The 4-Altitude Story

### Egypt's Agricultural Water Challenge
- **Water Scarcity:** Agriculture consumes **80–85%** of Egypt's total Nile water quota (~55.5 billion m³/year supporting 110M+ people) under intensifying upstream hydrological pressures and arid heat.
- **Flood Irrigation Waste:** Traditional schedule-based flood irrigation wastes **15–30%** of applied water while leaving crops stressed between cycles.
- **Nile Delta Soil Salinization:** In poorly drained Delta basins (Kafr El-Sheikh, Beheira), over-irrigation pushes saline groundwater tables upward into root zones, degrading historic alluvial farmland.
- **Desert Mega-Project Economics:** Reclaimed desert schemes (Toshka, New Delta, East Owainat) operate in hyper-arid sand where every cubic meter pumped must maximize yield-per-drop.

### Why Existing Approaches Fail Alone
- **Optical-only satellites (NDVI platforms):** Blinded by clouds, haze, and Khamasin dust storms, and only reveal leaf discoloration *after* water stress has already damaged yield. They cannot measure subsurface soil moisture beneath a dense crop canopy or dry sand crust.
- **Hardware-only IoT sensors:** Deploying dense sensors on every feddan is cost-prohibitive for Egyptian farms, vulnerable to plowing damage, and provides only single-point readings.

### ARDY's 4-Altitude Storytelling Framework *(Used in Portfolio, Pitch Film & Architecture)*
1. **Altitude 01 — `693 km · Orbit` (Active Microwave Remote Sensing & GEE):** Copernicus Sentinel-1 C-Band SAR (5.405 GHz, $\lambda = 5.55$ cm) pierces clouds and dust to measure soil dielectric contrast, fused with Sentinel-2 L2A (NDVI, Red-Edge NDRE, NDWI, SCL cloud mask) and ECMWF ERA5-Land thermal data at **10 m** resolution — **0% mock data**.
2. **Altitude 02 — `Cloud · ML & AI` (Unified Dockerized FastAPI Microservice):** Physics-informed residual ML ensemble trained on **1,858 real ISMN + GEE probe pairs**, conformal uncertainty bounds, 6-day dry-down forecasting, and the grounded **Ask ARDY** Egyptian-Arabic agronomy assistant.
3. **Altitude 03 — `Web · Multi-Tenant Cloud` (Next.js 16 + MapLibre + Neon PostGIS + Azure/Vercel):** Production geospatial SaaS with Neon Auth multi-tenancy, live polygon drawing, GPS tracking, guided onboarding tour, and strict cybersecurity controls across Vercel and Azure App Service.
4. **Altitude 04 — `0 m · Root Zone` (Egyptian Agronomy & Wi-Fi/LoRaWAN IoT Calibration):** Official Egyptian **Feddan · Qirat · m²** units, **17 local crops**, and real **Wi-Fi / LoRaWAN soil moisture probes** streaming directly to our server & database to calibrate regional WCM $(C, D)$ drift.

---

## 3. RF & Microwave Physics + Earth Observation Pipeline (`lib/wcm.ts`, `lib/gee.ts`)

### 3.1 Core Electromagnetic & Inversion Equations
1. **Radar Equation for Distributed Agricultural Targets (Sentinel-1 C-Band, $f_0 = 5.405\text{ GHz}, \lambda = 5.55\text{ cm}$):**
   $$P_r = \frac{P_t \cdot G^2 \cdot \lambda^2 \cdot \sigma^0 \cdot A_{\text{res}}}{(4\pi)^3 \cdot R^4}$$
2. **Bulk Complex Dielectric Permittivity (Topp / Hallikainen C-Band Polynomial):**
   $$\varepsilon' = 3.03 + 9.3 m_v + 146.0 m_v^2 - 76.7 m_v^3, \qquad \varepsilon'' = 0.35 + 24.5 m_v$$
   *(Dry soil minerals $\varepsilon_{\text{dry}} \approx 3\text{–}5$ vs. liquid water $\varepsilon_{\text{water}} \approx 80 + j30$ — a >20× contrast driving microwave sensitivity.)*
3. **Fresnel Normal Power Reflection & C-Band Penetration Skin Depth:**
   $$R_0 = \left|\frac{1 - \sqrt{\varepsilon^*}}{1 + \sqrt{\varepsilon^*}}\right|^2, \qquad \delta_{\text{cm}} = \text{clamp}\!\left(\frac{5.55}{\sqrt{0.36\,\varepsilon'}},\, 1.1,\, 5.4\right)$$
4. **Leaf Area Index (LAI) from Sentinel-2 NDVI (Baret & Guyot Semi-Empirical Model):**
   $$\text{LAI} = -\frac{1}{0.58}\ln\!\left(\max\!\left(0.06,\, \frac{0.94 - \text{NDVI}_{\text{clip}}}{0.85}\right)\right)$$
5. **Water Cloud Model (Attema & Ulaby) v1.1 with Empirical Incidence-Angle Normalization:**
   - Auditing 1,858 real REMEDHUS 0–5 cm pairs revealed significant orbit-angle bias across Sentinel-1 ascending/descending passes (`30°–45°`). Empirically deriving $\theta_{\text{ref}} = 38.0^\circ$, $\beta = -0.142\text{ dB/deg}$ delivered a **`+14%` correlation lift** before ML even ran:
   $$\tau^2 = \exp(-2 \cdot B \cdot V_2 \cdot \sec\theta_i), \qquad \sigma^0_{\text{veg}} = A \cdot V_1 \cdot \cos\theta_i \cdot (1 - \tau^2)$$
   $$\sigma^0_{\text{soil}} = \frac{\sigma^0_{\text{total}} - \sigma^0_{\text{veg}}}{\tau^2}, \qquad \sigma^0_{\text{soil},38^\circ} = \sigma^0_{\text{soil,dB}} - \beta(\theta_i - 38^\circ), \qquad m_v = \frac{\sigma^0_{\text{soil},38^\circ} - C}{D}$$

#### Baseline Egyptian Soil WCM Profiles (`lib/wcm.ts` & `ml-service/features.py`)
| Soil Profile | Region | $A$ | $B$ | $C$ (dB) | $D$ (dB / m³/m³) | PWP | Field Capacity | Texture Prior (Sand / Clay) |
|---|---|---|---|---|---|---|---|---|
| `toshka_sand` | Toshka / Desert Reclamation | `0.0012` | `0.091` | `-18.2` | `26.5` | `0.145` | `0.340` | `82%` / `8%` |
| `qena_loam` | Qena / Nile Valley Loam | `0.0016` | `0.115` | `-15.6` | `24.8` | `0.180` | `0.400` | `36%` / `20%` |
| `delta_clay` | Nile Delta Coastal Clay | `0.0018` | `0.128` | `-14.8` | `22.0` | `0.220` | `0.460` | `19%` / `48%` |

6. **Agronomy & Irrigation Depth Calculations:**
   - **Target Root-Zone Moisture (250 mm effective depth):** $m_{v,\text{target}} = \text{PWP} + 0.68(\text{FC} - \text{PWP})$; irrigation depth $(\text{mm}) = \max(0, m_{v,\text{target}} - m_v) \times 250$ (triggered when below target by $> 0.015$, clamped `4–38 mm`).
   - **Total Parcel Water Volume ($\text{m}^3$):** $\text{Volume}_{\text{m}^3} = \text{Irrigation}_{\text{mm}} \times \frac{\text{Area}_{\text{m}^2}}{1000}$.
   - **Soil Matric Tension (kPa):** `15 kPa` at FC up to `90–120 kPa` near/below PWP.
   - **Crop Stress Index (0–100):** Combines root-zone moisture deficit (or excess waterlogging above FC) with Sentinel-2 NDWI canopy hydration deficit.

### 3.2 Live Google Earth Engine Pipeline (`lib/gee.ts`)
- **Live Collections Fused:** `COPERNICUS/S1_GRD` (IW VV/VH + incidence angle), `COPERNICUS/S2_SR_HARMONIZED` (L2A with SCL cloud/shadow mask, NDVI, Red-Edge NDRE, NDWI, veg/bare land-cover %), and `ECMWF/ERA5_LAND/HOURLY` (0–7 cm soil temperature °C).
- **Canopy-Decoupled 10 m Map Tiles:** Smooth (speckle-filtered) and Raw 10 m XYZ raster tiles apply WCM canopy attenuation decoupling pixel-by-pixel inside GEE, constrained to field bounding boxes (`minzoom: 8, maxzoom: 15`) with transparent expired-token auto-refresh and graceful 503 resilience.
- **Caching & Fast Re-Scoring:** 90-minute Neon Postgres `SatelliteSnapshot` cache keyed by `(fieldId, s1PassDate, modelSource)`, global single-flight deduplication on demo presets, and **Option B fast cached re-scoring** (re-scores cached GEE radar/optical features through FastAPI ML in milliseconds with zero extra GEE calls).

---

## 4. Deep Dive — Machine Learning & Grounded AI Layer (`ml-service` — Hasan, Hamed & Mostafa)

### 4.1 Physics-Informed Domain-Adapted ML Architecture (`features.py`, `train_ardy_ml.py`, `main.py`)
- **Zero Train-Serve Skew:** Single shared `features.py` module powers both offline training and live FastAPI inference (`POST /predict/soil-moisture`).
- **Strict Location-Invariance for Cross-Country Domain Transfer (Spain → Egypt):**
  - **Zero** `lat`/`lon`, station IDs, or European rainfall calendars — forcing the model to learn universal microwave-dielectric physics rather than memorizing Spanish geography.
  - Uses **local 60-day thermal anomaly (`soil_temp_anom_60d`)** instead of absolute temperature for soil moisture estimation so Spain's cold rainy winters don't bias warm irrigated Egyptian fields.
  - For the **6-day dry-down forecast (`FORECAST_FEATURE_COLUMNS`, 21 features)**, explicitly adds **absolute `soil_temp_c`** because surface heat physically governs evapotranspiration (ET) drying rate!
- **Exact 20-Feature Physical + Causal Delta-SAR Vector (`FEATURE_COLUMNS`):**
  1. *Angle-Normalized SAR & Physics (7):* `sigma0_vv_38`, `sigma0_vh_38`, `vv_vh_ratio_db`, `incidence_angle_deg`, `tau_squared`, `sigma0_soil_38`, `vsm_wcm_baseline`.
  2. *Optical & Thermal (6):* `ndvi`, `ndwi`, `ndre`, `veg_pct`, `bare_pct`, `soil_temp_anom_60d`.
  3. *Soil Texture Priors (2):* `sand_pct`, `clay_pct`.
  4. *Causal Temporal Delta-SAR (5 — strictly past/current passes, zero future leakage; cancels static field plowing roughness!):* `delta_s0_soil_prev`, `s0_soil_anom_60d`, `s0_soil_rel_idx` (90-day min-max relative backscatter index), `delta_ndvi_prev`, `delta_ndwi_prev`.
- **Physics-Residual Ensemble Blend (`models/ardy_tier1_bundle.joblib`):**
  Predicts the physical residual $\Delta m_v = m_{v,\text{true}} - m_{v,\text{WCM v1.1}}$ so predictions never explode on unseen arid fields:
  - **55% Ridge Regression:** `SimpleImputer(median)` → `StandardScaler` → `Ridge(alpha=80.0)`
  - **30% Random Forest:** `220` trees, `max_depth=7`, `min_samples_leaf=18`, `max_features=0.65`
  - **15% HistGradientBoosting:** `max_iter=160`, `lr=0.04`, `max_depth=4`, `max_leaf_nodes=12`, `min_samples_leaf=30`, `l2_regularization=6.0`
- **Uncertainty & Proactive Forecasting:**
  - **Split-Conformalized Quantile Intervals (`P10`–`P90`):** Uses `conformal_pad_80` calibrated on out-of-fold unseen-station errors to output honest `[P10, P90]` bounds and a calibrated **Confidence %** score.
  - **6-Day-Ahead Dry-Down Model:** Predicts physical moisture change $\Delta m_v(t+6\text{d})$ over consecutive `4–9` day Sentinel-1 pass gaps and classifies **Irrigation Urgency** (`drainage_watch` / `urgent` / `schedule` / `hold`).
  - **Vectorized Time-Series Consistency:** `build_timeseries_feature_rows()` scores all historical passes in the 90-day `timeSeries` through the exact same ML ensemble so headline VSM and historical charts match seamlessly.

### 4.2 Verified Scientific Validation Benchmarks (`models/evaluation_report.json`)
Evaluated on **1,858 real matched 0–5 cm probe-satellite pairs** across **18 stations** (ISMN `REMEDHUS`, Spain) under **zero-leakage** protocols:

| Validation Protocol | Analytical WCM v1.1 | ARDY Tier 1 ML Ensemble | Engineering Takeaway |
|---|---:|---:|---|
| **Spatial Unseen Fields (5-Fold `GroupKFold`, `n = 1,824`)** | RMSE `0.0920` • MAE `0.0705` • Bias `+0.0142` | **RMSE `0.0828`** • **MAE `0.0629`** • **Bias `+0.0005`** | `-10%` RMSE & near-zero bias (`Ridge` alone: `0.0823`) |
| **Per-Soil Unseen: Loam (`qena_loam`, `n = 1,182`, 11 stations)** | — | **RMSE `0.0552`** • **MAE `0.0433`** • **$r = 0.584$** • **$R^2 = 0.335$** | Strong unseen-field performance on semi-arid loam |
| **Per-Soil Unseen: Clay (`delta_clay`, `n = 642`, 7 stations)** | — | RMSE `0.1178` • MAE `0.0989` | Under-sampled clay roughness motivates global ISMN expansion |
| **Temporal Forward Split (`Train 2023 → Test 2024`, `n = 916`)** | RMSE `0.0927` • $r = 0.352$ • $R^2 = -0.090$ | **RMSE `0.0734`** • **$r = 0.573$** • **$R^2 = 0.317$** • Bias `-0.0002` | `-20.8%` RMSE on unseen future agricultural year |
| **Irrigation Alert Classification (2024)** | Acc `65.1%` • F1 `0.722` | **Acc `75.0%`** • **F1 `0.814`** | **`+9.9%` accuracy / `+0.092` F1** on farmer irrigation alerts |
| **Conformal `P10–P90` Uncertainty** | N/A | **Coverage `75.8%`** • Mean half-width `±0.092 m³/m³` | Honest uncertainty displayed in Field Insights |
| **6-Day Dry-Down Forecast (`n = 1,509`)** | N/A | End-to-end RMSE `0.0790` • **Delta-oracle RMSE `0.0288`, $r = 0.939$, $R^2 = 0.879$** | High-fidelity modeling of 6-day moisture drying dynamics |
| **IoT-Calibrated Benchmark (Local Probe Fusion)** | `0.0920` uncalibrated | **RMSE `0.0416 m³/m³`** *(with in-situ probe calibration)* | Approaches **NASA SMAP's `0.040 m³/m³`** global scientific benchmark |

#### Verified Egypt Pilot Sanity Checks (`evaluation_report.json`)
- **`qena-sector-11` (Qena Loam, Wet):** WCM `0.312` → ML **`0.304 m³/m³`**, 6d forecast `0.289` (`-0.014`), Urgency: **Hold**.
- **`Hassan_test` (Delta Clay):** WCM `0.288` → ML **`0.329 m³/m³`**, 6d forecast `0.312` (`-0.017`), Urgency: **Schedule**.
- **`toshka-sector-4` (Toshka Sand, Dry):** WCM `0.189` → ML **`0.159 m³/m³`**, 6d forecast `0.157` (`-0.002`), Urgency: **Urgent**.

#### Active Global ISMN Expansion Playbook (`ML_TEAM_EXPANSION_PLAYBOOK.md`)
- Automated global extractor (`scripts/extract_ismn_global.py`) + multi-CSV auto-merge trainer (`train_ardy_ml.py`) ready for Hasan, Hamed & Mostafa to expand from 18 stations to **80–150+ arid/semi-arid stations** across **`OZNET` (Australia)**, **`SCAN` / `TXSON` / `USCRN` (SW USA desert sand & loam)**, **`AMMA-CATCH` / `DAHRA` (arid Africa)**, **`VALENCIA` / `BARDENAS` (Spain)**, and **`SMOSMANIA` (France)**.
- Post-expansion targets: Unseen-field RMSE **`≤ 0.060 m³/m³`**, future-year RMSE **`≤ 0.055 m³/m³`**, Irrigation Alert F1 **`≥ 0.88`**, live Confidence **`≥ 70%`**, and `2,000+` real desert-sand rows.

### 4.3 Field-Aware Grounded AI Agronomist (`chatbot_ardy_ai` + `ArdyAssistantDrawer.tsx`)
- **Modular 5-File Router Mounted Inside Unified `ml-service`:**
  - `field_context.py`: Typed Pydantic schemas (`FieldInfo`, `Telemetry`, `IotReadingContext`, `HistoryMessage`).
  - `field_summary.py`: Deterministically computes human-verified facts in Python before calling the LLM (moisture % position between PWP and FC, tension, soil temp, 6-day forecast & urgency, last 5 satellite pass trend, total irrigation volume in m³, real `[measured]` IoT comparisons, stale-pass >14d and cloud >30% warnings).
  - `glossary.py` & `system_prompt.py`: Translates technical radar/optical indices into plain **Egyptian Arabic** (e.g., `NDVI` → *مؤشر الخضرة*, `PWP` → *نقطة الذبول*, `P10/P90` → *أقل/أعلى تقدير للرطوبة*) and enforces strict **anti-hallucination guardrails**:
    - Never recomputes platform math or fabricates missing data (`null` ≠ `0`).
    - Never invents irrigation hours, liters, fertilizer doses, or crop disease diagnoses.
    - Explicitly tags any general agronomic principle with *"نصيحة عامة (مش مبنية على بيانات أرضك):"* separated from field-specific telemetry.
  - `router.py` & `memory.py`: Calls **Groq (`openai/gpt-oss-120b`)** (`30s` timeout, `2` retries), verified by `X-API-Key`, supporting Next.js Neon Postgres persistence (`skip_memory_write: true`) or standalone Postgres/SQLite fallback.
- **Known Integration Polish Item (Next Sprint):** Expand `CropType` Literal in `ml-service/main.py` from the original 5 crops to match all 17 Egyptian crops added in `ardy-ai`.

---

## 5. Deep Dive — Cloud Infrastructure & DevOps Layer (Mohammed Sobhi)

### 5.1 Multi-Cloud Production Deployment Architecture
- **Primary Hosting — Vercel (`https://ardy-proj.vercel.app`):**
  - Next.js 16.4.6 (`Turbopack`, `cacheComponents`, `partialPrefetching`) deployed automatically on pushes to `main`.
  - Uses `@vercel/functions` `attachDatabasePool(pool)` in `lib/db.ts` for Fluid Compute graceful connection draining alongside `node-postgres` (`pg`) + `@prisma/adapter-pg`.
- **Secondary / Enterprise Cloud — Microsoft Azure App Service (`Ardi-platform`, `westus3`):**
  - Automated **GitHub Actions CI/CD** (`.github/workflows/main_ardi-platform.yml`) triggered on `main` pushes and manual `workflow_dispatch`:
    - **Build Job (`ubuntu-latest`, Node `22.x`):** Runs `npm ci` (triggering `postinstall: prisma generate`) → `npm run build` with Next.js **`output: "standalone"`** → packages minimal self-contained `deploy/` bundle (`server.js` + `.next/static` + `public/`) without bloating runtime with full `node_modules`.
    - **Deploy Job (Passwordless OIDC):** Authenticates via **Azure Federated Identity (`azure/login@v2` with `id-token: write` — zero stored publish passwords)**, dynamically queries the App Service resource group via Azure CLI, configures startup command `node server.js`, and deploys via `azure/webapps-deploy@v3`.
  - Registered in Neon Auth Trusted Domains alongside Vercel so both clouds share the same `production` auth & database cleanly.
- **Containerized ML & AI Microservice (`ml-service/Dockerfile`):**
  - Lightweight `python:3.12-slim` container packaging `main.py`, `features.py`, `models/ardy_tier1_bundle.joblib`, and `chatbot_ardy_ai/`, serving `uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}` with configurable `ALLOWED_ORIGINS` CORS — ready for Azure Container Apps, Google Cloud Run, or Render.
- **Serverless Database Operations — Neon Lakebase Postgres + PostGIS:**
  - Pooled (`-pooler`) runtime connection + direct unpooled URL for Prisma migrations (`prisma/schema.prisma`).
  - Branch-first policy declared in `neon.ts` (`auth: true`, 7-day auto-expire TTL on non-default preview branches).
  - Proven **Point-in-Time Restore (PITR)** recovery workflow: successfully recovered 14 fields + 31 satellite snapshots from a temporary PITR branch into `production` with zero downtime.

---

## 6. Deep Dive — Cybersecurity & Multi-Tenant Architecture (Mohammed Samir)

### 6.1 Implemented Security Controls Across the Stack
1. **Authentication & Cookie-First Session Architecture (`@neon/auth@0.8.2`):**
   - Managed Better Auth backed by Postgres `neon_auth.user` & `neon_auth.session` tables.
   - **Same-origin cookie proxy (`/api/auth/[...path]`):** Browser never stores bearer tokens in `localStorage` and never makes cross-origin credentialed auth calls.
   - **Two-cookie session model:**
     - `HttpOnly` + `Secure` opaque `session_token` verified against Postgres `neon_auth.session`.
     - Short-lived `session_data` cache cookie signed with **HS256 JWT (`jose`)** using 32-byte `NEON_AUTH_COOKIE_SECRET` (300s TTL) — rejects any tampered or expired payload.
   - **Origin & CSRF Defense:** Neon Auth Trusted Domains strictly whitelist only authorized HTTPS origins (Vercel + Azure), blocking cross-origin sign-in (`Invalid origin`) and unauthorized OAuth callbacks (`HTTP 403`).
2. **Strict Multi-Tenant Authorization & IDOR Prevention:**
   - Next.js 16 edge proxy (`proxy.ts`) gates private routes (`/account`, future `/admin`), while **every API route independently runs `await getServerSession()`** server-side.
   - Client-supplied `ownerId`, `isPreset`, or `role` flags are **never trusted** (`lib/auth/admin.ts` resolves Superadmin strictly server-side from `SUPERADMIN_EMAILS` / verified role).
   - Every field and chat query scopes strictly by `ownerId = session.user.id` (or `isPreset = true` read-only demo fields). Unauthorized field lookups return **`404 Not Found`** (never `403`) to prevent resource-ID enumeration.
   - **Fail-Closed Production Persistence (`lib/repository.ts`):** Shared `/tmp` JSON fallback is disabled when `NODE_ENV === "production"` so multi-tenant data can never leak across serverless invocations.
3. **Cryptographic Anti-Abuse & Resource Quota Guardrails (`lib/auth/rate-limit.ts`, `lib/auth/quotas.ts`):**
   - **Guest 3-Turn Chat Cookie (`ardy_demo_chat_v1`):** `HttpOnly`, `SameSite=Lax`, `Secure` (prod), signed with **HMAC-SHA256** and verified using **`crypto.timingSafeEqual`** (preventing timing side-channel attacks); guests trigger **0 Neon DB writes**.
   - **Quota & DoS Guardrails:** Centralized `getUserEntitlements()` enforces per-user private field cap (`10`), polygon area cap (`5,000 ha` ≈ `11,900 feddans`), polygon vertex bounds (`3–500`), 10-minute `forceRefresh` cooldown, daily live GEE scan cap (`25/day`), daily AI message cap (`50/day`), global single-flight GEE cache locking, and per-IP sliding-window rate limiting.
4. **Web, Service-to-Service & Secret Hygiene:**
   - **Open-Redirect Prevention (`sanitizeRedirectPath` in `lib/auth/client.ts`):** Blocks protocol-relative URLs (`//evil.com`), backslashes, external origins, and `/auth/` loops on `?redirectTo=`.
   - **Parameterized ORM Queries:** Prisma prevents SQL injection across all Postgres & PostGIS operations.
   - **Service & Gateway Authentication:** Server-side `X-API-Key` protects FastAPI (`/predict/soil-moisture`, `/chat`); `X-ARDY-Webhook-Secret` authenticates `POST /api/iot/ingest` with strict `fieldId` validation (zero silent fallback to another tenant's field).
   - **Zero Information Disclosure:** `/api/system/status` never exposes DB vendors, branch names, or GCP accounts; `/api/chat` and UI offline banners never expose internal env-var names; `.gitignore` + pre-commit scanning block `.env*`, private keys, and GCP JSON files.

### 6.2 Live Penetration Testing & Next Security Hardening Sprint
- **Live Pen-Testing:** Mohammed Samir conducted multi-day live penetration testing against the deployed platform, validating the transition from pre-auth open state to Neon Auth `HttpOnly` signed sessions and multi-tenant isolation.
- **Scheduled Hardening Backlog:**
  1. Add explicit HTTP security headers in `next.config.ts` (`Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`).
  2. Replace Neon's dev shared Google OAuth & shared SMTP with ARDY's dedicated production Google Cloud OAuth credentials and custom SMTP domain before wide public launch.
  3. Upgrade per-IP sliding-window rate limiter from in-memory serverless `globalThis` to distributed Redis/Upstash for strict global rate limiting across cloud instances.
  4. Review/tune `sessionDataTtl` (`300s` default) based on session revocation SLA requirements.

---

## 7. Deep Dive — IoT Hardware & Ground-Truth Calibration Layer (Yousef Hussien)

- **Embedded Sensing Design:** Custom Al-Azhar ECE PCB nodes paired with **70 MHz 3-tine stainless steel FDR dielectric probes** measuring volumetric moisture (`vsmIot`), bulk permittivity (`ε'`), soil temperature (`°C`), electrical conductivity / salinity (`dS/m`), and battery telemetry.
- **Dual Connectivity Support:**
  - **Wi-Fi Direct Sync:** Field soil sensors connecting over Wi-Fi straight to ARDY's backend API (`POST /api/iot/ingest`) and Neon PostGIS database for immediate real-time ingestion.
  - **LoRaWAN 868.1 MHz / NB-IoT / MQTT Webhook Bridge:** Authenticated via `X-ARDY-Webhook-Secret` header for remote desert reclamation basins (Toshka, Qena, Delta).
- **Zero-Mock Policy & Automated Calibration (`/app/iot`):**
  - Displays **zero synthetic or fabricated readings** — transparently shows awaiting-hardware status and the live gateway cURL contract when 0 physical packets have arrived.
  - Automatically matches each incoming probe reading to the parcel's latest real Sentinel-1 pass and solves Ordinary Least Squares / Ridge drift calibration:
    $$\arg\min_{(C, D)} \left\| m_{v,\text{radar}}(C, D) - m_{v,\text{IoT}} \right\|^2$$
  - Demonstrated calibration potential reducing soil moisture RMSE down to **`0.0416 m³/m³`** (right beside NASA SMAP's `0.040 m³/m³` global accuracy benchmark).

---

## 8. Product Design System, Egyptian UX & Showcase Media Assets (AlMonther Abdulhafeez)

### 8.1 Strict 5-Color ARDY Brand System (`docs/DESIGN_SYSTEM.md`, `components/ui/ArdyUI.tsx`)
- **Official Brand Board (`public/brand-board.png`):** **Cream** `#f9f4ee` (canvas), **White** `#ffffff` (elevated light cards), **Sage** `#c2d6c8` (soft tints & borders), **Nile Teal** `#3c756f` (icons, links, primary hover), **Deep Pine** `#00292d` (ink, light primary buttons, active tabs, selected fields), **Leaf Lime** `#c3db5f` (flat dark-map buttons, active tab icons, selected field subtext, map data legends), **Semantic Danger** `#b44335`.
- **Zero-AI-Slop Craft:** Zero pulsing/glowing dots, zero decorative `LIVE`/`AI`/`ADMIN` pill clutter, zero `//` sci-fi headers, no harsh dark card slabs on light pages, oklab shimmer `ArdySkeleton` loaders everywhere instead of circular spinners, calm editorial auth pages with bespoke Nile Valley artwork (`public/ardy-auth-visual.jpg`).
- **Egyptian Localization (Direct Supervisor Notes from Prof. Dr. Mohamed NourElDin Sha'ban):**
  - **Egyptian Land Units Only (`lib/egypt-agronomy.ts`):** Feddan (`فدان`), Qirat (`قيراط`), Square Meter (`م²`) across every map, sidebar, drawing preview, Crop Mix chart, account quota, and API error — zero Hectares in UI.
  - **17 Bilingual Egyptian Crops:** Berseem/Clover (`برسيم`), Tomatoes (`طماطم`), Wheat (`قمح`), Corn (`ذرة`), Rice (`أرز`), Cotton (`قطن`), Sugarcane (`قصب السكر`), Potatoes (`بطاطس`), Onions (`بصل`), Fava Beans (`فول بلدي`), Sugar Beet (`بنجر السكر`), Citrus (`موالح`), Mango (`مانجو`), Date Palms (`نخيل البلح`), Grapes (`عنب`), Olives (`زيتون`), and Unassigned (`غير محدد`).
  - **GPS Current Location (`My location / موقعي`):** Geodesic GPS accuracy halo + flat ARDY marker on both Field Console (`/app`) and Field Insights (`/app/insights`) maps.
  - **Inline Edit Field Everywhere:** Prominent `Edit field` action in both `/app` toolbar and `/app/insights` inspector card (auto-reanalyzes on soil/crop change).
  - **First-Time Guided Onboarding Tour (`ArdyTourGuide.tsx`):** Zero-dependency native `popover="manual"` + CSS Anchor Positioning (`@position-try` viewport fallbacks, reduced-motion compliant, bilingual EN/AR) guiding visitors through **Live Feed → Launch Field Console → Field Insights**, replayable anytime.

### 8.2 Visual Showcase & Pitch Media Assets Already Produced
- **Extended 80-Second ARDY Launch Film Kit (Google Flow / Veo 3.1):** 10-scene aerospace-documentary storyboard (`0:00–1:20`) with full Arabic (MSA) and English narration scripts and 7 crisp `1920×1080` real UI/logo ingredient plates covering Orbit → Sentinel-1/2 → 1,858-Sample ML → Qena 10 m Heatmap → Feddan/17-Crop Console → Ask ARDY AI → Wi-Fi Soil Sensors → IoT Calibration (`0.0416` vs NASA SMAP) → Multi-Tenant Cloud → Official `أرضي | ARDY` radar lockup.
- **Interactive Portfolio Case Study (`almonther.studio/projects/ardy`) & Google Vids Walkthrough (`48.5s`):** Live 4-altitude interactive breakdown, high-res gallery, and ship milestones ready to share with accelerators, judges, and recruiters.

---

## 9. Chronological Engineering Journey (Real Challenges Solved)

*(Prime material for LinkedIn posts and the Graduation Book's Engineering Challenges & Solutions section.)*
1. **Canopy Attenuation Distortion in VSM Map Tiles:** Embedded pixel-level WCM canopy decoupling directly inside Google Earth Engine raster expressions so dense foliage doesn't distort soil moisture colors.
2. **Sentinel-1 Orbit Incidence-Angle Bias:** Discovered `~2 dB` backscatter drift across `30°–45°` orbits; empirically calibrated $\beta = -0.142\text{ dB/}^\circ$ at $\theta_{\text{ref}} = 38^\circ$ across 1,858 REMEDHUS pairs (`+14%` correlation lift).
3. **Headline vs. History Consistency & Fast Cached Re-Scoring:** Vectorized ML inference across all 90-day historical passes and added Option B cached re-scoring so ML switches happen in milliseconds with zero extra GEE calls.
4. **GEE HTTP 503 Tile Storms & Expired Map Tokens:** Fixed via bbox-constrained tile sources, native zoom-15 capping (10 m resolution + smooth WebGL over-zoom), and transparent token-expiry auto-retry.
5. **Unifying ML & Chatbot Services + Fixing 6-Day Forecast Blindness:** Merged two Python repos into one Dockerized `ml-service` FastAPI container, grounded the 6-day ML outlook + pass trend + IoT readings deterministically in `field_summary.py`, and synced multi-turn chat to Neon Postgres.
6. **Zero-Downtime Neon PITR Data Recovery:** Recovered 14 legacy fields + 31 cached snapshots cleanly via a temporary Neon Point-in-Time Restore branch into `production`.
7. **Eliminating Design Drift & Landing GPU Bloat:** Locked in the 5-color `DESIGN_SYSTEM.md` + `ArdyUI.tsx` kit, softened harsh dark slabs on light pages, replaced circular spinners with oklab skeletons, and removed the heavy Three.js 3D landing section so live Sentinel-1/2 `FieldMonitor` takes center stage.
8. **Multi-Cloud Azure App Service + Neon Auth Debugging:** Resolved Azure `Invalid origin` & Google `HTTP 403` by auditing the active production Neon project vs. a secondary project, adding Azure's origin to Neon Trusted Domains without disturbing Vercel, and building `/api/system/status` DB health diagnostics.
9. **Faculty Agronomy Localization Sprint:** Implemented Prof. Dr. Mohamed NourElDin Sha'ban's review in full — removed Hectares in favor of Feddan/Qirat/m², expanded to 17 Egyptian crops (including Berseem & Tomatoes), added GPS `My location` on both maps, and made `Edit field` accessible everywhere.

---

## 10. Current Status vs. Upcoming Roadmap

### Shipped & Live Today
- Live bilingual (EN/AR RTL) web platform on **Vercel** (`https://ardy-proj.vercel.app`) + **Azure App Service** CI/CD (`output: "standalone"`, OIDC deploy).
- Live Sentinel-1 SAR + Sentinel-2 L2A + ERA5-Land GEE pipeline + WCM v1.1 + smooth/raw 10 m heatmaps.
- Multi-tenant **Neon PostGIS + Neon Auth** (Email/Password + Google OAuth), Public Demo sandbox (17 live fields), Superadmin demo CRUD, and centralized quota guardrails.
- Unified Dockerized Python **`ml-service`** (Tier 1 ML ensemble, conformal uncertainty, 6-day forecast, grounded Groq AI assistant) verified end-to-end locally and ready for cloud container hosting.
- Wi-Fi / LoRaWAN IoT ingestion webhook (`POST /api/iot/ingest`) & zero-mock OLS $\arg\min_{(C,D)}$ calibration dashboard.
- 5-color Design System, Egyptian units (`فدان / قيراط / م²`), 17 crops, GPS indicator, Edit Field everywhere, and native Popover onboarding tour.

### Immediate Next Milestones (Pre-Graduation Defense)
1. **Cloud Hosting of Unified `ml-service` FastAPI & Azure DB Sync:** Deploy the Dockerized FastAPI container publicly (Azure Container Apps / Render / Cloud Run), switch production `MODEL_MODE="ml_service"`, align `CropType` Literal in `ml-service/main.py` to all 17 crops, and finish Azure `DATABASE_URL` verification so live ML forecasts & Ask ARDY chat run 24/7 across both clouds.
2. **Global ISMN Dataset Expansion & Model v2 (AI/ML Team):** Expand from 18 Spain stations to **80–150+ arid/semi-arid stations** (`OZNET`, `SCAN`, `TXSON`, `AMMA-CATCH`, `DAHRA`, `VALENCIA`, `USCRN`) to add desert sand & clay coverage and push unseen-field RMSE **`≤ 0.060 m³/m³`** and Confidence **`≥ 70%`**.
3. **Physical Wi-Fi / LoRaWAN Field Trials (IoT Team):** Deploy custom 70 MHz FDR probes on Egyptian pilot parcels and stream live ground truth into `/api/iot/ingest` to calibrate Egyptian $(C, D)$ coefficients live.
4. **Cybersecurity Hardening & Pen-Test Sign-Off (Cybersecurity Team):** Add explicit HTTP security headers (`CSP`, `HSTS`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`) in `next.config.ts`, switch Neon Auth to production Google OAuth & custom SMTP, and finalize security audit report.
5. **Graduation Project Book & Senior Defense:** Complete all 8 chapters (below) with real equations, architecture diagrams, ablation tables, PCB schematics, threat model, and pilot field studies.

### Post-Graduation SaaS Phase (`docs/AUTH_MULTITENANT_SAAS_PLAN.md`)
- **`/admin` Control Plane:** User directory, tier overrides, demo showcase ordering, GEE/LLM cost observability, and cron snapshot pre-warming.
- **SaaS Monetization (`UserSubscription` + `UsageLedger`):**
  - **Free (Starter):** Up to 3 private fields, 15 AI msgs/day, 5 live scans/day.
  - **Pro Farmer:** Up to 25 fields, 200 AI msgs/day, up to 10 IoT probes, PDF irrigation reports & WhatsApp/email irrigation alerts.
  - **Agribusiness / Enterprise:** Unlimited fields & probes, multi-seat Organizations (Neon Auth Org plugin), API access & SLAs.
- **Egypt + Global Payment Rails:** **Paymob / Fawry / InstaPay** (EGP) + **Stripe** (USD/EUR).

---

## 11. Accelerator / Competition / Grant Form-Fill Cheat Sheet

- **1-Line Pitch:** ARDY (أرضي) helps Egyptian farms cut irrigation water waste by 15–30% by fusing all-weather Sentinel-1 satellite radar, physics-informed AI, sparse Wi-Fi/LoRaWAN IoT soil probes, and an Arabic agronomy assistant at 10 m resolution.
- **60-Word Pitch:** Agriculture consumes over 80% of Egypt's Nile water, yet irrigation still relies on calendar guesswork. Optical satellites fail under clouds, dust, and crop canopies, while sensor-only IoT is too costly per feddan. ARDY fuses Sentinel-1 C-Band SAR, Sentinel-2 L2A, ERA5-Land thermal data, physics-informed ML, sparse 70 MHz FDR IoT calibration probes, and a field-aware Arabic AI assistant to deliver field-level soil moisture and irrigation guidance in official Egyptian Feddans and cubic meters.
- **Core Technical Moat:**
  1. Active C-Band radar + physics-residual ML (not NDVI-only; penetrates clouds, dust, and dry desert sand).
  2. Closed-loop sparse IoT $\arg\min_{(C,D)}$ calibration eliminating global model drift on Egyptian soils (reaching `0.0416 m³/m³`, approaching NASA SMAP `0.040`).
  3. Built natively for Egypt (Arabic RTL, Feddan/Qirat/m², 17 local crops, Egyptian-Arabic grounded AI, Paymob/InstaPay SaaS architecture).
  4. Production-ready multi-tenant SaaS already live with zero-friction Public Demo Mode.
- **Current Stage / TRL:** Functional production MVP (`TRL 5–6`): live GEE satellite platform on Vercel & Azure, multi-tenant Neon Auth/PostGIS backend, validated Tier 1 ML ensemble on 1,858 real ISMN pairs (`75%` alert accuracy / `0.814` F1, `0.0552` loam RMSE, `r = 0.939` 6-day dry-down delta), unified AI assistant, and live IoT calibration pipeline awaiting field probe trials.
- **Target Market:** B2B commercial & desert reclamation farms (50–5,000+ feddans in Toshka, New Delta, East Owainat, Qena, Nubaria), agribusinesses/cooperatives, B2G water-efficiency programs (Egypt Vision 2030), and freemium smallholder funnel.

---

## 12. Graduation Project Book — Complete 8-Chapter Blueprint

1. **Ch. 1 — Introduction & National Water Problem Statement:** Egypt's Nile allocation, Delta salinization, desert reclamation, optical-only vs. IoT-only tradeoffs, project objectives & scope.
2. **Ch. 2 — Electromagnetic & Microwave Remote Sensing Theory:** Radar equation, Topp/Hallikainen soil dielectric permittivity, Fresnel $R_0$ & C-band skin depth, Sentinel-1 VV/VH + Sentinel-2 NDVI/NDRE/NDWI/SCL + ERA5-Land, Attema & Ulaby Water Cloud Model v1.1 + empirical incidence-angle normalization ($\theta_{\text{ref}}=38^\circ, \beta=-0.142\text{ dB/}^\circ$).
3. **Ch. 3 — Physics-Informed Machine Learning & Grounded AI Assistant *(AI/ML Track)*:** ISMN REMEDHUS alignment (1,858 samples), 20-feature location-invariant + Delta-SAR engineering (`features.py`), Ridge/RF/HGB residual ensemble (`train_ardy_ml.py`), split-conformal P10–P90 uncertainty, 6-day ET dry-down forecasting, spatial/temporal validation tables (`evaluation_report.json`), Global ISMN Expansion Playbook, and deterministic anti-hallucination Groq LLM agronomy assistant (`chatbot_ardy_ai`).
4. **Ch. 4 — In-Situ IoT Hardware & Local Drift Calibration *(Embedded Track)*:** 70 MHz 3-tine FDR dielectric probe physics, custom ECE PCB, Wi-Fi direct sync & LoRaWAN/NB-IoT MQTT bridge, `POST /api/iot/ingest`, and OLS/Ridge $\arg\min_{(C,D)}$ calibration (`0.0416 m³/m³` vs. NASA SMAP).
5. **Ch. 5 — Full-Stack Geospatial Platform & Cloud Architecture *(Full-Stack & Cloud Track)*:** Next.js 16 + MapLibre GL v6 + GEE server-side pipeline, Neon Lakebase Postgres + PostGIS schema, single-flight caching & Option B fast re-scoring, Vercel Fluid Compute + Microsoft Azure App Service OIDC CI/CD (`output: "standalone"`), and Dockerized FastAPI microservice.
6. **Ch. 6 — Cybersecurity, Multi-Tenant Isolation & Penetration Testing *(Cybersecurity Track)*:** Threat model, Neon Auth two-cookie `HttpOnly` + HS256 session architecture, same-origin proxy, Trusted Domains CSRF/OAuth defense, strict `ownerId` IDOR prevention (`404` anti-enumeration), HMAC-SHA256 `timingSafeEqual` guest quota cookie, open-redirect sanitization, quota/DoS guardrails, and live pen-testing results & hardening plan.
7. **Ch. 7 — Human-Centered Design, Brand System & Egyptian Localization *(Product/UX Track)*:** Dual-persona UX (Engineering Field Console vs. Plain-Language Field Insights), 5-color Design System & Zero-AI-Slop discipline, Egyptian units (Feddan/Qirat/m²), 17 local crops, GPS `My location`, native Popover onboarding tour, and faculty review iterations.
8. **Ch. 8 — Pilot Results, Honest Limitations, Conclusion & SaaS Roadmap:** Real Egyptian field case studies (Qena, Toshka, Kafr El-Sheikh), honest scientific limitations (clay/sand training diversity, 0–5 cm skin depth vs. deeper roots, pending field PCB trials), economic/environmental impact, and post-graduation SaaS roadmap.

---

## 13. LinkedIn Content Pillars & Authentic Story Hooks

- **Engineering & Physics Deep Dives:** How 5.405 GHz C-Band radar measures soil moisture through clouds and desert sand; why correcting Sentinel-1 incidence angle (`-0.142 dB/°`) boosted correlation by `+14%`; why location-invariant Delta-SAR features beat black-box ML when transferring from Spain to Egypt.
- **Product Craft & Farmer Empathy:** Why our supervisor Prof. Dr. Mohamed NourElDin Sha'ban told us to delete Hectares and build native **فدان · قيراط · م²** + **برسيم وطماطم**; why we killed AI-slop pulsing dots, circular spinners, and heavy 3D WebGL bloat for clarity.
- **Multidisciplinary Team Spotlights:** Highlighting all 5 tracks across 7 Al-Azhar ECE seniors — Product/Full-Stack, AI/ML (1,858-sample pipeline + grounded Arabic assistant), Cybersecurity (multi-day live pen-testing & multi-tenant isolation), Cloud (Vercel + Azure OIDC standalone CI/CD), and Embedded IoT (Wi-Fi/LoRaWAN 70 MHz probes approaching NASA SMAP accuracy).
- **Behind-the-Scenes War Stories:** Solving GEE 503 tile storms, Neon PITR zero-downtime data recovery, unifying ML + AI into one Dockerized FastAPI container, and debugging Azure App Service Trusted Domains live in production.
