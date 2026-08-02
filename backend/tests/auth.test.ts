import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  closeDatabase,
  createActor,
  createVerifiedWorker,
  makeAdmin,
  request,
  resetDatabase,
  testApp,
} from "./helpers";
import { query } from "../src/db/pool";
import {
  mintAccessToken,
  mintExpiredToken,
  mintForgedToken,
} from "../src/testing/tokens";

describe("Phase 1 — Supabase Auth and role-based access", () => {
  beforeAll(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await closeDatabase();
  });

  describe("token verification", () => {
    it("rejects a request with no Authorization header", async () => {
      const res = await request(testApp()).get("/auth/me");
      expect(res.status).toBe(401);
      expect(res.body.error).toMatch(/Missing Authorization header/i);
    });

    it("rejects a malformed Authorization header", async () => {
      const res = await request(testApp())
        .get("/auth/me")
        .set("Authorization", "Token abc123");
      expect(res.status).toBe(401);
      expect(res.body.error).toMatch(/Bearer/);
    });

    it("rejects a token signed with the wrong secret", async () => {
      const res = await request(testApp())
        .get("/auth/me")
        .set("Authorization", `Bearer ${await mintForgedToken()}`);
      expect(res.status).toBe(401);
      expect(res.body.error).toMatch(/Invalid access token/i);
    });

    it("rejects an expired token", async () => {
      const res = await request(testApp())
        .get("/auth/me")
        .set("Authorization", `Bearer ${await mintExpiredToken()}`);
      expect(res.status).toBe(401);
      expect(res.body.error).toMatch(/expired/i);
    });

    it("rejects a token with the wrong audience", async () => {
      // Supabase always stamps aud "authenticated"; anything else is not one of
      // its access tokens.
      const { SignJWT } = await import("jose");
      const token = await new SignJWT({ role: "authenticated" })
        .setProtectedHeader({ alg: "HS256" })
        .setSubject("11111111-1111-1111-1111-111111111111")
        .setAudience("some-other-service")
        .setIssuedAt()
        .setExpirationTime("1h")
        .sign(
          new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET as string),
        );

      const res = await request(testApp())
        .get("/auth/me")
        .set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(401);
    });
  });

  describe("provisioning and /auth/me", () => {
    it("provisions a profile and users row on first authenticated call", async () => {
      const minted = await mintAccessToken({ role: "client" });

      const before = await query(`SELECT id FROM profiles WHERE id = $1`, [
        minted.authId,
      ]);
      expect(before).toHaveLength(0);

      const res = await request(testApp())
        .get("/auth/me")
        .set("Authorization", `Bearer ${minted.token}`);

      expect(res.status).toBe(200);
      expect(res.body.auth_id).toBe(minted.authId);
      expect(res.body.role).toBe("client");
      expect(res.body.user_id).toBeTruthy();

      const profile = await query<{ role: string }>(
        `SELECT role FROM profiles WHERE id = $1`,
        [minted.authId],
      );
      expect(profile[0].role).toBe("client");

      // The domain row is linked by auth_id, not by phone.
      const user = await query<{ auth_id: string }>(
        `SELECT auth_id FROM users WHERE auth_id = $1`,
        [minted.authId],
      );
      expect(user).toHaveLength(1);
    });

    it("is idempotent — a second call does not create a second user row", async () => {
      const minted = await mintAccessToken({ role: "client" });
      const auth = `Bearer ${minted.token}`;

      await request(testApp()).get("/auth/me").set("Authorization", auth);
      await request(testApp()).get("/auth/me").set("Authorization", auth);

      const users = await query(`SELECT id FROM users WHERE auth_id = $1`, [
        minted.authId,
      ]);
      expect(users).toHaveLength(1);
    });

    it("defaults to client and ignores a role claimed in user_metadata", async () => {
      // tokens.ts deliberately sets user_metadata.role = 'admin'. user_metadata
      // is writable by the end user via supabase.auth.updateUser(), so trusting
      // it would be a privilege-escalation hole.
      const minted = await mintAccessToken({
        role: "client",
        withoutRoleClaim: true,
      });

      const res = await request(testApp())
        .get("/auth/me")
        .set("Authorization", `Bearer ${minted.token}`);

      expect(res.status).toBe(200);
      expect(res.body.role).toBe("client");
    });

    it("reports onboarding_required for a worker with no trade profile", async () => {
      const actor = await createActor("worker");
      const res = await request(testApp())
        .get("/auth/me")
        .set("Authorization", actor.auth);

      expect(res.body.role).toBe("worker");
      expect(res.body.onboarding_required).toBe(true);
      expect(res.body.worker_id).toBeNull();
    });
  });

  describe("role-based access control", () => {
    it("only a worker can set their own availability", async () => {
      const client = await createActor("client");

      const res = await request(testApp())
        .put("/worker/availability")
        .set("Authorization", client.auth)
        .send({ available: true });

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/requires the worker role/i);
    });

    it("availability applies to the worker in the token — there is no id parameter", async () => {
      const a = await createVerifiedWorker({
        category: "Plumbing",
        latitude: 12.97,
        longitude: 77.59,
      });
      const b = await createVerifiedWorker({
        category: "Plumbing",
        latitude: 12.97,
        longitude: 77.59,
      });

      // Worker A goes offline. There is no route shape that lets A touch B.
      await request(testApp())
        .put("/worker/availability")
        .set("Authorization", a.auth)
        .send({ available: false })
        .expect(200);

      const rows = await query<{ id: string; available: boolean }>(
        `SELECT id, available FROM workers WHERE id = ANY($1::uuid[]) ORDER BY id`,
        [[a.workerId, b.workerId]],
      );
      const byId = new Map(rows.map((r) => [r.id, r.available]));
      expect(byId.get(a.workerId)).toBe(false);
      expect(byId.get(b.workerId)).toBe(true);
    });

    it("an unverified worker cannot go online", async () => {
      const actor = await createActor("worker");
      await request(testApp())
        .post("/worker/onboard")
        .set("Authorization", actor.auth)
        .send({ category: "Electrical", tier: "skilled", experience_years: 3 })
        .expect(201);

      const res = await request(testApp())
        .put("/worker/availability")
        .set("Authorization", actor.auth)
        .send({ available: true });

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/verification is "pending"/i);
    });

    it("a client cannot reach an admin route", async () => {
      const client = await createActor("client");
      const res = await request(testApp())
        .get("/admin/state-machine")
        .set("Authorization", client.auth);
      expect(res.status).toBe(403);
    });

    it("an admin can reach an admin route", async () => {
      const actor = await createActor("client");
      await makeAdmin(actor.authId);

      const res = await request(testApp())
        .get("/admin/state-machine")
        .set("Authorization", actor.auth);
      expect(res.status).toBe(200);
      expect(res.body.transitions.pending).toBeDefined();
    });

    it("a worker cannot self-promote through PATCH /auth/me", async () => {
      const actor = await createActor("worker");
      await request(testApp())
        .patch("/auth/me")
        .set("Authorization", actor.auth)
        .send({ full_name: "Legit Name", role: "admin" })
        .expect(200);

      const rows = await query<{ role: string }>(
        `SELECT role FROM profiles WHERE id = $1`,
        [actor.authId],
      );
      expect(rows[0].role).toBe("worker");
    });
  });

  describe("ownership comes from the token, not the request body", () => {
    it("only the client on a diagnosis can read it", async () => {
      const owner = await createActor("client");
      const other = await createActor("client");

      // Insert a diagnosis directly; the POST path calls a real AI provider.
      const userRows = await query<{ id: string }>(
        `SELECT id FROM users WHERE auth_id = $1`,
        [owner.authId],
      );
      const diag = await query<{ id: string }>(
        `INSERT INTO diagnoses (user_id, category, issue) VALUES ($1,'Plumbing','Leaking tap')
         RETURNING id`,
        [userRows[0].id],
      );

      await request(testApp())
        .get(`/diagnose/${diag[0].id}`)
        .set("Authorization", owner.auth)
        .expect(200);

      const denied = await request(testApp())
        .get(`/diagnose/${diag[0].id}`)
        .set("Authorization", other.auth);
      expect(denied.status).toBe(404);
    });

    it("a worker cannot read a client's diagnosis", async () => {
      const owner = await createActor("client");
      const worker = await createVerifiedWorker({ category: "Plumbing" });

      const userRows = await query<{ id: string }>(
        `SELECT id FROM users WHERE auth_id = $1`,
        [owner.authId],
      );
      const diag = await query<{ id: string }>(
        `INSERT INTO diagnoses (user_id, category) VALUES ($1,'Plumbing') RETURNING id`,
        [userRows[0].id],
      );

      const res = await request(testApp())
        .get(`/diagnose/${diag[0].id}`)
        .set("Authorization", worker.auth);
      expect(res.status).toBe(403);
    });

    it("properties are scoped to the owner, with no ?email= override", async () => {
      const owner = await createActor("client");
      const other = await createActor("client");

      const created = await request(testApp())
        .post("/api/auth/properties")
        .set("Authorization", owner.auth)
        .send({ name: "Home", address: "1 Test Street, Bengaluru" })
        .expect(201);

      // The old route took ?email=, so this used to be enough to reach someone
      // else's data.
      const list = await request(testApp())
        .get("/api/auth/profile")
        .query({ email: owner.email })
        .set("Authorization", other.auth)
        .expect(200);
      expect(list.body.properties).toHaveLength(0);

      const deleteAttempt = await request(testApp())
        .delete(`/api/auth/properties/${created.body.id}`)
        .query({ email: owner.email })
        .set("Authorization", other.auth);
      expect(deleteAttempt.status).toBe(404);

      const stillThere = await query(`SELECT id FROM properties WHERE id = $1`, [
        created.body.id,
      ]);
      expect(stillThere).toHaveLength(1);
    });
  });

  describe("retired endpoints", () => {
    it.each([
      ["/auth/register", "post"],
      ["/auth/login", "post"],
      ["/worker/register", "post"],
      ["/worker/login", "post"],
      ["/api/auth/register-or-login", "post"],
      ["/payments/verify", "post"],
    ])("%s returns 410 with a pointer to the replacement", async (path) => {
      const res = await request(testApp()).post(path).send({});
      expect(res.status).toBe(410);
      expect(res.body.error).toBeTruthy();
    });
  });

  describe("GET /auth/config", () => {
    it("reports the auth contract without requiring a token", async () => {
      const res = await request(testApp()).get("/auth/config").expect(200);
      expect(res.body.provider).toBe("supabase");
      expect(res.body.configured).toBe(true);
      expect(res.body.header).toMatch(/Bearer/);
    });
  });
});
