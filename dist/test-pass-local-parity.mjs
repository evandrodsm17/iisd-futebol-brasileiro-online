import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {planGroundPass,PASS_FRICTION} from './pass-model.mjs';
import {advanceOnlineBall} from './online-ball.mjs';
import {advanceShotAirborne} from './shot-model.mjs';

test('local and online pass trajectories use the same calibrated force and friction',()=>{
 const source=readFileSync(new URL('./game.js',import.meta.url),'utf8');
 const movement=source.match(/  if\(ball\.owner\) \{[\s\S]*?(?=  if\(ball\.z >= 0\))/);
 const ground=source.match(/  if\(ball\.z >= 0\) \{[\s\S]*?(?=  const predictedKeeper)/);
 assert.ok(movement&&ground,'local ball update is available');
 for(const target of [{x:30,y:0},{x:65,y:16},{x:130,y:-20}]){
  const plan=planGroundPass({x:0,y:0},{x:1,y:0},target);
  const initial={x:0,y:0,z:0,vx:plan.direction.x*plan.speed,vy:plan.direction.y*plan.speed,vz:0,gravity:.125,owner:null,passRolling:true};
  const local=vm.runInNewContext(`(()=>{const ball={...initial},frames=1;let lastTouchTeam=0;return ()=>{${movement[0]}${ground[0]};return {...ball};};})()`,{initial,PASS_FRICTION,advanceShotAirborne,Math,Object});
  const online={...initial};
  for(let tick=0;tick<40;tick++){
   const actual=local();advanceOnlineBall(online,[],1,0,1000);
   for(const key of ['x','y','z','vx','vy','vz'])assert.ok(Math.abs(actual[key]-online[key])<1e-10,`${key} no quadro ${tick}`);
  }
 }
});
