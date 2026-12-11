import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/window-theme.ts", import.meta.url), "utf8");
const mock = `data:text/javascript;base64,${Buffer.from(`
  export const isTauri = () => globalThis.themeTestNative;
  export const getCurrentWindow = () => globalThis.themeTestWindow;
`).toString("base64")}`;
let sequence = 0;
async function moduleFor(native, setTheme) {
  globalThis.document = { documentElement: { dataset: {} } };
  globalThis.themeTestNative = native;
  globalThis.themeTestWindow = { setTheme };
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  const js = outputText.replaceAll('"@tauri-apps/api/core"', JSON.stringify(mock)).replaceAll('"@tauri-apps/api/window"', JSON.stringify(mock));
  return import(`data:text/javascript;base64,${Buffer.from(js + `\n// test ${++sequence}`).toString("base64")}`);
}

test("browser previews apply the CSS theme without native calls", async () => {
  const calls=[];const api=await moduleFor(false,value=>calls.push(value));
  await api.applyWindowTheme("light-mint");
  assert.equal(document.documentElement.dataset.theme,"light-mint");
  assert.deepEqual(calls,[]);
});

test("native hints coalesce rapid changes and ignore same-tone state traffic", async () => {
  const calls=[];let finish;
  const api=await moduleFor(true,value=>{calls.push(value);return new Promise(resolve=>{finish=resolve})});
  const first=api.applyWindowTheme("dark-ocean");await Promise.resolve();
  const next=api.applyWindowTheme("light-frost");
  const latest=api.applyWindowTheme("dark-violet");
  assert.equal(document.documentElement.dataset.theme,"dark-violet");
  finish();await Promise.all([first,next,latest]);
  assert.deepEqual(calls,["dark"]);
  await api.applyWindowTheme("dark-amber");
  assert.deepEqual(calls,["dark"]);
  const light=api.applyWindowTheme("light-sand");await Promise.resolve();
  assert.deepEqual(calls,["dark","light"]);finish();await light;
  await api.applyWindowTheme("light-flat");assert.deepEqual(calls,["dark","light"]);
});

test("unsupported native hints do not break UI or retry on every update", async () => {
  const calls=[];const api=await moduleFor(true,value=>{calls.push(value);return Promise.reject(new Error("unsupported"))});
  await api.applyWindowTheme("light-frost");
  for(let index=0;index<50;index++)await api.applyWindowTheme("light-mint");
  assert.deepEqual(calls,["light"]);
  await api.applyWindowTheme("dark-flat");await api.applyWindowTheme("light-sand");
  assert.deepEqual(calls,["light","dark","light"]);
  assert.equal(document.documentElement.dataset.theme,"light-sand");
});

test("retro themes map to the native tone used by all windows", async () => {
  const api = await moduleFor(false, () => { throw new Error("no native call"); });
  assert.equal(api.nativeThemeFor("light-vista-aero"), "light");
  assert.equal(api.nativeThemeFor("dark-vista-aero"), "dark");
  assert.equal(api.nativeThemeFor("light-xp-luna"), "light");
});
