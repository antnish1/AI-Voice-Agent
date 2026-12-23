import {NextResponse} from "next/server";
import {requireItSuperUser} from "@/lib/it-access";
import {loadProviderAgents} from "@/lib/sarvam/agent-directory";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 try{
  await requireItSuperUser();
  const agentId=new URL(request.url).searchParams.get("agentId")??"";
  if(!/^[A-Za-z0-9_.-]{3,200}$/.test(agentId))return NextResponse.json({error:"Invalid agent."},{status:400});
  const result=await loadProviderAgents();
  if(!result.live)return NextResponse.json({error:"Live Sarvam versions are unavailable. No cached versions can be approved."},{status:503});
  const agent=result.agents.find(a=>a.id===agentId);
  if(!agent||!Number.isInteger(agent.version)||agent.version<1)return NextResponse.json({error:"Agent not found in the connected Sarvam workspace."},{status:404});
  return NextResponse.json({agentId,latestVersion:agent.version,verifiedFrom:"Sarvam workspace",message:"Select the latest version or enter a different committed version for server verification."},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Not authorized or Sarvam unavailable."},{status:403});}
}
