
// Presentation only: preserve original CRM fields; compare valid date-only values in IST.
export function serviceDueTone(value?:string|null,today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())){
 const raw=value?.trim()??"",iso=/^(\d{4})-(\d{2})-(\d{2})$/.exec(raw),local=/^(\d{2})[./-](\d{2})[./-](\d{4})$/.exec(raw);
 const key=iso?raw:local?local[3]+"-"+local[2]+"-"+local[1]:"";
 if(!key)return "neutral";
 const date=new Date(key+"T00:00:00Z");
 if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==key)return "neutral";
 return key<today?"overdue":key===today?"today":"upcoming";
}
export function customerOutcomeTone(outcome?:string|null){
 const key=(outcome??"").trim().toLowerCase().replace(/[ _-]+/g,"_");
 if(/no_answer|voicemail|unavailable|busy|not_connected/.test(key))return "amber";
 if(/failed|reject|cancel|error|wrong_number/.test(key))return "red";
 if(["answered","connected","appointment_confirmed","appointment_booked"].includes(key))return "green";
 return "neutral";
}
export function customerAvatarTone(id:string){return Array.from(id).reduce((n,ch)=>(n+ch.charCodeAt(0))%5,0);}
