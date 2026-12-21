// Excel ↔ inventory: the column layout and the pure validation / planning step of an import.
// No database or Next.js here, so it can be unit-tested. The database stays the only source of
// truth: an import is validated against the office's current items and categories, then applied
// row by row as normal item changes and stock ADJUSTMENT transactions.

export const COLUMNS = [
  { key: "itemCode", header: "Item Code", width: 14, note: "Leave empty for new items (a code is generated). Rows are matched on this code." },
  { key: "name", header: "Item Name", width: 32, required: true },
  { key: "category", header: "Category", width: 20, required: true, note: "Category name or code from the Categories sheet." },
  { key: "unit", header: "Unit", width: 12, required: true },
  { key: "quantity", header: "Available Qty", width: 14, note: "Changing it records a stock adjustment." },
  { key: "minStockLevel", header: "Min Stock", width: 12 },
  { key: "location", header: "Location", width: 20 },
  { key: "description", header: "Description", width: 40 },
  { key: "status", header: "Status", width: 12, note: "Active or Archived." },
];

export const MAX_ROWS = 5000;

const norm = (v) => String(v ?? "").trim();
const key = (s) => norm(s).toLowerCase().replace(/\s+/g, " ");

function parseQty(raw, label, { decimals }) {
  const s = norm(raw);
  if (s === "") return { value: null };
  const n = Number(s.replace(/,/g, ""));
  if (!Number.isFinite(n)) return { error: `${label} must be a number` };
  if (n < 0) return { error: `${label} cannot be negative` };
  if (n > 9_999_999) return { error: `${label} is too large` };
  if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return { error: `${label} can have at most 2 decimals` };
  if (!decimals && !Number.isInteger(n)) return { error: `${label} must be a whole number for this unit` };
  return { value: Math.round(n * 100) / 100 };
}

/**
 * Plans an import without touching the database.
 *   rows:       [{ row, itemCode, name, category, unit, quantity, minStockLevel, location, description, status }]
 *   items:      the office's items [{ id, itemCode, name, categoryId, unit, quantity, minStockLevel, location, description, isActive }]
 *   categories: the office's active categories [{ id, name, code }]
 *   units:      [{ value, decimal }]
 *   allowed:    (permissionKey, categoryId) => boolean
 * Returns { plan: [{ row, kind: "create" | "update" | "unchanged", itemId?, data, quantityDelta, restore?, archive? }], errors: [{ row, field, message }] }
 */
export function planImport({ rows, items, categories, units, allowed }) {
  const errors = [];
  const plan = [];
  const unitOf = new Map(units.map((u) => [key(u.value), u]));
  const catOf = new Map();
  for (const c of categories) {
    catOf.set(key(c.name), c);
    catOf.set(key(c.code), c);
  }
  const byCode = new Map(items.filter((i) => i.itemCode).map((i) => [key(i.itemCode), i]));
  const byName = new Map(items.map((i) => [`${i.categoryId}|${key(i.name)}`, i]));

  // Duplicates inside the file are ambiguous: reject every copy.
  const seen = new Map();
  for (const r of rows) {
    const cat = catOf.get(key(r.category));
    const k = norm(r.itemCode) ? `code:${key(r.itemCode)}` : `name:${cat ? cat.id : key(r.category)}|${key(r.name)}`;
    if (!norm(r.name) && !norm(r.itemCode)) continue;
    seen.set(k, [...(seen.get(k) || []), r.row]);
  }
  const dupRows = new Map();
  for (const list of seen.values()) if (list.length > 1) for (const n of list) dupRows.set(n, list);

  const claimedNames = new Map(); // category|name → row, to stop two rows ending with the same name

  for (const r of rows) {
    const fail = (field, message) => errors.push({ row: r.row, field, message });
    if (dupRows.has(r.row)) {
      fail("Item Code", `Duplicate item in this file (rows ${dupRows.get(r.row).join(", ")})`);
      continue;
    }
    const name = norm(r.name);
    if (!name) {
      fail("Item Name", "Item name is required");
      continue;
    }
    if (name.length > 150) {
      fail("Item Name", "Item name is longer than 150 characters");
      continue;
    }
    const category = catOf.get(key(r.category));
    if (!category) {
      fail("Category", norm(r.category) ? `Unknown category "${norm(r.category)}"` : "Category is required");
      continue;
    }
    const unit = unitOf.get(key(r.unit));
    if (!unit) {
      fail("Unit", norm(r.unit) ? `Unknown unit "${norm(r.unit)}"` : "Unit is required");
      continue;
    }
    const qty = parseQty(r.quantity, "Available Qty", { decimals: unit.decimal });
    const min = parseQty(r.minStockLevel, "Min Stock", { decimals: unit.decimal });
    if (qty.error || min.error) {
      if (qty.error) fail("Available Qty", qty.error);
      if (min.error) fail("Min Stock", min.error);
      continue;
    }
    const statusText = key(r.status);
    if (statusText && !["active", "archived", "inactive"].includes(statusText)) {
      fail("Status", 'Status must be "Active" or "Archived"');
      continue;
    }
    const wantActive = statusText !== "archived" && statusText !== "inactive";
    const code = norm(r.itemCode).toUpperCase() || null;
    if (code && (code.length > 50 || !/^[A-Z0-9][A-Z0-9_\-/.]*$/.test(code))) {
      fail("Item Code", "Item code: up to 50 letters, numbers, - _ / .");
      continue;
    }
    const location = norm(r.location) || null;
    const description = norm(r.description) || null;
    if (location && location.length > 150) {
      fail("Location", "Location is longer than 150 characters");
      continue;
    }
    if (description && description.length > 500) {
      fail("Description", "Description is longer than 500 characters");
      continue;
    }

    const existing = code ? byCode.get(key(code)) : byName.get(`${category.id}|${key(name)}`);
    const nameKey = `${category.id}|${key(name)}`;
    const nameOwner = byName.get(nameKey);
    if (nameOwner && nameOwner.isActive && nameOwner !== existing && wantActive) {
      fail("Item Name", `"${name}" already exists in ${category.name}${nameOwner.itemCode ? ` as ${nameOwner.itemCode}` : ""}`);
      continue;
    }
    if (claimedNames.has(nameKey)) {
      fail("Item Name", `Row ${claimedNames.get(nameKey)} already uses "${name}" in ${category.name}`);
      continue;
    }
    claimedNames.set(nameKey, r.row);

    if (!existing) {
      if (!allowed("inventory.create", category.id)) {
        fail("Category", `You can't add items to ${category.name}`);
        continue;
      }
      if (!wantActive) {
        fail("Status", "New items can't be created as Archived");
        continue;
      }
      plan.push({
        row: r.row,
        kind: "create",
        data: { itemCode: code, name, categoryId: category.id, categoryCode: category.code, unit: unit.value, minStockLevel: min.value ?? 0, location, description },
        quantityDelta: qty.value ?? 0,
      });
      continue;
    }

    // Update: work out what actually changes and check the permission for each kind of change.
    const changes = {};
    if (existing.name !== name) changes.name = name;
    if (existing.categoryId !== category.id) changes.categoryId = category.id;
    if (existing.unit !== unit.value) changes.unit = unit.value;
    if (min.value !== null && Number(existing.minStockLevel) !== min.value) changes.minStockLevel = min.value;
    if ((existing.location || null) !== location) changes.location = location;
    if ((existing.description || null) !== description) changes.description = description;
    const quantityDelta = qty.value === null ? 0 : Math.round((qty.value - Number(existing.quantity)) * 100) / 100;
    const archive = existing.isActive && !wantActive;
    const restore = !existing.isActive && wantActive;

    if (Object.keys(changes).length && !(allowed("inventory.edit", existing.categoryId) && allowed("inventory.edit", category.id))) {
      fail("Item Name", `You can't edit items in ${category.name}`);
      continue;
    }
    if (changes.unit && !unit.decimal && !Number.isInteger(Number(existing.quantity) + quantityDelta)) {
      fail("Unit", `Stock has decimals, so the unit can't become ${unit.value}`);
      continue;
    }
    if (quantityDelta && !allowed("inventory.manage_stock", category.id)) {
      fail("Available Qty", `You can't change stock in ${category.name}`);
      continue;
    }
    if ((archive || restore) && !allowed("inventory.delete", category.id)) {
      fail("Status", `You can't archive or restore items in ${category.name}`);
      continue;
    }
    if (!existing.isActive && !restore && (Object.keys(changes).length || quantityDelta)) {
      fail("Status", "This item is archived. Set Status to Active to change it");
      continue;
    }
    const kind = Object.keys(changes).length || quantityDelta || archive || restore ? "update" : "unchanged";
    plan.push({ row: r.row, kind, itemId: existing.id, data: changes, quantityDelta, archive, restore, name });
  }
  return { plan, errors };
}
