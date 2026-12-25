import test from "node:test";
import assert from "node:assert/strict";
import { buildEmailPayload, isValidEmail, sendResendEmail } from "../lib/email.ts";

test("email validation", () => {
  assert.equal(isValidEmail("fawaz@example.com"), true);
  assert.equal(isValidEmail("not-an-email"), false);
  assert.equal(isValidEmail("a@b"), false);
  assert.equal(isValidEmail("a@b..com"), false);
  assert.equal(isValidEmail("a@.b.com"), false);
});
test("resend payload + mocked send", async () => {
  const payload = buildEmailPayload("Cohorta <n@example.com>", "a@example.com", "Vote needed", "Body");
  assert.deepEqual(payload.to, ["a@example.com"]);
  const seen: { url?: string; body?: string } = {};
  const ok = await sendResendEmail("test-key", payload, (async (url: string, init: { body: string }) => {
    seen.url = url; seen.body = init.body; return { ok: true };
  }) as unknown as typeof fetch);
  assert.equal(ok, true);
  assert.equal(seen.url, "https://api.resend.com/emails");
  assert.equal(JSON.parse(seen.body ?? "{}").subject, "Vote needed");
});

import { buildBrevoPayload, isEmailConfigured, parseFromAddress, resolveEmailProvider, sendBrevoEmail, sendEmail } from "../lib/email.ts";

test("from address parsing", () => {
  assert.deepEqual(parseFromAddress("Cohorta <fawaz@example.com>"), { name: "Cohorta", email: "fawaz@example.com" });
  assert.deepEqual(parseFromAddress("fawaz@example.com"), { name: "Cohorta", email: "fawaz@example.com" });
  assert.equal(parseFromAddress("not an email"), null);
  assert.equal(parseFromAddress("Cohorta <bad>"), null);
});
test("brevo payload + mocked send", async () => {
  const payload = buildBrevoPayload("Cohorta <fawaz@example.com>", "a@example.com", "Vote needed", "Body");
  assert.deepEqual(payload?.sender, { name: "Cohorta", email: "fawaz@example.com" });
  assert.deepEqual(payload?.to, [{ email: "a@example.com" }]);
  assert.equal(payload?.textContent, "Body");
  const seen: { url?: string; headers?: Record<string, string> } = {};
  const ok = await sendBrevoEmail("test-key", payload!, (async (url: string, init: { headers: Record<string, string> }) => {
    seen.url = url; seen.headers = init.headers; return { ok: true };
  }) as unknown as typeof fetch);
  assert.equal(ok, true);
  assert.equal(seen.url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(seen.headers?.["api-key"], "test-key");
});
test("provider selection: brevo wins, resend fallback, none is fail-soft", async () => {
  const both = { BREVO_API_KEY: "b", EMAIL_FROM: "Cohorta <fawaz@example.com>", RESEND_API_KEY: "r", RESEND_FROM_EMAIL: "onboarding@resend.dev" };
  assert.equal(resolveEmailProvider(both)?.provider, "brevo");
  assert.equal(resolveEmailProvider({ BREVO_API_KEY: "b", BREVO_FROM_EMAIL: "fawaz@example.com" })?.provider, "brevo");
  assert.equal(resolveEmailProvider({ RESEND_API_KEY: "r", RESEND_FROM_EMAIL: "onboarding@resend.dev" })?.provider, "resend");
  assert.equal(resolveEmailProvider({ BREVO_API_KEY: "b" }), null);
  assert.equal(resolveEmailProvider({ RESEND_API_KEY: "r" }), null);
  assert.equal(isEmailConfigured({}), false);
  assert.equal(await sendEmail("a@example.com", "T", "B", {}), false);
  let url = "";
  const ok = await sendEmail("a@example.com", "T", "B", both, (async (u: string) => { url = u; return { ok: true }; }) as unknown as typeof fetch);
  assert.equal(ok, true);
  assert.equal(url, "https://api.brevo.com/v3/smtp/email");
});
