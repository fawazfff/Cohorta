"use client";
import { useEffect, useRef, useState } from "react";
type SoundKind = "click" | "select" | "action" | "success";
export function SiteEffects(){
 const [soundOn,setSoundOn]=useState(true);
 const [delight,setDelight]=useState("");
 const audioRef=useRef<AudioContext|null>(null);
 const enabledRef=useRef(true);
 useEffect(()=>{
  const saved=window.localStorage.getItem("cohorta-sound");
  const enabled=saved!=="off";setSoundOn(enabled);enabledRef.current=enabled;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  const getAudio=()=>{if(!audioRef.current)audioRef.current=new AudioContext();if(audioRef.current.state==="suspended")void audioRef.current.resume();return audioRef.current;};
  const tone=(frequency:number,duration:number,volume:number,delay=0)=>{if(!enabledRef.current)return;const ctx=getAudio();const osc=ctx.createOscillator();const gain=ctx.createGain();const start=ctx.currentTime+delay;osc.type="sine";osc.frequency.setValueAtTime(frequency,start);gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(volume,start+.008);gain.gain.exponentialRampToValueAtTime(.0001,start+duration);osc.connect(gain);gain.connect(ctx.destination);osc.start(start);osc.stop(start+duration+.02);};
  const play=(kind:SoundKind)=>{if(!enabledRef.current)return;if(kind==="select")tone(520,.055,.022);else if(kind==="action"){tone(390,.055,.026);tone(620,.09,.022,.045);}else if(kind==="success"){tone(523,.07,.023);tone(659,.08,.023,.07);tone(784,.12,.023,.14);}else tone(430,.04,.015);};
  const observer=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){entry.target.classList.add("motion-visible");observer.unobserve(entry.target);}}},{threshold:.1,rootMargin:"0px 0px -36px 0px"});
  const revealSelector=".section-heading,.simple-steps article,.flynet-proof,.truth-strip,.home-cta,.panel,.step-row,.drop-ready,.stat-card,.commitment-row,.detail-main-card,.detail-side-card,.activity-row,.welcome-row,.content-section-head";
  const prepare=(root:ParentNode=document)=>{root.querySelectorAll(revealSelector).forEach((el,i)=>{if(el.classList.contains("motion-ready"))return;el.classList.add("motion-ready");const v=i%4;if(v===1)el.classList.add("motion-from-left");if(v===2)el.classList.add("motion-from-right");if(v===3)el.classList.add("motion-scale");observer.observe(el);});};
  prepare();requestAnimationFrame(()=>document.body.classList.add("motion-booted"));
  const ripple=(event:PointerEvent,target:Element)=>{if(reduced.matches)return;const node=document.createElement("span");node.className="tap-ripple";node.style.left=event.clientX+"px";node.style.top=event.clientY+"px";document.body.appendChild(node);window.setTimeout(()=>node.remove(),520);target.classList.remove("micro-press");void(target as HTMLElement).offsetWidth;target.classList.add("micro-press");window.setTimeout(()=>target.classList.remove("micro-press"),180);};
  const pointerDown=(event:PointerEvent)=>{const el=event.target instanceof Element?event.target.closest("button,a,summary,[role='button']"):null;if(!el)return;ripple(event,el);if(el.matches(".restaurant-card,.commitment-row,.amount-grid button")){play("select");if("vibrate"in navigator)navigator.vibrate(7);}else if(el.matches(".primary-button,.send-button,.claim-button,.primary-wide,.wallet-button,.button")){play("action");if("vibrate"in navigator)navigator.vibrate(10);}else play("click");};
  const pointerMove=(event:PointerEvent)=>{const stage=document.querySelector<HTMLElement>(".hero-stage");if(!stage||reduced.matches)return;const rect=stage.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)return;stage.style.setProperty("--mx",((event.clientX-rect.left)/rect.width-.5).toFixed(3));stage.style.setProperty("--my",((event.clientY-rect.top)/rect.height-.5).toFixed(3));};
  const internalNav=(event:MouseEvent)=>{if(event.defaultPrevented||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||!(event.target instanceof Element))return;const a=event.target.closest("a");if(!a||a.target==="_blank"||a.hasAttribute("download"))return;const raw=a.getAttribute("href");if(!raw||raw.startsWith("#")||raw.startsWith("mailto:")||raw.startsWith("tel:"))return;const url=new URL(a.href,location.href);if(url.origin!==location.origin||url.pathname===location.pathname&&url.search===location.search||reduced.matches)return;event.preventDefault();document.body.classList.add("page-leaving");window.setTimeout(()=>{location.href=url.href;},260);};
  const mutation=new MutationObserver(records=>{for(const rec of records)for(const node of Array.from(rec.addedNodes))if(node instanceof Element)prepare(node);});
  mutation.observe(document.body,{childList:true,subtree:true});
  const onToast=(event:Event)=>{const msg=(event as CustomEvent<string>).detail;if(typeof msg==="string"&&msg){setDelight(msg);window.setTimeout(()=>setDelight(""),2400);}};
  const onKey=(event:KeyboardEvent)=>{if(event.target instanceof HTMLInputElement||event.target instanceof HTMLTextAreaElement)return;};
  document.addEventListener("pointerdown",pointerDown);document.addEventListener("pointermove",pointerMove,{passive:true});document.addEventListener("click",internalNav);document.addEventListener("keydown",onKey);window.addEventListener("cohorta:toast",onToast);
  return()=>{document.removeEventListener("pointerdown",pointerDown);document.removeEventListener("pointermove",pointerMove);document.removeEventListener("click",internalNav);document.removeEventListener("keydown",onKey);window.removeEventListener("cohorta:toast",onToast);mutation.disconnect();observer.disconnect();void audioRef.current?.close();audioRef.current=null;};
 },[]);
 const toggle=()=>{const next=!soundOn;setSoundOn(next);enabledRef.current=next;window.localStorage.setItem("cohorta-sound",next?"on":"off");};
 return <><div className="page-curtain" aria-hidden="true"><span>Cohorta</span></div>{delight?<div className="delight-toast" role="status">{delight}</div>:null}<button type="button" className={"sound-toggle "+(soundOn?"is-on":"")} onClick={toggle} aria-label={soundOn?"Mute Cohorta sounds":"Turn on Cohorta sounds"} title={soundOn?"Sound on":"Sound off"}><span aria-hidden="true">{soundOn?"♪":"×"}</span><small>{soundOn?"Sound on":"Sound off"}</small></button></>;
}
