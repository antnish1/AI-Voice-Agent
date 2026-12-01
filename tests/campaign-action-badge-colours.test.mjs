import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("campaign row actions match complete and pending badge colours",()=>{const css=readFileSync("src/app/(portal)/campaigns/campaigns-reference.css","utf8");assert.match(css,/data-action-tone="details"\]\{\s*background:#ddf5e8!important[^}]*color:#146d40!important/);assert.match(css,/data-action-tone="default"\]\{\s*background:#fff1d5!important[^}]*color:#865406!important/);});
