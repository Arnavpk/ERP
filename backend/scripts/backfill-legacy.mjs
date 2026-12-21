// One-time (idempotent) backfill after upgrading an existing database (npx prisma migrate deploy).
//
//   npm run db:backfill-legacy -- --brand "Brand name" [--brand-code CODE] [--dry-run]
//
// 1. Syncs the permission catalogue from src/lib/permissions.mjs.
// 2. Puts every office that has no location under the given brand. Offices are grouped into
//    locations by their old free-text city (case and spaces ignored); an office without a city
//    gets a location named after the office. Everything can be renamed later in Global Settings.
//
// (Existing employees get a custom role matching their old access in migration
// 20261218130000_drop_legacy_roles, so that no longer happens here.)
//
// Safe to run again: it only touches offices without a location.
import "dotenv/config";
import { parseArgs } from "node:util";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { buildDbConfig } from "../src/lib/db-config.mjs";
import { syncPermissions } from "@oms/shared/permissions.mjs";

const { values: args } = parseArgs({
  options: {
    brand: { type: "string" },
    "brand-code": { type: "string" },
    "dry-run": { type: "boolean", default: false },
  },
});

function codeFrom(name) {
  return name.toUpperCase().replace(/[^A-Z0-9]+/g, "").slice(0, 20) || "BRAND";
}

function titleCase(s) {
  return s.replace(/\s+/g, " ").trim().replace(/\b\w/g, (c) => c.toUpperCase());
}

export async function backfillLegacy(prisma, { brand: brandName, brandCode, dryRun = false, log = console.log } = {}) {
  const summary = { permissions: null, brand: null, locationsCreated: [], officesMapped: [] };

  await prisma.$transaction(async (tx) => {
    summary.permissions = await syncPermissions(tx);

    // ── Offices → Brand / Location ──
    const unmapped = await tx.office.findMany({ where: { locationId: null }, orderBy: { id: "asc" } });
    if (unmapped.length) {
      if (!brandName?.trim()) {
        throw new Error(`${unmapped.length} office(s) have no brand/location yet. Run again with --brand "<Brand name>".`);
      }
      const name = brandName.trim();
      let brand = await tx.brand.findFirst({ where: { name: { equals: name, mode: "insensitive" } } });
      if (!brand) brand = await tx.brand.create({ data: { name, code: (brandCode || codeFrom(name)).toUpperCase() } });
      summary.brand = brand.name;

      for (const office of unmapped) {
        const city = office.city?.trim() ? titleCase(office.city) : null;
        const locName = city || office.name;
        let location = await tx.location.findFirst({ where: { brandId: brand.id, name: { equals: locName, mode: "insensitive" } } });
        if (!location) {
          location = await tx.location.create({ data: { brandId: brand.id, name: locName, city } });
          summary.locationsCreated.push(locName);
        }
        await tx.office.update({ where: { id: office.id }, data: { locationId: location.id } });
        summary.officesMapped.push(`${office.name} → ${brand.name} / ${location.name}`);
      }
    }

    if (summary.officesMapped.length) {
      await tx.auditLog.create({
        data: {
          action: "LEGACY_BACKFILL",
          entityType: "System",
          description: `Upgrade backfill: ${summary.officesMapped.length} office(s) mapped to brand ${summary.brand}`,
          metadata: summary,
        },
      });
    }
    if (dryRun) throw new DryRun();
  }, { timeout: 60000 }).catch((e) => {
    if (!(e instanceof DryRun)) throw e;
  });

  log(`${dryRun ? "[dry run — nothing saved] " : ""}Permissions: ${summary.permissions.synced} synced, ${summary.permissions.retired} retired`);
  if (summary.brand) log(`Brand: ${summary.brand}`);
  for (const l of summary.officesMapped) log(`  office  ${l}`);
  if (!summary.officesMapped.length) log("Nothing to backfill.");
  return summary;
}

class DryRun extends Error {}

// Run as a script (not when imported by tests).
if (import.meta.url === `file://${process.argv[1]}`) {
  const { pool, schema } = buildDbConfig();
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool, schema ? { schema } : undefined) });
  try {
    await backfillLegacy(prisma, { brand: args.brand, brandCode: args["brand-code"], dryRun: args["dry-run"] });
  } catch (e) {
    console.error(`✖ ${e.message}`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
