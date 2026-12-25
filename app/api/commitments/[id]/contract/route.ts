import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {Address, rpc} from "@stellar/stellar-sdk";
import { getDb } from "@/lib/db";
import { networkConfig } from "@/lib/networks";
import { getSessionUser } from "@/lib/session";
import { withinRateLimit } from "@/lib/rate-limit";
import { COHORTA_ESCROW_WASM_HASH } from "@/lib/escrow-wasm-hash";

export const runtime = "nodejs";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    if (!(await withinRateLimit(request, user.id, "deploy_escrow", 5, 3600))) {
      return NextResponse.json({ error: "Too many requests. Please wait and try again." }, { status: 429 });
    }
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });

    const body = await request.json();
    const contractId = String(body.contractId ?? "");
    const txHash = String(body.txHash ?? "").toLowerCase();
    if (!/^C[A-Z2-7]{55}$/.test(contractId) || !/^[0-9a-f]{64}$/.test(txHash)) {
      return NextResponse.json({ error: "Invalid contract deployment details." }, { status: 400 });
    }
    const expectedWasmHash: string = COHORTA_ESCROW_WASM_HASH;
    if (!expectedWasmHash || expectedWasmHash === "pending-ci-build") {
      return NextResponse.json({ error: "The verified escrow build is not ready yet." }, { status: 503 });
    }

    const sql = getDb();
    const rows = await sql.query(
      "SELECT creator_id::text, network, deadline, deposit_amount::text, token_contract, min_participants, max_participants, review_period_secs, contract_id FROM commitments WHERE id = $1::uuid LIMIT 1",
      [id],
    );
    const commitment = rows[0];
    if (!commitment) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    if (commitment.creator_id !== user.id) return NextResponse.json({ error: "Only the organiser can attach this escrow contract." }, { status: 403 });
    if (commitment.contract_id) {
      if (commitment.contract_id === contractId) return NextResponse.json({ ok: true, contractId, alreadyRegistered: true });
      return NextResponse.json({ error: "An escrow contract is already attached to this commitment." }, { status: 409 });
    }

    const duplicate = await sql.query("SELECT id::text FROM commitments WHERE contract_id = $1 AND id <> $2::uuid LIMIT 1", [contractId, id]);
    if (duplicate.length) return NextResponse.json({ error: "This escrow contract is already attached to another commitment." }, { status: 409 });
    const cfg = networkConfig(commitment.network); const server = new rpc.Server(cfg.rpcUrl);
    const transaction = await server.getTransaction(txHash);
    if (transaction.status !== "SUCCESS" || transaction.txHash.toLowerCase() !== txHash) {
      return NextResponse.json({ error: "The deployment transaction is not confirmed on the group network." }, { status: 409 });
    }
    let deployedContractId = "";
    try {
      if (transaction.returnValue) deployedContractId = Address.fromScVal(transaction.returnValue).toString();
    } catch {
      deployedContractId = "";
    }
    if (deployedContractId !== contractId) {
      return NextResponse.json({ error: "The submitted transaction did not deploy this contract address." }, { status: 400 });
    }

    const wasm = await server.getContractWasmByContractId(contractId);
    const actualHash = createHash("sha256").update(wasm).digest("hex");
    if (actualHash !== expectedWasmHash) {
      return NextResponse.json({ error: "This contract does not match the verified Cohorta escrow build." }, { status: 400 });
    }

    const configResponse = await server.queryContract(contractId, "config_summary", {}, cfg.passphrase);
    const config = configResponse.result as unknown[];
    const expectedDeposit = BigInt(Math.round(Number(commitment.deposit_amount) * 10_000_000));
    const expectedDeadline = BigInt(Math.floor(new Date(commitment.deadline).getTime() / 1000));
    if (
      !Array.isArray(config) || config.length !== 8 ||
      String(config[0]) !== user.wallet_address ||
      String(config[1]) !== commitment.token_contract ||
      BigInt(config[2] as bigint) !== expectedDeposit ||
      BigInt(config[3] as bigint) !== expectedDeadline ||
      BigInt(config[4] as bigint) !== BigInt(commitment.review_period_secs ?? 86400) ||
      Number(config[5]) !== Number(commitment.min_participants) ||
      Number(config[6]) !== Number(commitment.max_participants) ||
      config[7] !== false
    ) {
      return NextResponse.json({ error: "The deployed contract settings do not match this commitment." }, { status: 400 });
    }

    const saved = await sql.query(
      "UPDATE commitments SET contract_id = $1, contract_deploy_tx_hash = $2, updated_at = now() WHERE id = $3::uuid AND creator_id = $4::uuid AND contract_id IS NULL RETURNING id",
      [contractId, txHash, id, user.id],
    );
    if (!saved.length) return NextResponse.json({ error: "This commitment was updated elsewhere. Refresh and try again." }, { status: 409 });
    await sql.query(
      "INSERT INTO commitment_events (commitment_id, actor_id, event_type, details, tx_hash) VALUES ($1::uuid, $2::uuid, 'escrow.deployed', $3::jsonb, $4)",
      [id, user.id, JSON.stringify({ contractId }), txHash],
    );
    return NextResponse.json({ ok: true, contractId, txHash });
  } catch (error) {
    console.error("escrow registration failed", error);
    return NextResponse.json({ error: "Could not verify the escrow deployment. Check the transaction and try again." }, { status: 503 });
  }
}
