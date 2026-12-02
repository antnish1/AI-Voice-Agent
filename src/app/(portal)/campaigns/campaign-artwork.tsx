/** Original individual robot artwork, with distinct pending and ended icons. */
export function CampaignArtwork({kind,className=""}:{kind:"hero"|"all"|"ongoing"|"pending"|"ended"|"hold"|"reject"|"cancelled";className?:string}){
 const assets={hero:"campaign",all:"campaign",ongoing:"voice-active",pending:"call-pending",ended:"checklist",hold:"paused",reject:"failed-task",cancelled:"blocked"} as const;
 return <span aria-hidden="true" className={"fc-3d-art "+(kind==="hero"?"fc-3d-hero":"fc-robot-art fc-3d-"+kind)+" "+className}><img src={kind==="hero"?"/assets/artwork/campaign-header-robot.webp":"/assets/robot-icons/"+assets[kind]+".png"} alt="" width={80} height={80} style={{width:"100%",height:"100%",objectFit:"contain"}}/></span>;
}
