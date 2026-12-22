/** PSF metrics are read from completed post-call extraction, never from inferred advice. */
export const psfRatingFields=[
 ["overall_experience_rating","Overall service"],
 ["advisor_rating","Service advisor"],
 ["work_quality_rating","Work quality"],
 ["cleanliness_rating","Cleanliness"],
 ["cost_fairness_rating","Cost fairness"],
 ["delivery_rating","Delivery"],
 ["recommendation_rating","Recommendation"]
] as const;
export type PsfReport={
 responses:number;
 lowScoringCalls:number;
 followupRequests:number;
 ratings:Array<{key:string;label:string;count:number;average:number|null}>;
};
export function newPsfReport():PsfReport{
 return {responses:0,lowScoringCalls:0,followupRequests:0,
  ratings:psfRatingFields.map(([key,label])=>({key,label,count:0,average:null}))};
}
export function parsePsfFeedback(value:unknown):Record<string,unknown>|null{
 try{
  const data=typeof value==="string"?JSON.parse(value):value;
  return data&&typeof data==="object"&&!Array.isArray(data)?data as Record<string,unknown>:null;
 }catch{return null;}
}
export function addPsfFeedback(report:PsfReport,value:unknown):void{
 const feedback=parsePsfFeedback(value);
 if(!feedback)return;
 report.responses++;
 let low=false;
 for(const entry of report.ratings){
  const n=feedback[entry.key];
  // Reject inferred, unconfirmed, out-of-range and non-numeric values.
  if(typeof n!=="number"||!Number.isInteger(n)||n<1||n>10)continue;
  if(n<=6)low=true;
  entry.average=((entry.average??0)*entry.count+n)/(entry.count+1);
  entry.count++;
 }
 if(low)report.lowScoringCalls++;
 if(feedback.needs_human_followup===true||feedback.callback_requested===true)report.followupRequests++;
}
