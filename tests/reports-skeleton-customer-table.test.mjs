import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
test("Reports uses its dedicated skeleton during initial loading and retains refresh/error handling",()=>{
 const page=read("src/app/(portal)/reports/page.tsx"),skeleton=read("src/components/portal-skeleton.tsx");
 const shared=read("src/components/portal-data.tsx");
 assert.ok(page.includes('module="reports" title="Reports"'));
 assert.ok(shared.includes('<PortalSkeleton module={module} title={title}/>'));
 assert.ok(shared.includes('data&&<>{loading&&<span'));
 assert.ok(shared.includes('window.setTimeout(abort,45000)'));
 assert.ok(shared.includes('onClick={reload}'));
 assert.ok(page.includes('onRefresh={refresh}'));
 assert.doesNotMatch(page,/Loading customer reports|Loading report data/);
 assert.ok(skeleton.includes('kind==="reports"?<ReportsSkeleton/>'));
 assert.ok(!skeleton.slice(skeleton.indexOf('function ReportsSkeleton(){'),skeleton.indexOf('export function PortalTableSkeleton')).includes('ps-report-current-kpis'));
 assert.ok(skeleton.includes('ps-report-current-toolbar'));
 assert.ok(skeleton.includes('<Rows count={10}/>'));
 assert.doesNotMatch(skeleton.slice(skeleton.indexOf('function ReportsSkeleton(){'),skeleton.indexOf('export function PortalTableSkeleton')),/ps-reports-charts|ps-report-donut/);
});
test("Customers list removes duplicate outcome column but keeps export and stable avatar grid",()=>{
 const ui=read("src/app/(portal)/customers/customers-directory.tsx"),css=read("src/app/(portal)/customers/customers-reference.css");
 assert.doesNotMatch(ui,/<th>Last Call Outcome<\/th>|<td>\{outcomeLabel\(c.lastOutcome\)\}<\/td>/);
 assert.ok(ui.includes('colSpan={9} className="customers-ref-empty"'));
 assert.ok(ui.includes('Do Not Call,Last Call Outcome,Call Attempts'));
 assert.ok(ui.includes('customers-identity-heading'));
 assert.ok(css.includes('grid-template-columns:32px minmax(0,1fr)'));
 assert.ok(css.includes('th.customers-identity-heading > span'));
});
