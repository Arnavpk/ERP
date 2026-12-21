// Diagnoses the database connection and prints the REAL reason when it fails.
//   npm run db:check
// To test the production database from your own machine:
//   DATABASE_URL="postgresql://..." npm run db:check
import "dotenv/config";
import pg from "pg";
import { buildDbConfig, describeDbConfig } from "../src/lib/db-config.mjs";

const HINTS = {
  ECONNREFUSED: "Nothing is listening at that host/port. Check the endpoint and port (default 5432).",
  ETIMEDOUT: "Connection timed out. A firewall / security group / IP allow-list is blocking you. Allow your IP (and Vercel: 0.0.0.0/0) on port 5432.",
  ENOTFOUND: "The endpoint hostname does not resolve. Check for typos.",
  "28P01": "Wrong username or password. URL-encode special characters in the password (@ → %40, # → %23, / → %2F).",
  "28000": "The server rejected this login. Usually TLS is required — use ?sslmode=require — or your IP isn't in pg_hba / the allow-list.",
  "3D000": "The database name in DATABASE_URL doesn't exist on this server. Hosted Postgres often uses 'postgres' as the default database.",
  "42501": "The user lacks privileges. It needs CREATE on the schema (GRANT ALL ON SCHEMA public TO user).",
  SELF_SIGNED_CERT_IN_CHAIN: "The server uses a private certificate authority. Use sslmode=require (encrypted, unverified) or set DB_SSL_CA to the provider's CA certificate.",
  UNABLE_TO_GET_ISSUER_CERT_LOCALLY: "The server uses a private certificate authority. Use sslmode=require or set DB_SSL_CA.",
};

let cfg;
try {
  cfg = buildDbConfig();
} catch (e) {
  console.error("✖", e.message);
  process.exit(1);
}
console.log("Connecting to", describeDbConfig(cfg));
const host = new URL(cfg.pool.connectionString).hostname;
if (["localhost", "127.0.0.1", "::1"].includes(host)) console.log("⚠ Host is localhost — fine on your machine, but a Vercel deployment can never reach it.");

const client = new pg.Client({ ...cfg.pool, connectionTimeoutMillis: 10000 });
try {
  await client.connect();
  const schema = cfg.schema || "public";
  const { rows: [v] } = await client.query("SELECT version() AS version, current_database() AS db, current_user AS usr");
  const { rows: [ssl] } = await client.query("SELECT ssl, version AS tls FROM pg_stat_ssl WHERE pid = pg_backend_pid()").catch(() => ({ rows: [{}] }));
  console.log(`✔ Connected as ${v.usr} to "${v.db}". ${v.version.split(",")[0]}. TLS: ${ssl?.ssl ? ssl.tls : "off"}`);
  const { rows } = await client.query("SELECT table_name FROM information_schema.tables WHERE table_schema = $1", [schema]);
  const tables = rows.map((r) => r.table_name);
  const missing = ["Office", "User", "InventoryItem", "Asset", "MeetingRoomBooking", "MeetingRoom", "Brand", "Location", "AdminAssignment", "Permission", "Car", "CarRequest"].filter((t) => !tables.includes(t));
  if (missing.length) {
    console.log(`✖ Tables missing in schema "${schema}": ${missing.join(", ")} → run: npx prisma migrate deploy  (or npx prisma db push)`);
  } else {
    const q = (t) => client.query(`SELECT COUNT(*)::int AS n FROM "${schema}"."${t}"`).then((r) => r.rows[0].n);
    const cats = await q("InventoryCategory");
    const offices = await q("Office");
    const { rows: [{ n: owners }] } = await client.query(`SELECT COUNT(*)::int AS n FROM "${schema}"."User" WHERE "systemRole" = 'SUPER_ADMIN'`);
    console.log(`✔ ${tables.length} tables found. ${offices} office(s).${cats ? "" : " ⚠ No categories → run: npm run db:seed"}${owners ? " Super Admin exists." : " No Super Admin yet → open /setup."}`);
  }
} catch (e) {
  console.error(`✖ Connection failed: ${e.code || ""}`);
  console.error("  ", e.message);
  const hint = HINTS[e.code] || (/ssl|tls|certificate/i.test(e.message) ? HINTS["28000"] : /timeout/i.test(e.message) ? HINTS.ETIMEDOUT : null);
  if (hint) console.error("→", hint);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => { });
}
