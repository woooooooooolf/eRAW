// Finite smoke test against the built Linux WebKitGTK application, no dev server.
import { closeNativeWindow } from "./webdriver-window.mjs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir, homedir } from "node:os";
import { join, resolve } from "node:path";

if (process.platform !== "linux") throw new Error("Linux WebDriver smoke only");
const binary = resolve(process.env.ERAW_TEST_BINARY ?? join(process.env.CARGO_TARGET_DIR ?? "src-tauri/target", "release/eraw"));
const profile = await mkdtemp(join(tmpdir(), "eraw-webdriver-"));
const output = resolve(process.env.ERAW_TEST_OUTPUT ?? "artifacts/linux-smoke");
await mkdir(output, { recursive: true });
// A literal backslash in a Linux filename must not collide with a subdirectory.
const raw = join(profile, "图像 smoke\\第二个无后缀");
await mkdir(join(profile, "图像 smoke"));
await writeFile(raw, Uint8Array.from({ length: 64 * 32 * 2 }, (_, i) => i % 256));
const secondRaw = join(profile, "图像 smoke", "第二个无后缀");
await writeFile(secondRaw, Uint8Array.from({ length: 64 * 32 * 2 }, (_, i) => 255 - i % 256));
const port = Number(process.env.ERAW_WEBDRIVER_PORT ?? 4444);
const base = `http://127.0.0.1:${port}`;
let session;
let logs = "";
const driver = spawn(process.env.TAURI_DRIVER ?? join(homedir(), ".cargo/bin/tauri-driver"), ["--port", String(port)], {
  detached: true,
  env: { ...process.env, XDG_DATA_HOME: join(profile, "data"), XDG_CONFIG_HOME: join(profile, "config"), XDG_CACHE_HOME: join(profile, "cache"), LANGUAGE: "en_US", LC_ALL: "C.UTF-8" },
  stdio: ["ignore", "pipe", "pipe"],
});
driver.stdout.on("data", data => { logs += data; });
driver.stderr.on("data", data => { logs += data; });
driver.on("error", error => { logs += String(error); });
async function request(method, path, body) {
  const response = await fetch(base + path, {
    method, headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000),
  });
  const json = await response.json();
  if (!response.ok || json.value?.error) throw new Error(JSON.stringify(json));
  return json.value;
}
const execute = (script, args = []) => request("POST", `/session/${session}/execute/sync`, { script, args });
async function waitFor(predicate, label) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out: ${label}`);
}
async function dragFileListTo(location) {
  const origin = await request("POST", `/session/${session}/element`, { using: "css selector", value: ".file-list-drag-handle" });
  const point = await execute('return arguments[0] === "parameters" ? {x:60,y:140} : arguments[0] === "opposite" ? {x:innerWidth-60,y:140} : {x:innerWidth/2,y:innerHeight-80}', [location]);
  await request("POST", `/session/${session}/actions`, { actions: [{ type: "pointer", id: "file-list-drag", parameters: {pointerType:"mouse"}, actions: [
    {type:"pointerMove",duration:0,origin,x:0,y:0}, {type:"pointerDown",button:0},
    {type:"pointerMove",duration:200,origin:"viewport",x:Math.round(point.x),y:Math.round(point.y)}, {type:"pointerUp",button:0},
  ]}] });
  await waitFor(() => execute('const panel=document.querySelector("#file-list-panel"); return arguments[0] === "bottom" ? Boolean(panel.closest("#file-list-bottom")) : panel.closest("#file-list-side")?.dataset.dock === arguments[0]', [location]), `pointer docking ${location}`);
}

try {
  await waitFor(async () => {
    try { await request("GET", "/status"); return true; } catch { return false; }
  }, "driver startup");
  const created = await request("POST", "/session", { capabilities: { alwaysMatch: {
    browserName: "wry", "tauri:options": { application: binary, args: [raw, secondRaw, "--width", "64", "--height", "32", "--packing", "unpacked8", "--cfa", "MONO"] },
  } } });
  session = created.sessionId;
  await waitFor(() => execute('return /[1-9][0-9]* tiles.*0 loading/.test(document.querySelector("#render-status")?.textContent ?? "")'), "first RAW frame rendering");
  assert.equal(await execute('return document.querySelector("#frame-total").textContent'), "2");
  assert.equal(await execute('return document.documentElement.lang'), "en");
  assert.equal(await execute('return document.querySelector("#roi-readout").hidden'),true,"no ROI hint before a selection");
  await waitFor(() => execute('return document.querySelectorAll(".file-list-row").length === 2'), "CLI file list initialization");
  assert.equal(await execute('return document.querySelector("#file-status").textContent'), raw);
  assert.equal(await execute('return document.querySelector("#file-list-panel").hidden'), false);
  assert.deepEqual(await execute('return Array.from(document.querySelectorAll(".file-list-name"), el => el.textContent)'),
    ["图像 smoke\\第二个无后缀", "第二个无后缀"]);
  const currentFiles = () => execute('return Array.from(document.querySelectorAll(".file-list-row[aria-current=true]"), row => row.title)');
  assert.deepEqual(await currentFiles(), [raw]);
  assert.equal(await execute('const row = document.querySelector(".file-list-row"); row.click(); return row.isConnected && document.querySelector(".file-list-row") === row'), true);
  await execute('const rows = document.querySelectorAll(".file-list-row"); rows[1].dispatchEvent(new MouseEvent("click", {bubbles:true, shiftKey:true}));');
  assert.equal(await execute('return document.querySelectorAll(".file-list-row[aria-selected=true]").length'), 2);
  await execute('window.dispatchEvent(new KeyboardEvent("keydown", {key:"1",ctrlKey:true,bubbles:true}))');
  await execute('for(const [id,value] of [["presentation-display-exposure","1.5"],["presentation-display-black-point","17"],["presentation-display-white-point","222"]]) { const field=document.getElementById(id);field.value=value;field.dispatchEvent(new Event("change",{bubbles:true})); } document.querySelector("#next-frame").click(); window.dispatchEvent(new KeyboardEvent("keydown",{key:"R",shiftKey:true,bubbles:true}));');
  assert.equal(await execute('return document.querySelector("#roi-coordinate-dialog").open'), true);
  await execute('for(const [id,value] of [["roi-x-start","0"],["roi-x-end","9"],["roi-y-start","0"],["roi-y-end","7"]]) document.getElementById(id).value=value; document.querySelector("#roi-coordinate-form").requestSubmit();');
  await waitFor(() => execute('return !document.querySelector("#roi-coordinate-dialog").open && document.querySelector(".image-selection-overlay").classList.contains("visible")'), "ROI setup");
  assert.equal(await execute('const hint=document.querySelector("#roi-readout");return !hint.hidden&&hint.querySelector("strong").textContent==="X[0, 9] Y[0, 7] · 10 × 8"'),true,"selected inclusive range and dimensions");
  const zoomBefore = await execute('return document.querySelector("#zoom-status").textContent');
  await execute('document.querySelectorAll(".file-list-row")[1].dispatchEvent(new MouseEvent("dblclick", {bubbles:true}));');
  await waitFor(() => execute('return document.querySelector("#file-status").textContent === arguments[0] && /[1-9][0-9]* tiles.*0 loading/.test(document.querySelector("#render-status").textContent)', [secondRaw]), "double-click second input");
  assert.deepEqual(await currentFiles(), [secondRaw]);
  assert.equal(await execute('return document.querySelector("#zoom-status").textContent'), zoomBefore);
  assert.equal(await execute('const hint=document.querySelector("#roi-readout");return !hint.hidden&&hint.textContent.includes("10 × 8")'),true,"compatible file/frame retains ROI hint");
  assert.equal(await execute('return document.querySelector("#presentation-display-exposure").value'), "1.5");
  assert.equal(await execute('return document.querySelector("#presentation-display-black-point").value'), "17");
  assert.equal(await execute('return document.querySelector("#presentation-display-white-point").value'), "222");
  await waitFor(() => execute('return document.querySelector(".image-selection-overlay").classList.contains("visible")'), "restored ROI after first preview");
  assert.equal(await execute('return document.querySelector("#frame-input").value'), "1");

  for (const dock of ["parameters", "bottom", "opposite"]) {
    await execute('document.querySelector("#settings-button").click(); document.querySelector("#setting-file-list-dock").value=arguments[0]; document.querySelector("#confirm-settings").click();', [dock]);
    const host = await execute('return document.querySelector("#file-list-panel").parentElement.className');
    assert.ok(dock === "bottom" ? host.includes("file-list-bottom") : host.includes("file-list-side"));
    assert.equal(await execute('return document.querySelectorAll("#file-list-panel").length'), 1);
  }
  for (const dock of ["parameters", "bottom", "opposite"]) await dragFileListTo(dock);
  await execute('document.querySelector(".file-list-heading button").click()');
  assert.equal(await execute('return document.querySelectorAll(".file-list-row").length'), 0);
  assert.equal(await execute('return document.querySelector("#file-status").textContent'), secondRaw);
  // Exercise the native Tauri event route with controlled paths/physical coordinates.
  // This is not a real OS file-manager drag acceptance test.
  await execute('const rect=document.querySelector("#file-list-panel").getBoundingClientRect(); return window.__TAURI_INTERNALS__.invoke("plugin:event|emit", {event:"tauri://drag-drop",payload:{paths:arguments[0],position:{x:Math.round((rect.left+20)*devicePixelRatio),y:Math.round((rect.top+50)*devicePixelRatio)}}});', [[raw, secondRaw, raw, secondRaw]]);
  await waitFor(() => execute('return document.querySelectorAll(".file-list-row").length === 2'), "native file-drop append route");
  assert.deepEqual(await currentFiles(), [secondRaw]);
  assert.equal(await execute('return document.querySelector("#file-status").textContent'), secondRaw);
  await execute('const rows=document.querySelectorAll(".file-list-row"); rows[0].click(); rows[1].dispatchEvent(new MouseEvent("click",{bubbles:true,ctrlKey:true})); rows[1].dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,clientX:500,clientY:180})); document.querySelector(".file-list-menu button").click();');
  assert.equal(await execute('return document.querySelectorAll(".file-list-row").length'), 0);
  assert.equal(await execute('return document.querySelector("#file-status").textContent'), secondRaw);
  await execute('const rect=document.querySelector("#file-list-panel").getBoundingClientRect(); return window.__TAURI_INTERNALS__.invoke("plugin:event|emit", {event:"tauri://drag-drop",payload:{paths:arguments[0],position:{x:Math.round((rect.left+20)*devicePixelRatio),y:Math.round((rect.top+50)*devicePixelRatio)}}});', [[raw, secondRaw]]);
  await waitFor(() => execute('return document.querySelectorAll(".file-list-row").length === 2'), "restore list for viewport smoke");
  await execute('document.querySelector(".file-list-row").dispatchEvent(new MouseEvent("dblclick",{bubbles:true}));');
  await waitFor(() => execute('return document.querySelector("#file-status").textContent === arguments[0] && /[1-9][0-9]* tiles.*0 loading/.test(document.querySelector("#render-status").textContent)', [raw]), "return to first list input");
  assert.equal(await execute('return document.querySelector("#frame-input").value'), "2");
  await execute('document.querySelector("#first-frame").click()');
  console.log("File list: ordered CLI startup, click/double-click, Ctrl/Shift, settings and real pointer docking, shared EV/window/ROI/zoom/frame, clear/remove independence and controlled append route passed");
  const mainWindow = await request("GET", `/session/${session}/window`);
  await request("POST", `/session/${session}/window/rect`, { width: 960, height: 640 });
  for (const language of ["en", "de"]) {
    await execute('document.querySelector("#language-button").click(); document.querySelector(`[data-language-value="${arguments[0]}"]`).click();', [language]);
    assert.equal(await execute("return document.documentElement.lang"), language);
    const png = await request("GET", `/session/${session}/screenshot`);
    await writeFile(join(output, `linux-${language}-960.png`), Buffer.from(png, "base64"));
  }
  await execute('document.querySelector("#settings-button").click()');
  assert.equal(await execute('return document.querySelector("#settings-dialog").open'), true);
  await execute('document.querySelector("#settings-dialog .secondary-button[value=cancel]").click()');
  await waitFor(() => execute('return !document.querySelector("#settings-dialog").open'), "settings cancel");
  await execute('document.querySelector("#about-button").click(); document.querySelector("#about-menu-item").click()');
  assert.equal(await execute('return document.querySelector("#about-dialog").open && document.querySelector("#update-check-result").hidden'), true);
  await execute('document.querySelector("#about-license").click()');
  await waitFor(() => execute('return document.querySelector("#license-dialog").open && document.querySelector("#license-text").textContent.length > 1000'), "offline license dialog");
  await execute('document.querySelector("#back-from-license").click(); document.querySelector("#about-done").click()');
  await waitFor(() => execute('return !document.querySelector("#about-dialog").open'), "about close");
  await execute('document.querySelector("#next-frame").click()');
  await waitFor(() => execute('return document.querySelector("#frame-input").value === "2" && /[1-9][0-9]* tiles.*0 loading/.test(document.querySelector("#render-status").textContent)'), "second RAW frame");
  const clampedFrame = await execute(`
    const field = document.getElementById("frame-input");
    field.value = "99";
    field.dispatchEvent(new Event("change", { bubbles: true }));
    return field.value;
  `);
  assert.equal(clampedFrame, "2", "the displayed number follows the clamped current frame");
  await execute('window.dispatchEvent(new KeyboardEvent("keydown", {key:"F1", bubbles:true}))');
  let handles;
  await waitFor(async () => { handles = await request("GET", `/session/${session}/window/handles`); return handles.length >= 2; }, "help window");
  await request("POST", `/session/${session}/window`, { handle: handles.find(handle => handle !== mainWindow) });
  await waitFor(() => execute('return document.querySelectorAll("[data-help-section-content]").length === 20 && document.documentElement.lang === "de"'), "native help WebView");
  assert.equal(await execute("return document.documentElement.lang"), "de");
  await closeNativeWindow({ label: "help", mainWindow, session, request, execute, waitFor });
  await request("POST", `/session/${session}/window`, { handle: mainWindow });
  await execute('document.querySelector("#roi-coordinates-button").click()');
  assert.equal(await execute('return document.querySelector("#roi-readout").hidden'),true,"clearing the selection hides its hint");
  await execute('document.querySelector("#open-button").click()');
  await waitFor(() => execute('return document.querySelector("#frame-total").textContent === "0"'), "close document");
  assert.equal(await execute('return document.querySelector("#roi-readout").hidden'),true,"closing the document hides the hint");
  await execute('document.querySelector(".file-list-row").dispatchEvent(new MouseEvent("dblclick",{bubbles:true}));');
  await waitFor(() => execute('return document.querySelector("#file-status").textContent === arguments[0] && document.querySelector("#frame-input").value === "2"', [raw]), "reopen after explicit close");
  assert.deepEqual(await currentFiles(), [raw]);
  assert.deepEqual(await execute('return ["exposure","black-point","white-point"].map(id => Number(document.getElementById("presentation-display-"+id).value))'), [1.5, 17, 222]);
  const editDescriptor = (field, value) => execute(`
    const input = document.getElementById("descriptor-" + arguments[0]);
    input.value = String(arguments[1]);
    input.dispatchEvent(new Event("blur"));
  `, [field, value]);
  await editDescriptor("headerOffset", 64 * 32 * 2);
  await waitFor(() => execute('return document.getElementById("frame-total").textContent === "0"'), "header at EOF");
  assert.equal(await execute('return document.getElementById("status-warning").classList.contains("error")'), true);
  assert.equal(await execute('return document.getElementById("export-button").disabled'), true);
  assert.equal(await execute('return document.getElementById("auto-normalize-display").disabled'), true);
  await editDescriptor("headerOffset", 0);
  await waitFor(() => execute('return document.getElementById("frame-total").textContent === "2"'), "restore header");
  // An isolated WebView profile can exercise a quota exception without filling the disk.
  await execute(`
    window.__originalStorageWrite = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === "eraw.rawDescriptor.v1") throw new DOMException("Test quota", "QuotaExceededError");
      return window.__originalStorageWrite.call(this, key, value);
    };
  `);
  try {
    await editDescriptor("width", 32);
    await waitFor(() => execute('return document.getElementById("frame-total").textContent === "4" && document.getElementById("status-warning").classList.contains("error")'), "new layout despite preference failure");
    assert.equal(await execute('return JSON.parse(localStorage.getItem("eraw.rawDescriptor.v1")).width'), 64);
  } finally {
    await execute("Storage.prototype.setItem = window.__originalStorageWrite; delete window.__originalStorageWrite");
  }
  await editDescriptor("width", 32);
  await waitFor(() => execute('return JSON.parse(localStorage.getItem("eraw.rawDescriptor.v1")).width === 32 && !document.getElementById("status-warning").classList.contains("error")'), "retry saving the same descriptor");
  await execute('document.querySelector("#open-button").click()');
  await waitFor(() => execute('return document.querySelector("#frame-total").textContent === "0"'), "close reopened file");
  console.log("Linux WebKitGTK: RAW rendering, two frames, English/German, minimum window, settings, About/license, help window and document close passed");
} finally {
  if (session) { try { await request("DELETE", `/session/${session}`); } catch {} }
  if (driver.pid) { try { process.kill(-driver.pid, "SIGTERM"); } catch {} }
  await writeFile(join(output, "webdriver.log"), logs);
  await rm(profile, { recursive: true, force: true });
}
