"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { Polygon } from "geojson";
import {
  Plus,
  RefreshCw,
  Trash2,
  Pencil,
  Radar,
  MapPin,
  Download,
  CalendarRange,
  Layers,
  ChevronDown,
  ChevronRight,
  ArrowRight,
} from "lucide-react";
import type {
  CropType,
  FieldRecord,
  FieldTelemetryResponse,
  MapLayerId,
  SoilType,
  UpdateFieldRequest,
} from "@/types/telemetry";
import { useArdySession } from "@/components/auth/AuthSessionProvider";
import { ArdyButton, ardySegmentClass } from "@/components/ui/ArdyUI";
import {
  formatEgyptianAreaSqm,
  getCropLabel,
  getExactPolygonAreaSqm,
} from "@/lib/egypt-agronomy";
import AppShell from "./AppShell";
import TelemetryDrawer from "./TelemetryDrawer";
import SaveFieldDialog from "./SaveFieldDialog";
import EditFieldDialog from "./EditFieldDialog";
import ArdyAssistantDrawer from "./ArdyAssistantDrawer";
import ArdyToastNotice from "./ArdyToastNotice";
import {
  FieldListSkeleton,
  MapCanvasSkeleton,
  TelemetryPanelSkeleton,
} from "./ArdySkeleton";

const FieldMapCanvas = dynamic(() => import("./FieldMapCanvas"), {
  ssr: false,
  loading: () => (
    <MapCanvasSkeleton
      className="w-full h-[520px] sm:h-[620px] rounded-xl border border-pine/15"
      label="Initializing MapLibre GL Satellite Engine..."
    />
  ),
});

export default function FieldConsoleClient() {
  const [lang, setLang] = useState<"en" | "ar">("en");
  const isAr = lang === "ar";
  const { session, getSignInHref } = useArdySession();
  const userId = session.user?.id ?? null;

  const [fields, setFields] = useState<FieldRecord[]>([]);
  const [selectedField, setSelectedField] = useState<FieldRecord | null>(null);
  const [telemetry, setTelemetry] = useState<FieldTelemetryResponse | null>(null);
  const [loadingFields, setLoadingFields] = useState(true);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [signInNotice, setSignInNotice] = useState<{ text: string; key: number } | null>(null);

  const notifySignInRequired = useCallback((text: string) => {
    setSignInNotice((prev) => ({ text, key: (prev?.key ?? 0) + 1 }));
  }, []);

  const [activeLayer, setActiveLayer] = useState<MapLayerId>("vsm");
  const [windowDays, setWindowDays] = useState<30 | 60 | 90>(90);
  const [selectedPassDate, setSelectedPassDate] = useState<string | null>(null);

  const [isDrawing, setIsDrawing] = useState(false);
  const [pendingPolygon, setPendingPolygon] = useState<Polygon | null>(null);
  const [editingField, setEditingField] = useState<FieldRecord | null>(null);
  const [pendingDeleteField, setPendingDeleteField] = useState<FieldRecord | null>(null);
  const [demoSectionOpen, setDemoSectionOpen] = useState(true);

  const deleteDialogRef = useRef<HTMLDialogElement | null>(null);
  const deleteTitleId = useId();
  const deleteDescId = useId();

  const myFields = useMemo(() => fields.filter((f) => !f.isPreset), [fields]);
  const demoFields = useMemo(() => fields.filter((f) => f.isPreset), [fields]);

  const personalAreaSqm = useMemo(() => {
    return myFields.reduce(
      (acc, f) => acc + getExactPolygonAreaSqm(f.polygon, f.areaFeddans),
      0
    );
  }, [myFields]);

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
          const errData = (await res.json().catch(() => ({}))) as {
            code?: string;
            error?: string;
            errorAr?: string;
          };
          if (errData.code === "AUTH_REQUIRED") {
            notifySignInRequired(
              isAr
                ? errData.errorAr || "يرجى تسجيل الدخول لتشغيل المسح الفضائي المباشر."
                : errData.error || "Sign in to run live satellite refreshes."
            );
            return;
          }
          throw new Error(
            (isAr ? errData.errorAr || errData.error : errData.error) || `HTTP ${res.status}`
          );
        }

        const data = (await res.json()) as FieldTelemetryResponse;
        setTelemetry(data);
      } catch (err) {
        setAnalysisError(err instanceof Error ? err.message : "Failed to analyze field");
      } finally {
        setLoadingAnalysis(false);
      }
    },
    [isAr, notifySignInRequired]
  );

  // Load tenant-scoped fields from Neon Postgres whenever auth state changes
  useEffect(() => {
    let active = true;
    fetch("/api/fields", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { fields?: FieldRecord[] }) => {
        if (!active) return;
        const loaded = data.fields ?? [];
        setFields(loaded);
        if (loaded.length > 0) {
          setSelectedField(loaded[0]);
          void analyzeField(loaded[0], 90, false);
        } else {
          setSelectedField(null);
        }
      })
      .catch(() => {
        if (active) setAnalysisError("Unable to load farm fields.");
      })
      .finally(() => {
        if (active) setLoadingFields(false);
      });

    return () => {
      active = false;
    };
  }, [userId, analyzeField]);

  // Native delete confirmation <dialog> sync
  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (!dialog) return;
    if (pendingDeleteField && !dialog.open) {
      dialog.returnValue = "";
      dialog.showModal();
    } else if (!pendingDeleteField && dialog.open) {
      dialog.close();
    }
  }, [pendingDeleteField]);

  const handleSelectField = (field: FieldRecord) => {
    setSelectedField(field);
    setSignInNotice(null);
    setIsDrawing(false);
    void analyzeField(field, windowDays, false);
  };

  const handleStartDraw = () => {
    if (!session.isAuthenticated) {
      notifySignInRequired(
        isAr
          ? "لا يمكنك رسم وحفظ حقل جديد بدون تسجيل الدخول. سجّل الدخول مجاناً لرسم حقولك الخاصة."
          : "You need to sign in before drawing and saving a new field."
      );
      return;
    }
    setSignInNotice(null);
    setIsDrawing(true);
  };

  const handleWindowChange = (days: 30 | 60 | 90) => {
    if (!session.isAuthenticated) {
      notifySignInRequired(
        isAr
          ? "يرجى تسجيل الدخول لتغيير الفترة الزمنية وإعادة مسح القمر الصناعي."
          : "Sign in to query custom satellite date windows."
      );
      return;
    }
    setSignInNotice(null);
    setWindowDays(days);
    if (selectedField) {
      void analyzeField(selectedField, days, true);
    }
  };

  const handleForceRefresh = () => {
    if (!selectedField) return;
    if (!session.isAuthenticated) {
      notifySignInRequired(
        isAr
          ? "الوضع التجريبي يعرض القراءات المخزّنة. سجّل الدخول لتحديث المسح الفضائي مباشرة."
          : "Demo mode shows cached satellite passes. Sign in to run a live refresh."
      );
      return;
    }
    setSignInNotice(null);
    void analyzeField(selectedField, windowDays, true);
  };

  const handleSaveNewField = async (payload: {
    nameEn: string;
    nameAr: string;
    region: string;
    soilType: SoilType;
    cropType: CropType;
    polygon: Polygon;
    isPreset?: boolean;
  }) => {
    const res = await fetch("/api/fields", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as {
        error?: string;
        errorAr?: string;
      };
      throw new Error(
        (isAr ? errData.errorAr || errData.error : errData.error) || "Failed to save field"
      );
    }
    const { field } = (await res.json()) as { field: FieldRecord };
    setFields((prev) => [field, ...prev]);
    setPendingPolygon(null);
    setIsDrawing(false);
    setSelectedField(field);
    void analyzeField(field, windowDays, true);
  };

  const handleUpdateField = async (fieldId: string, patch: UpdateFieldRequest) => {
    const res = await fetch(`/api/fields/${fieldId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as {
        error?: string;
        errorAr?: string;
      };
      throw new Error(
        (isAr ? errData.errorAr || errData.error : errData.error) || "Failed to update field"
      );
    }
    const { field } = (await res.json()) as { field: FieldRecord };
    setFields((prev) => prev.map((f) => (f.id === field.id ? field : f)));
    if (selectedField?.id === field.id) {
      setSelectedField(field);
    }
    setEditingField(null);
  };

  const executeDeleteField = async (target: FieldRecord) => {
    const res = await fetch(`/api/fields/${target.id}`, { method: "DELETE" });
    if (res.ok) {
      const remaining = fields.filter((f) => f.id !== target.id);
      setFields(remaining);
      if (selectedField?.id === target.id) {
        if (remaining.length > 0) {
          setSelectedField(remaining[0]);
          void analyzeField(remaining[0], windowDays, false);
        } else {
          setSelectedField(null);
          setTelemetry(null);
        }
      }
    } else {
      const errData = (await res.json().catch(() => ({}))) as {
        error?: string;
        errorAr?: string;
      };
      setAnalysisError(
        (isAr ? errData.errorAr || errData.error : errData.error) || "Failed to delete field"
      );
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

  const renderFieldCard = (field: FieldRecord) => {
    const isActive = selectedField?.id === field.id;
    const canManage = Boolean(field.canEdit);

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
        className={`group rounded-xl p-3.5 border transition-colors cursor-pointer ${
          isActive
            ? "bg-pine text-cream border-pine shadow-xs"
            : "bg-white text-pine border-sage/75 hover:border-teal/50 hover:bg-cream/60"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span
              className={`text-xs font-semibold block truncate ${
                isActive ? "text-cream" : "text-pine"
              }`}
            >
              {isAr ? field.nameAr : field.nameEn}
            </span>
            <span
              className={`text-[11px] block mt-0.5 truncate ${
                isActive ? "text-cream/65" : "text-pine/60"
              }`}
            >
              {field.region}
            </span>
          </div>

          {canManage && (
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setEditingField(field);
                }}
                aria-label={`Edit ${field.nameEn}`}
                title={isAr ? "تعديل الحقل" : "Edit field settings"}
                className={`p-1 rounded-md opacity-75 hover:opacity-100 transition-colors cursor-pointer ${
                  isActive
                    ? "text-cream/85 hover:bg-white/15"
                    : "text-teal hover:bg-sage/30"
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPendingDeleteField(field);
                }}
                aria-label={`Delete ${field.nameEn}`}
                title={isAr ? "حذف الحقل" : "Delete field"}
                className={`p-1 rounded-md opacity-75 hover:opacity-100 transition-colors cursor-pointer ${
                  isActive
                    ? "text-[#f2b8b1] hover:bg-white/15"
                    : "text-danger hover:bg-danger/10"
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div
          className={`mt-2.5 pt-2 border-t flex items-center justify-between gap-2 text-[11px] font-mono ${
            isActive ? "border-white/15 text-lime font-medium" : "border-sage/60 text-teal"
          }`}
        >
          <span className="truncate">{getCropLabel(field.cropType, lang)}</span>
          <span className="shrink-0">
            {formatEgyptianAreaSqm(
              getExactPolygonAreaSqm(field.polygon, field.areaFeddans),
              lang,
              "compact"
            )}
          </span>
        </div>
      </div>
    );
  };

  return (
    <AppShell
      lang={lang}
      onToggleLang={() => setLang((p) => (p === "en" ? "ar" : "en"))}
      activeFieldId={selectedField?.id}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT RAIL: Clean Natural Field Registry */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="rounded-xl bg-white border border-sage/80 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-sage/60 pb-3">
              <div>
                <h2 className="text-base font-semibold text-pine">
                  {session.isAuthenticated
                    ? isAr
                      ? "حقولي"
                      : "My fields"
                    : isAr
                    ? "حقول تجريبية"
                    : "Demo fields"}
                </h2>
                {!session.isAuthenticated && (
                  <p className="text-[11px] text-pine/55 mt-0.5">
                    {isAr ? "بيانات مشتركة للمعاينة" : "Shared sample parcels"}
                  </p>
                )}
              </div>
              <ArdyButton
                type="button"
                variant="primary"
                tone="light"
                size="sm"
                onClick={handleStartDraw}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isAr ? "رسم حقل" : "Draw"}</span>
              </ArdyButton>
            </div>

            {loadingFields ? (
              <FieldListSkeleton tone="light" count={4} />
            ) : session.isAuthenticated ? (
              <div className="space-y-3.5 max-h-[510px] overflow-y-auto pr-0.5">
                {/* 1. User's Private Fields */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-mono text-pine/60 px-0.5">
                    <span>
                      {isAr
                        ? `${myFields.length} من ${session.isSuperAdmin ? "∞" : session.entitlements.maxFields}`
                        : `${myFields.length} / ${session.isSuperAdmin ? "∞" : session.entitlements.maxFields}`}
                    </span>
                    {myFields.length > 0 && (
                      <span className="text-teal font-medium">
                        {formatEgyptianAreaSqm(personalAreaSqm, lang, "compact")}
                      </span>
                    )}
                  </div>

                  {myFields.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-sage bg-cream/70 p-3.5 text-xs text-pine/75 leading-relaxed">
                      {isAr
                        ? "لم تضف حقلاً خاصاً بعد. اضغط «رسم حقل» لتحديد أرضك على الخريطة، أو استكشف الحقول التجريبية أدناه."
                        : "No private fields yet. Click Draw to trace your parcel on the map, or browse the demo fields below."}
                    </div>
                  ) : (
                    myFields.map(renderFieldCard)
                  )}
                </div>

                {/* 2. Collapsible Shared Demo Fields (Excluded from personal total ha) */}
                {demoFields.length > 0 && (
                  <div className="pt-3 border-t border-sage/60 space-y-2">
                    <button
                      type="button"
                      onClick={() => setDemoSectionOpen((v) => !v)}
                      aria-expanded={demoSectionOpen}
                      className="w-full flex items-center justify-between gap-2 text-xs font-medium text-pine/75 hover:text-pine px-0.5 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {demoSectionOpen ? (
                          <ChevronDown className="w-3.5 h-3.5 text-teal" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-teal" />
                        )}
                        <span>
                          {isAr
                            ? `الحقول التجريبية (${demoFields.length})`
                            : `Demo fields (${demoFields.length})`}
                        </span>
                      </span>
                    </button>

                    {demoSectionOpen && (
                      <div className="space-y-2">{demoFields.map(renderFieldCard)}</div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              /* Signed-Out Public Demo View */
              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-0.5">
                <div className="space-y-2">{demoFields.map(renderFieldCard)}</div>
                <div className="rounded-xl bg-sage/25 border border-sage p-4 space-y-2.5">
                  <p className="text-xs text-pine/80 leading-relaxed">
                    {isAr
                      ? "سجّل الدخول مجاناً لرسم حقولك الخاصة وحفظ محادثاتك مع مساعد أرضي."
                      : "Want to monitor your own land? Sign in free to draw parcels and keep private field chats."}
                  </p>
                  <Link
                    href={getSignInHref("sign-up")}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal hover:text-pine transition-colors"
                  >
                    <span>{isAr ? "إنشاء حساب مجاني" : "Create a free account"}</span>
                    <ArrowRight className={`w-3.5 h-3.5 ${isAr ? "rotate-180" : ""}`} />
                  </Link>
                </div>
              </div>
            )}

            {session.isSuperAdmin && (
              <p className="pt-3 border-t border-sage/60 text-[11px] text-pine/60 leading-relaxed">
                {isAr
                  ? "بصفتك مدير المنصة يمكنك رسم حقل جديد ونشره كحقل تجريبي عام أو تعديل وحذف الحقول التجريبية مباشرة."
                  : "As administrator, you can publish newly drawn fields to Demo Mode or edit and replace existing demo locations directly."}
              </p>
            )}
          </div>

          {/* Calm Light Card Link to Full-Viewport Field Insights (No Harsh Dark Block) */}
          {selectedField && (
            <Link
              href={`/app/fields/${selectedField.id}/twin`}
              className="block rounded-xl bg-sage/30 border border-teal/30 p-5 text-pine hover:bg-sage/45 hover:border-teal/55 transition-colors group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-pine">
                  {isAr ? "فتح تحليلات الحقل الكاملة" : "Open Field Insights"}
                </span>
                <Radar className="w-4 h-4 text-teal shrink-0" />
              </div>
              <p className="text-xs text-pine/70 mt-1.5 leading-relaxed">
                {isAr
                  ? "عرض كامل الشاشة مع طبقات القمر الصناعي، مؤشر الإجهاد، وتوصيات الري."
                  : "Full-screen satellite view with moisture rasters, crop stress, and irrigation guidance."}
              </p>
            </Link>
          )}
        </aside>

        {/* MAIN STAGE: Selected Field Bar + MapLibre Canvas + Telemetry HUD */}
        <section className="lg:col-span-9 space-y-5">
          {/* Active Field Header & Controls */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-pine/12">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-teal">
                <span className="inline-flex items-center gap-1 font-medium">
                  <MapPin className="w-3.5 h-3.5" />
                  {selectedField?.region ?? "Egypt Agricultural Basin"}
                </span>
                {selectedField && (
                  <span className="text-pine/65 font-mono text-[11px]">
                    ·{" "}
                    {formatEgyptianAreaSqm(
                      getExactPolygonAreaSqm(selectedField.polygon, selectedField.areaFeddans),
                      lang,
                      "full"
                    )}{" "}
                    · {getCropLabel(selectedField.cropType, lang)}
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold text-pine mt-1 tracking-tight">
                {selectedField
                  ? isAr
                    ? selectedField.nameAr
                    : selectedField.nameEn
                  : "ARDY Field Console"}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 bg-white border border-sage rounded-lg p-1 text-xs font-mono">
                <CalendarRange className="w-3.5 h-3.5 text-teal mx-1.5" />
                {([30, 60, 90] as const).map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => handleWindowChange(days)}
                    className={ardySegmentClass({ active: windowDays === days, tone: "light" })}
                  >
                    {days}d
                  </button>
                ))}
              </div>

              {selectedField && (
                <ArdyButton
                  type="button"
                  variant="secondary"
                  tone="light"
                  size="sm"
                  onClick={() => {
                    if (selectedField.canEdit) {
                      setEditingField(selectedField);
                      return;
                    }
                    if (!session.isAuthenticated) {
                      notifySignInRequired(
                        isAr
                          ? "سجّل الدخول لتعديل بيانات حقولك الخاصة أو حفظ حقول جديدة."
                          : "Sign in to edit your own fields or create new ones."
                      );
                      return;
                    }
                    notifySignInRequired(
                      isAr
                        ? "الحقول التجريبية العامة للعرض فقط — يمكنك تعديل حقولك الخاصة أو رسم حقل جديد."
                        : "Shared demo fields are read-only — draw or select one of your own fields to edit its details."
                    );
                  }}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{isAr ? "تعديل الحقل" : "Edit field"}</span>
                </ArdyButton>
              )}

              <ArdyButton
                type="button"
                variant="secondary"
                tone="light"
                size="sm"
                disabled={!selectedField || loadingAnalysis}
                onClick={handleForceRefresh}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingAnalysis ? "animate-spin" : ""}`} />
                <span>{isAr ? "تحديث المرئية" : "Refresh pass"}</span>
              </ArdyButton>

              <ArdyButton
                type="button"
                variant="primary"
                tone="light"
                size="sm"
                disabled={!telemetry}
                onClick={handleExportTelemetryJson}
                title="Export GeoJSON & Telemetry JSON"
              >
                <Download className="w-3.5 h-3.5" />
                <span>JSON</span>
              </ArdyButton>
            </div>
          </div>

          {/* Top-Layer Accessible Notice when Guest or Read-Only Demo Action Triggered */}
          <ArdyToastNotice
            message={signInNotice?.text ?? null}
            noticeKey={signInNotice?.key ?? 0}
            actionHref={!session.isAuthenticated ? getSignInHref("sign-in") : undefined}
            actionLabel={isAr ? "تسجيل الدخول" : "Sign in"}
            secondaryHref={!session.isAuthenticated ? getSignInHref("sign-up") : undefined}
            secondaryLabel={isAr ? "إنشاء حساب" : "Sign up"}
            onDismiss={() => setSignInNotice(null)}
            lang={lang}
          />

          {analysisError && (
            <div className="rounded-xl bg-danger/10 border border-danger/25 px-4 py-3 text-xs text-danger">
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
            onStartDraw={handleStartDraw}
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
            <div className="rounded-xl bg-white/70 border border-pine/12 p-10 text-center text-xs text-pine/65 flex flex-col items-center gap-2">
              <Layers className="w-6 h-6 text-teal" />
              <span>
                {isAr
                  ? "اختر حقلاً أو ارسم مضلعاً على الخريطة لعرض التحليل."
                  : "Select a field or draw a parcel on the map to inspect soil moisture telemetry."}
              </span>
            </div>
          )}
        </section>
      </div>

      {/* Warm Alabaster <dialog> to Save Newly Drawn Polygon */}
      <SaveFieldDialog
        polygon={pendingPolygon}
        onCancel={() => setPendingPolygon(null)}
        onSave={handleSaveNewField}
        lang={lang}
        isSuperAdmin={session.isSuperAdmin}
      />

      {/* Warm Alabaster <dialog> to Edit Field Metadata */}
      <EditFieldDialog
        field={editingField}
        onCancel={() => setEditingField(null)}
        onSave={handleUpdateField}
        lang={lang}
        isSuperAdmin={session.isSuperAdmin}
      />

      {/* Warm Alabaster <dialog> Delete Field Confirmation (modern-web-guidance: dialog) */}
      <dialog
        ref={deleteDialogRef}
        dir={isAr ? "rtl" : "ltr"}
        aria-labelledby={deleteTitleId}
        aria-describedby={deleteDescId}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={() => {
          const dialog = deleteDialogRef.current;
          const choice = dialog?.returnValue ?? "";
          if (dialog) dialog.returnValue = "";
          const target = pendingDeleteField;
          setPendingDeleteField(null);
          if (choice === "confirm" && target) {
            void executeDeleteField(target);
          }
        }}
        className="ardy-confirm-dialog"
      >
        {pendingDeleteField && (
          <div className="rounded-xl bg-white border border-sage p-5 space-y-4 text-pine shadow-xl">
            <div className="space-y-1.5">
              <h1 id={deleteTitleId} className="text-base font-semibold text-pine">
                {pendingDeleteField.isPreset
                  ? isAr
                    ? "حذف هذا الحقل التجريبي؟"
                    : "Delete this demo field?"
                  : isAr
                  ? "حذف هذا الحقل؟"
                  : "Delete this field?"}
              </h1>
              <p id={deleteDescId} className="text-xs text-pine/70 leading-relaxed">
                {pendingDeleteField.isPreset
                  ? isAr
                    ? `سيتم إزالة «${pendingDeleteField.nameAr}» من الوضع التجريبي العام لجميع الزوار مع قراءاته المخزّنة.`
                    : `“${pendingDeleteField.nameEn}” will be removed from public demo mode for all visitors along with its cached snapshots.`
                  : isAr
                  ? `سيتم حذف «${pendingDeleteField.nameAr}» نهائياً من حسابك مع قراءات القمر الصناعي المرتبطة به.`
                  : `“${pendingDeleteField.nameEn}” and its cached satellite snapshots will be permanently deleted from your account.`}
              </p>
            </div>
            <form method="dialog" className="flex items-center justify-end gap-2 pt-1">
              <button
                type="submit"
                value="cancel"
                autoFocus
                className="px-3.5 py-2 rounded-lg border border-sage text-xs font-medium text-pine/80 hover:bg-sage/20 transition-colors cursor-pointer"
              >
                {isAr ? "إلغاء" : "Cancel"}
              </button>
              <button
                type="submit"
                value="confirm"
                className="px-3.5 py-2 rounded-lg bg-danger hover:bg-danger/90 text-xs font-medium text-cream transition-colors cursor-pointer"
              >
                {isAr ? "حذف" : "Delete"}
              </button>
            </form>
          </div>
        )}
      </dialog>

      {/* Floating ARDY AI Assistant Drawer */}
      <ArdyAssistantDrawer
        field={selectedField}
        telemetry={telemetry}
        lang={lang}
        triggerClassName="fixed bottom-5 right-5 z-30"
      />
    </AppShell>
  );
}
