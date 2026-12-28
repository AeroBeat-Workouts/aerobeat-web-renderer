// @ts-check
// thxi4: Flow<->Boxing equipment swap (Retract + Glow, 500 ms of song time). Real renderer staging,
// pools, pose roots and material clones; fake GLB mesh instances (no GPU). Covers start/middle/end in
// both directions, blade before hilt, leaving set keeping its own pose and following the wrist, uniform
// overrides cleared, seek/restart/pause, VR, and no per-frame allocation.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as pc from "playcanvas";
import { createEquipmentConfigIdentity, equipmentEulerDegreesToQuaternion, gloveObbGeometry, saberCapsuleGeometry } from "@aerobeat/web-contracts/equipment-pose-contracts";
import { createAeroPlayCanvasRenderer } from "../src/index.js";
import { EQUIPMENT_SWAP_MS, EQUIPMENT_SWAP_OVERRIDES } from "../src/equipment-swap.js";

const configIdentity=createEquipmentConfigIdentity({schema:"aerobeat/equipment_config_identity",version:1,algorithm:"sha256",value:"1".repeat(64)});
const identity=equipmentEulerDegreesToQuaternion({x:0,y:0,z:0});
const pose=(role,mode,anchor,scale,orientation=identity)=>({role,mode,anchor,scale,orientation,geometryIdentity:mode==="flow"?saberCapsuleGeometry.identity:gloveObbGeometry.identity,configIdentity});
const ROLES=["left_wrist","right_wrist"];
const both=(mode,x=1.5,scale=mode==="flow"?1:.75,orientation=identity)=>ROLES.map((role,i)=>pose(role,mode,{x:x+i*.6,y:1,z:.45},scale,orientation));
const near=(actual,expected,message,epsilon=1e-5)=>assert.ok(Math.abs(actual-expected)<=epsilon,`${message}: ${actual} != ${expected}`);
const nearVec=(a,b,message,epsilon=1e-5)=>{near(a.x,b.x,`${message}.x`,epsilon);near(a.y,b.y,`${message}.y`,epsilon);near(a.z,b.z,`${message}.z`,epsilon);};

const fakeMesh=()=>({incRefCount(){},decRefCount(){},getRefCount(){return 1;},_aabbVer:0,primitive:[{type:4,base:0,count:3}],aabb:new pc.BoundingBox()});
/** A GLB-like render entity: one node, one mesh instance per named material (the approved saber is hilt + blade on one node). */
function fakeGlb(name,materials){
  const entity=new pc.Entity(name),node=new pc.GraphNode(`${name}-node`);entity.addChild(node);
  const meshInstances=materials.map(([materialName,emissive])=>{const material=new pc.StandardMaterial();material.name=materialName;material.emissive.set(...emissive);return new pc.MeshInstance(/** @type {never} */(fakeMesh()),material,node);});
  // @ts-ignore test render component
  entity.findComponents=(type)=>type==="render"?[{meshInstances}]:[];
  return entity;
}
function renderer(){
  const r=createAeroPlayCanvasRenderer();
  const root=new pc.Entity("test-root");root._enabledInHierarchy=true;
  // @ts-ignore minimal app
  r.app={root};
  r.createEquipmentPoseRoot=(assetId)=>{const role=assetId.endsWith(":left_wrist")?"left_wrist":"right_wrist";let entity=r.equipmentPoseRoots.get(role);if(!entity){entity=new pc.Entity(`equipment-${role}-pose-root`);entity.enabled=false;root.addChild(entity);r.equipmentPoseRoots.set(role,entity);}return entity;};
  // The halo gets a render-like mesh instance so its u_haloGain override is observable.
  r.makeDetachedEntity=(name)=>{const entity=new pc.Entity(name);const material=new pc.ShaderMaterial({uniqueName:`test-${name}`,vertexGLSL:"",fragmentGLSL:""});material.setParameter("u_haloGain",.42);
    // @ts-ignore test render component
    entity.render={meshInstances:[new pc.MeshInstance(/** @type {never} */(fakeMesh()),material,entity)]};
    // @ts-ignore test render component
    entity.findComponents=(type)=>type==="render"?[entity.render]:[];return entity;};
  r.applyEquipmentGlbAppearance=()=>{};
  r.gameplayAssetLoader.describe=()=>/** @type {never} */({state:"ready"});
  // @ts-ignore test resource
  r.gameplayAssetLoader.resourceFor=(id)=>({instantiateRenderEntity:()=>id.startsWith("flow-saber")?fakeGlb("saber",[["mat/saber_hilt",[0,0,0]],["mat/saber_blade",[.2,.8,1]]]):fakeGlb("glove",[["mat/glove_body",[0,0,0]]])});
  /** One game display frame: renderGameplayScene's equipment staging at song time nowMs. */
  const frame=(records,nowMs)=>r.stageGameplayEquipment(records,null,false,nowMs);
  const parts=(role)=>{const saber=r.equipmentGlbEntities.get(`equipment/flow-saber-v1:${role}`),glove=r.equipmentGlbEntities.get(`equipment/boxing-glove-v1:${role}`);
    const records=(entity)=>entity?r.assetMaterials.get(entity)??[]:[];
    const blade=records(saber).find((record)=>record.name==="mat/saber_blade")?.meshInstance??null;
    const glow=r.equipmentPools.get(`equipment/flow-saber-v1:${role}`)?.find((entity)=>entity.name===`equipment-${role}-glow`)??null;
    return {saber,glove,blade,glow,saberRecords:records(saber),gloveRecords:records(glove),glowMi:glow?.render?.meshInstances?.[0]??null};};
  return {r,frame,parts};
}
const swap=(r,role="left_wrist")=>r.describe().equipment.swap[role==="left_wrist"?"left":"right"];
const overrideCount=(r)=>{let count=0;for(const entries of r.equipmentPools.values())for(const entity of entries){for(const record of r.assetMaterials.get(entity)??[])for(const name of EQUIPMENT_SWAP_OVERRIDES)if(record.meshInstance.parameters[name])count+=1;for(const mi of entity.render?.meshInstances??[])for(const name of EQUIPMENT_SWAP_OVERRIDES)if(mi.parameters[name])count+=1;}return count;};
const opacityOf=(record)=>record.meshInstance.parameters.material_opacity?.data??1;
const worldScale=(entity)=>Math.abs(entity.getScale().y);
/** World position of a GLB-local point. */
const worldPoint=(entity,x,y,z)=>entity.getWorldTransform().transformPoint(new pc.Vec3(x,y,z),new pc.Vec3());
const STEP=16;

assert.equal(EQUIPMENT_SWAP_MS,500,"Derrick's Dec 28 choice: Retract + Glow at about 500 ms");

{ // Boxing -> Flow: start, middle and end; the leaving glove keeps its own pose, size and follows the wrist.
  const {r,frame,parts}=renderer();
  let t=1000;for(;t<1100;t+=STEP)frame(both("boxing"),t);
  const before=parts("left_wrist");
  assert.equal(swap(r).active,false,"no swap while the mode is steady");assert.equal(overrideCount(r),0,"no overrides before the cut");
  const gloveWorld=worldPoint(before.glove,0,0,0),gloveScale=worldScale(before.glove);
  const cut=t;frame(both("flow"),cut);
  const p=parts("left_wrist");
  assert.deepEqual(r.describe().equipment.modes,["left_wrist:flow","right_wrist:flow"],"staging (diagnostics, colliders) cuts to Flow at once");
  assert.equal(swap(r).active,true,"the cut starts a swap");assert.equal(swap(r).from,"boxing");assert.equal(swap(r).to,"flow");
  near(swap(r).progress,STEP/EQUIPMENT_SWAP_MS,"progress starts from the previous song-time frame");
  assert.equal(p.glove.enabled,true,"the leaving glove is still drawn on the cut frame");
  nearVec(worldPoint(p.glove,0,0,0),gloveWorld,"leaving glove keeps its last world pose though the root now has the Flow pose",1e-3);
  near(worldScale(p.glove)/gloveScale,1-(STEP/EQUIPMENT_SWAP_MS/.6)**2,"leaving glove keeps its own (Boxing) wrist scale, shrinking from it",1e-4);
  assert.ok(worldScale(p.saber)<.05,"the arriving saber starts inside the hand");
  assert.ok(opacityOf(p.saberRecords[0])<.05,"the arriving saber fades in");
  assert.ok(p.gloveRecords[0].meshInstance.parameters.material_diffuse,"the leaving glove flashes");
  // The wrist moves 0.3 along x during the swap: the leaving glove moves with it.
  const moved=both("flow",1.8);frame(moved,cut+100);
  const movedGlove=worldPoint(parts("left_wrist").glove,0,0,0);near(movedGlove.x-gloveWorld.x,.3,"leaving glove follows the wrist",1e-3);
  // Song time from the frame before the cut (like the camera tween). Middle: 250 ms. The glove (first 60%) is nearly gone, the saber (last 60%) is arriving hilt first.
  frame(moved,cut-STEP+250);const mid=parts("left_wrist");near(swap(r).progress,.5,"midpoint");
  assert.equal(mid.glove.enabled,true);assert.ok(opacityOf(mid.gloveRecords[0])<.5,"leaving glove fading");
  const bladeZ=mid.blade.node.getLocalScale().z;assert.notEqual(mid.blade.node,parts("left_wrist").saber.children[0],"blade drawn through its retract pivot");
  assert.ok(bladeZ<.01,"arriving blade still inside the hilt at the midpoint");assert.ok(worldScale(mid.saber)>.3&&worldScale(mid.saber)<1,"arriving hilt part-way out");
  frame(moved,cut-STEP+400);assert.ok(parts("left_wrist").blade.node.getLocalScale().z>.5,"then the blade slides out");
  assert.equal(parts("left_wrist").glove.enabled,false,"leaving glove gone after 60% (300 ms)");
  // End: exact staged Flow equipment, no overrides, blade on its own node.
  frame(moved,cut-STEP+500);const end=parts("left_wrist");
  assert.equal(swap(r).active,false,"swap ends at 500 ms of song time");assert.equal(overrideCount(r),0,"every opacity/emissive/diffuse/dye/halo override is removed at the end");
  assert.equal(end.blade.node,end.saber.children[0],"blade drawn through its own node again");
  nearVec(end.saber.getLocalScale(),new pc.Vec3(1,1,1),"arriving saber at its staged scale");nearVec(end.saber.getLocalPosition(),new pc.Vec3(0,0,0),"staged position");
  near(end.glow.getLocalScale().y,.6,"halo at its staged length");near(end.glow.getLocalPosition().x,.48,"halo at its staged middle");
  assert.equal(end.glove.enabled,false,"no leaving glove after the swap");
  frame(moved,cut+516);assert.equal(swap(r).active,false);assert.equal(r.describe().equipment.swap.swaps,2,"one swap per hand");
}

{ // Flow -> Boxing: the blade retracts into the hilt before the hilt shrinks; the glove grows from the fist.
  const {r,frame,parts}=renderer();
  for(let t=0;t<=32;t+=STEP)frame(both("flow"),t);
  const cut=48;frame(both("boxing"),cut);
  frame(both("boxing"),cut+84);const early=parts("left_wrist");// progress 0.2, leaving u = 0.33
  assert.ok(early.blade.node.getLocalScale().z<1&&early.blade.node.getLocalScale().z>.2,"blade part-way into the hilt");
  near(worldScale(early.saber),1,"hilt still full size while the blade retracts",1e-4);
  assert.ok(early.glow.getLocalScale().y<.6,"halo shortens with the blade");
  frame(both("boxing"),cut+240);const late=parts("left_wrist");// progress 0.48, u = 0.8
  near(late.blade.node.getLocalScale().z,.001,"blade fully in");assert.ok(worldScale(late.saber)<1&&worldScale(late.saber)>.2,"then the hilt shrinks into the hand");
  assert.ok(worldScale(late.glove)>0&&worldScale(late.glove)<.75,"glove growing");
  frame(both("boxing"),cut+400);assert.ok(worldScale(parts("left_wrist").glove)>.75,"glove overshoots a touch (easeOutBack)");
  frame(both("boxing"),cut+500);const end=parts("left_wrist");
  assert.equal(swap(r).active,false);assert.equal(overrideCount(r),0,"overrides cleared");
  assert.equal(end.saber.enabled,false);assert.equal(end.glow.enabled,false,"leaving saber and halo hidden");near(worldScale(end.glove),.75,"glove at its staged size");
  nearVec(end.glove.getLocalPosition(),new pc.Vec3(0,0,.05),"glove at its staged wrist offset");
  assert.equal(end.blade.node,end.saber.children[0],"blade on its own node");
}

{ // Flow -> Boxing with the root turning after the cut (Chip, Dec 28: the arriving Boxing grip orientation settles one
  // frame after the cut). The leaving saber must not swing around the wrist: it keeps its own world rotation and
  // follows only the wrist position, in both directions.
  for(const [from,to] of [["flow","boxing"],["boxing","flow"]]){
    const {r,frame,parts}=renderer();
    const a=equipmentEulerDegreesToQuaternion({x:10,y:20,z:-15}),b=equipmentEulerDegreesToQuaternion({x:-40,y:55,z:30}),c=equipmentEulerDegreesToQuaternion({x:25,y:-60,z:80});
    for(let t=0;t<=32;t+=STEP)frame(both(from,1.5,from==="flow"?1:.75,a),t);
    const leave=(role="left_wrist")=>from==="flow"?parts(role).saber:parts(role).glove;
    const tip=(role)=>worldPoint(leave(role),0,0,-.5),before={left_wrist:tip("left_wrist"),right_wrist:tip("right_wrist")};
    // Cut frame: the arriving mode's root has orientation b and a different anchor.
    frame(both(to,1.2,to==="flow"?1:.75,b),48);assert.equal(swap(r).active,true);
    for(const role of ROLES)nearVec(tip(role),before[role],`${from}->${to} ${role}: cut frame keeps the last world pose`,1e-3);
    // Next frame, same song time: the root turns about 66 deg (b -> c). No jump.
    frame(both(to,1.2,to==="flow"?1:.75,c),48);
    for(const role of ROLES)nearVec(tip(role),before[role],`${from}->${to} ${role}: root rotation after the cut does not swing the leaving set`,1e-3);
    // Next advancing frame (leaving set still full size early in the swap): still no jump.
    frame(both(to,1.2,to==="flow"?1:.75,c),64);
    // (The saber is still full size at u 0.1; the glove has started shrinking toward the wrist, under 1 cm.)
    for(const role of ROLES)assert.ok(tip(role).distance(before[role])<(from==="flow"?1e-3:.01),`${from}->${to} ${role}: still no jump on the next song-time frame`);
    const anchor=worldPoint(leave(),0,0,0);
    // The wrist moves 0.3 along x: the leaving set moves with it, keeping its rotation.
    frame(both(to,1.5,to==="flow"?1:.75,c),80);
    near(worldPoint(leave(),0,0,0).x-anchor.x,.3,`${from}->${to}: leaving set follows the wrist position`,2e-3);
    for(let t=96;t<=600;t+=STEP)frame(both(to,1.5,to==="flow"?1:.75,c),t);
    assert.equal(swap(r).active,false);assert.equal(overrideCount(r),0);
  }
}

{ // Seek, restart and pause land exactly; nothing eases across them.
  const {r,frame,parts}=renderer();
  frame(both("boxing"),5000);frame(both("boxing"),5016);
  frame(both("flow"),9000);assert.equal(swap(r).active,false,"forward seek across a cut lands exactly");assert.equal(parts("left_wrist").glove.enabled,false);
  frame(both("flow"),9016);frame(both("boxing"),0);assert.equal(swap(r).active,false,"restart (backward song time) lands exactly");
  frame(both("boxing"),16);frame(both("flow"),32);assert.equal(swap(r).active,true,"ordinary cut swaps");
  frame(both("flow"),32);near(swap(r).progress,STEP/EQUIPMENT_SWAP_MS,"an equal song timestamp holds");
  frame(both("flow"),150);assert.ok(overrideCount(r)>0);
  // Host pause/seek stop the frame loop (stopFrameLoop -> resetProductionCameraParallax), which settles the camera tween and the swap.
  r.resetProductionCameraParallax();
  const p=parts("left_wrist");
  assert.equal(swap(r).active,false,"pause settles the swap");assert.equal(overrideCount(r),0,"pause removes the overrides");
  assert.equal(p.glove.enabled,false,"pause hides the leaving glove");nearVec(p.saber.getLocalScale(),new pc.Vec3(1,1,1),"pause restores the staged saber");
  assert.equal(p.blade.node,p.saber.children[0],"pause puts the blade back on its node");
  frame(both("boxing"),170);assert.equal(swap(r).active,false,"a cut on the first frame after the settle (resume/seek) lands exactly");
  assert.equal(parts("left_wrist").saber.enabled,false,"no leaving saber drawn across the settle");
  frame(both("boxing"),186);frame(both("flow"),202);r.resetProductionCameraParallax();frame(both("flow"),210);
  assert.equal(swap(r).active,false,"small seek (frame-loop restart) lands exactly");
  // A mode change on a paused redraw (same song time, e.g. Visual Test switching mode while paused) lands exactly.
  frame(both("flow"),400);frame(both("flow"),416);frame(both("boxing"),416);assert.equal(swap(r).active,false,"paused/held mode change lands exactly");
  frame(both("boxing"),416);assert.equal(parts("left_wrist").saber.enabled,false,"no leaving saber stuck on a paused redraw");
  // Equipment hidden for a while (a gap), then the other mode: no stale leaving set.
  frame([],432);frame([],800);frame(both("flow"),816);assert.equal(swap(r).active,false,"no swap from a set last drawn before a gap");
  // Standalone staging (no song time) is always instant.
  r.stageGameplayEquipment(both("flow"),null,true);assert.equal(swap(r).active,false,"standalone staging never animates");
}

{ // VR: the swap runs on the presented equipment; the leaving glove keeps its VR size (xrGloveVisualScale child scale) and pose.
  const {r,frame,parts}=renderer();
  // @ts-ignore minimal presenting XR state
  r.xr={presenting:true,effectiveMode:"vr"};r.xrRigState=/** @type {never} */({scale:2.5});
  const turned=equipmentEulerDegreesToQuaternion({x:20,y:-35,z:60});
  for(let t=0;t<=32;t+=STEP)frame(both("boxing",1.5,.75,turned),t);
  const k=r.xrGloveVisualScale(both("boxing")[0]);assert.ok(k!==1,"VR glove child scale differs from flat");near(parts("left_wrist").glove.getLocalScale().y,k,"VR glove child scale staged");
  const gloveTip=worldPoint(parts("left_wrist").glove,0,0,.1),gloveScale=worldScale(parts("left_wrist").glove);
  frame(both("flow",1.5,1),48);
  assert.equal(swap(r).active,true,"VR cut swaps");
  nearVec(worldPoint(parts("left_wrist").glove,0,0,.1),gloveTip,"leaving VR glove keeps its last world pose (rotation, offset, scale)",1e-3);
  near(worldScale(parts("left_wrist").glove)/gloveScale,1-(STEP/EQUIPMENT_SWAP_MS/.6)**2,"leaving VR glove keeps its VR size",1e-4);
  for(let t=64;t<=548;t+=STEP)frame(both("flow",1.5,1),t);
  assert.equal(swap(r).active,false);assert.equal(overrideCount(r),0,"VR overrides cleared");assert.equal(parts("left_wrist").glove.enabled,false);
}

{ // VR regression: renderGameplayScene resets the camera parallax every frame while XR presents
  // (syncProductionCameraParallax). That per-frame reset must not settle the swap, or VR snaps.
  const {r,frame,parts}=renderer();
  // @ts-ignore minimal presenting XR state
  r.xr={presenting:true,effectiveMode:"vr"};r.xrRigState=/** @type {never} */({scale:2.5});
  /** One presented VR frame: renderGameplayScene's parallax step, then equipment staging. */
  const xrFrame=(records,nowMs)=>{r.syncProductionCameraParallax(null);return frame(records,nowMs);};
  for(let t=0;t<=32;t+=STEP)xrFrame(both("boxing"),t);
  const progress=[];
  for(let t=48;t<=48+STEP*20;t+=STEP){xrFrame(both("flow"),t);progress.push(swap(r).progress);}
  assert.ok(progress.every((value,i)=>value>0&&value<1&&(i===0||value>progress[i-1])),`VR swap advances through intermediate progress across presented frames: ${progress.join(",")}`);
  assert.equal(swap(r).active,true,"VR swap still running after 20 presented frames");assert.ok(overrideCount(r)>0,"VR mid-swap overrides applied");
  near(progress[9],10*STEP/EQUIPMENT_SWAP_MS,"VR progress follows song time");
  for(let t=48+STEP*21;t<=600;t+=STEP)xrFrame(both("flow"),t);
  assert.equal(swap(r).active,false,"VR swap lands");assert.equal(overrideCount(r),0,"VR overrides cleared");assert.equal(parts("left_wrist").glove.enabled,false);
  // XR end (finishXrPresentation -> resetProductionCameraParallax) and XR start still settle a running swap.
  xrFrame(both("boxing"),616);xrFrame(both("boxing"),632);assert.equal(swap(r).active,true);
  r.resetProductionCameraParallax();assert.equal(swap(r).active,false,"XR start/end settle lands the swap");assert.equal(overrideCount(r),0);
  assert.equal(parts("left_wrist").saber.enabled,false,"XR settle hides the leaving saber");
}

{ // No per-frame allocation: after warm-up, a mid-swap frame allocates nothing in equipment-swap.js,
  // reuses its uniform buffers and leaves every pool, child list and scratch array the same size.
  const {r,frame,parts}=renderer();
  const flow=both("flow"),boxing=both("boxing");
  for(let t=0;t<=32;t+=STEP)frame(boxing,t);
  let t=48;frame(flow,t);frame(flow,t+16);
  const p=parts("left_wrist"),buffer=p.saberRecords[1].meshInstance.parameters.material_emissive.data,record=p.saberRecords[1].meshInstance.parameters.material_emissive;
  const sizes=()=>JSON.stringify([[...r.equipmentPools.values()].map((e)=>e.length),[...r.equipmentPoseRoots.values()].map((e)=>e.children.length),p.saber.children[0].children.length,r.equipmentSwap.touched.length,r.equipmentSwap.blades.length]);
  const sizesBefore=sizes();
  // Hold the swap mid-way (equal song timestamps) for many frames: every per-frame write reuses the same objects.
  for(let i=0;i<500;i+=1)frame(flow,t+16);
  // Source check of every per-frame function: no object/array literal, constructor, closure, spread or
  // template string. (V8 may still box transient numbers; no objects are created.) The two lazy,
  // once-per-pool-entity creations are gearFor and the per-record uniform buffer, both guarded.
  const source=readFileSync(new URL("../src/equipment-swap.js",import.meta.url),"utf8");
  const body=(name)=>{const at=source.indexOf(`function ${name}(`);assert.ok(at>=0,name);let depth=0,i=source.indexOf("{",source.indexOf(")",at));const from=i;for(;i<source.length;i+=1){if(source[i]==="{")depth+=1;else if(source[i]==="}"&&--depth===0)break;}return source.slice(from+1,i);};
  for(const name of ["restoreEquipmentSwapFrame","advanceEquipmentSwap","applyEquipmentSwap","placeChild","followLeaving","bladeLength","retractSaber","tint","save","endRole","clearGearOverrides","settleEquipmentSwap"]){
    let code=body(name).replace(/\/\/[^\n]*/gu,"");
    if(name==="tint")code=code.replace("if (!buf) { buf = { a: new Float32Array(3), b: new Float32Array(3) }; swap.buffers.set(record, buf); }","");
    assert.doesNotMatch(code,/\bnew\b|=>|\.\.\.|`|\[\s*\]|=\s*\{|\(\s*\{|\b(?:map|filter|slice|concat|from|of|bind)\(/u,`${name}: no per-frame allocation`);
  }
  assert.equal(p.saberRecords[1].meshInstance.parameters.material_emissive,record,"uniform override record reused");
  assert.equal(p.saberRecords[1].meshInstance.parameters.material_emissive.data,buffer,"uniform buffer reused");
  assert.equal(sizes(),sizesBefore,"pools, children and scratch arrays never grow");
  for(t=80;t<=600;t+=STEP)frame(flow,t);assert.equal(overrideCount(r),0);
}

console.log("equipment swap: Retract + Glow 500 ms song-time swap, both directions, blade before hilt, leaving set pose/scale/follow, overrides cleared, seek/restart/pause, VR, no per-frame allocation passed (source-only; no GPU/browser claim).");
