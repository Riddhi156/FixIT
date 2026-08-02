import { readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { pool } from "./pool";

// ─── Versioned, tracked migrations ──────────────────────────────────────────
// Every .sql file in ./migrations is applied once, in filename order, inside
// its own transaction, and recorded in schema_migrations. Re-running is a
// no-op. This is the only supported way to change the database — nothing here
// depends on clicking around a Supabase/pgAdmin dashboard.
//
// Checksums are recorded so an already-applied file that later changes is
// reported loudly instead of silently drifting from the live database.

const MIGRATIONS_DIR = path.join(__dirname, "migrations");

function checksum(sql: string): string {
  return createHash("sha256").update(sql).digest("hex").slice(0, 16);
}

async function ensureRegistry(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version     TEXT PRIMARY KEY,
      checksum    TEXT NOT NULL,
      applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
}

export interface MigrationResult {
  applied: string[];
  skipped: string[];
  drifted: string[];
}

export async function runMigrations(
  log: (msg: string) => void = console.log,
): Promise<MigrationResult> {
  await ensureRegistry();

  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const { rows } = await pool.query<{ version: string; checksum: string }>(
    "SELECT version, checksum FROM schema_migrations",
  );
  const alreadyApplied = new Map(rows.map((r) => [r.version, r.checksum]));

  const result: MigrationResult = { applied: [], skipped: [], drifted: [] };

  for (const file of files) {
    const version = file.replace(/\.sql$/, "");
    const sql = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
    const sum = checksum(sql);

    const prior = alreadyApplied.get(version);
    if (prior !== undefined) {
      if (prior !== sum) {
        result.drifted.push(version);
        log(
          `[migrate] ! ${version} already applied but its file changed ` +
            `(recorded ${prior}, now ${sum}). Add a new migration instead of editing this one.`,
        );
      } else {
        result.skipped.push(version);
      }
      continue;
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query(
        "INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)",
        [version, sum],
      );
      await client.query("COMMIT");
      result.applied.push(version);
      log(`[migrate] applied ${version}`);
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw new Error(
        `Migration ${version} failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      client.release();
    }
  }

  return result;
}

// Allow `tsx src/db/migrate.ts` as a standalone CLI.
if (require.main === module) {
  runMigrations()
    .then((r) => {
      console.log(
        `[migrate] done — ${r.applied.length} applied, ${r.skipped.length} already current.`,
      );
      if (r.drifted.length > 0) process.exitCode = 1;
    })
    .catch((err) => {
      console.error("[migrate] failed:", err);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
