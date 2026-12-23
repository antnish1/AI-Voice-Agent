import {normalizePhone} from "./recipient-validation";

/** PSF uses service-completed facts, never Kajal's service-due variables. */
export const PSF_TEMPLATE_HEADERS=[
 "Customer Name","Mobile","Vehicle Model","Reg. Number","Service Date",
 "Service Advisor","Service Type","consent","do_not_call"
] as const;
export const PSF_REQUIRED_HEADERS=["Customer Name","Mobile","Vehicle Model","Reg. Number","Service Date","consent","do_not_call"] as const;
export type CampaignType="SMR"|"PSF";
export function campaignType(value:unknown):CampaignType|null{
 return value==="SMR"||value==="PSF"?value:null;
}
export function psfTemplateCsv():string{
 return PSF_TEMPLATE_HEADERS.join(",")+"\r\n";
}
function escapeCsv(value:string):string{
 return /[",\r\n]/.test(value)?'"'+value.replace(/"/g,'""')+'"':value;
}
export function enrichPsfRecipients(rows:string[][],workshopName:string,blocked:Set<string>){
 const headers=rows[0]?.map(h=>h.trim())??[];
 if(rows.length<2||rows.length>50001||new Set(headers).size!==headers.length||
  PSF_REQUIRED_HEADERS.some(h=>!headers.includes(h))||
  headers.some(h=>!h))throw Error("PSF CSV must contain the required PSF template columns and 1–50,000 rows.");
 const index=(field:string)=>headers.indexOf(field);
 const outputHeaders=[
  "phone_number","customer_name","vehicle_model","vehicle_registration_last4",
  "service_date","service_advisor","work_type","workshop_name","user_name","consent","do_not_call"
 ];
 const seen=new Set<string>();
 const values=rows.slice(1).map(row=>{
  if(row.length!==headers.length)throw Error("PSF CSV row has an incorrect column count.");
  const get=(name:string)=>index(name)<0?"":String(row[index(name)]??"").trim();
  const number=normalizePhone(get("Mobile"));
  const registration=get("Reg. Number").replace(/[^a-z0-9]/gi,"").toUpperCase();
  if(!registration||registration.length<4)throw Error("PSF registration must contain at least four characters.");
  if(!get("Customer Name")||!get("Vehicle Model")||!get("Service Date"))throw Error("Every PSF record needs a customer name, vehicle model and last completed service date.");
  const consent=get("consent").toLowerCase();
  const doNotCall=get("do_not_call").toLowerCase();
  if(!["yes","true","1","opted_in","consented"].includes(consent)&&!["no","false","0",""].includes(consent))
   throw Error("PSF consent must be a valid Yes/No value.");
  if(!["yes","true","1","no","false","0",""].includes(doNotCall))
   throw Error("PSF do_not_call must be a valid Yes/No value.");
  const allow=!!number&&!blocked.has(number)&&!seen.has(number)&&
   ["yes","true","1","opted_in","consented"].includes(consent)&&["no","false","0",""].includes(doNotCall);
  if(number)seen.add(number);
  const output:Record<string,string>={
   phone_number:number??"",customer_name:get("Customer Name"),vehicle_model:get("Vehicle Model"),
   vehicle_registration_last4:registration.slice(-4),service_date:get("Service Date"),
   service_advisor:get("Service Advisor"),work_type:get("Service Type"),
   workshop_name:workshopName,user_name:get("Customer Name"),
   consent:allow?"TRUE":"FALSE",do_not_call:allow?"FALSE":"TRUE"
  };
  return outputHeaders.map(h=>output[h]??"");
 });
 return {
  csv:[outputHeaders,...values].map(row=>row.map(escapeCsv).join(",")).join("\r\n")+"\r\n",
  mapping:Object.fromEntries(outputHeaders.filter(h=>!["phone_number","consent","do_not_call"].includes(h)).map(h=>[h,h]))
 };
}
