import type {
  CalibrationSummary,
  CropClassificationSource,
  CropType,
  IotReadingRecord,
  SoilInferenceRequest,
  SoilInferenceResponse,
  SoilType,
  WcmCoefficients,
} from "@/types/telemetry";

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
    C: -16.4,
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
 * Phase 1 Analytical Water Cloud Model (Attema & Ulaby) inversion engine.
 * Operates strictly on REAL Sentinel-1 SAR & Sentinel-2 optical measurements:
 *   tau^2       = exp(-2 * B * V2 * sec(theta_i))
 *   sigma0_veg  = A * V1 * cos(theta_i) * (1 - tau^2)
 *   sigma0_soil = (sigma0_total - sigma0_veg) / tau^2
 *   m_v         = (sigma0_soil - C) / D
 *
 * Crop classification is NEVER fabricated from a single-date NDVI threshold:
 * it preserves user-declared crop types or reports `Unclassified (pending_ml)`
 * until the AI/ML team connects the multi-temporal crop classifier.
 */
export function runAnalyticalWcmInference(req: SoilInferenceRequest): SoilInferenceResponse {
  const base = BASELINE_WCM_COEFFICIENTS[req.soilType] ?? BASELINE_WCM_COEFFICIENTS.qena_loam;
  const coeffs: WcmCoefficients = {
    ...base,
    ...(req.customCoefficients ?? {}),
  };

  const thetaRad = (clamp(req.incidenceAngleDeg || 38.5, 25, 48) * Math.PI) / 180;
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

  const sigma0_soil_db = round(10 * Math.log10(sigmaSoilLin), 2);
  const sigma0_veg_db = sigmaVegLin > 1e-6 ? round(10 * Math.log10(sigmaVegLin), 2) : -35.0;

  // Linear sensitivity inversion: sigma0_soil_dB = C + D * m_v
  const vsmRaw = (sigma0_soil_db - coeffs.C) / coeffs.D;
  const vsm_m3m3 = round(clamp(vsmRaw, 0.05, 0.48), 3);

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

  // Honest crop reporting: NEVER guess species from a single NDVI threshold
  const hasUserCrop = Boolean(req.cropHint && req.cropHint !== "Unclassified");
  const predictedCrop: CropType = hasUserCrop ? req.cropHint! : "Unclassified";
  const cropClassificationSource: CropClassificationSource = hasUserCrop
    ? "user_declared"
    : "pending_ml";

  let advisoryEn: string;
  let advisoryAr: string;
  if (vsm_m3m3 > coeffs.fieldCapacity + 0.015) {
    advisoryEn = `High dielectric response (ε' = ${permittivityReal}) exceeds Field Capacity (${coeffs.fieldCapacity} m³/m³). Pause irrigation and inspect subsurface drainage to prevent capillary salinization.`;
    advisoryAr = `ارتفاع ثابت العزل الكهربائي (ε' = ${permittivityReal}) يتجاوز السعة الحقلية (${coeffs.fieldCapacity} م³/م³). يُنصح بإيقاف الري وفحص الصرف الزراعي لمنع صعود الأملاح.`;
  } else if (recommendedIrrigationMm >= 14) {
    advisoryEn = `Root-zone moisture (${vsm_m3m3} m³/m³) approaching Permanent Wilting Point (${coeffs.pwpThreshold} m³/m³). Analytical WCM recommends ${recommendedIrrigationMm} mm replenishment across the 250 mm root zone.`;
    advisoryAr = `رطوبة منطقة الجذور (${vsm_m3m3} م³/م³) تقترب من نقطة الذبول الدائم (${coeffs.pwpThreshold} م³/م³). يوصي نموذج WCM بتعويض ${recommendedIrrigationMm} مم لعمق ٢٥٠ مم.`;
  } else if (recommendedIrrigationMm > 0) {
    advisoryEn = `Moderate root-zone drawdown detected within ${skinDepthCm} cm C-band SAR penetration depth. Apply ${recommendedIrrigationMm} mm top-up to restore target reservoir (${round(targetVsm, 3)} m³/m³).`;
    advisoryAr = `انخفاض طفيف في مخزون الرطوبة ضمن عمق النفاذ الراداري (${skinDepthCm} سم). يُوصى بتعويض ${recommendedIrrigationMm} مم للوصول إلى الرطوبة المستهدفة (${round(targetVsm, 3)} م³/م³).`;
  } else {
    advisoryEn = `Root-zone moisture (${vsm_m3m3} m³/m³) is within optimal bounds (${coeffs.pwpThreshold}–${coeffs.fieldCapacity} m³/m³) after WCM canopy decoupling (τ² = ${round(tauSquared, 2)}). Hold irrigation.`;
    advisoryAr = `المخزون الرطوبي (${vsm_m3m3} م³/م³) ضمن النطاق المثالي (${coeffs.pwpThreshold}–${coeffs.fieldCapacity} م³/م³) بعد عزل تشتت الغطاء النباتي (τ² = ${round(tauSquared, 2)}). يُنصح بتأجيل الري.`;
  }

  return {
    modelSource: "analytical_wcm",
    modelVersion: "wcm-attema-ulaby-v1.0",
    vsm_m3m3,
    sigma0_soil_db,
    sigma0_veg_db,
    tauSquared: round(tauSquared, 3),
    laiEstimated: lai,
    permittivityReal,
    permittivityImag,
    skinDepthCm,
    fresnelR0,
    soilTensionKpa,
    pwpThreshold: coeffs.pwpThreshold,
    fieldCapacity: coeffs.fieldCapacity,
    cropStressIndex,
    predictedCrop,
    cropClassificationSource,
    recommendedIrrigationMm,
    waterSavingPct,
    advisoryEn,
    advisoryAr,
    coefficientsUsed: coeffs,
  };
}

/**
 * Pluggable Inference Adapter:
 * - Phase 1 (MODEL_MODE="analytical_wcm"): runs analytical Attema & Ulaby WCM in TypeScript.
 * - Phase 2 (MODEL_MODE="ml_service"): forwards exact GEE feature vector to AI/ML team's FastAPI.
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
        return {
          ...baseline,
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
 * Solves argmin(C, D) || m_v_radar(C, D) - m_v_IoT ||^2 via Ordinary Least Squares
 * strictly on REAL matched (sigma0_vv, vsmIot) ground-truth pairs.
 * Returns null metrics honestly when fewer than 2 real matched pairs exist.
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
  let sumX = 0;
  let sumY = 0;
  let sumXX = 0;
  let sumXY = 0;
  let sumSqBaseErr = 0;
  let sumBias = 0;

  for (const r of matched) {
    const x = r.vsmIot;
    const y = r.matchedSigma0Vv;
    sumX += x;
    sumY += y;
    sumXX += x * x;
    sumXY += x * y;

    const baseErr = r.matchedRadarVsm - r.vsmIot;
    sumSqBaseErr += baseErr * baseErr;
    sumBias += baseErr;
  }

  const meanX = sumX / n;
  const meanY = sumY / n;
  const denom = sumXX - n * meanX * meanX;

  const optimizedD =
    Math.abs(denom) > 1e-6 ? clamp((sumXY - n * meanX * meanY) / denom, 14.0, 34.0) : baseline.D;
  const optimizedC = clamp(meanY - optimizedD * meanX, -22.0, -11.0);

  let sumSqCalErr = 0;
  let sumTotY = 0;
  for (const r of matched) {
    const predCal = clamp((r.matchedSigma0Vv - optimizedC) / optimizedD, 0.05, 0.48);
    const err = predCal - r.vsmIot;
    sumSqCalErr += err * err;
    sumTotY += Math.pow(r.vsmIot - meanX, 2);
  }

  const baselineRmse = round(Math.sqrt(sumSqBaseErr / n), 4);
  const calibratedRmse = round(Math.sqrt(sumSqCalErr / n), 4);
  const rSquared = round(clamp(1 - sumSqCalErr / Math.max(1e-5, sumTotY), 0, 0.995), 3);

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
