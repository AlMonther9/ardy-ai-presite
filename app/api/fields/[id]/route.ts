import { NextResponse, connection } from "next/server";
import type { UpdateFieldRequest } from "@/types/telemetry";
import { getServerSession } from "@/lib/auth/server";
import { calculatePolygonMetrics } from "@/lib/geo";
import { hectaresToFeddans } from "@/lib/egypt-agronomy";
import { deleteField, getFieldById, updateField } from "@/lib/repository";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const { id } = await context.params;
  const session = await getServerSession();
  const field = await getFieldById(id, {
    userId: session.user?.id ?? null,
    isSuperAdmin: session.isSuperAdmin,
  });

  if (!field) {
    return NextResponse.json({ error: "Field not found" }, { status: 404 });
  }

  return NextResponse.json({ field });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const session = await getServerSession();
  if (!session.isAuthenticated || !session.user) {
    return NextResponse.json(
      {
        code: "AUTH_REQUIRED",
        error: "Sign in to edit field settings.",
        errorAr: "يرجى تسجيل الدخول لتعديل بيانات الحقل.",
      },
      { status: 401 }
    );
  }

  try {
    const { id } = await context.params;
    const body = (await req.json()) as Partial<UpdateFieldRequest>;

    if (body.polygon) {
      if (
        body.polygon.type !== "Polygon" ||
        !Array.isArray(body.polygon.coordinates?.[0]) ||
        body.polygon.coordinates[0].length < 4 ||
        body.polygon.coordinates[0].length > 500
      ) {
        return NextResponse.json(
          { error: "Invalid GeoJSON Polygon provided." },
          { status: 400 }
        );
      }
      const metrics = calculatePolygonMetrics(body.polygon);
      if (metrics.areaHectares > session.entitlements.maxAreaHectares) {
        const limitFed = Math.round(hectaresToFeddans(session.entitlements.maxAreaHectares));
        return NextResponse.json(
          {
            code: "QUOTA_MAX_AREA",
            error: `Polygon area exceeds your plan limit (${limitFed.toLocaleString()} feddans).`,
            errorAr: `مساحة الحقل تتجاوز الحد المسموح (${limitFed.toLocaleString()} فدان).`,
          },
          { status: 403 }
        );
      }
    }

    const result = await updateField(id, body, {
      userId: session.user.id,
      isSuperAdmin: session.isSuperAdmin,
    });

    if (result.status === "not_found") {
      return NextResponse.json({ error: "Field not found" }, { status: 404 });
    }
    if (result.status === "forbidden") {
      return NextResponse.json(
        {
          error: result.reason,
          errorAr: "غير مسموح بتعديل الحقول التجريبية العامة إلا لمدير المنصة.",
        },
        { status: 403 }
      );
    }

    return NextResponse.json({ field: result.field });
  } catch (err) {
    console.error("[PATCH /api/fields/[id]] Error:", err);
    return NextResponse.json(
      { error: "Failed to update field" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const session = await getServerSession();
  if (!session.isAuthenticated || !session.user) {
    return NextResponse.json(
      {
        code: "AUTH_REQUIRED",
        error: "Sign in to manage fields.",
        errorAr: "يرجى تسجيل الدخول لإدارة الحقول.",
      },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const result = await deleteField(id, {
    userId: session.user.id,
    isSuperAdmin: session.isSuperAdmin,
  });

  if (result === "not_found") {
    return NextResponse.json({ error: "Field not found" }, { status: 404 });
  }
  if (result === "forbidden") {
    return NextResponse.json(
      {
        error: "Cannot delete a Public Demo Field.",
        errorAr: "لا يمكن حذف الحقول التجريبية العامة.",
      },
      { status: 403 }
    );
  }

  return NextResponse.json({ deleted: true, id });
}
