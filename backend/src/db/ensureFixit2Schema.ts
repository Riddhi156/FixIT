import { readFileSync } from "node:fs";
import path from "node:path";
import { pool } from "./pool";

/**
 * Applies fixit2Schema.sql on boot so the FixIt-2 compat routes (/api/*)
 * work out of the box without a separate manual migration step. Idempotent
 * (CREATE TABLE IF NOT EXISTS) and non-fatal — logs and continues if the DB
 * isn't reachable yet, so it never blocks the rest of the API from starting.
 */
export async function ensureFixit2Schema(): Promise<void> {
  try {
    const schemaPath = path.join(__dirname, "fixit2Schema.sql");
    await pool.query(readFileSync(schemaPath, "utf8"));
    console.log("[fixit2] compat schema ready ✔");
  } catch (err) {
    console.error(
      "[fixit2] could not ensure compat schema (is Postgres running / DATABASE_URL correct?):",
      err,
    );
  }
}
