// Builds the HTTP request for a WhatsApp Business API provider. Pure, unit-tested.
//
// Providers differ, so the body follows the provider:
//   meta     → Meta Cloud API: { messaging_product: "whatsapp", to, type: "text", text: { body } }
//              apiUrl may contain {phoneNumberId}, e.g. https://graph.facebook.com/v21.0/{phoneNumberId}/messages
//   others   → a common JSON shape most aggregators (chat360, netcore, gupshup, custom) accept or can
//              map: { to, from, type: "text", message, text: { body } }
// Free-form text only reaches people who messaged the business in the last 24 hours on Meta;
// template messages are a follow-up when event notifications are switched on.

export function applyAuth({ authType, authHeaderName }, key, url, headers) {
  const u = new URL(url);
  if (authType === "BEARER") headers.Authorization = `Bearer ${key}`;
  else if (authType === "BASIC") headers.Authorization = `Basic ${/:/.test(key) ? Buffer.from(key).toString("base64") : key}`;
  else if (authType === "API_KEY_HEADER") headers[authHeaderName || "apikey"] = key;
  else if (authType === "QUERY_PARAM") u.searchParams.set(authHeaderName || "apikey", key);
  return u.toString();
}

export function resolveUrl(config) {
  return String(config.apiUrl).replaceAll("{phoneNumberId}", encodeURIComponent(config.phoneNumberId || ""));
}

export function buildWhatsAppRequest(config, key, { to, message }) {
  const headers = { "Content-Type": "application/json", Accept: "application/json" };
  const url = applyAuth(config, key, resolveUrl(config), headers);
  const body =
    config.provider === "meta"
      ? { messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { preview_url: false, body: message } }
      : { to, from: config.senderId || undefined, type: "text", message, text: { body: message } };
  return { url, init: { method: "POST", headers, body: JSON.stringify(body) } };
}

/** A harmless authenticated GET used by "Test connection". */
export function buildWhatsAppProbe(config, key) {
  const headers = { Accept: "application/json" };
  let target = resolveUrl(config);
  if (config.provider === "meta" && config.phoneNumberId) {
    const u = new URL(target);
    target = `${u.origin}${u.pathname.replace(/\/messages\/?$/, "")}`; // the phone number object itself
  }
  return { url: applyAuth(config, key, target, headers), init: { method: "GET", headers } };
}

/** Pulls a provider message id out of common response shapes. */
export function messageIdFrom(json) {
  return json?.messages?.[0]?.id || json?.messageId || json?.message_id || json?.id || json?.data?.id || null;
}
