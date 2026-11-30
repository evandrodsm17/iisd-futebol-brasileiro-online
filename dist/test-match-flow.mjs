import {teamDefendsLeft} from './match-sides.mjs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {planRestart,shouldCpuShoot,shouldCpuClear,chooseCpuChallenger,controlledAfterPickup,assignmentsAfterPickup,chooseCpuPassReceiver,planCpuKeeperDistribution,matchStarters,chooseControlledNearBall} from './match-flow.mjs';
import {ballFootTarget} from './dribble-contact.mjs';
import {beginThrowIn} from './throw-in.mjs';
import {classifyFieldExit} from './field-events.mjs';
import {pickupPlayer,applyGroundPickup,collectAirborneKeeperPass} from './ball-contact.mjs';
import {screenDirectionForVector} from './action-visual.mjs';
import {PASS_FRICTION,planGroundPass} from './pass-model.mjs';
import {planCpuShotVertical,advanceShotAirborne} from './shot-model.mjs';
import {releaseHeldGoalkeeperPass} from './goalkeeper-model.mjs';
import {isFallen} from './tackle-reaction.mjs';
import {advanceOnlineBall} from './online-ball.mjs';
const field={x:0,y:0,w:200,h:100,goalH:40},keeper={team:0,x:10,y:50,roster:{position:'GK'}},defender={team:0,x:70,y:30,roster:{position:'DF'}},rival={team:1,x:120,y:50,roster:{position:'FW'}};
const roster=[{name:'Defensor',position:'DF'},{name:'Goleiro titular',position:'GK'},{name:'Goleiro reserva',position:'GK'},...Array.from({length:10},(_,i)=>({name:`Linha ${i}`,position:'MF'}))];
const starters=matchStarters({players:roster});
assert.equal(starters.length,11);assert.equal(starters[0].name,'Goleiro titular');
assert.equal(starters.filter(p=>p.position==='GK').length,1);
assert.equal(starters[1].name,'Defensor');assert.ok(!starters.some(p=>p.name==='Goleiro reserva'));
assert.equal(matchStarters({players:[{name:'Sem goleiro',position:'MF'}]}).filter(p=>p.position==='GK').length,1);
const catalog=JSON.parse(readFileSync(new URL('./data/issd-rom-catalog.json',import.meta.url),'utf8'));
for(const t of catalog.teams)assert.deepEqual(matchStarters(t),t.players.slice(0,11),`${t.name} mantém escalação original`);
const players=[keeper,defender,rival];
assert.equal(chooseControlledNearBall(players,0,{x:70,y:30},0),defender,'switch escolhe jogador próximo do time 0');
assert.equal(chooseControlledNearBall(players,1,{x:70,y:30},0),rival,'switch pode selecionar o time 1');
assert.equal(chooseControlledNearBall([{...defender,fallUntil:5},keeper],0,{x:70,y:30},0),keeper,'não seleciona jogador caído');
assert.equal(chooseControlledNearBall([rival],0,{x:70,y:30},0),null,'sem candidato preserva controle anterior');
const tied=[{team:1,x:0,y:1},{team:1,x:0,y:-1}];assert.equal(chooseControlledNearBall(tied,1,{x:0,y:0},0),tied[0],'empates preservam ordem');
assert.equal(controlledAfterPickup(keeper,defender),defender,'controle acompanha companheiro que recolhe bola solta');
assert.equal(controlledAfterPickup(keeper,rival),keeper,'adversário não recebe controle humano');
assert.equal(controlledAfterPickup(keeper,null),keeper,'bola ainda solta não altera controle');
assert.equal(controlledAfterPickup(rival,keeper,1),rival,'equipe humana pode ser explicitamente configurada');
const team1Player={team:1,x:140,y:50};
const bothControlled=new Map([[0,keeper],[1,rival]]);
const updated=assignmentsAfterPickup(bothControlled,team1Player);
assert.equal(updated.get(1),team1Player,'controle do segundo time acompanha recuperação');
assert.equal(updated.get(0),keeper,'controle do adversário permanece');
assert.equal(bothControlled.get(1),rival,'mapa anterior não é alterado');
assert.equal(assignmentsAfterPickup(new Map([[0,keeper]]),rival).has(1),false,'time controlado pela CPU continua sem controle humano');
assert.equal(assignmentsAfterPickup(bothControlled,null).get(1),rival,'sem posse preserva controles');
const looseBall={x:70,y:30,z:0};
assert.equal(controlledAfterPickup(keeper,pickupPlayer(players,looseBall,0,261)),defender,'recebedor passa a ser controlado após a recuperação');
assert.equal(controlledAfterPickup(keeper,pickupPlayer(players,looseBall,0,100)),keeper,'não ignora proteção temporária da posse');
assert.equal(planRestart(players,0,'TIRO DE META',20,50,field).receiver,keeper);
let plan=planRestart(players,0,'LATERAL',50,12,field);assert.equal(plan.receiver,defender);assert.equal(plan.direction,4);
plan=planRestart(players,0,'ESCANTEIO',182,18,field);assert.equal(plan.direction,5);
assert.throws(()=>planRestart(players,4,'LATERAL',10,10,field),RangeError);
const ball={owner:rival,x:120,y:50,z:0};
assert.equal(shouldCpuShoot(rival,defender,ball,field,1000,0),true);
assert.equal(shouldCpuShoot(rival,rival,ball,field,1000,0),false);
assert.equal(shouldCpuShoot(rival,defender,ball,field,0,1000),false);
assert.equal(shouldCpuShoot(keeper,defender,{...ball,owner:keeper},field,1000,0),false);
assert.equal(shouldCpuClear(keeper,defender,{...ball,owner:keeper},1000,0),true);
assert.equal(shouldCpuClear(keeper,defender,{...ball,owner:keeper},999,0),false);
assert.equal(shouldCpuClear(keeper,keeper,{...ball,owner:keeper},1000,0),false);
for(const teamId of [0,1]){
 const goalie={team:teamId,x:teamId?180:20,y:50,roster:{position:'GK'}},teammate={team:teamId,x:teamId?120:80,y:50,roster:{position:'DF'}},held={owner:goalie,keeperHeld:true,x:goalie.x,y:goalie.y};
 const distribution=planCpuKeeperDistribution([goalie,teammate],goalie,held,field);
 assert.equal(distribution.target,teammate);assert.equal(Math.sign(distribution.direction.x),teamId?-1:1);
 assert.equal(planCpuKeeperDistribution([goalie],goalie,held,field),null);
 assert.equal(planCpuKeeperDistribution([goalie,teammate],goalie,{...held,keeperHeld:false},field),null);
 const swappedGoalie={...goalie,x:teamId?20:180},swappedTarget={team:teamId,x:teamId?80:120,y:50,roster:{position:'DF'}};
 assert.equal(planCpuKeeperDistribution([swappedGoalie,swappedTarget],swappedGoalie,{owner:swappedGoalie,keeperHeld:true,x:swappedGoalie.x,y:50},{...field,teamsSwapped:true})?.target,swappedTarget,'reposição acompanha a inversão dos lados');
}
const cpuGoalie={team:0,x:20,y:50,roster:{position:'GK'}},straightOption={team:0,x:100,y:50},diagonalOption={team:0,x:80,y:85},blocker={team:1,x:60,y:50},keeperBall={owner:cpuGoalie,keeperHeld:true,x:20,y:50};
assert.equal(planCpuKeeperDistribution([cpuGoalie,straightOption,diagonalOption],cpuGoalie,keeperBall,field)?.target,straightOption);
assert.equal(planCpuKeeperDistribution([cpuGoalie,straightOption,diagonalOption,blocker],cpuGoalie,keeperBall,field)?.target,diagonalOption,'prefere alternativa sem adversário no caminho');
assert.equal(planCpuKeeperDistribution([cpuGoalie,straightOption,blocker],cpuGoalie,keeperBall,field),null,'sem corredor livre mantém a saída alternativa');
const passer={team:1,x:300,y:100,roster:{position:'MF'}},forward={team:1,x:200,y:100,roster:{position:'FW'}},side={team:1,x:300,y:200,roster:{position:'MF'}},humanPlayer={team:0,x:500,y:500},passBall={owner:passer,x:300,y:100,z:0};
const team=[passer,forward,side,humanPlayer];
assert.equal(chooseCpuPassReceiver(team,passer,humanPlayer,passBall,1800,0,0),forward,'CPU escolhe companheiro à frente');
assert.equal(chooseCpuPassReceiver(team,passer,humanPlayer,passBall,1799,0,0),null,'espera posse estável');
assert.equal(chooseCpuPassReceiver(team,passer,passer,passBall,3000,0,0),null,'não comanda jogador humano');
assert.equal(chooseCpuPassReceiver(team,passer,humanPlayer,{...passBall,z:-1},3000,0,0),null,'não passa bola aérea');
assert.equal(chooseCpuPassReceiver(team,passer,humanPlayer,passBall,3000,0,4000),null,'não passa durante bloqueio de reinício');
const blocking={team:0,x:250,y:100};
assert.equal(chooseCpuPassReceiver([...team,blocking],passer,humanPlayer,passBall,3000,0,0),side,'evita corredor obstruído');
assert.equal(chooseCpuPassReceiver([passer,{...forward,roster:{position:'GK'}}],passer,humanPlayer,passBall,3000,0,0),null,'não usa goleiro como destinatário');
const opposite={team:0,x:100,y:100},oppositeTarget={team:0,x:200,y:100};
assert.equal(chooseCpuPassReceiver([opposite,oppositeTarget],opposite,humanPlayer,{owner:opposite,x:100,y:100,z:0},3000,0,0),oppositeTarget,'IA de ambos os lados pode passar');
const carrier={team:0,x:100,y:50},cpu={team:1,x:110,y:50},human={team:0,x:100,y:50},contested={owner:carrier,x:105,y:50,z:0};
assert.equal(chooseCpuChallenger([carrier,cpu],human,contested,1100,0),cpu);
assert.equal(chooseCpuChallenger([carrier,cpu],human,contested,999,0),null,'new possession is briefly protected');
assert.equal(chooseCpuChallenger([carrier,cpu],cpu,contested,1100,0),null,'controlled player must act manually');
const bothHuman=new Set([human,cpu]);
assert.equal(chooseCpuChallenger([carrier,cpu],bothHuman,contested,1100,0),null,'CPU não disputa pelo segundo atleta humano');
assert.equal(shouldCpuShoot(rival,new Set([defender,rival]),ball,field,1000,0),false,'CPU não chuta pelo segundo atleta humano');
assert.equal(shouldCpuClear(keeper,new Set([defender,keeper]),{...ball,owner:keeper},1000,0),false,'CPU não repõe pelo goleiro humano');
assert.equal(chooseCpuPassReceiver(team,passer,new Set([humanPlayer,passer]),passBall,3000,0,0),null,'CPU não passa pelo segundo atleta humano');
assert.equal(chooseCpuChallenger([carrier,cpu],human,{...contested,z:-1},1100,0),null);
const source=readFileSync(new URL('./game.js',import.meta.url),'utf8'),match=source.match(/^function restart\(kind, x, y, team\) \{.*\}$/m);
assert.ok(match);
const cpuAction=source.match(/  if\(ball\.owner&&shouldCpuShoot[\s\S]*?(?=  \/\/ Temporary possession model)/);assert.ok(cpuAction);
function cpuKeeperAction({held=true,teammate=true,human=false,fallen=false}={}){
 return vm.runInNewContext(`(()=>{const actor={team:1,x:180,y:50,roster:{position:'GK'}},target={team:1,x:120,y:50,fallUntil:fallen?10:0},players=teammate?[actor,target]:[actor],ball={owner:actor,keeperHeld:held,x:180,y:50,z:0},trackedOwner=actor,humanControlled=new Set(human?[actor]:[]),simulationTick=1,ownerSince=0,resetAt=0;let result=null;const simulationNow=()=>1000,launchShot=()=>{result='shot'},launchPass=()=>{result='pass'};${cpuAction[0]};return result;})()`,{held,teammate,human,fallen,field,Set,shouldCpuShoot,shouldCpuClear,planCpuKeeperDistribution,chooseCpuPassReceiver,isFallen:player=>player.fallUntil>1});
}
assert.equal(cpuKeeperAction(), 'pass','goleiro da CPU repõe para um companheiro após encaixe');
assert.equal(cpuKeeperAction({teammate:false}), 'shot','sem opção, mantém a saída existente');
assert.equal(cpuKeeperAction({fallen:true}), 'shot','não escolhe um companheiro caído');
assert.equal(cpuKeeperAction({held:false}), 'shot','bola no chão mantém saída existente');
assert.equal(cpuKeeperAction({human:true}), null,'CPU não age pelo goleiro humano');
const keeperReceipt=source.match(/else if\(!ball\.owner && ball\.z < 0 && ball\.actionKind==='keeper_throw'\)\{[\s\S]*?\n  \}/);assert.ok(keeperReceipt);
for(const team of [0,1]){
 const received=vm.runInNewContext(`(()=>{const receiver={team,x:100,y:50,vx:0,vy:0},previous={team,x:10,y:10},players=[receiver],ball={owner:null,actionKind:'keeper_throw',x:100,y:50,z:-8,vx:0,vy:0,vz:0},previousBall={x:100,y:50,z:-8},simulationTick=0,lastKick=0;let lastTouchTeam=team,controlled=previous,humanAssignments=new Map([[team,previous]]);const simulationNow=()=>1000;${keeperReceipt[0].replace(/^else /,'')};return {ball,receiver,selected:humanAssignments.get(team)};})()`,{team,field,collectAirborneKeeperPass,assignmentsAfterPickup,isFallen:()=>false,Map});
 assert.equal(received.ball.owner,received.receiver);assert.equal(received.selected,received.receiver,'recepção aérea entrega controle ao companheiro');
}
for(const team of [0,1]){
 const result=vm.runInNewContext(`(()=>{const receiver={team,x:120,y:50,vx:0,vy:0},players=[receiver],ball={owner:null,actionKind:'keeper_throw',x:220,y:50,z:-8,vx:160,vy:0,vz:0},previousBall={x:60,y:50,z:-8},simulationTick=0,lastKick=0;let lastTouchTeam=1-team,controlled=null,humanAssignments=new Map([[team,null]]);const simulationNow=()=>1000;${keeperReceipt[0].replace(/^else /,'')};return {ball,receiver,selected:humanAssignments.get(team)};})()`,{team,field,collectAirborneKeeperPass,assignmentsAfterPickup,isFallen:()=>false,Map});
 assert.equal(result.ball.owner,result.receiver,'recepção local considera o caminho da bola');assert.equal(result.selected,result.receiver);
}
const shortKeeperPass=vm.runInNewContext(`(()=>{const keeper={team:0,x:100,y:50,roster:{position:'GK'}},receiver={team:0,x:104,y:50,vx:0,vy:0},players=[keeper,receiver],ball={owner:null,keeperThrower:keeper,actionKind:'keeper_throw',x:101,y:50,z:-2,vx:1,vy:0,vz:-1},previousBall={x:100,y:50,z:-2},simulationTick=0,lastKick=0;let lastTouchTeam=0,controlled=keeper,humanAssignments=new Map([[0,keeper]]);const simulationNow=()=>50;${keeperReceipt[0].replace(/^else /,'')};return {ball,receiver,selected:humanAssignments.get(0)};})()`,{field,collectAirborneKeeperPass,assignmentsAfterPickup,isFallen:()=>false,Map});
const groundedReceipt=source.match(/else if\(!ball\.owner && ball\.z === 0 && ball\.vz >= 0\)\{[\s\S]*?\n  \}/);assert.ok(groundedReceipt);
for(const team of [0,1]){
 const result=vm.runInNewContext(`(()=>{const keeper={team,x:100,y:50,roster:{position:'GK'}},receiver={team,x:104,y:50,vx:0,vy:0},players=[keeper,receiver],ball={owner:null,keeperThrower:keeper,actionKind:'keeper_throw',x:101,y:50,z:0,vz:0},simulationTick=0,lastKick=0;let lastTouchTeam=team,controlled=keeper,humanAssignments=new Map([[team,keeper]]);const simulationNow=()=>50;${groundedReceipt[0].replace(/^else /,'')};return {ball,receiver,selected:humanAssignments.get(team)};})()`,{team,pickupPlayer,applyGroundPickup,assignmentsAfterPickup,isFallen:()=>false,Map});
 assert.equal(result.ball.owner,result.receiver,'companheiro recebe reposição no chão');assert.equal(result.selected,result.receiver,'controle acompanha a recepção');
 assert.equal(result.ball.actionKind,null);assert.equal(result.ball.keeperThrower,null);assert.equal(result.ball.passRolling,false);
}
assert.equal(shortKeeperPass.ball.owner,shortKeeperPass.receiver);assert.equal(shortKeeperPass.selected,shortKeeperPass.receiver,'companheiro próximo recebe mesmo no início da reposição');
const switchMatch=source.match(/^function switchPlayer\(team\) \{.*\}$/m);assert.ok(switchMatch);
for(const team of [0,1]){
 const result=vm.runInNewContext(`(()=>{const keeper={team,x:0,y:0,roster:{position:'GK'}},nearby={team,x:10,y:0},players=[keeper,nearby],ball={owner:keeper,keeperHeld:true,x:10,y:0};let humanAssignments=new Map([[team,keeper]]),controlled=keeper,simulationTick=0;${switchMatch[0]};switchPlayer(team);const held=humanAssignments.get(team);ball.owner=null;ball.keeperHeld=false;switchPlayer(team);return {held,after:humanAssignments.get(team),keeper,nearby};})()`,{team,onlineTest:null,chooseControlledNearBall});
 assert.equal(result.held,result.keeper,'goleiro com bola encaixada mantém o controle local');
 assert.equal(result.after,result.nearby,'troca local volta a funcionar depois da soltura');
}
for(const team of [0,1]){
 const result=vm.runInNewContext(`(()=>{const carrier={team,x:0,y:0,vx:2,vy:1},nearby={team,x:10,y:0},other={team:1-team,x:50,y:0},players=[carrier,nearby,other],ball={owner:carrier,x:10,y:0};let humanAssignments=new Map([[team,carrier],[1-team,other]]),controlled=humanAssignments.get(0),simulationTick=0;${switchMatch[0]};switchPlayer(team);const held=humanAssignments.get(team),speedWhileHeld=carrier.vx;ball.owner=null;switchPlayer(team);return {held,after:humanAssignments.get(team),carrier,nearby,speedWhileHeld};})()`,{team,onlineTest:{},chooseControlledNearBall});
 assert.equal(result.held,result.carrier,'online switch keeps control of its ball carrier');
 assert.equal(result.after,result.nearby,'switch remains available with a loose ball');
 assert.equal(result.speedWhileHeld,2,'attempting to switch while carrying keeps motion');
 assert.equal(result.carrier.vx,0);assert.equal(result.carrier.vy,0,'outgoing online actor stops before becoming inactive');
}
const onlineRestart=vm.runInNewContext(`(()=>{const field={x:0,y:0,w:200,h:100},previous={team:1,x:140,y:50,vx:-2,vy:1,roster:{position:'MF'}},keeper={team:1,x:180,y:50,vx:0,vy:0,roster:{position:'GK'}},opponent={team:0,x:60,y:50},players=[opponent,previous,keeper],humanAssignments=new Map([[0,opponent],[1,previous]]),ball={},toast={classList:{add(){},remove(){}}};let controlled=opponent,trackedOwner,lastTouchTeam;${match[0]};restart('TIRO DE META',135,50,1);return {previous,keeper,selected:humanAssignments.get(1),ball};})()`,{planRestart,ballFootTarget,beginThrowIn,snapCameraToBall:()=>{},onlineTest:{},Object,setTimeout:()=>{}});
assert.equal(onlineRestart.selected,onlineRestart.keeper);assert.equal(onlineRestart.ball.owner,onlineRestart.keeper);
assert.equal(onlineRestart.ball.keeperHeld,false,'tiro de meta não é posse protegida nas mãos');
assert.equal(onlineRestart.ball.keeperThrower,null,'reinício limpa o lançador anterior');
assert.equal(onlineRestart.previous.vx,0);assert.equal(onlineRestart.previous.vy,0,'restart stops the outgoing online actor');
const foulAction=source.match(/^function applySlideFoul\(result\) \{.*\}$/m);assert.ok(foulAction);
for(const team of [0,1])for(const online of [false,true])for(const enabled of [false,true]){
 const result=vm.runInNewContext(`(()=>{const victim={team,x:100,y:50,fallUntil:40,roster:{position:'MF'}},kicker={team,x:110,y:50,roster:{position:'MF'}},opponent={team:1-team,x:90,y:50,roster:{position:'MF'}},players=[victim,kicker,opponent],ball={},toast={textContent:'',classList:{add(){},remove(){}}},humanAssignments=new Map([[team,victim]]),simulationTick=20,selectedMatchSettings={fouls:enabled?0:1};let controlled=victim,trackedOwner,lastTouchTeam,resetAt=0;const simulationNow=()=>1000;${match[0]};${foulAction[0]};const marked=applySlideFoul({kind:'player',victim,team});return {marked,ball,victim,kicker,toast,resetAt};})()`,{team,online,enabled,field:{x:0,y:0,w:200,h:100},planRestart,ballFootTarget,beginThrowIn,isFallen,teamDefendsLeft,snapCameraToBall:()=>{},onlineTest:online?{}:null,Object,Map,setTimeout:()=>{}});
 if(enabled||online){assert.equal(result.marked,true);assert.equal(result.ball.owner,result.kicker);assert.equal(result.victim.fallUntil,40);assert.equal(result.toast.textContent,'FALTA');assert.equal(result.resetAt,1500);}
 else assert.equal(result.marked,false,'faltas desativadas não geram cobrança');
}
for(const kind of ['TIRO DE META','ESCANTEIO','LATERAL'])for(const online of [false,true])for(const previousAction of ['shot','keeper_throw','throw_in',null]){
 const result=vm.runInNewContext(`(()=>{const field={x:0,y:0,w:200,h:100},receiver={team:1,x:180,y:50,roster:{position:kind==='TIRO DE META'?'GK':'MF'}},players=[receiver],humanAssignments=new Map([[1,receiver]]),ball={actionKind:previousAction,passRolling:true,keeperHeld:true,keeperThrower:receiver},toast={classList:{add(){},remove(){}}};let controlled=null,trackedOwner,lastTouchTeam;${match[0]};restart(kind,135,50,1);return {ball,receiver};})()`,{kind,online,previousAction,planRestart,ballFootTarget,beginThrowIn,snapCameraToBall:()=>{},onlineTest:online?{lastFieldEvent:null}:null,document:{querySelector:()=>({hidden:false})},Object,setTimeout:()=>{}});
 assert.equal(result.ball.owner,result.receiver);assert.equal(result.ball.actionKind,null,`${kind}: ação anterior limpa`);
 assert.equal(result.ball.passRolling,false,`${kind}: atrito do passe anterior limpo`);assert.equal(result.ball.keeperHeld,false);assert.equal(result.ball.keeperThrower,null);
}
const resetMatch=source.match(/^function reset\(kickoffTeam=0\) \{.*\}$/m);assert.ok(resetMatch);
for(const field of [{x:65,y:52,w:1150,h:523},{x:10,y:20,w:800,h:400}]){
 const outcome=vm.runInNewContext(`(()=>{let fieldMidX=field.x+field.w/2,fieldMidY=field.y+field.h/2,players=[{team:0,homeX:100,homeY:100,roster:{position:'GK'}},{team:0,homeX:150,homeY:140,roster:{position:'FW'}},{team:1,homeX:700,homeY:300}],player=players[1],controlled=player,humanAssignments=new Map([[0,player]]),ball={x:0,y:0},trackedOwner=null,resetAt=0;const snapCameraToBall=()=>{},simulationNow=()=>1000;${resetMatch[0]};reset();return {ball,controlled,players};})()`,{field,teamDefendsLeft,ballFootTarget,Object});
 assert.equal(outcome.ball.x,field.x+field.w/2);assert.equal(outcome.ball.y,field.y+field.h/2);
 assert.equal(outcome.ball.owner,outcome.controlled);assert.equal(outcome.controlled.roster.position,'FW');
 assert.equal(outcome.ball.keeperHeld,false,'saída de centro não mantém posse protegida');
 assert.equal(outcome.ball.keeperThrower,null,'saída de centro limpa o lançador anterior');
 assert.deepEqual({...ballFootTarget(outcome.controlled)},{x:outcome.ball.x,y:outcome.ball.y});
}
const goalMatch=source.match(/^function goal\(team\) \{.*\}$/m);assert.ok(goalMatch);
for(const online of [false,true])for(const scoringTeam of [0,1]){
 const result=vm.runInNewContext(`(()=>{const players=[{team:0,homeX:50,homeY:50,roster:{position:'FW'}},{team:1,homeX:150,homeY:50,roster:{position:'FW'}}],player=players[0],fieldMidX=100,fieldMidY=50,blueScore={},redScore={},toast={classList:{add(){},remove(){}}};let controlled=player,humanAssignments=new Map(online?[[0,players[0]],[1,players[1]]]:[[0,players[0]]]),ball={actionKind:'shot',passRolling:true},score=[0,0],trackedOwner=null,lastTouchTeam=scoringTeam,resetAt=0,simulationTick=1;const snapCameraToBall=()=>{},simulationNow=()=>1000;${resetMatch[0]};${goalMatch[0]};goal(scoringTeam);return {ball,score,lastTouchTeam,humanAssignments,players,controlled};})()`,{online,scoringTeam,field:{x:0,y:0,w:200,h:100},teamDefendsLeft,ballFootTarget,chooseControlledNearBall,setTimeout:()=>{}});
 assert.equal(result.ball.owner.team,1-scoringTeam,'the team conceding the goal takes the kickoff');
 assert.equal(result.ball.x,100);assert.equal(result.ball.y,50);assert.equal(result.lastTouchTeam,1-scoringTeam);
 assert.equal(result.score[scoringTeam],1);assert.equal(result.ball.actionKind,null);assert.equal(result.ball.passRolling,false);
 assert.equal(result.humanAssignments.get(0).team,0);
 if(online)assert.equal(result.humanAssignments.get(1).team,1);
}
const launchPass=source.match(/^function launchPass\(actor,direction,speed=2\.5\) \{.*\}$/m);assert.ok(launchPass);
for(const teamId of [0,1]){
 const sequence=vm.runInNewContext(`(()=>{const actor={team:teamId,x:teamId?180:20,y:50,roster:{position:'GK'}},target={team:teamId,x:100,y:50,vx:0,vy:0},players=[actor,target],ball={owner:actor,keeperHeld:true,x:actor.x,y:50,z:0},trackedOwner=actor,humanControlled=new Set(),simulationTick=1,ownerSince=0,resetAt=0;let lastTouchTeam=teamId,lastKick=0,shot=false;const simulationNow=()=>1000,startActionVisual=()=>{},launchShot=()=>{shot=true};${launchPass[0]};${cpuAction[0]};return {actor,target,ball,shot};})()`,{teamId,field,Set,shouldCpuShoot,shouldCpuClear,planCpuKeeperDistribution,chooseCpuPassReceiver,isFallen:()=>false,releaseHeldGoalkeeperPass});
 assert.equal(sequence.shot,false);assert.equal(sequence.ball.actionKind,'keeper_throw');
 for(let tick=0;tick<100&&!sequence.ball.owner;tick++)advanceOnlineBall(sequence.ball,[sequence.actor,sequence.target],1,teamId,tick*1000/60);
 assert.equal(sequence.ball.owner,sequence.target,'reposição da CPU chega ao companheiro nos dois lados');
}
const heldPass=vm.runInNewContext(`(()=>{const actor={team:0},ball={owner:actor,keeperHeld:true,z:0};let lastTouchTeam,lastKick;const simulationNow=()=>0,startActionVisual=()=>{};${launchPass[0]};launchPass(actor,{x:1,y:0});return ball;})()`,{releaseHeldGoalkeeperPass,screenDirectionForVector,worldToScreenVector:(_p,x,y)=>({x,y})});
assert.equal(heldPass.owner,null);assert.equal(heldPass.keeperHeld,false,'o passe libera a posse protegida');
assert.equal(heldPass.actionKind,'keeper_throw');assert.ok(heldPass.vz<0,'a reposição do goleiro sai pelo ar');assert.equal(heldPass.passRolling,false);
assert.ok(heldPass.vx>0);assert.equal(heldPass.vy,0,'a reposição usa a direção planejada do passe');
const cpuPass=vm.runInNewContext(`(()=>{const actor={team:1,x:300,y:100,facingDirection:6},ball={owner:actor,x:300,y:100,z:0};let lastTouchTeam,lastKick,visual;const simulationNow=()=>2000,startActionVisual=(p,kind,direction)=>{visual={kind,direction}};${launchPass[0]};const plan=planGroundPass(ball,{x:-1,y:0},{x:200,y:100});launchPass(actor,plan.direction,plan.speed);return {ball,lastTouchTeam,lastKick,visual};})()`,{Math,screenDirectionForVector,planGroundPass,worldToScreenVector:(_p,x,y)=>({x,y})});
assert.equal(cpuPass.ball.owner,null);assert.equal(cpuPass.lastTouchTeam,1);assert.equal(cpuPass.lastKick,2000);assert.equal(cpuPass.visual.kind,'pass');assert.equal(cpuPass.visual.direction,6);
let acquired=null;
for(let i=0;i<100&&!acquired;i++){cpuPass.ball.x+=cpuPass.ball.vx;cpuPass.ball.y+=cpuPass.ball.vy;const speed=Math.hypot(cpuPass.ball.vx,cpuPass.ball.vy),next=Math.max(0,speed-PASS_FRICTION);if(speed){cpuPass.ball.vx*=next/speed;cpuPass.ball.vy*=next/speed;}acquired=pickupPlayer([cpuPass.ball.passSender,forward,humanPlayer],cpuPass.ball,1,(i+1)*1000/60);}
assert.equal(cpuPass.ball.z,0);assert.equal(acquired,forward,'passe da CPU chega ao companheiro com a física provisória');
const shortGround=vm.runInNewContext(`(()=>{const actor={team:0,x:100,y:50},teammate={team:0,x:106,y:50},ball={owner:actor,x:102,y:50,z:0};let lastTouchTeam,lastKick;const simulationNow=()=>1000,startActionVisual=()=>{};${launchPass[0]};launchPass(actor,{x:1,y:0},1);return {actor,teammate,ball};})()`,{screenDirectionForVector,worldToScreenVector:(_p,x,y)=>({x,y})});
assert.equal(pickupPlayer([shortGround.actor,shortGround.teammate],shortGround.ball,0,50),shortGround.teammate,'passe curto local não bloqueia o companheiro');
const scenario=vm.runInNewContext(`(()=>{let players=[{team:0,x:15,y:50,roster:{position:'GK'}},{team:0,x:80,y:30,roster:{position:'MF'}},{team:1,x:100,y:50}],field={x:0,y:0,w:200,h:100},controlled=players[0],humanAssignments=new Map([[0,controlled]]),ball={},lastTouchTeam=1,trackedOwner=null,toast={textContent:'',classList:{add(){},remove(){}}};${match[0]};restart('LATERAL',60,12,0);return {players,controlled,ball,lastTouchTeam};})()`,{planRestart,ballFootTarget,beginThrowIn,snapCameraToBall:()=>{},onlineTest:null,Object,setTimeout:()=>{}});
assert.equal(scenario.controlled,scenario.players[1]);assert.equal(scenario.ball.owner,scenario.controlled);
assert.equal(scenario.ball.z,-22);assert.equal(scenario.controlled.facingDirection,4);assert.ok(scenario.ball.y>=0);assert.equal(scenario.lastTouchTeam,0);
const twoSides=vm.runInNewContext(`(()=>{let players=[{team:0,x:30,y:50,roster:{position:'MF'}},{team:1,x:150,y:50,roster:{position:'MF'}},{team:1,x:185,y:12,roster:{position:'FW'}}],field={x:0,y:0,w:200,h:100},controlled=players[0],humanAssignments=new Map([[0,players[0]],[1,players[1]]]),ball={},lastTouchTeam=0,trackedOwner=null,toast={textContent:'',classList:{add(){},remove(){}}};${match[0]};restart('LATERAL',190,12,1);return {players,controlled,selected:humanAssignments.get(1),ball};})()`,{planRestart,ballFootTarget,beginThrowIn,snapCameraToBall:()=>{},onlineTest:null,Object,setTimeout:()=>{}});
assert.equal(twoSides.controlled,twoSides.players[0],'retomada do time 1 preserva controle do time 0');
assert.equal(twoSides.selected,twoSides.players[2],'retomada seleciona cobrador do segundo time humano');
assert.equal(twoSides.ball.owner,twoSides.players[2]);
assert.equal(twoSides.players[0].controlled,true);assert.equal(twoSides.players[2].controlled,true);
for(const team of [0,1]){
 const result=vm.runInNewContext(`(()=>{const field={x:0,y:0,w:200,h:100},receiver={team,x:team?180:20,y:50,roster:{position:'GK'},footDirection:team?[1,0]:[-1,0]},players=[receiver],humanAssignments=new Map(),ball={},toast={classList:{add(){},remove(){}}};let controlled,trackedOwner,lastTouchTeam;${match[0]};restart('TIRO DE META',team?135:65,50,team);return {receiver,ball};})()`,{team,planRestart,ballFootTarget,beginThrowIn,snapCameraToBall:()=>{},onlineTest:null,Object,setTimeout:()=>{}});
 assert.equal(result.ball.owner,result.receiver);assert.equal(Math.sign(result.ball.x-result.receiver.x),team?-1:1,'restart ball follows the new facing, not stale foot direction');
}

const shotMatch=source.match(/^function launchShot\(actor,aimAtGoal=false,shotPlan=null\) \{.*\}$/m);assert.ok(shotMatch);
const heldShot=vm.runInNewContext(`(()=>{const field={x:0,y:0,w:200,h:100},fieldMidY=50,actor={team:0,vx:0,vy:0},ball={owner:actor,keeperHeld:true,x:50,y:50,z:0};let lastTouchTeam,lastKick;const simulationNow=()=>0,startActionVisual=()=>{};${shotMatch[0]};launchShot(actor,true);return ball;})()`,{Math,teamDefendsLeft,planCpuShotVertical,screenDirectionForVector,worldToScreenVector:(_p,x,y)=>({x,y})});
assert.equal(heldShot.owner,null);assert.equal(heldShot.keeperHeld,false,'o chute libera a posse protegida');
const groundedPickup=source.match(/else if\(!ball\.owner && ball\.z === 0 && ball\.vz >= 0\)\{[\s\S]*?\n  \}/);assert.ok(groundedPickup);
function localPickup(vz){return vm.runInNewContext(`(()=>{const ball={owner:null,z:0,vz},players=[],simulationTick=0,lastTouchTeam=0,lastKick=0;let calls=0,controlled,humanAssignments=new Map();const pickupPlayer=()=>{calls++;return null},assignmentsAfterPickup=m=>m,simulationNow=()=>0;${groundedPickup[0].replace(/^else /,'')};return calls;})()`,{vz,applyGroundPickup});}
assert.equal(localPickup(-1),0,'a ball bouncing upward is not picked up as grounded');
assert.equal(localPickup(0),1,'a stationary ball still permits grounded pickup');
const pickupTouch=vm.runInNewContext(`(()=>{const actor={team:1},players=[actor],ball={owner:null,z:0,vz:0},simulationTick=0,lastKick=0;let lastTouchTeam=0,controlled,humanAssignments=new Map();const pickupPlayer=()=>actor,assignmentsAfterPickup=m=>m,simulationNow=()=>1000,isFallen=()=>false;${groundedPickup[0].replace(/^else /,'')};return lastTouchTeam;})()`,{applyGroundPickup});
assert.equal(pickupTouch,1,'ground recovery updates the last touch in the same step');
const shot=vm.runInNewContext(`(()=>{let field={x:0,y:0,w:200,h:100},fieldMidY=50,actor={team:1,vx:0,vy:0},ball={owner:actor,x:120,y:45,z:0},lastTouchTeam=0,lastKick=0;const simulationNow=()=>1000,startActionVisual=()=>{};${shotMatch[0]};launchShot(actor,true);return ball;})()`,{Math,teamDefendsLeft,planCpuShotVertical,screenDirectionForVector,worldToScreenVector:(_p,x,y)=>({x,y})});
assert.deepEqual({vz:shot.vz,gravity:shot.gravity},planCpuShotVertical(true),'CPU shot uses the shared vertical model');
let exit=null;
for(let i=0;i<40&&!exit;i++){
 const previous={x:shot.x,y:shot.y,z:shot.z};shot.x+=shot.vx;shot.y+=shot.vy;
 if(shot.z<0||shot.vz<0)Object.assign(shot,advanceShotAirborne(shot));
 if(shot.z>=0){shot.z=0;shot.vz=0;}
 exit=classifyFieldExit(previous,shot,field,1);
}
assert.equal(exit?.type,'goal','CPU shot can reach the goal below the provisional crossbar');
assert.equal(exit.team,1);
console.log('OK: retomada controlada, orientação e finalização da CPU');
