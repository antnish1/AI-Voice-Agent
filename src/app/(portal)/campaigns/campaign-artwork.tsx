/** Source reference robot assets. Ended shares the clock/checklist robot until a separate artwork is supplied. */
export function CampaignArtwork({kind,className=""}:{kind:"hero"|"all"|"ongoing"|"pending"|"ended"|"hold"|"reject"|"cancelled";className?:string}){
 if(kind==="hero")return <span aria-hidden="true" className={"fc-3d-art fc-3d-hero "+className}><img src="/assets/artwork/campaign-header-robot.webp" alt="" width={80} height={80}/></span>;
 const positions={all:"0%",ongoing:"20%",pending:"40%",ended:"40%",hold:"60%",reject:"80%",cancelled:"100%"} as const;
 return <span aria-hidden="true" className={"fc-3d-art fc-robot-art fc-3d-"+kind+" "+className} style={{"--robot-position":positions[kind]} as React.CSSProperties}/>;
}
