import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {timingSafeEqual} from "node:crypto";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const answer=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(req:Request){
 const expected=process.env.VOICE_BOOKING_AGENT_KEY,supplied=req.headers.get("x-agent-booking-key");
 if(!expected||expected.length<32||!supplied)return answer({ok:false,error:"Unauthorized"},401);
 const a=Buffer.from(expected),b=Buffer.from(supplied);
 if(a.length!==b.length||!timingSafeEqual(a,b))return answer({ok:false,error:"Unauthorized"},401);
 const dealer=process.env.VOICE_BOOKING_DEALERSHIP_ID,url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!dealer||!url||!key)return answer({ok:false,error:"CRM_NOT_CONFIGURED"},503);
 try{
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await db.from("dealerships").select("name,contact,mobile,is_active").eq("id",dealer).single();
  if(error||!data?.is_active)return answer({ok:false,error:"DEALERSHIP_INFO_UNAVAILABLE"},503);
  const preferred=(data.contact||data.mobile||"").trim();
  const verifiedNumber=/^\+?[1-9][0-9\s-]{7,17}$/.test(preferred)?preferred:null;
  return answer({ok:true,dealership_name:data.name,verified_service_phone:verifiedNumber,
   department_direct_numbers_available:false,
   transfer_available:false,pickup_liability_policy_verified:false,
   pickup_safety_message:"Pickup/drop is available, but do not guarantee legal liability, coverage, reimbursement, or the exact condition-handover process without an approved written policy. Capture the customer's concern for staff review.",
   contact_guidance:verifiedNumber?"Quote only verified_service_phone for the official reception. Never invent a manager's direct number.":"No approved service phone is recorded in CRM. Do not speak an example phone number as the official contact. Offer to register a management follow-up request instead."});
 }catch{return answer({ok:false,error:"DEALERSHIP_INFO_UNAVAILABLE"},503);}
}
