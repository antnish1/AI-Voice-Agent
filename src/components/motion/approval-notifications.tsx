"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {AnimatePresence,motion} from "motion/react";
import {usePremiumMotion} from "./motion-preference";
export function ApprovalNotifications({count,canReview,userId,dealershipId}:{count:number;canReview:boolean;userId:string;dealershipId:string}){
 const storageKey="frontier:approval-seen:"+userId+":"+dealershipId;
 const [seen,setSeen]=useState<number|null>(null);
 useEffect(()=>{try{const raw=localStorage.getItem(storageKey);setSeen(raw===null?null:Number(raw));}catch{setSeen(null);}},[storageKey]);
 const markRead=()=>{setSeen(count);try{localStorage.setItem(storageKey,String(count));}catch{}};
 const unread=count>0&&seen!==count;
 const [open,setOpen]=useState(false);const root=useRef<HTMLDivElement>(null);const button=useRef<HTMLButtonElement>(null);const premium=usePremiumMotion();
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!root.current?.contains(e.target))setOpen(false);};const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){setOpen(false);button.current?.focus();}};document.addEventListener("pointerdown",outside);document.addEventListener("keydown",key);return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",key);};},[open]);
 return <div className="frontier-notification-wrap" ref={root}><button ref={button} type="button" className="ref-notification frontier-notification-button" aria-label={count+" campaigns awaiting approval; open activity summary"} aria-expanded={open} aria-controls="frontier-activity-summary" onClick={()=>setOpen(v=>!v)}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>{unread&&<span className="frontier-notification-count">{count>99?"99+":count}</span>}</button><AnimatePresence>{open&&<motion.section id="frontier-activity-summary" className="frontier-notification-panel" initial={premium?{opacity:0,y:-6}:false} animate={{opacity:1,y:0}} exit={{opacity:0,y:-4}} transition={{duration:premium?.18:0}} aria-label="Campaign activity summary"><h3>Notification centre</h3><small>Campaign approvals</small><p>{count?count+" campaign"+(count===1?"":"s")+" awaiting approval.":"No campaigns awaiting approval in your assigned dealership."}</p><Link href={canReview?"/approvals":"/campaigns"} onClick={()=>setOpen(false)}>View {canReview?"approvals":"campaigns"}</Link><button type="button" onClick={markRead} disabled={!unread}>{unread?"Mark summary as read":"Summary read"}</button><small>Assigned dealership count snapshot · read state saved on this device. This is not an event feed or real-time notification delivery.</small></motion.section>}</AnimatePresence></div>;
}
