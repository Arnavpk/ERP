// Builds the PostgreSQL (node-postgres) pool config from DATABASE_URL.
// Plain ESM (no aliases) so the app, seed, scripts and `npm run db:check` all share it.
//
// TLS is handled explicitly with libpq meaning, because node-postgres treats
// `sslmode=require` as "verify the certificate", which fails on many hosted databases
// (AWS RDS, Supabase, Azure …) that use their own certificate authority.
//
//   sslmode=disable        → no TLS
//   sslmode=require/prefer → TLS, certificate not verified   (default for non-local hosts)
//   sslmode=verify-ca/full → TLS, certificate verified        (add DB_SSL_CA for a private CA)

const SSL_PARAMS = ["sslmode", "ssl", "sslaccept", "sslcert", "sslkey", "sslrootcert", "uselibpqcompat"];
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function buildDbConfig(url = process.env.DATABASE_URL, env = process.env) {
  if (!url) throw new Error("DATABASE_URL is not set");
  let u;
  try {
    u = new URL(url);
  } catch {
    throw new Error("DATABASE_URL is not a valid URL. Format: postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require");
  }
  if (!["postgres:", "postgresql:"].includes(u.protocol)) {
    throw new Error(`DATABASE_URL must start with postgresql:// (got ${u.protocol}//)`);
  }

  const sslmode = (u.searchParams.get("sslmode") || (u.searchParams.get("ssl") === "true" ? "require" : "")).toLowerCase();
  const schema = u.searchParams.get("schema") || undefined; // Prisma-style ?schema=
  for (const k of [...SSL_PARAMS, "schema", "connection_limit", "pool_timeout", "pgbouncer"]) u.searchParams.delete(k);

  const local = LOCAL_HOSTS.has(u.hostname);
  const sslEnv = env.DB_SSL?.toLowerCase();
  const useSsl = sslEnv ? ["1", "true", "yes", "on", "require"].includes(sslEnv) : sslmode ? sslmode !== "disable" : !local;

  let ssl = false;
  if (useSsl) {
    const verify = env.DB_SSL_REJECT_UNAUTHORIZED
      ? env.DB_SSL_REJECT_UNAUTHORIZED.toLowerCase() !== "false"
      : sslmode.startsWith("verify") || !!env.DB_SSL_CA;
    ssl = { rejectUnauthorized: verify };
    if (env.DB_SSL_CA) ssl.ca = env.DB_SSL_CA.replace(/\\n/g, "\n");
  }

  return {
    pool: {
      connectionString: u.toString(),
      ssl,
      // Small pool: on serverless (Vercel) every function instance has its own pool.
      max: Number(env.DB_POOL_LIMIT || 5),
      connectionTimeoutMillis: Number(env.DB_CONNECT_TIMEOUT_MS || 10000),
      idleTimeoutMillis: 10000,
    },
    schema,
  };
}

/** Safe summary for logs — never prints the password. */
export function describeDbConfig({ pool, schema }) {
  const u = new URL(pool.connectionString);
  const tls = pool.ssl ? (pool.ssl.rejectUnauthorized ? "verified" : "on, unverified") : "off";
  return `${decodeURIComponent(u.username)}@${u.hostname}:${u.port || 5432}${u.pathname}${schema ? ` schema=${schema}` : ""} (tls=${tls}, pool=${pool.max})`;
}
