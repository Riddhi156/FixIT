import { Client } from "pg";

// Runs once before the suite: creates fixit_test if needed and applies every
// migration to it. This is also a real test of the migration runner — if a
// migration is broken, the suite cannot start.

const ADMIN_URL =
  process.env.ADMIN_DATABASE_URL ??
  "postgresql://fixit:fixit@localhost:5432/postgres";
const TEST_DB = process.env.TEST_DB_NAME ?? "fixit_test";
const TEST_URL =
  process.env.TEST_DATABASE_URL ??
  `postgresql://fixit:fixit@localhost:5432/${TEST_DB}`;

export async function setup(): Promise<void> {
  const admin = new Client({ connectionString: ADMIN_URL });
  await admin.connect();
  try {
    const { rowCount } = await admin.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [TEST_DB],
    );
    if (rowCount === 0) {
      await admin.query(`CREATE DATABASE ${TEST_DB}`);
      console.log(`[tests] created database "${TEST_DB}"`);
    }
  } finally {
    await admin.end();
  }

  // Apply migrations with env pointed at the test DB. Imported dynamically so
  // config/env.ts reads the right DATABASE_URL.
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = TEST_URL;
  process.env.SUPABASE_JWT_SECRET =
    process.env.SUPABASE_JWT_SECRET ??
    "test-supabase-jwt-secret-0123456789abcdef";

  const { runMigrations } = await import("../src/db/migrate");
  const { pool } = await import("../src/db/pool");
  try {
    const result = await runMigrations(() => {});
    console.log(
      `[tests] migrations: ${result.applied.length} applied, ${result.skipped.length} current`,
    );
    if (result.drifted.length > 0) {
      throw new Error(
        `Migration files changed after being applied: ${result.drifted.join(", ")}`,
      );
    }
  } finally {
    await pool.end();
  }
}
