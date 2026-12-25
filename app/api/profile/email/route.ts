import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { isValidEmail } from "@/lib/email";
import { withinRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

// Email opt-in for notifications. Fail-soft: if users.email is not migrated
// yet, report unavailable instead of breaking the dashboard.
export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
  try {
    const rows = await getDb().query("SELECT email FROM users WHERE id = $1::uuid", [user.id]);
    return NextResponse.json({ email: rows[0]?.email ?? null, emailConfigured: Boolean(process.env.RESEND_API_KEY) });
  } catch {
    return NextResponse.json({ email: null, emailConfigured: false, unavailable: true });
  }
}

export async function PUT(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
  if (!(await withinRateLimit(request, user.id, "profile_email", 10, 3600))) {
    return NextResponse.json({ error: "Too many requests. Please wait and try again." }, { status: 429 });
  }
  const body = await request.json().catch(() => ({}));
  const email = String(body.email ?? "").trim().toLowerCase();
  if (email && !isValidEmail(email)) return NextResponse.json({ error: "Enter a valid email address, or leave it blank to opt out." }, { status: 400 });
  try {
    await getDb().query("UPDATE users SET email = $2 WHERE id = $1::uuid", [user.id, email || null]);
  } catch {
    return NextResponse.json({ error: "Email storage is not migrated yet. Run db/schema.sql once." }, { status: 503 });
  }
  return NextResponse.json({ ok: true, email: email || null, emailConfigured: Boolean(process.env.RESEND_API_KEY) });
}
