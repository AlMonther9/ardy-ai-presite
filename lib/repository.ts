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
} from "@/types/telemetry";
import { getPrisma } from "./db";
import { calculatePolygonMetrics, inferRegionLabel, PRESET_FIELDS } from "./geo";
import { solveCalibrationCD } from "./wcm";

interface LocalStoreSchema {
  fields: FieldRecord[];
  snapshots: Record<string, FieldTelemetryResponse>;
  iotNodes: IotNodeRecord[];
  iotReadings: IotReadingRecord[];
  chatMessages: ChatMessageRecord[];
}

const LOCAL_STORE_PATH = path.join(os.tmpdir(), "ardy-local-store.json");

let memoryStore: LocalStoreSchema | null = null;

function getInitialStore(): LocalStoreSchema {
  return {
    fields: [...PRESET_FIELDS],
    snapshots: {},
    iotNodes: [],
    iotReadings: [],
    chatMessages: [],
  };
}

function loadLocalStore(): LocalStoreSchema {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(LOCAL_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_STORE_PATH, "utf8")) as Partial<LocalStoreSchema>;
      memoryStore = {
        fields: parsed.fields && parsed.fields.length > 0 ? parsed.fields : [...PRESET_FIELDS],
        snapshots: parsed.snapshots ?? {},
        iotNodes: parsed.iotNodes ?? [],
        iotReadings: parsed.iotReadings ?? [],
        chatMessages: parsed.chatMessages ?? [],
      };
      return memoryStore;
    }
  } catch {
    // Clean fallback
  }
  memoryStore = getInitialStore();
  return memoryStore;
}

function persistLocalStore(store: LocalStoreSchema): void {
  memoryStore = store;
  try {
    const dir = path.dirname(LOCAL_STORE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(store, null, 2), "utf8");
  } catch {
    // Ignore on read-only serverless environments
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

// ─────────────────────────────────────────────────────────────────────────────
// Fields CRUD (Neon Lakebase Postgres + PostGIS via Prisma)
// ─────────────────────────────────────────────────────────────────────────────
export async function listFields(): Promise<{
  fields: FieldRecord[];
  storage: "postgres_postgis" | "local_fallback";
}> {
  const prisma = getPrisma();
  if (prisma) {
    try {
      const rows = await prisma.field.findMany({
        orderBy: [{ isPreset: "desc" }, { createdAt: "desc" }],
      });

      if (rows.length === 0) {
        for (const preset of PRESET_FIELDS) {
          await prisma.field.upsert({
            where: { slug: preset.slug },
            update: {},
            create: {
              id: preset.id,
              slug: preset.slug,
              nameEn: preset.nameEn,
              nameAr: preset.nameAr,
              region: preset.region,
              soilType: preset.soilType,
              cropType: preset.cropType,
              polygonJson: preset.polygon as object,
              areaHectares: preset.areaHectares,
              areaFeddans: preset.areaFeddans,
              centroidLat: preset.centroid[1],
              centroidLng: preset.centroid[0],
              isPreset: true,
            },
          });
          await syncPostgisGeom(preset.id, preset.polygon);
        }
        return { fields: [...PRESET_FIELDS], storage: "postgres_postgis" };
      }

      const mapped: FieldRecord[] = rows.map((r) => ({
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
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      }));
      return { fields: mapped, storage: "postgres_postgis" };
    } catch {
      // Fall back cleanly if DB unreachable
    }
  }

  const store = loadLocalStore();
  return { fields: store.fields, storage: "local_fallback" };
}

export async function getFieldById(id: string): Promise<FieldRecord | null> {
  const { fields } = await listFields();
  return fields.find((f) => f.id === id || f.slug === id) ?? null;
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

export async function createField(req: CreateFieldRequest): Promise<FieldRecord> {
  const metrics = calculatePolygonMetrics(req.polygon);
  const slug = slugify(req.nameEn);
  const region = req.region?.trim() || inferRegionLabel(metrics.centroid[0], metrics.centroid[1]);
  const nameAr = req.nameAr?.trim() || req.nameEn.trim();
  const now = new Date().toISOString();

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
          isPreset: false,
        },
      });
      await syncPostgisGeom(created.id, req.polygon);
      return {
        id: created.id,
        slug: created.slug,
        nameEn: created.nameEn,
        nameAr: created.nameAr,
        region: created.region,
        soilType: created.soilType as SoilType,
        cropType: created.cropType as CropType,
        polygon: req.polygon,
        areaHectares: created.areaHectares,
        areaFeddans: created.areaFeddans,
        centroid: [created.centroidLng, created.centroidLat],
        isPreset: false,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      };
    } catch {
      // Fall back to local store
    }
  }

  const store = loadLocalStore();
  const record: FieldRecord = {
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
    isPreset: false,
    createdAt: now,
    updatedAt: now,
  };
  store.fields = [record, ...store.fields];
  persistLocalStore(store);
  return record;
}

export async function deleteField(id: string): Promise<boolean> {
  const prisma = getPrisma();
  if (prisma) {
    try {
      const existing = await prisma.field.findUnique({ where: { id } });
      if (!existing || existing.isPreset) return false;
      await prisma.field.delete({ where: { id } });
      return true;
    } catch {
      // Fall back to local store
    }
  }

  const store = loadLocalStore();
  const target = store.fields.find((f) => f.id === id);
  if (!target || target.isPreset) return false;
  store.fields = store.fields.filter((f) => f.id !== id);
  delete store.snapshots[id];
  persistLocalStore(store);
  return true;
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
        // Anchor freshness to true GEE tile creation time (computedAt) when valid so GEE tile tokens stay fresh
        const tileAgeTs = Number.isFinite(computedTs) && computedTs > 0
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
    } catch {
      // Fall back to local store
    }
  }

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
    } catch {
      // Fall back to local store
    }
  }

  const store = loadLocalStore();
  store.snapshots[fieldId] = response;
  persistLocalStore(store);
}

// ─────────────────────────────────────────────────────────────────────────────
// In-Situ IoT Ground Truth & Calibration (100% Real Ingested Hardware Data Only)
// ─────────────────────────────────────────────────────────────────────────────
export async function getIotDashboardData(soilFilter?: SoilType): Promise<{
  nodes: IotNodeRecord[];
  readings: IotReadingRecord[];
  calibration: CalibrationSummary;
  storage: "postgres_postgis" | "local_fallback";
}> {
  const prisma = getPrisma();
  if (prisma) {
    try {
      const nodeRows = await prisma.iotNode.findMany({
        include: { field: true },
        orderBy: { lastSeenAt: "desc" },
      });

      const readingRows = await prisma.iotReading.findMany({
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
    } catch {
      // Fall back transparently
    }
  }

  const store = loadLocalStore();
  return {
    nodes: store.iotNodes,
    readings: store.iotReadings,
    calibration: solveCalibrationCD(store.iotReadings, soilFilter),
    storage: "local_fallback",
  };
}

/**
 * Ingests a real hardware telemetry packet from a LoRaWAN / NB-IoT gateway.
 * Pairs the reading ONLY against a real cached Copernicus SatelliteSnapshot for
 * that field (or leaves matched radar fields null if no pass has been stored yet).
 */
export async function ingestIotReading(payload: IotIngestPayload): Promise<{
  reading: IotReadingRecord;
  calibration: CalibrationSummary;
}> {
  const { nodes, readings } = await getIotDashboardData();
  const { fields } = await listFields();

  const existingNode = nodes.find((n) => n.nodeCode === payload.nodeCode);
  const field =
    fields.find((f) => f.id === (payload.fieldId || existingNode?.fieldId)) ?? fields[0];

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
  const batteryPct = payload.batteryPct ?? existingNode?.batteryPct ?? 100;

  const prisma = getPrisma();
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

      const refreshed = await getIotDashboardData();
      return { reading, calibration: refreshed.calibration };
    } catch {
      // Fall back to local store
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

  const calibration = solveCalibrationCD([reading, ...readings]);
  return { reading, calibration };
}

// ─────────────────────────────────────────────────────────────────────────────
// Field IoT Lookup & ARDY AI Chat Persistence (Neon Postgres via Prisma)
// ─────────────────────────────────────────────────────────────────────────────
export async function getFieldIotReadings(
  fieldId: string,
  limit = 5
): Promise<IotReadingRecord[]> {
  const safeLimit = Math.max(1, Math.min(limit, 20));
  const prisma = getPrisma();
  if (prisma) {
    try {
      const rows = await prisma.iotReading.findMany({
        where: { fieldId },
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
    } catch {
      // Fall back to local store
    }
  }

  const store = loadLocalStore();
  return store.iotReadings.filter((r) => r.fieldId === fieldId).slice(0, safeLimit);
}

export async function getChatMessages(
  conversationId: string,
  limit = 20
): Promise<{ messages: ChatMessageRecord[]; storage: "neon_postgres" | "local_fallback" }> {
  const conv = conversationId.trim();
  const safeLimit = Math.max(1, Math.min(limit, 50));
  const prisma = getPrisma();

  if (prisma) {
    try {
      const rows = await prisma.chatMessage.findMany({
        where: { conversationId: conv },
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
    } catch {
      // Fall back to local store
    }
  }

  const store = loadLocalStore();
  const filtered = store.chatMessages.filter((m) => m.conversationId === conv);
  return {
    storage: "local_fallback",
    messages: filtered.slice(-safeLimit),
  };
}

export async function saveChatExchange(params: {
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
      // Ensure FK fieldId exists before linking (preset slugs or transient IDs safely resolve to null)
      let verifiedFieldId: string | null = null;
      if (params.fieldId) {
        const found = await prisma.field.findFirst({
          where: { OR: [{ id: params.fieldId }, { slug: params.fieldId }] },
          select: { id: true },
        });
        verifiedFieldId = found?.id ?? null;
      }

      const now = new Date();
      const replyTime = new Date(now.getTime() + 1);

      await prisma.$transaction([
        prisma.chatMessage.create({
          data: {
            conversationId: conv,
            fieldId: verifiedFieldId,
            role: "user",
            content: userText,
            createdAt: now,
          },
        }),
        prisma.chatMessage.create({
          data: {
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
    } catch {
      // Fall back to local store
    }
  }

  const store = loadLocalStore();
  const nowIso = new Date().toISOString();
  const replyIso = new Date(Date.now() + 1).toISOString();
  store.chatMessages.push(
    {
      id: `cm-u-${Date.now().toString(36)}`,
      conversationId: conv,
      fieldId: params.fieldId ?? null,
      role: "user",
      content: userText,
      createdAt: nowIso,
    },
    {
      id: `cm-a-${(Date.now() + 1).toString(36)}`,
      conversationId: conv,
      fieldId: params.fieldId ?? null,
      role: "assistant",
      content: assistantText,
      model: params.model,
      createdAt: replyIso,
    }
  );
  // Keep local fallback bounded
  if (store.chatMessages.length > 400) {
    store.chatMessages = store.chatMessages.slice(-400);
  }
  persistLocalStore(store);
  return { storage: "local_fallback", createdAt: replyIso };
}

export async function clearChatMessages(
  conversationId: string
): Promise<{ storage: "neon_postgres" | "local_fallback" }> {
  const conv = conversationId.trim();
  const prisma = getPrisma();

  if (prisma) {
    try {
      await prisma.chatMessage.deleteMany({
        where: { conversationId: conv },
      });
      return { storage: "neon_postgres" };
    } catch {
      // Fall back to local store
    }
  }

  const store = loadLocalStore();
  store.chatMessages = store.chatMessages.filter((m) => m.conversationId !== conv);
  persistLocalStore(store);
  return { storage: "local_fallback" };
}
