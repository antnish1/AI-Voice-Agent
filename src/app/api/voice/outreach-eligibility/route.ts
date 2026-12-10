import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {timingSafeEqual} from "node:crypto";
export const runtime="nodejs";export const dynamic="force-dynamic";
const respond=(obj:unknown,status=200)=>NextResponse.json(obj,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(req:Request){
 const expected=process.env.VOICE_BOOKING_AGENT_KEY,supplied=req.headers.get("x-agent-booking-key");
 if(!expected||expected.length<32||!supplied)return respond({ok:false,error:"Unauthorized"},401);
 const a=Buffer.from(expected),b=Buffer.from(supplied);
 if(a.length!==b.length||!timingSafeEqual(a,b))return respond({ok:false,error:"Unauthorized"},401);
 const dealer=process.env.VOICE_BOOKING_DEALERSHIP_ID,dbUrl=process.env.NEXT_PUBLIC_SUPABASE_URL,serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!dealer||!dbUrl||!serviceKey)return respond({ok:false,error:"CRM_NOT_CONFIGURED"},503);
 const query=new URL(req.url).searchParams;
 const mobile=(query.get("mobile")||"").trim(),vehicle=(query.get("vehicle_registration_number")||"").trim();
 const purpose=(query.get("purpose")||"new_booking_reminder").trim();
 if(!/^\+?[1-9][0-9]{7,14}$/.test(mobile)||vehicle.length>20
   ||!["new_booking_reminder","pickup_update","service_status_update","customer_requested_callback"].includes(purpose))
  return respond({ok:false,error:"INVALID_OUTREACH_INPUT"},422);
 try{
  const db=createClient(dbUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await db.rpc("frontvox_outreach_eligibility_v96",{
   p_dealership_id:dealer,p_mobile:mobile,p_vehicle_registration:vehicle,p_purpose:purpose
  });
  if(error||!Array.isArray(data)||!data[0])return respond({ok:false,error:"ELIGIBILITY_UNAVAILABLE",eligible:false},503);
  return respond({ok:true,eligible:data[0].eligible===true,reason:data[0].reason,
   purpose,verified_vehicle_input:!!vehicle,
   message:data[0].eligible===true?"Eligible for the requested outreach purpose.":"Skip routine booking reminder; do not dispatch this recipient."});
 }catch{return respond({ok:false,error:"ELIGIBILITY_UNAVAILABLE",eligible:false},503);}
}
