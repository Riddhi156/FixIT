import { mintAccessToken } from "../src/testing/tokens";
import type { AppRole } from "../src/auth/supabaseAuth";

// Mints a local Supabase-shaped access token so you can exercise the API with
// curl without standing up a Supabase project.
//
//   npm run mint-token -- worker
//   npm run mint-token -- admin admin@example.com
//
// Then:
//   curl -H "Authorization: Bearer <token>" http://localhost:5000/auth/me

const role = (process.argv[2] ?? "client") as AppRole;
const email = process.argv[3];

if (!["client", "worker", "admin"].includes(role)) {
  console.error(`Unknown role "${role}". Use client, worker or admin.`);
  process.exit(1);
}

mintAccessToken({ role, email })
  .then((minted) => {
    console.log(`\nrole:    ${minted.role}`);
    console.log(`auth_id: ${minted.authId}`);
    console.log(`email:   ${minted.email}`);
    console.log(`\n${minted.token}\n`);
    console.log(
      `curl -s -H "Authorization: Bearer ${minted.token}" http://localhost:5000/auth/me | jq\n`,
    );
  })
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
