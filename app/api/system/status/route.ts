import { NextResponse, connection } from "next/server";
import { checkDatabaseConnection, isDatabaseConfigured } from "@/lib/db";
import { getGEEConfigInfo } from "@/lib/gee";

export async function GET() {
  await connection();

  const geeInfo = getGEEConfigInfo();
  const dbConfigured = isDatabaseConfigured();
  const dbCheck = dbConfigured
    ? await checkDatabaseConnection()
    : { connected: false };
  const inferenceMode =
    process.env.MODEL_MODE === "ml_service" ? "ml_service" : "analytical_wcm";

  // Minimal health response — never expose DB vendors, branch names, GCP accounts, or auth flags
  return NextResponse.json({
    status: geeInfo.configured && dbCheck.connected ? "operational" : "degraded",
    satelliteFeed: geeInfo.configured ? "live" : "offline",
    modelMode: inferenceMode,
  });
}
