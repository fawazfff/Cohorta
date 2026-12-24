# Cohorta mainnet readiness

Cohorta is Testnet-only. Do not deploy this code with real funds until every
item below is complete.

## Required before real money

- [ ] External Soroban contract audit and remediation of all critical/high findings.
- [ ] Legal review for wagering/gambling, money transmission, consumer protection,
      age limits, KYC/AML, sanctions, tax reporting and the jurisdictions served.
- [ ] Published terms, privacy policy, fee disclosure, refund policy and support process.
- [ ] Strict per-group and per-user stake limits for a restricted pilot.
- [ ] Incident response plan, contract pause/upgrade policy and public status page.
- [ ] Independent Testnet smoke test with public transaction links for deposit,
      daily check-in, evidence, voting, appeal, partial refund and settlement.

## Product work still planned

- Factory contract or one multi-group escrow to remove per-group deployment and
  organiser wallet-registration bottlenecks.
- Self-registration with an invite proof that cannot be used to fill slots with Sybil wallets.
- Email/push reminders for check-ins, review windows and settlement. The app currently
  provides dashboard attention banners and a downloadable calendar reminder.
- Objective integrations for the first niche, such as GitHub activity for
  build-in-public groups, instead of relying only on proof links.
- Chain-event indexer/reconciler as the source of truth, reducing duplicated
  Neon state and confirmation-route complexity.
- Reputation/completion history for public groups.
- Transparent platform-fee model. The hackathon version charges no fee.
