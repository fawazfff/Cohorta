import type { Metadata } from "next";
import Link from "next/link";
import ExploreClient from "../components/ExploreClient";
import { getDb } from "@/lib/db";

export const metadata: Metadata = {
  title: "Explore open groups | Cohorta",
  description: "Open public commitments on Stellar Testnet. Read the terms before you join.",
  alternates: { canonical: "/explore" },
  openGraph: { title: "Explore open groups | Cohorta", description: "Open public commitments on Stellar Testnet. Read the terms before you join.", url: "/explore", type: "website", siteName: "Cohorta", images: [{ url: "/cohorta-hero.jpg", width: 1600, height: 1067, alt: "Cohorta group commitments on Stellar Testnet" }] },
  twitter: { card: "summary_large_image", title: "Explore open groups | Cohorta", description: "Open public commitments on Stellar Testnet. Read the terms before you join.", images: ["/cohorta-hero.jpg"] },
};

async function publicGroups() {
  try {
    return await getDb().query(
      "SELECT c.id::text, c.title, c.deadline, c.deposit_amount::text, COUNT(m.id)::int AS member_count, c.max_participants FROM commitments c LEFT JOIN commitment_members m ON m.commitment_id = c.id WHERE c.visibility = 'public' AND c.status IN ('open','locked','review') AND c.deadline > now() AND c.id <> '9fd9c1fc-f955-4c86-b716-df84fdce15f3'::uuid GROUP BY c.id ORDER BY c.created_at DESC LIMIT 20",
    );
  } catch { return []; }
}

export default async function ExplorePage() {
  const groups = await publicGroups();
  return <>
    <section className="ssr-summary" aria-label="Open groups summary">
      <span className="eyebrow">EXPLORE · STELLAR TESTNET</span>
      <p><strong>Open groups.</strong></p>
      <p>Public commitments you can read before joining. Deposits are test USDC in escrow, peers vote on evidence, approved members split forfeits.</p>
      {groups.length > 0 && <ul>{groups.map(group => <li key={String(group.id)}><Link href={`/commitments/${group.id}`}>{String(group.title)}</Link>{" — "}{String(group.member_count)}/{String(group.max_participants)} people, {Number(group.deposit_amount).toFixed(2)} test USDC each, deadline {new Date(group.deadline as string).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" })}</li>)}</ul>}
    </section>
    <ExploreClient />
  </>;
}
