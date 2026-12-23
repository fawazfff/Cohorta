"use client";
import { useState } from "react";
export default function CohortaNav(){
 const [open,setOpen]=useState(false);
 return <nav className="nav shell site-nav">
  <a className="brand" href="/" aria-label="Cohorta home"><span className="brand-mark">C</span><span>Cohorta</span></a>
  <div className="nav-links"><a href="#how">How it works</a><a href="/dashboard">Workspace</a><a href="/dashboard">My commitments</a></div>
  <div className="nav-actions"><span className="live-pill"><i/> STELLAR TESTNET</span><a className="ghost-button nav-send-button" href="/dashboard">Open app</a><button type="button" className="mobile-menu-button" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><span>{open?"×":"☰"}</span><small>Menu</small></button></div>
  {open&&<div className="mobile-site-menu"><div className="mobile-menu-head"><span>Explore Cohorta</span><button type="button" onClick={()=>setOpen(false)}>×</button></div><a href="#how" onClick={()=>setOpen(false)}>How it works <b>→</b></a><a href="/dashboard" onClick={()=>setOpen(false)}>Workspace <b>→</b></a><a className="mobile-menu-primary" href="/dashboard" onClick={()=>setOpen(false)}>Open Cohorta <b>→</b></a></div>}
 </nav>;
}
