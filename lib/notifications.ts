// In-app notifications, with optional email via Resend.
// Everything here is fail-soft: if the notifications table has not been
// migrated yet, or RESEND_API_KEY is not set, the app keeps working and
// notifications simply do not persist / send.

type Sql = { query: (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]> };

export type NotificationKind = "checkin_due" | "evidence_submitted" | "vote_needed" | "settlement_ready";

export async function notifyUsers(
  sql: Sql,
  userIds: string[],
  input: { kind: NotificationKind; title: string; body: string; commitmentId?: string },
): Promise<void> {
  const unique = [...new Set(userIds.filter(Boolean))];
  if (!unique.length) return;
  try {
    for (const userId of unique) {
      await sql.query(
        "INSERT INTO notifications (user_id, commitment_id, kind, title, body) VALUES ($1::uuid, $2::uuid, $3, $4, $5)",
        [userId, input.commitmentId ?? null, input.kind, input.title, input.body],
      );
    }
  } catch (error) {
    console.warn("notifications table unavailable, skipping", error);
    return;
  }
  await sendEmailNotifications(sql, unique, input).catch(error =>
    console.warn("email notification failed", error),
  );
}

async function sendEmailNotifications(
  sql: Sql,
  userIds: string[],
  input: { title: string; body: string },
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return; // documented no-op until Resend is configured
  const from = process.env.RESEND_FROM_EMAIL || "Cohorta <notifications@cohorta.app>";
  let rows: Record<string, unknown>[] = [];
  try {
    rows = await sql.query(
      "SELECT email FROM users WHERE id = ANY($1::uuid[]) AND email IS NOT NULL",
      [userIds],
    );
  } catch {
    return; // users.email not migrated yet
  }
  for (const row of rows) {
    const email = String(row.email || "");
    if (!email.includes("@")) continue;
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [email], subject: input.title, text: input.body }),
      signal: AbortSignal.timeout(8000),
    });
  }
}

export async function notifyCommitmentMembers(
  sql: Sql,
  commitmentId: string,
  excludeUserId: string | null,
  input: { kind: NotificationKind; title: string; body: string },
): Promise<void> {
  try {
    const rows = await sql.query(
      "SELECT user_id::text AS user_id FROM commitment_members WHERE commitment_id = $1::uuid AND deposit_status = 'confirmed'",
      [commitmentId],
    );
    const ids = rows.map(r => String(r.user_id)).filter(id => id !== excludeUserId);
    await notifyUsers(sql, ids, { ...input, commitmentId });
  } catch (error) {
    console.warn("notifyCommitmentMembers failed", error);
  }
}
