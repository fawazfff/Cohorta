import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(_request);
    if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });

    const sql = getDb();
    const rows = await sql.query(
      "SELECT id::text, creator_id::text, deadline, review_period_hours, min_participants, contract_id, settlement_tx_hash FROM commitments WHERE id = $1::uuid LIMIT 1",
      [id],
    );
    const commitment = rows[0];
    if (!commitment) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    if (commitment.creator_id !== user.id) return NextResponse.json({ error: "Only the organiser can prepare settlement." }, { status: 403 });
    if (!commitment.contract_id) return NextResponse.json({ error: "Escrow has not been deployed." }, { status: 409 });
    if (commitment.settlement_tx_hash) return NextResponse.json({ error: "This commitment is already settled." }, { status: 409 });

    const settleAt = new Date(commitment.deadline).getTime() + Number(commitment.review_period_hours) * 3_600_000;
    if (Date.now() < settleAt) return NextResponse.json({ error: "The review period is still open." }, { status: 409 });

    const members = await sql.query(
      "SELECT u.wallet_address, m.completion_status FROM commitment_members m JOIN users u ON u.id = m.user_id WHERE m.commitment_id = $1::uuid AND m.deposit_status = 'confirmed' ORDER BY m.joined_at ASC",
      [id],
    );
    const unresolvedRows = await sql.query(
      "SELECT COUNT(*)::int AS count FROM evidence_submissions WHERE commitment_id = $1::uuid AND review_status IN ('pending', 'appealed')",
      [id],
    );
    const unresolvedEvidence = Number(unresolvedRows[0]?.count ?? 0);
    const winners = unresolvedEvidence > 0
      ? []
      : members.filter(member => member.completion_status === "approved").map(member => member.wallet_address);
    const tooSmall = members.length < Number(commitment.min_participants);
    const willRefund = tooSmall || winners.length === 0 || unresolvedEvidence > 0;

    return NextResponse.json({
      winners,
      depositedParticipants: members.length,
      minimumParticipants: Number(commitment.min_participants),
      willRefund,
      refundReason: unresolvedEvidence > 0 ? "unresolved_reviews" : tooSmall ? "minimum_not_met" : winners.length === 0 ? "no_successful_members" : null,
      unresolvedEvidence,
    });
  } catch (error) {
    console.error("settlement preparation failed", error);
    return NextResponse.json({ error: "Could not prepare settlement." }, { status: 503 });
  }
}
