// Live standard-rig retargeting source tests (pure math, no GPU or real asset).
import assert from 'node:assert/strict';
import * as pc from 'playcanvas';
import { standardRig, standardSkinPalette } from '../src/ghost-standard-skin.js';
import { retargetStandardRig } from '../src/ghost-retarget.js';
let cases=0;
const qa=q=>[q.x,q.y,q.z,q.w];
const test=(name,run)=>{run();console.log(`ok ${++cases} - ${name}`);};
// Canonical R6 contract-005 rest (rig-contract.json): name, parent, local T, local R.
const CONTRACT=[
  ['Root',null,[0,0,0],[0,0,0,1]],['Hips','Root',[0,1.58,0],[0,0,0,1]],['Spine','Hips',[0,.32,0],[0,0,0,1]],['Spine1','Spine',[0,.28,0],[0,0,0,1]],
  ['Spine2','Spine1',[0,.34,0],[0,0,0,1]],['Neck','Spine2',[0,.26,0],[0,0,0,1]],['Head','Neck',[0,.22,0],[0,0,0,1]],
  ['LeftShoulder','Spine2',[.1,0,0],[0,0,-.5547,.83205]],['LeftArm','LeftShoulder',[0,.26,0],[0,0,-.196116,.980581]],['LeftArmTwist','LeftArm',[0,.27,0],[0,0,0,1]],
  ['LeftForeArm','LeftArmTwist',[0,.27,0],[0,0,0,1]],['LeftForeArmTwist','LeftForeArm',[0,.27,0],[0,0,0,1]],['LeftWrist','LeftForeArmTwist',[0,.27,0],[0,0,0,1]],
  ['LeftHand','LeftWrist',[0,.08,0],[0,0,0,1]],['RightShoulder','Spine2',[-.1,0,0],[0,0,.5547,.83205]],['RightArm','RightShoulder',[0,.26,0],[0,0,.196116,.980581]],
  ['RightArmTwist','RightArm',[0,.27,0],[0,0,0,1]],['RightForeArm','RightArmTwist',[0,.27,0],[0,0,0,1]],['RightForeArmTwist','RightForeArm',[0,.27,0],[0,0,0,1]],
  ['RightWrist','RightForeArmTwist',[0,.27,0],[0,0,0,1]],['RightHand','RightWrist',[0,.08,0],[0,0,0,1]],
  ['LeftUpLeg','Hips',[.2,0,0],[0,0,1,0]],['LeftLeg','LeftUpLeg',[0,.64,0],[0,0,0,1]],['LeftFoot','LeftLeg',[0,.72,0],[-.525731,0,0,.850651]],
  ['LeftToeBase','LeftFoot',[0,.268328,0],[0,-.973249,.229753,0]],['RightUpLeg','Hips',[-.2,0,0],[0,0,1,0]],['RightLeg','RightUpLeg',[0,.64,0],[0,0,0,1]],
  ['RightFoot','RightLeg',[0,.72,0],[-.525731,0,0,.850651]],['RightToeBase','RightFoot',[0,.268328,0],[0,-.973249,.229753,0]],
  ['LeftElbow','LeftArmTwist',[0,.27,0],[0,0,0,1]],['RightElbow','RightArmTwist',[0,.27,0],[0,0,0,1]],
];
/** Build rig + inverse binds. `order` permutes node storage; `jointOrder` the skin palette; `drop` removes joints (children reparented). */
function build({order=null,jointOrder=null,drop=[]}={}){
  let rows=CONTRACT.map(r=>[r[0],r[1],r[2].slice(),r[3].slice()]);
  for(const name of drop){
    const gone=rows.find(r=>r[0]===name),gq=new pc.Quat(...gone[3]);
    rows=rows.filter(r=>r!==gone).map(r=>{if(r[1]!==name)return r;const t=gq.transformVector(new pc.Vec3(...r[2]),new pc.Vec3()).add(new pc.Vec3(...gone[2]));return [r[0],gone[1],[t.x,t.y,t.z],qa(new pc.Quat(...gone[3]).mul(new pc.Quat(...r[3])))];});
  }
  const names=order?order.filter(n=>rows.some(r=>r[0]===n)):rows.map(r=>r[0]);
  const nodes=names.map(n=>{const r=rows.find(x=>x[0]===n);return {name:n,translation:r[2],rotation:r[3],children:[]};});
  rows.forEach(r=>{if(r[1])nodes[names.indexOf(r[1])].children.push(names.indexOf(r[0]));});
  const joints=(jointOrder??names).filter(n=>names.includes(n)).map(n=>names.indexOf(n));
  const rig=standardRig(nodes,[names.indexOf('Root')],joints,n=>Array.from(new pc.Mat4().setTRS(new pc.Vec3(...n.translation),new pc.Quat(...n.rotation),pc.Vec3.ONE).data));
  const ident=new Float32Array(joints.length*16);for(let i=0;i<joints.length;i++)ident.set(new pc.Mat4().data,i*16);
  const {world}=standardSkinPalette(rig,ident),inverse=new Float32Array(joints.length*16);
  joints.forEach((node,i)=>inverse.set(new pc.Mat4().set(Array.from(world.subarray(node*16,node*16+16))).invert().data,i*16));
  return {rig,inverse,node:name=>names.indexOf(name)};
}
const base=build();
const restWorld=standardSkinPalette(base.rig,base.inverse).world;
const restPos=(name,b=base,w=restWorld)=>Array.from(w.subarray(b.node(name)*16+12,b.node(name)*16+15));
/** Rest-like targets read from the rig itself. */
function restTargets(){
  const side=p=>({shoulder:restPos(p+'Arm'),elbow:restPos(p+'ForeArm'),hand:restPos(p+'Hand'),handRotation:null,hip:restPos(p+'UpLeg'),knee:restPos(p+'Leg'),ankle:restPos(p+'Foot')});
  return {pelvis:restPos('Hips'),yaw:0,chest:restPos('Spine2'),neckBase:restPos('Neck'),head:restPos('Head'),headRotation:[0,0,0,1],left:side('Left'),right:side('Right')};
}
/** Posed root-local world of a joint: placement applied once. */
function posed(b,result,name){
  const {world}=standardSkinPalette(b.rig,b.inverse,result),m=new pc.Mat4().set(Array.from(world.subarray(b.node(name)*16,b.node(name)*16+16)));
  const p=m.getTranslation().mulScalar(result.scale).add(new pc.Vec3(...result.rootTranslation));
  return {p,q:new pc.Quat().setFromMat4(m)};
}
const deg=(a,b)=>{const x=a.clone().normalize(),y=b.clone().normalize();return Math.acos(Math.min(1,Math.max(-1,x.dot(y))))*180/Math.PI;};
const qdeg=(a,b)=>2*Math.acos(Math.min(1,Math.abs(a.x*b.x+a.y*b.y+a.z*b.z+a.w*b.w)))*180/Math.PI;
const V=a=>new pc.Vec3(...a);

test('rest-like targets give near-identity rotations, scale 1 and identity palette',()=>{
  const r=retargetStandardRig(base.rig,base.inverse,restTargets());
  assert.ok(Math.abs(r.scale-1)<1e-6);r.rootTranslation.forEach(v=>assert.ok(Math.abs(v)<1e-6));
  for(const [node,q] of Object.entries(r.rotations)){const rest=new pc.Quat().setFromMat4(new pc.Mat4().set(Array.from(base.rig.localMatrices.subarray(+node*16,+node*16+16))));assert.ok(qdeg(new pc.Quat(...q),rest)<.5,`${base.rig.names[base.rig.jointNodes.indexOf(+node)]} ${qdeg(new pc.Quat(...q),rest)}`);}
  const {palette}=standardSkinPalette(base.rig,base.inverse,r),id=new pc.Mat4().data;
  for(let i=0;i<palette.length;i++)assert.ok(Math.abs(palette[i]-id[i%16])<1e-2,`palette ${i}`);
  assert.equal(Object.keys(r.rotations).length,20);// spine6 + 2×(clavicle,arm,forearm,elbow,thigh,shin,foot); others keep rest local
});
test('scaled targets: uniform scale and placement put Hips/Head on target, bones never stretch',()=>{
  const t=restTargets(),s=1.2,off=[.3,-.4,.5],m=p=>p.map((v,i)=>v*s+off[i]);
  const big={...t,pelvis:m(t.pelvis),chest:m(t.chest),neckBase:m(t.neckBase),head:m(t.head),left:Object.fromEntries(Object.entries(t.left).map(([k,v])=>[k,Array.isArray(v)?m(v):v])),right:Object.fromEntries(Object.entries(t.right).map(([k,v])=>[k,Array.isArray(v)?m(v):v]))};
  const r=retargetStandardRig(base.rig,base.inverse,big);assert.ok(Math.abs(r.scale-s)<1e-6);
  for(const n of ['Hips','Head','LeftHand','RightFoot'])assert.ok(posed(base,r,n).p.distance(V(m(restPos(n))))<2e-3,n);
  // Absurd scale is clamped, not trusted.
  assert.equal(retargetStandardRig(base.rig,base.inverse,{...t,head:[0,30,0]}).scale,2);
});
const overhead=(rot=[0,0,0,1],mode='flow')=>{const t=restTargets(),sh=t.left.shoulder;t.mode=mode;t.left.hand=[sh[0]+.15,sh[1]+.9,sh[2]-.1];t.left.elbow=[sh[0]+.3,sh[1]+.45,sh[2]+.1];t.left.handRotation=rot;return t;};
test('left arm overhead: hand reaches target, direction < 2°, hand world rotation follows handRotation < 2°',()=>{
  const t=overhead(),r=retargetStandardRig(base.rig,base.inverse,t),hand=posed(base,r,'LeftHand'),arm=posed(base,r,'LeftArm').p;
  assert.ok(deg(hand.p.clone().sub(arm),V(t.left.hand).sub(arm))<2);assert.ok(hand.p.distance(V(t.left.hand))<1e-3,`${hand.p.distance(V(t.left.hand))}`);
  // Bones keep rest length (no stretch).
  const fore=posed(base,r,'LeftForeArm').p;assert.ok(Math.abs(fore.distance(arm)-.54)<1e-4);
  const R=new pc.Quat().setFromEulerAngles(35,-50,20),t2=overhead(qa(R)),r2=retargetStandardRig(base.rig,base.inverse,t2),h2=posed(base,r2,'LeftHand');
  assert.ok(qdeg(h2.q.clone().mul(hand.q.clone().invert()),R)<2,'hand delta equals recorded delta');
  assert.ok(h2.p.distance(V(t2.left.hand))<1e-3);
  // Forearm twist carries a share of roll; Wrist equals Hand.
  assert.ok(qdeg(posed(base,r2,'LeftWrist').q,h2.q)<1e-3);
  const tw=posed(base,r2,'LeftForeArmTwist').q,fa=posed(base,r2,'LeftForeArm').q;assert.ok(qdeg(tw,fa)>1&&qdeg(tw,h2.q)>1,'twist between forearm and hand');
  // Elbow helper sits halfway between upper arm and forearm.
  const up=posed(base,r2,'LeftArmTwist').q,el=posed(base,r2,'LeftElbow').q;assert.ok(Math.abs(qdeg(up,el)-qdeg(el,fa))<1e-3);
});
test('hand convention: identity glove punches -Z palm down; identity saber hilt +X through the thumb side',()=>{
  const restHand=restWorld.subarray(base.node('LeftHand')*16,base.node('LeftHand')*16+16),restQ=new pc.Quat().setFromMat4(new pc.Mat4().set(Array.from(restHand)));
  for(const prefix of ['Left','Right']){
    const knuckleRest=V(restPos(prefix+'Hand')).sub(V(restPos(prefix+'ForeArm'))).normalize();
    for(const [mode,expect] of [['boxing',[[knuckleRest,[0,0,-1]],[new pc.Vec3(0,1,0),[0,1,0]]]],['flow',[[new pc.Vec3(0,0,-1),[1,0,0]],[knuckleRest,[0,-1,0]]]]]){
      const t=restTargets();t.mode=mode;const side=prefix==='Left'?t.left:t.right;side.handRotation=[0,0,0,1];
      const r=retargetStandardRig(base.rig,base.inverse,t),q=posed(base,r,prefix+'Hand').q,restHq=new pc.Quat().setFromMat4(new pc.Mat4().set(Array.from(restWorld.subarray(base.node(prefix+'Hand')*16,base.node(prefix+'Hand')*16+16))));
      const d=q.clone().mul(restHq.clone().invert());
      for(const [from,to] of expect)assert.ok(deg(d.transformVector(from,new pc.Vec3()),V(to))<1e-2,`${prefix} ${mode}`);
    }
  }
  void restQ;
});
test('head rotation is applied as the Head world rotation',()=>{
  const t=restTargets(),q=new pc.Quat().setFromEulerAngles(-20,40,10);t.headRotation=qa(q);
  assert.ok(qdeg(posed(base,retargetStandardRig(base.rig,base.inverse,t),'Head').q,q)<1e-3);
});
test('knee bend moves LeftLeg forward; ankle lands on target; body yaw turns Hips',()=>{
  const t=restTargets();t.left.ankle=[.2,.6,.2];t.left.knee=[.2,1.1,-.5];
  const r=retargetStandardRig(base.rig,base.inverse,t),knee=posed(base,r,'LeftLeg').p;
  assert.ok(knee.distance(V(restPos('LeftLeg')))>.1&&knee.z<-.1,'knee forward');assert.ok(posed(base,r,'LeftFoot').p.distance(V(t.left.ankle))<1e-3);
  assert.ok(Math.abs(knee.distance(posed(base,r,'LeftUpLeg').p)-.64)<1e-4);
  const y=restTargets();y.yaw=Math.PI/2;const hips=posed(base,retargetStandardRig(base.rig,base.inverse,y),'Hips').q;
  assert.ok(qdeg(hips,new pc.Quat().setFromEulerAngles(0,90,0))<1e-3);
});
test('names, node storage and palette order permuted: identical posed joints by name',()=>{
  const names=CONTRACT.map(r=>r[0]),shuffled=names.slice().reverse(),palette=names.slice(3).concat(names.slice(0,3));
  const p=build({order:shuffled,jointOrder:palette}),t=overhead(qa(new pc.Quat().setFromEulerAngles(10,20,30)));
  const a=retargetStandardRig(base.rig,base.inverse,t),b=retargetStandardRig(p.rig,p.inverse,t);
  for(const n of names){assert.ok(posed(base,a,n).p.distance(posed(p,b,n).p)<1e-5,n);assert.ok(qdeg(posed(base,a,n).q,posed(p,b,n).q)<1e-3,n);}
  const pa=standardSkinPalette(p.rig,p.inverse,b).palette;assert.equal(pa.length,31*16);
});
test('missing Twist/Elbow/Toe/Wrist joints are tolerated; hand still reaches and rotates',()=>{
  const drop=['LeftArmTwist','RightArmTwist','LeftForeArmTwist','RightForeArmTwist','LeftElbow','RightElbow','LeftToeBase','RightToeBase','LeftWrist'];
  const p=build({drop});assert.equal(p.rig.jointNodes.length,22);
  const t=overhead(qa(new pc.Quat().setFromEulerAngles(0,30,0)));t.left.toe=[.2,.1,-.4];
  const r=retargetStandardRig(p.rig,p.inverse,t),h=posed(p,r,'LeftHand');
  assert.ok(h.p.distance(V(t.left.hand))<1e-3,`${h.p.distance(V(t.left.hand))}`);
  const full=retargetStandardRig(base.rig,base.inverse,t);assert.ok(qdeg(h.q,posed(base,full,'LeftHand').q)<1e-3);
  const sparse=build({drop:['Spine1','LeftShoulder','LeftHand']});assert.doesNotThrow(()=>retargetStandardRig(sparse.rig,sparse.inverse,overhead()));
  assert.deepEqual(retargetStandardRig(build({drop:['Head']}).rig,base.inverse,restTargets()),{rotations:{},rootTranslation:[0,0,0],scale:1});
});
test('malformed targets reject before work',()=>{
  for(const change of [t=>t.yaw=NaN,t=>t.head=[0,1],t=>t.left.hand=[0,NaN,0],t=>t.headRotation=[0,0,0,2],t=>t.mode='rest',t=>delete t.right,t=>t.left.handRotation=[0,0,1]])
    {const t=restTargets();change(t);assert.throws(()=>retargetStandardRig(base.rig,base.inverse,t),/ghost_retarget_targets_invalid/);}
});
test('deterministic 500-pose sweep incl. degenerate/unreachable targets stays finite, unit and unstretched',()=>{
  let seed=7;const rnd=()=>((seed=(seed*16807)%2147483647)/2147483647)*2-1;
  for(let k=0;k<500;k++){
    const t=overhead(qa(new pc.Quat().setFromEulerAngles(rnd()*180,rnd()*180,rnd()*180)),k%2?'boxing':'flow');
    for(const s of [t.left,t.right])for(const key of ['hand','elbow','knee','ankle'])s[key]=k%50===0?s.shoulder.slice():s[key].map(v=>v+rnd()*1.5);
    t.yaw=rnd()*Math.PI;t.chest=t.chest.map(v=>v+rnd()*.2);
    const r=retargetStandardRig(base.rig,base.inverse,t);
    for(const q of Object.values(r.rotations)){assert.ok(q.every(Number.isFinite));assert.ok(Math.abs(Math.hypot(...q)-1)<1e-5);}
    assert.ok(Math.abs(posed(base,r,'LeftForeArm').p.distance(posed(base,r,'LeftArm').p)-.54*r.scale)<1e-4);
  }
});
test('standardSkinPalette backward compatible: clip name, null, override object and rejects',()=>{
  const q=qa(new pc.Quat().setFromEulerAngles(0,0,40)),arm=base.node('LeftArm');
  base.rig.clips.Flow={[arm]:q};
  const byName=standardSkinPalette(base.rig,base.inverse,'Flow'),byObject=standardSkinPalette(base.rig,base.inverse,{rotations:{[arm]:q}});
  assert.deepEqual(byName.palette,byObject.palette);assert.deepEqual(byName.world,byObject.world);
  assert.notDeepEqual(byName.palette,standardSkinPalette(base.rig,base.inverse).palette);
  assert.deepEqual(standardSkinPalette(base.rig,base.inverse,null).palette,standardSkinPalette(base.rig,base.inverse).palette);
  for(const bad of ['flow',{rotations:{999:[0,0,0,1]}},{rotations:{[arm]:[0,0,1]}},{rotations:null},{}])assert.throws(()=>standardSkinPalette(base.rig,base.inverse,bad),/ghost_body_pose_invalid/);
  delete base.rig.clips.Flow;
});
console.log(JSON.stringify({result:'PASS',cases,evidenceLevel:'source-only',checks:'R6 contract rest; rest identity; uniform scale/placement; overhead reach+direction; hand-delta follow; twist/elbow split; hand convention; head; knee; yaw; permuted names; missing optional joints; rejects; palette compat'}));
