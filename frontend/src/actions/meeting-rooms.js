"use server";

// Forwarders to the backend's meeting-rooms actions (backend/src/services/meeting-rooms.js).
import { runAction } from "@/lib/run-action";

export async function createMeetingRoomAction(...args) {
  return runAction("meeting-rooms", "createMeetingRoomAction", args);
}

export async function updateMeetingRoomAction(...args) {
  return runAction("meeting-rooms", "updateMeetingRoomAction", args);
}

export async function setMeetingRoomActiveAction(...args) {
  return runAction("meeting-rooms", "setMeetingRoomActiveAction", args);
}

export async function createAmenityAction(...args) {
  return runAction("meeting-rooms", "createAmenityAction", args);
}

export async function updateAmenityAction(...args) {
  return runAction("meeting-rooms", "updateAmenityAction", args);
}

export async function setAmenityActiveAction(...args) {
  return runAction("meeting-rooms", "setAmenityActiveAction", args);
}
