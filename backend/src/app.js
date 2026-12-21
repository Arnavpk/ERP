// The Express application: the only process that talks to the database.
import express from "express";
import cookieParser from "cookie-parser";
import { requestContext } from "./lib/request-context.js";
import { authRouter } from "./routes/auth.js";
import { actionsRouter } from "./routes/actions.js";
import { viewsRouter } from "./routes/views.js";
import { filesRouter } from "./routes/files.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  // The frontend (and any reverse proxy in front of it) forwards the browser's IP in X-Forwarded-For.
  app.set("trust proxy", process.env.TRUST_PROXY ?? "loopback, linklocal, uniquelocal");
  app.set("query parser", "extended");
  // Defence in depth: password hashes never leave the backend, whatever a view selects.
  app.set("json replacer", (key, value) => (key === "passwordHash" ? undefined : value));

  app.use(cookieParser());
  app.use(express.json({ limit: "1mb" }));
  app.use(requestContext);

  app.get("/health", (_req, res) => res.json({ ok: true }));
  app.use("/api/auth", authRouter);
  app.use("/api/actions", actionsRouter);
  app.use("/api/views", viewsRouter);
  app.use("/api", filesRouter);

  app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));
  app.use((error, _req, res, _next) => {
    if (error?.type === "entity.too.large" || error?.code === "LIMIT_FILE_SIZE") return res.status(413).json({ ok: false, error: "The upload is too large." });
    console.error("[unhandled]", error);
    res.status(500).json({ ok: false, error: "Something went wrong. Please try again." });
  });
  return app;
}
