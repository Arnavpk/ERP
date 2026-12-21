// Session token signing/verification. No Next.js imports so it can run inside proxy.js.
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "oms_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 10; // 10 hours — one working day

function secretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be set to at least 32 random characters");
  }
  return new TextEncoder().encode(secret);
}

export async function signSession({ userId, sessionVersion }) {
  // Only identity + session version: access (role, office, permissions) is read from the database on every request.
  return new SignJWT({ sv: sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(userId))
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

export async function verifySession(token) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    return { userId: Number(payload.sub), sessionVersion: payload.sv };
  } catch {
    return null;
  }
}
