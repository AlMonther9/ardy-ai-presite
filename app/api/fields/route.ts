import { NextResponse, connection } from "next/server";
import type { CreateFieldRequest } from "@/types/telemetry";
import { createField, listFields } from "@/lib/repository";

export async function GET() {
  await connection();
  try {
    const { fields } = await listFields();
    return NextResponse.json({ fields });
  } catch (err) {
    console.error("[GET /api/fields] Error:", err);
    return NextResponse.json(
      { error: "Failed to load field registry" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Partial<CreateFieldRequest>;

    if (!body.nameEn || typeof body.nameEn !== "string" || body.nameEn.trim().length < 2) {
      return NextResponse.json(
        { error: "Field name (nameEn) is required and must be at least 2 characters." },
        { status: 400 }
      );
    }

    if (
      !body.polygon ||
      body.polygon.type !== "Polygon" ||
      !Array.isArray(body.polygon.coordinates) ||
      !Array.isArray(body.polygon.coordinates[0]) ||
      body.polygon.coordinates[0].length < 4
    ) {
      return NextResponse.json(
        { error: "Valid closed GeoJSON Polygon with at least 3 distinct vertices is required." },
        { status: 400 }
      );
    }

    const field = await createField({
      nameEn: body.nameEn.trim(),
      nameAr: body.nameAr?.trim(),
      region: body.region?.trim(),
      soilType: body.soilType ?? "qena_loam",
      cropType: body.cropType ?? "Corn",
      polygon: body.polygon,
    });

    return NextResponse.json({ field }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/fields] Error:", err);
    return NextResponse.json(
      { error: "Failed to save field polygon" },
      { status: 500 }
    );
  }
}

