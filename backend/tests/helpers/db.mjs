// Test database helpers: every test file gets its own throwaway PostgreSQL database.
// TEST_DATABASE_URL must point at a server where the user may CREATE / DROP DATABASE
// (default: postgresql://postgres@localhost:5432/postgres). Never point it at production.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const BASE = process.env.TEST_DATABASE_URL || "postgresql://postgres@localhost:5432/postgres?sslmode=disable";

function urlFor(dbName) {
  const u = new URL(BASE);
  u.pathname = `/${dbName}`;
  return u.toString();
}

async function admin(sql) {
  const client = new pg.Client({ connectionString: BASE });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

/** Creates an empty database and returns { url, name, drop() }. */
export async function createTestDatabase(prefix) {
  const name = `oms_test_${prefix}_${process.pid}_${Date.now().toString(36)}`.toLowerCase().replace(/[^a-z0-9_]/g, "_");
  await admin(`CREATE DATABASE "${name}"`);
  const url = urlFor(name);
  return {
    url,
    name,
    async drop() {
      await admin(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    },
  };
}

/** Runs a SQL file (e.g. a pg_dump) against the database. */
export async function loadSql(url, file) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(readFileSync(file, "utf8"));
  } finally {
    await client.end();
  }
}

/** Runs the Prisma CLI with DATABASE_URL pointing at the test database. Returns stdout. */
export function prismaCli(url, args) {
  // Resolved through Node so it works whether npm workspaces hoisted prisma to the repo root or not.
  const cli = createRequire(import.meta.url).resolve("prisma/build/index.js");
  return execFileSync(process.execPath, [cli, ...args], {
    cwd: ROOT,
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

export function migrate(url) {
  return prismaCli(url, ["migrate", "deploy"]);
}

/** Prisma's view of differences between the database and schema.prisma ("" when in sync). */
export function schemaDrift(url) {
  const out = prismaCli(url, ["migrate", "diff", "--from-config-datasource", "--to-schema", "prisma/schema.prisma", "--script"]);
  return out.includes("This is an empty migration") ? "" : out;
}

export function client(url) {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 3 }) });
}

/** Raw SQL client for checks Prisma can't express. */
export async function sql(url, text, params = []) {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    return (await c.query(text, params)).rows;
  } finally {
    await c.end();
  }
}
