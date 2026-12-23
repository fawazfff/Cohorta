"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import CommitmentDetailClient from "./CommitmentDetailClient";
type Invite={id:string;title:string;description:string;deposit_amount:string;deadline:string;max_participants:number;min_participants:number;member_count:number;status:string;visibility:string;verification_method:string};
export default function InviteLanding({code}:{code:string}){
 const [invite,setInvite]=useState<Invite|null>(null);const [loading,setLoading]=useState(true);const [error,setError]=useState("");
 useEffect(()=>{fetch("/api/invites/"+code,{cache:"no-store"}).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||"Invitation not found.");setInvite(d.commitment);}).catch(e=>setError(e.message)).finally(()=>setLoading(false));},[code]);
 if(loading)return <main className="page-shell"><div className="loading-state">Opening invitation…</div></main>;
 if(!invite)return <main className="page-shell"><Link href="/">Cohorta</Link><section className="empty-state"><h2>Invitation unavailable</h2><p>{error}</p><Link className="primary-button" href="/explore">Explore open groups ↗</Link></section></main>;
 return <CommitmentDetailClient id={invite.id} inviteCode={code}/>;
}
