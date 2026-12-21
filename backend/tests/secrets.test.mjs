// Credential encryption at rest.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { decryptSecret, encryptSecret, loadKey, maskSecret, SecretKeyError } from "../src/lib/secrets.mjs";

const key = randomBytes(32);

test("round trip, and every encryption is different", () => {
  const a = encryptSecret("p@ss wörd", key);
  const b = encryptSecret("p@ss wörd", key);
  assert.notEqual(a, b);
  assert.doesNotMatch(a, /p@ss/);
  assert.equal(decryptSecret(a, key), "p@ss wörd");
});

test("tampering or a different key is detected", () => {
  const s = encryptSecret("token", key);
  const parts = s.split(":");
  parts[3] = Buffer.from("tampered").toString("base64");
  assert.throws(() => decryptSecret(parts.join(":"), key), SecretKeyError);
  assert.throws(() => decryptSecret(s, randomBytes(32)), SecretKeyError);
  assert.throws(() => decryptSecret("plaintext", key), SecretKeyError);
});

test("the key must be present and 32 bytes", () => {
  assert.throws(() => loadKey(""), SecretKeyError);
  assert.throws(() => loadKey(Buffer.alloc(16).toString("base64")), SecretKeyError);
  assert.equal(loadKey(key.toString("base64")).length, 32);
});

test("masking shows at most the last 4 characters", () => {
  assert.equal(maskSecret("abcdef123456"), "••••3456");
  assert.equal(maskSecret("abc"), "••••");
});
