"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { protectedAction, UserError } from "@/lib/action";
import { can } from "@/lib/auth";
import { UNITS } from "@/lib/constants";
import { planImport } from "@/lib/inventory-import.mjs";
import { readInventoryWorkbook } from "@/lib/inventory-excel";
import { changeStock, nextItemCode } from "@/lib/stock";
import { logActivity } from "@/lib/notify";

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Imports the inventory workbook. "check" only validates and returns the summary; "apply" saves
 * every valid row in one transaction (failed rows are listed and left out) and records the import
 * in the history. The database stays the single source of truth.
 */
export const importInventoryAction = protectedAction(async (actor, formData) => {
  const file = formData.get("file");
  const mode = formData.get("mode") === "apply" ? "apply" : "check";
  if (!file || typeof file === "string" || !file.size) throw new UserError("Choose an Excel file to import.");
  if (file.size > MAX_BYTES) throw new UserError("The file is larger than 5 MB.");
  if (!/\.xlsx$/i.test(file.name)) throw new UserError("Only .xlsx files can be imported. Save the file as Excel Workbook (.xlsx).");

  let rows;
  try {
    rows = await readInventoryWorkbook(Buffer.from(await file.arrayBuffer()));
  } catch (e) {
    throw new UserError(e.message);
  }
  if (!rows.length) throw new UserError("The Items sheet has no rows.");

  const [items, categories] = await Promise.all([
    prisma.inventoryItem.findMany({ where: { officeId: actor.officeId } }),
    prisma.inventoryCategory.findMany({ where: { officeId: actor.officeId, isActive: true } }),
  ]);
  const { plan, errors } = planImport({ rows, items, categories, units: UNITS, allowed: (key, categoryId) => can(actor, key, { categoryId }) });
  const count = (k) => plan.filter((p) => p.kind === k).length;
  const summary = {
    fileName: file.name,
    totalRows: rows.length,
    created: count("create"),
    updated: count("update"),
    unchanged: count("unchanged"),
    failed: new Set(errors.map((e) => e.row)).size,
    errors: errors.slice(0, 500),
    stockChanges: plan.filter((p) => p.quantityDelta).length,
  };
  if (mode === "check") return { message: "Check finished. Nothing was saved.", summary, applied: false };

  const changes = plan.filter((p) => p.kind !== "unchanged");
  const status = changes.length === 0 && summary.failed ? "FAILED" : summary.failed ? "PARTIAL" : "COMPLETED";
  await prisma.$transaction(
    async (tx) => {
      const log = await tx.inventoryImportLog.create({
        data: {
          officeId: actor.officeId,
          userId: actor.id,
          direction: "IMPORT",
          fileName: file.name.slice(0, 255),
          status,
          totalRows: rows.length,
          createdCount: summary.created,
          updatedCount: summary.updated,
          skippedCount: summary.unchanged,
          failedCount: summary.failed,
          errors: errors.length ? errors.slice(0, 500) : undefined,
        },
      });
      const note = `Excel import: ${file.name}`.slice(0, 255);
      for (const p of changes) {
        if (p.kind === "create") {
          const { categoryCode, ...data } = p.data;
          const item = await tx.inventoryItem.create({ data: { ...data, itemCode: data.itemCode || (await nextItemCode(tx, actor.officeId, categoryCode)), officeId: actor.officeId, quantity: 0 } });
          if (p.quantityDelta > 0) await changeStock(tx, { item, delta: p.quantityDelta, userId: actor.id, type: "STOCK_IN", note: `Opening stock (${note})`, importLogId: log.id });
          continue;
        }
        const item = await tx.inventoryItem.update({ where: { id: p.itemId }, data: { ...p.data, ...(p.restore ? { isActive: true } : {}), ...(p.archive ? { isActive: false } : {}) } });
        if (p.quantityDelta) await changeStock(tx, { item, delta: p.quantityDelta, userId: actor.id, type: "ADJUSTMENT", note, importLogId: log.id });
      }
      await logActivity(tx, {
        officeId: actor.officeId,
        userId: actor.id,
        action: "INVENTORY_IMPORTED",
        entityType: "InventoryImportLog",
        entityId: log.id,
        description: `Excel import ${file.name}: ${summary.created} added, ${summary.updated} updated, ${summary.unchanged} unchanged, ${summary.failed} failed`,
      });
    },
    { timeout: 120000 }
  );
  revalidatePath("/inventory", "layout");
  revalidatePath("/dashboard");
  return {
    message: summary.failed ? `Imported with ${summary.failed} row(s) skipped. See the list below.` : "Import complete.",
    summary,
    applied: true,
  };
}, { permission: "inventory.import_export" });
