import { closeNativeWindow } from "./webdriver-window.mjs";
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir,homedir} from 'node:os';
import {resolve,join} from 'node:path';
if(process.platform!=='linux')throw Error('Requires Linux WebKitGTK');
const output=resolve(process.env.ERAW_HELP_TEST_OUTPUT??'artifacts/linux-smoke/help');
await mkdir(output,{recursive:true});
const binary=resolve(process.env.ERAW_TEST_BINARY??join(process.env.CARGO_TARGET_DIR??'src-tauri/target','release/eraw'));
const port=Number(process.env.ERAW_HELP_WEBDRIVER_PORT??4460),base=`http://127.0.0.1:${port}`;
let session,logs='';
let driver;
async function request(method,path,body){const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});const json=await response.json();if(!response.ok||json.value?.error)throw Error(JSON.stringify(json));return json.value;}
const execute=(script,args=[])=>request('POST',`/session/${session}/execute/sync`,{script,args});
async function waitFor(predicate,label){const deadline=Date.now()+20000;while(Date.now()<deadline){if(await predicate())return;await new Promise(r=>setTimeout(r,100))}throw Error(label);}
const shot=async name=>writeFile(join(output,`${name}.png`),Buffer.from(await request('GET',`/session/${session}/screenshot`),'base64'));
const metrics=()=>execute(`const section=document.querySelector('.help-section:not([hidden])'),header=section?.querySelector('h1');const box=e=>{const r=e?.getBoundingClientRect();return r?{x:r.x,y:r.y,w:r.width,h:r.height,scrollTop:e.scrollTop,scrollLeft:e.scrollLeft,scrollHeight:e.scrollHeight,scrollWidth:e.scrollWidth}:null};return {locale:document.documentElement.lang,active:section?.id,title:header?.textContent,window:[innerWidth,innerHeight],html:box(document.documentElement),body:box(document.body),app:box(document.querySelector('#app')),main:box(document.querySelector('main')),article:box(document.querySelector('.help-document')),nav:box(document.querySelector('.help-sidebar nav')),header:box(header),section:box(section),text:section?.innerText.slice(0,180),fatal:document.querySelector('.fatal-error')?.innerText,fonts:document.fonts.status}`);
// Check actual catalog text against installed system fonts. document.fonts.ready alone
// succeeds even when a fallback font only paints missing-glyph boxes.
const fontRows=execFileSync('fc-list',['--format','%{file}\t%{charset}\n'],{encoding:'utf8',maxBuffer:8*1024*1024}).trim().split('\n').filter(Boolean);
assert.ok(fontRows.length>0,'system fonts are installed');
assert.ok(fontRows.every(row=>!row.startsWith('/mnt/c/')&&!row.startsWith('/mnt/d/')),'do not mask Linux font coverage with Windows/workspace fonts');
const intervals=fontRows.flatMap(row=>row.slice(row.indexOf('\t')+1).split(/\s+/).filter(Boolean).map(range=>{const [start,end]=range.split('-');return [parseInt(start,16),parseInt(end??start,16)];})).sort((a,b)=>a[0]-b[0]);
const ranges=[];
for(const range of intervals){const last=ranges.at(-1);if(last&&range[0]<=last[1]+1)last[1]=Math.max(last[1],range[1]);else ranges.push([...range]);}
function supported(code){let low=0,high=ranges.length-1;while(low<=high){const mid=(low+high)>>1,[start,end]=ranges[mid];if(code<start)high=mid-1;else if(code>end)low=mid+1;else return true;}return false;}
const fontReports=[],records=[];
async function checkGlyphs(label,text){
 const chars=[...new Set([...text].filter(char=>/[\p{L}\p{M}\p{N}\p{P}\p{S}]/u.test(char)))];
 const missing=chars.filter(char=>!supported(char.codePointAt(0))).map(char=>`${char} U+${char.codePointAt(0).toString(16).toUpperCase()}`);
 fontReports.push({label,characters:chars.length,missing});
 assert.deepEqual(missing,[],`${label}: install Linux fonts via scripts/setup-linux.sh deps`);
}
async function settled(){
 await execute('window.__helpPaintReady=false;document.fonts.ready.then(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{window.__helpPaintReady=true})))');
 await waitFor(()=>execute('return window.__helpPaintReady===true'),'font/layout paint');
}
function assertVisible(r){
 assert.equal(r.fatal,null,'startup did not fail');
 assert.ok(r.title&&r.text.length>80,'a populated active page exists');
 assert.equal(r.main.y,0,'manual remains in the viewport');
 assert.equal(r.app.scrollTop,0,'only the article/nav scroll');
 assert.ok(r.article.w>0&&r.article.h>0&&r.article.y<r.window[1],'article is visible');
 assert.ok(r.header.y>=r.article.y&&r.header.y<r.window[1]&&r.header.x>=r.article.x&&r.header.x<r.window[0],'active heading is actually on screen');
}
const profile=await mkdtemp(join(tmpdir(),'eraw-help-localization-'));
try{
 driver=spawn(process.env.TAURI_DRIVER??join(homedir(),'.cargo/bin/tauri-driver'),['--port',String(port),'--native-port',String(port+1)],{detached:true,env:{...process.env,XDG_DATA_HOME:join(profile,'data'),XDG_CONFIG_HOME:join(profile,'config'),XDG_CACHE_HOME:join(profile,'cache'),LANGUAGE:'en_US',LC_ALL:'C.UTF-8'},stdio:['ignore','pipe','pipe']});
 for(const stream of [driver.stdout,driver.stderr])stream.on('data',data=>logs+=data);
 driver.on('error',error=>logs+=String(error));
 await waitFor(async()=>{try{await request('GET','/status');return true}catch{return false}},'driver');
 const created=await request('POST','/session',{capabilities:{alwaysMatch:{browserName:'wry','tauri:options':{application:binary}}}});session=created.sessionId;
 await waitFor(()=>execute('return !!document.querySelector("#language-button")'),'main');
 const main=await request('GET',`/session/${session}/window`);
 async function language(locale){await execute('document.querySelector("#language-button").click();document.querySelector(`[data-language-value="${arguments[0]}"]`).click()',[locale]);}
 async function openHelp(){
  await execute('window.dispatchEvent(new KeyboardEvent("keydown",{key:"F1",bubbles:true}))');
  let handles;await waitFor(async()=>{handles=await request('GET',`/session/${session}/window/handles`);return handles.length===2},'single help window');
  const handle=handles.find(h=>h!==main);await request('POST',`/session/${session}/window`,{handle});
  await waitFor(()=>execute('return document.querySelectorAll(".help-section").length===20||!!document.querySelector(".fatal-error")'),'manual startup');
  await settled();return handle;
 }
 let help;
 for(const locale of ['en','zh-CN','zh-TW','ja','es','fr','de']){
  await request('POST',`/session/${session}/window`,{handle:main});await language(locale);
  await checkGlyphs(`main/${locale}`,await execute('return document.body.innerText'));
  help=await openHelp();
  assert.equal(await execute('return document.documentElement.lang'),locale);
  assert.equal(await execute('return new URLSearchParams(location.search).get("lang")'),locale,'initial language arrives with the URL');
  await checkGlyphs(`manual/${locale}`,await execute('return document.querySelector(".help-window").textContent'));
  await execute('window.__helpErrors=[];addEventListener("error",e=>window.__helpErrors.push(e.message));addEventListener("unhandledrejection",e=>window.__helpErrors.push(String(e.reason)))');
  for(const target of ['pipeline','preview-offset','white-balance','display-exposure','rendering']){
   await execute('document.querySelector(`.help-section:not([hidden]) [data-help-target="${arguments[0]}"]`).click()',[target]);
   await settled();const linked={crossLink:true,...await metrics()};records.push(linked);assertVisible(linked);assert.equal(linked.active,target);
  }
  const ids=await execute('return Array.from(document.querySelectorAll("[data-help-section]"),e=>e.dataset.helpSection)');
  assert.equal(ids.length,20);
  for(const size of [{width:1120,height:780},{width:780,height:560}]){
   await request('POST',`/session/${session}/window/rect`,size);
   for(const id of [...ids,'start']){
    await execute('document.querySelector(`[data-help-section="${arguments[0]}"]`).click()',[id]);await settled();
    const r={locale,size,...await metrics()};records.push(r);assertVisible(r);
    assert.equal(r.active,id);
    if(id==='display-range')assert.ok(await execute('return document.querySelector("#display-range").textContent.includes("0≤L<U≤F")'),'the inequality is visible text');
    assert.equal(await execute('return document.querySelectorAll(".help-section:not([hidden])").length'),1);
    if((['pipeline','preview-offset','display-range','white-balance','display-exposure','rendering'].includes(id))&&size.width===1120)await shot(`${locale}-${id}`);
    // A page change must reset a previous long article's scroll.
    await execute('const article=document.querySelector(".help-document");article.scrollTop=article.scrollHeight');
   }
  }
  assert.deepEqual(await execute('return window.__helpErrors'),[]);
  await closeNativeWindow({ label: "help", mainWindow: main, session, request, execute, waitFor });
 }
 // Keep one window open while the main UI changes language/theme. Its current
 // page and visibility must survive rebuilding the localized catalog.
 await request('POST',`/session/${session}/window`,{handle:main});help=await openHelp();
 await execute('document.querySelector("[data-help-section=white-balance]").click()');
 for(const locale of ['ja','zh-TW','fr','zh-CN','de','es','en']){
  await request('POST',`/session/${session}/window`,{handle:main});await language(locale);
  await execute('document.querySelector("#theme-button").click();document.querySelector("[data-theme-value=light-frost]").click()');
  await request('POST',`/session/${session}/window`,{handle:help});
  await waitFor(()=>execute('return document.documentElement.lang===arguments[0]&&document.documentElement.dataset.theme==="light-frost"',[locale]),'language/theme state');
  await settled();const r={liveSync:true,...await metrics()};records.push(r);assertVisible(r);assert.equal(r.active,'white-balance');
 }
 await shot('en-light-white-balance');
 await closeNativeWindow({ label: "help", mainWindow: main, session, request, execute, waitFor });
 console.log(`Linux system-font coverage: ${fontReports.length} UI/manual catalogs; ${records.length} visible-page cases, seven fresh help windows, all 20 articles, minimum window and live language/theme sync passed.`);
}finally{
 await writeFile(join(output,'metrics.json'),JSON.stringify(records,null,2));
 await writeFile(join(output,'font-coverage.json'),JSON.stringify({files:fontRows.map(row=>row.split('\t')[0]),catalogs:fontReports},null,2));
 if(session){try{await request('DELETE',`/session/${session}`)}catch{}}
 if(driver?.pid){try{process.kill(-driver.pid,'SIGTERM')}catch{}}
 await writeFile(join(output,'webdriver.log'),logs);
 await rm(profile,{recursive:true,force:true});
}