import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";
import { loadTsModule } from "./ts-module-loader.mjs";
const offset = await loadTsModule("preview-offset");
const appSource = await readFile(new URL("../src/app.ts", import.meta.url), "utf8");

test("global offset accepts signed DN, truncates fractions and preserves invalid input's previous value", () => {
  for (const invalid of ["", " ", "invalid", NaN, Infinity, null, undefined, false]) {
    assert.equal(offset.normalizePreviewOffset(invalid, -64), -64);
  }
  for (const [input, expected] of [[0,0],["-64",-64],["32",32],[1.99,1],[-1.99,-1],[1e10,65535],[-1e10,-65535],[-0.9,0]]) {
    assert.equal(offset.normalizePreviewOffset(input),expected);
  }
});

const ast=ts.createSourceFile("app.ts",appSource,ts.ScriptTarget.ES2022,true);
const appClass=ast.statements.find(n=>ts.isClassDeclaration(n)&&n.name?.text==="ErawApp");
const method=appClass.members.find(n=>n.name?.getText(ast)==="setPreviewOffset").getText(ast);
const compiled=ts.transpileModule("class OffsetHarness {"+method+"}",{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext},
}).outputText;
const Klass=new Function("normalizePreviewOffset",compiled+";return OffsetHarness")(offset.normalizePreviewOffset);

test("committing an offset invalidates preview work without mutating statistics, export settings or display values", () => {
  const input={value:""},app=new Klass();let cancellations=0,redraws=0;
  Object.assign(app,{previewOffset:0,processing:{demosaicAlgorithm:"bilinear",remosaic:{sameColorReconstruction:true}},
    whiteBalance:{red:2,blue:4},displayExposure:1.5,displayWindow:{blackPoint:10,whitePoint:900},
    statistics:{result:{sourceMean:123}},get:()=>input,cancelDisplayRangeCalculation:()=>cancellations++,updateDisplay:()=>redraws++});
  const retained=JSON.stringify([app.processing,app.whiteBalance,app.displayExposure,app.displayWindow,app.statistics.result]);
  for(const value of ["-64.9","garbage","100000","0"]){app.setPreviewOffset(value);}
  assert.equal(app.previewOffset,0);assert.equal(input.value,"0");
  assert.equal(cancellations,3);assert.equal(redraws,3);
  assert.equal(JSON.stringify([app.processing,app.whiteBalance,app.displayExposure,app.displayWindow,app.statistics.result]),retained);
});

test("the global offset has one localized DN input and no independent reset button", () => {
  assert.match(appSource,/id="processing-preview-offset" type="number"/);
  assert.match(appSource,/data-i18n="processing.previewOffset"/);
  assert.match(appSource,/data-i18n-help="processing.previewOffsetHint"/);
  assert.doesNotMatch(appSource,/<button[^>]*(?:reset-preview-offset|preview-offset-reset)/);
  assert.match(appSource,/private previewOffset = 0/);
  assert.doesNotMatch(method,/localStorage|persistSettings|syncStatisticsState|requestStatistics|exportDialog/);
});

test("invalid backend offsets use the localized offset message", async () => {
  const backend=await loadTsModule("backend-error", {"./i18n":"export function t(key){return key;}"});
  const result=backend.localizeBackendError({code:"preview_offset_invalid",arguments:{}});
  assert.equal(result.message,"backend.previewOffsetInvalid");
});
