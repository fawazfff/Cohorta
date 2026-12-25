import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { withinRateLimit } from "@/lib/rate-limit";
import { isStellarPublicKey } from "@/lib/stellar-auth";

export const runtime = "nodejs";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    if (!(await withinRateLimit(request, user.id, "list_invite", 60, 3600))) {
      return NextResponse.json({ error: "Too many requests. Please wait and try again." }, { status: 429 });
    }
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    const owner = await getDb().query("SELECT id FROM commitments WHERE id = $1::uuid AND creator_id = $2::uuid AND visibility = 'invite_only' LIMIT 1", [id, user.id]);
    if (!owner.length) return NextResponse.json({ error: "Only the organiser can manage private invitations." }, { status: 403 });
    const invites = await getDb().query(
      "SELECT id::text, invite_code, invited_wallet_address, max_uses, used_count, expires_at, created_at FROM commitment_invites WHERE commitment_id = $1::uuid ORDER BY created_at DESC LIMIT 100",
      [id],
    );
    return NextResponse.json({ invites });
  } catch (error) {
    console.error("invite list failed", error);
    return NextResponse.json({ error: "Could not load invitations." }, { status: 503 });
  }
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    if (!(await withinRateLimit(request, user.id, "create_invite", 20, 3600))) {
      return NextResponse.json({ error: "Too many invitations created. Please wait and try again." }, { status: 429 });
    }
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    const body = await request.json().catch(() => ({}));
    const walletAddress = typeof body.walletAddress === "string" ? body.walletAddress.trim() : "";
    if (walletAddress && !isStellarPublicKey(walletAddress)) {
      return NextResponse.json({ error: "Enter a valid Stellar public wallet address, or leave it blank." }, { status: 400 });
    }
    const commitment = await getDb().query(
      "SELECT id::text, deadline FROM commitments WHERE id = $1::uuid AND creator_id = $2::uuid AND visibility = 'invite_only' AND status IN ('open','locked') AND deadline > now() LIMIT 1",
      [id, user.id],
    );
    if (!commitment.length) return NextResponse.json({ error: "This private commitment is no longer accepting invitations." }, { status: 409 });
    const created = await getDb().query(
      "INSERT INTO commitment_invites (commitment_id, created_by, invited_wallet_address, max_uses, expires_at) VALUES ($1::uuid, $2::uuid, $3, 1, $4) RETURNING invite_code, expires_at",
      [id, user.id, walletAddress || null, commitment[0].deadline],
    );
    return NextResponse.json({ invite: created[0] }, { status: 201 });
  } catch (error) {
    console.error("invite create failed", error);
    return NextResponse.json({ error: "Could not create invitation." }, { status: 503 });
  }
}
