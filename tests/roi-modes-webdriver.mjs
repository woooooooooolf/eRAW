// Finite real-pointer ROI regression in every available view; no dev server.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";

if (process.platform !== "linux") throw new Error("Requires Linux WebKitGTK");
const binary = resolve(process.env.ERAW_TEST_BINARY ?? join(process.env.CARGO_TARGET_DIR ?? "src-tauri/target", "release/eraw"));
const output = resolve(process.env.ERAW_ROI_TEST_OUTPUT ?? "artifacts/linux-smoke/roi-modes");
await mkdir(output, { recursive: true });
const profile = await mkdtemp(join(tmpdir(), "eraw-roi-modes-"));
const raw = join(profile, "roi-modes.raw");
const pixels = Buffer.alloc(128 * 128 * 2 * 2);
for (let frame = 0; frame < 2; frame++) for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
  const value = x % 2 === 0 && y % 2 === 0 ? 100 : x % 2 === 1 && y % 2 === 1 ? 50 : 200;
  pixels.writeUInt16LE(value + frame * 10, ((frame * 128 + y) * 128 + x) * 2);
}
await writeFile(raw, pixels);
const port = Number(process.env.ERAW_ROI_WEBDRIVER_PORT ?? 4660), base = `http://127.0.0.1:${port}`;
const deadline = Date.now() + 180000;
let session, driver, logs = "";
const cases = [];
async function request(method, path, body) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new Error("ROI WebView deadline exceeded");
  const response = await fetch(base + path, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(Math.min(20000, remaining)) });
  const json = await response.json();
  if (!response.ok || json.value?.error) throw new Error(JSON.stringify(json));
  return json.value;
}
const execute = (script, args = []) => request("POST", `/session/${session}/execute/sync`, { script, args });
async function waitFor(predicate, label) {
  const until = Math.min(deadline, Date.now() + 20000);
  while (Date.now() < until) { if (await predicate()) return; await new Promise(resolve => setTimeout(resolve, 80)); }
  throw new Error(`Timed out: ${label}`);
}
const click = id => execute('document.getElementById(arguments[0]).click()', [id]);
const key = (value, ctrl = false) => execute('window.dispatchEvent(new KeyboardEvent("keydown",{key:arguments[0],ctrlKey:arguments[1],bubbles:true}))', [value, ctrl]);
const summary = () => execute('return document.querySelector(".statistics-summary")?.innerText');
async function imageGeometry() {
  const script = `
    const done = arguments[arguments.length - 1];
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const view = document.querySelector("#viewport").getBoundingClientRect();
        const edge = document.querySelector(".image-boundary-line");
        done({
          x: view.left + Number(edge.getAttribute("x")),
          y: view.top + Number(edge.getAttribute("y")),
          scale: Number(edge.getAttribute("width")) / 128,
        });
      });
    });`;
  let previous, stable=0, latest;
  await waitFor(async()=>{
    latest=await request("POST", `/session/${session}/execute/async`, { script, args: [] });
    const signature=JSON.stringify(latest);
    stable=signature===previous?stable+1:0;previous=signature;
    return stable>=2;
  },"stable image geometry");
  return latest;
}
// WebKitWebDriver currently turns the right-button release into a move with
// buttons=2. Use XTEST for complete native gestures and WebDriver for inspection.
function xInput(args) {
  return execFileSync("xdotool", args, { encoding: "utf8", timeout: 10000 });
}
let nativeWindow;
async function drag(from, to, release = true, button = 2) {
  const image = await imageGeometry();
  await execute('window.__lastRoiDrag=arguments[0]', [{image,from,to}]);
  const point = position => [String(Math.round(image.x + position.x * image.scale)), String(Math.round(image.y + position.y * image.scale))];
  const xButton = button === 2 ? "3" : "1";
  const args = ["windowfocus", "--sync", nativeWindow, "mousemove", "--window", nativeWindow, ...point(from), "mousedown", xButton, "sleep", "0.05", "mousemove", "--window", nativeWindow, ...point(to), "sleep", "0.05"];
  if (release) args.push("mouseup", xButton);
  xInput(args);
}
async function expectRoi(x0, y0, x1, y1) {
  const text = `X[${x0}, ${x1}] Y[${y0}, ${y1}] · ${x1-x0+1} × ${y1-y0+1}`;
  await waitFor(() => execute('const hint=document.querySelector("#roi-readout"),box=document.querySelector(".image-selection-overlay");return !hint.hidden&&hint.querySelector("strong").textContent===arguments[0]&&box.classList.contains("visible")&&Number(getComputedStyle(box).opacity)>.9', [text]), text);
  const image = await imageGeometry();
  const measured = await execute('const box=document.querySelector(".image-selection-overlay");return {left:parseFloat(box.style.left),top:parseFloat(box.style.top),width:parseFloat(box.style.width),height:parseFloat(box.style.height)}');
  const origin = await execute('const r=document.querySelector("#viewport").getBoundingClientRect();return {x:r.left,y:r.top}');
  for (const [actual, expected] of [[measured.left,image.x-origin.x+x0*image.scale],[measured.top,image.y-origin.y+y0*image.scale],[measured.width,(x1-x0+1)*image.scale],[measured.height,(y1-y0+1)*image.scale]]) assert.ok(Math.abs(actual-expected)<1, `${actual} vs ${expected}`);
  return text;
}
async function statistics(mean, count) {
  await waitFor(() => execute('return !!document.querySelector(".statistics-summary")&&document.querySelector(".statistics-empty")===null'), "statistics result");
  await waitFor(async () => new RegExp(`(?:^|\\s)${String(mean).replace(".","\\.")} /`).test(await summary()), `source mean ${mean}`);
  assert.equal(await execute('return document.querySelector(".statistics-summary").innerText.includes(arguments[0])', [String(mean)]), true);
  const validity = await execute('return document.querySelector(".statistics-body").innerText');
  assert.ok(validity.includes(String(count)), `valid source samples ${count}`);
}
async function shot(name) { await writeFile(join(output, name), Buffer.from(await request("GET", `/session/${session}/screenshot`), "base64")); }
try {
  driver = spawn(process.env.TAURI_DRIVER ?? join(homedir(), ".cargo/bin/tauri-driver"), ["--port", String(port), "--native-port", String(port+1)], { detached: true, env: { ...process.env, GDK_BACKEND: "x11", XDG_DATA_HOME: join(profile,"data"), XDG_CONFIG_HOME: join(profile,"config"), XDG_CACHE_HOME: join(profile,"cache"), LANGUAGE: "en_US", LC_ALL: "C.UTF-8" }, stdio: ["ignore","pipe","pipe"] });
  for (const stream of [driver.stdout,driver.stderr]) stream.on("data", data => { logs += data; });
  driver.on("error", error => { logs += String(error); });
  await waitFor(async () => { try { await request("GET","/status"); return true; } catch { return false; } }, "driver");
  const created = await request("POST","/session",{capabilities:{alwaysMatch:{browserName:"wry","tauri:options":{application:binary,args:[raw,"--width","128","--height","128","--packing","unpacked16","--bit-depth","10","--cfa","RGGB","--mode","demosaic"]}}}});
  session = created.sessionId;
  await waitFor(() => execute('return /[1-9][0-9]* tiles.*0 loading/.test(document.querySelector("#render-status")?.textContent??"")'), "preview");
  await request("POST",`/session/${session}/window/rect`,{width:1400,height:1000});
  const nativeWindows = xInput(["search", "--onlyvisible", "--name", "^eRAW$"]).trim().split("\n").filter(Boolean);
  assert.equal(nativeWindows.length, 1, "one native window in the isolated X server");
  nativeWindow = nativeWindows[0];
  let ancestor=Number(xInput(["getwindowpid",nativeWindow]).trim());
  for(let depth=0;ancestor>1&&ancestor!==driver.pid&&depth<20;depth++) {
    const status=await readFile(`/proc/${ancestor}/status`,"utf8");
    ancestor=Number(status.match(/^PPid:\s+(\d+)/m)?.[1]??0);
  }
  assert.equal(ancestor,driver.pid,"native input targets this test's application process");
  xInput(["windowfocus", "--sync", nativeWindow]);
  await execute('window.__roiEvents=[];for(const type of ["pointerdown","pointermove","pointerup","pointercancel","lostpointercapture","contextmenu"])document.addEventListener(type,event=>{window.__roiEvents.push({trusted:event.isTrusted,type: event.type,x:event.clientX,y:event.clientY,button:event.button,buttons:event.buttons,target:event.target.className,pressed:document.querySelector("#roi-mouse-button").getAttribute("aria-pressed")});if(window.__roiEvents.length>60)window.__roiEvents.shift()},{capture:true})');
  assert.equal(await execute('return document.querySelector("#roi-mouse-button").disabled'), false, "Demosaic permits mouse ROI");
  await execute('for(const [id,value] of [["presentation-white-balance-red","1.25"],["presentation-white-balance-blue","0.75"]]){const field=document.getElementById(id);field.value=value;field.dispatchEvent(new Event("change",{bubbles:true}))}');
  await click("pick-white-balance");
  assert.equal(await execute('return document.querySelector("#pick-white-balance").getAttribute("aria-pressed")'),"true");
  await click("roi-mouse-button");
  assert.equal(await execute('return document.querySelector("#pick-white-balance").getAttribute("aria-pressed")'),"false","entering mouse ROI exits neutral-patch picking");
  assert.deepEqual(await execute('return ["red","blue"].map(c=>document.getElementById("presentation-white-balance-"+c).value)'),["1.250","0.750"],"switching tools preserves applied gains");
  await execute('document.querySelector("[data-statistics-open]").click()');
  await statistics(137.5,16384);
  await key("1",true);
  for (const [cfa,modes] of [["RGGB",["demosaic","red","green","blue","raw","bayer"]],["QRGGB",["remosaic","demosaic","red","green","blue","raw","bayer"]],["MONO",["raw"]]]) {
    if(cfa!=="RGGB") {
      await execute('const field=document.querySelector("#descriptor-cfa");field.value=arguments[0];field.dispatchEvent(new Event("change",{bubbles:true}))',[cfa]);
      await waitFor(() => execute('return arguments[0]==="MONO"?document.querySelector("#demosaic-processing-row").hidden&&document.querySelector("#auto-white-balance").disabled:!document.querySelector("#remosaic-mode").hidden',[cfa]), `format ${cfa}`);
    }
    if(await execute('return document.querySelector("#roi-mouse-button").getAttribute("aria-pressed")!=="true"'))await click("roi-mouse-button");
    let firstSummary;
    for (const [index,mode] of modes.entries()) {
      await execute('document.querySelector(`[data-mode="${arguments[0]}"]`).click()',[mode]);
      assert.equal(await execute('const b=document.querySelector("#roi-mouse-button");return !b.disabled&&b.getAttribute("aria-pressed")==="true"&&b.classList.contains("selecting")'),true,`${cfa}/${mode} retains mouse selection state`);
      if(index>0) assert.equal(await execute('return document.querySelector(".image-selection-overlay").classList.contains("visible")'),true,`${mode} retains its boundary`);
      const offset=16+index*2;
      await drag({x:offset,y:offset},{x:offset+31,y:offset+31});
      const range=await expectRoi(offset,offset,offset+31,offset+31);
      await statistics(137.5,1024);
      firstSummary??=await summary();assert.equal(await summary(),firstSummary,`${cfa}/${mode} uses original CFA DN, not reconstructed RGB`);
      assert.equal(await execute('return document.querySelector("#canvas-context-menu").hidden'),true,"drag does not open a context menu");
      const nativeRelease=await execute('return window.__roiEvents.some(event=>event.type==="pointerup"&&event.button===2&&event.buttons===0&&event.trusted)');
      assert.ok(nativeRelease,"native right-button release reached the viewport");
      cases.push({cfa,mode,range,sourceMean:137.5,sourceSamples:1024,nativeInput:"XTEST",nativeRelease});
      if(mode==="demosaic"||mode==="red"||mode==="remosaic")await shot(`roi-${cfa}-${mode}.png`);
    }
  }
  // A short right-click still opens the menu; Escape leaves the completed ROI.
  const previous=await execute('return document.querySelector("#roi-readout strong").textContent');
  // Separate the new click from the preceding drag's context-menu suppression.
  await new Promise(resolve=>setTimeout(resolve,1000));
  await drag({x:50,y:50},{x:50,y:50});
  await waitFor(()=>execute('return !document.querySelector("#canvas-context-menu").hidden'),"right-click menu");
  await key("Escape");
  await waitFor(() => execute('return document.querySelector("#canvas-context-menu").hidden'), "context menu closed");
  // A key targeted at the previously focused button must bubble past the hidden menu.
  assert.equal(await execute(`
    const button = document.querySelector("#canvas-context-menu button");
    return button.dispatchEvent(new KeyboardEvent("keydown", {
      key: "Escape", bubbles: true, cancelable: true,
    }));
  `), true, "hidden context menu does not consume Escape");
  // XTEST can finish before WebKit processes the pointer move. Send Escape
  // only after the page has actually started the held right-button drag.
  const selecting = () => execute('return document.querySelector(".raw-canvas").classList.contains("selecting")');
  await drag({x:8,y:8},{x:58,y:58},false);
  try {
    await waitFor(selecting, "right-button drag active before Escape");
    await execute(`
      window.__roiEscape = false;
      window.addEventListener("keydown", event => {
        window.__roiEscape = event.isTrusted && event.key === "Escape";
      }, { capture: true, once: true });
    `);
    xInput(["key", "Escape"]);
    await waitFor(() => execute("return window.__roiEscape"), "native Escape reached the WebView");
    await waitFor(async () => !(await selecting()), "Esc cancels the active gesture");
  } finally {
    xInput(["mouseup", "3"]);
  }
  assert.equal(await execute('return document.querySelector("#roi-readout strong").textContent'),previous,"Esc preserves the previous ROI");
  assert.equal(await execute('return document.querySelector("#canvas-context-menu").hidden'),true,"Esc leaves no drag menu");
  const beforePan=await imageGeometry();
  await drag({x:50,y:50},{x:65,y:65},true,0);
  const afterPan=await imageGeometry();
  assert.ok(afterPan.x>beforePan.x+10&&afterPan.y>beforePan.y+10,"left-drag moves the image");
  assert.equal(await execute('return document.querySelector("#roi-readout strong").textContent'),previous,"left-drag only pans");
  xInput(["mousemove","--window",nativeWindow,String(Math.round(afterPan.x+64)),String(Math.round(afterPan.y+64)),"click","4"]);
  await waitFor(async()=> (await imageGeometry()).scale>1,"native wheel zoom");
  assert.equal(await execute('return document.querySelector("#roi-readout strong").textContent'),previous,"zoom preserves source coordinates");
  await expectRoi(16,16,47,47);
  await key("1",true);
  await drag({x:-20,y:-20},{x:9,y:7});await expectRoi(0,0,9,7);await statistics(137.5,80);
  await click("next-frame");await statistics(147.5,80);await expectRoi(0,0,9,7);
  await key("r");assert.equal(await execute('return document.querySelector("#roi-readout").hidden'),true,"R clears the mouse ROI");
  await click("open-button");await waitFor(()=>execute('return document.querySelector("#roi-mouse-button").disabled'),"no image disables mouse ROI");
  console.log(`Native ROI: ${cases.length} Bayer/Quad/Mono view cases, source DN statistics, exact coordinates, persistent boundaries, right-click menu, Escape, pan, zoom, edge clamping, frame changes and clearing passed.`);
} catch(error) {
  if(session)try {
    await shot("failure.png");
    const diagnostic=await execute('return {drag:window.__lastRoiDrag,events:window.__roiEvents,hint:document.querySelector("#roi-readout")?.textContent,rect:document.querySelector(".image-selection-overlay")?.getAttribute("style"),canvas:document.querySelector(".raw-canvas")?.className,contextMenuHidden:document.querySelector("#canvas-context-menu")?.hidden}');
    await writeFile(join(output,"failure-state.json"),JSON.stringify(diagnostic,null,2));
  } catch {}
  throw error;
}
finally {
  if(session)try{await request("DELETE",`/session/${session}`)}catch{}
  if(driver?.pid)try{process.kill(-driver.pid,"SIGTERM")}catch{}
  await writeFile(join(output,"cases.json"),JSON.stringify(cases,null,2));
  await writeFile(join(output,"webdriver.log"),logs);
  await rm(profile,{recursive:true,force:true});
}