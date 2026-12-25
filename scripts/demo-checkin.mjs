#!/usr/bin/env node
// Daily check-ins for the seeded public demo cohort (Stellar Testnet only).
//
// Secrets are read from the environment or a local file, never committed:
//   COHORTA_DEMO_SECRETS_FILE=/path/to/state.json  (mode 600)
//     JSON: { "commitmentId": "...", "secrets": ["S...", "S...", "S..."] }
//   or COHORTA_DEMO_SECRETS="S...,S...,S..." and COHORTA_DEMO_COMMITMENT_ID=...
// Optional: COHORTA_BASE_URL (default https://cohorta-brown.vercel.app)
//           COHORTA_DEMO_PROOF_URL (default latest Cohorta PR list)
//
// Schedule daily, e.g. cron:  15 8 * * *  cd repo && node scripts/demo-checkin.mjs
// or a Muse scheduled task that runs this script once a day.
// Idempotent: the API upserts one check-in per member per day.
import { readFileSync } from "node:fs";
import { Keypair, Networks, TransactionBuilder } from "@stellar/stellar-sdk";

const base = process.env.COHORTA_BASE_URL || "https://cohorta-brown.vercel.app";
let commitmentId = process.env.COHORTA_DEMO_COMMITMENT_ID || "94a0669a-c5eb-461f-8aab-f4cdd953c3b2";
let secrets = (process.env.COHORTA_DEMO_SECRETS || "").split(",").map(s => s.trim()).filter(Boolean);
if (process.env.COHORTA_DEMO_SECRETS_FILE) {
  const state = JSON.parse(readFileSync(process.env.COHORTA_DEMO_SECRETS_FILE, "utf8"));
  commitmentId = state.commitmentId || commitmentId;
  secrets = state.secrets || state.wallets?.map(w => w.secret).filter(Boolean) || secrets;
}
if (!secrets.length) {
  console.error("No demo wallet secrets configured. Set COHORTA_DEMO_SECRETS_FILE (mode 600) or COHORTA_DEMO_SECRETS. Nothing sent.");
  process.exit(2);
}
let proofUrl = process.env.COHORTA_DEMO_PROOF_URL || "";
if (!proofUrl) {
  // Use the latest Cohorta commit so GitHub verification stays fresh (<=36h);
  // fall back to the PR list (peer-reviewed) when no fresh commit exists.
  proofUrl = "https://github.com/fawazfff/Cohorta/pulls";
  try {
    const r = await fetch("https://api.github.com/repos/fawazfff/Cohorta/commits/main", { headers: { Accept: "application/vnd.github+json", "User-Agent": "cohorta-demo-checkin" } });
    if (r.ok) { const d = await r.json(); const at = d.commit?.committer?.date; if (d.sha && at && Date.now() - new Date(at).getTime() <= 36 * 3600 * 1000) proofUrl = `https://github.com/fawazfff/Cohorta/commit/${d.sha}`; }
  } catch {}
}

async function json(path, options = {}, cookie = "") {
  const res = await fetch(base + path, { ...options, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}), ...(options.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path} ${res.status}: ${data.error || "failed"}`);
  return { data, cookie: res.headers.get("set-cookie")?.split(";")[0] || cookie };
}

for (const secret of secrets) {
  const keypair = Keypair.fromSecret(secret);
  const address = keypair.publicKey();
  const { data: challenge } = await json("/api/auth/challenge", { method: "POST", body: JSON.stringify({ address }) });
  const tx = TransactionBuilder.fromXDR(challenge.xdr, Networks.TESTNET);
  tx.sign(keypair);
  const { cookie } = await json("/api/auth/verify", { method: "POST", body: JSON.stringify({ challengeId: challenge.challengeId, address, signedXdr: tx.toXDR() }) });
  const { data: detail } = await json(`/api/commitments/${commitmentId}`, {}, cookie);
  if (!detail.todayProofCode) throw new Error(`${address.slice(0, 6)}… is not a deposited member of the demo cohort`);
  const { data: result } = await json(`/api/commitments/${commitmentId}/checkins`, {
    method: "POST",
    body: JSON.stringify({ evidenceUrl: proofUrl, note: `Seeded demo cohort daily check-in. Proof code ${detail.todayProofCode}` }),
  }, cookie);
  console.log(`${address.slice(0, 6)}… check-in ${result.date} count=${result.checkinCount}/${result.requiredCheckins} ${result.verificationStatus}`);
}
console.log("Demo check-ins done.");
