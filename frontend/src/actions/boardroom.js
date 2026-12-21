"use server";

// Forwarders to the backend's boardroom actions (backend/src/services/boardroom.js).
import { runAction } from "@/lib/run-action";

export async function requestBookingAction(...args) {
  return runAction("boardroom", "requestBookingAction", args);
}

export async function withdrawRequestAction(...args) {
  return runAction("boardroom", "withdrawRequestAction", args);
}

export async function approveBookingAction(...args) {
  return runAction("boardroom", "approveBookingAction", args);
}

export async function rejectBookingAction(...args) {
  return runAction("boardroom", "rejectBookingAction", args);
}

export async function cancelBookingAction(...args) {
  return runAction("boardroom", "cancelBookingAction", args);
}

export async function updateBookingAction(...args) {
  return runAction("boardroom", "updateBookingAction", args);
}

export async function blockTimeAction(...args) {
  return runAction("boardroom", "blockTimeAction", args);
}
