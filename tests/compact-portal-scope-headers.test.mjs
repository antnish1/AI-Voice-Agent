import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const appointment=readFileSync("src/app/(portal)/appointments/booking-console.tsx","utf8");
const driver=readFileSync("src/app/(portal)/booking-operations.tsx","utf8");
const css=readFileSync("src/app/(portal)/appointments/appointment-ledger.css","utf8");

test("booking page heading leads directly into appointment workspace without KPI or scope banners",()=>{
 assert.doesNotMatch(appointment,/ab-global-scope|IT Super User · All dealerships/);
 assert.doesNotMatch(driver,/bo-global-scope|IT Super User · All dealerships/);
 assert.match(appointment,/<\/div>\s*\{notice&&<div className="ab-notice"[^\n]*<\/div>\}\s*<div className="ab-panel ab-illustrated-panel">/);
 assert.doesNotMatch(appointment,/className="ab-stats"|ab-summary-button|summaryFilter/);
 assert.match(driver,/<section className="bo-redesign-panel" aria-label="Pickup assignment queue">\s*<header className="bo-redesign-toolbar bo-driver-unified-toolbar">/);
 assert.doesNotMatch(driver,/className="bo-redesign-stats"/);
 assert.match(css,/padding:2px 0 5px!important;\s*min-height:0;\s*margin:0 0 4px;/);
});
test("global dealership visibility and active-dealership action restrictions remain",()=>{
 assert.match(appointment,/isGlobalView&&<th className="ab-dealership-heading">Dealership<\/th>/);
 assert.match(appointment,/details\.dealership_id===dealershipId/);
 assert.match(driver,/<th>Dealership<\/th>/);
 assert.match(driver,/<td className="bo-pickup-dealership">\{dealershipNames\[r\.dealershipId\]/);
 assert.match(driver,/canEditDealer=r\.dealershipId===dealer/);
 assert.match(driver,/selectableBookings=bookings\.filter\(b=>b\.dealership_id===dealer\)/);
});
