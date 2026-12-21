// GET /api/views/<page path> — everything one frontend page needs, in one response.
//
// Each frontend page under app/(app) has a loader here with the same path (e.g. the page
// /inventory/[id] loads GET /api/views/inventory/:id). The loader runs the same permission guard
// the page used to run and returns the page's data. Guards and missing records answer with
//   { "$redirect": "/dashboard?denied=1" }   → the frontend calls Next's redirect()
//   404 { "$notFound": true }                → the frontend calls notFound()
//   401                                      → the frontend sends the visitor to /login
import { Router } from "express";
import { HttpNotFound, HttpRedirect } from "../lib/http-errors.js";
import { VIEWS } from "./views/index.js";

export const viewsRouter = Router();

// Static paths first, so /inventory/requests is never taken for /inventory/:id.
const ordered = Object.entries(VIEWS).sort(([a], [b]) => Number(a.includes(":")) - Number(b.includes(":")));

for (const [path, load] of ordered) {
  viewsRouter.get(path, async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const data = await load({ sp: req.query, params: req.params });
      res.json(data ?? {});
    } catch (error) {
      if (error instanceof HttpRedirect) {
        if (error.location === "/login") return res.status(401).json({ error: "Unauthorized" });
        return res.json({ $redirect: error.location });
      }
      if (error instanceof HttpNotFound) return res.status(404).json({ $notFound: true });
      console.error(`[view ${req.path}]`, error);
      res.status(500).json({ error: "Something went wrong." });
    }
  });
}

viewsRouter.use((_req, res) => res.status(404).json({ $notFound: true }));
