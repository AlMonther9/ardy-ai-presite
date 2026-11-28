"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Polygon } from "geojson";
import { X, MapPin, Save } from "lucide-react";
import type { CropType, SoilType } from "@/types/telemetry";
import { calculatePolygonMetrics, inferRegionLabel, inferSoilTypeFromCoords } from "@/lib/geo";

interface SaveFieldDialogProps {
  polygon: Polygon | null;
  onCancel: () => void;
  onSave: (payload: {
    nameEn: string;
    nameAr: string;
    region: string;
    soilType: SoilType;
    cropType: CropType;
    polygon: Polygon;
  }) => Promise<void>;
  lang: "en" | "ar";
}

export default function SaveFieldDialog({
  polygon,
  onCancel,
  onSave,
  lang,
}: SaveFieldDialogProps) {
  const isAr = lang === "ar";
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const metrics = polygon ? calculatePolygonMetrics(polygon) : null;
  const inferredSoil = metrics
    ? inferSoilTypeFromCoords(metrics.centroid[0], metrics.centroid[1])
    : "qena_loam";
  const inferredRegion = metrics
    ? inferRegionLabel(metrics.centroid[0], metrics.centroid[1])
    : "Egypt • Nile Valley Basin";

  const [nameEn, setNameEn] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [region, setRegion] = useState(inferredRegion);
  const [soilType, setSoilType] = useState<SoilType>(inferredSoil);
  const [cropType, setCropType] = useState<CropType>("Unclassified");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (polygon && metrics) {
      setRegion(inferRegionLabel(metrics.centroid[0], metrics.centroid[1]));
      setSoilType(inferSoilTypeFromCoords(metrics.centroid[0], metrics.centroid[1]));
      setCropType("Unclassified");
      setNameEn("");
      setNameAr("");
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [polygon]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (polygon && !dialog.open) {
      dialog.showModal();
    } else if (!polygon && dialog.open) {
      dialog.close();
    }
  }, [polygon]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = "";
      onCancel();
    };
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onCancel]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!polygon) return;
    if (nameEn.trim().length < 2) {
      setError(isAr ? "يرجى إدخال اسم الحقل (حرفين على الأقل)." : "Please enter a field name (min 2 chars).");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave({
        nameEn: nameEn.trim(),
        nameAr: nameAr.trim() || nameEn.trim(),
        region: region.trim() || inferredRegion,
        soilType,
        cropType,
        polygon,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save field");
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} className="ardy-dialog">
      <div
        dir={isAr ? "rtl" : "ltr"}
        className="rounded-3xl ardy-glass-floating text-cream overflow-hidden"
      >
        <div className="px-6 py-5 border-b border-white/[0.11] flex items-center justify-between gap-4">
          <div>
            <span className="font-mono text-[11px] text-lime uppercase tracking-widest block">
              POSTGIS // REGISTER NEW FARM AOI
            </span>
            <h1 id={titleId} className="text-xl font-bold text-cream mt-0.5 font-sans">
              {isAr ? "حفظ مضلع الحقل الجديد" : "Register Drawn Agricultural Field"}
            </h1>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel saving field"
            className="p-2 rounded-xl border border-white/15 bg-white/[0.06] text-cream/80 hover:text-lime hover:bg-white/[0.12] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs font-sans">
          {metrics && (
            <div className="rounded-2xl ardy-glass-card p-3.5 flex flex-wrap items-center justify-between gap-3 font-mono text-[11px]">
              <div className="flex items-center gap-2 text-lime">
                <MapPin className="w-3.5 h-3.5" />
                <span>
                  {metrics.centroid[1].toFixed(4)}°N, {metrics.centroid[0].toFixed(4)}°E
                </span>
              </div>
              <div className="flex items-center gap-4 text-cream/85">
                <span>
                  <strong className="text-lime">{metrics.areaHectares}</strong> ha
                </span>
                <span>
                  <strong className="text-cream">{metrics.areaFeddans}</strong> feddans
                </span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-cream/80 font-semibold block">
                {isAr ? "اسم الحقل (بالإنجليزية) *" : "Field Name (English) *"}
              </span>
              <input
                type="text"
                autoFocus
                required
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="e.g. Qena East Pivot Plot 3"
                className="w-full rounded-xl bg-pine border border-teal/40 px-3.5 py-2.5 text-sm text-cream placeholder:text-cream/40 focus:outline-none focus:border-lime"
              />
            </label>

            <label className="space-y-1.5 block">
              <span className="text-cream/80 font-semibold block">
                {isAr ? "اسم الحقل (بالعربية)" : "Field Name (Arabic, optional)"}
              </span>
              <input
                type="text"
                dir="rtl"
                value={nameAr}
                onChange={(e) => setNameAr(e.target.value)}
                placeholder="مثال: حوض قنا الشرقي قطعة ٣"
                className="w-full rounded-xl bg-pine border border-teal/40 px-3.5 py-2.5 text-sm text-cream placeholder:text-cream/40 focus:outline-none focus:border-lime font-cairo"
              />
            </label>
          </div>

          <label className="space-y-1.5 block">
            <span className="text-cream/80 font-semibold block">
              {isAr ? "المنطقة / الحوض الزراعي" : "Basin / Region"}
            </span>
            <input
              type="text"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="w-full rounded-xl bg-pine border border-teal/40 px-3.5 py-2.5 text-sm text-cream focus:outline-none focus:border-lime"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-cream/80 font-semibold block">
                {isAr ? "نوع التربة (لمعايرة C, D)" : "Soil Profile (WCM C/D Baseline)"}
              </span>
              <select
                value={soilType}
                onChange={(e) => setSoilType(e.target.value as SoilType)}
                className="w-full rounded-xl bg-pine border border-teal/40 px-3.5 py-2.5 text-sm text-cream focus:outline-none focus:border-lime"
              >
                <option value="toshka_sand">Toshka Arid Sand (C=-18.2, PWP=0.145)</option>
                <option value="qena_loam">Qena Nile Loam (C=-16.4, PWP=0.180)</option>
                <option value="delta_clay">Delta Coastal Clay (C=-14.8, PWP=0.220)</option>
              </select>
            </label>

            <label className="space-y-1.5 block">
              <span className="text-cream/80 font-semibold block">
                {isAr ? "المحصول المزروع" : "Primary Crop"}
              </span>
              <select
                value={cropType}
                onChange={(e) => setCropType(e.target.value as CropType)}
                className="w-full rounded-xl bg-pine border border-teal/40 px-3.5 py-2.5 text-sm text-cream focus:outline-none focus:border-lime"
              >
                <option value="Unclassified">Unclassified (Pending ML Classifier)</option>
                <option value="Wheat">Wheat (قمح — Declared)</option>
                <option value="Corn">Corn / Maize (ذرة شامية — Declared)</option>
                <option value="Rice">Rice (أرز — Declared)</option>
                <option value="Sugarcane">Sugarcane (قصب السكر — Declared)</option>
              </select>
            </label>
          </div>

          {error && (
            <div className="rounded-xl bg-red-500/15 border border-red-400/40 px-3.5 py-2 text-red-200 font-mono text-[11px]">
              {error}
            </div>
          )}

          <div className="pt-3 border-t border-teal/25 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 rounded-xl border border-teal/40 text-cream/80 hover:bg-teal/20 text-xs font-semibold cursor-pointer"
            >
              {isAr ? "إلغاء" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-lime text-pine font-bold text-xs uppercase tracking-wide hover:bg-cream transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {saving
                  ? isAr
                    ? "جاري الحفظ والتحليل..."
                    : "Saving & Analyzing..."
                  : isAr
                  ? "حفظ وتشغيل Sentinel-1/2"
                  : "Save & Fetch Sentinel-1/2"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}

