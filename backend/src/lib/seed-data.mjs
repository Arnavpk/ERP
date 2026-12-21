// Reference data (permissions), per-office starter data (categories, amenities, meeting room)
// and optional realistic sample data.
// Plain ESM with no path aliases so it can be used by both `prisma db seed` and the /setup page.
import { syncPermissions } from "@oms/shared/permissions.mjs";

export const INVENTORY_CATEGORIES = [
  { code: "HK", name: "Housekeeping (HK)", description: "Cleaning and hygiene supplies", sortOrder: 1 },
  { code: "STATIONERY", name: "Stationery", description: "Office stationery and paper", sortOrder: 2 },
  { code: "PANTRY", name: "Pantry", description: "Tea, coffee, snacks and water", sortOrder: 3 },
];

export const STARTER_AMENITIES = [
  { name: "Live screen", sortOrder: 1 },
  { name: "Whiteboard", sortOrder: 2 },
  { name: "Projector", sortOrder: 3 },
  { name: "Video conferencing", sortOrder: 4 },
];

export const ASSET_CATEGORIES = [
  { name: "Fixed Furniture", group: "GENERAL", assignable: false, sortOrder: 1 },
  { name: "Movable Furniture", group: "GENERAL", assignable: true, sortOrder: 2 },
  { name: "Keys", group: "GENERAL", assignable: true, sortOrder: 3 },
  { name: "Lights", group: "GENERAL", assignable: false, sortOrder: 4 },
  { name: "Other Office Assets", group: "GENERAL", assignable: true, sortOrder: 5 },
  { name: "Laptop", group: "IT", assignable: true, sortOrder: 10 },
  { name: "Desktop", group: "IT", assignable: true, sortOrder: 11 },
  { name: "Monitor", group: "IT", assignable: true, sortOrder: 12 },
  { name: "Keyboard", group: "IT", assignable: true, sortOrder: 13 },
  { name: "Mouse", group: "IT", assignable: true, sortOrder: 14 },
  { name: "Printer", group: "IT", assignable: true, sortOrder: 15 },
  { name: "Other IT Equipment", group: "IT", assignable: true, sortOrder: 16 },
];

const SAMPLE_ITEMS = {
  HK: [
    ["Floor Cleaner", "Bottles", 12, 4, "Phenyl-based floor cleaner, 1 L", "Housekeeping store"],
    ["Handwash", "Bottles", 18, 6, "Liquid handwash refill, 500 ml", "Housekeeping store"],
    ["Garbage Bags", "Packets", 25, 8, "Large black garbage bags (30 per pack)", "Housekeeping store"],
    ["Tissue Paper", "Packets", 6, 10, "2-ply facial tissue boxes", "Housekeeping store"],
    ["Room Freshener", "Cans", 8, 3, "Aerosol room freshener", "Housekeeping store"],
  ],
  STATIONERY: [
    ["Pens", "Pieces", 150, 40, "Blue ball pens", "Stationery cabinet"],
    ["Notebooks", "Pieces", 45, 15, "A5 ruled notebooks, 160 pages", "Stationery cabinet"],
    ["A4 Paper", "Reams", 20, 8, "75 GSM A4 copier paper (500 sheets)", "Printer room"],
    ["Staplers", "Pieces", 10, 3, "Standard desk stapler", "Stationery cabinet"],
    ["Markers", "Pieces", 0, 10, "Whiteboard markers, assorted colours", "Stationery cabinet"],
  ],
  PANTRY: [
    ["Tea", "Packets", 14, 5, "Assam CTC tea, 250 g", "Pantry shelf"],
    ["Coffee", "Jars", 6, 2, "Instant coffee, 200 g", "Pantry shelf"],
    ["Sugar", "Kg", 9.5, 3, "Refined sugar", "Pantry shelf"],
    ["Milk", "Litres", 4, 5, "Toned milk (delivered daily)", "Pantry fridge"],
    ["Biscuits", "Packets", 30, 10, "Assorted biscuit packets", "Pantry shelf"],
    ["Drinking Water", "Bottles", 40, 12, "20 L water cans", "Pantry"],
  ],
};

const SAMPLE_ASSETS = [
  ["Conference Table", "Fixed Furniture", "FUR-001", "Godrej Interio", null, "Boardroom", "GOOD"],
  ["Reception Desk", "Fixed Furniture", "FUR-002", "Featherlite", null, "Reception", "GOOD"],
  ["Ergonomic Chair", "Movable Furniture", "FUR-101", "Featherlite Optima", null, "Workstation Bay A", "GOOD"],
  ["Ergonomic Chair", "Movable Furniture", "FUR-102", "Featherlite Optima", null, "Workstation Bay A", "GOOD"],
  ["Main Door Key", "Keys", "KEY-001", null, null, "Admin drawer", "GOOD"],
  ["Server Room Key", "Keys", "KEY-002", null, null, "Admin drawer", "GOOD"],
  ["LED Panel Light", "Lights", "LGT-001", "Philips 36W", null, "Boardroom ceiling", "GOOD"],
  ["LED Panel Light", "Lights", "LGT-002", "Philips 36W", null, "Pantry ceiling", "DAMAGED"],
  ["Laptop", "Laptop", "IT-LAP-001", "Dell Latitude 5440", "DL5440X91", "IT store", "GOOD"],
  ["Laptop", "Laptop", "IT-LAP-002", "Lenovo ThinkPad E14", "LTPE14K22", "IT store", "GOOD"],
  ["Laptop", "Laptop", "IT-LAP-003", "HP ProBook 440 G10", "HPPB44077", "IT store", "GOOD"],
  ["Desktop", "Desktop", "IT-DSK-001", "HP ProDesk 400 G9", "HPD400G9A", "Accounts", "GOOD"],
  ["Monitor 24\"", "Monitor", "IT-MON-001", "Dell P2422H", "DP2422H771", "IT store", "GOOD"],
  ["Monitor 24\"", "Monitor", "IT-MON-002", "LG 24MP60G", "LG24MP883", "IT store", "GOOD"],
  ["Wireless Keyboard", "Keyboard", "IT-KBD-001", "Logitech K270", null, "IT store", "GOOD"],
  ["Wireless Mouse", "Mouse", "IT-MSE-001", "Logitech M235", null, "IT store", "GOOD"],
  ["Laser Printer", "Printer", "IT-PRN-001", "HP LaserJet Pro M126nw", "HPLJ126Q2", "Printer room", "GOOD"],
  ["Projector", "Other IT Equipment", "IT-OTH-001", "Epson EB-X51", "EPX51P009", "Boardroom", "GOOD"],
];

const SAMPLE_CARS = [
  ["Toyota Innova Crysta", "MH 12 AB 1234", "White", 6, "Diesel", "Ramesh Patil", "+91 98220 11223"],
  ["Maruti Suzuki Ciaz", "MH 14 CD 5678", "Silver", 4, "Petrol", "Sunil Jadhav", "+91 98500 44556"],
  ["Mahindra XUV700", "MH 12 EF 9012", "Black", 6, "Diesel", null, null],
];

/**
 * Global reference data: the permission catalogue. Categories, amenities and rooms are per office
 * (see ensureOfficeDefaults). Idempotent. `db` is a PrismaClient or transaction client.
 */
export async function ensureReferenceData(db) {
  await syncPermissions(db);
}

/**
 * Starter data every new office gets: inventory + asset categories, amenities and one meeting room.
 * All of it is editable by the office's Admin. Idempotent (skips what already exists).
 */
export async function ensureOfficeDefaults(db, officeId) {
  if (!officeId) throw new Error("ensureOfficeDefaults requires an officeId");
  for (const c of INVENTORY_CATEGORIES) {
    await db.inventoryCategory.upsert({ where: { officeId_code: { officeId, code: c.code } }, update: {}, create: { ...c, officeId } });
  }
  for (const c of ASSET_CATEGORIES) {
    await db.assetCategory.upsert({ where: { officeId_name: { officeId, name: c.name } }, update: {}, create: { ...c, officeId } });
  }
  for (const a of STARTER_AMENITIES) {
    await db.amenity.upsert({ where: { officeId_name: { officeId, name: a.name } }, update: {}, create: { ...a, officeId } });
  }
  return ensureOfficeBoardroom(db, officeId);
}

/** Every office gets one meeting room to start with (settings can be changed later in the app). */
export async function ensureOfficeBoardroom(db, officeId) {
  const existing = await db.meetingRoom.findFirst({ where: { officeId } });
  if (existing) return existing;
  return db.meetingRoom.create({
    data: { officeId, name: "Main Boardroom", location: "1st Floor", capacity: 12, openMinute: 540, closeMinute: 1140, workingDays: "1,2,3,4,5,6" },
  });
}

/** Loads sample inventory, assets and cars into one office. Skips if the office already has items. */
export async function loadSampleData(db, adminId, officeId) {
  const existing = await db.inventoryItem.count({ where: { officeId } });
  if (existing > 0) return false;

  const categories = await db.inventoryCategory.findMany({ where: { officeId } });
  let seq = 0;
  for (const cat of categories) {
    for (const [name, unit, qty, min, description, location] of SAMPLE_ITEMS[cat.code] || []) {
      seq += 1;
      const item = await db.inventoryItem.create({
        data: { officeId, itemCode: `${cat.code}-${String(seq).padStart(4, "0")}`, name, unit, quantity: qty, minStockLevel: min, description, location, categoryId: cat.id },
      });
      if (qty > 0) {
        await db.inventoryTransaction.create({
          data: { officeId, itemId: item.id, userId: adminId, type: "STOCK_IN", quantity: qty, balanceAfter: qty, note: "Opening stock" },
        });
      }
    }
  }

  const assetCats = await db.assetCategory.findMany({ where: { officeId } });
  const byName = Object.fromEntries(assetCats.map((c) => [c.name, c.id]));
  for (const [name, catName, tag, brandModel, serialNumber, location, condition] of SAMPLE_ASSETS) {
    const asset = await db.asset.create({
      data: {
        officeId,
        name,
        categoryId: byName[catName],
        assetTag: tag,
        brandModel,
        serialNumber,
        location,
        condition,
        status: condition === "DAMAGED" ? "UNDER_MAINTENANCE" : "AVAILABLE",
      },
    });
    await db.assetEvent.create({
      data: { assetId: asset.id, userId: adminId, type: "CREATED", description: `Asset ${tag} registered` },
    });
  }

  for (const [name, registrationNumber, color, seats, fuelType, defaultDriverName, defaultDriverPhone] of SAMPLE_CARS) {
    await db.car.create({ data: { officeId, name, registrationNumber, color, seats, fuelType, defaultDriverName, defaultDriverPhone } });
  }
  return true;
}
