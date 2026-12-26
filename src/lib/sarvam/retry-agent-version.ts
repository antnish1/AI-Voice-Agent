import "server-only";
import {agentCohortSchemas,modernKajalCrmContract} from "./agent-cohort-schemas";
import {checkKajalContract} from "./kajal-version-contract";

export function retryVersion(value:unknown):number{
 const raw=typeof value==="number"||typeof value==="string"?String(value):"";
 if(!/^[1-9]\d{0,9}$/.test(raw)||Number(raw)>2147483647)throw Error("Enter a valid committed agent version.");
 return Number(raw);
}

// An override never changes agent identity or workflow. The same modern Kajal
// contract as normal launch is allowed; other future versions must expose an
// exact compatible contract through the authoring API.
export async function retryAgentSchema(agent:string,original:number,selected:number,workflow:string){
 if(agent==="Conversatio-95f7d6e8-61a2"&&[77,108].includes(selected))
  throw Error("This Kajal version is callback-only or retired; select a supported first-contact version.");
 if(selected===original)return undefined;
 const source=agentCohortSchemas[agent]?.[original]??modernKajalCrmContract(agent,original,workflow);
 if(!source)throw Error("Original recipient-variable contract is unknown; cannot verify a version change.");
 const known=agentCohortSchemas[agent]?.[selected];
 const stable=modernKajalCrmContract(agent,selected,workflow);
 const target=known??stable??source;
 // Retry uses the locked cohort, not a newly inferred mapping. Reject any
 // contract replacement requiring new or removed declared fields.
 if(source.length!==target.length||source.some(key=>!target.includes(key)))
  throw Error("Selected version has a different recipient-variable contract. Select a compatible committed version.");
 if(!known){
  const check=await checkKajalContract(agent,selected,target);
  if(check==="changed"||(!stable&&check!=="compatible"))
   throw Error("Selected version's recipient-variable contract could not be verified as compatible.");
 }
 return target;
}
