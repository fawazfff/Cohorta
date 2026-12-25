import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { withinRateLimit } from "@/lib/rate-limit";
import { createEvidenceDownloadUrl } from "@/lib/evidence-storage";

export const runtime = "nodejs";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    if (!(await withinRateLimit(request, user.id, "download_evidence", 30, 60))) {
      return NextResponse.json({ error: "Too many requests. Please wait and try again." }, { status: 429 });
    }
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Evidence not found." }, { status: 404 });
    const rows = await getDb().query(
      "SELECT e.object_key FROM evidence_submissions e JOIN commitments c ON c.id = e.commitment_id WHERE e.id = $1::uuid AND EXISTS (SELECT 1 FROM commitment_members m WHERE m.commitment_id = c.id AND m.user_id = $2::uuid AND m.deposit_status IN ('confirmed', 'refunded', 'forfeited')) LIMIT 1",
      [id, user.id],
    );
    const key = rows[0]?.object_key;
    if (typeof key !== "string" || !key.startsWith("commitments/") || key.includes("..")) {
      return NextResponse.json({ error: "Evidence not found." }, { status: 404 });
    }
    const url = await createEvidenceDownloadUrl(key);
    return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("evidence download failed", error);
    return NextResponse.json({ error: "Could not open this evidence file." }, { status: 503 });
  }
}
