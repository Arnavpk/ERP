// Per-request context (the Express req/res) so deep helpers such as getCurrentUser() and
// createSession() can reach the cookie without every function passing `req` around.
import { AsyncLocalStorage } from "node:async_hooks";

const storage = new AsyncLocalStorage();

/** Express middleware: everything after it runs inside the request's context. */
export function requestContext(req, res, next) {
  storage.run({ req, res, cache: new Map() }, next);
}

export function currentRequest() {
  const ctx = storage.getStore();
  if (!ctx) throw new Error("No request context: call this inside an Express request handler");
  return ctx;
}

/** Memoises `fn` for the rest of the current request (like React's cache() did in Next). */
export function perRequest(key, fn) {
  const { cache } = currentRequest();
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
}

/** The caller's IP, as forwarded by the frontend (or a reverse proxy) in X-Forwarded-For. */
export function clientIp() {
  const { req } = currentRequest();
  return (req.get("x-forwarded-for") || "").split(",")[0].trim() || req.get("x-real-ip") || req.ip || "local";
}
