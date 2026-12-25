import type { Metadata } from "next";
export const metadata: Metadata = {
  alternates: { canonical: "/how-it-works" }, title: "How it works | Cohorta", description: "Deposit test USDC, check in daily, peer review decides, Soroban escrow settles.",
  openGraph: { title: "How it works | Cohorta", description: "Deposit test USDC, check in daily, peer review decides, Soroban escrow settles.", url: "/how-it-works", type: "website", siteName: "Cohorta", images: [{ url: "/cohorta-hero.jpg", width: 1600, height: 1067, alt: "Cohorta group commitments on Stellar Testnet" }] },
  twitter: { card: "summary_large_image", title: "How it works | Cohorta", description: "Deposit test USDC, check in daily, peer review decides, Soroban escrow settles.", images: ["/cohorta-hero.jpg"] },
};
import Link from "next/link";
import Image from "next/image";
import WalletButton from "../components/WalletButton";

export default function HowItWorks() {
  return (
    <main className="page-shell">
      <header className="page-header">
        <Link className="app-brand" href="/"><Image src="/cohorta-mark.svg" alt="" width={32} height={32} className="brand-logo"/><b>cohorta</b></Link>
        <div><Link href="/dashboard">Workspace </Link><WalletButton/></div>
      </header>
      <section className="form-page-intro">
        <span className="eyebrow">HOW COHORTA WORKS</span>
        <h1>Agree first. Show up. Settle fairly.</h1>
        <p>Cohorta turns a group promise into a clear agreement with a shared stake and a transparent result.</p>
      </section>
      <div className="how-steps">
        <article><span>01</span><h2>Create the agreement</h2><p>Set the goal, what counts as completion, the deadline, deposit per person and group size. Everyone sees the same rules before depositing, and those terms are locked once the commitment starts.</p><Link href="/start">Start a commitment </Link></article>
        <article><span>02</span><h2>Invite your group</h2><p>Share an invitation link. Each person connects their own Stellar wallet, joins the same commitment room and accepts the agreed terms.</p><Link href="/explore">Explore open groups </Link></article>
        <article><span>03</span><h2>Deploy and deposit</h2><p>The organiser deploys a separate Soroban escrow and registers the group wallets. Once the minimum group size is registered, each member approves their own Testnet USDC deposit.</p></article>
        <article><span>04</span><h2>Submit proof and vote</h2><p>Every deposited member submits evidence by the deadline. Other deposited members each get one vote. Every eligible peer can vote until review closes, and approvals must outnumber rejections among votes cast. Nobody can vote on their own work. A rejected submission can be appealed once.</p></article>
        <article><span>05</span><h2>Share the pool</h2><p>After the review window, any deposited member can trigger settlement. The contract works out who passed, returns their deposits and splits failed members&apos; deposits equally among them. If a submitted result gets zero votes, only that member is refunded.</p></article>
      </div>
      <div className="truth-strip"><strong>Testnet or Mainnet, chosen at entry.</strong><span>Testnet tokens have no real-world value. Mainnet deposits are real USDC; creation is gated until the contract is externally audited.</span></div>
      <div className="home-cta"><div><span className="eyebrow">READY TO START?</span><h2>Make the promise count.</h2></div><Link className="primary-button" href="/start">Start a commitment </Link></div>
    </main>
  );
}
