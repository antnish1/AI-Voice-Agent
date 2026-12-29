import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const css=readFileSync("src/app/(portal)/campaigns/campaign-progress.css","utf8");
const ui=readFileSync("src/app/(portal)/campaigns/campaign-call-records.tsx","utf8");
test("each campaign badge has a status-specific solid override independent of its tooltip",()=>{
 const colors=new Set();
 for(const status of ["Busy","No Answer","Not Connected","Voicemail","No Decision","Follow Up","Appointment"]){
 const marker='[data-call-status="'+status+'"]';
 const rule=css.slice(css.lastIndexOf(marker)).split("}")[0];
 assert.ok(rule.includes("background-image:none!important"));
 assert.ok(rule.includes("color:#fff!important"));
 const color=rule.match(/background:(#[a-fA-F0-9]+)!important/)[1];
 colors.add(color);
 }
 assert.equal(colors.size,7);
 assert.ok(ui.includes("data-call-status={customerStatus(group)}"));
 assert.equal(ui.includes("Latest:"),false);
});
