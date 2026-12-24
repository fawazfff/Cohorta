# Factory / multi-group escrow — design (not live)

Status: **design only**. The live app still deploys one escrow contract per
group from `public/wasm/cohorta_escrow.wasm`. Do not switch the app to a
factory until the factory contract has its own tests, a Testnet smoke test
equal to `docs/TESTNET-SMOKE-TEST.md`, and a migration plan reviewed against
groups already in flight.

## Why

Per-group deployment costs the organiser an extra wallet signature and a
register-members step, and every group pays contract-instance rent. A
factory removes both and makes group creation one transaction.

## Proposed interface (Soroban, Rust)

```rust
// Factory
fn create_group(env, admin, token, deposit_amount, deadline,
                review_period_secs, min_participants, max_participants,
                invite_hash: BytesN<32>) -> u64; // group id, emits GroupCreated
fn group_count(env) -> u64;
fn group_config(env, group_id) -> GroupConfig;

// Per-group operations keyed by group_id (same rules as current escrow):
fn register_members(env, group_id, admin, members: Vec<Address>) -> u32;
fn deposit(env, group_id, participant);
fn submit_completion(env, group_id, participant, round, evidence_hash: BytesN<32>);
fn vote_completion(env, group_id, reviewer, participant, approved: bool);
fn settle(env, group_id) -> u32;             // permissionless after review
fn cancel(env, group_id, admin);             // before deadline only
fn emergency_refund(env, group_id, caller) -> u32;
// Views: is_registered, is_deposited, vote_summary, evidence_hash,
// refunded_participants, settlement_summary, summary (all take group_id)
```

Storage keys become `(group_id, …)` tuples of the current `DataKey` variants.
All current rules carry over unchanged: equal deposits, registered members
only, majority-of-votes-cast, zero-vote individual refund, appeal only after
every eligible peer voted, evidence-hash binding, permissionless settle and
emergency refund.

## Self-registration with invite proof

Replace organiser registration with an invite secret: the app stores
`sha256(secret)` as `invite_hash` at creation; a member joins by presenting
the secret in `join(env, group_id, participant, secret)`, which checks the
hash and registers them. The secret travels in the invite link fragment
(never sent to the server), so the database alone cannot fill slots with
Sybil wallets. Rate-limit joins per group and cap at `max_participants`.

## Migration plan

1. Implement factory crate beside `contracts/cohorta-escrow`, port the 12
   existing tests to group-scoped calls, add cross-group isolation tests
   (funds/votes in group A never affect group B).
2. Deploy to Testnet, run the scripted smoke test (`scripts/testnet-smoke.mjs`
   adapted) against the factory, publish tx links.
3. App: feature-flag `NEXT_PUBLIC_ESCROW_MODE=factory|per-group`; new groups
   use the factory, existing groups keep settling on their own contracts.
4. After one full group lifecycle on the factory in production (Testnet),
   make factory the default and retire per-group deployment.

## Risks

- One contract holds every group's funds: a bug has larger blast radius.
  Mitigate with the isolation tests, per-group accounting invariants
  (`sum(deposits) == sum(payouts) + escrow balance` per group), and an
  external audit before any mainnet use.
- Storage/TTL: instance storage grows with groups; use persistent storage
  per group key and extend TTL on every interaction, as today.
