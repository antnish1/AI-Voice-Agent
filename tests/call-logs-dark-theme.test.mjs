import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("Call Logs chart overrides are dark-theme scoped",()=>{
 const css=readFileSync("src/app/(portal)/call-logs/call-logs-redesign.css","utf8").split("/* Dark-mode chart surfaces")[1];
 assert.ok(css);
 assert.match(css,/:root\[data-theme="dark"\] .crm-app .calllogs-reference .calllogs-chart-card\{/);
 assert.match(css,/background:var\(--dark-surface/);
 for(const selector of [".calllogs-panel-title h2",".calllogs-reference-bar>span",".calllogs-count-axis",".calllogs-rate-axis",".calllogs-donut:before",".calllogs-average-duration",".calllogs-distribution-legend"])assert.ok(css.includes(selector),selector);
});
