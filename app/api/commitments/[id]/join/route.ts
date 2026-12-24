import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { withinRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your Stellar wallet before joining." }, { status: 401 });
    if (!(await withinRateLimit(request, user.id, "join_commitment", 10, 60))) {
      return NextResponse.json({ error: "Too many requests. Please wait and try again." }, { status: 429 });
    }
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
        "WITH locked AS MATERIALIZED (SELECT id, max_participants FROM commitments WHERE id = $2::uuid AND visibility = 'invite_only' AND status IN ('open','locked') AND deadline > now() FOR UPDATE), redeemed AS (UPDATE commitment_invites ci SET used_count = ci.used_count + 1 FROM locked c WHERE ci.invite_code = $1 AND ci.commitment_id = c.id AND ci.used_count < ci.max_uses AND (ci.expires_at IS NULL OR ci.expires_at > now()) AND (ci.invited_wallet_address IS NULL OR ci.invited_wallet_address = $3) AND NOT EXISTS (SELECT 1 FROM commitment_members existing WHERE existing.commitment_id = $2::uuid AND existing.user_id = $4::uuid) AND (SELECT COUNT(*) FROM commitment_members current_members WHERE current_members.commitment_id = $2::uuid) < c.max_participants RETURNING ci.id), inserted AS (INSERT INTO commitment_members (commitment_id, user_id, role, deposit_status) SELECT $2::uuid, $4::uuid, 'participant', 'pending' FROM redeemed ON CONFLICT (commitment_id, user_id) DO NOTHING RETURNING id::text), event AS (INSERT INTO commitment_events (commitment_id, actor_id, event_type, details) SELECT $2::uuid, $4::uuid, 'member.joined', '{\"depositStatus\":\"pending\",\"invitationUsed\":true}'::jsonb FROM inserted RETURNING id) SELECT id FROM inserted",
        [inviteCode, id, user.wallet_address, user.id],
      );
      if (!redeemed.length) return NextResponse.json({ error: "This invitation is invalid, expired, already used, belongs to another wallet, or the group is full." }, { status: 403 });
      return NextResponse.json({ ok: true, depositStatus: "pending", message: "You joined the group. Your place is pending a Testnet deposit." }, { status: 201 });
    } else if (commitment.visibility === "link" && inviteCode !== commitment.invite_code) {
      return NextResponse.json({ error: "This link-only group needs its invitation link." }, { status: 403 });
    }

    const joined = await sql.query(
      "WITH locked AS MATERIALIZED (SELECT id, max_participants FROM commitments WHERE id = $1::uuid AND status IN ('open','locked') AND deadline > now() FOR UPDATE), inserted AS (INSERT INTO commitment_members (commitment_id, user_id, role, deposit_status) SELECT locked.id, $2::uuid, 'participant', 'pending' FROM locked WHERE (SELECT COUNT(*) FROM commitment_members current_members WHERE current_members.commitment_id = locked.id) < locked.max_participants ON CONFLICT (commitment_id, user_id) DO NOTHING RETURNING id::text), event AS (INSERT INTO commitment_events (commitment_id, actor_id, event_type, details) SELECT $1::uuid, $2::uuid, 'member.joined', $3::jsonb FROM inserted RETURNING id) SELECT id FROM inserted",
      [id, user.id, JSON.stringify({ depositStatus: "pending", invitationUsed: false })],
    );
    if (!joined.length) {
      const existingAfterLock = await sql.query("SELECT id FROM commitment_members WHERE commitment_id = $1::uuid AND user_id = $2::uuid LIMIT 1", [id, user.id]);
      if (existingAfterLock.length) return NextResponse.json({ ok: true, alreadyJoined: true, depositStatus: "pending" });
      return NextResponse.json({ error: "This group is full or no longer accepting members." }, { status: 409 });
    }
    return NextResponse.json({ ok: true, depositStatus: "pending", message: "You joined the group. Your place is pending a Testnet deposit." }, { status: 201 });
  } catch (error) {
    console.error("commitment join failed", error);
    return NextResponse.json({ error: "Could not join this group." }, { status: 503 });
  }
}
