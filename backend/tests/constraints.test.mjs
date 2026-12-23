// Rules the DATABASE enforces by itself, so a bug or a race in the app can never break them.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createTestDatabase, migrate, client, schemaDrift } from "./helpers/db.mjs";
import { ensureOfficeDefaults, ensureReferenceData } from "../src/lib/seed-data.mjs";

let db, prisma, o1, o2, admin1, admin2, emp, room1, room2, brand, location;

before(async () => {
  db = await createTestDatabase("constraints");
  migrate(db.url);
  prisma = client(db.url);
  await ensureReferenceData(prisma);
  brand = await prisma.brand.create({ data: { name: "Brand A", code: "BRA" } });
  location = await prisma.location.create({ data: { brandId: brand.id, name: "Pune" } });
  o1 = await prisma.office.create({ data: { name: "HQ", locationId: location.id } });
  o2 = await prisma.office.create({ data: { name: "Annex", locationId: location.id } });
  room1 = await ensureOfficeDefaults(prisma, o1.id);
  await ensureOfficeDefaults(prisma, o2.id);
  room2 = await prisma.meetingRoom.create({ data: { officeId: o1.id, name: "Huddle", capacity: 4 } });
  const u = (email, officeId, systemRole = "USER") => prisma.user.create({ data: { email, name: email, passwordHash: "x", officeId, systemRole } });
  admin1 = await u("a1@example.test", o1.id, "ADMIN");
  admin2 = await u("a2@example.test", o2.id, "ADMIN");
  emp = await u("e1@example.test", o1.id);
});

after(async () => {
  await prisma?.$disconnect();
  await db?.drop();
});

const code = (e) => e?.code || e?.meta?.code || e?.cause?.code || String(e?.message);

test("fresh install: migrations produce exactly schema.prisma", () => {
  assert.equal(schemaDrift(db.url), "");
});

test("only ONE active Admin per office", async () => {
  await prisma.adminAssignment.create({ data: { officeId: o1.id, userId: admin1.id } });
  await assert.rejects(prisma.adminAssignment.create({ data: { officeId: o1.id, userId: admin2.id } }), (e) => /P2002|unique/i.test(code(e)));
});

test("an Admin can have only ONE active office", async () => {
  await assert.rejects(prisma.adminAssignment.create({ data: { officeId: o2.id, userId: admin1.id } }), (e) => /P2002|unique/i.test(code(e)));
});

test("ending an assignment keeps it as history and frees the office", async () => {
  const a = await prisma.adminAssignment.findFirst({ where: { officeId: o1.id, isActive: true } });
  await prisma.adminAssignment.update({ where: { id: a.id }, data: { isActive: false, endedAt: new Date() } });
  await prisma.adminAssignment.create({ data: { officeId: o1.id, userId: admin2.id } });
  assert.equal(await prisma.adminAssignment.count({ where: { officeId: o1.id } }), 2);
});

test("everyone except a Super Admin must belong to an office", async () => {
  await assert.rejects(prisma.user.create({ data: { email: "nooffice@example.test", name: "x", passwordHash: "x", systemRole: "ADMIN" } }));
  await prisma.user.create({ data: { email: "super@example.test", name: "Super", passwordHash: "x", systemRole: "SUPER_ADMIN" } });
});

test("only a deleted account may have no email, and it can't be active", async () => {
  const u = await prisma.user.create({ data: { email: "leaver@example.test", name: "Leaver", passwordHash: "x", officeId: o1.id } });
  await assert.rejects(prisma.user.update({ where: { id: u.id }, data: { email: null } }));
  await assert.rejects(prisma.user.update({ where: { id: u.id }, data: { deletedAt: new Date() } }));
  await prisma.user.update({ where: { id: u.id }, data: { deletedAt: new Date(), isActive: false, email: null } });
  await prisma.user.create({ data: { email: "leaver@example.test", name: "New", passwordHash: "x", officeId: o1.id } });
});

const booking = (over = {}) => ({
  officeId: o1.id, roomId: room1.id, userId: emp.id, title: "Meet", date: new Date("2027-01-05"), startMinute: 600, endMinute: 660, status: "APPROVED", ...over,
});

test("meeting rooms: two APPROVED bookings can never overlap in the same room", async () => {
  await prisma.meetingRoomBooking.create({ data: booking() });
  await assert.rejects(prisma.meetingRoomBooking.create({ data: booking({ startMinute: 630, endMinute: 690 }) }), (e) => /overlap|exclu|23P01/i.test(code(e) + e.message));
});

test("meeting rooms: pending requests may overlap; back-to-back, other rooms and other days are fine", async () => {
  await prisma.meetingRoomBooking.create({ data: booking({ status: "PENDING", startMinute: 630, endMinute: 690 }) });
  await prisma.meetingRoomBooking.create({ data: booking({ startMinute: 660, endMinute: 720 }) });
  await prisma.meetingRoomBooking.create({ data: booking({ roomId: room2.id }) });
  await prisma.meetingRoomBooking.create({ data: booking({ date: new Date("2027-01-06") }) });
});

test("meeting rooms: approving a pending request that now overlaps is rejected by the database", async () => {
  const p = await prisma.meetingRoomBooking.findFirst({ where: { status: "PENDING" } });
  await assert.rejects(prisma.meetingRoomBooking.update({ where: { id: p.id }, data: { status: "APPROVED" } }));
});

test("meeting rooms: end must be after start", async () => {
  await assert.rejects(prisma.meetingRoomBooking.create({ data: booking({ date: new Date("2027-02-01"), startMinute: 700, endMinute: 700 }) }));
});

test("inventory: stock can never go negative", async () => {
  const cat = await prisma.inventoryCategory.findFirst({ where: { officeId: o1.id } });
  const item = await prisma.inventoryItem.create({ data: { officeId: o1.id, categoryId: cat.id, name: "Pens", unit: "Pieces", quantity: 5, itemCode: "STATIONERY-0001" } });
  await assert.rejects(prisma.inventoryItem.update({ where: { id: item.id }, data: { quantity: { decrement: 6 } } }));
  await assert.rejects(prisma.inventoryItem.create({ data: { officeId: o1.id, categoryId: cat.id, name: "Dup", unit: "Pieces", itemCode: "STATIONERY-0001" } }), (e) => /P2002|unique/i.test(code(e)));
});

test("categories and amenities are per office: same name allowed in another office, not twice in one", async () => {
  assert.equal(await prisma.inventoryCategory.count({ where: { officeId: o1.id } }), await prisma.inventoryCategory.count({ where: { officeId: o2.id } }));
  await prisma.inventoryCategory.create({ data: { officeId: o1.id, name: "Medical", code: "MED" } });
  await prisma.inventoryCategory.create({ data: { officeId: o2.id, name: "Medical", code: "MED" } });
  await assert.rejects(prisma.inventoryCategory.create({ data: { officeId: o1.id, name: "Medical", code: "MED2" } }));
  await assert.rejects(prisma.amenity.create({ data: { officeId: o1.id, name: "Projector" } }));
});

test("assets: at most one open assignment per asset", async () => {
  const cat = await prisma.assetCategory.findFirst({ where: { officeId: o1.id, name: "Laptop" } });
  const asset = await prisma.asset.create({ data: { officeId: o1.id, categoryId: cat.id, name: "Laptop", assetTag: "LAP-1" } });
  const base = { assetId: asset.id, userId: emp.id, assignedById: admin1.id, assignedAt: new Date("2027-01-01"), conditionAtAssignment: "GOOD" };
  const first = await prisma.assetAssignment.create({ data: base });
  await assert.rejects(prisma.assetAssignment.create({ data: base }));
  await prisma.assetAssignment.update({ where: { id: first.id }, data: { returnedAt: new Date("2027-01-02") } });
  await prisma.assetAssignment.create({ data: { ...base, transferredFromId: first.id } });
});

test("communication: one active config brand-wide and one per location", async () => {
  const smtp = (over = {}) => ({ brandId: brand.id, host: "smtp.example.test", port: 587, username: "u", passwordEnc: "enc", fromEmail: "a@example.test", ...over });
  await prisma.smtpConfiguration.create({ data: smtp() });
  await assert.rejects(prisma.smtpConfiguration.create({ data: smtp() }), (e) => /P2002|unique/i.test(code(e)));
  await prisma.smtpConfiguration.create({ data: smtp({ locationId: location.id }) });
  await assert.rejects(prisma.smtpConfiguration.create({ data: smtp({ locationId: location.id }) }));
  await prisma.smtpConfiguration.create({ data: smtp({ isActive: false }) }); // inactive copies are fine

  const wa = { brandId: brand.id, provider: "chat360", apiUrl: "https://api.example.test/v1/messages", authKeyEnc: "enc" };
  await prisma.whatsAppConfiguration.create({ data: wa });
  await assert.rejects(prisma.whatsAppConfiguration.create({ data: wa }));
});

test("ensureOfficeDefaults is idempotent", async () => {
  const before = await prisma.inventoryCategory.count({ where: { officeId: o2.id } });
  await ensureOfficeDefaults(prisma, o2.id);
  assert.equal(await prisma.inventoryCategory.count({ where: { officeId: o2.id } }), before);
  assert.equal(await prisma.meetingRoom.count({ where: { officeId: o2.id } }), 1);
});
