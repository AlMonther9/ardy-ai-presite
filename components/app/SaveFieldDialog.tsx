"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Polygon } from "geojson";
import { X, MapPin } from "lucide-react";
import type { CropType, SoilType } from "@/types/telemetry";
import { calculatePolygonMetrics, inferRegionLabel, inferSoilTypeFromCoords } from "@/lib/geo";
import { ArdyButton } from "@/components/ui/ArdyUI";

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
    isPreset?: boolean;
  }) => Promise<void>;
  lang: "en" | "ar";
  isSuperAdmin?: boolean;
}

function SaveFieldForm({
  polygon,
  titleId,
  onCancel,
  onSave,
  lang,
  isSuperAdmin,
}: {
  polygon: Polygon;
  titleId: string;
  onCancel: () => void;
  onSave: SaveFieldDialogProps["onSave"];
  lang: "en" | "ar";
  isSuperAdmin: boolean;
}) {
  const isAr = lang === "ar";
  const metrics = calculatePolygonMetrics(polygon);
  const inferredSoil = inferSoilTypeFromCoords(metrics.centroid[0], metrics.centroid[1]);
  const inferredRegion = inferRegionLabel(metrics.centroid[0], metrics.centroid[1]);

  const [nameEn, setNameEn] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [region, setRegion] = useState(inferredRegion);
  const [soilType, setSoilType] = useState<SoilType>(inferredSoil);
  const [cropType, setCropType] = useState<CropType>("Unclassified");
  const [publishAsDemo, setPublishAsDemo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nameEn.trim().length < 2) {
      setError(
        isAr ? "يرجى إدخال اسم الحقل (حرفين على الأقل)." : "Please enter a field name (min 2 chars)."
      );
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
        isPreset: isSuperAdmin ? publishAsDemo : false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save field");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className="rounded-xl bg-white border border-sage text-pine shadow-xl overflow-hidden"
    >
      <div className="px-6 py-4 border-b border-sage/60 flex items-center justify-between gap-4">
        <h1 id={titleId} className="text-lg font-semibold text-pine">
          {isAr ? "حفظ حقل جديد" : "Save new field"}
        </h1>
        <button
          type="button"
          onClick={onCancel}
          aria-label={isAr ? "إلغاء" : "Cancel"}
          className="p-1.5 rounded-lg text-pine/60 hover:text-pine hover:bg-sage/25 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
        <div className="rounded-lg bg-cream border border-sage/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] text-pine/80">
          <span className="inline-flex items-center gap-1.5 text-teal">
            <MapPin className="w-3.5 h-3.5" />
            {metrics.centroid[1].toFixed(4)}°N, {metrics.centroid[0].toFixed(4)}°E
          </span>
          <span>
            <strong className="text-pine">{metrics.areaHectares}</strong> ha ·{" "}
            <strong className="text-pine">{metrics.areaFeddans}</strong> feddans
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="space-y-1.5 block">
            <span className="text-pine/80 font-medium block">
              {isAr ? "اسم الحقل (بالإنجليزية) *" : "Field name (English) *"}
            </span>
            <input
              type="text"
              autoFocus
              required
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              placeholder="e.g. Qena East Plot 3"
              className="w-full h-10 rounded-lg bg-white border border-pine/15 px-3 text-sm text-pine placeholder:text-pine/40 focus:outline-none focus:border-teal"
            />
          </label>

          <label className="space-y-1.5 block">
            <span className="text-pine/80 font-medium block">
              {isAr ? "اسم الحقل (بالعربية)" : "Field name (Arabic, optional)"}
            </span>
            <input
              type="text"
              dir="rtl"
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              placeholder="مثال: حوض قنا الشرقي قطعة ٣"
              className="w-full h-10 rounded-lg bg-white border border-pine/15 px-3 text-sm text-pine placeholder:text-pine/40 focus:outline-none focus:border-teal font-cairo"
            />
          </label>
        </div>

        <label className="space-y-1.5 block">
          <span className="text-pine/80 font-medium block">
            {isAr ? "المنطقة" : "Region"}
          </span>
          <input
            type="text"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            className="w-full h-10 rounded-lg bg-white border border-pine/15 px-3 text-sm text-pine focus:outline-none focus:border-teal"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="space-y-1.5 block">
            <span className="text-pine/80 font-medium block">
              {isAr ? "نوع التربة" : "Soil profile"}
            </span>
            <select
              value={soilType}
              onChange={(e) => setSoilType(e.target.value as SoilType)}
              className="w-full h-10 rounded-lg bg-white border border-pine/15 px-3 text-sm text-pine focus:outline-none focus:border-teal"
            >
              <option value="toshka_sand">Toshka Arid Sand</option>
              <option value="qena_loam">Qena Nile Loam</option>
              <option value="delta_clay">Delta Coastal Clay</option>
            </select>
          </label>

          <label className="space-y-1.5 block">
            <span className="text-pine/80 font-medium block">
              {isAr ? "المحصول" : "Primary crop"}
            </span>
            <select
              value={cropType}
              onChange={(e) => setCropType(e.target.value as CropType)}
              className="w-full h-10 rounded-lg bg-white border border-pine/15 px-3 text-sm text-pine focus:outline-none focus:border-teal"
            >
              <option value="Unclassified">Unclassified</option>
              <option value="Wheat">Wheat</option>
              <option value="Corn">Corn / Maize</option>
              <option value="Rice">Rice</option>
              <option value="Sugarcane">Sugarcane</option>
            </select>
          </label>
        </div>

        {isSuperAdmin && (
          <label className="flex items-start gap-2.5 rounded-lg bg-cream border border-sage/75 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={publishAsDemo}
              onChange={(e) => setPublishAsDemo(e.target.checked)}
              className="mt-0.5 accent-teal w-4 h-4 rounded cursor-pointer"
            />
            <div className="space-y-0.5">
              <span className="text-xs font-semibold text-pine block">
                {isAr
                  ? "نشر كحقل تجريبي عام لجميع الزوار"
                  : "Publish as a public demo field"}
              </span>
              <span className="text-[11px] text-pine/65 block">
                {isAr
                  ? "يظهر في الوضع التجريبي ولا يُحسب ضمن حقولك الخاصة."
                  : "Visible to visitors in Demo Mode and excluded from your personal hectare count."}
              </span>
            </div>
          </label>
        )}

        {error && (
          <div className="rounded-lg bg-danger/10 border border-danger/25 px-3 py-2 text-danger text-xs">
            {error}
          </div>
        )}

        <div className="pt-3 border-t border-sage/60 flex items-center justify-end gap-2.5">
          <ArdyButton type="button" variant="secondary" tone="light" size="sm" onClick={onCancel}>
            {isAr ? "إلغاء" : "Cancel"}
          </ArdyButton>
          <ArdyButton type="submit" variant="primary" tone="light" size="sm" disabled={saving}>
            {saving
              ? isAr
                ? "جاري الحفظ..."
                : "Saving..."
              : isAr
              ? "حفظ الحقل"
              : "Save field"}
          </ArdyButton>
        </div>
      </form>
    </div>
  );
}

export default function SaveFieldDialog({
  polygon,
  onCancel,
  onSave,
  lang,
  isSuperAdmin = false,
}: SaveFieldDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const polyKey = polygon ? JSON.stringify(polygon.coordinates[0]?.[0] ?? "") : "none";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (polygon && !dialog.open) {
      dialog.returnValue = "";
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

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} className="ardy-dialog">
      {polygon && (
        <SaveFieldForm
          key={polyKey}
          polygon={polygon}
          titleId={titleId}
          onCancel={onCancel}
          onSave={onSave}
          lang={lang}
          isSuperAdmin={isSuperAdmin}
        />
      )}
    </dialog>
  );
}
