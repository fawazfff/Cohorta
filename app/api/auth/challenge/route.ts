import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { getDb } from "@/lib/db";
import { isStellarPublicKey, makeWalletChallenge } from "@/lib/stellar-auth";
import { withinRateLimit } from "@/lib/rate-limit";
import { parseNetwork } from "@/lib/networks";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    if (!(await withinRateLimit(request, "", "wallet_challenge", 60, 3600))) {
      return NextResponse.json({ error: "Too many wallet verification attempts. Wait before trying again." }, { status: 429 });
    }
    const body = await request.json();
    const address = String(body.address ?? "").trim();
    if (!isStellarPublicKey(address)) return NextResponse.json({ error: "Enter a valid Stellar public address." }, { status: 400 });
    const nonce = randomBytes(24).toString("hex");
    // Bind the challenge to this origin so the signed result cannot be
    // replayed against a different deployment/origin (see stellar-auth).
    const network = parseNetwork(body.network);
    const xdr = await makeWalletChallenge(address, nonce, request.nextUrl.origin, network);
    const rows = await getDb().query(
      "INSERT INTO wallet_auth_challenges (wallet_address, nonce, expires_at) VALUES ($1, $2, now() + interval '5 minutes') RETURNING id::text",
      [address, nonce],
    );
    return NextResponse.json({ challengeId: rows[0].id, xdr, network, expiresInSeconds: 300 });
  } catch (error) {
    console.error("wallet challenge failed", error);
    return NextResponse.json({ error: "Could not start wallet verification. Try again." }, { status: 503 });
  }
}
