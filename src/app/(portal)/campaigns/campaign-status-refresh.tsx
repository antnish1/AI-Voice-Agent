"use client";
import {useEffect,useRef,useState,useCallback} from "react";
import {usePortalRouter as useRouter} from "@/components/portal-data";
export function CampaignStatusRefresh(){
 const router=useRouter();const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const running=useRef(false),last=useRef(0);
 const refresh=useCallback(async(manual=false)=>{if(running.current||(!manual&&Date.now()-last.current<60000))return;running.current=true;last.current=Date.now();setBusy(true);setMessage("");try{const res=await fetch("/api/sarvam/refresh-campaign-statuses",{method:"POST",cache:"no-store"});const result=await res.json();setMessage(res.ok?(manual?"Statuses refreshed":""):"Some statuses could not be verified. Try again later.");if(result.saved>0||manual)router.refresh();}catch{setMessage("Refresh unavailable.");}finally{running.current=false;setBusy(false);}},[router]);
 useEffect(()=>{const onFocus=()=>{if(document.visibilityState==="visible")void refresh();};onFocus();window.addEventListener("focus",onFocus);document.addEventListener("visibilitychange",onFocus);return()=>{window.removeEventListener("focus",onFocus);document.removeEventListener("visibilitychange",onFocus);};},[refresh]);
 return <div className="fc-status-refresh"><button type="button" className="fc-voice-button" disabled={busy} onClick={()=>void refresh(true)}>{busy?"Refreshing…":"↻ Refresh Status"}</button>{message&&<small role="status">{message}</small>}</div>;
}
