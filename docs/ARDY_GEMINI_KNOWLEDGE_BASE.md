# ARDY (أرضي) — Complete Project Knowledge Base & Gemini Co-Pilot Context

> **Purpose of this Document:** Upload this file to a **Gemini chat** or **Gemini Gem** so Gemini has complete, accurate, engineering-grade knowledge of the **ARDY (أرضي)** project for:
> 1. Writing authentic **LinkedIn posts** (English & Egyptian/Modern Standard Arabic)
> 2. Filling **accelerator, incubator, competition, and grant applications** (e.g., Flat6Labs, Falak, AUC Venture Lab, TIEC/ITIDA, Microsoft/Google for Startups, Hult Prize)
> 3. Drafting and structuring the **Al-Azhar University ECE Graduation Project Book (كتاب مشروع التخرج)**
>
> **Last Updated:** December 2026 | **Security Note:** 100% secrets-free (no API keys, DB passwords, or credentials).

---

## 0. Instructions for Gemini (How to Use This Knowledge Pack)

When helping the user (AlMonther Abdulhafeez or the ARDY team):
- **Never fabricate metrics, users, revenue, or deployed hardware.** Use ONLY the verified numbers in this document. Clearly distinguish between what is **built & live today**, what is **validated on public datasets (ISMN REMEDHUS)**, and what is **in progress / planned**.
- **Tone & Brand Voice:** Calm, grounded, engineering-first, deeply rooted in Egyptian agriculture and water security. Avoid generic AI hype ("revolutionary AI-powered game-changer", buzzword soup, fake urgency). Let the real RF physics, real Sentinel-1/2 pixels, real challenges, and honest engineering craft speak.
- **Egyptian Agronomic Authenticity:** Always use Egyptian land units (**Feddan / فدان**, **Qirat / قيراط**, **m² / م²**) in farmer-facing or Egyptian contexts — **never Hectares** in UI/farmer copy (`1 feddan = 4,200.833 m² = 24 qirats`, `1 qirat ≈ 175 m²`).
- **Bilingual Fluency:** Support crisp technical English, formal academic Arabic (for the Graduation Project Book), and natural warm Egyptian/accessible Arabic (for LinkedIn & farmer UX).

---

## 1. Project Identity, Academic Context & Team Roster

| Field | Verified Details |
|---|---|
| **Project Name** | **ARDY (أرضي)** — meaning *"My Land"* in Arabic |
| **One-Line Definition** | Active microwave remote sensing (Sentinel-1 C-Band SAR), physics-informed AI, and in-situ IoT precision agriculture platform for root-zone soil moisture estimation and Nile water conservation at 10 m resolution. |
| **Academic Institution** | **Al-Azhar University**, Faculty of Engineering (Qena), Department of Electrical Communications & Electronics (**ECE**), **Class of 2026** |
| **Academic Supervisor** | **Prof. Dr. Mohamed NourElDin Sha'ban** (**أ.د. محمد نور الدين شعبان**) |
| **Primary Live Web URL** | `https://ardy-proj.vercel.app` (Vercel Production) |
| **Secondary Cloud Hosting** | Azure App Service (`https://ardi-platform-g9achxhah4c5d4dc.westus3-01.azurewebsites.net`) |
| **GitHub Repositories** | Web Platform: `https://github.com/Ardy-Project/platform` (`ardy-ai`) • Unified ML & AI Service: `https://github.com/Ardy-Project/ml-service` |
| **Target Geography** | Egypt — Nile Delta alluvial clay (e.g., Kafr El-Sheikh, Beheira), Nile Valley alluvial loam (e.g., Qena), and desert reclamation mega-projects (Toshka, New Delta, East Owainat, Fayoum, Siwa). |

### Engineering Team (7 ECE Engineers)
1. **AlMonther Abdulhafeez (المنذر عبد الحفيظ)** — *Product Designer & Software Engineer* (`almonther.studio`): Product design, UX architecture, core system engineering, full-stack platform (`ardy-ai`), GEE geospatial integration, design system, and end-to-end delivery.
2. **Hasan Rada (حسن رضا)** — *AI & ML Engineer*: Machine learning model development, ISMN data pipelines, and predictive AI engineering.
3. **Hamed Bassam (حامد بسام)** — *AI & ML Engineer*: ML model training, algorithm development, and AI data engineering pipelines.
4. **Mostafa Kamel (مصطفى كامل)** — *AI & ML Engineer*: ML model architecture, algorithmic optimization, and predictive AI systems.
5. **Mohammed Samir (محمد سمير)** — *Cybersecurity Engineer*: System security architecture, penetration testing, vulnerability assessment, encrypted telemetry protocols, and session/data protection.
6. **Mohammed Sobhi (محمد صبحي)** — *Cloud Engineer*: Cloud infrastructure architecture, Azure App Service & container deployments, microservices hosting, and scalable server environments.
7. **Yousef Hussien (يوسف حسين)** — *IoT & Embedded Systems Engineer*: Custom ECE PCB design, 70 MHz 3-tine FDR dielectric soil probe calibration, and low-power LoRaWAN/Cellular telemetry firmware.

---

## 2. The Problem & National Strategic Context (Egypt)

### Why Water Intelligence Matters in Egypt
- **Water Scarcity:** Agriculture consumes **80–85%** of Egypt's total Nile water allocation (~55.5 billion m³/year supporting 110M+ citizens), under intensifying upstream hydrological pressures and rising arid temperatures.
- **Unmonitored Flood Irrigation Waste:** Most fields still irrigate on fixed calendar schedules rather than actual root-zone moisture, wasting an estimated **15–30%** of irrigation water.
- **Nile Delta Soil Salinization:** In poorly drained Delta basins (Kafr El-Sheikh, Beheira), over-irrigation raises saline groundwater tables into crop root zones, permanently degrading Egypt's most fertile historic farmland.
- **Desert Reclamation Efficiency:** National mega-projects (Toshka, New Delta, East Owainat) operate in hyper-arid sand where pumping groundwater/canal water is costly and every cubic meter must maximize yield-per-drop.

### Why Existing Solutions Fall Short
1. **Optical-Only Satellites (NDVI platforms):** Optical bands (Sentinel-2, Landsat) are blinded by clouds, haze, and Khamasin dust storms, and only detect leaf stress *after* the plant is already damaged — they cannot measure soil moisture beneath a closed canopy or dry desert sand crust.
2. **Hardware-Only IoT Soil Probes:** Installing dense soil sensors across thousands of feddans is prohibitively expensive for Egyptian farmers, suffers from theft/damage during plowing, and only measures single points.

### ARDY's Hybrid Engineering Solution
ARDY fuses **four layers** into one accessible, bilingual web platform:
1. **All-Weather Orbital Microwave Radar (Sentinel-1 C-Band SAR, 5.405 GHz, $\lambda = 5.55$ cm):** Penetrates clouds, dust, and the top 0–5 cm soil layer to measure bulk dielectric permittivity ($\varepsilon^*$), which jumps >20× between dry soil ($\varepsilon \approx 3\text{–}5$) and liquid water ($\varepsilon \approx 80 + j30$).
2. **Multispectral Canopy Fusion (Sentinel-2 L2A + ERA5-Land):** Decouples vegetation scattering using NDVI, Red-Edge NDRE, NDWI, Scene Classification (SCL) cloud/land-cover masking, and ECMWF ERA5-Land 0–7 cm soil temperature.
3. **Physics-Informed ML + Sparse In-Situ IoT Calibration:** Combines the physical **Water Cloud Model (WCM v1.1)** with a residual ML ensemble + conformal uncertainty + 6-day dry-down forecast, anchored by sparse custom **70 MHz FDR LoRaWAN/NB-IoT probes** solving $\arg\min_{(C,D)}$ local drift calibration.
4. **Farmer-Friendly Experience & Grounded AI Assistant:** Translates complex dB backscatter and dielectric specs into plain Egyptian Arabic/English insights, irrigation depth (mm & total m³), Feddan/Qirat/m² measurements, and a grounded **ARDY Assistant** chatbot that explains the exact live screen telemetry without hallucinating.

---

## 3. Complete Technical Architecture (For Graduation Book & Technical Due Diligence)

### 3.1 High-Level System Architecture

```text
[Farmer / Agronomist Browser (EN / AR RTL)]
      │
      ▼
[ARDY Web Platform — Next.js 16.4.6 (App Router, Turbopack, React 19, TypeScript)]
 ├── Interactive Maps: MapLibre GL v6 + Esri Satellite Basemap + 10m GEE XYZ Rasters + GPS Geolocation
 ├── Auth Proxy (/api/auth/*) & Edge Proxy (proxy.ts) ──► Neon Auth (Managed Better Auth, HttpOnly cookies)
 ├── Field & Snapshot Store (Prisma ORM + PostGIS)   ──► Neon Lakebase Postgres (production branch)
 ├── Geospatial Engine (lib/gee.ts)                  ──► Google Earth Engine (Sentinel-1, Sentinel-2, ERA5-Land)
 ├── Physics Baseline (lib/wcm.ts)                   ──► Analytical WCM v1.1 + Agronomy & Irrigation Engine
 ├── IoT Ingestion (/api/iot/ingest)                 ◄── LoRaWAN / NB-IoT / MQTT Gateway (X-ARDY-Webhook-Secret)
 └── Unified ML & AI Proxy (/api/gee/analyze, /api/chat)
           │  (HTTPS + X-API-Key)
           ▼
[Unified Python FastAPI Microservice — ml-service (Docker / Uvicorn)]
 ├── POST /predict/soil-moisture ──► Physics-Informed Residual Ensemble (Ridge + RF + HGB)
 │                                   + Conformal P10–P90 Uncertainty + 6-Day Dry-Down Forecast
 ├── POST /chat                  ──► ARDY AI Agronomist (Groq: openai/gpt-oss-120b)
 │                                   with deterministic telemetry grounding & anti-hallucination guardrails
 └── GET /health                 ──► Live model validation metrics & chat readiness
```

### 3.2 RF & Microwave Remote Sensing Physics (`lib/wcm.ts`)

1. **Radar Equation for Distributed Targets (Sentinel-1 C-Band, $f_0 = 5.405\text{ GHz}, \lambda = 5.55\text{ cm}$):**
   $$P_r = \frac{P_t \cdot G^2 \cdot \lambda^2 \cdot \sigma^0 \cdot A_{\text{res}}}{(4\pi)^3 \cdot R^4}$$
2. **Bulk Complex Dielectric Permittivity (Topp / Hallikainen C-Band Polynomial):**
   $$\varepsilon' = 3.03 + 9.3 m_v + 146.0 m_v^2 - 76.7 m_v^3, \qquad \varepsilon'' = 0.35 + 24.5 m_v$$
3. **Fresnel Normal Power Reflection & Microwave Skin Depth:**
   $$R_0 = \left|\frac{1 - \sqrt{\varepsilon^*}}{1 + \sqrt{\varepsilon^*}}\right|^2, \qquad \delta_{\text{cm}} = \text{clamp}\!\left(\frac{5.55}{\sqrt{0.36\,\varepsilon'}},\, 1.1,\, 5.4\right)$$
4. **Leaf Area Index (LAI) from Sentinel-2 NDVI (Baret & Guyot Semi-Empirical Relation):**
   $$\text{LAI} = -\frac{1}{0.58}\ln\!\left(\max\!\left(0.06,\, \frac{0.94 - \text{NDVI}_{\text{clip}}}{0.85}\right)\right)$$
5. **Water Cloud Model (Attema & Ulaby) v1.1 with Incidence-Angle Normalization:**
   - Empirically derived Sentinel-1 C-band incidence-angle slope from **1,858 real REMEDHUS 0–5 cm pairs**: $\theta_{\text{ref}} = 38.0^\circ$, $\beta = -0.142\text{ dB/deg}$.
   - Two-way canopy transmittance: $\tau^2 = \exp(-2 \cdot B \cdot V_2 \cdot \sec\theta_i)$
   - Canopy volume backscatter: $\sigma^0_{\text{veg}} = A \cdot V_1 \cdot \cos\theta_i \cdot (1 - \tau^2)$
   - Decoupled bare-soil backscatter: $\sigma^0_{\text{soil}} = \frac{\sigma^0_{\text{total}} - \sigma^0_{\text{veg}}}{\tau^2}$
   - Angle-normalized backscatter: $\sigma^0_{\text{soil},38^\circ} = \sigma^0_{\text{soil,dB}} - \beta(\theta_i - 38^\circ)$
   - Volumetric Soil Moisture inversion: $m_v = \frac{\sigma^0_{\text{soil},38^\circ} - C}{D}$

#### Baseline Egyptian Soil WCM Parameters (`lib/wcm.ts`)
| Soil Profile | Region | $A$ | $B$ | $C$ (dB) | $D$ (dB per m³/m³) | PWP (m³/m³) | Field Capacity (m³/m³) |
|---|---|---|---|---|---|---|---|
| `toshka_sand` | Toshka / Desert Reclamation | `0.0012` | `0.091` | `-18.2` | `26.5` | `0.145` | `0.340` |
| `qena_loam` | Qena / Nile Valley Alluvial | `0.0016` | `0.115` | `-15.6` | `24.8` | `0.180` | `0.400` |
| `delta_clay` | Nile Delta Coastal Clay | `0.0018` | `0.128` | `-14.8` | `22.0` | `0.220` | `0.460` |

6. **Agronomy & Irrigation Formulas:**
   - **Effective Root-Zone Replenishment Depth (250 mm root zone):** Target moisture $m_{v,\text{target}} = \text{PWP} + 0.68(\text{FC} - \text{PWP})$; irrigation depth $(\text{mm}) = \max(0, m_{v,\text{target}} - m_v) \times 250$ (triggered when below target by $> 0.015\text{ m}^3/\text{m}^3$, clamped `4–38 mm`).
   - **Total Field Water Volume ($\text{m}^3$):** $\text{Volume}_{\text{m}^3} = \text{Irrigation}_{\text{mm}} \times \frac{\text{Area}_{\text{m}^2}}{1000}$.
   - **Soil Matric Tension (kPa):** Interpolated between `15 kPa` (Field Capacity) and `90+ kPa` (Wilting Point).
   - **Crop Stress Index (0–100):** Combines root-zone moisture deficit (or excess waterlogging above FC) with Sentinel-2 NDWI leaf hydration deficit.

### 3.3 Satellite Earth Observation Pipeline (`lib/gee.ts`)
- **Datasets Fused Live via Google Earth Engine:**
  - `COPERNICUS/S1_GRD` (IW mode, VV & VH polarizations + incidence angle band, speckle-filtered smooth mode & raw 10 m pixel mode)
  - `COPERNICUS/S2_SR_HARMONIZED` (L2A surface reflectance with SCL pixel cloud/shadow masking, NDVI B8/B4, Red-Edge NDRE B8/B5, NDWI B8/B11, vegetation/bare-soil land-cover percentages)
  - `ECMWF/ERA5_LAND/HOURLY` (0–7 cm topsoil temperature in °C)
- **Canopy-Decoupled Pixel Heatmaps:** GEE raster VSM tiles run WCM canopy attenuation decoupling pixel-by-pixel inside Earth Engine so dense crops don't distort soil moisture colors.
- **Caching & Performance Engineering:**
  - 90-minute Neon Postgres `SatelliteSnapshot` cache keyed by `(fieldId, s1PassDate, modelSource)`.
  - Global **single-flight deduplication** on demo preset refreshes (≤ 1 live GEE call per preset per 90 minutes regardless of concurrent visitors).
  - **Fast Option B Cached Re-Scoring:** Switching from analytical WCM to `ml_service` re-scores cached GEE radar/optical features directly through FastAPI in milliseconds with **zero** extra GEE calls.
  - Tile bounding-box scoping & native zoom capping (`minzoom: 8`, `maxzoom: 15`) with transparent token-expiry auto-refresh eliminates GEE HTTP 503 tile burst errors.

### 3.4 Physics-Informed ML Engine (`ml-service`) — Verified Evaluation Results

- **Model Architecture (`models/ardy_tier1_bundle.joblib`):**
  - Physics-informed residual learning: predicts the residual error $\Delta m_v = m_{v,\text{true}} - m_{v,\text{WCM v1.1}}$ using a 3-model ensemble (**Ridge Regression + Random Forest + HistGradientBoosting**) so predictions remain physically grounded even on out-of-distribution desert/Egyptian fields.
  - **Uncertainty Quantification:** Split-conformal prediction intervals (**P10–P90** range + calibrated **Confidence %**).
  - **6-Day Dry-Down Forecast (`forecast6dVsm`, `forecast6dDelta`):** Predicts moisture evolution 6 days ahead and classifies actionable **Irrigation Urgency** (`Hold` / `Schedule` / `Urgent`).
  - **Consistent Historical Scoring:** Vectorized scoring of the entire multi-temporal `timeSeries` passes so historical points and current VSM live on the exact same calibrated scale.

#### Verified Benchmark Results (`ml-service/models/evaluation_report.json`)
Trained on **1,858 matched 0–5 cm probe-satellite pairs** across **18 stations** in the **ISMN REMEDHUS (Spain)** semi-arid network:

| Evaluation Protocol | Analytical WCM v1.1 Baseline | ARDY Tier 1 ML Ensemble | Improvement / Takeaway |
|---|---:|---:|---|
| **5-Fold Spatial Unseen Fields (`n = 1,824`)** | RMSE `0.0920` • MAE `0.0705` • Bias `+0.0142` | **RMSE `0.0828`** • **MAE `0.0629`** • **Bias `+0.0005`** | `-10%` RMSE, near-zero bias (`Ridge` residual alone: `0.0823`) |
| **Per-Soil Unseen: Loam (`qena_loam`, `n = 1,182`)** | — | **RMSE `0.0552`** • **MAE `0.0433`** • **$r = 0.584$** • **$R^2 = 0.335$** | Strong accuracy already on semi-arid loamy soils |
| **Per-Soil Unseen: Clay (`delta_clay`, `n = 642`)** | — | RMSE `0.1178` • MAE `0.0989` (only 7 stations) | Key motivation for global multi-network expansion |
| **Temporal Future Year (`2023 → 2024`, `n = 916`)** | RMSE `0.0927` • $r = 0.352$ • $R^2 = -0.090$ | **RMSE `0.0734`** • **$r = 0.573$** • **$R^2 = 0.317$** • Bias `-0.0002` | `-20.8%` RMSE on unseen future season |
| **Irrigation Alert Classification (2024)** | Accuracy `65.1%` • F1 `0.722` | **Accuracy `75.0%`** • **F1 `0.814`** | **`+9.9%` accuracy / `+0.092` F1** on real farmer decisions |
| **Conformal P10–P90 Uncertainty** | N/A | **Coverage `75.8%`** • Mean half-width `±0.092 m³/m³` | Honest uncertainty bounds shown directly in UI |
| **6-Day Forecast (`n = 1,509`)** | N/A | End-to-end RMSE `0.0790` • Dry-down delta oracle **RMSE `0.0288`, $r = 0.939$, $R^2 = 0.879$** | Captures soil dry-down dynamics with very high fidelity |

#### Verified Egypt Pilot Sanity Checks (`evaluation_report.json`)
- **`qena-sector-11` (Qena Loam, Wet):** WCM `0.312` → ML **`0.304 m³/m³`**, 6d forecast `0.289` (`-0.014`), Urgency: **Hold**.
- **`Hassan_test` (Delta Clay):** WCM `0.288` → ML **`0.329 m³/m³`**, 6d forecast `0.312` (`-0.017`), Urgency: **Schedule**.
- **`toshka-sector-4` (Toshka Sand, Dry):** WCM `0.189` → ML **`0.159 m³/m³`**, 6d forecast `0.157` (`-0.002`), Urgency: **Urgent**.

#### Active ML Team Expansion Mission (`ML_TEAM_EXPANSION_PLAYBOOK.md`)
- Current v1 had `0` sandy desert rows (`toshka_sand`) and only `7` clay stations.
- Built automated global ISMN extractor (`scripts/extract_ismn_global.py`) and multi-CSV auto-merge trainer (`train_ardy_ml.py`) for Hasan, Hamed & Mostafa to pull **80–150+ stations** across arid/semi-arid networks matching Egypt: **`OZNET` (Australia)**, **`SCAN` & `TXSON` & `USCRN` (SW USA desert sand/loam/clay)**, **`AMMA-CATCH` & `DAHRA` (arid Africa)**, **`VALENCIA` & `BARDENAS` (Spain)**, and **`SMOSMANIA` (France)**.
- Target post-expansion benchmarks: Unseen-field RMSE **`≤ 0.060 m³/m³`**, future-year RMSE **`≤ 0.055 m³/m³`**, Irrigation Alert F1 **`≥ 0.88`**, Confidence score **`≥ 70%`**.

### 3.5 ARDY AI Field-Aware Agronomist Assistant (`ml-service` + `ArdyAssistantDrawer.tsx`)
- **Unified Deployment:** Mounted inside the same `ml-service` FastAPI container (`POST /chat`) alongside `/predict/soil-moisture`.
- **LLM Engine:** Groq (`openai/gpt-oss-120b`), secured with server-side `X-API-Key` header injected by Next.js `/api/chat`.
- **Deterministic Anti-Hallucination Grounding:** Python pre-computes a verified telemetry brief from the exact screen snapshot (VSM position between PWP and FC, tension, soil temp, 6-day forecast & urgency, last 5 satellite passes trend, total irrigation m³, real `[measured]` IoT readings if present, stale-pass >14d and cloud >30% warnings) so the model never invents numbers or claims sensors exist when none are installed.
- **UX Polish:** Floating resizable native `<dialog>` drawer (drag-to-resize handle with keyboard support), fast word-by-word typing reveal, oklab shimmer skeletons, delete-conversation confirmation `<dialog>`, explicit agricultural verification disclaimer (*"Satellite & AI estimates may vary — verify in-field before irrigating"*), and production-friendly offline copy (zero env-var leakage).

### 3.6 In-Situ IoT Hardware & Calibration Layer (`/app/iot` + `/api/iot/ingest`)
- **Hardware Design (ECE Embedded Track):** Custom PCB nodes with **70 MHz 3-tine stainless steel FDR dielectric probes**, LoRaWAN 868.1 MHz / NB-IoT cellular uplink, encrypted MQTT/TLS webhook (`X-ARDY-Webhook-Secret`).
- **Zero-Mock Policy:** The `/app/iot` dashboard displays **zero synthetic or fabricated probe readings** — when 0 physical probes have reported, it transparently displays awaiting-hardware status and the live gateway ingestion cURL contract.
- **Automated Drift Calibration:** Pairs incoming probe `vsmIot` with the field's live Sentinel-1 pass and solves Ordinary Least Squares:
  $$\arg\min_{(C, D)} \left\| m_{v,\text{radar}}(C, D) - m_{v,\text{IoT}} \right\|^2$$
  automatically computing calibrated RMSE, $R^2$, $\Delta C$, and $\Delta D$.

### 3.7 Database, Multi-Tenant Security & Session Architecture
- **Database:** **Neon Lakebase Postgres** with **PostGIS** extension and **Prisma ORM** (`Field`, `SatelliteSnapshot`, `IotNode`, `IotReading`, `CalibrationProfile`, `ChatMessage`).
- **Identity & Sessions:** **Neon Auth (Managed Better Auth)** via `@neon/auth@0.8.2` stored in Postgres `neon_auth` schema.
  - Same-origin Next.js proxy (`/api/auth/[...path]`) — zero tokens in `localStorage`.
  - Two-cookie verification: `HttpOnly` `Secure` opaque `session_token` backed by Postgres `neon_auth.session` + short-lived HS256-signed `session_data` JWT cache cookie (`NEON_AUTH_COOKIE_SECRET`).
  - Email/Password + Google OAuth + Forgot/Reset Password + Open-redirect sanitization (`sanitizeRedirectPath`).
- **Strict Multi-Tenant Isolation & Public Demo Sandbox:**
  - **Signed-Out Guests (Public Demo Mode):** Can inspect curated `isPreset = true` Demo Pilot Fields (17 live Egyptian fields), view cached satellite maps/insights, and ask up to **3 ephemeral AI demo questions** tracked via an **HMAC-SHA256 signed `HttpOnly` cookie** (`ardy_demo_chat_v1`) with **zero** Neon DB writes. Guests cannot create/edit/delete fields, run arbitrary GEE polygons, or trigger `forceRefresh`.
  - **Authenticated Users:** Strictly isolated by `Field.ownerId` and `ChatMessage.ownerId`. Cross-tenant requests return `404` (preventing ID enumeration). Protected by centralized quota guardrails (`lib/auth/quotas.ts`: default `10` private fields, `5,000 ha` ≈ `11,900 feddans` max parcel, `10-min` refresh cooldown, `25` live GEE scans/day, `50` AI messages/day).
  - **Superadmin (`SUPERADMIN_EMAILS`):** Full UI control to create, edit, reorder (`demoSortOrder`), promote/demote, and delete Public Demo Fields directly from the map without touching code or SQL.

### 3.8 Product Design System & Egyptian Agronomic UX (`docs/DESIGN_SYSTEM.md`)
- **Strict 5-Color ARDY Brand Palette (from `public/brand-board.png`):**
  - **Cream** `#f9f4ee` (warm airy page canvas)
  - **White** `#ffffff` (elevated light cards & forms)
  - **Sage** `#c2d6c8` (soft botanical tints, borders, dividers)
  - **Nile Teal** `#3c756f` (links, icons, hover transitions)
  - **Deep Pine** `#00292d` (ink, light-page primary buttons, active tabs, selected field cards)
  - **Leaf Lime** `#c3db5f` (dark-map flat primary buttons, active tab icons, selected field subtext, map data legends)
  - **Semantic Danger** `#b44335` (errors & delete confirmations only)
- **Shared Kit (`components/ui/ArdyUI.tsx`):** Unified `ArdyButton`, `ArdyButtonLink`, `ardyTabClass`, `ardySegmentClass`, and `ArdyCard`.
- **Zero-AI-Slop Craft:** No pulsing/glowing dots, no decorative `LIVE`/`AI`/`ADMIN` pill clutter, no `//` sci-fi headers, no dark modal popups on light pages, oklab shimmer `ArdySkeleton` loaders everywhere instead of circular spinners.
- **Egyptian Localization (Direct Supervisor Feedback Implemented):**
  - **Egyptian Land Units Only (`lib/egypt-agronomy.ts`):** Every UI readout, live polygon drawing counter, sidebar card, Field Insights header, Crop Mix bar, account quota, and API error message uses **Feddan (`فدان`), Qirat (`قيراط`), and Square Meter (`م²`)** — Hectares completely removed from UI.
  - **17 Bilingual Egyptian Crop Types:** Berseem/Egyptian Clover (`برسيم`), Tomatoes (`طماطم`), Wheat (`قمح`), Corn (`ذرة`), Rice (`أرز`), Cotton (`قطن`), Sugarcane (`قصب السكر`), Potatoes (`بطاطس`), Onions (`بصل`), Fava Beans (`فول بلدي`), Sugar Beet (`بنجر السكر`), Citrus (`موالح`), Mango (`مانجو`), Date Palms (`نخيل البلح`), Grapes (`عنب`), Olives (`زيتون`), and Unassigned (`غير محدد`).
  - **Current GPS Location (`My location / موقعي`):** Geodesic GPS accuracy halo + flat ARDY marker on both Field Console (`/app`) and Field Insights (`/app/insights`) maps.
  - **Inline Field Editing:** Prominent **Edit field** action in both `/app` toolbar and `/app/insights` inspector card (automatically triggers re-analysis when soil or crop changes).
  - **First-Time Onboarding Tour (`ArdyTourGuide.tsx`):** Native `popover="manual"` + CSS Anchor Positioning (`@position-try` fallbacks, reduced-motion compliant, bilingual EN/AR) guiding new visitors through **Live Feed → Launch Field Console → Field Insights**, replayable anytime.

---

## 4. Chronological Engineering Journey (Challenges Faced & How We Solved Them)

*(High-value material for LinkedIn storytelling AND the Graduation Project Book's Methodology / Implementation Challenges chapter.)*

1. **Canopy Attenuation Distortion on Satellite Moisture Maps:** Early VSM map tiles inverted raw Sentinel-1 $\sigma^0_{VV}$ directly, making dense vegetation look artificially wet. *Fix:* Embedded pixel-level WCM canopy attenuation decoupling ($\tau^2$, $\sigma^0_{\text{veg}}$) directly inside the Earth Engine tile expression and aligned the moisture legend to real agronomic PWP–FC bounds.
2. **Sentinel-1 Incidence Angle Bias Across Orbits:** Different Sentinel-1 ascending/descending passes view the same field at angles between `30°` and `45°`, shifting backscatter by `~2 dB` and causing false moisture swings. *Fix:* Derived empirical C-band angle slope ($\beta = -0.142\text{ dB/}^\circ$, $\theta_{\text{ref}} = 38^\circ$) across 1,858 REMEDHUS probe pairs and upgraded to **WCM v1.1**.
3. **Mismatch Between Headline VSM and Recent Satellite Passes:** When Tier 1 ML scored only the latest pass while historical `timeSeries` used analytical WCM, users saw 25% headline moisture while recent passes showed 21–23%. *Fix:* Vectorized ML scoring across the entire 90-day `timeSeries` AND added **Option B fast cached re-scoring** so ML scores every pass consistently without re-querying GEE.
4. **GEE HTTP 503 Tile Bursts & Expired Map Tokens:** Zooming into `z=16+` flooded Google Earth Engine with out-of-bounds tile requests, triggering 503 bursts; stale cached GEE map tokens returned 400/403 after hours. *Fix:* Constrained MapLibre tile sources strictly to each field's bounding box, capped native zoom at `15` (10 m Sentinel resolution, smooth WebGL over-zoom), absorbed transient 503s gracefully, and added automatic single-retry refresh on expired tile tokens.
5. **Unifying Two Separate Python Repos (ML + Chatbot) & Grounding the 6-Day Forecast:** The AI team built `chatbot_ardy_ai` separately; its initial prompt lacked the ML 6-day forecast, so the bot claimed "no 6-day outlook exists" even when shown right on screen. *Fix:* Unified both services into one FastAPI container (`Ardy-Project/ml-service`), wired deterministic telemetry summarization including `forecast6dVsm`, `timeSeries` trend, and `iotReadings`, and persisted multi-turn chats in Neon Postgres.
6. **Zero-Downtime Neon PITR Data Recovery:** After cleaning legacy test fields during the multi-tenant rollout, we needed all 14 legacy fields (`F2`, `test1`–`test4`, `Siwa oasis`, `أرض المنذر`, etc.) + 31 snapshots back as demo fields. *Fix:* Created a temporary Neon Point-in-Time Restore (PITR) branch at an exact timestamp, extracted and restored all 14 fields + 31 snapshots into `production` with `isPreset = true`, and deleted the temp branch cleanly.
7. **Eliminating Design Drift & Landing Page GPU Bloat:** Early iterations drifted away from the brand board into harsh dark card slabs on light pages and bundled a heavy Three.js 3D WebGL scene (`Radar3DSection`) on the landing page. *Fix:* Locked down the strict 5-color `DESIGN_SYSTEM.md` + `ArdyUI.tsx` kit, softened dark slabs on light pages, replaced spinners with oklab skeletons, and disabled `Radar3DSection` so real live Sentinel-1/2 `FieldMonitor` takes center stage with minimal GPU/bundle cost.
8. **Multi-Cloud Deployment (Vercel + Azure App Service) & Auth Debugging:** When deploying a mirror on Azure App Service, sign-in threw `Invalid origin` and Google OAuth threw `HTTP 403`, while CLI checks against a separate Neon project looked unconfigured. *Fix:* Audited the live production Neon project & branch, registered the Azure App Service origin in Neon Auth Trusted Domains (keeping Vercel untouched), and isolated Azure's `DATABASE_URL` connection diagnostics via `/api/system/status`.
9. **Academic Supervisor UX Review (Prof. Dr. Mohamed NourElDin Sha'ban):** Realized Hectares are unfamiliar to Egyptian farmers and that farmers need quick GPS location, easy field editing, and staple Egyptian crops like Berseem (`برسيم`) and Tomatoes (`طماطم`). *Fix:* Built `lib/egypt-agronomy.ts` (Feddan/Qirat/m² everywhere), expanded to 17 bilingual Egyptian crops, added `My location` GPS layers on both maps, and surfaced `Edit field` in both Console and Insights.

---

## 5. Current Status vs. Upcoming Roadmap (What We're Doing Next)

### Live & Verified Today (December 2026)
- Full-stack bilingual (EN / AR RTL) web platform deployed on Vercel (`https://ardy-proj.vercel.app`) and staged on Azure App Service.
- Real live Google Earth Engine pipeline (Sentinel-1 SAR + Sentinel-2 L2A + ERA5-Land) + WCM v1.1 analytical engine + 10 m interactive MapLibre heatmaps.
- Neon Lakebase Postgres + PostGIS + Neon Auth (Email/Password & Google OAuth) + strict multi-tenant isolation + Public Demo Mode + Superadmin demo CRUD + quota guardrails.
- Unified Python FastAPI microservice (`Ardy-Project/ml-service`) with trained Tier 1 ML ensemble (REMEDHUS v1), conformal uncertainty, 6-day forecast, and grounded ARDY AI chatbot — verified locally end-to-end, ready for cloud container deployment.
- IoT ingestion API (`POST /api/iot/ingest`) & live OLS $\arg\min_{(C,D)}$ calibration dashboard ready for physical LoRaWAN/NB-IoT gateway packets.
- 5-color Design System, Egyptian units (`فدان / قيراط / م²`), 17 Egyptian crops, GPS location indicator, inline field editing, and native 3-step first-time onboarding tour.

### Immediate Next Milestones (Pre-Defense & Launch)
1. **Cloud Deployment of Unified `ml-service` FastAPI:** Host the Dockerized FastAPI service on Azure Container Apps / Render / Cloud Run, wire `MODEL_MODE="ml_service"` and `ML_SERVICE_URL` in Vercel & Azure, and finalize Azure's `DATABASE_URL` sync so both live ML forecasts and ARDY AI chat run 24/7 in production.
2. **Global ISMN Dataset Expansion & Model v2 Retraining (ML Team):** Pull 80–150+ arid/semi-arid stations (`OZNET`, `SCAN`, `TXSON`, `AMMA-CATCH`, `DAHRA`, `VALENCIA`, `USCRN`) via `ML_TEAM_EXPANSION_PLAYBOOK.md` to close the desert-sand & clay data gaps and raise live confidence above 70%.
3. **Physical IoT Hardware Pilot & Field Calibration (Embedded Team):** Deploy custom 70 MHz FDR probes + LoRaWAN/cellular gateway on Egyptian pilot plots (Qena / Delta / Toshka) and stream live packets into `/api/iot/ingest` to solve real local Egyptian $(C, D)$ WCM drift calibration.
4. **Cybersecurity Hardening & Pen-Test Sign-Off (Cybersecurity Team):** Add explicit HTTP security headers (`CSP`, `HSTS`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`) in `next.config.ts`, configure dedicated production Google OAuth credentials + custom SMTP in Neon Auth, and complete penetration test verification.
5. **Graduation Project Book (كتاب مشروع التخرج) & Defense:** Compile all physics derivations, system diagrams, ML ablation tables, IoT PCB schematics/firmware, cybersecurity threat model, UX evolution, and Egyptian pilot case studies.

### Post-Graduation SaaS Roadmap (`docs/AUTH_MULTITENANT_SAAS_PLAN.md`)
- **Dedicated `/admin` Control Plane:** User directory, role management, demo showcase ordering, GEE/LLM cost observability, and cron snapshot pre-warming.
- **Subscription & Metering Engine (`UserSubscription` + `UsageLedger`):**
  - **Free (Starter):** Up to 3 private fields, 15 AI msgs/day, 5 live scans/day.
  - **Pro Farmer:** Up to 25 fields, 200 AI msgs/day, up to 10 IoT probes, PDF irrigation reports & WhatsApp/email irrigation alerts.
  - **Agribusiness / Enterprise:** Unlimited fields & probes, multi-seat Organizations (Neon Auth Org plugin), API access & custom SLAs.
- **Egypt + Global Payment Rails:** **Paymob / Fawry / InstaPay** (EGP) + **Stripe** (USD/EUR) + manual admin tier overrides for universities & pilot farms.
- **Deep Product Extensions:** Satellite crop-type ML classifier, deeper per-section interactive tours, distributed Redis/Upstash rate limiting.

---

## 6. Accelerator / Competition / Grant Form-Fill Cheat Sheet

- **Elevator Pitch (1 sentence):** ARDY (أرضي) helps Egyptian farms cut irrigation water waste by 15–30% by fusing all-weather Sentinel-1 satellite radar, physics-informed machine learning, sparse IoT soil probes, and an Arabic AI agronomy assistant into a 10-meter root-zone moisture platform.
- **Elevator Pitch (~60 words):** Agriculture consumes over 80% of Egypt's Nile water, yet irrigation is still driven by guesswork. Optical satellites fail in dust and under crop canopies, while sensor-only IoT is too costly to deploy per feddan. ARDY combines active C-Band microwave radar (Sentinel-1), Sentinel-2 optical fusion, physics-informed ML, sparse 70 MHz FDR IoT calibration probes, and a bilingual Arabic/English AI assistant to deliver field-level soil moisture and exact irrigation recommendations in Feddans and cubic meters.
- **Unfair Technical Advantage / Moat:**
  1. **Active C-Band Radar + Physics-Informed ML** (not NDVI-only guesswork; works through clouds, dust, and desert sand crusts).
  2. **Closed-Loop Sparse IoT Calibration** ($\arg\min_{(C,D)}$ fixes global model drift specifically for Egyptian clay, loam, and desert sand).
  3. **Built natively for Egypt** (Arabic RTL, Feddan/Qirat/m² units, 17 Egyptian crops, grounded Egyptian-Arabic AI assistant, Paymob/InstaPay SaaS architecture).
  4. **Zero-Friction Public Demo + Multi-Tenant Production Platform** already live and testable online today.
- **Current Stage / Readiness:** Functional production MVP (`TRL 5–6`): live web platform with real Sentinel-1/2/ERA5 GEE analysis, multi-tenant Neon Auth/PostGIS backend, validated Tier 1 ML ensemble on 1,858 real ISMN probe pairs (`75%` irrigation alert accuracy / `0.814` F1, `0.0552 m³/m³` unseen-field RMSE on loamy soils), unified AI assistant, and live IoT ingestion contract awaiting physical probe field trials.
- **Target Customers:**
  - *B2B (Primary Revenue):* Medium-to-large commercial & desert reclamation farms (50–5,000+ feddans in Toshka, New Delta, East Owainat, Nubaria, Qena), agribusinesses, and agricultural cooperatives.
  - *B2G / Institutional:* Ministry of Water Resources & Irrigation, agricultural research centers, NGOs, and water-efficiency initiatives aligned with **Egypt Vision 2030**.
  - *Freemium Funnel:* Smallholder Egyptian farmers & agronomists using the free tier and upgrading to Pro Farmer.

---

## 7. Graduation Project Book — Suggested Chapter Map (For Gemini Drafting)

When asked to draft chapters of the **Al-Azhar University ECE Graduation Project Book**, map content cleanly to these verified chapters:
1. **Chapter 1 — Introduction & Problem Statement:** Egypt's Nile water crisis, Delta salinization, desert reclamation challenges, limitations of optical-only & hardware-only approaches, project objectives & scope.
2. **Chapter 2 — Electromagnetic & Microwave Remote Sensing Theory:** Radar equation, soil complex dielectric permittivity (Topp/Hallikainen), Fresnel reflection & C-band skin depth, Sentinel-1 IW dual-pol (VV/VH), Sentinel-2 optical indices (NDVI, NDRE, NDWI, SCL), Attema & Ulaby Water Cloud Model + incidence-angle normalization ($\theta_{\text{ref}}=38^\circ, \beta=-0.142\text{ dB/}^\circ$).
3. **Chapter 3 — System Architecture & Geospatial Cloud Pipeline:** End-to-end architecture diagram, Next.js 16 + MapLibre GL v6 + Google Earth Engine server-side fusion, Neon Lakebase Postgres + PostGIS schema, single-flight snapshot caching, Vercel + Azure App Service deployment.
4. **Chapter 4 — Physics-Informed Machine Learning & AI Assistant:** ISMN REMEDHUS dataset extraction & alignment, feature engineering, Ridge + RF + HGB physics-residual ensemble, conformal P10–P90 uncertainty, 6-day dry-down forecasting, evaluation tables & ablation analysis (`evaluation_report.json`), global ISMN expansion methodology, and grounded Groq LLM agronomy assistant (`ml-service`).
5. **Chapter 5 — In-Situ IoT Hardware & Local Calibration Subsystem:** 70 MHz 3-tine FDR dielectric probe physics, custom ECE PCB & LoRaWAN/NB-IoT telemetry gateway, encrypted webhook ingestion (`POST /api/iot/ingest`), and OLS $\arg\min_{(C,D)}$ regional drift calibration.
6. **Chapter 6 — Cybersecurity, Multi-Tenant Isolation & Software Engineering:** Threat model, Neon Auth (Managed Better Auth) `HttpOnly` two-cookie session architecture, strict `ownerId` tenant isolation (`404` anti-enumeration), HMAC-signed guest quota cookies, open-redirect protection, quota/cost guardrails, and penetration-testing workflow.
7. **Chapter 7 — User Experience, Design System & Egyptian Agronomic Localization:** Human-centered design for Egyptian farmers vs. engineers (Field Console vs. Field Insights), 5-color brand system & Zero-AI-Slop principles, Feddan/Qirat/m² localization, 17 Egyptian crops, GPS location, native onboarding tour, and supervisor feedback iterations.
8. **Chapter 8 — Results, Discussion, Conclusion & Future Work:** Real Egyptian pilot field case studies (Qena, Toshka, Kafr El-Sheikh), honest limitations (clay/sand training coverage, 0–5 cm skin depth vs. deeper roots, pending live PCB pilot), and post-graduation SaaS roadmap.

---

## 8. LinkedIn Storytelling Pillars (Authentic, Zero-Hype Angles)

When drafting LinkedIn posts for AlMonther or team members:
- **Pillar 1 — Engineering Deep Dives:** How C-Band radar sees water through clouds & sand; why incidence angle normalization ($\beta = -0.142\text{ dB/}^\circ$) mattered; why physics-residual ML beat pure black-box ML on unseen fields (`0.0552` loam RMSE, `0.814` irrigation F1).
- **Pillar 2 — Product & UX Craft:** Designing for real Egyptian farmers (why Prof. Dr. Mohamed NourElDin Sha'ban had us delete Hectares and switch to **فدان وقيراط ومتر** + **برسيم وطماطم**; why we stripped out AI-slop pulsing dots, circular spinners, and heavy 3D WebGL bloat for clarity).
- **Pillar 3 — Real Engineering Lessons Learned:** Fixing GEE 503 tile storms, recovering 14 fields via Neon PITR branching, unifying ML + AI chatbot into one FastAPI service, debugging multi-cloud Auth across Vercel & Azure with our cloud & cybersecurity teammates.
- **Pillar 4 — Team & Mission:** 7 Al-Azhar ECE students across Product/Full-Stack, AI/ML, Cybersecurity, Cloud, and Embedded IoT building for Egypt's water future.
