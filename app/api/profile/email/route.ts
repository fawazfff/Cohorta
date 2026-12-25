import { NextRequest, NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { isEmailConfigured, isValidEmail, sendEmail } from "@/lib/email";
import { withinRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

// Email opt-in for notifications with ownership verification: saving an
// address emails a one-time link to it, and notification email only goes to
// verified addresses. Fail-soft: if the verification columns are not
// migrated yet (run db/schema.sql once), the old unverified behaviour is
// kept and reported honestly via verificationAvailable:false.
export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
  try {
    const rows = await getDb().query(
      "SELECT email, email_verified_at FROM users WHERE id = $1::uuid", [user.id],
    );
    return NextResponse.json({
      email: rows[0]?.email ?? null,
      emailVerified: Boolean(rows[0]?.email_verified_at),
      verificationAvailable: true,
      emailConfigured: isEmailConfigured(),
    });
  } catch (error) {
    if ((error as { code?: string })?.code === "42703") {
      try {
        const rows = await getDb().query("SELECT email FROM users WHERE id = $1::uuid", [user.id]);
        return NextResponse.json({
          email: rows[0]?.email ?? null, emailVerified: false,
          verificationAvailable: false, emailConfigured: isEmailConfigured(),
        });
      } catch { /* fall through */ }
    }
    return NextResponse.json({ email: null, emailConfigured: false, unavailable: true });
  }
}

export async function PUT(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
  if (!(await withinRateLimit(request, user.id, "profile_email", 10, 3600))) {
    return NextResponse.json({ error: "Too many requests. Please wait and try again." }, { status: 429 });
  }
  const parsed = await request.json().catch(() => ({}));
  const body = parsed && typeof parsed === "object" ? parsed : {};
  const email = String(body.email ?? "").trim().toLowerCase();
  if (email && !isValidEmail(email)) return NextResponse.json({ error: "Enter a valid email address, or leave it blank to opt out." }, { status: 400 });
  const sql = getDb();
  if (!email) {
    try {
      await sql.query(
        "UPDATE users SET email = NULL, email_verified_at = NULL, email_verify_token_hash = NULL, email_verify_expires_at = NULL WHERE id = $1::uuid",
        [user.id],
      );
    } catch {
      try { await sql.query("UPDATE users SET email = NULL WHERE id = $1::uuid", [user.id]); }
      catch { return NextResponse.json({ error: "Email storage is not migrated yet. Run db/schema.sql once." }, { status: 503 }); }
    }
    return NextResponse.json({ ok: true, email: null, emailVerified: false, emailConfigured: isEmailConfigured() });
  }
  // Per-recipient bucket: wallets are free, so per-user limits alone let
  // many wallets spam one inbox and burn the Brevo quota.
  const recipientKey = createHash("sha256").update(email).digest("hex");
  if (!(await withinRateLimit(request, recipientKey, "profile_email_recipient", 3, 3600))) {
    return NextResponse.json({ error: "Too many verification emails to that address. Please wait and try again." }, { status: 429 });
  }
  try {
    const current = await sql.query("SELECT email, email_verified_at FROM users WHERE id = $1::uuid", [user.id]);
    if (current[0]?.email === email && current[0]?.email_verified_at) {
      return NextResponse.json({ ok: true, email, emailVerified: true, verificationAvailable: true, verificationEmailSent: false, emailConfigured: isEmailConfigured() });
    }
  } catch { /* verification columns unmigrated; fall through */ }
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  try {
    // Keep verified status only if the address is unchanged.
    await sql.query(
      "UPDATE users SET email = $2, email_verified_at = CASE WHEN email = $2 THEN email_verified_at ELSE NULL END, email_verify_token_hash = $3, email_verify_expires_at = now() + interval '24 hours' WHERE id = $1::uuid",
      [user.id, email, tokenHash],
    );
  } catch (error) {
    if ((error as { code?: string })?.code !== "42703") {
      return NextResponse.json({ error: "Email storage is not migrated yet. Run db/schema.sql once." }, { status: 503 });
    }
    try { await sql.query("UPDATE users SET email = $2 WHERE id = $1::uuid", [user.id, email]); }
    catch { return NextResponse.json({ error: "Email storage is not migrated yet. Run db/schema.sql once." }, { status: 503 }); }
    return NextResponse.json({
      ok: true, email, emailVerified: false, verificationAvailable: false,
      emailConfigured: isEmailConfigured(),
    });
  }
  const verifyUrl = `${request.nextUrl.origin}/api/profile/email/verify?token=${encodeURIComponent(token)}`;
  const sent = await sendEmail(
    email,
    "Verify your Cohorta email",
    `Confirm this address for Cohorta vote and settlement notifications:\n\n${verifyUrl}\n\nThe link works for 24 hours. If you did not request this, ignore this email.`,
  ).catch(() => false);
  return NextResponse.json({
    ok: true, email, emailVerified: false, verificationAvailable: true,
    verificationEmailSent: sent, emailConfigured: isEmailConfigured(),
  });
}
