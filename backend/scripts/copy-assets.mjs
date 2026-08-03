import { cpSync, existsSync, mkdirSync, copyFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const srcDb = path.resolve(__dirname, "../src/db");
const distDb = path.resolve(__dirname, "../dist/db");

if (!existsSync(distDb)) {
  mkdirSync(distDb, { recursive: true });
}

// Copy migrations directory
const srcMigrations = path.join(srcDb, "migrations");
const distMigrations = path.join(distDb, "migrations");

if (existsSync(srcMigrations)) {
  if (!existsSync(distMigrations)) {
    mkdirSync(distMigrations, { recursive: true });
  }
  const files = readdirSync(srcMigrations);
  let count = 0;
  for (const file of files) {
    if (file.endsWith(".sql")) {
      copyFileSync(path.join(srcMigrations, file), path.join(distMigrations, file));
      count++;
    }
  }
  console.log(`[build] copied ${count} migration SQL files to dist/db/migrations/`);
}

// Copy SQL schema files in src/db
["schema.sql", "fixit2Schema.sql"].forEach((file) => {
  const srcFile = path.join(srcDb, file);
  if (existsSync(srcFile)) {
    copyFileSync(srcFile, path.join(distDb, file));
    console.log(`[build] copied ${file} to dist/db/`);
  }
});

// ─── Bundle Frontend UI for Monolithic Full-Stack Deployment ──────────────
const frontendDist = path.resolve(__dirname, "../../frontend/dist");
if (existsSync(frontendDist)) {
  const targetPublic = path.resolve(__dirname, "../public");
  const targetDistPublic = path.resolve(__dirname, "../dist/public");
  
  mkdirSync(targetPublic, { recursive: true });
  mkdirSync(targetDistPublic, { recursive: true });
  
  cpSync(frontendDist, targetPublic, { recursive: true, force: true });
  cpSync(frontendDist, targetDistPublic, { recursive: true, force: true });
  console.log(`[build] bundled compiled React SPA from frontend/dist into backend/public & dist/public/`);
} else {
  console.log(`[build] notice: ../../frontend/dist not found (skipping full-stack UI asset embedding)`);
}

