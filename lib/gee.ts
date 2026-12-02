import fs from "node:fs";
import type {
  FieldAnalyzeRequest,
  FieldTelemetryResponse,
  TimeSeriesPoint,
  WcmCoefficients,
} from "@/types/telemetry";
import { calculatePolygonMetrics, inferSoilTypeFromCoords } from "./geo";
import {
  ANGLE_SLOPE_DB_PER_DEG,
  BASELINE_WCM_COEFFICIENTS,
  REF_INCIDENCE_ANGLE_DEG,
  runAnalyticalWcmInference,
  runSoilInferenceAdapter,
} from "./wcm";

interface ServiceAccountKey {
  client_email: string;
  private_key: string;
  project_id?: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type EEModule = any;

let eeModuleCache: EEModule | null = null;
let initializedPromise: Promise<void> | null = null;
let initializedEmail: string | undefined;

function loadServiceAccountKey(): ServiceAccountKey | null {
  let raw = process.env.GEE_SERVICE_ACCOUNT_KEY?.trim();
  const keyPath = process.env.GEE_SERVICE_ACCOUNT_KEY_PATH?.trim();

  try {
    if (raw) {
      if (
        (raw.startsWith('"') && raw.endsWith('"')) ||
        (raw.startsWith("'") && raw.endsWith("'"))
      ) {
        raw = raw.slice(1, -1).trim();
      }
      const jsonStr = raw.startsWith("{")
        ? raw
        : Buffer.from(raw, "base64").toString("utf8");
      const parsed = JSON.parse(jsonStr) as ServiceAccountKey;
      if (parsed.client_email && parsed.private_key) {
        parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
        return parsed;
      }
    }
    if (keyPath && fs.existsSync(keyPath)) {
      const fileContent = fs.readFileSync(keyPath, "utf8");
      const parsed = JSON.parse(fileContent) as ServiceAccountKey;
      if (parsed.client_email && parsed.private_key) {
        parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
        return parsed;
      }
    }
  } catch (err) {
    console.error("[ARDY GEE] Failed to parse service account credentials:", err);
  }
  return null;
}

export function getGEEConfigInfo(): { configured: boolean; serviceAccountEmail?: string } {
  const key = loadServiceAccountKey();
  if (!key) return { configured: false };
  return { configured: true, serviceAccountEmail: key.client_email };
}

async function getEE(): Promise<EEModule> {
  if (!eeModuleCache) {
    const mod = await import("@google/earthengine");
    eeModuleCache = mod.default ?? mod;
  }
  return eeModuleCache;
}

export async function initGEE(): Promise<EEModule> {
  const key = loadServiceAccountKey();
  if (!key) {
    throw new Error("GEE_SERVICE_ACCOUNT_KEY is not configured in environment variables.");
  }

  const ee = await getEE();

  if (!initializedPromise) {
    initializedPromise = new Promise<void>((resolve, reject) => {
      ee.data.authenticateViaPrivateKey(
        key,
        () => {
          ee.initialize(
            null,
            null,
            () => {
              initializedEmail = key.client_email;
              resolve();
            },
            (err: unknown) => {
              initializedPromise = null;
              reject(err);
            },
            null,
            key.project_id ?? null
          );
        },
        (err: unknown) => {
          initializedPromise = null;
          reject(err);
        }
      );
    });
  }

  await initializedPromise;
  void initializedEmail;
  return ee;
}

export function getTileUrl(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  image: any,
  visParams: { min: number; max: number; palette: string[] }
): Promise<string> {
  return new Promise((resolve, reject) => {
    image.getMapId(visParams, (mapId: { urlFormat?: string } | null, err: unknown) => {
      if (err || !mapId?.urlFormat) {
        reject(err ?? new Error("Earth Engine getMapId returned empty urlFormat"));
      } else {
        resolve(mapId.urlFormat);
      }
    });
  });
}

async function getTileUrlSafe(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  image: any,
  visParams: { min: number; max: number; palette: string[] }
): Promise<{ url: string | null; error?: string }> {
  try {
    const url = await getTileUrl(image, visParams);
    return { url };
  } catch (err) {
    return {
      url: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function evaluateEE<T>(computedObj: any): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    computedObj.evaluate((result: T, err: unknown) => {
      if (err) reject(err);
      else resolve(result);
    });
  });
}

/**
 * Queries 100% REAL Copernicus Sentinel-1 IW GRD (VV/VH/angle), cloud-filtered
 * Sentinel-2 SR Harmonized (B4, B8, B11), and ECMWF ERA5-Land Daily 0–7cm soil
 * temperature (`soil_temperature_level_1`) over the drawn polygon, generates live
 * XYZ raster tile overlays, and extracts multi-temporal pass history.
 */
export async function analyzeFieldWithGEE(
  req: FieldAnalyzeRequest
): Promise<FieldTelemetryResponse> {
  const ee = await initGEE();
  const metrics = calculatePolygonMetrics(req.polygon);
  const soilType = req.soilType ?? inferSoilTypeFromCoords(metrics.centroid[0], metrics.centroid[1]);
  const coeffs: WcmCoefficients = BASELINE_WCM_COEFFICIENTS[soilType];

  const aoi = ee.Geometry.Polygon(req.polygon.coordinates);

  // 1. Sentinel-1 C-Band SAR (10m IW mode, VV + VH)
  const s1All = ee
    .ImageCollection("COPERNICUS/S1_GRD")
    .filterBounds(aoi)
    .filter(ee.Filter.eq("instrumentMode", "IW"))
    .filter(ee.Filter.listContains("transmitterReceiverPolarisation", "VV"))
    .filter(ee.Filter.listContains("transmitterReceiverPolarisation", "VH"));

  const s1Windowed = s1All
    .filterDate(req.startDate, req.endDate)
    .sort("system:time_start", false);

  const s1WindowCount = await evaluateEE<number>(s1Windowed.size());
  const s1Collection =
    s1WindowCount && s1WindowCount > 0
      ? s1Windowed
      : s1All.sort("system:time_start", false).limit(14);

  const s1Count = s1WindowCount > 0 ? s1WindowCount : await evaluateEE<number>(s1Collection.size());
  if (!s1Count || s1Count === 0) {
    throw new Error("No Sentinel-1 IW passes found in Google Earth Engine catalog for this AOI.");
  }

  // Keep unclipped source scene for artifact-free spatial speckle filtering before clipping
  const latestS1Raw = s1Collection.first();
  const latestS1 = latestS1Raw.clip(aoi);

  // 2. Sentinel-2 Surface Reflectance (10m NDVI, 20m NDWI/NDRE, SCL pixel cloud/shadow mask)
  const s2All = ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED").filterBounds(aoi);
  const s2Windowed = s2All.filterDate(req.startDate, req.endDate);
  const s2WindowCount = await evaluateEE<number>(s2Windowed.size());
  const s2Base = s2WindowCount && s2WindowCount > 0 ? s2Windowed : s2All;

  const s2LowCloud = s2Base
    .filter(ee.Filter.lt("CLOUDY_PIXEL_PERCENTAGE", 25))
    .sort("system:time_start", false);

  const s2LowCount = await evaluateEE<number>(s2LowCloud.size());
  const s2Collection =
    s2LowCount > 0
      ? s2LowCloud
      : s2Base.sort("system:time_start", false).limit(14);
  const s2Count = s2LowCount > 0 ? s2LowCount : await evaluateEE<number>(s2Collection.size());

  const latestS2Raw = s2Count > 0 ? s2Collection.first() : null;
  const sclRaw = latestS2Raw ? latestS2Raw.select("SCL") : null;
  // Mask out saturated(1), cloud shadows(3), medium/high clouds(8,9), and cirrus(10) per pixel
  const s2ClearMask = sclRaw
    ? sclRaw.neq(1).and(sclRaw.neq(3)).and(sclRaw.neq(8)).and(sclRaw.neq(9)).and(sclRaw.neq(10))
    : null;
  const latestS2CleanUnclipped =
    latestS2Raw && s2ClearMask ? latestS2Raw.updateMask(s2ClearMask) : latestS2Raw;

  const ndviRawUnclipped = latestS2CleanUnclipped
    ? latestS2CleanUnclipped.normalizedDifference(["B8", "B4"]).rename("NDVI")
    : null;
  const ndwiRawUnclipped = latestS2CleanUnclipped
    ? latestS2CleanUnclipped.normalizedDifference(["B8", "B11"]).rename("NDWI")
    : null;
  const ndreRawUnclipped = latestS2CleanUnclipped
    ? latestS2CleanUnclipped.normalizedDifference(["B8A", "B5"]).rename("NDRE")
    : null;

  // Clipped RAW 10m/20m bands (used for ALL scientific zonal averages + Raw 10m tile mode)
  const ndviImg = ndviRawUnclipped ? ndviRawUnclipped.clip(aoi) : null;
  const ndwiImg = ndwiRawUnclipped ? ndwiRawUnclipped.clip(aoi) : null;
  const ndreImg = ndreRawUnclipped ? ndreRawUnclipped.clip(aoi) : null;
  const vegShareImg = sclRaw ? sclRaw.eq(4).clip(aoi).rename("vegPct") : null;
  const bareShareImg = sclRaw ? sclRaw.eq(5).clip(aoi).rename("barePct") : null;
  const waterShareImg = sclRaw ? sclRaw.eq(6).clip(aoi).rename("waterPct") : null;

  // 3. ECMWF ERA5-Land Daily 0–7cm Topsoil Temperature (Kelvin -> °C) sampled at AOI centroid
  // Filter to a 30-day window before sorting so GEE never sorts 28,000+ images since 1950
  const era5Start = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const era5Point = ee.Geometry.Point(metrics.centroid);
  const latestEra5 = ee
    .ImageCollection("ECMWF/ERA5_LAND/DAILY_AGGR")
    .filterDate(era5Start, req.endDate)
    .sort("system:time_start", false)
    .first();

  // 4. Server-side Canopy-Decoupled Water Cloud Model VSM (Matches lib/wcm.ts per pixel!)
  // Removes two-way vegetation attenuation (tau^2) from Sentinel-2 NDVI/NDWI + S1 incidence angle
  // so lush green crops (high NDVI) match the exact zonal HUD moisture instead of looking dry.
  const computeWcmVsmImage = (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vvBand: any,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ndviBand: any | null,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ndwiBand: any | null
  ) => {
    const thetaDeg = latestS1Raw.select("angle").clamp(25, 48);
    const angleCorrection = thetaDeg
      .subtract(REF_INCIDENCE_ANGLE_DEG)
      .multiply(ANGLE_SLOPE_DB_PER_DEG);

    if (!ndviBand || !ndwiBand) {
      return vvBand
        .subtract(angleCorrection)
        .subtract(coeffs.C)
        .divide(coeffs.D)
        .clamp(0.05, 0.48);
    }
    const thetaRad = thetaDeg.multiply(Math.PI / 180);
    const cosTheta = thetaRad.cos();
    const secTheta = ee.Image(1).divide(cosTheta.max(0.2));

    // Unmask cloud-masked S2 gaps gracefully so S1 radar still covers 100% of the field
    const ndviClamped = ndviBand.unmask(0.15).clamp(0.05, 0.92);
    const lai = ee
      .Image(0.94)
      .subtract(ndviClamped)
      .divide(0.85)
      .max(0.06)
      .log()
      .multiply(-1 / 0.58)
      .clamp(0.1, 6.2);
    const ndwiPos = ndwiBand.unmask(0).clamp(-0.6, 0.8).max(0);
    const v2 = lai.multiply(0.42).add(ndwiPos.multiply(0.65)).clamp(0.05, 4.5);
    const tauSq = v2.multiply(secTheta).multiply(-2 * coeffs.B).exp().clamp(0.32, 0.99);

    const sigmaTotalLin = ee.Image(10).pow(vvBand.divide(10));
    const sigmaVegLin = lai
      .multiply(coeffs.A * 12.0)
      .multiply(cosTheta)
      .multiply(ee.Image(1).subtract(tauSq))
      .max(0);
    const sigmaSoilLin = sigmaTotalLin.subtract(sigmaVegLin).divide(tauSq).max(1e-5);
    const sigmaSoilNormDb = sigmaSoilLin.log10().multiply(10).subtract(angleCorrection);

    return sigmaSoilNormDb.subtract(coeffs.C).divide(coeffs.D).clamp(0.05, 0.48);
  };

  const vsmImg = computeWcmVsmImage(
    latestS1Raw.select("VV"),
    ndviRawUnclipped,
    ndwiRawUnclipped
  )
    .clip(aoi)
    .rename("VSM");

  // Smooth Display Tiles ONLY (speckle-filtered BEFORE clipping for crisp boundaries + bicubic resampling):
  // Keeps wet/saturated blue zones AND dry red zones equally visible (MapLibre slider controls opacity).
  const vvSmoothUnclipped = latestS1Raw
    .select("VV")
    .focalMean(34, "circle", "meters")
    .resample("bicubic");
  const ndviSmoothUnclipped = ndviRawUnclipped
    ? ndviRawUnclipped.focalMean(20, "circle", "meters").resample("bicubic")
    : null;
  const ndwiSmoothUnclipped = ndwiRawUnclipped
    ? ndwiRawUnclipped.focalMean(20, "circle", "meters").resample("bicubic")
    : null;
  const vsmSmoothDisplay = computeWcmVsmImage(
    vvSmoothUnclipped,
    ndviSmoothUnclipped,
    ndwiSmoothUnclipped
  ).clip(aoi);
  const sarSmoothDisplay = vvSmoothUnclipped.clip(aoi);
  const ndviSmoothDisplay = ndviSmoothUnclipped ? ndviSmoothUnclipped.clip(aoi) : null;
  const ndwiSmoothDisplay = ndwiSmoothUnclipped ? ndwiSmoothUnclipped.clip(aoi) : null;

  const combined =
    ndviImg && ndwiImg && ndreImg && vegShareImg && bareShareImg && waterShareImg
      ? latestS1
          .select(["VV", "VH", "angle"])
          .addBands([ndviImg, ndwiImg, ndreImg, vsmImg, vegShareImg, bareShareImg, waterShareImg])
      : latestS1.select(["VV", "VH", "angle"]).addBands([vsmImg]);

  // 5. Build multi-temporal Sentinel-1 & Sentinel-2 pass FeatureCollections (last 14 passes)
  const s1TimeSeriesFc = s1Collection.limit(14).map((img: EEModule) => {
    const meanDict = img.select(["VV", "VH", "angle"]).reduceRegion({
      reducer: ee.Reducer.mean(),
      geometry: aoi,
      scale: 20,
      maxPixels: 1e7,
      bestEffort: true,
    });
    return ee
      .Feature(null, meanDict)
      .set("date", ee.Date(img.get("system:time_start")).format("YYYY-MM-dd"));
  });

  const s2TimeSeriesFc = s2Collection.limit(14).map((img: EEModule) => {
    const ndviBand = img.normalizedDifference(["B8", "B4"]).rename("NDVI");
    const ndwiBand = img.normalizedDifference(["B8", "B11"]).rename("NDWI");
    const meanDict = ndviBand.addBands(ndwiBand).reduceRegion({
      reducer: ee.Reducer.mean(),
      geometry: aoi,
      scale: 20,
      maxPixels: 1e7,
      bestEffort: true,
    });
    return ee
      .Feature(null, meanDict)
      .set("date", ee.Date(img.get("system:time_start")).format("YYYY-MM-dd"));
  });

  // 6. Execute zonal stats, ERA5-Land soil temp, metadata, live Smooth + Raw XYZ tiles, and time-series in parallel
  const vsmVisParams = {
    min: Math.max(0.05, Number((coeffs.pwpThreshold - 0.04).toFixed(2))),
    max: Math.min(0.48, Number(coeffs.fieldCapacity.toFixed(2))),
    palette: ["#d94826", "#eb8a3e", "#e8cf58", "#74c476", "#1d91a8", "#0077b6"],
  };
  const sarVisParams = {
    min: -22,
    max: -5,
    palette: ["#00292d", "#1d5c5a", "#3c756f", "#c2d6c8", "#c3db5f"],
  };
  const ndviVisParams = {
    min: 0.0,
    max: 0.85,
    palette: ["#9b3d2c", "#d99b43", "#c3db5f", "#3c756f", "#1b7a3d"],
  };
  const ndwiVisParams = {
    min: -0.35,
    max: 0.55,
    palette: ["#c95d3e", "#e2b254", "#c2d6c8", "#3c756f", "#0077b6"],
  };

  const [
    stats,
    s1Meta,
    s2Meta,
    era5Data,
    sarVvSmoothTile,
    ndviSmoothTile,
    ndwiSmoothTile,
    vsmSmoothTile,
    sarVvRawTile,
    ndviRawTile,
    ndwiRawTile,
    vsmRawTile,
    s1SeriesRaw,
    s2SeriesRaw,
  ] = await Promise.all([
    evaluateEE<Record<string, number | null>>(
      combined.reduceRegion({
        reducer: ee.Reducer.mean(),
        geometry: aoi,
        scale: 10,
        maxPixels: 1e7,
        bestEffort: true,
      })
    ),
    evaluateEE<{ date: string; orbit: number }>(
      ee.Dictionary({
        date: ee.Date(latestS1.get("system:time_start")).format("YYYY-MM-dd"),
        orbit: ee.Algorithms.If(
          latestS1.get("relativeOrbitNumber_start"),
          latestS1.get("relativeOrbitNumber_start"),
          0
        ),
      })
    ),
    latestS2Raw
      ? evaluateEE<{ date: string; cloudPct: number }>(
          ee.Dictionary({
            date: ee.Date(latestS2Raw.get("system:time_start")).format("YYYY-MM-dd"),
            cloudPct: ee.Algorithms.If(
              latestS2Raw.get("CLOUDY_PIXEL_PERCENTAGE"),
              latestS2Raw.get("CLOUDY_PIXEL_PERCENTAGE"),
              0
            ),
          })
        )
      : Promise.resolve({ date: "", cloudPct: 0 }),
    evaluateEE<{ date?: string; tempK?: number | null }>(
      ee.Dictionary({
        date: ee.Date(latestEra5.get("system:time_start")).format("YYYY-MM-dd"),
        tempK: latestEra5
          .select("soil_temperature_level_1")
          .reduceRegion({
            reducer: ee.Reducer.first(),
            geometry: era5Point,
            scale: 11132,
          })
          .get("soil_temperature_level_1"),
      })
    ).catch(() => ({ date: undefined, tempK: null })),
    getTileUrlSafe(sarSmoothDisplay, sarVisParams),
    ndviSmoothDisplay
      ? getTileUrlSafe(ndviSmoothDisplay, ndviVisParams)
      : Promise.resolve({ url: null }),
    ndwiSmoothDisplay
      ? getTileUrlSafe(ndwiSmoothDisplay, ndwiVisParams)
      : Promise.resolve({ url: null }),
    getTileUrlSafe(vsmSmoothDisplay, vsmVisParams),
    getTileUrlSafe(latestS1.select("VV"), sarVisParams),
    ndviImg ? getTileUrlSafe(ndviImg, ndviVisParams) : Promise.resolve({ url: null }),
    ndwiImg ? getTileUrlSafe(ndwiImg, ndwiVisParams) : Promise.resolve({ url: null }),
    getTileUrlSafe(vsmImg, vsmVisParams),
    evaluateEE<{ features: Array<{ properties: Record<string, unknown> }> }>(s1TimeSeriesFc),
    s2Count > 0
      ? evaluateEE<{ features: Array<{ properties: Record<string, unknown> }> }>(s2TimeSeriesFc)
      : Promise.resolve({ features: [] }),
  ]);

  if (typeof stats.VV !== "number") {
    throw new Error("Sentinel-1 VV band returned null pixels for this polygon (polygon may be too small or outside swath).");
  }

  const sigma0_vv = Number(stats.VV.toFixed(2));
  const sigma0_vh = typeof stats.VH === "number" ? Number(stats.VH.toFixed(2)) : Number((sigma0_vv - 6.8).toFixed(2));
  const incidenceAngleDeg = typeof stats.angle === "number" ? Number(stats.angle.toFixed(1)) : 38.5;
  const ndvi = typeof stats.NDVI === "number" ? Number(stats.NDVI.toFixed(2)) : 0;
  const ndwi = typeof stats.NDWI === "number" ? Number(stats.NDWI.toFixed(2)) : 0;
  const ndre = typeof stats.NDRE === "number" ? Number(stats.NDRE.toFixed(2)) : null;

  const landCover =
    typeof stats.vegPct === "number" &&
    typeof stats.barePct === "number" &&
    typeof stats.waterPct === "number"
      ? {
          vegetationPct: Math.round(stats.vegPct * 100),
          bareSoilPct: Math.round(stats.barePct * 100),
          waterPct: Math.round(stats.waterPct * 100),
        }
      : undefined;

  const soilTempC =
    typeof era5Data.tempK === "number" ? Number((era5Data.tempK - 273.15).toFixed(1)) : null;

  const sarVvUrl = sarVvSmoothTile.url ?? sarVvRawTile.url;
  const ndviUrl = ndviSmoothTile.url ?? ndviRawTile.url;
  const ndwiUrl = ndwiSmoothTile.url ?? ndwiRawTile.url;
  const vsmUrl = vsmSmoothTile.url ?? vsmRawTile.url;
  const tileNote =
    !sarVvUrl && sarVvSmoothTile.error
      ? `Live Copernicus Sentinel-1/2 data active. Raster tiles skipped (${sarVvSmoothTile.error}).`
      : undefined;

  // Merge Sentinel-1 & nearest Sentinel-2 observations into chronological time-series
  const s2Points = (s2SeriesRaw.features ?? [])
    .map((f) => ({
      date: String(f.properties.date ?? ""),
      ts: new Date(String(f.properties.date ?? "")).getTime(),
      ndvi: typeof f.properties.NDVI === "number" ? Number(f.properties.NDVI.toFixed(2)) : null,
      ndwi: typeof f.properties.NDWI === "number" ? Number(f.properties.NDWI.toFixed(2)) : null,
    }))
    .filter((p) => p.date && p.ndvi !== null);

  const timeSeries: TimeSeriesPoint[] = (s1SeriesRaw.features ?? [])
    .map((f) => {
      const date = String(f.properties.date ?? "");
      const vv = typeof f.properties.VV === "number" ? Number(f.properties.VV.toFixed(2)) : null;
      const vh = typeof f.properties.VH === "number" ? Number(f.properties.VH.toFixed(2)) : null;
      const ang = typeof f.properties.angle === "number" ? f.properties.angle : incidenceAngleDeg;
      if (!date || vv === null) return null;

      const ts = new Date(date).getTime();
      let matchedNdvi = ndvi;
      let matchedNdwi = ndwi;
      let minDiff = Infinity;
      for (const s2 of s2Points) {
        const diff = Math.abs(s2.ts - ts);
        if (diff < minDiff) {
          minDiff = diff;
          matchedNdvi = s2.ndvi ?? ndvi;
          matchedNdwi = s2.ndwi ?? ndwi;
        }
      }

      const passInf = runAnalyticalWcmInference({
        fieldId: req.fieldId,
        sigma0_vv_db: vv,
        sigma0_vh_db: vh ?? vv - 6.8,
        incidenceAngleDeg: ang,
        ndvi: matchedNdvi,
        ndwi: matchedNdwi,
        soilType,
        cropHint: req.cropType,
        centroid: metrics.centroid,
      });

      return {
        date,
        sigma0_vv: vv,
        sigma0_vh: vh ?? Number((vv - 6.8).toFixed(2)),
        ndvi: matchedNdvi,
        ndwi: matchedNdwi,
        vsm: passInf.vsm_m3m3,
      } satisfies TimeSeriesPoint;
    })
    .filter((pt): pt is TimeSeriesPoint => pt !== null)
    .sort((a, b) => a.date.localeCompare(b.date));

  // Align latest pass entry with native 10m zonal stats before ML scoring
  const latestPassIdx = timeSeries.findIndex((pt) => pt.date === s1Meta.date);
  if (latestPassIdx >= 0) {
    timeSeries[latestPassIdx] = {
      ...timeSeries[latestPassIdx],
      sigma0_vv,
      sigma0_vh,
      ndvi,
      ndwi,
    };
  } else if (s1Meta.date) {
    timeSeries.push({
      date: s1Meta.date,
      sigma0_vv,
      sigma0_vh,
      ndvi,
      ndwi,
      vsm: 0,
    });
  }

  const latestInference = await runSoilInferenceAdapter({
    fieldId: req.fieldId,
    sigma0_vv_db: sigma0_vv,
    sigma0_vh_db: sigma0_vh,
    incidenceAngleDeg,
    ndvi,
    ndwi,
    ndre,
    soilTempC,
    s1PassDate: s1Meta.date,
    landCover,
    timeSeries,
    soilType,
    cropHint: req.cropType,
    centroid: metrics.centroid,
  });

  // Apply unified model scoring to all historical passes so top card, trend & pass log match 100%
  const syncedTimeSeries: TimeSeriesPoint[] = timeSeries.map((pt) => {
    const mlPassVsm = latestInference.timeSeriesVsm?.[pt.date];
    const vsm =
      pt.date === s1Meta.date
        ? latestInference.vsm_m3m3
        : typeof mlPassVsm === "number"
        ? mlPassVsm
        : pt.vsm;
    return { ...pt, vsm };
  });

  return {
    metadata: {
      fieldId: req.fieldId,
      source: "gee_live",
      fallbackReason: tileNote,
      areaHectares: metrics.areaHectares,
      areaFeddans: metrics.areaFeddans,
      centroid: metrics.centroid,
      s1PassDate: s1Meta.date,
      s2PassDate: s2Meta.date || "Unavailable",
      era5Date: era5Data.date ?? null,
      orbitNumber: Number(s1Meta.orbit ?? 0),
      revisitDays: 6,
      modelSource: latestInference.modelSource,
      soilType,
      wcmCoefficients: latestInference.coefficientsUsed,
      cached: false,
      computedAt: new Date().toISOString(),
    },
    radar: {
      sigma0_vv_db: sigma0_vv,
      sigma0_vh_db: sigma0_vh,
      sigma0_soil_db: latestInference.sigma0_soil_db,
      sigma0_veg_db: latestInference.sigma0_veg_db,
      tauSquared: latestInference.tauSquared,
      incidenceAngleDeg,
      skinDepthCm: latestInference.skinDepthCm,
      fresnelR0: latestInference.fresnelR0,
      permittivityReal: latestInference.permittivityReal,
      permittivityImag: latestInference.permittivityImag,
    },
    optical: {
      ndvi,
      ndwi,
      ndre,
      laiEstimated: latestInference.laiEstimated,
      cloudCoverPct: Number((s2Meta.cloudPct ?? 0).toFixed(1)),
      sclMasked: Boolean(sclRaw),
      landCover,
    },
    agronomy: {
      vsm_m3m3: latestInference.vsm_m3m3,
      pwpThreshold: latestInference.pwpThreshold,
      fieldCapacity: latestInference.fieldCapacity,
      soilTensionKpa: latestInference.soilTensionKpa,
      soilTempC,
      soilTempSource: soilTempC !== null ? "era5_land" : "unavailable",
      cropStressIndex: latestInference.cropStressIndex,
      predictedCrop: latestInference.predictedCrop,
      cropClassificationSource: latestInference.cropClassificationSource,
      recommendedIrrigationMm: latestInference.recommendedIrrigationMm,
      waterSavingPct: latestInference.waterSavingPct,
      advisoryEn: latestInference.advisoryEn,
      advisoryAr: latestInference.advisoryAr,
      mlAnalytics: latestInference.mlAnalytics,
    },
    tileLayers: {
      sarVvUrl,
      ndviUrl,
      ndwiUrl,
      vsmUrl,
      raw: {
        sarVvUrl: sarVvRawTile.url,
        ndviUrl: ndviRawTile.url,
        ndwiUrl: ndwiRawTile.url,
        vsmUrl: vsmRawTile.url,
      },
    },
    timeSeries: syncedTimeSeries,
  };
}
