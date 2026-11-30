import assert from 'node:assert/strict';
import {choosePassTarget,planGroundPass,PASS_FRICTION,PASS_REFERENCE,PASS_UP_REFERENCE} from './pass-model.mjs';
import {advanceOnlineBall} from './online-ball.mjs';
import {X_NATIVE_PER_WORLD,Y_NATIVE_PER_WORLD} from './ball-contact.mjs';
import {readFileSync} from 'node:fs';
const actor={team:0,x:0,y:0},ball={x:0,y:0},forward={team:0,x:90,y:10},opposite={team:0,x:-50,y:0},rival={team:1,x:40,y:0};
assert.equal(choosePassTarget([actor,forward,opposite,rival],actor,ball,{x:1,y:0}),forward,'direção favorece companheiro à frente');
assert.equal(choosePassTarget([actor,opposite,rival],actor,ball,{x:1,y:0}),null,'adversário e companheiro atrás não são alvos');
assert.equal(choosePassTarget([actor,forward],actor,ball,{x:0,y:0}),null);
const plan=planGroundPass(ball,{x:1,y:0},forward);
assert.ok(plan.direction.x>0&&plan.direction.y>0,'passe é alinhado à posição do companheiro');
assert.ok(plan.speed<=PASS_REFERENCE.speed);
const free=planGroundPass(ball,{x:-1,y:0});assert.equal(free.speed,2.5);assert.equal(free.direction.x,-1);
let speed=plan.speed,x=0,y=0,prior=speed;
for(let i=0;i<120&&speed>0;i++){x+=plan.direction.x*speed;y+=plan.direction.y*speed;speed=Math.max(0,speed-PASS_FRICTION);assert.ok(speed<=prior);prior=speed;}
assert.equal(speed,0,'passe perde força e para');
const observation=JSON.parse(readFileSync(new URL('../docs/issd-pass-reference-observation.json',import.meta.url),'utf8'));
const origin={team:0,x:0,y:0},target={team:0,x:observation.initial_relative_16_16.x/65536/X_NATIVE_PER_WORLD,y:observation.initial_relative_16_16.y/65536/Y_NATIVE_PER_WORLD};
assert.ok(Math.abs(PASS_REFERENCE.distance-Math.hypot(target.x,target.y))<1e-12);
assert.ok(Math.abs(PASS_REFERENCE.speed-Math.hypot(observation.velocity_16_16.x/65536/X_NATIVE_PER_WORLD,observation.velocity_16_16.y/65536/Y_NATIVE_PER_WORLD))<1e-12);
const initial={x:0,y:0,z:0,owner:null,passRolling:true,passSender:origin},reference=planGroundPass(initial,{x:1,y:0},target);
assert.ok(Math.abs(reference.speed-PASS_REFERENCE.speed)<1e-12,'a referência usa a velocidade convertida do replay');
const speeds=[20,40,60,100,150].map(distance=>planGroundPass({x:0,y:0},{x:1,y:0},{x:distance,y:0}).speed);
assert.ok(speeds.every((speed,index)=>speed>0&&speed<=PASS_REFERENCE.speed&&(index===0||speed>=speeds[index-1])),'força aumenta com a distância até o limite');
assert.ok(planGroundPass(initial,{x:1,y:0},target,'keeper').speed<reference.speed,'reposição de goleiro conserva seu próprio ajuste');
initial.vx=reference.direction.x*reference.speed;initial.vy=reference.direction.y*reference.speed;
let receivedTick=0;
for(let tick=1;tick<=30&&!initial.owner;tick++){advanceOnlineBall(initial,[origin,target],1,0,tick*1000/60);if(initial.owner)receivedTick=tick;}
assert.equal(initial.owner,target);assert.ok(receivedTick>=11&&receivedTick<=15,`recepção da referência no quadro ${receivedTick}`);
const directions=JSON.parse(readFileSync(new URL('../docs/issd-pass-direction-reference.json',import.meta.url),'utf8'));
const up=directions.cases.Up,upReceiver={team:0,x:up.initial_relative_16_16.x/65536/X_NATIVE_PER_WORLD,y:up.initial_relative_16_16.y/65536/Y_NATIVE_PER_WORLD};
const upBall={x:0,y:0,z:0,vz:0,gravity:.125,owner:null,passRolling:true,passSender:origin};
const upPlan=planGroundPass(upBall,{x:0,y:-1},upReceiver);
assert.ok(PASS_UP_REFERENCE.speed<PASS_REFERENCE.speed,'referência superior usa força menor');
assert.ok(Math.abs(PASS_UP_REFERENCE.distance-Math.hypot(upReceiver.x,upReceiver.y))<1e-12);
upBall.vx=upPlan.direction.x*upPlan.speed;upBall.vy=upPlan.direction.y*upPlan.speed;
let upTick=0;for(let tick=1;tick<=60&&!upBall.owner;tick++){advanceOnlineBall(upBall,[origin,upReceiver],1,0,tick*1000/60);if(upBall.owner)upTick=tick;}
assert.equal(upBall.owner,upReceiver);assert.ok(Math.abs(upTick-up.observed_frames_until_link)<=1,`recepção superior no quadro ${upTick}`);
// The direction calibration must not leave a stationary selected teammate
// permanently out of reach at the edge of the browser's targeting range.
for(const [x,y] of [[0,-150],[106,-106],[-106,-106],[150,0],[0,150]]){
 const receiver={team:0,x,y},rolling={x:0,y:0,z:0,owner:null,passRolling:true,passSender:origin};
 assert.equal(choosePassTarget([origin,receiver],origin,rolling,{x,y}),receiver);
 const attempt=planGroundPass(rolling,{x,y},receiver);
 rolling.vx=attempt.direction.x*attempt.speed;rolling.vy=attempt.direction.y*attempt.speed;
 for(let tick=1;tick<=180&&!rolling.owner;tick++)advanceOnlineBall(rolling,[origin,receiver],1,0,tick*1000/60);
 assert.equal(rolling.owner,receiver,`passe deve alcançar companheiro parado em ${x},${y}`);
 assert.ok(attempt.speed<=PASS_REFERENCE.speed);
}
assert.throws(()=>planGroundPass(ball,{x:0,y:0}),RangeError);
console.log('OK: alvo na direção, passe livre, atrito e alcance proporcional');
