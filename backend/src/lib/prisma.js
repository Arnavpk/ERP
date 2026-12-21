import { Prisma, PrismaClient } from "@prisma/client";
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

// Decimal columns (stock quantities) go out as JSON numbers, not strings, so the frontend can do
// arithmetic on them. Quantities are Decimal(12, 2): well inside a double's exact range.
Prisma.Decimal.prototype.toJSON = function toJSON() {
  return this.toNumber();
};

// Reuse one client per server instance (dev hot-reload and warm serverless invocations).
const globalForPrisma = globalThis;
export const prisma = globalForPrisma.__oms_prisma ?? createClient();
globalForPrisma.__oms_prisma = prisma;