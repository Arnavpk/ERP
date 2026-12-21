// Page smoke test against a RUNNING app (npm run build && npm start, or npm run dev):
//
//   node tests/smoke.mjs [baseUrl]        default http://localhost:3000
//
// Signs session cookies for a real Super Admin, office Admin and employee from the database
// (uses SESSION_SECRET + DATABASE_URL from .env), opens every page each of them can reach and
// fails on any server error. Also checks that hidden pages redirect and that cross-office ids 404.
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { buildDbConfig } from "../src/lib/db-config.mjs";
import { signSession, SESSION_COOKIE } from "../src/lib/jwt.js";

const BASE = process.argv[2] || "http://localhost:3000";
const { pool } = buildDbConfig();
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const failures = [];
let checks = 0;

async function cookieFor(user) {
  return `${SESSION_COOKIE}=${await signSession({ userId: user.id, sessionVersion: user.sessionVersion })}`;
}

async function get(who, cookie, path, { expect = [200], contains, lacks } = {}) {
  checks += 1;
  const res = await fetch(BASE + path, { headers: { cookie }, redirect: "manual" });
  const body = res.status === 200 ? await res.text() : "";
  const location = res.headers.get("location") || "";
  const ok =
    expect.includes(res.status) &&
    !/Application error|Internal Server Error/i.test(body) &&
    (!contains || body.includes(contains) || location.includes(contains)) &&
    (!lacks || !lacks.some((l) => body.includes(l)));
  console.log(`${ok ? "✓" : "✗"} ${who.padEnd(9)} ${String(res.status).padEnd(3)} ${path}${location ? ` → ${location}` : ""}`);
  if (!ok) failures.push(`${who} ${path}: got ${res.status}${location ? ` → ${location}` : ""}`);
}

const DENIED = { expect: [307, 308], contains: "/dashboard" };
const nav = (href) => `href="${href}"`;
let tempRoleId, tempUserId;

try {
  const owner = await prisma.user.findFirst({ where: { systemRole: "SUPER_ADMIN", isActive: true } });
  const assignment = await prisma.adminAssignment.findFirst({ where: { isActive: true, user: { isActive: true }, office: { inventoryItems: { some: {} } } }, include: { user: true } });
  const admin = assignment.user;
  const officeId = admin.officeId;
  const employee = await prisma.user.findFirst({ where: { systemRole: "USER", isActive: true, officeId, customRoles: { some: { role: { name: "Employee" } } } } });
  const item = await prisma.inventoryItem.findFirst({ where: { officeId } });
  const asset = await prisma.asset.findFirst({ where: { officeId } });
  const otherItem = await prisma.inventoryItem.findFirst({ where: { officeId: { not: officeId } } });
  const otherAsset = await prisma.asset.findFirst({ where: { officeId: { not: officeId } } });

  // A custom role made for this run: IT Support who may view/assign assets of ONE category only.
  const itCat = await prisma.assetCategory.findFirst({ where: { officeId, assets: { some: { isActive: true } } } });
  const otherCatAsset = await prisma.asset.findFirst({ where: { officeId, categoryId: { not: itCat.id } } });
  const perms = await prisma.permission.findMany({ where: { key: { in: ["assets.view", "assets.assign"] } } });
  const tempRole = await prisma.customRole.create({
    data: { officeId, name: `Smoke IT Support ${Date.now()}`, permissions: { create: perms.map((p) => ({ permissionId: p.id })) }, assetCategories: { create: [{ categoryId: itCat.id }] } },
  });
  tempRoleId = tempRole.id;
  const it = await prisma.user.create({
    data: { officeId, name: "Smoke IT", email: `smoke-it-${Date.now()}@example.test`, passwordHash: "x", customRoles: { create: [{ roleId: tempRole.id }] } },
  });
  tempUserId = it.id;
  const itAsset = await prisma.asset.findFirst({ where: { officeId, categoryId: itCat.id } });

  const [ownerC, adminC, empC, itC] = await Promise.all([owner, admin, employee, it].map(cookieFor));

  // ── Office Admin: every office page, nothing organization-wide.
  for (const p of ["/inventory", "/inventory?stock=attention", "/inventory?category=archived", `/inventory/${item.id}`, "/inventory/requests", "/inventory/requests?tab=review", "/inventory/requests?tab=review&status=closed", "/inventory/categories", "/inventory/excel", "/assets", "/assets/assignments", "/assets/assignments?due=overdue", "/assets/history", "/assets/history?type=TRANSFERRED", "/assets/categories", `/assets/${asset.id}`, "/boardroom", "/boardroom/availability", "/boardroom/history", "/boardroom/history?when=past", "/meeting-rooms", "/boardroom/book", "/boardroom/book?attendees=3&start=10:00&end=11:00", "/my-requests", "/my-assets", "/employees", `/employees?role=${tempRole.id}`, "/roles", "/roles/permissions", `/employees/${employee.id}`, `/employees/${admin.id}`, "/employees?page=2", "/settings", "/account", "/notifications", "/travel"]) {
    await get("admin", adminC, p);
  }
  await get("admin", adminC, "/dashboard", { contains: nav("/inventory/excel"), lacks: [nav("/global/brands"), nav("/admins"), nav("/audit-logs")] });
  for (const t of ["usage", "usage-by-employee", "usage-by-category", "stock-levels", "stock-transactions", "low-stock", "asset-allocation", "asset-maintenance", "boardroom", "activity"]) {
    await get("admin", adminC, `/reports?type=${t}`);
  }
  await get("admin", adminC, "/api/reports/export?type=stock-levels");
  await get("admin", adminC, "/boardroom?tab=all", { expect: [307, 308], contains: "/boardroom/history" });
  await get("admin", adminC, "/cars", { expect: [307, 308], contains: "/travel" });
  for (const p of ["/global/brands", "/global/locations", "/global/offices", "/global/admin-assignments", "/admins", "/users", "/communication/smtp", "/communication/whatsapp"]) await get("admin", adminC, p, DENIED);
  await get("admin", adminC, "/audit-logs", DENIED);
  if (otherItem) await get("admin", adminC, `/inventory/${otherItem.id}`, { expect: [404] });
  const otherPerson = await prisma.user.findFirst({ where: { officeId: { not: officeId }, systemRole: "USER" } });
  if (otherPerson) await get("admin", adminC, `/employees/${otherPerson.id}`, { expect: [404] });
  if (otherAsset) await get("admin", adminC, `/assets/${otherAsset.id}`, { expect: [404] });

  // ── Employee (migrated "Employee" role: view/request inventory, book rooms).
  for (const p of ["/inventory", "/inventory?tab=history", "/inventory/requests", "/my-assets", "/boardroom/book", "/my-requests", "/account", "/notifications", "/travel"]) {
    await get("employee", empC, p);
  }
  await get("employee", empC, "/dashboard", { contains: nav("/boardroom/book"), lacks: [nav("/employees"), nav("/reports"), nav("/settings"), nav("/assets")] });
  await get("employee", empC, "/car-booking", { expect: [307, 308], contains: "/travel" });
  for (const p of ["/inventory/categories", "/inventory/excel", "/assets/assignments", "/assets/history", "/assets/categories", "/employees", "/roles", "/roles/permissions", "/assets", `/assets/${asset.id}`, "/reports", "/settings", "/boardroom", "/boardroom/availability", "/boardroom/history", "/meeting-rooms", "/communication/smtp", "/global/offices", "/global/admin-assignments", "/admins", "/audit-logs"]) await get("employee", empC, p, DENIED);
  await get("employee", empC, "/api/reports/export?type=stock-levels", { expect: [403] });

  // ── Custom role limited to one asset category.
  await get("it", itC, "/assets");
  await get("it", itC, "/assets/assignments");
  await get("it", itC, "/assets/history");
  await get("it", itC, "/assets/categories", DENIED);
  await get("it", itC, "/dashboard", { contains: nav("/assets"), lacks: [nav("/inventory"), nav("/employees")] });
  if (itAsset) await get("it", itC, `/assets/${itAsset.id}`);
  if (otherCatAsset) await get("it", itC, `/assets/${otherCatAsset.id}`, { expect: [404] });
  for (const p of ["/inventory", "/inventory/requests", "/inventory/excel", "/meeting-rooms", "/boardroom/book", "/employees", "/reports", "/roles"]) await get("it", itC, p, DENIED);

  // ── Super Admin: organization pages only.
  for (const p of ["/global/brands", "/global/brands?status=inactive", "/global/locations", `/global/locations?brand=1`, "/global/offices", "/global/offices?admin=none", "/global/admin-assignments", "/global/admin-assignments?show=all", `/global/admin-assignments?office=${officeId}`, "/admins", "/admins?assigned=no", "/users", "/users?kind=ADMIN", `/users?office=${officeId}`, "/audit-logs", "/audit-logs?office=none", "/communication/smtp", "/communication/whatsapp", "/account", "/notifications", "/reports", "/reports?type=activity", `/reports?type=stock-levels&office=${officeId}`]) {
    await get("owner", ownerC, p);
  }
  await get("owner", ownerC, "/dashboard", { contains: nav("/global/admin-assignments"), lacks: [nav("/inventory"), nav("/employees")] });
  await get("owner", ownerC, "/communication", { expect: [307, 308], contains: "/communication/smtp" });
  await get("owner", ownerC, "/offices", { expect: [307, 308], contains: "/global/offices" });
  await get("owner", ownerC, "/api/reports/export?type=stock-levels");
  for (const p of ["/inventory", "/inventory/requests", "/inventory/categories", "/inventory/excel", "/assets", "/assets/assignments", "/assets/history", "/assets/categories", "/employees", "/roles", "/settings", "/boardroom", "/boardroom/history", "/meeting-rooms", "/boardroom/book", "/my-assets"]) await get("owner", ownerC, p, { expect: [307, 308], contains: "/dashboard" });

  // Signed out.
  await get("anon", "", "/dashboard", { expect: [307, 308], contains: "/login" });
  await get("anon", "", "/login");
} finally {
  if (tempUserId) {
    await prisma.userCustomRole.deleteMany({ where: { userId: tempUserId } });
    await prisma.user.delete({ where: { id: tempUserId } }).catch(() => {});
  }
  if (tempRoleId) await prisma.customRole.delete({ where: { id: tempRoleId } }).catch(() => {});
  await prisma.$disconnect();
}

console.log(`\n${checks - failures.length}/${checks} checks passed`);
if (failures.length) {
  console.log(failures.map((f) => `  ✗ ${f}`).join("\n"));
  process.exitCode = 1;
}
