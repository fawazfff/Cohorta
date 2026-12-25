import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CommitmentDetailClient from "../../components/CommitmentDetailClient";
import { getShareCard, shareCardSummary } from "@/lib/share-card";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const card = await getShareCard(id);
  if (!card) return { title: "Cohorta commitment", description: "Group accountability escrow on Stellar Testnet.", robots: { index: false, follow: false } };
  const full = `${shareCardSummary(card)}. ${card.description}`;
  const description = full.length <= 200 ? full : full.slice(0, 197).replace(/\s+\S*$/, "") + "…";
  return {
    title: `${card.title} | Cohorta`,
    description,
    alternates: { canonical: `/commitments/${id}` },
    openGraph: { title: card.title, description, type: "website", siteName: "Cohorta", url: `/commitments/${id}` },
    twitter: { card: "summary_large_image", title: card.title, description },
  };
}

export default async function CommitmentPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{code?:string}>}){
  const {id}=await params;
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))notFound();
  const query=await searchParams;
  const card=await getShareCard(id).catch(()=>null);
  return <>
    {card&&<section className="form-page-intro" aria-label="Commitment summary"><span className="eyebrow">GROUP COMMITMENT · STELLAR TESTNET</span><h1>{card.title}</h1><p>{shareCardSummary(card)}. {card.description}</p></section>}
    <CommitmentDetailClient id={id} inviteCode={query.code}/>
  </>;
}
