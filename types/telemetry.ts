import type { Polygon } from "geojson";

export type SoilType = "toshka_sand" | "qena_loam" | "delta_clay";

export type CropType =
  | "Wheat"
  | "Corn"
  | "Rice"
  | "Sugarcane"
  | "Berseem"
  | "Tomato"
  | "Cotton"
  | "Potato"
  | "Onion"
  | "BroadBean"
  | "SugarBeet"
  | "Citrus"
  | "Mango"
  | "Dates"
  | "Grape"
  | "Olive"
  | "Unclassified";

export type CropClassificationSource = "user_declared" | "ml_service" | "pending_ml";

export type MapLayerId = "true_color" | "sar_vv" | "vsm" | "ndvi" | "ndwi";

export type RasterRenderMode = "smooth" | "raw";

export type DataSourceMode = "gee_live" | "unconfigured";

export type InferenceModelSource = "analytical_wcm" | "ml_service";

export interface WcmCoefficients {
  A: number;
  B: number;
  C: number;
  D: number;
  pwpThreshold: number;
  fieldCapacity: number;
}

export interface FieldRecord {
  id: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  region: string;
  soilType: SoilType;
  cropType: CropType;
  polygon: Polygon;
  areaHectares: number;
  areaFeddans: number;
  centroid: [number, number]; // [lng, lat]
  isPreset: boolean;
  ownerId?: string | null;
  demoSortOrder?: number;
  isOwned?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFieldRequest {
  nameEn: string;
  nameAr?: string;
  region?: string;
  soilType: SoilType;
  cropType: CropType;
  polygon: Polygon;
  isPreset?: boolean; // Honored server-side ONLY for Superadmin
  demoSortOrder?: number;
}

export interface UpdateFieldRequest {
  nameEn?: string;
  nameAr?: string;
  region?: string;
  soilType?: SoilType;
  cropType?: CropType;
  polygon?: Polygon;
  isPreset?: boolean; // Superadmin only: promote to Public Demo / demote to private
  demoSortOrder?: number;
}

export interface FieldAnalyzeRequest {
  fieldId?: string;
  polygon: Polygon;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  soilType?: SoilType;
  cropType?: CropType;
  forceRefresh?: boolean;
}

export interface TimeSeriesPoint {
  date: string;
  sigma0_vv: number;
  sigma0_vh: number;
  ndvi: number;
  ndwi: number;
  vsm: number;
}

export type IrrigationUrgencyCode = "hold" | "schedule" | "urgent" | "drainage_watch";

export interface MlAnalyticsPayload {
  vsmP10: number;
  vsmP90: number;
  uncertaintyHalfwidth: number;
  confidencePct: number;
  forecast6dVsm: number;
  forecast6dDelta: number;
  irrigationUrgency: IrrigationUrgencyCode;
  irrigationUrgencyEn: string;
  irrigationUrgencyAr: string;
  wcmBaselineVsm: number;
  deltaSarActive: boolean;
}

export interface FieldTelemetryResponse {
  metadata: {
    fieldId?: string;
    source: DataSourceMode;
    fallbackReason?: string;
    areaHectares: number;
    areaFeddans: number;
    centroid: [number, number];
    s1PassDate: string;
    s2PassDate: string;
    era5Date: string | null;
    orbitNumber: number;
    revisitDays: number;
    modelSource: InferenceModelSource;
    soilType: SoilType;
    wcmCoefficients: WcmCoefficients;
    cached?: boolean;
    computedAt: string;
  };
  radar: {
    sigma0_vv_db: number;
    sigma0_vh_db: number;
    sigma0_soil_db: number;
    sigma0_veg_db: number;
    tauSquared: number;
    incidenceAngleDeg: number;
    skinDepthCm: number;
    fresnelR0: number;
    permittivityReal: number;
    permittivityImag: number;
  };
  optical: {
    ndvi: number;
    ndwi: number;
    ndre: number | null;
    laiEstimated: number;
    cloudCoverPct: number;
    sclMasked?: boolean;
    landCover?: {
      vegetationPct: number;
      bareSoilPct: number;
      waterPct: number;
    };
  };
  agronomy: {
    vsm_m3m3: number;
    pwpThreshold: number;
    fieldCapacity: number;
    soilTensionKpa: number;
    soilTempC: number | null;
    soilTempSource: "era5_land" | "unavailable";
    cropStressIndex: number; // 0 - 100
    predictedCrop: CropType;
    cropClassificationSource: CropClassificationSource;
    recommendedIrrigationMm: number;
    waterSavingPct: number;
    advisoryEn: string;
    advisoryAr: string;
    mlAnalytics?: MlAnalyticsPayload;
  };
  tileLayers: {
    sarVvUrl: string | null;
    ndviUrl: string | null;
    ndwiUrl: string | null;
    vsmUrl: string | null;
    raw?: {
      sarVvUrl: string | null;
      ndviUrl: string | null;
      ndwiUrl: string | null;
      vsmUrl: string | null;
    };
  };
  timeSeries: TimeSeriesPoint[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Pluggable AI/ML Inference Adapter Contract (Shared with AI/ML Sub-Team)
// ─────────────────────────────────────────────────────────────────────────────
export interface SoilInferenceRequest {
  fieldId?: string;
  sigma0_vv_db: number;
  sigma0_vh_db: number;
  incidenceAngleDeg: number;
  ndvi: number;
  ndwi: number;
  ndre?: number | null;
  soilTempC?: number | null;
  s1PassDate?: string;
  landCover?: {
    vegetationPct: number;
    bareSoilPct: number;
    waterPct: number;
  };
  timeSeries?: TimeSeriesPoint[];
  soilType: SoilType;
  cropHint?: CropType;
  centroid?: [number, number];
  customCoefficients?: Partial<WcmCoefficients>;
}

export interface SoilInferenceResponse {
  modelSource: InferenceModelSource;
  modelVersion: string;
  vsm_m3m3: number;
  sigma0_soil_db: number;
  sigma0_veg_db: number;
  tauSquared: number;
  laiEstimated: number;
  permittivityReal: number;
  permittivityImag: number;
  skinDepthCm: number;
  fresnelR0: number;
  soilTensionKpa: number;
  pwpThreshold: number;
  fieldCapacity: number;
  cropStressIndex: number;
  predictedCrop: CropType;
  cropClassificationSource: CropClassificationSource;
  recommendedIrrigationMm: number;
  waterSavingPct: number;
  advisoryEn: string;
  advisoryAr: string;
  coefficientsUsed: WcmCoefficients;
  mlAnalytics?: MlAnalyticsPayload;
  timeSeriesVsm?: Record<string, number>;
}

// ─────────────────────────────────────────────────────────────────────────────
// In-Situ IoT Ground-Truth & Calibration Contracts (Shared with IoT Sub-Team)
// ─────────────────────────────────────────────────────────────────────────────
export interface IotIngestPayload {
  nodeCode: string;
  fieldId?: string;
  recordedAt?: string;
  vsmIot: number;
  permittivityReal?: number;
  soilTempC: number;
  ecSalinityDsM: number;
  batteryPct?: number;
  matchedRadarVsm?: number;
  matchedSigma0Vv?: number;
  matchedNdvi?: number;
}

export interface IotNodeRecord {
  id: string;
  nodeCode: string;
  fieldId: string;
  fieldNameEn: string;
  soilType: SoilType;
  name: string;
  lat: number;
  lng: number;
  probeType: string;
  linkProtocol: string;
  firmwareVersion: string;
  batteryPct: number;
  status: "online" | "sleep" | "offline";
  lastSeenAt: string;
}

export interface IotReadingRecord {
  id: string;
  nodeId: string;
  nodeCode: string;
  fieldId: string;
  fieldNameEn: string;
  soilType: SoilType;
  recordedAt: string;
  vsmIot: number;
  permittivityReal: number;
  soilTempC: number;
  ecSalinityDsM: number;
  batteryPct: number;
  matchedRadarVsm: number | null;
  matchedSigma0Vv: number | null;
  matchedNdvi: number | null;
  residualM3M3: number | null;
}

export interface CalibrationSummary {
  totalPairs: number;
  baselineRmse: number | null;
  calibratedRmse: number | null;
  rSquared: number | null;
  biasM3M3: number | null;
  baselineC: number;
  baselineD: number;
  optimizedC: number | null;
  optimizedD: number | null;
  driftDeltaC: number | null;
  driftDeltaD: number | null;
  lastCalibratedAt: string | null;
}

export interface SystemStatusResponse {
  gee: {
    configured: boolean;
    mode: DataSourceMode;
    serviceAccountEmail?: string;
  };
  database: {
    configured: boolean;
    connected: boolean;
    mode: "postgres_postgis" | "local_fallback";
    provider: string;
    branch?: string;
    pooled?: boolean;
    postgisVersion?: string;
  };
  inference: {
    mode: InferenceModelSource;
    mlServiceUrlConfigured: boolean;
  };
  iot: {
    webhookAuthEnabled: boolean;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// ARDY AI Field-Aware Chat Contracts (Proxied to Unified ML/AI Service + Neon DB)
// ─────────────────────────────────────────────────────────────────────────────
export type ChatRole = "user" | "assistant";

export interface ChatMessageRecord {
  id: string;
  conversationId: string;
  fieldId: string | null;
  role: ChatRole;
  content: string;
  model?: string | null;
  createdAt: string;
}

export interface ChatRequestPayload {
  conversationId: string;
  message: string;
  fieldId?: string;
  field?: Pick<
    FieldRecord,
    | "id"
    | "slug"
    | "nameEn"
    | "nameAr"
    | "region"
    | "soilType"
    | "cropType"
    | "areaHectares"
    | "areaFeddans"
    | "centroid"
    | "isPreset"
  >;
  telemetry?: Omit<FieldTelemetryResponse, "tileLayers"> | FieldTelemetryResponse;
  iotReadings?: IotReadingRecord[];
}

export interface ChatResponsePayload {
  status: "success";
  model: string;
  conversationId: string;
  answer: string;
  storage: "neon_postgres" | "local_fallback" | "ephemeral_demo";
  createdAt: string;
  guestDemoChat?: {
    used: number;
    limit: number;
    remaining: number;
  };
}
