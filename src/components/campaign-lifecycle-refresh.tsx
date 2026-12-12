"use client";
import {useEffect} from "react";
import {usePortalRouter as useRouter} from "@/components/portal-data";
// Refresh only at known lifecycle boundaries; no polling or provider write.
export function CampaignLifecycleRefresh({times,onRefresh}:{times:number[];onRefresh?:()=>void}){
 const router=useRouter(),key=JSON.stringify(times);
 useEffect(()=>{const future=(JSON.parse(key) as number[]).filter(t=>t>Date.now()-2000).sort((a,b)=>a-b);if(!future.length)return;const delay=Math.max(0,future[0]-Date.now()+100);const timer=window.setTimeout(()=>{if(onRefresh)onRefresh();else router.refresh();},Math.min(delay,2147483647));return()=>window.clearTimeout(timer);},[key,router,onRefresh]);
 return null;
}
