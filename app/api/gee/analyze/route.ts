import { NextResponse } from "next/server";
import type { FieldAnalyzeRequest } from "@/types/telemetry";
import { analyzeFieldWithGEE, getGEEConfigInfo } from "@/lib/gee";
import { getCachedSnapshot, getFieldById, saveSnapshot } from "@/lib/repository";

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Partial<FieldAnalyzeRequest>;

    let polygon = body.polygon;
    let soilType = body.soilType;
    let cropType = body.cropType;

    if ((!polygon || polygon.type !== "Polygon") && body.fieldId) {
      const field = await getFieldById(body.fieldId);
      if (field) {
        polygon = field.polygon;
        soilType = soilType ?? field.soilType;
        cropType = cropType ?? field.cropType;
      }
    }

    if (
      !polygon ||
      polygon.type !== "Polygon" ||
      !Array.isArray(polygon.coordinates?.[0]) ||
      polygon.coordinates[0].length < 4
    ) {
      return NextResponse.json(
        { error: "A valid closed GeoJSON Polygon or existing fieldId is required." },
        { status: 400 }
      );
    }

    const geeInfo = getGEEConfigInfo();
    if (!geeInfo.configured) {
      return NextResponse.json(
        {
          error:
            "Google Earth Engine credentials (GEE_SERVICE_ACCOUNT_KEY) are not configured. Real satellite analysis is unavailable.",
        },
        { status: 503 }
      );
    }

    const endDate = body.endDate || new Date().toISOString().slice(0, 10);
    const startDate =
      body.startDate ||
      new Date(new Date(endDate).getTime() - 90 * 86400000).toISOString().slice(0, 10);

    const requestPayload: FieldAnalyzeRequest = {
      fieldId: body.fieldId,
      polygon,
      startDate,
      endDate,
      soilType,
      cropType,
      forceRefresh: body.forceRefresh,
    };

    // Serve real cached GEE snapshot if fresh (3h window; user can click Re-Query to forceRefresh)
    if (body.fieldId && !body.forceRefresh) {
      const cached = await getCachedSnapshot(body.fieldId, 180);
      if (cached && cached.metadata.source === "gee_live") {
        return NextResponse.json(cached);
      }
    }

    const result = await analyzeFieldWithGEE(requestPayload);

    if (body.fieldId) {
      await saveSnapshot(body.fieldId, result);
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error("[POST /api/gee/analyze] Live Earth Engine error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Google Earth Engine query failed: ${err.message}`
            : "Google Earth Engine query failed.",
      },
      { status: 502 }
    );
  }
}
