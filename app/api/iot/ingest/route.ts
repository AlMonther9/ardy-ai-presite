import { NextRequest, NextResponse, connection } from "next/server";
import type { IotIngestPayload, SoilType } from "@/types/telemetry";
import { getServerSession } from "@/lib/auth/server";
import {
  getIotDashboardData,
  ingestIotReading,
  IotFieldNotFoundError,
} from "@/lib/repository";

export async function GET(req: NextRequest) {
  await connection();
  try {
    const session = await getServerSession();
    const soilParam = req.nextUrl.searchParams.get("soilType") as SoilType | null;
    const validSoil =
      soilParam === "toshka_sand" ||
      soilParam === "qena_loam" ||
      soilParam === "delta_clay"
        ? soilParam
        : undefined;

    const includeDemoParam = req.nextUrl.searchParams.get("includeDemo");
    const includeDemo = includeDemoParam !== "false";

    const { nodes, readings, calibration } = await getIotDashboardData(
      validSoil,
      {
        userId: session.user?.id ?? null,
        isSuperAdmin: session.isSuperAdmin,
      },
      includeDemo
    );

    return NextResponse.json({
      nodes,
      readings,
      calibration,
      isAuthenticated: session.isAuthenticated,
    });
  } catch (err) {
    console.error("[GET /api/iot/ingest] Error:", err);
    return NextResponse.json(
      { error: "Failed to fetch IoT calibration data" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  await connection();
  try {
    // Shared secret check for LoRaWAN / MQTT gateways (Cybersecurity layer)
    const expectedSecret = process.env.IOT_WEBHOOK_SECRET?.trim();
    if (expectedSecret) {
      const provided = req.headers.get("x-ardy-webhook-secret");
      if (provided !== expectedSecret) {
        return NextResponse.json(
          { error: "Unauthorized: invalid X-ARDY-Webhook-Secret header" },
          { status: 401 }
        );
      }
    } else {
      // If webhook secret is unset, require an authenticated session so anonymous traffic cannot inject probe rows
      const session = await getServerSession();
      if (!session.isAuthenticated) {
        return NextResponse.json(
          { error: "Unauthorized: configure IOT_WEBHOOK_SECRET or sign in." },
          { status: 401 }
        );
      }
    }

    const body = (await req.json()) as Partial<IotIngestPayload>;

    if (!body.nodeCode || typeof body.vsmIot !== "number") {
      return NextResponse.json(
        { error: "nodeCode (string) and vsmIot (number in m³/m³) are required." },
        { status: 400 }
      );
    }

    if (body.vsmIot < 0.01 || body.vsmIot > 0.65) {
      return NextResponse.json(
        { error: "vsmIot must be within realistic physical bounds [0.01, 0.65] m³/m³." },
        { status: 400 }
      );
    }

    const result = await ingestIotReading({
      nodeCode: body.nodeCode.trim(),
      fieldId: body.fieldId,
      recordedAt: body.recordedAt,
      vsmIot: body.vsmIot,
      permittivityReal: body.permittivityReal,
      soilTempC: typeof body.soilTempC === "number" ? body.soilTempC : 28.0,
      ecSalinityDsM: typeof body.ecSalinityDsM === "number" ? body.ecSalinityDsM : 1.1,
      batteryPct: body.batteryPct,
      matchedRadarVsm: body.matchedRadarVsm,
      matchedSigma0Vv: body.matchedSigma0Vv,
      matchedNdvi: body.matchedNdvi,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof IotFieldNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    console.error("[POST /api/iot/ingest] Error:", err);
    return NextResponse.json(
      { error: "Failed to ingest IoT telemetry payload" },
      { status: 500 }
    );
  }
}
