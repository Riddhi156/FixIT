import { Client } from "pg";

// Creates the fixit_test database if it doesn't exist. Tests run against their
// own database so a test run can never truncate development data.
//
//   npm run test:setup-db

const ADMIN_URL =
  process.env.ADMIN_DATABASE_URL ??
  "postgresql://fixit:fixit@localhost:5432/postgres";
const TEST_DB = process.env.TEST_DB_NAME ?? "fixit_test";

async function main(): Promise<void> {
  const client = new Client({ connectionString: ADMIN_URL });
  await client.connect();
  try {
    const { rowCount } = await client.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [TEST_DB],
    );
    if (rowCount === 0) {
      // CREATE DATABASE cannot be parameterised or run in a transaction.
      await client.query(`CREATE DATABASE ${TEST_DB}`);
      console.log(`[test-db] created "${TEST_DB}"`);
    } else {
      console.log(`[test-db] "${TEST_DB}" already exists`);
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("[test-db] failed:", err);
  process.exit(1);
});
