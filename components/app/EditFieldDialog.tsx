"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MapPin, X } from "lucide-react";
import type { CropType, FieldRecord, SoilType, UpdateFieldRequest } from "@/types/telemetry";
import {
  EGYPT_CROP_CATALOG,
  EGYPT_SOIL_OPTIONS,
  formatEgyptianAreaSqm,
  getExactPolygonAreaSqm,
  normalizeCropKey,
} from "@/lib/egypt-agronomy";
import { ArdyButton } from "@/components/ui/ArdyUI";

interface EditFieldDialogProps {
  field: FieldRecord | null;
  onCancel: () => void;
  onSave: (fieldId: string, patch: UpdateFieldRequest) => Promise<void>;
  lang: "en" | "ar";
  isSuperAdmin?: boolean;
}

function EditFieldForm({
  field,
  titleId,
  onCancel,
  onSave,
  lang,
  isSuperAdmin,
}: {
  field: FieldRecord;
  titleId: string;
  onCancel: () => void;
  onSave: (fieldId: string, patch: UpdateFieldRequest) => Promise<void>;
  lang: "en" | "ar";
  isSuperAdmin: boolean;
}) {
  const isAr = lang === "ar";
  const [nameEn, setNameEn] = useState(field.nameEn);
  const [nameAr, setNameAr] = useState(field.nameAr);
  const [region, setRegion] = useState(field.region);
  const [soilType, setSoilType] = useState<SoilType>(field.soilType);
  const [cropType, setCropType] = useState<CropType>(normalizeCropKey(field.cropType));
  const [isPreset, setIsPreset] = useState(field.isPreset);
  const [demoSortOrder, setDemoSortOrder] = useState(field.demoSortOrder ?? 0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const exactSqm = getExactPolygonAreaSqm(field.polygon, field.areaFeddans);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (nameEn.trim().length < 2) {
      setError(
        isAr ? "اسم الحقل مطلوب (حرفين على الأقل)." : "Field name must be at least 2 characters."
      );
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const patch: UpdateFieldRequest = {
        nameEn: nameEn.trim(),
        nameAr: nameAr.trim() || nameEn.trim(),
        region: region.trim() || field.region,
        soilType,
        cropType,
      };
      if (isSuperAdmin) {
        patch.isPreset = isPreset;
        patch.demoSortOrder = demoSortOrder;
      }
      await onSave(field.id, patch);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update field");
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
          {isAr ? "تعديل بيانات الحقل" : "Edit field settings"}
        </h1>
        <button
          type="button"
          onClick={onCancel}
          aria-label={isAr ? "إغلاق" : "Cancel editing field"}
          className="p-1.5 rounded-lg text-pine/60 hover:text-pine hover:bg-sage/25 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
        <div className="rounded-lg bg-cream border border-sage/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] text-pine/80">
          <span className="inline-flex items-center gap-1.5 text-teal">
            <MapPin className="w-3.5 h-3.5" />
            {field.centroid[1].toFixed(4)}°N, {field.centroid[0].toFixed(4)}°E
          </span>
          <strong className="text-pine">
            {formatEgyptianAreaSqm(exactSqm, lang, "full")}
          </strong>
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
              className="w-full h-10 rounded-lg bg-white border border-pine/15 px-3 text-sm text-pine focus:outline-none focus:border-teal"
            />
          </label>

          <label className="space-y-1.5 block">
            <span className="text-pine/80 font-medium block">
              {isAr ? "اسم الحقل (بالعربية)" : "Field name (Arabic)"}
            </span>
            <input
              type="text"
              dir="rtl"
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              className="w-full h-10 rounded-lg bg-white border border-pine/15 px-3 text-sm text-pine focus:outline-none focus:border-teal font-cairo"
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
              {EGYPT_SOIL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {isAr ? opt.labelAr : opt.labelEn}
                </option>
              ))}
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
              {EGYPT_CROP_CATALOG.map((crop) => (
                <option key={crop.value} value={crop.value}>
                  {isAr ? crop.labelAr : crop.labelEn}
                </option>
              ))}
            </select>
          </label>
        </div>

        {isSuperAdmin && (
          <div className="rounded-lg bg-cream border border-sage/75 p-3.5 space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isPreset}
                onChange={(e) => setIsPreset(e.target.checked)}
                className="mt-0.5 accent-teal w-4 h-4 rounded cursor-pointer"
              />
              <div className="space-y-0.5">
                <span className="text-xs font-semibold text-pine block">
                  {isAr ? "حقل تجريبي عام (يظهر لجميع الزوار)" : "Public demo field"}
                </span>
                <span className="text-[11px] text-pine/65 block">
                  {isAr
                    ? "يمكنك التبديل بين حقل تجريبي عام أو حقل خاص بحسابك في أي وقت."
                    : "Publish this parcel in Demo Mode or keep it private to your account."}
                </span>
              </div>
            </label>

            {isPreset && (
              <label className="flex items-center justify-between gap-3 pt-2.5 border-t border-sage/60">
                <span className="text-pine/80 font-medium">
                  {isAr ? "ترتيب الظهور التجريبي" : "Demo display order (0 = first)"}
                </span>
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={demoSortOrder}
                  onChange={(e) => setDemoSortOrder(Number(e.target.value) || 0)}
                  className="w-20 h-9 rounded-lg bg-white border border-sage px-2.5 text-sm font-mono text-pine focus:outline-none focus:border-teal"
                />
              </label>
            )}
          </div>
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
              ? "حفظ التغييرات"
              : "Save changes"}
          </ArdyButton>
        </div>
      </form>
    </div>
  );
}

export default function EditFieldDialog({
  field,
  onCancel,
  onSave,
  lang,
  isSuperAdmin = false,
}: EditFieldDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (field && !dialog.open) {
      dialog.returnValue = "";
      dialog.showModal();
    } else if (!field && dialog.open) {
      dialog.close();
    }
  }, [field]);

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
      {field && (
        <EditFieldForm
          key={field.id}
          field={field}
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
