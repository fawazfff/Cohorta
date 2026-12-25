# Cohorta

**Commit together. Show up. Earn together.**

Group accountability escrow on Stellar. Choose Testnet or Mainnet at entry; the working demo runs on Testnet with test USDC, and Mainnet group creation is gated until the contract is externally audited, so no real funds are taken yet. A small group agrees on a goal, everyone deposits the same USDC into a Soroban escrow, members check in daily with proof, peers vote on completion, and the contract returns deposits to people who showed up and splits forfeits among them. The organiser cannot pick the winners.

[![Live app](https://img.shields.io/badge/live-cohorta--brown.vercel.app-black)](https://cohorta-brown.vercel.app)
[![CI](https://github.com/fawazfff/Cohorta/actions/workflows/ci.yml/badge.svg)](https://github.com/fawazfff/Cohorta/actions/workflows/ci.yml)
![Stellar](https://img.shields.io/badge/Stellar-Testnet_demo_%7C_Mainnet_gated-orange)
![Soroban](https://img.shields.io/badge/Soroban-escrow-yellow)

![Cohorta home page on the live Testnet app: Commit together. Follow through.](docs/images/home.svg)

*Live app home page, captured 25 Dec 2026. Demo shown on Testnet; test tokens have no real value. Mainnet creation is gated until audit.*

## Demo flow (25 seconds)

![Animated demo flow using real live screenshots: create, invite, deposit test USDC, check in with proof, peer vote and contract settlement](docs/images/demo-flow.svg)

*Real live-app screenshots, captioned step by step. Or run it yourself with the [judge demo (about 20 minutes end to end)](https://cohorta-brown.vercel.app/demo).*

## Try it

1. Open the [live app](https://cohorta-brown.vercel.app) and read [how it works](https://cohorta-brown.vercel.app/how-it-works).
2. [Explore open groups](https://cohorta-brown.vercel.app/explore) and open the seeded [Demo: 30-day build in public cohort](https://cohorta-brown.vercel.app/commitments/94a0669a-c5eb-461f-8aab-f4cdd953c3b2): 3 members, 3 confirmed 1 test USDC deposits in Soroban escrow, daily GitHub-verified check-ins, deadline 24 Jan 2027 23:59 UTC. Or [start a commitment](https://cohorta-brown.vercel.app/start) from a template, or launch the [judge demo](https://cohorta-brown.vercel.app/demo) (about 20 minutes end to end, two wallets) with faucet links and a step checklist. Exploring takes 2 minutes; the full create-to-settle cycle is the demo.
3. Connect a Stellar Testnet wallet (Varial/Freighter recommended), fund it free via [Friendbot](https://lab.stellar.org/account/fund), get test USDC from the [Circle faucet](https://faucet.circle.com), invite your group, deploy the escrow, deposit test USDC, check in daily, submit evidence, vote, settle.

Entry gate: choose Testnet or Mainnet before entering; the app is scoped to that network and groups never mix. Mainnet creation is gated off until external audit (real-money warning shown). Organisers would pay their own mainnet deploy fee in real XLM; members need real USDC + trustline + XLM fees. No funds from the operator. See [docs/MAINNET-READINESS.md](docs/MAINNET-READINESS.md).

## Screenshots

| How it works | Explore open groups |
| --- | --- |
| ![How Cohorta works page: agree first, show up, settle fairly](docs/images/how-it-works.svg) | ![Explore page listing the seeded public demo cohort with 3 members and 3 confirmed deposits](docs/images/explore.svg) |
| Five steps from agreement to settlement, rules visible before deposit. | Only groups the organiser made public are listed. Seeded demo cohort, live on Testnet. |

| Commitment room |  |
| --- | --- |
| ![Commitment room for the seeded demo cohort showing the agreement everyone signs up to](docs/images/commitment-room.svg) | The demo room: agreement, pool, deadline and review rules visible before anyone deposits. [Open it live](https://cohorta-brown.vercel.app/commitments/94a0669a-c5eb-461f-8aab-f4cdd953c3b2). |

| Start a commitment | Mobile home |
| --- | --- |
| ![Start page asking to connect a Stellar wallet with a signed Testnet challenge](docs/images/start.svg) | ![Cohorta home page on a phone-sized viewport](docs/images/home-mobile.svg) |
| Wallet ownership is verified with a signed challenge. No funds move. | Same flow, phone first. |

## How it works

```mermaid
flowchart LR
  A[Create agreement<br/>goal, deadline, deposit] --> B[Invite group<br/>each member own wallet]
  B --> C[Deploy Soroban escrow<br/>register wallets]
  C --> D[Deposit test USDC<br/>equal stakes]
  D --> E[Daily check-ins<br/>proof code + evidence]
  E --> F[Peer vote<br/>one appeal]
  F --> G[Contract settles<br/>refunds + forfeit split]
```

Architecture: Next.js app and API routes, Neon Postgres for commitments/check-ins/notifications, S3-compatible private evidence storage, Brevo for verified email notifications, Stellar Wallets Kit for signing, one Soroban escrow contract per commitment holding test USDC. Evidence files stay private; their SHA-256 hash is bound into the on-chain completion record. Settlement winners are derived by the contract from votes, never supplied by a caller.

## Deployment status

Live on Stellar Testnet with test USDC: peer voting, daily check-ins, judge demo mode, GitHub proof verification, in-app notifications, Brevo email notifications with ownership verification (sender verified, test email delivered 25 Dec 2026; free single-sender From is rewritten to an @brevosend.com address) and per-group share cards are merged to `main` and deployed at https://cohorta-brown.vercel.app. Health check: https://cohorta-brown.vercel.app/api/health. Smoke test results: [docs/SMOKE-TEST-RESULTS.md](docs/SMOKE-TEST-RESULTS.md).

### On-chain proof (Stellar Testnet, verify it yourself)

Tested end to end on 25 Dec 2026 with fresh demo wallets: create, join, deposit, daily check-in, evidence, peer voting, appeal, settlement and cancel-refund. Payouts matched the design exactly.

- Seeded public demo cohort (3 members, 3 confirmed deposits): https://cohorta-brown.vercel.app/commitments/94a0669a-c5eb-461f-8aab-f4cdd953c3b2
- Its escrow contract: `CCS2REOGNR2M2IM2LWUKH5GXDUPAHLQNDGVBQTODO3LT6OGQNTDTMQCK` — https://stellar.expert/explorer/testnet/contract/CCS2REOGNR2M2IM2LWUKH5GXDUPAHLQNDGVBQTODO3LT6OGQNTDTMQCK
- Full-cycle test escrow: `CCWJZ2N7HHDSMURYFLNUYML7QEZIWRXQDPTNKQP5SIVCOJDMFFOSC3N7` — https://stellar.expert/explorer/testnet/contract/CCWJZ2N7HHDSMURYFLNUYML7QEZIWRXQDPTNKQP5SIVCOJDMFFOSC3N7
- Settlement transaction (winners refunded + forfeit split, zero-vote member refunded only their own deposit): https://stellar.expert/explorer/testnet/tx/f7df7aa7ad433f63f5b3909d972f2a78284a2cb0535818dcb13ae766a5e5355e
- Testnet USDC SAC contract: `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`

Built for Stellar Hacks: Full Orbit (submissions 14–29 Dec 2026). Testnet is the live demo network; Mainnet choice/plumbing is in place but creation is gated until audit. Test tokens have no real value.

## Current implementation

- Stellar multi-wallet selection through the current Stellar Wallets Kit, including Varial (formerly Freighter), xBull, LOBSTR and other supported wallets.
- Server-side wallet ownership verification using a short-lived, one-time signed Testnet challenge.
- HttpOnly session cookies with hashed session tokens stored in Neon.
- Neon-backed commitment creation, open-group discovery, invitation links, joining and activity history.
- Commitment rooms that show the shared goal, daily plan, completion requirements, deadline, deposit, voting rules, outcome example and payout rules before members deposit.
- Daily check-ins with a per-member proof code, grace days and required-check-in count before final evidence.
- Objective GitHub verification for build-in-public check-ins: a commit/PR proof URL must exist on GitHub and be under 36 hours old; other proof links stay peer-reviewed.
- In-app notifications (check-in due, evidence submitted/vote needed, settlement ready) in the dashboard, plus an email opt-in form in the workspace (`/api/profile/email`) with ownership verification: a one-time link is emailed to the address and only verified addresses receive notification email. Email is fail-soft: with no provider configured it is a documented no-op and in-app notifications still work. Live deployment: Brevo is configured in Vercel (Production + Preview) and a test email was delivered 25 Dec 2026. Free route with no domain: Brevo single-sender verification. Verify your sender address in Brevo (Settings > Senders, click the link sent to that inbox), create an API key, then set `BREVO_API_KEY` and `EMAIL_FROM=Cohorta <your-verified-sender@example.com>` in Vercel and redeploy. Brevo is used when set; Resend (`RESEND_API_KEY` + `RESEND_FROM_EMAIL`) is the fallback, and its `onboarding@resend.dev` sender only delivers to the account owner.
- Dynamic share cards: public commitment links get a per-group Open Graph image (title, members, deposits, deadline, status) at `/commitments/<id>/opengraph-image`. Private/link groups always get a generic card, never their goal or stakes.
- Seeded demo cohort check-ins: `node scripts/demo-checkin.mjs` signs in the demo wallets and posts today's proof-code check-in. Secrets come from `COHORTA_DEMO_SECRETS_FILE` (mode 600, never committed) or `COHORTA_DEMO_SECRETS`; schedule it daily with cron or a scheduled task. Idempotent per member per day.
- Scripted Testnet smoke test: `node scripts/testnet-smoke.mjs` (see `docs/SMOKE-TEST-RESULTS.md`).
- Private-by-default visibility: invite-only, link-only (not listed, code never returned publicly), or explicitly public.
- Per-commitment Soroban escrow deployment from the organiser's wallet, with the verified WASM published at `public/wasm/cohorta_escrow.wasm`.
- Wallet-signed Testnet USDC deposits, private evidence uploads or HTTPS links, SHA-256 evidence hashes bound into the on-chain completion record, one-time peer votes and one appeal after review closes with approvals not outnumbering rejections.
- Contract-derived winner selection and equal sharing of forfeited deposits. Any deposited member can trigger settlement after the review window; the organiser cannot choose the winners.
- Database confirmation checks for deployed contract code, commitment configuration, deposit state and the final on-chain settlement result.
- Testnet network configuration and Testnet USDC contract reference.

## Current limits

- Testnet is the working demo network. Mainnet can be chosen at entry and all plumbing is network-scoped, but Mainnet group creation is gated off until external audit, so no real-money deposits are accepted yet and no operator funds are spent. Each commitment must have its own escrow contract deployed and verified before members can deposit.
- The contract has not been externally audited. People still judge human completion, but their votes are recorded on-chain and the contract calculates the payout recipients.
- A submitted completion with zero votes refunds only that member. Refusing to review cannot force a whole-group refund, and the group cannot steal an unreviewed stake. A member who never submits is unsuccessful; their stake can be shared by approved members. If nobody passes, the group is refunded.

**Do not send real funds while Mainnet creation is gated, and do not send test USDC to a personal wallet address.** The live demo is Testnet; testnet assets have no real-world value.

## Stack

- Next.js 15, React 19 and TypeScript
- Neon Postgres with @neondatabase/serverless
- Stellar Wallets Kit and @stellar/stellar-sdk
- Soroban smart contract in Rust (soroban-sdk)
- Vercel deployment

## How to run

1. Use Node.js 22 or newer.
2. Install dependencies with `npm ci`.
3. Copy .env.example to .env.local.
4. Set DATABASE_URL to the Neon pooled connection string (DATABASE_URL_UNPOOLED is the direct connection, for schema migrations only), plus COHORTA_PROOF_SECRET. Evidence file uploads also need the AWS_* storage vars in .env.example; without them uploads fail soft and HTTPS evidence links still work.
5. Run db/schema.sql once against your Neon database (idempotent), then run the demo with one command: `npm run dev`, then open http://localhost:3000.
6. Optional checks: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.
7. Optional email: set `BREVO_API_KEY` + `EMAIL_FROM` (see `.env.example`). Without it, email is a fail-soft no-op and in-app notifications still work.

Never commit .env.local, database credentials or wallet secret keys.

## Database

The Neon production branch has the Cohorta schema provisioned. The schema source is in db/schema.sql. The application uses DATABASE_URL; use a direct connection only for schema migrations.

Before deploying new code to an existing database, run db/schema.sql once. It is idempotent (v2 daily-check-in/template/visibility columns, v3 notifications, email-ownership verification columns/index, rate-limit table and contract unique indexes). Production Neon is already migrated, including the email-verification columns (25 Dec 2026). App code is fail-soft if v3 tables are missing, but notifications will not persist until migrated. Then check /api/health to confirm the app can query Postgres.

## Checks

Web app:

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
```

Soroban contract:

```bash
cd contracts
cargo test --workspace
rustup target add wasm32v1-none
stellar contract build --package cohorta-escrow --out-dir target/wasm
```

GitHub Actions runs the web checks and Soroban tests, then builds the WASM artifact. Unit tests: 23/23 passing at the 25 Dec 2026 check. API routes are rate-limited (per wallet, per recipient for verification email, per IP for wallet auth).

## Testnet configuration

- Network: Stellar Testnet
- Horizon: https://horizon-testnet.stellar.org
- Soroban RPC: https://soroban-testnet.stellar.org
- USDC SAC contract: CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA
- Token precision: 7 decimal places

XLM is used for Testnet account funding and network fees. USDC is the commitment deposit asset.

## Contract settlement rules

- Every participant deposits the same configured amount.
- The organiser participates like everyone else if they want to be eligible for rewards.
- Only deposited participants can be included in the successful list.
- A participant must submit a completion record before the deadline.
- Only other deposited participants can vote. Self-voting and duplicate votes are rejected.
- Every other deposited member can vote until review closes. Approvals must outnumber rejections among votes cast; voting does not close early at a bare quorum.
- A rejected submission can be appealed once during the review window. Round-1 evidence and votes are archived in the event log before the appeal replaces them.
- Pending (not yet deposited) members can leave, and the organiser can remove them, so places cannot be squatted. Deposited members cannot be removed.
- GitHub proofs are author-bound per group (the first verified check-in binds that GitHub author for the member) and a proof link cannot be reused by another member or on another day in the same group.
- Pending transaction hashes are recorded server-side per wallet (as commitment events, visible only to that wallet in the activity feed), so a deposit/settlement confirm can be recovered in another browser.
- A submitted completion with zero votes is unresolved and refunds only that member; other approved members still settle normally.
- Members who do not submit completion are unsuccessful. Approved members receive their own deposits back and split unsuccessful members' deposits equally.
- If the group is below its minimum size or has no approved members, all deposits are refunded.
- Any deposited member can trigger settlement through the app after the review period (the contract itself derives the winners, so the caller cannot influence payouts). The contract determines the winners and payouts from its vote records; no caller can supply a winner list.

Integer remainder from USDC's indivisible smallest units goes to the first approved member. The contract enforces voting and payout rules, while people still make the underlying judgment about whether work was completed.

## License

MIT. See [LICENSE](LICENSE).
