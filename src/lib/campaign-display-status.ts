export const campaignStatuses=["Pending","Active","Ended","Hold","Reject","Cancelled","Needs Review"] as const;
export type CampaignDisplayStatus=typeof campaignStatuses[number];
export type CampaignSchedule={start_mode?:string;start?:string;end?:string;from?:string;to?:string};
export type CampaignLifecycle={schedule?:CampaignSchedule|null;launched?:boolean;launchState?:string|null;historical?:boolean;now?:number};
export function campaignScheduleTime(day?:string,hour?:string):number|null{
 if(!day||!hour||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!/^\d{2}:\d{2}$/.test(hour))return null;
 const value=Date.parse(day+"T"+hour+":00+05:30");return Number.isFinite(value)?value:null;
}
export function campaignDisplayStatus(status:string,provider?:string|null,context:CampaignLifecycle={}):CampaignDisplayStatus{
 const p=(provider??"").toLowerCase(),s=status.toUpperCase(),now=context.now??Date.now();
 if(p==="cancelled"||p==="canceled"||s==="CANCELLED"||s==="CANCELED")return "Cancelled";
 if(context.launchState==="needs_reconciliation")return "Needs Review";
 if(s==="REJECTED")return "Reject";
 if(context.historical||p==="completed"||p==="ended"||s==="COMPLETED"||s==="ENDED")return "Ended";
 const launched=context.launched||["active","scheduled","in_progress","paused"].includes(p)||s==="ACTIVE";
 const end=campaignScheduleTime(context.schedule?.end,context.schedule?.to);
 if(launched&&end!==null&&now>=end)return "Ended";
 if(s==="PAUSED"||p==="paused")return "Hold";
 const start=context.schedule?.start_mode==="now"?null:campaignScheduleTime(context.schedule?.start,context.schedule?.from);
 if(launched&&p!=="active"&&p!=="in_progress"&&s!=="ACTIVE"&&start!==null&&now<start)return "Pending";
 if(launched)return "Active";
 return "Pending";
}
export function campaignTransitionTimes(context:CampaignLifecycle):number[]{
 if(!context.launched||context.launchState==="needs_reconciliation"||context.historical)return [];
 return [context.schedule?.start_mode==="now"?null:campaignScheduleTime(context.schedule?.start,context.schedule?.from),campaignScheduleTime(context.schedule?.end,context.schedule?.to)].filter((v):v is number=>v!==null&&v>(context.now??Date.now()));
}
export function normalizeCampaignStatusFilter(value:string){return value==="Ongoing"?"Active":value==="Complete"||value==="Completed"?"Ended":value;}
