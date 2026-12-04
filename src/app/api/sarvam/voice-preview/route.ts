import {NextResponse} from "next/server";
import {requireItSuperUser} from "@/lib/it-access";
import {voicePreviews} from "@/lib/sarvam/voice-previews";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const cache=new Map<string,Promise<Buffer>>();
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
async function synthesize(key:string,preview:(typeof voicePreviews)[string]){
 const r=await fetch("https://api.sarvam.ai/text-to-speech",{method:"POST",headers:{"api-subscription-key":key,"Content-Type":"application/json"},body:JSON.stringify({text:preview.text,language_code:"hi-IN",model:"bulbul:v3",speaker:preview.speaker,pace:preview.pace,speech_sample_rate:22050,output_audio_codec:"wav"}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error("TTS provider rejected preview");
 const body=await r.json(),encoded=body.audios?.[0];
 if(typeof encoded!=="string"||encoded.length>4000000)throw Error("Invalid audio response");
 const wav=Buffer.from(encoded,"base64");
 if(wav.length<44||wav.toString("ascii",0,4)!=="RIFF"||wav.toString("ascii",8,12)!=="WAVE")throw Error("Invalid WAV");
 return wav;
}
export async function POST(request:Request){
 try{await requireItSuperUser();}catch{return NextResponse.json({error:"Not authorized."},{status:403,headers});}
 let body;try{body=await request.json();}catch{return NextResponse.json({error:"Invalid request."},{status:400,headers});}
 const id=typeof body?.agent==="string"?body.agent:"",version=body?.version,cacheKey=id+":"+version;
 if(!Number.isSafeInteger(version)||!Object.hasOwn(voicePreviews,cacheKey))return NextResponse.json({error:"No verified preview mapping for this agent version. Use test call reports for actual recordings."},{status:404,headers});
 const key=process.env.SARVAM_TTS_API_KEY?.trim();
 if(!key)return NextResponse.json({error:"Voice sample service needs a Sarvam Model API key (SARVAM_TTS_API_KEY). Contact IT."},{status:503,headers});
 try{
  let pending=cache.get(cacheKey);
  if(!pending){pending=synthesize(key,voicePreviews[cacheKey]);cache.set(cacheKey,pending);pending.catch(()=>{if(cache.get(cacheKey)===pending)cache.delete(cacheKey);});}
  const wav=await pending;
  return new Response(new Uint8Array(wav),{headers:{...headers,"Content-Type":"audio/wav"}});
 }catch{return NextResponse.json({error:"Sarvam voice preview unavailable. Check Model API access or credits."},{status:502,headers});}
}
