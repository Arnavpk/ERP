"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parse, protectedAction, UserError } from "@/lib/action";
import { smtpConfigSchema, whatsAppConfigSchema } from "@/lib/validation";
import { logActivity } from "@/lib/notify";
import { encryptSecret, SecretKeyError } from "@/lib/secrets.mjs";
import { sendEmail, sendWhatsApp, testSmtp, testWhatsApp } from "@/lib/communication";

// Super Admin only. Passwords, keys and tokens are encrypted before they are stored and are never
// returned to the browser: the forms only learn whether a value is set.

const idSchema = z.coerce.number().int().positive();

function refresh() {
  revalidatePath("/communication", "layout");
}

function encrypt(value) {
  try {
    return encryptSecret(value);
  } catch (e) {
    if (e instanceof SecretKeyError) throw new UserError(e.message);
    throw e;
  }
}

async function checkScope(brandId, locationId) {
  const brand = await prisma.brand.findUnique({ where: { id: brandId } });
  if (!brand) throw new UserError("Brand not found.");
  if (locationId) {
    const loc = await prisma.location.findFirst({ where: { id: locationId, brandId } });
    if (!loc) throw new UserError("That location doesn't belong to the selected brand.");
    return `${brand.name} · ${loc.name}`;
  }
  return `${brand.name} (all locations)`;
}

async function assertScopeFree(model, brandId, locationId, exceptId) {
  const clash = await model.findFirst({ where: { brandId, locationId: locationId ?? null, isActive: true, NOT: exceptId ? { id: exceptId } : undefined } });
  if (clash) throw new UserError("There is already an active configuration for that brand and location. Edit it, or deactivate it first.");
}

// ─────────────── SMTP ───────────────

export const saveSmtpConfigAction = protectedAction(async (user, configId, formData) => {
  const id = configId ? idSchema.parse(configId) : null;
  const data = parse(smtpConfigSchema, formData);
  const scope = await checkScope(data.brandId, data.locationId);
  const current = id ? await prisma.smtpConfiguration.findUnique({ where: { id } }) : null;
  if (id && !current) throw new UserError("Configuration not found.");
  if (!id && !data.password) throw new UserError("Enter the SMTP password.");
  if (!current || current.isActive) await assertScopeFree(prisma.smtpConfiguration, data.brandId, data.locationId, id);
  const fields = {
    brandId: data.brandId,
    locationId: data.locationId,
    provider: data.provider,
    host: data.host.toLowerCase(),
    port: data.port,
    secure: data.security === "ssl",
    username: data.username,
    fromEmail: data.fromEmail,
    fromName: data.fromName,
    replyToEmail: data.replyToEmail || null,
    replyToName: data.replyToName,
    updatedById: user.id,
    ...(data.password ? { passwordEnc: encrypt(data.password) } : {}),
  };
  // Connection details changed → the last test no longer applies.
  const reset = { lastTestedAt: null, lastTestOk: null, lastTestMessage: null };
  await prisma.$transaction(async (tx) => {
    const saved = id ? await tx.smtpConfiguration.update({ where: { id }, data: { ...fields, ...reset } }) : await tx.smtpConfiguration.create({ data: fields });
    await logActivity(tx, { userId: user.id, action: id ? "SMTP_CONFIG_UPDATED" : "SMTP_CONFIG_CREATED", entityType: "SmtpConfiguration", entityId: saved.id, description: `SMTP for ${scope} ${id ? "updated" : "added"} (${fields.host}:${fields.port}${data.password ? ", password set" : ""})` });
  });
  refresh();
  return { message: `SMTP settings for ${scope} saved. Test the connection next.` };
}, { access: "SUPER_ADMIN" });

export const setSmtpConfigActiveAction = protectedAction(async (user, configId, active) => {
  const id = idSchema.parse(configId);
  const isActive = z.boolean().parse(active);
  const cfg = await prisma.smtpConfiguration.findUnique({ where: { id } });
  if (!cfg) throw new UserError("Configuration not found.");
  if (isActive) await assertScopeFree(prisma.smtpConfiguration, cfg.brandId, cfg.locationId, id);
  await prisma.$transaction(async (tx) => {
    await tx.smtpConfiguration.update({ where: { id }, data: { isActive, updatedById: user.id } });
    await logActivity(tx, { userId: user.id, action: isActive ? "SMTP_CONFIG_ACTIVATED" : "SMTP_CONFIG_DEACTIVATED", entityType: "SmtpConfiguration", entityId: id, description: `SMTP ${cfg.host} ${isActive ? "activated" : "deactivated"}` });
  });
  refresh();
  return { message: isActive ? "Configuration activated." : "Configuration deactivated." };
}, { access: "SUPER_ADMIN" });

export const testSmtpConfigAction = protectedAction(async (user, configId) => {
  const cfg = await prisma.smtpConfiguration.findUnique({ where: { id: idSchema.parse(configId) } });
  if (!cfg) throw new UserError("Configuration not found.");
  const result = await testSmtp(cfg);
  refresh();
  if (!result.ok) throw new UserError(result.message);
  return { message: result.message };
}, { access: "SUPER_ADMIN" });

export const sendTestEmailAction = protectedAction(async (user, configId, to) => {
  const cfg = await prisma.smtpConfiguration.findUnique({ where: { id: idSchema.parse(configId) }, include: { brand: true, location: true } });
  if (!cfg) throw new UserError("Configuration not found.");
  const recipient = z.email("Enter a valid email address").parse(String(to || "").trim().toLowerCase());
  const scope = cfg.location ? `${cfg.brand.name} · ${cfg.location.name}` : cfg.brand.name;
  const result = await sendEmail(cfg, {
    to: recipient,
    subject: `Test email from ${scope}`,
    text: `This is a test email sent by ${user.name} from the Office Management System to check the SMTP settings for ${scope}.\n\nIf you received it, email delivery works.`,
    templateKey: "test",
    triggeredById: user.id,
  });
  await prisma.smtpConfiguration.update({ where: { id: cfg.id }, data: { lastTestedAt: new Date(), lastTestOk: result.ok, lastTestMessage: (result.ok ? `Test email sent to ${recipient}.` : `Test email failed: ${result.error}`).slice(0, 500) } });
  refresh();
  if (!result.ok) throw new UserError(`The test email could not be sent: ${result.error}`);
  return { message: `Test email sent to ${recipient}.` };
}, { access: "SUPER_ADMIN" });

// ─────────────── WhatsApp ───────────────

export const saveWhatsAppConfigAction = protectedAction(async (user, configId, formData) => {
  const id = configId ? idSchema.parse(configId) : null;
  const data = parse(whatsAppConfigSchema, formData);
  const scope = await checkScope(data.brandId, data.locationId);
  const current = id ? await prisma.whatsAppConfiguration.findUnique({ where: { id } }) : null;
  if (id && !current) throw new UserError("Configuration not found.");
  if (!id && !data.authKey) throw new UserError("Enter the API access token or key.");
  if (!current || current.isActive) await assertScopeFree(prisma.whatsAppConfiguration, data.brandId, data.locationId, id);
  const fields = {
    brandId: data.brandId,
    locationId: data.locationId,
    provider: data.provider,
    senderId: data.senderId,
    apiUrl: data.apiUrl,
    authType: data.authType,
    authHeaderName: ["API_KEY_HEADER", "QUERY_PARAM"].includes(data.authType) ? data.authHeaderName : null,
    phoneNumberId: data.phoneNumberId,
    businessAccountId: data.businessAccountId,
    updatedById: user.id,
    ...(data.authKey ? { authKeyEnc: encrypt(data.authKey) } : {}),
    ...(data.webhookVerifyToken ? { webhookVerifyTokenEnc: encrypt(data.webhookVerifyToken) } : {}),
  };
  const reset = { lastTestedAt: null, lastTestOk: null, lastTestMessage: null };
  await prisma.$transaction(async (tx) => {
    const saved = id ? await tx.whatsAppConfiguration.update({ where: { id }, data: { ...fields, ...reset } }) : await tx.whatsAppConfiguration.create({ data: fields });
    await logActivity(tx, { userId: user.id, action: id ? "WHATSAPP_CONFIG_UPDATED" : "WHATSAPP_CONFIG_CREATED", entityType: "WhatsAppConfiguration", entityId: saved.id, description: `WhatsApp (${data.provider}) for ${scope} ${id ? "updated" : "added"}${data.authKey ? ", key set" : ""}` });
  });
  refresh();
  return { message: `WhatsApp settings for ${scope} saved. Test the connection next.` };
}, { access: "SUPER_ADMIN" });

export const setWhatsAppConfigActiveAction = protectedAction(async (user, configId, active) => {
  const id = idSchema.parse(configId);
  const isActive = z.boolean().parse(active);
  const cfg = await prisma.whatsAppConfiguration.findUnique({ where: { id } });
  if (!cfg) throw new UserError("Configuration not found.");
  if (isActive) await assertScopeFree(prisma.whatsAppConfiguration, cfg.brandId, cfg.locationId, id);
  await prisma.$transaction(async (tx) => {
    await tx.whatsAppConfiguration.update({ where: { id }, data: { isActive, updatedById: user.id } });
    await logActivity(tx, { userId: user.id, action: isActive ? "WHATSAPP_CONFIG_ACTIVATED" : "WHATSAPP_CONFIG_DEACTIVATED", entityType: "WhatsAppConfiguration", entityId: id, description: `WhatsApp (${cfg.provider}) ${isActive ? "activated" : "deactivated"}` });
  });
  refresh();
  return { message: isActive ? "Configuration activated." : "Configuration deactivated." };
}, { access: "SUPER_ADMIN" });

export const testWhatsAppConfigAction = protectedAction(async (user, configId) => {
  const cfg = await prisma.whatsAppConfiguration.findUnique({ where: { id: idSchema.parse(configId) } });
  if (!cfg) throw new UserError("Configuration not found.");
  const result = await testWhatsApp(cfg);
  refresh();
  if (!result.ok) throw new UserError(result.message);
  return { message: result.message };
}, { access: "SUPER_ADMIN" });

export const sendTestWhatsAppAction = protectedAction(async (user, configId, phone, text) => {
  const cfg = await prisma.whatsAppConfiguration.findUnique({ where: { id: idSchema.parse(configId) } });
  if (!cfg) throw new UserError("Configuration not found.");
  const message = z.string().trim().min(1, "Type a message").max(1000).parse(text || "Test message from the Office Management System.");
  const result = await sendWhatsApp(cfg, { to: String(phone || ""), message, templateKey: "test", triggeredById: user.id });
  await prisma.whatsAppConfiguration.update({ where: { id: cfg.id }, data: { lastTestedAt: new Date(), lastTestOk: result.ok, lastTestMessage: (result.ok ? "Test message accepted by the provider." : `Test message failed: ${result.error}`).slice(0, 500) } });
  refresh();
  if (!result.ok) throw new UserError(`The test message failed: ${result.error}`);
  return { message: "Test message accepted by the provider." };
}, { access: "SUPER_ADMIN" });
