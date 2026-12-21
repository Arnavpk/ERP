import { NextResponse } from "next/server";
import { can, categoryScope, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildInventoryWorkbook } from "@/lib/inventory-excel";
import { logActivity } from "@/lib/notify";
import { todayISO } from "@/lib/dates";

/** Downloads the office's inventory as .xlsx, straight from the database (categories the user may see). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(user, "inventory.import_export")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const scope = categoryScope(user, ["inventory.import_export"]);
  const [items, categories] = await Promise.all([
    prisma.inventoryItem.findMany({ where: { officeId: user.officeId, ...scope }, include: { category: true }, orderBy: [{ category: { sortOrder: "asc" } }, { name: "asc" }] }),
    prisma.inventoryCategory.findMany({ where: { officeId: user.officeId, isActive: true, ...(scope.categoryId ? { id: scope.categoryId } : {}) }, orderBy: { sortOrder: "asc" } }),
  ]);
  const buffer = await buildInventoryWorkbook({ officeName: user.office.name, items, categories });
  const fileName = `inventory-${user.office.name.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase()}-${todayISO()}.xlsx`;
  await prisma.inventoryImportLog.create({ data: { officeId: user.officeId, userId: user.id, direction: "EXPORT", fileName, status: "COMPLETED", totalRows: items.length } });
  await logActivity(prisma, { officeId: user.officeId, userId: user.id, action: "INVENTORY_EXPORTED", entityType: "InventoryItem", description: `Exported ${items.length} inventory items to Excel` });
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
