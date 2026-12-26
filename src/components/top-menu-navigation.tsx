"use client";

import {LoadingLink as Link} from "@/components/loading-link";
import {usePathname} from "next/navigation";
import {useEffect,useLayoutEffect,useState,useRef} from "react";
import {AnimatePresence,motion} from "motion/react";
import {SidebarIcon,type SidebarIconName} from "@/components/sidebar-icons";
import {usePremiumMotion} from "@/components/motion/motion-preference";
import {motionTokens} from "@/components/motion/motion-tokens";

type Item={name:string;url:string;icon:SidebarIconName};
type MenuLink={label:string;description:string;href:string;icon:SidebarIconName};
type Menu={intro:string;featured:MenuLink[];secondary:MenuLink[]};

const link=(label:string,description:string,href:string,icon:SidebarIconName):MenuLink=>({label,description,href,icon});
const menus:Record<string,Menu>={
 "/dashboard":{intro:"An overview of your dealership operations",featured:[
  link("Operations Dashboard","Campaign and dealership activity","/dashboard","home"),
  link("Reports","Explore verified CRM reports","/reports","chart")],secondary:[]},
 "/campaigns":{intro:"Prepare, review and manage campaigns",featured:[
  link("All Campaigns","Browse drafts and campaign statuses","/campaigns","megaphone"),
  link("Create Campaign","Prepare a new campaign draft","/campaigns/new","megaphone")],secondary:[]},
 "/agents":{intro:"Manage the voice-agent workspace",featured:[
  link("AI Voice Agents","View available voice agents","/agents","wave"),
  link("Campaigns","See campaigns using agents","/campaigns","megaphone")],secondary:[]},
 "/customers":{intro:"Find and manage dealership customers",featured:[
  link("Customers","Browse customer records","/customers","user-square"),
  link("Campaigns","Organize outreach","/campaigns","megaphone")],secondary:[]},
 "/approvals":{intro:"Review and track campaign decisions",featured:[
  link("Approvals","Pending and reviewed requests","/approvals","check-square"),
  link("All Campaigns","Review campaign statuses","/campaigns","megaphone")],secondary:[]},
 "/call-logs":{intro:"Explore call records and outcomes",featured:[
  link("Call Logs","View recorded call activity","/call-logs","phone"),
  link("Reports","Analyze available CRM data","/reports","chart")],secondary:[]},
 "/appointments":{intro:"Coordinate customer service appointments",featured:[
  link("Appointments","View service appointment requests","/appointments","calendar"),
  link("Callbacks","Manage customer follow-ups","/callbacks","callback")],secondary:[
  link("Driver Assignments","Coordinate pickup drivers","/driver-assignments","truck"),
  link("Pickup & Drop","Track pickup and drop requests","/pickup-drop","truck")]},
 "/callbacks":{intro:"Stay on top of customer follow-ups",featured:[
  link("Callbacks","Manage genuine callback requests","/callbacks","callback"),
  link("Appointments","View appointment requests","/appointments","calendar")],secondary:[]},
 "/pickup-drop":{intro:"Coordinate vehicle pickup and drop requests",featured:[
  link("Pickup & Drop","Manage pickup and drop requests","/pickup-drop","truck"),
  link("Appointments","Review service appointments","/appointments","calendar")],secondary:[]},
 "/documents":{intro:"Access dealership document workflows",featured:[
  link("Documents","View uploaded documents","/documents","documents"),
  link("Customers","Find customer records","/customers","user-square")],secondary:[]},
 "/reports":{intro:"Explore business and service reporting",featured:[
  link("Reports","View business summaries and service records","/reports","chart")],secondary:[]},
 "/settings":{intro:"Configure your personal CRM workspace",featured:[
  link("Settings","Profile and appearance preferences","/settings","settings")],secondary:[link("Voice","Manage voice agents and calling defaults","/settings?tab=voice","wave")]},
 "/users":{intro:"Manage authorized staff access",featured:[
  link("User Management","Manage CRM users and access","/users","users"),
  link("Settings","Manage your own preferences","/settings","settings")],secondary:[]}
};

export function TopMenuNavigation({items,pendingApprovals,isItAdmin}:{items:Item[];pendingApprovals:number;isItAdmin:boolean}){
 const pathname=usePathname();
 const [open,setOpen]=useState<string|null>(null);
 const root=useRef<HTMLElement>(null);
 const strip=useRef<HTMLDivElement>(null);
 const panel=useRef<HTMLElement>(null);
 const entries=useRef(new Map<string,HTMLDivElement>());
 const [panelLeft,setPanelLeft]=useState(0);
 useLayoutEffect(()=>{
  if(!open)return;
  const nav=root.current,entry=entries.current.get(open),scroll=strip.current,menuPanel=panel.current;
  if(!nav||!entry||!scroll||!menuPanel)return;
  const position=()=>{
   const bounds=nav.getBoundingClientRect(),anchor=entry.getBoundingClientRect();
   const min=Math.max(7,7-bounds.left);
   const max=Math.max(min,Math.min(nav.clientWidth,window.innerWidth-bounds.left)-menuPanel.offsetWidth-7);
   setPanelLeft(Math.max(min,Math.min(anchor.left-bounds.left-nav.clientLeft,max)));
  };
  position();
  const observer=new ResizeObserver(position);observer.observe(nav);observer.observe(menuPanel);observer.observe(entry);
  scroll.addEventListener("scroll",position,{passive:true});window.addEventListener("resize",position);
  return()=>{observer.disconnect();scroll.removeEventListener("scroll",position);window.removeEventListener("resize",position);};
 },[open]);
 useEffect(()=>{if(!open)return;const outside=(event:PointerEvent)=>{if(root.current&&!event.composedPath().includes(root.current))setOpen(null);};const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")setOpen(null);};document.addEventListener("pointerdown",outside,true);document.addEventListener("keydown",escape);return()=>{document.removeEventListener("pointerdown",outside,true);document.removeEventListener("keydown",escape);};},[open]);
 const reduce=!usePremiumMotion();
 useEffect(()=>setOpen(null),[pathname]);
 const active=items.find(x=>x.url===open);
 const menu=open?menus[open]:undefined;
 const secondary=menu?.secondary??[];
 const selected=isItAdmin?secondary:secondary.filter(x=>x.href!=="/users"&&x.href!=="/settings?tab=voice");
 const featured=isItAdmin?(menu?.featured??[]):(menu?.featured??[]).filter(x=>x.href!=="/approvals");
 const close=()=>setOpen(null);
 return <nav ref={root} className="frontier-top-navigation frontier-mega-navigation" aria-label="Main navigation"
  onMouseLeave={close}
  onKeyDown={e=>{if(e.key==="Escape"){close();(e.target as HTMLElement).blur();}}}>
  <div ref={strip} className="frontier-top-navigation-scroll">
   {items.map(item=>{
    const isCurrent=pathname===item.url||(item.url==="/campaigns"&&(pathname.startsWith("/campaigns/")||(isItAdmin&&pathname==="/approvals")));
    return <div className={`frontier-top-nav-entry ${isCurrent?"active":""}`} key={item.url} ref={node=>{if(node)entries.current.set(item.url,node);else entries.current.delete(item.url);}}
       onMouseEnter={()=>setOpen(item.url)}
       onFocusCapture={()=>setOpen(item.url)}>
      <Link href={item.url} className="frontier-top-nav-link" aria-current={isCurrent?"page":undefined}
        aria-expanded={open===item.url} aria-haspopup="true" aria-controls="frontier-top-mega-panel"
       >
       {isCurrent&&<motion.span className="premium-top-nav-indicator" layoutId="premium-top-nav-indicator" transition={{duration:reduce?0:.22}} aria-hidden="true"/>}<SidebarIcon name={item.icon} size={17}/><span>{item.name}</span>
       {item.url==="/approvals"&&pendingApprovals>0&&<span className="frontier-top-approval-badge">{pendingApprovals>99?"99+":pendingApprovals}</span>}
      </Link>
      <button type="button" className="frontier-top-mega-toggle" style={{background:"transparent",backgroundImage:"none",boxShadow:"none",filter:"none",border:"none",appearance:"none"}}
        aria-label={"Show "+item.name+" menu"} aria-expanded={open===item.url}
        aria-controls="frontier-top-mega-panel"
        onClick={()=>setOpen(current=>current===item.url?null:item.url)}
        onFocus={()=>setOpen(item.url)}>
        <SidebarIcon name="chevron-down" size={13}/>
      </button>
     </div>;
   })}
  </div>
  <AnimatePresence mode="sync">
   {active&&menu&&<motion.section ref={panel} id="frontier-top-mega-panel" key={open} style={{left:panelLeft,right:"auto"}}
     className="frontier-top-mega-panel" aria-label={active.name+" navigation"}
     initial={reduce?false:{opacity:0,y:-8,scale:.985}}
     animate={{opacity:1,y:0,scale:1}}
     exit={{opacity:0,transition:{duration:0}}}
     transition={{duration:reduce?0:.18,ease:motionTokens.ease}}
     onMouseEnter={()=>setOpen(active.url)}>
     <header className="frontier-mega-head">
      <div><small>FRONTIER VOICE CRM</small><h2>{active.name}</h2><p>{menu.intro}</p></div>
      <Link href={active.url} className="frontier-mega-explore">Explore {active.name} <span aria-hidden="true">↗</span></Link>
     </header>
     <div className="frontier-mega-body">
      <section aria-label="Main destinations"><h3>QUICK ACCESS</h3>
       <div className="frontier-mega-links">{featured.map(item=><Link className="frontier-mega-link" href={item.href} key={item.href}>
        <span className="frontier-mega-link-icon"><SidebarIcon name={item.icon} size={20}/></span>
        <span className="frontier-mega-link-text"><strong>{item.label}{item.href==="/approvals"&&pendingApprovals>0&&<span className="frontier-top-approval-badge">{pendingApprovals>99?"99+":pendingApprovals}</span>}</strong><small>{item.description}</small></span>
        <span className="frontier-mega-arrow" aria-hidden="true">→</span>
       </Link>)}</div>
      </section>
      {selected.length>0&&<section className="frontier-mega-secondary" aria-label="Related destinations">
       <h3>RELATED TOOLS</h3>
       {selected.map(item=><Link className="frontier-mega-link" href={item.href} key={item.href}>
        <span className="frontier-mega-link-icon"><SidebarIcon name={item.icon} size={20}/></span>
        <span className="frontier-mega-link-text"><strong>{item.label}</strong><small>{item.description}</small></span>
        <span className="frontier-mega-arrow" aria-hidden="true">→</span>
       </Link>)}
      </section>}
     </div>
    </motion.section>}
  </AnimatePresence>
 </nav>;
}
