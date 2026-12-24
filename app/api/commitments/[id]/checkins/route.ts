import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { withinRateLimit } from "@/lib/rate-limit";
import { dailyProofCode, sha256Hex } from "@/lib/proof-code";
import { verifyGithubProof } from "@/lib/github-proof";

export const runtime = "nodejs";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    if (!(await withinRateLimit(request, user.id, "daily_checkin", 20, 3600))) {
      return NextResponse.json({ error: "Too many check-in attempts. Please wait and try again." }, { status: 429 });
    }
    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    const body = await request.json();
    const evidenceUrl = String(body.evidenceUrl ?? "").trim();
    const note = String(body.note ?? "").trim();
    let url: URL;
    try { url = new URL(evidenceUrl); } catch { return NextResponse.json({ error: "Enter a valid HTTPS proof link." }, { status: 400 }); }
    if (url.protocol !== "https:") return NextResponse.json({ error: "Proof links must use HTTPS." }, { status: 400 });
    if (note.length > 500) return NextResponse.json({ error: "Your note must be 500 characters or fewer." }, { status: 400 });

    const sql = getDb();
    const rows = await sql.query(
      "SELECT c.deadline, c.status, c.daily_checkins, c.duration_days, c.grace_days, c.template, c.title, m.id::text AS member_id FROM commitments c JOIN commitment_members m ON m.commitment_id = c.id WHERE c.id = $1::uuid AND m.user_id = $2::uuid AND m.deposit_status = 'confirmed' LIMIT 1",
      [id, user.id],
    );
    const item = rows[0];
    if (!item) return NextResponse.json({ error: "Daily check-ins are available only to deposited members." }, { status: 403 });
    if (!item.daily_checkins) return NextResponse.json({ error: "Daily check-ins are not enabled for this group." }, { status: 409 });
    if (!["open", "locked"].includes(item.status)) {
      return NextResponse.json({ error: "This commitment is no longer accepting daily check-ins." }, { status: 409 });
    }
    if (Date.now() >= new Date(item.deadline).getTime()) {
      return NextResponse.json({ error: "The commitment deadline has passed." }, { status: 409 });
    }

    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
    const proofCode = dailyProofCode(id, item.member_id, today);
    if (!note.toUpperCase().includes(proofCode)) {
      return NextResponse.json({ error: `Include today's proof code ${proofCode} in your note and in your photo/video proof.` }, { status: 400 });
    }
    // Build-in-public groups get objective GitHub verification: a commit/PR
    // proof must exist and be fresh. Other links stay peer-reviewed.
    let verificationStatus = "peer_review";
    let verificationDetail: string | null = null;
    if (item.template === "build_in_public") {
      const proof = await verifyGithubProof(evidenceUrl);
      if (proof.status === "rejected") {
        return NextResponse.json({ error: proof.reason }, { status: 400 });
      }
      if (proof.status === "verified") {
        verificationStatus = "github_verified";
        verificationDetail = `${proof.ref?.kind} ${proof.activityAt ?? ""}`.trim();
      }
    }
    const evidenceHash = sha256Hex(`${id}:${item.member_id}:${today}:${evidenceUrl}`);
    let saved;
    try {
      saved = await sql.query(
        "INSERT INTO daily_checkins (commitment_id, member_id, checkin_date, proof_code, evidence_url, evidence_hash, note, verification_status, verification_detail) VALUES ($1::uuid, $2::uuid, $3::date, $4, $5, $6, $7, $8, $9) ON CONFLICT (member_id, checkin_date) DO UPDATE SET proof_code = EXCLUDED.proof_code, evidence_url = EXCLUDED.evidence_url, evidence_hash = EXCLUDED.evidence_hash, note = EXCLUDED.note, verification_status = EXCLUDED.verification_status, verification_detail = EXCLUDED.verification_detail RETURNING id::text",
        [id, item.member_id, today, proofCode, evidenceUrl, evidenceHash, note, verificationStatus, verificationDetail],
      );
    } catch (error) {
      // Keep older databases usable only when the v3 verification columns
      // are the missing piece. Do not hide unrelated database failures.
      if ((error as { code?: string })?.code !== "42703") throw error;
      saved = await sql.query(
        "INSERT INTO daily_checkins (commitment_id, member_id, checkin_date, proof_code, evidence_url, evidence_hash, note) VALUES ($1::uuid, $2::uuid, $3::date, $4, $5, $6, $7) ON CONFLICT (member_id, checkin_date) DO UPDATE SET proof_code = EXCLUDED.proof_code, evidence_url = EXCLUDED.evidence_url, evidence_hash = EXCLUDED.evidence_hash, note = EXCLUDED.note RETURNING id::text",
        [id, item.member_id, today, proofCode, evidenceUrl, evidenceHash, note],
      );
    }
    const counts = await sql.query(
      "SELECT COUNT(*)::int AS count FROM daily_checkins WHERE member_id = $1::uuid",
      [item.member_id],
    );
    await sql.query(
      "INSERT INTO commitment_events (commitment_id, actor_id, event_type, details) VALUES ($1::uuid, $2::uuid, 'checkin.submitted', $3::jsonb)",
      [id, user.id, JSON.stringify({ checkinId: saved[0].id, date: today, proofCode })],
    );
    return NextResponse.json({
      ok: true,
      checkinId: saved[0].id,
      date: today,
      proofCode,
      checkinCount: Number(counts[0].count),
      requiredCheckins: Math.max(1, Number(item.duration_days) - Number(item.grace_days)),
      verificationStatus,
    });
  } catch (error) {
    console.error("daily check-in failed", error);
    return NextResponse.json({ error: "Could not save today's check-in. The same proof link cannot be reused." }, { status: 409 });
  }
}
