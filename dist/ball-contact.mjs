import {ballFootTarget} from './dribble-contact.mjs';
import {classifyFieldExit} from './field-events.mjs';
// 84:E8B0's common (+$68 != 0) branch. The Canvas-to-native scale and
// browser possession policy are provisional, not evidence of complete ISSD physics.
export const X_NATIVE_PER_WORLD = 0x740 / 1150;
export const Y_NATIVE_PER_WORLD = 0x280 / 523;
const BASE = 0x4000;
const word = value => value & 0xffff;

function axisCarry(actor, ball, center, width) {
  const sum = actor + center;
  const withBorrow = word((sum & 0xffff) - ball - (sum > 0xffff ? 0 : 1));
  return withBorrow >= width;
}

export function nativeCommonContact(actor, ball) {
  if ([actor.x, actor.y, actor.z, ball.x, ball.y, ball.z].some(v => !Number.isInteger(v) || v < 0 || v > 0xffff)) {
    throw new RangeError('Native contact positions must be unsigned 16-bit integers');
  }
  if (word(actor.z - ball.z) >= 0x18) return false;
  return !axisCarry(actor.x, ball.x, 12, 24) && !axisCarry(actor.y, ball.y, 8, 16);
}

export function browserContact(actor, ball) {
  if (![actor.x, actor.y, ball.x, ball.y, ball.z].every(Number.isFinite)) return false;
  if (Math.abs(ball.x - actor.x) > 100 || Math.abs(ball.y - actor.y) > 100 || Math.abs(ball.z) > 100) return false;
  // Anchor both coordinates in the same safe part of the 16-bit space. Only
  // relative distance is used; the field projection has not been calibrated.
  const nativeBall = {
    x: word(BASE + Math.round((ball.x - actor.x) * X_NATIVE_PER_WORLD)),
    y: word(BASE + Math.round((ball.y - actor.y) * Y_NATIVE_PER_WORLD)),
    z: word(Math.round(ball.z * Y_NATIVE_PER_WORLD)),
  };
  return nativeCommonContact({x: BASE, y: BASE, z: 0}, nativeBall);
}

export function closestContactPlayer(players, ball) {
  let closest = null, bestDistance = Infinity;
  for (const player of players) {
    if (!browserContact(player, ball)) continue;
    const distance = (player.x - ball.x) ** 2 + (player.y - ball.y) ** 2;
    if (distance < bestDistance) { closest = player; bestDistance = distance; }
  }
  return closest;
}

// The browser's 260 ms re-pickup delay is still provisional. It prevents the
// releasing side from immediately recovering the ball, but must not block an
// opposing player who reaches a loose grounded ball during that window.
export function pickupPlayer(players, ball, lastTouchTeam, elapsedMs, previous = null, beforeTime = 1, contactInfo = null) {
  if (!Number.isFinite(elapsedMs) && elapsedMs !== Infinity) return null;
  const sender = ball.actionKind === 'keeper_throw' ? ball.keeperThrower : ball.passRolling ? ball.passSender : null;
  const knownSender = sender && sender.team === lastTouchTeam;
  const candidates = elapsedMs > 260 ? players : knownSender
    ? players.filter(player => player !== sender)
    : players.filter(player => player.team !== lastTouchTeam);
  if (previous && [previous.x,previous.y,previous.z,ball.x,ball.y,ball.z].every(Number.isFinite) && previous.z < 0 && ball.z < 0) {
    const swept = sweptAirborneContact(candidates, previous, ball, beforeTime);
    if (swept) { if(contactInfo) Object.assign(contactInfo,swept); return swept.player; }
  }
  if (beforeTime < 1) return null;
  return closestContactPlayer(candidates, ball);
}

// Sweep the existing rounded contact volume, rather than introducing a new
// collision size. The player is treated as stationary during this tick; the
// browser scale, interpolation and ordering are not validated ROM physics.
function sweptAirborneContact(players, previous, ball, beforeTime) {
  let selected=null, earliest=Infinity, nearest=Infinity;
  for (const player of players) {
    if (![player.x,player.y].every(Number.isFinite)) continue;
    let enter=0,exit=1;
    const axes=[
      [previous.x-player.x,ball.x-previous.x,-12.5/X_NATIVE_PER_WORLD,11.5/X_NATIVE_PER_WORLD],
      [previous.y-player.y,ball.y-previous.y,-8.5/Y_NATIVE_PER_WORLD,7.5/Y_NATIVE_PER_WORLD],
      [previous.z,ball.z-previous.z,-23.5/Y_NATIVE_PER_WORLD,.5/Y_NATIVE_PER_WORLD],
    ];
    for(const [start,delta,min,max] of axes){
      if(delta===0){if(start<min||start>max){enter=2;break;}continue;}
      const a=(min-start)/delta,b=(max-start)/delta;
      enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
      if(enter>exit)break;
    }
    if(enter>exit||enter>1||enter>=beforeTime||exit<0)continue;
    // Evaluate just inside the interval to honor Math.round's asymmetric ties.
    const time=Math.min(exit,enter+1e-8,(enter+beforeTime)/2),point={x:previous.x+(ball.x-previous.x)*time,y:previous.y+(ball.y-previous.y)*time,z:previous.z+(ball.z-previous.z)*time};
    const distance=(player.x-point.x)**2+(player.y-point.y)**2;
    if(browserContact(player,point)&&(enter<earliest||(enter===earliest&&distance<nearest))){earliest=enter;nearest=distance;selected={player,time,point};}
  }
  return selected;
}

// End the previous loose-ball action at the same instant possession changes.
// Ball position and velocity retain the existing grounded-contact behavior.
export function applyGroundPickup(ball, receiver) {
  if (!receiver) return false;
  Object.assign(ball, {owner:receiver, keeperThrower:null, passSender:null, actionKind:null, passRolling:false});
  return true;
}

// Browser approximation for an airborne throw-in. The contact test is based on
// the ROM's common branch; scaling, cooldown and candidate ordering are provisional.
export function collectAirborneThrow(players,ball,lastTouchTeam,elapsedMs,onReceive){
 if(ball.owner || ball.actionKind!=='throw_in' || !(ball.z<0))return null;
 const receiver=pickupPlayer(players,ball,lastTouchTeam,elapsedMs);
 if(!receiver)return null;
 const context={side:ball.throwInSide,power:ball.throwInPower,sourceTeam:ball.throwInTeam,nativeHeight:word(Math.round(ball.z*Y_NATIVE_PER_WORLD))};
 Object.assign(ball,ballFootTarget(receiver),{owner:receiver,z:0,vx:0,vy:0,vz:0,actionKind:null,passRolling:false});
 if(typeof onReceive==='function')onReceive(receiver,context);
 return receiver;
}

// Provisional goalkeeper-pass reception: reuse the same contact geometry and
// pickup policy as airborne throw-ins, without borrowing their animations.
export function collectAirborneKeeperPass(players,ball,lastTouchTeam,elapsedMs,previous=null,beforeTime=1,field=null){
 if(ball.owner||ball.actionKind!=='keeper_throw'||!(ball.z<0))return null;
 if(!Number.isFinite(elapsedMs)&&elapsedMs!==Infinity)return null;
 // A known thrower cannot recover immediately; teammates remain eligible,
 // including after the ball reaches the ground. Unknown origins retain the
 // existing team-wide cooldown.
 const contact={};
 const receiver=pickupPlayer(players,ball,lastTouchTeam,elapsedMs,previous,beforeTime,contact);
 if(!receiver)return null;
 // Do not snap an interpolated contact across a line: that would invent an
 // exit after a successful interception. Otherwise preserve normal control.
 const foot=ballFootTarget(receiver);
 const footExit=contact.point&&field&&classifyFieldExit(contact.point,{...foot,z:0},field,receiver.team);
 const position=footExit?contact.point:foot;
 Object.assign(ball,position,{owner:receiver,keeperThrower:null,z:0,vx:0,vy:0,vz:0,actionKind:null,passRolling:false});
 return receiver;
}
