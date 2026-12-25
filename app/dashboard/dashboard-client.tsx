"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { useWallet } from "../components/WalletProvider";
import NetworkSelector from "../components/NetworkSelector";
import WalletButton from "../components/WalletButton";
import { explorerTxUrl, parseNetwork } from "@/lib/networks";

type Commitment = {
  id: string; title: string; description: string; deadline: string; deposit_amount: string;
  max_participants: number; min_participants: number; visibility: string; verification_method: string;
  status: string; invite_code: string; member_count: number; funded_count: number; joined: boolean; network?: string;
};
type NotificationItem = { id: string; commitment_id?: string | null; kind: string; title: string; body: string; read_at?: string | null };
type EventItem = { id: string; event_type: string; created_at: string; commitment_title: string; tx_hash?: string | null; network?: string };

const money = (value: string | number) => Number(value).toFixed(2);
const dateLabel = (value: string) => new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const nav = [
  { href: "/dashboard", label: "Overview" },
  { href: "/dashboard?tab=mine", label: "My commitments" },
  { href: "/explore", label: "Explore groups" },
  { href: "/dashboard?tab=activity", label: "Activity", icon: "" },
];

export default function DashboardClient() {
  const { address, authenticated, connecting, error: walletError, connect, disconnect, network } = useWallet();
  const [items, setItems] = useState<Commitment[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [tab, setTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("2");
  const [max, setMax] = useState("5");
  const [min, setMin] = useState("2");
  const [deadline, setDeadline] = useState("");
  const [visibility, setVisibility] = useState("invite_only");
  const [verification, setVerification] = useState("peer_vote");
  const [saving, setSaving] = useState(false);
  const [email, setEmail] = useState("");
  const [emailNote, setEmailNote] = useState("");

  useEffect(() => {
    const sync = () => { const value = new URLSearchParams(window.location.search).get("tab"); setTab(value === "mine" || value === "activity" ? value : "overview"); };
    sync(); window.addEventListener("popstate", sync);
    const timer = setInterval(sync, 500);
    return () => { window.removeEventListener("popstate", sync); clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!authenticated) { setLoading(false); return; }
    let active = true;
    setLoading(true);
    Promise.all([
      fetch("/api/commitments?scope=mine", { cache: "no-store" }).then(r => r.json()),
      fetch("/api/activity", { cache: "no-store" }).then(r => r.json()),
      fetch("/api/notifications", { cache: "no-store" }).then(r => r.json()).catch(() => ({})),
      fetch("/api/profile/email", { cache: "no-store" }).then(r => r.json()).catch(() => ({})),
    ]).then(([commitments, activity, notifs, profile]) => {
      if (!active) return;
      if (commitments.commitments) setItems(commitments.commitments);
      if (activity.events) setEvents(activity.events);
      if (notifs.notifications) setNotifications(notifs.notifications);
      if (profile.email) setEmail(profile.email);
    }).catch(() => setNotice("Couldn't load your workspace. Refresh to try again."))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [authenticated]);

  const pool = useMemo(() => items.reduce((sum, item) => sum + Number(item.deposit_amount) * item.funded_count, 0), [items]);

  async function createCommitment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setNotice("");
    try {
      const response = await fetch("/api/commitments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title, description, depositAmount: amount, maxParticipants: max, minParticipants: min,
          deadline: new Date(deadline + "T23:59:59").toISOString(), visibility, verificationMethod: verification, template: "custom", durationDays: 7, graceDays: 1, dailyCheckins: true, network,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not create commitment.");
      setShowCreate(false);
      setTitle(""); setDescription("");
      setNotice("Your commitment is saved. Share the invite link to bring your group in.");
      if (result.inviteUrl) {
        const url = window.location.origin + result.inviteUrl;
        try { await navigator.clipboard.writeText(url); setNotice("Commitment created. Invite link copied."); } catch {}
      } else {
        setNotice("Commitment created. Open it to create personal invitation links.");
      }
      const refreshed = await fetch("/api/commitments?scope=mine", { cache: "no-store" }).then(r => r.json());
      setItems(refreshed.commitments ?? []);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not create commitment.");
    } finally { setSaving(false); }
  }

  if (!authenticated) {
    return <main className="wallet-gate-page">
      <Link className="app-brand" href="/"><Image src="/cohorta-mark.svg" alt="" width={32} height={32} className="brand-logo"/><b>cohorta</b></Link>
      <div className="wallet-gate-card">
        <span className="micro-label">COHORTA · {network.toUpperCase()}</span><NetworkSelector/>
        <div className="wallet-gate-mark"><Image src="/cohorta-mark.svg" alt="" width={50} height={50}/></div>
        <h1>Start with your wallet.</h1>
        <p>Connect and verify your Stellar wallet to create commitments, join groups and track your progress.</p>
        <button className="primary-wide" disabled={connecting} onClick={connect}>{connecting ? "Connecting…" : "Connect a Stellar wallet"} <span></span></button>
        <small>Choose Varial (formerly Freighter), xBull, LOBSTR or another supported wallet. You&apos;ll sign a testnet verification request. It does not transfer funds.</small>
        {walletError && <p className="wallet-gate-error" role="alert">{walletError}</p>}
        <Link className="gate-back-link" href="/">Back to Cohorta</Link>
      </div>
    </main>;
  }

  return <main className="app-frame">
    <aside className="app-sidebar">
      <Link className="app-brand" href="/"><span className="brand-mark brand-logo-mark"><Image src="/cohorta-mark.svg" alt="" width={36} height={36}/></span><b>cohorta</b></Link>
      <div className="sidebar-label">WORKSPACE</div>
      <nav className="side-nav">{nav.map(item => <Link key={item.href} href={item.href} className={(item.label==="Overview"&&tab==="overview")||(item.label==="My commitments"&&tab==="mine")||(item.label==="Activity"&&tab==="activity")?"active":""}>{item.label}</Link>)}</nav>
      <div className="sidebar-bottom">
        <div className="network-card"><span className="network-pulse"/><div><b>{network==="mainnet"?"Stellar Mainnet":"Stellar Testnet"}</b><small>{network==="mainnet"?"Real USDC, real money":"Test funds only"}</small></div></div>
        <div className="profile-mini"><span className="profile-avatar">c</span><span><b>Your wallet</b><small>{address?.slice(0,5)}…{address?.slice(-4)}</small></span><button onClick={disconnect}>Disconnect</button></div>
      </div>
    </aside>

    <section className="app-main">
      <header className="app-topbar"><div className="breadcrumbs"><Link href="/">Cohorta</Link><b>/</b><strong>{tab==="mine"?"My commitments":tab==="activity"?"Activity":"Overview"}</strong></div><div className="topbar-actions"><span className="testnet-tag"><i/> {network.toUpperCase()}</span><WalletButton/><button className="wallet-button" onClick={()=>setShowCreate(true)}>New commitment</button></div></header>
      <div className="workspace-content">
        <div className="welcome-row"><div><span className="eyebrow"><span className="eyebrow-line"/> YOUR COMMITMENT SPACE</span><h1>{tab==="overview"?"Good things happen when you show up.":tab==="mine"?"Your commitments.":"Your activity."}</h1><p>{tab==="overview"?"Keep your word, keep each other going.":tab==="mine"?"The promises you've made with your people.":"A record of what happens across your groups."}</p></div><button className="button button-blue create-button" onClick={()=>setShowCreate(true)}>New commitment</button></div>

        {tab==="overview"&&<div className="stat-grid"><div className="stat-card"><span>YOUR GROUPS</span><strong>{String(items.length).padStart(2,"0")}</strong><small>Commitments you&apos;re part of</small></div><div className="stat-card"><span>CONFIRMED TEST USDC</span><strong>{money(pool)} <em>USDC</em></strong><small>Recorded deposits only</small></div><div className="stat-card"><span>PEOPLE IN YOUR GROUPS</span><strong>{String(items.reduce((sum,item)=>sum+item.member_count,0)).padStart(2,"0")}</strong><small>Group members</small></div></div>}

        <div className="content-section-head"><div><span className="micro-label">{tab==="activity"?"RECENT EVENTS":"YOUR GROUPS"}</span><h2>{tab==="activity"?"Recent activity":tab==="mine"?"All your commitments":"Your commitments"}</h2></div><Link className="quiet-link" href="/explore">Explore groups <span></span></Link></div>
        {notice&&<p className="workspace-notice" role="status">{notice}</p>}
        <form className="workspace-notice" aria-label="Email notifications" onSubmit={async e=>{e.preventDefault();const r=await fetch("/api/profile/email",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({email})});const d=await r.json().catch(()=>({}));setEmailNote(r.ok?(d.email?d.emailVerified?"Saved and verified. Email notifications on for vote and settlement events.":d.verificationEmailSent?"Saved. Check your inbox and click the verification link to turn email notifications on.":d.emailConfigured?"Saved. Email notifications start after you verify the address.":"Saved. Email sending is not switched on yet, in-app notifications still work.":"Opted out. In-app notifications still work."):(d.error||"Could not save email."));}}><b>Email notifications</b><p>Optional. Get vote-needed and settlement emails. We email a verification link first. Leave blank to opt out.</p><label>Email address<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label><button type="submit">Save email preference</button>{emailNote&&<p role="status">{emailNote}</p>}</form>{notifications.length>0&&<div className="workspace-notice" role="status"><b>Notifications ({notifications.filter(n=>!n.read_at).length} unread):</b><ul>{notifications.slice(0,5).map(n=><li key={n.id}>{n.commitment_id?<Link href={"/commitments/"+n.commitment_id}>{n.title}</Link>:<b>{n.title}</b>} — {n.body}</li>)}</ul><button onClick={()=>{fetch("/api/notifications",{method:"PATCH"}).then(()=>setNotifications(ns=>ns.map(n=>({...n,read_at:new Date().toISOString()}))));}}>Mark all read</button></div>}
        {tab==="overview"&&items.some(item=>new Date(item.deadline).getTime()-Date.now()<48*3600000&&!["completed","refunded","cancelled"].includes(item.status))&&<div className="workspace-notice" role="status"><b>Needs attention:</b> {items.filter(item=>new Date(item.deadline).getTime()-Date.now()<48*3600000&&!["completed","refunded","cancelled"].includes(item.status)).map(item=>item.title+" ("+dateLabel(item.deadline)+")").join(", ")}. Open the group to check in, submit evidence or vote.</div>}
        {loading?<div className="loading-state"><span className="loading-dot"/> Loading your workspace…</div>:tab==="activity"?(
          events.length===0?<div className="empty-state"><h3>No activity yet</h3><p>When you create or join a commitment, its activity will appear here.</p></div>:
          <div className="activity-list">{events.map(item=><div className="activity-row" key={item.id}><span className="activity-dot blue"/><div><b>{item.event_type.replaceAll("."," ")}</b><small>{item.commitment_title} · {dateLabel(item.created_at)}</small></div>{item.tx_hash?<a href={explorerTxUrl(item.network, item.tx_hash)} target="_blank" rel="noreferrer">View transaction </a>:<span className="activity-amount">App event</span>}</div>)}</div>
        ):items.length===0?<div className="empty-state"><h3>No commitments yet</h3><p>Create your first commitment or find a group to join.</p><button className="button button-blue" onClick={()=>setShowCreate(true)}>Create commitment</button></div>:
        <div className="commitment-list">{items.map(item=><article className="commitment-row" key={item.id}><div className="commitment-symbol">{item.title.slice(0,1).toUpperCase()}</div><div className="commitment-name"><span>{item.id.slice(0,8).toUpperCase()} <span className={"network-badge "+parseNetwork(item.network)}>{parseNetwork(item.network).toUpperCase()}</span></span><h3>{item.title}</h3><p>{item.description}</p></div><div className="commitment-participants"><span>{item.member_count} / {item.max_participants} people</span><small>{item.funded_count} deposits confirmed</small></div><div className="commitment-pool"><b>{money(Number(item.deposit_amount)*item.funded_count)} <small>USDC</small></b><span>{money(item.deposit_amount)} each</span></div><div className="commitment-deadline"><span>DEADLINE</span><b>{dateLabel(item.deadline)}</b></div><span className={"commit-status "+item.status}>{item.status}</span><Link className="row-open" href={"/commitments/"+item.id} aria-label={"Open "+item.title}>Open</Link></article>)}</div>}
        <p className="preview-disclaimer">Groups are scoped by network. Testnet deposits use test USDC with no real value. Mainnet deposits are real USDC and the contract is unaudited.</p>
      </div>
    </section>

    {showCreate&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowCreate(false)}}><form className="create-modal" role="dialog" aria-modal="true" aria-label="New commitment" onSubmit={createCommitment}><NetworkSelector/>
      <div className="modal-head"><div><span className="micro-label">START SOMETHING TOGETHER</span><h2>New commitment</h2><p>Everyone agrees to these terms before depositing.</p></div><button type="button" className="modal-close" aria-label="Close" onClick={()=>setShowCreate(false)}>×</button></div>
      <label>What are you committing to?<input required minLength={4} maxLength={80} value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Run three times every week"/></label>
      <label>Describe what success looks like<textarea required minLength={8} maxLength={800} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Be specific so the whole group understands the goal."/></label>
      <div className="form-two"><label>Deposit per person<input required type="number" min="0.1" max="1000" step="0.1" value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>Group limit<select value={max} onChange={e=>{const next=e.target.value;setMax(next);if(Number(min)>Number(next))setMin(next)}}>{[3,4,5,6,8,10,15,20].map(n=><option key={n} value={n}>{n} people</option>)}</select></label></div>
      <div className="form-two"><label>Minimum group size<select value={min} onChange={e=>setMin(e.target.value)}>{[2,3,4,5].filter(n=>n<=Number(max)).map(n=><option key={n} value={n}>{n} people</option>)}</select></label><label>Deadline<input required type="date" min={new Date(Date.now()+6*86400000).toISOString().slice(0,10)} value={deadline} onChange={e=>setDeadline(e.target.value)}/></label></div>
      <div className="form-two"><label>Who can join?<select value={visibility} onChange={e=>setVisibility(e.target.value)}><option value="invite_only">Invite only (recommended)</option><option value="link">Link only</option><option value="public">Public</option></select></label><label>How is success checked?<select value={verification} onChange={e=>setVerification(e.target.value)}><option value="peer_vote">Daily proof + peer vote</option></select></label></div>
      <div className="modal-estimate"><span>Maximum pool if everyone deposits</span><b>{money(Number(amount||0)*Number(max||0))} USDC</b></div>
      <p className="modal-footnote">This saves the agreement and creates an invite link. It does not move funds. Next, deploy the escrow from the commitment room so members can deposit USDC on the group network.</p>
      <div className="modal-actions"><button type="button" className="secondary-wide" onClick={()=>setShowCreate(false)}>Cancel</button><button className="primary-wide" disabled={saving}>{saving?"Saving…":"Create commitment "}</button></div>
    </form></div>}
  </main>;
}
