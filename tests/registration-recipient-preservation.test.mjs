import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import vm from "node:vm";
const modules=new Map();
function load(name){
 if(modules.has(name))return modules.get(name).exports;
 const module={exports:{}};modules.set(name,module);
 const code=ts.transpileModule(readFileSync(new URL("../src/lib/sarvam/"+name+".ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{module,exports:module.exports,require:n=>load(n.replace(/^\.\//,""))});
 return module.exports;
}
const {RECIPIENT_TEMPLATE_HEADERS,LEGACY_RECIPIENT_HEADERS}=load("recipient-template");
const {enrichServiceRecipients}=load("service-recipients");
const {parseCSV,prepareRecipients}=load("recipient-validation");
function verify(headers){
 const rows=[headers,headers.map(h=>["user_phone_number","phone_number"].includes(h)?"9999999999":/reg|vehicle number|rc no/i.test(h)?"TEST1234":h==="customer_name"?"Test Customer":"")];
 const result=enrichServiceRecipients(rows,"Frontier MG Noida",new Set());
 const parsed=parseCSV(result.csv),i=parsed[0].indexOf("vehicle_registration_number");
 assert.equal(i,parsed[0].indexOf("vehicle_model")+1);
 assert.equal(parsed[1][i],"TEST1234");
 const prepared=prepareRecipients(result.csv,{phoneColumn:"phone_number",consentColumn:"consent",dncColumn:"do_not_call",variableMapping:result.mapping});
 assert.equal(prepared.users[0].app_variables.vehicle_registration_number,"TEST1234");
}
test("canonical registration and aliases survive full and legacy service templates",()=>{
 for(const alias of ["vehicle_registration_number","Registration Number","Reg. No.","Vehicle Number","RC No."]){
  verify(RECIPIENT_TEMPLATE_HEADERS.map(h=>h==="vehicle_registration_number"?alias:h));
  verify([...LEGACY_RECIPIENT_HEADERS,alias]);
 }
});
test("legacy upload without registration remains accepted with blank value",()=>{
 const result=enrichServiceRecipients([LEGACY_RECIPIENT_HEADERS,LEGACY_RECIPIENT_HEADERS.map(h=>h==="phone_number"?"9999999999":"")],"Frontier MG Noida",new Set());
 const parsed=parseCSV(result.csv);assert.equal(parsed[1][parsed[0].indexOf("vehicle_registration_number")],"");
});
test("duplicate aliases cannot silently overwrite registration",()=>{
 const headers=[...LEGACY_RECIPIENT_HEADERS,"Reg No","registration_number"];
 assert.throws(()=>enrichServiceRecipients([headers,headers.map(()=> "")],"Frontier MG Noida",new Set()),/Recipient CSV/);
});
