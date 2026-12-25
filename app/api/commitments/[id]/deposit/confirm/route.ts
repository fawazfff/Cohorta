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
    if (!(await withinRateLimit(request, user.id, "confirm_deposit", 10, 60))) {
      return NextResponse.json({ error: "Too many requests. Please wait and try again." }, { status: 429 });
    }
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });

    const body = await request.json();
    const txHash = String(body.txHash ?? "").toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(txHash)) return NextResponse.json({ error: "Invalid transaction hash." }, { status: 400 });

    const sql = getDb();
    const rows = await sql.query(
      "SELECT c.network, c.contract_id, m.id::text AS member_id, m.deposit_status, m.deposit_tx_hash FROM commitments c JOIN commitment_members m ON m.commitment_id = c.id WHERE c.id = $1::uuid AND m.user_id = $2::uuid LIMIT 1",
      [id, user.id],
    );
    const item = rows[0];
    if (!item) return NextResponse.json({ error: "Join this commitment before depositing." }, { status: 403 });
    if (!item.contract_id) return NextResponse.json({ error: "The organiser has not deployed escrow yet." }, { status: 409 });
    if (item.deposit_status === "confirmed") {
      if (String(item.deposit_tx_hash ?? "").toLowerCase() === txHash) {
        return NextResponse.json({ ok: true, alreadyConfirmed: true });
      }
      return NextResponse.json({ error: "A different deposit is already recorded for this member." }, { status: 409 });
    }

    const cfg = networkConfig(rows[0].network); const server = new rpc.Server(cfg.rpcUrl);
    const transaction = await server.getTransaction(txHash);
    if (transaction.status !== "SUCCESS" || transaction.txHash.toLowerCase() !== txHash) {
      return NextResponse.json({ error: "The deposit transaction is not confirmed on the group network." }, { status: 409 });
    }
    if (!hasContractEvent(transaction, item.contract_id, "escrow_deposited", [user.wallet_address])) {
      return NextResponse.json({ error: "This transaction does not contain a deposit event for your wallet from this escrow contract." }, { status: 400 });
    }

    const depositState = await server.queryContract(
      item.contract_id,
      "is_deposited",
      { participant: new Address(user.wallet_address) },
      cfg.passphrase,
    );
    if (depositState.result !== true) {
      return NextResponse.json({ error: "The escrow contract does not show a confirmed deposit for this wallet." }, { status: 400 });
    }

    const saved = await sql.query(
      "UPDATE commitment_members SET deposit_status = 'confirmed', deposit_tx_hash = $1 WHERE id = $2::uuid AND deposit_status = 'pending' RETURNING id",
      [txHash, item.member_id],
    );
    if (!saved.length) {
      const current = await sql.query(
        "SELECT deposit_status, deposit_tx_hash FROM commitment_members WHERE id = $1::uuid LIMIT 1",
        [item.member_id],
      );
      if (current[0]?.deposit_status === "confirmed" && String(current[0].deposit_tx_hash ?? "").toLowerCase() === txHash) {
        return NextResponse.json({ ok: true, alreadyConfirmed: true });
      }
      return NextResponse.json({ error: "The deposit record changed. Refresh and check your transaction receipt." }, { status: 409 });
    }

    await sql.query(
      "INSERT INTO commitment_events (commitment_id, actor_id, event_type, details, tx_hash) VALUES ($1::uuid, $2::uuid, 'deposit.confirmed', jsonb_build_object('network', $4::text), $3)",
      [id, user.id, txHash, cfg.dbValue],
    );
    return NextResponse.json({ ok: true, txHash });
  } catch (error) {
    console.error("deposit confirmation failed", error);
    return NextResponse.json({ error: "Could not confirm this deposit. Refresh and try again." }, { status: 503 });
  }
}
