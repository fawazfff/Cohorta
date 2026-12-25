// In-app notifications, with optional email via Brevo (preferred, single
// verified sender, no domain needed) or Resend. Everything here is
// fail-soft: if the notifications table has not been migrated yet, or no
// email provider is configured, the app keeps working and notifications
// simply do not persist / send.

import { isEmailConfigured, isValidEmail, sendEmail } from "./email";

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
  if (!isEmailConfigured()) return; // documented no-op until Brevo/Resend is configured
  let rows: Record<string, unknown>[] = [];
  try {
    // Only verified addresses get email. If the verification columns are
    // not migrated yet, fall back to the previous behaviour.
    try {
      rows = await sql.query(
        "SELECT email FROM users WHERE id = ANY($1::uuid[]) AND email IS NOT NULL AND email_verified_at IS NOT NULL",
        [userIds],
      );
    } catch (error) {
      if ((error as { code?: string })?.code !== "42703") throw error;
      rows = await sql.query(
        "SELECT email FROM users WHERE id = ANY($1::uuid[]) AND email IS NOT NULL",
        [userIds],
      );
    }
  } catch {
    return; // users.email not migrated yet
  }
  for (const row of rows) {
    const email = String(row.email || "");
    if (!isValidEmail(email)) continue;
    await sendEmail(email, input.title, input.body);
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
      "SELECT user_id::text AS user_id FROM commitment_members WHERE commitment_id = $1::uuid AND deposit_status IN ('confirmed','refunded','forfeited')",
      [commitmentId],
    );
    const ids = rows.map(r => String(r.user_id)).filter(id => id !== excludeUserId);
    await notifyUsers(sql, ids, { ...input, commitmentId });
  } catch (error) {
    console.warn("notifyCommitmentMembers failed", error);
  }
}
