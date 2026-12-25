import { getDb } from "./db";

export type ShareCard = {
  title: string; description: string; memberCount: number; fundedCount: number;
  maxParticipants: number; depositAmount: string; deadline: string; status: string;
};

/** Public commitments only. Private/link groups get a generic card so a
 *  shared link never leaks the goal, members or stakes. */
export async function getShareCard(id: string): Promise<ShareCard | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  try {
    const rows = await getDb().query(
      "SELECT c.title, c.description, c.deadline, c.deposit_amount::text AS deposit_amount, c.max_participants, c.status, COUNT(m.id)::int AS member_count, COUNT(m.id) FILTER (WHERE m.deposit_status = 'confirmed')::int AS funded_count FROM commitments c LEFT JOIN commitment_members m ON m.commitment_id = c.id WHERE c.id = $1::uuid AND c.visibility = 'public' GROUP BY c.id LIMIT 1",
      [id],
    );
    const r = rows[0];
    if (!r) return null;
    return {
      title: String(r.title), description: String(r.description),
      memberCount: Number(r.member_count), fundedCount: Number(r.funded_count),
      maxParticipants: Number(r.max_participants), depositAmount: String(r.deposit_amount),
      deadline: new Date(r.deadline as string).toISOString(), status: String(r.status),
    };
  } catch {
    return null;
  }
}

export function shareCardSummary(card: ShareCard): string {
  const deadline = new Date(card.deadline).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });
  return `${card.memberCount}/${card.maxParticipants} members · ${card.fundedCount} deposits confirmed · ${Number(card.depositAmount)} test USDC each · deadline ${deadline} · ${card.status}`;
}
