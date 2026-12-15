import {bookAppointmentForTenant} from "@/app/api/voice/appointments/route";
import {sarvamCrmResult} from "@/lib/sarvam-crm-response";
import {checkCustomerBookingDate} from "@/lib/voice-booking-intent";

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
 if(typeof body.mobile!=="string"||!/^\+91[6-9]\d{9}$/.test(body.mobile.trim())){
  return Response.json({crm_success:false,action_confirmed:false,booked:false,error_code:"VERIFIED_CUSTOMER_PHONE_REQUIRED",message_to_agent:"The CRM has no verified customer phone. Obtain and verify the caller's actual mobile in the KIA CRM before attempting a booking. Do not invent a number or claim success."},{status:200});
 }
 const date=typeof body.appointment_date==="string"?body.appointment_date:"";
 const phrase=typeof body.customer_date_phrase==="string"?body.customer_date_phrase:"";
 const check=checkCustomerBookingDate(date,phrase);
 if(!check.valid)return Response.json({crm_success:false,action_confirmed:false,booked:false,error_code:check.code,message_to_agent:"The customer's requested calendar date must be clarified before booking."},{status:200});
 body.customer_requested_weekday=check.weekday;
 const forwarded=new Request(request.url,{method:"POST",headers:request.headers,body:JSON.stringify(body)});
 return sarvamCrmResult(await bookAppointmentForTenant(forwarded,"kia"),"book");
}
