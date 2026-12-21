// The Excel import planner: validation, duplicate detection and per-change permissions (no DB).
import { test } from "node:test";
import assert from "node:assert/strict";
import { planImport } from "../src/lib/inventory-import.mjs";

const units = [{ value: "Pieces", decimal: false }, { value: "Kg", decimal: true }];
const categories = [{ id: 1, name: "Pantry Items", code: "PAN" }, { id: 2, name: "Stationery", code: "STA" }];
const items = [
  { id: 10, itemCode: "PAN-0001", name: "Tea", categoryId: 1, unit: "Kg", quantity: 5, minStockLevel: 1, location: null, description: null, isActive: true },
  { id: 11, itemCode: "STA-0001", name: "Pens", categoryId: 2, unit: "Pieces", quantity: 100, minStockLevel: 10, location: "Cabinet", description: null, isActive: true },
  { id: 12, itemCode: "STA-0002", name: "Old stapler", categoryId: 2, unit: "Pieces", quantity: 0, minStockLevel: 0, location: null, description: null, isActive: false },
];
const all = () => true;
const row = (n, o) => ({ row: n, itemCode: "", name: "", category: "", unit: "", quantity: "", minStockLevel: "", location: "", description: "", status: "", ...o });
const plan = (rows, allowed = all) => planImport({ rows, items, categories, units, allowed });

test("unchanged rows, updates and new items are told apart", () => {
  const { plan: p, errors } = plan([
    row(2, { itemCode: "PAN-0001", name: "Tea", category: "Pantry Items", unit: "Kg", quantity: "5", minStockLevel: "1" }),
    row(3, { itemCode: "STA-0001", name: "Blue pens", category: "STA", unit: "Pieces", quantity: "80", location: "Cabinet" }),
    row(4, { name: "Coffee", category: "pantry items", unit: "kg", quantity: "2.5" }),
  ]);
  assert.deepEqual(errors, []);
  assert.deepEqual(p.map((x) => x.kind), ["unchanged", "update", "create"]);
  assert.equal(p[1].data.name, "Blue pens");
  assert.equal(p[1].quantityDelta, -20);
  assert.equal(p[2].quantityDelta, 2.5);
  assert.equal(p[2].data.categoryId, 1);
});

test("duplicates in the file are refused on every copy", () => {
  const { plan: p, errors } = plan([
    row(2, { itemCode: "STA-0001", name: "Pens", category: "STA", unit: "Pieces" }),
    row(3, { itemCode: "sta-0001", name: "Pens", category: "STA", unit: "Pieces" }),
    row(4, { name: "Glue", category: "STA", unit: "Pieces" }),
    row(5, { name: "glue", category: "Stationery", unit: "Pieces" }),
  ]);
  assert.equal(p.length, 0);
  assert.deepEqual(errors.map((e) => e.row), [2, 3, 4, 5]);
});

test("bad categories, units, quantities and statuses are reported with the column", () => {
  const { errors } = plan([
    row(2, { name: "A", category: "Furniture", unit: "Pieces" }),
    row(3, { name: "B", category: "STA", unit: "Dozen" }),
    row(4, { name: "C", category: "STA", unit: "Pieces", quantity: "1.5" }),
    row(5, { name: "D", category: "STA", unit: "Pieces", quantity: "-1" }),
    row(6, { name: "E", category: "STA", unit: "Pieces", status: "Maybe" }),
    row(7, { name: "", category: "STA", unit: "Pieces", itemCode: "X-1" }),
  ]);
  assert.deepEqual(errors.map((e) => [e.row, e.field]), [[2, "Category"], [3, "Unit"], [4, "Available Qty"], [5, "Available Qty"], [6, "Status"], [7, "Item Name"]]);
});

test("rows without a code match an existing item by category + name", () => {
  const { plan: p, errors } = plan([row(2, { name: "pens", category: "STA", unit: "Pieces", location: "Cabinet" })]);
  assert.deepEqual(errors, []);
  assert.equal(p[0].itemId, 11);
});

test("a renamed row can't take another item's name", () => {
  const { errors } = plan([row(2, { itemCode: "PAN-0001", name: "Pens", category: "STA", unit: "Kg" })]);
  assert.equal(errors[0].field, "Item Name");
});

test("each kind of change needs its own permission and category", () => {
  const onlyEdit = (k) => k === "inventory.edit";
  const { errors } = plan(
    [
      row(2, { itemCode: "STA-0001", name: "Pens", category: "STA", unit: "Pieces", quantity: "50" }),
      row(3, { name: "Tape", category: "STA", unit: "Pieces" }),
      row(4, { itemCode: "PAN-0001", name: "Tea", category: "PAN", unit: "Kg", status: "Archived" }),
    ],
    onlyEdit
  );
  assert.deepEqual(errors.map((e) => e.field), ["Available Qty", "Category", "Status"]);
  const pantryOnly = (k, c) => c === 1;
  const r = plan([row(2, { itemCode: "STA-0001", name: "Pens 2", category: "STA", unit: "Pieces" })], pantryOnly);
  assert.equal(r.errors.length, 1);
});

test("archived items must be restored before they change", () => {
  let r = plan([row(2, { itemCode: "STA-0002", name: "Old stapler", category: "STA", unit: "Pieces", quantity: "3", status: "Archived" })]);
  assert.equal(r.errors[0].field, "Status");
  r = plan([row(2, { itemCode: "STA-0002", name: "Old stapler", category: "STA", unit: "Pieces", quantity: "3", status: "Active" })]);
  assert.deepEqual(r.errors, []);
  assert.equal(r.plan[0].restore, true);
  assert.equal(r.plan[0].quantityDelta, 3);
});
