"use server";

// Forwarders to the backend's communication actions (backend/src/services/communication.js).
import { runAction } from "@/lib/run-action";

export async function saveSmtpConfigAction(...args) {
  return runAction("communication", "saveSmtpConfigAction", args);
}

export async function setSmtpConfigActiveAction(...args) {
  return runAction("communication", "setSmtpConfigActiveAction", args);
}

export async function testSmtpConfigAction(...args) {
  return runAction("communication", "testSmtpConfigAction", args);
}

export async function sendTestEmailAction(...args) {
  return runAction("communication", "sendTestEmailAction", args);
}

export async function saveWhatsAppConfigAction(...args) {
  return runAction("communication", "saveWhatsAppConfigAction", args);
}

export async function setWhatsAppConfigActiveAction(...args) {
  return runAction("communication", "setWhatsAppConfigActiveAction", args);
}

export async function testWhatsAppConfigAction(...args) {
  return runAction("communication", "testWhatsAppConfigAction", args);
}

export async function sendTestWhatsAppAction(...args) {
  return runAction("communication", "sendTestWhatsAppAction", args);
}
