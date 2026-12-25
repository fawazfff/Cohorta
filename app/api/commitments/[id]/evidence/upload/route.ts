import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { withinRateLimit } from "@/lib/rate-limit";
import { createEvidenceUploadUrl, ensureEvidenceBucketCors, safeEvidenceFilename } from "@/lib/evidence-storage";

export const runtime = "nodejs";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "video/mp4", "application/pdf"]);
const MAX_BYTES = 20 * 1024 * 1024;

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    if (!(await withinRateLimit(request, user.id, "evidence_upload_url", 10, 3600))) {
      return NextResponse.json({ error: "Too many upload requests. Please wait and try again." }, { status: 429 });
    }
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    const body = await request.json();
    const filename = safeEvidenceFilename(String(body.filename ?? ""));
    const contentType = String(body.contentType ?? "").toLowerCase();
    const size = Number(body.size);
    const appeal = body.appeal === true;
    if (!ALLOWED_TYPES.has(contentType)) return NextResponse.json({ error: "Upload a JPG, PNG, WebP, MP4 or PDF file." }, { status: 415 });
    if (!Number.isSafeInteger(size) || size < 1 || size > MAX_BYTES) return NextResponse.json({ error: "Evidence files must be between 1 byte and 20 MB." }, { status: 413 });
    const rows = await getDb().query(
      "SELECT c.status, c.deadline, c.review_period_hours, c.review_period_secs, c.settlement_tx_hash, m.completion_status FROM commitments c JOIN commitment_members m ON m.commitment_id = c.id WHERE c.id = $1::uuid AND m.user_id = $2::uuid AND m.deposit_status = 'confirmed' LIMIT 1",
      [id, user.id],
    );
    if (!rows.length) return NextResponse.json({ error: "Only deposited members can upload evidence." }, { status: 403 });
    const deadline = new Date(rows[0].deadline).getTime();
    const now = Date.now();
    const reviewCloses = deadline + Number(rows[0].review_period_secs ?? Number(rows[0].review_period_hours) * 3600) * 1000;
    const allowed = appeal
      ? rows[0].completion_status === "rejected" && now >= deadline && now <= reviewCloses && !rows[0].settlement_tx_hash && ["open", "locked", "review"].includes(rows[0].status)
      : ["open", "locked"].includes(rows[0].status) && now <= deadline;
    if (!allowed) {
      return NextResponse.json({ error: appeal ? "The appeal window is not open." : "Only deposited members can upload evidence before the deadline." }, { status: 403 });
    }
    const objectKey = "commitments/" + id + "/" + user.id + "/" + randomUUID() + "-" + filename;
    await ensureEvidenceBucketCors();
    const uploadUrl = await createEvidenceUploadUrl(objectKey, contentType, size);
    return NextResponse.json({ uploadUrl, objectKey, contentType, expiresIn: 600 });
  } catch (error) {
    console.error("evidence upload URL failed", error);
    return NextResponse.json({ error: "Could not prepare the evidence upload." }, { status: 503 });
  }
}
