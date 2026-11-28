# ARDY-AI (أرضي) — Live Sentinel-1/2 GEE, Neon PostGIS & Vercel Deployment Guide

This guide covers configuring **Google Earth Engine (Sentinel-1, Sentinel-2 & ERA5-Land)**, **Neon Lakebase Postgres + PostGIS (Prisma)**, **Vercel Production Deployment**, the **AI/ML Inference Adapter**, and **In-Situ LoRaWAN IoT Ingestion**.

> **Zero-Mock Policy:** All workspace views (`/app`, `/app/insights`, `/app/fields/[id]/twin`, `/app/iot`) operate exclusively on real Copernicus satellite telemetry, ECMWF ERA5-Land topsoil temperature, Neon PostGIS polygons, and real ingested hardware packets. Unconnected downstream modules (ML crop classifier, physical IoT probes) display explicit pending states rather than synthetic fallback numbers.

---

## 1. Deploying to Vercel (Import `.env-prod`)

1. Push this repository to GitHub and import it in **Vercel** (Framework Preset: **Next.js**).
2. In **Project Settings → Environment Variables**, click **Import `.env`** and upload your local `.env-prod` file (never committed to Git). Required variables:
   - `DATABASE_URL` — Neon pooled (`-pooler`) PostgreSQL connection string
   - `DATABASE_URL_UNPOOLED` — Neon direct PostgreSQL connection string
   - `NEON_BRANCH` — e.g. `production`
   - `GEE_SERVICE_ACCOUNT_KEY` — **Base64-encoded** GCP Service Account JSON key (single line, no newlines)
   - `MODEL_MODE` — `analytical_wcm` (switch to `ml_service` when FastAPI is deployed)
   - `NEXT_PUBLIC_SITE_URL` — e.g. `https://ardy-ai.vercel.app`
3. Deploy — `package.json` runs `prisma generate` on `postinstall` and `prisma generate && next build` on `build`, and `next.config.ts` marks `@google/earthengine`, `@prisma/client`, `@prisma/adapter-pg`, and `pg` as `serverExternalPackages`.

---

## 2. Google Earth Engine (Sentinel-1, Sentinel-2 & ERA5-Land) Setup

1. Create a Google Cloud Project registered with **Google Earth Engine** and enable the **Earth Engine API**.
2. Under **IAM & Admin → Service Accounts**, create a service account and grant the **Earth Engine Resource Writer** (`roles/earthengine.writer`) role so live `getMapId()` XYZ raster tiles are permitted.
3. Download the JSON key, base64-encode it into a single line, and set `GEE_SERVICE_ACCOUNT_KEY` in `.env.local` / `.env-prod`.

`POST /api/gee/analyze` streams:
- **Copernicus `COPERNICUS/S1_GRD`** (10m IW mode `VV`, `VH`, incidence angle `angle`)
- **Copernicus `COPERNICUS/S2_SR_HARMONIZED`** (pixel-masked via `SCL`, `NDVI`, `NDWI`, Red-Edge `NDRE`, and `% Veg / % Bare / % Water` land cover)
- **ECMWF `ECMWF/ERA5_LAND/DAILY_AGGR`** (`soil_temperature_level_1`, 0–7 cm topsoil temperature in °C)
- Both **Smooth speckle-filtered** (stress-weighted alpha) and **Raw 10m** live Earth Engine XYZ PNG tiles + 90-day multi-temporal pass history.

---

## 3. Neon Lakebase Postgres + PostGIS Setup

1. Provision Neon Postgres with PostGIS (`CREATE EXTENSION IF NOT EXISTS postgis;`).
2. Push schema and seed the 3 Egyptian agricultural basin presets:
   ```bash
   npm run db:push
   npm run db:seed
   ```
3. Connection pooling uses `pg` + `@vercel/functions` (`attachDatabasePool`) + `@prisma/adapter-pg` in `lib/db.ts` for Vercel Fluid Compute.

---

## 4. Pluggable AI/ML Inference Adapter (Hasan, Hamed & Mostafa)

By default (`MODEL_MODE="analytical_wcm"`), `POST /api/inference/soil` and `POST /api/gee/analyze` run the Attema & Ulaby analytical WCM baseline in `lib/wcm.ts`.

When the AI/ML FastAPI service is ready, set these environment variables in Vercel with zero frontend code changes:
```env
MODEL_MODE="ml_service"
ML_SERVICE_URL="https://ml.ardy-ai.example.com/predict/soil-moisture"
ML_SERVICE_API_KEY="your-shared-api-key"
```

---

## 5. In-Situ IoT Webhook Contract (Yousef & Mohammed Samir)

Endpoint: `POST /api/iot/ingest`  
Optional Security Header: `X-ARDY-Webhook-Secret: <IOT_WEBHOOK_SECRET>`

```json
{
  "nodeCode": "ARDY-QNA-01",
  "fieldId": "qena-sector-11",
  "vsmIot": 0.285,
  "soilTempC": 24.6,
  "ecSalinityDsM": 0.9,
  "batteryPct": 96
}
```

Incoming packets auto-register hardware nodes in Neon Postgres, pair strictly against real cached Sentinel-1 snapshots, and compute OLS `argmin(C, D)` drift calibration once ≥ 2 matched pairs arrive.
