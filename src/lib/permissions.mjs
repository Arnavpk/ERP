// Central permission registry: the single source of truth for every module and action that
// custom roles can be granted. Rows in the Permission table are synced from this list
// (`npm run db:sync-permissions`, also run by `npm run db:seed`).
//
// To add a module later: add an entry here, run the sync, then guard its pages / actions with
// the new keys. Never rename a key that is in use: add a new one and mark the old one `retired`.
// Plain ESM (no aliases, no server-only) so scripts, the seed and the app can all import it.

export const PERMISSION_MODULES = [
  {
    module: "inventory",
    label: "Inventory",
    categoryScoped: true, // can be limited to inventory categories per role
    actions: [
      { action: "view", label: "View items and stock" },
      { action: "request", label: "Request items" },
      { action: "issue", label: "Approve and issue requests" },
      { action: "return", label: "Record returns" },
      { action: "create", label: "Add items" },
      { action: "edit", label: "Edit items" },
      { action: "delete", label: "Deactivate items" },
      { action: "manage_stock", label: "Stock in / out and adjustments" },
      { action: "import_export", label: "Excel import and export" },
    ],
  },
  {
    module: "assets",
    label: "Assets",
    categoryScoped: true, // e.g. IT Support → Laptop, Desktop
    actions: [
      { action: "view", label: "View assets" },
      { action: "create", label: "Add assets" },
      { action: "edit", label: "Edit assets" },
      { action: "delete", label: "Retire / archive assets" },
      { action: "assign", label: "Assign assets" },
      { action: "unassign", label: "Record returns" },
      { action: "transfer", label: "Transfer between employees" },
    ],
  },
  {
    module: "meeting_rooms",
    label: "Meeting rooms",
    actions: [
      { action: "view", label: "View rooms and availability" },
      { action: "request", label: "Request bookings" },
      { action: "approve", label: "Approve / reject bookings" },
      { action: "manage", label: "Manage rooms, amenities and blocks" },
    ],
  },
  {
    module: "employees",
    label: "Employees",
    actions: [
      { action: "view", label: "View employees" },
      { action: "create", label: "Add employees" },
      { action: "edit", label: "Edit employees and assign roles" },
      { action: "deactivate", label: "Deactivate employees" },
    ],
  },
  {
    module: "roles",
    label: "Roles & permissions",
    actions: [
      { action: "view", label: "View roles" },
      { action: "manage", label: "Create and edit roles" },
    ],
  },
  {
    module: "reports",
    label: "Reports",
    actions: [
      { action: "view", label: "View reports" },
      { action: "export", label: "Export reports" },
    ],
  },
];

export function permissionKey(module, action) {
  return `${module}.${action}`;
}

/** Flat list: [{ key, module, action, label, sortOrder }]. */
export function allPermissions() {
  const out = [];
  PERMISSION_MODULES.forEach((m, mi) => {
    m.actions.forEach((a, ai) => {
      if (a.retired) return;
      out.push({ key: permissionKey(m.module, a.action), module: m.module, action: a.action, label: a.label, sortOrder: mi * 100 + ai });
    });
  });
  return out;
}

export const ALL_PERMISSION_KEYS = allPermissions().map((p) => p.key);

/** What the old EMPLOYEE role could do, used only to migrate existing employees. */
// (No assets.view: that is the office asset register. Everyone sees their own assets under My assets.)
export const LEGACY_EMPLOYEE_PERMISSIONS = ["inventory.view", "inventory.request", "meeting_rooms.view", "meeting_rooms.request"];

/**
 * Upserts every registry permission and deactivates rows that are no longer in the registry
 * (kept, so existing role grants stay readable in history). Idempotent.
 */
export async function syncPermissions(db) {
  const wanted = allPermissions();
  for (const p of wanted) {
    await db.permission.upsert({
      where: { key: p.key },
      update: { module: p.module, action: p.action, label: p.label, sortOrder: p.sortOrder, isActive: true },
      create: p,
    });
  }
  const { count } = await db.permission.updateMany({ where: { key: { notIn: wanted.map((p) => p.key) }, isActive: true }, data: { isActive: false } });
  return { synced: wanted.length, retired: count };
}
