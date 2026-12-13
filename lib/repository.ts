import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Polygon } from "geojson";
import type {
  CalibrationSummary,
  ChatMessageRecord,
  ChatRole,
  CreateFieldRequest,
  CropType,
  FieldRecord,
  FieldTelemetryResponse,
  InferenceModelSource,
  IotIngestPayload,
  IotNodeRecord,
  IotReadingRecord,
  SoilType,
  UpdateFieldRequest,
} from "@/types/telemetry";
import { getPrisma } from "./db";
import { calculatePolygonMetrics, inferRegionLabel, PRESET_FIELDS } from "./geo";
import { solveCalibrationCD } from "./wcm";

export interface TenantScope {
  userId: string | null;
  isSuperAdmin?: boolean;
}

interface LocalChatRecord extends ChatMessageRecord {
  ownerId?: string | null;
}

interface LocalStoreSchema {
  fields: FieldRecord[];
  snapshots: Record<string, FieldTelemetryResponse>;
  iotNodes: IotNodeRecord[];
  iotReadings: IotReadingRecord[];
  chatMessages: LocalChatRecord[];
}

const LOCAL_STORE_PATH = path.join(os.tmpdir(), "ardy-local-store.json");

let memoryStore: LocalStoreSchema | null = null;

function isLocalFallbackAllowed(): boolean {
  return process.env.NODE_ENV !== "production";
}

function getInitialStore(): LocalStoreSchema {
  return {
    fields: PRESET_FIELDS.map((f, idx) => ({
      ...f,
      ownerId: null,
      demoSortOrder: idx,
    })),
    snapshots: {},
    iotNodes: [],
    iotReadings: [],
    chatMessages: [],
  };
}

function loadLocalStore(): LocalStoreSchema {
  if (!isLocalFallbackAllowed()) {
    throw new Error("Database connection unavailable in production environment.");
  }
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(LOCAL_STORE_PATH)) {
      const parsed = JSON.parse(
        fs.readFileSync(LOCAL_STORE_PATH, "utf8")
      ) as Partial<LocalStoreSchema>;
      memoryStore = {
        fields: parsed.fields && parsed.fields.length > 0 ? parsed.fields : getInitialStore().fields,
        snapshots: parsed.snapshots ?? {},
        iotNodes: parsed.iotNodes ?? [],
        iotReadings: parsed.iotReadings ?? [],
        chatMessages: parsed.chatMessages ?? [],
      };
      return memoryStore;
    }
  } catch {
    // Clean fallback in dev
  }
  memoryStore = getInitialStore();
  return memoryStore;
}

function persistLocalStore(store: LocalStoreSchema): void {
  if (!isLocalFallbackAllowed()) return;
  memoryStore = store;
  try {
    const dir = path.dirname(LOCAL_STORE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(store, null, 2), "utf8");
  } catch {
    // Ignore on read-only environments
  }
}

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 42);
  return `${base || "field"}-${Date.now().toString(36).slice(-4)}`;
}

function decorateFieldPermissions(
  record: FieldRecord,
  scope: TenantScope
): FieldRecord {
  const isOwned = Boolean(
    scope.userId && record.ownerId === scope.userId && !record.isPreset
  );
  const canManage = scope.isSuperAdmin
    ? Boolean(record.isPreset || record.ownerId === scope.userId)
    : isOwned;

  return {
    ...record,
    isOwned,
    canEdit: canManage,
    canDelete: canManage,
  };
}

function mapPrismaFieldRow(
  r: {
    id: string;
    slug: string;
    nameEn: string;
    nameAr: string;
    region: string;
    soilType: string;
    cropType: string;
    polygonJson: unknown;
    areaHectares: number;
    areaFeddans: number;
    centroidLat: number;
    centroidLng: number;
    isPreset: boolean;
    ownerId: string | null;
    demoSortOrder: number;
    createdAt: Date;
    updatedAt: Date;
  },
  scope: TenantScope
): FieldRecord {
  return decorateFieldPermissions(
    {
      id: r.id,
      slug: r.slug,
      nameEn: r.nameEn,
      nameAr: r.nameAr,
      region: r.region,
      soilType: r.soilType as SoilType,
      cropType: r.cropType as CropType,
      polygon: r.polygonJson as unknown as Polygon,
      areaHectares: r.areaHectares,
      areaFeddans: r.areaFeddans,
      centroid: [r.centroidLng, r.centroidLat],
      isPreset: r.isPreset,
      ownerId: r.ownerId,
      demoSortOrder: r.demoSortOrder,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    },
    scope
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Fields CRUD — Multi-Tenant Scoped + Superadmin Demo Field Management
// ─────────────────────────────────────────────────────────────────────────────
export async function listFields(
  scope: TenantScope = { userId: null }
): Promise<{
  fields: FieldRecord[];
  storage: "postgres_postgis" | "local_fallback";
}> {
  const prisma = getPrisma();
  if (prisma) {
    try {
      const where = scope.userId
        ? { OR: [{ ownerId: scope.userId }, { isPreset: true }] }
        : { isPreset: true };

      const rows = await prisma.field.findMany({
        where,
        orderBy: scope.userId
          ? [{ isPreset: "asc" }, { demoSortOrder: "asc" }, { createdAt: "desc" }]
          : [{ demoSortOrder: "asc" }, { createdAt: "desc" }],
      });

      return {
        fields: rows.map((r) => mapPrismaFieldRow(r, scope)),
        storage: "postgres_postgis",
      };
    } catch (err) {
      if (!isLocalFallbackAllowed()) throw err;
    }
  }

  const store = loadLocalStore();
  const visible = store.fields
    .filter((f) => f.isPreset || (scope.userId && f.ownerId === scope.userId))
    .map((f) => decorateFieldPermissions(f, scope));

  return { fields: visible, storage: "local_fallback" };
}

export async function getFieldById(
  id: string,
  scope: TenantScope = { userId: null }
): Promise<FieldRecord | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;

  const prisma = getPrisma();
  if (prisma) {
    try {
      const row = await prisma.field.findFirst({
        where: { OR: [{ id: trimmed }, { slug: trimmed }] },
      });
      if (!row) return null;

      // Strict tenant visibility check: public demo preset OR owned by caller
      const canAccess =
        row.isPreset || Boolean(scope.userId && row.ownerId === scope.userId);
      if (!canAccess) return null;

      return mapPrismaFieldRow(row, scope);
    } catch (err) {
      if (!isLocalFallbackAllowed()) throw err;
    }
  }

  const store = loadLocalStore();
  const found = store.fields.find((f) => f.id === trimmed || f.slug === trimmed);
  if (!found) return null;
  const canAccess =
    found.isPreset || Boolean(scope.userId && found.ownerId === scope.userId);
  return canAccess ? decorateFieldPermissions(found, scope) : null;
}

/**
 * Internal-only lookup for authenticated hardware gateway IoT ingestion.
 * Never call this from user-facing read/write handlers.
 */
async function getFieldByIdUnscoped(id: string): Promise<FieldRecord | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;

  const prisma = getPrisma();
  if (prisma) {
    try {
      const row = await prisma.field.findFirst({
        where: { OR: [{ id: trimmed }, { slug: trimmed }] },
      });
      if (!row) return null;
      return mapPrismaFieldRow(row, { userId: null });
    } catch (err) {
      if (!isLocalFallbackAllowed()) throw err;
    }
  }

  const store = loadLocalStore();
  return store.fields.find((f) => f.id === trimmed || f.slug === trimmed) ?? null;
}

export async function countUserPrivateFields(userId: string): Promise<number> {
  const prisma = getPrisma();
  if (prisma) {
    try {
      return await prisma.field.count({
        where: { ownerId: userId, isPreset: false },
      });
    } catch (err) {
      if (!isLocalFallbackAllowed()) throw err;
    }
  }

  const store = loadLocalStore();
  return store.fields.filter((f) => !f.isPreset && f.ownerId === userId).length;
}

export async function countUserDailyLiveScans(userId: string): Promise<number> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const prisma = getPrisma();
  if (prisma) {
    try {
      return await prisma.satelliteSnapshot.count({
        where: {
          source: "gee_live",
          createdAt: { gte: since },
          field: { ownerId: userId },
        },
      });
    } catch (err) {
      if (!isLocalFallbackAllowed()) throw err;
    }
  }
  return 0;
}

export async function countUserDailyChatMessages(userId: string): Promise<number> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const prisma = getPrisma();
  if (prisma) {
    try {
      return await prisma.chatMessage.count({
        where: {
          ownerId: userId,
          role: "user",
          createdAt: { gte: since },
        },
      });
    } catch (err) {
      if (!isLocalFallbackAllowed()) throw err;
    }
  }

  const store = loadLocalStore();
  return store.chatMessages.filter(
    (m) =>
      m.ownerId === userId &&
      m.role === "user" &&
      new Date(m.createdAt).getTime() >= since.getTime()
  ).length;
}

async function syncPostgisGeom(fieldId: string, polygon: Polygon): Promise<void> {
  const prisma = getPrisma();
  if (!prisma) return;
  try {
    const geoJsonStr = JSON.stringify(polygon);
    await prisma.$executeRaw`
      UPDATE "Field"
      SET "geom" = ST_SetSRID(ST_GeomFromGeoJSON(${geoJsonStr}), 4326)
      WHERE "id" = ${fieldId}
    `;
  } catch {
    // Non-fatal if PostGIS extension not installed on target DB
  }
}

export async function createField(
  req: CreateFieldRequest,
  scope: TenantScope
): Promise<FieldRecord> {
  if (!scope.userId) {
    throw new Error("Authentication required to create a field.");
  }

  const metrics = calculatePolygonMetrics(req.polygon);
  const slug = slugify(req.nameEn);
  const region =
    req.region?.trim() || inferRegionLabel(metrics.centroid[0], metrics.centroid[1]);
  const nameAr = req.nameAr?.trim() || req.nameEn.trim();
  const now = new Date().toISOString();

  // Only Superadmin can publish a public demo preset; regular users always own private fields
  const publishAsDemo = Boolean(req.isPreset && scope.isSuperAdmin);
  const ownerId = publishAsDemo ? null : scope.userId;
  const demoSortOrder =
    publishAsDemo && typeof req.demoSortOrder === "number"
      ? Math.max(0, Math.min(999, Math.floor(req.demoSortOrder)))
      : 0;

  const prisma = getPrisma();
  if (prisma) {
    try {
      const created = await prisma.field.create({
        data: {
          slug,
          nameEn: req.nameEn.trim(),
          nameAr,
          region,
          soilType: req.soilType,
          cropType: req.cropType,
          polygonJson: req.polygon as object,
          areaHectares: metrics.areaHectares,
          areaFeddans: metrics.areaFeddans,
          centroidLat: metrics.centroid[1],
          centroidLng: metrics.centroid[0],
          isPreset: publishAsDemo,
          ownerId,
          demoSortOrder,
        },
      });
      await syncPostgisGeom(created.id, req.polygon);
      return mapPrismaFieldRow(created, scope);
    } catch (err) {
      if (!isLocalFallbackAllowed()) throw err;
    }
  }

  const store = loadLocalStore();
  const record = decorateFieldPermissions(
    {
      id: slug,
      slug,
      nameEn: req.nameEn.trim(),
      nameAr,
      region,
      soilType: req.soilType,
      cropType: req.cropType,
      polygon: req.polygon,
      areaHectares: metrics.areaHectares,
      areaFeddans: metrics.areaFeddans,
      centroid: metrics.centroid,
      isPreset: publishAsDemo,
      ownerId,
      demoSortOrder,
      createdAt: now,
      updatedAt: now,
    },
    scope
  );
  store.fields = [record, ...store.fields];
  persistLocalStore(store);
  return record;
}

export async function updateField(
  id: string,
  patch: UpdateFieldRequest,
  scope: TenantScope
): Promise<
  | { status: "ok"; field: FieldRecord }
  | { status: "not_found" }
  | { status: "forbidden"; reason: string }
> {
  if (!scope.userId) {
    return { status: "forbidden", reason: "Authentication required." };
  }

  const prisma = getPrisma();
  if (prisma) {
    try {
      const existing = await prisma.field.findFirst({
        where: { OR: [{ id }, { slug: id }] },
      });
      if (!existing) return { status: "not_found" };

      if (existing.isPreset && !scope.isSuperAdmin) {
        return {
          status: "forbidden",
          reason: "Only Superadmin can edit Public Demo Fields.",
        };
      }
      if (!existing.isPreset && existing.ownerId !== scope.userId) {
        // Return not_found rather than forbidden to prevent cross-tenant ID enumeration
        return { status: "not_found" };
      }
      if (
        (typeof patch.isPreset === "boolean" || typeof patch.demoSortOrder === "number") &&
        !scope.isSuperAdmin
      ) {
        return {
          status: "forbidden",
          reason: "Only Superadmin can publish or reorder Public Demo Fields.",
        };
      }

      const data: Record<string, unknown> = {};
      if (typeof patch.nameEn === "string" && patch.nameEn.trim().length >= 2) {
        data.nameEn = patch.nameEn.trim();
      }
      if (typeof patch.nameAr === "string" && patch.nameAr.trim().length >= 1) {
        data.nameAr = patch.nameAr.trim();
      }
      if (typeof patch.region === "string" && patch.region.trim().length >= 2) {
        data.region = patch.region.trim();
      }
      if (
        patch.soilType === "toshka_sand" ||
        patch.soilType === "qena_loam" ||
        patch.soilType === "delta_clay"
      ) {
        data.soilType = patch.soilType;
      }
      if (
        patch.cropType === "Wheat" ||
        patch.cropType === "Corn" ||
        patch.cropType === "Rice" ||
        patch.cropType === "Sugarcane" ||
        patch.cropType === "Unclassified"
      ) {
        data.cropType = patch.cropType;
      }

      if (patch.polygon && patch.polygon.type === "Polygon") {
        const metrics = calculatePolygonMetrics(patch.polygon);
        data.polygonJson = patch.polygon as object;
        data.areaHectares = metrics.areaHectares;
        data.areaFeddans = metrics.areaFeddans;
        data.centroidLat = metrics.centroid[1];
        data.centroidLng = metrics.centroid[0];
      }

      if (scope.isSuperAdmin && typeof patch.isPreset === "boolean") {
        data.isPreset = patch.isPreset;
        data.ownerId = patch.isPreset ? null : scope.userId;
      }
      if (scope.isSuperAdmin && typeof patch.demoSortOrder === "number") {
        data.demoSortOrder = Math.max(0, Math.min(999, Math.floor(patch.demoSortOrder)));
      }

      const updated = await prisma.field.update({
        where: { id: existing.id },
        data,
      });

      if (patch.polygon && patch.polygon.type === "Polygon") {
        await syncPostgisGeom(updated.id, patch.polygon);
      }

      return { status: "ok", field: mapPrismaFieldRow(updated, scope) };
    } catch (err) {
      if (!isLocalFallbackAllowed()) throw err;
    }
  }

  const store = loadLocalStore();
  const idx = store.fields.findIndex((f) => f.id === id || f.slug === id);
  if (idx === -1) return { status: "not_found" };
  const existing = store.fields[idx];
  if (existing.isPreset && !scope.isSuperAdmin) {
    return { status: "forbidden", reason: "Only Superadmin can edit Public Demo Fields." };
  }
  if (!existing.isPreset && existing.ownerId !== scope.userId) {
    return { status: "not_found" };
  }

  const nextPolygon =
    patch.polygon && patch.polygon.type === "Polygon" ? patch.polygon : existing.polygon;
  const metrics =
    patch.polygon && patch.polygon.type === "Polygon"
      ? calculatePolygonMetrics(patch.polygon)
      : null;

  const nextIsPreset =
    scope.isSuperAdmin && typeof patch.isPreset === "boolean"
      ? patch.isPreset
      : existing.isPreset;

  const updated: FieldRecord = {
    ...existing,
    nameEn: patch.nameEn?.trim() || existing.nameEn,
    nameAr: patch.nameAr?.trim() || existing.nameAr,
    region: patch.region?.trim() || existing.region,
    soilType: patch.soilType ?? existing.soilType,
    cropType: patch.cropType ?? existing.cropType,
    polygon: nextPolygon,
    areaHectares: metrics ? metrics.areaHectares : existing.areaHectares,
    areaFeddans: metrics ? metrics.areaFeddans : existing.areaFeddans,
    centroid: metrics ? metrics.centroid : existing.centroid,
    isPreset: nextIsPreset,
    ownerId: nextIsPreset ? null : existing.ownerId ?? scope.userId,
    demoSortOrder:
      scope.isSuperAdmin && typeof patch.demoSortOrder === "number"
        ? patch.demoSortOrder
        : existing.demoSortOrder,
    updatedAt: new Date().toISOString(),
  };

  store.fields[idx] = updated;
  persistLocalStore(store);
  return { status: "ok", field: decorateFieldPermissions(updated, scope) };
}

export async function deleteField(
  id: string,
  scope: TenantScope
): Promise<"deleted" | "not_found" | "forbidden"> {
  if (!scope.userId) return "forbidden";

  const prisma = getPrisma();
  if (prisma) {
    try {
      const existing = await prisma.field.findFirst({
        where: { OR: [{ id }, { slug: id }] },
        select: { id: true, isPreset: true, ownerId: true },
      });
      if (!existing) return "not_found";

      if (existing.isPreset) {
        if (!scope.isSuperAdmin) return "forbidden";
        await prisma.field.delete({ where: { id: existing.id } });
        return "deleted";
      }

      if (existing.ownerId !== scope.userId) {
        return "not_found";
      }

      const result = await prisma.field.deleteMany({
        where: { id: existing.id, ownerId: scope.userId, isPreset: false },
      });
      return result.count > 0 ? "deleted" : "not_found";
    } catch (err) {
      if (!isLocalFallbackAllowed()) throw err;
    }
  }

  const store = loadLocalStore();
  const target = store.fields.find((f) => f.id === id || f.slug === id);
  if (!target) return "not_found";
  if (target.isPreset && !scope.isSuperAdmin) return "forbidden";
  if (!target.isPreset && target.ownerId !== scope.userId) return "not_found";

  store.fields = store.fields.filter((f) => f.id !== target.id);
  delete store.snapshots[target.id];
  persistLocalStore(store);
  return "deleted";
}

// ─────────────────────────────────────────────────────────────────────────────
// Satellite Snapshot Cache (Real GEE responses cached in Neon Postgres)
// ─────────────────────────────────────────────────────────────────────────────
export async function getCachedSnapshot(
  fieldId: string,
  maxAgeMinutes = 90,
  preferredModelSource?: InferenceModelSource
): Promise<FieldTelemetryResponse | null> {
  const cutoff = Date.now() - maxAgeMinutes * 60 * 1000;
  const prisma = getPrisma();
  if (prisma) {
    try {
      const checkRow = (
        row: { createdAt: Date; fullResponseJson: unknown } | null
      ): FieldTelemetryResponse | null => {
        if (!row) return null;
        const parsed = row.fullResponseJson as unknown as FieldTelemetryResponse;
        const computedTs = parsed?.metadata?.computedAt
          ? new Date(parsed.metadata.computedAt).getTime()
          : 0;
        const tileAgeTs =
          Number.isFinite(computedTs) && computedTs > 0
            ? computedTs
            : row.createdAt.getTime();
        if (tileAgeTs >= cutoff) {
          return {
            ...parsed,
            metadata: { ...parsed.metadata, cached: true },
          };
        }
        return null;
      };

      if (preferredModelSource) {
        const preferred = await prisma.satelliteSnapshot.findFirst({
          where: { fieldId, modelSource: preferredModelSource },
          orderBy: { createdAt: "desc" },
        });
        const hit = checkRow(preferred);
        if (hit) return hit;
      }

      const latest = await prisma.satelliteSnapshot.findFirst({
        where: { fieldId },
        orderBy: { createdAt: "desc" },
      });
      const fallbackHit = checkRow(latest);
      if (fallbackHit) return fallbackHit;
    } catch (err) {
      if (!isLocalFallbackAllowed()) throw err;
    }
  }

  if (!isLocalFallbackAllowed()) return null;

  const store = loadLocalStore();
  const snap = store.snapshots[fieldId];
  if (snap && new Date(snap.metadata.computedAt).getTime() >= cutoff) {
    return {
      ...snap,
      metadata: { ...snap.metadata, cached: true },
    };
  }
  return null;
}

/**
 * Returns the most recent cached snapshot regardless of age.
 * Used as a resilient read-only fallback for Public Demo guests if live GEE fails.
 */
export async function getLatestSnapshotAnyAge(
  fieldId: string
): Promise<FieldTelemetryResponse | null> {
  const prisma = getPrisma();
  if (prisma) {
    try {
      const latest = await prisma.satelliteSnapshot.findFirst({
        where: { fieldId, source: "gee_live" },
        orderBy: { createdAt: "desc" },
      });
      if (!latest) return null;
      const parsed = latest.fullResponseJson as unknown as FieldTelemetryResponse;
      return {
        ...parsed,
        metadata: { ...parsed.metadata, cached: true },
      };
    } catch {
      return null;
    }
  }
  if (!isLocalFallbackAllowed()) return null;
  const store = loadLocalStore();
  return store.snapshots[fieldId] ?? null;
}

export async function getLastSnapshotAgeMinutes(
  fieldId: string
): Promise<number | null> {
  const prisma = getPrisma();
  if (prisma) {
    try {
      const latest = await prisma.satelliteSnapshot.findFirst({
        where: { fieldId, source: "gee_live" },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });
      if (!latest) return null;
      return (Date.now() - latest.createdAt.getTime()) / 60000;
    } catch {
      return null;
    }
  }
  return null;
}

export async function saveSnapshot(
  fieldId: string,
  response: FieldTelemetryResponse
): Promise<void> {
  const prisma = getPrisma();
  if (prisma) {
    try {
      await prisma.satelliteSnapshot.upsert({
        where: {
          fieldId_s1PassDate_modelSource: {
            fieldId,
            s1PassDate: response.metadata.s1PassDate,
            modelSource: response.metadata.modelSource,
          },
        },
        update: {
          s2PassDate: response.metadata.s2PassDate,
          orbitNumber: response.metadata.orbitNumber,
          source: response.metadata.source,
          sigma0VvDb: response.radar.sigma0_vv_db,
          sigma0VhDb: response.radar.sigma0_vh_db,
          incidenceDeg: response.radar.incidenceAngleDeg,
          ndvi: response.optical.ndvi,
          ndwi: response.optical.ndwi,
          cloudCoverPct: response.optical.cloudCoverPct,
          vsmM3M3: response.agronomy.vsm_m3m3,
          cropStressIndex: response.agronomy.cropStressIndex,
          irrigationMm: response.agronomy.recommendedIrrigationMm,
          predictedCrop: response.agronomy.predictedCrop,
          tileLayersJson: response.tileLayers as object,
          timeSeriesJson: response.timeSeries as unknown as object,
          fullResponseJson: response as unknown as object,
          createdAt: new Date(),
        },
        create: {
          fieldId,
          s1PassDate: response.metadata.s1PassDate,
          s2PassDate: response.metadata.s2PassDate,
          orbitNumber: response.metadata.orbitNumber,
          source: response.metadata.source,
          modelSource: response.metadata.modelSource,
          sigma0VvDb: response.radar.sigma0_vv_db,
          sigma0VhDb: response.radar.sigma0_vh_db,
          incidenceDeg: response.radar.incidenceAngleDeg,
          ndvi: response.optical.ndvi,
          ndwi: response.optical.ndwi,
          cloudCoverPct: response.optical.cloudCoverPct,
          vsmM3M3: response.agronomy.vsm_m3m3,
          cropStressIndex: response.agronomy.cropStressIndex,
          irrigationMm: response.agronomy.recommendedIrrigationMm,
          predictedCrop: response.agronomy.predictedCrop,
          tileLayersJson: response.tileLayers as object,
          timeSeriesJson: response.timeSeries as unknown as object,
          fullResponseJson: response as unknown as object,
        },
      });
      return;
    } catch (err) {
      if (!isLocalFallbackAllowed()) throw err;
    }
  }

  if (!isLocalFallbackAllowed()) return;
  const store = loadLocalStore();
  store.snapshots[fieldId] = response;
  persistLocalStore(store);
}

// ─────────────────────────────────────────────────────────────────────────────
// In-Situ IoT Ground Truth & Calibration (Tenant-Scoped Reads + Authenticated Gateway Writes)
// ─────────────────────────────────────────────────────────────────────────────
export async function getIotDashboardData(
  soilFilter?: SoilType,
  scope: TenantScope = { userId: null },
  includeDemo = true
): Promise<{
  nodes: IotNodeRecord[];
  readings: IotReadingRecord[];
  calibration: CalibrationSummary;
  storage: "postgres_postgis" | "local_fallback";
}> {
  const prisma = getPrisma();
  if (prisma) {
    try {
      const fieldWhere = scope.userId
        ? includeDemo
          ? { OR: [{ ownerId: scope.userId }, { isPreset: true }] }
          : { ownerId: scope.userId }
        : { isPreset: true };

      const nodeRows = await prisma.iotNode.findMany({
        where: { field: fieldWhere },
        include: { field: true },
        orderBy: { lastSeenAt: "desc" },
      });

      const readingRows = await prisma.iotReading.findMany({
        where: { field: fieldWhere },
        include: { node: true, field: true },
        orderBy: { recordedAt: "desc" },
        take: 100,
      });

      const nodes: IotNodeRecord[] = nodeRows.map((n) => ({
        id: n.id,
        nodeCode: n.nodeCode,
        fieldId: n.fieldId,
        fieldNameEn: n.field.nameEn,
        soilType: n.field.soilType as SoilType,
        name: n.name,
        lat: n.lat,
        lng: n.lng,
        probeType: n.probeType,
        linkProtocol: n.linkProtocol,
        firmwareVersion: n.firmwareVersion,
        batteryPct: n.batteryPct,
        status: n.status as "online" | "sleep" | "offline",
        lastSeenAt: n.lastSeenAt.toISOString(),
      }));

      const readings: IotReadingRecord[] = readingRows.map((r) => ({
        id: r.id,
        nodeId: r.nodeId,
        nodeCode: r.node.nodeCode,
        fieldId: r.fieldId,
        fieldNameEn: r.field.nameEn,
        soilType: r.field.soilType as SoilType,
        recordedAt: r.recordedAt.toISOString(),
        vsmIot: r.vsmIot,
        permittivityReal: r.permittivityReal,
        soilTempC: r.soilTempC,
        ecSalinityDsM: r.ecSalinityDsM,
        batteryPct: r.batteryPct,
        matchedRadarVsm: r.matchedRadarVsm,
        matchedSigma0Vv: r.matchedSigma0Vv,
        matchedNdvi: r.matchedNdvi,
        residualM3M3:
          typeof r.matchedRadarVsm === "number"
            ? Number((r.matchedRadarVsm - r.vsmIot).toFixed(4))
            : null,
      }));

      return {
        nodes,
        readings,
        calibration: solveCalibrationCD(readings, soilFilter),
        storage: "postgres_postgis",
      };
    } catch (err) {
      if (!isLocalFallbackAllowed()) throw err;
    }
  }

  const store = loadLocalStore();
  const visibleFieldIds = new Set(
    store.fields
      .filter((f) => (scope.userId ? (includeDemo ? f.isPreset || f.ownerId === scope.userId : f.ownerId === scope.userId) : f.isPreset))
      .map((f) => f.id)
  );
  const nodes = store.iotNodes.filter((n) => visibleFieldIds.has(n.fieldId));
  const readings = store.iotReadings.filter((r) => visibleFieldIds.has(r.fieldId));
  return {
    nodes,
    readings,
    calibration: solveCalibrationCD(readings, soilFilter),
    storage: "local_fallback",
  };
}

export class IotFieldNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IotFieldNotFoundError";
  }
}

/**
 * Ingests a real hardware telemetry packet from a LoRaWAN / NB-IoT gateway.
 * Strictly requires an existing registered node or valid `fieldId` — never falls back
 * silently to an arbitrary tenant's field.
 */
export async function ingestIotReading(payload: IotIngestPayload): Promise<{
  reading: IotReadingRecord;
  calibration: CalibrationSummary;
}> {
  const prisma = getPrisma();
  let targetFieldId = payload.fieldId?.trim() || "";
  let existingBatteryPct: number | undefined;

  if (prisma) {
    const existingNode = await prisma.iotNode.findUnique({
      where: { nodeCode: payload.nodeCode },
      select: { fieldId: true, batteryPct: true },
    });
    if (existingNode) {
      if (!targetFieldId) targetFieldId = existingNode.fieldId;
      existingBatteryPct = existingNode.batteryPct;
    }
  } else if (isLocalFallbackAllowed()) {
    const store = loadLocalStore();
    const existingNode = store.iotNodes.find((n) => n.nodeCode === payload.nodeCode);
    if (existingNode) {
      if (!targetFieldId) targetFieldId = existingNode.fieldId;
      existingBatteryPct = existingNode.batteryPct;
    }
  }

  if (!targetFieldId) {
    throw new IotFieldNotFoundError(
      "fieldId is required when registering a new IoT nodeCode."
    );
  }

  const field = await getFieldByIdUnscoped(targetFieldId);
  if (!field) {
    throw new IotFieldNotFoundError(
      `Target field '${targetFieldId}' was not found.`
    );
  }

  const soilType = field.soilType;

  // Match strictly against real stored Copernicus Sentinel-1/2 snapshot for this field
  const latestRealSnapshot = await getCachedSnapshot(field.id, 60 * 24 * 30);

  const matchedRadarVsm =
    typeof payload.matchedRadarVsm === "number"
      ? payload.matchedRadarVsm
      : latestRealSnapshot?.agronomy.vsm_m3m3 ?? null;

  const matchedSigma0Vv =
    typeof payload.matchedSigma0Vv === "number"
      ? payload.matchedSigma0Vv
      : latestRealSnapshot?.radar.sigma0_vv_db ?? null;

  const matchedNdvi =
    typeof payload.matchedNdvi === "number"
      ? payload.matchedNdvi
      : latestRealSnapshot?.optical.ndvi ?? null;

  const permittivityReal =
    payload.permittivityReal ??
    Number(
      (
        3.03 +
        9.3 * payload.vsmIot +
        146.0 * payload.vsmIot * payload.vsmIot -
        76.7 * Math.pow(payload.vsmIot, 3)
      ).toFixed(1)
    );

  const recordedAt = payload.recordedAt || new Date().toISOString();
  const batteryPct = payload.batteryPct ?? existingBatteryPct ?? 100;

  if (prisma) {
    try {
      const node = await prisma.iotNode.upsert({
        where: { nodeCode: payload.nodeCode },
        update: {
          batteryPct,
          status: "online",
          lastSeenAt: new Date(recordedAt),
        },
        create: {
          nodeCode: payload.nodeCode,
          fieldId: field.id,
          name: `Node ${payload.nodeCode}`,
          lat: field.centroid[1],
          lng: field.centroid[0],
          batteryPct,
          status: "online",
          lastSeenAt: new Date(recordedAt),
        },
      });

      const created = await prisma.iotReading.create({
        data: {
          nodeId: node.id,
          fieldId: field.id,
          recordedAt: new Date(recordedAt),
          vsmIot: payload.vsmIot,
          permittivityReal,
          soilTempC: payload.soilTempC,
          ecSalinityDsM: payload.ecSalinityDsM,
          batteryPct,
          matchedRadarVsm,
          matchedSigma0Vv,
          matchedNdvi,
          rawPayload: payload as unknown as object,
        },
      });

      const reading: IotReadingRecord = {
        id: created.id,
        nodeId: node.id,
        nodeCode: node.nodeCode,
        fieldId: field.id,
        fieldNameEn: field.nameEn,
        soilType,
        recordedAt,
        vsmIot: payload.vsmIot,
        permittivityReal,
        soilTempC: payload.soilTempC,
        ecSalinityDsM: payload.ecSalinityDsM,
        batteryPct,
        matchedRadarVsm,
        matchedSigma0Vv,
        matchedNdvi,
        residualM3M3:
          typeof matchedRadarVsm === "number"
            ? Number((matchedRadarVsm - payload.vsmIot).toFixed(4))
            : null,
      };

      const refreshed = await getIotDashboardData(undefined, {
        userId: field.ownerId ?? null,
      });
      return { reading, calibration: refreshed.calibration };
    } catch (err) {
      if (!isLocalFallbackAllowed()) throw err;
    }
  }

  const store = loadLocalStore();
  let node = store.iotNodes.find((n) => n.nodeCode === payload.nodeCode);
  if (!node) {
    node = {
      id: `node-${Date.now().toString(36)}`,
      nodeCode: payload.nodeCode,
      fieldId: field.id,
      fieldNameEn: field.nameEn,
      soilType,
      name: `Field Probe ${payload.nodeCode}`,
      lat: field.centroid[1],
      lng: field.centroid[0],
      probeType: "FDR 70MHz 3-Tine Stainless",
      linkProtocol: "LoRaWAN 868.1 MHz",
      firmwareVersion: "v1.4.2-ece",
      batteryPct,
      status: "online",
      lastSeenAt: recordedAt,
    };
    store.iotNodes = [node, ...store.iotNodes];
  } else {
    node.batteryPct = batteryPct;
    node.status = "online";
    node.lastSeenAt = recordedAt;
  }

  const reading: IotReadingRecord = {
    id: `rd-${Date.now().toString(36)}`,
    nodeId: node.id,
    nodeCode: node.nodeCode,
    fieldId: field.id,
    fieldNameEn: field.nameEn,
    soilType,
    recordedAt,
    vsmIot: payload.vsmIot,
    permittivityReal,
    soilTempC: payload.soilTempC,
    ecSalinityDsM: payload.ecSalinityDsM,
    batteryPct,
    matchedRadarVsm,
    matchedSigma0Vv,
    matchedNdvi,
    residualM3M3:
      typeof matchedRadarVsm === "number"
        ? Number((matchedRadarVsm - payload.vsmIot).toFixed(4))
        : null,
  };

  store.iotReadings = [reading, ...store.iotReadings];
  persistLocalStore(store);

  const calibration = solveCalibrationCD(
    store.iotReadings.filter((r) => r.fieldId === field.id)
  );
  return { reading, calibration };
}

// ─────────────────────────────────────────────────────────────────────────────
// Field IoT Lookup & ARDY AI Chat Persistence (Strict Owner Isolation)
// ─────────────────────────────────────────────────────────────────────────────
export async function getFieldIotReadings(
  fieldId: string,
  limit = 5,
  scope: TenantScope = { userId: null }
): Promise<IotReadingRecord[]> {
  const authorizedField = await getFieldById(fieldId, scope);
  if (!authorizedField) return [];

  const safeLimit = Math.max(1, Math.min(limit, 20));
  const prisma = getPrisma();
  if (prisma) {
    try {
      const rows = await prisma.iotReading.findMany({
        where: { fieldId: authorizedField.id },
        orderBy: { recordedAt: "desc" },
        take: safeLimit,
        select: {
          id: true,
          nodeId: true,
          fieldId: true,
          recordedAt: true,
          vsmIot: true,
          permittivityReal: true,
          soilTempC: true,
          ecSalinityDsM: true,
          batteryPct: true,
          matchedRadarVsm: true,
          matchedSigma0Vv: true,
          matchedNdvi: true,
          node: { select: { nodeCode: true } },
          field: { select: { nameEn: true, soilType: true } },
        },
      });
      return rows.map((r) => ({
        id: r.id,
        nodeId: r.nodeId,
        nodeCode: r.node.nodeCode,
        fieldId: r.fieldId,
        fieldNameEn: r.field.nameEn,
        soilType: r.field.soilType as SoilType,
        recordedAt: r.recordedAt.toISOString(),
        vsmIot: r.vsmIot,
        permittivityReal: r.permittivityReal,
        soilTempC: r.soilTempC,
        ecSalinityDsM: r.ecSalinityDsM,
        batteryPct: r.batteryPct,
        matchedRadarVsm: r.matchedRadarVsm,
        matchedSigma0Vv: r.matchedSigma0Vv,
        matchedNdvi: r.matchedNdvi,
        residualM3M3:
          typeof r.matchedRadarVsm === "number"
            ? Number((r.matchedRadarVsm - r.vsmIot).toFixed(4))
            : null,
      }));
    } catch (err) {
      if (!isLocalFallbackAllowed()) throw err;
    }
  }

  const store = loadLocalStore();
  return store.iotReadings
    .filter((r) => r.fieldId === authorizedField.id)
    .slice(0, safeLimit);
}

export async function getChatMessages(
  conversationId: string,
  ownerId: string,
  limit = 20
): Promise<{ messages: ChatMessageRecord[]; storage: "neon_postgres" | "local_fallback" }> {
  const conv = conversationId.trim();
  const safeLimit = Math.max(1, Math.min(limit, 50));
  const prisma = getPrisma();

  if (prisma) {
    try {
      const rows = await prisma.chatMessage.findMany({
        where: { ownerId, conversationId: conv },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: safeLimit,
        select: {
          id: true,
          conversationId: true,
          fieldId: true,
          role: true,
          content: true,
          model: true,
          createdAt: true,
        },
      });

      return {
        storage: "neon_postgres",
        messages: rows.reverse().map((r) => ({
          id: r.id,
          conversationId: r.conversationId,
          fieldId: r.fieldId,
          role: (r.role === "assistant" ? "assistant" : "user") as ChatRole,
          content: r.content,
          model: r.model,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    } catch (err) {
      if (!isLocalFallbackAllowed()) throw err;
    }
  }

  const store = loadLocalStore();
  const filtered = store.chatMessages.filter(
    (m) => m.ownerId === ownerId && m.conversationId === conv
  );
  return {
    storage: "local_fallback",
    messages: filtered.slice(-safeLimit),
  };
}

export async function saveChatExchange(params: {
  ownerId: string;
  conversationId: string;
  fieldId?: string | null;
  userMessage: string;
  assistantMessage: string;
  model: string;
}): Promise<{ storage: "neon_postgres" | "local_fallback"; createdAt: string }> {
  const conv = params.conversationId.trim();
  const userText = params.userMessage.trim();
  const assistantText = params.assistantMessage.trim();
  const prisma = getPrisma();

  if (prisma) {
    try {
      let verifiedFieldId: string | null = null;
      if (params.fieldId) {
        const found = await prisma.field.findFirst({
          where: {
            AND: [
              { OR: [{ id: params.fieldId }, { slug: params.fieldId }] },
              { OR: [{ ownerId: params.ownerId }, { isPreset: true }] },
            ],
          },
          select: { id: true },
        });
        verifiedFieldId = found?.id ?? null;
      }

      const now = new Date();
      const replyTime = new Date(now.getTime() + 1);

      await prisma.$transaction([
        prisma.chatMessage.create({
          data: {
            ownerId: params.ownerId,
            conversationId: conv,
            fieldId: verifiedFieldId,
            role: "user",
            content: userText,
            createdAt: now,
          },
        }),
        prisma.chatMessage.create({
          data: {
            ownerId: params.ownerId,
            conversationId: conv,
            fieldId: verifiedFieldId,
            role: "assistant",
            content: assistantText,
            model: params.model,
            createdAt: replyTime,
          },
        }),
      ]);

      return { storage: "neon_postgres", createdAt: replyTime.toISOString() };
    } catch (err) {
      if (!isLocalFallbackAllowed()) throw err;
    }
  }

  const store = loadLocalStore();
  const nowIso = new Date().toISOString();
  const replyIso = new Date(Date.now() + 1).toISOString();
  store.chatMessages.push(
    {
      id: `cm-u-${Date.now().toString(36)}`,
      ownerId: params.ownerId,
      conversationId: conv,
      fieldId: params.fieldId ?? null,
      role: "user",
      content: userText,
      createdAt: nowIso,
    },
    {
      id: `cm-a-${(Date.now() + 1).toString(36)}`,
      ownerId: params.ownerId,
      conversationId: conv,
      fieldId: params.fieldId ?? null,
      role: "assistant",
      content: assistantText,
      model: params.model,
      createdAt: replyIso,
    }
  );
  if (store.chatMessages.length > 400) {
    store.chatMessages = store.chatMessages.slice(-400);
  }
  persistLocalStore(store);
  return { storage: "local_fallback", createdAt: replyIso };
}

export async function clearChatMessages(
  conversationId: string,
  ownerId: string
): Promise<{ storage: "neon_postgres" | "local_fallback" }> {
  const conv = conversationId.trim();
  const prisma = getPrisma();

  if (prisma) {
    try {
      await prisma.chatMessage.deleteMany({
        where: { ownerId, conversationId: conv },
      });
      return { storage: "neon_postgres" };
    } catch (err) {
      if (!isLocalFallbackAllowed()) throw err;
    }
  }

  const store = loadLocalStore();
  store.chatMessages = store.chatMessages.filter(
    (m) => !(m.ownerId === ownerId && m.conversationId === conv)
  );
  persistLocalStore(store);
  return { storage: "local_fallback" };
}
