"use client";
import {useState} from "react";
import {usePremiumMotion} from "./motion-preference";
import { motion } from "motion/react";
import { motionTokens } from "./motion-tokens";

type Day={key:string;label:string;count:number};
export function CampaignActivityChart({daily,days}:{daily:Day[];days:number}){
 const reduced=!usePremiumMotion();
 const [hovered,setHovered]=useState<number|null>(null);
 const [focused,setFocused]=useState<number|null>(null);
 const active=hovered??focused;
 const selected=active===null?undefined:daily[active];
 const max=Math.max(1,...daily.map(d=>d.count));
 const height=(count:number)=>count?Math.max(4,count/max*100):0;
 const x=(i:number)=>(i+.5)/Math.max(1,daily.length)*100;
 const start=active===null?0:Math.max(0,Math.min(active-2,daily.length-5));
 const points=selected?daily.slice(start,start+5).map((d,i)=>({key:d.key,x:x(start+i),y:100-height(d.count)})):[];
 return <div className="ref-chart-area" role="group" aria-label={"Campaigns created over "+days+" days"} onPointerLeave={()=>setHovered(null)}>
  <div className="ref-chart-grid" aria-hidden="true"><span/><span/><span/><span/></div>
  <div className="ref-chart-bars">{daily.map((d,i)=><div key={d.key} className="ref-chart-column frontier-chart-column"
    role="img" tabIndex={0} aria-label={d.label+": "+d.count+" campaigns"}
    onPointerEnter={()=>setHovered(i)} onPointerDown={()=>setHovered(i)}
    onFocus={()=>setFocused(i)} onBlur={()=>setFocused(null)}
    onKeyDown={e=>{if(e.key==="Escape"){setHovered(null);setFocused(null);}}}>
    <div style={{flex:1,minHeight:0,width:"100%",display:"flex",justifyContent:"center",alignItems:"flex-end"}}>
    <motion.div className="ref-chart-bar" style={{height:height(d.count)+"%",transformOrigin:"bottom",background:active===i?"#F2A1A8":"#F7C5C9",borderRadius:"3px 3px 1px 1px"}}
      initial={reduced?false:{scaleY:.02,opacity:.35}}
      animate={{scaleY:1,opacity:1}}
      transition={{duration:reduced?0:.56,delay:reduced?0:Math.min(i*.024,.35),ease:motionTokens.ease}}/>
    </div>
    <small>{i%Math.max(1,Math.ceil(daily.length/7))===0?d.label:""}</small>
  </div>)}
   <motion.div aria-hidden="true" initial={false} animate={{opacity:selected?1:0}} transition={{duration:reduced?0:.22}}
    style={{position:"absolute",top:0,bottom:20,left:-2.5,right:-2.5,pointerEvents:"none",zIndex:2}}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%" style={{overflow:"visible",display:"block"}}>
     <polyline points={points.map(p=>p.x+","+p.y).join(" ")} fill="none" stroke="#C92B35" strokeWidth={1.8} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round"/>
    </svg>
    {points.map(p=><span key={p.key} style={{position:"absolute",left:p.x+"%",top:p.y+"%",width:7,height:7,background:"#fff",border:"1.5px solid #C92B35",borderRadius:"50%",transform:"translate(-50%,-50%)"}}/>)}
   </motion.div>
   {selected&&active!==null&&<div role="status" style={{position:"absolute",top:8,left:"clamp(64px, "+x(active)+"%, calc(100% - 64px))",transform:"translateX(-50%)",zIndex:20,pointerEvents:"none",padding:"7px 10px",borderRadius:8,background:"#fff",color:"#162741",border:"1px solid #F7C5C9",boxShadow:"0 3px 12px #16274118",fontSize:11,whiteSpace:"nowrap"}}>{selected.label}: <strong>{selected.count}</strong> {selected.count===1?"campaign":"campaigns"}</div>}
  </div>
 </div>;
}
