"use server";

// Forwarders to the backend's inventory actions (backend/src/services/inventory.js).
import { runAction } from "@/lib/run-action";

export async function createItemAction(...args) {
  return runAction("inventory", "createItemAction", args);
}

export async function updateItemAction(...args) {
  return runAction("inventory", "updateItemAction", args);
}

export async function archiveItemAction(...args) {
  return runAction("inventory", "archiveItemAction", args);
}

export async function restoreItemAction(...args) {
  return runAction("inventory", "restoreItemAction", args);
}

export async function stockInAction(...args) {
  return runAction("inventory", "stockInAction", args);
}

export async function stockOutAction(...args) {
  return runAction("inventory", "stockOutAction", args);
}

export async function recordUsageAction(...args) {
  return runAction("inventory", "recordUsageAction", args);
}
