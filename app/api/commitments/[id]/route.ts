import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { networkConfig } from "@/lib/networks";
import { getSessionUser } from "@/lib/session";
import {Address, rpc} from "@stellar/stellar-sdk";
import { dailyProofCode } from "@/lib/proof-code";

export const runtime = "nodejs";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    const user = await getSessionUser(request);
    await getDb().query("UPDATE commitments SET status = 'review', updated_at = now() WHERE status IN ('open', 'locked') AND deadline <= now() AND settlement_tx_hash IS NULL");
    const rows = await getDb().query(
      "SELECT c.id::text, c.title, c.description, c.deadline, c.deposit_amount::text, c.token_contract, c.network, c.max_participants, c.min_participants, c.visibility, c.verification_method, c.review_period_hours, c.review_period_secs, c.template, c.duration_days, c.grace_days, c.daily_checkins, (c.is_demo OR c.id IN ('94a0669a-c5eb-461f-8aab-f4cdd953c3b2'::uuid, '9fd9c1fc-f955-4c86-b716-df84fdce15f3'::uuid)) AS is_demo, c.status, CASE WHEN c.creator_id = $2::uuid AND c.visibility = 'link' THEN c.invite_code ELSE NULL END AS invite_code, c.creator_id::text, c.contract_id, c.contract_deploy_tx_hash, c.settlement_tx_hash, c.created_at, COUNT(m.id)::int AS member_count, COUNT(m.id) FILTER (WHERE m.deposit_status IN ('confirmed', 'refunded', 'forfeited'))::int AS funded_count, BOOL_OR(m.user_id = $2::uuid) AS joined FROM commitments c LEFT JOIN commitment_members m ON m.commitment_id = c.id WHERE c.id = $1::uuid GROUP BY c.id LIMIT 1",
      [id, user?.id ?? "00000000-0000-0000-0000-000000000000"],
    );
    if (!rows.length) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    const inviteCode = request.nextUrl.searchParams.get("code");
    if (!rows[0].joined && rows[0].visibility === "link" && inviteCode !== rows[0].invite_code) {
      // Link-only groups are not listed publicly and the code is never
      // returned to non-creators, so knowing the commitment id is not enough.
      const shared = inviteCode ? await getDb().query(
        "SELECT id FROM commitments WHERE id = $1::uuid AND invite_code = $2 AND visibility = 'link' LIMIT 1",
        [id, inviteCode],
      ) : [];
      if (!shared.length) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    }
    if (rows[0].visibility === "invite_only" && !rows[0].joined) {
      const validInvite = inviteCode ? await getDb().query(
        "SELECT id FROM commitment_invites WHERE commitment_id = $1::uuid AND invite_code = $2 AND used_count < max_uses AND (expires_at IS NULL OR expires_at > now()) LIMIT 1",
        [id, inviteCode],
      ) : [];
      if (!validInvite.length) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    }
    const members = await getDb().query(
      "SELECT m.id::text, m.user_id::text, CASE WHEN c.creator_id = $2::uuid THEN u.wallet_address ELSE NULL END AS wallet_address, u.display_name, m.role, m.deposit_status, m.deposit_tx_hash, m.completion_status, m.joined_at, EXISTS (SELECT 1 FROM evidence_submissions e JOIN commitment_events ce ON ce.commitment_id = c.id WHERE e.member_id = m.id AND ce.event_type = 'evidence.appealed' AND ce.details->>'submissionId' = e.id::text) AS appeal_used FROM commitment_members m JOIN users u ON u.id = m.user_id JOIN commitments c ON c.id = m.commitment_id WHERE m.commitment_id = $1::uuid ORDER BY m.joined_at ASC",
      [id, user?.id ?? "00000000-0000-0000-0000-000000000000"],
    );
    const evidence = user ? await getDb().query(
      "SELECT e.id::text, e.member_id::text, e.evidence_url, e.note, e.review_status, e.submitted_at, m.user_id::text AS submitter_id, u.display_name, u.wallet_address AS submitter_wallet_address, (SELECT COUNT(*)::int FROM verification_reviews vr WHERE vr.submission_id = e.id AND vr.decision = 'approve') AS approvals, (SELECT COUNT(*)::int FROM verification_reviews vr WHERE vr.submission_id = e.id AND vr.decision = 'reject') AS rejections, EXISTS (SELECT 1 FROM verification_reviews vr WHERE vr.submission_id = e.id AND vr.reviewer_id = $2::uuid) AS reviewed_by_me FROM evidence_submissions e JOIN commitment_members m ON m.id = e.member_id JOIN users u ON u.id = m.user_id WHERE e.commitment_id = $1::uuid AND EXISTS (SELECT 1 FROM commitment_members reviewer WHERE reviewer.commitment_id = $1::uuid AND reviewer.user_id = $2::uuid AND reviewer.deposit_status IN ('confirmed', 'refunded', 'forfeited')) ORDER BY e.submitted_at DESC",
      [id, user.id],
    ) : [];
    let registrationStatus = false;
    let registeredCount = 0;
    if (rows[0].contract_id) {
      try {
        const cfg = networkConfig(rows[0].network); const server = new rpc.Server(cfg.rpcUrl);
        const count = await server.queryContract(rows[0].contract_id, "registered_count", {}, cfg.passphrase);
        if (user && rows[0].joined) {
          const registration = await server.queryContract(rows[0].contract_id, "is_registered", { participant: new Address(user.wallet_address) }, cfg.passphrase);
          registrationStatus = registration.result === true;
        }
        registeredCount = Number(count.result ?? 0);
      } catch {
        registrationStatus = false;
        registeredCount = 0;
      }
    }
    const payouts = user ? await getDb().query(
      "SELECT payout_type, amount::text, status FROM payout_records WHERE commitment_id = $1::uuid AND user_id = $2::uuid ORDER BY created_at ASC",
      [id, user.id],
    ) : [];
    const checkins = user && rows[0].joined ? await getDb().query(
      "SELECT dc.id::text, dc.member_id::text, dc.checkin_date::text, dc.proof_code, dc.evidence_url, dc.note, dc.created_at, u.display_name FROM daily_checkins dc JOIN commitment_members m ON m.id = dc.member_id JOIN users u ON u.id = m.user_id WHERE dc.commitment_id = $1::uuid AND EXISTS (SELECT 1 FROM commitment_members viewer WHERE viewer.commitment_id = $1::uuid AND viewer.user_id = $2::uuid AND viewer.deposit_status IN ('confirmed', 'refunded', 'forfeited')) ORDER BY dc.checkin_date DESC, dc.created_at DESC LIMIT 200",
      [id, user.id],
    ) : [];
    // Public groups show a check-in summary (date + verification only, no
    // evidence links or notes) so visitors can see daily proof happening.
    const checkinSummary = rows[0].visibility === "public" ? await getDb().query(
      "SELECT dc.checkin_date::text, dc.verification_status, u.display_name FROM daily_checkins dc JOIN commitment_members m ON m.id = dc.member_id JOIN users u ON u.id = m.user_id WHERE dc.commitment_id = $1::uuid ORDER BY dc.checkin_date DESC, dc.created_at DESC LIMIT 90",
      [id],
    ).catch(() => []) : [];
    const myMember = user ? members.find((member: Record<string, unknown>) => member.user_id === user.id) : null;
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
    const todayProofCode = myMember ? dailyProofCode(id, myMember.id, today) : null;
    return NextResponse.json({ commitment: rows[0], members, evidence, checkins, checkinSummary, todayProofCode, payouts, registrationStatus, registeredCount, currentUser: user ? { id: user.id, address: user.wallet_address } : null });
  } catch (error) {
    console.error("commitment detail failed", error);
    return NextResponse.json({ error: "Could not load this commitment." }, { status: 503 });
  }
}
