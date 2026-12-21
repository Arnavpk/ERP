import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession, verifySession } from "./jwt.js";
import { currentRequest } from "./request-context.js";

export const sessionCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "true",
  sameSite: "lax",
  path: "/",
});

/** Sets the session cookie on the response. The frontend passes it on to the browser. */
export async function createSession(user) {
  const token = await signSession({ userId: user.id, sessionVersion: user.sessionVersion });
  const { res } = currentRequest();
  res.cookie(SESSION_COOKIE, token, { ...sessionCookieOptions(), maxAge: SESSION_TTL_SECONDS * 1000 });
}

/** The session from the cookie, or from "Authorization: Bearer <token>" for non-browser clients. */
export async function readSession() {
  const { req } = currentRequest();
  const bearer = (req.get("authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1];
  return verifySession(req.cookies?.[SESSION_COOKIE] || bearer);
}

export async function deleteSession() {
  const { res } = currentRequest();
  res.clearCookie(SESSION_COOKIE, sessionCookieOptions());
}
