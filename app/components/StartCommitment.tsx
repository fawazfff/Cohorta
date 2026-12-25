"use client";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "./WalletProvider";
import WalletButton from "./WalletButton";
import NetworkSelector from "./NetworkSelector";
import { mainnetEnabled, MAINNET_GATE_MESSAGE } from "@/lib/networks";

export default function StartCommitment() {
  const { authenticated, address, connect, connecting, error: walletError, network } = useWallet();
  const [mainnetConfirmed,setMainnetConfirmed]=useState(false);
  const router = useRouter();
  const [title,setTitle]=useState("Ship in public for 14 days");
  const [description,setDescription]=useState("Post one shipped update every day with a GitHub commit, pull request or live link. Include the daily proof code in the update note.");
  const [amount,setAmount]=useState("2");
  const [max,setMax]=useState("5");
  const [min,setMin]=useState("2");
  const [deadline,setDeadline]=useState(()=>new Date(Date.now()+14*86400000).toISOString().slice(0,10));
  const [visibility,setVisibility]=useState("invite_only");
  const [template,setTemplate]=useState("build_in_public");
  const [durationDays,setDurationDays]=useState("14");
  const [graceDays,setGraceDays]=useState("2");
  const [dailyCheckins,setDailyCheckins]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");

  useEffect(()=>{ if(new URLSearchParams(window.location.search).get("demo")==="1"){ applyTemplate("demo"); setVisibility("link"); }
  },[]);
  function applyTemplate(next:string){
    setTemplate(next);
    if(next==="build_in_public"){setTitle("Ship in public for 14 days");setDescription("Post one shipped update every day with a GitHub commit, pull request or live link. Include the daily proof code in the update note.");setDurationDays("14");setGraceDays("2");setDailyCheckins(true);}
    if(next==="study_logbook"){setTitle("Study and log every day");setDescription("Complete a focused study or SIWES logbook entry every day and share the dated proof link with the daily proof code.");setDurationDays("14");setGraceDays("2");setDailyCheckins(true);}
    if(next==="fitness"){setTitle("Move every day for 14 days");setDescription("Complete the agreed workout or step target every day and share a dated activity record or photo showing the daily proof code.");setDurationDays("14");setGraceDays("2");setDailyCheckins(true);}
    if(next==="demo"){setTitle("Cohorta 10-minute demo");setDescription("Demo goal: submit one proof link with today's proof code, then vote during the five-minute review window.");setDurationDays("1");setGraceDays("0");setDailyCheckins(true);setAmount("1");setMin("2");setMax("3");}
    if(next==="custom"){setTitle("");setDescription("");}
    const days=next==="demo"?0:14;
    setDeadline(new Date(Date.now()+days*86400000).toISOString().slice(0,10));
  }

  async function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(template!=="demo"&&dailyCheckins){const required=Math.max(1,Number(durationDays||1)-Number(graceDays||0));const daysAvailable=Math.ceil((new Date(deadline+"T23:59:59").getTime()-Date.now())/86400000);if(daysAvailable<required){setError(`This plan needs ${required} daily check-ins but the deadline only leaves ${Math.max(0,daysAvailable)} day(s). Move the deadline or reduce duration/grace.`);return;}}
    if(network==="mainnet"&&!mainnetEnabled()){setError(MAINNET_GATE_MESSAGE);return;}
    if(network==="mainnet"&&!mainnetConfirmed){setError("Confirm you understand mainnet uses real USDC and the contract is unaudited.");return;}
    setSaving(true);setError("");
    try{
      const response=await fetch("/api/commitments",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title,description,depositAmount:amount,maxParticipants:max,minParticipants:min,deadline:template==="demo"?new Date(Date.now()+10*60000).toISOString():new Date(deadline+"T23:59:59").toISOString(),visibility,verificationMethod:"peer_vote",template,durationDays,graceDays,dailyCheckins,isDemo:template==="demo",network:template==="demo"?"testnet":network})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Could not create commitment.");
      if(visibility==="link"){
        const inviteUrl=window.location.origin+result.inviteUrl;
        try{await navigator.clipboard.writeText(inviteUrl)}catch{}
      }
      router.push("/commitments/"+result.commitmentId+"?created=1");
    }catch(cause){setError(cause instanceof Error?cause.message:"Could not create commitment.");}
    finally{setSaving(false);}
  }

  if(!authenticated)return <main className="page-shell"><header className="page-header"><Link className="app-brand" href="/"><span className="brand-mark brand-logo-mark"><Image src="/cohorta-mark.svg" alt="" width={36} height={36}/></span><b>cohorta</b></Link><Link href="/how-it-works">How it works </Link></header><section className="wallet-gate-card page-gate"><span className="micro-label">BEFORE YOU START</span><h1>Connect your wallet.</h1><p>Choose your network, then verify your Stellar wallet before you create a commitment. Signing the challenge does not transfer funds.</p><NetworkSelector/><button className="primary-wide" disabled={connecting} onClick={connect}>{connecting?"Connecting…":"Connect Stellar wallet "}</button>{walletError&&<p className="wallet-gate-error" role="alert">{walletError}</p>}<small>Connected wallet ownership is verified before we save your commitment.</small></section></main>;

  return <main className="page-shell"><header className="page-header"><Link className="app-brand" href="/"><span className="brand-mark brand-logo-mark"><Image src="/cohorta-mark.svg" alt="" width={36} height={36}/></span><b>cohorta</b></Link><div><span className="testnet-tag"><i/> {network.toUpperCase()}</span><Link href="/dashboard">Workspace </Link><WalletButton/></div></header><section className="form-page-intro"><span className="eyebrow">START SOMETHING TOGETHER</span><h1>Make the agreement.</h1><p>Set the goal, deadline and rules. Your group reviews these terms before anyone deposits.</p><small>Connected: {address?.slice(0,6)}…{address?.slice(-4)}</small></section><form className="create-modal standalone-form" onSubmit={submit}>
    <label>Start from a proven template<select value={template} onChange={e=>applyTemplate(e.target.value)}><option value="build_in_public">Build in public — daily GitHub proof</option><option value="study_logbook">Study / SIWES logbook — daily entry</option><option value="fitness">Fitness — daily activity proof</option><option value="demo">Judge demo — 10 minutes + 5-minute review</option><option value="custom">Custom goal</option></select></label>
    <NetworkSelector/>{network==="mainnet"&&mainnetEnabled()&&<label><input type="checkbox" checked={mainnetConfirmed} onChange={e=>setMainnetConfirmed(e.target.checked)}/> I understand this group uses real USDC on Stellar Mainnet, fees are real XLM, and the contract is unaudited.</label>}<label>What are you committing to?<input required minLength={4} maxLength={80} value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Run three times every week"/></label>
    <label>What counts as completion?<textarea required minLength={8} maxLength={800} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Set a clear result everyone can judge. Example: finish three workouts and upload a session record."/></label>
    <div className="form-two"><label>Deposit per person<input required type="number" min="0.1" max="1000" step="0.1" value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>Group limit<select value={max} onChange={e=>{const next=e.target.value;setMax(next);if(Number(min)>Number(next))setMin(next)}}>{[3,4,5,6,8,10,15,20].map(n=><option key={n} value={n}>{n} people</option>)}</select></label></div>
    <div className="form-two"><label>Minimum group size<select value={min} onChange={e=>setMin(e.target.value)}>{[2,3,4,5].filter(n=>n<=Number(max)).map(n=><option key={n} value={n}>{n} people</option>)}</select></label><label>Deadline<input required type="date" disabled={template==="demo"} min={new Date(Date.now()+86400000).toISOString().slice(0,10)} value={deadline} onChange={e=>setDeadline(e.target.value)}/></label></div>
    <div className="form-two"><label>Duration (days)<input required type="number" min="1" max="90" value={durationDays} onChange={e=>setDurationDays(e.target.value)}/></label><label>Grace days<input required type="number" min="0" max="14" value={graceDays} onChange={e=>setGraceDays(e.target.value)}/></label></div>
    <label><input type="checkbox" checked={dailyCheckins} onChange={e=>setDailyCheckins(e.target.checked)}/> Daily check-ins with a proof code ({Math.max(1,Number(durationDays||1)-Number(graceDays||0))} required)</label>
    <div className="form-two"><label>Who can join?<select value={visibility} onChange={e=>setVisibility(e.target.value)}><option value="invite_only">Invite only (recommended)</option><option value="link">Link only — not listed publicly</option><option value="public">Public — listed on Explore</option></select></label><div className="verification-fixed"><span>HOW COMPLETION IS VERIFIED</span><b>Evidence + group vote</b><small>Every deposited peer can vote. Majority of votes cast decides; zero votes refunds only that member.</small></div></div>
    <div className="modal-estimate"><span>Maximum pool · daily slice · if one person fails</span><b>{(Number(amount||0)*Number(max||0)).toFixed(2)} USDC · {(Number(amount||0)/Math.max(1,Number(durationDays||1))).toFixed(2)}/day · each successful member gets {(Number(amount||0)+Number(amount||0)/Math.max(1,Number(max||1)-1)).toFixed(2)} USDC</b></div>
    <section className="agreement-preview"><span>BEFORE ANYONE DEPOSITS</span><h3>These rules are locked into the commitment.</h3><p>Everyone sees the goal, completion criteria, deadline and deposit before joining. After the deadline, other deposited members vote on each submitted result. Every other deposited member can vote until review closes, and approvals must outnumber rejections among votes cast.</p><p>Approved members get their deposit back and split failed members&apos; deposits equally. If someone submits evidence but receives zero votes, only that member is refunded. A member who never submits evidence can forfeit their deposit.</p></section>
    {network==="mainnet"?<div className="truth-strip"><strong>Mainnet, real money.</strong><span>Creating this saves the agreement and invite link. The organiser deploys the group escrow on Stellar Mainnet and pays the deploy fee in real XLM. Every member needs real USDC, a USDC trustline, and XLM for fees.</span></div>:<div className="truth-strip"><strong>Testnet.</strong><span>Creating this saves the agreement and invite link. The organiser deploys the group escrow on Stellar Testnet. Every member approves their own test USDC deposit and completion record.</span></div>}
    {error&&<p className="wallet-gate-error" role="alert">{error}</p>}
    <div className="modal-actions"><Link className="secondary-wide" href="/dashboard">Cancel</Link><button className="primary-wide" disabled={saving}>{saving?"Creating…":"Create commitment "}</button></div>
  </form></main>;
}
