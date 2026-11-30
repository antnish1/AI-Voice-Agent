import {NextResponse} from "next/server";
import {requireMembership} from "@/lib/auth";
import {isItSuperUser} from "@/lib/it-access";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(){
 try{
 const {supabase,membership,user}=await requireMembership();
 if(!membership)return reply({error:"Access required"},403);
 const it=isItSuperUser(user.id,user.email??"",membership.role);
 const start=Date.now();
 const query=supabase.from("voice_call_records").select("last_synced_at").not("last_synced_at","is",null).order("last_synced_at",{ascending:false}).limit(1);
 const result=await (it?query:query.eq("dealership_id",membership.dealership_id)).abortSignal(AbortSignal.timeout(5000));
 if(result.error)return reply({database:"Unavailable",checkedAt:new Date().toISOString()},503);
 return reply({database:"Reachable",durationMs:Date.now()-start,lastCallSync:result.data?.[0]?.last_synced_at??null,checkedAt:new Date().toISOString(),sarvam:"Not probed",telephony:"Not probed",webhook:"Not probed"});
 }catch{return reply({error:"Health check unavailable"},503);}
}
