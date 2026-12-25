import { createHash } from "node:crypto";
import {
  Account, BASE_FEE, Horizon, Keypair, Memo, Networks, Operation,
  Transaction, TransactionBuilder, StrKey,
} from "@stellar/stellar-sdk";

import { networkConfig, type CohortNetwork } from "./networks.ts";
const CHALLENGE_KEY = "cohorta-auth";
// Stellar manageData values are limited to 64 bytes.
const MAX_DATA_VALUE_BYTES = 64;
// Keep at least this many hex chars (48 bits) of the origin hash, so a
// signature collected on one origin cannot be replayed on another origin
// that happens to share a short hash prefix.
const MIN_ORIGIN_HASH_HEX = 12;

function challengeMemo(nonce: string): string {
  // Stellar text memos are limited to 28 bytes. Keep a collision-resistant
  // 26-hex-character nonce prefix plus a two-byte marker.
  return "C:" + nonce.slice(0, 26);
}

function normalizeOrigin(origin: string): string {
  // URL.origin lowercases the host and strips default ports and any path,
  // so "https://Example.com:443/" and "https://example.com" bind the same.
  const url = new URL(origin);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Wallet challenge origin must be an http(s) origin.");
  }
  return url.origin;
}

/**
 * The manageData value a wallet signs: "<nonce>.<origin hash>".
 *
 * Binding the hash of the origin the challenge was issued for means a
 * signed challenge phished/collected on another site (or a preview
 * deployment) cannot be replayed against this origin, and vice versa:
 * verification recomputes the value from the verifying request's origin.
 * The origin itself is not stored in the transaction, only its SHA-256.
 * With the 48-hex-char nonces the challenge route issues, the value is
 * exactly 64 bytes: nonce + "." + 15 hex chars (60 bits) of origin hash.
 */
export function walletChallengeDataValue(nonce: string, origin: string): string {
  if (!/^[A-Za-z0-9_-]+$/.test(nonce)) {
    throw new Error("Wallet challenge nonce must be URL-safe characters only.");
  }
  const hashHexLength = MAX_DATA_VALUE_BYTES - nonce.length - 1;
  if (hashHexLength < MIN_ORIGIN_HASH_HEX) {
    throw new Error("Wallet challenge nonce is too long to bind an origin.");
  }
  const originHash = createHash("sha256").update(normalizeOrigin(origin)).digest("hex");
  return `${nonce}.${originHash.slice(0, hashHexLength)}`;
}

export function isStellarPublicKey(address: string): boolean {
  return StrKey.isValidEd25519PublicKey(address);
}

/**
 * Build the (unsigned) challenge transaction for a known account sequence.
 * Split from makeWalletChallenge so the origin binding can be tested
 * without a Horizon round-trip.
 */
export function buildWalletChallengeTransaction(
  address: string,
  nonce: string,
  origin: string,
  sequence = "0",
  network: CohortNetwork = "testnet",
): string {
  const transaction = new TransactionBuilder(new Account(address, sequence), {
    fee: BASE_FEE,
    networkPassphrase: networkConfig(network).passphrase,
  })
    .addMemo(Memo.text(challengeMemo(nonce)))
    .addOperation(Operation.manageData({
      name: CHALLENGE_KEY,
      value: walletChallengeDataValue(nonce, origin),
    }))
    .setTimeout(300)
    .build();
  return transaction.toXDR();
}

export async function makeWalletChallenge(
  address: string,
  nonce: string,
  origin: string,
  network: CohortNetwork = "testnet",
): Promise<string> {
  let sequence = "0";
  try {
    const account = await new Horizon.Server(networkConfig(network).horizonUrl).loadAccount(address);
    sequence = account.sequenceNumber();
  } catch (error) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    if (status !== 404) throw error;
  }
  return buildWalletChallengeTransaction(address, nonce, origin, sequence, network);
}

function bytesToText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Uint8Array) return Buffer.from(value).toString("utf8");
  return "";
}

export function verifyWalletChallenge(
  address: string,
  nonce: string,
  signedXdr: string,
  origin: string,
): boolean {
  if (!isStellarPublicKey(address) || !signedXdr || signedXdr.length > 30_000) return false;
  let expectedValue: string;
  try {
    expectedValue = walletChallengeDataValue(nonce, origin);
  } catch {
    return false;
  }
  try {
    let transaction: Transaction | null = null;
    for (const passphrase of [Networks.TESTNET, Networks.PUBLIC]) {
      try {
        const candidate = TransactionBuilder.fromXDR(signedXdr, passphrase) as Transaction;
        const key0 = Keypair.fromPublicKey(address);
        if (candidate.signatures.length === 1 && key0.verify(candidate.hash(), candidate.signatures[0].signature.toBytes())) { transaction = candidate; break; }
      } catch { /* try next network */ }
    }
    if (!transaction) return false;
    if (!(transaction instanceof Transaction)) return false;
    if (transaction.source !== address || transaction.signatures.length !== 1) return false;
    if (transaction.timeBounds?.maxTime && Number(transaction.timeBounds.maxTime) < Date.now() / 1000) return false;
    if (transaction.memo.type !== "text" || bytesToText(transaction.memo.value) !== challengeMemo(nonce)) return false;
    if (transaction.operations.length !== 1) return false;
    const op = transaction.operations[0] as { type?: string; name?: string; value?: unknown };
    // Exact match against "<nonce>.<origin hash>" for THIS origin. This
    // intentionally rejects pre-origin-binding challenges (value was the
    // bare nonce): they expire after 5 minutes, so an affected user just
    // reconnects their wallet and gets a fresh challenge.
    if (op.type !== "manageData" || op.name !== CHALLENGE_KEY || bytesToText(op.value) !== expectedValue) return false;
    const key = Keypair.fromPublicKey(address);
    const decorated = transaction.signatures[0];
    if (Buffer.from(decorated.hint.toBytes()).toString("hex") !== Buffer.from(key.signatureHint()).toString("hex")) return false;
    return key.verify(transaction.hash(), decorated.signature.toBytes());
  } catch {
    return false;
  }
}
