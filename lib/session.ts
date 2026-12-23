import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";

export type SessionUser = { id: string; wallet_address: string; display_name: string };

export async function getSessionUser(request: NextRequest): Promise<SessionUser | null> {
  const token = request.cookies.get("cohorta_session")?.value;
  if (!token || token.length < 32) return null;
  const hash = createHash("sha256").update(token).digest("hex");
  const sql = getDb();
  const rows = await sql.query(
    "SELECT u.id::text, u.wallet_address, u.display_name FROM wallet_sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now() LIMIT 1",
    [hash],
  );
  return (rows[0] as SessionUser | undefined) ?? null;
}
