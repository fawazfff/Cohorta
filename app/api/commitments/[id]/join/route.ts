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
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    const body = await request.json().catch(() => ({}));
    const inviteCode = typeof body.inviteCode === "string" ? body.inviteCode.trim().toLowerCase() : "";
    const sql = getDb();

    const rows = await sql.query(
      "SELECT id::text, visibility FROM commitments WHERE id = $1::uuid LIMIT 1",
      [id],
    );
    const commitment = rows[0];
    if (!commitment) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });

    const existing = await sql.query(
      "SELECT id::text, deposit_status FROM commitment_members WHERE commitment_id = $1::uuid AND user_id = $2::uuid LIMIT 1",
      [id, user.id],
    );
    if (existing.length) return NextResponse.json({ ok: true, alreadyJoined: true, depositStatus: existing[0].deposit_status });

    if (commitment.visibility === "invite_only" && !/^[a-f0-9]{24}$|^[a-f0-9]{32}$/i.test(inviteCode)) {
      return NextResponse.json({ error: "This private commitment needs your personal invitation link." }, { status: 403 });
    }
    if (commitment.visibility === "link" && !/^[a-f0-9]{24}$|^[a-f0-9]{32}$/i.test(inviteCode)) {
      return NextResponse.json({ error: "This link-only group needs its invitation link." }, { status: 403 });
    }

    // Hold a row lock across the capacity check and insert. Neon executes
    // these statements in one READ COMMITTED transaction, so the INSERT sees
    // joins committed by requests that were waiting on the same lock.
    const [locked, joined] = await sql.transaction((txn) => [
      txn`SELECT id FROM commitments WHERE id = ${id}::uuid FOR UPDATE`,
      commitment.visibility === "invite_only"
        ? txn`WITH redeemed AS (
            UPDATE commitment_invites ci
            SET used_count = ci.used_count + 1
            FROM commitments c
            WHERE ci.invite_code = ${inviteCode}
              AND ci.commitment_id = c.id
              AND c.id = ${id}::uuid
              AND c.visibility = 'invite_only'
              AND c.status IN ('open', 'locked')
              AND c.deadline > now()
              AND ci.used_count < ci.max_uses
              AND (ci.expires_at IS NULL OR ci.expires_at > now())
              AND (ci.invited_wallet_address IS NULL OR ci.invited_wallet_address = ${user.wallet_address})
              AND NOT EXISTS (
                SELECT 1 FROM commitment_members existing
                WHERE existing.commitment_id = c.id AND existing.user_id = ${user.id}::uuid
              )
              AND (SELECT COUNT(*) FROM commitment_members current_members WHERE current_members.commitment_id = c.id) < c.max_participants
            RETURNING ci.id
          ), inserted AS (
            INSERT INTO commitment_members (commitment_id, user_id, role, deposit_status)
            SELECT ${id}::uuid, ${user.id}::uuid, 'participant', 'pending'
            FROM redeemed
            ON CONFLICT (commitment_id, user_id) DO NOTHING
            RETURNING id::text
          ), event AS (
            INSERT INTO commitment_events (commitment_id, actor_id, event_type, details)
            SELECT ${id}::uuid, ${user.id}::uuid, 'member.joined',
              '{"depositStatus":"pending","invitationUsed":true}'::jsonb
            FROM inserted
            RETURNING id
          )
          SELECT id FROM inserted`
        : txn`WITH inserted AS (
            INSERT INTO commitment_members (commitment_id, user_id, role, deposit_status)
            SELECT c.id, ${user.id}::uuid, 'participant', 'pending'
            FROM commitments c
            WHERE c.id = ${id}::uuid
              AND c.status IN ('open', 'locked')
              AND c.deadline > now()
              AND (
                (c.visibility = 'public' AND ${commitment.visibility} = 'public')
                OR (c.visibility = 'link' AND ${commitment.visibility} = 'link' AND c.invite_code = ${inviteCode})
              )
              AND NOT EXISTS (
                SELECT 1 FROM commitment_members existing
                WHERE existing.commitment_id = c.id AND existing.user_id = ${user.id}::uuid
              )
              AND (SELECT COUNT(*) FROM commitment_members current_members WHERE current_members.commitment_id = c.id) < c.max_participants
            ON CONFLICT (commitment_id, user_id) DO NOTHING
            RETURNING id::text
          ), event AS (
            INSERT INTO commitment_events (commitment_id, actor_id, event_type, details)
            SELECT ${id}::uuid, ${user.id}::uuid, 'member.joined',
              '{"depositStatus":"pending","invitationUsed":false}'::jsonb
            FROM inserted
            RETURNING id
          )
          SELECT id FROM inserted`,
    ], { isolationLevel: "ReadCommitted" });

    if (!locked.length) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    if (!joined.length) {
      const existingAfterLock = await sql.query(
        "SELECT id::text, deposit_status FROM commitment_members WHERE commitment_id = $1::uuid AND user_id = $2::uuid LIMIT 1",
        [id, user.id],
      );
      if (existingAfterLock.length) return NextResponse.json({ ok: true, alreadyJoined: true, depositStatus: existingAfterLock[0].deposit_status });
      if (commitment.visibility === "invite_only") {
        return NextResponse.json({ error: "This invitation is invalid, expired, already used, belongs to another wallet, or the group is full." }, { status: 403 });
      }
      return NextResponse.json({ error: "This group is full or no longer accepting members." }, { status: 409 });
    }

    return NextResponse.json({
      ok: true,
      depositStatus: "pending",
      message: "You joined the group. Your place is pending a Testnet deposit.",
    }, { status: 201 });
  } catch (error) {
    console.error("commitment join failed", error);
    return NextResponse.json({ error: "Could not join this group." }, { status: 503 });
  }
}
