import "server-only";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

// The frontend's only way to data: HTTP calls to the Express backend, made from the Next server.
// The browser's session cookie is passed through, so the backend sees the same signed-in user.

export const BACKEND_URL = (process.env.BACKEND_URL || "http://localhost:4000").replace(/\/$/, "");

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

/** JSON.parse that turns ISO timestamps back into Date objects (the backend sends Prisma rows as-is). */
export function parseJson(text) {
  return JSON.parse(text, (_key, value) => (typeof value === "string" && ISO_INSTANT.test(value) ? new Date(value) : value));
}

async function forwardHeaders() {
  const [store, h] = await Promise.all([cookies(), headers()]);
  const out = {};
  const cookie = store.toString();
  if (cookie) out.cookie = cookie;
  const ip = (h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip");
  if (ip) out["x-forwarded-for"] = ip;
  return out;
}

export async function backendFetch(path, init = {}) {
  return fetch(`${BACKEND_URL}${path}`, {
    ...init,
    cache: "no-store",
    headers: { ...(await forwardHeaders()), ...(init.headers || {}) },
  });
}

function toQuery(searchParams) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(searchParams || {})) {
    for (const value of [].concat(v)) if (value !== undefined && value !== null) qs.append(k, String(value));
  }
  const s = qs.toString();
  return s ? `?${s}` : "";
}

/**
 * Loads a page's data from GET /api/views/<path>. Follows the backend's answer the way the page
 * guards used to: signed out → /login, not allowed → redirect, missing record → 404 page.
 */
export async function getView(path, searchParams) {
  const res = await backendFetch(`/api/views${path}${toQuery(searchParams)}`);
  if (res.status === 401) redirect("/login");
  if (res.status === 404) notFound();
  if (!res.ok) throw new Error(`Backend ${res.status} for view ${path}`);
  const data = parseJson(await res.text());
  if (data?.$redirect) redirect(data.$redirect);
  return data;
}

/** GET a backend JSON endpoint (null on 401). */
export async function getJson(path) {
  const res = await backendFetch(path);
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`Backend ${res.status} for ${path}`);
  return parseJson(await res.text());
}
