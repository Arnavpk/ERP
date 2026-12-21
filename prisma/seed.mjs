// Seeds global reference data only (the permission catalogue). Each office gets its own starter
// categories, amenities and meeting room when it is created. The first account is created on /setup.
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { buildDbConfig } from "../src/lib/db-config.mjs";

function createAdapter() {
  const { pool, schema } = buildDbConfig();
  return new PrismaPg(pool, schema ? { schema } : undefined);
}
import { ensureOfficeDefaults, ensureReferenceData } from "../src/lib/seed-data.mjs";

const prisma = new PrismaClient({ adapter: createAdapter() });

try {
  await ensureReferenceData(prisma);
  console.log("✔ Reference data ready (permission catalogue).");
  // Offices from before the upgrade that still need defaults (idempotent).
  for (const office of await prisma.office.findMany({ select: { id: true } })) await ensureOfficeDefaults(prisma, office.id);
  const unmapped = await prisma.office.count({ where: { locationId: null } });
  if (unmapped) console.log(`→ ${unmapped} office(s) are not under a brand/location yet. Run: npm run db:backfill-legacy -- --brand "<Brand name>"`);
  const superAdmin = await prisma.user.findFirst({ where: { systemRole: "SUPER_ADMIN" } });
  if (!superAdmin) console.log("→ Next: start the app and open /setup to create the Super Admin account.");
} finally {
  await prisma.$disconnect();
}
