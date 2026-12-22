"use client";
import {useState} from "react";
import {PortalData} from "@/components/portal-data";
import type {loadPageData} from "./page-data";
import "./dashboard-crisp.css";
import {LoadingLink as Link} from "@/components/loading-link";
import {CampaignLifecycleRefresh} from "@/components/campaign-lifecycle-refresh";
type Data=NonNullable<Awaited<ReturnType<typeof loadPageData>>>;
export default function Page(){return <PortalData<Data> module="dashboard" title="Dashboard" query>{data=><PageView data={data}/>}</PortalData>;}
function PageView({data}:{data:Data}){
 const [dealer,setDealer]=useState("all");
 const [month,setMonth]=useState(()=>Number(data.today.slice(5,7))-1);
 const [year,setYear]=useState(()=>Number(data.today.slice(0,4)));
 const [day,setDay]=useState(()=>Number(data.today.slice(8,10)));
 const changeMonth=(delta:number)=>{const next=new Date(year,month+delta,1);setYear(next.getFullYear());setMonth(next.getMonth());setDay(1);};
 const dayKey=(n:number)=>[year,String(month+1).padStart(2,"0"),String(n).padStart(2,"0")].join("-");
 const dateKey=(iso:string)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(iso));
 const visibleCalls=data.callOutcomes.filter(c=>dealer==="all"||c.dealershipId===dealer);
 const outcomeNames=["Answered","Failed","Busy","No Answer","Other","Cancelled"];
 const outcomeColors=["#10b981","#f43f5e","#3b82f6","#8b5cf6","#8293ad","#f59e0b"];
 const normalize=(s:string)=>{const x=s.toLowerCase().replace(/[_-]/g," ");if(x==="answered"||x==="completed")return "Answered";if(x==="busy")return "Busy";if(x==="no answer"||x==="no answer timeout"||x==="not answered")return "No Answer";if(x==="failed")return "Failed";if(x==="cancelled"||x==="canceled")return "Cancelled";return "Other";};
 const counts=outcomeNames.map(n=>visibleCalls.filter(c=>normalize(c.status)===n).length);
 const total=counts.reduce((a,b)=>a+b,0);
 let consumed=0;
 const gradient=counts.map((count,i)=>{const start=consumed;consumed+=total?count/total*100:0;return outcomeColors[i]+" "+start+"% "+consumed+"%";}).join(", ");
 const calendarRecords=data.appointmentRows.filter(a=>dealer==="all"||a.dealershipId===dealer);
 const selected=calendarRecords.filter(a=>dateKey(a.at)===dayKey(day));
 const firstDay=new Date(year,month,1).getDay(),lastDay=new Date(year,month+1,0).getDate();
 const campaignUrl=(id:string,status?:string)=>"/campaigns?dealership="+encodeURIComponent(id)+(status?"&status="+encodeURIComponent(status):"");
 return <div className="ref-dashboard dashboard-reference"><CampaignLifecycleRefresh times={data.transitionTimes}/>
 <section className="dashboard-hero" aria-label="Dashboard welcome"><div className="dashboard-hero-copy"><img className="portal-dashboard-heading-art" src="/assets/artwork/users-header.webp" alt="" aria-hidden="true"/><h1>{data.greeting}, <strong>{data.userName}!</strong></h1></div><div className="dashboard-reference-toolbar"><div className="ref-dashboard-heading-actions">{data.canCreate&&<Link href="/campaigns/new" className="ref-create-button">＋ &nbsp; Create Campaign</Link>}</div></div></section>
 <div className="dashboard-overview-grid">
 <section className="ref-dashboard-panel dashboard-overview-panel"><div className="ref-panel-header"><h2>Dealership <span className="dashboard-title-accent">Campaign Overview</span></h2></div><div className="tablewrap"><table className="ref-campaign-table"><thead><tr><th>Dealership Name</th><th>Total Campaigns</th><th>Running Campaigns</th><th>Ended Campaigns</th><th>Pending Campaigns</th></tr></thead><tbody>{data.dealershipCampaigns.map(d=><tr key={d.id}><td><strong>{d.name}</strong></td><td><Link href={campaignUrl(d.id)}>{d.total}</Link></td><td><Link href={campaignUrl(d.id,"Active")}>{d.running}</Link></td><td><Link href={campaignUrl(d.id,"Ended")}>{d.ended}</Link></td><td><Link href={campaignUrl(d.id,"Pending")}>{d.pending}</Link></td></tr>)}</tbody></table></div></section>
 <section className="ref-dashboard-panel dashboard-overview-panel"><div className="ref-panel-header"><h2>Call <span className="dashboard-title-accent">Outcomes</span></h2><select aria-label="Filter call outcomes by dealership" value={dealer} onChange={e=>setDealer(e.target.value)}><option value="all">All Dealerships</option>{data.dealershipCampaigns.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></div><div className="dashboard-outcomes"><div className="dashboard-donut" style={{background:total?"conic-gradient("+gradient+")":"#e5e7eb"}}><div className="dashboard-donut-center"><strong>{total}</strong><span>Total Calls</span></div></div><div className="dashboard-outcome-legend">{outcomeNames.map((n,i)=><div key={n}><span className="dashboard-outcome-dot" style={{background:outcomeColors[i]}}/>{n}<strong>{counts[i]}</strong></div>)}</div></div></section>
 </div>
 <section className="ref-dashboard-panel dashboard-calendar-panel"><div className="dashboard-calendar-layout"><div className="dashboard-calendar-month"><div className="dashboard-calendar-heading"><h2>▦ &nbsp;{new Date(year,month,1).toLocaleDateString("en-GB",{month:"long",year:"numeric"})}</h2><div><button onClick={()=>changeMonth(-1)} aria-label="Previous month">‹</button><button onClick={()=>{setMonth(Number(data.today.slice(5,7))-1);setYear(Number(data.today.slice(0,4)));setDay(Number(data.today.slice(8,10)));}}>Today</button><button onClick={()=>changeMonth(1)} aria-label="Next month">›</button></div></div><div className="dashboard-calendar-days">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d=><strong key={d}>{d}</strong>)}{Array.from({length:firstDay},(_,i)=><span key={"blank"+i}/>)}{Array.from({length:lastDay},(_,i)=>{const n=i+1,count=calendarRecords.filter(a=>dateKey(a.at)===dayKey(n)).length;return <button key={n} className={day===n?"selected":""} onClick={()=>setDay(n)}><strong>{n}</strong>{count>0&&<small>{count}</small>}</button>;})}</div><p className="dashboard-calendar-note">● Numbers indicate actual appointments</p></div><div className="dashboard-calendar-detail"><div className="dashboard-calendar-detail-header"><div><h2>{new Date(year,month,day).toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"short",year:"numeric"})}</h2><p>{selected.length} appointments</p></div><Link href={"/appointments?bookingDate="+dayKey(day)} className="ref-create-button">+ Book this date</Link></div>{selected.length?<div className="dashboard-calendar-bookings">{selected.map(a=><Link key={a.id} href="/appointments"><strong>{a.customer}</strong><span>{new Date(a.at).toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit"})} · {a.status}</span></Link>)}</div>:<div className="dashboard-calendar-empty"><span>🗓️</span><h3>No appointments for this date</h3><p>Customer bookings will appear here, even when several share the same time.</p><Link href={"/appointments?bookingDate="+dayKey(day)} className="ref-create-button">+ Create booking</Link></div>}</div></div></section>
 </div>;
}
