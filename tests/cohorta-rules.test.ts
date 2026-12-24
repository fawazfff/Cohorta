import test from "node:test";
import assert from "node:assert/strict";
import {
  dailySlice,
  outcomeExample,
  requiredCheckins,
  reviewFinalized,
  reviewPeriodMs,
  voteOutcome,
} from "../lib/cohorta-rules.ts";

test("zero votes is unresolved, not a whole-group refund trigger", () => {
  assert.equal(voteOutcome({ submitted: true, approvals: 0, rejections: 0 }), "unresolved");
});

test("majority of votes cast decides", () => {
  assert.equal(voteOutcome({ submitted: true, approvals: 1, rejections: 0 }), "approved");
  assert.equal(voteOutcome({ submitted: true, approvals: 1, rejections: 1 }), "rejected");
  assert.equal(voteOutcome({ submitted: false, approvals: 0, rejections: 0 }), "not_submitted");
});

test("review finalises only after every eligible peer votes", () => {
  assert.equal(reviewFinalized(4, 2), false);
  assert.equal(reviewFinalized(4, 3), true);
  assert.equal(reviewFinalized(2, 1), true);
});

test("daily plan maths", () => {
  assert.equal(requiredCheckins(14, 2), 12);
  assert.equal(dailySlice(14, 14), 1);
});

test("outcome example splits one forfeited deposit", () => {
  assert.deepEqual(outcomeExample({ deposit: 2, participants: 5, successful: 4 }), {
    pool: 10,
    payoutPerSuccessful: 2.5,
    profitPerSuccessful: 0.5,
  });
});

test("demo review period can be five minutes", () => {
  assert.equal(reviewPeriodMs({ review_period_secs: 300, review_period_hours: 24 }), 300_000);
  assert.equal(reviewPeriodMs({ review_period_hours: 24 }), 86_400_000);
});
