// POST /api/actions/:module/:action — runs one service action (the former Next.js server actions).
//
//   POST /api/actions/inventory/create-item      → services/inventory.js  createItemAction(...)
//
// Body: JSON { args: [...] }, or multipart/form-data with an "$args" field (JSON) plus files.
// An argument that was a FormData on the frontend arrives as { "$formData": [[name, value], …] };
// a file inside it is sent as the multipart field "$file:<argIndex>:<name>". Both are rebuilt into a
// real FormData here, so the services read them exactly as they did inside Next.js.
//
// Every action returns { ok: true, … } or { ok: false, error, fieldErrors? } with HTTP 200, the same
// contract the forms already use. Authentication and permissions are checked inside each action
// (protectedAction), never here.
import { Router } from "express";
import multer from "multer";
import * as admins from "../services/admins.js";
import * as assets from "../services/assets.js";
import * as auth from "../services/auth.js";
import * as boardroom from "../services/boardroom.js";
import * as cars from "../services/cars.js";
import * as communication from "../services/communication.js";
import * as employees from "../services/employees.js";
import * as inventory from "../services/inventory.js";
import * as inventoryExcel from "../services/inventory-excel.js";
import * as inventoryRequests from "../services/inventory-requests.js";
import * as meetingRooms from "../services/meeting-rooms.js";
import * as notifications from "../services/notifications.js";
import * as organization from "../services/organization.js";
import * as roles from "../services/roles.js";

const MODULES = {
  admins,
  assets,
  auth,
  boardroom,
  cars,
  communication,
  employees,
  inventory,
  "inventory-excel": inventoryExcel,
  "inventory-requests": inventoryRequests,
  "meeting-rooms": meetingRooms,
  notifications,
  organization,
  roles,
};

/** createItemAction → create-item */
export const actionSlug = (name) => name.replace(/Action$/, "").replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

const ACTIONS = new Map();
for (const [module, exports] of Object.entries(MODULES)) {
  for (const [name, fn] of Object.entries(exports)) {
    if (typeof fn === "function" && name.endsWith("Action")) ACTIONS.set(`${module}/${actionSlug(name)}`, fn);
  }
}

// Excel imports are the only uploads (limit checked again in the action).
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 6 * 1024 * 1024, files: 5 } });

function decodeArgs(req) {
  const raw = req.is("multipart/form-data") ? JSON.parse(req.body?.$args || "[]") : req.body?.args;
  if (!Array.isArray(raw)) throw new Error("Expected { args: [...] }");
  const args = raw.map((arg) => {
    if (!arg || typeof arg !== "object" || !Array.isArray(arg.$formData)) return arg;
    const fd = new FormData();
    for (const [k, v] of arg.$formData) fd.append(k, v);
    return fd;
  });
  for (const file of req.files || []) {
    const m = file.fieldname.match(/^\$file:(\d+):(.+)$/);
    if (!m || !(args[m[1]] instanceof FormData)) continue;
    args[m[1]].append(m[2], new File([file.buffer], file.originalname, { type: file.mimetype }));
  }
  return args;
}

export const actionsRouter = Router();

actionsRouter.get("/", (_req, res) => res.json({ actions: [...ACTIONS.keys()].sort() }));

actionsRouter.post("/:module/:action", upload.any(), async (req, res) => {
  const fn = ACTIONS.get(`${req.params.module}/${req.params.action}`);
  if (!fn) return res.status(404).json({ ok: false, error: "Unknown action." });
  let args;
  try {
    args = decodeArgs(req);
  } catch {
    return res.status(400).json({ ok: false, error: "Malformed request." });
  }
  try {
    const result = await fn(...args);
    res.set("Cache-Control", "no-store").json(result ?? { ok: true });
  } catch (error) {
    console.error(`[action ${req.params.module}/${req.params.action}]`, error);
    res.status(500).json({ ok: false, error: "Something went wrong. Please try again." });
  }
});
