import {X_NATIVE_PER_WORLD,Y_NATIVE_PER_WORLD,browserContact} from './ball-contact.mjs';
// Ground friction and coordinate scaling remain browser approximations.
export const PASS_FRICTION=0.04;
const MAX_TARGET_DISTANCE=150,MIN_TARGET_DISTANCE=12,MIN_ALIGNMENT=0.6;
// One observed B+Right release and the later linked player's relative
// position, in native 16.16; see docs/issd-pass-reference-observation.json.
// The field conversion and distance-based scaling are provisional.
export const PASS_REFERENCE=Object.freeze({
 distance:Math.hypot(6907136/65536/X_NATIVE_PER_WORLD,1270528/65536/Y_NATIVE_PER_WORLD),
 speed:Math.hypot(493824/65536/X_NATIVE_PER_WORLD,86784/65536/Y_NATIVE_PER_WORLD),
});
// Fit one Up replay's observed link time using the current ground-contact and
// friction model. The conversion and interpolation to other angles are web
// approximations, not a recovered general rule for the original game.
const upTarget={x:-1171200/65536/X_NATIVE_PER_WORLD,y:-7059968/65536/Y_NATIVE_PER_WORLD};
const upDistance=Math.hypot(upTarget.x,upTarget.y),upWeight=-upTarget.y/upDistance;
function reachesUpReference(initialSpeed){
 let x=0,y=0,speed=initialSpeed;
 for(let tick=1;tick<=31;tick++){
  x+=upTarget.x/upDistance*speed;y+=upTarget.y/upDistance*speed;
  if(browserContact(upTarget,{x,y,z:0}))return true;
  speed=Math.max(0,speed-PASS_FRICTION);
 }
 return false;
}
let low=0,high=PASS_REFERENCE.speed;
for(let i=0;i<40;i++){const mid=(low+high)/2;if(reachesUpReference(mid))high=mid;else low=mid;}
export const PASS_UP_REFERENCE=Object.freeze({distance:upDistance,speed:high,frames:31});

// Browser-only safeguard: a chosen stationary receiver should be reachable
// under the current rolling friction and contact geometry. This does not
// model a moving receiver, interception, or a recovered native targeting rule.
function reachesReceiver(ball, target, direction, initialSpeed){
 let x=ball.x,y=ball.y,speed=initialSpeed;
 while(speed>0){
  x+=direction.x*speed;y+=direction.y*speed;
  if(browserContact(target,{x,y,z:0}))return true;
  speed=Math.max(0,speed-PASS_FRICTION);
 }
 return false;
}

export function choosePassTarget(players,actor,ball,direction){
 if(!Array.isArray(players)||!actor||![ball?.x,ball?.y,direction?.x,direction?.y].every(Number.isFinite))return null;
 const directionLength=Math.hypot(direction.x,direction.y);if(!directionLength)return null;
 let best=null,bestScore=-Infinity;
 for(const player of players){
  if(player===actor||player.team!==actor.team||![player.x,player.y].every(Number.isFinite))continue;
  const dx=player.x-ball.x,dy=player.y-ball.y,distance=Math.hypot(dx,dy);
  if(distance<MIN_TARGET_DISTANCE||distance>MAX_TARGET_DISTANCE)continue;
  const alignment=(dx*direction.x+dy*direction.y)/(distance*directionLength);
  if(alignment<MIN_ALIGNMENT)continue;
  const score=alignment*2-distance/MAX_TARGET_DISTANCE;
  if(score>bestScore){best=player;bestScore=score;}
 }
 return best;
}

export function planGroundPass(ball,direction,target=null,profile='outfield'){
 if(![ball?.x,ball?.y,direction?.x,direction?.y].every(Number.isFinite))throw new RangeError('Passe inválido');
 let dx=direction.x,dy=direction.y,speed=2.5;
 if(target&&[target.x,target.y].every(Number.isFinite)){
  dx=target.x-ball.x;dy=target.y-ball.y;
  const distance=Math.hypot(dx,dy);
  if(distance>0){
   if(profile==='keeper')speed=Math.min(3.6,Math.sqrt(2*PASS_FRICTION*(distance+4)));
   else {
    const upward=Math.min(1,Math.max(0,-dy/distance)/upWeight);
    const directionalScale=1-upward*(1-PASS_UP_REFERENCE.speed/PASS_REFERENCE.speed);
    speed=PASS_REFERENCE.speed*Math.sqrt(Math.min(1,distance/PASS_REFERENCE.distance))*directionalScale;
    const unit={x:dx/distance,y:dy/distance};
    if(!reachesReceiver(ball,target,unit,speed)){
     let lower=speed,upper=PASS_REFERENCE.speed;
     if(reachesReceiver(ball,target,unit,upper)){
      for(let i=0;i<32;i++){const mid=(lower+upper)/2;if(reachesReceiver(ball,target,unit,mid))upper=mid;else lower=mid;}
      speed=Math.min(PASS_REFERENCE.speed,upper+0.001);
     }
    }
   }
  }
 }
 const length=Math.hypot(dx,dy);
 if(!length)throw new RangeError('Direção de passe inválida');
 return {direction:{x:dx/length,y:dy/length},speed};
}
