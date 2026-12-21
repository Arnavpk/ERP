// The permission registry: well-formed, and the database sync is idempotent and never deletes.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { PERMISSION_MODULES, allPermissions, ALL_PERMISSION_KEYS, LEGACY_EMPLOYEE_PERMISSIONS, syncPermissions } from "@oms/shared/permissions.mjs";
import { createTestDatabase, migrate, client } from "./helpers/db.mjs";

test("every key is unique and shaped module.action", () => {
  assert.equal(new Set(ALL_PERMISSION_KEYS).size, ALL_PERMISSION_KEYS.length);
  for (const k of ALL_PERMISSION_KEYS) assert.match(k, /^[a-z_]+\.[a-z_]+$/);
});

test("covers the modules and actions from the brief", () => {
  const has = (k) => ALL_PERMISSION_KEYS.includes(k);
  for (const k of [
    "inventory.view", "inventory.create", "inventory.edit", "inventory.delete", "inventory.request", "inventory.issue", "inventory.return",
    "assets.view", "assets.create", "assets.edit", "assets.delete", "assets.assign", "assets.unassign",
    "meeting_rooms.view", "meeting_rooms.request", "meeting_rooms.approve", "meeting_rooms.manage",
    "employees.view", "employees.create", "employees.edit", "employees.deactivate",
    "reports.view", "reports.export",
  ]) assert.ok(has(k), k);
});

test("legacy employee permissions all exist", () => {
  for (const k of LEGACY_EMPLOYEE_PERMISSIONS) assert.ok(ALL_PERMISSION_KEYS.includes(k), k);
});

test("module labels are present for the permission matrix UI", () => {
  for (const m of PERMISSION_MODULES) {
    assert.ok(m.label);
    for (const a of m.actions) assert.ok(a.label, `${m.module}.${a.action}`);
  }
});

let db, prisma;
before(async () => {
  db = await createTestDatabase("permissions");
  migrate(db.url);
  prisma = client(db.url);
});
after(async () => {
  await prisma?.$disconnect();
  await db?.drop();
});

test("sync is idempotent and retires (not deletes) permissions removed from the registry", async () => {
  await syncPermissions(prisma);
  await syncPermissions(prisma);
  assert.equal(await prisma.permission.count(), allPermissions().length);

  await prisma.permission.create({ data: { key: "old.thing", module: "old", action: "thing", label: "Old" } });
  const res = await syncPermissions(prisma);
  assert.equal(res.retired, 1);
  const old = await prisma.permission.findUnique({ where: { key: "old.thing" } });
  assert.equal(old.isActive, false);
});
