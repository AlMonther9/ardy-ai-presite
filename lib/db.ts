import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { attachDatabasePool } from "@vercel/functions";
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  pgPool: Pool | undefined;
  prisma: PrismaClient | undefined;
};

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

export function isPooledConnection(): boolean {
  return Boolean(process.env.DATABASE_URL?.includes("-pooler"));
}

/**
 * Lakebase Postgres (Neon) connection pool wired with node-postgres (`pg`)
 * + `@vercel/functions` attachDatabasePool for Vercel Fluid Compute
 * + PrismaPg driver adapter preserving our Prisma ORM & PostGIS queries.
 */
function getPool(): Pool | null {
  if (!isDatabaseConfigured()) return null;
  if (!globalForPrisma.pgPool) {
    try {
      console.log("[db] DATABASE_URL host:", new URL(process.env.DATABASE_URL!).host);
    } catch {
      console.error("[db] DATABASE_URL is not a valid URL");
    }
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
    });
    attachDatabasePool(pool);
    globalForPrisma.pgPool = pool;
  }
  return globalForPrisma.pgPool;
}

export function getPrisma(): PrismaClient | null {
  const pool = getPool();
  if (!pool) return null;
  if (!globalForPrisma.prisma) {
    const adapter = new PrismaPg(pool);
    globalForPrisma.prisma = new PrismaClient({
      adapter,
      log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    });
  }
  return globalForPrisma.prisma;
}

export async function checkDatabaseConnection(): Promise<{
  connected: boolean;
  postgisVersion?: string;
}> {
  const prisma = getPrisma();
  if (!prisma) return { connected: false };
  try {
    await prisma.$queryRaw`SELECT 1`;
    try {
      const rows = await prisma.$queryRaw<Array<{ version: string }>>`
        SELECT PostGIS_Version() AS version
      `;
      return { connected: true, postgisVersion: rows[0]?.version };
    } catch {
      return { connected: true };
    }
  } catch {
    return { connected: false };
  }
}
