// Retry only clear transport outcomes. Never redial a human conversation,
// voicemail, opt-out, appointment, or a provider-unknown attempt.
// Sarvam owns the attempts within its original campaign and webhook stream.
export const RETRY_COUNTS=[0,1,2,3] as const;
export const RETRY_INTERVALS=[5,30,60,120] as const;
export type CampaignRetryPolicy={max_retries:number;retry_interval_minutes:number};
export function campaignRetryPolicy(value:unknown):CampaignRetryPolicy{
 if(!value||typeof value!=="object")throw Error("Retry policy is required.");
 const p=value as Record<string,unknown>;
 const max=Number(p.max_retries),minutes=Number(p.retry_interval_minutes);
 if(!Number.isInteger(max)||!RETRY_COUNTS.includes(max as 0|1|2|3))throw Error("Select 0, 1, 2 or 3 retries.");
 if(!Number.isInteger(minutes)||!RETRY_INTERVALS.includes(minutes as 5|30|60|120))throw Error("Select a 5, 30, 60 or 120 minute retry interval.");
 return {max_retries:max,retry_interval_minutes:minutes};
}
export function sarvamRetryConfig(policy:CampaignRetryPolicy){
 const p=campaignRetryPolicy(policy);
 if(p.max_retries===0)return {max_retries:0,retry_interval_minutes:[],
  retry_on:{busy:{enabled:false},no_answer:{enabled:false},failed:{enabled:false},
   provider_error:{enabled:false,max_retries:1,retry_interval_minutes:5},
   internal_error:{enabled:false,max_retries:1,retry_interval_minutes:5}}
 };
 return {
  max_retries:p.max_retries,
  retry_interval_minutes:Array.from({length:p.max_retries},()=>p.retry_interval_minutes),
  retry_on:{
   busy:{enabled:p.max_retries>0},
   no_answer:{enabled:p.max_retries>0},
   failed:{enabled:p.max_retries===3&&p.retry_interval_minutes===5},
   provider_error:{enabled:false,max_retries:1,retry_interval_minutes:5},
   internal_error:{enabled:false,max_retries:1,retry_interval_minutes:5}
  }
 };
}
