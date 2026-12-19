import { NextResponse, connection } from "next/server";
import type { CreateFieldRequest } from "@/types/telemetry";
import { getServerSession } from "@/lib/auth/server";
import { calculatePolygonMetrics } from "@/lib/geo";
import { hectaresToFeddans, isValidCropType } from "@/lib/egypt-agronomy";
import {
  countUserPrivateFields,
  createField,
  listFields,
} from "@/lib/repository";

export async function GET() {
  await connection();
  try {
    const session = await getServerSession();
    const { fields } = await listFields({
      userId: session.user?.id ?? null,
      isSuperAdmin: session.isSuperAdmin,
    });

    return NextResponse.json({
      fields,
      isAuthenticated: session.isAuthenticated,
      isSuperAdmin: session.isSuperAdmin,
    });
  } catch (err) {
    const e = err as { name?: string; code?: string; message?: string };
    console.error("[GET /api/fields] Error details:", {
      name: e?.name,
      code: e?.code,
      message: e?.message?.slice(0, 500),
    });
    return NextResponse.json(
      { error: "Failed to load field registry" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  await connection();
  try {
    const session = await getServerSession();
    if (!session.isAuthenticated || !session.user) {
      return NextResponse.json(
        {
          code: "AUTH_REQUIRED",
          error: "Sign in to draw and save your own fields.",
          errorAr: "يرجى تسجيل الدخول لرسم وحفظ حقولك الخاصة.",
        },
        { status: 401 }
      );
    }

    const body = (await req.json()) as Partial<CreateFieldRequest>;

    if (!body.nameEn || typeof body.nameEn !== "string" || body.nameEn.trim().length < 2) {
      return NextResponse.json(
        {
          error: "Field name (nameEn) is required and must be at least 2 characters.",
          errorAr: "اسم الحقل مطلوب ويجب أن لا يقل عن حرفين.",
        },
        { status: 400 }
      );
    }

    if (
      !body.polygon ||
      body.polygon.type !== "Polygon" ||
      !Array.isArray(body.polygon.coordinates) ||
      !Array.isArray(body.polygon.coordinates[0]) ||
      body.polygon.coordinates[0].length < 4 ||
      body.polygon.coordinates[0].length > 500
    ) {
      return NextResponse.json(
        {
          error: "Valid closed GeoJSON Polygon (3–500 vertices) is required.",
          errorAr: "يرجى رسم مضلّع جغرافي مغلق صالح (بين ٣ و ٥٠٠ نقطة).",
        },
        { status: 400 }
      );
    }

    const metrics = calculatePolygonMetrics(body.polygon);
    if (metrics.areaHectares <= 0) {
      return NextResponse.json(
        {
          error: "Field polygon must cover a positive land area.",
          errorAr: "يجب أن يغطي مضلّع الحقل مساحة فعلية موجبة.",
        },
        { status: 400 }
      );
    }

    if (metrics.areaHectares > session.entitlements.maxAreaHectares) {
      const limitFed = Math.round(hectaresToFeddans(session.entitlements.maxAreaHectares));
      return NextResponse.json(
        {
          code: "QUOTA_MAX_AREA",
          error: `Field area (${metrics.areaFeddans.toLocaleString()} feddans) exceeds your plan limit of ${limitFed.toLocaleString()} feddans.`,
          errorAr: `مساحة الحقل (${metrics.areaFeddans.toLocaleString()} فدان) تتجاوز الحد المسموح (${limitFed.toLocaleString()} فدان).`,
        },
        { status: 403 }
      );
    }

    const publishAsDemo = Boolean(body.isPreset && session.isSuperAdmin);
    if (!publishAsDemo && !session.isSuperAdmin) {
      const existingCount = await countUserPrivateFields(session.user.id);
      if (existingCount >= session.entitlements.maxFields) {
        return NextResponse.json(
          {
            code: "QUOTA_MAX_FIELDS",
            error: `You have reached your limit of ${session.entitlements.maxFields} saved fields. Delete an older parcel to add a new one.`,
            errorAr: `لقد وصلت إلى الحد الأقصى لحقولك المحفوظة (${session.entitlements.maxFields} حقول). احذف حقلاً قديماً لإضافة حقل جديد.`,
          },
          { status: 403 }
        );
      }
    }

    const field = await createField(
      {
        nameEn: body.nameEn.trim(),
        nameAr: body.nameAr?.trim(),
        region: body.region?.trim(),
        soilType: body.soilType ?? "qena_loam",
        cropType: isValidCropType(body.cropType) ? body.cropType : "Unclassified",
        polygon: body.polygon,
        isPreset: publishAsDemo,
        demoSortOrder: publishAsDemo ? body.demoSortOrder : undefined,
      },
      {
        userId: session.user.id,
        isSuperAdmin: session.isSuperAdmin,
      }
    );

    return NextResponse.json({ field }, { status: 201 });
  } catch (err) {
    const e = err as { name?: string; code?: string; message?: string };
    console.error("[POST /api/fields] Error details:", {
      name: e?.name,
      code: e?.code,
      message: e?.message?.slice(0, 500),
    });
    return NextResponse.json(
      {
        error: "Failed to save field polygon",
        errorAr: "تعذّر حفظ مضلّع الحقل حالياً.",
      },
      { status: 500 }
    );
  }
}
