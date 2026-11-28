import type { Polygon, Position } from "geojson";
import type { FieldRecord, SoilType } from "@/types/telemetry";

const EARTH_RADIUS_M = 6378137;
const SQM_PER_HECTARE = 10000;
const SQM_PER_FEDDAN = 4200.833; // Official Egyptian Feddan

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Exact spherical excess area calculation (Chamberlain & Duquette, JPL/NASA)
 * for a GeoJSON Polygon ring in WGS84 degrees.
 */
function ringAreaSqMeters(ring: Position[]): number {
  if (!ring || ring.length < 3) return 0;
  const len = ring.length;
  const closed =
    ring[0][0] === ring[len - 1][0] && ring[0][1] === ring[len - 1][1]
      ? ring
      : [...ring, ring[0]];

  let total = 0;
  for (let i = 0; i < closed.length - 1; i++) {
    const [lon1, lat1] = closed[i];
    const [lon2, lat2] = closed[i + 1];
    total += toRadians(lon2 - lon1) * (2 + Math.sin(toRadians(lat1)) + Math.sin(toRadians(lat2)));
  }

  return Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
}

export function calculatePolygonMetrics(polygon: Polygon): {
  areaSqMeters: number;
  areaHectares: number;
  areaFeddans: number;
  centroid: [number, number];
  bbox: [number, number, number, number];
} {
  const outer = polygon.coordinates[0] ?? [];
  let areaSqMeters = ringAreaSqMeters(outer);
  for (let i = 1; i < polygon.coordinates.length; i++) {
    areaSqMeters -= ringAreaSqMeters(polygon.coordinates[i]);
  }
  areaSqMeters = Math.max(0, areaSqMeters);

  const uniquePts =
    outer.length > 1 &&
    outer[0][0] === outer[outer.length - 1][0] &&
    outer[0][1] === outer[outer.length - 1][1]
      ? outer.slice(0, -1)
      : outer;

  let sumLng = 0;
  let sumLat = 0;
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  for (const pt of uniquePts) {
    const lng = pt[0];
    const lat = pt[1];
    sumLng += lng;
    sumLat += lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  const count = Math.max(1, uniquePts.length);
  const centroid: [number, number] = [
    +(sumLng / count).toFixed(6),
    +(sumLat / count).toFixed(6),
  ];

  return {
    areaSqMeters,
    areaHectares: +(areaSqMeters / SQM_PER_HECTARE).toFixed(2),
    areaFeddans: +(areaSqMeters / SQM_PER_FEDDAN).toFixed(2),
    centroid,
    bbox: [
      isFinite(minLng) ? minLng : 31.0,
      isFinite(minLat) ? minLat : 26.0,
      isFinite(maxLng) ? maxLng : 31.1,
      isFinite(maxLat) ? maxLat : 26.1,
    ],
  };
}

export function ensureClosedPolygon(coords: [number, number][]): Polygon {
  if (coords.length < 3) {
    throw new Error("A polygon requires at least 3 vertices.");
  }
  const first = coords[0];
  const last = coords[coords.length - 1];
  const ring =
    first[0] === last[0] && first[1] === last[1] ? coords : [...coords, [first[0], first[1]]];
  return {
    type: "Polygon",
    coordinates: [ring],
  };
}

export function inferSoilTypeFromCoords(lng: number, lat: number): SoilType {
  if (lat >= 30.15) return "delta_clay";
  if (lat <= 24.4 || lng <= 30.4) return "toshka_sand";
  return "qena_loam";
}

export function inferRegionLabel(lng: number, lat: number): string {
  if (lat >= 30.2) return "Lower Egypt • Nile Delta";
  if (lat <= 24.4) return "Upper Egypt • Toshka Reclamation";
  if (lat >= 25.5 && lat <= 26.8 && lng >= 32.0 && lng <= 33.2) {
    return "Upper Egypt • Qena Nile Valley";
  }
  if (lng > 32.6 && lat > 29.0) return "Sinai & Suez Canal Corridor";
  return "Egypt • Nile Valley Basin";
}

// ─────────────────────────────────────────────────────────────────────────────
// Real Egyptian Pilot Farm Polygons (Actual Farmland Coordinates for Live GEE)
// ─────────────────────────────────────────────────────────────────────────────
const toshkaPolygon: Polygon = {
  type: "Polygon",
  coordinates: [
    [
      [31.5192, 22.9842],
      [31.5318, 22.9842],
      [31.5326, 22.9736],
      [31.5201, 22.9729],
      [31.5192, 22.9842],
    ],
  ],
};

const qenaPolygon: Polygon = {
  type: "Polygon",
  coordinates: [
    [
      [32.7224, 26.1518],
      [32.7302, 26.1522],
      [32.7311, 26.1462],
      [32.7232, 26.1456],
      [32.7224, 26.1518],
    ],
  ],
};

const deltaPolygon: Polygon = {
  type: "Polygon",
  coordinates: [
    [
      [30.9368, 31.1225],
      [30.9469, 31.1231],
      [30.9478, 31.1142],
      [30.9375, 31.1136],
      [30.9368, 31.1225],
    ],
  ],
};

const toshkaMetrics = calculatePolygonMetrics(toshkaPolygon);
const qenaMetrics = calculatePolygonMetrics(qenaPolygon);
const deltaMetrics = calculatePolygonMetrics(deltaPolygon);

export const PRESET_FIELDS: FieldRecord[] = [
  {
    id: "toshka-sector-4",
    slug: "toshka-sector-4",
    nameEn: "Toshka Oasis Basin (Sector 4)",
    nameAr: "حوض توشكى للاستصلاح (قطاع ٤)",
    region: "Upper Egypt • Desert Reclamation",
    soilType: "toshka_sand",
    cropType: "Wheat",
    polygon: toshkaPolygon,
    areaHectares: toshkaMetrics.areaHectares,
    areaFeddans: toshkaMetrics.areaFeddans,
    centroid: toshkaMetrics.centroid,
    isPreset: true,
    createdAt: "2026-09-15T08:00:00.000Z",
    updatedAt: "2026-11-20T08:00:00.000Z",
  },
  {
    id: "qena-sector-11",
    slug: "qena-sector-11",
    nameEn: "Qena Nile Basin (Sector 11)",
    nameAr: "حوض وادي قنا (قطاع ١١)",
    region: "Upper Egypt • Nile Alluvial Valley",
    soilType: "qena_loam",
    cropType: "Corn",
    polygon: qenaPolygon,
    areaHectares: qenaMetrics.areaHectares,
    areaFeddans: qenaMetrics.areaFeddans,
    centroid: qenaMetrics.centroid,
    isPreset: true,
    createdAt: "2026-09-15T08:05:00.000Z",
    updatedAt: "2026-11-20T08:05:00.000Z",
  },
  {
    id: "delta-basin-7",
    slug: "delta-basin-7",
    nameEn: "Kafr El-Sheikh Coastal Delta",
    nameAr: "دلتا كفر الشيخ (حوض ٧)",
    region: "Lower Egypt • Delta Fringe",
    soilType: "delta_clay",
    cropType: "Rice",
    polygon: deltaPolygon,
    areaHectares: deltaMetrics.areaHectares,
    areaFeddans: deltaMetrics.areaFeddans,
    centroid: deltaMetrics.centroid,
    isPreset: true,
    createdAt: "2026-09-15T08:10:00.000Z",
    updatedAt: "2026-11-20T08:10:00.000Z",
  },
];
