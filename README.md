# Office Management System

An internal tool for managing **office inventory**, **company assets** and **meeting rooms** across many **brands, locations and offices**. Travel booking (cars, drivers) is built but switched off until Phase 2 and shows as *Coming soon*.

See **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** for how it fits together: organization model, access control, modules, data model and where to add things.

- **Stack:** two servers in one npm workspace.
  - **backend/**: Express 5 API (JavaScript, ESM) · Prisma 7 · PostgreSQL. Owns the database, sessions, permissions and every business rule.
  - **frontend/**: Next.js 16 (App Router, JavaScript) · Tailwind CSS 4 · shadcn/ui · Lucide. Renders pages from backend data; it has no database access and no secrets.
  - **shared/**: pure helpers both use (permission registry, access rules, dates, formatting, constants).
- **Organization:** Brand → Location → Office, all managed in the app (nothing hardcoded). Every office is fully separate: its own Admin, employees, roles, inventory, assets, meeting rooms, reports and notifications.
- **Access:** a **Super Admin** runs the whole organization (offices, their Admins, org-wide reports, audit logs) and has no office of their own. Each office has exactly **one Admin**, who holds every permission inside that office only. Everyone else gets **custom roles** (Driver, Office Boy, IT Support, …) made by their Admin from a list of permissions, optionally limited to some inventory / asset categories. The sidebar shows only what a person may use, and every page, action and API checks the same permissions on the server.
- Every permission and every office boundary is enforced on the server, not just hidden in the UI.

---

## 1. Requirements

- Node.js **20.19+** (22 LTS recommended)
- PostgreSQL **13+** (hosted: AWS RDS, Supabase, Neon, Aiven, DigitalOcean, Azure …)

## 2. Setup

```bash
# 1. Install (one install at the repo root covers backend, frontend and shared)
npm install

# 2. Configure environment: each server has its own .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env      # BACKEND_URL=http://localhost:4000 by default
#    In backend/.env:
#    DATABASE_URL = postgresql://USERNAME:PASSWORD@ENDPOINT:5432/DATABASE?sslmode=require
#    (URL-encode special characters in the password: @ → %40, # → %23, / → %2F, : → %3A)
#    Generate SESSION_SECRET and SETUP_TOKEN with:
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"

# 3. Check the connection (prints the exact reason if it fails)
npm run db:check

# 4. Create the tables and seed the shared defaults (Prisma lives in backend/)
npm run db:migrate     # = prisma migrate dev in backend/ — commit backend/prisma/migrations
# production / CI:  npm run db:deploy
# no shadow-database rights? use:  cd backend && npx prisma db push
npm run db:seed

# 5. Run both servers
npm run dev            # backend on http://localhost:4000, frontend on http://localhost:3000
# or separately:  npm run dev:backend   /   npm run dev:frontend
```

**After pulling new code:** stop the servers, run `npm install` and `npm run db:deploy`, then start them again. `db:deploy` applies new migrations and regenerates the Prisma client; if either is missing, pages fail with "Backend 500 for view …".

Open the app at **http://localhost:3000**. The browser only ever talks to the frontend; the frontend's
server calls the backend (passing the session cookie along), and `/api/*` requests from the browser
(notification bell, Excel and CSV downloads) are proxied to the backend by a rewrite in `frontend/next.config.mjs`.

**Connection poolers (Supabase pooler, Neon pooled endpoint, PgBouncer):** use the pooled URL as `DATABASE_URL` for the app and set `DIRECT_URL` to the direct (non-pooled) URL — migrations use `DIRECT_URL`.

## 2a. Upgrading an existing database (multi-brand restructure)

The app is being restructured in phases into a multi-brand, role-based ERP (Brand → Location → Office,
Super Admin, one Admin per office, custom roles with permissions). **Phases 3–4 are in:** the database
foundation, and sign-in / access based on Super Admin, Admin and custom-role permissions. Travel Booking
(cars) is hidden as "Coming soon" with its data kept.

```bash
# 1. Back up first
pg_dump "$DATABASE_URL" > backup-before-upgrade.sql

# 2. Apply the migrations (renames Boardroom → MeetingRoom, ActivityLog → AuditLog, gives existing
#    users custom roles matching their old access, then removes the old role / owner columns)
npx prisma migrate deploy

# 3. Put existing offices under a brand (idempotent)
npm run db:backfill-legacy -- --brand "Your Brand" --dry-run   # preview
npm run db:backfill-legacy -- --brand "Your Brand"
npm run db:seed
```

What the upgrade does with existing data:

| Before | After |
|---|---|
| Owner account | `SUPER_ADMIN`, no longer tied to an office. If the owner was the only admin of their office, that office now has **no Admin**: assign one under **Global settings → Admin assignments** |
| Earliest active admin of each office | That office's **Admin** (one active Admin per office is enforced by the database) |
| Other admins of the same office | Users with an editable **"Admin (legacy)"** role holding every office permission |
| Employees | Users with an editable **"Employee"** role (view/request inventory, book rooms; their own assets stay under My assets) |
| Global inventory / asset categories | A copy in every office; items and assets point at their own office's copy |
| Office city | Locations under the brand (offices with the same city share one; no city → location named after the office) |
| Boardroom + bookings | Meeting rooms (many per office) with approval history; amenities seeded per office |

The migration needs the `btree_gist` extension (available on RDS, Supabase, Neon, Azure, Cloud SQL, Aiven).
It stops with a clear message if existing data breaks a new rule (overlapping approved bookings, an asset
assigned twice, negative stock) — fix that row and run it again.

**Rules the database itself enforces** (see `prisma/migrations/20261218090000_org_rbac_foundation`):
one active Admin per office and one office per Admin, no overlapping approved bookings per room, no negative
stock, one open assignment per asset, one active SMTP / WhatsApp config per brand + location, and every
non-Super-Admin user belongs to an office. When generating future migrations, keep the raw-SQL constraints
in section 9 of that file — Prisma cannot express them in `schema.prisma`.

## 2b. Tests

Tests live in `backend/tests/`. Run them from `backend/`:

```bash
npm test                              # schema, migration, constraint and permission tests
                                      # (needs TEST_DATABASE_URL exported: a Postgres where you may create databases)
# Smoke tests drive the RUNNING frontend over HTTP (default http://localhost:3000) with the backend behind it.
# From the repo root:  npm run build && npm run start:backend & npm run start:frontend
# then, from backend/ and against a DISPOSABLE database:
node tests/smoke.mjs                  # every page as Super Admin / Admin / Employee / a category-limited
                                      # custom role: allowed pages load, others redirect, other offices 404
node tests/actions-smoke.mjs          # main write actions end to end + refused cross-office and
                                      # permission attempts (writes test data)
node tests/modules-smoke.mjs          # inventory requests + Excel, asset transfer, meeting room
                                      # recommendation + double-booking, SMTP/WhatsApp against local
                                      # mock servers (writes test data; needs COMM_ALLOW_LOCAL_HTTP=true)
```

## 3. First-time setup (Super Admin)

1. Open **`/setup`**.
2. Enter the Super Admin's name, email and a strong password, plus the **`SETUP_TOKEN`** from `backend/.env`.

There is no hardcoded password. The setup page only works while no Super Admin exists, requires the server-side token, and switches itself off afterwards. After that, remove or change `SETUP_TOKEN`.

**Organization:** sign in as the Super Admin → **Global settings**: add a **Brand**, its **Locations**, and the **Offices** in each location, then **Admin assignments**: pick Brand → Location → Office and choose an existing Admin without an office or create a new Admin account. Only the Super Admin can create Admins; an office has exactly one active Admin (enforced by the database), and inactive brands, locations or offices can't receive one. Deactivating any level signs out everyone under it; nothing is deleted. That Admin then adds their employees under **Employees** and gives them roles.

**Locked out?** The Super Admin can reset an office Admin's password from **Admin management**; an Admin resets their employees' passwords from **Employees**. For the Super Admin, run `npm run admin:reset-password` on the server: it asks for a new password (input hidden) and signs them out everywhere.

## 4. Day-to-day workflow

| Who | Where | What |
|---|---|---|
| Admin | Employees | Add employees (name, email, password), optionally email them their login details, give them roles, reset passwords, deactivate leavers, or delete them permanently (Admin only) |
| Admin | Roles & permissions | Create custom roles (Driver, Office Boy, IT Support, …), tick their permissions by module, optionally limit inventory / asset permissions to some categories; see a roles × permissions overview. Anyone given *Roles → Create and edit* can do the same, but only within their own access |
| Admin | Inventory items | Add items (code generated per category), Stock In / Stock Out (with reason), archive items, view per-item history |
| Admin | Inventory categories | Housekeeping, Stationery, Pantry or any other category; roles can be limited to some of them |
| Anyone with *Request* | Inventory requests | Ask for one or more items with a purpose, track status, cancel while pending |
| Anyone with *Issue* / *Return* | Inventory requests → To review | Issue all or part of a request from stock, close or reject it, record returns |
| Anyone with *Import / export* | Excel import / export | Download the live inventory as .xlsx, edit it, upload: **Check** shows what would change and every bad row, **Apply** saves the valid rows; history of every import and export |
| Employee | Inventory | Pick category → item → quantity → **Submit Usage** (stock deducts automatically) |
| Admin | Asset master | Register assets (code, serial number, condition), assign / return, update condition |
| Anyone with *Assign / Return / Transfer* | Asset assignments | Everything currently with someone; return it or transfer it straight to another employee |
| Anyone with *View* | Asset history | Every assignment, return, transfer and change, filterable |
| Admin | Asset categories | Laptop, Monitor, Keys, Furniture…; "location only" categories are never assigned to people |
| Employee | My Assets | See assets currently and previously assigned to them |
| Admin | Room configuration | Meeting rooms with capacity, floor, opening hours, working days, facilities (screen, whiteboard, projector, …), notice and an "accepting requests" switch; the list of facilities |
| Employee | Book a room | Date, time, attendees and facilities → the smallest free room that fits is recommended, with alternatives and why other rooms don't fit → request |
| Anyone with *Approve* | Booking requests, Room availability, Booking history | Approve / reject, move to another room or reschedule, week calendar per room, block time, every decision recorded |
| Super Admin | Communication settings | SMTP and WhatsApp Business API credentials per brand (optionally per location), test connection, send test email / message, recent delivery log |
| Super Admin | Global settings | Brands, locations and offices (create, edit, activate / deactivate); Admin assignments with history |
| Super Admin | Admin management | Edit Admin accounts, reset passwords, deactivate (also unassigns), re-activate, or delete permanently |
| Super Admin | Reports, Audit logs | Every report across all offices (or one office), CSV export; filterable log of important changes |
| Admin | Reports | Reports for their office, with date filters, search and CSV export |

"Employee" rows above mean anyone whose custom roles grant that permission; "Admin" rows also apply to custom roles that grant the matching permission (e.g. a role with *Meeting rooms → Approve* can review booking requests).

## 5. Business rules (all enforced on the server)

**Inventory**
- Stock is changed only through Stock In, Stock Out, Usage, Issue, Return or an Excel adjustment, never edited directly. Each change writes a transaction row with the resulting balance.
- Deductions run in a database transaction with a conditional update (`quantity >= requested`), and a database check stops stock going negative even if code is wrong.
- Requests: issuing can be partial (the rest stays open) and is checked against stock; a partly issued request can be closed with what was given; returns can't exceed what is out. Each step checks the permission for the item's category.
- Excel: the database is the master copy. Exports are built from it on demand; imports are validated row by row (duplicates in the file, unknown category / unit, bad quantities, name clashes, and your permission for each kind of change) and applied in one transaction. Quantity changes become ADJUSTMENT transactions linked to the import.
- Whole numbers only for Pieces, Packets, Boxes and similar units. Kg and Litres allow up to 2 decimals.
- **Low Stock** when quantity ≤ minimum level; **Out of Stock** at zero. People who issue stock get a notification only when an item *crosses* into either state.
- Deleting an item archives it. History is never deleted.

**Assets**
- "Location only" categories (fixed furniture, lights) are tracked by place and can't be assigned to people.
- Assigning is atomic, and the database allows only one open assignment per asset.
- A transfer closes the current assignment (kept in history) and opens a new one linked to it, in one transaction.
- A return in Good condition makes the asset Available; Damaged or Under Maintenance moves it to Under Maintenance.
- Assign, return and transfer permissions can be limited to categories, e.g. IT Support for Laptops and Desktops only.

**Meeting rooms**
- Recommendation: rooms that are active, open then, big enough, have every requested facility and are free; the best is the **smallest sufficient** one, then the one with the fewest facilities nobody asked for. Others are shown as alternatives or with the reason they don't fit (`backend/src/lib/room-recommend.mjs`, unit-tested).
- Requests must be on a working day, within opening hours, in the future (up to 90 days), within capacity, and the room must have the facilities asked for.
- Several pending requests may compete for a slot. Approving one rejects the overlapping ones automatically.
- Approvals, blocks and moves lock the room row and run at READ COMMITTED, and a PostgreSQL exclusion constraint makes overlapping approved bookings in one room impossible at the database level.
- Every approval, rejection (including automatic ones), cancellation, change and withdrawal is stored as its own record with who and when.

**Communication**
- SMTP and WhatsApp settings belong to a brand, optionally overridden for one location; only one active configuration per brand + location (database constraint).
- Passwords, keys and webhook tokens are encrypted with AES-256-GCM (`CONFIG_ENCRYPTION_KEY`) before they are stored and are never sent to the browser; forms only show whether a value is set.
- When adding an employee, a checkbox decides whether their login email and password are emailed to them. It works only when the office's **location has its own active SMTP account** (a brand-wide account is not used); otherwise no email is sent. If sending fails, the employee is still added and the person adding them is told.
- Every login email and test email / message is logged with its result. In-app notifications work without any of this configured.

**Offices**
- Every office-owned record has an `officeId`, and every query and action filters by the signed-in user's office. Opening or acting on another office's record (even by editing the URL or replaying a request) returns "not found".
- Deactivating an office signs out all its users immediately; nothing is deleted.

## 6. Security

- Passwords are hashed with bcrypt (cost 12). Sessions are signed JWTs in an httpOnly, SameSite=Lax cookie.
- Each request re-checks the user (and their office) in the database, so deactivation, password resets and role changes take effect immediately.
- Only the backend can reach the database. The frontend holds no database URL, session secret or encryption key; it forwards the browser's session cookie to the backend, which checks it on every call.
- Access rules live in one place: `shared/src/access.mjs` (pure, unit-tested) and `backend/src/lib/auth.js` (session + view guards such as `requirePermission("assets.view")`). Permission keys are listed in `shared/src/permissions.mjs`; a new module adds its keys there and runs `npm run db:sync-permissions`. The frontend uses the same `can()` only to decide what to show.
- Every action goes through `protectedAction(fn, { permission })` (`backend/src/lib/action.js`), which checks the session and permission before running; actions on a specific item or asset also check its category (`assertCan`). Every office query filters by the signed-in user's office. API routes return 401/403. Password hashes are stripped from every JSON response.
- Employees can only ever read their own usage, assets, requests and notifications (queries are scoped to the session user).
- All forms are validated with Zod on the server. Login attempts are rate-limited per email and IP.
- CSV exports neutralise spreadsheet formula injection.
- SMTP / WhatsApp credentials are encrypted at rest (AES-256-GCM, key in `CONFIG_ENCRYPTION_KEY`, never in the database or the browser) and only the Super Admin can see or change the settings.

**HTTPS note:** in production, session cookies are marked `Secure` and need HTTPS. If you run it on a plain-HTTP office LAN, set `INSECURE_COOKIES="true"` in `backend/.env`, but HTTPS is strongly recommended.

## 7. Project structure

```
package.json             # npm workspaces: shared, backend, frontend (+ root scripts that delegate)
scripts/dev.mjs          # npm run dev: starts both servers
shared/src/              # pure, framework-free helpers used by both sides
  access.mjs permissions.mjs   # access rules + permission registry
  dates.js format.js constants.js navigation.js
  assets.js inventory.js boardroom.js cars.js whatsapp.js   # row → UI shapes, pure rules
backend/                 # Express API — the only process with database access
  prisma/                # schema.prisma + migrations
  scripts/               # check-db, backfill-legacy, sync-permissions, reset-admin-password
  src/
    server.js app.js     # entry point (PORT, default 4000) and the Express app
    routes/
      auth.js            # GET /api/auth/me, GET /api/auth/status
      actions.js         # POST /api/actions/:module/:action → services/*
      views.js views/    # GET /api/views/<page path> → each page's data
      files.js           # GET /api/notifications, /api/inventory/export, /api/reports/export
    services/            # the actions, one file per module (all go through protectedAction)
    lib/                 # prisma, auth (session + guards), action, stock, boardroom, reports, secrets, …
  tests/                 # node --test unit/DB tests + smoke tests against the running servers
frontend/                # Next.js — UI only
  next.config.mjs        # /api/* rewrite to the backend
  src/
    proxy.js             # sends visitors without a session cookie to /login
    lib/api.js           # getView(): server-side calls to the backend with the session cookie
    lib/run-action.js    # server actions forward to POST /api/actions/... and relay cookies
    actions/             # thin server-action forwarders (same names the components already import)
    app/(app)/           # signed-in pages (see docs/ARCHITECTURE.md for the full map)
    components/          # ui/ (shadcn), common/, layout/, and one folder per module
docs/ARCHITECTURE.md
```

## 8. Deploying

The two servers deploy separately. Deploy the backend first, then point the frontend at it.

**Backend** (any Node host: a VM, Docker, Render, Railway, Fly.io, AWS ECS …)

1. The database must be reachable from the backend host. Set `DATABASE_URL` (with `?sslmode=require`), `SESSION_SECRET`, `SETUP_TOKEN`, `CONFIG_ENCRYPTION_KEY`, `APP_TIMEZONE`, `PORT`, and `DIRECT_URL` if you use a pooler.
2. Test the exact production URL first: `DATABASE_URL="postgresql://user:pass@endpoint:5432/db?sslmode=require" npm run db:check`
3. Create tables: `npm run db:deploy`, then `npm run db:seed`.
4. Start it with `npm run start:backend` (or `node src/server.js` in `backend/`). `GET /health` answers `{ "ok": true }`.
5. The backend only needs to be reachable from the frontend's server (a private network is ideal). If the frontend runs on another network, put the backend behind HTTPS and set `TRUST_PROXY` to match your proxy so login rate-limiting sees the real client IP.

**Frontend** (Vercel, or any Node host with `npm run build && npm run start:frontend`)

1. On Vercel, set the project's root directory to `frontend` and set `BACKEND_URL` (the backend's URL), `NEXT_PUBLIC_APP_TIMEZONE` and `NEXT_PUBLIC_DEFAULT_COUNTRY_CODE`. Redeploy after changing variables.
2. The frontend needs no database access, so nothing about the database has to be opened to Vercel.

## 9. Configuration

**Backend** (`backend/.env`)

| Variable | Purpose |
|---|---|
| `PORT` | Port the API listens on (default `4000`) |
| `TRUST_PROXY` | Express `trust proxy` setting for X-Forwarded-For (default: loopback and private networks) |
| `DATABASE_URL` | PostgreSQL connection string (`?sslmode=require` for hosted databases; `?schema=name` for a non-public schema) |
| `DIRECT_URL` | Optional direct (non-pooled) URL used by Prisma migrations |
| `SESSION_SECRET` | ≥ 32 random characters, used to sign sessions |
| `SETUP_TOKEN` | One-time token for `/setup` (≥ 12 characters) |
| `APP_TIMEZONE` | Time zone for slots and dates (default `Asia/Kolkata`); keep equal to the frontend's `NEXT_PUBLIC_APP_TIMEZONE` |
| `APP_URL` | Optional public address of the frontend; adds a sign-in link to login emails |
| `DEFAULT_COUNTRY_CODE` | Added to 10-digit phone numbers for WhatsApp links (default `91`) |
| `CONFIG_ENCRYPTION_KEY` | 32 random bytes (base64) used to encrypt SMTP passwords and WhatsApp keys. Keep it safe: if it changes, saved credentials must be re-entered |
| `COMM_ALLOW_LOCAL_HTTP` | Tests only: lets a WhatsApp API URL be `http://localhost`. Never set in production |
| `INSECURE_COOKIES` | `true` only for plain-HTTP deployments |
| `DB_SSL` | Force TLS on (`true`) or off (`false`); by default TLS is on for any non-local host |
| `DB_SSL_CA` | Optional CA certificate (PEM text) for providers that use their own CA |
| `DB_SSL_REJECT_UNAUTHORIZED` | `true` to verify the server certificate (use with `DB_SSL_CA` or `sslmode=verify-full`) |
| `DB_POOL_LIMIT` | Connections per server instance (default 5) |

**Frontend** (`frontend/.env`)

| Variable | Purpose |
|---|---|
| `BACKEND_URL` | Where the Next.js server reaches the backend (default `http://localhost:4000`) |
| `NEXT_PUBLIC_APP_TIMEZONE` | Time zone for dates shown in the browser (default `Asia/Kolkata`) |
| `NEXT_PUBLIC_DEFAULT_COUNTRY_CODE` | Country code for WhatsApp links built in the browser (default `91`) |

Meeting rooms (capacity, opening hours, working days, facilities, "accepting requests") are set in the app under **Room configuration**. Brands, locations, offices, roles and categories are all managed in the app as well.
