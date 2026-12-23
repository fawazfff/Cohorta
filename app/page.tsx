import Image from "next/image";
import Link from "next/link";
import CohortaNav from "./components/CohortaNav";

export default function Home() {
  return <main>
    <CohortaNav />
    <section className="hero shell" id="top">
      <div className="hero-copy">
        <span className="eyebrow">A SHARED PROMISE. A REAL REASON TO SHOW UP.</span>
        <h1>Commit together.<br/><em>Follow through.</em></h1>
        <p>Make a clear commitment with your people, agree on the stakes, and keep each other accountable. Deploy a Testnet escrow for your group and settle the result on Stellar.</p>
        <div className="hero-action-row">
          <Link className="primary-button" href="/start">Start a commitment <span>→</span></Link>
          <Link className="ghost-button" href="/how-it-works">See how it works</Link>
        </div>
        <div className="trust-row"><span>Built on</span><strong>STELLAR</strong><b>×</b><strong>SOROBAN</strong></div>
        <div className="hero-buddy"><div className="cohort-buddy"><span>c.</span></div><div><b>Cohorta</b><small>Better when you show up together.</small></div></div>
      </div>
      <div className="hero-stage" aria-label="Cohorta commitment preview">
        <Image className="hero-photo" src="https://unsplash.com/photos/three-people-out-for-a-run-together-Z0xJwm549Ss/download?force=true&w=1600" alt="Friends running together outdoors" width={1000} height={1200} priority unoptimized/>
        <article className="gift-card cohort-gift">
          <div className="gift-topline"><span>Cohorta</span><span className="gift-stamp">TESTNET</span></div>
          <div className="gift-amount"><small>USDC</small>06</div>
          <p>Show up. Earn together.</p><div className="gift-divider"/>
          <div className="gift-place"><span>✳</span><div><b>Morning miles club</b><small>3 people · 2 USDC each</small></div></div>
        </article>
        <span className="float-chip chip-one">Keep each other going ✓</span>
        <span className="float-chip chip-two">A goal shared by everyone</span>
        <a className="photo-credit" href="https://unsplash.com/photos/three-people-out-for-a-run-together-Z0xJwm549Ss" target="_blank" rel="noreferrer">Photo source ↗</a>
      </div>
    </section>
    <section className="home-explainer" id="how"><div className="shell">
      <header className="section-heading"><span className="eyebrow">EASY AS 1, 2, 3</span><h2>Make the agreement.<br/>Then make it happen.</h2></header>
      <div className="simple-steps">
        <Link className="simple-step-link" href="/start"><article><span>1</span><h3>Set the terms</h3><p>Choose the goal, deadline, deposit, group size and how success will be checked.</p><em>Create a commitment →</em></article></Link>
        <Link className="simple-step-link" href="/explore"><article><span>2</span><h3>Bring your people</h3><p>Share one invite link. Everyone joins with their own Stellar wallet and accepts the rules.</p><em>Explore the workspace →</em></article></Link>
        <Link className="simple-step-link" href="/how-it-works"><article><span>3</span><h3>Follow through</h3><p>Submit evidence, review outcomes and settle the pool when testnet escrow is available.</p><em>See your commitments →</em></article></Link>
      </div>
      <section className="flynet-proof cohort-proof">
        <div><span className="eyebrow">BUILT FOR ACCOUNTABILITY</span><h2>Clear rules. Shared stakes.</h2><p>Everyone sees the goal, deposit, deadline and verification method before funds are committed. The Soroban contract enforces the agreed settlement and pays successful members automatically.</p></div>
        <div className="proof-list">
          <Link href="/start">✓ One commitment, one shared agreement <b>→</b></Link>
          <Link href="/how-it-works">✓ Evidence and peer review <b>→</b></Link>
          <Link href="/how-it-works">✓ Transparent testnet transactions <b>→</b></Link>
          <Link href="/how-it-works">✓ Deposits returned to successful members <b>→</b></Link>
        </div>
      </section>
      <div className="truth-strip"><strong>Testnet preview:</strong><span>Wallet verification and commitment records are being connected. Deposits and payouts stay disabled until the escrow contract is deployed and tested. Do not send real funds.</span></div>
      <div className="home-cta"><div><span className="eyebrow">START WITH YOUR PEOPLE</span><h2>Make the promise count.</h2></div><Link className="primary-button" href="/explore">Explore groups <span>→</span></Link></div>
    </div></section>
    <footer className="footer shell">
      <Link className="brand" href="/"><Image src="/favicon.svg" alt="" width={32} height={32} className="brand-logo"/><span>Cohorta</span></Link>
      <div className="footer-links"><Link href="/how-it-works">How it works</Link><Link href="/dashboard">Workspace</Link><Link href="/start">Start a commitment</Link></div>
      <p>Commit together. Show up. Earn together.</p>
    </footer>
  </main>;
}
