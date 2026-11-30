import {inputAxes} from './input-frame.mjs';
import assert from 'node:assert/strict';
import {canStealBall,resolveActiveSlides,beginSlideFall,SLIDE_WINDOW_TICKS,SLIDE_FALL_TICKS} from './ball-steal.mjs';
import {browserSlidePlayerOverlap} from './native-slide-player-overlap.mjs';
import {DRIBBLE} from './dribble-contact.mjs';
import {beginCapturedTackleFall,isFallen} from './tackle-reaction.mjs';
import {advanceOnlineBall} from './online-ball.mjs';
import {planRestart} from './match-flow.mjs';
import {ballFootTarget} from './dribble-contact.mjs';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const player={team:0,x:100,y:100},opponent={team:1,x:105,y:100};
const ball={owner:opponent,x:105,y:100,z:0};
assert.equal(canStealBall(player,ball,1000,0),true);
assert.equal(canStealBall(player,ball,1000,800),false,'cooldown');
assert.equal(canStealBall(player,{...ball,owner:null},1000,0),false);
assert.equal(canStealBall(player,{...ball,owner:{team:0}},1000,0),false);
assert.equal(canStealBall(player,{...ball,z:-1},1000,0),false);
assert.equal(canStealBall(player,{...ball,x:200},1000,0),false);
assert.equal(canStealBall(player,ball,1000,-Infinity),true);
assert.equal(canStealBall(player,{...ball,keeperHeld:true},1000,0),false,'an encaixed ball cannot be stolen as a ground dribble');
const source=readFileSync(new URL('./game.js',import.meta.url),'utf8'),match=source.match(/^function press\(actor,input\) \{.*\}$/m);
assert.ok(match,'press action must exist');
const protectedCatch=vm.runInNewContext(`(()=>{let actor={team:0,x:100,y:100},keeper={team:1,x:105,y:100,roster:{position:'GK'}},ball={owner:keeper,keeperHeld:true,x:105,y:100,z:0},lastTackle=[-Infinity,-Infinity],lastTouchTeam=1,falls=0;const simulationNow=()=>1000,startTackleFall=()=>{falls++;return true};${match[0]};press(actor,{up:false,down:false,left:false,right:false,run:false});return {keeper,ball,falls};})()`,{beginSlideFall,SLIDE_WINDOW_TICKS,inputAxes,canStealBall,browserSlidePlayerOverlap,screenDirectionForVector:()=>2,selectedTeamIds:[0,1],selectedKits:['home','home'],rosterTeam:()=>null,nativeSlideBody:{supports:()=>true},simulationTick:0,resetAt:0});
assert.equal(protectedCatch.ball.owner,protectedCatch.keeper);assert.equal(protectedCatch.falls,0,'pressing does not dislodge the caught ball');
const outcome=vm.runInNewContext(`(()=>{let controlled={team:0,x:100,y:100},opponent={team:1,x:105,y:100},ball={owner:opponent,x:105,y:100,z:0,vx:2,vy:1,vz:0},lastTackle=[-Infinity,-Infinity],lastTouchTeam=1,fallen=null;const simulationNow=()=>1000,ballFootTarget=()=>({x:110,y:104}),startTackleFall=p=>{fallen=p};${match[0]};press(controlled,{up:keys.has('up'),down:keys.has('down'),left:keys.has('left'),right:keys.has('right'),run:keys.has('run')});return {ball,controlled,opponent,fallen,lastTouchTeam};})()`,{beginSlideFall,SLIDE_WINDOW_TICKS,inputAxes,canStealBall,browserSlidePlayerOverlap,Object,keys:new Set(),bindings:{right:'right',left:'left',up:'up',down:'down'},screenDirectionForVector:()=>2,selectedTeamIds:[0,1],selectedKits:['home','home'],rosterTeam:()=>null,nativeSlideBody:{supports:()=>true},simulationTick:0,resetAt:0});
assert.equal(outcome.ball.owner,outcome.controlled);assert.equal(outcome.fallen,outcome.opponent);assert.equal(outcome.lastTouchTeam,0);assert.equal(outcome.ball.vx,0);
const farOutcome=vm.runInNewContext(`(()=>{let controlled={team:0,x:100,y:100},opponent={team:1,x:200,y:100},ball={owner:opponent,x:105,y:100,z:0},lastTackle=[-Infinity,-Infinity],lastTouchTeam=1,fallen=null;const simulationNow=()=>1000,ballFootTarget=()=>({x:110,y:104}),startTackleFall=p=>{fallen=p};${match[0]};press(controlled,{up:keys.has('up'),down:keys.has('down'),left:keys.has('left'),right:keys.has('right'),run:keys.has('run')});return {ball,controlled,fallen};})()`,{beginSlideFall,SLIDE_WINDOW_TICKS,inputAxes,canStealBall,browserSlidePlayerOverlap,Object,keys:new Set(),bindings:{right:'right',left:'left',up:'up',down:'down'},screenDirectionForVector:()=>2,selectedTeamIds:[0,1],selectedKits:['home','home'],rosterTeam:()=>null,nativeSlideBody:{supports:()=>true},simulationTick:0,resetAt:0});
assert.equal(farOutcome.ball.owner,farOutcome.controlled,'roubo provisório continua usando contato com a bola');
assert.equal(farOutcome.fallen,null,'proximidade da bola sozinha não derruba jogador distante');
const staleOutcome=vm.runInNewContext(`(()=>{let controlled={team:0,x:100,y:100,actionVisual:{nativeSlide:true}},opponent={team:1,x:105,y:100},ball={owner:opponent,x:105,y:100,z:0},lastTackle=[-Infinity,-Infinity],lastTouchTeam=1,fallen=null;const simulationNow=()=>1000,ballFootTarget=()=>({x:110,y:104}),startTackleFall=p=>{fallen=p};${match[0]};press(controlled,{up:keys.has('up'),down:keys.has('down'),left:keys.has('left'),right:keys.has('right'),run:keys.has('run')});return {fallen};})()`,{beginSlideFall,SLIDE_WINDOW_TICKS,inputAxes,canStealBall,browserSlidePlayerOverlap,Object,keys:new Set(),bindings:{right:'right',left:'left',up:'up',down:'down'},screenDirectionForVector:()=>2,selectedTeamIds:[0,1],selectedKits:['home','home'],rosterTeam:()=>null,nativeSlideBody:{supports:()=>false},simulationTick:0,resetAt:0});
assert.ok(staleOutcome.fallen,'a colisão não depende da disponibilidade da animação');
const independence=vm.runInNewContext(`(()=>{let controlled={team:0,x:0,y:0},other={team:1,x:0,y:0},ball={owner:null},lastTackle=[-Infinity,-Infinity],lastTouchTeam=0,calls=[];const simulationNow=()=>1000,canStealBall=p=>{calls.push(p.team);return false};${match[0]};const input={up:false,down:false,left:false,right:false,run:false};press(controlled,input);press(controlled,input);press(other,input);return {calls,lastTackle};})()`,{beginSlideFall,SLIDE_WINDOW_TICKS,inputAxes,screenDirectionForVector:()=>2,selectedTeamIds:[0,1],selectedKits:['home','home'],rosterTeam:()=>null,nativeSlideBody:null,simulationTick:0,resetAt:0});
assert.deepEqual([...independence.calls],[0,1],'intervalo de carrinho é independente para cada equipe');
assert.deepEqual([...independence.lastTackle],[1000,1000]);
function pressDuringRestart(now){
 return vm.runInNewContext(`(()=>{let actor={team:0},opponent={team:1},ball={owner:opponent},lastTackle=[-Infinity,-Infinity],lastTouchTeam=1,calls=0;const simulationNow=()=>now,canStealBall=()=>{calls++;return false};${match[0]};press(actor,{up:false,down:false,left:false,right:false,run:false});return {calls,lastTackle,owner:ball.owner};})()`,{beginSlideFall,SLIDE_WINDOW_TICKS,browserSlidePlayerOverlap,now,resetAt:1000,inputAxes,screenDirectionForVector:()=>2,selectedTeamIds:[0,1],selectedKits:['home','home'],rosterTeam:()=>null,nativeSlideBody:null,simulationTick:0});
}
assert.equal(pressDuringRestart(999).calls,0,'restart blocks tackle until the action lock expires');
assert.equal(pressDuringRestart(1000).calls,1,'tackle becomes available when the action lock expires');
function missedBallContact(fallAvailable){
 return vm.runInNewContext(`(()=>{let actor={team:0,x:100,y:100},victim={team:1,x:105,y:100},ball={owner:victim,x:87,y:92,z:0,vx:1,vy:0,vz:0},lastTackle=[-Infinity,-Infinity],lastTouchTeam=1,falls=0;const simulationNow=()=>1000,startTackleFall=()=>{falls++;return fallAvailable};${match[0]};press(actor,{up:false,down:false,left:false,right:false,run:false});return {ball,victim,falls,lastTouchTeam};})()`,{beginSlideFall,SLIDE_WINDOW_TICKS,fallAvailable,inputAxes,canStealBall,browserSlidePlayerOverlap,screenDirectionForVector:()=>2,selectedTeamIds:[0,1],selectedKits:['home','home'],rosterTeam:()=>null,nativeSlideBody:{supports:()=>true},simulationTick:0,resetAt:0});
}
const missWithFall=missedBallContact(true);assert.ok(Math.hypot(missWithFall.ball.x-missWithFall.victim.x,missWithFall.ball.y-missWithFall.victim.y)<DRIBBLE.releaseDistance,'ball begins within the current dribble ownership radius');assert.equal(missWithFall.falls,1);assert.equal(missWithFall.ball.owner,null,'player contact can release possession without a ball steal');assert.equal(missWithFall.lastTouchTeam,1);assert.equal(missWithFall.ball.vx,1,'existing velocity is preserved');
const missWithoutFall=missedBallContact(false);assert.equal(missWithoutFall.ball.owner,null,'contato libera a bola mesmo sem animação capturada');
const capturedFall=vm.runInNewContext(`(()=>{let actor={team:0,x:100,y:100},victim={team:1,x:105,y:100,roster:{position:'MF'}},ball={owner:victim,x:87,y:92,z:0,vx:1,vy:0,vz:0},lastTackle=[-Infinity,-Infinity],lastTouchTeam=1;const simulationNow=()=>1000,startTackleFall=p=>beginCapturedTackleFall(p,20,{duration:40,supports:()=>true},{screenDirection:5},48);${match[0]};press(actor,{up:false,down:false,left:false,right:false,run:false});return {actor,victim,ball,lastTouchTeam};})()`,{beginSlideFall,SLIDE_WINDOW_TICKS,inputAxes,canStealBall,browserSlidePlayerOverlap,beginCapturedTackleFall,screenDirectionForVector:()=>2,selectedTeamIds:[0,1],selectedKits:['home','home'],rosterTeam:()=>null,nativeSlideBody:{supports:()=>true},simulationTick:20,resetAt:0});
assert.equal(capturedFall.ball.owner,null);assert.equal(isFallen(capturedFall.victim,20),true);assert.equal(capturedFall.victim.actionVisual.kind,'fall');
advanceOnlineBall(capturedFall.ball,[capturedFall.actor,capturedFall.victim].filter(p=>!isFallen(p,21)),1,capturedFall.lastTouchTeam,1000);
assert.notEqual(capturedFall.ball.owner,capturedFall.victim,'fallen victim cannot immediately recover the loose ball');

for(const team of [0,1]){
 const slider={team,x:50,y:100,slideUntil:15},victim={team:1-team,x:100,y:100,vx:1,vy:0},ball={owner:victim,x:100,y:100,z:0,vx:1,vy:0};
 assert.equal(resolveActiveSlides([slider,victim],ball,10,()=>false),null,'sem contato no início');
 slider.x=95;
 const contact=resolveActiveSlides([slider,victim],ball,11,()=>false);
 assert.equal(contact.kind,'ball');assert.equal(ball.owner,slider,'aproximação durante carrinho pode recuperar a bola');
 assert.equal(victim.fallUntil,11+SLIDE_FALL_TICKS,'queda física funciona mesmo sem o sprite disponível');
 assert.equal(resolveActiveSlides([slider,victim],ball,12,()=>false),null,'o mesmo carrinho não atinge duas vezes');
 const expired={team,x:95,y:100,slideUntil:11},stillOwned={owner:victim,x:100,y:100,z:0};
 assert.equal(resolveActiveSlides([expired,victim],stillOwned,11,()=>false),null);assert.equal(stillOwned.owner,victim,'carrinho expirado não altera posse');
}
const sliding={team:0,x:100,y:100,slideUntil:15},bodyVictim={team:1,x:105,y:100},bodyBall={owner:bodyVictim,x:87,y:92,z:0,vx:1,vy:0};
assert.equal(resolveActiveSlides([sliding,bodyVictim],bodyBall,10,()=>false)?.kind,'player');
assert.equal(bodyBall.owner,null,'acerto do corpo sem bola libera a posse');assert.equal(bodyVictim.fallUntil,10+SLIDE_FALL_TICKS);
const restart=source.match(/^function restart\(kind, x, y, team\) \{.*\}$/m),foul=source.match(/^function applySlideFoul\(result\) \{.*\}$/m);assert.ok(restart&&foul);
for(const team of [0,1])for(const online of [false,true]){
 const result=vm.runInNewContext(`(()=>{const actor={team,x:50,y:100},victim={team:1-team,x:105,y:100,roster:{position:'MF'}},teammate={team:1-team,x:130,y:100,roster:{position:'MF'}},players=[actor,victim,teammate],ball={owner:victim,x:87,y:92,z:0,vx:1,vy:0},field={x:0,y:0,w:200,h:200},humanAssignments=new Map([[team,actor],[1-team,victim]]),selectedMatchSettings={fouls:0},toast={textContent:'',classList:{add(){},remove(){}}},lastTackle=[-Infinity,-Infinity];let lastTouchTeam=1-team,controlled=actor,simulationTick=10,trackedOwner=null,resetAt=0;const simulationNow=()=>1000,startTackleFall=()=>false;${match[0]};${restart[0]};${foul[0]};press(actor,{up:false,down:false,left:false,right:false,run:false});actor.x=100;const event=resolveActiveSlides(players,ball,11,startTackleFall);if(event){lastTouchTeam=event.team;applySlideFoul(event);}return {event,ball,victim,teammate,toast,resetAt};})()`,{beginSlideFall,SLIDE_WINDOW_TICKS,team,inputAxes,canStealBall,browserSlidePlayerOverlap,screenDirectionForVector:()=>2,selectedTeamIds:[0,1],selectedKits:['home','home'],rosterTeam:()=>null,nativeSlideBody:null,resolveActiveSlides,planRestart,ballFootTarget,isFallen,beginThrowIn:()=>{},snapCameraToBall:()=>{},onlineTest:online?{}:null,Object,Map,setTimeout:()=>{}});
 assert.equal(result.event.kind,'player');assert.equal(result.victim.fallUntil,11+SLIDE_FALL_TICKS);assert.equal(result.ball.owner,result.teammate);assert.equal(result.toast.textContent,'FALTA');assert.equal(result.resetAt,1500);
}
console.log('OK: roubo próximo, adversário, bola no chão e intervalo');
