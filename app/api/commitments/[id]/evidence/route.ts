import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { withinRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    if (!(await withinRateLimit(request, user.id, "submit_evidence", 10, 3600))) {
      return NextResponse.json({ error: "Too many requests. Please wait and try again." }, { status: 429 });
    }
    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    const body = await request.json();
    const evidenceUrl = String(body.evidenceUrl ?? "").trim();
    const note = String(body.note ?? "").trim();
    let url: URL;
    try { url = new URL(evidenceUrl); } catch { return NextResponse.json({ error: "Enter a valid evidence link." }, { status: 400 }); }
    if (url.protocol !== "https:") return NextResponse.json({ error: "Evidence links must use HTTPS." }, { status: 400 });
    if (note.length > 500) return NextResponse.json({ error: "Your note must be 500 characters or fewer." }, { status: 400 });
    const sql = getDb();
    const commitmentRows = await sql.query("SELECT deadline, status FROM commitments WHERE id = $1::uuid LIMIT 1", [id]);
    if (!commitmentRows.length) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    if (commitmentRows[0].status !== "open" || new Date(commitmentRows[0].deadline).getTime() < Date.now()) return NextResponse.json({ error: "The evidence submission deadline has passed." }, { status: 409 });
    const members = await sql.query(
      "SELECT m.id::text FROM commitment_members m JOIN commitments c ON c.id = m.commitment_id WHERE m.commitment_id = $1::uuid AND m.user_id = $2::uuid AND m.deposit_status = 'confirmed' AND c.deadline > now() LIMIT 1",
      [id, user.id],
    );
    if (!members.length) return NextResponse.json({ error: "Evidence submission is available only to deposited members before the deadline." }, { status: 403 });
    const saved = await sql.query(
      "INSERT INTO evidence_submissions (commitment_id, member_id, evidence_url, note) VALUES ($1::uuid, $2::uuid, $3, $4) ON CONFLICT (member_id) DO UPDATE SET evidence_url = EXCLUDED.evidence_url, note = EXCLUDED.note, submitted_at = now(), review_status = 'pending' RETURNING id::text",
      [id, members[0].id, evidenceUrl, note],
    );
    await sql.query("UPDATE commitment_members SET completion_status = 'submitted' WHERE id = $1::uuid", [members[0].id]);
    await sql.query("INSERT INTO commitment_events (commitment_id, actor_id, event_type, details) VALUES ($1::uuid, $2::uuid, 'evidence.submitted', $3::jsonb)", [id, user.id, JSON.stringify({ submissionId: saved[0].id })]);
    return NextResponse.json({ ok: true, submissionId: saved[0].id });
  } catch (error) {
    console.error("evidence submission failed", error);
    return NextResponse.json({ error: "Could not submit your evidence." }, { status: 503 });
  }
}
