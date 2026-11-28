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
  X,
  CheckCircle2,
  AlertTriangle,
  Radio,
  Loader2,
  SlidersHorizontal,
  ArrowUpRight,
} from "lucide-react";
import type {
  FieldRecord,
  FieldTelemetryResponse,
  IotReadingRecord,
  MapLayerId,
  RasterRenderMode,
} from "@/types/telemetry";
import AppShell from "./AppShell";
import { SegmentedGradientBar, SegmentedShareBar } from "./SegmentedMeter";

const FieldInsightsMap = dynamic(() => import("./FieldInsightsMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full bg-[#07191b] flex items-center justify-center font-mono text-xs text-lime">
      Loading Copernicus Satellite Intelligence Map...
    </div>
  ),
});

const CROP_COLORS: Record<string, string> = {
  Wheat: "#e2b254",
  Corn: "#c3db5f",
  Rice: "#4da6ff",
  Sugarcane: "#3c756f",
  Unclassified: "#c2d6c8",
};

export default function FieldTwinClient() {
  const params = useParams<{ id?: string }>();
  const router = useRouter();
  const routeFieldId = params?.id;

  const [lang, setLang] = useState<"en" | "ar">("en");
  const isAr = lang === "ar";

  const [fields, setFields] = useState<FieldRecord[]>([]);
  const [selectedField, setSelectedField] = useState<FieldRecord | null>(null);
  const [telemetry, setTelemetry] = useState<FieldTelemetryResponse | null>(null);
  const [iotReadings, setIotReadings] = useState<IotReadingRecord[]>([]);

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
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        setTelemetry(null);
        setAnalysisError(errData.error || `Live GEE query returned HTTP ${res.status}`);
      }
    } catch (err) {
      setTelemetry(null);
      setAnalysisError(err instanceof Error ? err.message : "Unable to reach GEE endpoint");
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Load fields & IoT probe logs from Neon Postgres
  useEffect(() => {
    let active = true;
    setLoading(true);

    async function loadAll() {
      try {
        const [fieldsRes, iotRes] = await Promise.all([
          fetch("/api/fields"),
          fetch("/api/iot/ingest"),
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
  }, [routeFieldId, fetchAnalysis]);

  const handleSelectField = (field: FieldRecord) => {
    setSelectedField(field);
    setInspectorOpen(true);
    if (routeFieldId && field.id !== routeFieldId) {
      router.replace(`/app/fields/${field.id}/twin`, { scroll: false });
    }
    void fetchAnalysis(field, false);
  };

  // Real aggregate metrics across all saved Neon PostGIS fields
  const portfolioStats = useMemo(() => {
    const totalHa = fields.reduce((acc, f) => acc + f.areaHectares, 0);
    const totalFed = fields.reduce((acc, f) => acc + f.areaFeddans, 0);
    const cropMap = new Map<string, number>();
    for (const f of fields) {
      cropMap.set(f.cropType, (cropMap.get(f.cropType) ?? 0) + f.areaHectares);
    }
    const crops = Array.from(cropMap.entries())
      .map(([crop, hectares]) => ({
        crop,
        hectares: Number(hectares.toFixed(1)),
        ratio: totalHa > 0 ? hectares / totalHa : 0,
        color: CROP_COLORS[crop] ?? "#c2d6c8",
      }))
      .sort((a, b) => b.hectares - a.hectares);

    return {
      totalHa: Number(totalHa.toFixed(1)),
      totalFed: Number(totalFed.toFixed(1)),
      crops,
    };
  }, [fields]);

  const fieldIotLogs = useMemo(() => {
    if (!selectedField) return [];
    return iotReadings.filter((r) => r.fieldId === selectedField.id).slice(0, 4);
  }, [iotReadings, selectedField]);

  const stressLevel = useMemo(() => {
    const score = telemetry?.agronomy.cropStressIndex ?? 0;
    if (score >= 60) return { labelEn: "High", labelAr: "مرتفع", color: "text-[#f4a261]" };
    if (score >= 35) return { labelEn: "Moderate", labelAr: "متوسط", color: "text-amber-300" };
    return { labelEn: "Optimal", labelAr: "مثالي", color: "text-lime" };
  }, [telemetry]);

  const moistureReadinessNorm = useMemo(() => {
    if (!telemetry) return 0.5;
    const { vsm_m3m3, pwpThreshold, fieldCapacity } = telemetry.agronomy;
    return (vsm_m3m3 - Math.max(0.05, pwpThreshold - 0.05)) / Math.max(0.15, fieldCapacity - pwpThreshold + 0.1);
  }, [telemetry]);

  const hasLiveGeeTiles = Boolean(
    telemetry &&
      (telemetry.tileLayers.vsmUrl ||
        telemetry.tileLayers.sarVvUrl ||
        telemetry.tileLayers.ndviUrl)
  );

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
            lang={lang}
          />

          {/* TOP FLOATING LAYER SWITCHER & LIVE STATUS PILLS */}
          <div className="absolute top-[68px] left-3.5 right-3.5 lg:right-[442px] xl:right-[462px] z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            {/* Layer Switcher Frosted Glass Pill */}
            <div className="pointer-events-auto flex items-center gap-1 ardy-glass-pill rounded-2xl p-1.5 overflow-x-auto max-w-full">
              {(
                [
                  { id: "true_color", en: "Satellite", ar: "فضائي" },
                  { id: "vsm", en: "VSM mᵥ", ar: "الرطوبة mᵥ" },
                  { id: "sar_vv", en: "SAR σ⁰", ar: "رادار σ⁰" },
                  { id: "ndvi", en: "NDVI", ar: "الغطاء" },
                  { id: "ndwi", en: "NDWI", ar: "الإجهاد" },
                ] as const
              ).map((layer) => (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => setActiveLayer(layer.id)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    activeLayer === layer.id
                      ? "bg-lime text-pine font-bold shadow-xs"
                      : "text-cream/80 hover:text-cream hover:bg-white/[0.10]"
                  }`}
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
              <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl ardy-glass-pill font-mono text-[11px]">
                <Satellite className="w-3.5 h-3.5 text-lime" />
                <span className="text-lime font-bold">
                  {refreshing
                    ? "SYNCING GEE..."
                    : !telemetry
                    ? "GEE UNAVAILABLE"
                    : telemetry.metadata.source === "gee_live"
                    ? hasLiveGeeTiles
                      ? "GEE LIVE TILE"
                      : "GEE LIVE"
                    : "GEE OFF"}
                </span>
                {telemetry && (
                  <span className="hidden xl:inline text-cream/70">
                    • {telemetry.metadata.s1PassDate} • Orbit #{telemetry.metadata.orbitNumber}
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={!selectedField || refreshing}
                onClick={() => selectedField && fetchAnalysis(selectedField, true)}
                title="Re-query live Copernicus Sentinel-1 & 2 pass"
                className="p-2 rounded-xl ardy-glass-pill text-cream hover:text-lime hover:border-lime/55 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          {/* FLOATING SMOKED-GLASS FIELD INSPECTOR CARD */}
          {selectedField && inspectorOpen && (
            <div className="absolute left-3.5 bottom-16 sm:top-[126px] sm:bottom-auto z-20 w-[calc(100%-28px)] sm:w-[336px] rounded-[22px] ardy-glass-floating text-cream overflow-hidden">
              {/* Card Header */}
              <div className="px-4 py-3.5 border-b border-white/[0.10] flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-cream truncate">
                      {isAr ? selectedField.nameAr : selectedField.nameEn}
                    </h2>
                  </div>
                  <p className="text-[11px] font-mono text-cream/65 mt-0.5">
                    {selectedField.areaHectares} ha ({selectedField.areaFeddans} fed) •{" "}
                    {telemetry?.agronomy.cropClassificationSource === "pending_ml" ? (
                      <span className="text-amber-300">
                        {isAr ? "غير مصنّف (بانتظار ML)" : "Unclassified (Pending ML)"}
                      </span>
                    ) : (
                      telemetry?.agronomy.predictedCrop ??
                      (selectedField.cropType === "Unclassified"
                        ? isAr
                          ? "غير مصنّف (بانتظار ML)"
                          : "Unclassified (Pending ML)"
                        : selectedField.cropType)
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectorOpen(false)}
                  aria-label="Close inspector card"
                  className="p-1 rounded-lg text-cream/60 hover:text-cream hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {analysisError ? (
                <div className="p-4 space-y-2 text-xs">
                  <div className="rounded-xl bg-red-500/15 border border-red-400/35 p-3 text-red-200 font-mono text-[11px] leading-relaxed">
                    {analysisError}
                  </div>
                  <p className="text-[11px] text-cream/65">
                    Zero-mock mode is active: synthetic telemetry fallback is disabled.
                  </p>
                </div>
              ) : loading || !telemetry ? (
                <div className="p-6 flex items-center justify-center gap-2 font-mono text-xs text-lime">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Fetching Sentinel-1/2 telemetry...</span>
                </div>
              ) : (
                <div className="p-4 space-y-3.5">
                  {/* Crop Stress Index Meter */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-cream/75 font-medium">
                        {isAr ? "مؤشر الإجهاد المائي" : "Crop Stress Index"}
                      </span>
                      <span className={`font-mono font-bold ${stressLevel.color}`}>
                        {telemetry.agronomy.cropStressIndex}{" "}
                        <span className="font-sans font-normal text-[11px]">
                          ({isAr ? stressLevel.labelAr : stressLevel.labelEn})
                        </span>
                      </span>
                    </div>
                    <div className="relative h-2 rounded-full bg-gradient-to-r from-[#2ea085] via-[#c3db5f] via-60% to-[#d95f3b]">
                      <span
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-cream border-2 border-[#0e1312] shadow-md transition-all duration-500"
                        style={{ left: `${Math.min(98, Math.max(2, telemetry.agronomy.cropStressIndex))}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-cream/75 leading-relaxed pt-0.5">
                      {isAr ? telemetry.agronomy.advisoryAr : telemetry.agronomy.advisoryEn}
                    </p>
                  </div>

                  {/* 2x2 Real-Time Physical Metrics Glass Grid */}
                  <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-white/[0.10]">
                    <div className="rounded-xl bg-white/[0.05] border border-white/[0.09] p-2.5 flex items-start gap-2">
                      <Droplets className="w-4 h-4 text-lime shrink-0 mt-0.5" />
                      <div>
                        <div className="font-mono text-xs font-bold text-cream">
                          {telemetry.agronomy.vsm_m3m3.toFixed(3)} m³/m³
                        </div>
                        <div className="text-[10px] text-cream/60 font-mono">
                          VSM • {telemetry.agronomy.soilTensionKpa} kPa
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-white/[0.05] border border-white/[0.09] p-2.5 flex items-start gap-2">
                      <Satellite className="w-4 h-4 text-lime shrink-0 mt-0.5" />
                      <div>
                        <div className="font-mono text-xs font-bold text-cream">
                          {telemetry.radar.sigma0_vv_db} dB
                        </div>
                        <div className="text-[10px] text-cream/60 font-mono">
                          VV • VH {telemetry.radar.sigma0_vh_db}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-white/[0.05] border border-white/[0.09] p-2.5 flex items-start gap-2">
                      <Sprout className="w-4 h-4 text-lime shrink-0 mt-0.5" />
                      <div>
                        <div className="font-mono text-xs font-bold text-cream">
                          {telemetry.optical.ndvi} NDVI
                        </div>
                        <div className="text-[10px] text-cream/60 font-mono whitespace-nowrap">
                          {telemetry.optical.ndre !== null
                            ? `NDRE ${telemetry.optical.ndre} • NDWI ${telemetry.optical.ndwi}`
                            : `NDWI ${telemetry.optical.ndwi} • ${telemetry.optical.cloudCoverPct}% cld`}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-white/[0.05] border border-white/[0.09] p-2.5 flex items-start gap-2">
                      <Thermometer className="w-4 h-4 text-lime shrink-0 mt-0.5" />
                      <div>
                        <div className="font-mono text-xs font-bold text-cream">
                          ε&apos; {telemetry.radar.permittivityReal}
                        </div>
                        <div className="text-[10px] text-cream/60 font-mono whitespace-nowrap">
                          δ {telemetry.radar.skinDepthCm}cm •{" "}
                          {telemetry.agronomy.soilTempC !== null
                            ? `${telemetry.agronomy.soilTempC}°C`
                            : "N/A"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Actionable Replenishment Banner */}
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
                    <div className="text-[11px] leading-snug">
                      <strong className="block font-mono">
                        {telemetry.agronomy.recommendedIrrigationMm > 0
                          ? `Replenish ${telemetry.agronomy.recommendedIrrigationMm} mm (~${(
                              telemetry.agronomy.recommendedIrrigationMm *
                              10 *
                              selectedField.areaHectares
                            ).toFixed(0)} m³)`
                          : `Optimal Reservoir — +${Math.max(
                              0,
                              (telemetry.agronomy.vsm_m3m3 - telemetry.agronomy.pwpThreshold) * 250
                            ).toFixed(1)} mm above PWP`}
                      </strong>
                      <span className="text-cream/70">
                        PWP {telemetry.agronomy.pwpThreshold} • FC {telemetry.agronomy.fieldCapacity} m³/m³
                        {telemetry.optical.landCover
                          ? ` • ${telemetry.optical.landCover.vegetationPct}% Veg / ${telemetry.optical.landCover.bareSoilPct}% Bare`
                          : ""}
                      </span>
                    </div>
                  </div>

                  {/* Expandable Sensor & Pass Log Accordion */}
                  <div className="border-t border-white/[0.10] pt-2">
                    <button
                      type="button"
                      onClick={() => setSensorLogOpen((v) => !v)}
                      className="w-full flex items-center justify-between py-1.5 text-xs font-semibold text-cream/85 hover:text-lime transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Radio className="w-3.5 h-3.5 text-lime" />
                        {isAr ? "سجل المجسات وممرات الرادار" : "Sensor & Satellite Pass Log"}
                      </span>
                      {sensorLogOpen ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>

                    {sensorLogOpen && (
                      <div className="mt-2 space-y-2 max-h-40 overflow-y-auto ardy-glass-scroll pr-1 font-mono text-[10px]">
                        <div className="space-y-1">
                          <span className="text-lime uppercase block font-bold">
                            In-Situ IoT Probes ({fieldIotLogs.length})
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
                                  mᵥ {log.vsmIot.toFixed(3)} • {log.ecSalinityDsM} dS/m
                                </span>
                              </div>
                            ))
                          ) : (
                            <div className="rounded-lg bg-white/[0.05] border border-white/[0.08] px-2.5 py-2 text-cream/65 leading-relaxed">
                              {isAr
                                ? "لا توجد مجسات IoT مرتبطة بهذا الحقل بعد (بانتظار تركيب العتاد الميداني)."
                                : "No physical IoT probe deployed on this parcel yet — awaiting hardware gateway packets."}
                            </div>
                          )}
                        </div>

                        <div className="space-y-1">
                          <span className="text-cream/65 uppercase block font-bold">
                            Latest Sentinel-1/2 Passes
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
                                  VV {p.sigma0_vv} dB • mᵥ {p.vsm.toFixed(3)}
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
                      className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white/[0.07] border border-white/[0.14] text-cream hover:bg-white/[0.14] text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-lime" />
                      <span>Export JSON</span>
                    </button>
                    <Link
                      href="/app"
                      className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-lime/90 hover:bg-lime text-pine text-[11px] font-bold transition-colors"
                    >
                      <span>90d Console</span>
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

          {/* Compact Vertical Stress / VSM Scale (Floats directly beside right glass drawer) */}
          <div className="hidden sm:flex absolute bottom-4 right-4 lg:right-[442px] xl:right-[462px] z-20 items-center gap-2 rounded-xl ardy-glass-pill px-2.5 py-2 font-mono text-[9px] text-cream/80">
            <div className="flex flex-col justify-between h-24 text-right">
              <span>100</span>
              <span>75</span>
              <span>50</span>
              <span>25</span>
              <span>0</span>
            </div>
            <div className="w-2 h-24 rounded-full bg-gradient-to-t from-[#2ea085] via-[#c3db5f] to-[#d95f3b]" />
          </div>
        </div>

        {/* FLOATING RIGHT FROSTED SMOKED-GLASS INSIGHTS DRAWER (Overlaps edge-to-edge map on desktop) */}
        <aside className="w-full lg:w-[412px] xl:w-[432px] lg:absolute lg:top-[68px] lg:right-3.5 lg:bottom-3.5 z-20 lg:rounded-[24px] ardy-glass-panel lg:overflow-y-auto ardy-glass-scroll p-3.5 sm:p-4 space-y-2.5">
          {/* 1. Basin Portfolio Header */}
          <div className="flex items-start justify-between gap-3 border-b border-white/[0.11] pb-2.5">
            <div>
              <h1 className="text-base font-bold text-cream font-sans">
                {isAr ? "مرصد أرضي للزراعة الدقيقة" : "ARDY-AI Egypt Basins"}
              </h1>
              <span className="text-[11px] font-mono text-cream/65 block mt-0.5">
                {fields.length} active PostGIS fields •{" "}
                {telemetry ? `S1 pass ${telemetry.metadata.s1PassDate}` : "Syncing..."}
              </span>
            </div>
            <div className="text-right font-mono">
              <div className="text-lg font-bold text-lime leading-none">
                {portfolioStats.totalHa} ha
              </div>
              <span className="text-[10px] text-cream/65">
                {portfolioStats.totalFed} feddans
              </span>
            </div>
          </div>

          {/* 2. Live Executive Agronomic Briefing */}
          <div className="rounded-2xl ardy-glass-card p-3 text-[11.5px] text-cream/88 leading-relaxed">
            {telemetry && selectedField ? (
              <p>
                &ldquo;
                {isAr
                  ? `تحليل Sentinel-1 الحي لـ ${selectedField.nameAr}: التشتت الراداري σ⁰_VV عند ${telemetry.radar.sigma0_vv_db} ديسيبل والرطوبة الحجمية ${telemetry.agronomy.vsm_m3m3} م³/م³ مع غطاء نباتي NDVI = ${telemetry.optical.ndvi}. ${telemetry.agronomy.advisoryAr}`
                  : `Live Sentinel-1 pass (${telemetry.metadata.s1PassDate}) over ${selectedField.nameEn} measured σ⁰_VV = ${telemetry.radar.sigma0_vv_db} dB (θᵢ = ${telemetry.radar.incidenceAngleDeg}°) and S2 NDVI = ${telemetry.optical.ndvi}. WCM inversion places root-zone moisture at ${telemetry.agronomy.vsm_m3m3} m³/m³ (ε' = ${telemetry.radar.permittivityReal}). ${telemetry.agronomy.recommendedIrrigationMm > 0 ? `Action: schedule ${telemetry.agronomy.recommendedIrrigationMm} mm irrigation.` : "No immediate irrigation required."}`}
                &rdquo;
              </p>
            ) : (
              <p className="font-mono text-cream/65">Loading live Copernicus briefing...</p>
            )}
          </div>

          {/* 3. Interactive Field Switcher & Action Queue */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono text-cream/60 uppercase tracking-wider px-0.5">
              <span>{isAr ? "الحقول المراقبة (اضغط للانتقال)" : "Active Basins & Fields"}</span>
              <span>{isAr ? "المساحة" : "Area"}</span>
            </div>
            <div className="space-y-1 max-h-[126px] overflow-y-auto ardy-glass-scroll pr-0.5">
              {fields.map((f) => {
                const isActive = selectedField?.id === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => handleSelectField(f)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border text-left transition-all cursor-pointer ${
                      isActive
                        ? "bg-white/[0.14] border-lime/65 text-cream shadow-xs"
                        : "bg-white/[0.04] border-white/[0.08] text-cream/85 hover:border-white/[0.20] hover:bg-white/[0.09]"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isActive ? "bg-lime shadow-[0_0_8px_#c3db5f]" : "bg-white/35"
                        }`}
                      />
                      <span className="text-xs font-semibold truncate">
                        {isAr ? f.nameAr : f.nameEn}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-lime shrink-0">
                      {f.cropType === "Unclassified" ? "Pending ML" : f.cropType} • {f.areaHectares} ha
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Root-Zone Moisture Readiness (32-Segment LED Gradient Bar) */}
          <div className="rounded-2xl ardy-glass-card p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-cream/90">
                {isAr ? "جاهزية رطوبة التربة الحجمية" : "Root-Zone Moisture Index"}
              </span>
              <span className="font-mono text-[11px] font-bold text-lime">
                {telemetry
                  ? telemetry.agronomy.recommendedIrrigationMm > 0
                    ? "Irrigation Needed"
                    : "Optimal Reservoir"
                  : "—"}
              </span>
            </div>
            <SegmentedGradientBar
              valueNorm={moistureReadinessNorm}
              leftLabel={telemetry ? `PWP ${telemetry.agronomy.pwpThreshold}` : "PWP"}
              rightLabel={telemetry ? `FC ${telemetry.agronomy.fieldCapacity} m³/m³` : "Field Cap."}
            />
          </div>

          {/* 5. Monitored Crop Distribution (Segmented Share Bars from Real Neon Data) */}
          <div className="rounded-2xl ardy-glass-card p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-cream/90">
                {isAr ? "توزيع المحاصيل المسجلة" : "Crop Distribution (Neon PostGIS)"}
              </span>
              <span className="font-mono text-[10px] text-cream/60">
                {portfolioStats.crops.length} crops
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
                      {item.crop === "Unclassified"
                        ? isAr
                          ? "غير مصنّف (بانتظار ML)"
                          : "Unclassified (Pending ML)"
                        : item.crop}
                    </span>
                    <span className="font-mono text-cream/75">
                      {item.hectares} ha ({Math.round(item.ratio * 100)}%)
                    </span>
                  </div>
                  <SegmentedShareBar ratio={item.ratio} color={item.color} />
                </div>
              ))}
            </div>
          </div>

          {/* 6. Bottom 2-Column Live Physics & 90-Day VSM Sparkline */}
          {telemetry && (
            <div className="grid grid-cols-2 gap-2.5">
              {/* WCM Inversion Parameters */}
              <div className="rounded-2xl ardy-glass-card p-3 space-y-1 font-mono">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] text-cream/65 uppercase flex items-center gap-1">
                    <Waves className="w-3 h-3 text-lime" />
                    {telemetry.metadata.modelSource === "ml_service" ? "ML Model" : "WCM Baseline"}
                  </span>
                  {telemetry.metadata.modelSource !== "ml_service" && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-200 border border-amber-300/30">
                      Pending ML
                    </span>
                  )}
                </div>
                <div className="text-xs text-cream flex justify-between">
                  <span className="text-cream/65">σ⁰_soil</span>
                  <strong className="text-lime">{telemetry.radar.sigma0_soil_db} dB</strong>
                </div>
                <div className="text-xs text-cream flex justify-between">
                  <span className="text-cream/65">τ² / R₀</span>
                  <strong>
                    {telemetry.radar.tauSquared} / {telemetry.radar.fresnelR0}
                  </strong>
                </div>
                <div className="text-[10px] text-cream/60 pt-1 border-t border-white/[0.10]">
                  C={telemetry.metadata.wcmCoefficients.C} • D={telemetry.metadata.wcmCoefficients.D}
                </div>
              </div>

              {/* 90-Day Real Sentinel-1 VSM Sparkline */}
              <div className="rounded-2xl ardy-glass-card p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="text-cream/65 uppercase">90d VSM</span>
                  <span className="text-lime font-bold">
                    {telemetry.timeSeries.length} passes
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
    </AppShell>
  );
}
