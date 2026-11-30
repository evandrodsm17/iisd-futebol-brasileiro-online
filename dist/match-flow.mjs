import {teamDefendsLeft} from './match-sides.mjs';
// Browser prototype decisions. These are not recovered ISSD AI or restart rules.
import {browserContact} from './ball-contact.mjs';
import {isFallen} from './tackle-reaction.mjs';
import {choosePassTarget,planGroundPass} from './pass-model.mjs';
// Keep the starting goalkeeper aligned with the goalkeeper formation slot.
// Reserve goalkeepers must not occupy an outfield slot.
export function matchStarters(team){
 const roster=Array.isArray(team?.players)?team.players.filter(Boolean):[];
 const keeper=roster.find(p=>p.position==='GK')??{name:'Goleiro reserva',shirt_number:1,position:'GK'};
 const outfield=roster.filter(p=>p.position!=='GK').slice(0,10);
 while(outfield.length<10){const number=outfield.length+2;outfield.push({name:'Atleta reserva',shirt_number:number,position:'MF'});}
 return [keeper,...outfield];
}
// Prototype policy: hand control to a teammate who actually collects a loose
// ball. The original game's player-selection algorithm is still under study.
export function controlledAfterPickup(controlled, collector, humanTeam=0){
 return collector && collector.team===humanTeam ? collector : controlled;
}
// Human assignments are keyed by team. A missing entry means CPU control.
// Return a new map to keep the previous assignment available to the caller.
export function assignmentsAfterPickup(assignments,collector){
 const updated=new Map(assignments);
 if(collector && updated.has(collector.team))updated.set(collector.team,collector);
 return updated;
}
// Browser switch policy: nearest eligible teammate, including goalkeeper,
// with the first player winning equal distances. Original ROM policy is pending.
export function chooseControlledNearBall(players,team,ball,tick){
 let selected=null,best=Infinity;
 for(const player of players){
  if(player.team!==team||isFallen(player,tick))continue;
  const distance=Math.hypot(player.x-ball.x,player.y-ball.y);
  if(selected===null||distance<best){selected=player;best=distance;}
 }
 return selected;
}
export function planRestart(players,team,kind,x,y,field){
 if(!Array.isArray(players)||![0,1].includes(team)||!['LATERAL','ESCANTEIO','TIRO DE META','FALTA'].includes(kind)||![x,y,field.x,field.y,field.w,field.h].every(Number.isFinite))throw new RangeError('Reposição inválida');
 const candidates=players.filter(p=>p.team===team);
 if(!candidates.length)throw new RangeError('Equipe sem jogadores');
 const keeper=p=>p.roster?.position==='GK'||p.formationRole==='GK';
 const preferred=kind==='TIRO DE META'?candidates.filter(keeper):candidates.filter(p=>!keeper(p));
 const pool=preferred.length?preferred:candidates;
 let receiver=pool[0],distance=Infinity;
 for(const player of pool){const d=(player.x-x)**2+(player.y-y)**2;if(d<distance){distance=d;receiver=player;}}
 const left=x<field.x+field.w/2,top=y<field.y+field.h/2;
 const direction=kind==='LATERAL'?(top?4:0):kind==='FALTA'?(teamDefendsLeft(team,field)?2:6):kind==='TIRO DE META'?(left?2:6):(top?(left?3:5):(left?1:7));
 return {receiver,direction};
}

// Backward-compatible single player or a set of human-controlled actors.
export function isHumanControlled(actor,controlled){
 return controlled instanceof Set ? controlled.has(actor) : actor===controlled;
}

export function shouldCpuShoot(actor,controlled,ball,field,now,resetAt){
 if(!actor||isHumanControlled(actor,controlled)||ball.owner!==actor||actor.roster?.position==='GK'||actor.formationRole==='GK'||ball.z!==0||now<resetAt)return false;
 const goalX=teamDefendsLeft(actor.team,field)?field.x+field.w:field.x;
 return Math.abs(goalX-actor.x)<=175&&Math.abs(actor.y-(field.y+field.h/2))<=field.goalH/2+35;
}

export function shouldCpuClear(actor,controlled,ball,now,ownerSince){
 return !!actor&&!isHumanControlled(actor,controlled)&&ball.owner===actor&&ball.z===0&&
  (actor.roster?.position==='GK'||actor.formationRole==='GK')&&Number.isFinite(now)&&Number.isFinite(ownerSince)&&now-ownerSince>=1000;
}

function cpuPassLaneBlocked(players,team,ball,receiver){
 if(![ball?.x,ball?.y,receiver?.x,receiver?.y].every(Number.isFinite))return true;
 const dx=receiver.x-ball.x,dy=receiver.y-ball.y,distance2=dx*dx+dy*dy;
 if(!distance2)return false;
 for(const opponent of players){
  if(opponent.team===team||![opponent.x,opponent.y].every(Number.isFinite))continue;
  const t=((opponent.x-ball.x)*dx+(opponent.y-ball.y)*dy)/distance2;
  if(t>0&&t<1&&Math.hypot(opponent.x-(ball.x+t*dx),opponent.y-(ball.y+t*dy))<18)return true;
 }
 return false;
}

// Browser policy: after a catch, reuse the existing forward pass assist.
// Target selection and native goalkeeper distribution rules remain unverified.
export function planCpuKeeperDistribution(players,keeper,ball,field){
 if(!Array.isArray(players)||!keeper||ball?.owner!==keeper||ball.keeperHeld!==true||!(keeper.roster?.position==='GK'||keeper.formationRole==='GK')||!field)return null;
 const direction={x:teamDefendsLeft(keeper.team,field)?1:-1,y:0};
 const eligible=players.filter(player=>player.team!==keeper.team||player===keeper||!cpuPassLaneBlocked(players,keeper.team,ball,player));
 const target=choosePassTarget(eligible,keeper,ball,direction);
 if(!target)return null;
 return {...planGroundPass(ball,direction,target,'keeper'),target};
}

// Playable browser policy, not recovered ISSD tactics. Prefer a nearby
// outfield teammate with a clear passing lane and some forward progress.
export function chooseCpuPassReceiver(players,actor,controlled,ball,now,ownerSince,resetAt,field){
 if(!Array.isArray(players)||!actor||isHumanControlled(actor,controlled)||ball.owner!==actor||ball.z!==0||actor.roster?.position==='GK'||actor.formationRole==='GK'||![now,ownerSince,resetAt].every(Number.isFinite)||now<resetAt||now-ownerSince<1800)return null;
 if(![ball.x,ball.y].every(Number.isFinite))return null;
 const forward=teamDefendsLeft(actor.team,field)?1:-1;
 let best=null,bestScore=-Infinity;
 for(const receiver of players){
  if(receiver===actor||receiver.team!==actor.team||receiver.roster?.position==='GK'||receiver.formationRole==='GK'||![receiver.x,receiver.y].every(Number.isFinite))continue;
  const dx=receiver.x-ball.x,dy=receiver.y-ball.y,distance=Math.hypot(dx,dy);
  if(distance<60||distance>150)continue;
  if(cpuPassLaneBlocked(players,actor.team,ball,receiver))continue;
  const score=forward*dx-distance*.25;
  if(score>bestScore){best=receiver;bestScore=score;}
 }
 return best;
}

export function chooseCpuChallenger(players,controlled,ball,now,ownerSince){
 if(!ball.owner||ball.keeperHeld===true||ball.z!==0||!Number.isFinite(now)||!Number.isFinite(ownerSince)||now-ownerSince<1000)return null;
 let best=null,distance=Infinity;
 for(const player of players){
  if(isHumanControlled(player,controlled)||player.team===ball.owner.team||!browserContact(player,ball))continue;
  const d=Math.hypot(player.x-ball.x,player.y-ball.y);
  if(d<=14&&d<distance){best=player;distance=d;}
 }
 return best;
}
