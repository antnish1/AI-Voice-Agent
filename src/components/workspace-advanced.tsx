"use client";
import {useEffect,useId,useRef,useState,type ReactNode} from "react";
import {useRouter,usePathname} from "next/navigation";
import {createPortal} from "react-dom";
import "./workspace-advanced.css";
type Accent="default"|"blue"|"teal"|"purple"|"graphite";
type Health={database?:string;durationMs?:number;lastCallSync?:string|null;checkedAt?:string;sarvam?:string;telephony?:string;webhook?:string};
const accents:Accent[]=["default","blue","teal","purple","graphite"];
const shortcuts=[["D","Dashboard","/dashboard"],["C","Campaigns","/campaigns"],["U","Customers","/customers"],["L","Call logs","/call-logs"],["R","Reports","/reports"],["S","Settings","/settings"]] as const;
const accentOptions:Record<Accent,{label:string;color:string}>={default:{label:"Default (Red)",color:"#bd1230"},blue:{label:"Blue",color:"#1d70b8"},teal:{label:"Teal",color:"#087d77"},purple:{label:"Purple",color:"#7654b1"},graphite:{label:"Graphite",color:"#526271"}};
type AdvancedIconName="tools"|"code"|"shield"|"wifi"|"fullscreen"|"refresh"|"chevron"|"check"|"alert"|"info";
const iconPaths:Record<AdvancedIconName,string>={tools:"M3 7h18v14H3zM8 7V3h8v4M3 12h18M10 12v3h4v-3",code:"m8 6-6 6 6 6m8-12 6 6-6 6M14 3l-4 18",shield:"m12 2 9 4v6c0 5-5 8-9 10-4-2-9-5-9-10V6zM8 12l3 3 5-6",wifi:"M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0m-11 4a6 6 0 0 1 8 0m-4 4h.01",fullscreen:"M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5",refresh:"M20 7v5h-5M20 12a8 8 0 1 0-2 6",chevron:"m6 15 6-6 6 6",check:"M5 12l4 4L19 6",alert:"M12 8v5m0 3h.01M12 3 2 21h20z",info:"M12 11v6m0-10h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0"};
function AdvancedIcon({name}:{name:AdvancedIconName}){return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={iconPaths[name]}/></svg>;}
function AdvancedSection({title,icon,action,children,defaultOpen=true}:{title:string;icon:AdvancedIconName;action?:ReactNode;children:ReactNode;defaultOpen?:boolean}){
 const [open,setOpen]=useState(defaultOpen),id=useId();
 return <section className="frontier-advanced-card" data-open={open}><header className="frontier-advanced-card-head"><button type="button" className="frontier-advanced-section-toggle" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(v=>!v)}><span className="frontier-advanced-icon"><AdvancedIcon name={icon}/></span><span className="frontier-advanced-title"><strong>{title}</strong></span><span className="frontier-advanced-chevron"><AdvancedIcon name="chevron"/></span></button>{action&&<div className="frontier-advanced-head-action">{action}</div>}</header><div id={id} className="frontier-advanced-collapse" inert={!open}><div className="frontier-advanced-collapse-inner">{children}</div></div></section>;
}
export function WorkspaceAdvanced({userId}:{userId:string}){
 const router=useRouter(),path=usePathname(),key="frontier:accent:"+userId;
 const [accent,setAccent]=useState<Accent>("default"),[ready,setReady]=useState(false),[online,setOnline]=useState(true),[full,setFull]=useState(false),[fullscreenError,setFullscreenError]=useState(""),[health,setHealth]=useState<Health|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const controller=useRef<AbortController|null>(null);
 const [settingsHost,setSettingsHost]=useState<HTMLElement|null>(null);
 useEffect(()=>{if(path!=="/settings"){setSettingsHost(null);return;}const find=()=>setSettingsHost(document.getElementById("workspace-advanced-settings"));find();const observer=new MutationObserver(find);observer.observe(document.body,{childList:true,subtree:true});return()=>observer.disconnect();},[path]);
 useEffect(()=>{try{const a=localStorage.getItem(key) as Accent;setAccent(accents.includes(a)?a:"default");}catch{setAccent("default");}setReady(true);},[key]);
 useEffect(()=>{if(!ready)return;document.documentElement.dataset.workspaceAccent=accent;try{localStorage.setItem(key,accent);}catch{}return()=>{delete document.documentElement.dataset.workspaceAccent;};},[accent,key,ready]);
 useEffect(()=>{const update=()=>setOnline(navigator.onLine),fullscreen=()=>setFull(Boolean(document.fullscreenElement));update();fullscreen();window.addEventListener("online",update);window.addEventListener("offline",update);document.addEventListener("fullscreenchange",fullscreen);return()=>{window.removeEventListener("online",update);window.removeEventListener("offline",update);document.removeEventListener("fullscreenchange",fullscreen);controller.current?.abort();};},[]);
 useEffect(()=>{const handle=(e:KeyboardEvent)=>{if(!e.altKey||!e.shiftKey||e.ctrlKey||e.metaKey||e.repeat||document.querySelector("dialog[open],[role=dialog][aria-modal=true]")||((e.target as HTMLElement|null)?.closest("input,textarea,select,[contenteditable=true]")))return;const match=shortcuts.find(s=>s[0]===e.key.toUpperCase());if(match){e.preventDefault();router.push(match[2]);}};window.addEventListener("keydown",handle);return()=>window.removeEventListener("keydown",handle);},[router]);
 const check=async()=>{controller.current?.abort();const abort=new AbortController();controller.current=abort;setBusy(true);setError("");setHealth(null);const timeout=setTimeout(()=>abort.abort(),8000);try{const res=await fetch("/api/workspace-health",{cache:"no-store",signal:abort.signal});const data=await res.json();if(!res.ok)throw Error("Database check unavailable.");setHealth(data);}catch{setError("Health check unavailable. Try again.");}finally{clearTimeout(timeout);if(controller.current===abort)setBusy(false);}};
 const toggleFull=async()=>{setFullscreenError("");try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else setFullscreenError("Fullscreen is not supported by this browser.");}catch{setFullscreenError("Fullscreen could not be changed.");}};
 const date=(v?:string|null)=>v?new Date(v).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}):"No recorded sync";
 return <><div className="frontier-fullscreen-control"><button type="button" className="frontier-fullscreen-button" aria-pressed={full} title={full?"Exit fullscreen":"Enter fullscreen"} onClick={()=>void toggleFull()}>{full?"Exit Fullscreen":"Fullscreen"}</button>{fullscreenError&&<span className="frontier-fullscreen-error" role="alert">{fullscreenError}</span>}</div>{path==="/settings"&&settingsHost?createPortal(<div className="frontier-advanced-panel">
 <AdvancedSection title="Workspace Tools" icon="tools">
  <div className="frontier-advanced-tools"><div className="frontier-advanced-tool"><label htmlFor="frontier-advanced-accent"><strong>Theme colour</strong></label><div className="frontier-advanced-select"><span className="frontier-advanced-swatch" style={{background:accentOptions[accent].color}} aria-hidden="true"/><select id="frontier-advanced-accent" value={accent} onChange={e=>setAccent(e.target.value as Accent)}>{accents.map(a=><option key={a} value={a}>{accentOptions[a].label}</option>)}</select></div></div><div className="frontier-advanced-tool"><div><strong>Fullscreen</strong></div><button type="button" className="frontier-advanced-action" aria-pressed={full} onClick={()=>void toggleFull()}><AdvancedIcon name="fullscreen"/>{full?"Exit Fullscreen":"Enter Fullscreen"}</button></div></div>
  {fullscreenError&&<p className="frontier-advanced-error" role="alert">{fullscreenError}</p>}
 </AdvancedSection>
 <AdvancedSection title="Keyboard Shortcuts" icon="code" defaultOpen={false}>
  <div className="frontier-advanced-shortcuts">{shortcuts.map(([k,label])=><div className="frontier-advanced-shortcut" key={k}><span>{label}</span><span className="frontier-advanced-keys"><kbd>Alt</kbd><kbd>Shift</kbd><kbd>{k}</kbd></span></div>)}</div>
 </AdvancedSection>
 <div className="frontier-advanced-health-connection-row">
 <AdvancedSection title="System Health" icon="shield">
  <div className="frontier-advanced-health"><div className="frontier-advanced-browser"><strong>Browser status</strong><span role="status" className={"frontier-advanced-status "+(online?"is-online":"is-offline")}><i aria-hidden="true"/>Browser {online?"Online":"Offline"}</span></div></div>
 </AdvancedSection>
 <AdvancedSection title="Connection Check" icon="wifi" action={<button type="button" className="frontier-advanced-action" disabled={busy||!online} onClick={()=>void check()}><span className={busy?"frontier-advanced-spin":""}><AdvancedIcon name="refresh"/></span>{busy?"Checking…":"Check Connection"}</button>}>
  <div className="frontier-advanced-connection" aria-busy={busy}>
   {busy?<div className="frontier-advanced-result" role="status"><AdvancedIcon name="refresh"/><div><strong>Checking connection…</strong><small>Contacting the application database.</small></div></div>:error?<div className="frontier-advanced-result is-error" role="alert"><AdvancedIcon name="alert"/><div><strong>Connection check unavailable</strong><small>{error}</small></div></div>:health?<div className={"frontier-advanced-result "+(health.database==="Reachable"?"is-success":"is-error")} role="status"><AdvancedIcon name={health.database==="Reachable"?"check":"alert"}/><div><strong>{health.database==="Reachable"?"Connection successful":"Database status unavailable"}</strong><small>Database: {health.database??"Unknown"}{typeof health.durationMs==="number"?" ("+health.durationMs+" ms)":""} · Last recorded call sync: {date(health.lastCallSync)}</small><small>Sarvam, telephony and webhook live health are not tested by this check.</small></div><small className="frontier-advanced-checked">Last checked: {date(health.checkedAt)} IST</small></div>:<div className="frontier-advanced-result" role="status"><AdvancedIcon name="info"/><div><strong>{online?"Ready to check connection":"Browser offline"}</strong></div></div>}
  </div>
 </AdvancedSection>
 </div>
 </div>,settingsHost):null}</>;
}
