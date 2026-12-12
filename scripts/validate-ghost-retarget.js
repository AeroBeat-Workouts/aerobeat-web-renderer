// Live standard-rig retargeting source tests (pure math, no GPU or real asset).
import assert from 'node:assert/strict';
import * as pc from 'playcanvas';
import { standardRig, standardSkinPalette } from '../src/ghost-standard-skin.js';
import { retargetStandardRig, softReach, retargetReach, retargetLimits, foldLimit } from '../src/ghost-retarget.js';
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
  // Intentional change: straight limbs now roll about their own axis so elbows/knees face the
  // anatomical pole (elbow down/back/out, knee forward/slightly out); joint positions stay at rest.
  const armRoll=new Set(['Arm','ArmTwist','ForeArm','ForeArmTwist','Wrist','Hand','Elbow','UpLeg','Leg','Foot','ToeBase'].flatMap(n=>['Left'+n,'Right'+n]));
  // Intentional change: fully extended targets are held at soft extension (elbow 10°, knee 5° min flex),
  // so limb joints move a few cm toward their poles; the trunk, shoulders and hips stay exactly at rest.
  for(const name of CONTRACT.map(r=>r[0]))assert.ok(posed(base,r,name).p.distance(V(restPos(name)))<(armRoll.has(name)?.06:1e-3),`${name} position`);
  for(const p of ['Left','Right']){assert.ok(posed(base,r,p+'Hand').p.distance(V(restPos(p+'Hand')))<.01);assert.ok(posed(base,r,p+'Foot').p.distance(V(restPos(p+'Foot')))<.005);}
  for(const [node,q] of Object.entries(r.rotations)){if(armRoll.has(base.rig.names[base.rig.jointNodes.indexOf(+node)]))continue;const rest=new pc.Quat().setFromMat4(new pc.Mat4().set(Array.from(base.rig.localMatrices.subarray(+node*16,+node*16+16))));assert.ok(qdeg(new pc.Quat(...q),rest)<.5,`${base.rig.names[base.rig.jointNodes.indexOf(+node)]} ${qdeg(new pc.Quat(...q),rest)}`);}
  const {palette}=standardSkinPalette(base.rig,base.inverse,r),id=new pc.Mat4().data;
  for(let i=0;i<palette.length;i++)if(!armRoll.has(base.rig.names[i/16|0]))assert.ok(Math.abs(palette[i]-id[i%16])<1e-2,`palette ${i}`);
  assert.equal(Object.keys(r.rotations).length,20);// spine6 + 2×(clavicle,arm,forearm,elbow,thigh,shin,foot); others keep rest local
});
test('scaled targets: uniform scale and placement put Hips/Head on target, bones never stretch',()=>{
  const t=restTargets(),s=1.2,off=[.3,-.4,.5],m=p=>p.map((v,i)=>v*s+off[i]);
  const big={...t,pelvis:m(t.pelvis),chest:m(t.chest),neckBase:m(t.neckBase),head:m(t.head),left:Object.fromEntries(Object.entries(t.left).map(([k,v])=>[k,Array.isArray(v)?m(v):v])),right:Object.fromEntries(Object.entries(t.right).map(([k,v])=>[k,Array.isArray(v)?m(v):v]))};
  const r=retargetStandardRig(base.rig,base.inverse,big);assert.ok(Math.abs(r.scale-s)<1e-6);
  // Intentional change: fully extended hand/foot targets keep the soft-extension gap (≤ 1 cm × scale).
  for(const [n,tol] of [['Hips',2e-3],['Head',2e-3],['LeftHand',.012],['RightFoot',.006]])assert.ok(posed(base,r,n).p.distance(V(m(restPos(n))))<tol,n);
  // Absurd scale is clamped, not trusted.
  assert.equal(retargetStandardRig(base.rig,base.inverse,{...t,head:[0,30,0]}).scale,2);
});
const overhead=(rot=[0,0,0,1],mode='flow')=>{const t=restTargets(),sh=t.left.shoulder;t.mode=mode;t.left.hand=[sh[0]+.15,sh[1]+.9,sh[2]-.1];t.left.elbow=[sh[0]+.3,sh[1]+.45,sh[2]+.1];t.left.handRotation=rot;return t;};
// Intentional change: wrist swing/roll limits mean an arbitrary handRotation no longer copies 1:1.
// Overhead reach now uses a rigid hand (null) for exact reach; following is checked inside the limits.
test('left arm overhead: hand reaches target, direction < 2°, bones keep length',()=>{
  const t=overhead(null),r=retargetStandardRig(base.rig,base.inverse,t),hand=posed(base,r,'LeftHand'),arm=posed(base,r,'LeftArm').p;
  assert.ok(deg(hand.p.clone().sub(arm),V(t.left.hand).sub(arm))<2);assert.ok(hand.p.distance(V(t.left.hand))<1e-3,`${hand.p.distance(V(t.left.hand))}`);
  const fore=posed(base,r,'LeftForeArm').p;assert.ok(Math.abs(fore.distance(arm)-.54)<1e-4);
  // Overhead reach points the elbow outward (+X for Left), not forward or inward.
  assert.ok(fore.x>arm.x+.05,'elbow out on overhead reach');
});
const punch=(rot,side='left')=>{const t=restTargets();t.mode='boxing';const s=t[side],sh=s.shoulder;s.hand=[sh[0]*.6,sh[1]-.1,sh[2]-1];s.handRotation=rot;return t;};
test('within limits the hand follows the recorded delta (< 2°) and stays on target; twist/elbow split',()=>{
  for(const side of ['left','right']){
    const prefix=side==='left'?'Left':'Right',t0=punch([0,0,0,1],side),r0=retargetStandardRig(base.rig,base.inverse,t0),h0=posed(base,r0,prefix+'Hand');
    assert.ok(h0.p.distance(V(t0[side].hand))<2e-3,`${prefix} identity glove reaches`);
    // The identity punch already needs ~76° pronation (elbow-down forearm is palm-in); stay inside the ±100° roll limit.
    const R=new pc.Quat().setFromEulerAngles(12,-18,side==='left'?-25:25),t2=punch(qa(R),side),r2=retargetStandardRig(base.rig,base.inverse,t2),h2=posed(base,r2,prefix+'Hand');
    assert.ok(qdeg(h2.q.clone().mul(h0.q.clone().invert()),R)<2,`${prefix} hand delta equals recorded delta`);
    assert.ok(h2.p.distance(V(t2[side].hand))<2e-3);
    assert.ok(qdeg(posed(base,r2,prefix+'Wrist').q,h2.q)<1e-3);
    const tw=posed(base,r2,prefix+'ForeArmTwist').q,fa=posed(base,r2,prefix+'ForeArm').q;assert.ok(qdeg(tw,fa)>1&&qdeg(tw,h2.q)>1,'twist between forearm and hand');
    const up=posed(base,r2,prefix+'ArmTwist').q,el=posed(base,r2,prefix+'Elbow').q;assert.ok(Math.abs(qdeg(up,el)-qdeg(el,fa))<1e-3);
  }
});
test('hand convention: identity glove on a forward punch has knuckles -Z, back of hand +Y',()=>{
  for(const prefix of ['Left','Right']){
    const side=prefix.toLowerCase(),t=punch([0,0,0,1],side),r=retargetStandardRig(base.rig,base.inverse,t),q=posed(base,r,prefix+'Hand').q;
    const restHq=new pc.Quat().setFromMat4(new pc.Mat4().set(Array.from(restWorld.subarray(base.node(prefix+'Hand')*16,base.node(prefix+'Hand')*16+16))));
    const d=q.clone().mul(restHq.clone().invert()),knuckle=V(restPos(prefix+'Hand')).sub(V(restPos(prefix+'ForeArm'))).normalize();
    assert.ok(deg(d.transformVector(knuckle,new pc.Vec3()),V([0,0,-1]))<1e-2,`${prefix} knuckles`);assert.ok(deg(d.transformVector(V([0,1,0]),new pc.Vec3()),V([0,1,0]))<1e-2,`${prefix} back`);
  }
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
  // Knee points forward and slightly out (tracks the toes) even with a misleading legacy knee hint.
  const odd=restTargets();odd.left.ankle=[.2,.6,.2];odd.left.knee=[-.5,1.1,.5];const k2=posed(base,retargetStandardRig(base.rig,base.inverse,odd),'LeftLeg').p;
  assert.ok(k2.z<-.1&&k2.x>=.2-1e-3,'anatomical knee pole ignores the legacy knee point');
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
  const t=punch(qa(new pc.Quat().setFromEulerAngles(0,10,0)));t.left.toe=[.2,.1,-.4];
  const r=retargetStandardRig(p.rig,p.inverse,t),h=posed(p,r,'LeftHand');
  assert.ok(h.p.distance(V(t.left.hand))<2e-3,`${h.p.distance(V(t.left.hand))}`);
  const full=retargetStandardRig(base.rig,base.inverse,t);assert.ok(qdeg(h.q,posed(base,full,'LeftHand').q)<1e-3);
  const sparse=build({drop:['Spine1','LeftShoulder','LeftHand']});assert.doesNotThrow(()=>retargetStandardRig(sparse.rig,sparse.inverse,overhead()));
  assert.deepEqual(retargetStandardRig(build({drop:['Head']}).rig,base.inverse,restTargets()),{rotations:{},rootTranslation:[0,0,0],scale:1});
});
test('malformed targets reject before work',()=>{
  for(const change of [t=>t.yaw=NaN,t=>t.head=[0,1],t=>t.left.hand=[0,NaN,0],t=>t.headRotation=[0,0,0,2],t=>t.mode='rest',t=>delete t.right,t=>t.left.handRotation=[0,0,1]])
    {const t=restTargets();change(t);assert.throws(()=>retargetStandardRig(base.rig,base.inverse,t),/ghost_retarget_targets_invalid/);}
});
/** Body-mode targets for the test rig (restEye = 3 + .75×.22 = 3.165, floor 0). */
function bodyTargets({eye=3.165,drop=0,stance=.3,lean=[0,1,0]}={}){
  const t=restTargets();t.eyeHeight=eye;t.floorY=0;t.head=[0,eye-drop,0];t.pelvis=[0,1.58-drop,0];t.neckBase=[lean[0],1.58-drop+lean[1]*1.2,lean[2]];
  for(const [side,o] of [['left',1],['right',-1]])t[side].ankle=[o*stance,.22,0];
  return t;
}
const flex=(r,a,b,c)=>deg(posed(base,r,b).p.clone().sub(posed(base,r,a).p),posed(base,r,c).p.clone().sub(posed(base,r,b).p));
test('body mode: standing recorded eye height gives near-straight legs (knee 5–20°), feet on floor, head on eye',()=>{
  const t=bodyTargets(),r=retargetStandardRig(base.rig,base.inverse,t);
  for(const p of ['Left','Right']){const k=flex(r,p+'UpLeg',p+'Leg',p+'Foot');assert.ok(k>=5&&k<=20,`${p} knee ${k}`);assert.ok(Math.abs(posed(base,r,p+'Foot').p.y-.22*r.scale)<2e-3,`${p} ankle height`);}
  const head=posed(base,r,'Head');assert.ok(Math.abs(head.p.y+.165*r.scale-3.165)<1e-3,'eye on recorded head');
  // Rig proportions, not legacy: Hips→Head stays the rest trunk × scale.
  assert.ok(Math.abs(head.p.distance(posed(base,r,'Hips').p)-1.42*r.scale)<1e-4);
});
test('body mode: lowering the head 0.4×scale bends the knees more; lean is limited to 25°',()=>{
  const r0=retargetStandardRig(base.rig,base.inverse,bodyTargets()),s=r0.scale;
  const r1=retargetStandardRig(base.rig,base.inverse,bodyTargets({drop:.4*s}));
  for(const p of ['Left','Right']){const k0=flex(r0,p+'UpLeg',p+'Leg',p+'Foot'),k1=flex(r1,p+'UpLeg',p+'Leg',p+'Foot');assert.ok(k1>k0+15,`${p} ${k0}→${k1}`);assert.ok(Math.abs(posed(base,r1,p+'Foot').p.y-.22*s)<2e-3);}
  const r2=retargetStandardRig(base.rig,base.inverse,bodyTargets({lean:[0,.2,-1]})),spine=posed(base,r2,'Head').p.clone().sub(posed(base,r2,'Hips').p);
  assert.ok(Math.abs(deg(spine,V([0,1,0]))-25)<.5&&spine.z<0,'forward lean clamped to 25°');
  // Legacy mode stays available without eyeHeight/floorY.
  const legacy=bodyTargets();delete legacy.eyeHeight;delete legacy.floorY;assert.ok(Math.abs(retargetStandardRig(base.rig,base.inverse,legacy).scale-(3.165-1.58)/1.42)<1e-6);
});
test('body mode guard (hands near chin): elbows below shoulders and tucked within 0.25×scale of the shoulder line',()=>{
  const t=bodyTargets();t.mode='boxing';const s0=retargetStandardRig(base.rig,base.inverse,t).scale;
  for(const [side,o] of [['left',1],['right',-1]]){t[side].hand=[o*.15*s0,3.165-.45*s0,-.35*s0];t[side].handRotation=qa(new pc.Quat().setFromEulerAngles(-70,0,0));}
  const r=retargetStandardRig(base.rig,base.inverse,t);
  for(const [p,o] of [['Left',1],['Right',-1]]){
    const sh=posed(base,r,p+'Arm').p,el=posed(base,r,p+'ForeArm').p;
    assert.ok(el.y<sh.y-.1*r.scale,`${p} elbow below shoulder`);assert.ok((el.x-sh.x)*o<.25*r.scale,`${p} elbow tucked ${(el.x-sh.x)*o}`);
    assert.ok(flex(r,p+'Arm',p+'ForeArm',p+'Wrist')<=150.01);
  }
});
test('random hand rotations and targets never exceed wrist swing 60°, forearm roll ±100°, elbow 150°, knee 140°, head 70°',()=>{
  let seed=11;const rnd=()=>((seed=(seed*16807)%2147483647)/2147483647)*2-1;
  const rq=n=>new pc.Quat().setFromMat4(new pc.Mat4().set(Array.from(restWorld.subarray(base.node(n)*16,base.node(n)*16+16))));
  for(let k=0;k<300;k++){
    const t=k%3?bodyTargets({drop:Math.abs(rnd())*1.2}):overhead(null,'flow');t.mode=k%2?'boxing':'flow';
    t.headRotation=qa(new pc.Quat().setFromEulerAngles(rnd()*180,rnd()*180,rnd()*180));
    for(const side of [t.left,t.right]){side.handRotation=qa(new pc.Quat().setFromEulerAngles(rnd()*180,rnd()*180,rnd()*180));side.hand=side.shoulder.map((v,i)=>v+rnd()*1.3);}
    const r=retargetStandardRig(base.rig,base.inverse,t);
    for(const p of ['Left','Right']){
      const delta=n=>posed(base,r,n).q.clone().mul(rq(n).invert()),F=delta(p+'ForeArm'),H=delta(p+'Hand'),axis=V(restPos(p+'Wrist')).sub(V(restPos(p+'ForeArm'))).normalize();
      assert.ok(deg(F.transformVector(axis,new pc.Vec3()),H.transformVector(axis,new pc.Vec3()))<=60.05,'wrist swing');
      const rel=F.clone().invert().mul(H);let roll=Math.abs(2*Math.atan2(rel.x*axis.x+rel.y*axis.y+rel.z*axis.z,rel.w))*180/Math.PI;if(roll>180)roll=360-roll;assert.ok(roll<=100.05,`roll ${roll}`);
      assert.ok(flex(r,p+'Arm',p+'ForeArm',p+'Wrist')<=150.05);assert.ok(flex(r,p+'UpLeg',p+'Leg',p+'Foot')<=140.05);
    }
    const sp=posed(base,r,'Spine2').q,hd=posed(base,r,'Head').q;assert.ok(qdeg(sp,hd)<=70.05,'head vs chest');
  }
});
/** Body-mode targets whose recorded shoulders sit on the avatar's posed Arm joints. */
function reachTargets(extra={}){
  const t={...bodyTargets(),...extra},r=retargetStandardRig(base.rig,base.inverse,t);
  for(const [side,p] of [['left','Left'],['right','Right']])t[side].shoulder=posed(base,r,p+'Arm').p.toArray();
  return {t,s:r.scale};
}
test('reach mapping: Flow-like target at 2× recorded reach lands inside the envelope along the recorded direction',()=>{
  const {t,s}=reachTargets(),armLength=1.08*s;t.armLength=armLength;
  const dir=V([.2,-.1,-1]).normalize();t.left.hand=V(t.left.shoulder).add(dir.clone().mulScalar(2*armLength)).toArray();
  for(const rot of [null,[0,0,0,1]]){
    t.left.handRotation=rot;t.mode='flow';const r=retargetStandardRig(base.rig,base.inverse,t),arm=posed(base,r,'LeftArm').p,goal=V(r.handTargets.left);
    const reach=(rot?1.08:1.16)*r.scale,g=goal.clone().sub(arm);
    assert.ok(g.length()<=.97*reach+1e-9&&g.length()>.9*reach,`goal ${g.length()/reach}`);assert.ok(deg(g,dir)<1,'mapped direction');
    const h=posed(base,r,'LeftHand').p;assert.ok(h.distance(goal)<2e-3,`hand on mapped goal ${h.distance(goal)}`);
    if(!rot)assert.ok(deg(h.clone().sub(arm),dir)<1,'hand along recorded shoulder→wrist');
    assert.ok(flex(r,'LeftArm','LeftForeArm','LeftWrist')>20,'elbow bent, not locked');
  }
});
test('reach mapping: target mapped to ~0.85 reach bends the elbow beyond the 10° soft minimum',()=>{
  const {t,s}=reachTargets();t.armLength=1.16*s;t.left.handRotation=null;
  t.left.hand=V(t.left.shoulder).add(V([.3,-.2,-1]).normalize().mulScalar(.86*1.16*s)).toArray();
  const r=retargetStandardRig(base.rig,base.inverse,t),d=V(r.handTargets.left).distance(posed(base,r,'LeftArm').p)/(1.16*r.scale);
  assert.ok(Math.abs(d-softReach(.86,1))<1e-6&&d>.84&&d<.87,`mapped ${d}`);
  const f=flex(r,'LeftArm','LeftForeArm','LeftWrist');assert.ok(f>40&&f<=150,`elbow ${f}`);
});
test('reach mapping: a reachable calibrated Boxing guard is unchanged within 1 cm',()=>{
  const {t,s}=reachTargets({mode:'boxing'});t.armLength=1.08*s;t.shoulderWidth=.78*s;
  for(const [side,o] of [['left',1],['right',-1]]){t[side].hand=[o*.15*s,3.165-.45*s,-.35*s];t[side].handRotation=qa(new pc.Quat().setFromEulerAngles(-70,0,0));}
  const r=retargetStandardRig(base.rig,base.inverse,t);
  for(const [side,p] of [['left','Left'],['right','Right']]){assert.ok(V(r.handTargets[side]).distance(V(t[side].hand))<.01,`${side} goal`);assert.ok(posed(base,r,p+'Hand').p.distance(V(t[side].hand))<.01,`${side} hand`);}
});
test('reach mapping: without calibration the 4-WU grid span fixes armLength = 2 − shoulderWidth/2 (default .78)',()=>{
  const {t}=reachTargets();t.left.handRotation=null;const v=V([.1,-.3,-1]).normalize().mulScalar(.5);t.left.hand=V(t.left.shoulder).add(v).toArray();
  for(const [sw,arm] of [[undefined,2-.78/2],[.6,2-.6/2]]){
    if(sw===undefined)delete t.shoulderWidth;else t.shoulderWidth=sw;
    const r=retargetStandardRig(base.rig,base.inverse,t),d=V(r.handTargets.left).distance(posed(base,r,'LeftArm').p),expect=.5*1.16*r.scale/arm;
    assert.ok(Math.abs(d-expect)<1e-6,`${sw}: ${d} vs ${expect}`);
  }
  assert.equal(retargetReach.gridSpan,4);assert.equal(retargetReach.defaultShoulderWidth,.78);
  // Legacy mode (no eyeHeight/floorY) keeps the raw recorded hand target.
  const legacy=overhead(null);assert.deepEqual(retargetStandardRig(base.rig,base.inverse,legacy).handTargets.left.map(v=>+v.toFixed(9)),legacy.left.hand.map(v=>+v.toFixed(9)));
});
test('softReach: identity below the knee, monotonic, continuous and C1 across it, bounded by 0.97 reach',()=>{
  const R=1.3,knee=retargetReach.knee*R,h=1e-6;let prev=-1;
  for(let r=0;r<6*R;r+=R/997){const y=softReach(r,R);assert.ok(r<2.5*R?y>prev:y>=prev,'monotonic (strict until tanh saturates in float)');assert.ok(y<=retargetReach.max*R,'bounded');if(r<=knee)assert.equal(y,r);prev=y;}
  assert.ok(Math.abs(softReach(knee+h,R)-softReach(knee-h,R)-2*h)<1e-9,'continuous');
  const slope=r=>(softReach(r+h,R)-softReach(r-h,R))/(2*h);assert.ok(Math.abs(slope(knee+2*h)-1)<1e-4&&Math.abs(slope(knee-2*h)-1)<1e-9,'C1 at knee');
  assert.ok(softReach(100*R,R)>.969*R);
});
/** World rotations of named joints for one retarget. */
const worldQ=(r,names)=>{const {world}=standardSkinPalette(base.rig,base.inverse,r);return names.map(n=>new pc.Quat().setFromMat4(new pc.Mat4().set(Array.from(world.subarray(base.node(n)*16,base.node(n)*16+16)))));};
const ARM=['LeftArm','LeftArmTwist','LeftForeArm','LeftForeArmTwist','LeftWrist','LeftHand','LeftElbow'];
test('continuity: hand target swept through the old pole line, overhead, behind the back and across the body never jumps (≤ 15° per cm)',()=>{
  // Before the transported elbow pole, the target crossing the down-out-back pole line flipped the
  // bend plane: ~950°/cm. The single unavoidable flip now sits at −reach (behind the head, across).
  const {t}=reachTargets();t.armLength=1.08;t.mode='flow';const sh=V(t.left.shoulder);
  const at=(x,y,z)=>[sh.x+x,sh.y+y,sh.z+z],c=Math.cos,s=Math.sin,TAU=2*Math.PI;
  const dead=V([.5,-.7,-.5]).normalize().mulScalar(-1);
  const paths={
    // Old elbow pole (trunk frame, Left): (.35,−1,.35). Both paths cross that line exactly at u=.5.
    'through old pole line':u=>{const p=V([.35,-1,.35]).normalize().mulScalar(.75).add(V([.3,0,.3]).mulScalar(u-.5));return at(p.x,p.y,p.z);},
    'through old pole line, sideways':u=>{const p=V([.35,-1,.35]).normalize().mulScalar(.75).add(V([.3,0,-.3]).mulScalar(u-.5));return at(p.x,p.y,p.z);},
    'behind the back':u=>at(.4-u*1.2,-.7,.45),'overhead L→R':u=>at(.8-u*1.2,.9,-.1),'overhead front→back':u=>at(.15,.9,-.6+u*1.2),
    'cross body chest':u=>at(.3-u,-.2,-.4),'frontal circle':u=>at(.8*c(u*TAU),.8*s(u*TAU),-.2),'sagittal circle':u=>at(.1,.8*c(u*TAU),.8*s(u*TAU)),
    'circle at shoulder':u=>at(.7*c(u*TAU),0,.7*s(u*TAU)),'circle below shoulder':u=>at(.5*c(u*TAU),-.8,.5*s(u*TAU)),
  };
  for(const [label,path] of Object.entries(paths)){
    let prev=null,pp=null,worst=0;
    for(let k=0;k<=400;k++){
      const p=path(k/400);assert.ok(deg(V(p).sub(sh),dead)>30,`${label} stays outside the singular cone`);
      t.left.hand=p;t.left.handRotation=null;const q=worldQ(retargetStandardRig(base.rig,base.inverse,t),ARM);
      if(prev){const cm=V(p).distance(V(pp))*100;q.forEach((x,i)=>{worst=Math.max(worst,qdeg(x,prev[i])/cm);});}
      prev=q;pp=p;
    }
    assert.ok(worst<=15,`${label}: ${worst.toFixed(1)}°/cm`);
  }
});
test('boxing cross: elbow and forearm clear the torso capsule continuously (≤ 15° per cm)',()=>{
  const {t,s}=reachTargets({mode:'boxing'});t.armLength=1.08*s;
  const sh=V(t.left.shoulder),radius=.3*sh.distance(V(t.right.shoulder));
  t.left.handRotation=qa(new pc.Quat().setFromEulerAngles(-70,0,0));
  let prev=null;
  for(let k=0;k<=100;k++){
    t.left.hand=sh.clone().add(V([.2-k*.01,0,-.4]).mulScalar(s)).toArray();
    const r=retargetStandardRig(base.rig,base.inverse,t),q=worldQ(r,ARM);
    const [b,n,e,w]=['Spine','Neck','LeftForeArm','LeftWrist'].map(name=>posed(base,r,name).p),axis=n.clone().sub(b);
    for(let j=0;j<=32;j++){
      const p=new pc.Vec3().lerp(e,w,j/32),u=p.clone().sub(b).dot(axis)/axis.lengthSq();
      const closest=new pc.Vec3().lerp(b,n,Math.max(0,Math.min(1,u)));
      assert.ok(p.distance(closest)>radius,`torso intersection at step ${k}, sample ${j}`);
    }
    if(prev)q.forEach((x,i)=>assert.ok(qdeg(x,prev[i])/s<=15,`jump at step ${k}, ${ARM[i]}`));
    prev=q;
  }
});
test('continuity: hand roll and swing swept through ±180° move the hand continuously (fold limit, no clamp flip)',()=>{
  // Before: a hard ±100° roll clamp jumped +100°→−100° (~200° on the hand) when the requested roll wrapped ±180°.
  for(const side of ['left','right']){
    const prefix=side==='left'?'Left':'Right';
    for(const axis of [V([0,0,-1]),V([0,1,0]),V([1,0,0]),V([1,1,-1]).normalize()]){
      let prev=null,worst=0;
      for(let a=-270;a<=270;a+=1){
        const t=punch(qa(new pc.Quat().setFromAxisAngle(axis,a)),side),[h,f]=worldQ(retargetStandardRig(base.rig,base.inverse,t),[prefix+'Hand',prefix+'ForeArm']);
        if(prev)worst=Math.max(worst,qdeg(h,prev[0]),qdeg(f,prev[1]));prev=[h,f];
      }
      assert.ok(worst<=4,`${prefix} about ${axis}: ${worst.toFixed(1)}° per 1° step`);
    }
  }
  // The fold is identity within the limit, holds it to `hold`, and returns to 0 at ±180° (one rotation, one value).
  const L=retargetLimits,m=L.forearmRoll*Math.PI/180,h=L.forearmRollHold*Math.PI/180;
  assert.equal(foldLimit(.5,m,h),.5);assert.equal(foldLimit(-(m+h)/2,m,h),-m);assert.ok(Math.abs(foldLimit(Math.PI,m,h))<1e-12&&Math.abs(foldLimit(-Math.PI,m,h))<1e-12);
  for(let x=-Math.PI;x<Math.PI;x+=.001)assert.ok(Math.abs(foldLimit(x+.001,m,h)-foldLimit(x,m,h))<=.001*m/(Math.PI-h)+1e-12&&Math.abs(foldLimit(x,m,h))<=m);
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
console.log(JSON.stringify({result:'PASS',cases,evidenceLevel:'source-only',checks:'R6 contract rest; continuity (hand sweeps through old pole line/overhead/behind back ≤15°/cm; roll/swing ±180° fold); reach mapping (2x Flow, 0.85 elbow, boxing unchanged, grid-span fallback, softReach C1); body-mode proportions/standing knee/crouch/lean limit; guard elbows; anatomical poles; joint limits; rest identity; uniform scale/placement; overhead reach+direction; hand-delta follow; twist/elbow split; hand convention; head; knee; yaw; permuted names; missing optional joints; rejects; palette compat'}));
