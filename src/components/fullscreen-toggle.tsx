"use client";
import {useEffect,useState,useRef} from "react";
import "./fullscreen-toggle.css";

export function FullscreenToggle(){
 const [supported,setSupported]=useState(false),[active,setActive]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const pending=useRef(false);
 useEffect(()=>{
  const sync=()=>{setActive(Boolean(document.fullscreenElement));};
  setSupported(Boolean(document.fullscreenEnabled&&document.documentElement.requestFullscreen&&document.exitFullscreen));
  sync();
  document.addEventListener("fullscreenchange",sync);
  return()=>document.removeEventListener("fullscreenchange",sync);
 },[]);
 async function toggle(){
  if(pending.current)return;
  pending.current=true;setBusy(true);setError("");
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
  catch{setError("Fullscreen is unavailable. Try again or use your browser’s fullscreen option.");}
  finally{pending.current=false;setBusy(false);setActive(Boolean(document.fullscreenElement));}
 }
 if(!supported)return null;
 return <div className="frontier-fullscreen-control"><button type="button" className="frontier-fullscreen-button" disabled={busy} onClick={()=>void toggle()} aria-label={active?"Exit fullscreen":"Fullscreen"} title={active?"Exit fullscreen":"Fullscreen"}>{active?"Exit fullscreen":"Fullscreen"}</button>{error&&<span className="frontier-fullscreen-error" role="status">{error}</span>}</div>;
}
