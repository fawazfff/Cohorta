import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
export const runtime = "nodejs";

export async function GET(_request: NextRequest, context: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await context.params;
    if (!/^[a-f0-9]{16,32}$/i.test(code)) return NextResponse.json({ error: "Invitation not found." }, { status: 404 });
    const rows = await getDb().query(
      "SELECT c.id::text, c.title, c.description, c.deadline, c.deposit_amount::text, c.max_participants, c.min_participants, c_count.member_count, c.visibility, c.verification_method, c.status, 'shared' AS invitation_type FROM commitments c LEFT JOIN LATERAL (SELECT COUNT(*)::int AS member_count FROM commitment_members m WHERE m.commitment_id = c.id) c_count ON true WHERE c.invite_code = $1 AND c.visibility = 'link' AND c.status IN ('open','locked') AND c.deadline > now() UNION ALL SELECT c.id::text, c.title, c.description, c.deadline, c.deposit_amount::text, c.max_participants, c.min_participants, c_count.member_count, c.visibility, c.verification_method, c.status, 'personal' AS invitation_type FROM commitment_invites ci JOIN commitments c ON c.id = ci.commitment_id LEFT JOIN LATERAL (SELECT COUNT(*)::int AS member_count FROM commitment_members m WHERE m.commitment_id = c.id) c_count ON true WHERE ci.invite_code = $1 AND ci.used_count < ci.max_uses AND (ci.expires_at IS NULL OR ci.expires_at > now()) AND c.visibility = 'invite_only' AND c.status IN ('open','locked') AND c.deadline > now() LIMIT 1",
      [code],
    );
    if (!rows.length) return NextResponse.json({ error: "This invitation is invalid, expired, or already used." }, { status: 404 });
    return NextResponse.json({ commitment: rows[0] });
  } catch (error) {
    console.error("invite lookup failed", error);
    return NextResponse.json({ error: "Could not open invitation." }, { status: 503 });
  }
}
