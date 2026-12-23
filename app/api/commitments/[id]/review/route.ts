import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { withinRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    if (!(await withinRateLimit(request, user.id, "review_evidence", 30, 3600))) {
      return NextResponse.json({ error: "Too many requests. Please wait and try again." }, { status: 429 });
    }
    const { id } = await context.params;
    const body = await request.json();
    const submissionId = String(body.submissionId ?? "");
    const decision = body.decision === "approve" ? "approve" : body.decision === "reject" ? "reject" : "";
    const note = String(body.note ?? "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f-]{36}$/i.test(submissionId) || !decision) return NextResponse.json({ error: "Invalid review request." }, { status: 400 });
    if (note.length > 500) return NextResponse.json({ error: "Your review note must be 500 characters or fewer." }, { status: 400 });
    const sql = getDb();
    const rows = await sql.query(
      "SELECT e.id::text, e.member_id::text, e.review_status, c.verification_method, c.deadline, c.review_period_hours, c.status, c.settlement_tx_hash, c.creator_id::text AS creator_id, submitter.user_id::text AS submitter_user_id, reviewer.role AS reviewer_role, reviewer.deposit_status AS reviewer_deposit_status, (SELECT COUNT(*)::int FROM commitment_members x WHERE x.commitment_id = c.id AND x.deposit_status = 'confirmed') AS member_count FROM evidence_submissions e JOIN commitment_members submitter ON submitter.id = e.member_id JOIN commitments c ON c.id = e.commitment_id JOIN commitment_members reviewer ON reviewer.commitment_id = c.id AND reviewer.user_id = $3::uuid WHERE e.id = $2::uuid AND c.id = $1::uuid LIMIT 1",
      [id, submissionId, user.id],
    );
    const item = rows[0];
    if (!item) return NextResponse.json({ error: "Submission not found or you are not part of this group." }, { status: 404 });
    if (item.settlement_tx_hash || !["open", "locked", "review"].includes(item.status)) {
      return NextResponse.json({ error: "This commitment is no longer accepting evidence reviews." }, { status: 409 });
    }
    if (item.submitter_user_id === user.id) return NextResponse.json({ error: "You cannot review your own submission." }, { status: 403 });
    const organiserReview = item.verification_method === "organizer" && item.reviewer_role === "organizer" && item.submitter_user_id !== item.creator_id;
    if (item.reviewer_deposit_status !== "confirmed" && !organiserReview) return NextResponse.json({ error: "Only deposited group members can review evidence." }, { status: 403 });
    const reviewOpens = new Date(item.deadline).getTime();
    const reviewCloses = reviewOpens + Number(item.review_period_hours) * 3_600_000;
    if (Date.now() < reviewOpens || Date.now() > reviewCloses) return NextResponse.json({ error: "The evidence review window is not open." }, { status: 409 });
    if (item.review_status !== "pending") return NextResponse.json({ error: "This submission has already been reviewed." }, { status: 409 });
    if (item.verification_method === "organizer" && item.submitter_user_id !== item.creator_id && item.reviewer_role !== "organizer") {
      return NextResponse.json({ error: "Only the organiser can review other members' submissions." }, { status: 403 });
    }
    await sql.query("INSERT INTO verification_reviews (submission_id, reviewer_id, decision, note) VALUES ($1::uuid, $2::uuid, $3, $4)", [submissionId, user.id, decision, note || null]);
    const counts = await sql.query(
      "SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE decision = 'approve')::int AS approvals, COUNT(*) FILTER (WHERE decision = 'reject')::int AS rejections FROM verification_reviews WHERE submission_id = $1::uuid",
      [submissionId],
    );
    const total = Number(counts[0].total);
    const approvals = Number(counts[0].approvals);
    const rejections = Number(counts[0].rejections);
    const organiserReviewsMember = item.verification_method === "organizer" && item.submitter_user_id !== item.creator_id;
    const quorum = organiserReviewsMember ? 1 : Math.floor((Number(item.member_count) - 1) / 2) + 1;
    if (total >= quorum) {
      const result = approvals > rejections ? "approved" : "rejected";
      await sql.query("UPDATE evidence_submissions SET review_status = $1 WHERE id = $2::uuid", [result, submissionId]);
      await sql.query("UPDATE commitment_members SET completion_status = $1 WHERE id = $2::uuid", [result, item.member_id]);
    }
    await sql.query("INSERT INTO commitment_events (commitment_id, actor_id, event_type, details) VALUES ($1::uuid, $2::uuid, 'evidence.reviewed', $3::jsonb)", [id, user.id, JSON.stringify({ submissionId, decision, totalReviews: total, quorum })]);
    return NextResponse.json({ ok: true, totalReviews: total, quorum, finalized: total >= quorum, result: total >= quorum ? (approvals > rejections ? "approved" : "rejected") : "pending" });
  } catch (error) {
    console.error("evidence review failed", error);
    return NextResponse.json({ error: "Could not record your review. You may have already reviewed this submission." }, { status: 409 });
  }
}
