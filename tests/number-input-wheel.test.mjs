import assert from "node:assert/strict";
import test from "node:test";
import { loadTsModule } from "./ts-module-loader.mjs";
class NumericInput extends EventTarget {
  type="number";value="40";step="1";disabled=false;readOnly=false;calls=[];
  ownerDocument={activeElement:this};
  get valueAsNumber(){return this.value.trim()===""?NaN:Number(this.value);}
  stepUp(){this.calls.push("up");this.value="41";}
  stepDown(){this.calls.push("down");this.value="39";}
}
globalThis.HTMLInputElement=NumericInput;
const {bindNumberInputWheel}=await loadTsModule("number-input-wheel");
function setup(){
  const input=new NumericInput(),events=[];let handler,options;
  input.addEventListener("input",()=>events.push("input"));input.addEventListener("change",()=>events.push("change"));
  bindNumberInputWheel({addEventListener(type,fn,o){assert.equal(type,"wheel");handler=fn;options=o;}});
  const wheel=(extra={})=>{const event={target:input,defaultPrevented:false,ctrlKey:false,shiftKey:false,altKey:false,metaKey:false,deltaX:0,deltaY:-120,preventDefault(){this.defaultPrevented=true;},...extra};handler(event);return event;};
  return {input,events,wheel,options};
}
test("focused numeric wheel applies one native step and the existing commit events",()=>{
  const h=setup();assert.equal(h.options.passive,false);
  assert.equal(h.wheel({deltaY:-1200}).defaultPrevented,true);
  assert.deepEqual(h.input.calls,["up"]);assert.equal(h.input.value,"41");assert.deepEqual(h.events,["input","change"]);
  h.wheel({deltaY:120});assert.deepEqual(h.input.calls,["up","down"]);
});
test("unfocused, readonly, disabled, modified and nonvertical wheel events do not step",()=>{
  for(const configure of [h=>h.input.ownerDocument.activeElement=null,h=>h.input.readOnly=true,h=>h.input.disabled=true,h=>h.input.type="text"]){const h=setup();configure(h);assert.equal(h.wheel().defaultPrevented,false);assert.deepEqual(h.input.calls,[]);}
  for(const extra of [{ctrlKey:true},{shiftKey:true},{altKey:true},{metaKey:true},{deltaY:0},{deltaY:NaN},{deltaX:200},{defaultPrevented:true}]){const h=setup();h.wheel(extra);assert.deepEqual(h.input.calls,[]);}
});
test("unchanged boundaries preserve formatting and do not commit again",()=>{
  const h=setup();h.input.value="8.0";h.input.stepUp=()=>{h.input.value="8";};
  assert.equal(h.wheel().defaultPrevented,true);assert.equal(h.input.value,"8.0");assert.deepEqual(h.events,[]);
});
test("empty, step-any and invalid native steps never fabricate a value or commit",()=>{
  for(const configure of [h=>h.input.value="",h=>h.input.step="any",h=>h.input.stepUp=()=>{h.input.value="broken";throw Error("invalid step");}]){
    const h=setup();configure(h);const before=h.input.value;
    assert.equal(h.wheel().defaultPrevented,true);assert.equal(h.input.value,before);assert.deepEqual(h.events,[]);
  }
});
