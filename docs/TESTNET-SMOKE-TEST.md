# Cohorta Testnet smoke test

Run this only after the latest `main` commit is deployed to Vercel. Use Testnet wallets and test USDC only.

## Before testing

- Confirm the production deployment commit matches the current GitHub `main` commit.
- Use three separate Stellar Testnet wallets: organiser, participant A and participant B.
- Fund each wallet with Testnet XLM through Friendbot.
- Make sure each wallet can add the Testnet USDC trustline and has enough Testnet USDC.
- Keep each wallet's recovery phrase private. Never paste a secret key into Cohorta or ChatGPT.

## Main payout scenario

1. Connect the organiser wallet and create a public commitment with a minimum of three participants and a 2 USDC deposit.
2. Join with participant A and participant B.
3. Deploy the commitment's Soroban escrow contract.
4. Register all three wallets with the escrow contract.
5. From each wallet, add the Testnet USDC trustline and deposit 2 USDC.
6. Refresh the page after each transaction. Confirm the pending transaction can be recovered and the database state updates after confirmation.
7. Complete the required daily check-ins with each member's proof code, then submit final evidence from all three participants. Test one private file upload and one HTTPS link. Confirm the evidence hash shown by the API matches the on-chain completion record.
8. Wait until the commitment deadline. The review period begins at the deadline and defaults to 24 hours.
9. Review submissions with wallets other than the submitter. Confirm an organiser cannot approve their own evidence.
10. Reject one participant, submit one appeal with updated evidence, then reject the appeal for this payout scenario so the final result remains two approved and one rejected.
11. After the review period closes, settle from any deposited member wallet.
12. Repeat with one submitted member receiving zero votes: only that member should be refunded, while approved members still receive their payout.

Expected payout when two of three participants are approved:

- Each approved participant receives their 2 USDC deposit back.
- The two approved participants split the forfeited 2 USDC, so each receives 1 USDC in reward share.
- The rejected participant forfeits their 2 USDC deposit.

## Judge demo scenario

Create the 10-minute demo template with two or three wallets. It uses a five-minute review period so deposit, check-in, evidence, voting and settlement can be shown in one session. Record every transaction link.

## Successful appeal scenario

Use a separate commitment or repeat the payout test with a different outcome:

1. Have one participant receive an initial rejection.
2. Submit their one allowed appeal with stronger evidence.
3. Approve the appeal through the normal review process.
4. Confirm the participant becomes approved and receives their deposit back if the group settles successfully.

## Cancellation and refund scenario

1. Create a separate commitment and have at least one member deposit.
2. Before the deadline, cancel from the organiser wallet.
3. Confirm the contract refunds every deposited member.
4. Refresh the page and confirm a pending cancellation can still be confirmed after the deadline if the original API confirmation was interrupted.

The contract unit test also verifies that any wallet can trigger an emergency full refund after the deadline, the configured review period and a further seven-day grace period. Do not wait seven days during the normal live smoke test.

## Evidence storage checks

- Upload a JPG, PNG, WebP, MP4 or PDF no larger than 20 MB.
- Open the evidence as another group member and confirm the download requires an authenticated session.
- Try opening the same evidence while signed out. It must not expose the file.
- Try an unsupported file type and a file larger than 20 MB. Both must be rejected.
- Confirm replaced evidence files and oversized uploads are cleaned up from private storage.

## Pass criteria

- Wallet ownership is verified for each participant.
- Every deposit and settlement is visible on Stellar Testnet and matches the database transaction hash.
- Refreshing does not lose a pending transaction hash.
- Organiser self-review is blocked.
- One appeal is allowed during the review window, and a second appeal is rejected.
- Cancellation refunds deposits and cannot be repeated.
- No mainnet asset or secret key is used.

If any step fails, stop the test and record the commitment ID, wallet address (public address only), transaction hash and error message. Do not retry a failed payout until the contract and database states have been checked.
