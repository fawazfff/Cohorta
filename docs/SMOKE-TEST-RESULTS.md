# Cohorta Testnet smoke test — results

Run: 2026-12-24T13:10:41.320Z → 2026-12-24T13:19:57.719Z (UTC), script `scripts/testnet-smoke.mjs`.
Network: **Stellar Testnet only**. Escrow WASM hash `12a640ced0952bb06a56ab40f6fc9f3fde9182633cc8ddc8318ff101ba21413d` (the live build).
Escrow contract: [`CBWP5TDS52TKMLS4WSLIFEZQ6PYMG2P7INUZD7CAWDZFUBS5HARG6DTU`](https://stellar.expert/explorer/testnet/contract/CBWP5TDS52TKMLS4WSLIFEZQ6PYMG2P7INUZD7CAWDZFUBS5HARG6DTU)

> Asset note: Circle's testnet USDC faucet needs a manual/captcha step, so this
> scripted run used a **self-issued test asset** `COHORTA`
> (issuer `GCFCNUNFXGCYVMJRZJ2JMDVWEEX7QD7PQ5Z57UVUFPPHVXAZRNEN7ADM`, SAC `CCLZA2VVDJUMLXG3J3O4R5RAGSQBDZDL6R463E3DFMZMU7OIZ72KPGYC`) with the same
> 7-decimal SAC interface as testnet USDC. The live app still stakes Circle
> testnet USDC. Repeating through the live UI with faucet USDC remains open.

## Scenario (4 generated wallets, 2.0 deposit each, start balance 10.0)

- **A** organiser, submits, approved by B+C → winner
- **B** submits, approved by A+C → winner
- **C** never submits → forfeits
- **D** submits, receives **zero votes** → individual refund only

## Result — exactly as designed

| Wallet | Before settle | After settle | Expected |
|---|---|---|---|
| A | 8.0 | **11.0** | 10 − 2 + (2 + 1 share of C) |
| B | 8.0 | **11.0** | 10 − 2 + (2 + 1 share of C) |
| C | 8.0 | **8.0** | forfeited |
| D | 8.0 | **10.0** | zero-vote refund of own deposit |

`settle` returned 2 winners. No secret keys are stored in this report or the repo.

## Transactions (stellar.expert, testnet)

- trustline_A_admin_winner: [de78f98e28…](https://stellar.expert/explorer/testnet/tx/de78f98e289102007945965b559298cca4b2019ee7dd3d725da167b19bf952e0)
- trustline_B_winner: [d873fb32ce…](https://stellar.expert/explorer/testnet/tx/d873fb32ce7c969b7b7272d540203b516998248fe0725d3bdb05eef085484d0c)
- trustline_C_forfeits: [02636ad7e2…](https://stellar.expert/explorer/testnet/tx/02636ad7e2023303d87cec22020fc7a017e2ac822b0bd4928f25f8ab2901e400)
- trustline_D_zero_vote_refund: [31b6fada09…](https://stellar.expert/explorer/testnet/tx/31b6fada09f80731eb2affd1b84cda492acccd213d1fa4873375bab4f2386497)
- issue_10_each: [447a5a7a0a…](https://stellar.expert/explorer/testnet/tx/447a5a7a0a1511f0dee65626dd46f56a88ceda18a9cbba1c6ef4a9ae4742c35e)
- deploy_sac: [9aa1bfb549…](https://stellar.expert/explorer/testnet/tx/9aa1bfb5491efd76b97838eff70c4206723c749162c814ef25bea8a0236f4982)
- upload_wasm: [f63cd07107…](https://stellar.expert/explorer/testnet/tx/f63cd07107107a37b224f69639b0d485af9121ab73086147175acd8d6d67c7ac)
- deploy_escrow: [666ddb4d6b…](https://stellar.expert/explorer/testnet/tx/666ddb4d6b8c7a16f5ddf4f46edbcc2ccbf4650943deb722be851c51a579821f)
- register_members: [6e91453e19…](https://stellar.expert/explorer/testnet/tx/6e91453e19b56071924cba1e7b8691a4ae668e16e8987ee432dfc2b4c7ed48c0)
- deposit_A_admin_winner: [0981a4be2a…](https://stellar.expert/explorer/testnet/tx/0981a4be2a5dd4b222321f74d1fab69008784f1a2e8e2c2a8dee1d55959bcd8a)
- deposit_B_winner: [313d53ce47…](https://stellar.expert/explorer/testnet/tx/313d53ce4784534a710894f13be74688ccc267970126611b6068d8e61657de79)
- deposit_C_forfeits: [f1cc5503ce…](https://stellar.expert/explorer/testnet/tx/f1cc5503ce0def7b9ecfe55028b9e7c230c2d2d5e2a38cd2b0a3261e02998e08)
- deposit_D_zero_vote_refund: [03459e6253…](https://stellar.expert/explorer/testnet/tx/03459e6253270c6782e1040fa58d34eb8ee86d4e968b3ad6c1b81e3096be6a62)
- submit_A_admin_winner: [5d5aac989d…](https://stellar.expert/explorer/testnet/tx/5d5aac989d622158aee2f8526aae98fd59cf4ede5054b07906d5eebac3bd1a0e)
- submit_B_winner: [a288457d33…](https://stellar.expert/explorer/testnet/tx/a288457d3380484b5f7a24a5fe0607073f251d7d0b33f34a9343496d75ebed5f)
- submit_D_zero_vote_refund: [d9ddd6d57d…](https://stellar.expert/explorer/testnet/tx/d9ddd6d57d26e1206cff3e5a6c76233c6a1e78688a74b273f25eee67aaea8d99)
- vote_B_for_A: [3f40ea7dce…](https://stellar.expert/explorer/testnet/tx/3f40ea7dce36e89dc72b85c7629259775a9e67370313a629ad53ad0f9ceabcc3)
- vote_C_for_A: [78b70abf0c…](https://stellar.expert/explorer/testnet/tx/78b70abf0cd37e216e31589bb1d6041cb03e1962f5dc2b96e58c9df3c6603fe3)
- vote_A_for_B: [ca0132eaec…](https://stellar.expert/explorer/testnet/tx/ca0132eaec1c8e2800baf95bc7a588cb32d94c22ad9f0568176cd062e49b4d45)
- vote_C_for_B: [4216cf664d…](https://stellar.expert/explorer/testnet/tx/4216cf664d75bbd9447ab55b49e74062a2a6edc1f18e653fa06882921b62f9a0)
- settle: [37b18a89c0…](https://stellar.expert/explorer/testnet/tx/37b18a89c038925d7ff5de53ebf1deb60a21e0577bc67170715619e378e9a52f)

Wallets: A_admin_winner `GCOSEZZN4K4F7OMD4TQ4YAWR25XAFJST3JIZMNP7CRWLNA2SRPFCDDXW`, B_winner `GDEDOWEGI3DU6PWTTJEJNX7I3AQPXI2QOOQKF3JIEV6DT3SRMQXCWEV5`, C_forfeits `GBV7SPMG4KBKG3GHT4NRMEKRB3MEJZCHHXL4VWJ4RBZU4SKAJYMXRO3O`, D_zero_vote_refund `GAH6KQWDFD4CDLP4SYIK67X4IEGJQCXIM2TLCNGW3EBSMXQNYQHUUOXG`, issuer `GCFCNUNFXGCYVMJRZJ2JMDVWEEX7QD7PQ5Z57UVUFPPHVXAZRNEN7ADM`
