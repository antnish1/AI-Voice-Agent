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
  {!data&&<div className="reports-ref"><header className="reports-ref-heading"><div className="reports-ref-heading-left"><span className="reports-ref-heading-icon reports-heading-distinct-robot"><span className="reports-reference-robot reports-reference-robot-heading" aria-hidden="true"/></span><div><h1>Reports</h1><p>Track performance and get detailed insights</p></div></div></header>{loading&&<div aria-busy="true" aria-label="Loading reports" style={{display:"grid",gap:12}}><div className="reports-ref-kpis">{["All","Appointment","Call Back","Pickup & Drop"].map(label=><div key={label} className="reports-ref-kpi" style={{minHeight:80,opacity:.75}}><div><span>{label}</span><strong aria-hidden="true">—</strong></div></div>)}</div><div className="reports-ref-chart-grid">{["Campaign Performance","Call Outcomes"].map(label=><section key={label} className="reports-ref-chart" style={{minHeight:180}}><div className="reports-ref-panel-head"><h2>{label}</h2></div><div className="reports-ref-plot-empty">Loading…</div></section>)}</div><section className="reports-ref-table-card" style={{minHeight:140}}><div className="reports-ref-plot-empty">Loading customer reports…</div></section></div>}</div>}
  {loading&&<p className="reports-action-message" role="status">{data?"Refreshing reports…":"Loading report data…"}</p>}
  {error&&<div className="reports-action-message" role="alert">{error} <button type="button" className="btn-outline" onClick={refresh}>Retry</button></div>}
  {data&&<ReportsDirectory {...data} onRefresh={refresh}/>}
 </>;
}
