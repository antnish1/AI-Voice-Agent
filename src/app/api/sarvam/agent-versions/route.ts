import {NextResponse} from "next/server";
import {requireItSuperUser} from "@/lib/it-access";
import {loadProviderAgents} from "@/lib/sarvam/agent-directory";
import {requireProviderConfig} from "@/lib/sarvam/outbound-provider";
export const runtime="nodejs";
export const dynamic="force-dynamic";

/** Resolve the requested agent directly; a broken workspace-wide directory must not block it. */
export async function GET(request:Request){
 try{
  await requireItSuperUser();
  const agentId=new URL(request.url).searchParams.get("agentId")??"";
  if(!/^[A-Za-z0-9_.-]{3,200}$/.test(agentId))return NextResponse.json({error:"Invalid agent."},{status:400});
  try{
   const {key,base,org,workspace}=requireProviderConfig();
   const path="/api/app-authoring/v1/orgs/"+org+"/workspaces/"+workspace+"/apps/"+encodeURIComponent(agentId);
   const response=await fetch(base+path,{headers:{"X-API-Key":key,Accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(12000)});
   if(response.ok){
    const raw:unknown=await response.json();
    const outer=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw as Record<string,unknown>:{};
    const agent=outer.config&&typeof outer.config==="object"&&!Array.isArray(outer.config)?outer.config as Record<string,unknown>:outer;
    const version=Number(agent.app_version);
    if(agent.app_id===agentId&&Number.isSafeInteger(version)&&version>0){
     return NextResponse.json({agentId,latestVersion:version,verifiedFrom:"Sarvam agent",message:"Latest agent version verified directly with Sarvam. Save Changes to verify the selected committed version."},{headers:{"Cache-Control":"no-store"}});
    }
   }
  }catch{/* Fall through to live workspace directory; never approve a stale snapshot. */}
  const result=await loadProviderAgents();
  if(!result.live)return NextResponse.json({error:"Sarvam could not verify the latest version of this agent. Check the provider connection and retry."},{status:503});
  const agent=result.agents.find(a=>a.id===agentId);
  if(!agent||!Number.isInteger(agent.version)||agent.version<1)return NextResponse.json({error:"Agent not found in the connected Sarvam workspace."},{status:404});
  return NextResponse.json({agentId,latestVersion:agent.version,verifiedFrom:"Sarvam workspace",message:"Select the latest version or enter a different committed version for server verification."},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Not authorized or Sarvam unavailable."},{status:403});}
}
