import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const css=readFileSync("src/app/(portal)/customers/customers-reference.css","utf8");
test("Customer heading uses compact desktop and mobile artwork dimensions",()=>{
 assert.match(css,/\.customers-ref-header \.customers-heading-icon\.customers-reference-heading-art\{\s*width:48px!important;height:48px!important;flex:0 0 48px!important/);
 assert.match(css,/\.customers-original-heading-robot\{\s*display:block;width:48px;height:48px;flex:none/);
 assert.match(css,/\.customers-original-heading-robot\{width:40px!important;height:40px!important;flex-basis:40px!important/);
 assert.match(css,/\.customers-ref-header \.customers-header-heading\{gap:10px!important;align-items:center/);
});
test("Original transparent artwork retains its complete uncropped silhouette",()=>{
 assert.ok(css.includes('background-image:url("/assets/robot-icons/welcome-team.png")'));
 assert.match(css,/\.customers-ref-header \.customers-original-heading-robot\{background-color:transparent!important;background-size:contain!important;background-position:center!important;background-repeat:no-repeat!important;overflow:visible!important;mask-image:none!important;-webkit-mask-image:none!important/);
});
