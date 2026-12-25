# Cohorta mainnet readiness

Cohorta has an entry gate: users choose Stellar Testnet or Mainnet before
entering, the choice persists, and the whole app (Explore lists, wallet
signing, Horizon/RPC, USDC asset, explorer links, server verification) is
scoped to that network. Testnet and Mainnet groups never mix; the seeded
demo cohort stays on Testnet.

Mainnet group creation is gated OFF by default
(`COHORTA_MAINNET_ENABLED` + `NEXT_PUBLIC_COHORTA_MAINNET_ENABLED`) because
the escrow contract is not externally audited. Selecting Mainnet shows a
real-money warning and an honest not-open-yet message. Do not flip the
flags with real funds until every item below is complete.

## Who pays on Mainnet

- The organiser deploys their own group escrow from their own wallet and
  pays the deploy/upload fee in real XLM (Soroban resource fees; typically
  a small fraction of an XLM to a few XLM depending on network pricing,
  plus account reserve for the contract). Cohorta/Fawaz pays nothing per
  group and holds no user funds.
- Each member needs real USDC for the deposit, a USDC trustline (0.5 XLM
  reserve), and a little XLM for deposit/vote/settle transaction fees.
- A shared factory contract would change this: whoever deploys the
  factory pays that one-time mainnet deploy fee in real XLM.

## Required before real money

- [ ] External Soroban contract audit and remediation of all critical/high findings.
- [ ] Legal review for wagering/gambling, money transmission, consumer protection,
      age limits, KYC/AML, sanctions, tax reporting and the jurisdictions served.
- [ ] Published terms, privacy policy, fee disclosure, refund policy and support process.
- [ ] Strict per-group and per-user stake limits for a restricted pilot.
- [ ] Incident response plan, contract pause/upgrade policy and public status page.
- [x] Scripted Testnet smoke test with public transaction links for deposit,
      evidence submission, voting, zero-vote partial refund and settlement
      (`docs/SMOKE-TEST-RESULTS.md`, self-issued test asset). Still open:
      repeat with Circle testnet USDC through the live UI, including appeal.

## Product work still planned

- Factory contract or one multi-group escrow to remove per-group deployment and
  organiser wallet-registration bottlenecks. Design: `docs/FACTORY-DESIGN.md`
  (not implemented; live app unchanged).
- Self-registration with an invite proof that cannot be used to fill slots with Sybil wallets
  (designed in `docs/FACTORY-DESIGN.md`).
- Push reminders. In-app notifications and optional Resend email are done;
  web-push is still future.
- Objective integrations beyond GitHub commit/PR verification (done for
  build-in-public check-ins), e.g. fitness/study sources.
- Chain-event indexer/reconciler as the source of truth, reducing duplicated
  Neon state and confirmation-route complexity.
- Reputation/completion history for public groups.
- Transparent platform-fee model. The hackathon version charges no fee.
