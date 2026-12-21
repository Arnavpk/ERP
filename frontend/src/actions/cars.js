"use server";

// Forwarders to the backend's cars actions (backend/src/services/cars.js).
import { runAction } from "@/lib/run-action";

export async function createCarAction(...args) {
  return runAction("cars", "createCarAction", args);
}

export async function updateCarAction(...args) {
  return runAction("cars", "updateCarAction", args);
}

export async function setCarActiveAction(...args) {
  return runAction("cars", "setCarActiveAction", args);
}

export async function requestCarAction(...args) {
  return runAction("cars", "requestCarAction", args);
}

export async function cancelMyCarRequestAction(...args) {
  return runAction("cars", "cancelMyCarRequestAction", args);
}

export async function assignCarAction(...args) {
  return runAction("cars", "assignCarAction", args, { refresh: false });
}

export async function rejectCarRequestAction(...args) {
  return runAction("cars", "rejectCarRequestAction", args);
}

export async function cancelCarTripAction(...args) {
  return runAction("cars", "cancelCarTripAction", args);
}

export async function completeCarTripAction(...args) {
  return runAction("cars", "completeCarTripAction", args);
}

export async function markWhatsappSentAction(...args) {
  return runAction("cars", "markWhatsappSentAction", args, { refresh: false });
}
