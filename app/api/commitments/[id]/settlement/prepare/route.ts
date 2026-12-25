import { NextRequest, NextResponse } from "next/server";
import {Address, rpc} from "@stellar/stellar-sdk";
import { getDb } from "@/lib/db";
import { networkConfig } from "@/lib/networks";
import { getSessionUser } from "@/lib/session";
import { withinRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    if (!(await withinRateLimit(request, user.id, "prepare_settlement", 10, 60))) {
      return NextResponse.json({ error: "Too many settlement checks. Please wait and try again." }, { status: 429 });
    }
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });

    const sql = getDb();
    const rows = await sql.query(
      "SELECT id::text, creator_id::text, network, deadline, review_period_hours, review_period_secs, min_participants, contract_id, settlement_tx_hash FROM commitments WHERE id = $1::uuid LIMIT 1",
      [id],
    );
    const commitment = rows[0];
    if (!commitment) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    if (commitment.creator_id !== user.id) {
      const actor = await sql.query(
        "SELECT id FROM commitment_members WHERE commitment_id = $1::uuid AND user_id = $2::uuid AND deposit_status = 'confirmed' LIMIT 1",
        [id, user.id],
      );
      if (!actor.length) return NextResponse.json({ error: "Only a deposited group member can trigger settlement." }, { status: 403 });
    }
    if (!commitment.contract_id) return NextResponse.json({ error: "Escrow has not been deployed." }, { status: 409 });
    if (commitment.settlement_tx_hash) return NextResponse.json({ error: "This commitment is already settled." }, { status: 409 });

    const settleAt = new Date(commitment.deadline).getTime() + Number(commitment.review_period_secs ?? Number(commitment.review_period_hours) * 3600) * 1000;
    if (Date.now() < settleAt) return NextResponse.json({ error: "The review period is still open." }, { status: 409 });

    const members = await sql.query(
      "SELECT u.wallet_address, m.completion_status FROM commitment_members m JOIN users u ON u.id = m.user_id WHERE m.commitment_id = $1::uuid AND m.deposit_status = 'confirmed' ORDER BY m.joined_at ASC",
      [id],
    );
    const cfg = networkConfig(commitment.network); const server = new rpc.Server(cfg.rpcUrl);
    const winners: string[] = [];
    const unresolvedRefunds: string[] = [];
    for (const member of members) {
      const participant = new Address(String(member.wallet_address));
      const completion = await server.queryContract(String(commitment.contract_id), "completion_round", { participant }, cfg.passphrase);
      const round = Number(completion.result);
      if (round === 0) continue;
      const summary = await server.queryContract(String(commitment.contract_id), "vote_summary", { participant }, cfg.passphrase);
      const voteCounts = summary.result as unknown[];
      if (!Array.isArray(voteCounts) || voteCounts.length !== 2) {
        return NextResponse.json({ error: "Could not read a member's vote summary from the escrow." }, { status: 503 });
      }
      const total = Number(voteCounts[0]);
      const approvals = Number(voteCounts[1]);
      if (total === 0) unresolvedRefunds.push(String(member.wallet_address));
      else if (approvals > total - approvals) winners.push(String(member.wallet_address));
    }

    const tooSmall = members.length < Number(commitment.min_participants);
    const willRefund = tooSmall || winners.length === 0;
    const pendingRows = await sql.query(
      "SELECT COUNT(*)::int AS count FROM evidence_submissions WHERE commitment_id = $1::uuid AND review_status IN ('pending', 'appealed')",
      [id],
    );
    return NextResponse.json({
      winners,
      depositedParticipants: members.length,
      minimumParticipants: Number(commitment.min_participants),
      willRefund,
      refundReason: tooSmall ? "minimum_not_met" : winners.length === 0 ? "no_successful_members" : null,
      unresolvedEvidence: Number(pendingRows[0]?.count ?? 0),
      unresolvedRefunds,
    });
  } catch (error) {
    console.error("settlement preparation failed", error);
    return NextResponse.json({ error: "Could not prepare settlement from on-chain votes." }, { status: 503 });
  }
}
