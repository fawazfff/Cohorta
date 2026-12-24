import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

export const runtime = "nodejs";

// In-app notifications. Stored rows (evidence/vote/settlement events) plus
// computed check-in-due reminders. Fail-soft before the v3 migration runs.
export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
  const sql = getDb();
  const items: Record<string, unknown>[] = [];
  try {
    const rows = await sql.query(
      "SELECT id::text, commitment_id::text, kind, title, body, read_at, created_at FROM notifications WHERE user_id = $1::uuid ORDER BY created_at DESC LIMIT 50",
      [user.id],
    );
    items.push(...rows.map(r => ({ ...r, computed: false })));
  } catch { /* table not migrated yet */ }
  try {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
    const due = await sql.query(
      `SELECT c.id::text AS commitment_id, c.title FROM commitments c
       JOIN commitment_members m ON m.commitment_id = c.id
       WHERE m.user_id = $1::uuid AND m.deposit_status = 'confirmed'
         AND c.daily_checkins = true AND c.deadline > now()
         AND c.status IN ('open','locked')
         AND NOT EXISTS (SELECT 1 FROM daily_checkins d WHERE d.member_id = m.id AND d.checkin_date = $2::date)
       LIMIT 20`,
      [user.id, today],
    );
    for (const row of due) {
      items.unshift({
        id: `checkin-due-${row.commitment_id}-${today}`,
        commitment_id: row.commitment_id,
        kind: "checkin_due",
        title: "Daily check-in due",
        body: `Post today's proof for “${row.title}” before the Lagos day ends.`,
        read_at: null,
        created_at: new Date().toISOString(),
        computed: true,
      });
    }
  } catch { /* daily_checkins unavailable */ }
  return NextResponse.json({ notifications: items, unread: items.filter(i => !i.read_at).length });
}

export async function PATCH(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
  try {
    await getDb().query(
      "UPDATE notifications SET read_at = now() WHERE user_id = $1::uuid AND read_at IS NULL",
      [user.id],
    );
  } catch { /* table not migrated yet */ }
  return NextResponse.json({ ok: true });
}
