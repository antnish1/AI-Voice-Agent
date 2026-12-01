// Recorded call coverage is not provider campaign completion.
export const CAMPAIGN_PROGRESS_REFRESH_MS=30000;
export function recordedCampaignProgress(total:number|null,completed:number):number|null{
 if(total===null||!Number.isSafeInteger(total)||total<=0||!Number.isSafeInteger(completed)||completed<0||completed>total)return null;
 return Math.round(completed/total*100);
}
