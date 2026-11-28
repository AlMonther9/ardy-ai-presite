import { NextResponse, connection } from "next/server";
import { deleteField, getFieldById } from "@/lib/repository";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const { id } = await context.params;
  const field = await getFieldById(id);

  if (!field) {
    return NextResponse.json({ error: "Field not found" }, { status: 404 });
  }

  return NextResponse.json({ field });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const deleted = await deleteField(id);

  if (!deleted) {
    return NextResponse.json(
      { error: "Field not found or cannot delete preset pilot basin" },
      { status: 400 }
    );
  }

  return NextResponse.json({ deleted: true, id });
}

