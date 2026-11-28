import { NextResponse, connection } from "next/server";
import type { SystemStatusResponse } from "@/types/telemetry";
import {
  checkDatabaseConnection,
  isDatabaseConfigured,
  isPooledConnection,
} from "@/lib/db";
import { getGEEConfigInfo } from "@/lib/gee";

export async function GET() {
  await connection();

  const geeInfo = getGEEConfigInfo();
  const dbConfigured = isDatabaseConfigured();
  const dbCheck = dbConfigured
    ? await checkDatabaseConnection()
    : { connected: false, postgisVersion: undefined };
  const inferenceMode =
    process.env.MODEL_MODE === "ml_service" ? "ml_service" : "analytical_wcm";

  const payload: SystemStatusResponse = {
    gee: {
      configured: geeInfo.configured,
      mode: geeInfo.configured ? "gee_live" : "unconfigured",
      serviceAccountEmail: geeInfo.configured
        ? "GCP Service Account (Authenticated)"
        : undefined,
    },
    database: {
      configured: dbConfigured,
      connected: dbCheck.connected,
      mode: dbCheck.connected ? "postgres_postgis" : "local_fallback",
      provider: "Neon Lakebase Postgres + PostGIS (Prisma + pg)",
      branch: process.env.NEON_BRANCH || undefined,
      pooled: isPooledConnection(),
      postgisVersion: dbCheck.postgisVersion,
    },
    inference: {
      mode: inferenceMode,
      mlServiceUrlConfigured: Boolean(process.env.ML_SERVICE_URL?.trim()),
    },
    iot: {
      webhookAuthEnabled: Boolean(process.env.IOT_WEBHOOK_SECRET?.trim()),
    },
  };

  return NextResponse.json(payload);
}
