# Cohorta

**Commit together. Show up. Earn together.**

Cohorta helps small groups make a shared commitment with clear goals, deadlines, deposit rules and verification. The app is being built for Stellar Testnet using USDC test tokens and Soroban escrow.

## Live app

https://cohorta-git-main-fawaz-ibrahims-projects.vercel.app

## Current implementation

- Stellar multi-wallet selection through the current Stellar Wallets Kit, including Varial (formerly Freighter), xBull, LOBSTR and other supported wallets.
- Server-side wallet ownership verification using a short-lived, one-time signed Testnet challenge.
- HttpOnly session cookies with hashed session tokens stored in Neon.
- Neon-backed commitment creation, open-group discovery, invitation links, joining and activity history.
- Commitment detail pages with participant lists and agreed terms.
- Per-commitment Soroban escrow deployment from the organiser's wallet, with the verified WASM published at `public/wasm/cohorta_escrow.wasm`.
- Wallet-signed Testnet USDC deposits, transaction receipts, evidence-link submission, peer/organiser review and on-chain settlement/refunds.
- Database confirmation checks for deployed contract code, commitment configuration, deposit state and final winner list.
- Testnet network configuration and Testnet USDC contract reference.

## Current limits

- The app is Testnet-only. Each commitment must have its own escrow contract deployed and verified before members can deposit.
- Evidence is currently submitted as a URL, not a direct file upload.
- There is no appeal workflow yet. The agreed organiser or peer-review method determines the final winner list.
- The contract has not been externally audited. Human completion is verified off-chain; the contract enforces the resulting payout list.

**Do not send real funds or send test USDC to a personal wallet address.** This is a Testnet project. Testnet assets have no real-world value.

## Stack

- Next.js 15, React 19 and TypeScript
- Neon Postgres with @neondatabase/serverless
- Stellar Wallets Kit and @stellar/stellar-sdk
- Soroban smart contract in Rust (soroban-sdk)
- Vercel deployment

## Local setup

1. Use Node.js 22 or newer.
2. Install dependencies with npm install.
3. Copy .env.example to .env.local.
4. Set DATABASE_URL to the Neon pooled connection string.
5. Run npm run dev.

Never commit .env.local, database credentials or wallet secret keys.

## Database

The Neon production branch has the Cohorta schema provisioned. The schema source is in db/schema.sql. The application uses DATABASE_URL; use a direct connection only for schema migrations.

Check /api/health to confirm the app can query Postgres.

## Checks

Web app:

```bash
npm install
npm run lint
npm run build
```

Soroban contract:

```bash
cd contracts
cargo test --workspace
rustup target add wasm32v1-none
stellar contract build --package cohorta-escrow --out-dir target/wasm
```

GitHub Actions runs the web checks and Soroban tests, then builds the WASM artifact.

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
- Successful participants receive their deposit back and split forfeited deposits.
- Integer remainder is assigned to the first successful participant.
- If the group does not reach its minimum size, or nobody succeeds, deposits are refunded.
- Settlement cannot happen before the deadline plus the review period.
- The contract rejects duplicate winners and unknown participants.

The contract enforces the payout math. It cannot independently judge whether a human completed a task. The group’s agreed verifier supplies the final successful-participant list.
