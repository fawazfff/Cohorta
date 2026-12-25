// Email sending with two providers, fail-soft when neither is configured.
//
// Preferred free route without owning a domain: Brevo. Brevo lets you verify
// a single sender address (for example a Gmail address) by clicking a link
// sent to that inbox, then send to any recipient on the free plan. Resend's
// onboarding@resend.dev sender can only deliver to the account owner, and a
// custom Resend sender needs a verified domain, so Resend is the fallback.
//
// Provider selection: Brevo when BREVO_API_KEY and a sender are set,
// otherwise Resend when RESEND_API_KEY and RESEND_FROM_EMAIL are set.

export function isValidEmail(value: string): boolean {
  const v = value.trim();
  return /^[^\s@.][^\s@]*@[^\s@.]+(\.[^\s@.]+)+$/.test(v) && !v.includes("..") && v.length <= 254;
}

// Accepts "Cohorta <name@example.com>" or a bare "name@example.com".
export function parseFromAddress(from: string): { name: string; email: string } | null {
  const trimmed = from.trim();
  const match = trimmed.match(/^(.*?)\s*<\s*([^<>\s]+)\s*>$/);
  if (match) {
    const email = match[2].trim();
    if (!isValidEmail(email)) return null;
    return { name: match[1].trim().replace(/^"|"$/g, "") || "Cohorta", email };
  }
  if (!isValidEmail(trimmed)) return null;
  return { name: "Cohorta", email: trimmed };
}

export function buildEmailPayload(from: string, to: string, title: string, body: string) {
  return { from, to: [to], subject: title, text: body };
}

export function buildBrevoPayload(from: string, to: string, title: string, body: string) {
  const sender = parseFromAddress(from);
  if (!sender) return null;
  return {
    sender,
    to: [{ email: to }],
    subject: title,
    textContent: body,
  };
}

export async function sendResendEmail(
  apiKey: string, payload: ReturnType<typeof buildEmailPayload>,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const res = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload), signal: AbortSignal.timeout(8000),
  });
  return res.ok;
}

export async function sendBrevoEmail(
  apiKey: string, payload: NonNullable<ReturnType<typeof buildBrevoPayload>>,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const res = await fetchImpl("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload), signal: AbortSignal.timeout(8000),
  });
  return res.ok;
}

export type EmailProvider =
  | { provider: "brevo"; apiKey: string; from: string }
  | { provider: "resend"; apiKey: string; from: string };

type EmailEnv = Record<string, string | undefined>;

export function resolveEmailProvider(env: EmailEnv = process.env): EmailProvider | null {
  const brevoKey = env.BREVO_API_KEY?.trim();
  const brevoFrom = (env.EMAIL_FROM || env.BREVO_FROM_EMAIL || "").trim();
  if (brevoKey && parseFromAddress(brevoFrom)) {
    return { provider: "brevo", apiKey: brevoKey, from: brevoFrom };
  }
  const resendKey = env.RESEND_API_KEY?.trim();
  const resendFrom = (env.RESEND_FROM_EMAIL || "").trim();
  if (resendKey && parseFromAddress(resendFrom)) {
    return { provider: "resend", apiKey: resendKey, from: resendFrom };
  }
  return null;
}

export function isEmailConfigured(env: EmailEnv = process.env): boolean {
  return resolveEmailProvider(env) !== null;
}

export async function sendEmail(
  to: string, title: string, body: string,
  env: EmailEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const config = resolveEmailProvider(env);
  if (!config || !isValidEmail(to)) return false;
  try {
    if (config.provider === "brevo") {
      const payload = buildBrevoPayload(config.from, to, title, body);
      if (!payload) return false;
      return await sendBrevoEmail(config.apiKey, payload, fetchImpl);
    }
    return await sendResendEmail(
      config.apiKey,
      buildEmailPayload(config.from, to, title, body),
      fetchImpl,
    );
  } catch {
    return false; // fail-soft: in-app notifications still work
  }
}
