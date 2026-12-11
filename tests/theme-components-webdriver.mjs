// Real Linux WebView theme/state checks; no dev server or application test IPC.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readdir, writeFile, rm } from "node:fs/promises";
import { tmpdir, homedir } from "node:os";
import { join, resolve } from "node:path";
import { closeNativeWindow } from "./webdriver-window.mjs";

if(process.platform!=="linux")throw new Error("Requires Linux WebKitGTK");
const binary=resolve(process.env.ERAW_TEST_BINARY??join(process.env.CARGO_TARGET_DIR??"src-tauri/target","release/eraw"));
const output=resolve(process.env.ERAW_THEME_TEST_OUTPUT??"artifacts/linux-smoke/themes");
await mkdir(output,{recursive:true});
const profile=await mkdtemp(join(tmpdir(),"eraw-theme-components-"));
const raw=join(profile,"theme-frames.raw"),width=192,height=128;
const pixels=Buffer.alloc(width*height*2*2);
for(let frame=0;frame<2;frame++)for(let y=0;y<height;y++)for(let x=0;x<width;x++)pixels.writeUInt16LE((x*17+y*23+frame*71)%4096,((frame*height+y)*width+x)*2);
await writeFile(raw,pixels);
const port=Number(process.env.ERAW_THEME_WEBDRIVER_PORT??4770),base=`http://127.0.0.1:${port}`,deadline=Date.now()+180000;
let session,driver,logs="";
const records=[];
async function request(method,path,body){
 const remaining=deadline-Date.now();if(remaining<=0)throw new Error("Theme WebView deadline exceeded");
 const response=await fetch(base+path,{method,headers:{"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(Math.min(20000,remaining))});
 const json=await response.json();if(!response.ok||typeof json.value?.error==="string")throw new Error(JSON.stringify(json));return json.value;
}
const execute=(script,args=[])=>request("POST",`/session/${session}/execute/sync`,{script,args});
const asyncExecute=(script,args=[])=>request("POST",`/session/${session}/execute/async`,{script,args});
async function waitFor(predicate,label){const until=Math.min(deadline,Date.now()+20000);while(Date.now()<until){if(await predicate())return;await new Promise(resolve=>setTimeout(resolve,80));}throw new Error(`Timed out: ${label}`);}
const click=id=>execute('document.getElementById(arguments[0]).click()',[id]);
const switchWindow=handle=>request("POST",`/session/${session}/window`,{handle});
async function settled(){await asyncExecute('const done=arguments[arguments.length-1];document.fonts.ready.then(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))');}
async function nativeTone(label){return asyncExecute('const done=arguments[arguments.length-1];window.__TAURI_INTERNALS__.invoke("plugin:window|theme",{label:arguments[0]}).then(done,e=>done({unsupported:String(e)}))',[label]);}
async function inspectWindow(handle,label,theme){
 await switchWindow(handle);
 await waitFor(()=>execute('return document.documentElement.dataset.theme===arguments[0]',[theme]),`${label}/${theme}`);await settled();
 let native;await waitFor(async()=>{native=await nativeTone(label);return native===null||native=== (theme.startsWith("light-")?"light":"dark")},`${label} native theme`);
 assert.equal(await execute('return getComputedStyle(document.documentElement).colorScheme'),theme.startsWith("light-")?"light":"dark");
 return native;
}
function composite(foreground,background){const alpha=foreground[3]/255;return foreground.slice(0,3).map((v,i)=>v*alpha+background[i]*(1-alpha));}
function luminance(rgb){const v=rgb.slice(0,3).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});return v[0]*.2126+v[1]*.7152+v[2]*.0722;}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
function readable(fg,bg,label){const value=contrast(fg,bg);assert.ok(value>=4.5,`${label}: ${value.toFixed(2)}:1`);return Number(value.toFixed(2));}
async function screenshot(name){await writeFile(join(output,name),Buffer.from(await request("GET",`/session/${session}/screenshot`),"base64"));}
async function controlStyle(selector){
 return execute('const s=getComputedStyle(document.querySelector(arguments[0])),c=document.createElement("canvas");c.width=c.height=1;const x=c.getContext("2d"),rgba=v=>{x.clearRect(0,0,1,1);x.fillStyle=v;x.fillRect(0,0,1,1);return Array.from(x.getImageData(0,0,1,1).data)};return {color:rgba(s.color),background:rgba(s.backgroundColor),border:rgba(s.borderColor),opacity:Number(s.opacity)}',[selector]);
}
async function hover(selector){
 const point=await execute('const r=document.querySelector(arguments[0]).getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}',[selector]);
 await request("POST",`/session/${session}/actions`,{actions:[{type:"pointer",id:"theme-hover",parameters:{pointerType:"mouse"},actions:[{type:"pointerMove",origin:"viewport",duration:0,...point}]}]});
 await settled();
}

const probeScript=`
 const pixel=document.createElement('canvas');pixel.width=pixel.height=1;const ctx=pixel.getContext('2d');
 const rgba=value=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=value;ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data)};
 const style=(e,pseudo)=>{const s=getComputedStyle(e,pseudo);return {color:rgba(s.color),background:rgba(s.backgroundColor),border:rgba(s.borderTopColor),image:s.backgroundImage,shadow:s.boxShadow,opacity:Number(s.opacity)}};
 const host=document.createElement('div');host.className='modal';host.style.cssText='position:fixed;left:-10000px;visibility:hidden;pointer-events:none';
 host.innerHTML='<p class="export-message error">error</p><p class="export-message warning">warning</p><div class="export-source">source</div><div class="export-field invalid"><span>invalid</span><input value="1"></div><div class="phase-note">phase<strong>strong</strong><span>detail</span></div><progress class="export-progress" value="0.5" max="1"></progress><div class="segmented-control"><button class="active">active</button></div><div class="file-list-menu">menu</div><div class="fatal-error"><h1>error</h1><p>detail</p><small>hint</small></div><footer class="statusbar"><button class="status-warning ok">ok</button><button class="status-warning warning">warning</button><button class="status-warning error">error</button></footer><div class="help-test" style="background:var(--surface-0)"><aside class="help-admonition tip"><header><small>tip</small></header></aside><aside class="help-admonition warning"><header><small>warning</small></header></aside><aside class="help-admonition danger"><header><small>danger</small></header></aside><aside class="help-admonition supplement"><header><small>supplement</small></header></aside></div>';
 document.body.append(host);
 const result={modal:style(host),frame:style(document.querySelector('.frame-strip')),frameInput:style(document.querySelector('.frame-counter input')),frameLabel:style(document.querySelector('.frame-counter span')),next:style(document.querySelector('#next-frame')),first:style(document.querySelector('#first-frame')),thumb:style(document.querySelector('.scroll-thumb')),track:style(document.querySelector('.image-scrollbar')),exportError:style(host.querySelector('.export-message.error')),exportWarning:style(host.querySelector('.export-message.warning')),invalidLabel:style(host.querySelector('.export-field.invalid>span')),invalidInput:style(host.querySelector('.export-field.invalid input')),phase:style(host.querySelector('.phase-note')),phaseStrong:style(host.querySelector('.phase-note strong')),phaseText:style(host.querySelector('.phase-note span')),active:style(host.querySelector('.segmented-control button')),progress:style(host.querySelector('progress'),'::-webkit-progress-bar'),fatal:style(host.querySelector('.fatal-error')),fatalDetail:style(host.querySelector('.fatal-error p')),fatalHint:style(host.querySelector('.fatal-error small')),status:style(host.querySelector('.statusbar')),statusOk:style(host.querySelector('.status-warning.ok')),statusWarning:style(host.querySelector('.status-warning.warning')),statusError:style(host.querySelector('.status-warning.error')),helpBackground:style(host.querySelector('.help-test')),help:Array.from(host.querySelectorAll('.help-admonition'),e=>({surface:style(e),label:style(e.querySelector('small'))})),userColors:[document.querySelector('#presentation-pixel-grid-color').value,document.querySelector('#presentation-missing-pixel-color').value],frameValue:document.querySelector('#frame-input').value};
 host.remove();return result;`;
try{
 driver=spawn(process.env.TAURI_DRIVER??join(homedir(),".cargo/bin/tauri-driver"),["--port",String(port),"--native-port",String(port+1)],{detached:true,env:{...process.env,GDK_BACKEND:"x11",XDG_DATA_HOME:join(profile,"data"),XDG_CONFIG_HOME:join(profile,"config"),XDG_CACHE_HOME:join(profile,"cache"),LANGUAGE:"en_US",LC_ALL:"C.UTF-8"},stdio:["ignore","pipe","pipe"]});
 for(const stream of [driver.stdout,driver.stderr])stream.on("data",data=>{logs+=data});driver.on("error",e=>{logs+=String(e)});
 await waitFor(async()=>{try{await request("GET","/status");return true}catch{return false}},"driver");
 const created=await request("POST","/session",{capabilities:{alwaysMatch:{browserName:"wry","tauri:options":{application:binary,args:[raw,"--width",String(width),"--height",String(height),"--packing","unpacked16","--bit-depth","12","--cfa","RGGB","--mode","demosaic"]}}}});session=created.sessionId;
 await waitFor(()=>execute('return document.querySelector("#frame-total")?.textContent==="2"'),"two-frame preview");
 await request("POST",`/session/${session}/window/rect`,{width:1600,height:1000});
 const main=await request("GET",`/session/${session}/window`);
 await click("settings-button");await execute('document.querySelector("#setting-reduce-motion").checked=true;document.querySelector("#confirm-settings").click()');
 await click("zoom-status");await execute('document.querySelector("#zoom-input").value="800";document.querySelector("#zoom-form").requestSubmit()');
 const userColors=await execute('return [document.querySelector("#presentation-pixel-grid-color").value,document.querySelector("#presentation-missing-pixel-color").value]');
 const themes=await execute('return Array.from(document.querySelectorAll("[data-theme-value]"),e=>e.dataset.themeValue)');assert.equal(themes.length,12);
 await execute('window.dispatchEvent(new KeyboardEvent("keydown",{key:"F1",bubbles:true}))');
 let handles;await waitFor(async()=>{handles=await request("GET",`/session/${session}/window/handles`);return handles.length===2},"help window");const help=handles.find(h=>h!==main);
 await switchWindow(help);await waitFor(()=>execute('return !!document.querySelector(".help-document")'),"help content");
 await switchWindow(main);await execute('document.querySelector("[data-statistics-open]").click()');await waitFor(()=>execute('return !!document.querySelector(".statistics-summary")'),"statistics");await execute('document.querySelector("[data-stat-action=detach]").click()');
 await waitFor(async()=>{handles=await request("GET",`/session/${session}/window/handles`);return handles.length===3},"statistics window");const statistics=handles.find(h=>h!==main&&h!==help);
 const asset=(await readdir("dist/assets")).find(name=>/^statistics-chart-runtime-.*\.js$/.test(name));assert.ok(asset,"built ECharts runtime");
 let baselineSummary;
 for(const theme of themes){
  await switchWindow(main);await execute('document.querySelector("#theme-button").click();document.querySelector(`[data-theme-value="${arguments[0]}"]`).click()',[theme]);
  const nativeMain=await inspectWindow(main,"main",theme);
  // Probe the disabled style without changing frame-navigation behavior.
  const originalDisabled=await execute('const b=document.querySelector("#first-frame"),old=b.disabled;b.disabled=true;return old');
  await settled();
  const values=await execute(probeScript),ratios={};
  await execute('document.querySelector("#first-frame").disabled=arguments[0]',[originalDisabled]);
  assert.equal(values.frameValue,"1");assert.deepEqual(values.userColors,userColors);
  assert.ok(theme.startsWith("light-")?luminance(values.frame.background)>.6:luminance(values.frame.background)<.12,`${theme} frame tone`);
  if (theme === "light-xp-luna") {
    const icons = await execute('return Array.from(document.querySelectorAll(".topbar .icon-button"),e=>({id:e.id,color:getComputedStyle(e).color.match(/[\\d.]+/g).map(Number)}))');
    for (const icon of icons) ratios[`toolbar-${icon.id}`] = readable(icon.color, [0, 84, 227], `${theme}/${icon.id}`);
  }
  ratios.frameInput=readable(values.frameInput.color,values.frameInput.background,`${theme} frame input`);
  ratios.frameLabel=Math.min(...[[0,0,0],[255,255,255]].map(bg=>readable(values.frameLabel.color,composite(values.frame.background,bg),`${theme} frame label`)));
  for(const key of ["exportError","exportWarning","phaseStrong","phaseText","invalidLabel"]){const background=key.startsWith("phase")?values.phase.background:key==="invalidLabel"?values.modal.background:values[key].background;ratios[key]=readable(values[key].color,composite(background,values.modal.background),`${theme}/${key}`)}
  for(const key of ["statusOk","statusWarning","statusError"])ratios[key]=readable(values[key].color,composite(values[key].background,values.status.background),`${theme}/${key}`);
  values.help.forEach((item,i)=>{ratios[`help${i}`]=readable(item.label.color,composite(item.surface.background,values.helpBackground.background),`${theme} help ${i}`)});
  ratios.fatal=readable(values.fatal.color,values.fatal.background,`${theme} fatal`);ratios.fatalDetail=readable(values.fatalDetail.color,values.fatal.background,`${theme} fatal detail`);
  assert.ok(values.first.opacity<values.next.opacity,"disabled frame action differs from enabled");
  assert.ok(values.progress.background[3]>0,"progress track has a defined background");
  if(theme.endsWith("-flat"))assert.equal(values.active.image,"none","flat selected buttons have no gradient");
  await hover("#next-frame");
  const hovered=await controlStyle("#next-frame");
  assert.ok(hovered.background[3]>0,"enabled frame hover is visible");
  ratios.frameHover=readable(hovered.color,composite(hovered.background,composite(values.frame.background,[127,127,127])),`${theme} frame hover`);
  await execute('document.querySelector("#frame-input").focus({preventScroll:true})');await settled();
  assert.equal(await execute('return document.activeElement.id'),"frame-input");
  const focused=await controlStyle("#frame-input");ratios.frameFocus=readable(focused.color,focused.background,`${theme} frame focus`);
  await execute('document.querySelector("#first-frame").disabled=true');await settled();await hover("#first-frame");
  const disabledHover=await controlStyle("#first-frame");assert.equal(disabledHover.background[3],0,"disabled frame action has no active hover fill");
  await execute('document.querySelector("#first-frame").disabled=arguments[0]',[originalDisabled]);
  const thumbSelector=".image-scrollbar.horizontal .scroll-thumb";
  await hover(thumbSelector);const thumbHover=await controlStyle(thumbSelector);
  const thumbPoint=await execute('const r=document.querySelector(arguments[0]).getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}',[thumbSelector]);
  await request("POST",`/session/${session}/actions`,{actions:[{type:"pointer",id:"theme-scrollbar",parameters:{pointerType:"mouse"},actions:[{type:"pointerMove",origin:"viewport",duration:0,...thumbPoint},{type:"pointerDown",button:0}]}]});
  await waitFor(()=>execute('return document.querySelector(arguments[0]).classList.contains("dragging")',[thumbSelector]),"scrollbar drag state");
  const thumbDrag=await controlStyle(thumbSelector);
  await request("POST",`/session/${session}/actions`,{actions:[{type:"pointer",id:"theme-scrollbar",parameters:{pointerType:"mouse"},actions:[{type:"pointerUp",button:0}]}]});
  await waitFor(()=>execute('return !document.querySelector(arguments[0]).classList.contains("dragging")',[thumbSelector]),"scrollbar drag cleanup");
  const nativeHelp=await inspectWindow(help,"help",theme);assert.equal(await execute('return document.querySelectorAll(".help-section:not([hidden])").length'),1);
  const nativeStats=await inspectWindow(statistics,"statistics",theme);await waitFor(()=>execute('return document.querySelectorAll(".statistics-chart canvas").length===3'),"chart paint");
  const currentSummary=await execute('return document.querySelector(".statistics-summary").innerText');baselineSummary??=currentSummary;assert.equal(currentSummary,baselineSummary,"theme keeps original statistics");
  const chartOptions=await asyncExecute(`const done=arguments[arguments.length-1];import(new URL(arguments[0],location.href).href).then(module=>{const runtime=Object.values(module).find(value=>value&&typeof value.getInstanceByDom==='function');if(!runtime)throw Error('missing ECharts API');const chart=runtime.getInstanceByDom(document.querySelector('[data-stat-chart=histogram]'));if(!chart)throw Error('missing chart instance');const option=chart.getOption();done({zoom:option.dataZoom.filter(item=>item.type==='slider').map(item=>({fill:item.fillerColor,background:item.backgroundColor,line:item.dataBackground.lineStyle.color,selected:item.selectedDataBackground.lineStyle.color,handle:item.moveHandleStyle.color,brush:item.brushStyle.color,emphasis:item.emphasis.moveHandleStyle.color})),pointer:option.tooltip[0].axisPointer.label})}).catch(e=>done({failure:String(e)}));`,[`assets/${asset}`]);
  assert.ok(!chartOptions.failure,chartOptions.failure);assert.equal(chartOptions.zoom.length,2);
  assert.ok(chartOptions.zoom.every(item=>Object.values(item).every(value=>typeof value==='string'&&!value.includes('NaN'))),"all chart slider states have valid palette colors");
  const pointerColors=await execute('const c=document.createElement("canvas");c.width=c.height=1;const x=c.getContext("2d");const rgba=v=>{x.clearRect(0,0,1,1);x.fillStyle=v;x.fillRect(0,0,1,1);return Array.from(x.getImageData(0,0,1,1).data)};return [rgba(arguments[0]),rgba(arguments[1])]',[chartOptions.pointer.color,chartOptions.pointer.backgroundColor]);
  ratios.axisPointer=readable(pointerColors[0],pointerColors[1],`${theme} axis pointer`);
  const fillAlphas=await execute('const c=document.createElement("canvas");c.width=c.height=1;const x=c.getContext("2d");return arguments[0].map(color=>{x.clearRect(0,0,1,1);x.fillStyle=color;x.fillRect(0,0,1,1);return x.getImageData(0,0,1,1).data[3]})',[chartOptions.zoom.map(item=>item.fill)]);
  assert.ok(fillAlphas.every(alpha=>alpha>0&&alpha<255),"slider selection leaves its data shadow visible");
  records.push({theme,states:{hovered,focused,disabledHover,thumbHover,thumbDrag},native:{main:nativeMain,help:nativeHelp,statistics:nativeStats},ratios,values,chartOptions});
  await switchWindow(main);await screenshot(`theme-${theme}.png`);
 }
 await closeNativeWindow({label:"statistics",mainWindow:main,session,request,execute,waitFor});
 await closeNativeWindow({label:"help",mainWindow:main,session,request,execute,waitFor});
 const menuCases = [];
 await switchWindow(main);
 await click("settings-button");
 await execute('document.querySelector("#setting-font-size").value="extraLarge";document.querySelector("#confirm-settings").click()');
 for (const width of [960, 1600]) {
  await request("POST", `/session/${session}/window/rect`, {width, height:width===960?640:1000});
  for (const locale of ["en", "zh-CN", "zh-TW", "ja", "es", "fr", "de"]) {
   await click("language-button");
   await execute('document.querySelector(`[data-language-value="${arguments[0]}"]`).click()', [locale]);
   for (const theme of ["light-vista-aero", "dark-vista-aero", "light-xp-luna"]) {
    await click("theme-button");await execute('document.querySelector(`[data-theme-value="${arguments[0]}"]`).click()', [theme]);
    await settled();await click("theme-button");await settled();
    const labels = await execute('return Array.from(document.querySelectorAll(arguments[0]),button=>{button.scrollIntoView({block:"nearest"});const label=button.querySelector("strong"),r=label.getBoundingClientRect(),b=button.getBoundingClientRect(),menu=document.querySelector(".theme-popover").getBoundingClientRect();return {text:label.textContent,full:label.scrollWidth<=label.clientWidth+1&&label.scrollHeight<=label.clientHeight+1,inside:r.left>=b.left&&r.right<=b.right&&r.top>=b.top&&r.bottom<=b.bottom,accessible:b.top>=menu.top&&b.bottom<=menu.bottom,viewport:innerWidth,menuLeft:menu.left,menuRight:menu.right,menuInside:menu.left>=-1&&menu.right<=innerWidth+1&&menu.top>=-1&&menu.bottom<=innerHeight+1}})', ['[data-theme-value$="-vista-aero"], [data-theme-value="light-xp-luna"]']);
    assert.ok(labels.length===3&&labels.every(label=>label.full&&label.inside&&label.accessible&&label.menuInside), JSON.stringify({width,locale,theme,labels}));
    menuCases.push({width,locale,theme,labels});
    if (locale==="de" && theme==="light-xp-luna") await screenshot(`theme-menu-${width}-de-luna.png`);
    await click("theme-button");
   }
  }
 }
 await writeFile(join(output, "menu-layout.json"), JSON.stringify(menuCases,null,2));
 console.log(`Retro theme menus: ${menuCases.length} large-font/language/window cases keep complete, accessible labels.`);
 console.log(`Native themes: ${records.length} palettes, frame/semantic/help contrast, flat states, progress, chart controls, original statistics and ${records.length * 3} CSS/native window states passed.`);
}catch(error){if(session)try{await screenshot("failure.png")}catch{}throw error;}
finally{
 if(session)try{await request("DELETE",`/session/${session}`)}catch{}
 if(driver?.pid)try{process.kill(-driver.pid,"SIGTERM")}catch{}
 await writeFile(join(output,"theme-components.json"),JSON.stringify(records,null,2));await writeFile(join(output,"webdriver.log"),logs);await rm(profile,{recursive:true,force:true});
}