import test from "node:test";
import assert from "node:assert/strict";
import {
  Account, BASE_FEE, Keypair, Memo, Networks, Operation, TransactionBuilder,
} from "@stellar/stellar-sdk";
import {
  buildWalletChallengeTransaction,
  verifyWalletChallenge,
  walletChallengeDataValue,
} from "../lib/stellar-auth.ts";

// 48 hex chars, exactly what the challenge route issues (randomBytes(24)).
const NONCE = "0123456789abcdef0123456789abcdef0123456789abcdef";
const ORIGIN = "https://cohorta-brown.vercel.app";

function sign(xdr: string, keypair: Keypair): string {
  const transaction = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
  transaction.sign(keypair);
  return transaction.toXDR();
}

test("manageData value binds nonce and origin hash within the 64-byte limit", () => {
  const value = walletChallengeDataValue(NONCE, ORIGIN);
  assert.ok(value.startsWith(`${NONCE}.`));
  assert.equal(Buffer.byteLength(value), 64);
  // The origin itself is not leaked into the signed transaction.
  assert.ok(!value.includes("cohorta"));
  assert.notEqual(value, walletChallengeDataValue(NONCE, "https://evil.example"));
  // Equivalent spellings of the same origin bind identically.
  assert.equal(value, walletChallengeDataValue(NONCE, "https://COHORTA-BROWN.vercel.app:443/"));
  assert.throws(() => walletChallengeDataValue(NONCE, "not a url"));
  assert.throws(() => walletChallengeDataValue(NONCE, "ftp://example.com"));
  assert.throws(() => walletChallengeDataValue("x".repeat(60), ORIGIN));
  assert.throws(() => walletChallengeDataValue("bad nonce!", ORIGIN));
});

test("verifies a challenge signed for this origin", () => {
  const keypair = Keypair.random();
  const signed = sign(
    buildWalletChallengeTransaction(keypair.publicKey(), NONCE, ORIGIN),
    keypair,
  );
  assert.equal(verifyWalletChallenge(keypair.publicKey(), NONCE, signed, ORIGIN), true);
  // Trailing-slash / case variants of the same origin still verify.
  assert.equal(
    verifyWalletChallenge(keypair.publicKey(), NONCE, signed, "https://Cohorta-Brown.vercel.app/"),
    true,
  );
});

test("rejects a challenge signed for a different origin", () => {
  const keypair = Keypair.random();
  const signed = sign(
    buildWalletChallengeTransaction(keypair.publicKey(), NONCE, "https://evil.example"),
    keypair,
  );
  assert.equal(verifyWalletChallenge(keypair.publicKey(), NONCE, signed, ORIGIN), false);

  const signedHere = sign(
    buildWalletChallengeTransaction(keypair.publicKey(), NONCE, ORIGIN),
    keypair,
  );
  // Preview deployment, different scheme and different port are all
  // different origins and must not accept this signature.
  for (const other of [
    "https://cohorta-git-main-fawaz-ibrahims-projects.vercel.app",
    "http://cohorta-brown.vercel.app",
    "https://cohorta-brown.vercel.app:8443",
    "not a url",
  ]) {
    assert.equal(verifyWalletChallenge(keypair.publicKey(), NONCE, signedHere, other), false, other);
  }
});

test("rejects pre-origin-binding challenges (bare nonce value)", () => {
  // Challenges issued before origin binding carried the bare nonce as the
  // manageData value. They expire after 5 minutes, so rejecting them only
  // forces a reconnect; accepting them would keep the replay hole open.
  const keypair = Keypair.random();
  const legacy = new TransactionBuilder(new Account(keypair.publicKey(), "0"), {
    fee: BASE_FEE,
    networkPassphrase: Networks.TESTNET,
  })
    .addMemo(Memo.text("C:" + NONCE.slice(0, 26)))
    .addOperation(Operation.manageData({ name: "cohorta-auth", value: NONCE }))
    .setTimeout(300)
    .build();
  assert.equal(
    verifyWalletChallenge(keypair.publicKey(), NONCE, sign(legacy.toXDR(), keypair), ORIGIN),
    false,
  );
});

test("rejects wrong nonce, wrong signer and unsigned challenges", () => {
  const keypair = Keypair.random();
  const other = Keypair.random();
  const xdr = buildWalletChallengeTransaction(keypair.publicKey(), NONCE, ORIGIN);
  const signed = sign(xdr, keypair);

  assert.equal(verifyWalletChallenge(keypair.publicKey(), "f".repeat(48), signed, ORIGIN), false);
  assert.equal(verifyWalletChallenge(other.publicKey(), NONCE, signed, ORIGIN), false);
  assert.equal(verifyWalletChallenge(keypair.publicKey(), NONCE, sign(xdr, other), ORIGIN), false);
  assert.equal(verifyWalletChallenge(keypair.publicKey(), NONCE, xdr, ORIGIN), false);
  assert.equal(verifyWalletChallenge(keypair.publicKey(), NONCE, "not-xdr", ORIGIN), false);
});
