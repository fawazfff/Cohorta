import {
  Account, BASE_FEE, Horizon, Keypair, Memo, Networks, Operation,
  Transaction, TransactionBuilder, StrKey,
} from "@stellar/stellar-sdk";

const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");
const CHALLENGE_KEY = "cohorta-auth";

function challengeMemo(nonce: string): string {
  // Stellar text memos are limited to 28 bytes. Keep a collision-resistant
  // 26-hex-character nonce prefix plus a two-byte marker.
  return "C:" + nonce.slice(0, 26);
}

export function isStellarPublicKey(address: string): boolean {
  return StrKey.isValidEd25519PublicKey(address);
}

export async function makeWalletChallenge(address: string, nonce: string): Promise<string> {
  let sequence = "0";
  try {
    const account = await horizon.loadAccount(address);
    sequence = account.sequenceNumber();
  } catch (error) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    if (status !== 404) throw error;
  }
  const transaction = new TransactionBuilder(new Account(address, sequence), {
    fee: BASE_FEE,
    networkPassphrase: Networks.TESTNET,
  })
    .addMemo(Memo.text(challengeMemo(nonce)))
    .addOperation(Operation.manageData({ name: CHALLENGE_KEY, value: nonce }))
    .setTimeout(300)
    .build();
  return transaction.toXDR();
}

function bytesToText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Uint8Array) return Buffer.from(value).toString("utf8");
  return "";
}

export function verifyWalletChallenge(address: string, nonce: string, signedXdr: string): boolean {
  if (!isStellarPublicKey(address) || !signedXdr || signedXdr.length > 30_000) return false;
  try {
    const transaction = TransactionBuilder.fromXDR(signedXdr, Networks.TESTNET) as Transaction;
    if (!(transaction instanceof Transaction)) return false;
    if (transaction.source !== address || transaction.signatures.length !== 1) return false;
    if (transaction.timeBounds?.maxTime && Number(transaction.timeBounds.maxTime) < Date.now() / 1000) return false;
    if (transaction.memo.type !== "text" || bytesToText(transaction.memo.value) !== challengeMemo(nonce)) return false;
    if (transaction.operations.length !== 1) return false;
    const op = transaction.operations[0] as { type?: string; name?: string; value?: unknown };
    if (op.type !== "manageData" || op.name !== CHALLENGE_KEY || bytesToText(op.value) !== nonce) return false;
    const key = Keypair.fromPublicKey(address);
    const decorated = transaction.signatures[0];
    if (Buffer.from(decorated.hint.toBytes()).toString("hex") !== Buffer.from(key.signatureHint()).toString("hex")) return false;
    return key.verify(transaction.hash(), decorated.signature.toBytes());
  } catch {
    return false;
  }
}
