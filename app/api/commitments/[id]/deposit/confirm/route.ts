import { NextRequest, NextResponse } from "next/server";
import { Address, Networks, rpc } from "@stellar/stellar-sdk";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

export const runtime = "nodejs";
const RPC_URL = process.env.STELLAR_RPC_URL || "https://soroban-testnet.stellar.org";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    const body = await request.json();
    const txHash = String(body.txHash ?? "").toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(txHash)) return NextResponse.json({ error: "Invalid transaction hash." }, { status: 400 });

    const sql = getDb();
    const rows = await sql.query(
      "SELECT c.contract_id, m.id::text AS member_id, m.deposit_status FROM commitments c JOIN commitment_members m ON m.commitment_id = c.id WHERE c.id = $1::uuid AND m.user_id = $2::uuid LIMIT 1",
      [id, user.id],
    );
    const item = rows[0];
    if (!item) return NextResponse.json({ error: "Join this commitment before depositing." }, { status: 403 });
    if (!item.contract_id) return NextResponse.json({ error: "The organiser has not deployed escrow yet." }, { status: 409 });
    if (item.deposit_status === "confirmed") return NextResponse.json({ ok: true, alreadyConfirmed: true });

    const server = new rpc.Server(RPC_URL);
    const transaction = await server.getTransaction(txHash);
    if (transaction.status !== "SUCCESS") return NextResponse.json({ error: "The deposit transaction is not confirmed on Testnet." }, { status: 409 });
    const depositState = await server.queryContract(
      item.contract_id,
      "is_deposited",
      { participant: new Address(user.wallet_address) },
      Networks.TESTNET,
    );
    if (depositState.result !== true) return NextResponse.json({ error: "The escrow contract does not show a confirmed deposit for this wallet." }, { status: 400 });

    await sql.query(
      "UPDATE commitment_members SET deposit_status = 'confirmed', deposit_tx_hash = $1 WHERE id = $2::uuid AND deposit_status = 'pending'",
      [txHash, item.member_id],
    );
    await sql.query(
      "INSERT INTO commitment_events (commitment_id, actor_id, event_type, details, tx_hash) VALUES ($1::uuid, $2::uuid, 'deposit.confirmed', '{\"network\":\"stellar-testnet\"}'::jsonb, $3)",
      [id, user.id, txHash],
    );
    return NextResponse.json({ ok: true, txHash });
  } catch (error) {
    console.error("deposit confirmation failed", error);
    return NextResponse.json({ error: "Could not confirm this deposit. Refresh and try again." }, { status: 503 });
  }
}
