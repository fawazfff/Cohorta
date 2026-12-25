import type { Metadata } from "next";
export const metadata: Metadata = {
  alternates: { canonical: "/start" }, title: "Start a commitment | Cohorta", description: "Create a group commitment with equal test USDC deposits on Stellar Testnet.",
  openGraph: { title: "Start a commitment | Cohorta", description: "Create a group commitment with equal test USDC deposits on Stellar Testnet.", url: "/start", type: "website", siteName: "Cohorta", images: [{ url: "/cohorta-hero.jpg", width: 1600, height: 1067, alt: "Cohorta group commitments on Stellar Testnet" }] },
  twitter: { card: "summary_large_image", title: "Start a commitment | Cohorta", description: "Create a group commitment with equal test USDC deposits on Stellar Testnet.", images: ["/cohorta-hero.jpg"] },
};
import StartCommitment from "../components/StartCommitment";
export default function StartPage(){return <StartCommitment/>;}
