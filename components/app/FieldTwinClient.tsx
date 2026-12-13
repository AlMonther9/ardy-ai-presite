"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  Tooltip,
} from "recharts";
import {
  Satellite,
  Droplets,
  Sprout,
  Waves,
  Thermometer,
  RefreshCw,
  Download,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  X,
  CheckCircle2,
  AlertTriangle,
  Radio,
  SlidersHorizontal,
  ArrowUpRight,
  Pencil,
} from "lucide-react";
import { useArdySession } from "@/components/auth/AuthSessionProvider";
import type {
  FieldRecord,
  FieldTelemetryResponse,
  IotReadingRecord,
  MapLayerId,
  RasterRenderMode,
  UpdateFieldRequest,
} from "@/types/telemetry";
import {
  formatEgyptianAreaSqm,
  getCropColor,
  getCropLabel,
  getExactPolygonAreaSqm,
  normalizeCropKey,
} from "@/lib/egypt-agronomy";
import AppShell from "./AppShell";
import { ardyButtonClass, ardySegmentClass } from "@/components/ui/ArdyUI";
import { SegmentedGradientBar, SegmentedShareBar } from "./SegmentedMeter";
import ArdyAssistantDrawer from "./ArdyAssistantDrawer";
import ArdyToastNotice from "./ArdyToastNotice";
import EditFieldDialog from "./EditFieldDialog";
import {
  FieldInspectorSkeleton,
  FieldListSkeleton,
  MapCanvasSkeleton,
  SkeletonBar,
} from "./ArdySkeleton";

const FieldInsightsMap = dynamic(() => import("./FieldInsightsMap"), {
  ssr: false,
  loading: () => (
    <MapCanvasSkeleton label="Preparing Copernicus Satellite Intelligence Map..." />
  ),
});

export default function FieldTwinClient() {
  const params = useParams<{ id?: string }>();
  const router = useRouter();
  const routeFieldId = params?.id;

  const [lang, setLang] = useState<"en" | "ar">("en");
  const isAr = lang === "ar";
  const { session, getSignInHref } = useArdySession();
  const userId = session.user?.id ?? null;

  const [fields, setFields] = useState<FieldRecord[]>([]);
  const [selectedField, setSelectedField] = useState<FieldRecord | null>(null);
  const [telemetry, setTelemetry] = useState<FieldTelemetryResponse | null>(null);
  const [iotReadings, setIotReadings] = useState<IotReadingRecord[]>([]);
  const [demoSectionOpen, setDemoSectionOpen] = useState<boolean>(true);
  const [signInPrompt, setSignInPrompt] = useState<{ text: string; key: number } | null>(null);
  const [editingField, setEditingField] = useState<FieldRecord | null>(null);

  const notifySignInRequired = useCallback((text: string) => {
    setSignInPrompt((prev) => ({ text, key: (prev?.key ?? 0) + 1 }));
  }, []);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [activeLayer, setActiveLayer] = useState<MapLayerId>("vsm");
  const [rasterMode, setRasterMode] = useState<RasterRenderMode>("smooth");
  const [layerOpacity, setLayerOpacity] = useState<number>(0.86);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(true);
  const [sensorLogOpen, setSensorLogOpen] = useState<boolean>(false);

  const fetchAnalysis = useCallback(async (target: FieldRecord, forceRefresh = false) => {
    setRefreshing(true);
    setAnalysisError(null);
    try {
      const endDate = new Date().toISOString().slice(0, 10);
      const startDate = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
      const res = await fetch("/api/gee/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fieldId: target.id,
          polygon: target.polygon,
          startDate,
          endDate,
          soilType: target.soilType,
          cropType: target.cropType,
          forceRefresh,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as FieldTelemetryResponse;
        setTelemetry(data);
      } else {
        const errData = (await res.json().catch(() => ({}))) as {
          code?: string;
          error?: string;
          errorAr?: string;
        };
        if (errData.code === "AUTH_REQUIRED") {
          notifySignInRequired(
            isAr
              ? errData.errorAr || "سجّل الدخول لتحديث القراءة من القمر الصناعي مباشرة."
              : errData.error || "Sign in to run live satellite refreshes."
          );
          return;
        }
        setTelemetry(null);
        setAnalysisError(
          (isAr ? errData.errorAr || errData.error : errData.error) ||
            `Live GEE query returned HTTP ${res.status}`
        );
      }
    } catch (err) {
      setTelemetry(null);
      setAnalysisError(err instanceof Error ? err.message : "Unable to reach GEE endpoint");
    } finally {
      setRefreshing(false);
    }
  }, [isAr, notifySignInRequired]);

  // Load tenant-scoped fields & IoT probe logs from Neon Postgres whenever auth state changes
  useEffect(() => {
    let active = true;
    setLoading(true);

    async function loadAll() {
      try {
        const [fieldsRes, iotRes] = await Promise.all([
          fetch("/api/fields", { cache: "no-store" }),
          fetch("/api/iot/ingest", { cache: "no-store" }),
        ]);
        const fieldsData = (await fieldsRes.json()) as { fields?: FieldRecord[] };
        const iotData = iotRes.ok
          ? ((await iotRes.json()) as { readings?: IotReadingRecord[] })
          : { readings: [] };

        if (!active) return;
        const allFields = fieldsData.fields ?? [];
        setFields(allFields);
        setIotReadings(iotData.readings ?? []);

        const initial =
          allFields.find((f) => f.id === routeFieldId || f.slug === routeFieldId) ??
          allFields[0] ??
          null;
        setSelectedField(initial);

        if (initial) {
          await fetchAnalysis(initial, false);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadAll();
    return () => {
      active = false;
    };
  }, [routeFieldId, userId, fetchAnalysis]);

  const handleSelectField = (field: FieldRecord) => {
    setSelectedField(field);
    setInspectorOpen(true);
    if (routeFieldId && field.id !== routeFieldId) {
      router.replace(`/app/fields/${field.id}/twin`, { scroll: false });
    }
    void fetchAnalysis(field, false);
  };

  const handleUpdateField = async (fieldId: string, patch: UpdateFieldRequest) => {
    const res = await fetch(`/api/fields/${fieldId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = (await res.json()) as {
      field?: FieldRecord;
      error?: string;
      errorAr?: string;
    };
    if (!res.ok || !data.field) {
      throw new Error((isAr ? data.errorAr : data.error) || data.error || "Failed to update field");
    }
    const updated = data.field;
    const prev = fields.find((f) => f.id === fieldId);
    setFields((list) => list.map((f) => (f.id === updated.id ? updated : f)));
    setEditingField(null);
    if (selectedField?.id === updated.id) {
      setSelectedField(updated);
      if (prev && (prev.soilType !== updated.soilType || prev.cropType !== updated.cropType)) {
        void fetchAnalysis(updated, false);
      }
    }
  };

  const myFields = useMemo(() => fields.filter((f) => !f.isPreset), [fields]);
  const demoFields = useMemo(() => fields.filter((f) => f.isPreset), [fields]);

  // Aggregate ONLY the user's private fields once they own fields (excluding Demo Pilot Fields from personal total).
  // In Public Demo Mode (or before the user draws their first parcel), summarize the curated Demo Pilot Fields.
  const portfolioStats = useMemo(() => {
    const usingPersonal = session.isAuthenticated && myFields.length > 0;
    const scopeFields = usingPersonal ? myFields : demoFields;
    const totalSqm = scopeFields.reduce(
      (acc, f) => acc + getExactPolygonAreaSqm(f.polygon, f.areaFeddans),
      0
    );
    const cropMap = new Map<string, number>();
    for (const f of scopeFields) {
      const cropKey = normalizeCropKey(f.cropType);
      const fieldSqm = getExactPolygonAreaSqm(f.polygon, f.areaFeddans);
      cropMap.set(cropKey, (cropMap.get(cropKey) ?? 0) + fieldSqm);
    }
    const crops = Array.from(cropMap.entries())
      .map(([crop, sqm]) => ({
        crop,
        sqm,
        ratio: totalSqm > 0 ? sqm / totalSqm : 0,
        color: getCropColor(crop),
      }))
      .sort((a, b) => b.sqm - a.sqm);

    return {
      usingPersonal,
      count: scopeFields.length,
      totalSqm,
      crops,
    };
  }, [session.isAuthenticated, myFields, demoFields]);

  const fieldIotLogs = useMemo(() => {
    if (!selectedField) return [];
    return iotReadings.filter((r) => r.fieldId === selectedField.id).slice(0, 4);
  }, [iotReadings, selectedField]);

  const stressLevel = useMemo(() => {
    const score = telemetry?.agronomy.cropStressIndex ?? 0;
    if (score >= 60) return { labelEn: "Needs Attention", labelAr: "يحتاج انتباه", color: "text-[#f4a261]" };
    if (score >= 35) return { labelEn: "Mild Stress", labelAr: "إجهاد خفيف", color: "text-amber-300" };
    return { labelEn: "Healthy", labelAr: "صحي ومريح", color: "text-lime" };
  }, [telemetry]);

  const humanInsights = useMemo(() => {
    if (!telemetry) return null;
    const { vsm_m3m3, pwpThreshold, fieldCapacity, soilTempC, mlAnalytics } = telemetry.agronomy;
    const { ndvi, ndwi, landCover } = telemetry.optical;

    const vsmPct = Math.round(vsm_m3m3 * 100);
    const dryPct = Math.round(pwpThreshold * 100);
    const fullPct = Math.round(fieldCapacity * 100);
    const paw = (vsm_m3m3 - pwpThreshold) / Math.max(0.08, fieldCapacity - pwpThreshold);

    const moistureLabel =
      vsm_m3m3 > fieldCapacity + 0.015
        ? { en: "Very Wet", ar: "مشبعة جداً", sentenceEn: "very wet soil", sentenceAr: "تربة مشبعة جداً بالماء" }
        : paw >= 0.65
        ? { en: "Well Watered", ar: "رطوبة ممتازة", sentenceEn: "well-watered soil", sentenceAr: "رطوبة تربة ممتازة" }
        : paw >= 0.38
        ? { en: "Comfortable", ar: "رطوبة مناسبة", sentenceEn: "comfortable soil moisture", sentenceAr: "رطوبة تربة مناسبة" }
        : paw >= 0.18
        ? { en: "Getting Dry", ar: "تميل للجفاف", sentenceEn: "low soil moisture", sentenceAr: "رطوبة تربة منخفضة" }
        : { en: "Dry — Needs Water", ar: "جافة — تحتاج ري", sentenceEn: "dry soil", sentenceAr: "تربة جافة تحتاج للري" };

    const canopyLabel =
      ndvi >= 0.55
        ? { en: "Lush & Healthy", ar: "كثيف وصحي", sentenceEn: "lush, healthy crop foliage", sentenceAr: "غطاء نباتي كثيف وصحي" }
        : ndvi >= 0.35
        ? { en: "Active Growth", ar: "نمو نشط", sentenceEn: "actively growing crops", sentenceAr: "محصول في مرحلة نمو نشط" }
        : ndvi >= 0.18
        ? { en: "Light Cover", ar: "غطاء خفيف", sentenceEn: "light early crop cover", sentenceAr: "غطاء نباتي خفيف في بداية النمو" }
        : { en: "Mostly Bare Soil", ar: "تربة مكشوفة", sentenceEn: "mostly bare ground", sentenceAr: "أرض شبه مكشوفة" };

    const targetVsm = pwpThreshold + (fieldCapacity - pwpThreshold) * 0.68;
    const targetPct = Math.round(targetVsm * 100);
    const irrigMm = telemetry.agronomy.recommendedIrrigationMm;

    const advisoryHuman =
      vsm_m3m3 > fieldCapacity + 0.015
        ? {
            en: `The soil is very wet (${vsmPct}%, above the ${fullPct}% comfort ceiling). Pause irrigation and check field drainage to protect the roots.`,
            ar: `التربة مشبعة جداً بالماء (${vsmPct}٪، أعلى من الحد المريح ${fullPct}٪). يُنصح بإيقاف الري وفحص الصرف الزراعي لحماية الجذور.`,
          }
        : irrigMm >= 14
        ? {
            en: `Moisture is running low (${vsmPct}%). Plan an irrigation of about ${Math.round(irrigMm)} mm soon to bring root-zone moisture back to a comfortable ${targetPct}%.`,
            ar: `رطوبة التربة منخفضة (${vsmPct}٪). يُنصح بجدولة رية بنحو ${Math.round(irrigMm)} مم قريباً لرفع الرطوبة حول الجذور إلى ${targetPct}٪.`,
          }
        : irrigMm > 0
        ? {
            en: `Moisture has dipped slightly (${vsmPct}%). A light top-up of about ${Math.round(irrigMm)} mm over the next few days will keep crops comfortable.`,
            ar: `انخفضت الرطوبة قليلاً (${vsmPct}٪). رية تكميلية خفيفة بنحو ${Math.round(irrigMm)} مم خلال الأيام القادمة ستبقي المحصول في حالة مثالية.`,
          }
        : {
            en: `Soil moisture is healthy (${vsmPct}%) and comfortably within the ideal range. No irrigation is needed right now.`,
            ar: `رطوبة التربة ممتازة (${vsmPct}٪) وضمن النطاق المريح للمحصول. لا حاجة للري حالياً.`,
          };

    const leafWaterLabel =
      ndwi >= 0.15
        ? { en: "Well Hydrated", ar: "أوراق مرتوية" }
        : ndwi >= -0.02
        ? { en: "Balanced", ar: "متوازنة" }
        : { en: "Thirsty Leaves", ar: "عطش بالأوراق" };

    const tempLabel =
      soilTempC === null
        ? { en: "Not available", ar: "غير متاح" }
        : soilTempC >= 30
        ? { en: "Hot — Fast Drying", ar: "حارة — تبخر سريع" }
        : soilTempC >= 22
        ? { en: "Warm Topsoil", ar: "دافئة" }
        : soilTempC >= 14
        ? { en: "Mild & Balanced", ar: "معتدلة" }
        : { en: "Cool Topsoil", ar: "باردة" };

    const soilLabelMap = {
      toshka_sand: { en: "Desert Sand", ar: "رمل صحراوي" },
      qena_loam: { en: "Alluvial Loam", ar: "طمي النيل" },
      delta_clay: { en: "Delta Clay", ar: "طين الدلتا" },
    } as const;
    const soilLabel = soilLabelMap[telemetry.metadata.soilType] ?? soilLabelMap.qena_loam;

    const formatDate = (iso: string, arabic: boolean) => {
      const d = new Date(`${iso}T00:00:00Z`);
      if (Number.isNaN(d.getTime())) return iso;
      return d.toLocaleDateString(arabic ? "ar-EG" : "en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
    };

    // Use exact ML conformal confidence when ML service is active; otherwise compute
    // real physical signal confidence from radar canopy penetration (tau^2) + clear-sky %.
    const physicsConfPct = Math.round(
      Math.max(
        40,
        Math.min(
          94,
          (telemetry.radar.tauSquared * 0.68 +
            (1 - Math.min(100, telemetry.optical.cloudCoverPct) / 100) * 0.32) *
            100
        )
      )
    );
    const confidencePct = mlAnalytics ? mlAnalytics.confidencePct : physicsConfPct;
    const confWord =
      confidencePct >= 70
        ? { en: "High", ar: "عالية" }
        : confidencePct >= 50
        ? { en: "Moderate", ar: "متوسطة" }
        : { en: "Early Estimate", ar: "تقدير أولي" };

    const forecast6dPct = mlAnalytics ? Math.round(mlAnalytics.forecast6dVsm * 100) : null;
    const forecastDeltaPct = mlAnalytics ? Math.round(mlAnalytics.forecast6dDelta * 100) : null;
    const p10Pct = mlAnalytics ? Math.round(mlAnalytics.vsmP10 * 100) : null;
    const p90Pct = mlAnalytics ? Math.round(mlAnalytics.vsmP90 * 100) : null;

    return {
      vsmPct,
      dryPct,
      fullPct,
      moistureLabel,
      canopyLabel,
      advisoryHuman,
      leafWaterLabel,
      tempLabel,
      soilLabel,
      vegPct: landCover?.vegetationPct ?? null,
      barePct: landCover?.bareSoilPct ?? null,
      scanDateEn: formatDate(telemetry.metadata.s1PassDate, false),
      scanDateAr: formatDate(telemetry.metadata.s1PassDate, true),
      confidencePct,
      confWord,
      forecast6dPct,
      forecastDeltaPct,
      p10Pct,
      p90Pct,
    };
  }, [telemetry]);

  const moistureReadinessNorm = useMemo(() => {
    if (!telemetry) return 0.5;
    const { vsm_m3m3, pwpThreshold, fieldCapacity } = telemetry.agronomy;
    return (vsm_m3m3 - Math.max(0.05, pwpThreshold - 0.05)) / Math.max(0.15, fieldCapacity - pwpThreshold + 0.1);
  }, [telemetry]);

  const handleExportJson = () => {
    if (!selectedField || !telemetry) return;
    const blob = new Blob(
      [JSON.stringify({ field: selectedField, telemetry, iotLogs: fieldIotLogs }, null, 2)],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ardy-insights-${selectedField.slug}-${telemetry.metadata.s1PassDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell
      lang={lang}
      onToggleLang={() => setLang((p) => (p === "en" ? "ar" : "en"))}
      activeFieldId={selectedField?.id ?? routeFieldId ?? "toshka-sector-4"}
      fullBleed
    >
      {/* Full-Bleed 100vh Edge-to-Edge Satellite Map with Floating Frosted Smoked-Glass Cockpit */}
      <div className="relative w-full min-h-screen lg:h-screen flex flex-col bg-[#0a0f0e] text-cream lg:overflow-hidden">
        {/* FULL-BLEED MAP LAYER (Flows edge-to-edge behind top glass header & right glass drawer on desktop) */}
        <div className="relative w-full h-[620px] sm:h-[680px] lg:h-full lg:absolute lg:inset-0">
          <FieldInsightsMap
            fields={fields}
            selectedField={selectedField}
            telemetry={telemetry}
            activeLayer={activeLayer}
            rasterMode={rasterMode}
            layerOpacity={layerOpacity}
            onSelectField={handleSelectField}
            onToggleInspector={() => setInspectorOpen((v) => !v)}
            onTileTokenExpired={() => {
              if (selectedField && !refreshing) {
                void fetchAnalysis(selectedField, true);
              }
            }}
            lang={lang}
          />

          {/* TOP FLOATING LAYER SWITCHER & LIVE STATUS PILLS */}
          <div className="absolute top-[68px] left-3.5 right-3.5 lg:right-[442px] xl:right-[462px] z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            {/* Layer Switcher Frosted Glass Pill */}
            <div className="pointer-events-auto flex items-center gap-1 ardy-glass-pill rounded-2xl p-1.5 overflow-x-auto max-w-full">
              {(
                [
                  { id: "true_color", en: "Satellite", ar: "صور القمر" },
                  { id: "vsm", en: "Soil Moisture", ar: "رطوبة التربة" },
                  { id: "sar_vv", en: "Radar View", ar: "عرض الرادار" },
                  { id: "ndvi", en: "Crop Health", ar: "صحة الزرع" },
                  { id: "ndwi", en: "Leaf Water", ar: "مياه الأوراق" },
                ] as const
              ).map((layer) => (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => setActiveLayer(layer.id)}
                  className={ardySegmentClass({
                    active: activeLayer === layer.id,
                    tone: "dark",
                  })}
                >
                  {isAr ? layer.ar : layer.en}
                </button>
              ))}

              {activeLayer !== "true_color" && (
                <>
                  <div className="hidden sm:inline-flex items-center gap-0.5 pl-2 border-l border-white/15 text-[10px] font-mono">
                    <button
                      type="button"
                      onClick={() => setRasterMode("smooth")}
                      className={`px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                        rasterMode === "smooth"
                          ? "bg-white/[0.16] text-lime font-bold"
                          : "text-cream/65 hover:text-cream"
                      }`}
                      title="Speckle-filtered smooth continuous heatmap over crisp farmland"
                    >
                      Smooth
                    </button>
                    <button
                      type="button"
                      onClick={() => setRasterMode("raw")}
                      className={`px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                        rasterMode === "raw"
                          ? "bg-white/[0.16] text-lime font-bold"
                          : "text-cream/65 hover:text-cream"
                      }`}
                      title="Raw unsmoothed 10m Sentinel satellite pixels"
                    >
                      10m Raw
                    </button>
                  </div>
                  <label className="hidden md:inline-flex items-center gap-1.5 pl-2 pr-1.5 border-l border-white/15 text-[10px] font-mono text-cream/75">
                    <SlidersHorizontal className="w-3 h-3 text-lime" />
                    <input
                      type="range"
                      min={0.25}
                      max={1}
                      step={0.05}
                      value={layerOpacity}
                      onChange={(e) => setLayerOpacity(parseFloat(e.target.value))}
                      className="w-14 h-1 accent-lime cursor-pointer"
                      aria-label="Raster overlay opacity"
                    />
                  </label>
                </>
              )}
            </div>

            {/* Live Pass Status + Refresh Frosted Glass Pills */}
            <div className="pointer-events-auto flex items-center gap-1.5">
              <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl ardy-glass-pill text-[11px]">
                <Satellite className="w-3.5 h-3.5 text-lime" />
                <span className="text-lime font-semibold">
                  {refreshing
                    ? isAr
                      ? "جاري التحديث..."
                      : "Updating scan..."
                    : !telemetry
                    ? isAr
                      ? "بانتظار الاتصال"
                      : "Feed offline"
                    : isAr
                    ? "بيانات القمر مباشر"
                    : "Live Satellite Scan"}
                </span>
                {telemetry && humanInsights && (
                  <span className="hidden xl:inline text-cream/70">
                    • {isAr ? `تحديث ${humanInsights.scanDateAr}` : `Updated ${humanInsights.scanDateEn}`}
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={!selectedField || refreshing}
                onClick={() => {
                  if (!selectedField) return;
                  if (!session.isAuthenticated) {
                    notifySignInRequired(
                      isAr
                        ? "الوضع التجريبي يعرض القراءات المخزّنة. سجّل الدخول لتحديث المسح الفضائي مباشرة."
                        : "Demo mode displays cached satellite passes. Sign in to run a live refresh."
                    );
                    return;
                  }
                  setSignInPrompt(null);
                  void fetchAnalysis(selectedField, true);
                }}
                title={isAr ? "تحديث القراءة من القمر الصناعي" : "Refresh latest satellite scan"}
                className="p-2 rounded-xl ardy-glass-pill text-cream hover:text-lime disabled:opacity-50 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          {/* FLOATING SMOKED-GLASS FIELD INSPECTOR CARD (Vertically Scrollable Like Right Drawer) */}
          {selectedField && inspectorOpen && (
            <div className="absolute left-3.5 bottom-16 sm:top-[126px] sm:bottom-auto z-20 w-[calc(100%-28px)] sm:w-[336px] max-h-[calc(100%-140px)] sm:max-h-[calc(100vh-192px)] flex flex-col rounded-[22px] ardy-glass-floating text-cream overflow-hidden">
              {/* Card Header (Pinned) */}
              <div className="shrink-0 px-4 py-3.5 border-b border-white/[0.10] flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-cream truncate">
                      {isAr ? selectedField.nameAr : selectedField.nameEn}
                    </h2>
                  </div>
                  <p className="text-[11px] text-cream/70 mt-0.5">
                    {formatEgyptianAreaSqm(
                      getExactPolygonAreaSqm(selectedField.polygon, selectedField.areaFeddans),
                      lang,
                      "full"
                    )}{" "}
                    •{" "}
                    {telemetry?.agronomy.cropClassificationSource === "pending_ml" ||
                    selectedField.cropType === "Unclassified" ? (
                      <span className="text-amber-200/90">
                        {isAr ? "لم يُحدد المحصول بعد" : "Crop not set yet"}
                      </span>
                    ) : (
                      getCropLabel(
                        telemetry?.agronomy.predictedCrop ?? selectedField.cropType,
                        lang
                      )
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedField.canEdit) {
                        setEditingField(selectedField);
                        return;
                      }
                      if (!session.isAuthenticated) {
                        notifySignInRequired(
                          isAr
                            ? "سجّل الدخول لتعديل بيانات حقولك الخاصة أو إضافة حقول جديدة."
                            : "Sign in to edit your own fields or create new parcels."
                        );
                        return;
                      }
                      notifySignInRequired(
                        isAr
                          ? "الحقول التجريبية العامة للعرض فقط — يمكنك تعديل حقولك الخاصة من هنا أو من لوحة الحقول."
                          : "Shared demo fields are read-only — select one of your own fields to edit its details."
                      );
                    }}
                    title={isAr ? "تعديل بيانات الحقل" : "Edit field info"}
                    aria-label={isAr ? "تعديل بيانات الحقل" : "Edit field info"}
                    className="p-1.5 rounded-lg text-cream/70 hover:text-lime hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectorOpen(false)}
                    aria-label="Close inspector card"
                    className="p-1 rounded-lg text-cream/60 hover:text-cream hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {analysisError ? (
                <div className="p-4 space-y-2 text-xs">
                  <div className="rounded-xl bg-red-500/15 border border-red-400/35 p-3 text-red-200 text-[11px] leading-relaxed">
                    {analysisError}
                  </div>
                  <p className="text-[11px] text-cream/65">
                    {isAr
                      ? "النظام يعرض قراءات الأقمار الصناعية الحقيقية فقط بدون بيانات افتراضية."
                      : "Live satellite data is temporarily unavailable for this parcel."}
                  </p>
                </div>
              ) : loading || !telemetry || !humanInsights ? (
                <FieldInspectorSkeleton
                  label={
                    isAr
                      ? "جاري قراءة حالة الحقل من القمر الصناعي..."
                      : "Reading latest field health from orbit..."
                  }
                />
              ) : (
                <div className="flex-1 min-h-0 overflow-y-auto ardy-glass-scroll p-4 space-y-3.5">
                  {/* Plant Water Stress Meter */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-cream/80 font-medium">
                        {isAr ? "حالة إجهاد المحصول" : "Plant Water Stress"}
                      </span>
                      <span className={`font-semibold ${stressLevel.color}`}>
                        {isAr ? stressLevel.labelAr : stressLevel.labelEn}{" "}
                        <span className="font-mono text-[10.5px] opacity-80">
                          ({telemetry.agronomy.cropStressIndex}/100)
                        </span>
                      </span>
                    </div>
                    <div className="relative h-2 rounded-full bg-gradient-to-r from-[#2ea085] via-[#c3db5f] via-60% to-[#d95f3b]">
                      <span
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-cream border-2 border-[#0e1312] shadow-md transition-all duration-500"
                        style={{ left: `${Math.min(98, Math.max(2, telemetry.agronomy.cropStressIndex))}%` }}
                      />
                    </div>
                    <p className="text-[11.5px] text-cream/85 leading-relaxed pt-0.5">
                      {isAr ? humanInsights.advisoryHuman.ar : humanInsights.advisoryHuman.en}
                    </p>
                  </div>

                  {/* 2x2 Plain-Language Field Health Grid */}
                  <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-white/[0.10]">
                    <div
                      className="rounded-xl bg-white/[0.05] border border-white/[0.09] p-2.5 flex items-start gap-2"
                      title={`Volumetric moisture: ${telemetry.agronomy.vsm_m3m3.toFixed(3)} m³/m³`}
                    >
                      <Droplets className="w-4 h-4 text-lime shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-[10px] text-cream/60">
                          {isAr ? "رطوبة التربة" : "Soil Moisture"}
                        </div>
                        <div className="text-xs font-bold text-cream mt-0.5">
                          {humanInsights.vsmPct}%
                        </div>
                        <div className="text-[10.5px] text-lime/90 truncate">
                          {isAr ? humanInsights.moistureLabel.ar : humanInsights.moistureLabel.en}
                        </div>
                      </div>
                    </div>

                    <div
                      className="rounded-xl bg-white/[0.05] border border-white/[0.09] p-2.5 flex items-start gap-2"
                      title={`NDVI: ${telemetry.optical.ndvi} • NDRE: ${telemetry.optical.ndre ?? "N/A"}`}
                    >
                      <Sprout className="w-4 h-4 text-lime shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-[10px] text-cream/60">
                          {isAr ? "صحة الغطاء النباتي" : "Crop Canopy"}
                        </div>
                        <div className="text-xs font-bold text-cream mt-0.5 truncate">
                          {isAr ? humanInsights.canopyLabel.ar : humanInsights.canopyLabel.en}
                        </div>
                        <div className="text-[10.5px] text-cream/65 truncate">
                          {humanInsights.vegPct !== null
                            ? isAr
                              ? `${humanInsights.vegPct}٪ غطاء أخضر`
                              : `${humanInsights.vegPct}% green cover`
                            : isAr
                            ? `مؤشر الخضرة ${telemetry.optical.ndvi}`
                            : `Vigor index ${telemetry.optical.ndvi}`}
                        </div>
                      </div>
                    </div>

                    <div
                      className="rounded-xl bg-white/[0.05] border border-white/[0.09] p-2.5 flex items-start gap-2"
                      title={`NDWI: ${telemetry.optical.ndwi} • Clouds: ${telemetry.optical.cloudCoverPct}%`}
                    >
                      <Satellite className="w-4 h-4 text-lime shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-[10px] text-cream/60">
                          {isAr ? "ارتواء الأوراق" : "Leaf Hydration"}
                        </div>
                        <div className="text-xs font-bold text-cream mt-0.5 truncate">
                          {isAr ? humanInsights.leafWaterLabel.ar : humanInsights.leafWaterLabel.en}
                        </div>
                        <div className="text-[10.5px] text-cream/65 truncate">
                          {telemetry.optical.cloudCoverPct <= 10
                            ? isAr
                              ? "سماء صافية"
                              : "Clear sky scan"
                            : isAr
                            ? `غيوم ${telemetry.optical.cloudCoverPct}٪`
                            : `${telemetry.optical.cloudCoverPct}% clouds`}
                        </div>
                      </div>
                    </div>

                    <div
                      className="rounded-xl bg-white/[0.05] border border-white/[0.09] p-2.5 flex items-start gap-2"
                      title={`Topsoil temperature (0-7 cm) • Penetration depth ${telemetry.radar.skinDepthCm} cm`}
                    >
                      <Thermometer className="w-4 h-4 text-lime shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-[10px] text-cream/60">
                          {isAr ? "حرارة التربة" : "Soil Temperature"}
                        </div>
                        <div className="text-xs font-bold text-cream mt-0.5">
                          {telemetry.agronomy.soilTempC !== null
                            ? `${telemetry.agronomy.soilTempC}°C`
                            : "—"}
                        </div>
                        <div className="text-[10.5px] text-cream/65 truncate">
                          {isAr ? humanInsights.tempLabel.ar : humanInsights.tempLabel.en}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Plain-Language Irrigation Action Banner */}
                  <div
                    className={`rounded-xl p-3 border flex items-start gap-2.5 ${
                      telemetry.agronomy.recommendedIrrigationMm > 0
                        ? "bg-amber-400/12 border-amber-300/30 text-amber-100"
                        : "bg-lime/10 border-lime/30 text-cream"
                    }`}
                  >
                    {telemetry.agronomy.recommendedIrrigationMm > 0 ? (
                      <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-lime shrink-0 mt-0.5" />
                    )}
                    <div className="text-[11.5px] leading-snug space-y-0.5">
                      <strong className="block font-semibold">
                        {telemetry.agronomy.recommendedIrrigationMm >= 14
                          ? isAr
                            ? `يُوصى بالري قريباً (نحو ${Math.round(telemetry.agronomy.recommendedIrrigationMm)} مم)`
                            : `Plan Irrigation Soon (~${Math.round(telemetry.agronomy.recommendedIrrigationMm)} mm)`
                          : telemetry.agronomy.recommendedIrrigationMm > 0
                          ? isAr
                            ? `رية تكميلية خفيفة (نحو ${Math.round(telemetry.agronomy.recommendedIrrigationMm)} مم)`
                            : `Light Top-Up Suggested (~${Math.round(telemetry.agronomy.recommendedIrrigationMm)} mm)`
                          : isAr
                          ? "لا حاجة للري اليوم"
                          : "No Irrigation Needed Today"}
                      </strong>
                      <span className="text-cream/75 text-[11px] block">
                        {telemetry.agronomy.recommendedIrrigationMm > 0
                          ? isAr
                            ? `تحتاج الأرض نحو ${Math.round(
                                telemetry.agronomy.recommendedIrrigationMm *
                                  10 *
                                  selectedField.areaHectares
                              ).toLocaleString()} م³ من المياه لكامل المساحة.`
                            : `Roughly ${Math.round(
                                telemetry.agronomy.recommendedIrrigationMm *
                                  10 *
                                  selectedField.areaHectares
                              ).toLocaleString()} m³ of water across this entire field.`
                          : isAr
                          ? `مخزون المياه حول الجذور مريح (${humanInsights.vsmPct}٪ ضمن نطاق ${humanInsights.dryPct}–${humanInsights.fullPct}٪ لـ ${humanInsights.soilLabel.ar}).`
                          : `Root-zone water sits comfortably at ${humanInsights.vsmPct}% (ideal for ${humanInsights.soilLabel.en}: ${humanInsights.dryPct}–${humanInsights.fullPct}%).`}
                      </span>
                    </div>
                  </div>

                  {/* Humanized Next 6 Days Forecast & Confidence Card */}
                  {telemetry.agronomy.mlAnalytics && humanInsights.forecast6dPct !== null ? (
                    <div className="rounded-xl bg-white/[0.06] border border-lime/25 p-3 space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-lime font-semibold">
                          {isAr ? "توقعات الأيام الـ ٦ القادمة" : "Next 6 Days Outlook"}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-lime/15 border border-lime/30 text-lime font-semibold text-[10px]">
                          {isAr
                            ? telemetry.agronomy.mlAnalytics.irrigationUrgencyAr
                            : telemetry.agronomy.mlAnalytics.irrigationUrgencyEn}
                        </span>
                      </div>
                      <p className="text-cream/85 leading-relaxed">
                        {isAr
                          ? `من المتوقع أن تصبح الرطوبة نحو ${humanInsights.forecast6dPct}٪ خلال ٦ أيام${
                              humanInsights.forecastDeltaPct && humanInsights.forecastDeltaPct < 0
                                ? ` (انخفاض تدريجي بنحو ${Math.abs(humanInsights.forecastDeltaPct)}٪)`
                                : " (مستقرة تقريباً)"
                            }.`
                          : `Moisture is projected around ${humanInsights.forecast6dPct}% in 6 days${
                              humanInsights.forecastDeltaPct && humanInsights.forecastDeltaPct < 0
                                ? ` (easing by ~${Math.abs(humanInsights.forecastDeltaPct)}%)`
                                : " (holding steady)"
                            }.`}
                      </p>
                      <div className="flex items-center justify-between text-[10.5px] text-cream/75 pt-0.5">
                        <span>
                          {isAr
                            ? `النطاق: ${humanInsights.p10Pct}٪ – ${humanInsights.p90Pct}٪`
                            : `Range: ${humanInsights.p10Pct}%–${humanInsights.p90Pct}%`}
                        </span>
                        <span className="font-semibold text-lime">
                          {isAr
                            ? `الثقة: ${humanInsights.confidencePct}٪ (${humanInsights.confWord.ar})`
                            : `Confidence: ${humanInsights.confidencePct}% (${humanInsights.confWord.en})`}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-white/[0.05] border border-white/[0.10] px-3 py-2 flex items-center justify-between text-[11px]">
                      <span className="text-cream/70">
                        {isAr ? "درجة ثقة القراءة" : "Reading Confidence"}
                      </span>
                      <span className="font-semibold text-lime">
                        {humanInsights.confidencePct}% ({isAr ? humanInsights.confWord.ar : humanInsights.confWord.en})
                      </span>
                    </div>
                  )}

                  {/* Expandable Technical Radar & Sensor Details (Full Engineering Telemetry on Demand) */}
                  <div className="border-t border-white/[0.10] pt-2">
                    <button
                      type="button"
                      onClick={() => setSensorLogOpen((v) => !v)}
                      className="w-full flex items-center justify-between py-1.5 text-xs font-semibold text-cream/85 hover:text-lime transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Radio className="w-3.5 h-3.5 text-lime" />
                        {isAr ? "التفاصيل الفنية والمجسات" : "Technical Radar & Sensor Details"}
                      </span>
                      {sensorLogOpen ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>

                    {sensorLogOpen && (
                      <div className="mt-2 space-y-2.5 font-mono text-[10px]">
                        {/* Full Engineering Metrics for ECE / Agronomy Specialists */}
                        <div className="rounded-lg bg-white/[0.05] border border-white/[0.08] p-2.5 space-y-1 text-cream/80">
                          <span className="text-lime uppercase block font-bold text-[9.5px]">
                            {isAr ? "معاملات الرادار والعزل" : "Radar & Dielectric Specs"}
                          </span>
                          <div className="flex justify-between">
                            <span className="text-cream/60">VSM / Tension</span>
                            <span>
                              {telemetry.agronomy.vsm_m3m3.toFixed(3)} m³/m³ • {telemetry.agronomy.soilTensionKpa} kPa
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-cream/60">S1 VV / VH / θᵢ</span>
                            <span>
                              {telemetry.radar.sigma0_vv_db} / {telemetry.radar.sigma0_vh_db} dB ({telemetry.radar.incidenceAngleDeg}°)
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-cream/60">σ⁰_soil / τ² / ε&apos;</span>
                            <span>
                              {telemetry.radar.sigma0_soil_db} dB • {telemetry.radar.tauSquared} • {telemetry.radar.permittivityReal}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-cream/60">NDVI / NDRE / NDWI</span>
                            <span>
                              {telemetry.optical.ndvi} / {telemetry.optical.ndre ?? "—"} / {telemetry.optical.ndwi}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-cream/60">PWP / FC • C / D</span>
                            <span>
                              {telemetry.agronomy.pwpThreshold}/{telemetry.agronomy.fieldCapacity} • {telemetry.metadata.wcmCoefficients.C}/{telemetry.metadata.wcmCoefficients.D}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <span className="text-lime uppercase block font-bold">
                            {isAr ? `مجسات الحقل (${fieldIotLogs.length})` : `Field Sensors (${fieldIotLogs.length})`}
                          </span>
                          {fieldIotLogs.length > 0 ? (
                            fieldIotLogs.map((log) => (
                              <div
                                key={log.id}
                                className="flex items-center justify-between rounded-lg bg-white/[0.06] border border-white/[0.08] px-2.5 py-1.5 text-cream/85"
                              >
                                <span>
                                  {log.nodeCode} ({log.recordedAt.slice(5, 10)})
                                </span>
                                <span className="text-lime font-bold">
                                  {Math.round(log.vsmIot * 100)}% • {log.ecSalinityDsM} dS/m
                                </span>
                              </div>
                            ))
                          ) : (
                            <div className="rounded-lg bg-white/[0.05] border border-white/[0.08] px-2.5 py-2 text-cream/65 font-sans leading-relaxed">
                              {isAr
                                ? "لا توجد مجسات أرضية مربوطة بهذا الحقل حالياً — نعتمد على قراءات القمر الصناعي."
                                : "No ground sensor installed on this parcel yet — monitored via satellite."}
                            </div>
                          )}
                        </div>

                        <div className="space-y-1">
                          <span className="text-cream/65 uppercase block font-bold">
                            {isAr ? "آخر تمريرات القمر الصناعي" : "Recent Satellite Passes"}
                          </span>
                          {[...telemetry.timeSeries]
                            .reverse()
                            .slice(0, 4)
                            .map((p) => (
                              <div
                                key={p.date}
                                className="flex items-center justify-between rounded-lg bg-white/[0.06] border border-white/[0.08] px-2.5 py-1.5 text-cream/85"
                              >
                                <span>{p.date}</span>
                                <span>
                                  {Math.round(p.vsm * 100)}% moisture • VV {p.sigma0_vv} dB
                                </span>
                              </div>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Quick Actions Footer */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleExportJson}
                      className={ardyButtonClass({ variant: "secondary", tone: "dark", size: "sm" })}
                    >
                      <Download className="w-3.5 h-3.5 text-lime" />
                      <span>{isAr ? "تنزيل التقرير" : "Export Report"}</span>
                    </button>
                    <Link
                      href="/app"
                      className={ardyButtonClass({ variant: "primary", tone: "dark", size: "sm" })}
                    >
                      <span>{isAr ? "لوحة الحقول" : "Full Console"}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Re-open inspector pill if user closed it */}
          {selectedField && !inspectorOpen && (
            <button
              type="button"
              onClick={() => setInspectorOpen(true)}
              className="absolute left-3.5 top-[126px] z-20 px-3.5 py-2 rounded-xl ardy-glass-pill text-lime font-mono text-xs font-bold hover:border-lime/55 transition-colors cursor-pointer"
            >
              Show Field Inspector
            </button>
          )}

          {/* Compact Vertical Moisture Scale (Floats directly beside right glass drawer) */}
          <div className="hidden sm:flex absolute bottom-4 right-4 lg:right-[442px] xl:right-[462px] z-20 items-center gap-2 rounded-xl ardy-glass-pill px-2.5 py-2 text-[9.5px] font-medium text-cream/85">
            <div className="flex flex-col justify-between h-24 text-right">
              <span>{isAr ? "جاف" : "Dry"}</span>
              <span>{isAr ? "متوسط" : "Mid"}</span>
              <span>{isAr ? "رطب" : "Wet"}</span>
            </div>
            <div className="w-2 h-24 rounded-full bg-gradient-to-t from-[#0077b6] via-[#74c476] via-50% to-[#d94826]" />
          </div>
        </div>

        {/* FLOATING RIGHT FROSTED SMOKED-GLASS INSIGHTS DRAWER (Overlaps edge-to-edge map on desktop) */}
        <aside className="w-full lg:w-[412px] xl:w-[432px] lg:absolute lg:top-[68px] lg:right-3.5 lg:bottom-3.5 z-20 lg:rounded-[24px] ardy-glass-panel lg:overflow-y-auto ardy-glass-scroll p-3.5 sm:p-4 space-y-2.5">
          {/* 1. Basin Portfolio Header */}
          <div className="flex items-start justify-between gap-3 border-b border-white/[0.11] pb-2.5">
            <div>
              <h1 className="text-base font-bold text-cream font-sans">
                {isAr ? "مرصد حقول أرضي" : "ARDY Field Insights"}
              </h1>
              <span className="text-[11px] text-cream/65 block mt-0.5">
                {portfolioStats.usingPersonal
                  ? isAr
                    ? `${portfolioStats.count} حقل خاص بك • ${humanInsights ? `آخر تحديث ${humanInsights.scanDateAr}` : "جاري المزامنة..."}`
                    : `${portfolioStats.count} private field${portfolioStats.count === 1 ? "" : "s"} • ${humanInsights ? `Updated ${humanInsights.scanDateEn}` : "Syncing..."}`
                  : isAr
                  ? `${portfolioStats.count} حقول تجريبية • ${humanInsights ? `آخر تحديث ${humanInsights.scanDateAr}` : "جاري المزامنة..."}`
                  : `${portfolioStats.count} demo pilot basin${portfolioStats.count === 1 ? "" : "s"} • ${humanInsights ? `Updated ${humanInsights.scanDateEn}` : "Syncing..."}`}
              </span>
            </div>
            <div className="text-right">
              <div className="text-base sm:text-lg font-bold text-lime leading-none font-mono">
                {formatEgyptianAreaSqm(portfolioStats.totalSqm, lang, "compact")}
              </div>
              <span className="text-[10.5px] text-cream/65 block mt-1">
                {isAr ? "إجمالي المساحة المرصودة" : "Total monitored area"}
              </span>
            </div>
          </div>

          {/* 2. Plain-Language Field Briefing */}
          <div className="rounded-2xl ardy-glass-card p-3.5 text-[12px] text-cream/90 leading-relaxed">
            {telemetry && selectedField && humanInsights ? (
              <p>
                {isAr
                  ? `بتاريخ ${humanInsights.scanDateAr}، تُظهر أرض ${selectedField.nameAr} ${humanInsights.moistureLabel.sentenceAr} (${humanInsights.vsmPct}٪) مع ${humanInsights.canopyLabel.sentenceAr}${
                      humanInsights.vegPct !== null ? ` (${humanInsights.vegPct}٪ غطاء أخضر)` : ""
                    }. ${humanInsights.advisoryHuman.ar}`
                  : `As of ${humanInsights.scanDateEn}, ${selectedField.nameEn} shows ${humanInsights.moistureLabel.sentenceEn} (${humanInsights.vsmPct}%) with ${humanInsights.canopyLabel.sentenceEn}${
                      humanInsights.vegPct !== null ? ` (${humanInsights.vegPct}% green cover)` : ""
                    }. ${humanInsights.advisoryHuman.en}`}
              </p>
            ) : (
              <div className="ardy-skeleton-dark space-y-2 py-0.5" aria-busy="true">
                <SkeletonBar className="h-2.5 w-[94%] rounded-md" />
                <SkeletonBar className="h-2.5 w-[82%] rounded-md" />
                <SkeletonBar className="h-2.5 w-[60%] rounded-md" />
              </div>
            )}
          </div>

          {/* Top-Layer Accessible Notice when Guest or Read-Only Demo Action Triggered */}
          <ArdyToastNotice
            message={signInPrompt?.text ?? null}
            noticeKey={signInPrompt?.key ?? 0}
            actionHref={!session.isAuthenticated ? getSignInHref("sign-in") : undefined}
            actionLabel={isAr ? "تسجيل الدخول" : "Sign in"}
            secondaryHref={!session.isAuthenticated ? getSignInHref("sign-up") : undefined}
            secondaryLabel={isAr ? "إنشاء حساب" : "Sign up"}
            onDismiss={() => setSignInPrompt(null)}
            lang={lang}
          />

          {/* 3. Interactive Field Switcher — Separated My Fields & Collapsible Demo Fields (No Glowing Dots) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10.5px] text-cream/60 font-medium px-0.5">
              <span>
                {session.isAuthenticated
                  ? isAr
                    ? "حقولي"
                    : "My fields"
                  : isAr
                  ? "الحقول التجريبية"
                  : "Demo fields"}
              </span>
              <span>{isAr ? "المحصول والمساحة" : "Crop & Area"}</span>
            </div>
            <div className="space-y-1.5 max-h-[164px] overflow-y-auto ardy-glass-scroll pr-0.5">
              {loading && fields.length === 0 ? (
                <FieldListSkeleton tone="dark" count={3} />
              ) : (
                <>
                  {session.isAuthenticated && myFields.length === 0 && (
                    <Link
                      href="/app"
                      className="block px-3 py-2 rounded-lg border border-dashed border-white/20 bg-white/[0.04] text-[11px] text-cream/85 hover:text-lime transition-colors"
                    >
                      {isAr
                        ? "لم تضف حقلاً خاصاً بعد — افتح لوحة الحقول لرسم أرضك"
                        : "No private fields yet — open Field Console to map your farm"}
                    </Link>
                  )}

                  {session.isAuthenticated &&
                    myFields.map((f) => {
                      const isActive = selectedField?.id === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => handleSelectField(f)}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                            isActive
                              ? "bg-white/[0.15] border-lime/65 text-cream"
                              : "bg-white/[0.04] border-white/[0.08] text-cream/85 hover:border-white/[0.20] hover:bg-white/[0.09]"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              aria-hidden="true"
                              className={`w-1 h-3.5 rounded-full shrink-0 ${
                                isActive ? "bg-lime" : "bg-white/20"
                              }`}
                            />
                            <span className="text-xs font-medium truncate">
                              {isAr ? f.nameAr : f.nameEn}
                            </span>
                          </div>
                          <span
                            className={`text-[10.5px] shrink-0 ${
                              isActive ? "text-lime" : "text-cream/65"
                            }`}
                          >
                            {getCropLabel(f.cropType, lang)} ·{" "}
                            {formatEgyptianAreaSqm(
                              getExactPolygonAreaSqm(f.polygon, f.areaFeddans),
                              lang,
                              "compact"
                            )}
                          </span>
                        </button>
                      );
                    })}

                  {demoFields.length > 0 &&
                    (session.isAuthenticated ? (
                      <div className="pt-1.5 border-t border-white/[0.09] space-y-1">
                        <button
                          type="button"
                          onClick={() => setDemoSectionOpen((v) => !v)}
                          aria-expanded={demoSectionOpen}
                          className="w-full flex items-center justify-between text-[10.5px] text-cream/65 hover:text-cream px-0.5 cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1 font-medium">
                            {demoSectionOpen ? (
                              <ChevronDown className="w-3 h-3 text-lime" />
                            ) : (
                              <ChevronRight className="w-3 h-3 text-lime" />
                            )}
                            <span>
                              {isAr
                                ? `الحقول التجريبية (${demoFields.length})`
                                : `Demo fields (${demoFields.length})`}
                            </span>
                          </span>
                        </button>

                        {demoSectionOpen &&
                          demoFields.map((f) => {
                            const isActive = selectedField?.id === f.id;
                            return (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => handleSelectField(f)}
                                className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                                  isActive
                                    ? "bg-white/[0.15] border-lime/65 text-cream"
                                    : "bg-white/[0.03] border-white/[0.07] text-cream/80 hover:border-white/[0.18] hover:bg-white/[0.08]"
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    aria-hidden="true"
                                    className={`w-1 h-3.5 rounded-full shrink-0 ${
                                      isActive ? "bg-lime" : "bg-white/20"
                                    }`}
                                  />
                                  <span className="text-xs font-medium truncate">
                                    {isAr ? f.nameAr : f.nameEn}
                                  </span>
                                </div>
                                <span
                                  className={`text-[10.5px] shrink-0 ${
                                    isActive ? "text-lime" : "text-cream/60"
                                  }`}
                                >
                                  {getCropLabel(f.cropType, lang)} ·{" "}
                                  {formatEgyptianAreaSqm(
                                    getExactPolygonAreaSqm(f.polygon, f.areaFeddans),
                                    lang,
                                    "compact"
                                  )}
                                </span>
                              </button>
                            );
                          })}
                      </div>
                    ) : (
                      demoFields.map((f) => {
                        const isActive = selectedField?.id === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => handleSelectField(f)}
                            className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                              isActive
                                ? "bg-white/[0.15] border-lime/65 text-cream"
                                : "bg-white/[0.04] border-white/[0.08] text-cream/85 hover:border-white/[0.20] hover:bg-white/[0.09]"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                aria-hidden="true"
                                className={`w-1 h-3.5 rounded-full shrink-0 ${
                                  isActive ? "bg-lime" : "bg-white/20"
                                }`}
                              />
                              <span className="text-xs font-medium truncate">
                                {isAr ? f.nameAr : f.nameEn}
                              </span>
                            </div>
                            <span
                              className={`text-[10.5px] shrink-0 ${
                                isActive ? "text-lime" : "text-cream/65"
                              }`}
                            >
                              {getCropLabel(f.cropType, lang)} ·{" "}
                              {formatEgyptianAreaSqm(
                                getExactPolygonAreaSqm(f.polygon, f.areaFeddans),
                                lang,
                                "compact"
                              )}
                            </span>
                          </button>
                        );
                      })
                    ))}
                </>
              )}
            </div>
          </div>

          {/* 4. Root-Zone Moisture Readiness (32-Segment LED Gradient Bar) */}
          <div className="rounded-2xl ardy-glass-card p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-cream/90">
                {isAr ? "مستوى رطوبة التربة" : "Soil Moisture Comfort"}
              </span>
              <span className="text-[11px] font-semibold text-lime">
                {humanInsights
                  ? isAr
                    ? humanInsights.moistureLabel.ar
                    : humanInsights.moistureLabel.en
                  : "—"}
              </span>
            </div>
            <SegmentedGradientBar
              valueNorm={moistureReadinessNorm}
              leftLabel={
                humanInsights
                  ? isAr
                    ? `جافة (${humanInsights.dryPct}٪)`
                    : `Dry (${humanInsights.dryPct}%)`
                  : "Dry"
              }
              rightLabel={
                humanInsights
                  ? isAr
                    ? `ممتلئة (${humanInsights.fullPct}٪)`
                    : `Full (${humanInsights.fullPct}%)`
                  : "Full"
              }
            />
          </div>

          {/* 5. Monitored Crop Distribution (Segmented Share Bars from Real Neon Data) */}
          <div className="rounded-2xl ardy-glass-card p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-cream/90">
                {isAr ? "توزيع المحاصيل" : "Crop Mix"}
              </span>
              <span className="text-[10.5px] text-cream/60">
                {portfolioStats.crops.length} {isAr ? "فئات" : "groups"}
              </span>
            </div>
            <div className="space-y-2">
              {portfolioStats.crops.map((item) => (
                <div key={item.crop} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1.5 text-cream/90 font-medium">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      {getCropLabel(item.crop, lang)}
                    </span>
                    <span className="text-cream/75">
                      {formatEgyptianAreaSqm(item.sqm, lang, "compact")} ({Math.round(item.ratio * 100)}%)
                    </span>
                  </div>
                  <SegmentedShareBar ratio={item.ratio} color={item.color} />
                </div>
              ))}
            </div>
          </div>

          {/* 6. Bottom 2-Column Field Profile & 3-Month Moisture Trend */}
          {telemetry && humanInsights && (
            <div className="grid grid-cols-2 gap-2.5">
              {/* Plain-Language Field Profile */}
              <div className="rounded-2xl ardy-glass-card p-3 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10.5px] text-cream/70 font-semibold flex items-center gap-1">
                    <Waves className="w-3 h-3 text-lime" />
                    {isAr ? "ملخص التربة والري" : "Field Profile"}
                  </span>
                </div>
                <div className="text-xs text-cream flex justify-between gap-1">
                  <span className="text-cream/60">{isAr ? "التربة" : "Soil"}</span>
                  <strong className="text-lime text-right">
                    {isAr ? humanInsights.soilLabel.ar : humanInsights.soilLabel.en}
                  </strong>
                </div>
                <div className="text-xs text-cream flex justify-between gap-1">
                  <span className="text-cream/60">{isAr ? "درجة الثقة" : "Confidence"}</span>
                  <strong className="text-cream">
                    {humanInsights.confidencePct}%
                  </strong>
                </div>
                <div className="text-[10.5px] text-cream/65 pt-1 border-t border-white/[0.10] truncate">
                  {telemetry.metadata.modelSource === "ml_service"
                    ? isAr
                      ? "توفير ~" + telemetry.agronomy.waterSavingPct + "٪ • ذكاء اصطناعي"
                      : `~${telemetry.agronomy.waterSavingPct}% water saved • Smart ML`
                    : isAr
                    ? "توفير ~" + telemetry.agronomy.waterSavingPct + "٪ • نموذج فيزيائي"
                    : `~${telemetry.agronomy.waterSavingPct}% water saved • Physics`}
                </div>
              </div>

              {/* 3-Month Moisture Trend Sparkline */}
              <div className="rounded-2xl ardy-glass-card p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="text-cream/70 font-semibold">
                    {isAr ? "تغير الرطوبة" : "3-Month Trend"}
                  </span>
                  <span className="text-lime font-semibold">
                    {telemetry.timeSeries.length} {isAr ? "قراءة" : "scans"}
                  </span>
                </div>
                <div className="w-full h-14 mt-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={telemetry.timeSeries}
                      margin={{ top: 4, right: 2, left: 2, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="sparkVsm" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#c3db5f" stopOpacity={0.55} />
                          <stop offset="95%" stopColor="#c3db5f" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "rgba(15, 19, 18, 0.90)",
                          border: "1px solid rgba(255, 255, 255, 0.16)",
                          borderRadius: "10px",
                          fontSize: "10px",
                          fontFamily: "monospace",
                          padding: "4px 8px",
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="vsm"
                        stroke="#c3db5f"
                        strokeWidth={2}
                        fill="url(#sparkVsm)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Floating Smoked-Glass ARDY AI Assistant Drawer */}
      <ArdyAssistantDrawer
        field={selectedField}
        telemetry={telemetry}
        iotReadings={fieldIotLogs}
        lang={lang}
        triggerClassName="fixed bottom-4 right-4 sm:right-24 lg:right-[518px] xl:right-[538px] z-30"
      />

      {/* Edit Field Settings Modal directly from Field Insights */}
      <EditFieldDialog
        field={editingField}
        onCancel={() => setEditingField(null)}
        onSave={handleUpdateField}
        lang={lang}
        isSuperAdmin={session.isSuperAdmin}
      />
    </AppShell>
  );
}
