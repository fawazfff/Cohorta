export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()) && value.trim().length <= 254;
}
export function buildEmailPayload(from: string, to: string, title: string, body: string) {
  return { from, to: [to], subject: title, text: body };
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
