"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ResponsiveContainer, AreaChart, Area, Tooltip } from "recharts";
import {
  Satellite,
  ArrowUpRight,
  RefreshCw,
  Droplets,
  Sprout,
  Thermometer,
  AlertCircle,
  Radar,
} from "lucide-react";
import type {
  FieldRecord,
  FieldTelemetryResponse,
  MapLayerId,
  RasterRenderMode,
} from "@/types/telemetry";
import { RootSystemLineArt } from "./LineArt";
import { SkeletonBar } from "./app/ArdySkeleton";
import { ArdyButtonLink, ardyButtonClass, ardySegmentClass } from "@/components/ui/ArdyUI";
import {
  formatEgyptianAreaSqm,
  getCropLabel,
  getExactPolygonAreaSqm,
} from "@/lib/egypt-agronomy";

const LandingMapPreview = dynamic(() => import("./LandingMapPreview"), {
  ssr: false,
  loading: () => (
    <div
      className="w-full h-full bg-[#0a0f0e] flex flex-col items-center justify-center p-6 ardy-skeleton-dark"
      aria-busy="true"
    >
      <div className="w-full max-w-xs space-y-2.5">
        <SkeletonBar className="h-3 w-3/4 mx-auto rounded-md" />
        <SkeletonBar className="h-2.5 w-1/2 mx-auto rounded-md" />
      </div>
      <span className="sr-only">Loading Copernicus Satellite Viewport</span>
    </div>
  ),
});

interface FieldMonitorProps {
  lang: "en" | "ar";
}

const PRESET_ORDER = ["qena-sector-11", "toshka-sector-4", "delta-basin-7"];

export default function FieldMonitor({ lang }: FieldMonitorProps) {
  const isAr = lang === "ar";
  const sectionRef = useRef<HTMLElement>(null);

  const [inView, setInView] = useState(false);
  const [fields, setFields] = useState<FieldRecord[]>([]);
  const [selectedField, setSelectedField] = useState<FieldRecord | null>(null);
  const [telemetry, setTelemetry] = useState<FieldTelemetryResponse | null>(null);
  const [loadingFields, setLoadingFields] = useState(false);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeLayer, setActiveLayer] = useState<MapLayerId>("vsm");
  const [rasterMode, setRasterMode] = useState<RasterRenderMode>("smooth");

  // Lazy-activate live map & GEE queries only when visitor scrolls near #monitor
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || inView) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "350px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [inView]);

  const fetchAnalysis = useCallback(async (target: FieldRecord, forceRefresh = false) => {
    setLoadingAnalysis(true);
    setError(null);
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
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || `Live GEE query returned HTTP ${res.status}`);
      }
      const data = (await res.json()) as FieldTelemetryResponse;
      setTelemetry(data);
    } catch (err) {
      setTelemetry(null);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load live Google Earth Engine telemetry."
      );
    } finally {
      setLoadingAnalysis(false);
    }
  }, []);

  // Fetch official Egyptian pilot basins from Neon PostGIS once section approaches viewport
  useEffect(() => {
    if (!inView) return;
    let active = true;
    setLoadingFields(true);

    fetch("/api/fields")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Failed to fetch basins"))))
      .then((data: { fields?: FieldRecord[] }) => {
        if (!active) return;
        const presets = (data.fields ?? [])
          .filter((f) => f.isPreset)
          .sort((a, b) => {
            const ia = PRESET_ORDER.indexOf(a.id);
            const ib = PRESET_ORDER.indexOf(b.id);
            return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
          });
        const list = presets.length > 0 ? presets : (data.fields ?? []).slice(0, 3);
        setFields(list);
        if (list[0]) {
          setSelectedField(list[0]);
          void fetchAnalysis(list[0], false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Unable to load monitored basins.");
        }
      })
      .finally(() => {
        if (active) setLoadingFields(false);
      });

    return () => {
      active = false;
    };
  }, [inView, fetchAnalysis]);

  const handleSelectBasin = (field: FieldRecord) => {
    setSelectedField(field);
    void fetchAnalysis(field, false);
  };

  const stressLevel = useMemo(() => {
    const score = telemetry?.agronomy.cropStressIndex ?? 0;
    if (score >= 60) return { labelEn: "High", labelAr: "مرتفع", color: "text-[#f4a261]" };
    if (score >= 35) return { labelEn: "Moderate", labelAr: "متوسط", color: "text-amber-300" };
    return { labelEn: "Optimal", labelAr: "مثالي", color: "text-lime" };
  }, [telemetry]);

  const activeBasinHref = selectedField
    ? `/app/fields/${selectedField.id}/twin`
    : "/app/insights";

  return (
    <section
      ref={sectionRef}
      id="monitor"
      className="ardy-deferred-section w-full max-w-[1600px] mx-auto px-4 sm:px-12 lg:px-16 py-14 sm:py-24 border-t border-teal/15"
    >
      {/* Editorial Fluid Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 sm:pb-12 border-b border-teal/15">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 font-mono text-xs text-teal font-semibold uppercase tracking-widest mb-2">
            <Satellite className="w-3.5 h-3.5 text-teal shrink-0" />
            <span>
              {isAr
                ? "بث حي من أقمار كوبرنيكوس • أحواض مصر الزراعية"
                : "Copernicus satellite feed • Egyptian pilot basins"}
            </span>
          </div>
          <h2 className="text-2xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-pine font-sans">
            {isAr
              ? "تحليلات الحقول الحية من Sentinel-1 و Sentinel-2"
              : "Live Field Insights & Volumetric Moisture Feed"}
          </h2>
          <p className="text-sm sm:text-lg text-pine/75 mt-3 sm:mt-4 leading-relaxed font-sans max-w-2xl">
            {isAr
              ? "بيانات فضائية حقيقية ١٠٠٪ لأحواض مصر الزراعية — دمج رادار Sentinel-1 مع Sentinel-2 (SCL و NDRE) وحرارة التربة من ERA5-Land."
              : "100% live satellite observations across Egyptian agricultural basins — fusing Sentinel-1 C-band SAR, Sentinel-2 L2A (SCL + Red-Edge NDRE), and ECMWF ERA5-Land soil temperature."}
          </p>
        </div>

        {/* Egyptian Pilot Basin Switcher */}
        <div className="self-start lg:self-end">
          {fields.length > 0 ? (
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white border border-sage/75">
              {fields.map((f) => {
                const isSelected = selectedField?.id === f.id;
                const shortLabelEn = f.nameEn.split("(")[0].trim();
                const shortLabelAr = f.nameAr.split("(")[0].trim();
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => handleSelectBasin(f)}
                    className={ardySegmentClass({ active: isSelected, tone: "light" })}
                  >
                    {isAr ? shortLabelAr : shortLabelEn}
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="font-mono text-xs text-teal">
              {loadingFields ? "Loading monitored basins..." : "Scroll to load live basins"}
            </span>
          )}
        </div>
      </div>

      {/* Live Full-Bleed Satellite Viewport with Smoked-Glass Floating HUD Bars */}
      <div className="mt-8 sm:mt-12 rounded-[28px] sm:rounded-[36px] overflow-hidden bg-[#0a0f0e] border border-pine/15 shadow-2xl relative h-[480px] sm:h-[540px] lg:h-[590px]">
        {inView ? (
          <LandingMapPreview
            field={selectedField}
            telemetry={telemetry}
            activeLayer={activeLayer}
            rasterMode={rasterMode}
            lang={lang}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center font-mono text-xs text-cream/65">
            Live Copernicus Satellite Viewport ready on scroll...
          </div>
        )}

        {/* TOP BAR: Smoked-Glass Layer Switcher + Live Pass Status & Cockpit CTA */}
        <div className="absolute top-3.5 left-3.5 right-3.5 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          {/* Layer & Smooth/Raw Glass Pill */}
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
                className={ardySegmentClass({
                  active: activeLayer === layer.id,
                  tone: "dark",
                })}
              >
                {isAr ? layer.ar : layer.en}
              </button>
            ))}

            {activeLayer !== "true_color" && (
              <div className="hidden sm:inline-flex items-center gap-0.5 pl-2 border-l border-white/15 text-[10px] font-mono">
                <button
                  type="button"
                  onClick={() => setRasterMode("smooth")}
                  className={`px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                    rasterMode === "smooth"
                      ? "bg-white/[0.16] text-lime font-bold"
                      : "text-cream/65 hover:text-cream"
                  }`}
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
                >
                  10m Raw
                </button>
              </div>
            )}
          </div>

          {/* Right Live Pass Badge + Refresh + Open Cockpit */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl ardy-glass-pill font-mono text-[11px] text-cream">
              <Satellite className="w-3.5 h-3.5 text-lime" />
              <span className="text-lime font-bold">
                {loadingAnalysis
                  ? "SYNCING PASS..."
                  : telemetry?.metadata.source === "gee_live"
                  ? "SENTINEL-1/2 LIVE"
                  : error
                  ? "FEED OFFLINE"
                  : "COPERNICUS"}
              </span>
              {telemetry && (
                <span className="hidden md:inline text-cream/70">
                  • {telemetry.metadata.s1PassDate} • Orbit #{telemetry.metadata.orbitNumber}
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={!selectedField || loadingAnalysis}
              onClick={() => selectedField && fetchAnalysis(selectedField, true)}
              title={isAr ? "تحديث القراءة الحية من GEE" : "Re-query live Copernicus pass"}
              className="p-2 rounded-xl ardy-glass-pill text-cream hover:text-lime disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingAnalysis ? "animate-spin" : ""}`} />
            </button>

            <Link
              href={activeBasinHref}
              className={ardyButtonClass({
                variant: "primary",
                tone: "dark",
                size: "sm",
                className: "hidden sm:inline-flex",
              })}
            >
              <span>{isAr ? "فتح شاشة التحليلات" : "Open Full Cockpit"}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* BOTTOM FLOATING SMOKED-GLASS INSIGHTS CARDS */}
        {error ? (
          <div className="absolute bottom-4 left-4 right-4 sm:right-auto z-20 max-w-md rounded-2xl ardy-glass-floating p-4 text-cream flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <strong className="font-mono text-amber-200 block uppercase">
                Live Satellite Telemetry Unavailable
              </strong>
              <p className="text-cream/75 leading-relaxed">{error}</p>
            </div>
          </div>
        ) : (
          <>
            {/* Bottom-Left: Live SAR / Dielectric / ERA5 / SCL Snapshot Card */}
            <div className="absolute bottom-3.5 left-3.5 z-20 w-[calc(100%-28px)] sm:w-[320px] rounded-2xl ardy-glass-floating p-3.5 text-cream space-y-2.5">
              <div className="flex items-start justify-between gap-2 border-b border-white/[0.10] pb-2">
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold truncate">
                    {selectedField
                      ? isAr
                        ? selectedField.nameAr
                        : selectedField.nameEn
                      : "Loading basin..."}
                  </div>
                  <div className="text-[10px] font-mono text-cream/65">
                    {selectedField
                      ? `${formatEgyptianAreaSqm(
                          getExactPolygonAreaSqm(selectedField.polygon, selectedField.areaFeddans),
                          lang,
                          "full"
                        )} • ${
                          telemetry?.agronomy.cropClassificationSource === "pending_ml"
                            ? isAr
                              ? "بانتظار التصنيف"
                              : "Pending ML"
                            : getCropLabel(selectedField.cropType, lang)
                        }`
                      : "WGS 84 Geographic Parcel"}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[10px] text-lime font-medium">
                  {telemetry?.metadata.modelSource === "ml_service" ? "ML Active" : "WCM Baseline"}
                </span>
              </div>

              {loadingAnalysis || !telemetry ? (
                <div className="py-2 space-y-2 ardy-skeleton-dark" aria-busy="true">
                  <div className="grid grid-cols-2 gap-2">
                    <SkeletonBar className="h-10 rounded-xl" />
                    <SkeletonBar className="h-10 rounded-xl" />
                    <SkeletonBar className="h-10 rounded-xl" />
                    <SkeletonBar className="h-10 rounded-xl" />
                  </div>
                  <span className="sr-only">Querying Sentinel-1, Sentinel-2 and ERA5-Land</span>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 font-mono text-[10px]">
                  <div className="rounded-xl bg-white/[0.05] border border-white/[0.08] p-2">
                    <span className="text-cream/55 block">SAR σ⁰_VV / VH</span>
                    <strong className="text-xs text-lime">
                      {telemetry.radar.sigma0_vv_db} / {telemetry.radar.sigma0_vh_db} dB
                    </strong>
                  </div>
                  <div className="rounded-xl bg-white/[0.05] border border-white/[0.08] p-2">
                    <span className="text-cream/55 block">Dielectric / ERA5</span>
                    <strong className="text-xs text-cream">
                      ε&apos; {telemetry.radar.permittivityReal} •{" "}
                      {telemetry.agronomy.soilTempC !== null
                        ? `${telemetry.agronomy.soilTempC}°C`
                        : "N/A"}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-white/[0.05] border border-white/[0.08] p-2">
                    <span className="text-cream/55 block">S2 NDVI / NDRE</span>
                    <strong className="text-xs text-cream">
                      {telemetry.optical.ndvi}
                      {telemetry.optical.ndre !== null ? ` / ${telemetry.optical.ndre}` : ""}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-white/[0.05] border border-white/[0.08] p-2">
                    <span className="text-cream/55 block">SCL Land Cover</span>
                    <strong className="text-xs text-lime">
                      {telemetry.optical.landCover
                        ? `${telemetry.optical.landCover.vegetationPct}% Veg • ${telemetry.optical.landCover.bareSoilPct}% Bare`
                        : `${telemetry.optical.cloudCoverPct}% cloud`}
                    </strong>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom-Right: Live Stress Index + 90-Day Real Sentinel-1 VSM Sparkline */}
            {telemetry && (
              <div className="hidden md:block absolute bottom-3.5 right-3.5 z-20 w-[275px] rounded-2xl ardy-glass-floating p-3.5 text-cream space-y-2.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-cream/75 font-medium">
                      {isAr ? "مؤشر الإجهاد المائي" : "Crop Stress Index"}
                    </span>
                    <span className={`font-mono font-bold ${stressLevel.color}`}>
                      {telemetry.agronomy.cropStressIndex} ({isAr ? stressLevel.labelAr : stressLevel.labelEn})
                    </span>
                  </div>
                  <div className="relative h-1.5 rounded-full bg-gradient-to-r from-[#2ea085] via-[#c3db5f] via-60% to-[#d95f3b]">
                    <span
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-cream border-2 border-[#0e1312] shadow"
                      style={{
                        left: `${Math.min(97, Math.max(3, telemetry.agronomy.cropStressIndex))}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-white/[0.10]">
                  <div className="flex items-center justify-between font-mono text-[10px] mb-1">
                    <span className="text-cream/65 uppercase">90d Sentinel-1 VSM</span>
                    <span className="text-lime font-bold">
                      {telemetry.timeSeries.length} passes
                    </span>
                  </div>
                  <div className="w-full h-12">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={telemetry.timeSeries}
                        margin={{ top: 2, right: 2, left: 2, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="landingVsmSpark" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#c3db5f" stopOpacity={0.55} />
                            <stop offset="95%" stopColor="#c3db5f" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "rgba(15, 19, 18, 0.92)",
                            border: "1px solid rgba(255, 255, 255, 0.16)",
                            borderRadius: "8px",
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
                          fill="url(#landingVsmSpark)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* 3-Column Unboxed Editorial Telemetry Ribbon (100% Real Live GEE Metrics) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 sm:gap-12 lg:gap-16 mt-14 pt-8 border-t border-teal/15">
        {/* 01 · Volumetric Soil Moisture */}
        <div className="space-y-4">
          <span className="font-mono text-xs text-teal font-semibold uppercase tracking-wider flex items-center gap-2">
            <Droplets className="w-4 h-4 text-teal" />
            01 · Volumetric moisture (mᵥ)
          </span>
          <div className="text-5xl sm:text-6xl font-bold font-mono text-pine tracking-tight">
            {telemetry ? telemetry.agronomy.vsm_m3m3.toFixed(3) : "—"}
            <span className="text-lg font-sans font-normal text-teal ml-2">m³/m³</span>
          </div>
          <p className="text-sm text-pine/75 font-sans leading-relaxed">
            {telemetry
              ? isAr
                ? `تم حساب الرطوبة الحجمية من ممر Sentinel-1 بتاريخ ${telemetry.metadata.s1PassDate} عبر نموذج WCM (بانتظار معايرة نموذج ML). نقطة الذبول الدائم ${telemetry.agronomy.pwpThreshold} م³/م³.`
                : `Inverted from live Sentinel-1 pass (${telemetry.metadata.s1PassDate}) via WCM baseline (pending ML calibration). Permanent Wilting Point: ${telemetry.agronomy.pwpThreshold} m³/m³.`
              : isAr
              ? "جاري استدعاء قياسات Sentinel-1 الحية..."
              : "Fetching live Sentinel-1 dielectric inversion..."}
          </p>
          <div className="pt-4 border-t border-teal/15 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-pine/70">
            <span>
              Tension: <strong>{telemetry ? `${telemetry.agronomy.soilTensionKpa} kPa` : "—"}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <Thermometer className="w-3.5 h-3.5 text-teal" />
              ERA5:{" "}
              <strong>
                {telemetry && telemetry.agronomy.soilTempC !== null
                  ? `${telemetry.agronomy.soilTempC} °C`
                  : "—"}
              </strong>
            </span>
          </div>
        </div>

        {/* 02 · Canopy Fusion (Sentinel-2 L2A) */}
        <div className="space-y-4">
          <span className="font-mono text-xs text-teal font-semibold uppercase tracking-wider flex items-center gap-2">
            <Sprout className="w-4 h-4 text-teal" />
            02 · Canopy fusion (S2 L2A)
          </span>
          <div className="flex items-baseline gap-4 flex-wrap">
            <div className="text-5xl sm:text-6xl font-bold font-mono text-pine tracking-tight">
              {telemetry ? telemetry.optical.ndvi.toFixed(2) : "—"}
            </div>
            <span className="text-xs font-mono text-teal font-semibold">
              NDVI {telemetry && telemetry.optical.ndre !== null ? `• NDRE ${telemetry.optical.ndre.toFixed(2)}` : ""}
            </span>
          </div>
          <p className="text-sm text-pine/75 font-sans leading-relaxed">
            {telemetry
              ? isAr
                ? `دمج مرئية Sentinel-2 L2A بتاريخ ${telemetry.metadata.s2PassDate} مع عزل الغيوم عبر SCL (LAI = ${telemetry.optical.laiEstimated}، معامل نفاذية τ² = ${telemetry.radar.tauSquared}).`
                : `Pixel cloud-masked Sentinel-2 L2A (${telemetry.metadata.s2PassDate}) fused with WCM canopy attenuation (LAI = ${telemetry.optical.laiEstimated}, two-way transmittance τ² = ${telemetry.radar.tauSquared}).`
              : isAr
              ? "جاري استدعاء مرئية Sentinel-2 الطيفية..."
              : "Fetching cloud-masked Sentinel-2 optical pass..."}
          </p>
          <div className="pt-4 border-t border-teal/15 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-pine/70">
            <span>
              NDWI: <strong>{telemetry ? telemetry.optical.ndwi.toFixed(2) : "—"}</strong>
            </span>
            <span className="text-teal font-semibold">
              {telemetry?.optical.landCover
                ? `SCL: ${telemetry.optical.landCover.vegetationPct}% Veg / ${telemetry.optical.landCover.bareSoilPct}% Bare`
                : "10m / 20m MSI"}
            </span>
          </div>
        </div>

        {/* 03 · Precision Replenishment & Live Workspace CTA */}
        <div className="space-y-4">
          <span className="font-mono text-xs text-teal font-semibold uppercase tracking-wider flex items-center gap-2">
            <Radar className="w-4 h-4 text-teal" />
            03 · Replenishment &amp; workspace
          </span>
          <div className="flex items-center gap-4">
            <RootSystemLineArt className="w-12 h-12 text-teal shrink-0" />
            <div>
              <div className="text-2xl sm:text-3xl font-bold font-mono text-pine">
                {!telemetry
                  ? "—"
                  : telemetry.agronomy.recommendedIrrigationMm > 0
                  ? `${telemetry.agronomy.recommendedIrrigationMm} mm`
                  : isAr
                  ? "تأجيل الري"
                  : "Hold Irrigation"}
              </div>
              <span className="text-xs font-mono text-teal">
                {!telemetry
                  ? "Pending GEE pass"
                  : telemetry.agronomy.recommendedIrrigationMm > 0
                  ? `≈ ${(
                      telemetry.agronomy.recommendedIrrigationMm *
                      10 *
                      telemetry.metadata.areaHectares
                    ).toFixed(0)} m³ total parcel volume`
                  : `+${Math.max(
                      0,
                      (telemetry.agronomy.vsm_m3m3 - telemetry.agronomy.pwpThreshold) * 250
                    ).toFixed(1)} mm reserve above PWP`}
              </span>
            </div>
          </div>
          <p className="text-sm text-pine/80 font-sans leading-relaxed">
            {telemetry
              ? isAr
                ? telemetry.agronomy.advisoryAr
                : telemetry.agronomy.advisoryEn
              : isAr
              ? "افتح لوحة الحقول لرسم أي قطعة زراعية في مصر وتحليلها مباشرة."
              : "Open the workspace console to draw any parcel in Egypt and stream real Sentinel-1/2 telemetry."}
          </p>
          <div className="pt-4 border-t border-teal/15 flex flex-wrap items-center gap-3 text-xs font-sans font-semibold">
            <ArdyButtonLink href="/app" variant="primary" size="sm">
              <span>{isAr ? "ارسم حقلك على الخريطة" : "Draw Your Own Field"}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </ArdyButtonLink>
            <Link
              href={activeBasinHref}
              className="inline-flex items-center gap-1.5 text-teal hover:text-pine transition-colors"
            >
              <span>{isAr ? "شاشة التحليلات الكاملة" : "Full Insights Cockpit"}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
