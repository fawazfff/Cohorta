export type VoteOutcome = "approved" | "rejected" | "unresolved" | "not_submitted";

/**
 * A submission is decided by the majority of votes actually cast.
 * Zero votes is unresolved: that member is refunded their own deposit at
 * settlement instead of forcing the whole group to refund or letting the
 * group steal the stake by boycotting the review.
 */
export function voteOutcome(input: {
  submitted: boolean;
  approvals: number;
  rejections: number;
}): VoteOutcome {
  if (!input.submitted) return "not_submitted";
  const total = input.approvals + input.rejections;
  if (total === 0) return "unresolved";
  return input.approvals > input.rejections ? "approved" : "rejected";
}

export function eligibleReviewers(depositedParticipants: number): number {
  return Math.max(0, depositedParticipants - 1);
}

/** Early finalisation is only safe once every eligible reviewer has voted. */
export function reviewFinalized(depositedParticipants: number, votesCast: number): boolean {
  const eligible = eligibleReviewers(depositedParticipants);
  return eligible > 0 && votesCast >= eligible;
}

export function requiredCheckins(durationDays: number, graceDays: number): number {
  return Math.max(1, durationDays - graceDays);
}

export function dailySlice(deposit: number, durationDays: number): number {
  if (durationDays <= 0) return deposit;
  return deposit / durationDays;
}

export function outcomeExample(input: {
  deposit: number;
  participants: number;
  successful: number;
}): { pool: number; payoutPerSuccessful: number; profitPerSuccessful: number } {
  const pool = input.deposit * input.participants;
  if (input.successful <= 0) {
    return { pool, payoutPerSuccessful: 0, profitPerSuccessful: 0 };
  }
  const forfeited = input.deposit * Math.max(0, input.participants - input.successful);
  const profit = forfeited / input.successful;
  return {
    pool,
    payoutPerSuccessful: input.deposit + profit,
    profitPerSuccessful: profit,
  };
}

export function reviewPeriodMs(input: {
  review_period_secs?: number | null;
  review_period_hours?: number | null;
}): number {
  if (input.review_period_secs && input.review_period_secs > 0) {
    return input.review_period_secs * 1000;
  }
  return Number(input.review_period_hours ?? 24) * 3_600_000;
}
