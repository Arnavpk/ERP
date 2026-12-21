"use server";

// Forwarders to the backend's notifications actions (backend/src/services/notifications.js).
import { runAction } from "@/lib/run-action";

export async function markNotificationReadAction(...args) {
  return runAction("notifications", "markNotificationReadAction", args);
}

export async function markAllNotificationsReadAction(...args) {
  return runAction("notifications", "markAllNotificationsReadAction", args);
}
