import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const css=readFileSync("src/app/(portal)/booking-operations.css","utf8");
const ui=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
const block=css.slice(css.lastIndexOf("/* Driver Assignments viewport fit:"));
const queue=ui.slice(ui.indexOf('<section className="bo-redesign-panel" aria-label="Pickup assignment queue">'),ui.indexOf('  {show&&<div className="bo-drawer-backdrop"'));
test("driver workspace expands to available viewport height with compact top spacing and bottom pagination",()=>{
 assert.match(block,/height:max\(520px,calc\(100dvh - 76px\)\)/);
 assert.match(block,/gap:6px!important;padding:0 0 4px!important/);
 assert.match(block,/min-height:52px!important/);
 assert.match(block,/flex:1 1 0;min-height:0;max-height:none/);
 assert.match(block,/margin-top:auto!important;min-height:48px/);
 assert.ok(queue.includes('className="bo-driver-pagination"'));
 assert.match(queue,/<Pagination label="Driver assignment pages"/);
});
test("all nine visible source columns remain present with desktop overflow",()=>{
 const headers=["Customer Details","Reference No.","Dealership","Pickup Date &amp; Time (IST)","Pickup Address","Driver Details","Departure Time","Customer Call Status","Pickup Status"];
 assert.equal((queue.match(/<th>/g)||[]).length,9);
 for(const header of headers)assert.ok(queue.includes("<th>"+header+"</th>"),header);
 assert.match(block,/overflow-x:auto!important;overflow-y:auto!important/);
 assert.match(block,/@media\(min-width:1280px\)[\s\S]*?min-width:1200px!important/);
 assert.match(block,/table\.bo-pickup-expanded thead th\{\s*position:sticky;top:0/);
 assert.match(block,/thead th:first-child\{\s*left:0/);
 assert.match(ui,/className="bo-clickable-driver-row"/);
 assert.match(block,/max-width:100%;min-width:0/);
 assert.match(block,/@media\(max-width:650px\)/);
 assert.match(block,/width:140px!important;min-width:140px!important/);
 assert.match(block,/width:112px!important;min-width:112px!important/);
});
test("queue functionality and full-row keyboard actions remain intact",()=>{
 for(const s of ["DriverStatusAction","Assign Driver","bo-clickable-driver-row","bo-pickup-expanded","bo-redesign-person"])assert.ok(ui.includes(s),s);
 assert.match(queue,/onKeyDown=\{e=>/);
 assert.match(queue,/router\.push\("\/appointments"\)/);
 assert.match(queue,/className="bo-clickable-driver-row"/);
});

test("one integrated card row holds title, icon, search, status and both buttons",()=>{
 const start=queue.indexOf('className="bo-redesign-toolbar bo-driver-unified-toolbar"');
 const end=queue.indexOf('</header>',start);
 const header=queue.slice(start,end);
 assert.ok(start>=0&&end>start);
 for(const value of ['<h1>Driver Assignments</h1>','/assets/robot-icons/contacts.png','className="bo-redesign-search"','aria-label="Pickup status"','Booking Reminders','＋ Assign Driver'])assert.ok(header.includes(value),value);
 assert.ok(!ui.includes('className="bo-redesign-hero"'));
 assert.ok(!ui.includes("filterDate"));
 assert.ok(!header.includes('type="date"'));
 const unified=css.slice(css.lastIndexOf("/* Unified Driver Assignments row:"));
 assert.match(unified,/flex-wrap:nowrap!important/);
 assert.match(unified,/overflow-x:auto;overflow-y:hidden/);
 assert.match(unified,/font-size:21px!important/);
 assert.match(unified,/width:36px!important;height:36px!important/);
});
