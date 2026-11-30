import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {advanceNativeAirborneHeight} from './native-ball-fixed.mjs';

test('captured directional B flight follows the verified native vertical branch',()=>{
 const audit=JSON.parse(readFileSync(new URL('../docs/issd-directional-b-ball-words-audit.json',import.meta.url),'utf8'));
 assert.equal(audit.schema,'issd-directional-b-ball-words-audit/v1');
 assert.equal(audit.free_flight.length,audit.free_flight_frames);
 assert.ok(audit.matching_pre_input_frames>=480);assert.ok(audit.free_flight.length>=2);
 const words=value=>({integer:(value>>>16)&0xffff,fraction:value&0xffff});
 for(let i=1;i<audit.free_flight.length;i++){
  const before=audit.free_flight[i-1],after=audit.free_flight[i];
  const actual=advanceNativeAirborneHeight(words(before.z),words(before.vz),after.gravity);
  assert.deepEqual(actual,{position:words(after.z),velocity:words(after.vz)},`frame ${after.frame}`);
  assert.equal(after.vx,before.vx);assert.equal(after.vy,before.vy);
 }
});
