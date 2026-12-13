import type { Polygon } from "geojson";
import type { CropType, SoilType } from "@/types/telemetry";
import { calculatePolygonMetrics } from "@/lib/geo";

/** Official Egyptian agricultural land survey constants */
export const SQM_PER_FEDDAN = 4200.833;
export const QIRATS_PER_FEDDAN = 24;
export const SQM_PER_QIRAT = SQM_PER_FEDDAN / QIRATS_PER_FEDDAN; // ~175.0347 m²
export const SQM_PER_HECTARE = 10000;

export interface EgyptianAreaParts {
  totalSqm: number;
  totalFeddans: number;
  feddans: number;
  qirats: number;
  sqm: number;
}

/**
 * Decomposes an area in square meters into Egyptian Feddans (فدان),
 * Qirats (قيراط, 1/24 feddan ≈ 175 m²), and remaining Square Meters (م²).
 */
export function decomposeEgyptianArea(areaSqMeters: number): EgyptianAreaParts {
  const safeSqm = Number.isFinite(areaSqMeters) && areaSqMeters > 0 ? areaSqMeters : 0;
  const totalFeddans = safeSqm / SQM_PER_FEDDAN;

  let feddans = Math.floor(totalFeddans);
  const remainderSqm = safeSqm - feddans * SQM_PER_FEDDAN;
  let qirats = Math.floor(remainderSqm / SQM_PER_QIRAT);
  let sqm = Math.round(remainderSqm - qirats * SQM_PER_QIRAT);

  // Guard rounding carry-over so we never display "175 m²" or "24 qirat"
  if (sqm >= Math.round(SQM_PER_QIRAT)) {
    qirats += 1;
    sqm = 0;
  }
  if (qirats >= QIRATS_PER_FEDDAN) {
    feddans += 1;
    qirats = 0;
  }

  return {
    totalSqm: Math.round(safeSqm),
    totalFeddans,
    feddans,
    qirats,
    sqm,
  };
}

export type EgyptianAreaStyle = "full" | "compact";

/**
 * Formats an area in square meters using purely Egyptian units:
 * Feddan (فدان), Qirat (قيراط), and Square Meter (م²).
 * Never outputs Hectares.
 */
export function formatEgyptianAreaSqm(
  areaSqMeters: number,
  lang: "en" | "ar",
  style: EgyptianAreaStyle = "full"
): string {
  const isAr = lang === "ar";
  const { feddans, qirats, sqm, totalFeddans } = decomposeEgyptianArea(areaSqMeters);

  if (style === "compact") {
    if (feddans >= 10) {
      const rounded = Number(totalFeddans.toFixed(1));
      return isAr ? `${rounded.toLocaleString()} فدان` : `${rounded.toLocaleString()} fed`;
    }
    if (feddans >= 1) {
      if (qirats > 0) {
        return isAr
          ? `${feddans} فدان · ${qirats} قيراط`
          : `${feddans} fed · ${qirats} qirat`;
      }
      return isAr ? `${feddans} فدان` : `${feddans} fed`;
    }
    if (qirats >= 1) {
      return isAr ? `${qirats} قيراط` : `${qirats} qirat`;
    }
    return isAr ? `${sqm.toLocaleString()} م²` : `${sqm.toLocaleString()} m²`;
  }

  // Full detailed breakdown (فدان · قيراط · م²)
  const parts: string[] = [];
  if (feddans > 0) {
    parts.push(
      isAr
        ? `${feddans.toLocaleString()} فدان`
        : `${feddans.toLocaleString()} ${feddans === 1 ? "feddan" : "feddans"}`
    );
  }
  if (qirats > 0) {
    parts.push(
      isAr
        ? `${qirats} قيراط`
        : `${qirats} ${qirats === 1 ? "qirat" : "qirats"}`
    );
  }
  // Show remaining square meters whenever area < 50 feddans (or if both feddan & qirat are 0)
  if ((sqm > 0 && feddans < 50) || parts.length === 0) {
    parts.push(isAr ? `${sqm.toLocaleString()} م²` : `${sqm.toLocaleString()} m²`);
  }

  return parts.join(isAr ? " · " : " · ");
}

export function formatEgyptianAreaFromFeddans(
  areaFeddans: number,
  lang: "en" | "ar",
  style: EgyptianAreaStyle = "full"
): string {
  return formatEgyptianAreaSqm(areaFeddans * SQM_PER_FEDDAN, lang, style);
}

export function formatEgyptianAreaFromHectares(
  areaHectares: number,
  lang: "en" | "ar",
  style: EgyptianAreaStyle = "full"
): string {
  return formatEgyptianAreaSqm(areaHectares * SQM_PER_HECTARE, lang, style);
}

export function hectaresToFeddans(areaHectares: number): number {
  return Number(((areaHectares * SQM_PER_HECTARE) / SQM_PER_FEDDAN).toFixed(1));
}

export function getExactPolygonAreaSqm(
  polygon: Polygon | undefined | null,
  fallbackFeddans: number
): number {
  if (polygon && polygon.type === "Polygon" && polygon.coordinates?.[0]?.length >= 4) {
    try {
      const sqm = calculatePolygonMetrics(polygon).areaSqMeters;
      if (sqm > 0) return sqm;
    } catch {
      // Fall back to stored feddans
    }
  }
  return Math.max(0, fallbackFeddans) * SQM_PER_FEDDAN;
}

/**
 * Unified Egyptian Agricultural Crop Catalog.
 * Includes strategic field crops, forage (Berseem / برسيم),
 * vegetables (Tomatoes / طماطم, Potatoes, Onions), and perennial orchards.
 */
export interface CropOption {
  value: CropType;
  labelEn: string;
  labelAr: string;
  color: string;
}

export const EGYPT_CROP_CATALOG: readonly CropOption[] = [
  { value: "Unclassified", labelEn: "Unassigned / Other", labelAr: "غير محدد", color: "#c2d6c8" },
  { value: "Berseem", labelEn: "Berseem (Egyptian Clover)", labelAr: "برسيم", color: "#65a34e" },
  { value: "Tomato", labelEn: "Tomatoes", labelAr: "طماطم", color: "#d95f3b" },
  { value: "Wheat", labelEn: "Wheat", labelAr: "قمح", color: "#e2b254" },
  { value: "Corn", labelEn: "Corn (Maize)", labelAr: "ذرة", color: "#c3db5f" },
  { value: "Rice", labelEn: "Rice", labelAr: "أرز", color: "#4da6ff" },
  { value: "Cotton", labelEn: "Cotton", labelAr: "قطن", color: "#dcd7c9" },
  { value: "Sugarcane", labelEn: "Sugarcane", labelAr: "قصب السكر", color: "#3c756f" },
  { value: "Potato", labelEn: "Potatoes", labelAr: "بطاطس", color: "#b68b5a" },
  { value: "Onion", labelEn: "Onions", labelAr: "بصل", color: "#c87fa4" },
  { value: "BroadBean", labelEn: "Fava Beans (Foul)", labelAr: "فول بلدي", color: "#8fb36b" },
  { value: "SugarBeet", labelEn: "Sugar Beet", labelAr: "بنجر السكر", color: "#b85d79" },
  { value: "Citrus", labelEn: "Citrus", labelAr: "موالح", color: "#eb943e" },
  { value: "Mango", labelEn: "Mango", labelAr: "مانجو", color: "#e5b842" },
  { value: "Dates", labelEn: "Date Palms", labelAr: "نخيل البلح", color: "#8c6239" },
  { value: "Grape", labelEn: "Grapes", labelAr: "عنب", color: "#7e649f" },
  { value: "Olive", labelEn: "Olives", labelAr: "زيتون", color: "#7a8f52" },
] as const;

const VALID_CROP_SET = new Set<string>(EGYPT_CROP_CATALOG.map((c) => c.value));

export function isValidCropType(value: unknown): value is CropType {
  return typeof value === "string" && VALID_CROP_SET.has(value);
}

export function normalizeCropKey(crop: string): CropType {
  const trimmed = crop.trim();
  if (isValidCropType(trimmed)) return trimmed;
  const lower = trimmed.toLowerCase();
  const match = EGYPT_CROP_CATALOG.find(
    (c) =>
      c.value.toLowerCase() === lower ||
      c.labelEn.toLowerCase() === lower ||
      c.labelAr === trimmed
  );
  return match?.value ?? "Unclassified";
}

export function getCropLabel(crop: string | undefined | null, lang: "en" | "ar"): string {
  const key = normalizeCropKey(crop ?? "Unclassified");
  const item = EGYPT_CROP_CATALOG.find((c) => c.value === key);
  if (!item) return crop || (lang === "ar" ? "غير محدد" : "Unassigned");
  return lang === "ar" ? item.labelAr : item.labelEn;
}

export function getCropColor(crop: string | undefined | null): string {
  const key = normalizeCropKey(crop ?? "Unclassified");
  return EGYPT_CROP_CATALOG.find((c) => c.value === key)?.color ?? "#c2d6c8";
}

export const EGYPT_SOIL_OPTIONS: readonly {
  value: SoilType;
  labelEn: string;
  labelAr: string;
}[] = [
  { value: "toshka_sand", labelEn: "Toshka Arid Sand", labelAr: "تربة رملية (توشكى / صحراوية)" },
  { value: "qena_loam", labelEn: "Qena Nile Loam", labelAr: "تربة طميية نيلية (الوادي)" },
  { value: "delta_clay", labelEn: "Delta Coastal Clay", labelAr: "تربة طينية (الدلتا)" },
] as const;
