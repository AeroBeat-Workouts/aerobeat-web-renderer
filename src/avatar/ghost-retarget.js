// @ts-check
// Live retargeting of the inferred ghost body onto a standard-v1 rig. Pure math:
// no scene, GPU, history, recording or scoring state. Rotations only. Bone lengths
// stay rest × one uniform scale; an unreachable target leaves a truthful gap.
import * as pc from 'playcanvas';

/** @typedef {import('./ghost-standard-skin.js').StandardRig} StandardRig */
/**
 * One side, root-local presentation WU. `left` drives joints named `Left*` and
 * `right` drives `Right*`, strictly by name. NOTE: the R6 contract's `Left*`
 * chain rests at +X while the rig faces -Z (the viewer's left), but GhostActor's
 * `left_wrist` side is at -X. The caller chooses the pairing.
 * @typedef {{
 *   shoulder:number[],   // `*Arm` joint (upper-arm root); aims `*Shoulder` (clavicle); unused in body mode
 *   elbow:number[],      // accepted, unused: the elbow uses an anatomical pole and rig lengths
 *   hand:number[],       // `*Hand` joint target (grip point)
 *   handRotation:number[]|null, // equipment world quaternion [x,y,z,w]; null = hand rigid on forearm
 *   hip:number[],        // informational; the rig hip follows Hips + yaw
 *   knee:number[],       // accepted, unused: the knee uses an anatomical pole and rig lengths
 *   ankle:number[],      // `*Foot` joint target; body mode keeps only its stance offset from `pelvis`
 *   toe?:number[]        // optional `*ToeBase` target (legacy mode only); else the foot is flat + body yaw
 * }} RetargetSide
 */
/**
 * Exact `targets` shape for {@link retargetStandardRig}. All points root-local WU.
 * @typedef {{
 *   mode?:'flow'|'boxing', // hand-quaternion convention; default 'flow'
 *   pelvis:number[],       // legacy mode: `Hips` joint (placement). Body mode: stance origin for ankles
 *   yaw:number,            // body yaw, radians about +Y; 0 faces -Z. Twist for Hips/spine/legs/feet
 *   chest:number[],        // legacy mode: `Spine2` joint, aimed at by `Spine`, `Spine1`
 *   neckBase:number[],     // legacy mode: `Neck` joint, aimed at by `Spine2`. Body mode: pelvis→neckBase is the lean hint
 *   head:number[],         // legacy mode: `Head` joint. Body mode: recorded eye point
 *   headRotation:number[], // head world quaternion [x,y,z,w]; identity = rest
 *   eyeHeight?:number,     // recorded standing eye height (WU). With floorY selects body mode
 *   floorY?:number,        // root-local floor height (WU). With eyeHeight selects body mode
 *   armLength?:number,     // calibrated recorded shoulder→wrist reach (WU); body mode reach mapping
 *   shoulderWidth?:number, // calibrated recorded shoulder width (WU); used only for the armLength fallback
 *   left:RetargetSide, right:RetargetSide
 * }} RetargetTargets
 */
/** `handTargets`: final root-local `*Hand` goals after reach mapping (diagnostics; absent for non-humanoid rigs).
 * @typedef {{rotations:Record<number,number[]>,rootTranslation:number[],scale:number,handTargets?:{left:number[],right:number[]}}} RetargetPose */

const UP=new pc.Vec3(0,1,0),FRONT=new pc.Vec3(0,0,-1),BACK=new pc.Vec3(0,0,1),EPS=1e-6;
const DEG=Math.PI/180;
/** Elbow pole field (Left side, +X out, -Z front): with the hand down-forward-out (ELBOW_REACH) the elbow
 * points back and down (ELBOW_POLE); every other reach carries that pole along the shortest arc
 * (overhead → out/back, punch → down/out, hang → back). A pole that must stay perpendicular to the reach
 * has to vanish somewhere (hairy-ball theorem), so the one flip sits at −ELBOW_REACH: hand up, back and
 * across behind the head, ≥ 50° from every reach in the recorded fixtures. */
const ELBOW_REACH=new pc.Vec3(.5,-.7,-.5).normalize(),ELBOW_POLE=new pc.Vec3(0,-.5,.87).normalize();
// A scale outside this range means a broken solve, not a smaller/larger athlete.
export const retargetScaleLimits=Object.freeze({min:.5,max:2});
/** Anatomical limits (degrees). A clamp may leave a truthful gap to a target; bones never stretch.
 * Min flex keeps an unreachable target from locking a limb straight (soft extension).
 * standingKnee: knee flex the body-mode scale reserves at recorded standing eye height. */
/** Recorded-reach mapping (body mode). Without a calibrated rig the lane grid is
 * fitted to the arm span: 4 WU grid width = arm span, so armLength = 2 − shoulderWidth/2
 * (shoulderWidth defaults to the legacy 0.78 WU). Mapped reach soft-clamps from
 * `knee` × avatar reach toward `max` × avatar reach. */
export const retargetReach=Object.freeze({gridSpan:4,defaultShoulderWidth:.78,knee:.8,max:.97});
/** Smooth radial clamp: identity up to knee·R, then knee·R + (max−knee)·R·tanh(excess/((max−knee)·R)).
 * Monotonic, C1 at the knee, never above max·R (reaches it only by float saturation). @param {number} r @param {number} R */
export function softReach(r,R){const a=retargetReach.knee*R,w=(retargetReach.max-retargetReach.knee)*R;return r<=a?r:a+w*Math.tanh((r-a)/w);}
/** wristSwingHold/forearmRollHold: requests beyond the limit hold it out to this angle, then fold
 * continuously back to 0 at 180° (see foldLimit), so ±180° roll never flips the hand. */
export const retargetLimits=Object.freeze({elbowFlex:150,kneeFlex:140,elbowMinFlex:10,kneeMinFlex:5,wristSwing:60,wristSwingHold:120,forearmRoll:100,forearmRollHold:130,headFromChest:70,trunkLean:25,standingKnee:16});
/** Continuous angle limit on the circle (radians in, radians out, odd in a). Identity within ±max,
 * held at ±max out to ±hold, then folded linearly to 0 at ±π. A hard clamp jumps from +max to −max
 * when a request wraps through ±π (the same rotation); folding makes ±π one value. Stateless.
 * @param {number} a @param {number} max @param {number} hold */
export function foldLimit(a,max,hold){const x=Math.abs(a),y=x<=max?x:x<=hold?max:max*Math.max(0,Math.PI-x)/(Math.PI-hold);return a<0?-y:y;}

/** @param {number[]} p */
const vec=p=>new pc.Vec3(p[0],p[1],p[2]);
/** @param {pc.Vec3} axis @param {number} radians */
const axisAngle=(axis,radians)=>new pc.Quat().setFromAxisAngle(axis,radians*180/Math.PI);
/** Component of v perpendicular to unit n. @param {pc.Vec3} v @param {pc.Vec3} n */
const perp=(v,n)=>v.clone().sub(n.clone().mulScalar(v.dot(n)));
/** Shortest arc a→b. @param {pc.Vec3} a @param {pc.Vec3} b */
const arc=(a,b)=>new pc.Quat().setFromDirections(a.clone().normalize(),b.clone().normalize());
/** Rotation taking a→b, rolled about b so secondary sa lands on sb (perpendicular
 * parts). Falls back to the plain arc when either secondary is parallel to b.
 * @param {pc.Vec3} a @param {pc.Vec3} b @param {pc.Vec3} sa @param {pc.Vec3} sb */
function align(a,b,sa,sb){
  const q=arc(a,b),n=b.clone().normalize(),from=perp(q.transformVector(sa,new pc.Vec3()),n),to=perp(sb,n);
  if(from.length()<EPS||to.length()<EPS)return q;
  from.normalize();to.normalize();
  return axisAngle(n,Math.atan2(new pc.Vec3().cross(from,to).dot(n),from.dot(to))).mul(q);
}
/** Two-bone solve from a toward t with fixed lengths. The middle joint points along
 * poleDir (perpendicular part). Reach clamps to [maxFlex fold, minFlex extension]:
 * never stretches, never locks straight, never folds past maxFlex.
 * @param {pc.Vec3} a @param {pc.Vec3} t @param {pc.Vec3} poleDir @param {number} l1 @param {number} l2 @param {number} maxFlex radians @param {number} minFlex radians
 * @returns {{mid:pc.Vec3,end:pc.Vec3,bend:pc.Vec3}} */
function twoBone(a,t,poleDir,l1,l2,maxFlex,minFlex){
  const d=t.clone().sub(a),dist=d.length(),dir=dist>EPS?d.mulScalar(1/dist):new pc.Vec3(0,-1,0);
  const span=(/** @type {number} */f)=>Math.sqrt(Math.max(0,l1*l1+l2*l2+2*l1*l2*Math.cos(f))),fold=span(maxFlex);
  const reach=Math.min(span(minFlex)-1e-6,Math.max(fold+1e-6,Math.abs(l1-l2)+1e-6,dist)),x=(l1*l1-l2*l2+reach*reach)/(2*reach);
  let bend=perp(poleDir,dir);
  if(bend.length()<EPS)bend=perp(Math.abs(dir.y)<.9?UP:BACK,dir);
  bend.normalize();
  return {mid:a.clone().add(dir.clone().mulScalar(x)).add(bend.clone().mulScalar(Math.sqrt(Math.max(0,l1*l1-x*x)))),end:a.clone().add(dir.clone().mulScalar(reach)),bend};
}
/** Same rotation with its angle limited to max radians (shortest form). @param {pc.Quat} q @param {number} max */
function limitAngle(q,max){
  const r=q.w<0?new pc.Quat(-q.x,-q.y,-q.z,-q.w):q.clone(),angle=2*Math.acos(Math.min(1,r.w));
  return angle>max?new pc.Quat().slerp(new pc.Quat(),r,max/angle):r;
}

/** @typedef {{byName:Map<string,number>,lt:pc.Vec3[],lr:pc.Quat[],rp:pc.Vec3[],rq:pc.Quat[]}} Rest */
/** @type {WeakMap<StandardRig,Rest>} */
const restCache=new WeakMap();
/** Rest local/world transforms of every glTF node; joint name → node index.
 * @param {StandardRig} rig @returns {Rest} */
function restOf(rig){
  const cached=restCache.get(rig);if(cached)return cached;
  const n=rig.parents.length,/** @type {pc.Vec3[]} */lt=[],/** @type {pc.Quat[]} */lr=[],/** @type {pc.Vec3[]} */rp=new Array(n),/** @type {pc.Quat[]} */rq=new Array(n);
  for(let i=0;i<n;i++){const m=new pc.Mat4().set(Array.from(rig.localMatrices.subarray(i*16,i*16+16)));lt.push(m.getTranslation());lr.push(new pc.Quat().setFromMat4(m));}
  /** @param {number} i */
  const visit=i=>{if(rp[i])return;const p=rig.parents[i];if(p<0){rp[i]=lt[i].clone();rq[i]=lr[i].clone();return;}visit(p);rp[i]=rq[p].transformVector(lt[i],new pc.Vec3()).add(rp[p]);rq[i]=rq[p].clone().mul(lr[i]);};
  for(let i=0;i<n;i++)visit(i);
  const rest={byName:new Map(rig.jointNodes.map((node,i)=>[rig.names[i],node])),lt,lr,rp,rq};
  restCache.set(rig,rest);return rest;
}

/**
 * Hand rest correction C: posed hand world delta = handRotation × C. Built from
 * the rig's own rest hand (palm-down T-pose): knuckle axis k = rest ForeArm→Hand,
 * back of hand = +Y ⟂ k, thumb = front (-Z) ⟂ k. Both sides use one convention;
 * left/right mirroring falls out of each chain's rest geometry.
 * - boxing: knuckles → glove local -Z (punch), back of hand → local +Y.
 *   Identity glove = straight -Z punch, palm down.
 * - flow: thumb → saber local +X (the hilt runs through the fist and the blade
 *   exits the thumb side), knuckles → local -Y. Identity saber = blade +X,
 *   knuckles down, back of hand facing outward.
 * @param {'flow'|'boxing'} mode @param {pc.Vec3} k */
function handCorrection(mode,k){
  const knuckle=k.clone().normalize();
  return mode==='boxing'?align(knuckle,new pc.Vec3(0,0,-1),UP,UP):align(perp(FRONT,knuckle),new pc.Vec3(1,0,0),knuckle,new pc.Vec3(0,-1,0));
}

const fail=()=>new TypeError('ghost_retarget_targets_invalid');
/** @param {unknown} p @param {number} [length] */
const finite=(p,length=3)=>Array.isArray(p)&&p.length===length&&p.every(Number.isFinite);
/** @param {number[]} q */
const unit=q=>{const r=new pc.Quat(q[0],q[1],q[2],q[3]);if(Math.abs(r.length()-1)>1e-3)throw fail();return r.normalize();};

/**
 * Per-frame retarget of root-local inferred body targets onto a standard rig.
 * Returns local quaternions [x,y,z,w] keyed by glTF node index (same shape as
 * `rig.clips[name]`) for `standardSkinPalette(rig, inverse, pose)`, plus rigid
 * placement: root-local point = rootTranslation + scale × palette-space point.
 * Apply placement once on the body entity (local position + uniform scale),
 * never inside the palette. Joints are found by name; missing optional joints
 * (Shoulder, Spine1/2, Neck, twists, Elbow helpers, Wrist, ToeBase) are tolerated.
 * Rigs without `Hips` or `Head` return the unplaced rest pose (empty rotations).
 *
 * Body mode (both `eyeHeight` and `floorY` given) uses the rig's own proportions:
 * - restEye = rest Head joint Y + half the head (estimated as 0.75 × rest
 *   Neck→Head joint distance; R6: 0.165 vs its authored 0.34 head bone). The rest
 *   floor is Y = 0 (contract floorY).
 * - scale = eyeHeight / standing eye (rest units), clamped. Standing eye = rest
 *   ankle height + the hip rise of a leg bent `standingKnee` at the inferred stance
 *   width/stagger + the leaned rigid trunk + the eye offset. A recorded standing eye
 *   height therefore yields a light athletic knee bend; a lower head bends further.
 * - The trunk (Hips..Head) is rigid at rest shape, tilted by the pelvis→neckBase
 *   lean hint (≤ trunkLean) and body yaw. Head joint = recorded eye point minus the
 *   head-rotated eye offset; pelvis follows from the rigid trunk.
 * - Ankle targets: floorY + scale × rest ankle height, at the inferred stance offset
 *   (side.ankle − pelvis, horizontal) from the placed pelvis. Feet stay flat + yaw.
 * - Hands: each recorded hand keeps its direction from the recorded inferred shoulder,
 *   with its distance rescaled by avatar reach (rest Arm→Wrist × scale) / recorded
 *   armLength (or the grid-span fallback, see retargetReach), placed from the avatar's
 *   own posed Arm joint, then soft-clamped (softReach) inside the avatar's reach.
 * Without them (legacy mode): scale = |pelvis→head| / rest |Hips→Head|, Hips at
 * pelvis, spine/neck/clavicles aim at chest/neckBase/head/shoulder.
 *
 * Both modes: Head = headRotation, limited to headFromChest relative to Spine2.
 * Arms/legs: fixed-length two-bone solve toward the wrist/ankle target with
 * anatomical poles (elbow: a continuous field, down/back for low reaches and out/back
 * overhead, see ELBOW_POLE; knee: forward, slightly out,
 * tracking the toes) and flex limits (min flex = soft extension, never locked). Wrist/Hand = handRotation × correction, split into swing
 * (≤ wristSwing from the forearm axis) and roll (≤ ±forearmRoll), both folded (foldLimit)
 * so requests past the hold angle ease back continuously instead of flipping at ±180°; ForeArmTwist takes
 * half the roll. Elbow helpers take half the elbow bend.
 * @param {StandardRig} rig
 * @param {Float32Array} inverseBind Call-site parity with standardSkinPalette; unused
 *   (rest comes from the hierarchy, which the importer proves matches the binds).
 * @param {RetargetTargets} targets
 * @returns {RetargetPose}
 */
export function retargetStandardRig(rig,inverseBind,targets){
  void inverseBind;
  const sides=[targets?.left,targets?.right],optional=(/** @type {unknown} */v,/** @type {boolean} */positive)=>v===undefined||(typeof v==='number'&&Number.isFinite(v)&&(!positive||v>0));
  if(!targets||!['flow','boxing',undefined].includes(targets.mode)||!Number.isFinite(targets.yaw)||!finite(targets.headRotation,4)||!optional(targets.eyeHeight,true)||!optional(targets.floorY,false)||!optional(targets.armLength,true)||!optional(targets.shoulderWidth,true)||![targets.pelvis,targets.chest,targets.neckBase,targets.head].every(p=>finite(p))||!sides.every(s=>s&&[s.shoulder,s.elbow,s.hand,s.hip,s.knee,s.ankle].every(p=>finite(p))&&(s.toe===undefined||finite(s.toe))&&(s.handRotation===null||finite(s.handRotation,4))))throw fail();
  const rest=restOf(rig),{lt,lr,rp,rq}=rest,mode=targets.mode??'flow';
  /** @param {string} name */
  const node=name=>rest.byName.get(name)??-1;
  const hips=node('Hips'),head=node('Head'),neck=node('Neck'),spine2=node('Spine2');
  // Not a humanoid standard rig (e.g. synthetic chains): keep the unplaced rest pose.
  if(hips<0||head<0)return {rotations:{},rootTranslation:[0,0,0],scale:1};
  const clampScale=(/** @type {number} */v)=>Math.min(retargetScaleLimits.max,Math.max(retargetScaleLimits.min,Number.isFinite(v)?v:1));
  const yawQ=axisAngle(UP,targets.yaw),headIn=unit(targets.headRotation),restTrunk=rp[head].clone().sub(rp[hips]);
  /** Head world delta limited relative to the chest delta. @param {pc.Quat} chestQ */
  const limitHead=chestQ=>chestQ.clone().mul(limitAngle(chestQ.clone().invert().mul(headIn),retargetLimits.headFromChest*DEG));
  const body=targets.eyeHeight!==undefined&&targets.floorY!==undefined;
  /** @param {string} prefix @param {string} name */
  const sideNode=(prefix,name)=>node(prefix+name);
  /** Outward sign of a side in rest (+1 = +X). @param {string} prefix */
  const outSign=prefix=>{const n=[sideNode(prefix,'Arm'),sideNode(prefix,'UpLeg')].find(k=>k>=0)??-1;return n<0?(prefix==='Left'?1:-1):Math.sign(rp[n].x-rp[hips].x)||1;};

  let scale=1,root=new pc.Vec3(),bodyQ=yawQ;
  /** @type {Map<string,pc.Vec3>} */ const ankles=new Map();
  if(body){
    const E=/** @type {number} */(targets.eyeHeight),floor=/** @type {number} */(targets.floorY);
    const eyeOff=neck>=0?.75*rp[head].distance(rp[neck]):.055*rp[head].y,restEye=rp[head].y+eyeOff;
    // Lean hint, limited; rigid trunk = lean × yaw.
    const hint=vec(targets.neckBase).sub(vec(targets.pelvis));
    let lean=new pc.Quat();
    if(hint.length()>EPS){const u=hint.normalize(),tilt=Math.acos(Math.min(1,Math.max(-1,u.y)));lean=limitAngle(arc(UP,u),Math.min(tilt,retargetLimits.trunkLean*DEG));}
    bodyQ=lean.clone().mul(yawQ);
    // Stance offsets (horizontal, WU) from the inferred pelvis.
    /** @type {Map<string,pc.Vec3>} */ const stance=new Map();
    for(const [prefix,side] of /** @type {[string,RetargetSide][]} */([['Left',targets.left],['Right',targets.right]])){const o=vec(side.ankle).sub(vec(targets.pelvis));o.y=0;stance.set(prefix,o);}
    // Standing height in rest units = ankle + bent-leg rise + leaned trunk + eye offset.
    // The stance width depends on scale, so iterate a few times (converges fast).
    const trunkRise=bodyQ.transformVector(restTrunk,new pc.Vec3()).y;
    scale=clampScale(E/restEye);
    for(let pass=0;pass<4;pass++){
      let hipY=rp[hips].y;
      for(const prefix of ['Left','Right']){
        const up=sideNode(prefix,'UpLeg'),knee=sideNode(prefix,'Leg'),foot=sideNode(prefix,'Foot');if(up<0||knee<0||foot<0)continue;
        const l1=rp[knee].distance(rp[up]),l2=rp[foot].distance(rp[knee]),hip=bodyQ.transformVector(rp[up].clone().sub(rp[hips]),new pc.Vec3());
        const flat=hip.clone();flat.y=0;
        const h=/** @type {pc.Vec3} */(stance.get(prefix)).clone().mulScalar(1/scale).sub(flat).length(),reach=Math.sqrt(l1*l1+l2*l2+2*l1*l2*Math.cos(retargetLimits.standingKnee*DEG));
        hipY=Math.min(hipY,rp[foot].y+Math.sqrt(Math.max(0,reach*reach-h*h))-hip.y);
      }
      scale=clampScale(E/Math.max(.5*restEye,hipY+trunkRise+eyeOff));
    }
    const headQ=limitHead(bodyQ),headJoint=vec(targets.head).sub(headQ.transformVector(new pc.Vec3(0,eyeOff*scale,0),new pc.Vec3()));
    const pelvis=headJoint.clone().sub(bodyQ.transformVector(restTrunk,new pc.Vec3()).mulScalar(scale));
    root=pelvis.clone().sub(rp[hips].clone().mulScalar(scale));
    for(const prefix of ['Left','Right']){const foot=sideNode(prefix,'Foot');if(foot<0)continue;const a=pelvis.clone().add(/** @type {pc.Vec3} */(stance.get(prefix)));a.y=floor+rp[foot].y*scale;ankles.set(prefix,a);}
  }else{
    scale=clampScale(vec(targets.head).distance(vec(targets.pelvis))/restTrunk.length());
    root=vec(targets.pelvis).sub(rp[hips].clone().mulScalar(scale));
  }
  // Solve in palette space: targets go through the inverse rigid placement.
  /** @param {number[]|pc.Vec3} p */
  const model=p=>(Array.isArray(p)?vec(p):p.clone()).sub(root).mulScalar(1/scale);

  /** @type {(pc.Quat|null)[]} */ const wq=rig.parents.map(()=>null);
  /** @type {pc.Vec3[]} */ const wp=[];
  /** Each rule returns a node's world delta (rest world → posed world). @type {Map<number,(i:number)=>pc.Quat>} */
  const rules=new Map();
  /** Posed world rotation (and wp position), parents first. @param {number} i @returns {pc.Quat} */
  const world=i=>{
    const known=wq[i];if(known)return known;
    const p=rig.parents[i],pq=p<0?new pc.Quat():world(p);
    wp[i]=p<0?lt[i].clone():pq.transformVector(lt[i],new pc.Vec3()).add(wp[p]);
    const rule=rules.get(i),q=rule?rule(i).mul(rq[i]).normalize():pq.clone().mul(lr[i]);
    wq[i]=q;return q;
  };
  /** @param {number} i */
  const delta=i=>i<0?new pc.Quat():world(i).clone().mul(rq[i].clone().invert());
  /** Swing the rest bone direction (i→end) onto wp[i]→target, from a twist reference.
   * @param {number} i @param {number} end @param {pc.Vec3} target @param {pc.Quat} ref */
  const aim=(i,end,target,ref)=>{
    const restDir=rp[end].clone().sub(rp[i]),d=target.clone().sub(wp[i]);
    if(d.length()<EPS||restDir.length()<EPS)return ref.clone();
    return arc(ref.transformVector(restDir,new pc.Vec3()),d).mul(ref);
  };
  /** Register a rule when the bone and its first present end joint exist.
   * @param {string} bone @param {string[]} ends @param {(i:number,end:number)=>pc.Quat} rule */
  const add=(bone,ends,rule)=>{const i=node(bone),end=ends.map(node).find(n=>n>=0)??-1;if(i>=0&&end>=0)rules.set(i,n=>rule(n,end));};
  /** Fixed-length limb: upper aims at the solved middle joint, rolled so its rest
   * bend side (restBend, the side the distal bone folds toward) faces away from the
   * pole; lower hinges from upper to the solved (flex-limited) end point.
   * @param {string} upper @param {string} lower @param {string[]} ends @param {()=>pc.Vec3} target
   * @param {(start:pc.Vec3)=>pc.Vec3} pole Direction the middle joint points. @param {pc.Vec3} restBend @param {number} maxFlex degrees @param {number} minFlex degrees */
  const limb=(upper,lower,ends,target,pole,restBend,maxFlex,minFlex)=>{
    const mid=node(lower);if(mid<0)return;
    /** @type {pc.Vec3|null} */ let solvedEnd=null;
    add(upper,[lower],(i)=>{
      const end=ends.map(node).find(n=>n>=0)??-1;if(end<0)return aim(i,mid,target(),yawQ);
      const l1=rp[mid].distance(rp[i]),l2=rp[end].distance(rp[mid]),r=twoBone(wp[i],target(),pole(wp[i]),l1,l2,maxFlex*DEG,minFlex*DEG),u=r.mid.clone().sub(wp[i]);
      solvedEnd=r.end;
      return align(rp[mid].clone().sub(rp[i]),u,restBend,perp(r.bend.clone().mulScalar(-1),u.clone().normalize()));
    });
    add(lower,ends,(i,end)=>aim(i,end,solvedEnd??target(),delta(rig.parents[i])));
  };

  if(body){
    // Rigid trunk: only Hips rotates; Spine..Neck and clavicles keep rest locals.
    rules.set(hips,()=>bodyQ.clone());
  }else{
    rules.set(hips,()=>yawQ.clone());
    const chest=model(targets.chest);
    add('Spine',['Spine1','Spine2','Neck'],(i,end)=>aim(i,end,chest,yawQ));
    add('Spine1',['Spine2','Neck'],(i,end)=>aim(i,end,chest,yawQ));
    add('Spine2',['Neck'],(i,end)=>aim(i,end,model(targets.neckBase),yawQ));
    add('Neck',['Head'],(i,end)=>aim(i,end,model(targets.head),yawQ));
  }
  rules.set(head,()=>limitHead(delta(spine2>=0?spine2:rig.parents[head])));

  /** Second-pass wrist re-aim after the hand limits are known. @type {(()=>void)[]} */ const reaim=[];
  /** Per side hand goal (palette units). @type {Map<string,()=>pc.Vec3>} */ const goals=new Map();
  const shoulderWidth=targets.shoulderWidth??retargetReach.defaultShoulderWidth,recordedArm=targets.armLength??Math.max(EPS,retargetReach.gridSpan/2-shoulderWidth/2);
  for(const [prefix,side] of /** @type {[string,RetargetSide][]} */([['Left',targets.left],['Right',targets.right]])){
    /** @param {string} name */
    const n=name=>sideNode(prefix,name),o=outSign(prefix);
    const fore=n('ForeArm'),wrist=n('Wrist'),hand=n('Hand'),arm=n('Arm');
    const handQ=side.handRotation&&hand>=0&&fore>=0?unit(side.handRotation).mul(handCorrection(mode,rp[hand].clone().sub(rp[fore]))):null;
    // Reach to the joint the arm solve ends at: Wrist (rotated hand), else the rigid Hand.
    const reachEnd=(handQ?[wrist,hand]:[hand,wrist]).find(k=>k>=0)??-1;
    // Body mode: recorded shoulder→hand, rescaled to the avatar's reach, from the avatar's posed Arm
    // (palette units; known once world(Arm) has placed it). Legacy mode keeps the raw target.
    const restReach=arm>=0&&fore>=0&&reachEnd>=0?rp[fore].distance(rp[arm])+rp[reachEnd].distance(rp[fore]):0;
    const recorded=vec(side.hand).sub(vec(side.shoulder)).mulScalar(restReach/recordedArm);
    const handGoal=()=>{
      if(!body||restReach<=0||!wp[arm])return model(side.hand);
      const r=recorded.length();return r<EPS?wp[arm].clone():wp[arm].clone().add(recorded.clone().mulScalar(softReach(r,restReach)/r));
    };
    goals.set(prefix,handGoal);
    // The forearm ends at Wrist; aim it so the rotated Wrist→Hand offset lands Hand on target.
    // Pass 1 uses the unlimited hand rotation; later passes re-aim with the limited one.
    /** @type {pc.Quat|null} */ let handNow=handQ;
    const wristTarget=()=>{const g=handGoal();return handNow&&wrist>=0?g.sub(handNow.transformVector(rp[hand].clone().sub(rp[wrist]),new pc.Vec3())):g;};
    if(!body)add(prefix+'Shoulder',[prefix+'Arm'],(i,end)=>aim(i,end,model(side.shoulder),yawQ));
    // Elbow pole: ELBOW_POLE carried along the shortest arc from ELBOW_REACH to the actual reach
    // (trunk frame, mirrored per side). Continuous in the reach except at −ELBOW_REACH; the old
    // down/out blend flipped the bend plane whenever the reach crossed its pole line.
    const trunk=()=>body?bodyQ:yawQ;
    const elbowPole=(/** @type {pc.Vec3} */start)=>{
      const q=trunk(),d=q.clone().invert().transformVector(wristTarget().sub(start),new pc.Vec3());d.x*=o;
      const p=d.length()<EPS?ELBOW_POLE.clone():arc(ELBOW_REACH,d).transformVector(ELBOW_POLE,new pc.Vec3());
      // Roll the bend plane forward as a boxing reach crosses the chest. Rotating
      // around the reach preserves pole length and avoids a blend through zero.
      if(body&&mode==='boxing'&&restReach>EPS){
        const cross=Math.min(1,Math.max(0,(-d.x/restReach-.2)/.5));
        if(cross)axisAngle(d.normalize(),-Math.PI/2*cross).transformVector(p,p);
      }
      p.x*=o;
      return q.transformVector(p,new pc.Vec3());
    };
    limb(prefix+'Arm',prefix+'ForeArm',handQ?[prefix+'Wrist',prefix+'Hand']:[prefix+'Hand',prefix+'Wrist'],wristTarget,elbowPole,FRONT,retargetLimits.elbowFlex,retargetLimits.elbowMinFlex);
    if(handQ){
      const axisEnd=[wrist,hand].find(k=>k>=0)??hand,axis=rp[axisEnd].clone().sub(rp[fore]).normalize();
      /** @type {{hand:pc.Quat,twist:pc.Quat}|null} */ let solved=null;
      // Forearm-relative hand rotation = swing × roll about the rest forearm axis; both limited.
      const limited=()=>{
        if(solved)return solved;
        const F=delta(fore),rel=F.clone().invert().mul(handQ),dot=rel.x*axis.x+rel.y*axis.y+rel.z*axis.z;
        let angle=2*Math.atan2(dot,rel.w);if(angle>Math.PI)angle-=2*Math.PI;else if(angle<-Math.PI)angle+=2*Math.PI;
        const twist=axisAngle(axis,angle),swing=rel.clone().mul(twist.clone().invert());
        // Both limits fold (foldLimit) instead of clamping: continuous through roll ±180°. Near swing 180°
        // the swing/twist split is ambiguous, so the roll fades with the folded swing (identity at 180°).
        const sw=swing.w<0?new pc.Quat(-swing.x,-swing.y,-swing.z,-swing.w):swing,swingAngle=2*Math.acos(Math.min(1,sw.w)),maxSwing=retargetLimits.wristSwing*DEG;
        const swingOut=foldLimit(swingAngle,maxSwing,retargetLimits.wristSwingHold*DEG),fade=swingAngle>retargetLimits.wristSwingHold*DEG?swingOut/maxSwing:1;
        const swingQ=swingAngle>EPS?new pc.Quat().slerp(new pc.Quat(),sw,swingOut/swingAngle):sw;
        const roll=fade*foldLimit(angle,retargetLimits.forearmRoll*DEG,retargetLimits.forearmRollHold*DEG);
        solved={hand:F.clone().mul(swingQ).mul(axisAngle(axis,roll)),twist:F.clone().mul(axisAngle(axis,roll/2))};
        return solved;
      };
      // Half of the limited roll goes to the twist bone.
      add(prefix+'ForeArmTwist',[prefix+'Wrist',prefix+'Hand'],()=>limited().twist.clone());
      for(const k of [wrist,hand])if(k>=0)rules.set(k,()=>limited().hand.clone());
      reaim.push(()=>{handNow=limited().hand;solved=null;});
    }
    if(fore>=0)add(prefix+'Elbow',[prefix+'Elbow'],i=>new pc.Quat().slerp(delta(rig.parents[i]),delta(fore),.5));
    // Knee points forward and slightly out (tracks the toes).
    const kneePole=()=>yawQ.transformVector(new pc.Vec3(o*.25,0,-1),new pc.Vec3()).normalize();
    const ankle=ankles.get(prefix);
    const ankleTarget=ankle?model(ankle):model(side.ankle);
    limb(prefix+'UpLeg',prefix+'Leg',[prefix+'Foot'],()=>ankleTarget,kneePole,BACK,retargetLimits.kneeFlex,retargetLimits.kneeMinFlex);
    const foot=n('Foot'),toe=side.toe,toeNode=n('ToeBase');
    if(foot>=0)rules.set(foot,!body&&toe&&toeNode>=0?i=>aim(i,toeNode,model(toe),yawQ):()=>yawQ.clone());
  }

  // Limited wrists move the Hand off the forearm line; re-aim the forearm a few times (fixed point, converges to <1 mm).
  for(let pass=0;pass<4&&reaim.length;pass++){for(const i of rules.keys())world(i);for(const f of reaim)f();wq.fill(null);wp.length=0;}
  /** @type {Record<number,number[]>} */ const rotations={};
  for(const i of rules.keys()){
    const p=rig.parents[i],local=(p<0?new pc.Quat():world(p).clone().invert()).mul(world(i)).normalize();
    rotations[i]=[local.x,local.y,local.z,local.w];
  }
  /** @param {string} prefix @param {number[]} raw */
  const goalOut=(prefix,raw)=>{const g=goals.get(prefix);if(!g)return raw.slice();const v=g().mulScalar(scale).add(root);return [v.x,v.y,v.z];};
  return {rotations,rootTranslation:[root.x,root.y,root.z],scale,handTargets:{left:goalOut('Left',targets.left.hand),right:goalOut('Right',targets.right.hand)}};
}
