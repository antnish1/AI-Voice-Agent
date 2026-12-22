/** Display-only grouping. Never overwrite provider status or detailed disposition. */
export const CALL_STATUS_GROUPS = [
 "Appointment Confirmed","Callback Required","Deferred","Not Interested",
 "Unsuccessful","Incomplete","Escalation Required",
] as const;
export type GroupedCallStatus = typeof CALL_STATUS_GROUPS[number];
export function groupCallStatus(status:string, category:string, humanStatus?:string):GroupedCallStatus {
 const s=status.trim().toLowerCase().replace(/[_–—-]+/g," ");
 const c=category.trim().toLowerCase().replace(/[_–—-]+/g," ");
 if (["no_answer","not_answered","busy","failed","cancelled","canceled","unreachable","switched_off"].includes(status.toLowerCase()) ||
     /no answer|not answered|busy|switched off|unreachable|call failed|number invalid|wrong number/.test(s)) return "Unsuccessful";
 if(humanStatus==="voicemail" || (s==="answered"&&humanStatus==="unknown") || /voicemail|no conversation|hang up|hung up|disconnected|call dropped|incomplete|no response/.test(c+" "+s)) return "Incomplete";
 if(/complaint|escalat|advisor|crm assistance|service team assistance/.test(c)) return "Escalation Required";
 if(/callback|call back|follow up|followup|call later|call again|pickup requested|appointment requested|request incomplete/.test(c)) return "Callback Required";
 if(/defer|postpon|tentative|decide later|not sure|undecided|later decision/.test(c)) return "Deferred";
 if(/not interested|not required|already done|already serviced|refus|declin|opt out|do not call|vehicle sold/.test(c)) return "Not Interested";
 if(/appointment confirmed|appointment & pickup|booking confirmed|booked|self visit confirmed|self visit|self-visit|workshop visit confirmed/.test(c)) return "Appointment Confirmed";
 // Unknown answered outcomes are incomplete rather than falsely reporting a booking.
 return "Incomplete";
}
export function groupedCallStatusColor(group:GroupedCallStatus):string {
 return ({
 "Appointment Confirmed":"#087A54","Callback Required":"#195BB7",
 "Deferred":"#C88719","Not Interested":"#785765",
 "Unsuccessful":"#C72C41","Incomplete":"#64748b",
 "Escalation Required":"#a94c19",
 } as const)[group];
}
