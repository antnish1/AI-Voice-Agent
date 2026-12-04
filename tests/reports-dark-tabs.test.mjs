import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("Reports tab dark styling covers hover, focus and active states",()=>{
 const css=readFileSync("src/app/(portal)/reports/reports-illustrated.css","utf8").split("/* Reports tabs:")[1];
 assert.ok(css);
 assert.match(css,/:root\[data-theme="dark"\]/);
 assert.ok(css.includes("button:not(.active):is(:hover,:focus-visible)"));
 assert.ok(css.includes("var(--dark-hover"));
 assert.ok(css.includes('button:is(.active,[aria-current="page"])'));
 assert.ok(css.includes("border-bottom-color:var(--dark-line"));
});
