"use server";

// Forwarders to the backend's inventory-requests actions (backend/src/services/inventory-requests.js).
import { runAction } from "@/lib/run-action";

export async function createInventoryRequestAction(...args) {
  return runAction("inventory-requests", "createInventoryRequestAction", args);
}

export async function cancelInventoryRequestAction(...args) {
  return runAction("inventory-requests", "cancelInventoryRequestAction", args);
}

export async function rejectInventoryRequestAction(...args) {
  return runAction("inventory-requests", "rejectInventoryRequestAction", args);
}

export async function issueInventoryRequestAction(...args) {
  return runAction("inventory-requests", "issueInventoryRequestAction", args);
}

export async function returnInventoryItemAction(...args) {
  return runAction("inventory-requests", "returnInventoryItemAction", args);
}

export async function createInventoryCategoryAction(...args) {
  return runAction("inventory-requests", "createInventoryCategoryAction", args);
}

export async function updateInventoryCategoryAction(...args) {
  return runAction("inventory-requests", "updateInventoryCategoryAction", args);
}

export async function setInventoryCategoryActiveAction(...args) {
  return runAction("inventory-requests", "setInventoryCategoryActiveAction", args);
}
