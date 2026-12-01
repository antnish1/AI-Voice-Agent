"use client";

/**
 * Artwork from the five original user-supplied 3D robot illustrations.
 * The sprite order is customers, campaigns, voice/waveform, schedule, phone.
 * Reuse one verified asset across summary dashboards without synthesizing
 * substitute robot images or changing any business metrics.
 */
export type RobotSummaryKind="customers"|"campaigns"|"voice"|"schedule"|"phone";
const positions:Record<RobotSummaryKind,string>={
 customers:"0% 50%",
 campaigns:"25% 50%",
 voice:"50% 50%",
 schedule:"75% 50%",
 phone:"100% 50%"
};
export function RobotSummaryIcon({kind}:{kind:RobotSummaryKind}){
 return <span aria-hidden="true" className="reference-robot-summary-icon" style={{
  display:"block",
  width:"100%",
  height:"100%",
  minWidth:0,
  backgroundImage:'url("/assets/artwork/dashboard-robots-reference.webp")',
  backgroundPosition:positions[kind],
  backgroundSize:"500% 100%",
  backgroundRepeat:"no-repeat",
  backgroundColor:"transparent",
  mixBlendMode:"normal"
 }}/>;
}
