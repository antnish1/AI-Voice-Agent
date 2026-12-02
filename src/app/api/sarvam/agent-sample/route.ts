import {NextResponse} from "next/server";
import {requireItSuperUser} from "@/lib/it-access";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
export async function GET(request:Request){
 try{
  const {supabase,user}=await requireItSuperUser();
  const params=new URL(request.url).searchParams,agent=params.get("agent")??"",version=Number(params.get("version"));
  if(!/^[A-Za-z0-9_.-]{3,200}$/.test(agent)||!Number.isSafeInteger(version)||version<1)return NextResponse.json({error:"Invalid agent version."},{status:400,headers});
  const {data,error}=await supabase.from("voice_test_call_requests").select("id").eq("user_id",user.id).eq("agent_id",agent).eq("agent_version",version).eq("status","submitted").not("sarvam_attempt_id","is",null).order("created_at",{ascending:false}).limit(50);
  if(error)throw Error();
  if(!data?.length)return NextResponse.json({id:null},{headers});
  const {data:results,error:resultError}=await supabase.from("voice_test_call_results").select("request_id,interaction_id").in("request_id",data.map(x=>x.id)).not("interaction_id","is",null);
  if(resultError)throw Error();
  const ids=new Set((results??[]).filter(x=>typeof x.interaction_id==="string"&&/^\\d{8}\\/[A-Za-z0-9._:-]{1,180}$/.test(x.interaction_id)).map(x=>x.request_id));
  return NextResponse.json({id:data.find(x=>ids.has(x.id))?.id??null},{headers});
 }catch{return NextResponse.json({error:"Authorized sample recording unavailable."},{status:403,headers});}
}
