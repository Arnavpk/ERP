// Writes the permission catalogue from src/lib/permissions.mjs to the database.
// Run after deploying a release that adds or retires permissions (the seed runs it too).
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { buildDbConfig } from "../src/lib/db-config.mjs";
import { syncPermissions } from "@oms/shared/permissions.mjs";

const { pool, schema } = buildDbConfig();
const prisma = new PrismaClient({ adapter: new PrismaPg(pool, schema ? { schema } : undefined) });
try {
  const { synced, retired } = await syncPermissions(prisma);
  console.log(`✔ Permissions: ${synced} synced, ${retired} retired.`);
} finally {
  await prisma.$disconnect();
}
