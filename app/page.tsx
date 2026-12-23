import CohortaNav from "./components/CohortaNav";

export default function Home() {
  return <main>
    <CohortaNav />
    <section className="hero shell" id="top">
      <div className="hero-copy">
        <span className="eyebrow">A SHARED PROMISE. A REAL REASON TO SHOW UP.</span>
        <h1>Commit together.<br/><em>Follow through.</em></h1>
        <p>Make a clear commitment with your people, put test USDC behind it, and share the reward when everyone does their part.</p>
        <div className="hero-action-row"><a className="primary-button" href="/dashboard">Start a commitment <span>→</span></a><a className="ghost-button" href="#how">See how it works</a></div>
        <div className="trust-row"><span>Built on</span><strong>STELLAR</strong><b>×</b><strong>SOROBAN</strong></div>
        <div className="hero-buddy"><div className="cohort-buddy"><span>c.</span></div><div><b>Cohorta</b><small>Better when you show up together.</small></div></div>
      </div>
      <div className="hero-stage" aria-label="Cohorta commitment preview">
        <div className="sun-disc"/><div className="orbit orbit-one"/><div className="orbit orbit-two"/>
        <article className="gift-card cohort-gift">
          <div className="gift-topline"><span>Cohorta</span><span className="gift-stamp">TESTNET</span></div>
          <div className="gift-amount"><small>USDC</small>06</div>
          <p>Show up. Earn together.</p><div className="gift-divider"/>
          <div className="gift-place"><span>✳</span><div><b>Morning miles club</b><small>3 people · 2 USDC each</small></div></div>
        </article>
        <span className="float-chip chip-one">Commitment locked ✓</span><span className="float-chip chip-two">Shared reward pool</span>
      </div>
    </section>
    <section className="home-explainer" id="how"><div className="shell">
      <header className="section-heading"><span className="eyebrow">EASY AS 1, 2, 3</span><h2>Make the agreement.<br/>Then make it happen.</h2></header>
      <div className="simple-steps">
        <a className="simple-step-link" href="/dashboard"><article><span>1</span><h3>Set the terms</h3><p>Choose the goal, deadline, deposit, group size and how success will be checked.</p><em>Create a commitment →</em></article></a>
        <a className="simple-step-link" href="/dashboard"><article><span>2</span><h3>Bring your people</h3><p>Share one invite link. Everyone joins with their own Stellar wallet and accepts the rules.</p><em>Explore the workspace →</em></article></a>
        <a className="simple-step-link" href="/dashboard"><article><span>3</span><h3>Follow through</h3><p>Submit evidence, review outcomes and settle the pool according to the agreement.</p><em>See your commitments →</em></article></a>
      </div>
      <section className="flynet-proof cohort-proof"><div><span className="eyebrow">BUILT FOR ACCOUNTABILITY</span><h2>Clear rules. Shared stakes.</h2><p>Everyone sees the goal, deposit, deadline and verification method before funds are committed. The smart contract handles the agreed settlement on Stellar.</p></div><div className="proof-list"><a href="/dashboard">✓ One commitment, one shared agreement <b>→</b></a><a href="/dashboard">✓ Evidence and peer review <b>→</b></a><a href="/dashboard">✓ Transparent testnet transactions <b>→</b></a><a href="/dashboard">✓ Deposits returned to successful members <b>→</b></a></div></section>
      <div className="truth-strip"><strong>Testnet prototype:</strong><span>Cohorta currently uses preview data for its workspace. Wallet authentication, contract deposits and payouts will be enabled as the Soroban integration is completed. Do not send real funds.</span></div>
      <div className="home-cta"><div><span className="eyebrow">START WITH YOUR PEOPLE</span><h2>Make the promise count.</h2></div><a className="primary-button" href="/dashboard">Open Cohorta <span>→</span></a></div>
    </div></section>
    <footer className="footer shell"><a className="brand" href="/"><span className="brand-mark">C</span><span>Cohorta</span></a><div className="footer-links"><a href="#how">How it works</a><a href="/dashboard">Workspace</a><a href="/dashboard">Commitments</a></div><p>Commit together. Show up. Earn together.</p></footer>
  </main>;
}
