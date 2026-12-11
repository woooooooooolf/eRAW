// Finite native WebKitGTK regression for display white balance; no dev server.
import { closeNativeWindow } from "./webdriver-window.mjs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir, homedir } from "node:os";
import { join, resolve } from "node:path";

if (process.platform !== "linux") throw new Error("Linux WebDriver smoke only");
const binary = resolve(process.env.ERAW_TEST_BINARY ?? join(process.env.CARGO_TARGET_DIR ?? "src-tauri/target", "release/eraw"));
const profile = await mkdtemp(join(tmpdir(), "eraw-white-balance-"));
const output = resolve(process.env.ERAW_WB_TEST_OUTPUT ?? "artifacts/linux-smoke/white-balance");
await mkdir(output, { recursive: true });
const deadline = Date.now() + 180000;
const files = [join(profile, "neutral.raw"), join(profile, "second.raw")];
for (const [index, path] of files.entries()) {
  const bytes = Buffer.alloc(128 * 128 * 2 * 2);
  for (let frame = 0; frame < 2; frame++) {
    const channels = index === 0 ? frame === 0 ? [100, 200, 50] : [120, 180, 80] : [80, 160, 40];
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const channel = y % 2 === 0 && x % 2 === 0 ? 0 : y % 2 === 1 && x % 2 === 1 ? 2 : 1;
      bytes.writeUInt16LE(channels[channel], ((frame * 128 + y) * 128 + x) * 2);
    }
  }
  await writeFile(path, bytes);
}
const port = Number(process.env.ERAW_WB_WEBDRIVER_PORT ?? 4460);
const base = "http://127.0.0.1:" + port;
let session;
let logs = "";
const driver = spawn(process.env.TAURI_DRIVER ?? join(homedir(), ".cargo/bin/tauri-driver"), [
  "--port", String(port), "--native-port", String(port + 1),
], {
  detached: true,
  env: { ...process.env, XDG_DATA_HOME: join(profile, "data"), XDG_CONFIG_HOME: join(profile, "config"),
    XDG_CACHE_HOME: join(profile, "cache"), LANGUAGE: "en_US", LC_ALL: "C.UTF-8" },
  stdio: ["ignore", "pipe", "pipe"],
});
driver.stdout.on("data", data => { logs += data; });
driver.stderr.on("data", data => { logs += data; });
driver.on("error", error => { logs += String(error); });
async function request(method, path, body) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new Error("White-balance WebView deadline exceeded");
  const response = await fetch(base + path, {
    method, headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(Math.min(20000, remaining)),
  });
  const json = await response.json();
  if (!response.ok || json.value?.error) throw new Error(JSON.stringify(json));
  return json.value;
}
const execute = (script, args = []) => request("POST", "/session/" + session + "/execute/sync", { script, args });
async function waitFor(check, name) {
  const until = Math.min(deadline, Date.now() + 20000);
  while (Date.now() < until) {
    if (await check()) return;
    await new Promise(resolve => setTimeout(resolve, 80));
  }
  throw new Error("Timed out: " + name);
}
const gainValues = () => execute('return ["red","blue"].map(channel=>document.querySelector("#presentation-white-balance-"+channel).value)');
const expectGains = async values => assert.deepEqual(await gainValues(), values);
async function edit(id, value) {
  await execute('const input=document.getElementById(arguments[0]);input.value=arguments[1];input.dispatchEvent(new Event("change",{bubbles:true}))', [id, value]);
}
async function rendered() {
  await waitFor(() => execute('return /[1-9][0-9]* tiles.*0 loading/.test(document.querySelector("#render-status").textContent)'), "preview");
}
async function start() {
  const created = await request("POST", "/session", { capabilities: { alwaysMatch: {
    browserName: "wry", "tauri:options": { application: binary, args: [
      ...files, "--width", "128", "--height", "128", "--packing", "unpacked16",
      "--bit-depth", "10", "--cfa", "RGGB", "--mode", "demosaic",
    ] },
  } } });
  session = created.sessionId;
  await waitFor(() => execute('return Boolean(document.querySelector("#auto-white-balance"))'), "white-balance UI");
  await rendered();
  await request("POST", "/session/" + session + "/window/rect", { width: 1400, height: 1000 });
}
async function click(id) { await execute('document.getElementById(arguments[0]).click()', [id]); }
async function canvasClick(button = 0, drag = false) {
  const point = await execute('const r=document.querySelector(".raw-canvas").getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}');
  const actions = [{ type: "pointerMove", duration: 0, origin: "viewport", x: point.x, y: point.y }, { type: "pointerDown", button }];
  if (drag) actions.push({ type: "pointerMove", duration: 100, origin: "viewport", x: point.x + 15, y: point.y + 15 });
  if (drag === "return") actions.push({ type: "pointerMove", duration: 100, origin: "viewport", x: point.x, y: point.y });
  actions.push({ type: "pointerUp", button });
  await request("POST", "/session/" + session + "/actions", { actions: [{
    type: "pointer", id: "wb-pointer", parameters: { pointerType: "mouse" }, actions,
  }] });
}
async function escape() {
  await request("POST", "/session/" + session + "/actions", { actions: [{
    type: "key", id: "wb-key", actions: [{ type: "keyDown", value: "\uE00C" }, { type: "keyUp", value: "\uE00C" }],
  }] });
}
async function setWidth(width) {
  const actual = await execute('const r=document.querySelector("#sidebar-resizer");r.dispatchEvent(new KeyboardEvent("keydown",{key:"Home",bubbles:true}));for(let n=0;n<64;n++){const before=Number(r.getAttribute("aria-valuenow"));if(before===arguments[0])return before;r.dispatchEvent(new KeyboardEvent("keydown",{key:arguments[0]>before?arguments[1]:arguments[2],bubbles:true}));if(Number(r.getAttribute("aria-valuenow"))===before)break}return Number(r.getAttribute("aria-valuenow"))', [width, sidebarGrowKey, sidebarGrowKey === "ArrowRight" ? "ArrowLeft" : "ArrowRight"]);
  assert.equal(actual, width);
}
let sidebarGrowKey = "ArrowRight";
async function language(locale) {
  await execute('document.querySelector("#language-button").click();Array.from(document.querySelectorAll("[data-language-value]")).find(e=>e.dataset.languageValue===arguments[0]).click()', [locale]);
}
async function theme(id) {
  await execute('document.querySelector("#theme-button").click();Array.from(document.querySelectorAll("[data-theme-value]")).find(e=>e.dataset.themeValue===arguments[0]).click()', [id]);
}
async function font(size) {
  await execute('document.querySelector("#settings-button").click();document.querySelector("#setting-font-size").value=arguments[0];document.querySelector("#confirm-settings").click()', [size]);
}
async function screenshot(name) {
  await writeFile(join(output, name), Buffer.from(await request("GET", "/session/" + session + "/screenshot"), "base64"));
}

const numericWheelEvents=[];
async function numericWheel(id,delta,focused=true){
 const point=await request("POST","/session/"+session+"/execute/async",{script:'const done=arguments[arguments.length-1],e=arguments[0].startsWith("[")?document.querySelector(arguments[0]):document.getElementById(arguments[0]);e.scrollIntoView({block:"center"});if(arguments[1])e.focus();else document.getElementById("fit-button").focus({preventScroll:true});window.__numericWheelSeen=false;window.__numericWheelTrusted=false;document.addEventListener("wheel",event=>{window.__numericWheelSeen=true;window.__numericWheelTrusted=event.isTrusted;window.__numericWheelTarget=event.target.id||event.target.tagName},{once:true,capture:true,passive:true});requestAnimationFrame(()=>requestAnimationFrame(()=>{const r=e.getBoundingClientRect();done({x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)})}));',args:[id,focused]});
 await request("POST","/session/"+session+"/actions",{actions:[{type:"pointer",id:"numeric-pointer",parameters:{pointerType:"mouse"},actions:[{type:"pointerMove",duration:0,origin:"viewport",x:point.x,y:point.y}]}]});
 await request("POST","/session/"+session+"/actions",{actions:[{type:"wheel",id:"numeric-wheel",actions:[{type:"scroll",x:point.x,y:point.y,origin:"viewport",deltaX:0,deltaY:delta,duration:0}]}]});
 let injectedFallback=false;
 const receiveUntil=Date.now()+600;while(Date.now()<receiveUntil&&!await execute('return window.__numericWheelSeen'))await new Promise(r=>setTimeout(r,40));
 if(!await execute('return window.__numericWheelSeen')){
  // Some WebKit WebDriver focus/boundary cases do not forward an OS wheel.
  // Exercise the same DOM handler explicitly and record this narrower coverage.
  await execute('const e=arguments[0].startsWith("[")?document.querySelector(arguments[0]):document.getElementById(arguments[0]);e.dispatchEvent(new WheelEvent("wheel",{deltaY:arguments[1],bubbles:true,cancelable:true}))',[id,delta]);
  injectedFallback=true;
 }
 await waitFor(()=>execute('return window.__numericWheelSeen'),"numeric wheel event "+id+" focused="+focused);
 const eventInfo=await execute('return {trusted:window.__numericWheelTrusted,target:window.__numericWheelTarget}');
 numericWheelEvents.push({id,delta,focused,injectedFallback,...eventInfo});
 return execute('const e=arguments[0].startsWith("[")?document.querySelector(arguments[0]):document.getElementById(arguments[0]);return e.value',[id]);
}
async function verifyGroupsAndNumericWheel(){
 const groups=await execute('const ids=["presentation-display-exposure-row","presentation-display-window-row","presentation-display-auto-row","presentation-white-balance"];const processing=document.querySelector("#image-processing-section .section-content");return {owners:ids.map(id=>document.getElementById(id).closest("section").id),order:Array.from(processing.children,e=>e.id||e.className),appearance:Array.from(document.querySelectorAll("#presentation-section input,#presentation-section select"),e=>e.id)}');
 assert.deepEqual(groups.owners,Array(4).fill("image-processing-section"));
 assert.deepEqual(groups.order,["parameter-row preview-offset-row","remosaic-processing-row","demosaic-processing-row","presentation-display-exposure-row","presentation-display-window-row","presentation-display-auto-row","presentation-white-balance"]);
 assert.deepEqual(groups.appearance,["presentation-channel-rendering","presentation-pixel-values","presentation-pixel-grid-color","presentation-demosaic-pixel-values","presentation-missing-pixel-pattern","presentation-missing-pixel-color"]);
 await execute('document.querySelector("#image-processing-section > .section-title").click()');
 assert.deepEqual(await execute('return [document.querySelector("#presentation-display-exposure").getClientRects().length===0,document.querySelector("#presentation-white-balance-red").getClientRects().length===0,document.querySelector("#presentation-channel-rendering").getClientRects().length>0]'),[true,true,true]);
 await execute('document.querySelector("#image-processing-section > .section-title").click();document.querySelector("#presentation-section > .section-title").click()');
 assert.deepEqual(await execute('return [document.querySelector("#presentation-channel-rendering").getClientRects().length===0,document.querySelector("#presentation-display-exposure").getClientRects().length>0]'),[true,true]);
 await execute('document.querySelector("#presentation-section > .section-title").click()');
 assert.equal(await numericWheel("processing-preview-offset",-120),"1");
 assert.equal(await numericWheel("processing-preview-offset",120),"0");
 assert.equal(await numericWheel("presentation-display-exposure",-120),"0.1");
 assert.equal(await numericWheel("presentation-display-exposure",120),"0.0");
 assert.equal(await numericWheel("presentation-white-balance-red",-120),"1.001");
 assert.equal(await numericWheel("presentation-white-balance-red",120),"1.000");
 await edit("presentation-display-exposure","8");
 await execute('window.__boundaryChanges=0;document.getElementById("presentation-display-exposure").addEventListener("change",()=>window.__boundaryChanges++)');
 assert.equal(await numericWheel("presentation-display-exposure",-120),"8.0");
 assert.equal(await execute('return window.__boundaryChanges'),0);
 await edit("presentation-display-exposure","0");
 assert.equal(await numericWheel("presentation-display-exposure",-120,false),"0.0");
 await execute('document.getElementById("processing-preview-offset").readOnly=true');
 assert.equal(await numericWheel("processing-preview-offset",-120),"0");
 await execute('document.getElementById("processing-preview-offset").readOnly=false');
 await edit("processing-preview-offset","-65535");
 assert.equal(await numericWheel("processing-preview-offset",120),"-65535");
 await edit("processing-preview-offset","0");
 await edit("presentation-white-balance-red","0.01");
 assert.equal(await numericWheel("presentation-white-balance-red",120),"0.010");
 await edit("presentation-white-balance-red","1");
 await execute('const e=document.getElementById("processing-preview-offset");e.value="";e.focus()');
 assert.equal(await numericWheel("processing-preview-offset",-120),"");
 await edit("processing-preview-offset","0");
 await edit("descriptor-cfa","QRGGB");
 await waitFor(()=>execute('return !document.querySelector("#remosaic-processing-row").hidden'),"Quad group availability");
 await edit("descriptor-cfa","MONO");
 await waitFor(()=>execute('return document.querySelector("#demosaic-processing-row").hidden&&document.querySelector("#auto-white-balance").disabled'),"MONO group availability");
 assert.equal(await execute('return document.querySelector("#image-processing-section").hidden||document.querySelector("#presentation-display-exposure").disabled'),false);
 await edit("descriptor-cfa","RGGB");
 await waitFor(()=>execute('return !document.querySelector("#demosaic-processing-row").hidden'),"Bayer restore");
 await click("demosaic-mode");await rendered();
 await execute(`document.querySelector('[data-export-target="originalCfa"]').click()`);
 await waitFor(()=>execute('return document.querySelector("#export-dialog").open'),"export numeric wheel");
 assert.equal(await numericWheel("export-row-alignment",-120),"2");
 assert.equal(await numericWheel("export-row-alignment",120),"1");
 assert.equal(await execute('return document.querySelector("#export-dialog").open'),true);
 await click("cancel-export");
 const mainWindow=await request("GET","/session/"+session+"/window");
 await execute(`document.querySelector("[data-statistics-open]").click()`);
 await waitFor(()=>execute('return Boolean(document.querySelector(".statistics-summary"))'),"statistics for detached wheel");
 await execute(`document.querySelector('[data-stat-action="detach"]').click()`);
 let windows;await waitFor(async()=>{windows=await request("GET","/session/"+session+"/window/handles");return windows.length===2;},"detached statistics");
 await request("POST","/session/"+session+"/window",{handle:windows.find(w=>w!==mainWindow)});
 const range='[data-stat-range-chart="row"][data-stat-range-edge="start"]';
 await waitFor(()=>execute('return Boolean(document.querySelector(arguments[0]))',[range]),"detached range");
 const fullRange=await execute('const value=document.querySelector(".statistics-roi-readout strong"),text=value.textContent;value.textContent="X[12345678, 4294967294] Y[23456789, 4294967294]";return text');
 assert.equal(await execute('const readout=document.querySelector(".statistics-roi-readout"),toolbar=document.querySelector(".statistics-toolbar"),actions=document.querySelector(".statistics-toolbar-actions");return readout.getBoundingClientRect().top>=actions.getBoundingClientRect().bottom&&readout.scrollWidth<=readout.clientWidth+1&&toolbar.scrollWidth<=toolbar.clientWidth+1'),true,"detached statistics retains its complete range");
 await execute('document.querySelector(".statistics-roi-readout strong").textContent=arguments[0]',[fullRange]);
 assert.equal(Number(await numericWheel(range,-120)),1);
 assert.equal(Number(await numericWheel(range,120)),0);
 await closeNativeWindow({ label: "statistics", mainWindow, session, request, execute, waitFor });
 await request("POST","/session/"+session+"/window",{handle:mainWindow});
 await waitFor(async()=>(await request("GET","/session/"+session+"/window/handles")).length===1,"detached close");


 assert.ok(numericWheelEvents.some(e=>e.trusted&&e.id==="processing-preview-offset"));
 assert.ok(numericWheelEvents.some(e=>e.trusted&&e.id==="presentation-display-exposure"));
 assert.ok(numericWheelEvents.some(e=>e.trusted&&e.id==="presentation-white-balance-red"));
 await writeFile(join(output,"group-wheel.json"),JSON.stringify({groups,events:numericWheelEvents,step:{offset:1,exposure:.1,whiteBalance:.001},boundaries:true,unfocused:true,readonly:true,empty:true,collapse:true,monoQuad:true,exportDialog:true,detachedStatistics:true},null,2));
}
const cases = [];
try {
  await waitFor(async () => { try { await request("GET", "/status"); return true; } catch { return false; } }, "driver startup");
  await start();
  await verifyGroupsAndNumericWheel();
  await expectGains(["1.000", "1.000"]);
  await click("auto-white-balance");
  await waitFor(async () => JSON.stringify(await gainValues()) === '["2.000","4.000"]', "known neutral auto estimate");
  await edit("presentation-white-balance-red", "1.75");
  await edit("presentation-white-balance-blue", "2.25");
  await click("next-frame");
  await rendered();
  await expectGains(["1.750", "2.250"]);
  await click("reset-display-adjustment");
  await expectGains(["1.750", "2.250"]);
  await click("cfa-mode");
  assert.equal(await execute('return document.querySelector("#auto-white-balance").disabled'), true);
  await expectGains(["1.750", "2.250"]);
  await click("demosaic-mode");
  await edit("descriptor-bitDepth", "16");
  await waitFor(() => execute('return document.querySelector("#presentation-display-white-point").value==="65535"'), "16-bit descriptor commit");
  await expectGains(["1.750", "2.250"]);
  await edit("descriptor-bitDepth", "10");
  await waitFor(() => execute('return document.querySelector("#presentation-display-white-point").value==="1023"'), "10-bit descriptor commit");
  await execute('document.querySelectorAll(".file-list-row")[1].dispatchEvent(new MouseEvent("dblclick",{bubbles:true}))');
  await waitFor(() => execute('return document.querySelector("#file-status").textContent===arguments[0]', [files[1]]), "second file");
  await waitFor(() => execute('return !document.querySelector("#auto-white-balance").disabled&&!document.querySelector("#pick-white-balance").disabled'), "white-balance availability after file opening");
  await rendered();
  await expectGains(["1.750", "2.250"]);
  await click("open-button");
  await waitFor(() => execute('return document.querySelector("#frame-total").textContent==="0"'), "closed file");
  await expectGains(["1.750", "2.250"]);
  await execute('document.querySelectorAll(".file-list-row")[0].dispatchEvent(new MouseEvent("dblclick",{bubbles:true}))');
  await waitFor(() => execute('return document.querySelector("#file-status").textContent===arguments[0]', [files[0]]), "reopened file");
  await waitFor(() => execute('return !document.querySelector("#auto-white-balance").disabled&&!document.querySelector("#pick-white-balance").disabled'), "white-balance availability after file opening");
  await rendered();
  await expectGains(["1.750", "2.250"]);
  await click("first-frame");
  await edit("presentation-display-exposure", "1");
  await edit("presentation-display-black-point", "20");
  await edit("presentation-display-white-point", "900");
  await click("reset-white-balance");
  await expectGains(["1.000", "1.000"]);
  assert.deepEqual(await execute('return ["exposure","black-point","white-point"].map(key=>document.querySelector("#presentation-display-"+key).value)'), ["1.0", "20", "900"]);
  await click("reset-display-adjustment");
  await click("fit-button");
  await click("pick-white-balance");
  await canvasClick();
  await waitFor(async () => JSON.stringify(await gainValues()) === '["2.000","4.000"]', "real pointer neutral pick");
  assert.equal(await execute('return document.querySelector("#pick-white-balance").getAttribute("aria-pressed")'), "false");
  await edit("presentation-white-balance-red", "1.75");
  await edit("presentation-white-balance-blue", "2.25");
  await click("pick-white-balance");
  await canvasClick(0, true);
  await expectGains(["1.750", "2.250"]);
  assert.equal(await execute('return document.querySelector("#pick-white-balance").getAttribute("aria-pressed")'), "true");
  await canvasClick(0, "return");
  await expectGains(["1.750", "2.250"]);
  assert.equal(await execute('return document.querySelector("#pick-white-balance").getAttribute("aria-pressed")'), "true");
  await escape();
  assert.equal(await execute('return document.querySelector("#pick-white-balance").getAttribute("aria-pressed")'), "false");
  await click("pick-white-balance");
  await canvasClick(2);
  assert.equal(await execute('return document.querySelector("#pick-white-balance").getAttribute("aria-pressed")'), "false");
  assert.equal(await execute('return document.querySelector("#canvas-context-menu").hidden'), true);
  await expectGains(["1.750", "2.250"]);
  for (const dialog of ["settings-dialog", "about-dialog", "roi-coordinate-dialog"]) {
    await click("pick-white-balance");
    if (dialog === "settings-dialog") await click("settings-button");
    else if (dialog === "about-dialog") { await click("about-button"); await click("about-menu-item"); }
    else await click("roi-coordinates-button");
    await waitFor(() => execute('return document.getElementById(arguments[0]).open', [dialog]), "foreground " + dialog);
    await escape();
    await waitFor(() => execute('return !document.getElementById(arguments[0]).open', [dialog]), "native dialog Escape " + dialog);
    assert.equal(await execute('return document.querySelector("#pick-white-balance").getAttribute("aria-pressed")'), "true");
    await escape();
    assert.equal(await execute('return document.querySelector("#pick-white-balance").getAttribute("aria-pressed")'), "false");
    await expectGains(["1.750", "2.250"]);
  }
  for (const overlay of ["theme-popover", "diagnostics"]) {
    await click("pick-white-balance");
    await click(overlay === "diagnostics" ? "status-warning" : "theme-button");
    await escape();
    assert.equal(await execute('return document.querySelector("#pick-white-balance").getAttribute("aria-pressed")'), "true");
    assert.equal(await execute('return arguments[0]==="diagnostics"?!document.querySelector(".app-shell").classList.contains("diagnostics-open"):document.getElementById(arguments[0]).hidden', [overlay]), true);
    await escape();
    assert.equal(await execute('return document.querySelector("#pick-white-balance").getAttribute("aria-pressed")'), "false");
  }
  await execute('document.querySelector("#auto-white-balance").click();const e=document.querySelector("#presentation-white-balance-red");e.value="1.875";e.dispatchEvent(new Event("change",{bubbles:true}))');
  await new Promise(resolve => setTimeout(resolve, 120));
  await expectGains(["1.875", "2.250"]);
  const raw = await execute('return window.__TAURI_INTERNALS__.invoke("sample_raw_pixel",{x:0,y:0,frame:0})');
  assert.equal(raw.value, 100);
  await click("roi-coordinates-button");
  await execute('for(const [id,value] of [["roi-x-start","16"],["roi-x-end","63"],["roi-y-start","16"],["roi-y-end","63"]])document.getElementById(id).value=value;document.querySelector("#roi-coordinate-form").requestSubmit()');
  await click("auto-white-balance");
  await waitFor(async () => JSON.stringify(await gainValues()) === '["2.000","4.000"]', "ROI auto estimate");
  await waitFor(() => execute('return document.querySelector("#toast").textContent.includes("current ROI")'), "ROI source feedback");
  assert.equal(await execute('const hint=document.querySelector("#roi-readout");return !hint.hidden&&hint.querySelector("strong").textContent==="X[16, 63] Y[16, 63] · 48 × 48"'),true,"ROI hint remains available in Demosaic");
  const roiAnchor=await execute('const r=document.querySelector("#roi-readout").getBoundingClientRect();return {top:r.top,right:r.right}');
  await execute('window.dispatchEvent(new KeyboardEvent("keydown",{key:"1",ctrlKey:true,bubbles:true}))');
  await execute('window.dispatchEvent(new KeyboardEvent("keydown",{key:"0",ctrlKey:true,bubbles:true}))');
  assert.deepEqual(await execute('const r=document.querySelector("#roi-readout").getBoundingClientRect();return {top:r.top,right:r.right}'),roiAnchor,"ROI hint stays anchored while zoom changes");
  const main = await request("GET", "/session/" + session + "/window");
  await execute('window.dispatchEvent(new KeyboardEvent("keydown",{key:"F1",bubbles:true}))');
  let handles;
  await waitFor(async () => { handles = await request("GET", "/session/" + session + "/window/handles"); return handles.length === 2; }, "help window");
  const help = handles.find(handle => handle !== main);
  for (const locale of ["en", "zh-CN", "zh-TW", "ja", "es", "fr", "de"]) {
    await request("POST", "/session/" + session + "/window", { handle: main });
    await language(locale);
    await request("POST", "/session/" + session + "/window", { handle: help });
    await waitFor(() => execute('return document.documentElement.lang===arguments[0]&&document.querySelectorAll("[data-white-balance-topic]").length===3&&["Vista", "Aero", "Luna"].every(name=>document.querySelector("[data-help-section-content=workflow]").textContent.includes(name))&&document.querySelector("[data-help-preview-offset]")?.textContent.length>100&&document.querySelector("[data-help-number-wheel]")?.textContent.length>100&&document.querySelector("[data-help-parameter-groups]")?.textContent.length>100', [locale]), "localized native help " + locale);
  }
  await closeNativeWindow({ label: "help", mainWindow: main, session, request, execute, waitFor });
  await request("POST", "/session/" + session + "/window", { handle: main });
  const themes = await execute('return Array.from(document.querySelectorAll("[data-theme-value]"),button=>button.dataset.themeValue)');
  assert.equal(themes.length, 12);
  const sizing = await execute('const r=document.querySelector("#sidebar-resizer");r.dispatchEvent(new KeyboardEvent("keydown",{key:"Home",bubbles:true}));const value=Number(r.getAttribute("aria-valuenow")),minimum=Number(r.getAttribute("aria-valuemin")),maximum=Number(r.getAttribute("aria-valuemax"));r.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true}));const delta=Number(r.getAttribute("aria-valuenow"))-value;r.dispatchEvent(new KeyboardEvent("keydown",{key:"Home",bubbles:true}));return {value,minimum,maximum,delta}');
  assert.notEqual(sizing.delta, 0);
  sidebarGrowKey = sizing.delta > 0 ? "ArrowRight" : "ArrowLeft";
  const widths = [...new Set([sizing.minimum, sizing.value, Math.min(sizing.maximum, sizing.value + Math.abs(sizing.delta) * 5)])];
  await edit("processing-preview-offset", "-65535");
  const capturedSchemes = new Set();
  for (const width of widths) {
    await setWidth(width);
    for (const size of ["standard", "large", "extraLarge"]) {
      await font(size);
      for (const locale of ["en", "zh-CN", "zh-TW", "ja", "es", "fr", "de"]) {
        await language(locale);
        for (const id of themes) {
          await theme(id);
          const metrics = await execute('const root=document.querySelector("#presentation-white-balance");root.scrollIntoView({block:"center"});const box=root.getBoundingClientRect();const inputs=Array.from(root.querySelectorAll("input"));const buttons=Array.from(root.querySelectorAll("button"));const ctx=document.createElement("canvas").getContext("2d");const inputFits=inputs.every(input=>{const s=getComputedStyle(input);ctx.font=[s.fontStyle,s.fontWeight,s.fontSize,s.fontFamily].join(" ");return ctx.measureText("16.000").width<=input.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight)+1});const inside=[...inputs,...buttons].every(e=>{const r=e.getBoundingClientRect();return r.left>=box.left-1&&r.right<=box.right+1});const fullButtons=buttons.every(e=>e.scrollWidth<=e.clientWidth+1);const ref=getComputedStyle(document.querySelector("#auto-normalize-display")),actual=getComputedStyle(buttons[1]);const offsetRow=document.querySelector(".preview-offset-row"),offsetInput=offsetRow.querySelector("input"),offsetStyle=getComputedStyle(offsetInput),offsetBox=offsetRow.getBoundingClientRect(),offsetRect=offsetInput.getBoundingClientRect();ctx.font=[offsetStyle.fontStyle,offsetStyle.fontWeight,offsetStyle.fontSize,offsetStyle.fontFamily].join(" ");const offsetFits=ctx.measureText("-65535").width<=offsetInput.clientWidth-parseFloat(offsetStyle.paddingLeft)-parseFloat(offsetStyle.paddingRight)+1;const offsetInside=offsetRect.left>=offsetBox.left-1&&offsetRect.right<=offsetBox.right+1&&offsetRow.querySelectorAll("input").length===1&&offsetRow.querySelectorAll("button").length===0;return {offsetFits,offsetInside,inside,inputFits,fullButtons,overflow:root.scrollWidth>root.clientWidth+1,scheme:getComputedStyle(document.documentElement).colorScheme,themeMatches:actual.backgroundColor===ref.backgroundColor&&actual.color===ref.color&&actual.borderTopColor===ref.borderTopColor,inputFont:getComputedStyle(inputs[0]).fontSize,rootWidth:box.width}');
          const roiHint = await execute('const hint=document.querySelector("#roi-readout"),stage=document.querySelector(".canvas-stage"),r=hint.getBoundingClientRect(),s=stage.getBoundingClientRect(),style=getComputedStyle(hint);return {visible:!hint.hidden,text:hint.querySelector("strong").textContent,inside:r.left>=s.left&&r.right<=s.right&&r.top>=s.top&&r.bottom<=s.bottom,anchored:Math.abs(r.top-s.top-12)<1&&Math.abs(s.right-r.right-20)<1,passThrough:document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.classList.contains("raw-canvas"),complete:hint.scrollWidth<=hint.clientWidth+1,color:style.color,background:style.backgroundColor}');
          assert.ok(roiHint.visible&&roiHint.inside&&roiHint.anchored&&roiHint.passThrough&&roiHint.complete&&roiHint.text==="X[16, 63] Y[16, 63] · 48 × 48",JSON.stringify({locale,id,size,width,roiHint}));
          cases.push({ width, size, locale, theme: id, ...metrics, roiHint });
          assert.ok(metrics.offsetFits && metrics.offsetInside && metrics.inside && metrics.inputFits && metrics.fullButtons && !metrics.overflow && metrics.themeMatches, JSON.stringify(cases.at(-1)));
          if (width === sizing.value && size === "standard" && locale === "zh-CN" && !capturedSchemes.has(metrics.scheme)) {
            capturedSchemes.add(metrics.scheme);
            await screenshot("wb-" + locale + "-" + id + ".png");
          }
        }
      }
    }
  }
  await edit("processing-preview-offset", "0");
  await expectGains(["2.000", "4.000"]);
  await edit("presentation-white-balance-red", "1.875");
  await request("DELETE", "/session/" + session);
  session = undefined;
  await start();
  await expectGains(["1.000", "1.000"]);
  assert.equal(await execute('return document.getElementById("processing-preview-offset").value'),"0");
  assert.equal(await execute('return document.querySelector("#roi-readout").hidden'),true,"restart has no stale ROI hint");
  await writeFile(join(output, "layout-matrix.json"), JSON.stringify(cases, null, 2));
  console.log("Display white balance: known auto/ROI/real point picking, drag/Esc/right cancel, late results, raw DN, independent resets, file/frame/bit-depth persistence and restart passed.");
  console.log("Native seven-language help and " + cases.length + " theme/language/font/sidebar layout cases passed.");
} catch (error) {
  try {
    if (session) {
      await screenshot("failure.png");
      const state = await execute('return {focused:document.activeElement?.id,numericTrusted:window.__numericWheelTrusted,numericTarget:window.__numericWheelTarget,offset:document.getElementById("processing-preview-offset")?.value,language:document.documentElement.lang,theme:document.documentElement.dataset.theme,bitDepth:document.querySelector("#descriptor-bitDepth")?.value,whitePoint:document.querySelector("#presentation-display-white-point")?.value,gains:["red","blue"].map(c=>document.querySelector("#presentation-white-balance-"+c)?.value),disabled:document.querySelector("#auto-white-balance")?.disabled,toast:document.querySelector("#toast")?.textContent,render:document.querySelector("#render-status")?.textContent}');
      await writeFile(join(output, "failure-state.json"), JSON.stringify(state, null, 2));
    }
  } catch {}
  throw error;
} finally {
  if (session) { try { await request("DELETE", "/session/" + session); } catch {} }
  if (driver.pid) { try { process.kill(-driver.pid, "SIGTERM"); } catch {} }
  await writeFile(join(output, "webdriver.log"), logs);
  if (profile.startsWith(join(tmpdir(), "eraw-white-balance-"))) await rm(profile, { recursive: true, force: true });
}
