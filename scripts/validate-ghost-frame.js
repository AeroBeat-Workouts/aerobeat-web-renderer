// @ts-check
import assert from "node:assert/strict";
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
  presentationOffsetWorldUnits:{x:-3.3,y:-.3,z:-1.5},presentationScale:.6};
assert.deepEqual(initialActor,emptyGhost,"new actor exposes only bounded, empty diagnostics");
assert.ok(Object.isFrozen(initialActor.presentationOffsetWorldUnits),"presentation offset diagnostics must be frozen");
actor.setFrame(null,null,normalizeGhostFrame(frame("flow",0)));
assert.deepEqual(actor.describe(),emptyGhost,"zero opacity must not allocate graphics resources");
actor.hide();assert.deepEqual(actor.describe(),initialActor,"hide before allocation is idempotent");
actor.destroy();actor.destroy();
assert.equal(actor.describe().visible,false,"destroyed actor is hidden");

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
