import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const page=readFileSync("src/app/(portal)/campaigns/page.tsx","utf8");
const list=readFileSync("src/app/(portal)/campaigns/campaign-list.tsx","utf8");

test("Campaign KPI filters do not make page data dependent on the query string",()=>{
 assert.match(page,/<PortalData<Data> module="campaigns" title="Campaigns"\s*>/);
 assert.doesNotMatch(page,/<PortalData<Data>[^>]*\squery(?:\s|=|>)/);
 assert.match(list,/window\.history\.pushState\(null,"",target\)/);
 assert.match(list,/window\.history\.replaceState\(null,"",target\)/);
 assert.match(list,/const \[filters,setFilters\]=useState<Filters>\(initial\)/);
 assert.match(list,/setFilters\(Object\.fromEntries/);
 assert.match(list,/<EmptyState kind="campaigns"/);
});
