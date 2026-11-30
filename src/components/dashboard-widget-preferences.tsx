"use client";
import {useEffect,useState,type ReactNode} from "react";
type Widget="metrics"|"performance"|"campaigns"|"activity";
const keys:Widget[]=["metrics","performance","campaigns","activity"];
const labels:Record<Widget,string>={metrics:"Key metrics",performance:"Campaign performance",campaigns:"Recent campaigns",activity:"Recent activity"};
type Pref={hidden:Widget[];reverse:boolean};
const defaults:Pref={hidden:[],reverse:false};
export function DashboardWidgetPreferences({userId,children}:{userId:string;children:ReactNode}){
 const key="frontier:dashboard-widgets:"+userId;
 const [pref,setPref]=useState<Pref>(defaults);
 useEffect(()=>{try{const v=JSON.parse(localStorage.getItem(key)??"null");setPref(v&&Array.isArray(v.hidden)?{hidden:keys.filter(k=>v.hidden.includes(k)),reverse:v.reverse===true}:defaults);}catch{setPref(defaults);}},[key]);
 const update=(next:Pref)=>{setPref(next);try{localStorage.setItem(key,JSON.stringify(next));}catch{}};
 return <div className="frontier-widget-preferences" data-hidden-widgets={pref.hidden.join(" ")} data-widget-order={pref.reverse?"activity-first":"default"}><details className="frontier-phase2-menu"><summary>Customize dashboard</summary><div className="frontier-phase2-panel">{keys.map(k=><label key={k}><input type="checkbox" checked={!pref.hidden.includes(k)} onChange={e=>update({...pref,hidden:e.target.checked?pref.hidden.filter(x=>x!==k):[...pref.hidden,k]})}/>{labels[k]}</label>)}<label><input type="checkbox" checked={pref.reverse} onChange={e=>update({...pref,reverse:e.target.checked})}/>Activity first</label><button type="button" onClick={()=>update(defaults)}>Reset dashboard</button><small>Only visibility and layout change. Metrics and filters remain unchanged.</small></div></details>{children}</div>;
}
