import Link from "next/link";
import WalletButton from "../components/WalletButton";
import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/demo" },
  title: "Judge demo, about 20 minutes | Cohorta",
  description: "Run the full Cohorta flow on Stellar Testnet in about 20 minutes with two wallets: create, invite, deposit test USDC, check in, vote, settle.",
  openGraph: { title: "Judge demo, about 20 minutes | Cohorta", description: "Run the full Cohorta flow on Stellar Testnet in about 20 minutes with two wallets: create, invite, deposit test USDC, check in, vote, settle.", url: "/demo", type: "website", siteName: "Cohorta", images: [{ url: "/cohorta-hero.jpg", width: 1600, height: 1067, alt: "Cohorta group commitments on Stellar Testnet" }] },
  twitter: { card: "summary_large_image", title: "Judge demo, about 20 minutes | Cohorta", description: "Run the full Cohorta flow on Stellar Testnet in about 20 minutes with two wallets.", images: ["/cohorta-hero.jpg"] },
};

const steps = [
  ["1. Get test funds (2 min)", "Install a Stellar wallet (Freighter/Varial, xBull or LOBSTR), switch it to Testnet, fund it free from Friendbot, then add a USDC trustline and get test USDC from the Circle testnet faucet or the Testnet DEX. Test tokens have no real value."],
  ["2. Launch the demo (1 click)", "The button below opens the start form prefilled as a 10-minute demo: 1 test USDC, 2–3 people, link-only invite. Connect your wallet, create it, share the invite link with one other Testnet wallet. Creation is rate-limited to stop spam groups."],
  ["3. Deposit (2 min)", "As organiser, deploy the escrow from the commitment room and register wallets. Each member deposits 1 test USDC from their own wallet. Nobody can deposit for someone else."],
  ["4. Check in + evidence (2 min)", "Submit today's check-in with the proof code shown in the room and a proof link, then submit final evidence before the 10-minute deadline."],
  ["5. Vote + settle (5 min review)", "Peers approve or reject each submission during the review window. Any deposited member can then settle: the contract refunds approved members, splits forfeits, and refunds a zero-vote member only their own deposit."],
];

export default function DemoPage() {
  return <main className="page-shell">
    <header className="page-header"><Link className="app-brand" href="/"><b>cohorta</b></Link><div><span className="testnet-tag"><i/> TESTNET</span><Link href="/explore">Explore groups</Link><WalletButton/></div></header>
    <section className="form-page-intro">
      <span className="eyebrow">JUDGE DEMO · STELLAR TESTNET ONLY</span>
      <h1>Full flow in about 20 minutes.</h1>
      <p>Create, invite, deposit, check in, vote, settle. You need two Testnet wallets (yours plus a second wallet or a friend), because peer voting needs another member. Budget about 20 minutes end to end: the demo group itself runs 10 minutes to its deadline, then a 5-minute review, plus setup and deposits. No real funds, no mainnet. Prefer to just look first? Open the seeded demo cohort on Explore.</p>
      <div className="hero-action-row">
        <Link className="primary-button" href="/start?demo=1">Launch demo group</Link>
        <Link className="ghost-button" href="/commitments/94a0669a-c5eb-461f-8aab-f4cdd953c3b2">Open seeded demo cohort</Link>
      </div>
      <p>
        Faucets: <a href="https://lab.stellar.org/account/fund" target="_blank" rel="noreferrer">Friendbot (test XLM)</a>{" · "}
        <a href="https://faucet.circle.com" target="_blank" rel="noreferrer">Circle faucet (test USDC)</a>{" · "}
        <a href="https://lab.stellar.org" target="_blank" rel="noreferrer">Stellar Laboratory</a>
      </p>
    </section>
    <section className="how-steps" aria-label="Judge demo steps">
      {steps.map(([title, body]) => <article key={title}><h2>{title}</h2><p>{body}</p></article>)}
    </section>
    <div className="truth-strip"><strong>Testnet only.</strong><span>Demo groups are labelled, short-lived and rate-limited. Do not send real funds or mainnet USDC.</span></div>
  </main>;
}
