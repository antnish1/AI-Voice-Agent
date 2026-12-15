"use client";
import {useCallback,useEffect,useState,type ComponentProps} from "react";
import {PORTAL_REFRESH_EVENT} from "@/components/portal-data";
import {PortalSkeleton} from "@/components/portal-skeleton";
import {ReportsDirectory} from "./reports-directory";

type ReportsData=Omit<ComponentProps<typeof ReportsDirectory>,"onRefresh">;

export default function Reports(){
 const [data,setData]=useState<ReportsData|null>(null);
 const [error,setError]=useState("");
 const [loading,setLoading]=useState(true);
 const [revision,setRevision]=useState(0);
 const refresh=useCallback(()=>setRevision(v=>v+1),[]);
 useEffect(()=>{window.addEventListener(PORTAL_REFRESH_EVENT,refresh);return()=>window.removeEventListener(PORTAL_REFRESH_EVENT,refresh);},[refresh]);
 useEffect(()=>{
  const controller=new AbortController();
  setLoading(true);setError("");
  let timedOut=false;
  const timeout=window.setTimeout(()=>{timedOut=true;controller.abort();setError("Reports took too long to respond. Please retry.");setLoading(false);},45000);
  async function load(){
   try{
    const response=await fetch("/api/reports/data?mode=summary",{cache:"no-store",signal:controller.signal});
    if(!response.ok)throw Error("Reports unavailable");
    const payload:ReportsData=await response.json();
    if(!controller.signal.aborted)setData(payload);
   }catch{
    if(!controller.signal.aborted)setError("Could not load reports. Please retry.");
   }finally{
    window.clearTimeout(timeout);
    if(!controller.signal.aborted||timedOut)setLoading(false);
   }
  }
  void load();
  return ()=>{window.clearTimeout(timeout);controller.abort();};
 },[revision]);
 return <>
  {!data&&loading&&<PortalSkeleton module="reports" title="Reports"/>}
  {!data&&!loading&&<h1>Reports</h1>}
  {data&&loading&&<span className="sr-only" role="status">Refreshing reports…</span>}
  {error&&<div className="reports-action-message" role="alert">{error} <button type="button" className="btn-outline" onClick={refresh}>Retry</button></div>}
  {data&&<ReportsDirectory {...data} onRefresh={refresh}/>}
 </>;
}
