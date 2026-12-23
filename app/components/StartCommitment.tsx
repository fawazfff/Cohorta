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
  const [verification,setVerification]=useState("evidence");
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");

  async function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setSaving(true);setError("");
    try{
      const response=await fetch("/api/commitments",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title,description,depositAmount:amount,maxParticipants:max,minParticipants:min,deadline:new Date(deadline+"T23:59:59").toISOString(),visibility,verificationMethod:verification})});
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

  if(!authenticated)return <main className="page-shell"><header className="page-header"><Link className="app-brand" href="/"><span className="brand-mark brand-logo-mark"><Image src="/cohorta-mark.svg" alt="" width={36} height={36}/></span><b>cohorta</b></Link><Link href="/how-it-works">How it works ↗</Link></header><section className="wallet-gate-card page-gate"><span className="micro-label">BEFORE YOU START</span><h1>Connect your wallet.</h1><p>Verify your Stellar wallet before you create a commitment. This uses a signed Testnet challenge and does not transfer funds.</p><button className="primary-wide" disabled={connecting} onClick={connect}>{connecting?"Connecting…":"Connect Stellar wallet ↗"}</button>{walletError&&<p className="wallet-gate-error">{walletError}</p>}<small>Connected wallet ownership is verified before we save your commitment.</small></section></main>;

  return <main className="page-shell"><header className="page-header"><Link className="app-brand" href="/"><span className="brand-mark brand-logo-mark"><Image src="/cohorta-mark.svg" alt="" width={36} height={36}/></span><b>cohorta</b></Link><div><span className="testnet-tag"><i/> TESTNET</span><Link href="/dashboard">Workspace ↗</Link></div></header><section className="form-page-intro"><span className="eyebrow">START SOMETHING TOGETHER</span><h1>Make the agreement.</h1><p>Set the goal, deadline and rules. Your group reviews these terms before anyone deposits.</p><small>Connected: {address?.slice(0,6)}…{address?.slice(-4)}</small></section><form className="create-modal standalone-form" onSubmit={submit}>
    <label>What are you committing to?<input required minLength={4} maxLength={80} value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Run three times every week"/></label>
    <label>Describe what success looks like<textarea required minLength={8} maxLength={800} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Be specific so everyone understands what counts as completion."/></label>
    <div className="form-two"><label>Deposit per person<input required type="number" min="0.1" max="1000" step="0.1" value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>Group limit<select value={max} onChange={e=>{const next=e.target.value;setMax(next);if(Number(min)>Number(next))setMin(next)}}>{[3,4,5,6,8,10,15,20].map(n=><option key={n} value={n}>{n} people</option>)}</select></label></div>
    <div className="form-two"><label>Minimum group size<select value={min} onChange={e=>setMin(e.target.value)}>{[2,3,4,5].filter(n=>n<=Number(max)).map(n=><option key={n} value={n}>{n} people</option>)}</select></label><label>Deadline<input required type="date" min={new Date(Date.now()+86400000).toISOString().slice(0,10)} value={deadline} onChange={e=>setDeadline(e.target.value)}/></label></div>
    <div className="form-two"><label>Who can join?<select value={visibility} onChange={e=>setVisibility(e.target.value)}><option value="link">Anyone with the link</option><option value="invite_only">Invite only</option></select></label><label>How is success checked?<select value={verification} onChange={e=>setVerification(e.target.value)}><option value="evidence">Evidence + peer review</option><option value="organizer">Organiser approval</option><option value="peer_vote">Peer vote</option></select></label></div>
    <div className="modal-estimate"><span>Maximum pool if everyone deposits</span><b>{(Number(amount||0)*Number(max||0)).toFixed(2)} USDC</b></div>
    <div className="truth-strip"><strong>Testnet only.</strong><span>Creating this saves the agreement and invite link. After creation, the organiser deploys the group escrow on Stellar Testnet. Members then approve their own USDC deposits.</span></div>
    {error&&<p className="wallet-gate-error">{error}</p>}
    <div className="modal-actions"><Link className="secondary-wide" href="/dashboard">Cancel</Link><button className="primary-wide" disabled={saving}>{saving?"Creating…":"Create commitment ↗"}</button></div>
  </form></main>;
}
