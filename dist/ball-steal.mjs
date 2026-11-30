import {browserContact} from './ball-contact.mjs';
import {browserSlidePlayerOverlap} from './native-slide-player-overlap.mjs';
import {ballFootTarget} from './dribble-contact.mjs';
import {isFallen} from './tackle-reaction.mjs';

// The slide's visual cycle and one captured fall last 30 and 40 frames.
// Collision and generic fall policies remain browser approximations.
export const SLIDE_WINDOW_TICKS=30;
export const SLIDE_FALL_TICKS=40;
export function beginSlideFall(victim,tick,startFall){
 if(typeof startFall==='function')startFall(victim);
 victim.fallUntil=tick+SLIDE_FALL_TICKS;victim.vx=0;victim.vy=0;
}

// A playable interception, not a recovered ISSD tackle/slide state machine.
export function canStealBall(player,ball,now,lastAttempt){
 if(!player||!ball||!Number.isFinite(now)||(!Number.isFinite(lastAttempt)&&lastAttempt!==-Infinity))return false;
 if(now-lastAttempt<420||!ball.owner||ball.keeperHeld===true||ball.owner===player||ball.owner.team===player.team||ball.z!==0)return false;
 return browserContact(player,ball);
}

// Browser approximation: recheck the existing contact volumes while a slide
// is active. The window, generic fall and outcomes are not native foul rules.
export function resolveActiveSlides(players,ball,tick,startFall){
 for(const actor of players){
  if(!Number.isInteger(actor.slideUntil))continue;
  if(tick>=actor.slideUntil||isFallen(actor,tick)){delete actor.slideUntil;continue;}
  const victim=ball.owner;
  if(!victim||victim.team===actor.team||ball.keeperHeld===true||ball.z!==0)continue;
  const hitBall=canStealBall(actor,ball,tick,-Infinity);
  const hitPlayer=browserSlidePlayerOverlap(actor,victim);
  if(!hitBall&&!hitPlayer)continue;
  delete actor.slideUntil;
  if(hitPlayer)beginSlideFall(victim,tick,startFall);
  if(hitBall){
   Object.assign(ball,ballFootTarget(actor),{owner:actor,keeperThrower:null,passSender:null,actionKind:null,passRolling:false,vx:0,vy:0,vz:0});
   return {team:actor.team,kind:'ball',actor,victim};
  }
  Object.assign(ball,{owner:null,actionKind:null,passRolling:false,passSender:null});
  return {team:victim.team,kind:'player',actor,victim};
 }
 return null;
}
