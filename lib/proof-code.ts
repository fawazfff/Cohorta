import { createHash } from "node:crypto";

/** Short code a member includes in that day's proof photo/video/note. */
export function dailyProofCode(commitmentId: string, memberId: string, date: string): string {
  return createHash("sha256")
    .update(`cohorta:${commitmentId}:${memberId}:${date}`)
    .digest("hex")
    .slice(0, 6)
    .toUpperCase();
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
