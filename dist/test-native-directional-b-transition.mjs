import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {observedDirectionalBGroundTransition,observedDirectionalBGroundDrag} from './native-ball-fixed.mjs';

const words=value=>({integer:(value>>>16)&0xffff,fraction:value&0xffff});
test('observed final B impacts transition to the confirmed rolling branch',()=>{
 const transition=JSON.parse(readFileSync(new URL('../docs/issd-directional-b-transition-audit.json',import.meta.url),'utf8'));
 const ground=JSON.parse(readFileSync(new URL('../docs/issd-directional-b-ground-audit.json',import.meta.url),'utf8'));
 for(const [direction,entry] of Object.entries(transition.cases)){
  const input={ballType:entry.prior_type,weather:1,flags:entry.flags,parameter:entry.parameter,linkA6:0,timer:16,
   positionZ:words(entry.entry_z_16_16),velocityZ:words(entry.entry_vz_16_16),
   velocityX:words(entry.ground_velocity_16_16.x),velocityY:words(entry.ground_velocity_16_16.y)};
  const result=observedDirectionalBGroundTransition(input);
  assert.deepEqual(result,{ballType:1,timer:12,positionZ:words(0),velocityZ:words(0),velocityX:input.velocityX,velocityY:input.velocityY});
  const first=ground.cases[direction].updates[0];
  assert.equal(first.frame_end-entry.frame_end,13);
  assert.deepEqual(observedDirectionalBGroundDrag({ballType:result.ballType,weather:1,linkA6:0,timer:0,velocityX:result.velocityX,velocityY:result.velocityY}),
   {timer:12,velocityX:words(first.after.x),velocityY:words(first.after.y)});
  assert.equal(observedDirectionalBGroundTransition({...input,weather:2}),null);
  assert.equal(observedDirectionalBGroundTransition({...input,velocityZ:words(entry.entry_vz_16_16+1)}),null);
 }
});
