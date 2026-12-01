import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../src/app/(portal)/"+p,import.meta.url),"utf8");
test("settings heading is static and edit opens the shared modal",()=>{const s=read("settings/voice-defaults-summary.tsx");assert.match(s,/<h2 className="settings-voice-defaults-heading">/);assert.doesNotMatch(s,/<Link/);assert.match(s,/onClick=\{\(\)=>setEditorOpen\(true\)\}/);assert.match(s,/<ProfileEditor profile=\{profile\} onDismiss=/);assert.match(s,/compactTrigger/);});
test("shared editor keeps server save and modal dismissal separate from standalone navigation",()=>{const s=read("settings/voice-profiles/profile-editor.tsx");assert.match(s,/await saveVoiceProfile\(form\)/);assert.match(s,/d\.showModal\(\)/);assert.match(s,/if\(!busy\)onDismiss\(\)/);assert.match(s,/router\.refresh\(\);onSaved\(\)/);assert.match(read("settings/voice-profiles/actions.ts"),/revalidatePath\("\/settings"\)/);});
test("test call keeps legacy label unless compact trigger is requested",()=>{const s=read("agents/agent-test-call.tsx");assert.match(s,/compactTrigger=false/);assert.match(s,/Test Call<\/>:"Verify AI Agent \/ Test Call"/);assert.match(s,/I authorize one real, potentially chargeable test call/);});
