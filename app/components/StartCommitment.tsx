"use client";
import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "./WalletProvider";

export default function StartCommitment() {
  const { authenticated, address, connect, connecting, error: walletError } = useWallet();
  const router = useRouter();
  const [title,setTitle]=useState("");
  const [description,setDescription]=useState("");
  const [amount,setAmount]=useState("2");
  const [max,setMax]=useState("5");
  const [min,setMin]=useState("2");
  const [deadline,setDeadline]=useState("");
  const [visibility,setVisibility]=useState("link");
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");

  async function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setSaving(true);setError("");
    try{
      const response=await fetch("/api/commitments",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title,description,depositAmount:amount,maxParticipants:max,minParticipants:min,deadline:new Date(deadline+"T23:59:59").toISOString(),visibility,verificationMethod:"peer_vote"})});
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

  if(!authenticated)return <main className="page-shell"><header className="page-header"><Link className="app-brand" href="/"><span className="brand-mark brand-logo-mark"><Image src="/cohorta-mark.svg" alt="" width={36} height={36}/></span><b>cohorta</b></Link><Link href="/how-it-works">How it works </Link></header><section className="wallet-gate-card page-gate"><span className="micro-label">BEFORE YOU START</span><h1>Connect your wallet.</h1><p>Verify your Stellar wallet before you create a commitment. This uses a signed Testnet challenge and does not transfer funds.</p><button className="primary-wide" disabled={connecting} onClick={connect}>{connecting?"Connecting…":"Connect Stellar wallet "}</button>{walletError&&<p className="wallet-gate-error">{walletError}</p>}<small>Connected wallet ownership is verified before we save your commitment.</small></section></main>;

  return <main className="page-shell"><header className="page-header"><Link className="app-brand" href="/"><span className="brand-mark brand-logo-mark"><Image src="/cohorta-mark.svg" alt="" width={36} height={36}/></span><b>cohorta</b></Link><div><span className="testnet-tag"><i/> TESTNET</span><Link href="/dashboard">Workspace </Link></div></header><section className="form-page-intro"><span className="eyebrow">START SOMETHING TOGETHER</span><h1>Make the agreement.</h1><p>Set the goal, deadline and rules. Your group reviews these terms before anyone deposits.</p><small>Connected: {address?.slice(0,6)}…{address?.slice(-4)}</small></section><form className="create-modal standalone-form" onSubmit={submit}>
    <label>What are you committing to?<input required minLength={4} maxLength={80} value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Run three times every week"/></label>
    <label>What counts as completion?<textarea required minLength={8} maxLength={800} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Set a clear result everyone can judge. Example: finish three workouts and upload a session record."/></label>
    <div className="form-two"><label>Deposit per person<input required type="number" min="0.1" max="1000" step="0.1" value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>Group limit<select value={max} onChange={e=>{const next=e.target.value;setMax(next);if(Number(min)>Number(next))setMin(next)}}>{[3,4,5,6,8,10,15,20].map(n=><option key={n} value={n}>{n} people</option>)}</select></label></div>
    <div className="form-two"><label>Minimum group size<select value={min} onChange={e=>setMin(e.target.value)}>{[2,3,4,5].filter(n=>n<=Number(max)).map(n=><option key={n} value={n}>{n} people</option>)}</select></label><label>Deadline<input required type="date" min={new Date(Date.now()+86400000).toISOString().slice(0,10)} value={deadline} onChange={e=>setDeadline(e.target.value)}/></label></div>
    <div className="form-two"><label>Who can join?<select value={visibility} onChange={e=>setVisibility(e.target.value)}><option value="link">Anyone with the link</option><option value="invite_only">Invite only</option></select></label><div className="verification-fixed"><span>HOW COMPLETION IS VERIFIED</span><b>Evidence + group vote</b><small>Deposited members review each submission. The required majority is calculated from the funded group size.</small></div></div>
    <div className="modal-estimate"><span>Maximum pool if everyone deposits</span><b>{(Number(amount||0)*Number(max||0)).toFixed(2)} USDC</b></div>
    <section className="agreement-preview"><span>BEFORE ANYONE DEPOSITS</span><h3>These rules are locked into the commitment.</h3><p>Everyone sees the goal, completion criteria, deadline and deposit before joining. After the deadline, other deposited members vote on each submitted result. At least a majority of the other deposited members must cast a vote, and approvals must outnumber rejections.</p><p>Approved members get their deposit back and split failed members&apos; deposits equally. If someone submits evidence but does not receive enough votes, the whole group is refunded. A member who never submits evidence can forfeit their deposit.</p></section>
    <div className="truth-strip"><strong>Testnet only.</strong><span>Creating this saves the agreement and invite link. The organiser deploys the group escrow on Stellar Testnet. Every member approves their own USDC deposit and completion record.</span></div>
    {error&&<p className="wallet-gate-error">{error}</p>}
    <div className="modal-actions"><Link className="secondary-wide" href="/dashboard">Cancel</Link><button className="primary-wide" disabled={saving}>{saving?"Creating…":"Create commitment "}</button></div>
  </form></main>;
}
