import { createHash, createHmac } from "node:crypto";

/** Short code a member includes in that day's proof photo/video/note. */
export function dailyProofCode(commitmentId: string, memberId: string, date: string): string {
  const secret = process.env.COHORTA_PROOF_SECRET || process.env.AUTH_SECRET || process.env.DATABASE_URL;
  if (!secret) throw new Error("A server secret is required to generate daily proof codes.");
  return createHmac("sha256", secret)
    .update(`cohorta:${commitmentId}:${memberId}:${date}`)
    .digest("hex")
    .slice(0, 6)
    .toUpperCase();
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
