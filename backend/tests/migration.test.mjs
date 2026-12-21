// Upgrading a pre-restructure database: nothing is lost, everything lands in the right office,
// the schema ends up exactly as schema.prisma describes, and the backfill is safe to re-run.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createTestDatabase, loadSql, migrate, schemaDrift, client, sql, ROOT } from "./helpers/db.mjs";
import { backfillLegacy } from "../scripts/backfill-legacy.mjs";
import { ALL_PERMISSION_KEYS, LEGACY_EMPLOYEE_PERMISSIONS } from "@oms/shared/permissions.mjs";

let db, prisma, before_;
const quiet = () => {};

before(async () => {
  db = await createTestDatabase("migration");
  await loadSql(db.url, path.join(ROOT, "tests/fixtures/legacy-db.sql"));
  const count = async (t) => Number((await sql(db.url, `SELECT COUNT(*)::int AS n FROM "${t}"`))[0].n);
  before_ = {
    users: await count("User"),
    items: await count("InventoryItem"),
    txns: await count("InventoryTransaction"),
    assets: await count("Asset"),
    assignments: await count("AssetAssignment"),
    events: await count("AssetEvent"),
    bookings: await count("BoardroomBooking"),
    rooms: await count("Boardroom"),
    logs: await count("ActivityLog"),
    cars: await count("Car"),
    trips: await count("CarRequest"),
    notifications: await count("Notification"),
    invCats: await count("InventoryCategory"),
    assetCats: await count("AssetCategory"),
    offices: await count("Office"),
  };
  migrate(db.url);
  prisma = client(db.url);
});

after(async () => {
  await prisma?.$disconnect();
  await db?.drop();
});

test("schema matches schema.prisma exactly after upgrade (no drift)", () => {
  assert.equal(schemaDrift(db.url), "");
});

test("no historical rows are lost; renamed tables keep their data", async () => {
  assert.equal(await prisma.user.count(), before_.users);
  assert.equal(await prisma.inventoryItem.count(), before_.items);
  assert.equal(await prisma.inventoryTransaction.count(), before_.txns);
  assert.equal(await prisma.asset.count(), before_.assets);
  assert.equal(await prisma.assetAssignment.count(), before_.assignments);
  assert.equal(await prisma.assetEvent.count(), before_.events);
  assert.equal(await prisma.meetingRoomBooking.count(), before_.bookings);
  assert.equal(await prisma.meetingRoom.count(), before_.rooms);
  assert.equal(await prisma.auditLog.count({ where: { action: { not: "LEGACY_ROLES_MIGRATED" } } }), before_.logs);
  assert.equal(await prisma.car.count(), before_.cars);
  assert.equal(await prisma.carRequest.count(), before_.trips);
  assert.equal(await prisma.notification.count(), before_.notifications);
});

test("global categories are copied into every office and every record points at its own office's copy", async () => {
  assert.equal(await prisma.inventoryCategory.count(), before_.invCats * before_.offices);
  assert.equal(await prisma.assetCategory.count(), before_.assetCats * before_.offices);
  const badItems = await sql(db.url, `SELECT COUNT(*)::int n FROM "InventoryItem" i JOIN "InventoryCategory" c ON c.id = i."categoryId" WHERE c."officeId" <> i."officeId"`);
  const badAssets = await sql(db.url, `SELECT COUNT(*)::int n FROM "Asset" a JOIN "AssetCategory" c ON c.id = a."categoryId" WHERE c."officeId" <> a."officeId"`);
  assert.equal(badItems[0].n, 0);
  assert.equal(badAssets[0].n, 0);
});

test("every inventory item gets a unique item code for Excel matching", async () => {
  const missing = await prisma.inventoryItem.count({ where: { itemCode: null } });
  assert.equal(missing, 0);
  const sample = await prisma.inventoryItem.findFirst({ include: { category: true }, orderBy: { id: "asc" } });
  assert.match(sample.itemCode, new RegExp(`^${sample.category.code}-\\d{4}$`));
});

test("system roles: owner → SUPER_ADMIN, earliest active admin per office → ADMIN with assignment, others → USER", async () => {
  const owner = await prisma.user.findUnique({ where: { email: "owner@example.test" } });
  assert.equal(owner.systemRole, "SUPER_ADMIN");

  const assignments = await prisma.adminAssignment.findMany({ where: { isActive: true }, include: { user: true } });
  const byOffice = Object.fromEntries(assignments.map((a) => [a.officeId, a.user.email]));
  const office = async (name) => (await prisma.office.findFirst({ where: { name } })).id;
  assert.equal(byOffice[await office("Pune HQ")], "admin2@example.test", "owner is not an office Admin; the other admin is");
  assert.equal(byOffice[await office("Pune Annex")], "annex@example.test");
  assert.equal(byOffice[await office("Mumbai Office")], "mumbai@example.test", "earliest-created admin wins");
  assert.equal(byOffice[await office("No City Office")], undefined, "office without an admin stays unassigned");

  for (const a of assignments) assert.equal(a.user.systemRole, "ADMIN");
  const extra = await prisma.user.findUnique({ where: { email: "mumbai2@example.test" } });
  assert.equal(extra.systemRole, "USER");
  assert.equal(owner.officeId, null, "the Super Admin belongs to no office");
  assert.equal(await prisma.user.count({ where: { systemRole: "SUPER_ADMIN" } }), 1);
});

test("approval history is created for reviewed bookings; amenities seeded per office", async () => {
  const approvals = await prisma.meetingBookingApproval.findMany({ include: { booking: true } });
  assert.ok(approvals.length >= 2);
  for (const a of approvals) assert.equal(a.action, a.booking.status);
  assert.equal(await prisma.amenity.count(), before_.offices * 4);
});

test("backfill refuses to guess a brand, supports dry run, maps offices by city, and is idempotent", async () => {
  await assert.rejects(backfillLegacy(prisma, { log: quiet }), /--brand/);

  await backfillLegacy(prisma, { brand: "Test Brand", dryRun: true, log: quiet });
  assert.equal(await prisma.brand.count(), 0, "dry run saves nothing");

  const first = await backfillLegacy(prisma, { brand: "Test Brand", log: quiet });
  assert.equal(first.officesMapped.length, before_.offices);
  assert.equal(await prisma.office.count({ where: { locationId: null } }), 0);

  const locs = await prisma.location.findMany({ include: { offices: true }, orderBy: { name: "asc" } });
  const pune = locs.find((l) => l.name === "Pune");
  assert.equal(pune.offices.length, 2, '"Pune" and "pune " share one location');
  assert.ok(locs.find((l) => l.name === "No City Office"), "office without a city gets a location named after it");

  const second = await backfillLegacy(prisma, { brand: "Test Brand", log: quiet });
  assert.equal(second.officesMapped.length, 0);
  assert.equal(await prisma.brand.count(), 1);
});

test("upgrade gives employees an editable Employee role and extra admins an Admin (legacy) role", async () => {
  const emp = await prisma.user.findUnique({
    where: { email: "emp00@example.test" },
    include: { customRoles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
  });
  assert.equal(emp.customRoles.length, 1);
  assert.equal(emp.customRoles[0].role.name, "Employee");
  assert.equal(emp.customRoles[0].role.officeId, emp.officeId);
  assert.deepEqual(emp.customRoles[0].role.permissions.map((p) => p.permission.key).sort(), [...LEGACY_EMPLOYEE_PERMISSIONS].sort());

  const extra = await prisma.user.findUnique({ where: { email: "mumbai2@example.test" }, include: { customRoles: { include: { role: { include: { permissions: true } } } } } });
  assert.equal(extra.customRoles[0].role.name, "Admin (legacy)");
  assert.equal(extra.customRoles[0].role.permissions.length, ALL_PERMISSION_KEYS.length);

  // Admins and the super admin get no custom role.
  assert.equal(await prisma.userCustomRole.count({ where: { user: { systemRole: { not: "USER" } } } }), 0);
});

test("legacy role columns are gone and every office user has a custom role", async () => {
  const cols = await sql(db.url, `SELECT column_name FROM information_schema.columns WHERE table_name = 'User' AND column_name IN ('role', 'isOwner')`);
  assert.equal(cols.length, 0);
  assert.equal(await prisma.user.count({ where: { systemRole: "USER", officeId: { not: null }, customRoles: { none: {} } } }), 0);
  // Re-running the backfill never adds roles again.
  const before = await prisma.userCustomRole.count();
  await backfillLegacy(prisma, { brand: "Test Brand", log: quiet });
  assert.equal(await prisma.userCustomRole.count(), before);
});
