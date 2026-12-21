"use server";

// Forwarders to the backend's auth actions (backend/src/services/auth.js).
import { runAction } from "@/lib/run-action";

export async function loginAction(...args) {
  return runAction("auth", "loginAction", args);
}

export async function logoutAction(...args) {
  return runAction("auth", "logoutAction", args);
}

export async function setupAdminAction(...args) {
  return runAction("auth", "setupAdminAction", args);
}

export async function changePasswordAction(...args) {
  return runAction("auth", "changePasswordAction", args);
}

export async function updateMyProfileAction(...args) {
  return runAction("auth", "updateMyProfileAction", args);
}
