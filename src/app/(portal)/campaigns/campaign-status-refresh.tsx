"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
export function CampaignStatusRefresh(){
 const router=useRouter();const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function refresh(){if(busy)return;setBusy(true);setMessage("");try{const res=await fetch("/api/sarvam/refresh-campaign-statuses",{method:"POST"});const result=await res.json();setMessage(res.ok?"Statuses refreshed":"Some statuses could not be verified. Try again later.");router.refresh();}catch{setMessage("Refresh unavailable.");}finally{setBusy(false);}}
 return <div className="fc-status-refresh"><button type="button" className="fc-voice-button" disabled={busy} onClick={()=>void refresh()}>{busy?"Refreshing…":"↻ Refresh Status"}</button>{message&&<small role="status">{message}</small>}</div>;
}
