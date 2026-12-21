import "server-only";
import ExcelJS from "exceljs";
import { COLUMNS, MAX_ROWS } from "./inventory-import.mjs";
import { UNITS } from "./constants";

/** Builds the inventory workbook from the database: Items, Categories and Instructions sheets. */
export async function buildInventoryWorkbook({ officeName, items, categories }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Office Management System";
  wb.created = new Date();

  const ws = wb.addWorksheet("Items", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = COLUMNS.map((c) => ({ header: c.header, key: c.key, width: c.width }));
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F4F5" } };
  for (const i of items) {
    ws.addRow({
      itemCode: i.itemCode || "",
      name: i.name,
      category: i.category.name,
      unit: i.unit,
      quantity: Number(i.quantity),
      minStockLevel: Number(i.minStockLevel),
      location: i.location || "",
      description: i.description || "",
      status: i.isActive ? "Active" : "Archived",
    });
  }
  const last = Math.max(items.length + 200, 500);
  const catList = `Categories!$A$2:$A$${categories.length + 1}`;
  for (let r = 2; r <= last; r++) {
    ws.getCell(`C${r}`).dataValidation = { type: "list", allowBlank: true, formulae: [catList] };
    ws.getCell(`D${r}`).dataValidation = { type: "list", allowBlank: true, formulae: [`"${UNITS.map((u) => u.value).join(",")}"`] };
    ws.getCell(`I${r}`).dataValidation = { type: "list", allowBlank: true, formulae: ['"Active,Archived"'] };
  }
  ws.getColumn("quantity").numFmt = "0.##";
  ws.getColumn("minStockLevel").numFmt = "0.##";

  const cs = wb.addWorksheet("Categories");
  cs.columns = [
    { header: "Category", key: "name", width: 24 },
    { header: "Code", key: "code", width: 10 },
  ];
  cs.getRow(1).font = { bold: true };
  for (const c of categories) cs.addRow({ name: c.name, code: c.code });

  const help = wb.addWorksheet("Instructions");
  help.getColumn(1).width = 110;
  [
    `Inventory of ${officeName}, exported ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC.`,
    "Edit the Items sheet and import it back under Inventory → Excel import / export.",
    "The database is the source of truth: always export a fresh copy before editing, so you don't overwrite newer changes.",
    "",
    ...COLUMNS.map((c) => `${c.header}${c.required ? " (required)" : ""}${c.note ? `: ${c.note}` : ""}`),
    "",
    `Units: ${UNITS.map((u) => `${u.value}${u.decimal ? " (decimals allowed)" : ""}`).join(", ")}.`,
    "Rows are never deleted by an import. To retire an item, set its Status to Archived.",
    "Choose “Check only” first to see what would change without saving anything.",
  ].forEach((line) => help.addRow([line]));
  help.getRow(1).font = { bold: true };

  return Buffer.from(await wb.xlsx.writeBuffer());
}

function cellText(cell) {
  const v = cell?.value;
  if (v == null) return "";
  if (typeof v === "object") {
    if ("result" in v) return String(v.result ?? "");
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("text" in v) return String(v.text);
    if (v instanceof Date) return v.toISOString().slice(0, 10);
  }
  return String(v);
}

/** Reads the Items sheet (or the first sheet). Headers are matched by name, in any order. */
export async function readInventoryWorkbook(buffer) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
  } catch {
    throw new Error("This file isn't a valid Excel (.xlsx) workbook.");
  }
  const ws = wb.getWorksheet("Items") || wb.worksheets[0];
  if (!ws) throw new Error("The workbook has no sheets.");
  const header = ws.getRow(1);
  const colOf = {};
  header.eachCell((cell, col) => {
    const text = cellText(cell).trim().toLowerCase();
    const match = COLUMNS.find((c) => c.header.toLowerCase() === text);
    if (match) colOf[match.key] = col;
  });
  const missing = COLUMNS.filter((c) => c.required && !colOf[c.key]).map((c) => c.header);
  if (missing.length) throw new Error(`Missing column(s): ${missing.join(", ")}. Start from an exported file.`);

  const rows = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const rec = { row: r };
    for (const c of COLUMNS) rec[c.key] = colOf[c.key] ? cellText(row.getCell(colOf[c.key])) : "";
    if (COLUMNS.every((c) => !String(rec[c.key]).trim())) continue; // blank row
    rows.push(rec);
    if (rows.length > MAX_ROWS) throw new Error(`Too many rows: at most ${MAX_ROWS} per import.`);
  }
  return rows;
}
