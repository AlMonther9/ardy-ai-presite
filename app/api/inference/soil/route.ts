import { NextResponse, connection } from "next/server";
import type { SoilInferenceRequest } from "@/types/telemetry";
import { getServerSession } from "@/lib/auth/server";
import { runSoilInferenceAdapter } from "@/lib/wcm";

/**
 * Pluggable Soil Moisture & Crop Inversion Adapter
 * Protected: requires authenticated user session OR valid internal `X-API-Key`.
 */
export async function POST(req: Request) {
  await connection();
  try {
    const expectedApiKey = process.env.ML_SERVICE_API_KEY?.trim();
    const providedApiKey = req.headers.get("x-api-key")?.trim();
    const hasValidApiKey = Boolean(
      expectedApiKey && providedApiKey && providedApiKey === expectedApiKey
    );

    if (!hasValidApiKey) {
      const session = await getServerSession();
      if (!session.isAuthenticated) {
        return NextResponse.json(
          { error: "Unauthorized: authentication required for direct inference calls." },
          { status: 401 }
        );
      }
    }

    const body = (await req.json()) as Partial<SoilInferenceRequest>;

    if (
      typeof body.sigma0_vv_db !== "number" ||
      typeof body.ndvi !== "number"
    ) {
      return NextResponse.json(
        { error: "sigma0_vv_db (number) and ndvi (number) are required." },
        { status: 400 }
      );
    }

    const result = await runSoilInferenceAdapter({
      fieldId: body.fieldId,
      sigma0_vv_db: body.sigma0_vv_db,
      sigma0_vh_db:
        typeof body.sigma0_vh_db === "number"
          ? body.sigma0_vh_db
          : body.sigma0_vv_db - 6.8,
      incidenceAngleDeg:
        typeof body.incidenceAngleDeg === "number" ? body.incidenceAngleDeg : 38.0,
      ndvi: body.ndvi,
      ndwi: typeof body.ndwi === "number" ? body.ndwi : 0.05,
      ndre: typeof body.ndre === "number" ? body.ndre : null,
      soilTempC: typeof body.soilTempC === "number" ? body.soilTempC : null,
      s1PassDate: typeof body.s1PassDate === "string" ? body.s1PassDate : undefined,
      landCover: body.landCover,
      timeSeries: Array.isArray(body.timeSeries) ? body.timeSeries : undefined,
      soilType: body.soilType ?? "qena_loam",
      cropHint: body.cropHint,
      centroid: body.centroid,
      customCoefficients: body.customCoefficients,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("[POST /api/inference/soil] Error:", err);
    return NextResponse.json(
      { error: "Inference adapter failed" },
      { status: 500 }
    );
  }
}
