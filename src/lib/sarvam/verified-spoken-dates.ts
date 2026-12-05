// Derived from the *verified* ISO date in an approved CRM recipient snapshot.
// These values are not uploaded facts: the source date and verification flag
// are authoritative. Explicit spoken years prevent "2026" becoming "2016".
const hindiMonths=["","जनवरी","फ़रवरी","मार्च","अप्रैल","मई","जून","जुलाई","अगस्त","सितंबर","अक्टूबर","नवंबर","दिसंबर"] as const;
const years:Record<number,string>={
 2015:"दो हज़ार पंद्रह",2016:"दो हज़ार सोलह",2017:"दो हज़ार सत्रह",
 2018:"दो हज़ार अठारह",2019:"दो हज़ार उन्नीस",2020:"दो हज़ार बीस",
 2021:"दो हज़ार इक्कीस",2022:"दो हज़ार बाईस",2023:"दो हज़ार तेईस",
 2024:"दो हज़ार चौबीस",2025:"दो हज़ार पच्चीस",2026:"दो हज़ार छब्बीस",
 2027:"दो हज़ार सत्ताईस",2028:"दो हज़ार अट्ठाईस",2029:"दो हज़ार उनतीस",
 2030:"दो हज़ार तीस",2031:"दो हज़ार इकतीस",2032:"दो हज़ार बत्तीस",
 2033:"दो हज़ार तैंतीस",2034:"दो हज़ार चौंतीस",2035:"दो हज़ार पैंतीस",
 2036:"दो हज़ार छत्तीस",2037:"दो हज़ार सैंतीस",2038:"दो हज़ार अड़तीस",
 2039:"दो हज़ार उनतालीस",2040:"दो हज़ार चालीस"
};
export function verifiedSpokenDate(value:string,verified:boolean):string{
 if(!verified||!/^(20\d{2})-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(value))return "";
 const date=new Date(value+"T00:00:00.000Z");
 if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)return "";
 const year=Number(value.slice(0,4));
 const yearWords=years[year];
 if(!yearWords)return ""; // unsupported years must never be guessed
 const day=Number(value.slice(8)),month=Number(value.slice(5,7));
 return day+" "+hindiMonths[month]+" "+yearWords;
}
export function addVerifiedSpeechDates(vars:Record<string,string>):Record<string,string>{
 const service=vars.service_schedule_verified==="TRUE";
 const due=vars.time_due_verified==="TRUE";
 return {...vars,
  last_service_date_spoken:verifiedSpokenDate(vars.last_service_date??"",service),
  next_service_due_date_spoken:verifiedSpokenDate(vars.next_service_due_date??"",due)
 };
}
