// Shared helpers for smoke tests that drive a RUNNING production build over HTTP.
import "dotenv/config";
import { readFileSync } from "node:fs";
import { signSession, SESSION_COOKIE } from "../../src/lib/jwt.js";

export const BASE = process.argv[2] || "http://localhost:3000";
const manifest = JSON.parse(readFileSync(new URL("../../../frontend/.next/server/server-reference-manifest.json", import.meta.url)));
const ACTION_ID = Object.fromEntries(Object.entries(manifest.node).map(([id, v]) => [v.exportedName, id]));

export async function cookieFor(user) {
  return `${SESSION_COOKIE}=${await signSession({ userId: user.id, sessionVersion: user.sessionVersion })}`;
}

/** Marks an argument to be sent as a plain object (not FormData), like a client calling run({ ... }). */
export const plain = (value) => ({ __plain: value });

/**
 * Invokes a server action the way the browser does (React flight reply encoding).
 * A plain object argument is sent as FormData fields (what forms do); wrap it in plain() to send JSON.
 * A real FormData argument (e.g. with a file) is sent as-is.
 */
export async function call(cookie, name, ...args) {
  const id = ACTION_ID[name];
  if (!id) throw new Error(`Unknown action ${name}`);
  const headers = { cookie, "Next-Action": id, Accept: "text/x-component", Origin: BASE };
  let body;
  const unwrap = (a) => (a && typeof a === "object" && "__plain" in a ? a.__plain : a);
  const fdIndex = args.findIndex((a) => a instanceof FormData || (a && typeof a === "object" && !Array.isArray(a) && !("__plain" in a)));
  if (fdIndex >= 0) {
    body = new FormData();
    const encoded = args.map((a, i) => (i === fdIndex ? "$K1" : unwrap(a)));
    const src = args[fdIndex];
    const entries = src instanceof FormData ? [...src.entries()] : Object.entries(src).flatMap(([k, v]) => [v].flat().map((x) => [k, String(x)]));
    for (const [k, v] of entries) body.append(`_1_${k}`, v);
    body.set("0", JSON.stringify(encoded));
  } else {
    body = JSON.stringify(args.map(unwrap));
    headers["Content-Type"] = "text/plain;charset=UTF-8";
  }
  const res = await fetch(`${BASE}/dashboard`, { method: "POST", headers, body, redirect: "manual" });
  const text = await res.text();
  for (const line of text.split("\n")) {
    const m = line.match(/^[0-9a-f]+:(\{.*"ok":.*\})$/);
    if (m) return JSON.parse(m[1]);
  }
  return { ok: false, error: `HTTP ${res.status}: ${text.slice(0, 200)}` };
}

export function makeChecker() {
  const failures = [];
  let checks = 0;
  const check = (name, ok, detail = "") => {
    checks += 1;
    console.log(`${ok ? "✓" : "✗"} ${name}${!ok && detail ? ` — ${detail}` : ""}`);
    if (!ok) failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
  };
  const report = () => {
    console.log(`\n${checks - failures.length}/${checks} checks passed`);
    if (failures.length) {
      console.log(failures.map((f) => `  ✗ ${f}`).join("\n"));
      process.exitCode = 1;
    }
  };
  return { check, report };
}
