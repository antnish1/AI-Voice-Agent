import {NextResponse} from "next/server";
import {requireMembership} from "@/lib/auth";
import {isItSuperUser} from "@/lib/it-access";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:Request){
 try{
  const {supabase,membership,user}=await requireMembership();
  if(!membership)return reply({error:"Access required"},403);
  const q=(new URL(request.url).searchParams.get("q")??"").trim().replace(/[^\p{L}\p{N} +_-]/gu,"").slice(0,60);
  if(q.length<2)return reply({items:[]});
  const it=isItSuperUser(user.id,user.email??"",membership.role);
  const customers=supabase.from("customers").select("id,name").or("name.ilike.%"+q+"%,mobile.ilike.%"+q+"%").order("name").limit(5);
  const campaigns=supabase.from("campaigns").select("id,name").ilike("name","%"+q+"%").order("created_at",{ascending:false}).limit(5);
  const calls=supabase.from("voice_call_records").select("id,sarvam_attempt_id").or("dialed_number.ilike.%"+q+"%,sarvam_attempt_id.ilike.%"+q+"%").order("started_at",{ascending:false}).limit(5);
  const [c,a,l]=await Promise.all([it?customers:customers.eq("dealership_id",membership.dealership_id),it?campaigns:campaigns.eq("dealership_id",membership.dealership_id),it?calls:calls.eq("dealership_id",membership.dealership_id)]);
  if(c.error||a.error||l.error)return reply({error:"Search unavailable"},503);
  return reply({items:[...(c.data??[]).map(x=>({key:"c-"+x.id,label:x.name,kind:"Customer",href:"/customers?q="+encodeURIComponent(x.name)})),...(a.data??[]).map(x=>({key:"a-"+x.id,label:x.name,kind:"Campaign",href:"/campaigns?q="+encodeURIComponent(x.id)})),...(l.data??[]).map(x=>({key:"l-"+x.id,label:"Call "+(x.sarvam_attempt_id??x.id),kind:"Call log",href:"/call-logs?q="+encodeURIComponent(x.sarvam_attempt_id??q)}))]});
 }catch{return reply({error:"Search unavailable"},503);}
}
