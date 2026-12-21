import "server-only";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { buildDbConfig } from "./db-config.mjs";

function createClient() {
  const { pool, schema } = buildDbConfig();
  const adapter = new PrismaPg(pool, schema ? { schema } : undefined);
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

// Reuse one client per server instance (dev hot-reload and warm serverless invocations).
const globalForPrisma = globalThis;
export const prisma = globalForPrisma.__oms_prisma ?? createClient();
globalForPrisma.__oms_prisma = prisma;