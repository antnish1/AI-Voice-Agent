"use client";
import {useRef,useState} from "react";
import {flushSync} from "react-dom";
type Props={page:number;pages:number;onChange:(page:number)=>void|Promise<void>;label?:string;pending?:boolean};
export function Pagination({page,pages,onChange,label="Pages",pending=false}:Props){
 const total=Math.max(1,pages),current=Math.min(total,Math.max(1,page));
 const [loading,setLoading]=useState(false),lock=useRef(false);
 const busy=pending||loading;
 function change(next:number){
  if(busy||lock.current||next<1||next>total||next===current)return;
  let result:void|Promise<void>=undefined;
  flushSync(()=>{result=onChange(next);});
  if(result!&&typeof (result as Promise<void>).then==="function"){lock.current=true;setLoading(true);void (result as Promise<void>).finally(()=>{lock.current=false;setLoading(false);}).catch(()=>{});}
 }
 return <nav className="frontvox-pagination" aria-label={label} aria-busy={busy}><button type="button" aria-label="Previous page" disabled={busy||current<=1} onClick={()=>change(current-1)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button><span className="frontvox-page-count" aria-live="polite">{busy?"Loading…":`${current} / ${total}`}</span><button type="button" aria-label="Next page" disabled={busy||current>=total} onClick={()=>change(current+1)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button></nav>;
}
