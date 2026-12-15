export const REPORT_COLUMNS=["Customer Name","Mobile","Reg. No.","Model","Service Type","Call Status","Disposition","Appointment","Callback","Next Action","Service Due Date","Call Date & Time","Call Duration (seconds)","Current Mileage","Appointment Date & Time","Pickup & Drop","Complaint","Call Summary","AI Call Cost","Last Service Date","Last Reported Mileage","Last Follow up date","Last Follow up Remarks"] as const;
export const REPORT_VISIBLE_COUNT=10;
export const REPORT_TABLE_INDICES=[0,1,2,3,4,5,6,7,8,9,17] as const;
export type OperationalReport={id:string;values:string[];date:string;dateSource?:"started"|"attempted"|"ended"|"synced"|null;callId?:string;callCategory?:string;agentId?:string;agentName?:string;agentVersion?:string;campaignId?:string;dealershipId?:string;recordingLinked?:boolean;exportFields?:string[]};
export const textValue=(v:unknown)=>typeof v==="string"||typeof v==="number"||typeof v==="boolean"?String(v):"";
export const phoneKey=(v:unknown)=>textValue(v).replace(/\D/g,"").replace(/^91(?=\d{10}$)/,"");
export function hasPickupRequest(vars:Record<string,unknown>):boolean{
 const norm=(key:string)=>textValue(vars[key]).trim().toUpperCase();
 // Explicit withdrawal takes precedence over earlier request evidence.
 if(["CANCELLED","CANCELED","DECLINED","NOT_REQUESTED","WITHDRAWN"].includes(norm("pickup_drop_request_status")))return false;
 return ["pickup_drop_requested","pickup_drop_required","pickup_required"].some(k=>norm(k)==="TRUE")||
 ["REQUESTED","REQUEST_INCOMPLETE","REQUEST_COMPLETE","CONFIRMED"].includes(norm("pickup_drop_request_status"))||
 norm("management_outcome_code")==="A2"||
 ["PICKUP_REQUESTED","PICKUP_DROP_REQUESTED","PICKUP_CONFIRMED","PICKUP_DROP_CONFIRMED"].includes(norm("call_disposition"));
}
export function hasAppointmentRequest(vars:Record<string,unknown>):boolean{
 const norm=(key:string)=>textValue(vars[key]).trim().toUpperCase();
 const state=norm("appointment_confirmation_status");
 if(["CANCELLED","CANCELED","DECLINED","NOT_REQUESTED","WITHDRAWN","APPOINTMENT_CANCELLED","APPOINTMENT_DECLINED","APPOINTMENT_NOT_REQUESTED"].includes(state))return false;
 return norm("appointment_requested")==="TRUE"||
 ["REQUESTED","CONFIRMED","APPOINTMENT_REQUESTED","APPOINTMENT_CONFIRMED"].includes(state)||
 ["APPOINTMENT_REQUESTED","APPOINTMENT_CONFIRMED","APPOINTMENT_AND_PICKUP","APPOINTMENT & PICKUP"].includes(norm("call_disposition"))||
 norm("management_outcome_code")==="A1";
}
// A callback belongs to an answered call, not every row for the same customer.
export function reportCallbackValue(call:Record<string,unknown>|undefined,linked?:Record<string,unknown>):string{
 if(!call||!textValue(call.id)||textValue(call.status)!=="answered")return "";
 const label=reportCallCategory(call);
 if(/service declined|not interested|opt.out|do not call|serviced elsewhere|service already done|sold vehicle|wrong number|voicemail|unreachable/i.test(label))return "";
 const vars=call.output_variables&&typeof call.output_variables==="object"&&!Array.isArray(call.output_variables)?call.output_variables as Record<string,unknown>:{};
 if(textValue(vars.do_not_call).trim().toLowerCase()==="true")return "";
 const valid=(v:unknown)=>{const s=textValue(v).trim();return ["","none","null","n/a","unknown","undefined","-","—","false"].includes(s.toLowerCase())?"":s;};
 const exact=linked&&textValue(linked.source_call_record_id)===textValue(call.id)&&textValue(linked.source)==="verified_call_result"&&textValue(linked.status)!=="cancelled"?linked:undefined;
 const preferred=valid(vars.callback_preferred_datetime);
 const requested=textValue(vars.callback_required).trim().toLowerCase()==="true"||/^(CRM Callback Agreed|Callback Requested)$/i.test(label);
 if(!exact&&!requested&&!preferred)return "";
 return valid(exact?.preferred_callback_at)||valid(exact?.customer_followup_date)||preferred||"Requested";
}
export function matchesReportCallback(row:OperationalReport):boolean{
 return !!row.callId&&row.values[5]==="answered"&&!!row.values[8]?.trim()&&!/^(?:-|—|none|null|n\/a|unknown|undefined|false)$/i.test(row.values[8].trim());
}
export function reportValues(input:string[],call:Record<string,unknown>|undefined,prospect:Record<string,unknown>|undefined,ops?:{appointment?:Record<string,unknown>;callback?:Record<string,unknown>;pickup?:Record<string,unknown>},verified?:{registration_number:string;vehicle_model:string;service_type:string}):string[]{
 const p=prospect??{},c=call??{};
 const t=textValue;
 const a=ops?.appointment??{},b=ops?.callback??{},d=ops?.pickup??{};
 const vars=c.output_variables&&typeof c.output_variables==="object"&&!Array.isArray(c.output_variables)?c.output_variables as Record<string,unknown>:{};
 const get=(key:string)=>t(vars[key]);
 const yes=(key:string)=>get(key).toLowerCase()==="true";
 const appointment=get("appointment_confirmation_status")||(yes("appointment_requested")?"Requested":"");
 const callback=reportCallbackValue(call,b);
 const pickupRequested=hasPickupRequest(vars);
 const pickup=pickupRequested?[get("pickup_drop_request_status"),"Requested",get("pickup_preferred_date"),get("pickup_preferred_time"),get("pickup_address"),get("drop_address")].filter(Boolean).join(" | "):"";
 const complaint=[yes("complaint_reported")?"Reported":"",get("complaint_category"),get("complaint_description")].filter(Boolean).join(" | ");
 const cost=[get("usage_cost")&&"Usage: "+get("usage_cost"),get("telephony_cost")&&"Telephony: "+get("telephony_cost")].filter(Boolean).join(" | ");
 return [get("customer_name")||input[0]||"",t(c.dialed_number)||input[1]||get("phone_number"),verified?.registration_number||get("registration_number")||get("vehicle_registration_number")||input[3]||"",verified?.vehicle_model||get("vehicle_model")||input[2]||"",verified?.service_type||get("service_type")||input[4]||"",t(c.status),get("call_disposition"),t(a.status)||appointment,callback,get("next_sales_followup_action")||t(p.next_action),get("next_service_due_date")||input[5]||"",t(c.started_at),get("duration_exact_seconds")||t(c.duration_seconds),get("current_mileage"),t(a.appointment_at)||[get("appointment_preferred_date"),get("appointment_preferred_time")].filter(Boolean).join(" "),[t(d.status),t(d.requested_at),t(d.pickup_address),t(d.drop_address)].filter(Boolean).join(" | ")||pickup,complaint,get("call_summary")||t(p.call_summary),cost,get("last_service_date")||input[6]||"",get("last_reported_mileage")||input[8]||"",get("last_followup_date")||input[9]||"",get("last_followup_remarks")||input[10]||""];
}

const managementLabels:Record<string,string>={A1:"Self-visit Confirmed",A2:"Pickup Confirmed",T1:"Tentative Service Date",C1:"CRM Callback Agreed",S1:"Serviced Elsewhere",S2:"Sold Vehicle / Wrong Number",E1:"Escalation Required",N1:"Not Interested / Opt-out",X1:"Unreachable / Silence"};
function inferCustomerOutcome(evidence:string):string{
 // Conservative explicit customer intent only; never infer booking from an offer.
 if(/\b(?:does not want|doesn't want|did not want|do not want|don't want|refused|declined)\b.{0,65}\b(?:get the service|service done|service performed|servicing|the service itself)\b|\b(?:refused|declined)\s+(?:the\s+)?service\b|सर्विस नहीं करवानी/i.test(evidence))return "Service Declined";
 if(/\b(?:declined|refused|not ready|not willing|unable)\b.{0,65}\b(?:schedule|book|confirm|fix)\b.{0,35}\b(?:date|appointment|visit|service)\b|\b(?:will|would)\s+(?:inform|contact|call|notify)\b.{0,50}\b(?:later|when ready|service cent(?:er|re)|workshop)\b/i.test(evidence))return "Appointment Deferred";
 if(/\b(?:already (?:serviced|completed (?:the )?service|had (?:the )?service)|service (?:has been|was|is) already (?:done|completed))\b|सर्विस हो चुकी/i.test(evidence))return "Service Already Done";
 if(/\b(?:customer|caller)\b.{0,35}\b(?:requested|asked)\b.{0,25}\b(?:a callback|to call back|another call)\b|\bcall me (?:back|later|tomorrow)\b|कल कॉल करना/i.test(evidence))return "Callback Requested";
 if(/\b(?:customer|caller)\b.{0,35}\b(?:postponed|deferred)\b.{0,30}\bservice\b/i.test(evidence))return "Service Postponed";
 return "";
}

export function reportCallCategory(call:Record<string,unknown>):string{
 const status=textValue(call.status);
 if(status!=="answered")return status;
 const v=call.output_variables&&typeof call.output_variables==="object"&&!Array.isArray(call.output_variables)?call.output_variables as Record<string,unknown>:{};
 const code=textValue(v.management_outcome_code).trim().toUpperCase();
 if(hasPickupRequest(v))return hasAppointmentRequest(v)?"Appointment & Pickup":"Pickup Requested";
 if(managementLabels[code]&&code!=="A2")return managementLabels[code];
 const disposition=textValue(v.call_disposition).trim().toUpperCase();
 const legacy:Record<string,string>={IDENTITY_NOT_VERIFIED:"Identity Not Verified",CALLBACK_REQUESTED:"Callback Requested",APPOINTMENT_REQUESTED:"Appointment Requested",SERVICE_POSTPONED:"Service Postponed",SERVICE_ALREADY_DONE:"Service Already Done",CUSTOMER_UNAVAILABLE:"Customer Unavailable",VOICEMAIL_NO_ANSWER:"Voicemail / No Answer"};
 if(legacy[disposition])return legacy[disposition];
 if(disposition&&!/^(?:OUTCOME[ _-]*)?UNCLASSIFIED$|^REVIEW[ _-]REQUIRED$/i.test(disposition)&&!["NONE","NULL","UNKNOWN","OUTCOME_PENDING","OUTCOME PENDING","N/A","PICKUP_REQUESTED","PICKUP_DROP_REQUESTED","PICKUP_CONFIRMED","PICKUP_DROP_CONFIRMED"].includes(disposition))return disposition.replace(/_/g," ").toLowerCase().replace(/\b\w/g,m=>m.toUpperCase());
 if(textValue(v.complaint_reported).toLowerCase()==="true")return "Complaint Reported";
 if(textValue(v.do_not_call).toLowerCase()==="true")return "Opt-out";
 if(!["","none","null","n/a","unknown","undefined","-"].includes(textValue(v.callback_preferred_datetime).trim().toLowerCase())||textValue(v.callback_required).toLowerCase()==="true")return "Callback Requested";
 if(textValue(v.appointment_requested).toLowerCase()==="true")return "Appointment Requested";

 const summary=textValue(v.call_summary).trim(),remarks=textValue(v.customer_remarks).trim();
 const evidence=summary+" "+remarks;
 const inferred=inferCustomerOutcome(evidence);
 if(inferred)return inferred;
 if(/\b(?:requested|asked|told)\b.{0,90}\b(?:hang up|hangup|end the call|disconnect)\b/i.test(evidence))return "Customer Requested Hang-up";
 if(textValue(v.advisor_followup_required).toLowerCase()==="true")return "Escalation Required";
 const seconds=Number(call.duration_seconds);
 if(call.ended_at&&Number.isFinite(seconds)&&seconds>0&&seconds<=10&&!summary&&!remarks)return "Incomplete Conversation";
 const turns=Array.isArray(call.transcript)?call.transcript:[];
 const customerTurns=turns.filter(t=>t&&typeof t==="object"&&t.role==="user").map(t=>textValue(t.en_text)||textValue(t.indic_text)||textValue(t.content)).filter(Boolean);
 // Only use the latest substantive customer statement; do not infer agreement from agent speech.
 for(const turn of customerTurns.slice(-3).reverse()){
  if(!/^(?:yes|okay|ok|thanks|thank you|हाँ|जी|ठीक है|धन्यवाद)[.! ]*$/i.test(turn.trim())){const outcome=inferCustomerOutcome(turn);if(outcome)return outcome;break;}
 }
 return "Review Required";
}

export function reportCategoryColor(status:string,label:string):string{if(status!=="answered")return "";if(label==="Appointment & Pickup")return "#315ca8";if(/confirmed/i.test(label))return "#087b55";if(/hang-up/i.test(label))return "#BE185D";if(/incomplete/i.test(label))return "#B45309";if(/review required/i.test(label))return "#0E7490";if(/callback|tentative|requested/i.test(label))return "#315ca8";if(/escalation|complaint|opt-out|not interested|service declined/i.test(label))return "#b33a3a";return "#C88719";}
