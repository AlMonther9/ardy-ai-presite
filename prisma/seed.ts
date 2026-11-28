import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { PRESET_FIELDS } from "../lib/geo";

const connectionString =
  process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

if (!connectionString) {
  console.error("[ARDY-AI Seed] Missing DATABASE_URL_UNPOOLED / DATABASE_URL in environment.");
  process.exit(1);
}

const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("[ARDY-AI Seed] Seeding real Egyptian pilot farmland polygons into Neon PostGIS (no mock IoT rows)...");

  for (const field of PRESET_FIELDS) {
    await prisma.field.upsert({
      where: { slug: field.slug },
      update: {
        polygonJson: field.polygon as object,
        areaHectares: field.areaHectares,
        areaFeddans: field.areaFeddans,
        centroidLat: field.centroid[1],
        centroidLng: field.centroid[0],
      },
      create: {
        id: field.id,
        slug: field.slug,
        nameEn: field.nameEn,
        nameAr: field.nameAr,
        region: field.region,
        soilType: field.soilType,
        cropType: field.cropType,
        polygonJson: field.polygon as object,
        areaHectares: field.areaHectares,
        areaFeddans: field.areaFeddans,
        centroidLat: field.centroid[1],
        centroidLng: field.centroid[0],
        isPreset: true,
      },
    });

    const geoJson = JSON.stringify(field.polygon);
    await prisma.$executeRaw`
      UPDATE "Field"
      SET "geom" = ST_SetSRID(ST_GeomFromGeoJSON(${geoJson}), 4326)
      WHERE "id" = ${field.id}
    `;
  }

  console.log("[ARDY-AI Seed] Completed successfully.");
}

main()
  .catch((err) => {
    console.error("[ARDY-AI Seed] Error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
