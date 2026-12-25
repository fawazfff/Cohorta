import { NextRequest, NextResponse } from "next/server";
import {Address, rpc} from "@stellar/stellar-sdk";
import { getDb } from "@/lib/db";
import { networkConfig } from "@/lib/networks";
import { getSessionUser } from "@/lib/session";
import { withinRateLimit } from "@/lib/rate-limit";
import { hasContractEvent } from "@/lib/stellar-events";

export const runtime = "nodejs";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    if (!(await withinRateLimit(request, user.id, "review_evidence", 30, 3600))) {
      return NextResponse.json({ error: "Too many requests. Please wait and try again." }, { status: 429 });
    }
    const { id } = await context.params;
    const body = await request.json();
    const submissionId = String(body.submissionId ?? "");
    const txHash = String(body.txHash ?? "").toLowerCase();
    const decision = body.decision === "approve" ? "approve" : body.decision === "reject" ? "reject" : "";
    const note = String(body.note ?? "").trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(submissionId) || !decision) {
      return NextResponse.json({ error: "Invalid review request." }, { status: 400 });
    }
    if (note.length > 500) return NextResponse.json({ error: "Your review note must be 500 characters or fewer." }, { status: 400 });

    const sql = getDb();
    const rows = await sql.query(
      "SELECT e.id::text, e.member_id::text, e.review_status, c.deadline, c.review_period_hours, c.review_period_secs, c.status, c.settlement_tx_hash, c.contract_id, c.network, submitter.user_id::text AS submitter_user_id, submitter_user.wallet_address AS submitter_wallet_address, reviewer.deposit_status AS reviewer_deposit_status, reviewer_user.wallet_address AS reviewer_wallet_address, (SELECT COUNT(*)::int FROM commitment_members x WHERE x.commitment_id = c.id AND x.deposit_status = 'confirmed') AS member_count FROM evidence_submissions e JOIN commitment_members submitter ON submitter.id = e.member_id JOIN users submitter_user ON submitter_user.id = submitter.user_id JOIN commitments c ON c.id = e.commitment_id JOIN commitment_members reviewer ON reviewer.commitment_id = c.id AND reviewer.user_id = $3::uuid JOIN users reviewer_user ON reviewer_user.id = reviewer.user_id WHERE e.id = $2::uuid AND c.id = $1::uuid LIMIT 1",
      [id, submissionId, user.id],
    );
    const item = rows[0];
    if (!item) return NextResponse.json({ error: "Submission not found or you are not part of this group." }, { status: 404 });
    if (item.settlement_tx_hash || !["open", "locked", "review"].includes(item.status)) {
      return NextResponse.json({ error: "This commitment is no longer accepting evidence reviews." }, { status: 409 });
    }
    if (item.submitter_user_id === user.id) return NextResponse.json({ error: "You cannot review your own submission." }, { status: 403 });
    if (item.reviewer_deposit_status !== "confirmed") {
      return NextResponse.json({ error: "Only deposited group members can review evidence." }, { status: 403 });
    }
    const opens = new Date(item.deadline).getTime();
    const closes = opens + Number(item.review_period_secs ?? Number(item.review_period_hours) * 3600) * 1000;
    if (Date.now() < opens || Date.now() > closes) {
      return NextResponse.json({ error: "The evidence review window is not open." }, { status: 409 });
    }
    if (item.review_status !== "pending") return NextResponse.json({ error: "This submission has already been reviewed." }, { status: 409 });
    if (!/^[0-9a-f]{64}$/.test(txHash) || !item.contract_id) {
      return NextResponse.json({ error: "A confirmed on-chain vote is required." }, { status: 400 });
    }

    const cfg = networkConfig(item.network); const server = new rpc.Server(cfg.rpcUrl);
    const transaction = await server.getTransaction(txHash);
    if (transaction.status !== "SUCCESS" || transaction.txHash.toLowerCase() !== txHash) {
      return NextResponse.json({ error: "The vote transaction is not confirmed on Stellar Testnet." }, { status: 409 });
    }
    if (!hasContractEvent(transaction, item.contract_id, "escrow_vote_cast", [
      String(item.submitter_wallet_address), String(item.reviewer_wallet_address),
    ])) {
      return NextResponse.json({ error: "This transaction does not contain your vote for this submission." }, { status: 400 });
    }
    const vote = await server.queryContract(item.contract_id, "vote_record", {
      participant: new Address(String(item.submitter_wallet_address)),
      reviewer: new Address(String(item.reviewer_wallet_address)),
    }, cfg.passphrase);
    const record = vote.result as unknown[];
    if (!Array.isArray(record) || record.length !== 2 || record[0] !== true || record[1] !== (decision === "approve")) {
      return NextResponse.json({ error: "The on-chain vote does not match your selected decision." }, { status: 409 });
    }

    const inserted = await sql.query(
      "INSERT INTO verification_reviews (submission_id, reviewer_id, decision, note, tx_hash) VALUES ($1::uuid, $2::uuid, $3, $4, $5) ON CONFLICT (submission_id, reviewer_id) DO UPDATE SET tx_hash = EXCLUDED.tx_hash WHERE verification_reviews.tx_hash = EXCLUDED.tx_hash AND verification_reviews.decision = EXCLUDED.decision RETURNING id",
      [submissionId, user.id, decision, note || null, txHash],
    );
    if (!inserted.length) {
      return NextResponse.json({ error: "You already voted on this submission with a different decision or transaction." }, { status: 409 });
    }

    const counts = await sql.query(
      "SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE decision = 'approve')::int AS approvals, COUNT(*) FILTER (WHERE decision = 'reject')::int AS rejections FROM verification_reviews WHERE submission_id = $1::uuid",
      [submissionId],
    );
    const total = Number(counts[0].total);
    const approvals = Number(counts[0].approvals);
    const rejections = Number(counts[0].rejections);
    const eligibleReviewers = Math.max(0, Number(item.member_count) - 1);
    const finalized = eligibleReviewers > 0 && total >= eligibleReviewers;
    if (finalized) {
      const result = approvals > rejections ? "approved" : "rejected";
      await sql.query("UPDATE evidence_submissions SET review_status = $1 WHERE id = $2::uuid", [result, submissionId]);
      await sql.query("UPDATE commitment_members SET completion_status = $1 WHERE id = $2::uuid", [result, item.member_id]);
    }
    await sql.query(
      "INSERT INTO commitment_events (commitment_id, actor_id, event_type, details) VALUES ($1::uuid, $2::uuid, 'evidence.reviewed', $3::jsonb)",
      [id, user.id, JSON.stringify({ submissionId, decision, totalReviews: total, eligibleReviewers, txHash })],
    );
    return NextResponse.json({
      ok: true, totalReviews: total, eligibleReviewers, finalized,
      result: finalized ? (approvals > rejections ? "approved" : "rejected") : "pending",
    });
  } catch (error) {
    console.error("evidence review failed", error);
    return NextResponse.json({ error: "Could not record your review. Retry to sync the on-chain vote." }, { status: 409 });
  }
}
