import { NextRequest, NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { getDb } from "@/lib/db";
import { isStellarPublicKey, verifyWalletChallenge } from "@/lib/stellar-auth";
import { withinRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    if (!(await withinRateLimit(request, "", "wallet_verify", 30, 3600))) {
      return NextResponse.json({ error: "Too many wallet verification attempts. Wait before trying again." }, { status: 429 });
    }
    const body = await request.json();
    const challengeId = String(body.challengeId ?? "");
    const address = String(body.address ?? "").trim();
    const signedXdr = String(body.signedXdr ?? "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(challengeId) || !isStellarPublicKey(address)) {
      return NextResponse.json({ error: "Invalid wallet verification request." }, { status: 400 });
    }

    const sql = getDb();
    const challenges = await sql.query(
      "SELECT id::text, nonce FROM wallet_auth_challenges WHERE id = $1::uuid AND wallet_address = $2 AND consumed_at IS NULL AND expires_at > now() LIMIT 1",
      [challengeId, address],
    );
    if (!challenges.length) return NextResponse.json({ error: "This verification request expired. Connect your wallet again." }, { status: 401 });
    const nonce = String(challenges[0].nonce);
    if (!verifyWalletChallenge(address, nonce, signedXdr, request.nextUrl.origin)) {
      return NextResponse.json({ error: "Wallet signature could not be verified." }, { status: 401 });
    }

    const consumed = await sql.query(
      "UPDATE wallet_auth_challenges SET consumed_at = now() WHERE id = $1::uuid AND consumed_at IS NULL AND expires_at > now() RETURNING id",
      [challengeId],
    );
    if (!consumed.length) return NextResponse.json({ error: "This verification request has already been used." }, { status: 409 });

    const displayName = "Member " + address.slice(0, 5) + "…" + address.slice(-4);
    const users = await sql.query(
      "INSERT INTO users (wallet_address, display_name) VALUES ($1, $2) ON CONFLICT (wallet_address) DO UPDATE SET updated_at = now() RETURNING id::text, wallet_address, display_name",
      [address, displayName],
    );
    const user = users[0];
    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    await sql.query(
      "INSERT INTO wallet_sessions (user_id, token_hash, expires_at) VALUES ($1::uuid, $2, now() + interval '7 days')",
      [user.id, tokenHash],
    );

    const response = NextResponse.json({
      ok: true,
      user: { id: user.id, address: user.wallet_address, displayName: user.display_name },
    });
    response.cookies.set("cohorta_session", token, {
      httpOnly: true, secure: process.env.NODE_ENV === "production",
      sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch (error) {
    console.error("wallet verification failed", error);
    return NextResponse.json({ error: "Wallet verification failed. Please try again." }, { status: 503 });
  }
}
