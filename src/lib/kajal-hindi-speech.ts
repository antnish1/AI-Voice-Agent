// Human-facing Hindi rendering for Kajal. Keep ISO/24h values unchanged in CRM.
const u=["शून्य","एक","दो","तीन","चार","पाँच","छह","सात","आठ","नौ","दस","ग्यारह","बारह","तेरह","चौदह","पंद्रह","सोलह","सत्रह","अठारह","उन्नीस"];
const tens=["","","बीस","तीस","चालीस","पचास","साठ","सत्तर","अस्सी","नब्बे"];
const special:Record<number,string>={
 21:"इक्कीस",22:"बाईस",23:"तेईस",24:"चौबीस",25:"पच्चीस",26:"छब्बीस",27:"सत्ताईस",28:"अट्ठाईस",29:"उनतीस",
 31:"इकतीस",32:"बत्तीस",33:"तैंतीस",34:"चौंतीस",35:"पैंतीस",36:"छत्तीस",37:"सैंतीस",38:"अड़तीस",39:"उनतालीस",
 41:"इकतालीस",42:"बयालीस",43:"तैंतालीस",44:"चवालीस",45:"पैंतालीस",46:"छियालीस",47:"सैंतालीस",48:"अड़तालीस",49:"उनचास",
 51:"इक्यावन",52:"बावन",53:"तिरेपन",54:"चौवन",55:"पचपन",56:"छप्पन",57:"सत्तावन",58:"अट्ठावन",59:"उनसठ",
 61:"इकसठ",62:"बासठ",63:"तिरसठ",64:"चौंसठ",65:"पैंसठ",66:"छियासठ",67:"सड़सठ",68:"अड़सठ",69:"उनहत्तर",
 71:"इकहत्तर",72:"बहत्तर",73:"तिहत्तर",74:"चौहत्तर",75:"पचहत्तर",76:"छिहत्तर",77:"सतहत्तर",78:"अठहत्तर",79:"उनासी",
 81:"इक्यासी",82:"बयासी",83:"तिरासी",84:"चौरासी",85:"पचासी",86:"छियासी",87:"सत्तासी",88:"अट्ठासी",89:"नवासी",
 91:"इक्यानवे",92:"बानवे",93:"तिरानवे",94:"चौरानवे",95:"पचानवे",96:"छियानवे",97:"सत्तानवे",98:"अट्ठानवे",99:"निन्यानवे"
};
export function hindiNumber(n:number):string{
 if(!Number.isInteger(n)||n<0||n>9999)throw new Error("INVALID_HINDI_NUMBER");
 if(n<20)return u[n];
 if(n<100)return special[n]??(n%10===0?tens[Math.floor(n/10)]:tens[Math.floor(n/10)]+" "+u[n%10]);
 if(n<1000)return u[Math.floor(n/100)]+" सौ"+(n%100?" "+hindiNumber(n%100):"");
 return (n===2000?"दो हज़ार":hindiNumber(Math.floor(n/1000))+" हज़ार")+(n%1000?" "+hindiNumber(n%1000):"");
}
const months=["","जनवरी","फ़रवरी","मार्च","अप्रैल","मई","जून","जुलाई","अगस्त","सितंबर","अक्टूबर","नवंबर","दिसंबर"];
const weekdays=["रविवार","सोमवार","मंगलवार","बुधवार","गुरुवार","शुक्रवार","शनिवार"];
export function hindiDate(date:string):string{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error("INVALID_DATE");
 const d=new Date(date+"T12:00:00+05:30"), day=Number(date.slice(8,10)),month=Number(date.slice(5,7)),year=Number(date.slice(0,4));
 if(!Number.isFinite(d.valueOf())||d.getUTCDate()!==day||d.getUTCMonth()!==month-1||!months[month])throw new Error("INVALID_DATE");
 return weekdays[d.getUTCDay()]+", "+hindiNumber(day)+" "+months[month]+" "+hindiNumber(year);
}
export function hindiTime(time:string):string{
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw new Error("INVALID_TIME");
 const h=Number(time.slice(0,2)),m=Number(time.slice(3,5));
 const period=h<4?"रात":h<12?"सुबह":h<16?"दोपहर":h<20?"शाम":"रात";
 const hour=h%12||12;
 return period+" "+hindiNumber(hour)+(m?" बजकर "+hindiNumber(m)+" मिनट":" बजे");
}
export function hindiIstTimestamp(iso:string):string{
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(iso));
 const part=(k:string)=>parts.find(x=>x.type===k)?.value??"";
 return hindiDate(part("year")+"-"+part("month")+"-"+part("day"))+" "+hindiTime(part("hour")+":"+part("minute"));
}
