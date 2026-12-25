import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { networkConfig } from "@/lib/networks";
import { getSessionUser } from "@/lib/session";
import { withinRateLimit } from "@/lib/rate-limit";
import {Address, rpc} from "@stellar/stellar-sdk";
import { hasContractEvent } from "@/lib/stellar-events";
import { verifyEvidenceObject, deleteEvidenceObject } from "@/lib/evidence-storage";
import { sha256Hex } from "@/lib/proof-code";
import { requiredCheckins } from "@/lib/cohorta-rules";
import { notifyCommitmentMembers } from "@/lib/notifications";

export const runtime = "nodejs";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    if (!(await withinRateLimit(request, user.id, "submit_evidence", 10, 3600))) {
      return NextResponse.json({ error: "Too many requests. Please wait and try again." }, { status: 429 });
    }
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    const body = await request.json();
    const evidenceUrl = String(body.evidenceUrl ?? "").trim();
    const objectKey = String(body.objectKey ?? "").trim();
    const appeal = body.appeal === true;
    const completionTxHash = String(body.completionTxHash ?? "").toLowerCase();
    const claimedEvidenceHash = String(body.evidenceHash ?? "").toLowerCase();
    let computedEvidenceHash = "";
    if (Boolean(evidenceUrl) === Boolean(objectKey)) return NextResponse.json({ error: "Provide one evidence link or one uploaded file." }, { status: 400 });
    if (objectKey) {
      if (!objectKey.startsWith("commitments/" + id + "/" + user.id + "/") || objectKey.includes("..") || objectKey.startsWith("/")) {
        return NextResponse.json({ error: "That evidence upload does not belong to your wallet or this commitment." }, { status: 403 });
      }
      const inspected = await verifyEvidenceObject(objectKey);
      if (inspected.size < 1 || inspected.size > 20 * 1024 * 1024) {
        await deleteEvidenceObject(objectKey).catch(() => undefined);
        return NextResponse.json({ error: "Evidence files must be between 1 byte and 20 MB." }, { status: 413 });
      }
      if (!inspected.validType || !inspected.sha256) {
        await deleteEvidenceObject(objectKey).catch(() => undefined);
        return NextResponse.json({ error: "The uploaded file content does not match an accepted JPG, PNG, WebP, MP4 or PDF type." }, { status: 415 });
      }
      computedEvidenceHash = inspected.sha256;
    }
    const note = String(body.note ?? "").trim();
    if (evidenceUrl) {
      let url: URL;
      try { url = new URL(evidenceUrl); } catch { return NextResponse.json({ error: "Enter a valid evidence link." }, { status: 400 }); }
      if (url.protocol !== "https:") return NextResponse.json({ error: "Evidence links must use HTTPS." }, { status: 400 });
    }
    if (note.length > 500) return NextResponse.json({ error: "Your note must be 500 characters or fewer." }, { status: 400 });
    if (evidenceUrl) computedEvidenceHash = sha256Hex(`${id}:${user.id}:${evidenceUrl}:${note}`);
    if (!/^[0-9a-f]{64}$/.test(claimedEvidenceHash) || claimedEvidenceHash !== computedEvidenceHash) {
      return NextResponse.json({ error: "The evidence hash does not match the submitted evidence." }, { status: 400 });
    }
    const sql = getDb();
    const commitmentRows = await sql.query("SELECT network, deadline, status, review_period_hours, review_period_secs, daily_checkins, duration_days, grace_days, settlement_tx_hash, contract_id FROM commitments WHERE id = $1::uuid LIMIT 1", [id]);
    if (!commitmentRows.length) return NextResponse.json({ error: "Commitment not found." }, { status: 404 });
    const deadline = new Date(commitmentRows[0].deadline).getTime();
    const reviewCloses = deadline + Number(commitmentRows[0].review_period_secs ?? Number(commitmentRows[0].review_period_hours) * 3600) * 1000;
    const now = Date.now();
    const members = await sql.query(
      "SELECT m.id::text, m.completion_status FROM commitment_members m WHERE m.commitment_id = $1::uuid AND m.user_id = $2::uuid AND m.deposit_status = 'confirmed' LIMIT 1",
      [id, user.id],
    );
    if (!members.length) return NextResponse.json({ error: "Evidence submission is available only to deposited members." }, { status: 403 });
    if (!appeal && commitmentRows[0].daily_checkins) {
      const checkinRows = await sql.query("SELECT COUNT(*)::int AS count FROM daily_checkins WHERE member_id = $1::uuid", [members[0].id]);
      const needed = requiredCheckins(Number(commitmentRows[0].duration_days), Number(commitmentRows[0].grace_days));
      if (Number(checkinRows[0].count) < needed) {
        return NextResponse.json({ error: `You have ${Number(checkinRows[0].count)} of ${needed} required daily check-ins. Complete the daily proof before final evidence.` }, { status: 409 });
      }
    }
    if (!/^[0-9a-f]{64}$/.test(completionTxHash) || !commitmentRows[0].contract_id) {
      return NextResponse.json({ error: "A confirmed on-chain completion record is required." }, { status: 400 });
    }
    const cfg = networkConfig(commitmentRows[0].network); const rpcServer = new rpc.Server(cfg.rpcUrl);
    const completionTransaction = await rpcServer.getTransaction(completionTxHash);
    if (completionTransaction.status !== "SUCCESS" || completionTransaction.txHash.toLowerCase() !== completionTxHash ||
      !hasContractEvent(completionTransaction, String(commitmentRows[0].contract_id), "escrow_completion_submitted", [user.wallet_address])) {
      return NextResponse.json({ error: "The completion record is not confirmed by this escrow contract." }, { status: 409 });
    }
    const completionRound = await rpcServer.queryContract(String(commitmentRows[0].contract_id), "completion_round", {
      participant: new Address(user.wallet_address),
    }, cfg.passphrase);
    if (Number(completionRound.result) !== (appeal ? 2 : 1)) {
      return NextResponse.json({ error: "The on-chain completion round does not match this submission." }, { status: 409 });
    }
    const onChainHash = await rpcServer.queryContract(String(commitmentRows[0].contract_id), "evidence_hash", {
      participant: new Address(user.wallet_address),
    }, cfg.passphrase);
    const hashBytes = onChainHash.result as Uint8Array | number[] | null;
    const hashHex = hashBytes ? Array.from(hashBytes as Iterable<number>).map(byte => Number(byte).toString(16).padStart(2, "0")).join("") : "";
    if (hashHex !== computedEvidenceHash) {
      return NextResponse.json({ error: "The on-chain evidence hash does not match this submission." }, { status: 409 });
    }
    if (appeal) {
      if (members[0].completion_status !== "rejected" || now < deadline || now > reviewCloses || commitmentRows[0].settlement_tx_hash || !["open", "locked", "review"].includes(commitmentRows[0].status)) {
        return NextResponse.json({ error: "An appeal is available only after a rejection and before the review window closes." }, { status: 409 });
      }
      const existing = await sql.query("SELECT id::text FROM evidence_submissions WHERE member_id = $1::uuid LIMIT 1", [members[0].id]);
      if (!existing.length) return NextResponse.json({ error: "There is no rejected submission to appeal." }, { status: 409 });
      const previousAppeals = await sql.query(
        "SELECT COUNT(*)::int AS count FROM commitment_events WHERE commitment_id = $1::uuid AND event_type = 'evidence.appealed' AND details->>'submissionId' = $2",
        [id, existing[0].id],
      );
      if (Number(previousAppeals[0]?.count ?? 0) >= 1) return NextResponse.json({ error: "This submission has already used its appeal." }, { status: 409 });
      // Archive round 1 before it is replaced: previous evidence and every
      // vote stay readable in the event log for audit/appeal history.
      const archived = await sql.query(
        "SELECT e.evidence_url, e.object_key, e.evidence_hash, e.note, e.review_status, e.submitted_at, COALESCE(jsonb_agg(jsonb_build_object('reviewerId', r.reviewer_id::text, 'decision', r.decision, 'note', r.note, 'txHash', r.tx_hash, 'createdAt', r.created_at)) FILTER (WHERE r.id IS NOT NULL), '[]'::jsonb) AS reviews FROM evidence_submissions e LEFT JOIN verification_reviews r ON r.submission_id = e.id WHERE e.id = $1::uuid GROUP BY e.id",
        [existing[0].id],
      ).catch(() => []);
      if (archived.length) {
        await sql.query(
          "INSERT INTO commitment_events (commitment_id, actor_id, event_type, details) VALUES ($1::uuid, $2::uuid, 'evidence.archived', $3::jsonb)",
          [id, user.id, JSON.stringify({ submissionId: existing[0].id, round: 1, ...archived[0] })],
        ).catch(() => undefined);
      }
      await sql.query("DELETE FROM verification_reviews WHERE submission_id = $1::uuid", [existing[0].id]);
      if (["open", "locked"].includes(commitmentRows[0].status)) {
        await sql.query("UPDATE commitments SET status = 'review', updated_at = now() WHERE id = $1::uuid AND deadline <= now()", [id]);
      }
    } else if (!["open", "locked"].includes(commitmentRows[0].status) || now > deadline) {
      return NextResponse.json({ error: "The evidence submission deadline has passed." }, { status: 409 });
    }
    if (evidenceUrl) {
      const reused = await sql.query(
        "SELECT 1 FROM evidence_submissions WHERE commitment_id = $1::uuid AND member_id <> $2::uuid AND evidence_url = $3 LIMIT 1",
        [id, members[0].id, evidenceUrl],
      ).catch(() => []);
      if (reused.length) return NextResponse.json({ error: "That evidence link was already submitted by another member. Submit your own proof." }, { status: 409 });
    }
    const previousRows = await sql.query("SELECT object_key FROM evidence_submissions WHERE member_id = $1::uuid LIMIT 1", [members[0].id]);
    const previousObjectKey = previousRows[0]?.object_key;
    const saved = await sql.query(
      "INSERT INTO evidence_submissions (commitment_id, member_id, evidence_url, object_key, evidence_hash, note) VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6) ON CONFLICT (member_id) DO UPDATE SET evidence_url = EXCLUDED.evidence_url, object_key = EXCLUDED.object_key, evidence_hash = EXCLUDED.evidence_hash, note = EXCLUDED.note, submitted_at = now(), review_status = 'pending' RETURNING id::text",
      [id, members[0].id, objectKey ? "/api/evidence/" : evidenceUrl, objectKey || null, computedEvidenceHash, note],
    );
    if (objectKey) await sql.query("UPDATE evidence_submissions SET evidence_url = $1 WHERE id = $2::uuid", ["/api/evidence/" + saved[0].id, saved[0].id]);
    if (!appeal && typeof previousObjectKey === "string" && previousObjectKey && previousObjectKey !== objectKey) {
      await deleteEvidenceObject(previousObjectKey).catch((cause) => console.warn("old evidence object cleanup failed", cause));
    }
    await sql.query("UPDATE commitment_members SET completion_status = 'submitted' WHERE id = $1::uuid", [members[0].id]);
    await sql.query(
      "INSERT INTO commitment_events (commitment_id, actor_id, event_type, details) VALUES ($1::uuid, $2::uuid, $3, $4::jsonb)",
      [id, user.id, appeal ? "evidence.appealed" : "evidence.submitted", JSON.stringify({ submissionId: saved[0].id, evidenceHash: computedEvidenceHash })],
    );
    await notifyCommitmentMembers(sql, id, user.id, {
      kind: "vote_needed",
      title: "Evidence submitted — your vote is needed",
      body: "A group member submitted evidence. Review it and cast your peer vote before the review window closes.",
    });
    return NextResponse.json({ ok: true, submissionId: saved[0].id, appealed: appeal });
  } catch (error) {
    console.error("evidence submission failed", error);
    return NextResponse.json({ error: "Could not submit your evidence." }, { status: 503 });
  }
}
