import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { getCurrentUser, serializeAccess } from "../lib/auth.js";

export const authRouter = Router();

/** The signed-in user with resolved permissions (401 when signed out or the session was revoked). */
authRouter.get("/me", async (_req, res) => {
  const user = await getCurrentUser();
  res.set("Cache-Control", "no-store");
  if (!user) return res.status(401).json({ error: "Unauthorized" });
  res.json({ user: serializeAccess(user) });
});

/** Public: has first-run setup been done? (the login and setup pages need it before sign-in) */
authRouter.get("/status", async (_req, res) => {
  const adminExists = (await prisma.user.count({ where: { systemRole: "SUPER_ADMIN" } })) > 0;
  res.set("Cache-Control", "no-store").json({ adminExists });
});
