"use client";
import {useCallback,useEffect,useState,type ComponentProps} from "react";
import {PORTAL_REFRESH_EVENT} from "@/components/portal-data";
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
  async function load(){
   try{
    const response=await fetch("/api/reports/data",{cache:"no-store",signal:controller.signal});
    if(!response.ok)throw Error("Reports unavailable");
    const payload:ReportsData=await response.json();
    if(!controller.signal.aborted)setData(payload);
   }catch{
    if(!controller.signal.aborted)setError("Could not load reports. Please retry.");
   }finally{
    if(!controller.signal.aborted)setLoading(false);
   }
  }
  void load();
  return ()=>controller.abort();
 },[revision]);
 return <>
  {!data&&<div className="reports-ref"><header className="reports-ref-heading"><div className="reports-ref-heading-left"><span className="reports-ref-heading-icon reports-heading-distinct-robot"><span className="reports-reference-robot reports-reference-robot-heading" aria-hidden="true"/></span><div><h1>Reports</h1><p>Track performance and get detailed insights</p></div></div></header></div>}
  {loading&&<p className="reports-action-message" role="status">{data?"Refreshing reports…":"Loading report data…"}</p>}
  {error&&<div className="reports-action-message" role="alert">{error} <button type="button" className="btn-outline" onClick={refresh}>Retry</button></div>}
  {data&&<ReportsDirectory {...data} onRefresh={refresh}/>}
 </>;
}
