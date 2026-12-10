"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { Polygon } from "geojson";
import {
  Plus,
  RefreshCw,
  Trash2,
  Radar,
  MapPin,
  Download,
  CalendarRange,
  Layers,
} from "lucide-react";
import type {
  CropType,
  FieldRecord,
  FieldTelemetryResponse,
  MapLayerId,
  SoilType,
} from "@/types/telemetry";
import AppShell from "./AppShell";
import TelemetryDrawer from "./TelemetryDrawer";
import SaveFieldDialog from "./SaveFieldDialog";
import ArdyAssistantDrawer from "./ArdyAssistantDrawer";
import {
  FieldListSkeleton,
  MapCanvasSkeleton,
  TelemetryPanelSkeleton,
} from "./ArdySkeleton";

const FieldMapCanvas = dynamic(() => import("./FieldMapCanvas"), {
  ssr: false,
  loading: () => (
    <MapCanvasSkeleton
      className="w-full h-[520px] sm:h-[620px] rounded-[28px] border border-teal/30"
      label="Initializing MapLibre GL Satellite Engine..."
    />
  ),
});

export default function FieldConsoleClient() {
  const [lang, setLang] = useState<"en" | "ar">("en");
  const isAr = lang === "ar";

  const [fields, setFields] = useState<FieldRecord[]>([]);
  const [selectedField, setSelectedField] = useState<FieldRecord | null>(null);
  const [telemetry, setTelemetry] = useState<FieldTelemetryResponse | null>(null);
  const [loadingFields, setLoadingFields] = useState(true);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [activeLayer, setActiveLayer] = useState<MapLayerId>("vsm");
  const [windowDays, setWindowDays] = useState<30 | 60 | 90>(90);
  const [selectedPassDate, setSelectedPassDate] = useState<string | null>(null);

  const [isDrawing, setIsDrawing] = useState(false);
  const [pendingPolygon, setPendingPolygon] = useState<Polygon | null>(null);

  const analyzeField = useCallback(
    async (field: FieldRecord, days: number, forceRefresh = false) => {
      setLoadingAnalysis(true);
      setAnalysisError(null);
      setSelectedPassDate(null);
      try {
        const endDate = new Date().toISOString().slice(0, 10);
        const startDate = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

        const res = await fetch("/api/gee/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fieldId: field.id,
            polygon: field.polygon,
            startDate,
            endDate,
            soilType: field.soilType,
            cropType: field.cropType,
            forceRefresh,
          }),
        });

        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errData.error || `HTTP ${res.status}`);
        }

        const data = (await res.json()) as FieldTelemetryResponse;
        setTelemetry(data);
      } catch (err) {
        setAnalysisError(err instanceof Error ? err.message : "Failed to analyze field");
      } finally {
        setLoadingAnalysis(false);
      }
    },
    []
  );

  // Load saved fields from PostgreSQL/PostGIS (or local fallback)
  useEffect(() => {
    let active = true;
    setLoadingFields(true);
    fetch("/api/fields")
      .then((res) => res.json())
      .then((data: { fields?: FieldRecord[] }) => {
        if (!active) return;
        const loaded = data.fields ?? [];
        setFields(loaded);
        if (loaded.length > 0) {
          setSelectedField(loaded[0]);
          void analyzeField(loaded[0], 90, false);
        }
      })
      .catch(() => {
        if (active) setAnalysisError("Unable to load saved farm fields.");
      })
      .finally(() => {
        if (active) setLoadingFields(false);
      });

    return () => {
      active = false;
    };
  }, [analyzeField]);

  const handleSelectField = (field: FieldRecord) => {
    setSelectedField(field);
    setIsDrawing(false);
    void analyzeField(field, windowDays, false);
  };

  const handleWindowChange = (days: 30 | 60 | 90) => {
    setWindowDays(days);
    if (selectedField) {
      void analyzeField(selectedField, days, true);
    }
  };

  const handleSaveNewField = async (payload: {
    nameEn: string;
    nameAr: string;
    region: string;
    soilType: SoilType;
    cropType: CropType;
    polygon: Polygon;
  }) => {
    const res = await fetch("/api/fields", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || "Failed to save field");
    }
    const { field } = (await res.json()) as { field: FieldRecord };
    setFields((prev) => [field, ...prev]);
    setPendingPolygon(null);
    setIsDrawing(false);
    setSelectedField(field);
    void analyzeField(field, windowDays, true);
  };

  const handleDeleteField = async (field: FieldRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    if (field.isPreset) return;
    const res = await fetch(`/api/fields/${field.id}`, { method: "DELETE" });
    if (res.ok) {
      const remaining = fields.filter((f) => f.id !== field.id);
      setFields(remaining);
      if (selectedField?.id === field.id && remaining.length > 0) {
        setSelectedField(remaining[0]);
        void analyzeField(remaining[0], windowDays, false);
      }
    }
  };

  const handleExportTelemetryJson = () => {
    if (!selectedField || !telemetry) return;
    const blob = new Blob(
      [JSON.stringify({ field: selectedField, telemetry }, null, 2)],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ardy-telemetry-${selectedField.slug}-${telemetry.metadata.s1PassDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell
      lang={lang}
      onToggleLang={() => setLang((p) => (p === "en" ? "ar" : "en"))}
      activeFieldId={selectedField?.id}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT RAIL: Field Registry & Pilot Egyptian Basins */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="rounded-[24px] bg-white/80 border border-teal/20 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-teal/15 pb-3">
              <div>
                <span className="font-mono text-[10px] text-teal font-bold uppercase tracking-widest block">
                  AOI REGISTRY
                </span>
                <h2 className="text-lg font-bold text-pine font-sans">
                  {isAr ? "الحقول الزراعية المسجلة" : "Monitored Fields"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsDrawing(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-pine text-lime hover:bg-teal text-xs font-bold transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isAr ? "جديد" : "Draw"}</span>
              </button>
            </div>

            {loadingFields ? (
              <FieldListSkeleton tone="light" count={4} />
            ) : (
              <div className="space-y-2 max-h-[470px] overflow-y-auto pr-1">
                {fields.map((field) => {
                  const isActive = selectedField?.id === field.id;
                  return (
                    <div
                      key={field.id}
                      onClick={() => handleSelectField(field)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleSelectField(field);
                        }
                      }}
                      className={`group rounded-2xl p-3.5 border transition-all cursor-pointer ${
                        isActive
                          ? "bg-[#002428] text-cream border-lime/60 shadow-md"
                          : "bg-cream/65 text-pine border-teal/15 hover:border-teal/40 hover:bg-sage/20"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-xs font-bold truncate ${
                                isActive ? "text-cream" : "text-pine"
                              }`}
                            >
                              {isAr ? field.nameAr : field.nameEn}
                            </span>
                          </div>
                          <span
                            className={`text-[11px] font-mono block mt-0.5 truncate ${
                              isActive ? "text-cream/65" : "text-pine/60"
                            }`}
                          >
                            {field.region}
                          </span>
                        </div>

                        {!field.isPreset && (
                          <button
                            type="button"
                            onClick={(e) => handleDeleteField(field, e)}
                            aria-label={`Delete ${field.nameEn}`}
                            className={`p-1 rounded-lg opacity-70 hover:opacity-100 transition-colors cursor-pointer ${
                              isActive
                                ? "text-red-300 hover:bg-red-500/20"
                                : "text-red-700 hover:bg-red-100"
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div
                        className={`mt-2.5 pt-2 border-t flex items-center justify-between text-[10px] font-mono ${
                          isActive ? "border-teal/30 text-lime" : "border-teal/15 text-teal"
                        }`}
                      >
                        <span>
                          {field.cropType === "Unclassified" ? "Pending ML" : field.cropType} •{" "}
                          {field.areaHectares} ha
                        </span>
                        <span>{field.areaFeddans} fed</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-3 border-t border-teal/15 text-[11px] text-pine/70 leading-relaxed">
              {isAr
                ? "اضغط على «جديد» لرسم أي قطعة زراعية في مصر وحساب مساحتها بالفدان والهكتار وجلب بيانات Sentinel-1/2 لها فوراً."
                : "Click Draw to trace any Egyptian parcel on high-res imagery and pull live Sentinel-1 SAR & Sentinel-2 optical telemetry."}
            </div>
          </div>

          {/* Direct Launch into Full-Viewport Live Field Insights Cockpit */}
          {selectedField && (
            <Link
              href={`/app/fields/${selectedField.id}/twin`}
              className="block rounded-[24px] bg-[#002428] border border-teal/35 p-5 text-cream hover:border-lime transition-all group shadow-lg"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] text-lime uppercase tracking-widest">
                  REAL-TIME AGRONOMY COCKPIT
                </span>
                <Radar className="w-4 h-4 text-lime group-hover:rotate-12 transition-transform" />
              </div>
              <div className="text-base font-bold mt-1.5 font-sans">
                {isAr ? "فتح شاشة تحليلات الحقل الحية" : "Open Live Field Insights →"}
              </div>
              <p className="text-xs text-cream/70 mt-1 leading-relaxed">
                {isAr
                  ? "خريطة فضائية كاملة الشاشة مع قراءات Sentinel-1/2 الحية ومؤشر الإجهاد وتوصيات الري في شاشة واحدة."
                  : "Single-viewport satellite intelligence cockpit with live GEE rasters, stress index, IoT sensor logs & crop distribution."}
              </p>
            </Link>
          )}
        </aside>

        {/* MAIN STAGE: Selected Field Bar + MapLibre Canvas + Telemetry HUD */}
        <section className="lg:col-span-9 space-y-5">
          {/* Active Field Header & Date Range Toolbar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-teal/15">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-teal font-bold uppercase tracking-wider flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  {selectedField?.region ?? "Egypt Agricultural Basin"}
                </span>
                {selectedField && (
                  <span className="px-2 py-0.5 rounded-md bg-sage/40 text-pine font-mono text-[11px] font-semibold">
                    {selectedField.areaHectares} ha • {selectedField.areaFeddans} feddans
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-pine font-sans mt-1">
                {selectedField
                  ? isAr
                    ? selectedField.nameAr
                    : selectedField.nameEn
                  : "ARDY Field Console"}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Time-Series Date Window Selector */}
              <div className="inline-flex items-center gap-1 bg-white/80 border border-teal/20 rounded-xl p-1 text-xs font-mono">
                <CalendarRange className="w-3.5 h-3.5 text-teal mx-1.5" />
                {([30, 60, 90] as const).map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => handleWindowChange(days)}
                    className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                      windowDays === days
                        ? "bg-pine text-lime font-bold"
                        : "text-pine/70 hover:bg-sage/30"
                    }`}
                  >
                    {days}d
                  </button>
                ))}
              </div>

              {/* Force Re-Query GEE */}
              <button
                type="button"
                disabled={!selectedField || loadingAnalysis}
                onClick={() => selectedField && analyzeField(selectedField, windowDays, true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-teal/25 bg-white/80 text-pine text-xs font-semibold hover:bg-pine hover:text-cream transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingAnalysis ? "animate-spin" : ""}`} />
                <span>{isAr ? "تحديث المرئية" : "Re-Query Pass"}</span>
              </button>

              {/* Export Telemetry Contract JSON for AI/ML Team */}
              <button
                type="button"
                disabled={!telemetry}
                onClick={handleExportTelemetryJson}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-pine text-cream text-xs font-semibold hover:bg-teal transition-colors disabled:opacity-50 cursor-pointer"
                title="Export GeoJSON & Telemetry JSON for AI/ML pipeline"
              >
                <Download className="w-3.5 h-3.5 text-lime" />
                <span>JSON</span>
              </button>
            </div>
          </div>

          {analysisError && (
            <div className="rounded-2xl bg-red-50 border border-red-300 px-4 py-3 text-xs font-mono text-red-800">
              {analysisError}
            </div>
          )}

          {/* Interactive MapLibre GL + GEE Overlay Viewport */}
          <FieldMapCanvas
            fields={fields}
            selectedField={selectedField}
            telemetry={telemetry}
            loadingAnalysis={loadingAnalysis}
            activeLayer={activeLayer}
            onLayerChange={setActiveLayer}
            onSelectField={handleSelectField}
            isDrawing={isDrawing}
            onStartDraw={() => setIsDrawing(true)}
            onCancelDraw={() => setIsDrawing(false)}
            onCompletePolygon={(poly) => {
              setPendingPolygon(poly);
              setIsDrawing(false);
            }}
            lang={lang}
          />

          {/* Live Telemetry HUD, WCM Vector, 90-Day Recharts Chart & Pass History */}
          {selectedField && telemetry && !loadingAnalysis ? (
            <TelemetryDrawer
              field={selectedField}
              telemetry={telemetry}
              selectedPassDate={selectedPassDate}
              onSelectPassDate={setSelectedPassDate}
              lang={lang}
            />
          ) : loadingAnalysis ? (
            <TelemetryPanelSkeleton
              label={
                isAr
                  ? "جاري استرجاع بيانات Sentinel-1 و Sentinel-2..."
                  : "Fetching Sentinel-1 SAR & Sentinel-2 Optical zonal telemetry..."
              }
            />
          ) : (
            <div className="rounded-[24px] bg-white/60 border border-teal/15 p-10 text-center font-mono text-xs text-pine/65 flex flex-col items-center gap-2">
              <Layers className="w-6 h-6 text-teal" />
              <span>
                {isAr
                  ? "اختر حقلاً أو ارسم مضلعاً على الخريطة لعرض التحليل."
                  : "Select a field or draw a polygon on the satellite canvas to inspect telemetry."}
              </span>
            </div>
          )}
        </section>
      </div>

      {/* Native <dialog> to Save Newly Drawn Polygon */}
      <SaveFieldDialog
        polygon={pendingPolygon}
        onCancel={() => setPendingPolygon(null)}
        onSave={handleSaveNewField}
        lang={lang}
      />

      {/* Floating Smoked-Glass ARDY AI Assistant Drawer */}
      <ArdyAssistantDrawer
        field={selectedField}
        telemetry={telemetry}
        lang={lang}
        triggerClassName="fixed bottom-5 right-5 z-30"
      />
    </AppShell>
  );
}

