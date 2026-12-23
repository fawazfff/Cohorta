"use client";

import { useEffect, useMemo, useState } from "react";

type Commitment = { id: string; title: string; detail: string; amount: number; members: number; max: number; deadline: string; status: "Open" | "In progress" | "Review"; joined: boolean };

const initial: Commitment[] = [
  { id: "CM-2048", title: "Morning miles club", detail: "Run three mornings a week for the next 30 days.", amount: 2, members: 3, max: 5, deadline: "Jan 18, 2027", status: "In progress", joined: true },
  { id: "CM-2047", title: "Ship one thing every week", detail: "Build and share one small project every Sunday.", amount: 5, members: 4, max: 6, deadline: "Jan 25, 2027", status: "Open", joined: true },
  { id: "CM-2046", title: "Read before bed", detail: "Read for at least 20 minutes, five nights a week.", amount: 1, members: 5, max: 5, deadline: "Jan 12, 2027", status: "Review", joined: false },
];

const nav = [{ label: "Overview", icon: "⌂" }, { label: "My commitments", icon: "◫" }, { label: "Explore groups", icon: "◎" }, { label: "Activity", icon: "↗" }];
const money = (n: number) => n.toFixed(2);

export default function DashboardClient() {
  const [items, setItems] = useState<Commitment[]>(initial);
  const [active, setActive] = useState("Overview");
  const [showCreate, setShowCreate] = useState(false);
  const [selected, setSelected] = useState<Commitment | null>(null);
  const [walletOpen, setWalletOpen] = useState(false);
  const [walletConnected, setWalletConnected] = useState(false);
  const [notice, setNotice] = useState("");
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [amount, setAmount] = useState("2");
  const [max, setMax] = useState("5");
  const [deadline, setDeadline] = useState("2027-01-18");
  const [verification, setVerification] = useState("Evidence + peer review");

  useEffect(() => {
    try { const saved = localStorage.getItem("cohorta-commitments"); if (saved) setItems(JSON.parse(saved)); } catch {}
  }, []);
  useEffect(() => { try { localStorage.setItem("cohorta-commitments", JSON.stringify(items)); } catch {} }, [items]);

  const pool = useMemo(() => items.filter(x => x.joined).reduce((sum, x) => sum + x.amount * x.members, 0), [items]);
  const visible = active === "My commitments" ? items.filter(x => x.joined) : active === "Explore groups" ? items.filter(x => !x.joined || x.status === "Open") : items;
  const flash = (message: string) => { setNotice(message); window.dispatchEvent(new CustomEvent("cohorta:toast", { detail: message })); window.setTimeout(() => setNotice(""), 3200); };

  function createCommitment(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const next: Commitment = { id: "CM-" + Math.floor(2000 + Math.random() * 7000), title, detail, amount: Number(amount), members: 1, max: Number(max), deadline: new Date(deadline + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }), status: "Open", joined: true };
    setItems(current => [next, ...current]);
    setShowCreate(false); setActive("My commitments"); setTitle(""); setDetail(""); setAmount("2"); setMax("5");
    flash("Commitment created in this preview. Wallet deposits are not connected yet.");
  }

  function join(item: Commitment) {
    setItems(current => current.map(x => x.id === item.id ? { ...x, joined: true, members: Math.min(x.max, x.members + 1) } : x));
    setSelected({ ...item, joined: true, members: Math.min(item.max, item.members + 1) });
    flash("Added to your preview commitments. Connect a wallet to deposit on testnet.");
  }

  function copyInvite(item: Commitment) {
    const url = window.location.origin + "/join/" + item.id.toLowerCase();
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(() => flash("Invite link copied.")).catch(() => flash(url));
    else flash(url);
  }

  return <main className="app-frame">
    <aside className="app-sidebar">
      <a className="app-brand" href="/"><span className="brand-mark">c<span>.</span></span><b>cohorta</b></a>
      <div className="sidebar-label">WORKSPACE</div>
      <nav className="side-nav">{nav.map(n=><button key={n.label} onClick={()=>{setActive(n.label);setSelected(null)}} className={active===n.label?"active":""}><span className="side-icon">{n.icon}</span>{n.label}{n.label==="Activity"&&<i className="side-count">2</i>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="network-card"><span className="network-pulse"/><div><b>Stellar testnet</b><small>Connected network</small></div><span className="network-chevron">⌄</span></div><button className="profile-mini" onClick={()=>setWalletOpen(true)}><span className="profile-avatar">F</span><span><b>Fawaz</b><small>{walletConnected?"Wallet connected":"Preview account"}</small></span><span className="profile-dots">···</span></button></div>
    </aside>

    <section className="app-main">
      <header className="app-topbar"><div className="breadcrumbs"><span>Workspace</span><b>/</b><strong>{selected ? selected.title : active}</strong></div><div className="topbar-actions"><span className="testnet-tag"><i/> TESTNET</span><button className="icon-button" aria-label="Notifications" onClick={()=>{setActive("Activity");setSelected(null)}}>♧<i/></button><button className="wallet-button" onClick={()=>setWalletOpen(true)}>{walletConnected?"Wallet connected":"Connect wallet"} <span>↗</span></button></div></header>

      {selected ? <div className="workspace-content">
        <button className="back-link" onClick={()=>setSelected(null)}>← Back to {active.toLowerCase()}</button>
        <div className="detail-heading"><div><span className="detail-id">{selected.id} · GROUP COMMITMENT</span><h1>{selected.title}</h1><p>{selected.detail}</p></div><span className={"commit-status "+selected.status.toLowerCase().replace(" ","-")}>{selected.status}</span></div>
        <div className="detail-grid"><div className="detail-main-card"><div className="detail-card-head"><div><span className="micro-label">THE SHARED POOL</span><h2>{money(selected.amount * selected.members)} <small>USDC</small></h2></div><span className="detail-icon">↗</span></div><div className="pool-track detail-track">{Array.from({length:selected.max}).map((_,i)=><i key={i} className={i<selected.members?"":"empty"}/>)}</div><div className="detail-meta"><span>{selected.members} of {selected.max} members</span><span>{Math.round(selected.members/selected.max*100)}% full</span></div><div className="detail-separator"/><div className="detail-info-row"><span>Each participant deposits</span><b>{money(selected.amount)} USDC</b></div><div className="detail-info-row"><span>Deadline</span><b>{selected.deadline}</b></div><div className="detail-info-row"><span>Verification</span><b>{verification}</b></div><div className="detail-info-row"><span>Network</span><b>Stellar Testnet</b></div></div>
        <div className="detail-side-card"><span className="micro-label">YOUR NEXT STEP</span><h3>{selected.joined?"You're part of this group.":"Join this commitment."}</h3><p>{selected.joined?"Share the invite with your group, then connect your wallet to make the deposit.":"Join the group and agree to the rules before depositing."}</p>{selected.joined?<><button className="primary-wide" onClick={()=>copyInvite(selected)}>Copy invite link <span>↗</span></button><button className="secondary-wide" onClick={()=>setWalletOpen(true)}>Connect wallet</button></>:<button className="primary-wide" onClick={()=>join(selected)}>Join group <span>↗</span></button>}<div className="safety-note"><span>⌑</span><p>Deposits are handled by a Soroban contract. This preview does not move funds.</p></div></div></div>
      </div> : <div className="workspace-content">
        <div className="welcome-row"><div><span className="eyebrow"><span className="eyebrow-line"/> YOUR COMMITMENT SPACE</span><h1>{active==="Overview"?"Good things happen when you show up.":active}</h1><p>{active==="Overview"?"Keep your word, keep each other going. Here's where your groups stand.":active==="My commitments"?"The promises you've made with your people.":active==="Explore groups"?"Find a group goal worth showing up for.":"A clear record of what happens across your groups."}</p></div><button className="button button-blue create-button" onClick={()=>setShowCreate(true)}>New commitment <span>＋</span></button></div>

        {active==="Overview" && <div className="stat-grid"><div className="stat-card"><span>YOUR GROUPS</span><strong>{items.filter(x=>x.joined).length.toString().padStart(2,"0")}</strong><small>Commitments you're part of</small><i className="stat-symbol">◫</i></div><div className="stat-card"><span>SHARED POOL</span><strong>{money(pool)} <em>USDC</em></strong><small>Across your active groups</small><i className="stat-symbol">◎</i></div><div className="stat-card"><span>PEOPLE SHOWING UP</span><strong>{items.filter(x=>x.joined).reduce((s,x)=>s+x.members,0).toString().padStart(2,"0")}</strong><small>Participants across your groups</small><i className="stat-symbol">↗</i></div></div>}

        <div className="content-section-head"><div><span className="micro-label">{active==="Explore groups"?"OPEN TO JOIN":"YOUR GROUPS"}</span><h2>{active==="Overview"?"Your commitments":active==="Explore groups"?"Groups looking for people":active==="My commitments"?"All your commitments":"Recent activity"}</h2></div>{active!=="Activity"&&<button className="quiet-link" onClick={()=>setActive(active==="Explore groups"?"Overview":"My commitments")}>{active==="Explore groups"?"Back to overview":"View all"} <span>↗</span></button>}</div>

        {active==="Activity" ? <div className="activity-list"><div className="activity-row"><span className="activity-dot blue"/> <div><b>You joined Morning miles club</b><small>Today · Commitment CM-2048</small></div><span className="activity-amount">2.00 USDC</span></div><div className="activity-row"><span className="activity-dot green"/> <div><b>Ship one thing every week is open</b><small>Yesterday · Commitment CM-2047</small></div><span className="activity-amount">4 / 6 joined</span></div><div className="activity-row"><span className="activity-dot amber"/> <div><b>Read before bed entered review</b><small>Dec 21 · Commitment CM-2046</small></div><span className="activity-amount">Review</span></div><p className="preview-disclaimer">Preview activity only. On-chain events will appear here after wallet and contract integration.</p></div> : <div className="commitment-list">{visible.length===0?<div className="empty-state"><span>◫</span><h3>Nothing here yet</h3><p>Start a commitment or explore a group to get going.</p><button className="button button-blue" onClick={()=>setShowCreate(true)}>Create commitment <span>＋</span></button></div>:visible.map((item,i)=><article className="commitment-row" key={item.id} style={{animationDelay:(i*.07)+"s"}}><div className="commitment-symbol">{item.title.slice(0,1).toUpperCase()}</div><div className="commitment-name"><span>{item.id}</span><h3>{item.title}</h3><p>{item.detail}</p></div><div className="commitment-participants"><div className="mini-avatars"><i>F</i><i>A</i><i>M</i></div><span>{item.members} / {item.max} people</span></div><div className="commitment-pool"><b>{money(item.amount*item.members)} <small>USDC</small></b><span>{money(item.amount)} each</span></div><div className="commitment-deadline"><span>DEADLINE</span><b>{item.deadline}</b></div><span className={"commit-status "+item.status.toLowerCase().replace(" ","-")}>{item.status}</span><button className="row-open" onClick={()=>setSelected(item)} aria-label={"Open "+item.title}>↗</button></article>)}</div>}
      </div>}
    </section>

    {showCreate&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowCreate(false)}}><form className="create-modal" onSubmit={createCommitment}><div className="modal-head"><div><span className="micro-label">START SOMETHING TOGETHER</span><h2>New commitment</h2><p>Set the terms before you invite your people.</p></div><button type="button" className="modal-close" onClick={()=>setShowCreate(false)}>×</button></div><label>What are you committing to?<input required minLength={4} value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Run three times every week"/></label><label>Give your group a little context<textarea required value={detail} onChange={e=>setDetail(e.target.value)} placeholder="What does success look like? Be clear so everyone agrees."/></label><div className="form-two"><label>Deposit per person<div className="input-suffix"><input required type="number" min="0.1" step="0.1" value={amount} onChange={e=>setAmount(e.target.value)}/><span>USDC</span></div></label><label>Group size<select value={max} onChange={e=>setMax(e.target.value)}><option value="3">3 people</option><option value="4">4 people</option><option value="5">5 people</option><option value="6">6 people</option><option value="8">8 people</option><option value="10">10 people</option></select></label></div><div className="form-two"><label>Deadline<input required type="date" min={new Date().toISOString().slice(0,10)} value={deadline} onChange={e=>setDeadline(e.target.value)}/></label><label>How will you verify?<select value={verification} onChange={e=>setVerification(e.target.value)}><option>Evidence + peer review</option><option>Organizer approval</option><option>Peer vote</option></select></label></div><div className="modal-estimate"><span>Potential shared pool</span><b>{money(Number(amount||0)*Number(max||0))} USDC <small>if everyone joins</small></b></div><div className="modal-actions"><button type="button" className="secondary-wide" onClick={()=>setShowCreate(false)}>Cancel</button><button className="primary-wide" type="submit">Create commitment <span>↗</span></button></div><p className="modal-footnote">This creates a local preview only. Your group will review and accept terms before any testnet deposit.</p></form></div>}

    {walletOpen&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setWalletOpen(false)}}><div className="wallet-modal"><button className="modal-close" onClick={()=>setWalletOpen(false)}>×</button><div className="wallet-mark">✳</div><span className="micro-label">STELLAR TESTNET</span><h2>Bring your wallet.</h2><p>Connect a Stellar wallet to associate your account, deposit test USDC and receive payouts.</p><div className="wallet-provider"><span className="provider-icon">S</span><div><b>Stellar browser wallet</b><small>Wallet integration is being connected.</small></div><span className="provider-soon">SOON</span></div><button className="secondary-wide" onClick={()=>{setWalletOpen(false);flash("Wallet authentication is not connected yet.")}}>Got it</button><p className="modal-footnote">Never share your secret key. Cohorta will only request transaction signatures.</p></div></div>}
    {notice&&<div className="toast-message"><span>✓</span>{notice}</div>}
  </main>;
}
