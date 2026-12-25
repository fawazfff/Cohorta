import type { Metadata } from "next";
import CommitmentDetailClient from "../../components/CommitmentDetailClient";
import { getShareCard, shareCardSummary } from "@/lib/share-card";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const card = await getShareCard(id);
  if (!card) return { title: "Cohorta commitment", description: "Group accountability escrow on Stellar Testnet." };
  const description = `${shareCardSummary(card)}. ${card.description}`.slice(0, 200);
  return {
    title: `${card.title} | Cohorta`,
    description,
    openGraph: { title: card.title, description, type: "website", siteName: "Cohorta" },
    twitter: { card: "summary_large_image", title: card.title, description },
  };
}

export default async function CommitmentPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{code?:string}>}){const {id}=await params;const query=await searchParams;return <CommitmentDetailClient id={id} inviteCode={query.code}/>;}
