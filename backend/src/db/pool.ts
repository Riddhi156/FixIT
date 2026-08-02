import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { env, isProd } from "../config/env";

// Supabase (and most hosted Postgres) require SSL; local docker does not.
const needsSsl = /supabase|render|railway|amazonaws|sslmode=require/.test(
  env.databaseUrl,
);

export const pool = new Pool({
  connectionString: env.databaseUrl,
  ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  max: isProd ? 10 : 5,
});

pool.on("error", (err) => {
  // A pooled client threw while idle — log and let pg recycle it.
  console.error("[db] unexpected idle client error", err);
});

/** Typed query helper. Returns the rows array. */
export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<T[]> {
  const result = await pool.query<T>(text, params as never);
  return result.rows;
}

/** Query expecting at most one row; returns null when nothing matches. */
export async function queryOne<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

export interface PostgresHealth {
  ok: boolean;
  latency_ms: number | null;
  pool: { total: number; idle: number; waiting: number };
  error: string | null;
}

/** Real round-trip to the database, used by GET /health/ready. */
export async function checkPostgres(): Promise<PostgresHealth> {
  const started = Date.now();
  const stats = {
    total: pool.totalCount,
    idle: pool.idleCount,
    waiting: pool.waitingCount,
  };
  try {
    const res = await pool.query<{ one: number }>("SELECT 1 AS one");
    return {
      ok: res.rows[0]?.one === 1,
      latency_ms: Date.now() - started,
      pool: stats,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      latency_ms: null,
      pool: stats,
      error: err instanceof Error ? err.message : "unknown error",
    };
  }
}

/**
 * Runs `fn` inside a transaction, committing on success and rolling back on
 * any thrown error. The callback gets a dedicated client — use `client.query`.
 */
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
