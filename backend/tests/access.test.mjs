// Access rules (lib/access.mjs): system roles, custom-role permissions, office scope and category limits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { accessProblem, resolveAccess, can, canAny, categoryScope, allowedCategories, accessLabel, isOfficeMember } from "@oms/shared/access.mjs";
import { ALL_PERMISSION_KEYS } from "@oms/shared/permissions.mjs";

const office = (over = {}) => ({ id: 1, name: "HQ", isActive: true, location: { id: 1, name: "Pune", isActive: true, brand: { id: 1, name: "B", isActive: true } }, ...over });
const role = (id, keys, { officeId = 1, inv = [], asset = [], name = `Role ${id}` } = {}) => ({
  role: { id, name, officeId, permissions: keys.map((key) => ({ permission: { key } })), inventoryCategories: inv.map((categoryId) => ({ categoryId })), assetCategories: asset.map((categoryId) => ({ categoryId })) },
});
const user = (over = {}) => ({ id: 9, name: "U", systemRole: "USER", isActive: true, officeId: 1, office: office(), adminAssignments: [], customRoles: [], ...over });

test("Super Admin: no office permissions, never an office member", () => {
  const u = resolveAccess(user({ systemRole: "SUPER_ADMIN", officeId: null, office: null }));
  assert.equal(accessProblem(user({ systemRole: "SUPER_ADMIN", officeId: null, office: null })), null);
  assert.equal(isOfficeMember(u), false);
  assert.equal(can(u, "inventory.view"), false);
  assert.equal(accessLabel(u), "Super Admin");
});

test("Admin: every permission in their own office, only with an active assignment", () => {
  const row = user({ systemRole: "ADMIN", adminAssignments: [{ officeId: 1 }] });
  assert.equal(accessProblem(row), null);
  const u = resolveAccess(row);
  for (const k of ALL_PERMISSION_KEYS) assert.ok(can(u, k), k);
  assert.ok(can(u, "assets.assign", { categoryId: 77 }), "no category limits for the Admin");
  assert.match(accessProblem(user({ systemRole: "ADMIN", adminAssignments: [] })), /no longer the admin/);
  assert.match(accessProblem(user({ systemRole: "ADMIN", adminAssignments: [{ officeId: 2 }] })), /no longer the admin/);
});

test("User: union of their roles; nothing without a role", () => {
  assert.equal(can(resolveAccess(user()), "inventory.view"), false);
  const u = resolveAccess(user({ customRoles: [role(1, ["inventory.view"], { name: "Office Boy" }), role(2, ["meeting_rooms.request"], { name: "Driver" })] }));
  assert.ok(can(u, "inventory.view"));
  assert.ok(can(u, "meeting_rooms.request"));
  assert.equal(can(u, "inventory.issue"), false);
  assert.ok(canAny(u, ["assets.assign", "inventory.view"]));
  assert.equal(accessLabel(u), "Office Boy, Driver");
});

test("a role from another office never applies", () => {
  const u = resolveAccess(user({ customRoles: [role(1, ["assets.assign"], { officeId: 2 })] }));
  assert.equal(can(u, "assets.assign"), false);
});

test("category limits: per role, merged across roles, unlimited wins", () => {
  const it = resolveAccess(user({ customRoles: [role(1, ["assets.assign", "assets.view"], { asset: [10, 11] })] }));
  assert.ok(can(it, "assets.assign", { categoryId: 10 }));
  assert.equal(can(it, "assets.assign", { categoryId: 12 }), false, "IT Support limited to laptops/desktops");
  assert.deepEqual([...allowedCategories(it, "assets.assign")].sort(), [10, 11]);
  assert.deepEqual(categoryScope(it, ["assets.view"]), { categoryId: { in: [10, 11] } });

  const merged = resolveAccess(user({ customRoles: [role(1, ["inventory.request"], { inv: [1] }), role(2, ["inventory.request"], { inv: [2] })] }));
  assert.ok(can(merged, "inventory.request", { categoryId: 1 }) && can(merged, "inventory.request", { categoryId: 2 }));
  assert.equal(can(merged, "inventory.request", { categoryId: 3 }), false);

  const unlimited = resolveAccess(user({ customRoles: [role(1, ["inventory.request"], { inv: [1] }), role(2, ["inventory.request"])] }));
  assert.ok(can(unlimited, "inventory.request", { categoryId: 99 }));
  assert.deepEqual(categoryScope(unlimited, ["inventory.request"]), {});
  assert.deepEqual(categoryScope(resolveAccess(user()), ["inventory.view"]), { categoryId: { in: [] } }, "no permission → empty list");
});

test("sign-in is refused for inactive account, office, location or brand, and users without an office", () => {
  assert.match(accessProblem(user({ isActive: false })), /deactivated/);
  assert.match(accessProblem(user({ office: office({ isActive: false }) })), /office has been deactivated/);
  assert.match(accessProblem(user({ office: office({ location: { ...office().location, isActive: false } }) })), /location/);
  assert.match(accessProblem(user({ office: office({ location: { ...office().location, brand: { id: 1, name: "B", isActive: false } } }) })), /brand/);
  assert.match(accessProblem(user({ officeId: null, office: null })), /not linked to an office/);
});

test("grantProblem: Admin grants anything; others only what they hold, never wider categories", async () => {
  const { grantProblem } = await import("@oms/shared/access.mjs");
  const admin = resolveAccess(user({ systemRole: "ADMIN", adminAssignments: [{ officeId: 1 }] }));
  const wide = { name: "All", permissionKeys: ALL_PERMISSION_KEYS, inventoryCategoryIds: [], assetCategoryIds: [] };
  assert.equal(grantProblem(admin, wide), null);

  const hr = resolveAccess(user({ customRoles: [role(1, ["roles.manage", "employees.view", "inventory.view"], { inv: [5] })] }));
  assert.match(grantProblem(hr, { name: "X", permissionKeys: ["assets.assign"], inventoryCategoryIds: [], assetCategoryIds: [] }), /permission you don't have/);
  assert.equal(grantProblem(hr, { name: "X", permissionKeys: ["employees.view"], inventoryCategoryIds: [], assetCategoryIds: [] }), null);
  assert.equal(grantProblem(hr, { name: "X", permissionKeys: ["inventory.view"], inventoryCategoryIds: [5], assetCategoryIds: [] }), null);
  assert.match(grantProblem(hr, { name: "X", permissionKeys: ["inventory.view"], inventoryCategoryIds: [], assetCategoryIds: [] }), /categories/, "all categories is wider than theirs");
  assert.match(grantProblem(hr, { name: "X", permissionKeys: ["inventory.view"], inventoryCategoryIds: [5, 6], assetCategoryIds: [] }), /categories/);
});
