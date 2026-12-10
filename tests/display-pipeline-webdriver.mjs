// Finite native display-pipeline regression; uses the built application, no dev server.
import assert from "node:assert/strict";
import { nativeCaptureScript } from "./ts-module-loader.mjs";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir, homedir } from "node:os";
import { join, resolve } from "node:path";
if (process.platform !== "linux") throw new Error("Linux WebDriver smoke only");
const binary = resolve(process.env.ERAW_TEST_BINARY ?? join(process.env.CARGO_TARGET_DIR ?? "src-tauri/target", "release/eraw"));
const profile = await mkdtemp(join(tmpdir(), "eraw-display-pipeline-"));
const output = resolve(process.env.ERAW_DISPLAY_TEST_OUTPUT ?? "artifacts/linux-smoke/display-pipeline");
await mkdir(output, { recursive: true });
const raw = join(profile, "display.raw"), png = join(output, "preview.png");
const channels = [[30000,60000,45000], [16,32,8], [50000,60000,55000]];
const data = Buffer.alloc(128*128*2*channels.length);
for (let frame=0;frame<channels.length;frame++) for(let y=0;y<128;y++) for(let x=0;x<128;x++) {
  const channel=y%2===0&&x%2===0?0:y%2===1&&x%2===1?2:1;
  data.writeUInt16LE(channels[frame][channel],((frame*128+y)*128+x)*2);
}
await writeFile(raw,data);
const port=Number(process.env.ERAW_DISPLAY_WEBDRIVER_PORT??4510),base="http://127.0.0.1:"+port;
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
async function pixels(changes=[]){
  return asyncScript('const done=arguments[arguments.length-1];for(const [id,value] of arguments[0]){const e=document.getElementById(id);e.value=String(value);e.dispatchEvent(new Event("change",{bubbles:true}));}requestAnimationFrame(()=>{const c=document.querySelector(".raw-canvas"),g=c.getContext("webgl2"),p=new Uint8Array(4);g.readPixels(Math.floor(c.width/2),Math.floor(c.height/2),1,1,g.RGBA,g.UNSIGNED_BYTE,p);done({rgba:Array.from(p),error:g.getError()});})',[changes]);
}
function closeTo(actual,expected,name){assert.equal(actual.error,0,name+" GL error");actual.rgba.forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<=1,name+" "+JSON.stringify(actual.rgba)+" vs "+expected));}

async function verifyShaderPrecision(){
  const source=await readFile(new URL("../src/viewport.ts",import.meta.url),"utf8");
  const shader=name=>source.match(new RegExp("const "+name+" = `([\\s\\S]*?)`;"))[1];
  const results=await execute(`return (${function(vertex,fragment){
    const canvas=document.createElement("canvas");canvas.width=canvas.height=256;
    const gl=canvas.getContext("webgl2",{alpha:true,antialias:false,premultipliedAlpha:false});
    function compile(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
    const p=gl.createProgram();gl.attachShader(p,compile(gl.VERTEX_SHADER,vertex));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));gl.useProgram(p);
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);const attribute=gl.getAttribLocation(p,"a_position");gl.enableVertexAttribArray(attribute);gl.vertexAttribPointer(attribute,2,gl.FLOAT,false,0,0);
    const u=name=>gl.getUniformLocation(p,name);
    gl.uniform4f(u("u_rect"),0,0,256,256);gl.uniform2f(u("u_viewport"),256,256);gl.uniform2f(u("u_camera"),0,0);gl.uniform1f(u("u_zoom"),1);gl.uniform1f(u("u_opacity"),1);gl.uniform3f(u("u_channel_tint"),1,1,1);gl.uniform1i(u("u_texture"),0);gl.uniform1i(u("u_missing_pattern"),2);gl.uniform3f(u("u_missing_color"),18/255,52/255,86/255);
    const results=[],vectors=[[0,255,0,[1,1,1]],[0,1023,0,[1,1,1]],[0,4095,0,[1,1,1]],[0,16383,0,[1,1,1]],[0,65535,0,[1,1,1]],[64,464,0,[1,1,1]],[65534,65535,0,[1,1,1]],[15,8192,0,[1,1,1]],[64,4095,-2,[.5,.25,1]],[0,65535,8,[1,1/16,.01/16]],[0,65535,4,[.125,1,.5]]];
    for(const kind of ["rgb","scalar","cfa"]){
      const rgb=kind==="rgb",stride=rgb?4:2,words=new Uint16Array(65536*stride),texture=gl.createTexture();
      for(let i=0;i<65536;i++){
        if(rgb)words.set([i,(i*1439+307)&65535,(i*3083+509)&65535,255],i*4);
        else words.set([i,255|(kind==="cfa"?(i%4)<<8:0)],i*2);
      }
      gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texImage2D(gl.TEXTURE_2D,0,rgb?gl.RGBA16UI:gl.RG16UI,256,256,0,rgb?gl.RGBA_INTEGER:gl.RG_INTEGER,gl.UNSIGNED_SHORT,words);gl.uniform1i(u("u_rgb_tile"),Number(rgb));
      for(const [black,white,ev,gains] of vectors){
        const span=white-black,neutral=ev===0&&gains.every(g=>g===1);
        gl.uniform2ui(u("u_display_window"),black,span);gl.uniform3fv(u("u_display_gain"),gains.map(g=>g*2**ev));gl.uniform1i(u("u_neutral_mapping"),Number(neutral));gl.viewport(0,0,256,256);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
        const actual=new Uint8Array(65536*4);gl.readPixels(0,0,256,256,gl.RGBA,gl.UNSIGNED_BYTE,actual);let maxError=0;
        for(let i=0;i<65536;i++)for(let c=0;c<3;c++){
          const value=words[i*stride+(rgb?c:0)],signal=Math.max(0,value-black),site=kind==="cfa"?i%4:0;
          const expected=(neutral?Math.floor((Math.min(signal,span)*255+Math.floor(span/2))/span):Math.round(Math.min(255,signal*gains[c]*2**ev*255/span)))*(site===0||site===c+1?1:0);
          const offset=((255-Math.floor(i/256))*256+i%256)*4+c;maxError=Math.max(maxError,Math.abs(expected-actual[offset]));
        }
        if(gl.getError()!==gl.NO_ERROR||maxError>(neutral?0:1))throw Error(JSON.stringify({kind,black,white,ev,gains,maxError}));
        results.push({kind,black,white,ev,neutral,maxError});
      }
      gl.deleteTexture(texture);
    }
    gl.deleteBuffer(buffer);gl.deleteProgram(p);gl.getExtension("WEBGL_lose_context")?.loseContext();return results;
  }.toString()})(...arguments)`,[shader("vertexShaderSource"),shader("fragmentShaderSource")]);
  assert.equal(results.length,33);return results;
}
const cases=[];
try{
  await waitFor(async()=>{try{await request("GET","/status");return true;}catch{return false;}},"driver");
  const created=await request("POST","/session",{capabilities:{alwaysMatch:{browserName:"wry","tauri:options":{application:binary,args:[raw,"--width","128","--height","128","--packing","unpacked16","--bit-depth","16","--cfa","RGGB","--mode","demosaic"]}}}});session=created.sessionId;
  await waitFor(()=>execute('return Boolean(document.querySelector("#presentation-white-balance-red"))'),"UI");await settle();
  const environment=await execute('const g=document.querySelector(".raw-canvas").getContext("webgl2"),d=g.getExtension("WEBGL_debug_renderer_info");return {version:g.getParameter(g.VERSION),renderer:d?g.getParameter(d.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER),vendor:d?g.getParameter(d.UNMASKED_VENDOR_WEBGL):g.getParameter(g.VENDOR)}');
  const precision = await verifyShaderPrecision();
  // A fractional LOD transition must not blend the image with the theme surface.
  await execute('document.getElementById("zoom-status").click();document.getElementById("zoom-input").value="75";document.getElementById("zoom-form").requestSubmit()');
  await settle();
  const blend=await execute('const g=document.querySelector(".raw-canvas").getContext("webgl2");return {source:g.getParameter(g.BLEND_SRC_ALPHA),one:g.ONE,destination:g.getParameter(g.BLEND_DST_ALPHA),expected:g.ONE_MINUS_SRC_ALPHA}');
  assert.equal(blend.source,blend.one);assert.equal(blend.destination,blend.expected);
  for(const theme of ["dark-ocean","light-frost"]){
    await execute('document.getElementById("theme-button").click();Array.from(document.querySelectorAll("[data-theme-value]")).find(e=>e.dataset.themeValue===arguments[0]).click()',[theme]);
    await settle();closeTo(await pixels([["presentation-display-exposure",.1],["presentation-display-exposure",0]]),[117,233,175,255],"opaque fractional LOD "+theme);
  }
  await execute(`document.getElementById("theme-button").click();document.querySelector('[data-theme-value="dark-ocean"]').click();document.getElementById("zoom-status").click();document.getElementById("zoom-input").value="100";document.getElementById("zoom-form").requestSubmit()`);
  await settle();cases.push({name:"opaque fractional LOD across themes",blend});
  // Observe actual application uploads: presentation changes must use existing DN textures.
  await execute('window.__displayUploads=0;const original=WebGL2RenderingContext.prototype.texImage2D;WebGL2RenderingContext.prototype.texImage2D=function(...a){window.__displayUploads++;return original.apply(this,a)}');
  let result=await pixels([["presentation-display-exposure",0.1],["presentation-display-exposure",0]]);
  closeTo(result,[117,233,175,255],"neutral");cases.push({name:"neutral",...result});
  result=await pixels([["presentation-white-balance-red",2],["presentation-white-balance-blue",4]]);
  closeTo(result,[58,58,175,255],"bright WB");cases.push({name:"bright white balance",...result});
  const rawValue=await execute('return window.__TAURI_INTERNALS__.invoke("sample_raw_pixel",{x:0,y:0,frame:0})');assert.equal(rawValue.value,30000);
  result=await pixels([["presentation-display-black-point",10000],["presentation-display-white-point",40000],["presentation-display-exposure",-2]]);
  closeTo(result,[21,27,74,255],"combined mapping");cases.push({name:"combined window WB EV",...result});
  assert.equal(await execute('return window.__displayUploads'),0,"WB/window/EV must not upload or decode new tiles");
  await execute('document.getElementById("next-frame").click()');await settle();
  result=await pixels([["presentation-display-black-point",0],["presentation-display-white-point",65535],["presentation-display-exposure",8]]);
  closeTo(result,[8,8,8,255],"dark precision");cases.push({name:"dark +8EV",...result});
  await execute('document.getElementById("next-frame").click()');await settle();
  result=await pixels([["presentation-white-balance-red",1],["presentation-white-balance-blue",1],["presentation-display-black-point",10000],["presentation-display-white-point",40000],["presentation-display-exposure",-2]]);
  closeTo(result,[85,106,96,255],"highlights above window");cases.push({name:"window highlight recovery",...result});
  // The existing LOD selection and context recovery remain active with integer textures.
  await execute('const c=document.querySelector(".raw-canvas"),g=c.getContext("webgl2");window.__displayLoss=g.getExtension("WEBGL_lose_context");if(window.__displayLoss)window.__displayLoss.loseContext()');
  const contextLoss=await execute('return Boolean(window.__displayLoss)');
  if(contextLoss){await new Promise(r=>setTimeout(r,150));await execute('window.__displayLoss.restoreContext()');await settle();closeTo(await pixels([["presentation-display-exposure",-1.9],["presentation-display-exposure",-2]]),[85,106,96,255],"context restore");}
  // Exercise the production CPU capture module with native IPC and Canvas PNG encoding.
  // Keep the native file chooser out of automated tests.
  await execute(await nativeCaptureScript());
  const preview=await asyncScript(`const done=arguments[arguments.length-1];(async()=>{
    const descriptor={width:128,height:128,packing:"unpacked16",bitDepth:16,endianness:"little",bitAlignment:"lsb",cfa:"RGGB",cfaPhaseX:0,cfaPhaseY:0,rowAlignment:1,rowStride:0,frameAlignment:1,frameStride:0,headerOffset:0};
    const info=await window.__TAURI_INTERNALS__.invoke("open_document",{path:arguments[0],descriptor});
    const snapshot={generation:info.generation,renderRevision:10000,frame:2,imageWidth:128,imageHeight:128,cfa:"RGGB",mode:"demosaic",processing:{demosaicAlgorithm:"bilinear",remosaic:{sameColorReconstruction:false}},displayWindow:{blackPoint:10000,whitePoint:40000},whiteBalance:{red:1,blue:1},displayExposure:-2,channelRendering:"color",missingPixelAppearance:{pattern:"solid",color:"#123456"}};
    const c=await window.__renderFullPreview(snapshot),blob=await new Promise(resolve=>c.toBlob(resolve,"image/png"));
    await window.__TAURI_INTERNALS__.invoke("save_png",{path:arguments[1],png:Array.from(new Uint8Array(await blob.arrayBuffer()))});
    return {width:c.width,height:c.height,rgba:Array.from(c.getContext("2d").getImageData(64,64,1,1).data),error:0};
  })().then(done,e=>done({failure:String(e)}))`,[raw,png]);
  assert.equal(preview.failure,undefined,JSON.stringify(preview));
  assert.equal(preview.width,128);assert.equal(preview.height,128);closeTo(preview,[85,106,96,255],"PNG mapping");cases.push({name:"native full PNG",...preview});
  await writeFile(join(output,"results.json"),JSON.stringify({environment,cases,precision,rawDnUnchanged:true,presentationUploads:0,contextRecovery:contextLoss},null,2));
  console.log(JSON.stringify({passed:cases.length,precisionCases:precision.length,presentationUploads:0,contextRecovery:contextLoss,environment}));
}finally{
  if(session){try{await request("DELETE","/session/"+session);}catch{}}
  if(driver.pid){try{process.kill(-driver.pid,"SIGTERM");}catch{}}
  await writeFile(join(output,"driver.log"),logs);
  if(profile.startsWith(join(tmpdir(),"eraw-display-pipeline-")))await rm(profile,{recursive:true,force:true});
}
