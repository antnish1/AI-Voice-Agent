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

test("shared route loading skeleton uses dark surfaces and shimmer",()=>{
 const css=readFileSync("src/app/motion.css","utf8").split("/* Shared route loading placeholders")[1];
 assert.ok(css);
 assert.match(css,/:root\[data-theme="dark"\] .frontier-page-skeleton/);
 assert.match(css,/background:var\(--dark-surface/);
 assert.match(css,/linear-gradient\(105deg,var\(--dark-raised/);
 for(const selector of [".frontier-skeleton-breadcrumb",".frontier-skeleton-heading",".frontier-skeleton-card i",".frontier-skeleton-card b",".frontier-skeleton-card span",".frontier-skeleton-panels>div"])assert.ok(css.includes(selector),selector);
});

test("shared navigation and interactive KPI cards use theme-aware surfaces",()=>{
 const css=readFileSync("src/app/summary-card-borders.css","utf8");
 assert.ok(css.includes("background:var(--unified-kpi-surface,#fff)!important"));
 assert.ok(css.includes("--unified-kpi-surface:var(--dark-surface"));
 const dashboard=readFileSync("src/app/(portal)/dashboard/dashboard-crisp.css","utf8").split("/* Dashboard navigation KPIs")[1];
 assert.ok(dashboard.includes("--unified-kpi-surface:var(--dashboard-card-canvas"));
 assert.ok(dashboard.includes(".ref-kpi-label,.ref-kpi-value"));
});
