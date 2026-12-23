# Architecture

How the Office Management System is put together after the multi-brand restructure. The README covers setup, day-to-day use and business rules; this file is for people changing the code.

## 0. Two servers

```
Browser ──► frontend (Next.js, :3000) ──HTTP──► backend (Express, :4000) ──► PostgreSQL
              pages + server actions             views, actions, auth, files     (Prisma)
              no database, no secrets            every rule and permission
```

- **backend/** is the only process with database access. It owns sessions (signed JWT in the `oms_session` cookie, or `Authorization: Bearer`), resolves the user's access on every request and runs every business rule.
- **frontend/** renders pages. Each page calls `getView(path, searchParams)` (`frontend/src/lib/api.js`), which does `GET /api/views/<path>` on the backend from the Next server, forwarding the browser's cookie and IP. The backend answers with the page's data, or with `{ $redirect }` / 404 / 401, which the frontend turns into `redirect()`, `notFound()` or a trip to `/login`, so guards behave exactly as before.
- **Writes** still look like server actions to the components (`frontend/src/actions/*.js`, same names), but each is a forwarder: `runAction()` (`frontend/src/lib/run-action.js`) posts the arguments to `POST /api/actions/<module>/<action>` (FormData and files go as multipart), copies any `Set-Cookie` (sign in, sign out, password change) onto the browser response, follows `redirect` in the result, and refreshes the page.
- **Browser → API**: `/api/*` on the frontend is rewritten to the backend (`frontend/next.config.mjs`) for the notification bell and the Excel / CSV downloads.
- **shared/** holds the pure code both sides need: the permission registry and access rules, dates, formatting, constants, the sidebar builder and row → UI shapes (`serializeItem`, `serializeAsset`, `serializeRoom`, …). Neither side copies it.
- JSON: Prisma `Decimal` goes out as a number; the frontend's JSON parser turns ISO timestamps back into `Date`, so page code works with the same values it had when it queried Prisma directly. `passwordHash` is stripped from every response.

| Backend endpoint | Used by |
|---|---|
| `GET /api/auth/me` | `getCurrentUser()` in the frontend (resolved permissions as JSON; `hydrateAccess()` turns them back into Sets) |
| `GET /api/auth/status` | login and setup pages (has setup been done?) |
| `GET /api/views/<page path>` | every page under `app/(app)` (loaders in `backend/src/routes/views/*.js`) |
| `POST /api/actions/<module>/<action>` | every server action (`backend/src/services/<module>.js`, e.g. `inventory/create-item` → `createItemAction`) |
| `GET /api/notifications`, `/api/inventory/export`, `/api/reports/export` | the browser, through the frontend's rewrite |
| `GET /health` | uptime checks |

## 1. Organization model

```
Brand ──< Location ──< Office ──< everything office-owned (users, roles, inventory, assets, rooms, …)
  │           │
  └── SmtpConfiguration / WhatsAppConfiguration (brand-wide, or one location)
Office ──< AdminAssignment (history; at most ONE active per office, ONE active office per Admin)
```

- Brands, locations and offices are rows, created by the Super Admin under **Global settings**. Nothing about them is hardcoded; a new brand needs no code change.
- A location can't move to another brand (its communication settings depend on the brand); an office can move between locations of the same brand.
- Deactivating any level blocks sign-in for everyone under it and blocks new Admin assignments. Nothing is deleted.
- "One active Admin per office" is a partial unique index on `AdminAssignment` plus a row lock on the office during assignment, so two simultaneous assignments can't both win.

## 2. Access control

Three levels, resolved on every request from the database (sessions carry only the user id and a session version):

| Level | `User.systemRole` | Scope | Gets |
|---|---|---|---|
| Super Admin | `SUPER_ADMIN` | Whole organization, no office | Global settings, Admin management, all users, communication settings, org-wide reports, audit logs. **No** office data changes. |
| Admin | `ADMIN` + active `AdminAssignment` | One office | Every permission inside that office, plus roles, categories and room configuration. Can't create Admins. |
| Everyone else | `USER` | One office | Union of the permissions of their active custom roles, optionally limited to inventory / asset categories. |

**Where the rules live**

- `shared/src/permissions.mjs`: the permission registry, `module.action` keys grouped by module. A new module adds its keys here and runs `npm run db:sync-permissions` (idempotent, never deletes).
- `shared/src/access.mjs`: pure functions (`resolveAccess`, `can`, `canAny`, `categoryScope`, `grantProblem`, …), unit-tested without a database.
- `backend/src/lib/auth.js`: `getCurrentUser()` plus view guards `requireSuperAdmin`, `requireOfficeAdmin`, `requireOfficeMember`, `requirePermission(...keys)`.
- `backend/src/lib/action.js`: `protectedAction(fn, { permission | access })` wraps every action (session, access level, permission, Zod errors, friendly messages for database-constraint errors); `assertCan(user, key, { categoryId })` for category-limited checks.
- `shared/src/navigation.js`: the sidebar, built from the same permissions. Hiding a link is convenience only; views and actions check again on the backend.

**Office isolation.** Every office-owned query filters by `user.officeId`, and every action loads records with `{ id, officeId }`. Another office's id returns "not found". The smoke tests try this for pages, items, assets, roles, categories, rooms and facilities.

**Delegation.** A custom role with `roles.manage` can create and assign roles, but `grantProblem()` stops it from granting any permission or category it doesn't hold itself, or editing / assigning a role more powerful than its own.

### Permission keys

| Module | Keys |
|---|---|
| Inventory | `view`, `request`, `issue`, `return`, `create`, `edit`, `delete`, `manage_stock`, `import_export` (category-limited) |
| Assets | `view`, `create`, `edit`, `delete`, `assign`, `unassign`, `transfer` (category-limited) |
| Meeting rooms | `view`, `request`, `approve`, `manage` |
| Employees | `view`, `create`, `edit`, `deactivate` |
| Roles | `view`, `manage` |
| Reports | `view`, `export` |

Admin-only regardless of permissions: inventory / asset categories, room configuration and facilities, office settings.

## 3. Modules

| Module | Pages | Actions (`backend/src/services/`) | Notes |
|---|---|---|---|
| Global settings | `/global/brands`, `/global/locations`, `/global/offices`, `/global/admin-assignments`, `/admins`, `/users` | `organization.js`, `admins.js` | Super Admin |
| Employees | `/employees`, `/employees/[id]` | `employees.js` | Profiles (`UserProfile`): code, designation, contacts, joining date. Scope is inherited from the Admin and can't be changed by users |
| Roles | `/roles`, `/roles/permissions` | `roles.js` | Checkbox picker per module + category limits; matrix view |
| Inventory | `/inventory`, `/inventory/[id]`, `/inventory/requests`, `/inventory/categories`, `/inventory/excel`, `GET /api/inventory/export` | `inventory.js`, `inventory-requests.js`, `inventory-excel.js` | Ledger in `lib/stock.js`; Excel in `lib/inventory-import.mjs` (pure planner) + `lib/inventory-excel.js` (exceljs) |
| Assets | `/assets`, `/assets/[id]`, `/assets/assignments`, `/assets/history`, `/assets/categories`, `/my-assets` | `assets.js` | Assign / return / transfer, `AssetEvent` history |
| Meeting rooms | `/meeting-rooms`, `/boardroom`, `/boardroom/availability`, `/boardroom/history`, `/boardroom/book`, `/my-requests` | `meeting-rooms.js`, `boardroom.js` | `lib/boardroom.js` (rules, locks, slots), `lib/room-recommend.mjs` (pure ranking) |
| Communication | `/communication/smtp`, `/communication/whatsapp` | `communication.js` | `lib/secrets.mjs` (AES-256-GCM), `lib/communication.js` (nodemailer, fetch), `lib/whatsapp-api.mjs` (provider request shapes) |
| Reports & audit | `/reports`, `/audit-logs`, `GET /api/reports/export` | – | Super Admin sees all offices, others their own |
| Travel (Phase 2) | `/travel` (Coming soon); `/cars`, `/car-booking` redirect there | `cars.js` (refuses while off) | Switched by `FEATURES.travel` in `lib/constants.js`; tables and data are kept |

## 4. Data model highlights

- **Soft deletion everywhere history matters**: items, assets, categories, roles, rooms, facilities, brands, locations and offices are deactivated, never deleted. Users can be deactivated or deleted: deleting (`lib/delete-account.js`; office Admin for employees, Super Admin for Admins) erases the login and personal details, frees the email and sets `User.deletedAt`, but keeps the row and name because history points at it. Lists of people must filter `deletedAt: null`.
- **Inventory ledger**: `InventoryItem.quantity` is the balance; every change writes an `InventoryTransaction` (STOCK_IN, STOCK_OUT, USAGE, ISSUE, RETURN, ADJUSTMENT) with the resulting balance, linked to a request line or an import when relevant. A CHECK constraint keeps quantity ≥ 0.
- **Requests**: `InventoryRequest` → `InventoryRequestItem` (requested / approved / issued / returned).
- **Excel**: `InventoryImportLog` records every import and export (counts, row errors).
- **Assets**: `AssetAssignment` (one open per asset, partial unique index; `transferredFromId` links a transfer), `AssetEvent` for the full timeline.
- **Meeting rooms**: `MeetingRoom` ⟷ `Amenity` via `MeetingRoomAmenity`; `MeetingRoomBooking` with `BookingAmenity` (what was asked for) and `MeetingBookingApproval` (every decision). An exclusion constraint (`btree_gist`) forbids overlapping approved bookings in one room.
- **Communication**: `SmtpConfiguration` / `WhatsAppConfiguration` (encrypted `*Enc` columns, last test result, one active per brand + location by partial unique indexes), `NotificationLog` for every external send.
- **Audit**: `AuditLog` for important changes (office id null for organization-level changes).

The raw-SQL constraints Prisma can't express live in section 9 of `backend/prisma/migrations/20261218090000_org_rbac_foundation/migration.sql`. Keep them when generating future migrations; `tests/migration.test.mjs` fails on schema drift.

## 5. Concurrency

Writes that check then change shared state run in a transaction and either lock the row first or use a conditional update:

| What | How |
|---|---|
| Stock deductions | `UPDATE … WHERE quantity >= n` + CHECK constraint |
| Admin assignment | `SELECT … FOR UPDATE` on the office + partial unique index |
| Room approvals, blocks, moves | `SELECT … FOR UPDATE` on the room(s), in id order, at READ COMMITTED + exclusion constraint |
| Asset assign / return / transfer | Conditional updates on status / `returnedAt` + partial unique index |

## 6. Communication delivery

- `configForOffice(kind, officeId)` picks the office's location config, else the brand-wide one; `{ locationOnly: true }` skips the brand-wide one.
- Secrets are decrypted only inside `lib/communication.js` at send time. Pages receive `hasPassword` / `hasKey` booleans, never values.
- WhatsApp request bodies: Meta Cloud API format for provider `meta` (`{phoneNumberId}` is filled into the URL); a common JSON shape (`to`, `from`, `type`, `message`, `text.body`) for the others. If an aggregator needs a different body, add a branch in `buildWhatsAppRequest` (unit-tested in `tests/whatsapp-api.test.mjs`).
- `createEmployeeAction` can email login details (`lib/login-email.mjs`) through the location's own SMTP account, after the transaction commits. The password is never written to `NotificationLog`.
- Everything else uses the settings only for **test sends**. In-app notifications (`lib/notify.js`) don't send email or WhatsApp yet; wiring chosen events to `sendEmail` / `sendWhatsApp` (outside the database transaction, logged in `NotificationLog`) is the next step. Meta only delivers free text inside the 24-hour customer window, so event messages there will need approved templates.

## 7. Adding a module

1. Add the permission keys to `shared/src/permissions.mjs` and run `npm run db:sync-permissions`.
2. Add models with `officeId`, `isActive`, `createdAt`, `updatedAt`; create a migration.
3. Write actions with `protectedAction(fn, { permission: "module.action" })`, always loading records with `{ id, officeId: user.officeId }`.
4. Add a view loader in `backend/src/routes/views/` (guard with `requirePermission(...)`, return the page's data) and register its file in `views/index.js`; the page calls `getView("/your-path", sp)`. Add sidebar entries in `shared/src/navigation.js`. New actions go in `backend/src/services/<module>.js` (exported as `somethingAction`) plus a forwarder in `frontend/src/actions/<module>.js`.
5. Extend `backend/tests/smoke.mjs` (pages per role) and a smoke file for the write paths.

## 8. Tests

| Command (from `backend/`) | Covers |
|---|---|
| `npm test` | Migrations on a fresh DB and on a copy of legacy data (no drift), database constraints, permission registry and sync, access rules, Excel import planner, room recommendation, encryption, WhatsApp request building |
| `node tests/smoke.mjs` | Every page for Super Admin, Admin, Employee and a category-limited role; denied pages redirect, other offices' records 404 |
| `node tests/actions-smoke.mjs` | Core write paths and refused cross-office / permission attempts (Phases 3–7) |
| `node tests/modules-smoke.mjs` | Inventory requests and Excel round trip, asset transfer, room recommendation and double booking, SMTP / WhatsApp against local mock servers |

The smoke tests run against production builds of both servers (`npm run build`, then `npm run start:backend` and `npm run start:frontend`) and write test data: use a disposable database. `npm test` runs from `backend/` (or the repo root).
