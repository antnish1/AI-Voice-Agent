import {campaignDisplayStatus} from "./campaign-display-status";
export type ReportCampaign={id:string;name:string;status:string;created_at:string;dealership_id:string;recipientCount?:number|null;recipientTotal?:number|null;providerStatus?:string|null;launchState?:string|null;linked?:boolean;totalCalls?:number;connectedCalls?:number;appointmentRequests?:number;lastSyncedAt?:string|null};
export function reportCampaignSummary(c:ReportCampaign){
 const total=c.totalCalls??0,connected=c.connectedCalls??0,appointments=c.appointmentRequests??0;
 const recipients=c.recipientCount==null?"Not imported":c.recipientCount+" imported";
 const sync=total>0?"Synced · "+total: c.linked?"Connected · awaiting calls":c.launchState==="needs_reconciliation"?"Needs reconciliation":"Not connected";
 const status=c.status==="HISTORICAL"?"Historical":c.status==="CANCELLED"?"Cancelled":c.launchState==="needs_reconciliation"&&!c.providerStatus?"Needs reconciliation":campaignDisplayStatus(c.status,c.providerStatus);
 return {total,connected,appointments,conversion:total?(100*appointments/total).toFixed(1)+"%":"—",recipients,sync,status};
}
