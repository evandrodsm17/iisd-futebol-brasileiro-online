import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {advanceNativeAirborneHeight} from './native-ball-fixed.mjs';

test('directional B replay transitions match the native airborne model',()=>{
 const audit=JSON.parse(readFileSync(new URL('../docs/issd-directional-b-ball-directions-audit.json',import.meta.url),'utf8'));
 assert.equal(audit.schema,'issd-directional-b-ball-directions-audit/v1');assert.equal(Object.keys(audit.cases).length,8);
 const words=value=>({integer:(value>>>16)&0xffff,fraction:value&0xffff});let impacts=0,airborne=0;
 for(const entry of Object.values(audit.cases)){
  assert.ok(entry.baseline_frames>=480);
  for(const step of entry.transitions){
   if(step.kind==='impact'){impacts++;continue;}
   const actual=advanceNativeAirborneHeight(words(step.before_z),words(step.before_velocity.vz),step.gravity);
   assert.deepEqual(actual,{position:words(step.after_z),velocity:words(step.after_velocity.vz)},`frame ${step.frame}`);
   assert.equal(step.before_velocity.vx,step.after_velocity.vx);assert.equal(step.before_velocity.vy,step.after_velocity.vy);airborne++;
  }
 }
 assert.equal(impacts,6);assert.ok(airborne>100);
});
