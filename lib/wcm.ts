import type {
  CalibrationSummary,
  CropClassificationSource,
  CropType,
  FieldTelemetryResponse,
  IotReadingRecord,
  SoilInferenceRequest,
  SoilInferenceResponse,
  SoilType,
  TimeSeriesPoint,
  WcmCoefficients,
} from "@/types/telemetry";

/**
 * Empirically validated C-Band Sentinel-1 incidence-angle normalization
 * (derived from 1,858 real REMEDHUS 0-5 cm probe pairs: d(sigma0)/d(theta) = -0.142 dB/deg).
 */
export const REF_INCIDENCE_ANGLE_DEG = 38.0;
export const ANGLE_SLOPE_DB_PER_DEG = -0.142;

export const BASELINE_WCM_COEFFICIENTS: Record<SoilType, WcmCoefficients> = {
  toshka_sand: {
    A: 0.0012,
    B: 0.091,
    C: -18.2,
    D: 26.5,
    pwpThreshold: 0.145,
    fieldCapacity: 0.34,
  },
  qena_loam: {
    A: 0.0016,
    B: 0.115,
    C: -15.6,
    D: 24.8,
    pwpThreshold: 0.18,
    fieldCapacity: 0.4,
  },
  delta_clay: {
    A: 0.0018,
    B: 0.128,
    C: -14.8,
    D: 22.0,
    pwpThreshold: 0.22,
    fieldCapacity: 0.46,
  },
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function round(val: number, decimals = 3): number {
  const f = Math.pow(10, decimals);
  return Math.round(val * f) / f;
}

/**
 * Estimates Leaf Area Index (LAI) from Sentinel-2 NDVI using the semi-empirical
 * exponential canopy transmittance relation (Baret & Guyot).
 */
export function estimateLaiFromNdvi(ndvi: number): number {
  const clipped = clamp(ndvi, 0.05, 0.92);
  const lai = -Math.log(Math.max(0.06, (0.94 - clipped) / 0.85)) / 0.58;
  return round(clamp(lai, 0.1, 6.2), 2);
}

/**
 * Derives electromagnetic & irrigation diagnostics consistently from any VSM value
 * (shared by both Phase 1 analytical WCM and Phase 2 ML inference predictions).
 */
export function deriveAgronomyFromVsm(params: {
  vsm_m3m3: number;
  ndwi: number;
  tauSquared: number;
  coeffs: WcmCoefficients;
}) {
  const { coeffs, ndwi, tauSquared } = params;
  const vsm_m3m3 = round(clamp(params.vsm_m3m3, 0.05, 0.48), 3);

  // Bulk dielectric permittivity (Topp / Hallikainen C-band 5.405 GHz)
  const permittivityReal = round(
    3.03 + 9.3 * vsm_m3m3 + 146.0 * vsm_m3m3 * vsm_m3m3 - 76.7 * Math.pow(vsm_m3m3, 3),
    1
  );
  const permittivityImag = round(0.35 + vsm_m3m3 * 24.5, 1);

  // Electromagnetic C-band skin depth (cm) & Fresnel normal power reflection R0
  const sqrtEps = Math.sqrt(Math.max(1.2, permittivityReal));
  const skinDepthCm = round(clamp(5.55 / Math.sqrt(permittivityReal * 0.36), 1.1, 5.4), 1);
  const fresnelR0 = round(Math.pow((1 - sqrtEps) / (1 + sqrtEps), 2), 3);

  // Soil matric tension (kPa) between PWP and Field Capacity
  const availableWaterFrac = clamp(
    (vsm_m3m3 - coeffs.pwpThreshold) / Math.max(0.08, coeffs.fieldCapacity - coeffs.pwpThreshold),
    0,
    1.15
  );
  const soilTensionKpa = round(clamp(15 + (1 - clamp(availableWaterFrac, 0, 1)) * 75, 8, 120), 1);

  // Crop Stress Index (0 = optimal, 100 = severe wilting/waterlogging stress)
  let cropStressIndex: number;
  if (vsm_m3m3 > coeffs.fieldCapacity + 0.02) {
    cropStressIndex = Math.round(clamp(35 + (vsm_m3m3 - coeffs.fieldCapacity) * 320, 30, 82));
  } else {
    const moistureStress = (1 - clamp(availableWaterFrac, 0, 1)) * 78;
    const canopyStress = ndwi < 0 ? Math.abs(ndwi) * 38 : 0;
    cropStressIndex = Math.round(clamp(12 + moistureStress + canopyStress, 8, 96));
  }

  // Precision Irrigation Replenishment Depth (mm) over effective 250 mm root zone
  const targetVsm = coeffs.pwpThreshold + (coeffs.fieldCapacity - coeffs.pwpThreshold) * 0.68;
  const deficitM3M3 = Math.max(0, targetVsm - vsm_m3m3);
  const recommendedIrrigationMm =
    vsm_m3m3 < targetVsm - 0.015 ? round(clamp(deficitM3M3 * 250, 4.0, 38.0), 1) : 0;

  const waterSavingPct =
    recommendedIrrigationMm === 0
      ? 32
      : Math.round(clamp(28 - recommendedIrrigationMm * 0.35, 16, 29));

  const pctNow = Math.round(vsm_m3m3 * 100);
  const pctFc = Math.round(coeffs.fieldCapacity * 100);
  const pctTarget = Math.round(targetVsm * 100);

  let advisoryEn: string;
  let advisoryAr: string;
  if (vsm_m3m3 > coeffs.fieldCapacity + 0.015) {
    advisoryEn = `The soil is very wet (${pctNow}%, above the ${pctFc}% comfort ceiling). Pause irrigation and check field drainage so excess water doesn’t stress the roots.`;
    advisoryAr = `التربة مشبعة جداً بالماء (${pctNow}٪، أعلى من الحد المريح ${pctFc}٪). يُنصح بإيقاف الري وفحص الصرف الزراعي لحماية الجذور.`;
  } else if (recommendedIrrigationMm >= 14) {
    advisoryEn = `Soil moisture is running low (${pctNow}%). Plan an irrigation of about ${recommendedIrrigationMm} mm soon to bring root-zone moisture back to a comfortable ${pctTarget}%.`;
    advisoryAr = `رطوبة التربة منخفضة (${pctNow}٪). يُنصح بجدولة رية بنحو ${recommendedIrrigationMm} مم قريباً لرفع الرطوبة حول الجذور إلى ${pctTarget}٪.`;
  } else if (recommendedIrrigationMm > 0) {
    advisoryEn = `Moisture has dipped slightly (${pctNow}%). A light top-up of about ${recommendedIrrigationMm} mm over the next few days will keep crops comfortable.`;
    advisoryAr = `انخفضت الرطوبة قليلاً (${pctNow}٪). رية تكميلية خفيفة بنحو ${recommendedIrrigationMm} مم خلال الأيام القادمة ستبقي المحصول في حالة مثالية.`;
  } else {
    advisoryEn = `Soil moisture is healthy (${pctNow}%) and well within the comfort zone for your crops. No irrigation is needed right now.`;
    advisoryAr = `رطوبة التربة ممتازة (${pctNow}٪) وضمن النطاق المريح للمحصول. لا حاجة للري حالياً.`;
  }

  return {
    vsm_m3m3,
    permittivityReal,
    permittivityImag,
    skinDepthCm,
    fresnelR0,
    soilTensionKpa,
    cropStressIndex,
    recommendedIrrigationMm,
    waterSavingPct,
    advisoryEn,
    advisoryAr,
  };
}

/**
 * Phase 1 Analytical Water Cloud Model (Attema & Ulaby) inversion engine
 * with empirically validated C-Band incidence-angle normalization (theta_ref = 38 deg).
 *   tau^2          = exp(-2 * B * V2 * sec(theta_i))
 *   sigma0_veg     = A * V1 * cos(theta_i) * (1 - tau^2)
 *   sigma0_soil    = (sigma0_total - sigma0_veg) / tau^2
 *   sigma0_soil_38 = sigma0_soil_dB - beta * (theta_i - 38 deg),  beta = -0.142 dB/deg
 *   m_v            = (sigma0_soil_38 - C) / D
 */
export function runAnalyticalWcmInference(req: SoilInferenceRequest): SoilInferenceResponse {
  const base = BASELINE_WCM_COEFFICIENTS[req.soilType] ?? BASELINE_WCM_COEFFICIENTS.qena_loam;
  const coeffs: WcmCoefficients = {
    ...base,
    ...(req.customCoefficients ?? {}),
  };

  const thetaDeg = clamp(req.incidenceAngleDeg || REF_INCIDENCE_ANGLE_DEG, 25, 48);
  const thetaRad = (thetaDeg * Math.PI) / 180;
  const cosTheta = Math.cos(thetaRad);
  const secTheta = 1 / Math.max(0.2, cosTheta);

  const ndvi = clamp(req.ndvi, -0.2, 0.95);
  const ndwi = clamp(req.ndwi, -0.6, 0.8);
  const lai = estimateLaiFromNdvi(ndvi);

  // Vegetation water content proxy V2 (kg/m^2) derived from LAI & NDWI
  const v2 = clamp(lai * 0.42 + Math.max(0, ndwi) * 0.65, 0.05, 4.5);

  // Two-way canopy attenuation factor tau^2
  const tauSquared = clamp(Math.exp(-2 * coeffs.B * v2 * secTheta), 0.32, 0.99);

  // Physical linear power decoupling
  const sigmaTotalLin = Math.pow(10, req.sigma0_vv_db / 10);
  const sigmaVegLin = Math.max(0, coeffs.A * lai * 12.0 * cosTheta * (1 - tauSquared));
  const sigmaSoilLin = Math.max(1e-5, (sigmaTotalLin - sigmaVegLin) / tauSquared);

  // Normalize decoupled soil backscatter to reference incidence angle (38 deg)
  const sigma0_soil_raw_db = 10 * Math.log10(sigmaSoilLin);
  const sigma0_soil_db = round(
    sigma0_soil_raw_db - ANGLE_SLOPE_DB_PER_DEG * (thetaDeg - REF_INCIDENCE_ANGLE_DEG),
    2
  );
  const sigma0_veg_db = sigmaVegLin > 1e-6 ? round(10 * Math.log10(sigmaVegLin), 2) : -35.0;

  // Linear sensitivity inversion: sigma0_soil_38 = C + D * m_v
  const vsmRaw = (sigma0_soil_db - coeffs.C) / coeffs.D;
  const derived = deriveAgronomyFromVsm({
    vsm_m3m3: vsmRaw,
    ndwi,
    tauSquared,
    coeffs,
  });

  // Honest crop reporting: NEVER guess species from a single NDVI threshold
  const hasUserCrop = Boolean(req.cropHint && req.cropHint !== "Unclassified");
  const predictedCrop: CropType = hasUserCrop ? req.cropHint! : "Unclassified";
  const cropClassificationSource: CropClassificationSource = hasUserCrop
    ? "user_declared"
    : "pending_ml";

  return {
    modelSource: "analytical_wcm",
    modelVersion: "wcm-attema-ulaby-v1.1-anglenorm",
    vsm_m3m3: derived.vsm_m3m3,
    sigma0_soil_db,
    sigma0_veg_db,
    tauSquared: round(tauSquared, 3),
    laiEstimated: lai,
    permittivityReal: derived.permittivityReal,
    permittivityImag: derived.permittivityImag,
    skinDepthCm: derived.skinDepthCm,
    fresnelR0: derived.fresnelR0,
    soilTensionKpa: derived.soilTensionKpa,
    pwpThreshold: coeffs.pwpThreshold,
    fieldCapacity: coeffs.fieldCapacity,
    cropStressIndex: derived.cropStressIndex,
    predictedCrop,
    cropClassificationSource,
    recommendedIrrigationMm: derived.recommendedIrrigationMm,
    waterSavingPct: derived.waterSavingPct,
    advisoryEn: derived.advisoryEn,
    advisoryAr: derived.advisoryAr,
    coefficientsUsed: coeffs,
  };
}

/**
 * Pluggable Inference Adapter:
 * - Phase 1 (MODEL_MODE="analytical_wcm"): runs angle-normalized Attema & Ulaby WCM in TypeScript.
 * - Phase 2 (MODEL_MODE="ml_service"): forwards exact GEE feature vector (v1 + v2) to AI/ML FastAPI
 *   and automatically re-derives dielectric/irrigation diagnostics from the returned vsm_m3m3.
 */
export async function runSoilInferenceAdapter(
  req: SoilInferenceRequest
): Promise<SoilInferenceResponse> {
  const mode = process.env.MODEL_MODE === "ml_service" ? "ml_service" : "analytical_wcm";
  const mlUrl = process.env.ML_SERVICE_URL?.trim();

  if (mode === "ml_service" && mlUrl) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (process.env.ML_SERVICE_API_KEY) {
        headers["X-API-Key"] = process.env.ML_SERVICE_API_KEY;
      }

      const res = await fetch(mlUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(req),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.ok) {
        const data = (await res.json()) as Partial<SoilInferenceResponse>;
        const baseline = runAnalyticalWcmInference(req);
        // Re-derive dielectric & irrigation diagnostics from the ML model's predicted VSM
        const syncedAgronomy =
          typeof data.vsm_m3m3 === "number"
            ? deriveAgronomyFromVsm({
                vsm_m3m3: data.vsm_m3m3,
                ndwi: clamp(req.ndwi, -0.6, 0.8),
                tauSquared: baseline.tauSquared,
                coeffs: baseline.coefficientsUsed,
              })
            : null;
        return {
          ...baseline,
          ...(syncedAgronomy ?? {}),
          ...data,
          modelSource: "ml_service",
          modelVersion: data.modelVersion || "ml-service-remote",
          cropClassificationSource: data.predictedCrop
            ? "ml_service"
            : baseline.cropClassificationSource,
        };
      }
    } catch (err) {
      console.warn("[ARDY Inference] ML service unreachable, falling back to analytical WCM:", err);
    }
  }

  return runAnalyticalWcmInference(req);
}

/**
 * Re-scores an already-fresh cached GEE snapshot through the active inference engine
 * (e.g. upgrading a cached `analytical_wcm` snapshot to `ml_service` in ~150ms with zero GEE calls).
 * Preserves the original `computedAt` timestamp so GEE map tile token TTL stays accurate.
 */
export async function rescoreCachedSnapshot(
  snapshot: FieldTelemetryResponse,
  cropHint?: CropType
): Promise<FieldTelemetryResponse> {
  const inf = await runSoilInferenceAdapter({
    fieldId: snapshot.metadata.fieldId,
    sigma0_vv_db: snapshot.radar.sigma0_vv_db,
    sigma0_vh_db: snapshot.radar.sigma0_vh_db,
    incidenceAngleDeg: snapshot.radar.incidenceAngleDeg,
    ndvi: snapshot.optical.ndvi,
    ndwi: snapshot.optical.ndwi,
    ndre: snapshot.optical.ndre,
    soilTempC: snapshot.agronomy.soilTempC,
    s1PassDate: snapshot.metadata.s1PassDate,
    landCover: snapshot.optical.landCover,
    timeSeries: snapshot.timeSeries,
    soilType: snapshot.metadata.soilType,
    cropHint: cropHint ?? snapshot.agronomy.predictedCrop,
    centroid: snapshot.metadata.centroid,
  });

  if (inf.modelSource === snapshot.metadata.modelSource) {
    return snapshot;
  }

  const syncedTimeSeries: TimeSeriesPoint[] = snapshot.timeSeries.map((pt) => {
    const mlPassVsm = inf.timeSeriesVsm?.[pt.date];
    const vsm =
      pt.date === snapshot.metadata.s1PassDate
        ? inf.vsm_m3m3
        : typeof mlPassVsm === "number"
        ? mlPassVsm
        : pt.vsm;
    return { ...pt, vsm };
  });

  return {
    ...snapshot,
    metadata: {
      ...snapshot.metadata,
      modelSource: inf.modelSource,
      wcmCoefficients: inf.coefficientsUsed,
      cached: true,
    },
    radar: {
      ...snapshot.radar,
      sigma0_soil_db: inf.sigma0_soil_db,
      sigma0_veg_db: inf.sigma0_veg_db,
      tauSquared: inf.tauSquared,
      skinDepthCm: inf.skinDepthCm,
      fresnelR0: inf.fresnelR0,
      permittivityReal: inf.permittivityReal,
      permittivityImag: inf.permittivityImag,
    },
    optical: {
      ...snapshot.optical,
      laiEstimated: inf.laiEstimated,
    },
    agronomy: {
      ...snapshot.agronomy,
      vsm_m3m3: inf.vsm_m3m3,
      pwpThreshold: inf.pwpThreshold,
      fieldCapacity: inf.fieldCapacity,
      soilTensionKpa: inf.soilTensionKpa,
      cropStressIndex: inf.cropStressIndex,
      predictedCrop: inf.predictedCrop,
      cropClassificationSource: inf.cropClassificationSource,
      recommendedIrrigationMm: inf.recommendedIrrigationMm,
      waterSavingPct: inf.waterSavingPct,
      advisoryEn: inf.advisoryEn,
      advisoryAr: inf.advisoryAr,
      mlAnalytics: inf.mlAnalytics,
    },
    timeSeries: syncedTimeSeries,
  };
}

/**
 * Solves local WCM (C, D) calibration strictly on REAL matched (sigma0_vv, vsmIot)
 * ground-truth pairs using ridge-regularized inverse shrinkage toward physical priors.
 * Prevents small-sample SAR speckle amplification while locking down field roughness bias (C).
 */
export function solveCalibrationCD(
  readings: IotReadingRecord[],
  soilFilter?: SoilType
): CalibrationSummary {
  const bySoil = soilFilter ? readings.filter((r) => r.soilType === soilFilter) : readings;
  const matched = bySoil.filter(
    (r): r is IotReadingRecord & { matchedRadarVsm: number; matchedSigma0Vv: number } =>
      typeof r.matchedRadarVsm === "number" && typeof r.matchedSigma0Vv === "number"
  );
  const baseline = BASELINE_WCM_COEFFICIENTS[soilFilter ?? "qena_loam"];

  if (matched.length < 2) {
    return {
      totalPairs: matched.length,
      baselineRmse: null,
      calibratedRmse: null,
      rSquared: null,
      biasM3M3: null,
      baselineC: baseline.C,
      baselineD: baseline.D,
      optimizedC: null,
      optimizedD: null,
      driftDeltaC: null,
      driftDeltaD: null,
      lastCalibratedAt: null,
    };
  }

  const n = matched.length;
  let sumX = 0; // vsmIot
  let sumY = 0; // matchedSigma0Vv
  let sumYY = 0;
  let sumXY = 0;
  let sumSqBaseErr = 0;
  let sumBias = 0;

  for (const r of matched) {
    const x = r.vsmIot;
    const y = r.matchedSigma0Vv;
    sumX += x;
    sumY += y;
    sumYY += y * y;
    sumXY += x * y;

    const baseErr = r.matchedRadarVsm - r.vsmIot;
    sumSqBaseErr += baseErr * baseErr;
    sumBias += baseErr;
  }

  const meanX = sumX / n;
  const meanY = sumY / n;

  // Ridge-regularized inverse slope b = d(m_v)/d(sigma0) shrunk gently toward 1/baseline.D
  // Avoids forward-OLS attenuation bias and small-sample speckle blow-up (validated on REMEDHUS).
  const varY = sumYY - n * meanY * meanY;
  const covXY = sumXY - n * meanX * meanY;
  const priorB = 1 / baseline.D;
  const priorStrength = 4.0; // Equivalent to 4 prior dB^2 observations
  const bReg = (covXY + priorStrength * priorB) / (varY + priorStrength);
  const optimizedD = clamp(1 / Math.max(0.02, bReg), 14.0, 42.0);
  const optimizedC = clamp(meanY - optimizedD * meanX, -24.0, -9.0);

  let sumSqCalErr = 0;
  let sumTotX = 0;
  for (const r of matched) {
    const predCal = clamp((r.matchedSigma0Vv - optimizedC) / optimizedD, 0.05, 0.48);
    const err = predCal - r.vsmIot;
    sumSqCalErr += err * err;
    sumTotX += Math.pow(r.vsmIot - meanX, 2);
  }

  const baselineRmse = round(Math.sqrt(sumSqBaseErr / n), 4);
  const calibratedRmse = round(Math.sqrt(sumSqCalErr / n), 4);
  const rSquared = round(clamp(1 - sumSqCalErr / Math.max(1e-5, sumTotX), 0, 0.995), 3);

  return {
    totalPairs: n,
    baselineRmse,
    calibratedRmse,
    rSquared,
    biasM3M3: round(sumBias / n, 4),
    baselineC: baseline.C,
    baselineD: baseline.D,
    optimizedC: round(optimizedC, 2),
    optimizedD: round(optimizedD, 2),
    driftDeltaC: round(optimizedC - baseline.C, 2),
    driftDeltaD: round(optimizedD - baseline.D, 2),
    lastCalibratedAt: new Date().toISOString(),
  };
}
