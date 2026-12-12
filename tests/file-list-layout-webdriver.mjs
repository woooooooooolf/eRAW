// Finite smoke test against the built Linux WebKitGTK application, no dev server.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir, homedir } from "node:os";
import { join, resolve } from "node:path";

if (process.platform !== "linux") throw new Error("Linux WebDriver smoke only");
const binary = resolve(process.env.ERAW_TEST_BINARY ?? join(process.env.CARGO_TARGET_DIR ?? "src-tauri/target", "release/eraw"));
const profile = await mkdtemp(join(tmpdir(), "eraw-layout-"));
const output = resolve(process.env.ERAW_LAYOUT_TEST_OUTPUT ?? "artifacts/linux-smoke/layout");
await mkdir(output, { recursive: true });
const files = [];
for (let index = 0; index < 32; index++) {
  const name = index === 0 ? "sensor-capture-with-a-much-longer-name-than-the-other-files.raw" : index === 5 ? "another-long-capture-name-for-column-width-check.raw" : `frame-${String(index).padStart(2, "0")}${index === 31 ? "" : ".raw"}`;
  const path = join(profile, name);
  await writeFile(path, Uint8Array.from({length:64*32}, (_, pixel) => (pixel + index) % 256));
  files.push(path);
}
const raw = files[0];
const port = Number(process.env.ERAW_LAYOUT_WEBDRIVER_PORT ?? 4450);
const base = `http://127.0.0.1:${port}`;
let session;
let logs = "";
const driver = spawn(process.env.TAURI_DRIVER ?? join(homedir(), ".cargo/bin/tauri-driver"), ["--port", String(port), "--native-port", String(port + 1)], {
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
async function startSession(paths = files) {
  const created = await request("POST", "/session", {capabilities:{alwaysMatch:{browserName:"wry","tauri:options":{
    application:binary,args:paths.length ? [...paths,"--width","64","--height","32","--packing","unpacked8","--cfa","MONO"] : [],
  }}}});
  session = created.sessionId;
  await waitFor(() => execute('return Boolean(document.querySelector("#file-list-button"))'), "main UI");
  if (paths.length) await waitFor(() => execute('return /[1-9][0-9]* tiles.*0 loading/.test(document.querySelector("#render-status").textContent)'), "first preview");
}
async function restart(paths) {
  await request("DELETE", `/session/${session}`);
  session = undefined;
  await startSession(paths);
}
async function dock(location) {
  await execute('document.querySelector("#settings-button").click();document.querySelector("#setting-file-list-dock").value=arguments[0];document.querySelector("#confirm-settings").click()', [location]);
}
async function view(mode) {
  await execute('const select=document.querySelector("#file-list-view");select.value=arguments[0];select.dispatchEvent(new Event("change",{bubbles:true}))', [mode]);
  assert.equal(await execute('return document.querySelector("#file-list-view").value'), mode);
}
async function dimensions() {
  return execute('const size=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {width:r.width,height:r.height}};return {parameters:size(".sidebar"),files:size("#file-list-side"),statistics:size("#statistics-dock"),bottom:size("#file-list-bottom")}');
}
async function screenshot(name) {
  const png = await request("GET", `/session/${session}/screenshot`);
  await writeFile(join(output, name), Buffer.from(png,"base64"));
}
async function resizeStatistics(dx, dy) {
  const origin = await request("POST", `/session/${session}/element`, {using:"css selector",value:"#statistics-resizer"});
  const target = await execute('const r=document.querySelector("#statistics-resizer").getBoundingClientRect();return {x:Math.round(r.left+r.width/2+arguments[0]),y:Math.round(r.top+r.height/2+arguments[1])}', [dx,dy]);
  await request("POST", `/session/${session}/actions`, {actions:[{type:"pointer",id:"statistics-resize",parameters:{pointerType:"mouse"},actions:[
    {type:"pointerMove",duration:0,origin,x:0,y:0},{type:"pointerDown",button:0},
    {type:"pointerMove",duration:160,origin:"viewport",x:target.x,y:target.y},{type:"pointerUp",button:0},
  ]}]});
}
async function resizeFileColumn(index, delta) {
  const selector = `.file-list-column[data-column="${index}"] .file-list-column-resizer`;
  const origin = await request("POST", `/session/${session}/element`, {using:"css selector",value:selector});
  const target = await execute('const r=document.querySelector(arguments[0]).getBoundingClientRect();return {x:Math.round(r.left+r.width/2+arguments[1]),y:Math.round(r.top+r.height/2)}', [selector,delta]);
  await request("POST", `/session/${session}/actions`, {actions:[{type:"pointer",id:"file-column-resize",parameters:{pointerType:"mouse"},actions:[
    {type:"pointerMove",duration:0,origin,x:0,y:0},{type:"pointerDown",button:0},
    {type:"pointerMove",duration:160,origin:"viewport",x:target.x,y:target.y},{type:"pointerUp",button:0},
  ]}]});
}

async function resizeStatisticsChart(key, delta, root = "#statistics-panel") {
  const selector = `${root} [data-stat-resize="${key}"]`;
  await execute('const handle=document.querySelector(arguments[0]),body=handle.closest(".statistics-body");const h=handle.getBoundingClientRect(),b=body.getBoundingClientRect();body.scrollTop+=h.top-b.top-body.clientHeight/2', [selector]);
  const origin = await request("POST", `/session/${session}/element`, {using:"css selector",value:selector});
  const target = await execute('const r=document.querySelector(arguments[0]).getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.max(10,Math.min(innerHeight-10,Math.round(r.top+r.height/2+arguments[1])))}', [selector,delta]);
  await request("POST", `/session/${session}/actions`, {actions:[{type:"pointer",id:"statistics-chart-resize",parameters:{pointerType:"mouse"},actions:[
    {type:"pointerMove",duration:0,origin,x:0,y:0},{type:"pointerDown",button:0},
    {type:"pointerMove",duration:160,origin:"viewport",x:target.x,y:target.y},{type:"pointerUp",button:0},
  ]}]});
}
async function waitForStatisticsCharts(root = "#statistics-panel") {
  await waitFor(()=>execute('const charts=Array.from(document.querySelectorAll(`${arguments[0]} .statistics-chart`));return charts.length===3&&charts.every(chart=>chart.querySelector("canvas")&&!chart.querySelector(".statistics-chart-placeholder"))', [root]),"statistics chart rendering");
}
async function statisticsChartHeights(root = "#statistics-panel") {
  return execute('return Array.from(document.querySelectorAll(`${arguments[0]} .statistics-chart`),chart=>chart.getBoundingClientRect().height)', [root]);
}

async function openStatistics() {
  await execute('window.dispatchEvent(new KeyboardEvent("keydown",{key:"i",ctrlKey:true,bubbles:true}))');
  await waitFor(() => execute('return !document.querySelector("#statistics-dock").hidden && document.querySelectorAll("#statistics-panel canvas").length >= 3'), "statistics charts");
  if (!await execute('return document.querySelector(".app-shell").classList.contains("statistics-dock-side")')) {
    await execute('document.querySelector("#statistics-panel [data-stat-action=toggleDockPlacement]").click()');
  }
}
function near(actual, expected) { assert.ok(Math.abs(actual-expected)<2, `${actual} should be ${expected}`); }
async function fileListToolbarMetrics() {
  return execute('const toolbar=document.querySelector(".file-list-toolbar"),r=toolbar.getBoundingClientRect(),style=getComputedStyle(toolbar);const number=value=>parseFloat(value)||0;const controls=Array.from(toolbar.querySelectorAll("select"),select=>{const box=select.getBoundingClientRect(),s=getComputedStyle(select),probe=document.createElement("span");Object.assign(probe.style,{position:"fixed",visibility:"hidden",whiteSpace:"pre",fontFamily:s.fontFamily,fontSize:s.fontSize,fontWeight:s.fontWeight,letterSpacing:s.letterSpacing});document.body.append(probe);const labels=select.id==="file-list-view"?Array.from(select.options,option=>option.text):[select.options[0].text];let labelWidth=0;for(const label of labels){probe.textContent=label;labelWidth=Math.max(labelWidth,probe.getBoundingClientRect().width)}probe.remove();const chrome=number(s.paddingLeft)+number(s.paddingRight)+number(s.borderLeftWidth)+number(s.borderRightWidth);return {left:box.left,right:box.right,top:box.top,bottom:box.bottom,width:box.width,height:box.height,desired:parseFloat(select.style.width),fits:labelWidth<=box.width-chrome+1}});const count=toolbar.querySelector("span").getBoundingClientRect();return {available:toolbar.clientWidth-number(style.paddingLeft)-number(style.paddingRight),gap:number(style.columnGap),controls,inside:controls.every(box=>box.left>=r.left-1&&box.right<=r.right+1)&&count.left>=r.left-1&&count.right<=r.right+1,overflow:toolbar.scrollWidth>toolbar.clientWidth+1}');
}
async function fileListToolbarTypography() {
  const results=[];
  assert.equal(await execute('return Array.from(document.querySelectorAll(".file-list-toolbar select")).every(select=>getComputedStyle(select).appearance==="none")'), true);
  for (const language of ["en","zh-CN","zh-TW","ja","es","fr","de"]) {
    await execute('document.querySelector("#language-button").click();document.querySelector(`[data-language-value="${arguments[0]}"]`).click()',[language]);
    for (const size of ["standard","large","extraLarge"]) {
      await execute('document.querySelector("#settings-button").click();document.querySelector("#setting-font-size").value=arguments[0];document.querySelector("#confirm-settings").click()', [size]);
      const metrics=await fileListToolbarMetrics();
      assert.equal(await execute('return document.querySelector(".file-list-toolbar select").options.length===13&&Array.from(document.querySelector(".file-list-toolbar select").options).every(option=>!/[↑↓]/.test(option.text))'),true);
      assert.ok(metrics.inside&&!metrics.overflow,`${language}/${size}: toolbar remains inside the side panel`);
      assert.ok(metrics.controls.every(control=>control.fits),`${language}/${size}: labels fit their controls at default panel width`);
      near(metrics.controls[0].height,metrics.controls[1].height);
      const needed=metrics.controls.reduce((sum,control)=>sum+control.desired,metrics.gap);
      if (needed<=metrics.available) near(metrics.controls[0].top,metrics.controls[1].top);
      else assert.ok(metrics.controls[1].top>=metrics.controls[0].bottom,`${language}/${size}: complete controls wrap when needed`);
      if (language==="zh-CN"&&size==="standard") near(metrics.controls[0].top,metrics.controls[1].top);
      results.push({language,size,...metrics});
      if ((language==="zh-CN"&&(size==="standard"||size==="extraLarge"))||(size==="standard"&&["en","de"].includes(language))) await screenshot(`compact-file-list-${language}-${size}-280.png`);
      if (language==="zh-CN"&&size==="standard") {
        assert.equal(await execute('const options=document.querySelector(".file-list-toolbar select").options;return options[1].text==="文件名升序"&&options[2].text==="文件名降序"'),true);
      }
    }
  }
  await writeFile(join(output,"file-list-toolbar-metrics.json"),JSON.stringify(results,null,2));
  await execute('document.querySelector("#language-button").click();document.querySelector("[data-language-value=zh-CN]").click();document.querySelector("#settings-button").click();document.querySelector("#setting-font-size").value="standard";document.querySelector("#confirm-settings").click()');
  await execute('for(let i=0;i<8;i++)document.querySelector(".file-list-side-resizer").dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true}))');
  near((await dimensions()).files.width,200);
  let narrow=await fileListToolbarMetrics();
  assert.ok(narrow.inside&&!narrow.overflow);
  near(narrow.controls[0].top,narrow.controls[1].top);
  assert.ok(narrow.controls.every(control=>control.fits));
  await screenshot("compact-file-list-zh-CN-minimum-200.png");
  await execute('document.querySelector(".file-list-side-resizer").dispatchEvent(new KeyboardEvent("keydown",{key:"Home",bubbles:true}));document.querySelector("#language-button").click();document.querySelector("[data-language-value=en]").click()');
  near((await dimensions()).files.width,280);
}
async function assertStatisticsToolbarFits() {
  assert.equal(await execute('const panel=document.querySelector("#statistics-panel"),toolbar=panel.querySelector(".statistics-toolbar"),bounds=toolbar.getBoundingClientRect();const buttons=Array.from(toolbar.querySelectorAll("button"));return buttons.length===4&&toolbar.scrollWidth<=toolbar.clientWidth+1&&buttons.every(button=>{const r=button.getBoundingClientRect();return getComputedStyle(button).whiteSpace==="nowrap"&&button.scrollWidth<=button.clientWidth+1&&r.left>=bounds.left-1&&r.right<=bounds.right+1&&r.top>=bounds.top&&r.bottom<=bounds.bottom})&&(()=>{const actions=toolbar.querySelector(".statistics-toolbar-actions"),a=actions.getBoundingClientRect(),style=getComputedStyle(toolbar);return actions===toolbar.firstElementChild&&!toolbar.querySelector(".statistics-roi-readout")&&Math.abs(a.right-(bounds.right-parseFloat(style.paddingRight)-parseFloat(style.borderRightWidth)))<2})()&&panel.querySelector(".statistics-body").getBoundingClientRect().top>=bounds.bottom-1'), true, "docked statistics header contains right-aligned actions without a duplicate ROI row");
}
async function statisticsToolbarTypography() {
  const width=(await dimensions()).statistics.width;
  await resizeStatistics(width-280,0);
  near((await dimensions()).statistics.width,320);
  let wrapped=false;
  for (const language of ["en","zh-CN","zh-TW","ja","es","fr","de"]) {
    await execute('document.querySelector("#language-button").click();document.querySelector(`[data-language-value="${arguments[0]}"]`).click()', [language]);
    for (const size of ["standard","large","extraLarge"]) {
      await execute('document.querySelector("#settings-button").click();document.querySelector("#setting-font-size").value=arguments[0];document.querySelector("#confirm-settings").click()', [size]);
      await assertStatisticsToolbarFits();
      wrapped ||= await execute('const buttons=Array.from(document.querySelectorAll(".statistics-toolbar-actions button"));return buttons.some(button=>button.getBoundingClientRect().top>buttons[0].getBoundingClientRect().top+2)');
      if (size==="extraLarge"&&(language==="de"||language==="zh-CN")) await screenshot(`statistics-toolbar-${language}-320.png`);
    }
  }
  assert.ok(wrapped,"narrow long-label actions wrap as whole buttons");
  await execute('document.querySelector("#language-button").click();document.querySelector("[data-language-value=en]").click();document.querySelector("#settings-button").click();document.querySelector("#setting-font-size").value="standard";document.querySelector("#confirm-settings").click()');
  await resizeStatistics(320-width,0);
  near((await dimensions()).statistics.width,width);
  await assertStatisticsToolbarFits();
}
async function bottomBounds() {
  return execute('const bounds=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};const shell=document.querySelector(".app-shell");return {workspace:bounds(".workspace"),image:bounds(".canvas-stage"),bottom:bounds("#file-list-bottom"),parameters:bounds(".sidebar"),statistics:bounds("#statistics-dock"),parametersHidden:shell.classList.contains("panel-hidden"),statisticsHidden:document.querySelector("#statistics-dock").hidden,statisticsSide:shell.classList.contains("statistics-dock-side")}');
}
async function assertBottomBounds() {
  const sizes=await bottomBounds();
  near(sizes.bottom.left,sizes.image.left);
  near(sizes.bottom.right,sizes.image.right);
  near(sizes.bottom.top,sizes.image.bottom);
  assert.ok(sizes.image.height>0, "image remains visible");
  assert.ok(sizes.bottom.bottom<=sizes.workspace.bottom+1);
  if (!sizes.parametersHidden) {
    near(sizes.parameters.top,sizes.workspace.top);
    near(sizes.parameters.bottom,sizes.workspace.bottom);
    assert.ok(sizes.bottom.left>=sizes.parameters.right-1 || sizes.bottom.right<=sizes.parameters.left+1);
  }
  if (!sizes.statisticsHidden) {
    if (sizes.statisticsSide) {
      near(sizes.statistics.top,sizes.workspace.top);
      near(sizes.statistics.bottom,sizes.workspace.bottom);
      assert.ok(sizes.bottom.left>=sizes.statistics.right-1 || sizes.bottom.right<=sizes.statistics.left+1);
    } else near(sizes.bottom.bottom,sizes.statistics.top);
  }
  return sizes;
}

try {
  await waitFor(async()=>{try{await request("GET","/status");return true}catch{return false}}, "driver");
  await startSession();
  await request("POST", `/session/${session}/window/rect`, {width:1440,height:900});
  assert.equal(await execute('return Boolean(document.querySelector("#file-list-panel").closest("#file-list-bottom"))'), true);
  assert.equal(await execute('return document.querySelector("#file-list-panel").dataset.viewMode'), "columns");
  await dock("opposite");
  await fileListToolbarTypography();
  assert.equal(await execute('return document.querySelector("#open-button").nextElementSibling.id'), "export-control");
  assert.equal(await execute('return document.querySelector("#file-list-button").previousElementSibling.id'), "panel-button");
  assert.equal(await execute('return document.querySelector("#statistics-dock").hidden'), true);
  assert.equal(await execute('return document.querySelector("#file-list-panel").dataset.viewMode'), "single");
  await execute('document.querySelector("#panel-button").click()');
  assert.equal(await execute('return document.querySelector(".app-shell").classList.contains("panel-hidden")'), true);
  assert.equal(await execute('return document.querySelector("#file-list-panel").getBoundingClientRect().width>0'), true);
  assert.equal(await execute('return document.querySelector("#statistics-dock").hidden'), true);
  await execute('document.querySelector("#panel-button").click()');
  await openStatistics();
  for (const height of await execute('return Array.from(document.querySelectorAll("#statistics-panel .statistics-chart"),chart=>chart.getBoundingClientRect().height)')) near(height,220);
  await statisticsToolbarTypography();
  await screenshot("three-independent-panels.png");
  await execute('document.querySelector("#file-list-button").click()');
  assert.equal(await execute('return document.querySelector("#file-list-panel").hidden'), true);
  assert.equal(await execute('return document.querySelector("#statistics-dock").hidden'), false);
  await execute('document.querySelector("#file-list-button").click();document.querySelector("#statistics-panel [data-stat-action=close]").click()');
  assert.equal(await execute('return document.querySelector("#statistics-dock").hidden'), true);
  assert.equal(await execute('return document.querySelector("#file-list-panel").hidden'), false);
  await dock("bottom");
  assert.equal(await execute('return document.querySelector("#file-list-panel").dataset.viewMode'), "columns");
  assert.equal(await execute('const view=document.querySelector("#file-list-view");return view.tagName==="SELECT"&&view.previousElementSibling.tagName==="SELECT"'), true);
  assert.equal(await execute('return document.querySelector("#file-list-view").value'), "columns");
  const wideBottom=await assertBottomBounds();
  await openStatistics();
  let center=await assertBottomBounds();
  assert.ok(center.bottom.width<wideBottom.bottom.width-300);
  await resizeStatistics(-48,0);
  await waitFor(async()=>(await bottomBounds()).bottom.width<center.bottom.width-45, "bottom follows statistics width");
  await assertBottomBounds();
  await execute('document.querySelector("#settings-button").click();document.querySelector("#setting-sidebar-position").value="right";document.querySelector("#confirm-settings").click()');
  center=await assertBottomBounds();
  await screenshot("bottom-between-right-parameters-and-left-statistics.png");
  await execute('document.querySelector("#panel-button").click()');
  await waitFor(async()=>(await bottomBounds()).bottom.width>center.bottom.width+300, "bottom follows hidden parameters");
  await assertBottomBounds();
  await execute('document.querySelector("#panel-button").click()');
  await waitFor(async()=>Math.abs((await bottomBounds()).bottom.width-center.bottom.width)<2, "bottom follows shown parameters");
  await request("POST", `/session/${session}/window/rect`, {width:960,height:640});
  await waitFor(() => execute('return !document.querySelector(".app-shell").classList.contains("statistics-dock-side")'), "narrow statistics fallback");
  const narrow=await assertBottomBounds();
  near(narrow.statistics.height,Math.min(330,Math.max(210,narrow.workspace.height-narrow.bottom.height-160)));
  await assertStatisticsToolbarFits();
  await screenshot("bottom-with-statistics-at-minimum-window.png");
  await request("POST", `/session/${session}/window/rect`, {width:1440,height:900});
  await execute('document.querySelector("#statistics-panel [data-stat-action=close]").click();document.querySelector("#settings-button").click();document.querySelector("#setting-sidebar-position").value="left";document.querySelector("#confirm-settings").click()');
  await assertBottomBounds();
  await waitFor(() => execute('return document.querySelectorAll(".file-list-column").length > 1'), "column-first layout");
  assert.equal(await execute('const columns=document.querySelectorAll(".file-list-column");const rows=columns[0].querySelectorAll(".file-list-row");const a=rows[0].getBoundingClientRect(),b=rows[1].getBoundingClientRect(),next=columns[1].querySelector(".file-list-row").getBoundingClientRect();return b.top>a.top&&Math.abs(a.left-b.left)<2&&Math.abs(next.top-a.top)<2&&next.left>a.left'), true);
  assert.equal(await execute('const list=document.querySelector(".file-list-items"),column=list.querySelector(".file-list-column"),rows=column.querySelectorAll(".file-list-row");return rows.length===Math.max(1,Math.floor(list.clientHeight/rows[0].getBoundingClientRect().height))'), true);
  assert.equal(await execute('return Array.from(document.querySelectorAll(".file-list-name")).every(name=>name.scrollWidth<=name.clientWidth+1)'), true);
  const initialWidths = await execute('return Array.from(document.querySelectorAll(".file-list-column")).map(column=>column.getBoundingClientRect().width)');
  assert.ok(initialWidths[0] > Math.min(...initialWidths));
  await resizeFileColumn(0, 60);
  await waitFor(() => execute('return Math.abs(document.querySelector(".file-list-column").getBoundingClientRect().width-arguments[0])<2', [initialWidths[0]+60]), "manual column width");
  await execute('document.querySelector(".file-list-column-resizer").dispatchEvent(new MouseEvent("dblclick",{bubbles:true}))');
  await waitFor(() => execute('return Math.abs(document.querySelector(".file-list-column").getBoundingClientRect().width-arguments[0])<2', [initialWidths[0]]), "automatic column width restore");
  for (const size of ["standard","large","extraLarge"]) {
    await execute('document.querySelector("#settings-button").click();document.querySelector("#setting-font-size").value=arguments[0];document.querySelector("#confirm-settings").click()', [size]);
    await waitFor(() => execute('const select=document.querySelector(".file-list-toolbar select"),style=getComputedStyle(select);const lineHeight=parseFloat(style.lineHeight)||parseFloat(style.fontSize)*1.4;return select.getBoundingClientRect().height>=lineHeight+parseFloat(style.paddingTop)+parseFloat(style.paddingBottom)+2'), `sort text height ${size}`);
    assert.ok(await execute('return Array.from(document.querySelectorAll(".file-list-toolbar select")).every(select=>select.getBoundingClientRect().width<=240)'));
    const toolbarMetrics=await fileListToolbarMetrics();
    assert.ok(toolbarMetrics.inside&&!toolbarMetrics.overflow);
    near(toolbarMetrics.controls[0].height,toolbarMetrics.controls[1].height);
    near(toolbarMetrics.controls[0].top,toolbarMetrics.controls[1].top);
    assert.ok(toolbarMetrics.controls.every(control=>Math.abs(control.width-control.desired)<2));
    assert.equal(await execute('return parseFloat(getComputedStyle(document.querySelector(".file-list-toolbar select")).fontSize)'), {standard:13,large:15,extraLarge:17}[size]);
    await waitFor(() => execute('return Array.from(document.querySelectorAll(".file-list-name")).every(name=>name.scrollWidth<=name.clientWidth+1)'), `automatic widths ${size}`);
  }
  await execute('document.querySelector("#settings-button").click();document.querySelector("#setting-font-size").value="standard";document.querySelector("#confirm-settings").click()');
  await screenshot("bottom-multiple-columns.png");
  await view("single");
  assert.equal(await execute('const rows=document.querySelectorAll(".file-list-row");return rows[1].getBoundingClientRect().top>rows[0].getBoundingClientRect().top'), true);
  assert.equal(await execute('return JSON.parse(localStorage.getItem("eraw.appSettings.v1.fileListDock"))'), "bottom");
  assert.equal(await execute('return JSON.parse(localStorage.getItem("eraw.appSettings.v1.fileListViewMode"))'), "single");
  await screenshot("bottom-manual-single-column.png");
  await restart([]);
  assert.equal(await execute('return document.querySelector("#file-list-panel").hidden'), true);
  await execute('document.querySelector("#file-list-button").click()');
  assert.equal(await execute('return document.querySelectorAll(".file-list-row").length'), 0);
  assert.equal(await execute('return Boolean(document.querySelector("#file-list-panel").closest("#file-list-bottom"))'), true);
  assert.equal(await execute('return document.querySelector("#file-list-panel").dataset.viewMode'), "single");
  await restart(files);
  assert.equal(await execute('return document.querySelector("#file-list-panel").dataset.viewMode'), "single");
  await dock("opposite");
  await view("columns");
  await dock("parameters");
  assert.equal(await execute('return document.querySelector("#file-list-panel").dataset.viewMode'), "single");
  await execute('document.querySelector("#panel-button").click()');
  assert.equal(await execute('return document.querySelector("#file-list-panel").getBoundingClientRect().width>0'), true);
  await execute('document.querySelector("#panel-button").click()');
  await screenshot("same-side-independent-list.png");
  await dock("opposite");
  await openStatistics();
  const chartKeys = ["histogram","row","column"];
  for (const key of chartKeys) await resizeStatisticsChart(key,80);
  assert.ok((await statisticsChartHeights()).every(height=>height>220));
  await execute('document.querySelector("#statistics-panel [data-stat-action=toggleDockPlacement]").click()');
  for (const key of chartKeys) await resizeStatisticsChart(key,80);
  assert.ok((await statisticsChartHeights()).every(height=>height>220));
  await execute('document.querySelector("#statistics-panel [data-stat-action=toggleDockPlacement]").click()');
  await execute('for(let i=0;i<4;i++)document.querySelector("#sidebar-resizer").dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true})); for(let i=0;i<2;i++)document.querySelector(".file-list-side-resizer").dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowLeft",bubbles:true}));');
  await waitFor(async()=>{const sizes=await dimensions();return sizes.parameters.width>324&&sizes.files.width>280},"resized panels after transitions");
  let sizes = await dimensions();
  assert.ok(sizes.parameters.width>324 && sizes.files.width>280);
  await resizeStatistics(60,0);
  await execute('document.querySelector("#statistics-panel [data-stat-action=toggleDockPlacement]").click()');
  await resizeStatistics(0,-50);
  await dock("bottom");
  await execute('for(let i=0;i<3;i++)document.querySelector(".file-list-bottom-resizer").dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowUp",bubbles:true}));');
  assert.ok((await dimensions()).bottom.height>190);
  const before = await execute('return {file:document.querySelector("#file-status").textContent,count:document.querySelectorAll(".file-list-row").length}');
  assert.equal(await execute('document.querySelector("#settings-button").click();document.querySelector("#reset-settings").click();return document.querySelector("#settings-dialog").open'), false);
  sizes = await dimensions();
  near(sizes.parameters.width,324);
  near(sizes.bottom.height,190);
  await assertBottomBounds();
  near(sizes.statistics.height,330);
  assert.deepEqual(await statisticsChartHeights(),[220,220,220]);
  for (const key of chartKeys) await resizeStatisticsChart(key,-160);
  assert.deepEqual(await statisticsChartHeights(),[220,220,220],"restored charts cannot shrink further");
  assert.equal(await execute('return document.querySelector("#file-list-panel").dataset.viewMode'), "columns");
  assert.equal(await execute('return Boolean(document.querySelector("#file-list-panel").closest("#file-list-bottom"))'), true);
  assert.deepEqual(await execute('return {file:document.querySelector("#file-status").textContent,count:document.querySelectorAll(".file-list-row").length}'), before);
  const preferences = await execute('return {width:JSON.parse(localStorage.getItem("eraw.appSettings.v1.sidebarWidth")),files:JSON.parse(localStorage.getItem("eraw.appSettings.v1.fileListWidth")),height:JSON.parse(localStorage.getItem("eraw.appSettings.v1.fileListHeight")),statistics:JSON.parse(localStorage.getItem("eraw.statisticsPresentation.v1"))}');
  assert.equal(preferences.width,324);
  assert.equal(preferences.files,280);
  assert.equal(preferences.height,190);
  assert.equal(preferences.statistics.sideWidth,440);
  assert.equal(preferences.statistics.bottomHeight,330);
  await execute('document.querySelector("#statistics-panel [data-stat-action=toggleDockPlacement]").click()');
  near((await dimensions()).statistics.width,440);
  assert.deepEqual(await statisticsChartHeights(),[220,220,220]);
  await waitForStatisticsCharts();
  await execute('document.querySelector("#statistics-panel .statistics-body").scrollTop=0');
  await screenshot("restored-default-dimensions.png");
  for (const key of chartKeys) await resizeStatisticsChart(key,80);
  assert.ok((await statisticsChartHeights()).every(height=>height>220));
  await execute('document.querySelector("#statistics-panel [data-stat-action=close]").click();document.querySelector("#settings-button").click();document.querySelector("#reset-settings").click()');
  await openStatistics();
  assert.deepEqual(await statisticsChartHeights(),[220,220,220],"reset while closed applies on reopening");
  await waitForStatisticsCharts();
  for (const key of chartKeys) await resizeStatisticsChart(key,-160);
  assert.deepEqual(await statisticsChartHeights(),[220,220,220]);
  const mainWindow = await request("GET", `/session/${session}/window`);
  const detachedRoot = "#statistics-window-panel";
  async function selectDetachedStatistics() {
    let handles;
    await waitFor(async()=>{handles=await request("GET",`/session/${session}/window/handles`);return handles.length===2},"detached statistics window");
    await request("POST",`/session/${session}/window`,{handle:handles.find(handle=>handle!==mainWindow)});
    await waitFor(()=>execute('return document.querySelectorAll("#statistics-window-panel canvas").length>=3'),"detached charts");
  }
  await execute('document.querySelector("#statistics-panel [data-stat-action=detach]").click()');
  await selectDetachedStatistics();
  assert.deepEqual(await statisticsChartHeights(detachedRoot),[240,240,240]);
  for (const key of chartKeys) await resizeStatisticsChart(key,80,detachedRoot);
  assert.ok((await statisticsChartHeights(detachedRoot)).every(height=>height>240));
  await request("POST",`/session/${session}/window`,{handle:mainWindow});
  await execute('document.querySelector("#settings-button").click();document.querySelector("#reset-settings").click()');
  await selectDetachedStatistics();
  await waitFor(async()=>JSON.stringify(await statisticsChartHeights(detachedRoot))==="[240,240,240]","reset in live detached window");
  await waitForStatisticsCharts(detachedRoot);
  for (const key of chartKeys) await resizeStatisticsChart(key,-160,detachedRoot);
  assert.deepEqual(await statisticsChartHeights(detachedRoot),[240,240,240]);
  // A format reset is also a one-time operation, even when the view is detached.
  await request("POST", `/session/${session}/window`, { handle: mainWindow });
  await execute(`
    const width = document.getElementById("descriptor-width");
    width.value = "32";
    width.dispatchEvent(new Event("blur"));
  `);
  await waitFor(() => execute('return document.getElementById("frame-total").textContent === "2"'), "format change in main window");
  await selectDetachedStatistics();
  await waitFor(() => execute('return document.querySelector(".statistics-roi-readout")?.textContent.includes("X[0, 31]")'), "new detached statistics dimensions");
  await waitForStatisticsCharts(detachedRoot);
  await execute(`
    const start = document.querySelector('[data-stat-range-chart="histogram"][data-stat-range-edge="start"]');
    start.value = "12";
    start.dispatchEvent(new Event("change", { bubbles: true }));
  `);
  for (const key of chartKeys) await resizeStatisticsChart(key,60,detachedRoot);
  const customizedDetachedHeights = await statisticsChartHeights(detachedRoot);
  assert.ok(customizedDetachedHeights.every(height=>height>240));
  await execute('document.querySelector("#statistics-window-panel [data-stat-action=dock]").click()');
  await request("POST",`/session/${session}/window`,{handle:mainWindow});
  await waitFor(()=>execute('return !document.querySelector("#statistics-dock").hidden'),"redocked statistics");
  await execute('document.querySelector("#statistics-panel [data-stat-action=detach]").click()');
  await selectDetachedStatistics();
  assert.deepEqual(await statisticsChartHeights(detachedRoot),customizedDetachedHeights,"new window does not replay a historical reset");
  assert.equal(await execute('return document.querySelector("[data-stat-range-chart=histogram][data-stat-range-edge=start]").value'), "12", "new window preserves manual range after format reset");
  await request("POST",`/session/${session}/window`,{handle:mainWindow});
  await execute('document.querySelector("#settings-button").click();document.querySelector("#reset-settings").click()');
  await selectDetachedStatistics();
  await waitFor(async()=>JSON.stringify(await statisticsChartHeights(detachedRoot))==="[240,240,240]","second detached reset");
  await execute('document.querySelector("#statistics-window-panel [data-stat-action=dock]").click()');
  await request("POST",`/session/${session}/window`,{handle:mainWindow});
  await waitFor(()=>execute('return !document.querySelector("#statistics-dock").hidden'),"reset redocked statistics");
  assert.deepEqual(await statisticsChartHeights(),[220,220,220]);
  await waitForStatisticsCharts();
  await writeFile(join(output,"statistics-reset-heights.json"),JSON.stringify(await execute('return JSON.parse(localStorage.getItem("eraw.statisticsView.v1")).heights'),null,2));
  await restart([]);
  await execute('document.querySelector("#file-list-button").click()');
  assert.equal(await execute('return Boolean(document.querySelector("#file-list-panel").closest("#file-list-bottom"))'), true);
  near((await dimensions()).bottom.height,190);
  assert.equal(await execute('return document.querySelector("#file-list-panel").dataset.viewMode'), "columns");
  assert.equal(await execute('return document.querySelectorAll(".file-list-row").length'), 0);
  assert.deepEqual(await execute('return JSON.parse(localStorage.getItem("eraw.statisticsView.v1")).heights'),{
    bottom:{histogram:220,row:220,column:220},side:{histogram:220,row:220,column:220},detached:{histogram:240,row:240,column:240}
  });
  console.log("Statistics heights: visible/closed/detached settings reset, minimum pointer drags, no stale reset on window reopening, and restart persistence passed");
  console.log("Layout: button placement, independent visibility, statistics toolbar at minimum width in seven languages/three font sizes, content-sized paired selects at normal sidebar width, native view select, bounded bottom width, full-height sidebars, column-first flow, fitted/manual widths, sort typography, per-position defaults, restart persistence, no saved entries, and immediate reset of all panel dimensions passed");
} catch(error) {
  if(session) {try {await screenshot("layout-failure.png")}catch{}}
  throw error;
} finally {
  if(session){try{await request("DELETE",`/session/${session}`)}catch{}}
  if(driver.pid){try{process.kill(-driver.pid,"SIGTERM")}catch{}}
  await writeFile(join(output,"webdriver-layout.log"), logs);
  await rm(profile,{recursive:true,force:true});
}
