// Views for the Super Admin's SMTP and WhatsApp settings. Secrets never leave the backend.
import { prisma } from "../../lib/prisma.js";
import { requireSuperAdmin } from "../../lib/auth.js";

/** Only what the browser may see: never the encrypted values, just whether they are set. */
function publicConfig(kind, c) {
  const base = { id: c.id, brandId: c.brandId, locationId: c.locationId, isActive: c.isActive, lastTestedAt: c.lastTestedAt, lastTestOk: c.lastTestOk, lastTestMessage: c.lastTestMessage };
  if (kind === "smtp") return { ...base, provider: c.provider, host: c.host, port: c.port, secure: c.secure, username: c.username, fromEmail: c.fromEmail, fromName: c.fromName, replyToEmail: c.replyToEmail, replyToName: c.replyToName, hasPassword: !!c.passwordEnc };
  return { ...base, provider: c.provider, senderId: c.senderId, apiUrl: c.apiUrl, authType: c.authType, authHeaderName: c.authHeaderName, phoneNumberId: c.phoneNumberId, businessAccountId: c.businessAccountId, hasKey: !!c.authKeyEnc, hasWebhookToken: !!c.webhookVerifyTokenEnc };
}

async function communicationView(kind) {
  await requireSuperAdmin();
  const smtp = kind === "smtp";
  const model = smtp ? prisma.smtpConfiguration : prisma.whatsAppConfiguration;
  const [configs, brands, logs] = await Promise.all([
    model.findMany({ include: { brand: true, location: true, updatedBy: { select: { name: true } } }, orderBy: [{ isActive: "desc" }, { brand: { name: "asc" } }, { locationId: "asc" }] }),
    prisma.brand.findMany({ include: { locations: { where: { isActive: true }, orderBy: { name: "asc" } } }, orderBy: { name: "asc" } }),
    prisma.notificationLog.findMany({ where: { channel: smtp ? "EMAIL" : "WHATSAPP" }, include: { triggeredBy: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  return {
    configs: configs.map((c) => ({
      ...publicConfig(kind, c),
      brand: { id: c.brand.id, name: c.brand.name },
      location: c.location ? { id: c.location.id, name: c.location.name } : null,
      updatedBy: c.updatedBy,
      updatedAt: c.updatedAt,
    })),
    brands,
    logs,
  };
}

export default {
  "/communication/smtp": () => communicationView("smtp"),
  "/communication/whatsapp": () => communicationView("whatsapp"),
};
