"use server";

// Forwarders to the backend's inventory-excel actions (backend/src/services/inventory-excel.js).
import { runAction } from "@/lib/run-action";

export async function importInventoryAction(...args) {
  return runAction("inventory-excel", "importInventoryAction", args);
}
