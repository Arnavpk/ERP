import nodemailer from "nodemailer";
import { prisma } from "./prisma.js";
import { decryptSecret } from "./secrets.mjs";
import { buildWhatsAppProbe, buildWhatsAppRequest, messageIdFrom } from "./whatsapp-api.mjs";
import { normalizePhone } from "@oms/shared/whatsapp.js";

// Outbound email (SMTP) and WhatsApp Business API. Credentials are stored encrypted per brand,
// optionally overridden per location, and are decrypted only here, on the server, at send time.

const TIMEOUT_MS = 15000;

/**
 * The config that applies to an office: its location's own config first, else the brand-wide one.
 * With `locationOnly`, the brand-wide one is never used.
 */
export async function configForOffice(kind, officeId, { locationOnly = false } = {}) {
  const office = await prisma.office.findUnique({ where: { id: officeId }, select: { location: { select: { id: true, brandId: true, isActive: true, brand: { select: { isActive: true } } } } } });
  const loc = office?.location;
  if (!loc) return null;
  const model = kind === "smtp" ? prisma.smtpConfiguration : prisma.whatsAppConfiguration;
  const own = await model.findFirst({ where: { brandId: loc.brandId, locationId: loc.id, isActive: true } });
  if (own || locationOnly) return own;
  return model.findFirst({ where: { brandId: loc.brandId, locationId: null, isActive: true } });
}

function transportFor(cfg) {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure, // true = implicit TLS (465); false = STARTTLS when the server offers it
    requireTLS: !cfg.secure && cfg.port !== 25,
    auth: { user: cfg.username, pass: decryptSecret(cfg.passwordEnc) },
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });
}

const short = (e) => String(e?.response || e?.message || e).replace(/\s+/g, " ").slice(0, 480);

async function recordTest(kind, id, ok, message) {
  const model = kind === "smtp" ? prisma.smtpConfiguration : prisma.whatsAppConfiguration;
  await model.update({ where: { id }, data: { lastTestedAt: new Date(), lastTestOk: ok, lastTestMessage: message.slice(0, 500) } });
}

/** Connects and logs in without sending anything. */
export async function testSmtp(cfg) {
  try {
    await transportFor(cfg).verify();
    await recordTest("smtp", cfg.id, true, `Connected to ${cfg.host}:${cfg.port} and signed in.`);
    return { ok: true, message: `Connected to ${cfg.host}:${cfg.port} and signed in.` };
  } catch (e) {
    const message = `Connection failed: ${short(e)}`;
    await recordTest("smtp", cfg.id, false, message);
    return { ok: false, message };
  }
}

export async function sendEmail(cfg, { to, subject, text, html, officeId = null, recipientUserId = null, triggeredById = null, templateKey = null }) {
  const from = cfg.fromName ? `"${cfg.fromName.replace(/"/g, "")}" <${cfg.fromEmail}>` : cfg.fromEmail;
  const replyTo = cfg.replyToEmail ? (cfg.replyToName ? `"${cfg.replyToName.replace(/"/g, "")}" <${cfg.replyToEmail}>` : cfg.replyToEmail) : undefined;
  try {
    const info = await transportFor(cfg).sendMail({ from, to, replyTo, subject, text, html });
    await prisma.notificationLog.create({ data: { channel: "EMAIL", status: "SENT", officeId, recipientUserId, recipient: to, subject, templateKey, providerMessageId: info.messageId?.slice(0, 255), smtpConfigId: cfg.id, triggeredById } });
    return { ok: true, messageId: info.messageId };
  } catch (e) {
    const error = short(e);
    await prisma.notificationLog.create({ data: { channel: "EMAIL", status: "FAILED", officeId, recipientUserId, recipient: to, subject, templateKey, error, smtpConfigId: cfg.id, triggeredById } });
    return { ok: false, error };
  }
}

async function call(url, init) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "manual" });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { res, text, json };
}

const providerError = (json, text) => json?.error?.message || json?.message || json?.error || text.slice(0, 300) || "no details";

export async function testWhatsApp(cfg) {
  let message;
  let ok = false;
  try {
    const { url, init } = buildWhatsAppProbe(cfg, decryptSecret(cfg.authKeyEnc));
    const { res, json, text } = await call(url, init);
    if (res.status === 401 || res.status === 403) message = `The provider rejected the credentials (HTTP ${res.status}): ${providerError(json, text)}`;
    else if (res.status >= 500) message = `The provider answered with an error (HTTP ${res.status}).`;
    else {
      ok = true;
      message = res.ok ? `Connected: the provider accepted the credentials (HTTP ${res.status}).` : `Reached the API (HTTP ${res.status}); credentials were not rejected. Send a test message to confirm.`;
    }
  } catch (e) {
    message = `Could not reach ${new URL(cfg.apiUrl.replaceAll("{phoneNumberId}", "x")).host}: ${short(e)}`;
  }
  await recordTest("whatsapp", cfg.id, ok, message);
  return { ok, message };
}

export async function sendWhatsApp(cfg, { to, message, officeId = null, recipientUserId = null, triggeredById = null, templateKey = null }) {
  const number = normalizePhone(to);
  if (!number) return { ok: false, error: "That phone number doesn't look valid." };
  let result;
  try {
    const { url, init } = buildWhatsAppRequest(cfg, decryptSecret(cfg.authKeyEnc), { to: number, message });
    const { res, json, text } = await call(url, init);
    result = res.ok ? { ok: true, messageId: messageIdFrom(json) } : { ok: false, error: `HTTP ${res.status}: ${String(providerError(json, text)).slice(0, 400)}` };
  } catch (e) {
    result = { ok: false, error: short(e) };
  }
  await prisma.notificationLog.create({
    data: { channel: "WHATSAPP", status: result.ok ? "SENT" : "FAILED", officeId, recipientUserId, recipient: number, templateKey, error: result.error, providerMessageId: result.messageId ? String(result.messageId).slice(0, 255) : null, whatsappConfigId: cfg.id, triggeredById },
  });
  return result;
}
