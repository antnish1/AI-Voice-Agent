import {bookAppointmentForTenant} from "@/app/api/voice/appointments/route";
import {sarvamCrmResult} from "@/lib/sarvam-crm-response";
import {checkCustomerBookingDate} from "@/lib/voice-booking-intent";
import {createClient} from "@supabase/supabase-js";
import {normalizePhone} from "@/lib/sarvam/recipient-validation";

export const runtime="nodejs";
export const dynamic="force-dynamic";

/**
 * KIA-only booking entry point. The caller cannot select the dealership ID.
 * Validates actual customer date wording before any CRM write. This confirms
 * a CRM service request, not driver dispatch or workshop capacity.
 */
export async function POST(request:Request){
 let body:Record<string,unknown>;
 try{body=await request.json() as Record<string,unknown>;}
 catch{return Response.json({crm_success:false,action_confirmed:false,booked:false,error_code:"INVALID_JSON",message_to_agent:"Ask for the exact appointment details."},{status:200});}
 // Playground may provide the verified KIA CRM mobile as a 10-digit Indian
 // number; normalize its representation, never invent or substitute identity.
 const normalizedMobile=typeof body.mobile==="string"?normalizePhone(body.mobile):null;
 if(!normalizedMobile||!/^\+91[6-9]\d{9}$/.test(normalizedMobile)){
  return Response.json({crm_success:false,action_confirmed:false,booked:false,error_code:"VERIFIED_CUSTOMER_PHONE_REQUIRED",message_to_agent:"The CRM has no verified customer phone. Obtain and verify the caller's actual mobile in the KIA CRM before attempting a booking. Do not invent a number or claim success."},{status:200});
 }
 // Verify the KIA CRM contact is eligible BEFORE any appointment reservation.
 const dealer=process.env.VOICE_KIA_FOLLOWUP_DEALERSHIP_ID,actor=process.env.VOICE_KIA_FOLLOWUP_ACTOR_ID;
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const fail=(error_code:string)=>Response.json({crm_success:false,action_confirmed:false,booked:false,error_code,
  message_to_agent:"KIA customer identity or permissions could not be verified. No booking was saved. Ask staff to review."},{status:200});
 if(!dealer||!actor||!url||!key)return fail("KIA_BOOKING_NOT_CONFIGURED");
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const mobile=normalizedMobile;
 body.mobile=mobile;
 const [d,a,c,suppression]=await Promise.all([
  db.from("dealerships").select("name,is_active").eq("id",dealer).maybeSingle(),
  db.from("memberships").select("user_id,role").eq("dealership_id",dealer).eq("user_id",actor).maybeSingle(),
  db.from("customers").select("id,do_not_call,consent_status").eq("dealership_id",dealer)
   .in("mobile",[mobile,mobile.slice(1),mobile.slice(3)]).limit(10),
  db.from("crm_contact_suppressions").select("id").eq("dealership_id",dealer)
   .in("mobile",[mobile,mobile.slice(1),mobile.slice(3)]).limit(1)
 ]);
 if(d.error||!d.data?.is_active||!/kia/i.test(d.data.name||"")||a.error||!a.data||a.data.role!=="management")
  return fail("KIA_BOOKING_ACTOR_NOT_VERIFIED");
 if(c.error||suppression.error)return fail("CUSTOMER_AUTHORIZATION_LOOKUP_FAILED");
 if(!c.data?.length)return fail("KIA_CUSTOMER_NOT_VERIFIED");
 if(suppression.data?.length||c.data.some(x=>x.do_not_call||
    ["declined","denied","revoked","withdrawn","opted_out","no","false","rejected"].includes(String(x.consent_status).toLowerCase())))
  return fail("CUSTOMER_DO_NOT_CALL");
 const date=typeof body.appointment_date==="string"?body.appointment_date:"";
 const phrase=typeof body.customer_date_phrase==="string"?body.customer_date_phrase:"";
 const check=checkCustomerBookingDate(date,phrase);
 if(!check.valid)return Response.json({crm_success:false,action_confirmed:false,booked:false,error_code:check.code,message_to_agent:"The customer's requested calendar date must be clarified before booking."},{status:200});
 body.customer_requested_weekday=check.weekday;
 const forwarded=new Request(request.url,{method:"POST",headers:request.headers,body:JSON.stringify(body)});
 return sarvamCrmResult(await bookAppointmentForTenant(forwarded,"kia"),"book");
}
