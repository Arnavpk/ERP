"use server";

// Forwarders to the backend's organization actions (backend/src/services/organization.js).
import { runAction } from "@/lib/run-action";

export async function createBrandAction(...args) {
  return runAction("organization", "createBrandAction", args);
}

export async function updateBrandAction(...args) {
  return runAction("organization", "updateBrandAction", args);
}

export async function setBrandActiveAction(...args) {
  return runAction("organization", "setBrandActiveAction", args);
}

export async function createLocationAction(...args) {
  return runAction("organization", "createLocationAction", args);
}

export async function updateLocationAction(...args) {
  return runAction("organization", "updateLocationAction", args);
}

export async function setLocationActiveAction(...args) {
  return runAction("organization", "setLocationActiveAction", args);
}

export async function createOfficeAction(...args) {
  return runAction("organization", "createOfficeAction", args);
}

export async function updateOfficeAction(...args) {
  return runAction("organization", "updateOfficeAction", args);
}

export async function setOfficeActiveAction(...args) {
  return runAction("organization", "setOfficeActiveAction", args);
}
