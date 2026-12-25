import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

// One-time email ownership link. Token is stored hashed, expires in 24h,
// and is cleared on use.
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const page = (title: string, body: string) =>
    new NextResponse(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title} | Cohorta</title></head><body style="font-family:system-ui;max-width:560px;margin:64px auto;padding:0 20px;color:#17213d"><h1>${title}</h1><p>${body}</p><p><a href="/dashboard">Open your Cohorta workspace</a></p></body></html>`,
      { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } },
    );
  if (!/^[A-Za-z0-9_-]{32,}$/.test(token)) {
    return page("Link not valid", "This verification link is incomplete. Save your email again in the workspace to get a fresh link.");
  }
  try {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const rows = await getDb().query(
      "UPDATE users SET email_verified_at = now(), email_verify_token_hash = NULL, email_verify_expires_at = NULL WHERE email_verify_token_hash = $1 AND email_verify_expires_at > now() AND email IS NOT NULL RETURNING email",
      [tokenHash],
    );
    if (!rows.length) {
      return page("Link expired", "This verification link has expired or was already used. If a mail scanner opened it first, your email may already be verified: check the workspace before saving again.");
    }
    return page("Email verified", "Vote and settlement notifications will now be sent to this address.");
  } catch {
    return page("Verification unavailable", "Email verification is not set up on this deployment yet. In-app notifications still work.");
  }
}
