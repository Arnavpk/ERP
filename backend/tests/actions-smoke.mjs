// Calls the app's real server actions over HTTP against a RUNNING production build
// (npm run build && npm start), as a signed-in admin / employee / owner, and checks the database
// afterwards. Covers the write paths touched by the schema upgrade.
//
//   node tests/actions-smoke.mjs [baseUrl]     default http://localhost:3000
//
// WRITES TEST DATA. Use a disposable database only.
import "dotenv/config";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { buildDbConfig } from "../src/lib/db-config.mjs";
import { signSession, SESSION_COOKIE } from "../src/lib/jwt.js";

const BASE = process.argv[2] || "http://localhost:3000";
const manifest = JSON.parse(readFileSync(new URL("../../frontend/.next/server/server-reference-manifest.json", import.meta.url)));
const ACTION_ID = Object.fromEntries(Object.entries(manifest.node).map(([id, v]) => [v.exportedName, id]));
const { pool } = buildDbConfig();
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const failures = [];
let checks = 0;
function check(name, ok, detail = "") {
  checks += 1;
  console.log(`${ok ? "✓" : "✗"} ${name}${!ok && detail ? ` — ${detail}` : ""}`);
  if (!ok) failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
}

async function cookieFor(user) {
  return `${SESSION_COOKIE}=${await signSession({ userId: user.id, sessionVersion: user.sessionVersion })}`;
}

/** Invokes a server action the way the browser does (React flight reply encoding). */
async function call(cookie, name, ...args) {
  const id = ACTION_ID[name];
  if (!id) throw new Error(`Unknown action ${name}`);
  let body;
  const headers = { cookie, "Next-Action": id, Accept: "text/x-component", Origin: BASE };
  const fdIndex = args.findIndex((a) => a && typeof a === "object" && !Array.isArray(a));
  if (fdIndex >= 0) {
    body = new FormData();
    const encoded = args.map((a, i) => (i === fdIndex ? "$K1" : a));
    // Field parts first, root part "0" last: the server decodes the stream as it arrives.
    for (const [k, v] of Object.entries(args[fdIndex])) for (const x of [v].flat()) body.append(`_1_${k}`, String(x));
    body.set("0", JSON.stringify(encoded));
  } else {
    body = JSON.stringify(args);
    headers["Content-Type"] = "text/plain;charset=UTF-8";
  }
  const res = await fetch(`${BASE}/dashboard`, { method: "POST", headers, body, redirect: "manual" });
  const text = await res.text();
  for (const line of text.split("\n")) {
    const m = line.match(/^[0-9a-f]+:(\{.*"ok":.*\})$/);
    if (m) return JSON.parse(m[1]);
  }
  return { ok: false, error: `HTTP ${res.status}: ${text.slice(0, 200)}` };
}

function nextWorkingDay(daysAhead) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  while (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

try {
  const assignment = await prisma.adminAssignment.findFirst({ where: { isActive: true, office: { inventoryItems: { some: {} } } }, include: { user: true } });
  const admin = assignment.user;
  const officeId = admin.officeId;
  const employees = await prisma.user.findMany({ where: { officeId, systemRole: "USER", isActive: true, customRoles: { some: { role: { name: "Employee" } } } }, take: 1 });
  const owner = await prisma.user.findFirst({ where: { systemRole: "SUPER_ADMIN" } });
  const [adminC, empC, ownerC] = await Promise.all([admin, employees[0], owner].map(cookieFor));
  const emp = employees[0];
  const stamp = Date.now().toString(36);

  // ── Meeting room: request → approve (uses the MeetingRoom row lock + exclusion constraint) ──
  // First day with nothing booked 15:00–16:30 (earlier runs leave bookings behind).
  let date;
  for (let d = 2; d < 28 && !date; d++) {
    const candidate = nextWorkingDay(d);
    const busy = await prisma.meetingRoomBooking.count({ where: { officeId, date: new Date(`${candidate}T00:00:00Z`), status: { in: ["PENDING", "APPROVED"] }, startMinute: { lt: 990 }, endMinute: { gt: 900 } } });
    if (!busy) date = candidate;
  }
  const room = await prisma.meetingRoom.findFirst({ where: { officeId, isActive: true, capacity: { gte: 3 } }, orderBy: { id: "asc" } });
  let r = await call(empC, "requestBookingAction", { roomId: room.id, date, startTime: "15:00", endTime: "16:00", title: `Smoke ${stamp}`, attendees: 3 });
  check("employee requests a meeting room", r.ok, r.error);
  const booking = await prisma.meetingRoomBooking.findFirst({ where: { title: `Smoke ${stamp}` } });
  check("booking stored against the office's room", booking?.officeId === officeId && !!booking?.roomId);
  r = await call(adminC, "approveBookingAction", booking.id);
  check("admin approves the booking", r.ok, r.error);
  r = await call(adminC, "blockTimeAction", { roomId: room.id, date, startTime: "15:30", endTime: "16:30", title: "Overlap block" });
  check("admin cannot block a slot that overlaps an approved booking", !r.ok || (await prisma.meetingRoomBooking.count({ where: { title: "Overlap block", status: "APPROVED" } })) === 0, JSON.stringify(r));
  r = await call(adminC, "blockTimeAction", { roomId: room.id, date, startTime: "16:00", endTime: "16:30", title: `Block ${stamp}` });
  check("admin blocks a free slot", r.ok, r.error);
  const block = await prisma.meetingRoomBooking.findFirst({ where: { title: `Block ${stamp}` } });
  check("block stored as an approved BLOCKED booking", block?.type === "BLOCKED" && block?.status === "APPROVED");

  // ── Inventory: create item → stock in → employee usage ──
  const cat = await prisma.inventoryCategory.findFirst({ where: { officeId } });
  r = await call(adminC, "createItemAction", { name: `Smoke item ${stamp}`, categoryId: cat.id, unit: "Pieces", quantity: 10, minStockLevel: 2 });
  check("admin creates an item in an own-office category", r.ok, r.error);
  const item = await prisma.inventoryItem.findFirst({ where: { name: `Smoke item ${stamp}` } });
  const foreignCat = await prisma.inventoryCategory.findFirst({ where: { officeId: { not: officeId } } });
  r = await call(adminC, "createItemAction", { name: `Foreign ${stamp}`, categoryId: foreignCat.id, unit: "Pieces", quantity: 1, minStockLevel: 0 });
  check("admin cannot use another office's category", !r.ok, JSON.stringify(r));
  r = await call(adminC, "updateItemAction", item.id, { name: item.name, categoryId: foreignCat.id, unit: "Pieces", minStockLevel: 2 });
  check("admin cannot move an item into another office's category", !r.ok, JSON.stringify(r));
  r = await call(adminC, "stockInAction", { itemId: item.id, quantity: 5, note: "smoke" });
  check("admin adds stock", r.ok, r.error);
  r = await call(empC, "recordUsageAction", { itemId: item.id, quantity: 3 });
  check("employee records usage", r.ok, r.error);
  const after = await prisma.inventoryItem.findUnique({ where: { id: item.id } });
  check("stock balance is 12 after +10 +5 −3", Number(after.quantity) === 12, String(after.quantity));
  r = await call(empC, "recordUsageAction", { itemId: item.id, quantity: 999 });
  check("usage beyond stock is refused", !r.ok);

  // ── Assets: create → assign → return ──
  const lapCat = await prisma.assetCategory.findFirst({ where: { officeId, assignable: true } });
  r = await call(adminC, "createAssetAction", { name: "Smoke laptop", categoryId: lapCat.id, assetTag: `SMK-${stamp}`, condition: "GOOD", status: "AVAILABLE" });
  check("admin registers an asset", r.ok, r.error);
  const asset = await prisma.asset.findFirst({ where: { assetTag: `SMK-${stamp}`.toUpperCase() } });
  r = await call(adminC, "assignAssetAction", { assetId: asset.id, userId: emp.id, assignedAt: new Date().toISOString().slice(0, 10), conditionAtAssignment: "GOOD" });
  check("admin assigns the asset", r.ok, r.error);
  const open = await prisma.assetAssignment.findFirst({ where: { assetId: asset.id, returnedAt: null } });
  r = await call(adminC, "returnAssetAction", { assignmentId: open?.id, returnedAt: new Date().toISOString().slice(0, 10), conditionAtReturn: "GOOD" });
  check("admin records the return", r.ok, r.error);

  // ── Employees & offices ──
  const empRole = await prisma.customRole.findFirst({ where: { officeId, name: "Employee" } });
  r = await call(adminC, "createEmployeeAction", { name: "Smoke Person", email: `smoke-${stamp}@example.test`, password: "Password123", roleIds: [empRole.id], rolesSubmitted: "1" });
  check("admin adds an employee with a custom role", r.ok, r.error);
  const person = await prisma.user.findUnique({ where: { email: `smoke-${stamp}@example.test` }, include: { customRoles: true } });
  check("new employee is a USER in the admin's office with that role", person?.systemRole === "USER" && person.officeId === officeId && person.customRoles[0]?.roleId === empRole.id);
  r = await call(adminC, "updateEmployeeAction", person.id, { name: person.name, email: person.email, profileSubmitted: "1", employeeCode: `EC-${stamp}`, designation: "Analyst", dateOfJoining: "2026-01-05", emergencyContactName: "Kin", emergencyContactPhone: "+91 98765 43210", alternatePhone: "", address: "" });
  check("Admin saves an employee's profile", r.ok, r.error);
  const prof = await prisma.userProfile.findUnique({ where: { userId: person.id } });
  check("profile stored (code, designation, joining date)", prof?.employeeCode === `EC-${stamp}` && prof.designation === "Analyst" && prof.dateOfJoining?.toISOString().startsWith("2026-01-05"));
  r = await call(adminC, "createEmployeeAction", { name: "Dup Code", email: `dup-${stamp}@example.test`, password: "Password123", profileSubmitted: "1", employeeCode: `ec-${stamp}` });
  check(`employee codes are unique within the office (${r.error})`, !r.ok);
  r = await call(adminC, "updateEmployeeAction", person.id, { name: person.name, email: person.email, profileSubmitted: "1", dateOfJoining: "not-a-date" });
  check(`invalid profile data is refused (${r.error})`, !r.ok);
  const foreignRole = await prisma.customRole.findFirst({ where: { officeId: { not: officeId } } });
  if (foreignRole) {
    r = await call(adminC, "createEmployeeAction", { name: "Smoke Foreign", email: `smoke-f-${stamp}@example.test`, password: "Password123", roleIds: [foreignRole.id], rolesSubmitted: "1" });
    check("admin cannot hand out another office's role", !r.ok, JSON.stringify(r));
  }
  // ── Global settings: brand → location → office → Admin ──
  r = await call(ownerC, "createBrandAction", { name: `Smoke Brand ${stamp}`, code: `SB${stamp}`.slice(0, 20), description: "" });
  check("Super Admin creates a brand", r.ok, r.error);
  const brand = await prisma.brand.findFirst({ where: { name: `Smoke Brand ${stamp}` } });
  r = await call(ownerC, "createBrandAction", { name: `Other ${stamp}`, code: brand.code.toLowerCase(), description: "" });
  check("brand codes are unique (case-insensitive)", !r.ok, JSON.stringify(r));
  r = await call(ownerC, "createLocationAction", { brandId: brand.id, name: "Nagpur", city: "Nagpur", state: "", country: "India" });
  check("Super Admin adds a location under the brand", r.ok, r.error);
  const loc = await prisma.location.findFirst({ where: { brandId: brand.id, name: "Nagpur" } });
  r = await call(ownerC, "createLocationAction", { brandId: brand.id, name: "nagpur", city: "", state: "", country: "" });
  check("location names are unique within a brand", !r.ok, JSON.stringify(r));
  r = await call(ownerC, "createOfficeAction", { locationId: loc.id, name: `Smoke Office ${stamp}`, city: "", address: "" });
  check("Super Admin adds an office under the location", r.ok, r.error);
  const office = await prisma.office.findFirst({ where: { name: `Smoke Office ${stamp}` }, include: { inventoryCategories: true, assetCategories: true, amenities: true, meetingRooms: true } });
  check("new office gets starter categories, amenities and a meeting room, and the location's city", office.inventoryCategories.length > 0 && office.assetCategories.length > 0 && office.amenities.length > 0 && office.meetingRooms.length === 1 && office.city === "Nagpur");

  const newAdmin = (n) => ({ officeId: office.id, mode: "new", name: `Smoke Admin ${n}`, email: `smoke-admin-${n}-${stamp}@example.test`, password: "Password123", phone: "", note: "" });
  // Two assignments at the same moment: exactly one may win.
  const race = await Promise.all([call(ownerC, "assignAdminAction", newAdmin("a")), call(ownerC, "assignAdminAction", newAdmin("b"))]);
  check("two simultaneous assignments: exactly one succeeds", race.filter((x) => x.ok).length === 1, JSON.stringify(race));
  const firstAssignment = await prisma.adminAssignment.findFirst({ where: { officeId: office.id, isActive: true }, include: { user: true } });
  check("new Admin has the ADMIN role and belongs to the office", firstAssignment?.user.systemRole === "ADMIN" && firstAssignment.user.officeId === office.id);
  r = await call(ownerC, "assignAdminAction", newAdmin("c"));
  check(`a second Admin is refused without "replace" (${r.error})`, !r.ok);
  r = await call(ownerC, "assignAdminAction", { ...newAdmin("d"), replace: "1" });
  check("replacing the Admin works", r.ok, r.error);
  const ended = await prisma.adminAssignment.findUnique({ where: { id: firstAssignment.id } });
  check("the previous assignment is kept as history", ended.isActive === false && !!ended.endedAt && ended.endedById === owner.id);
  check("still exactly one active Admin for the new office", (await prisma.adminAssignment.count({ where: { officeId: office.id, isActive: true } })) === 1);

  // Move the replaced Admin to the old office? It already has one → refused. Busy admins can't be picked either.
  r = await call(ownerC, "assignAdminAction", { officeId, mode: "existing", userId: firstAssignment.userId, note: "" });
  check(`an office that has an Admin can't get another (${r.error})`, !r.ok);
  r = await call(ownerC, "assignAdminAction", { officeId: office.id, mode: "existing", userId: admin.id, replace: "1", note: "" });
  check(`an Admin already running an office can't be assigned elsewhere (${r.error})`, !r.ok);

  // Deactivations
  r = await call(ownerC, "setLocationActiveAction", loc.id, false);
  check("Super Admin deactivates the location", r.ok, r.error);
  r = await call(ownerC, "assignAdminAction", { officeId: office.id, mode: "existing", userId: firstAssignment.userId, replace: "1", note: "" });
  check(`offices in an inactive location can't get an Admin (${r.error})`, !r.ok);
  r = await call(ownerC, "createOfficeAction", { locationId: loc.id, name: `Smoke Office 2 ${stamp}`, city: "", address: "" });
  check(`no new offices under an inactive location (${r.error})`, !r.ok);
  r = await call(ownerC, "setLocationActiveAction", loc.id, true);
  r = await call(ownerC, "setBrandActiveAction", brand.id, false);
  r = await call(ownerC, "createLocationAction", { brandId: brand.id, name: "Pune", city: "", state: "", country: "" });
  check(`no new locations under an inactive brand (${r.error})`, !r.ok);
  await call(ownerC, "setBrandActiveAction", brand.id, true);

  const current = await prisma.adminAssignment.findFirst({ where: { officeId: office.id, isActive: true } });
  r = await call(ownerC, "setAdminActiveAction", current.userId, false);
  const afterDeactivate = await prisma.adminAssignment.findUnique({ where: { id: current.id } });
  check("deactivating an Admin also unassigns them", r.ok && !afterDeactivate.isActive, r.error);
  r = await call(ownerC, "assignAdminAction", { officeId: office.id, mode: "existing", userId: firstAssignment.userId, note: "back" });
  check("an unassigned Admin can be assigned to an office without an Admin", r.ok, r.error);

  // ── Access control: every refusal below is enforced on the server ──
  const otherAdmin = await prisma.adminAssignment.findFirst({ where: { isActive: true, officeId: { not: officeId } }, include: { user: true } });
  const otherItem = await prisma.inventoryItem.findFirst({ where: { officeId: { not: officeId }, isActive: true } });
  const denied = async (label, cookie, name, ...args) => {
    const res = await call(cookie, name, ...args);
    check(`${label} (${res.error || "allowed!"})`, !res.ok, JSON.stringify(res));
  };
  await denied("admin cannot create a brand", adminC, "createBrandAction", { name: `Rogue ${stamp}`, code: "ROGUE", description: "" });
  await denied("admin cannot create an office", adminC, "createOfficeAction", { locationId: loc.id, name: `Rogue ${stamp}`, city: "", address: "" });
  await denied("admin cannot create another Admin", adminC, "assignAdminAction", { officeId, mode: "new", name: "R", email: `rogue2-${stamp}@example.test`, password: "Password123", replace: "1", phone: "", note: "" });
  await denied("admin cannot deactivate another Admin", adminC, "setAdminActiveAction", firstAssignment.userId, false);
  await denied("employee cannot unassign Admins", empC, "endAdminAssignmentAction", current.id);
  if (otherAdmin) await denied("admin cannot edit another office's admin", adminC, "updateEmployeeAction", otherAdmin.userId, { name: "Hacked", email: otherAdmin.user.email });
  if (otherItem) await denied("employee cannot use another office's item", empC, "recordUsageAction", { itemId: otherItem.id, quantity: 1 });
  await denied("employee cannot create items", empC, "createItemAction", { name: `Emp item ${stamp}`, categoryId: cat.id, unit: "Pieces", quantity: 1, minStockLevel: 0 });
  await denied("employee cannot approve bookings", empC, "approveBookingAction", booking.id);
  await denied("employee cannot add employees", empC, "createEmployeeAction", { name: "X", email: `x-${stamp}@example.test`, password: "Password123" });
  await denied("employee cannot assign assets", empC, "assignAssetAction", { assetId: asset.id, userId: emp.id, assignedAt: new Date().toISOString().slice(0, 10), conditionAtAssignment: "GOOD" });
  await denied("Super Admin has no office data to change", ownerC, "createItemAction", { name: `SA item ${stamp}`, categoryId: cat.id, unit: "Pieces", quantity: 1, minStockLevel: 0 });
  check("still exactly one active Admin for the office", (await prisma.adminAssignment.count({ where: { officeId, isActive: true } })) === 1);

  // A custom role that may assign assets of one category only (e.g. IT Support → laptops).
  const otherAssetCat = await prisma.assetCategory.findFirst({ where: { officeId, assignable: true, id: { not: lapCat.id } } });
  const assignPerm = await prisma.permission.findUnique({ where: { key: "assets.assign" } });
  const itRole = await prisma.customRole.create({ data: { officeId, name: `Smoke IT ${stamp}`, permissions: { create: [{ permissionId: assignPerm.id }] }, assetCategories: { create: [{ categoryId: lapCat.id }] } } });
  const itUser = await prisma.user.create({ data: { officeId, name: "Smoke IT", email: `smoke-it-${stamp}@example.test`, passwordHash: "x", customRoles: { create: [{ roleId: itRole.id }] } } });
  const itC = await cookieFor(itUser);
  r = await call(itC, "assignAssetAction", { assetId: asset.id, userId: emp.id, assignedAt: new Date().toISOString().slice(0, 10), conditionAtAssignment: "GOOD" });
  check("IT role assigns an asset in its category", r.ok, r.error);
  if (otherAssetCat) {
    const other = await prisma.asset.create({ data: { officeId, categoryId: otherAssetCat.id, name: "Smoke chair", assetTag: `SMC-${stamp}`.toUpperCase() } });
    await denied("IT role cannot assign assets outside its category", itC, "assignAssetAction", { assetId: other.id, userId: emp.id, assignedAt: new Date().toISOString().slice(0, 10), conditionAtAssignment: "GOOD" });
  }
  await denied("IT role cannot create employees", itC, "createEmployeeAction", { name: "X", email: `x2-${stamp}@example.test`, password: "Password123" });

  // ── Custom roles (Phase 6) ──
  const invCats = await prisma.inventoryCategory.findMany({ where: { officeId }, take: 2, orderBy: { id: "asc" } });
  r = await call(adminC, "createRoleAction", { name: `Smoke Driver ${stamp}`, description: "", permissions: ["meeting_rooms.view", "meeting_rooms.request"] });
  check("Admin creates a custom role from checkboxes", r.ok, r.error);
  const driverRole = await prisma.customRole.findFirst({ where: { officeId, name: `Smoke Driver ${stamp}` }, include: { permissions: { include: { permission: true } } } });
  check("role stored in the Admin's office with exactly those permissions", driverRole?.permissions.map((p) => p.permission.key).sort().join() === "meeting_rooms.request,meeting_rooms.view");
  r = await call(adminC, "createRoleAction", { name: `smoke driver ${stamp}`, description: "", permissions: ["meeting_rooms.view"] });
  check(`role names are unique per office (${r.error})`, !r.ok);
  r = await call(adminC, "createRoleAction", { name: `Bad ${stamp}`, description: "", permissions: ["system.everything"] });
  check(`unknown permissions are refused (${r.error})`, !r.ok);
  r = await call(adminC, "createRoleAction", { name: `Foreign cat ${stamp}`, description: "", permissions: ["inventory.view"], inventoryCategoryIds: [foreignCat.id] });
  check(`another office's category can't be used (${r.error})`, !r.ok);
  r = await call(adminC, "createRoleAction", { name: `Smoke HR ${stamp}`, description: "", permissions: ["roles.view", "roles.manage", "employees.view", "employees.edit", "inventory.view"], inventoryCategoryIds: [invCats[0].id] });
  check("Admin creates an HR role limited to one inventory category", r.ok, r.error);
  const hrRole = await prisma.customRole.findFirst({ where: { officeId, name: `Smoke HR ${stamp}` } });
  const hrUser = await prisma.user.create({ data: { officeId, name: "Smoke HR", email: `smoke-hr-${stamp}@example.test`, passwordHash: "x", customRoles: { create: [{ roleId: hrRole.id }] } } });
  const hrC = await cookieFor(hrUser);
  r = await call(hrC, "createRoleAction", { name: `HR made ${stamp}`, description: "", permissions: ["employees.view", "inventory.view"], inventoryCategoryIds: [invCats[0].id] });
  check("HR (roles.manage) creates a role within their own access", r.ok, r.error);
  await denied("HR cannot create a role with permissions they lack", hrC, "createRoleAction", { name: `HR esc ${stamp}`, description: "", permissions: ["assets.assign"] });
  await denied("HR cannot widen category access", hrC, "createRoleAction", { name: `HR wide ${stamp}`, description: "", permissions: ["inventory.view"] });
  if (invCats[1]) await denied("HR cannot grant a category they can't use", hrC, "createRoleAction", { name: `HR cat ${stamp}`, description: "", permissions: ["inventory.view"], inventoryCategoryIds: [invCats[1].id] });
  await denied("HR cannot edit a role that has more access than they do", hrC, "updateRoleAction", itRole.id, { name: itRole.name, description: "", permissions: ["employees.view"] });
  await denied("HR cannot assign a role with more access than they have", hrC, "updateEmployeeAction", emp.id, { name: emp.name, email: emp.email, roleIds: [itRole.id], rolesSubmitted: "1" });
  await denied("employee cannot create roles", empC, "createRoleAction", { name: `Emp ${stamp}`, description: "", permissions: ["meeting_rooms.view"] });
  await denied("Super Admin cannot create office roles", ownerC, "createRoleAction", { name: `SA ${stamp}`, description: "", permissions: ["meeting_rooms.view"] });

  // Deactivating a role removes its permissions immediately; a role in use can't be deleted.
  const openNow = await prisma.assetAssignment.findFirst({ where: { assetId: asset.id, returnedAt: null } });
  if (openNow) await call(adminC, "returnAssetAction", { assignmentId: openNow.id, returnedAt: new Date().toISOString().slice(0, 10), conditionAtReturn: "GOOD" });
  r = await call(adminC, "setRoleActiveAction", itRole.id, false);
  check("Admin deactivates a role", r.ok, r.error);
  await denied("people lose a deactivated role's permissions immediately", itC, "assignAssetAction", { assetId: asset.id, userId: emp.id, assignedAt: new Date().toISOString().slice(0, 10), conditionAtAssignment: "GOOD" });
  await denied("a role that people have can't be deleted", adminC, "deleteRoleAction", itRole.id);
  r = await call(adminC, "deleteRoleAction", driverRole.id);
  check("an unused role can be deleted", r.ok, r.error);

  // ── Deleting people: the login goes, the history stays ──
  const leaverEmail = `smoke-leaver-${stamp}@example.test`;
  const leaver = await prisma.user.create({ data: { officeId, name: "Smoke Leaver", email: leaverEmail, phone: "9999999999", passwordHash: "x", profile: { create: { employeeCode: `SL${stamp}`.toUpperCase() } }, customRoles: { create: [{ roleId: hrRole.id }] } } });
  const leaverC = await cookieFor(leaver);
  await prisma.meetingRoomBooking.create({ data: { officeId, roomId: room.id, userId: leaver.id, title: `Leaver ${stamp}`, date: new Date(`${date}T00:00:00Z`), startMinute: 1000, endMinute: 1030, status: "PENDING" } });
  await prisma.inventoryRequest.create({ data: { officeId, requesterId: leaver.id } });
  const deletePerm = await prisma.permission.findUnique({ where: { key: "employees.deactivate" } });
  await prisma.rolePermission.create({ data: { roleId: hrRole.id, permissionId: deletePerm.id } });
  await denied("a custom role that can deactivate still cannot delete", hrC, "deleteEmployeeAction", leaver.id);
  await denied("Super Admin cannot delete an office's employee", ownerC, "deleteEmployeeAction", leaver.id);
  await denied("Super Admin cannot delete an employee as if they were an Admin", ownerC, "deleteAdminAction", leaver.id);
  await denied("admin cannot delete themselves", adminC, "deleteEmployeeAction", admin.id);
  await denied("admin cannot delete an Admin", adminC, "deleteAdminAction", firstAssignment.userId);
  const otherOffice = await prisma.office.findFirst({ where: { id: { not: officeId } } });
  if (otherOffice) {
    const outsider = await prisma.user.create({ data: { officeId: otherOffice.id, name: "Smoke Outsider", email: `smoke-out-${stamp}@example.test`, passwordHash: "x" } });
    await denied("admin cannot delete another office's employee", adminC, "deleteEmployeeAction", outsider.id);
  }
  const loan = await prisma.assetAssignment.create({ data: { assetId: (await prisma.asset.create({ data: { officeId, categoryId: lapCat.id, name: "Leaver laptop", assetTag: `SML-${stamp}`.toUpperCase() } })).id, userId: leaver.id, assignedById: admin.id, assignedAt: new Date(), conditionAtAssignment: "GOOD" } });
  await denied("someone who still has an asset cannot be deleted", adminC, "deleteEmployeeAction", leaver.id);
  await prisma.assetAssignment.update({ where: { id: loan.id }, data: { returnedAt: new Date() } });
  r = await call(adminC, "deleteEmployeeAction", leaver.id);
  check("Admin deletes an employee", r.ok, r.error);
  const gone = await prisma.user.findUnique({ where: { id: leaver.id }, include: { profile: true, customRoles: true, assetAssignments: true, bookings: true, inventoryRequests: true } });
  check("login and personal details are erased", gone.deletedAt && !gone.isActive && gone.email === null && gone.phone === null && !gone.passwordHash && !gone.profile && !gone.customRoles.length);
  check("history stays under their name", gone.name === "Smoke Leaver" && gone.assetAssignments.length === 1);
  check("open requests are withdrawn", gone.bookings[0].status === "CANCELLED" && gone.inventoryRequests[0].status === "CANCELLED");
  await denied("a deleted person is signed out", leaverC, "createRoleAction", { name: `Ghost ${stamp}`, description: "", permissions: ["employees.view"] });
  await denied("a deleted person cannot be re-activated", adminC, "setEmployeeActiveAction", leaver.id, true);
  await denied("a deleted person cannot be deleted again", adminC, "deleteEmployeeAction", leaver.id);
  r = await call(adminC, "createEmployeeAction", { name: "Smoke Rehire", email: leaverEmail, password: "Password123" });
  check("the email can be used for a new account", r.ok, r.error);

  const spareOffice = await prisma.office.create({ data: { name: `Smoke delete ${stamp}`, locationId: loc.id } });
  r = await call(ownerC, "assignAdminAction", { officeId: spareOffice.id, mode: "new", name: "Smoke Old Admin", email: `smoke-old-admin-${stamp}@example.test`, password: "Password123", phone: "", note: "" });
  const oldAdmin = await prisma.adminAssignment.findFirst({ where: { officeId: spareOffice.id, isActive: true } });
  check("temporary Admin created", r.ok && !!oldAdmin, r.error);
  r = await call(ownerC, "deleteAdminAction", oldAdmin.userId);
  const goneAdmin = await prisma.user.findUnique({ where: { id: oldAdmin.userId }, include: { adminAssignments: true } });
  check("Super Admin deletes an Admin, which frees the office", r.ok && !!goneAdmin.deletedAt && goneAdmin.adminAssignments.every((a) => !a.isActive), r.error);
  await denied("a deleted Admin cannot be assigned again", ownerC, "assignAdminAction", { officeId: spareOffice.id, mode: "existing", userId: oldAdmin.userId, note: "" });

  // ── Travel Booking is switched off ──
  r = await call(empC, "requestCarAction", { purpose: "x", pickupLocation: "a", dropLocation: "b", date, startTime: "10:00", endTime: "11:00", passengers: 1 });
  check("car booking actions are switched off", !r.ok && /coming soon/i.test(r.error || ""), JSON.stringify(r));

  // ── Audit trail kept writing to the renamed table ──
  check("audit log entries written", (await prisma.auditLog.count({ where: { createdAt: { gte: new Date(Date.now() - 10 * 60 * 1000) } } })) >= 5);
} finally {
  await prisma.$disconnect();
}

console.log(`\n${checks - failures.length}/${checks} checks passed`);
if (failures.length) {
  console.log(failures.map((f) => `  ✗ ${f}`).join("\n"));
  process.exitCode = 1;
}
