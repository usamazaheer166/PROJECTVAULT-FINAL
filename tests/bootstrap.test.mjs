import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { createMock, SERVICE_KEY } from "./support/mock-supabase.mjs";
import { bootstrapAdmin } from "../scripts/bootstrap-admin.mjs";

let mock, admin;
before(async () => { mock = createMock(); const port = await mock.listen(); admin = createClient(`http://127.0.0.1:${port}`, SERVICE_KEY, { auth: { persistSession: false } }); });
after(() => mock.close());

test("bootstrap creates the first admin through an invitation, then refuses a second run", async () => {
  const r = await bootstrapAdmin({ admin, email: "Owner@Uni.edu", fullName: "Owner Person", redirectTo: "http://x/auth/confirm" });
  assert.equal(r.role, "admin");
  assert.equal([...mock.state.profiles.values()][0].role, "admin");
  assert.ok(mock.state.emailsSent.some((e) => e.type === "invite"));
  await assert.rejects(bootstrapAdmin({ admin, email: "two@uni.edu", fullName: "Second Admin" }), /already exists/);
});

test("bootstrap validates input", async () => {
  await assert.rejects(bootstrapAdmin({ admin, email: "bad", fullName: "Owner Person" }), /valid e-mail/);
  await assert.rejects(bootstrapAdmin({ admin, email: "a@b.co", fullName: "x" }), /full name/);
});
