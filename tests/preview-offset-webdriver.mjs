// Finite native display-pipeline regression; uses the built application, no dev server.
import assert from "node:assert/strict";
import { nativeCaptureScript } from "./ts-module-loader.mjs";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir, homedir } from "node:os";
import { join, resolve } from "node:path";
if (process.platform !== "linux") throw new Error("Linux WebDriver smoke only");
const binary = resolve(process.env.ERAW_TEST_BINARY ?? join(process.env.CARGO_TARGET_DIR ?? "src-tauri/target", "release/eraw"));
const profile = await mkdtemp(join(tmpdir(), "eraw-preview-offset-"));
const output = resolve(process.env.ERAW_OFFSET_TEST_OUTPUT ?? "artifacts/linux-smoke/preview-offset");
await mkdir(output, { recursive: true });
const raw=join(profile,"offset.raw"),second=join(profile,"second.raw"),png=join(output,"offset-preview.png");
const channels=[[164,264,114],[200,300,150]],data=Buffer.alloc(128*128*2*2);
for(let frame=0;frame<2;frame++)for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  const cx=Math.floor(x/2)%2,cy=Math.floor(y/2)%2,channel=cx===0&&cy===0?0:cx===1&&cy===1?2:1;
  data.writeUInt16LE(channels[frame][channel],((frame*128+y)*128+x)*2);
}
await writeFile(raw,data);await writeFile(second,data);
const port=Number(process.env.ERAW_OFFSET_WEBDRIVER_PORT??4560),base="http://127.0.0.1:"+port;
const deadline=Date.now()+180000;
let session,logs="";
const driver=spawn(process.env.TAURI_DRIVER??join(homedir(),".cargo/bin/tauri-driver"),["--port",String(port),"--native-port",String(port+1)],{
  detached:true,env:{...process.env,XDG_DATA_HOME:join(profile,"data"),XDG_CONFIG_HOME:join(profile,"config"),XDG_CACHE_HOME:join(profile,"cache"),LANGUAGE:"en_US",LC_ALL:"C.UTF-8"},stdio:["ignore","pipe","pipe"]});
driver.stdout.on("data",d=>logs+=d);driver.stderr.on("data",d=>logs+=d);
async function request(method,path,body){
  if(Date.now()>deadline)throw Error("Display regression deadline exceeded");
  const r=await fetch(base+path,{method,headers:{"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
  const result=await r.json();if(!r.ok||result.value?.error)throw Error(JSON.stringify(result));return result.value;
}
const execute=(script,args=[])=>request("POST","/session/"+session+"/execute/sync",{script,args});
const asyncScript=(script,args=[])=>request("POST","/session/"+session+"/execute/async",{script,args});
async function waitFor(check,name){const end=Math.min(deadline,Date.now()+20000);while(Date.now()<end){if(await check())return;await new Promise(r=>setTimeout(r,80));}throw Error("Timed out: "+name);}
async function settle(){await asyncScript('const done=arguments[arguments.length-1];let stable=0;const check=()=>{stable=/[1-9][0-9]* tiles.*0 loading/.test(document.querySelector("#render-status").textContent)?stable+1:0;if(stable>=4)done(true);else requestAnimationFrame(check)};requestAnimationFrame(check)');}
async function edit(id,value){await execute('const e=document.getElementById(arguments[0]);e.value=String(arguments[1]);e.dispatchEvent(new Event("change",{bubbles:true}))',[id,value]);}
async function readPixelsInFrame(changes=[]){
  return asyncScript('const done=arguments[arguments.length-1];for(const [id,value] of arguments[0]){const e=document.getElementById(id);e.value=String(value);e.dispatchEvent(new Event("change",{bubbles:true}));}requestAnimationFrame(()=>{const c=document.querySelector(".raw-canvas"),g=c.getContext("webgl2"),p=new Uint8Array(4);g.readPixels(Math.floor(c.width/2),Math.floor(c.height/2),1,1,g.RGBA,g.UNSIGNED_BYTE,p);done({rgba:Array.from(p),error:g.getError()});})',[changes]);
}
function closeTo(actual,expected,name){assert.equal(actual.error,0,name+" GL error");actual.rgba.forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<=1,name+" "+JSON.stringify(actual.rgba)+" vs "+expected));}


async function pixels(changes=[]) {
 await execute('for(const [id,value] of arguments[0]){const e=document.getElementById(id);e.value=String(value);e.dispatchEvent(new Event("change",{bubbles:true}));}',[changes]);
 await settle();
 const ev=await execute('return Number(document.getElementById("presentation-display-exposure").value)');
 return readPixelsInFrame([["presentation-display-exposure",ev===8?7.9:ev+.1],["presentation-display-exposure",ev]]);
}
const value=()=>execute('return document.getElementById("processing-preview-offset").value');
const gains=()=>execute('return ["red","blue"].map(c=>document.getElementById("presentation-white-balance-"+c).value)');
const descriptor={width:128,height:128,packing:"unpacked16",bitDepth:10,endianness:"little",bitAlignment:"lsb",cfa:"QRGGB",cfaPhaseX:0,cfaPhaseY:0,rowAlignment:1,rowStride:0,frameAlignment:1,frameStride:0,headerOffset:0};
const processing={demosaicAlgorithm:"bilinear",remosaic:{sameColorReconstruction:false}};
let exportRevision=0;
const exported={};
async function dataExports(label){
 for(const target of ["originalCfa","remosaic","demosaic"]){
  const path=join(profile,label+"-"+target+".raw");
  const result=await execute(`const doneId=window.__TAURI_INTERNALS__.transformCallback(()=>{},false);
    return window.__TAURI_INTERNALS__.invoke("export_document",{request:arguments[0],exportRevision:arguments[1],onProgress:"__CHANNEL__:"+doneId}).finally(()=>window.__TAURI_INTERNALS__.unregisterCallback(doneId))`,[{
    path,sourcePath:raw,sourceGeneration:1,sourceDescriptor:descriptor,target,processing,currentFrame:0,
    cropX:0,cropY:0,cropWidth:128,cropHeight:128,packing:"unpacked16",bitDepth:10,endianness:"little",bitAlignment:"lsb",rowAlignment:1,frameAlignment:1,valueMapping:"preserve",missingPixelFill:{mono:0,red:0,greenBlue:0,greenRed:0,blue:0}
   },++exportRevision]);
  const bytes=await readFile(path),sha256=createHash("sha256").update(bytes).digest("hex");
  if(label==="zero")exported[target]={bytes:bytes.length,sha256};else assert.equal(sha256,exported[target].sha256,target+" must ignore preview offset");
  assert.equal(result.bytesWritten,bytes.length);
 }
}
const sourceStatistics=()=>execute('return window.__TAURI_INTERNALS__.invoke("analyze_raw_image",{request:{generation:1,analysisRevision:0,frame:0,roi:null}})');
async function autoBalance(){await execute('document.getElementById("auto-white-balance").click()');await waitFor(()=>execute('return !document.getElementById("auto-white-balance").disabled'),"white-balance completion");}
const cases=[];
try{
 await waitFor(async()=>{try{await request("GET","/status");return true;}catch{return false;}},"driver");
 const start=async()=>{
  const created=await request("POST","/session",{capabilities:{alwaysMatch:{browserName:"wry","tauri:options":{application:binary,args:[raw,second,"--width","128","--height","128","--packing","unpacked16","--bit-depth","10","--cfa","QRGGB","--mode","demosaic"]}}}});session=created.sessionId;
  await waitFor(()=>execute('return Boolean(document.getElementById("processing-preview-offset"))'),"offset UI");await settle();
 };
 await start();assert.equal(await value(),"0");
 assert.deepEqual(await execute('const r=document.querySelector(".preview-offset-row");return {inputs:r.querySelectorAll("input").length,buttons:r.querySelectorAll("button").length}'),{inputs:1,buttons:0});
 const originalStats=await sourceStatistics();await dataExports("zero");
 closeTo(await pixels([["presentation-display-exposure",.1],["presentation-display-exposure",0]]),[41,66,28,255],"zero offset");
 closeTo(await pixels([["processing-preview-offset",-64]]),[25,50,12,255],"negative offset");await settle();
 assert.deepEqual(await sourceStatistics(),originalStats);
 const inspected=await execute('return window.__TAURI_INTERNALS__.invoke("inspect_raw_pixels",{request:{generation:1,frame:0,x:0,y:0,width:1,height:1,mode:"demosaic",processing:arguments[0],previewOffset:-64}}).then(r=>{const a=r instanceof Uint8Array?r:new Uint8Array(r),v=new DataView(a.buffer,a.byteOffset,a.byteLength);return {original:v.getUint16(2,true),rgb:[4,6,8].map(i=>v.getUint16(i,true))}})',[processing]);
 assert.deepEqual(inspected,{original:164,rgb:[100,200,50]});
 await dataExports("negative");
 await autoBalance();assert.deepEqual(await gains(),["2.000","4.000"]);
 cases.push("bias precedes reconstruction and white-balance estimation; original DN retained");
 await execute('document.getElementById("reset-white-balance").click()');
 assert.equal(await value(),"-64");
 closeTo(await pixels([["processing-preview-offset",64]]),[57,82,44,255],"positive offset");await settle();
 assert.deepEqual(await sourceStatistics(),originalStats);await dataExports("positive");
 await autoBalance();assert.deepEqual(await gains(),["1.439","1.843"]);
 cases.push("source statistics and all three data exports unchanged for positive/negative offsets");
 await execute('document.querySelector("[data-statistics-open]").click()');
 await waitFor(()=>execute('return Boolean(document.querySelector(".statistics-summary"))'),"source statistics panel");
 const statsText=await execute('return document.querySelector(".statistics-summary").textContent');
 await edit("processing-preview-offset",-32);await settle();
 assert.equal(await execute('return document.querySelector(".statistics-summary").textContent'),statsText);
 cases.push("visible source statistics do not change with offset");
 await execute('document.getElementById("reset-white-balance").click();document.getElementById("reset-display-adjustment").click()');
 closeTo(await pixels([["processing-preview-offset",-65535]]),[0,0,0,255],"lower clipping");
 closeTo(await pixels([["processing-preview-offset",65535]]),[255,255,255,255],"upper clipping");
 await edit("processing-preview-offset","");assert.equal(await value(),"65535");
 closeTo(await pixels([["processing-preview-offset",0]]),[41,66,28,255],"enter zero restores source preview");assert.equal(await value(),"0");
 await execute('const e=document.getElementById("processing-preview-offset");e.value="-63.9";e.focus()');
 await request("POST","/session/"+session+"/actions",{actions:[{type:"key",id:"offset-key",actions:[{type:"keyDown",value:"\uE007"},{type:"keyUp",value:"\uE007"}]}]});
 assert.equal(await value(),"-63");
 await edit("processing-preview-offset",-64);await settle();
 await execute('document.getElementById("auto-normalize-display").click()');
 await waitFor(()=>execute('return !document.getElementById("auto-normalize-display").disabled'),"auto range");
 assert.deepEqual(await execute('return ["black-point","white-point"].map(k=>document.getElementById("presentation-display-"+k).value)'),["50","200"]);
 await execute('document.getElementById("reset-display-adjustment").click()');assert.equal(await value(),"-64");
 await execute('document.getElementById("auto-normalize-display").click();const e=document.getElementById("processing-preview-offset");e.value="-32";e.dispatchEvent(new Event("change",{bubbles:true}))');
 await new Promise(r=>setTimeout(r,120));
 assert.deepEqual(await execute('return ["black-point","white-point"].map(k=>document.getElementById("presentation-display-"+k).value)'),["0","1023"]);
 await execute('document.getElementById("auto-white-balance").click();const e=document.getElementById("processing-preview-offset");e.value="-64";e.dispatchEvent(new Event("change",{bubbles:true}))');
 await new Promise(r=>setTimeout(r,120));assert.deepEqual(await gains(),["1.000","1.000"]);
 cases.push("input normalization, Enter, zero clear, independent display resets and late estimate cancellation");
 await execute('document.getElementById("next-frame").click()');await settle();assert.equal(await value(),"-64");
 await execute('document.querySelectorAll(".file-list-row")[1].dispatchEvent(new MouseEvent("dblclick",{bubbles:true}))');
 await waitFor(()=>execute('return document.getElementById("file-status").textContent===arguments[0]',[second]),"second file");await settle();assert.equal(await value(),"-64");
 await execute('document.getElementById("open-button").click()');await waitFor(()=>execute('return document.getElementById("frame-total").textContent==="0"'),"close");assert.equal(await value(),"-64");
 await execute('document.querySelectorAll(".file-list-row")[0].dispatchEvent(new MouseEvent("dblclick",{bubbles:true}))');
 await waitFor(()=>execute('return document.getElementById("file-status").textContent===arguments[0]',[raw]),"reopen");await settle();assert.equal(await value(),"-64");
 await edit("descriptor-cfa","MONO");await waitFor(()=>execute('return document.getElementById("demosaic-processing-row").hidden'),"MONO processing");await settle();
 assert.equal(await execute('return document.getElementById("image-processing-section").hidden||document.getElementById("processing-preview-offset").disabled'),false);
 closeTo(await pixels([["processing-preview-offset",-65535]]),[0,0,0,255],"MONO offset");
 await edit("processing-preview-offset",-64);await edit("descriptor-cfa","QRGGB");
 await waitFor(()=>execute('return !document.getElementById("demosaic-processing-row").hidden'),"color processing");await execute('document.getElementById("demosaic-mode").click()');await settle();assert.equal(await value(),"-64");
 cases.push("file/frame/close/reopen/CFA persistence and MONO availability");
 await execute(await nativeCaptureScript());
 const captured=await asyncScript(`const done=arguments[arguments.length-1];(async()=>{
 const info=await window.__TAURI_INTERNALS__.invoke("open_document",{path:arguments[0],descriptor:arguments[1]});
 const snapshot={generation:info.generation,renderRevision:100000,frame:0,imageWidth:128,imageHeight:128,cfa:"QRGGB",mode:"demosaic",processing:arguments[2],previewOffset:-64,displayWindow:{blackPoint:0,whitePoint:1023},whiteBalance:{red:1,blue:1},displayExposure:0,channelRendering:"color",missingPixelAppearance:{pattern:"solid",color:"#123456"}};
 const c=await window.__renderFullPreview(snapshot),blob=await new Promise(r=>c.toBlob(r,"image/png"));await window.__TAURI_INTERNALS__.invoke("save_png",{path:arguments[3],png:Array.from(new Uint8Array(await blob.arrayBuffer()))});
 return {rgba:Array.from(c.getContext("2d").getImageData(64,64,1,1).data),error:0};})().then(done,e=>done({failure:String(e)}));`,[raw,descriptor,processing,png]);
 assert.equal(captured.failure,undefined,JSON.stringify(captured));closeTo(captured,[25,50,12,255],"full preview PNG");
 cases.push("production full-preview PNG includes offset through native IPC");
 await request("DELETE","/session/"+session);session=undefined;await start();assert.equal(await value(),"0");
 cases.push("restart resets offset to zero");
 await writeFile(join(output,"results.json"),JSON.stringify({cases,exports:exported,inspection:inspected,sourceStatisticsUnchanged:true},null,2));
 console.log(JSON.stringify({passed:cases.length,dataExportsUnchanged:true,sourceStatisticsUnchanged:true}));
}catch(error){
 try{if(session){await writeFile(join(output,"failure.png"),Buffer.from(await request("GET","/session/"+session+"/screenshot"),"base64"));await writeFile(join(output,"failure.json"),JSON.stringify(await execute('return {offset:document.getElementById("processing-preview-offset")?.value,gains:["red","blue"].map(c=>document.getElementById("presentation-white-balance-"+c)?.value),toast:document.getElementById("toast")?.textContent,render:document.getElementById("render-status")?.textContent,body:document.body.innerText.slice(-3000)}'),null,2));}}catch{}
 throw error;
}finally{
 if(session){try{await request("DELETE","/session/"+session);}catch{}}
 if(driver.pid){try{process.kill(-driver.pid,"SIGTERM");}catch{}}
 await writeFile(join(output,"driver.log"),logs);
 if(profile.startsWith(join(tmpdir(),"eraw-preview-offset-")))await rm(profile,{recursive:true,force:true});
}
