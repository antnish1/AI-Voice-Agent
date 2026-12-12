/** Sarvam's executor can report tool success even when HTTP status is 422.
 * Always provide a machine-readable, fail-closed CRM result on an HTTP 200
 * transport to prevent the speech model mistaking transport status for a write.
 * The underlying authenticated CRM endpoint remains authoritative.
 */
export type CrmToolAction="book"|"reschedule"|"complaint_lookup";
const noCache={"Cache-Control":"private, no-store","Content-Type":"application/json"};
const safe=(v:unknown)=>typeof v==="string"?v.trim():"";
export async function sarvamCrmResult(original:Response,action:CrmToolAction):Promise<Response>{
 if(original.status===401||original.status===403)
  return Response.json({crm_success:false,action_confirmed:false,error_code:"UNAUTHORIZED",message_to_agent:"CRM request was not authenticated. No record was changed."},{status:401,headers:noCache});
 let body:Record<string,unknown>={};
 try{const v:unknown=await original.json();if(v&&typeof v==="object"&&!Array.isArray(v))body=v as Record<string,unknown>;}catch{/* fail closed */}
 const trusted=original.ok&&body.ok===true;
 const booked=action==="book"&&trusted&&body.booked===true&&/^\d{4,30}$/.test(safe(body.booking_reference));
 const rescheduled=action==="reschedule"&&trusted&&body.rescheduled===true&&/^\d{4,30}$/.test(safe(body.booking_reference));
 const lookup=action==="complaint_lookup"&&trusted&&body.case_found===true&&/^(?:C[0-9]{5}|CMP-[A-Z0-9]{6,30})$/.test(safe(body.complaint_reference));
 const emptyLookup=action==="complaint_lookup"&&trusted&&body.case_found===false;
 const actionConfirmed=booked||rescheduled||lookup;
 const success=actionConfirmed||emptyLookup;
 const errorCode=success?null:safe(body.error)||"CRM_UNAVAILABLE";
 const ref=action==="complaint_lookup"?safe(body.complaint_reference):safe(body.booking_reference);
 const guidance=actionConfirmed
  ?action==="book"?"CRM VERIFIED: appointment booked and matching reference returned."
   :action==="reschedule"?"CRM VERIFIED: existing booking rescheduled and matching reference returned."
   :"CRM VERIFIED: complaint found for this exact phone and vehicle."
  :emptyLookup?"CRM VERIFIED: no matching OPEN complaint for this phone and vehicle. Closed or historical cases may still exist."
  :"CRM FAILED ("+errorCode+"). NO appointment, change, complaint lookup or callback may be claimed as successful. Never speak any booking reference or changed date from prior context.";
 return Response.json({
  crm_success:success,action_confirmed:actionConfirmed,booked, rescheduled,
  case_found:lookup, booking_reference:actionConfirmed&&action!=="complaint_lookup"?ref:null,
  complaint_reference:lookup?ref:null,
  appointment_spoken_hindi:actionConfirmed&&action!=="complaint_lookup"?safe(body.appointment_spoken_hindi):null,
  case_status:lookup?safe(body.case_status):null,
  human_followup_pending:lookup&&body.human_followup_pending===true,
  unchanged:rescheduled&&body.unchanged===true,
  error_code:errorCode, message_to_agent:guidance
 },{status:200,headers:noCache});
}
