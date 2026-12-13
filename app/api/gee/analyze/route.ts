import { NextResponse, connection } from "next/server";
import type {
  FieldAnalyzeRequest,
  FieldTelemetryResponse,
  InferenceModelSource,
} from "@/types/telemetry";
import { getServerSession } from "@/lib/auth/server";
import { checkSlidingWindowRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { analyzeFieldWithGEE, getGEEConfigInfo } from "@/lib/gee";
import { calculatePolygonMetrics } from "@/lib/geo";
import { hectaresToFeddans } from "@/lib/egypt-agronomy";
import {
  countUserDailyLiveScans,
  getCachedSnapshot,
  getFieldById,
  getLastSnapshotAgeMinutes,
  getLatestSnapshotAnyAge,
  saveSnapshot,
} from "@/lib/repository";
import { rescoreCachedSnapshot } from "@/lib/wcm";

export const maxDuration = 60;

// In-process single-flight deduplication map so concurrent visitors viewing the same
// preset demo field trigger at most ONE live Google Earth Engine request per cache window.
const globalForSingleFlight = globalThis as unknown as {
  ardyGeeInFlight?: Map<string, Promise<FieldTelemetryResponse>>;
};
const inFlightScans =
  globalForSingleFlight.ardyGeeInFlight ??
  (globalForSingleFlight.ardyGeeInFlight = new Map<
    string,
    Promise<FieldTelemetryResponse>
  >());

export async function POST(req: Request) {
  await connection();
  try {
    const session = await getServerSession();
    const scope = {
      userId: session.user?.id ?? null,
      isSuperAdmin: session.isSuperAdmin,
    };

    // Per-IP sliding-window guard for unauthenticated traffic
    if (!session.isAuthenticated) {
      const ip = getClientIp(req);
      const rl = checkSlidingWindowRateLimit(
        `gee_guest:${ip}`,
        30,
        10 * 60 * 1000
      );
      if (!rl.allowed) {
        return NextResponse.json(
          {
            code: "RATE_LIMITED",
            error: "Too many demo map requests. Please wait a moment or sign in.",
            errorAr: "طلبات كثيرة في الوضع التجريبي. يرجى الانتظار قليلاً أو تسجيل الدخول.",
          },
          {
            status: 429,
            headers: { "Retry-After": String(rl.retryAfterSeconds) },
          }
        );
      }
    }

    const body = (await req.json()) as Partial<FieldAnalyzeRequest>;

    let polygon = body.polygon;
    let soilType = body.soilType;
    let cropType = body.cropType;
    let resolvedFieldId: string | undefined;
    let isDemoField = false;

    if (body.fieldId && typeof body.fieldId === "string" && body.fieldId.trim()) {
      const field = await getFieldById(body.fieldId.trim(), scope);
      if (!field) {
        return NextResponse.json(
          {
            error: "Field not found.",
            errorAr: "الحقل غير موجود أو غير مصرح بالوصول إليه.",
          },
          { status: 404 }
        );
      }
      resolvedFieldId = field.id;
      isDemoField = field.isPreset;
      polygon = field.polygon;
      soilType = soilType ?? field.soilType;
      cropType = cropType ?? field.cropType;
    } else {
      // Ad-hoc polygon analysis without an authorized saved/demo fieldId requires sign-in
      if (!session.isAuthenticated || !session.user) {
        return NextResponse.json(
          {
            code: "AUTH_REQUIRED",
            error: "Sign in to analyze custom field polygons. Guests can inspect all pre-loaded Demo Pilot Fields.",
            errorAr: "سجّل الدخول لتحليل حقول مخصصة. يمكن للزوار استكشاف جميع الحقول التجريبية الجاهزة.",
          },
          { status: 401 }
        );
      }
    }

    if (
      !polygon ||
      polygon.type !== "Polygon" ||
      !Array.isArray(polygon.coordinates?.[0]) ||
      polygon.coordinates[0].length < 4 ||
      polygon.coordinates[0].length > 500
    ) {
      return NextResponse.json(
        { error: "A valid closed GeoJSON Polygon or existing fieldId is required." },
        { status: 400 }
      );
    }

    // Enforce polygon area cap on custom/non-demo scans
    if (!isDemoField && session.isAuthenticated) {
      const metrics = calculatePolygonMetrics(polygon);
      if (metrics.areaHectares > session.entitlements.maxAreaHectares) {
        const limitFed = Math.round(hectaresToFeddans(session.entitlements.maxAreaHectares));
        return NextResponse.json(
          {
            code: "QUOTA_MAX_AREA",
            error: `Polygon area (${metrics.areaFeddans.toLocaleString()} feddans) exceeds your plan limit (${limitFed.toLocaleString()} feddans).`,
            errorAr: `مساحة الحقل (${metrics.areaFeddans.toLocaleString()} فدان) تتجاوز الحد المسموح (${limitFed.toLocaleString()} فدان).`,
          },
          { status: 403 }
        );
      }
    }

    const forceRefresh = Boolean(body.forceRefresh);
    if (forceRefresh) {
      if (!session.isAuthenticated) {
        return NextResponse.json(
          {
            code: "AUTH_REQUIRED",
            error: "Sign in to trigger live satellite force-refreshes.",
            errorAr: "سجّل الدخول لتحديث المسح الفضائي المباشر يدوياً.",
          },
          { status: 403 }
        );
      }

      if (
        resolvedFieldId &&
        !session.isSuperAdmin &&
        session.entitlements.forceRefreshCooldownMinutes > 0
      ) {
        const ageMin = await getLastSnapshotAgeMinutes(resolvedFieldId);
        if (
          ageMin !== null &&
          ageMin < session.entitlements.forceRefreshCooldownMinutes
        ) {
          const waitMin = Math.max(
            1,
            Math.ceil(session.entitlements.forceRefreshCooldownMinutes - ageMin)
          );
          return NextResponse.json(
            {
              code: "REFRESH_COOLDOWN",
              error: `Satellite snapshot was refreshed recently. Please wait ~${waitMin} min before forcing another live GEE scan.`,
              errorAr: `تم تحديث المسح الفضائي مؤخراً. يرجى الانتظار حوالي ${waitMin} دقيقة قبل التحديث اليدوي التالي.`,
            },
            { status: 429 }
          );
        }
      }
    }

    const geeInfo = getGEEConfigInfo();
    if (!geeInfo.configured) {
      if (resolvedFieldId) {
        const stale = await getLatestSnapshotAnyAge(resolvedFieldId);
        if (stale) return NextResponse.json(stale);
      }
      return NextResponse.json(
        { error: "Live satellite telemetry service is currently unavailable." },
        { status: 503 }
      );
    }

    const endDate = body.endDate || new Date().toISOString().slice(0, 10);
    const startDate =
      body.startDate ||
      new Date(new Date(endDate).getTime() - 90 * 86400000).toISOString().slice(0, 10);

    const requestPayload: FieldAnalyzeRequest = {
      fieldId: resolvedFieldId,
      polygon,
      startDate,
      endDate,
      soilType,
      cropType,
      forceRefresh,
    };

    const desiredModelSource: InferenceModelSource =
      process.env.MODEL_MODE === "ml_service" ? "ml_service" : "analytical_wcm";

    // 1. Fresh 90-minute cache check (shared across all visitors for demo fields, with Option B fast re-score)
    if (resolvedFieldId && !forceRefresh) {
      const cached = await getCachedSnapshot(resolvedFieldId, 90, desiredModelSource);
      if (cached && cached.metadata.source === "gee_live") {
        if (cached.metadata.modelSource === desiredModelSource) {
          return NextResponse.json(cached);
        }
        const rescored = await rescoreCachedSnapshot(cached, cropType);
        if (rescored.metadata.modelSource === desiredModelSource) {
          await saveSnapshot(resolvedFieldId, rescored);
        }
        return NextResponse.json(rescored);
      }
    }

    // 2. Daily live-scan cap for authenticated non-superadmin users (on private fields)
    if (
      session.isAuthenticated &&
      session.user &&
      !session.isSuperAdmin &&
      !isDemoField
    ) {
      const todayScans = await countUserDailyLiveScans(session.user.id);
      if (todayScans >= session.entitlements.dailyLiveScans) {
        return NextResponse.json(
          {
            code: "QUOTA_DAILY_SCANS",
            error: `Daily live satellite scan limit reached (${session.entitlements.dailyLiveScans}/day). Cached results remain available.`,
            errorAr: `تم بلوغ الحد اليومي لمسح الأقمار الصناعية المباشر (${session.entitlements.dailyLiveScans}/يوم). تبقى البيانات المخزنة متاحة.`,
          },
          { status: 429 }
        );
      }
    }

    // 3. Execute live GEE scan with single-flight deduplication for saved/demo fields
    const singleFlightKey = resolvedFieldId
      ? `${resolvedFieldId}:${desiredModelSource}`
      : null;

    const runScan = async (): Promise<FieldTelemetryResponse> => {
      const result = await analyzeFieldWithGEE(requestPayload);
      if (resolvedFieldId) {
        await saveSnapshot(resolvedFieldId, result);
      }
      return result;
    };

    let result: FieldTelemetryResponse;
    try {
      if (singleFlightKey && !forceRefresh) {
        let pending = inFlightScans.get(singleFlightKey);
        if (!pending) {
          pending = runScan().finally(() => {
            inFlightScans.delete(singleFlightKey);
          });
          inFlightScans.set(singleFlightKey, pending);
        }
        result = await pending;
      } else {
        result = await runScan();
      }
    } catch (geeErr) {
      // Graceful stale-snapshot fallback for Public Demo fields so guests still see real data during GEE hiccups
      if (isDemoField && resolvedFieldId) {
        const stale = await getLatestSnapshotAnyAge(resolvedFieldId);
        if (stale) {
          return NextResponse.json(stale);
        }
      }
      throw geeErr;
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
