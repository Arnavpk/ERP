// Encryption at rest for SMTP passwords, WhatsApp keys and webhook tokens (AES-256-GCM).
// The key comes from CONFIG_ENCRYPTION_KEY (32 random bytes, base64) and never leaves the server.
// Stored form: "v1:<iv>:<tag>:<ciphertext>" (base64 parts). No database or Next.js here, so it is unit-tested.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export class SecretKeyError extends Error {}

export function loadKey(raw = process.env.CONFIG_ENCRYPTION_KEY) {
  if (!raw) throw new SecretKeyError("CONFIG_ENCRYPTION_KEY is not set on the server, so credentials can't be stored safely. Add it to the environment and restart.");
  const key = Buffer.from(String(raw).trim(), "base64");
  if (key.length !== 32) throw new SecretKeyError("CONFIG_ENCRYPTION_KEY must be 32 random bytes in base64 (44 characters).");
  return key;
}

export function encryptSecret(plain, key = loadKey()) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), ct.toString("base64")].join(":");
}

export function decryptSecret(stored, key = loadKey()) {
  const [v, iv, tag, ct] = String(stored || "").split(":");
  if (v !== "v1" || !iv || !tag || ct === undefined) throw new SecretKeyError("Stored credential is not in a known format. Re-enter it.");
  try {
    const d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
    d.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(ct, "base64")), d.final()]).toString("utf8");
  } catch {
    throw new SecretKeyError("Stored credential can't be decrypted (was CONFIG_ENCRYPTION_KEY changed?). Re-enter it.");
  }
}

/** For display only: "••••1234". Never send the real value to the browser. */
export function maskSecret(plain) {
  const s = String(plain || "");
  return s.length <= 4 ? "••••" : `••••${s.slice(-4)}`;
}
