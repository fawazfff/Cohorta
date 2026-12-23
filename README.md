# Cohorta

Commit together. Show up. Earn together.

Cohorta is a group commitment and pooled-reward prototype built around Stellar Testnet and USDC. Participants agree on a goal, deadline, deposit and verification rules, then submit evidence. A Soroban contract will enforce the final on-chain distribution after the agreed verification process.

## Stack

- Next.js App Router and TypeScript
- Neon Postgres
- Stellar Testnet and Soroban (integration in progress)
- USDC test token for deposits; XLM for network fees

## Setup

1. Install Node.js 22 or newer.
2. Run npm install.
3. Copy .env.example to .env.local and set DATABASE_URL to the Neon pooled connection string.
4. Run npm run dev.

## Database

The initial Cohorta schema is provisioned in the Neon production branch. Application queries use the Neon serverless driver and DATABASE_URL. Use the direct connection only for schema migrations.

## Health check

With the app running and DATABASE_URL configured, visit /api/health. A successful response confirms the app can query Postgres.

This is a testnet prototype. Testnet tokens have no real-world value. Do not deposit real funds.
