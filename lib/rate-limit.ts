import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";

export async function withinRateLimit(
  request: NextRequest,
  userId: string,
  action: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  const ip = request.headers.get("x-real-ip")?.trim() || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const keySubject = userId || createHash("sha256").update(ip).digest("hex");
  const key = action + ":" + keySubject;
  const rows = await getDb().query(
    "INSERT INTO api_rate_limits (rate_key, window_started_at, request_count, updated_at) VALUES ($1, now(), 1, now()) ON CONFLICT (rate_key) DO UPDATE SET window_started_at = CASE WHEN api_rate_limits.window_started_at <= now() - ($2::int * interval '1 second') THEN now() ELSE api_rate_limits.window_started_at END, request_count = CASE WHEN api_rate_limits.window_started_at <= now() - ($2::int * interval '1 second') THEN 1 ELSE api_rate_limits.request_count + 1 END, updated_at = now() RETURNING request_count",
    [key, windowSeconds],
  );
  const requestCount = Number(rows[0]?.request_count ?? limit + 1);
  if (requestCount === 1) {
    await getDb().query("DELETE FROM api_rate_limits WHERE updated_at < now() - interval '2 days'");
  }
  return requestCount <= limit;
}
