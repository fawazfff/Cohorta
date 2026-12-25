import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { withinRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

// Server-side pending-transaction recovery. The client already keeps pending
// tx hashes in localStorage, but that dies with the browser. Recording the
// hash as a commitment event lets the same wallet recover it on any device
// and finish the confirm step. Only hashes are stored, never secrets.
const KINDS = ["contract", "deposit", "settlement", "cancel", "emergencyRefund", "vote"] as const;

async function memberOf(sql: ReturnType<typeof getDb>, id: string, userId: string) {
  const rows = await sql.query(
    "SELECT 1 FROM commitment_members WHERE commitment_id = $1::uuid AND user_id = $2::uuid LIMIT 1",
    [id, userId],
  );
  return rows.length > 0;
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    if (!(await withinRateLimit(request, user.id, "pending_tx", 60, 3600))) {
      return NextResponse.json({ error: "Too many requests." }, { status: 429 });
    }
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    const body = await request.json().catch(() => ({}));
    const kind = String(body.kind ?? "");
    const value = body.value;
    if (!KINDS.includes(kind as typeof KINDS[number])) {
      return NextResponse.json({ error: "Unknown pending transaction kind." }, { status: 400 });
    }
    const text = typeof value === "string" ? value : JSON.stringify(value ?? {});
    if (text.length > 500 || !/[0-9a-f]{64}/i.test(text)) {
      return NextResponse.json({ error: "A transaction hash is required." }, { status: 400 });
    }
    const sql = getDb();
    if (!(await memberOf(sql, id, user.id))) {
      return NextResponse.json({ error: "Only group members can record pending transactions." }, { status: 403 });
    }
    await sql.query(
      "INSERT INTO commitment_events (commitment_id, actor_id, event_type, details) VALUES ($1::uuid, $2::uuid, 'pending_tx.recorded', $3::jsonb)",
      [id, user.id, JSON.stringify({ kind, value })],
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("pending tx record failed", error);
    return NextResponse.json({ error: "Could not record pending transaction." }, { status: 503 });
  }
}

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    const sql = getDb();
    if (!(await memberOf(sql, id, user.id))) {
      return NextResponse.json({ error: "Only group members can read pending transactions." }, { status: 403 });
    }
    const rows = await sql.query(
      "SELECT details FROM commitment_events WHERE commitment_id = $1::uuid AND actor_id = $2::uuid AND event_type = 'pending_tx.recorded' AND created_at > now() - interval '7 days' ORDER BY created_at DESC LIMIT 50",
      [id, user.id],
    );
    const pending: Record<string, unknown> = {};
    for (const row of rows) {
      const details = row.details as { kind?: string; value?: unknown } | null;
      if (details?.kind && !(details.kind in pending)) pending[details.kind] = details.value;
    }
    return NextResponse.json({ pending });
  } catch (error) {
    console.error("pending tx read failed", error);
    return NextResponse.json({ pending: {} });
  }
}
