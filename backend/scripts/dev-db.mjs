// Local dev Postgres via userland binaries (no Docker/admin needed).
// Keeps running until killed; the API connects over TCP at localhost:5432.
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";

const dataDir = "./.devdb";

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "fixit",
  password: "fixit",
  port: 5432,
  persistent: true,
});

const firstRun = !existsSync(dataDir);
if (firstRun) {
  console.log("[dev-db] initialising cluster…");
  await pg.initialise();
}
console.log("[dev-db] starting Postgres on :5432…");
await pg.start();

try {
  await pg.createDatabase("fixit");
  console.log("[dev-db] created database 'fixit'");
} catch {
  console.log("[dev-db] database 'fixit' already exists");
}

console.log("[dev-db] ready ✔  (Ctrl+C to stop)");

const shutdown = async () => {
  console.log("\n[dev-db] stopping…");
  try {
    await pg.stop();
  } finally {
    process.exit(0);
  }
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
