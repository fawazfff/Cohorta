import test from "node:test";
import assert from "node:assert/strict";
import { buildEmailPayload, isValidEmail, sendResendEmail } from "../lib/email.ts";

test("email validation", () => {
  assert.equal(isValidEmail("fawaz@example.com"), true);
  assert.equal(isValidEmail("not-an-email"), false);
  assert.equal(isValidEmail("a@b"), false);
});
test("resend payload + mocked send", async () => {
  const payload = buildEmailPayload("Cohorta <n@example.com>", "a@example.com", "Vote needed", "Body");
  assert.deepEqual(payload.to, ["a@example.com"]);
  let seen: { url: string; init: { body: string } } | null = null;
  const ok = await sendResendEmail("test-key", payload, (async (url: string, init: { body: string }) => {
    seen = { url, init }; return { ok: true };
  }) as unknown as typeof fetch);
  assert.equal(ok, true);
  assert.equal(seen?.url, "https://api.resend.com/emails");
  assert.equal(JSON.parse(seen?.init.body ?? "{}").subject, "Vote needed");
});
