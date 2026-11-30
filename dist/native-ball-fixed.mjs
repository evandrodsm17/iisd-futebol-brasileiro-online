/** Native 16.16 ball integration and shared integer coordinate translation.
 * Words are unsigned 16-bit representations; return values wrap like the ROM.
 * No conversion to browser-world units or collision handling is implied.
 */
function word(value, label) {
  if (!Number.isInteger(value) || value < 0 || value > 0xffff) throw new RangeError(`${label} must be a 16-bit word`);
  return value;
}

export function advanceNativeBallAxis(position, velocity, translation = 0) {
  const hi = word(position?.integer, 'position.integer');
  const lo = word(position?.fraction, 'position.fraction');
  const vhi = word(velocity?.integer, 'velocity.integer');
  const vlo = word(velocity?.fraction, 'velocity.fraction');
  const shift = word(translation, 'translation');
  const fractionSum = lo + vlo;
  return {
    integer: (hi + vhi + (fractionSum >= 0x10000 ? 1 : 0) + shift) & 0xffff,
    fraction: fractionSum & 0xffff
  };
}

/** Observed airborne branch only. A positive integer height may take a
 * landing/bounce branch and is intentionally reported as unsupported. */
export function advanceNativeAirborneHeight(position, velocity, acceleration) {
  const hi=word(position?.integer,'position.integer'),lo=word(position?.fraction,'position.fraction');
  const vhi=word(velocity?.integer,'velocity.integer'),vlo=word(velocity?.fraction,'velocity.fraction');
  const gravity=word(acceleration, 'acceleration');
  // 83:941F skips acceleration when both height and vertical velocity are zero.
  if ((hi|lo|vhi|vlo)===0) return {position:{integer:0,fraction:0},velocity:{integer:0,fraction:0}};
  const nextVelocity = advanceNativeBallAxis(velocity, {integer:0, fraction:gravity});
  const nextPosition = advanceNativeBallAxis(position, nextVelocity);
  if (nextPosition.integer !== 0 && (nextPosition.integer & 0x8000) === 0) return null;
  return {position:nextPosition, velocity:nextVelocity};
}

/** Observed type-1 free-ball drag when the native countdown reaches zero.
 * Covers weather 1 and component magnitudes >= 0x1000 only. It does not
 * decide when a web pass enters this native state or implement stop flags.
 */
export function observedDirectionalBGroundDrag({ballType,weather,linkA6,timer,velocityX,velocityY}) {
  if(ballType!==1||weather!==1||linkA6!==0||timer!==0)return null;
  const fromWords=(v,label)=>{
    const raw=word(v?.integer,`${label}.integer`)*65536+word(v?.fraction,`${label}.fraction`);
    return raw>=0x80000000?raw-0x100000000:raw;
  };
  const x=fromWords(velocityX,'velocityX'),y=fromWords(velocityY,'velocityY');
  if(Math.abs(x)<0x1000||Math.abs(y)<0x1000||Math.abs(x)>0x7fffffff||Math.abs(y)>0x7fffffff)return null;
  const reduce=value=>{const magnitude=Math.abs(value),result=Math.floor(magnitude/2)+Math.floor(magnitude/4);return value<0?-result:result;};
  const toWords=value=>{const raw=value<0?value+0x100000000:value;return {integer:Math.floor(raw/65536),fraction:raw%65536};};
  return {timer:12,velocityX:toWords(reduce(x)),velocityY:toWords(reduce(y))};
}

/** Two instrumented slow final impacts before a type-1 free ball rolls.
 * Values are at entry to 83:882A, after vertical acceleration. This returns
 * only the observed ball fields, not all side effects of the original code. */
export function observedDirectionalBGroundTransition({ballType,weather,flags,parameter,linkA6,timer,positionZ,velocityZ,velocityX,velocityY}) {
  if(weather!==1||flags!==1||linkA6!==0||timer!==16||!((ballType===2&&parameter===4)||(ballType===12&&parameter===1)))return null;
  const read=(v,label)=>word(v?.integer,`${label}.integer`)*65536+word(v?.fraction,`${label}.fraction`);
  const z=read(positionZ,'positionZ'),vz=read(velocityZ,'velocityZ'),x=read(velocityX,'velocityX'),y=read(velocityY,'velocityY');
  if(z!==28672||vz!==36864)return null;
  if(!((ballType===2&&x===128319&&y===0x100000000-128319)||(ballType===12&&x===0x100000000-92592&&y===33984)))return null;
  return {ballType:1,timer:12,positionZ:{integer:0,fraction:0},velocityZ:{integer:0,fraction:0},
    velocityX:{...velocityX},velocityY:{...velocityY}};
}

/** The single observed type-2 bounce branch: positive horizontal velocities,
 * first impact, weather value 1 and the captured vertical speed of 1.5 native units.
 * Other conditions return null until their branches are validated. */
export function observedType2Bounce({ballType, weather, flags, parameter, velocityX, velocityY, impactVelocity}) {
  if (ballType !== 2 || weather !== 1 || flags !== 0 || !Number.isInteger(parameter) || parameter < 0 || parameter > 0xffff) return null;
  const zhi = word(impactVelocity?.integer, 'impactVelocity.integer');
  const zlo = word(impactVelocity?.fraction, 'impactVelocity.fraction');
  const xhi = word(velocityX?.integer, 'velocityX.integer'), xlo = word(velocityX?.fraction, 'velocityX.fraction');
  const yhi = word(velocityY?.integer, 'velocityY.integer'), ylo = word(velocityY?.fraction, 'velocityY.fraction');
  if (zhi !== 1 || zlo !== 32768 || xhi >= 0x8000 || yhi >= 0x8000) return null;
  const reducedZ = Math.floor((zhi * 65536 + zlo) / 2);
  if (reducedZ < 0x6000) return null;
  const reversedZ = (0x100000000 - reducedZ) % 0x100000000;
  const reduceHorizontal = (hi, lo) => {
    const magnitude = hi * 65536 + lo;
    const reduced = Math.floor(magnitude / 2) + Math.floor(magnitude / 4);
    return {integer:Math.floor(reduced / 65536), fraction:reduced % 65536};
  };
  return {
    positionZ:{integer:0, fraction:0},
    velocityZ:{integer:Math.floor(reversedZ / 65536), fraction:reversedZ % 65536},
    velocityX:reduceHorizontal(xhi, xlo), velocityY:reduceHorizontal(yhi, ylo),
    parameter:Math.floor(parameter / 2) + Math.floor(parameter / 4), flags:1
  };
}

/** Exact type-3 replay case only. The native words and the branch conditions
 * are intentionally not mapped to browser units or generalized to other shots. */
export function observedType3ShotBounce({ballType,weather,flags,parameter,velocityX,velocityY,impactVelocity}) {
  if(ballType!==3||weather!==1||flags!==0||parameter!==11)return null;
  const xhi=word(velocityX?.integer,'velocityX.integer'),xlo=word(velocityX?.fraction,'velocityX.fraction');
  const yhi=word(velocityY?.integer,'velocityY.integer'),ylo=word(velocityY?.fraction,'velocityY.fraction');
  const zhi=word(impactVelocity?.integer,'impactVelocity.integer'),zlo=word(impactVelocity?.fraction,'impactVelocity.fraction');
  if(xhi!==5||xlo!==13052||yhi!==2||ylo!==8704||zhi!==7||zlo!==0)return null;
  const reduced=value=>Math.floor(value/2)+Math.floor(value/4);
  const toWords=value=>({integer:Math.floor(value/65536),fraction:value%65536});
  const z=(0x100000000-Math.floor((zhi*65536+zlo)/2))%0x100000000;
  return {positionZ:{integer:0,fraction:0},velocityZ:toWords(z),
    velocityX:toWords(reduced(xhi*65536+xlo)),velocityY:toWords(reduced(yhi*65536+ylo)),
    parameter:reduced(parameter),flags:1};
}

/** Exact type-5 replay case, including negative horizontal velocities. */
export function observedType5ShotBounce({ballType,weather,flags,parameter,velocityX,velocityY,impactVelocity}) {
  if(ballType!==5||weather!==1||flags!==0||parameter!==5)return null;
  const xhi=word(velocityX?.integer,'velocityX.integer'),xlo=word(velocityX?.fraction,'velocityX.fraction');
  const yhi=word(velocityY?.integer,'velocityY.integer'),ylo=word(velocityY?.fraction,'velocityY.fraction');
  const zhi=word(impactVelocity?.integer,'impactVelocity.integer'),zlo=word(impactVelocity?.fraction,'impactVelocity.fraction');
  if(xhi!==65528||xlo!==12288||yhi!==65535||ylo!==47616||zhi!==2||zlo!==4096)return null;
  const modulus=0x100000000,reduce=value=>Math.floor(value/2)+Math.floor(value/4)+Math.floor(value/8);
  const toWords=value=>({integer:Math.floor(value/65536),fraction:value%65536});
  const reduceNegative=(hi,lo)=>(modulus-reduce(modulus-(hi*65536+lo)))%modulus;
  const z=(modulus-reduce(zhi*65536+zlo))%modulus;
  return {positionZ:{integer:0,fraction:0},velocityZ:toWords(z),
    velocityX:toWords(reduceNegative(xhi,xlo)),velocityY:toWords(reduceNegative(yhi,ylo)),
    parameter:Math.floor(parameter/2)+Math.floor(parameter/4),flags:1};
}

/** Three recorded type-6 first impacts from one saved state. No inference about
 * native-to-web units, other weather, velocities or later bounces is implied. */
export function observedType6ShotBounce({ballType,weather,flags,parameter,velocityX,velocityY,impactVelocity}) {
  if(ballType!==6||weather!==1||flags!==0||parameter!==5)return null;
  const xhi=word(velocityX?.integer,'velocityX.integer'),xlo=word(velocityX?.fraction,'velocityX.fraction');
  const yhi=word(velocityY?.integer,'velocityY.integer'),ylo=word(velocityY?.fraction,'velocityY.fraction');
  const zhi=word(impactVelocity?.integer,'impactVelocity.integer'),zlo=word(impactVelocity?.fraction,'impactVelocity.fraction');
  if(xhi!==65531||xlo!==32768||zhi!==4||zlo!==44032||!((yhi===65535&&(ylo===55296||ylo===39168))||(yhi===0&&ylo===0)))return null;
  const modulus=0x100000000,toWords=value=>({integer:Math.floor(value/65536),fraction:value%65536});
  const reduce=value=>{const negative=value>=0x80000000,mag=negative?modulus-value:value;
    const result=Math.floor(mag/2)+Math.floor(mag/4);return negative?(modulus-result)%modulus:result;};
  const reversed=(modulus-Math.floor((zhi*65536+zlo)/2))%modulus;
  return {positionZ:{integer:0,fraction:0},velocityZ:toWords(reversed),
    velocityX:toWords(reduce(xhi*65536+xlo)),velocityY:toWords(reduce(yhi*65536+ylo)),
    parameter:3,flags:1};
}
