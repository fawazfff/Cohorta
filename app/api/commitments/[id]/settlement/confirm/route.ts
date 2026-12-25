import { NextRequest, NextResponse } from "next/server";
import { notifyCommitmentMembers } from "@/lib/notifications";
import {Address, rpc} from "@stellar/stellar-sdk";
import { getDb } from "@/lib/db";
import { networkConfig } from "@/lib/networks";
import { getSessionUser } from "@/lib/session";
import { withinRateLimit } from "@/lib/rate-limit";
import { hasContractEvent } from "@/lib/stellar-events";

export const runtime = "nodejs";
const USDC_UNITS = BigInt(10_000_000);

function toUsdcUnits(value: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,7}))?$/.exec(value.trim());
  if (!match) throw new Error("The stored commitment deposit has an invalid USDC amount.");
  return BigInt(match[1]) * USDC_UNITS + BigInt((match[2] ?? "").padEnd(7, "0"));
}

function fromUsdcUnits(value: bigint): string {
  const whole = value / USDC_UNITS;
  const fraction = (value % USDC_UNITS).toString().padStart(7, "0");
  return whole.toString() + "." + fraction;
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    if (!(await withinRateLimit(request, user.id, "confirm_settlement", 5, 60))) {
      return NextResponse.json({ error: "Too many requests. Please wait and try again." }, { status: 429 });
    }
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });

    const body = await request.json();
    const txHash = String(body.txHash ?? "").toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(txHash)) return NextResponse.json({ error: "Invalid settlement transaction hash." }, { status: 400 });

    const sql = getDb();
    const rows = await sql.query(
      "SELECT c.id::text, c.creator_id::text, creator.wallet_address AS creator_wallet_address, c.contract_id, c.network, c.deposit_amount::text, c.min_participants, c.settlement_tx_hash FROM commitments c JOIN users creator ON creator.id = c.creator_id WHERE c.id = $1::uuid LIMIT 1",
      [id],
    );
    const commitment = rows[0];
    if (!commitment) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    if (!commitment.contract_id) return NextResponse.json({ error: "Escrow has not been deployed." }, { status: 409 });
    if (commitment.settlement_tx_hash) {
      if (String(commitment.settlement_tx_hash).toLowerCase() === txHash) return NextResponse.json({ ok: true, alreadyConfirmed: true });
      return NextResponse.json({ error: "This commitment has already been settled." }, { status: 409 });
    }

    // Authorise before making RPC calls or synchronising any participant rows.
    const isCreator = commitment.creator_id === user.id;
    if (!isCreator) {
      const actorRows = await sql.query(
        "SELECT id FROM commitment_members WHERE commitment_id = $1::uuid AND user_id = $2::uuid AND deposit_status = 'confirmed' LIMIT 1",
        [id, user.id],
      );
      if (!actorRows.length) {
        return NextResponse.json({ error: "Only the organiser or a deposited group member can confirm this transaction." }, { status: 403 });
      }
    }

    const cfg = networkConfig(commitment.network); const server = new rpc.Server(cfg.rpcUrl);
    const transaction = await server.getTransaction(txHash);
    if (transaction.status !== "SUCCESS" || transaction.txHash.toLowerCase() !== txHash) {
      return NextResponse.json({ error: "The settlement transaction is not confirmed on the group network." }, { status: 409 });
    }
    const summary = await server.queryContract(commitment.contract_id, "summary", {}, cfg.passphrase);
    const values = summary.result as unknown[];
    if (!Array.isArray(values) || values.length !== 4 || values[2] !== true) {
      return NextResponse.json({ error: "The escrow contract has not recorded a completed settlement." }, { status: 400 });
    }

    const settlementState = await server.queryContract(commitment.contract_id, "settlement_summary", {}, cfg.passphrase);
    const state = settlementState.result as [boolean, unknown[]];
    if (!Array.isArray(state) || state.length !== 2 || !Array.isArray(state[1])) {
      return NextResponse.json({ error: "Could not read the escrow settlement outcome." }, { status: 400 });
    }

    const refunded = state[0] === true;
    const cancelled = refunded && hasContractEvent(transaction, commitment.contract_id, "escrow_cancelled", [commitment.creator_wallet_address]);
    const emergencyRefunded = refunded && hasContractEvent(transaction, commitment.contract_id, "escrow_emergency_refunded");
    const expectedEvent = refunded
      ? cancelled ? "escrow_cancelled" : emergencyRefunded ? "escrow_emergency_refunded" : "escrow_refunded"
      : "escrow_settled";
    const expectedTopics = emergencyRefunded ? [] : [commitment.creator_wallet_address];
    if (!hasContractEvent(transaction, commitment.contract_id, expectedEvent, expectedTopics)) {
      return NextResponse.json({ error: "This transaction does not contain the expected settlement event from this escrow and organiser." }, { status: 400 });
    }

    const allMembers = await sql.query(
      "SELECT m.id::text, m.user_id::text, u.wallet_address, m.deposit_status FROM commitment_members m JOIN users u ON u.id = m.user_id WHERE m.commitment_id = $1::uuid ORDER BY m.joined_at ASC",
      [id],
    );
    await Promise.all(allMembers.map(async (member) => {
      if (member.deposit_status !== "pending" || !member.wallet_address) return;
      const depositState = await server.queryContract(
        commitment.contract_id,
        "is_deposited",
        { participant: new Address(member.wallet_address) },
        cfg.passphrase,
      );
      if (depositState.result === true) {
        await sql.query(
          "UPDATE commitment_members SET deposit_status = 'confirmed' WHERE id = $1::uuid AND deposit_status = 'pending'",
          [member.id],
        );
      }
    }));
    const members = await sql.query(
      "SELECT m.id::text, m.user_id::text, u.wallet_address, m.deposit_status, m.completion_status FROM commitment_members m JOIN users u ON u.id = m.user_id WHERE m.commitment_id = $1::uuid AND m.deposit_status = 'confirmed' ORDER BY m.joined_at ASC",
      [id],
    );
    if (members.length !== Number(values[0])) {
      return NextResponse.json({ error: "The database participant count does not match the escrow contract." }, { status: 409 });
    }

    const unresolvedRows = await sql.query(
      "SELECT COUNT(*)::int AS count FROM evidence_submissions WHERE commitment_id = $1::uuid AND review_status IN ('pending', 'appealed')",
      [id],
    );
    const unresolvedEvidence = Number(unresolvedRows[0]?.count ?? 0);
    const onChainWinners = state[1].map(address => String(address));
    const membersByWallet = new Map(members.map(member => [String(member.wallet_address), member]));
    const winners = onChainWinners.map(address => membersByWallet.get(address)).filter(Boolean) as typeof members;
    let onChainRefunded: string[] = [];
    try {
      const refundedState = await server.queryContract(commitment.contract_id, "refunded_participants", {}, cfg.passphrase);
      if (Array.isArray(refundedState.result)) onChainRefunded = refundedState.result.map(address => String(address));
    } catch {
      onChainRefunded = refunded ? members.map(member => String(member.wallet_address)) : [];
    }
    const refundedMembers = onChainRefunded.map(address => membersByWallet.get(address)).filter(Boolean) as typeof members;
    if (winners.length !== onChainWinners.length || refundedMembers.length !== onChainRefunded.length) {
      return NextResponse.json({ error: "The escrow returned a wallet that is not part of this commitment." }, { status: 409 });
    }
    if (refunded && onChainWinners.length !== 0) {
      return NextResponse.json({ error: "The contract refund result is inconsistent." }, { status: 409 });
    }
    if (!refunded && (members.length < Number(commitment.min_participants) || winners.length === 0)) {
      return NextResponse.json({ error: "The escrow reports a successful settlement without eligible recipients." }, { status: 409 });
    }

    const depositUnits = toUsdcUnits(String(commitment.deposit_amount));
    const forfeitedUnits = refunded
      ? BigInt(0)
      : BigInt(members.length - winners.length - refundedMembers.length) * depositUnits;
    const winnerCount = BigInt(winners.length);
    const shareUnits = winnerCount > BigInt(0) ? forfeitedUnits / winnerCount : BigInt(0);
    const remainderUnits = winnerCount > BigInt(0) ? forfeitedUnits % winnerCount : BigInt(0);

    const payoutRows: Array<{ user_id: string; amount: string; payout_type: string }> = [];
    if (refunded) {
      for (const member of members) {
        payoutRows.push({ user_id: member.user_id, amount: fromUsdcUnits(depositUnits), payout_type: "refund" });
      }
    } else {
      for (const member of refundedMembers) {
        payoutRows.push({ user_id: member.user_id, amount: fromUsdcUnits(depositUnits), payout_type: "refund" });
      }
      for (let index = 0; index < winners.length; index++) {
        const member = winners[index];
        const rewardUnits = shareUnits + (index === 0 ? remainderUnits : BigInt(0));
        payoutRows.push({ user_id: member.user_id, amount: fromUsdcUnits(depositUnits), payout_type: "deposit_return" });
        if (rewardUnits > BigInt(0)) {
          payoutRows.push({ user_id: member.user_id, amount: fromUsdcUnits(rewardUnits), payout_type: "reward_share" });
        }
      }
    }

    const committed = await sql.query(
      "WITH updated_commitment AS (UPDATE commitments SET status = $2, settlement_tx_hash = $3, updated_at = now() WHERE id = $1::uuid AND settlement_tx_hash IS NULL RETURNING id), inserted_payouts AS (INSERT INTO payout_records (commitment_id, user_id, amount, payout_type, status) SELECT $1::uuid, p.user_id, p.amount, p.payout_type, 'confirmed' FROM jsonb_to_recordset($4::jsonb) AS p(user_id uuid, amount numeric, payout_type text) WHERE EXISTS (SELECT 1 FROM updated_commitment) RETURNING id), updated_members AS (UPDATE commitment_members m SET deposit_status = CASE WHEN $5::boolean OR EXISTS (SELECT 1 FROM jsonb_array_elements_text($10::jsonb) AS refunded_user(user_id) WHERE refunded_user.user_id = m.user_id::text) THEN 'refunded' WHEN EXISTS (SELECT 1 FROM jsonb_array_elements_text($6::jsonb) AS winner(user_id) WHERE winner.user_id = m.user_id::text) THEN 'confirmed' ELSE 'forfeited' END WHERE m.commitment_id = $1::uuid AND m.deposit_status = 'confirmed' AND EXISTS (SELECT 1 FROM updated_commitment) RETURNING id), inserted_event AS (INSERT INTO commitment_events (commitment_id, actor_id, event_type, details, tx_hash) SELECT $1::uuid, $7::uuid, $8, $9::jsonb, $3 WHERE EXISTS (SELECT 1 FROM updated_commitment) RETURNING id) SELECT COUNT(*)::int AS updated FROM updated_commitment",
      [
        id,
        cancelled ? "cancelled" : refunded ? "refunded" : "completed",
        txHash,
        JSON.stringify(payoutRows),
        refunded,
        JSON.stringify(winners.map(member => member.user_id)),
        user.id,
        cancelled ? "commitment.cancelled" : emergencyRefunded ? "settlement.emergency_refunded" : refunded ? "settlement.refunded" : "settlement.completed",
        JSON.stringify({ participantCount: members.length, winnerCount: winners.length, refundedCount: refundedMembers.length, unresolvedEvidence }),
        JSON.stringify(refundedMembers.map(member => member.user_id)),
      ],
    );
    if (!committed[0]?.updated) {
      return NextResponse.json({ error: "This commitment was settled in another request. Refresh the page." }, { status: 409 });
    }
    await notifyCommitmentMembers(sql, id, null, {
      kind: "settlement_ready",
      title: "Settlement complete",
      body: "Your Cohorta group has settled on Stellar Testnet. Open the group to see payouts and the transaction.",
    });
    return NextResponse.json({ ok: true, refunded, emergencyRefunded, participantCount: members.length, winnerCount: winners.length, refundedCount: refundedMembers.length, txHash });
  } catch (error) {
    console.error("settlement confirmation failed", error);
    return NextResponse.json({ error: "Could not confirm this settlement. Refresh and try again." }, { status: 503 });
  }
}
