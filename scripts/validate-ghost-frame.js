// @ts-check
import assert from "node:assert/strict";
import * as pc from "playcanvas";
import { ghostArmLengths, solveGhostArm } from "../src/ghost-pose.js";
import { judgeToPresentationPoint } from "@aerobeat/web-contracts/equipment-contracts";
import {
  createEquipmentConfigIdentity, createResolvedEquipmentPose,
  equipmentEulerDegreesToQuaternion, gloveObbGeometry, saberCapsuleGeometry
} from "@aerobeat/web-contracts/equipment-pose-contracts";
import { createAeroPlayCanvasRenderer } from "../src/index.js";
import { GhostActor, normalizeGhostFrame } from "../src/ghost-actor.js";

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

const base=frame();
const bad=[];
const invalid=(name,value)=>bad.push({name,value});
for(const value of [undefined,false,0,"flow",[],{}])invalid("non-frame",value);
for(const key of ["mode","head","equipmentPoses","opacity"]){
  const value={...base};delete value[key];invalid(`missing ${key}`,value);
}
invalid("extra frame key",{...base,score:10});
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
const emptyGhost={visible:false,mode:null,actorCount:0,pooledActorCount:0,
  meshCount:0,materialCount:0,pooledPartCount:0,visiblePartCount:0,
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
const state=()=>live.parts.map(p=>({p:p.getLocalPosition().toArray(),q:p.getLocalRotation().toArray(),s:p.getLocalScale().toArray(),enabled:p.enabled}));
let actorCases=0;
for(const mode of ["flow","boxing"]){
  for(const target of [{x:.9,y:1.5,z:.4},{x:99,y:-99,z:99},{x:1e200,y:-1e200,z:1e200}]){
    for(const orientation of [equipmentEulerDegreesToQuaternion({x:25,y:70,z:-15}),undefined]){
      const input=structuredClone(frame(mode));input.head={x:1.5,y:2.2,z:.2,...(orientation?{orientation}:{})};
      input.equipmentPoses=input.equipmentPoses.map(p=>({...p,anchor:{...target}}));
      const before=structuredClone(input);live.setFrame(app,app.root,normalizeGhostFrame(input));
      assert.deepEqual(input,before,"cosmetic retarget never mutates supplied frame");
      vectorNear(live.parts[0].getLocalRotation().toArray(),orientation?Object.values(orientation):[0,0,0,1],"exact optional head quaternion/reset");
      for(let side=0;side<2;side++){
        const wrist=live.wrists[side],p=input.equipmentPoses[side];
        vectorNear(wrist.getLocalRotation().toArray(),Object.values(p.orientation),"exact wrist quaternion");
        vectorNear(wrist.getLocalScale().toArray(),[p.scale,p.scale,p.scale],"exact resolved equipment scale");
        near(live.parts[10+side*3].getLocalScale().y,ghostArmLengths.upper,"rendered fixed upper-arm length");
        near(live.parts[11+side*3].getLocalScale().y,ghostArmLengths.lower,"rendered fixed forearm length");
        const sign=side===0?-1:1,up=orientation?new pc.Quat(orientation.x,orientation.y,orientation.z,orientation.w).transformVector(pc.Vec3.UP):pc.Vec3.UP;
        const shoulder=[sign*.39-up.x*.18*.15,2.2-.55,.2-up.z*.18*.15];
        const projected=judgeToPresentationPoint(target),solved=solveGhostArm(shoulder,[projected.x,projected.y,target.z],sign);
        vectorNear(wrist.getLocalPosition().toArray(),solved.hand,"rendered wrist follows cosmetic clamp");
        vectorNear(live.parts[12+side*3].getLocalPosition().toArray(),solved.hand,"hand connected to equipment root");
        // The actual cylinder endpoints meet shoulder/elbow/hand; orientation must not stretch them.
        for(const [index,a,b] of [[10+side*3,shoulder,solved.elbow],[11+side*3,solved.elbow,solved.hand]]){
          const part=live.parts[index],local=part.getLocalTransform();
          vectorNear(local.transformPoint(new pc.Vec3(0,-.5,0)).toArray(),a,"cylinder start joint");
          vectorNear(local.transformPoint(new pc.Vec3(0,.5,0)).toArray(),b,"cylinder end joint");
        }
      }
      const paused=state();for(let i=0;i<25;i++)live.setFrame(app,app.root,normalizeGhostFrame(input));
      assert.deepEqual(state(),paused,"pause idempotent without frame history");
      live.setFrame(app,app.root,normalizeGhostFrame(frame(mode==="flow"?"boxing":"flow")));
      live.setFrame(app,app.root,normalizeGhostFrame(input));assert.deepEqual(state(),paused,"seek/back returns exact pose");actorCases++;
    }
  }
}
const neutral=frame();neutral.head={x:1.5,y:2.2,z:.2};live.setFrame(app,app.root,normalizeGhostFrame(neutral));
const bounds=live.parts.slice(0,10).map(p=>{p.getWorldTransform();return p.render.meshInstances[0].aabb;});
const height=Math.max(...bounds.map(b=>b.center.y+b.halfExtents.y))-Math.min(...bounds.map(b=>b.center.y-b.halfExtents.y));
near(height,3.43,"unshrunk human height");near(live.parts[2].getLocalScale().x,.86,"human shoulder width");
const headVertices=[],trunkVertices=[];live.meshes[3].getPositions(headVertices);live.meshes[2].getPositions(trunkVertices);
assert.ok(-headVertices[2*8*3+2]>headVertices[(2*8+4)*3+2]+.1,"head has a subtle local -Z nose rather than symmetric oval");
assert.ok(Math.abs(headVertices[2*3])<Math.abs(headVertices[(2*8+2)*3]),"jaw narrows below cranium");
assert.ok(Math.abs(trunkVertices[2*3])<Math.abs(trunkVertices[(2*8+2)*3]),"connected trunk tapers from shoulders to waist");
const torso=live.parts[2].getLocalPosition().clone(),hips=live.parts[3].getLocalPosition().clone();
const shifted=structuredClone(neutral);shifted.head.x+=.8;shifted.head.z+=.6;
live.setFrame(app,app.root,normalizeGhostFrame(shifted));
assert.ok(live.parts[2].getLocalPosition().x>torso.x+.6&&live.parts[3].getLocalPosition().x>hips.x+.5,"torso and hips follow moving head");
assert.ok(live.parts[3].getLocalPosition().x<.8,"pelvis spatially lags head, producing lean rather than arm stretch");
assert.ok(Math.abs(live.parts[2].getLocalRotation().z)>.01,"trunk leans as head shifts");
const pooled=live.describe(),resources=[live.root,live.material,...live.meshes];
assert.equal(pooled.meshCount,4);assert.equal(pooled.materialCount,1);assert.equal(pooled.pooledPartCount,22);assert.equal(pooled.visiblePartCount,20);assert.equal(pooled.presentationScale,1);
assert.ok(live.parts.every(p=>p.render.meshInstances.every(mi=>mi.material===live.material&&!mi.castShadow&&!mi.receiveShadow)),"one material and no shadows");
live.hide();live.hide();assert.equal(live.describe().pooledActorCount,1);assert.equal(live.describe().visible,false);
live.setFrame(app,app.root,normalizeGhostFrame(neutral));assert.deepEqual([live.root,live.material,...live.meshes],resources,"reuse same pool");
device.fire("devicelost");assert.deepEqual(live.describe(),emptyGhost,"device loss releases pool");
live.setFrame(app,app.root,normalizeGhostFrame(neutral));app.fire("destroy");assert.deepEqual(live.describe(),emptyGhost,"host destroy releases pool");
live.destroy();live.destroy();app.destroy();
console.log(`Ghost production actor source checks passed: ${actorCases} pose/mode/orientation cases, dimensions, fixed rendered segment endpoints, pause/seek, pool and device/host teardown. Null device only; pixels not rendered.`);

const renderer=createAeroPlayCanvasRenderer();
const initialGhost=renderer.describe().ghost;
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
