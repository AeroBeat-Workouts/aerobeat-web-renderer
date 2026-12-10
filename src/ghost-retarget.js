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
 *   shoulder:number[],   // `*Arm` joint (upper-arm root); aims `*Shoulder` (clavicle)
 *   elbow:number[],      // bend hint (pole) for the arm; the elbow uses rig lengths
 *   hand:number[],       // `*Hand` joint target (grip point)
 *   handRotation:number[]|null, // equipment world quaternion [x,y,z,w]; null = hand rigid on forearm
 *   hip:number[],        // informational; the rig hip follows Hips + yaw
 *   knee:number[],       // bend hint (pole) for the leg; the knee uses rig lengths
 *   ankle:number[],      // `*Foot` joint target
 *   toe?:number[]        // optional `*ToeBase` joint target; else the foot keeps rest pitch + body yaw
 * }} RetargetSide
 */
/**
 * Exact `targets` shape for {@link retargetStandardRig}. All points root-local WU.
 * @typedef {{
 *   mode?:'flow'|'boxing', // hand-quaternion convention; default 'flow'
 *   pelvis:number[],       // `Hips` joint (placement)
 *   yaw:number,            // body yaw, radians about +Y; 0 faces -Z. Twist for Hips/spine/legs/feet
 *   chest:number[],        // `Spine2` joint; aimed at by `Spine`, `Spine1`
 *   neckBase:number[],     // `Neck` joint; aimed at by `Spine2`
 *   head:number[],         // `Head` joint (skull base); aimed at by `Neck`
 *   headRotation:number[], // head world quaternion [x,y,z,w]; identity = rest
 *   left:RetargetSide, right:RetargetSide
 * }} RetargetTargets
 */
/** @typedef {{rotations:Record<number,number[]>,rootTranslation:number[],scale:number}} RetargetPose */

const UP=new pc.Vec3(0,1,0),FRONT=new pc.Vec3(0,0,-1),BACK=new pc.Vec3(0,0,1),EPS=1e-6;
// A scale outside this range means a broken solve, not a smaller/larger athlete.
export const retargetScaleLimits=Object.freeze({min:.5,max:2});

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
/** Two-bone solve from a toward t with fixed lengths; bend toward pole. Never stretches.
 * @param {pc.Vec3} a @param {pc.Vec3} t @param {pc.Vec3} pole @param {pc.Vec3} fallback @param {number} l1 @param {number} l2 */
function twoBone(a,t,pole,fallback,l1,l2){
  const d=t.clone().sub(a),dist=d.length(),dir=dist>EPS?d.mulScalar(1/dist):new pc.Vec3(0,-1,0);
  const reach=Math.min(l1+l2-1e-6,Math.max(Math.abs(l1-l2)+1e-6,dist)),x=(l1*l1-l2*l2+reach*reach)/(2*reach);
  let bend=perp(pole.clone().sub(a),dir);
  if(bend.length()<EPS)bend=perp(fallback,dir);
  if(bend.length()<EPS)bend=perp(Math.abs(dir.y)<.9?UP:BACK,dir);
  return a.clone().add(dir.mulScalar(x)).add(bend.normalize().mulScalar(Math.sqrt(Math.max(0,l1*l1-x*x))));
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
 * (Shoulder, Spine1/2, twists, Elbow helpers, Wrist, ToeBase) are tolerated.
 * Rigs without `Hips` or `Head` return the unplaced rest pose (empty rotations).
 * Method: scale = |pelvis→head| / rest |Hips→Head| (clamped). Top-down, every
 * mapped bone's world rotation swings its rest bone direction onto the target
 * direction. Twist references: body yaw (Hips, spine, neck, clavicles, thighs,
 * feet); the bend plane (upper arm/thigh, rest bend front/back); the parent
 * (forearm/shin hinge). Head = headRotation. Wrist/Hand = handRotation ×
 * correction; ForeArmTwist takes half of the forearm→hand roll; Elbow helpers
 * take half the elbow bend. Arms/legs use a fixed-length two-bone solve
 * toward the hand/ankle with the supplied elbow/knee as bend hint.
 * @param {StandardRig} rig
 * @param {Float32Array} inverseBind Call-site parity with standardSkinPalette; unused
 *   (rest comes from the hierarchy, which the importer proves matches the binds).
 * @param {RetargetTargets} targets
 * @returns {RetargetPose}
 */
export function retargetStandardRig(rig,inverseBind,targets){
  void inverseBind;
  const sides=[targets?.left,targets?.right];
  if(!targets||!['flow','boxing',undefined].includes(targets.mode)||!Number.isFinite(targets.yaw)||!finite(targets.headRotation,4)||![targets.pelvis,targets.chest,targets.neckBase,targets.head].every(p=>finite(p))||!sides.every(s=>s&&[s.shoulder,s.elbow,s.hand,s.hip,s.knee,s.ankle].every(p=>finite(p))&&(s.toe===undefined||finite(s.toe))&&(s.handRotation===null||finite(s.handRotation,4))))throw fail();
  const rest=restOf(rig),{lt,lr,rp,rq}=rest,mode=targets.mode??'flow';
  /** @param {string} name */
  const node=name=>rest.byName.get(name)??-1;
  const hips=node('Hips'),head=node('Head');
  // Not a humanoid standard rig (e.g. synthetic chains): keep the unplaced rest pose.
  if(hips<0||head<0)return {rotations:{},rootTranslation:[0,0,0],scale:1};
  const span=vec(targets.head).distance(vec(targets.pelvis))/rp[head].distance(rp[hips]);
  const scale=Math.min(retargetScaleLimits.max,Math.max(retargetScaleLimits.min,Number.isFinite(span)?span:1));
  const root=vec(targets.pelvis).sub(rp[hips].clone().mulScalar(scale));
  // Solve in palette space: targets go through the inverse rigid placement.
  /** @param {number[]} p */
  const model=p=>vec(p).sub(root).mulScalar(1/scale);
  const yawQ=axisAngle(UP,targets.yaw);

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
  /** Fixed-length limb: upper aims at the solved middle joint (rolled into the bend
   * plane), lower hinges from upper toward the end target.
   * @param {string} upper @param {string} lower @param {string[]} ends @param {pc.Vec3} target @param {pc.Vec3} pole @param {pc.Vec3} restBend */
  const limb=(upper,lower,ends,target,pole,restBend)=>{
    const mid=node(lower);if(mid<0)return;
    add(upper,[lower],(i)=>{
      const end=ends.map(node).find(n=>n>=0)??-1;if(end<0)return aim(i,mid,pole,yawQ);
      const bendRef=yawQ.transformVector(restBend,new pc.Vec3());
      const m=twoBone(wp[i],target,pole,bendRef.clone().mulScalar(-1),rp[mid].distance(rp[i]),rp[end].distance(rp[mid])),u=m.clone().sub(wp[i]);
      const s=perp(target.clone().sub(m),u.clone().normalize());
      return align(rp[mid].clone().sub(rp[i]),u,restBend,s.length()>1e-4*u.length()?s:bendRef);
    });
    add(lower,ends,(i,end)=>aim(i,end,target,delta(rig.parents[i])));
  };

  rules.set(hips,()=>yawQ.clone());
  const chest=model(targets.chest);
  add('Spine',['Spine1','Spine2','Neck'],(i,end)=>aim(i,end,chest,yawQ));
  add('Spine1',['Spine2','Neck'],(i,end)=>aim(i,end,chest,yawQ));
  add('Spine2',['Neck'],(i,end)=>aim(i,end,model(targets.neckBase),yawQ));
  add('Neck',['Head'],(i,end)=>aim(i,end,model(targets.head),yawQ));
  const headQ=unit(targets.headRotation);rules.set(head,()=>headQ.clone());

  for(const [prefix,side] of /** @type {[string,RetargetSide][]} */([['Left',targets.left],['Right',targets.right]])){
    /** @param {string} name */
    const n=name=>node(prefix+name);
    const fore=n('ForeArm'),wrist=n('Wrist'),hand=n('Hand'),handTarget=model(side.hand);
    const handQ=side.handRotation&&hand>=0&&fore>=0?unit(side.handRotation).mul(handCorrection(mode,rp[hand].clone().sub(rp[fore]))):null;
    // The forearm ends at Wrist; aim it so the rotated Wrist→Hand offset lands Hand on target.
    const wristTarget=handQ&&wrist>=0?handTarget.clone().sub(handQ.transformVector(rp[hand].clone().sub(rp[wrist]),new pc.Vec3())):handTarget;
    add(prefix+'Shoulder',[prefix+'Arm'],(i,end)=>aim(i,end,model(side.shoulder),yawQ));
    // Without a hand rotation the hand stays rigid and collinear, so aim the Hand joint itself.
    limb(prefix+'Arm',prefix+'ForeArm',handQ?[prefix+'Wrist',prefix+'Hand']:[prefix+'Hand',prefix+'Wrist'],wristTarget,model(side.elbow),FRONT);
    if(handQ){
      // Half of the forearm→hand roll about the forearm axis goes to the twist bone.
      add(prefix+'ForeArmTwist',[prefix+'Wrist',prefix+'Hand'],(i,end)=>{
        const base=delta(fore),r=base.clone().invert().mul(handQ),axis=rp[end].clone().sub(rp[fore]).normalize();
        let angle=2*Math.atan2(r.x*axis.x+r.y*axis.y+r.z*axis.z,r.w);
        if(angle>Math.PI)angle-=2*Math.PI;else if(angle<-Math.PI)angle+=2*Math.PI;
        return base.mul(axisAngle(axis,angle/2));
      });
      for(const k of [wrist,hand])if(k>=0)rules.set(k,()=>handQ.clone());
    }
    if(fore>=0)add(prefix+'Elbow',[prefix+'Elbow'],i=>new pc.Quat().slerp(delta(rig.parents[i]),delta(fore),.5));
    limb(prefix+'UpLeg',prefix+'Leg',[prefix+'Foot'],model(side.ankle),model(side.knee),BACK);
    const foot=n('Foot'),toe=side.toe,toeNode=n('ToeBase');
    if(foot>=0)rules.set(foot,toe&&toeNode>=0?i=>aim(i,toeNode,model(toe),yawQ):()=>yawQ.clone());
  }

  /** @type {Record<number,number[]>} */ const rotations={};
  for(const i of rules.keys()){
    const p=rig.parents[i],local=(p<0?new pc.Quat():world(p).clone().invert()).mul(world(i)).normalize();
    rotations[i]=[local.x,local.y,local.z,local.w];
  }
  return {rotations,rootTranslation:[root.x,root.y,root.z],scale};
}
