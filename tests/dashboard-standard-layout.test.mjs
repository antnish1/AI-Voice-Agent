import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("dashboard always displays its standard layout without customization controls",()=>{
 const source=readFileSync("src/app/(portal)/dashboard/page.tsx","utf8");
 assert.doesNotMatch(source,/DashboardWidgetPreferences|Customize dashboard/);
 assert.match(source,/className="ref-dashboard dashboard-reference"/);
});
