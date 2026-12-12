/** Server-side semantic guard for Sarvam LLM appointment date selection.
 * Only the caller's own date/day phrase is evidence; an assistant-generated
 * readback and generic "haan" cannot disambiguate "this weekend".
 */
const weekdays:Record<string,string>={
 sunday:"Sunday",sun:"Sunday","रविवार":"Sunday","इतवार":"Sunday","संडे":"Sunday",
 monday:"Monday",mon:"Monday","सोमवार":"Monday","मंडे":"Monday",
 tuesday:"Tuesday",tue:"Tuesday","मंगलवार":"Tuesday",
 wednesday:"Wednesday",wed:"Wednesday","बुधवार":"Wednesday",
 thursday:"Thursday",thu:"Thursday","गुरुवार":"Thursday",
 friday:"Friday",fri:"Friday","शुक्रवार":"Friday",
 saturday:"Saturday",sat:"Saturday","शनिवार":"Saturday","सैटरडे":"Saturday"
};
const monthWords:Record<string,number>={
 january:1,jan:1,"जनवरी":1,february:2,feb:2,"फरवरी":2,"फ़रवरी":2,
 march:3,mar:3,"मार्च":3,april:4,apr:4,"अप्रैल":4,may:5,"मई":5,
 june:6,jun:6,"जून":6,july:7,jul:7,"जुलाई":7,august:8,aug:8,"अगस्त":8,
 september:9,sep:9,"सितंबर":9,october:10,oct:10,"अक्टूबर":10,
 november:11,nov:11,"नवंबर":11,december:12,dec:12,"दिसंबर":12
};
const hindiDays:Record<string,number>={
 "एक":1,"दो":2,"तीन":3,"चार":4,"पाँच":5,"पांच":5,"छह":6,"सात":7,"आठ":8,"नौ":9,"दस":10,
 "ग्यारह":11,"बारह":12,"तेरह":13,"चौदह":14,"पंद्रह":15,"सोलह":16,"सत्रह":17,"अठारह":18,"उन्नीस":19,
 "बीस":20,"इक्कीस":21,"बाईस":22,"तेईस":23,"चौबीस":24,"पच्चीस":25,"छब्बीस":26,"सत्ताईस":27,"अट्ठाईस":28,"उनतीस":29,"तीस":30,"इकतीस":31
};
const digitToAscii=(s:string)=>s.replace(/[०-९]/g,c=>String(c.charCodeAt(0)-0x0966));
const dayInIst=(d:Date)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(d);
const dayOfWeek=(date:string)=>new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Kolkata",weekday:"long"}).format(new Date(date+"T12:00:00+05:30"));
const datePattern=/^\d{4}-\d{2}-\d{2}$/;
export type DateIntentCheck={valid:boolean;code:string;weekday:string|null};
export function checkCustomerBookingDate(date:string,rawPhrase:string,now=new Date()):DateIntentCheck{
 const fail=(code:string):DateIntentCheck=>({valid:false,code,weekday:null});
 const phrase=digitToAscii((rawPhrase||"").toLowerCase().trim());
 if(!datePattern.test(date)||!phrase||phrase.length>220)return fail("CUSTOMER_DATE_PHRASE_REQUIRED");
 const target=new Date(date+"T12:00:00+05:30");
 if(!Number.isFinite(target.getTime())||dayInIst(target)!==date)return fail("INVALID_APPOINTMENT_DATE");
 // No implied choice between Saturday and Sunday from the word weekend.
 const words=Object.keys(weekdays).sort((a,b)=>b.length-a.length);
 const found=words.find(w=>new RegExp("(^|[^a-z])"+w+"(?=$|[^a-z])","i").test(phrase));
 const weekday=found?weekdays[found]:null;
 const month=Object.entries(monthWords).find(([word])=>new RegExp("(^|[^a-z])"+word+"(?=$|[^a-z])","i").test(phrase))?.[1];
 const numericIso=phrase.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
 const numericDmy=phrase.match(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](20\d{2})\b/);
 const matchCalendar=numericIso?numericIso[0]===date:numericDmy?
   Number(numericDmy[1])===Number(date.slice(8))&&Number(numericDmy[2])===Number(date.slice(5,7))&&numericDmy[3]===date.slice(0,4):false;
 const tokenDays=phrase.match(/\b([1-9]|[12]\d|3[01])\b/g)||[];
 const wordsDay=Object.entries(hindiDays).find(([word])=>new RegExp("(^|[\\s,])"+word+"(?=$|[\\s,।])","u").test(phrase))?.[1];
 const explicitMonthDay=!!month&&(tokenDays.some(t=>Number(t)===Number(date.slice(8)))||wordsDay===Number(date.slice(8)))&&month===Number(date.slice(5,7));
 if((numericIso||numericDmy)&&!matchCalendar)return fail("CUSTOMER_DATE_MISMATCH");
 const statedYears=phrase.match(/\b20\d{2}\b/g)||[];
 if(statedYears.length&&statedYears.some(y=>y!==date.slice(0,4)))return fail("CUSTOMER_DATE_MISMATCH");
 if(month&&!explicitMonthDay&&!matchCalendar)return fail("CUSTOMER_DATE_MISMATCH");
 // Relative expressions are unambiguous ONLY when they match the trusted
 // current IST calendar. Never accept a guessed weekday or weekend from the LLM.
 // "कल" means tomorrow only in this future-appointment context; the final
 // spoken date/time still needs separate, affirmative customer consent.
 const relative=/(?:^|[\\s,।!?])(?:आज(?:\\s+ही)?|today|कल|tomorrow|परसों|day after tomorrow)(?=$|[\\s,।!?])/iu.exec(phrase)?.[0]?.trim()??"";
 const tomorrowInIst=(days:number)=>{
  const today=new Date(dayInIst(now)+"T12:00:00.000Z");
  today.setUTCDate(today.getUTCDate()+days);
  return today.toISOString().slice(0,10);
 };
 const relativeDays=/^(?:आज|today)/iu.test(relative)?0:
  /^(?:कल|tomorrow)/iu.test(relative)?1:
  /^(?:परसों|day after tomorrow)/iu.test(relative)?2:null;
 if(relativeDays!==null&&tomorrowInIst(relativeDays)!==date)return fail("RELATIVE_DATE_MISMATCH");
 const hasExactDate=matchCalendar||explicitMonthDay||relativeDays!==null;
 const genericWeekend=/\bweekend\b|वीकेंड|वीक एन्ड|सप्ताहांत/i.test(phrase);
 if(genericWeekend&&!weekday&&!hasExactDate)return fail("WEEKEND_DAY_CLARIFICATION_REQUIRED");
 if(weekday&&weekday!==dayOfWeek(date))return fail("WEEKDAY_DATE_MISMATCH");
 if(weekday&&!hasExactDate){
  const today=dayInIst(now);
  const delta=Math.round((new Date(date+"T12:00:00+05:30").getTime()-new Date(today+"T12:00:00+05:30").getTime())/86400000);
  // A bare weekday can only pick the immediately upcoming day, not an arbitrary week.
  if(delta<0||delta>7)return fail("RELATIVE_WEEKDAY_DATE_CLARIFICATION_REQUIRED");
  if(/\bnext\b|अगले|अगली|आने वाले/i.test(phrase))return fail("RELATIVE_WEEKDAY_DATE_CLARIFICATION_REQUIRED");
 }
 if(!weekday&&!hasExactDate)return fail("EXACT_DATE_CLARIFICATION_REQUIRED");
 return {valid:true,code:"DATE_VERIFIED",weekday:weekday||dayOfWeek(date)};
}
