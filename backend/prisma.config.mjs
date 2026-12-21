import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "node prisma/seed.mjs",
  },
  datasource: {
    // Migrations use DIRECT_URL when set (needed if DATABASE_URL points at a connection pooler
    // such as PgBouncer / Supabase pooler / Neon pooled endpoint). Read lazily so `npm install`
    // (which runs `prisma generate`) works before .env exists.
    url: process.env.DIRECT_URL || process.env.DATABASE_URL || "",
  },
});
