import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { withinRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

// Leave / remove a pending (not yet deposited) member. This stops pending
// members squatting places forever: they can leave, and the organiser can
// remove them. Deposited members can never be removed this way, their
// deposit is in escrow and only settlement/cancel can move it.
export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    if (!(await withinRateLimit(request, user.id, "member_remove", 20, 3600))) {
      return NextResponse.json({ error: "Too many requests. Please wait and try again." }, { status: 429 });
    }
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    const body = await request.json().catch(() => ({}));
    const targetUserId = String(body.userId ?? user.id);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetUserId)) return NextResponse.json({ error: "Invalid member." }, { status: 400 });

    const sql = getDb();
    const rows = await sql.query(
      "SELECT c.creator_id::text AS creator_id, c.status, m.role, m.deposit_status FROM commitments c JOIN commitment_members m ON m.commitment_id = c.id WHERE c.id = $1::uuid AND m.user_id = $2::uuid LIMIT 1",
      [id, targetUserId],
    );
    const target = rows[0];
    if (!target) return NextResponse.json({ error: "That member is not in this group." }, { status: 404 });
    const isSelf = targetUserId === user.id;
    const isOrganiser = target.creator_id === user.id;
    if (!isSelf && !isOrganiser) {
      return NextResponse.json({ error: "Only the member themselves or the organiser can do this." }, { status: 403 });
    }
    if (target.role === "organizer") {
      return NextResponse.json({ error: "The organiser cannot leave or be removed. Cancel the commitment instead." }, { status: 409 });
    }
    if (target.deposit_status !== "pending") {
      return NextResponse.json({ error: "Deposited members cannot leave or be removed. Their deposit is in escrow until settlement or cancellation." }, { status: 409 });
    }
    if (["completed", "cancelled", "refunded"].includes(target.status)) {
      return NextResponse.json({ error: "This commitment is already settled." }, { status: 409 });
    }
    const removed = await sql.query(
      "DELETE FROM commitment_members WHERE commitment_id = $1::uuid AND user_id = $2::uuid AND deposit_status = 'pending' AND role <> 'organizer' RETURNING id::text",
      [id, targetUserId],
    );
    if (!removed.length) return NextResponse.json({ error: "That member can no longer be removed." }, { status: 409 });
    await sql.query(
      "INSERT INTO commitment_events (commitment_id, actor_id, event_type, details) VALUES ($1::uuid, $2::uuid, $3, $4::jsonb)",
      [id, user.id, isSelf ? "member.left" : "member.removed", JSON.stringify({ removedUserId: targetUserId })],
    ).catch(() => undefined);
    return NextResponse.json({ ok: true, left: isSelf });
  } catch (error) {
    console.error("member remove failed", error);
    return NextResponse.json({ error: "Could not update membership." }, { status: 503 });
  }
}
