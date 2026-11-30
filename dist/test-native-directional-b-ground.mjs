import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {observedDirectionalBGroundDrag} from './native-ball-fixed.mjs';

const words=value=>({integer:(value>>>16)&0xffff,fraction:value&0xffff});
test('native ground drag reproduces 13 instrumented velocity updates',()=>{
 const audit=JSON.parse(readFileSync(new URL('../docs/issd-directional-b-ground-audit.json',import.meta.url),'utf8'));
 let count=0;
 for(const entry of Object.values(audit.cases))for(const update of entry.updates){
  const input={ballType:1,weather:1,linkA6:0,timer:0,velocityX:words(update.before.x),velocityY:words(update.before.y)};
  const result=observedDirectionalBGroundDrag(input);
  assert.deepEqual(result,{timer:12,velocityX:words(update.after.x),velocityY:words(update.after.y)});
  assert.equal(observedDirectionalBGroundDrag({...input,weather:2}),null);
  assert.equal(observedDirectionalBGroundDrag({...input,timer:1}),null);
  assert.equal(observedDirectionalBGroundDrag({...input,linkA6:0x1900}),null);
  count++;
 }
 assert.equal(count,13);
 assert.equal(observedDirectionalBGroundDrag({ballType:1,weather:1,linkA6:0,timer:0,velocityX:words(0),velocityY:words(8192)}),null,'unverified near-stop branch');
});
