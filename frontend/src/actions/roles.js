"use server";

// Forwarders to the backend's roles actions (backend/src/services/roles.js).
import { runAction } from "@/lib/run-action";

export async function createRoleAction(...args) {
  return runAction("roles", "createRoleAction", args);
}

export async function updateRoleAction(...args) {
  return runAction("roles", "updateRoleAction", args);
}

export async function setRoleActiveAction(...args) {
  return runAction("roles", "setRoleActiveAction", args);
}

export async function deleteRoleAction(...args) {
  return runAction("roles", "deleteRoleAction", args);
}
