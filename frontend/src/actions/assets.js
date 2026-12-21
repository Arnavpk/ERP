"use server";

// Forwarders to the backend's assets actions (backend/src/services/assets.js).
import { runAction } from "@/lib/run-action";

export async function createAssetAction(...args) {
  return runAction("assets", "createAssetAction", args);
}

export async function updateAssetAction(...args) {
  return runAction("assets", "updateAssetAction", args);
}

export async function assignAssetAction(...args) {
  return runAction("assets", "assignAssetAction", args);
}

export async function returnAssetAction(...args) {
  return runAction("assets", "returnAssetAction", args);
}

export async function archiveAssetAction(...args) {
  return runAction("assets", "archiveAssetAction", args);
}

export async function restoreAssetAction(...args) {
  return runAction("assets", "restoreAssetAction", args);
}

export async function transferAssetAction(...args) {
  return runAction("assets", "transferAssetAction", args);
}

export async function createAssetCategoryAction(...args) {
  return runAction("assets", "createAssetCategoryAction", args);
}

export async function updateAssetCategoryAction(...args) {
  return runAction("assets", "updateAssetCategoryAction", args);
}

export async function setAssetCategoryActiveAction(...args) {
  return runAction("assets", "setAssetCategoryActiveAction", args);
}
