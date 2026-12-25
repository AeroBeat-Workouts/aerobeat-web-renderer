// @ts-check

/**
 * Flow saber clash geometry (aerobeat-web-assembly-eixjv). Pure and allocation-free: callers pass preallocated
 * output vectors. The blade runs along pose-local +X from the hilt tip to the saber tip.
 */

/** Pose-local blade segment (WU before pose scale): hilt tip → saber tip. */
export const SABER_BLADE_START_X=0.18;
export const SABER_BLADE_END_X=0.75;
/** Visible halo radius (pose-local WU); a clash is the two halos touching plus a small margin. */
export const SABER_HALO_RADIUS=0.0197;
/** Pose-local margins (scaled with the blade, so hosted metres and standalone world units agree): enter below
 * (2·halo + 0.01)·scale, release above (2·halo + 0.02)·scale (hysteresis). At pose scale 1 this is 2·halo·scale + 0.01 / + 0.02. */
export const SABER_CLASH_ENTER_MARGIN=0.01;
export const SABER_CLASH_RELEASE_MARGIN=0.02;

/** @typedef {{x:number,y:number,z:number}} AeroVec3Like */
/** @typedef {{x:number,y:number,z:number,set:(x:number,y:number,z:number)=>unknown}} AeroVec3Out */

/**
 * Closest points between segments p1→q1 and p2→q2 (clamped; handles parallel and degenerate segments).
 * Writes them to outA (on the first) and outB (on the second) and returns their distance.
 * @param {AeroVec3Like} p1 @param {AeroVec3Like} q1 @param {AeroVec3Like} p2 @param {AeroVec3Like} q2 @param {AeroVec3Out} outA @param {AeroVec3Out} outB
 */
export function closestPointsBetweenSegments(p1,q1,p2,q2,outA,outB){
  const d1x=q1.x-p1.x,d1y=q1.y-p1.y,d1z=q1.z-p1.z,d2x=q2.x-p2.x,d2y=q2.y-p2.y,d2z=q2.z-p2.z,rx=p1.x-p2.x,ry=p1.y-p2.y,rz=p1.z-p2.z;
  const a=d1x*d1x+d1y*d1y+d1z*d1z,e=d2x*d2x+d2y*d2y+d2z*d2z,f=d2x*rx+d2y*ry+d2z*rz,epsilon=1e-12;
  let s=0,t=0;
  if(a<=epsilon&&e<=epsilon){s=0;t=0;}
  else if(a<=epsilon){s=0;t=clamp01(f/e);}
  else{
    const c=d1x*rx+d1y*ry+d1z*rz;
    if(e<=epsilon){t=0;s=clamp01(-c/a);}
    else{
      const b=d1x*d2x+d1y*d2y+d1z*d2z,denominator=a*e-b*b;
      // Parallel segments: any s works; pick 0, then clamp t and recompute s.
      s=denominator>epsilon?clamp01((b*f-c*e)/denominator):0;
      t=(b*s+f)/e;
      if(t<0){t=0;s=clamp01(-c/a);}else if(t>1){t=1;s=clamp01((b-c)/a);}
    }
  }
  outA.set(p1.x+d1x*s,p1.y+d1y*s,p1.z+d1z*s);outB.set(p2.x+d2x*t,p2.y+d2y*t,p2.z+d2z*t);
  const dx=outA.x-outB.x,dy=outA.y-outB.y,dz=outA.z-outB.z;
  return Math.sqrt(dx*dx+dy*dy+dz*dz);
}

/**
 * Next clash state with hysteresis. `scale` is the blade's world scale (pose scale times any parent scale).
 * @param {boolean} active @param {number} distance @param {number} scale @returns {boolean}
 */
export function nextSaberClashActive(active,distance,scale){
  if(!Number.isFinite(distance)||!(scale>0))return false;
  return distance<(2*SABER_HALO_RADIUS+(active?SABER_CLASH_RELEASE_MARGIN:SABER_CLASH_ENTER_MARGIN))*scale;
}

/** @param {number} value */
function clamp01(value){return value<0?0:value>1?1:value;}
