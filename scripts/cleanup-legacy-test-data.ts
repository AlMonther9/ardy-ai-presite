import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

/**
 * One-time spotless cleanup script for pre-auth legacy test data in Neon Postgres.
 *
 * Removes:
 *  - Non-preset legacy test fields where `ownerId IS NULL` (cascading their snapshots/IoT rows)
 *  - Pre-auth `ChatMessage` rows where `ownerId IS NULL`
 *
 * Preserves:
 *  - All curated Public Demo Fields (`isPreset = true`)
 *  - Any private fields/chats already owned by authenticated users (`ownerId IS NOT NULL`)
 *
 * Usage:
 *   npx dotenv -e .env.local -- tsx scripts/cleanup-legacy-test-data.ts
 */

const connectionString =
  process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

if (!connectionString) {
  console.error("[ARDY Cleanup] Missing DATABASE_URL_UNPOOLED / DATABASE_URL in environment.");
  process.exit(1);
}

const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("[ARDY Cleanup] Inspecting pre-auth legacy test records in Neon Postgres...");

  const legacyFields = await prisma.field.findMany({
    where: { isPreset: false, ownerId: null },
    select: { id: true, nameEn: true, slug: true },
  });

  const legacyChatsCount = await prisma.chatMessage.count({
    where: { ownerId: null },
  });

  console.log(
    `[ARDY Cleanup] Found ${legacyFields.length} legacy non-preset field(s) and ${legacyChatsCount} pre-auth chat message(s).`
  );

  if (legacyFields.length > 0) {
    console.log(
      "[ARDY Cleanup] Removing legacy fields:",
      legacyFields.map((f) => `${f.nameEn} (${f.slug})`).join(", ")
    );
  }

  const [deletedChats, deletedFields] = await prisma.$transaction([
    prisma.chatMessage.deleteMany({
      where: { ownerId: null },
    }),
    prisma.field.deleteMany({
      where: { isPreset: false, ownerId: null },
    }),
  ]);

  const remainingPresets = await prisma.field.findMany({
    where: { isPreset: true },
    orderBy: [{ demoSortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, slug: true, nameEn: true },
  });

  console.log(
    `[ARDY Cleanup] Deleted ${deletedFields.count} legacy field(s) and ${deletedChats.count} pre-auth chat message(s).`
  );
  console.log(
    `[ARDY Cleanup] Remaining Public Demo Fields (${remainingPresets.length}):`,
    remainingPresets.map((f) => `${f.nameEn} (${f.slug})`).join(", ") || "none"
  );
}

main()
  .catch((err) => {
    console.error("[ARDY Cleanup] Error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

