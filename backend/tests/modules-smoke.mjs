// Module smoke test (Phases 8–11) against a RUNNING production build: inventory requests,
// categories and Excel, asset transfer, meeting rooms and communication settings. Calls the real
// server actions over HTTP as an Admin, an employee and the Super Admin, then checks the database.
//
//   node tests/modules-smoke.mjs [baseUrl]     default http://localhost:3000
//
// WRITES TEST DATA. Use a disposable database only.
import ExcelJS from "exceljs";
import net from "node:net";
import http from "node:http";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { buildDbConfig } from "../src/lib/db-config.mjs";
import { BASE, call, cookieFor, makeChecker, plain } from "./helpers/http.mjs";

const { pool } = buildDbConfig();
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
const { check, report } = makeChecker();
const qty = async (id) => Number((await prisma.inventoryItem.findUnique({ where: { id } })).quantity);

try {
  const assignment = await prisma.adminAssignment.findFirst({ where: { isActive: true, office: { inventoryItems: { some: {} } } }, include: { user: true }, orderBy: { id: "asc" } });
  const admin = assignment.user;
  const officeId = admin.officeId;
  const emp = await prisma.user.findFirst({ where: { officeId, systemRole: "USER", isActive: true, customRoles: { some: { role: { name: "Employee", isActive: true } } } } });
  const owner = await prisma.user.findFirst({ where: { systemRole: "SUPER_ADMIN" } });
  const [adminC, empC, ownerC] = await Promise.all([admin, emp, owner].map(cookieFor));
  const stamp = Date.now().toString(36);
  const code = `S${stamp.slice(-6)}`.toUpperCase();
  const denied = async (label, cookie, name, ...args) => {
    const res = await call(cookie, name, ...args);
    check(`${label} (${res.error || "allowed!"})`, !res.ok, JSON.stringify(res));
    return res;
  };
  let r;

  // ═══════════════ Phase 8: inventory ═══════════════
  r = await call(adminC, "createInventoryCategoryAction", { name: `Smoke Cat ${stamp}`, code, description: "", sortOrder: 50 });
  check("Admin creates an inventory category", r.ok, r.error);
  const cat = await prisma.inventoryCategory.findFirst({ where: { officeId, code } });
  await denied("category codes are unique in the office", adminC, "createInventoryCategoryAction", { name: `Other ${stamp}`, code: code.toLowerCase(), description: "", sortOrder: 0 });
  await denied("employee cannot create categories", empC, "createInventoryCategoryAction", { name: `Emp ${stamp}`, code: "EMPX", description: "", sortOrder: 0 });

  r = await call(adminC, "createItemAction", { name: `Smoke pens ${stamp}`, categoryId: cat.id, unit: "Pieces", quantity: 10, minStockLevel: 2 });
  check("Admin adds an item to the new category", r.ok, r.error);
  const item = await prisma.inventoryItem.findFirst({ where: { officeId, name: `Smoke pens ${stamp}` } });
  check("item gets a generated code from the category code", item?.itemCode === `${code}-0001`, item?.itemCode);

  r = await call(empC, "createInventoryRequestAction", plain({ purpose: "Smoke", lines: [{ itemId: item.id, quantity: 4 }] }));
  check("employee requests 4 items", r.ok, r.error);
  const req = await prisma.inventoryRequest.findFirst({ where: { requesterId: emp.id, items: { some: { itemId: item.id } } }, include: { items: true } });
  check("request stored as PENDING in the office, stock untouched", req?.status === "PENDING" && req.officeId === officeId && (await qty(item.id)) === 10);
  const foreignItem = await prisma.inventoryItem.findFirst({ where: { officeId: { not: officeId }, isActive: true } });
  if (foreignItem) await denied("employee cannot request another office's item", empC, "createInventoryRequestAction", plain({ lines: [{ itemId: foreignItem.id, quantity: 1 }] }));
  await denied("employee cannot issue requests", empC, "issueInventoryRequestAction", req.id, plain({}));
  await denied("Admin cannot issue more than was asked", adminC, "issueInventoryRequestAction", req.id, plain({ [req.items[0].id]: 5 }));

  r = await call(adminC, "issueInventoryRequestAction", req.id, plain({ [req.items[0].id]: 3 }));
  check("Admin issues 3 of 4", r.ok, r.error);
  let after = await prisma.inventoryRequest.findUnique({ where: { id: req.id }, include: { items: true } });
  check("request is partly issued and stock fell to 7", after.status === "PARTIALLY_ISSUED" && (await qty(item.id)) === 7, `${after.status} ${await qty(item.id)}`);
  check("an ISSUE transaction links to the request line", (await prisma.inventoryTransaction.count({ where: { itemId: item.id, type: "ISSUE", requestItemId: req.items[0].id } })) === 1);

  r = await call(adminC, "returnInventoryItemAction", req.items[0].id, 1, "Unused");
  check("Admin records 1 returned", r.ok, r.error);
  check("stock back to 8 with a RETURN transaction", (await qty(item.id)) === 8 && (await prisma.inventoryTransaction.count({ where: { itemId: item.id, type: "RETURN" } })) === 1);
  await denied("cannot return more than is out", adminC, "returnInventoryItemAction", req.items[0].id, 5, "");
  await denied("employee cannot record returns", empC, "returnInventoryItemAction", req.items[0].id, 1, "");

  r = await call(adminC, "rejectInventoryRequestAction", req.id, "Out of budget");
  after = await prisma.inventoryRequest.findUnique({ where: { id: req.id } });
  check("a partly issued request is closed with what was given", r.ok && after.status === "ISSUED", r.error || after.status);

  r = await call(empC, "createInventoryRequestAction", plain({ lines: [{ itemId: item.id, quantity: 2 }] }));
  const req2 = await prisma.inventoryRequest.findFirst({ where: { requesterId: emp.id, status: "PENDING", items: { some: { itemId: item.id } } } });
  r = await call(empC, "cancelInventoryRequestAction", req2.id);
  check("employee cancels their own pending request", r.ok && (await prisma.inventoryRequest.findUnique({ where: { id: req2.id } })).status === "CANCELLED", r.error);

  await denied("a category with active items can't be deactivated", adminC, "setInventoryCategoryActiveAction", cat.id, false);

  // Excel: export straight from the database, edit, check (nothing saved), apply.
  let res = await fetch(`${BASE}/api/inventory/export`, { headers: { cookie: adminC } });
  check("Admin downloads the inventory workbook", res.status === 200 && /spreadsheetml/.test(res.headers.get("content-type") || ""), String(res.status));
  const buf = Buffer.from(await res.arrayBuffer());
  check("export is recorded in the history", (await prisma.inventoryImportLog.count({ where: { officeId, direction: "EXPORT", createdAt: { gte: new Date(Date.now() - 60000) } } })) >= 1);
  res = await fetch(`${BASE}/api/inventory/export`, { headers: { cookie: empC } });
  check("employees can't download the workbook", res.status === 403, String(res.status));

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.getWorksheet("Items");
  const headers = ws.getRow(1).values;
  const col = (h) => headers.indexOf(h);
  let smokeRow;
  ws.eachRow((row, n) => {
    if (n > 1 && row.getCell(col("Item Code")).value === item.itemCode) smokeRow = row;
  });
  check("the exported sheet contains the new item with live stock", !!smokeRow && Number(smokeRow.getCell(col("Available Qty")).value) === 8);
  smokeRow.getCell(col("Available Qty")).value = 20;
  const add = (vals) => {
    const row = ws.addRow([]);
    for (const [h, v] of Object.entries(vals)) row.getCell(col(h)).value = v;
  };
  add({ "Item Name": `Smoke glue ${stamp}`, Category: cat.name, Unit: "Pieces", "Available Qty": 6, "Min Stock": 1 });
  add({ "Item Name": `Smoke bad ${stamp}`, Category: "No such category", Unit: "Pieces", "Available Qty": 1 });
  add({ "Item Name": `Smoke neg ${stamp}`, Category: cat.code, Unit: "Pieces", "Available Qty": -3 });
  const edited = Buffer.from(await wb.xlsx.writeBuffer());
  const upload = (mode) => {
    const fd = new FormData();
    fd.append("file", new Blob([edited]), "smoke-import.xlsx");
    fd.append("mode", mode);
    return fd;
  };
  r = await call(adminC, "importInventoryAction", upload("check"));
  check("check mode reports 1 new, 1 updated, 2 failed", r.ok && r.summary.created === 1 && r.summary.updated === 1 && r.summary.failed === 2, JSON.stringify(r.summary || r.error));
  check("check mode saves nothing", (await qty(item.id)) === 8 && !(await prisma.inventoryItem.findFirst({ where: { name: `Smoke glue ${stamp}` } })));
  await denied("employees can't import", empC, "importInventoryAction", upload("check"));

  r = await call(adminC, "importInventoryAction", upload("apply"));
  check("apply imports the valid rows", r.ok && r.applied, r.error);
  const glue = await prisma.inventoryItem.findFirst({ where: { officeId, name: `Smoke glue ${stamp}` } });
  check("stock set to 20 through an Excel ADJUSTMENT", (await qty(item.id)) === 20 && (await prisma.inventoryTransaction.count({ where: { itemId: item.id, type: "ADJUSTMENT", importLogId: { not: null } } })) === 1);
  check("new item created with opening stock 6 and a code", glue && Number(glue.quantity) === 6 && glue.itemCode === `${code}-0002`, glue?.itemCode);
  const log = await prisma.inventoryImportLog.findFirst({ where: { officeId, direction: "IMPORT" }, orderBy: { id: "desc" } });
  check("import history records a partial import with its errors", log?.status === "PARTIAL" && log.createdCount === 1 && log.updatedCount === 1 && log.failedCount === 2 && Array.isArray(log.errors));
  r = await call(adminC, "importInventoryAction", upload("check"));
  check("re-checking the same file finds nothing new (no duplicates)", r.ok && r.summary.created === 0 && r.summary.updated === 0, JSON.stringify(r.summary || r.error));

  // ═══════════════ Phase 9: assets ═══════════════
  const today = new Date().toISOString().slice(0, 10);
  r = await call(adminC, "createAssetCategoryAction", { name: `Smoke Keys ${stamp}`, group: "GENERAL", sortOrder: 0 });
  check("Admin creates a location-only asset category", r.ok, r.error);
  const keysCat = await prisma.assetCategory.findFirst({ where: { officeId, name: `Smoke Keys ${stamp}` } });
  check("unticked 'assignable' is stored as false", keysCat?.assignable === false);
  await denied("asset category names are unique", adminC, "createAssetCategoryAction", { name: `smoke keys ${stamp}`, group: "IT", assignable: "on" });
  await denied("employee cannot create asset categories", empC, "createAssetCategoryAction", { name: `Emp ${stamp}`, group: "IT", assignable: "on" });

  const lapCat = await prisma.assetCategory.findFirst({ where: { officeId, assignable: true, isActive: true } });
  r = await call(adminC, "createAssetAction", { name: "Smoke transfer laptop", categoryId: lapCat.id, assetTag: `SMT-${stamp}`, condition: "GOOD", status: "AVAILABLE" });
  const asset = await prisma.asset.findFirst({ where: { officeId, assetTag: `SMT-${stamp}`.toUpperCase() } });
  const emp2 = await prisma.user.findFirst({ where: { officeId, isActive: true, systemRole: "USER", id: { not: emp.id } } });
  r = await call(adminC, "assignAssetAction", { assetId: asset.id, userId: emp.id, assignedAt: today, conditionAtAssignment: "GOOD" });
  check("Admin assigns the laptop to an employee", r.ok, r.error);
  const first = await prisma.assetAssignment.findFirst({ where: { assetId: asset.id, returnedAt: null } });
  await denied("cannot transfer to the person who already has it", adminC, "transferAssetAction", { assignmentId: first.id, toUserId: emp.id, transferredAt: today, condition: "GOOD" });
  await denied("employee cannot transfer assets", empC, "transferAssetAction", { assignmentId: first.id, toUserId: emp2.id, transferredAt: today, condition: "GOOD" });
  r = await call(adminC, "transferAssetAction", { assignmentId: first.id, toUserId: emp2.id, transferredAt: today, condition: "DAMAGED", notes: "Moved teams" });
  check("Admin transfers the laptop to another employee", r.ok, r.error);
  const closed = await prisma.assetAssignment.findUnique({ where: { id: first.id } });
  const second = await prisma.assetAssignment.findFirst({ where: { assetId: asset.id, returnedAt: null } });
  const a2 = await prisma.asset.findUnique({ where: { id: asset.id } });
  check("old assignment kept as history, new one linked to it", !!closed.returnedAt && second?.userId === emp2.id && second.transferredFromId === first.id);
  check("asset stays assigned and its condition is updated", a2.status === "ASSIGNED" && a2.condition === "DAMAGED");
  check("TRANSFERRED event recorded", (await prisma.assetEvent.count({ where: { assetId: asset.id, type: "TRANSFERRED" } })) === 1);
  await denied("a closed assignment can't be transferred again", adminC, "transferAssetAction", { assignmentId: first.id, toUserId: emp.id, transferredAt: today, condition: "GOOD" });

  // A custom role that may transfer laptops only.
  const transferPerm = await prisma.permission.findUnique({ where: { key: "assets.transfer" } });
  const otherCat = await prisma.assetCategory.findFirst({ where: { officeId, assignable: true, isActive: true, id: { not: lapCat.id } } });
  const itRole = await prisma.customRole.create({ data: { officeId, name: `Smoke IT transfer ${stamp}`, permissions: { create: [{ permissionId: transferPerm.id }] }, assetCategories: { create: [{ categoryId: otherCat.id }] } } });
  const it = await prisma.user.create({ data: { officeId, name: "Smoke IT T", email: `smoke-itt-${stamp}@example.test`, passwordHash: "x", customRoles: { create: [{ roleId: itRole.id }] } } });
  const itC = await cookieFor(it);
  await denied("a role limited to another category can't transfer this laptop", itC, "transferAssetAction", { assignmentId: second.id, toUserId: emp.id, transferredAt: today, condition: "GOOD" });
  await prisma.roleAssetCategory.updateMany({ where: { roleId: itRole.id }, data: { categoryId: lapCat.id } });
  r = await call(itC, "transferAssetAction", { assignmentId: second.id, toUserId: emp.id, transferredAt: today, condition: "GOOD" });
  check("the same role can transfer once its category is Laptops", r.ok, r.error);
  await denied("a category with active assets can't be deactivated", adminC, "setAssetCategoryActiveAction", lapCat.id, false);
  const open2 = await prisma.assetAssignment.findFirst({ where: { assetId: asset.id, returnedAt: null } });
  await call(adminC, "returnAssetAction", { assignmentId: open2.id, returnedAt: today, conditionAtReturn: "GOOD" });
  await prisma.userCustomRole.deleteMany({ where: { userId: it.id } });
  await prisma.user.update({ where: { id: it.id }, data: { isActive: false } });

  // ═══════════════ Phase 10: meeting rooms ═══════════════
  r = await call(adminC, "createAmenityAction", { name: `Smoke Screen ${stamp}`, sortOrder: 0 });
  check("Admin adds a facility", r.ok, r.error);
  await call(adminC, "createAmenityAction", { name: `Smoke Board ${stamp}`, sortOrder: 1 });
  const screen = await prisma.amenity.findFirst({ where: { officeId, name: `Smoke Screen ${stamp}` } });
  const board = await prisma.amenity.findFirst({ where: { officeId, name: `Smoke Board ${stamp}` } });
  await denied("facility names are unique", adminC, "createAmenityAction", { name: `smoke screen ${stamp}` });
  const allDays = [0, 1, 2, 3, 4, 5, 6];
  const roomForm = (name, capacity, amenityIds) => ({ name, capacity, location: "", openTime: "07:00", closeTime: "21:00", workingDays: allDays, amenityIds, isActive: "on", notice: "" });
  const names = { A: `Smoke A ${stamp}`, B: `Smoke B ${stamp}`, C: `Smoke C ${stamp}` };
  r = await call(adminC, "createMeetingRoomAction", roomForm(names.A, 4, [screen.id]));
  check("Admin adds Room A (4 seats, screen)", r.ok, r.error);
  await call(adminC, "createMeetingRoomAction", roomForm(names.B, 8, [screen.id, board.id]));
  await call(adminC, "createMeetingRoomAction", roomForm(names.C, 15, [screen.id, board.id]));
  const rooms = Object.fromEntries(await Promise.all(Object.entries(names).map(async ([k, n]) => [k, await prisma.meetingRoom.findFirst({ where: { officeId, name: n }, include: { amenities: true } })])));
  check("rooms stored with their facilities", rooms.A?.amenities.length === 1 && rooms.B?.amenities.length === 2 && rooms.C?.capacity === 15);
  await denied("room names are unique in the office", adminC, "createMeetingRoomAction", roomForm(names.A.toLowerCase(), 4, []));
  await denied("employees cannot create rooms", empC, "createMeetingRoomAction", roomForm(`Emp room ${stamp}`, 4, []));
  const foreignAmenity = await prisma.amenity.findFirst({ where: { officeId: { not: officeId } } });
  if (foreignAmenity) await denied("another office's facility can't be used", adminC, "createMeetingRoomAction", roomForm(`Foreign ${stamp}`, 4, [foreignAmenity.id]));

  // Other rooms in the office must not interfere with the expected recommendation.
  const others = await prisma.meetingRoom.findMany({ where: { officeId, isActive: true, id: { notIn: Object.values(rooms).map((x) => x.id) }, capacity: { lte: 15 } } });
  await prisma.meetingRoom.updateMany({ where: { id: { in: others.map((o) => o.id) } }, data: { isActive: false } });
  try {
    let day;
    for (let d = 3; d < 60 && !day; d++) {
      const cand = new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
      if (!(await prisma.meetingRoomBooking.count({ where: { officeId, date: new Date(`${cand}T00:00:00Z`), status: { in: ["PENDING", "APPROVED"] } } }))) day = cand;
    }
    const recommendedOn = async (qs) => {
      const html = await (await fetch(`${BASE}/boardroom/book?date=${day}&${qs}`, { headers: { cookie: empC } })).text();
      const i = html.indexOf("Recommended");
      if (i < 0) return null;
      const before = html.slice(0, i);
      const m = [...before.matchAll(/<p class="font-semibold">([^<]+)<\/p>/g)].pop();
      return m?.[1] || null;
    };
    check("3 attendees → the smallest room that fits (Room A)", (await recommendedOn("start=10:00&end=11:00&attendees=3")) === names.A, await recommendedOn("start=10:00&end=11:00&attendees=3"));
    check("6 attendees → Room B", (await recommendedOn("start=10:00&end=11:00&attendees=6")) === names.B);
    check("3 attendees needing a whiteboard → Room B", (await recommendedOn(`start=10:00&end=11:00&attendees=3&amenity=${board.id}`)) === names.B);
    check("20 attendees → nothing recommended", (await recommendedOn("start=10:00&end=11:00&attendees=20")) === null);

    const book = (cookie, room, extra = {}) => call(cookie, "requestBookingAction", { roomId: room.id, date: day, startTime: "10:00", endTime: "11:00", title: `Smoke meet ${stamp}`, attendees: 3, ...extra });
    await denied("a room without the requested facility is refused", empC, "requestBookingAction", { roomId: rooms.A.id, amenityIds: [board.id], date: day, startTime: "10:00", endTime: "11:00", title: "x", attendees: 3 });
    await denied("more attendees than seats is refused", empC, "requestBookingAction", { roomId: rooms.A.id, date: day, startTime: "10:00", endTime: "11:00", title: "x", attendees: 6 });
    r = await book(empC, rooms.A, { amenityIds: [screen.id] });
    check("employee requests Room A with the screen", r.ok, r.error);
    const bA = await prisma.meetingRoomBooking.findFirst({ where: { roomId: rooms.A.id, date: new Date(`${day}T00:00:00Z`) }, include: { requestedAmenities: true } });
    check("requested facility stored on the booking", bA?.requestedAmenities.length === 1);
    r = await book(adminC, rooms.A);
    check("a second person can request the same slot (pending)", r.ok, r.error);
    const bA2 = await prisma.meetingRoomBooking.findFirst({ where: { roomId: rooms.A.id, userId: admin.id, date: new Date(`${day}T00:00:00Z`) } });
    r = await call(adminC, "approveBookingAction", bA.id);
    check("Admin approves the first request", r.ok, r.error);
    const after2 = await prisma.meetingRoomBooking.findUnique({ where: { id: bA2.id } });
    check("the overlapping request is rejected automatically", after2.status === "REJECTED");
    check("approval and automatic rejection are both recorded", (await prisma.meetingBookingApproval.count({ where: { bookingId: bA.id, action: "APPROVED", actorId: admin.id } })) === 1 && (await prisma.meetingBookingApproval.count({ where: { bookingId: bA2.id, action: "REJECTED" } })) === 1);
    await denied("the same slot can't be approved twice", adminC, "approveBookingAction", bA2.id);
    check("now Room A is booked, so 3 attendees → Room B", (await recommendedOn("start=10:00&end=11:00&attendees=3")) === names.B);
    let dbRefused = false;
    try {
      await prisma.meetingRoomBooking.create({ data: { officeId, roomId: rooms.A.id, userId: admin.id, title: "raw", date: new Date(`${day}T00:00:00Z`), startMinute: 630, endMinute: 690, status: "APPROVED" } });
    } catch {
      dbRefused = true;
    }
    check("the database itself refuses an overlapping approved booking", dbRefused);

    r = await call(adminC, "updateBookingAction", bA.id, { roomId: rooms.C.id, date: day, startTime: "10:00", endTime: "11:00", title: `Smoke meet ${stamp}`, attendees: 3 });
    check("Admin moves the booking to Room C", r.ok, r.error);
    check("move recorded as an UPDATED decision", (await prisma.meetingRoomBooking.findUnique({ where: { id: bA.id } })).roomId === rooms.C.id && (await prisma.meetingBookingApproval.count({ where: { bookingId: bA.id, action: "UPDATED" } })) === 1);
    r = await call(adminC, "blockTimeAction", { roomId: rooms.C.id, date: day, startTime: "10:30", endTime: "12:00", title: "Overlap" });
    check("blocking a room over an approved booking is refused", !r.ok, JSON.stringify(r));

    r = await call(adminC, "setMeetingRoomActiveAction", rooms.B.id, false);
    check("Admin deactivates Room B", r.ok, r.error);
    await denied("a deactivated room can't be requested", empC, "requestBookingAction", { roomId: rooms.B.id, date: day, startTime: "14:00", endTime: "15:00", title: "x", attendees: 2 });
    const foreignRoom = await prisma.meetingRoom.findFirst({ where: { officeId: { not: officeId }, isActive: true } });
    if (foreignRoom) await denied("another office's room can't be requested", empC, "requestBookingAction", { roomId: foreignRoom.id, date: day, startTime: "14:00", endTime: "15:00", title: "x", attendees: 2 });
  } finally {
    await prisma.meetingRoom.updateMany({ where: { id: { in: others.map((o) => o.id) } }, data: { isActive: true } });
    await prisma.meetingRoom.updateMany({ where: { id: { in: Object.values(rooms).map((x) => x.id) } }, data: { isActive: false } });
  }

  // ═══════════════ Phase 11: SMTP and WhatsApp (Super Admin) ═══════════════
  // Local stand-ins: a minimal SMTP server on 127.0.0.1:25 (no TLS on port 25) and a WhatsApp API.
  const mail = [];
  const smtpServer = net.createServer((sock) => {
    let data = false;
    let buf = "";
    sock.write("220 mock ESMTP\r\n");
    sock.on("data", (chunk) => {
      buf += chunk.toString();
      let i;
      while ((i = buf.indexOf("\r\n")) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 2);
        if (data) {
          if (line === ".") {
            data = false;
            sock.write("250 2.0.0 queued as MOCK1\r\n");
          } else mail[mail.length - 1].body += `${line}\n`;
          continue;
        }
        const cmd = line.slice(0, 4).toUpperCase();
        if (cmd === "EHLO") sock.write("250-mock\r\n250 AUTH PLAIN LOGIN\r\n");
        else if (cmd === "AUTH") sock.write(Buffer.from(line.split(" ")[2] || "", "base64").toString().includes("smtp-secret") ? "235 ok\r\n" : "535 bad credentials\r\n");
        else if (cmd === "MAIL") {
          mail.push({ from: line, body: "" });
          sock.write("250 ok\r\n");
        }
        else if (cmd === "DATA") {
          data = true;
          sock.write("354 go\r\n");
        } else if (cmd === "QUIT") sock.end("221 bye\r\n");
        else sock.write("250 ok\r\n");
      }
    });
  });
  const waHits = [];
  const waServer = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      waHits.push({ method: req.method, key: req.headers.apikey, body });
      if (req.headers.apikey !== "wa-secret-key") return res.writeHead(401, { "content-type": "application/json" }).end('{"message":"invalid key"}');
      res.writeHead(200, { "content-type": "application/json" }).end(req.method === "POST" ? '{"messageId":"mock-1"}' : "{}");
    });
  });
  const smtpUp = await new Promise((ok) => smtpServer.once("error", () => ok(false)).listen(25, "127.0.0.1", () => ok(true)));
  await new Promise((ok) => waServer.listen(0, "127.0.0.1", ok));
  const waPort = waServer.address().port;
  try {
    const office = await prisma.office.findUnique({ where: { id: officeId }, include: { location: true } });
    const brandId = office.location.brandId;
    await prisma.smtpConfiguration.updateMany({ where: { brandId, locationId: office.locationId }, data: { isActive: false } });
    await prisma.whatsAppConfiguration.updateMany({ where: { brandId, locationId: office.locationId }, data: { isActive: false } });
    const smtpForm = { brandId, locationId: office.locationId, host: "127.0.0.1", port: 25, security: "starttls", username: "mailer", password: "smtp-secret", fromEmail: "noreply@example.test", fromName: "Smoke", replyToEmail: "", replyToName: "", provider: "" };
    await denied("Admins cannot configure SMTP", adminC, "saveSmtpConfigAction", null, smtpForm);
    r = await call(ownerC, "saveSmtpConfigAction", null, smtpForm);
    check("Super Admin saves an SMTP account for a location", r.ok, r.error);
    const smtpCfg = await prisma.smtpConfiguration.findFirst({ where: { brandId, locationId: office.locationId, isActive: true } });
    check("the SMTP password is stored encrypted, not as text", smtpCfg?.passwordEnc.startsWith("v1:") && !smtpCfg.passwordEnc.includes("smtp-secret"));
    await denied("only one active SMTP account per brand + location", ownerC, "saveSmtpConfigAction", null, smtpForm);
    const otherBrandLoc = await prisma.location.findFirst({ where: { brandId: { not: brandId } } });
    if (otherBrandLoc) await denied("a location must belong to the chosen brand", ownerC, "saveSmtpConfigAction", null, { ...smtpForm, locationId: otherBrandLoc.id });
    const html = await (await fetch(`${BASE}/communication/smtp`, { headers: { cookie: ownerC } })).text();
    check("the settings page never contains the password or its ciphertext", html.includes("127.0.0.1") && !html.includes("smtp-secret") && !html.includes(smtpCfg.passwordEnc.slice(3, 20)));
    r = await call(ownerC, "saveSmtpConfigAction", smtpCfg.id, { ...smtpForm, password: "", fromName: "Smoke 2" });
    const kept = await prisma.smtpConfiguration.findUnique({ where: { id: smtpCfg.id } });
    check("editing without a password keeps the saved one", r.ok && kept.passwordEnc === smtpCfg.passwordEnc && kept.fromName === "Smoke 2", r.error);
    if (smtpUp) {
      r = await call(ownerC, "testSmtpConfigAction", smtpCfg.id);
      check("Test connection signs in to the SMTP server", r.ok && (await prisma.smtpConfiguration.findUnique({ where: { id: smtpCfg.id } })).lastTestOk === true, r.error);
      r = await call(ownerC, "sendTestEmailAction", smtpCfg.id, "someone@example.test");
      check("a test email is delivered and logged", r.ok && mail.some((m) => m.body.includes("email delivery works")) && (await prisma.notificationLog.count({ where: { smtpConfigId: smtpCfg.id, status: "SENT" } })) >= 1, r.error);

      // Login details for new employees: only when asked, and only through the location's own account.
      const addEmp = (n, extra) => call(adminC, "createEmployeeAction", { name: `Smoke Mail ${n}`, email: `smoke-mail${n}-${stamp}@example.test`, department: "", phone: "", password: `Welcome${n}pass`, ...extra });
      const mailed = (n) => mail.filter((m) => m.body.includes(`Welcome${n}pass`) && m.body.includes(`smoke-mail${n}-${stamp}@example.test`)).length;
      const exists = async (n) => !!(await prisma.user.findUnique({ where: { email: `smoke-mail${n}-${stamp}@example.test` } }));
      r = await addEmp(1, { sendLoginEmail: "1" });
      check("a new employee's login details are emailed when asked", r.ok && !r.warning && mailed(1) === 1, JSON.stringify(r));
      const loginLog = await prisma.notificationLog.findFirst({ where: { templateKey: "employee-login", recipient: `smoke-mail1-${stamp}@example.test` } });
      check("the login email is logged without the password", loginLog?.status === "SENT" && loginLog.officeId === officeId && !JSON.stringify(loginLog).includes("Welcome1pass"));
      r = await addEmp(2, {});
      check("nothing is emailed when the choice is not ticked", r.ok && (await exists(2)) && mailed(2) === 0, JSON.stringify(r));
      await call(ownerC, "saveSmtpConfigAction", smtpCfg.id, { ...smtpForm, password: "wrong" });
      r = await addEmp(3, { sendLoginEmail: "1" });
      check("a failed email still adds the employee and warns", r.ok && /could not be sent/.test(r.warning) && (await exists(3)) && mailed(3) === 0, JSON.stringify(r));
      await call(ownerC, "setSmtpConfigActiveAction", smtpCfg.id, false);
      const brandWide = await prisma.smtpConfiguration.findFirst({ where: { brandId, locationId: null, isActive: true } });
      if (!brandWide) await call(ownerC, "saveSmtpConfigAction", null, { ...smtpForm, locationId: "" });
      const brandCfg = await prisma.smtpConfiguration.findFirst({ where: { brandId, locationId: null, isActive: true } });
      r = await addEmp(4, { sendLoginEmail: "1" });
      check("no email without the location's own account, even with a brand-wide one", !!brandCfg && r.ok && /no SMTP account/.test(r.warning) && (await exists(4)) && mailed(4) === 0, JSON.stringify(r));
      if (!brandWide && brandCfg) await call(ownerC, "setSmtpConfigActiveAction", brandCfg.id, false);
      await call(ownerC, "setSmtpConfigActiveAction", smtpCfg.id, true);

      await call(ownerC, "saveSmtpConfigAction", smtpCfg.id, { ...smtpForm, password: "wrong" });
      r = await call(ownerC, "testSmtpConfigAction", smtpCfg.id);
      check(`a wrong password is reported (${r.error})`, !r.ok && (await prisma.smtpConfiguration.findUnique({ where: { id: smtpCfg.id } })).lastTestOk === false);
    } else console.log("  (port 25 busy: SMTP delivery checks skipped)");
    await denied("Admins cannot send test emails", adminC, "sendTestEmailAction", smtpCfg.id, "x@example.test");

    const waForm = { brandId, locationId: office.locationId, provider: "custom", senderId: "SMOKE", apiUrl: `http://127.0.0.1:${waPort}/send`, authType: "API_KEY_HEADER", authHeaderName: "apikey", authKey: "wa-secret-key", phoneNumberId: "", businessAccountId: "", webhookVerifyToken: "hook-token" };
    await denied("Admins cannot configure WhatsApp", adminC, "saveWhatsAppConfigAction", null, waForm);
    r = await call(ownerC, "saveWhatsAppConfigAction", null, waForm);
    check("Super Admin saves WhatsApp credentials", r.ok, r.error);
    const waCfg = await prisma.whatsAppConfiguration.findFirst({ where: { brandId, locationId: office.locationId, isActive: true } });
    check("the key and webhook token are encrypted", waCfg.authKeyEnc.startsWith("v1:") && !waCfg.authKeyEnc.includes("wa-secret") && waCfg.webhookVerifyTokenEnc?.startsWith("v1:"));
    await denied("Meta needs a phone number id", ownerC, "saveWhatsAppConfigAction", waCfg.id, { ...waForm, provider: "meta", authKey: "" });
    r = await call(ownerC, "testWhatsAppConfigAction", waCfg.id);
    check("Test connection reaches the API with the key", r.ok && waHits.some((h) => h.method === "GET" && h.key === "wa-secret-key"), r.error);
    r = await call(ownerC, "sendTestWhatsAppAction", waCfg.id, "98765 43210", "Hello from smoke");
    const sent = waHits.find((h) => h.method === "POST");
    check("a test message is sent to the normalised number and logged", r.ok && JSON.parse(sent.body).to === "919876543210" && (await prisma.notificationLog.count({ where: { whatsappConfigId: waCfg.id, status: "SENT", providerMessageId: "mock-1" } })) === 1, r.error);
    const waHtml = await (await fetch(`${BASE}/communication/whatsapp`, { headers: { cookie: ownerC } })).text();
    check("the WhatsApp page never contains the key or token", !waHtml.includes("wa-secret-key") && !waHtml.includes("hook-token"));
    await call(ownerC, "saveWhatsAppConfigAction", waCfg.id, { ...waForm, authKey: "bad-key", webhookVerifyToken: "" });
    r = await call(ownerC, "testWhatsAppConfigAction", waCfg.id);
    check(`a rejected key is reported (${r.error})`, !r.ok);
    r = await call(ownerC, "setWhatsAppConfigActiveAction", waCfg.id, false);
    check("Super Admin deactivates the WhatsApp credentials", r.ok, r.error);
    await call(ownerC, "setSmtpConfigActiveAction", smtpCfg.id, false);
    const pageRes = await fetch(`${BASE}/communication/smtp`, { headers: { cookie: adminC }, redirect: "manual" });
    check("Admins are sent away from Communication settings", [307, 308].includes(pageRes.status));
  } finally {
    smtpServer.close();
    waServer.close();
  }
} finally {
  await prisma.$disconnect();
}

report();
