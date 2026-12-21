import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { backendFetch, parseJson } from "./api";

// Server actions are thin forwarders: each one posts its arguments to
// POST /api/actions/<module>/<action> on the backend and returns the backend's { ok, … } result.

const slug = (name) => name.replace(/Action$/, "").replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

function encode(args) {
  const files = [];
  const encoded = args.map((arg, i) => {
    if (!(arg instanceof FormData)) return arg ?? null;
    const entries = [];
    for (const [k, v] of arg.entries()) {
      if (typeof v === "string") entries.push([k, v]);
      else files.push([`$file:${i}:${k}`, v]);
    }
    return { $formData: entries };
  });
  if (!files.length) return { body: JSON.stringify({ args: encoded }), headers: { "content-type": "application/json" } };
  const body = new FormData();
  body.set("$args", JSON.stringify(encoded));
  for (const [name, file] of files) body.append(name, file, file.name);
  return { body, headers: {} };
}

/** Copies the backend's Set-Cookie (sign in, sign out, password change) onto the browser response. */
async function relayCookies(res) {
  const setCookies = res.headers.getSetCookie?.() || [];
  if (!setCookies.length) return;
  const store = await cookies();
  for (const line of setCookies) {
    const [pair, ...attrs] = line.split(";").map((s) => s.trim());
    const eq = pair.indexOf("=");
    const name = pair.slice(0, eq);
    const value = decodeURIComponent(pair.slice(eq + 1));
    const opts = { path: "/" };
    for (const attr of attrs) {
      const [k, v] = attr.split("=");
      const key = k.toLowerCase();
      if (key === "max-age") opts.maxAge = Number(v);
      else if (key === "expires") opts.expires = new Date(v);
      else if (key === "path") opts.path = v;
      else if (key === "httponly") opts.httpOnly = true;
      else if (key === "secure") opts.secure = true;
      else if (key === "samesite") opts.sameSite = v.toLowerCase();
    }
    if (opts.expires && opts.expires.getTime() <= Date.now()) store.delete({ name, path: opts.path });
    else store.set(name, value, opts);
  }
}

/**
 * Runs a backend action. After a successful change every page is revalidated (pages are
 * rendered per request from backend data, so this just refreshes what the browser shows),
 * unless `refresh: false` (a dialog that refreshes the page itself when it closes).
 */
export async function runAction(module, name, args, { refresh = true } = {}) {
  let res;
  try {
    res = await backendFetch(`/api/actions/${module}/${slug(name)}`, { method: "POST", ...encode(args) });
  } catch (error) {
    console.error(`[action ${module}/${name}] backend unreachable`, error);
    return { ok: false, error: "The server is not reachable. Please try again." };
  }
  await relayCookies(res);
  let result;
  try {
    result = parseJson(await res.text());
  } catch {
    return { ok: false, error: res.status === 413 ? "The upload is too large." : "Something went wrong. Please try again." };
  }
  if (result?.ok && refresh) revalidatePath("/", "layout");
  if (result?.ok && result.redirect) redirect(result.redirect);
  return result;
}
