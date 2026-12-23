"use server";

// Forwarders to the backend's employees actions (backend/src/services/employees.js).
import { runAction } from "@/lib/run-action";

export async function createEmployeeAction(...args) {
  return runAction("employees", "createEmployeeAction", args);
}

export async function updateEmployeeAction(...args) {
  return runAction("employees", "updateEmployeeAction", args);
}

export async function resetEmployeePasswordAction(...args) {
  return runAction("employees", "resetEmployeePasswordAction", args);
}

export async function setEmployeeActiveAction(...args) {
  return runAction("employees", "setEmployeeActiveAction", args);
}

export async function deleteEmployeeAction(...args) {
  return runAction("employees", "deleteEmployeeAction", args);
}
