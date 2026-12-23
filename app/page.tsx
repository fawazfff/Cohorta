"use client";

import Link from "next/link";

const steps = [
  { n: "01", title: "Set the terms", copy: "Choose what the group is committing to, the deadline, the stake and how completion will be checked." },
  { n: "02", title: "Put it in motion", copy: "Invite your people. Everyone joins with their own Stellar wallet and deposits the same agreed amount." },
  { n: "03", title: "Follow through", copy: "Share evidence, review the outcome together, then let the contract settle the pool." },
];

function Mark() { return <span className="brand-mark">c<span>.</span></span>; }

export default function Home() {
  return <main className="marketing">
    <nav className="site-nav">
      <Link href="/" className="brand"><Mark /> <span>cohorta</span></Link>
      <div className="nav-center"><a href="#how">How it works</a><a href="#principles">The agreement</a></div>
      <div className="nav-actions"><span className="network-label"><i /> Stellar testnet</span><Link className="button button-dark button-small" href="/dashboard">Open app <span>↗</span></Link></div>
    </nav>

    <section className="hero">
      <div className="hero-copy">
        <div className="eyebrow reveal delay-1"><span className="eyebrow-line" /> A little accountability goes a long way</div>
        <h1 className="hero-title reveal delay-2">Make a promise.<br/><em>Keep it together.</em></h1>
        <p className="hero-description reveal delay-3">A shared commitment carries a little more weight. Agree on the goal, put USDC behind it, and give everyone a reason to show up.</p>
        <div className="hero-actions reveal delay-4"><Link className="button button-blue" href="/dashboard">Start a commitment <span>↗</span></Link><a className="text-link" href="#how">See how it works <span>↓</span></a></div>
        <div className="hero-foot reveal delay-4"><div className="avatar-stack"><i>F</i><i>A</i><i>M</i><b>+2</b></div><span>Better when you do it together.</span></div>
      </div>

      <div className="hero-visual reveal delay-3">
        <div className="visual-orbit orbit-one" /><div className="visual-orbit orbit-two" />
        <div className="floating-note note-top"><span className="note-dot green" /><div><b>Commitment locked</b><small>Everyone is in.</small></div><span className="note-check">✓</span></div>
        <div className="commitment-preview">
          <div className="preview-top"><div><span className="preview-kicker">A GROUP COMMITMENT</span><h3>Morning miles club</h3></div><span className="status-pill"><i /> In progress</span></div>
          <p className="preview-sub">Run three mornings a week for the next 30 days.</p>
          <div className="preview-divider" />
          <div className="pool-heading"><span>Shared pool</span><span>03 / 05 joined</span></div>
          <div className="pool-amount"><strong>10.00</strong><span>USDC</span></div>
          <div className="pool-track"><i /><i /><i /><i className="empty" /><i className="empty" /></div>
          <div className="preview-members"><div className="member"><i className="member-avatar avatar-blue">F</i><span>Fawaz</span><b>Joined</b></div><div className="member"><i className="member-avatar avatar-peach">A</i><span>Amara</span><b>Joined</b></div><div className="member"><i className="member-avatar avatar-lilac">M</i><span>Musa</span><b>Joined</b></div></div>
          <div className="preview-bottom"><span>Deadline <b>Jan 18, 2027</b></span><span className="preview-arrow">↗</span></div>
        </div>
        <div className="floating-note note-bottom"><span className="reward-icon">↗</span><div><b>Pool reward</b><small>Earn together when you follow through.</small></div></div>
        <div className="visual-caption"><span>01 / THE IDEA</span><span>Small promises. Real follow-through.</span></div>
      </div>
    </section>

    <section className="trust-strip"><span>BUILT FOR SHARED COMMITMENTS</span><div><b>01</b> Clear rules</div><div><b>02</b> Shared stakes</div><div><b>03</b> Verifiable outcomes</div><div className="trust-stellar"><span className="stellar-symbol">✳</span> On Stellar</div></section>

    <section className="how-section" id="how">
      <div className="section-intro"><div className="eyebrow"><span className="eyebrow-line" /> HOW COHORTA WORKS</div><h2>Good intentions are easy.<br/><em>Following through is better.</em></h2><p>Make the agreement together, so everyone knows what they are signing up for.</p></div>
      <div className="steps-grid">{steps.map(s=><article className="step-card" key={s.n}><span className="step-number">{s.n}</span><div className="step-line" /><h3>{s.title}</h3><p>{s.copy}</p><span className="step-corner">↗</span></article>)}</div>
    </section>

    <section className="principles-section" id="principles"><div className="principles-copy"><div className="eyebrow"><span className="eyebrow-line" /> THE AGREEMENT COMES FIRST</div><h2>Everyone knows<br/>what's at stake.</h2><p>Before anyone deposits, the group agrees on the goal, amount, deadline, verification method and what happens at settlement. No surprises after the fact.</p><Link href="/dashboard" className="text-link">Create your first group <span>↗</span></Link></div><div className="rules-card"><div className="rules-head"><span>COMMITMENT RULES</span><span className="rules-lock">⌑ Locked in</span></div><div className="rule-row"><span>Goal</span><b>Complete 12 workouts</b></div><div className="rule-row"><span>Each deposit</span><b>2.00 USDC</b></div><div className="rule-row"><span>Deadline</span><b>January 18, 2027</b></div><div className="rule-row"><span>Verification</span><b>Photo evidence + peer review</b></div><div className="rules-note"><span>✓</span> Everyone accepts these terms before the pool is locked.</div></div></section>

    <section className="closing-cta"><div className="cta-glow" /><div className="eyebrow"><span className="eyebrow-line" /> START WITH YOUR PEOPLE</div><h2>Make it mean<br/><em>something together.</em></h2><Link className="button button-light" href="/dashboard">Create a commitment <span>↗</span></Link><p>Testnet prototype · Test USDC only</p></section>
    <footer className="site-footer"><Link href="/" className="brand"><Mark/><span>cohorta</span></Link><span>Commit together. Show up. Earn together.</span><span>Experimental · Stellar Testnet</span></footer>
  </main>;
}
