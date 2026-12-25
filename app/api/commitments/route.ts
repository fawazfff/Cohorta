import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { withinRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
import { mainnetCreationEnabled, MAINNET_GATE_MESSAGE, networkConfig, parseNetwork, parseNetworkParam } from "@/lib/networks";

export async function GET(request: NextRequest) {
  try {
    const scope = request.nextUrl.searchParams.get("scope");
    const parsedNetwork = parseNetworkParam(request.nextUrl.searchParams.get("network"));
    if (parsedNetwork === null) return NextResponse.json({ error: "Unknown network. Use network=testnet or network=mainnet." }, { status: 400 });
    const networkFilter = networkConfig(parsedNetwork).dbValue;
    const user = scope === "mine" ? await getSessionUser(request) : null;
    if (scope === "mine" && !user) return NextResponse.json({ error: "Connect your wallet first." }, { status: 401 });
    const sql = getDb();
    await sql.query("UPDATE commitments SET status = 'review', updated_at = now() WHERE status IN ('open', 'locked') AND deadline <= now() AND settlement_tx_hash IS NULL");
    const query = scope === "mine"
      ? "SELECT c.id::text, c.title, c.description, c.deadline, c.deposit_amount::text, c.max_participants, c.min_participants, c.visibility, c.verification_method, c.status, CASE WHEN c.creator_id = $1::uuid AND c.visibility = 'link' THEN c.invite_code ELSE NULL END AS invite_code, c.template, c.duration_days, c.grace_days, c.daily_checkins, (c.is_demo OR c.id IN ('94a0669a-c5eb-461f-8aab-f4cdd953c3b2'::uuid, '9fd9c1fc-f955-4c86-b716-df84fdce15f3'::uuid)) AS is_demo, c.review_period_secs, c.network, c.created_at, COUNT(m.id)::int AS member_count, COUNT(m.id) FILTER (WHERE m.deposit_status = 'confirmed')::int AS funded_count, BOOL_OR(m.user_id = $1::uuid) AS joined FROM commitments c LEFT JOIN commitment_members m ON m.commitment_id = c.id WHERE EXISTS (SELECT 1 FROM commitment_members mine WHERE mine.commitment_id = c.id AND mine.user_id = $1::uuid) GROUP BY c.id ORDER BY c.created_at DESC LIMIT 100"
      : "SELECT c.id::text, c.title, c.description, c.deadline, c.deposit_amount::text, c.max_participants, c.min_participants, c.visibility, c.verification_method, c.status, NULL AS invite_code, c.template, c.duration_days, c.grace_days, c.daily_checkins, (c.is_demo OR c.id IN ('94a0669a-c5eb-461f-8aab-f4cdd953c3b2'::uuid, '9fd9c1fc-f955-4c86-b716-df84fdce15f3'::uuid)) AS is_demo, c.review_period_secs, c.network, c.created_at, COUNT(m.id)::int AS member_count, COUNT(m.id) FILTER (WHERE m.deposit_status = 'confirmed')::int AS funded_count, false AS joined FROM commitments c LEFT JOIN commitment_members m ON m.commitment_id = c.id WHERE c.network = $1 AND c.visibility = 'public' AND c.status IN ('open', 'locked', 'review') AND c.deadline > now() AND c.id <> '9fd9c1fc-f955-4c86-b716-df84fdce15f3'::uuid /* retired duplicate seed excluded from Explore, canonical demo kept */ GROUP BY c.id ORDER BY c.created_at DESC LIMIT 100";
    const rows = await sql.query(query, scope === "mine" ? [user!.id] : [networkFilter]);
    return NextResponse.json({ commitments: rows });
  } catch (error) {
    console.error("commitment list failed", error);
    return NextResponse.json({ error: "Could not load commitments." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "Connect and verify your wallet before creating a commitment." }, { status: 401 });
    if (!(await withinRateLimit(request, user.id, "create_commitment", 5, 3600))) {
      return NextResponse.json({ error: "Too many requests. Please wait and try again." }, { status: 429 });
    }
    const parsed = await request.json().catch(() => null);
    if (!parsed || typeof parsed !== "object") return NextResponse.json({ error: "Send the commitment details as JSON." }, { status: 400 });
    const body = parsed;
    const title = String(body.title ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim();
    const description = String(body.description ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").trim();
    const deadline = new Date(String(body.deadline ?? ""));
    const amount = Number(body.depositAmount);
    const maxParticipants = Number(body.maxParticipants);
    const minParticipants = Number(body.minParticipants ?? 2);
    const visibility = ["public", "link", "invite_only"].includes(body.visibility) ? body.visibility : "invite_only";
    const verificationMethod = "peer_vote";
    const template = ["custom", "build_in_public", "study_logbook", "fitness", "demo"].includes(body.template) ? body.template : "custom";
    const isDemo = template === "demo";
    const network = isDemo ? "testnet" : parseNetwork(body.network);
    if (network === "mainnet" && !mainnetCreationEnabled()) {
      return NextResponse.json({ error: MAINNET_GATE_MESSAGE }, { status: 403 });
    }
    const cfg = networkConfig(network);
    const durationDays = Number(body.durationDays ?? (isDemo ? 1 : 7));
    const graceDays = Number(body.graceDays ?? 1);
    const dailyCheckins = body.dailyCheckins !== false;
    const reviewPeriodRaw = Number(body.reviewPeriodSecs ?? 86400);
    const reviewPeriodSecs = isDemo ? 300 : Math.min(604800, Math.max(3600, Number.isInteger(reviewPeriodRaw) ? reviewPeriodRaw : 86400));

    if (title.length < 4 || title.length > 80) return NextResponse.json({ error: "Title must be between 4 and 80 characters." }, { status: 400 });
    if (description.length < 8 || description.length > 800) return NextResponse.json({ error: "Description must be between 8 and 800 characters." }, { status: 400 });
    if (!Number.isFinite(amount) || amount < 0.0000001 || amount > 1000) return NextResponse.json({ error: `Deposit must be between 0 and 1,000 ${network === "mainnet" ? "USDC" : "test USDC"}.` }, { status: 400 });
    if (!Number.isInteger(maxParticipants) || maxParticipants < 2 || maxParticipants > 20) return NextResponse.json({ error: "Group size must be between 2 and 20 people." }, { status: 400 });
    if (!Number.isInteger(minParticipants) || minParticipants < 2 || minParticipants > maxParticipants) return NextResponse.json({ error: "Minimum group size must be at least 2 and no higher than the group cap." }, { status: 400 });
    if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 90) return NextResponse.json({ error: "Duration must be between 1 and 90 days." }, { status: 400 });
    if (!Number.isInteger(graceDays) || graceDays < 0 || graceDays > Math.min(14, durationDays - 1)) return NextResponse.json({ error: "Grace days must leave at least one required check-in day." }, { status: 400 });
    const minimumLeadMs = isDemo ? 5 * 60000 : 3600000;
    if (Number.isNaN(deadline.getTime()) || deadline.getTime() < Date.now() + minimumLeadMs || deadline.getTime() > Date.now() + 90 * 86400000) {
      return NextResponse.json({ error: isDemo ? "Demo deadline must be at least five minutes from now." : "Choose a deadline at least one hour from now and within 90 days." }, { status: 400 });
    }

    if (dailyCheckins && !isDemo) {
      const required = durationDays - graceDays;
      const daysAvailable = Math.ceil((deadline.getTime() - Date.now()) / 86400000);
      if (daysAvailable < required) return NextResponse.json({ error: `This plan needs ${required} daily check-ins but the deadline only leaves ${daysAvailable} day(s). Move the deadline or reduce duration/grace.` }, { status: 400 });
    }
    const tokenContract = cfg.usdcContract;
    // Create the commitment, organiser membership and audit event in one SQL
    // statement so an interrupted request cannot leave a half-created group.
    const rows = await getDb().query(
      "WITH created AS (INSERT INTO commitments (creator_id, title, description, deadline, deposit_amount, token_contract, network, max_participants, min_participants, visibility, verification_method, review_period_hours, review_period_secs, template, duration_days, grace_days, daily_checkins, is_demo, status) VALUES ($1::uuid, $2, $3, $4, $5, $6, $17, $7, $8, $9, $10, 24, $11, $12, $13, $14, $15, $16, 'open') RETURNING id, invite_code), organiser AS (INSERT INTO commitment_members (commitment_id, user_id, role, deposit_status) SELECT id, $1::uuid, 'organizer', 'pending' FROM created RETURNING commitment_id), event AS (INSERT INTO commitment_events (commitment_id, actor_id, event_type, details) SELECT created.id, $1::uuid, 'commitment.created', jsonb_build_object('title', $2::text, 'minParticipants', $8::int, 'maxParticipants', $7::int, 'amount', $5::numeric, 'visibility', $9::text, 'network', $17::text) FROM created JOIN organiser ON organiser.commitment_id = created.id RETURNING commitment_id) SELECT created.id::text, created.invite_code FROM created JOIN organiser ON organiser.commitment_id = created.id JOIN event ON event.commitment_id = created.id",
      [user.id, title, description, deadline.toISOString(), amount.toFixed(7), tokenContract, maxParticipants, minParticipants, visibility, verificationMethod, reviewPeriodSecs, template, durationDays, graceDays, dailyCheckins, isDemo, cfg.dbValue],
    );
    if (!rows.length) throw new Error("Commitment creation did not complete.");
    const commitment = rows[0];
    return NextResponse.json({
      commitmentId: commitment.id, inviteCode: visibility === "link" ? commitment.invite_code : null,
      inviteUrl: visibility === "link" ? "/join/" + commitment.invite_code : null, depositStatus: "pending",
      message: `Commitment saved on ${cfg.label}. Deposits stay disabled until escrow is deployed and verified.`, network,
    }, { status: 201 });
  } catch (error) {
    console.error("commitment create failed", error);
    return NextResponse.json({ error: "Could not create this commitment." }, { status: 503 });
  }
}
