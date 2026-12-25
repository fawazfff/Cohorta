"use client";
import {useState} from "react";
import Link from "next/link";
import Image from "next/image";
import WalletButton from "./WalletButton";
export default function CohortaNav(){
 const [open,setOpen]=useState(false);
 return <nav className="nav shell site-nav">
  <Link className="brand" href="/" aria-label="Cohorta home"><Image src="/cohorta-mark.svg" alt="" width={32} height={32} className="brand-logo"/><span>Cohorta</span></Link>
  <div className="nav-links"><Link href="/how-it-works">How it works</Link><Link href="/explore">Explore groups</Link><Link href="/dashboard">Workspace</Link></div>
  <div className="nav-actions"><span className="live-pill"><i/> STELLAR · TESTNET / MAINNET</span><WalletButton/><Link className="ghost-button nav-send-button" href="/start">Start a commitment</Link><button type="button" className="mobile-menu-button" aria-expanded={open} aria-controls="mobile-site-menu" onClick={()=>setOpen(v=>!v)}><span>{open?"Close":"Menu"}</span></button></div>
  {open&&<div className="mobile-site-menu" id="mobile-site-menu"><div className="mobile-menu-head"><span>Explore Cohorta</span><button type="button" aria-label="Close menu" onClick={()=>setOpen(false)}>×</button></div><Link href="/how-it-works" onClick={()=>setOpen(false)}>How it works <b></b></Link><Link href="/explore" onClick={()=>setOpen(false)}>Explore groups <b></b></Link><Link href="/dashboard" onClick={()=>setOpen(false)}>Workspace <b></b></Link><Link className="mobile-menu-primary" href="/start" onClick={()=>setOpen(false)}>Start a commitment <b></b></Link><div className="mobile-menu-wallet"><WalletButton/></div></div>}
 </nav>;
}
