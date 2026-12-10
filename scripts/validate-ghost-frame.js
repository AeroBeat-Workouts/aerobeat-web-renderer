// @ts-check
import assert from "node:assert/strict";
import * as pc from "playcanvas";
// Use the pinned engine's actual hardware-slot map, not semantic string uniqueness.
import { semanticToLocation } from "../node_modules/playcanvas/build/playcanvas/src/platform/graphics/constants.js";
import { judgeToPresentationPoint } from "@aerobeat/web-contracts/equipment-contracts";
import {
  createEquipmentConfigIdentity, createResolvedEquipmentPose,
  equipmentEulerDegreesToQuaternion, gloveObbGeometry, saberCapsuleGeometry
} from "@aerobeat/web-contracts/equipment-pose-contracts";
import { createAeroPlayCanvasRenderer } from "../src/index.js";
import { GhostActor, normalizeGhostFrame } from "../src/ghost-actor.js";
import { ghostBodySurface } from "../src/ghost-body.js";

// Source-only contract/lifecycle checks. Native rendering and visual fidelity
// are exercised by the owning renderer/assembly browser integration, not here.
const configIdentity=createEquipmentConfigIdentity({
  schema:"aerobeat/equipment_config_identity",version:1,
  algorithm:"sha256",value:"1".repeat(64)
});
const pose=(mode,role)=>createResolvedEquipmentPose({
  role,mode,anchor:{x:role==="left_wrist"?.5:2.5,y:1.2,z:.45},
  scale:role==="left_wrist"?1.5:.75,
  orientation:equipmentEulerDegreesToQuaternion({x:35,y:-20,z:55}),
  geometryIdentity:mode==="flow"?saberCapsuleGeometry.identity:gloveObbGeometry.identity,
  configIdentity
});
const frame=(mode="flow",opacity=.5)=>({mode,head:{x:1.5,y:2.2,z:.2},
  equipmentPoses:[pose(mode,"left_wrist"),pose(mode,"right_wrist")],opacity});
let validCases=0;
assert.equal(normalizeGhostFrame(null),null);
for(const mode of ["flow","boxing"]){
  for(const opacity of [0,.5,1]){
    for(const reverse of [false,true]){
      const input=frame(mode,opacity);
      if(reverse)input.equipmentPoses.reverse();
      const result=normalizeGhostFrame(input);
      assert.ok(result);
      assert.equal(result.mode,mode);assert.equal(result.opacity,opacity);
      assert.deepEqual(result.head,input.head,"normalization must not pre-offset judge-world coordinates");
      assert.deepEqual([...result.equipmentPoses].sort((a,b)=>a.role.localeCompare(b.role)),
        [...input.equipmentPoses].sort((a,b)=>a.role.localeCompare(b.role)),
        "both final wrist quaternions/scales/anchors and identities must survive normalization");
      validCases++;
    }
  }
}
const xrFrames=[];
for(const mode of ["flow","boxing"]){
  for(const orientation of [{x:0,y:0,z:0,w:1},equipmentEulerDegreesToQuaternion({x:15,y:70,z:-10})]){
    const input=structuredClone(frame(mode));input.head.orientation={...orientation};
    const result=normalizeGhostFrame(input);
    assert.ok(result);
    assert.deepEqual(result.head,input.head,"XR head quaternion must be retained without synthesis or conversion");
    assert.notEqual(result.head.orientation,input.head.orientation,"XR quaternion must be copied");
    assert.ok(Object.isFrozen(result.head.orientation),"XR quaternion snapshot must be frozen");
    input.head.orientation.x=99;
    assert.deepEqual(result.head.orientation,orientation,"caller mutation must not change XR quaternion snapshot");
    xrFrames.push({...frame(mode),head:{...frame(mode).head,orientation:{...orientation}}});
    validCases++;
  }
}
assert.equal(Object.hasOwn(normalizeGhostFrame(frame()).head,"orientation"),false,
  "webcam head without orientation must stay orientation-free");
const mutable=structuredClone(frame());
const snapshot=normalizeGhostFrame(mutable);
assert.ok(snapshot);
const expected=structuredClone(snapshot);
assert.notEqual(snapshot,mutable);
assert.notEqual(snapshot.head,mutable.head);
assert.notEqual(snapshot.equipmentPoses,mutable.equipmentPoses);
for(let index=0;index<2;index++){
  assert.notEqual(snapshot.equipmentPoses[index],mutable.equipmentPoses[index]);
  for(const key of ["anchor","orientation","configIdentity"])
    assert.notEqual(snapshot.equipmentPoses[index][key],mutable.equipmentPoses[index][key]);
}
mutable.head.x=90;mutable.mode="boxing";mutable.opacity=.1;
mutable.equipmentPoses[0].anchor.x=70;mutable.equipmentPoses[0].scale=9;
mutable.equipmentPoses[0].orientation.w=0;mutable.equipmentPoses[0].configIdentity.value="2".repeat(64);
mutable.equipmentPoses.reverse();
assert.deepEqual(snapshot,expected,"snapshot must never retain caller-owned mutable values");

const legacyRig={eyeHeight:2.95,shoulderWidth:.78,armLength:1.13};
const calibratedRigs=[legacyRig,{eyeHeight:3.4,shoulderWidth:1.02,armLength:1.45},
  {eyeHeight:2.4,shoulderWidth:.62,armLength:.9}];
for(const rig of calibratedRigs)for(const stance of ["orthodox","southpaw"]){
  const input={...structuredClone(frame("boxing")),rig:{...rig},stance};
  const result=normalizeGhostFrame(input);
  assert.ok(result);assert.deepEqual(result.rig,rig);assert.equal(result.stance,stance);
  assert.notEqual(result.rig,input.rig);assert.ok(Object.isFrozen(result.rig));
  input.rig.eyeHeight=99;assert.deepEqual(result.rig,rig,"rig snapshot must not retain caller data");
  validCases++;
}
for(const optional of [{rig:legacyRig},{stance:"orthodox"},{stance:"southpaw"}]){
  const result=normalizeGhostFrame({...frame(),...optional});assert.ok(result);validCases++;
}
const base=frame();
const bad=[];
const invalid=(name,value)=>bad.push({name,value});
for(const value of [undefined,false,0,"flow",[],{}])invalid("non-frame",value);
for(const key of ["mode","head","equipmentPoses","opacity"]){
  const value={...base};delete value[key];invalid(`missing ${key}`,value);
}
invalid("extra frame key",{...base,score:10});
for(const stance of [undefined,null,"", "Orthodox","switch",0,{}])
  invalid("invalid supplied stance",{...base,stance});
for(const rig of [undefined,null,[],{}, {...legacyRig,extra:1}])
  invalid("invalid rig shape",{...base,rig});
for(const key of Object.keys(legacyRig)){
  const missing={...legacyRig};delete missing[key];invalid(`missing rig ${key}`,{...base,rig:missing});
  for(const value of [0,-1,NaN,Infinity,-Infinity,"1",null,undefined])
    invalid(`invalid rig ${key}`,{...base,rig:{...legacyRig,[key]:value}});
}
for(const mode of [null,"boxing_lanes","FLOW",1])invalid("invalid mode",{...base,mode});
for(const head of [null,[],{x:1,y:2},{...base.head,w:1}])invalid("invalid head shape",{...base,head});
for(const orientation of [undefined,null,[],{},
  {x:0,y:0,z:0},{x:0,y:0,z:0,w:1,extra:0},
  {x:0,y:0,z:0,w:0},{x:0,y:0,z:0,w:2},
  {x:0,y:0,z:0,w:-2},{x:0,y:0,z:0,w:"1"},
  {x:NaN,y:0,z:0,w:1},{x:0,y:Infinity,z:0,w:1}])
  invalid("malformed/non-normalized head orientation",{...base,head:{...base.head,orientation}});
invalid("unknown head key with orientation",{...base,head:{...base.head,orientation:{x:0,y:0,z:0,w:1},yaw:0}});
for(const key of ["x","y","z"]){
  for(const value of [NaN,Infinity,-Infinity,"1",null])
    invalid(`non-finite/non-number head ${key}`,{...base,head:{...base.head,[key]:value}});
}
for(const opacity of [-.001,1.001,NaN,Infinity,-Infinity,"0.5",null,undefined])
  invalid("invalid opacity",{...base,opacity});
const sparsePair=new Array(2);sparsePair[1]=base.equipmentPoses[1];
invalid("sparse pair with missing left wrist",{...base,equipmentPoses:sparsePair});
for(const equipmentPoses of [null,{},[],[base.equipmentPoses[0]],
  [...base.equipmentPoses,base.equipmentPoses[0]],
  [base.equipmentPoses[0],base.equipmentPoses[0]],
  [base.equipmentPoses[1],base.equipmentPoses[1]],
  [base.equipmentPoses[0],pose("boxing","right_wrist")]])
  invalid("missing/duplicate/mixed-mode equipment pair",{...base,equipmentPoses});
for(const patch of [
  {role:"nose"},{scale:0},{scale:-1},{scale:Infinity},
  {anchor:{x:1,y:2,z:NaN}}, {orientation:{x:0,y:0,z:0,w:2}},
  {geometryIdentity:gloveObbGeometry.identity},
  {configIdentity:{...configIdentity,value:"not-a-sha256"}},
  {rotation:0}
])invalid("invalid resolved pose",{...base,equipmentPoses:[{...base.equipmentPoses[0],...patch},base.equipmentPoses[1]]});
for(const {name,value} of bad)assert.throws(()=>normalizeGhostFrame(value),TypeError,name);

const actor=new GhostActor();
const initialActor=actor.describe();
assert.equal(actor.bodyEntity,null);assert.equal(actor.bodyInstance,null);
actor.setEffectTime(3000);assert.equal(actor.bodyInstance,null,"clock staging never allocates a body");
assert.throws(()=>actor.setEffectTime(NaN),TypeError);assert.equal(actor.effectTimeMs,3000);
const emptyGhost={visible:false,mode:null,actorCount:0,pooledActorCount:0,
  meshCount:0,materialCount:0,pooledPartCount:0,visiblePartCount:0,
  style:'shader',bodyDrawCalls:0,bodyTriangleCount:0,bodyPointCount:0,bodyVertexCount:0,bodyBoneCount:0,bodyTextureCount:0,
  presentationOffsetWorldUnits:{x:-3.3,y:-.3,z:-4.5},presentationScale:1};
assert.deepEqual(initialActor,emptyGhost,"new actor exposes only bounded, empty diagnostics");
assert.ok(Object.isFrozen(initialActor.presentationOffsetWorldUnits),"presentation offset diagnostics must be frozen");
actor.setFrame(null,null,normalizeGhostFrame(frame("flow",0)));
assert.deepEqual(actor.describe(),emptyGhost,"zero opacity must not allocate graphics resources");
actor.hide();assert.deepEqual(actor.describe(),initialActor,"hide before allocation is idempotent");
actor.destroy();actor.destroy();
assert.equal(actor.describe().visible,false,"destroyed actor is hidden");

// Real production actor/entities/meshes with PlayCanvas's null graphics device.
// This measures transforms and resource lifecycle, NOT framebuffer appearance.
const canvas={id:"ghost-source",width:100,height:100};
const device=new pc.NullGraphicsDevice(canvas,{}),app=new pc.AppBase(canvas),options=new pc.AppOptions();
options.graphicsDevice=device;options.componentSystems=[pc.RenderComponentSystem];app.init(options);
const live=new GhostActor(),near=(a,b,message)=>assert.ok(Math.abs(a-b)<2e-6,`${message}: ${a} != ${b}`);
const vectorNear=(a,b,message)=>a.forEach((v,i)=>near(v,b[i],message));
const state=()=>[...live.parts,...live.wrists].map(p=>({p:p.getLocalPosition().toArray(),q:p.getLocalRotation().toArray(),s:p.getLocalScale().toArray(),enabled:p.enabled}));
const endpoint=(part,end)=>part.getLocalTransform().transformPoint(new pc.Vec3(0,end*.5,0)).toArray();
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const angularMismatch=(entity,q)=>{
  const actual=entity.getLocalRotation().toArray(),expected=Object.values(q);
  const dot=Math.abs(actual.reduce((sum,v,i)=>sum+v*expected[i],0));
  return 2*Math.acos(Math.min(1,dot/(Math.hypot(...actual)*Math.hypot(...expected))));
};
let actorCases=0,maxEndpointError=0,maxWorldEndpointError=0,maxAngularMismatch=0;
const assertPosedBodyBounds=()=>{
  assert.equal(live.bodyEntity,live.body.entity);assert.equal(live.bodyInstance,live.body.instance);
  const {positions,joints,weights}=ghostBodySurface,palette=live.body.palette,bounds=live.bodyInstance.aabb,min=bounds.getMin(),max=bounds.getMax(),world=live.bodyEntity.getWorldTransform();
  const matrices=Array.from({length:16},(_,i)=>new pc.Mat4().set(Array.from(palette.slice(i*16,i*16+16))));
  for(let i=0;i<positions.length/3;i++){
    const v=new pc.Vec3(positions[i*3],positions[i*3+1],positions[i*3+2]),point=new pc.Vec3();
    for(let k=0;k<4;k++)point.add(matrices[joints[i*4+k]].transformPoint(v).mulScalar(weights[i*4+k]));
    world.transformPoint(point,point);
    for(const axis of ['x','y','z'])assert.ok(point[axis]>=min[axis]-1e-5&&point[axis]<=max[axis]+1e-5,"posed world bound contains every actual skinned mesh/point vertex");
  }
};
for(const mode of ["flow","boxing"])for(const rig of [undefined,...calibratedRigs]){
  const dimensions=rig??legacyRig;
  for(const unreachable of [false,true])for(const orientation of [equipmentEulerDegreesToQuaternion({x:25,y:70,z:-15}),undefined]){
    const input=structuredClone(frame(mode));input.head={x:1.5,y:2.2,z:.2,...(orientation?{orientation}:{})};
    if(rig)input.rig={...rig};
    // Read actual inferred shoulder only to place a definitely reachable fixture;
    // expected supplied endpoints/quaternions below never come from the solver.
    live.setFrame(app,app.root,normalizeGhostFrame(input));
    input.equipmentPoses=input.equipmentPoses.map((p,side)=>{
      const shoulder=endpoint(live.parts[10+side*3],-1),sign=side===0?-1:1;
      const target=unreachable?[sign*99,-99,99]:[shoulder[0]+sign*dimensions.armLength*.4,shoulder[1]-.2,shoulder[2]-.2];
      return {...p,anchor:{x:target[0]+1.5,y:target[1],z:target[2]},
        orientation:equipmentEulerDegreesToQuaternion(side===0?{x:70,y:-35,z:110}:{x:-45,y:85,z:-60})};
    });
    const before=structuredClone(input);live.setFrame(app,app.root,normalizeGhostFrame(input));
    assert.deepEqual(input,before,"cosmetic inference never mutates supplied frame");
    vectorNear(live.parts[0].getLocalRotation().toArray(),orientation?Object.values(orientation):[0,0,0,1],"exact optional head quaternion/reset");
    for(let side=0;side<2;side++){
      const wrist=live.wrists[side],p=input.equipmentPoses[side],hand=live.parts[12+side*3];
      const projected=judgeToPresentationPoint(p.anchor),supplied=[projected.x,projected.y,p.anchor.z];
      const q=p.orientation,gripOffset=mode==="flow"?new pc.Quat(q.x,q.y,q.z,q.w).transformVector(new pc.Vec3(.09*p.scale,0,0)).toArray():[0,0,0];
      const expectedHand=supplied.map((v,i)=>v+gripOffset[i]);
      vectorNear(wrist.getLocalPosition().toArray(),supplied,"source → actual equipment position, reachable or unreachable");
      vectorNear(hand.getLocalPosition().toArray(),expectedHand,"visible hand follows canonical hilt center, not the Flow tool root");
      if(mode==="flow")vectorNear(live.parts[16+side*3].getPosition().toArray(),hand.getPosition().toArray(),"actual hilt mesh center meets hand");
      for(const [entity,expectedPoint] of [[wrist,supplied],[hand,expectedHand]]){
        maxEndpointError=Math.max(maxEndpointError,distance(entity.getLocalPosition().toArray(),expectedPoint));
        maxAngularMismatch=Math.max(maxAngularMismatch,angularMismatch(entity,p.orientation));
      }
      near(angularMismatch(wrist,p.orientation),0,"source → equipment angular mismatch radians");
      near(angularMismatch(hand,p.orientation),0,"source → visible hand angular mismatch radians");
      vectorNear(wrist.getLocalScale().toArray(),[p.scale,p.scale,p.scale],"exact resolved equipment scale");
      const upper=live.parts[10+side*3],lower=live.parts[11+side*3];
      near(upper.getLocalScale().y,.58/1.13*dimensions.armLength,"calibrated fixed upper-arm length");
      near(lower.getLocalScale().y,.55/1.13*dimensions.armLength,"calibrated fixed forearm length");
      near(distance(endpoint(upper,-1),endpoint(upper,1)),.58/1.13*dimensions.armLength,"actual upper cylinder endpoint length");
      near(distance(endpoint(lower,-1),endpoint(lower,1)),.55/1.13*dimensions.armLength,"actual lower cylinder endpoint length");
      vectorNear(endpoint(upper,1),endpoint(lower,-1),"inferred arms share elbow");
      if(!unreachable)vectorNear(endpoint(lower,1),expectedHand,"reachable inferred arm meets canonical grip hand");
      else assert.ok(distance(endpoint(lower,1),expectedHand)>1,"impossible pose may disconnect arm, never move supplied tool");
      const offset=live.describe().presentationOffsetWorldUnits;
      for(const [entity,expectedPoint] of [[wrist,supplied],[hand,expectedHand]]){
        const expectedWorld=expectedPoint.map((v,i)=>v+[offset.x,offset.y,offset.z][i]);
        maxWorldEndpointError=Math.max(maxWorldEndpointError,distance(entity.getPosition().toArray(),expectedWorld));
        entity.getPosition().toArray().forEach((v,i)=>
          assert.ok(Math.abs(v-expectedWorld[i])<2e-5,"equipment/hand world projection applies offset exactly once (Float32 transform tolerance)"));
      }
    }
    assertPosedBodyBounds();
    const boundsRevision=live.body.boundsRevision;
    const paused=state(),pausedSkin=Array.from(live.body.palette);for(let i=0;i<25;i++)live.setFrame(app,app.root,normalizeGhostFrame(input));
    assert.deepEqual(Array.from(live.body.palette),pausedSkin,"same verified pose pauses the shared GPU skin exactly");
    assert.equal(live.body.boundsRevision,boundsRevision,"paused skin reuses its accurate bounds without re-skinning on CPU");
    assert.ok(pausedSkin.every(Number.isFinite),"all calibrated tracked-pose GPU bone matrices finite");
    assert.equal(live.body.material.getParameter('uOpacity').data,input.opacity,"body honors supplied opacity");
    assert.deepEqual(state(),paused,"pause idempotent without frame history");
    live.setFrame(app,app.root,normalizeGhostFrame(frame(mode==="flow"?"boxing":"flow")));
    live.setFrame(app,app.root,normalizeGhostFrame(input));assert.deepEqual(state(),paused,"seek/back returns exact pose");actorCases++;
  }
}
const neutral=frame();neutral.head={x:1.5,y:2.2,z:.2};live.setFrame(app,app.root,normalizeGhostFrame(neutral));
const legacyState=state();
live.setFrame(app,app.root,normalizeGhostFrame({...neutral,rig:{...legacyRig}}));
assert.deepEqual(state(),legacyState,"absent rig exactly matches documented legacy dimensions");
for(const rig of calibratedRigs){
  live.setFrame(app,app.root,normalizeGhostFrame({...neutral,rig}));
  near(distance(endpoint(live.parts[10],-1),endpoint(live.parts[13],-1)),rig.shoulderWidth,"calibrated shoulder joint width");
  near(live.parts[0].getLocalScale().y,.52*rig.eyeHeight/legacyRig.eyeHeight,"eye-height-calibrated head size, no companion shrink");
  near(live.parts[2].getLocalScale().y,.92*rig.eyeHeight/legacyRig.eyeHeight,"fixed calibrated trunk length");
  for(let side=0;side<2;side++){
    near(live.parts[4+side*3].getLocalScale().y,.64*rig.eyeHeight/legacyRig.eyeHeight,"eye-height-calibrated fixed thigh length");
    near(live.parts[5+side*3].getLocalScale().y,.72*rig.eyeHeight/legacyRig.eyeHeight,"eye-height-calibrated fixed shin length");
  }
}
live.setFrame(app,app.root,normalizeGhostFrame(neutral));
const sharedVertices=[];live.body.meshes[0].getPositions(sharedVertices);
assert.ok(sharedVertices.length>6000&&sharedVertices.every(Number.isFinite),"shared smooth human body replaces separate primitive head/trunk meshes");
assert.ok(live.body.palette.every(Number.isFinite),"verified pose yields finite GPU skin transforms");
const torso=live.parts[2].getLocalPosition().clone(),hips=live.parts[3].getLocalPosition().clone();
const shifted=structuredClone(neutral);shifted.head.x+=.8;shifted.head.z+=.6;
live.setFrame(app,app.root,normalizeGhostFrame(shifted));
assert.ok(live.parts[2].getLocalPosition().x>torso.x+.6&&live.parts[3].getLocalPosition().x>hips.x+.5,"torso and hips follow moving head");
assert.ok(live.parts[3].getLocalPosition().x<.8,"pelvis spatially lags head, producing lean rather than arm stretch");
assert.ok(Math.abs(live.parts[2].getLocalRotation().z)>.01,"trunk leans as head shifts");
// Inferred legs are not tracked feet: test the promised athletic base and
// facing-relative handedness, not an alternate implementation of the rig.
let stanceCases=0;
for(const rig of calibratedRigs)for(const yaw of [0,65,-110]){
  const orientation=equipmentEulerDegreesToQuaternion({x:0,y:yaw,z:0});
  const inverse=new pc.Quat(orientation.x,orientation.y,orientation.z,orientation.w).invert();
  // Body follow may shift the pelvis with unchanged head position. Compare
  // mirrored leg shapes around the actual pelvis, in head-facing coordinates.
  const local=(point)=>inverse.transformVector(new pc.Vec3(...point).sub(live.parts[3].getLocalPosition())).toArray();
  const legs=()=>[0,1].map(side=>({
    hip:local(endpoint(live.parts[4+side*3],-1)),
    knee:local(endpoint(live.parts[4+side*3],1)),
    ankle:local(endpoint(live.parts[5+side*3],1))
  }));
  const renderStance=(mode,stance)=>{
    const input={...neutral,mode,rig,stance,head:{...neutral.head,orientation},
      equipmentPoses:[pose(mode,"left_wrist"),pose(mode,"right_wrist")]};
    live.setFrame(app,app.root,normalizeGhostFrame(input));return legs();
  };
  const flow=renderStance("flow","orthodox");
  assert.ok(flow[1].ankle[0]-flow[0].ankle[0]>flow[1].hip[0]-flow[0].hip[0]+.1,
    "Flow feet spread wider than hips in head-facing coordinates");
  near(flow[0].ankle[2],flow[1].ankle[2],"Flow base is not a Boxing stagger");
  for(const leg of flow){
    const straight=distance(leg.hip,leg.ankle),bent=distance(leg.hip,leg.knee)+distance(leg.knee,leg.ankle);
    assert.ok(bent-straight>.01,"Flow starts with visibly bent knees rather than straight standing legs");
  }
  const orthodox=renderStance("boxing","orthodox"),southpaw=renderStance("boxing","southpaw");
  assert.ok(orthodox[0].ankle[2]<orthodox[1].ankle[2]-.1,"orthodox left foot leads toward local -Z");
  assert.ok(southpaw[1].ankle[2]<southpaw[0].ankle[2]-.1,"southpaw right foot leads toward local -Z");
  for(let side=0;side<2;side++){
    near(orthodox[side].ankle[0],-southpaw[1-side].ankle[0],"Boxing stance mirrored lateral position");
    near(orthodox[side].ankle[2],southpaw[1-side].ankle[2],"Boxing stance mirrored stagger");
  }
  stanceCases+=3;
}
const pooled=live.describe(),resources=[live.root,live.material,...live.meshes];
assert.equal(pooled.meshCount,4);assert.equal(pooled.materialCount,2);assert.equal(pooled.pooledPartCount,22);assert.equal(pooled.visiblePartCount,5);assert.equal(pooled.presentationScale,1);
assert.ok(live.parts.slice(0,16).every(p=>!p.render),"verified rig nodes are transform-only, with no old mannequin");
assert.ok(live.parts.slice(16).every(p=>p.render.meshInstances.every(mi=>mi.material===live.material&&!mi.castShadow&&!mi.receiveShadow)),"held tools retain shared material and no shadows");
assert.equal(live.body.entity.render.meshInstances.length,1,"one shared body mesh instance");
assert.equal(live.describe().bodyDrawCalls,1);assert.equal(live.describe().bodyTextureCount,0);assert.ok(live.describe().bodyTriangleCount<6000);
const sourceState=state(),palette=Array.from(live.body.palette),body=live.body;
const attributes=body.material.shaderDesc.attributes,slots=Object.values(attributes).map(semantic=>semanticToLocation[semantic]);
assert.deepEqual(slots,[0,1,5,8,9],"actual body shader attributes (incl. UV0 for textured layers) use disjoint hardware locations");
assert.equal(new Set(slots).size,slots.length,"custom skin attributes must never alias position/normal");
for(const mesh of body.meshes){
  const semantics=mesh.vertexBuffer.format.elements.map(element=>element.name);
  assert.deepEqual(new Set(semantics),new Set(Object.values(attributes)),"both body streams match shader mappings");
  assert.equal(new Set(semantics.map(semantic=>semanticToLocation[semantic])).size,semantics.length,"both body vertex formats have unique hardware locations");
}
assert.throws(()=>live.setStyle('not-a-style'),TypeError);
for(let i=0;i<50;i++)live.setStyle(i%2?'shader':'particles');
live.setStyle('particles');assertPosedBodyBounds();
const frozenBounds=live.body.boundsRevision;
for(const ms of [64000,64100,64000]){live.setEffectTime(ms);assert.equal(live.body.material.getParameter('uEffectTime').data,ms/1000);assert.equal(live.body.boundsRevision,frozenBounds,"shimmer never moves dots or changes pose bounds");}
for(let i=0;i<25;i++)live.setEffectTime(64000);
assert.equal(live.body.material.getParameter('uEffectTime').data,64,"paused absolute clock remains exact");
assert.deepEqual(Array.from(live.body.palette),palette,"effect time never invents bone/point motion");
assert.equal(live.body,body);assert.deepEqual(state(),sourceState,"style never changes pose/stance/tool matrices");assert.deepEqual(Array.from(live.body.palette),palette,"style uses exactly the same skin matrices");
assert.equal(live.describe().bodyTriangleCount,0);assert.ok(live.describe().bodyPointCount>=2000);assert.equal(live.body.instance.mesh,live.body.meshes[1]);
live.setStyle('shader');assert.equal(live.body.instance.mesh,live.body.meshes[0]);
assert.ok(palette.every(Number.isFinite),"GPU palette finite");
const rootPosition=live.root.getLocalPosition().clone(),oldBoundsCenter=live.bodyInstance.aabb.center.clone();
live.root.setLocalPosition(rootPosition.x+2,rootPosition.y,rootPosition.z);
near(live.bodyInstance.aabb.center.x,oldBoundsCenter.x+2,"world bound follows parent/root translation without stale skin cache");
assertPosedBodyBounds();live.root.setLocalPosition(rootPosition);

live.hide();live.hide();assert.equal(live.describe().pooledActorCount,1);assert.equal(live.describe().visible,false);
live.setFrame(app,app.root,normalizeGhostFrame(neutral));assert.deepEqual([live.root,live.material,...live.meshes],resources,"reuse same pool");
device.fire("devicelost");assert.deepEqual(live.describe(),emptyGhost,"device loss releases pool");assert.equal(live.bodyEntity,null);assert.equal(live.bodyInstance,null);
live.setFrame(app,app.root,normalizeGhostFrame(neutral));app.fire("destroy");assert.deepEqual(live.describe(),emptyGhost,"host destroy releases pool");
live.destroy();live.destroy();app.destroy();
console.log(`Ghost production actor source checks passed: ${actorCases} pose/mode/rig/orientation cases with authoritative equipment/hand endpoints and near-zero angular mismatch; ${stanceCases} Flow/Boxing stance/rig/yaw cases; calibrated fixed limb lengths, pause/seek, pool and device/host teardown. Max local endpoint error ${maxEndpointError} WU; world endpoint error ${maxWorldEndpointError} WU; angular mismatch ${maxAngularMismatch} radians. Null device only; pixels not rendered.`);

const renderer=createAeroPlayCanvasRenderer();
const initialGhost=renderer.describe().ghost;
renderer.renderGameplayFrame({presentation:'flow',nowMs:1234,targets:[]});assert.equal(renderer.ghostActor.effectTimeMs,1234,"existing gameplay clock drives private effects without a timer");
renderer.renderGameplayFrame({presentation:'flow',nowMs:1234,targets:[]});assert.equal(renderer.ghostActor.effectTimeMs,1234,"same gameplay clock freezes effects");
renderer.renderGameplayFrame({presentation:'flow',nowMs:500,targets:[]});assert.equal(renderer.ghostActor.effectTimeMs,500,"backward seek uses original clock exactly");
assert.ok(initialGhost,"facade must publish bounded ghost diagnostics");
assert.deepEqual(initialGhost,emptyGhost,"detached facade starts with zero actors, meshes, materials and parts");
const assertDetached=(message)=>{
  assert.deepEqual(renderer.describe().ghost,initialGhost,message);
  assert.doesNotThrow(()=>JSON.stringify(renderer.describe().ghost),"diagnostics are serializable");
};
renderer.setGhostFrame(null);assertDetached("null detached frame creates no actor pool");
for(const mode of ["flow","boxing"]){
  renderer.setGhostFrame(frame(mode));
  assertDetached(`${mode} detached frame stays hidden without allocating a pool`);
}
for(const xrFrame of xrFrames){
  renderer.setGhostFrame(xrFrame);
  assertDetached("XR head orientation detached staging stays hidden without allocating");
}
for(const {name,value} of bad){
  assert.throws(()=>renderer.setGhostFrame(value),TypeError,`facade rejects ${name}`);
  assertDetached(`rejected ${name} leaves ghost state unchanged`);
}
for(let index=0;index<100;index++)renderer.setGhostFrame(frame(index%2?"flow":"boxing"));
assertDetached("repeated detached staging remains bounded without allocating");
renderer.detach();assertDetached("detach clears staged ghost state");
renderer.destroy();renderer.destroy();assertDetached("destroy clears ghost state idempotently");
console.log(`Ghost source checks passed: ${validCases} valid mode/order/opacity cases, ${bad.length} malformed cases rejected by normalizer and facade; copied snapshots; detached no-allocation staging and teardown. Native rendering not exercised.`);
