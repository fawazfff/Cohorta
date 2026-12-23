import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your Stellar wallet before joining." }, { status: 401 });
    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    const body = await request.json().catch(() => ({}));
    const inviteCode = String(body.inviteCode ?? "");
    const sql = getDb();
    const rows = await sql.query("SELECT id::text, status, deadline, max_participants, visibility, invite_code FROM commitments WHERE id = $1::uuid LIMIT 1", [id]);
    const commitment = rows[0];
    if (!commitment) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    if (!["open", "locked"].includes(commitment.status) || new Date(commitment.deadline).getTime() <= Date.now()) {
      return NextResponse.json({ error: "This commitment is no longer accepting members." }, { status: 409 });
    }

    const existing = await sql.query("SELECT id::text FROM commitment_members WHERE commitment_id = $1::uuid AND user_id = $2::uuid LIMIT 1", [id, user.id]);
    if (existing.length) return NextResponse.json({ ok: true, alreadyJoined: true, depositStatus: "pending" });

    const current = await sql.query("SELECT COUNT(*)::int AS count FROM commitment_members WHERE commitment_id = $1::uuid", [id]);
    if (Number(current[0].count) >= Number(commitment.max_participants)) {
      return NextResponse.json({ error: "This group is full." }, { status: 409 });
    }

    if (commitment.visibility === "invite_only") {
      if (!/^[a-f0-9]{32}$/i.test(inviteCode)) return NextResponse.json({ error: "This private commitment needs your personal invitation link." }, { status: 403 });
      const redeemed = await sql.query(
        "UPDATE commitment_invites SET used_count = used_count + 1 WHERE invite_code = $1 AND commitment_id = $2::uuid AND used_count < max_uses AND (expires_at IS NULL OR expires_at > now()) AND (invited_wallet_address IS NULL OR invited_wallet_address = $3) RETURNING id::text",
        [inviteCode, id, user.wallet_address],
      );
      if (!redeemed.length) return NextResponse.json({ error: "This invitation is invalid, expired, already used, or belongs to another wallet." }, { status: 403 });
    } else if (inviteCode && inviteCode !== commitment.invite_code) {
      return NextResponse.json({ error: "This invitation does not match the group." }, { status: 403 });
    }

    const joined = await sql.query(
      "INSERT INTO commitment_members (commitment_id, user_id, role, deposit_status) VALUES ($1::uuid, $2::uuid, 'participant', 'pending') ON CONFLICT (commitment_id, user_id) DO NOTHING RETURNING id::text",
      [id, user.id],
    );
    if (!joined.length) return NextResponse.json({ ok: true, alreadyJoined: true, depositStatus: "pending" });
    await sql.query("INSERT INTO commitment_events (commitment_id, actor_id, event_type, details) VALUES ($1::uuid, $2::uuid, 'member.joined', $3::jsonb)", [id, user.id, JSON.stringify({ depositStatus: "pending", invitationUsed: commitment.visibility === "invite_only" })]);
    return NextResponse.json({ ok: true, depositStatus: "pending", message: "You joined the group. Your place is pending a Testnet deposit." }, { status: 201 });
  } catch (error) {
    console.error("commitment join failed", error);
    return NextResponse.json({ error: "Could not join this group." }, { status: 503 });
  }
}
