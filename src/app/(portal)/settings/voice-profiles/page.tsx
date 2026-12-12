"use client";
import {PortalData} from "@/components/portal-data";
import type {loadPageData} from "./page-data";
import "./voice-defaults-reference.css";
import {ProfileEditor} from "./profile-editor";
type Data=NonNullable<Awaited<ReturnType<typeof loadPageData>>>;
export default function Page(){return <PortalData<Data> module="voice-profiles" title="Voice Agent Defaults" >{data=><PageView data={data}/>}</PortalData>;}
function PageView({data}:{data:Data}){
 const {profile}=data;
 return <main className="vdp-page">
  <header className="vdp-header"><div className="vdp-heading">
   <span className="vdp-brand-icon" aria-hidden="true"><svg viewBox="0 0 64 64" fill="none"><path d="M5 32h5m5-8v16m7-24v32m7-18v5m7-27v48m7-34v20m7-15v10m7-7h5" stroke="white" strokeWidth="4" strokeLinecap="round"/></svg></span>
   <div><span className="vdp-kicker">SETTINGS</span><h1>Voice Agent Defaults</h1></div></div>
  <svg className="vdp-header-wave" viewBox="0 0 700 120" fill="none" aria-hidden="true" preserveAspectRatio="none">{Array.from({length:18},(_,i)=><path key={i} d={`M0 70 C90 70 110 ${12+i*4} 190 55 S300 ${115-i*3} 370 40 S500 ${-10+i*5} 565 50 S650 80 700 65`} stroke="#ff354d" strokeWidth="1" opacity={0.08+i*.032}/>)}</svg></header>
  <div className="vdp-body"><ProfileEditor profile={profile}/></div>
 </main>;

}
