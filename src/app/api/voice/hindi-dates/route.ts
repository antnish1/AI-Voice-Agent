import {NextResponse} from "next/server";
import {timingSafeEqual} from "node:crypto";
import {hindiDate} from "@/lib/kajal-hindi-speech";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(obj:unknown,status=200)=>NextResponse.json(obj,{status,headers:{"Cache-Control":"private, no-store"}});
const read=(s:unknown)=>typeof s==="string"?s.trim():"";
function dateSpeech(v:string){
 if(!v)return "";
 try{return hindiDate(v);}catch{return "";}
}
export async function GET(request:Request){
 const expected=process.env.VOICE_BOOKING_AGENT_KEY,supplied=request.headers.get("x-agent-booking-key");
 if(!expected||expected.length<32||!supplied)return reply({ok:false,error:"Unauthorized"},401);
 const a=Buffer.from(expected),b=Buffer.from(supplied);
 if(a.length!==b.length||!timingSafeEqual(a,b))return reply({ok:false,error:"Unauthorized"},401);
 const params=new URL(request.url).searchParams;
 const last_service_date=read(params.get("last_service_date"));
 const next_service_due_date=read(params.get("next_service_due_date"));
 return reply({ok:true,last_service_date_spoken_hindi:dateSpeech(last_service_date),
  next_service_due_date_spoken_hindi:dateSpeech(next_service_due_date),
  language:"Hindi",timezone:"Asia/Kolkata",
  instructions:"Speak these trusted Hindi calendar date strings, not an English prefilled spoken-date variable. Original ISO dates remain authoritative; never guess missing values."});
}
