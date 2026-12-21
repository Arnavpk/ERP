-- Phase 4: access is now systemRole (SUPER_ADMIN / ADMIN / USER) + custom roles and permissions.
-- Removes the legacy User.role / User.isOwner columns after carrying what they meant over:
--   * the Super Admin belongs to no office;
--   * every office user who has no custom role yet gets one that matches what they could do before
--     ("Employee" for old employees, "Admin (legacy)" for old extra admins of an office).
-- Safe to run whether or not scripts/backfill-legacy.mjs has already run (it skips users who already have a role).

-- 1. Permission catalogue as of this migration (npm run db:sync-permissions keeps it current afterwards).
INSERT INTO "Permission" ("key", "module", "action", "label", "sortOrder", "isActive", "updatedAt") VALUES
  ('inventory.view', 'inventory', 'view', 'View items and stock', 0, true, CURRENT_TIMESTAMP),
  ('inventory.request', 'inventory', 'request', 'Request items', 1, true, CURRENT_TIMESTAMP),
  ('inventory.issue', 'inventory', 'issue', 'Approve and issue requests', 2, true, CURRENT_TIMESTAMP),
  ('inventory.return', 'inventory', 'return', 'Record returns', 3, true, CURRENT_TIMESTAMP),
  ('inventory.create', 'inventory', 'create', 'Add items', 4, true, CURRENT_TIMESTAMP),
  ('inventory.edit', 'inventory', 'edit', 'Edit items', 5, true, CURRENT_TIMESTAMP),
  ('inventory.delete', 'inventory', 'delete', 'Deactivate items', 6, true, CURRENT_TIMESTAMP),
  ('inventory.manage_stock', 'inventory', 'manage_stock', 'Stock in / out and adjustments', 7, true, CURRENT_TIMESTAMP),
  ('inventory.import_export', 'inventory', 'import_export', 'Excel import and export', 8, true, CURRENT_TIMESTAMP),
  ('assets.view', 'assets', 'view', 'View assets', 100, true, CURRENT_TIMESTAMP),
  ('assets.create', 'assets', 'create', 'Add assets', 101, true, CURRENT_TIMESTAMP),
  ('assets.edit', 'assets', 'edit', 'Edit assets', 102, true, CURRENT_TIMESTAMP),
  ('assets.delete', 'assets', 'delete', 'Retire / archive assets', 103, true, CURRENT_TIMESTAMP),
  ('assets.assign', 'assets', 'assign', 'Assign assets', 104, true, CURRENT_TIMESTAMP),
  ('assets.unassign', 'assets', 'unassign', 'Record returns', 105, true, CURRENT_TIMESTAMP),
  ('assets.transfer', 'assets', 'transfer', 'Transfer between employees', 106, true, CURRENT_TIMESTAMP),
  ('meeting_rooms.view', 'meeting_rooms', 'view', 'View rooms and availability', 200, true, CURRENT_TIMESTAMP),
  ('meeting_rooms.request', 'meeting_rooms', 'request', 'Request bookings', 201, true, CURRENT_TIMESTAMP),
  ('meeting_rooms.approve', 'meeting_rooms', 'approve', 'Approve / reject bookings', 202, true, CURRENT_TIMESTAMP),
  ('meeting_rooms.manage', 'meeting_rooms', 'manage', 'Manage rooms, amenities and blocks', 203, true, CURRENT_TIMESTAMP),
  ('employees.view', 'employees', 'view', 'View employees', 300, true, CURRENT_TIMESTAMP),
  ('employees.create', 'employees', 'create', 'Add employees', 301, true, CURRENT_TIMESTAMP),
  ('employees.edit', 'employees', 'edit', 'Edit employees and assign roles', 302, true, CURRENT_TIMESTAMP),
  ('employees.deactivate', 'employees', 'deactivate', 'Deactivate employees', 303, true, CURRENT_TIMESTAMP),
  ('roles.view', 'roles', 'view', 'View roles', 400, true, CURRENT_TIMESTAMP),
  ('roles.manage', 'roles', 'manage', 'Create and edit roles', 401, true, CURRENT_TIMESTAMP),
  ('reports.view', 'reports', 'view', 'View reports', 500, true, CURRENT_TIMESTAMP),
  ('reports.export', 'reports', 'export', 'Export reports', 501, true, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

-- 2. Super Admins have no office.
UPDATE "User" SET "officeId" = NULL WHERE "systemRole" = 'SUPER_ADMIN' AND "officeId" IS NOT NULL;

-- 3. Legacy roles for office users without a custom role.
CREATE TEMP TABLE _legacy_role_def (legacy text, name text, description text, keys text[]);
INSERT INTO _legacy_role_def VALUES
  ('EMPLOYEE', 'Employee', 'Created by the upgrade with what employees could do before. Edit freely.', ARRAY['inventory.view', 'inventory.request', 'meeting_rooms.view', 'meeting_rooms.request']),
  ('ADMIN', 'Admin (legacy)', 'Created by the upgrade for former extra office admins. Edit or remove freely.', ARRAY['inventory.view', 'inventory.request', 'inventory.issue', 'inventory.return', 'inventory.create', 'inventory.edit', 'inventory.delete', 'inventory.manage_stock', 'inventory.import_export', 'assets.view', 'assets.create', 'assets.edit', 'assets.delete', 'assets.assign', 'assets.unassign', 'assets.transfer', 'meeting_rooms.view', 'meeting_rooms.request', 'meeting_rooms.approve', 'meeting_rooms.manage', 'employees.view', 'employees.create', 'employees.edit', 'employees.deactivate', 'roles.view', 'roles.manage', 'reports.view', 'reports.export']);

CREATE TEMP TABLE _roleless AS
SELECT u."id" AS user_id, u."officeId" AS office_id, d.name AS role_name
FROM "User" u
JOIN _legacy_role_def d ON d.legacy = u."role"::text
WHERE u."systemRole" = 'USER' AND u."officeId" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "UserCustomRole" ucr WHERE ucr."userId" = u."id");

INSERT INTO "CustomRole" ("officeId", "name", "description", "isActive", "updatedAt")
SELECT DISTINCT r.office_id, r.role_name, d.description, true, CURRENT_TIMESTAMP
FROM _roleless r JOIN _legacy_role_def d ON d.name = r.role_name
ON CONFLICT ("officeId", "name") DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT cr."id", p."id"
FROM (SELECT DISTINCT office_id, role_name FROM _roleless) r
JOIN "CustomRole" cr ON cr."officeId" = r.office_id AND cr."name" = r.role_name
JOIN _legacy_role_def d ON d.name = r.role_name
JOIN "Permission" p ON p."key" = ANY (d.keys)
WHERE NOT EXISTS (SELECT 1 FROM "RolePermission" x WHERE x."roleId" = cr."id")
ON CONFLICT DO NOTHING;

INSERT INTO "UserCustomRole" ("userId", "roleId")
SELECT r.user_id, cr."id"
FROM _roleless r JOIN "CustomRole" cr ON cr."officeId" = r.office_id AND cr."name" = r.role_name
ON CONFLICT DO NOTHING;

INSERT INTO "AuditLog" ("action", "entityType", "description", "createdAt")
SELECT 'LEGACY_ROLES_MIGRATED', 'System', 'Upgrade: ' || COUNT(*) || ' user(s) given a custom role matching their old access', CURRENT_TIMESTAMP
FROM _roleless HAVING COUNT(*) > 0;

-- An "Employee" role made by the earlier backfill script granted assets.view, which now means the
-- whole office asset register. Old employees only saw their own assets (still under My assets).
DELETE FROM "RolePermission" rp
USING "CustomRole" cr, "Permission" p
WHERE rp."roleId" = cr."id" AND rp."permissionId" = p."id"
  AND cr."name" = 'Employee'
  AND cr."description" = 'Created by the upgrade with what employees could do before. Edit freely.'
  AND p."key" = 'assets.view';

-- 4. Drop the legacy columns.
DROP INDEX IF EXISTS "User_officeId_role_isActive_idx";
ALTER TABLE "User" DROP COLUMN "role", DROP COLUMN "isOwner";
DROP TABLE _roleless;
DROP TABLE _legacy_role_def;
DROP TYPE "Role";
