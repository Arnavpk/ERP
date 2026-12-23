"use server";

// Forwarders to the backend's admins actions (backend/src/services/admins.js).
import { runAction } from "@/lib/run-action";

export async function assignAdminAction(...args) {
  return runAction("admins", "assignAdminAction", args);
}

export async function endAdminAssignmentAction(...args) {
  return runAction("admins", "endAdminAssignmentAction", args);
}

export async function updateAdminAction(...args) {
  return runAction("admins", "updateAdminAction", args);
}

export async function resetAdminPasswordAction(...args) {
  return runAction("admins", "resetAdminPasswordAction", args);
}

export async function setAdminActiveAction(...args) {
  return runAction("admins", "setAdminActiveAction", args);
}

export async function deleteAdminAction(...args) {
  return runAction("admins", "deleteAdminAction", args);
}
