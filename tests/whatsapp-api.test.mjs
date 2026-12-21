// WhatsApp provider request building.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildWhatsAppProbe, buildWhatsAppRequest, messageIdFrom } from "../src/lib/whatsapp-api.mjs";

test("Meta Cloud API: phone number id in the URL, bearer token, Meta body", () => {
  const cfg = { provider: "meta", apiUrl: "https://graph.facebook.com/v21.0/{phoneNumberId}/messages", phoneNumberId: "123", authType: "BEARER" };
  const { url, init } = buildWhatsAppRequest(cfg, "tok", { to: "919876543210", message: "Hi" });
  assert.equal(url, "https://graph.facebook.com/v21.0/123/messages");
  assert.equal(init.headers.Authorization, "Bearer tok");
  assert.deepEqual(JSON.parse(init.body).text, { preview_url: false, body: "Hi" });
  assert.equal(JSON.parse(init.body).messaging_product, "whatsapp");
  assert.equal(buildWhatsAppProbe(cfg, "tok").url, "https://graph.facebook.com/v21.0/123");
});

test("header and query-parameter keys for aggregators", () => {
  let r = buildWhatsAppRequest({ provider: "gupshup", apiUrl: "https://api.example.com/send", authType: "API_KEY_HEADER", authHeaderName: "apikey", senderId: "IMGW" }, "k1", { to: "91", message: "x" });
  assert.equal(r.init.headers.apikey, "k1");
  assert.equal(JSON.parse(r.init.body).from, "IMGW");
  r = buildWhatsAppRequest({ provider: "custom", apiUrl: "https://api.example.com/send?x=1", authType: "QUERY_PARAM", authHeaderName: "key" }, "k 2", { to: "91", message: "x" });
  assert.equal(new URL(r.url).searchParams.get("key"), "k 2");
  assert.equal(r.init.headers.Authorization, undefined);
  r = buildWhatsAppRequest({ provider: "netcore", apiUrl: "https://api.example.com", authType: "BASIC" }, "user:pass", { to: "91", message: "x" });
  assert.equal(r.init.headers.Authorization, `Basic ${Buffer.from("user:pass").toString("base64")}`);
});

test("message ids from common response shapes", () => {
  assert.equal(messageIdFrom({ messages: [{ id: "wamid.1" }] }), "wamid.1");
  assert.equal(messageIdFrom({ messageId: "m2" }), "m2");
  assert.equal(messageIdFrom({}), null);
});
