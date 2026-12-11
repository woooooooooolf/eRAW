import assert from "node:assert/strict";
import test from "node:test";
import { loadTsModule } from "./ts-module-loader.mjs";
const pipeline = await loadTsModule("display-pipeline");
const balance = await loadTsModule("display-white-balance");
const display = await loadTsModule("display-adjustment");
const capture = await loadTsModule("image-capture", { "./api": "export function renderTile(){}" });
const neutral = { red: 1, blue: 1 };

test("final neutral mapping preserves legacy bytes for every u16 value and multiple windows", () => {
  for (const [blackPoint, whitePoint] of [[0,255],[0,1023],[0,4095],[0,16383],[0,65535],[64,464],[65534,65535],[15,8192]]) {
    const span = whitePoint - blackPoint;
    const mapping = pipeline.displayMapping({blackPoint,whitePoint}, 0, neutral, "RGGB", "demosaic");
    for (let dn = 0; dn <= 65535; dn++) {
      const expected = Math.floor((Math.max(0,Math.min(span,dn-blackPoint))*255+Math.floor(span/2))/span);
      assert.equal(pipeline.displayByte(dn, 0, mapping), expected);
    }
  }
});

test("gain-only headroom preserves color ratios consistently across RGB views and ignores scene content", () => {
  for (const [red,blue] of [[1,1],[2,4],[16,0.01],[0.01,16],[0.125,0.5],[1.627,1.568]]) {
    const input = {red,blue},h=1/Math.max(red,1,blue);
    const gains = balance.whiteBalanceDisplayGains(input,"RGGB","demosaic");
    assert.deepEqual(gains,[red*h,h,blue*h]);
    for (const [mode,index] of [["red",0],["green",1],["blue",2]]) {
      assert.deepEqual(balance.whiteBalanceDisplayGains(input,"RGGB",mode),[gains[index],gains[index],gains[index]]);
    }
    for (const mode of ["raw","bayer","remosaic"]) assert.deepEqual(balance.whiteBalanceDisplayGains(input,"RGGB",mode),[1,1,1]);
    assert.deepEqual(balance.whiteBalanceDisplayGains(input,"MONO","demosaic"),[1,1,1]);
    assert.deepEqual(input,{red,blue});
  }
});

test("negative exposure recovers highlights above the window and positive exposure retains dark precision", () => {
  const window={blackPoint:64,whitePoint:464};
  assert.equal(display.displayValueToUnit(864,window,-2),0.5);
  const reduced=pipeline.displayMapping(window,-2,neutral,"MONO","raw");
  assert.equal(pipeline.displayByte(864,0,reduced),128);
  assert.equal(pipeline.displayByte(664,0,reduced),96);
  // DN=1 used to vanish at 16-bit->8-bit quantization before EV.
  const amplified=pipeline.displayMapping({blackPoint:0,whitePoint:65535},8,neutral,"MONO","raw");
  assert.equal(pipeline.displayByte(1,0,amplified),1);
  assert.equal(pipeline.displayByte(0,0,amplified),0);
  const extreme=pipeline.displayMapping({blackPoint:0,whitePoint:65535},4,{red:16,blue:0.01},"RGGB","demosaic");
  assert.equal(pipeline.displayByte(64,1,extreme),0); // round only after the complete product
  assert.equal(pipeline.displayByte(256,1,extreme),1);
});

test("bright low-contrast signals survive white balance with the same rule as dark signals", () => {
  const mapping=pipeline.displayMapping({blackPoint:0,whitePoint:4095},0,{red:2,blue:4},"RGGB","demosaic");
  const pixels=[[3000,4000,2800],[3200,4050,3000],[30,40,28],[32,45,30]];
  const rendered=pixels.map(rgb=>rgb.map((v,c)=>pipeline.displayByte(v,c,mapping)));
  assert.notDeepEqual(rendered[0],rendered[1]);
  const darkMapping=pipeline.displayMapping({blackPoint:0,whitePoint:4095},4,{red:2,blue:4},"RGGB","demosaic");
  const lifted=pixels.slice(2).map(rgb=>rgb.map((v,c)=>pipeline.displayByte(v,c,darkMapping)));
  assert.notDeepEqual(lifted[0],lifted[1]);
  assert.ok(rendered.flat().every(v=>v>=0&&v<=255));
});

test("tile layout has exact lengths, separate validity and no reserved DN values", () => {
  assert.equal(pipeline.displayTileIsRgb("RGGB","demosaic"),true);
  for (const mode of ["raw","bayer","remosaic","red","green","blue"]) assert.equal(pipeline.displayTileIsRgb("RGGB",mode),false);
  assert.equal(pipeline.displayTileIsRgb("MONO","demosaic"),false);
  assert.throws(()=>pipeline.displayTileWords(new Uint8Array(4),true,1),/invalid_length/);
  const storage=new Uint8Array(9);storage.set([255,255,255,0],1);
  assert.deepEqual([...pipeline.displayTileWords(storage.subarray(1,5),false,1)],[65535,255]);
  const presentation={cfa:"MONO",mode:"raw",channelRendering:"color",displayWindow:{blackPoint:0,whitePoint:65535},
    whiteBalance:{red:16,blue:16},displayExposure:8,missingPixelAppearance:{pattern:"solid",color:"#123456"}};
  for(const [dn,status,expected] of [[0,255,[0,0,0,255]],[65535,255,[255,255,255,255]],[65535,254,[18,52,86,255]],[65535,0,[0,0,0,0]]]) {
    const bytes=new Uint8Array(new Uint16Array([dn,status]).buffer);
    assert.deepEqual([...capture.applyPreviewPresentation(bytes,0,0,presentation,1)],expected);
  }
});
