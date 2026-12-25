import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    const rows = await getDb().query(
      "SELECT e.id::text, e.event_type, CASE WHEN e.event_type = 'pending_tx.recorded' AND e.actor_id IS DISTINCT FROM $1::uuid THEN '{}'::jsonb WHEN e.event_type = 'evidence.archived' THEN jsonb_build_object('archived', true) ELSE e.details END AS details, e.tx_hash, e.created_at, c.id::text AS commitment_id, c.title AS commitment_title, c.network FROM commitment_events e JOIN commitments c ON c.id = e.commitment_id WHERE e.actor_id = $1::uuid OR EXISTS (SELECT 1 FROM commitment_members m WHERE m.commitment_id = c.id AND m.user_id = $1::uuid) ORDER BY e.created_at DESC LIMIT 100",
      [user.id],
    );
    return NextResponse.json({ events: rows });
  } catch (error) {
    console.error("activity lookup failed", error);
    return NextResponse.json({ error: "Could not load activity." }, { status: 503 });
  }
}
