// @ts-check
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {buildGameplaySceneModel} from "../src/gameplay-scene-model.js";
import {AeroPlayCanvasRenderer} from "../src/renderer-facade.js";
import {Entity,StandardMaterial,BLEND_NONE} from "playcanvas";

const trails={left:[{x:1,y:2.8},{x:1.2,y:1.8},{x:1.5,y:.4}],right:[{x:2,y:2.8},{x:1.8,y:1.8},{x:1.5,y:.4}]};
const hand=(cuePosition,actualPosition=null,actualProgress=null)=>({cuePosition,actualPosition,actualProgress});
const view={cuePhase:"hold",sequencePhase:"wait",active:true,expectedProgress:0,hands:{left:hand(trails.left[0]),right:hand(trails.right[0])}};
const sequence={eventId:"drop",trails,view};
const base={presentation:"boxing_collider",nowMs:1000,targets:[],kneeEnabled:true,kneeHandSequences:[sequence]};
const model=(change={})=>buildGameplaySceneModel({...base,...change});
const objects=(change={})=>model(change).objects.filter(o=>o.targetId==="drop");
const find=(list,hand,part)=>list.find(o=>o.id===`knee-hand-drop-${hand}-${part}`);
const held=objects();
assert.deepEqual(objects({presentation:"flow"}),held,"Flow and Boxing consume identical helper geometry");
assert.equal(held.length,6,"two required hands each have an actual ring, endpoint and C1 stream");
for(const side of ["left","right"]){
  const cue=find(held,side,"cue"),endpoint=find(held,side,"endpoint"),trail=find(held,side,"trail");
  assert.equal(cue.assetId,"knee-strike/grabber-v1");
  assert.equal(endpoint.assetId,"knee-strike/target-v1");
  assert.equal(trail.assetId,"knee-strike/trail-v1");
  assert.deepEqual(cue.position,{x:trails[side][0].x-1.5,y:2.8,z:0});
  assert.deepEqual(endpoint.position,{x:0,y:.4,z:0});
  assert.deepEqual(cue.scale,{x:1,y:1,z:1},"native .70-unit envelope is not multiplied by legacy targetSize");
  assert.deepEqual(trail.kneeTrailPoints,trails[side].map(p=>({x:p.x-1.5,y:p.y,z:0})));
  assert.equal(cue.kneeHand,side);
}
const movingView={...view,cuePhase:"descent",sequencePhase:"descent",expectedProgress:.9,hands:{left:hand({x:.9,y:1.9},{x:1.1,y:2.2},.3)}};
const movingFrame={nowMs:123456,kneeHandSequences:[{...sequence,trails:{left:trails.left},view:movingView}]};
const moved=objects(movingFrame);
assert.deepEqual(objects({...movingFrame,presentation:"flow"}),moved);
assert.deepEqual(find(moved,"left","cue").position,{x:-.6,y:1.9,z:0},"supplied helper cue, not reconstructed time/progress");
assert.deepEqual(find(moved,"left","progress").position,{x:1.1-1.5,y:2.2,z:0},"measured progress remains separate");
assert.equal(find(moved,"left","progress").assetId,"knee-strike/grabber-v1");
assert.equal(moved.some(o=>o.role==="right"),false,"no invented opposite hand");
for(const side of ["left","right"]){
  const single=objects({kneeHandSequences:[{...sequence,trails:{[side]:trails[side]},view:{...view,hands:{[side]:view.hands[side]}}}]});
  assert.equal(single.length,3);assert.ok(single.every(o=>o.kneeHand===side));
}
assert.deepEqual(objects({seated:true}),held,"Seated uses the same calibrated-upper-reach action");
const unchanged=JSON.stringify(sequence);objects();assert.equal(JSON.stringify(sequence),unchanged);
for(const presentation of ["boxing_collider","flow"])for(const change of [{kneeHandSequences:[]},{kneeHandSequences:undefined},{kneeEnabled:false},{overlay:"tracking_lost"},{kneeHandSequences:[{...sequence,view:{...view,active:false,cuePhase:"complete"}}]}])assert.equal(objects({...change,presentation}).length,0);
assert.equal(objects({kneeHandSequences:[],kneeJoints:{left:{hip:{x:0,y:0},knee:{x:0,y:1},ankle:{x:0,y:2}},right:null},kneePreview:true}).length,0,"no leg fallback");
const kneeTarget={id:"drop",kind:"knee",family:"knee_left",hand:"left",cell:9,cells:[],lane:"left",beatCenterMs:1000};
for(const presentation of ["flow","boxing_collider"]){
  assert.deepEqual(objects({presentation,targets:[kneeTarget]}),held,"no duplicate old knee target");
  assert.throws(()=>model({presentation,kneeHandSequences:[],targets:[kneeTarget]}),/knee/i);
}
for(const bad of [null,{},[{...sequence,eventId:""}],[sequence,sequence],[{...sequence,trails:{left:[{x:NaN,y:2},trails.left[1]],right:trails.right}}],[{...sequence,view:{...view,hands:{left:hand({x:Infinity,y:1})}}}],[{...sequence,view:{...view,hands:{left:hand({x:1,y:2},{x:1,y:2},2)}}}]])assert.throws(()=>model({kneeHandSequences:bad}),/knee|sequence|trail|hand/i);
const ordinary={id:"punch",kind:"punch",family:"straight",hand:"left",cell:4,cells:[],lane:"left",beatCenterMs:1000};
const paused=model({overlay:"paused",targets:[ordinary]});
assert.equal(paused.overlay.kind,"paused");assert.ok(paused.objects.some(o=>o.targetId==="punch"&&o.kind==="icon"));assert.ok(paused.objects.some(o=>o.kind==="track"));

// Exercise production group selection/remapping on native PlayCanvas entities,
// using the actual pinned authored bead nodes. No browser/GPU or visual pass.
const bytes=await readFile("assets/knee-strike/dcad70e4/trail.glb");
const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString("utf8"));
const nativeNodes=gltf.nodes.map(n=>{const e=new Entity(n.name);if(n.translation)e.setLocalPosition(...n.translation);return e;});
for(const [i,node] of gltf.nodes.entries())for(const child of node.children??[])nativeNodes[i].addChild(nativeNodes[child]);
const root=new Entity("pooled-knee");root.addChild(nativeNodes[0]);
// A standalone graph has no Application root to activate its hierarchy.
root._notifyHierarchyStateChanged(root,true);
const context={kneeTrailSources:new WeakMap()};
const apply=(object)=>AeroPlayCanvasRenderer.prototype.applyKneeHandAsset.call(context,root,object);
for(const side of ["left","right","left"]){
  const trail=find(held,side,"trail");apply(trail);
  assert.equal(root.findByName(side).enabled,true);assert.equal(root.findByName(side==="left"?"right":"left").enabled,false);
  const points=trail.kneeTrailPoints;
  for(const [index,point] of [[0,points[0]],[20,points.at(-1)]]){
    const p=root.findByName(`${side}/bead-${String(index).padStart(2,"0")}`).getLocalPosition();
    assert.ok(Math.abs(p.x-point.x)<1e-12);assert.ok(Math.abs(p.y-point.y)<1e-12);assert.equal(p.z,0);
  }
  assert.deepEqual([...root.findByName(side).getLocalPosition().toArray()],[0,0,0],"no authored composition-slot double offset");
}
const before=root.findByName("left/bead-10").getLocalPosition().clone();apply(find(held,"left","trail"));
assert.ok(before.equals(root.findByName("left/bead-10").getLocalPosition()),"pooled remap never accumulates deviation");
root.destroy();
// The review's native unlit fill/outline adaptation must also be applied by the
// real facade, not merely by the review page. Source materials remain unchanged.
const styled=new Entity("knee-style"),source=new StandardMaterial();
source.name="mat/left/note_fill";source.diffuse.set(.1,.2,.3);source.emissive.set(.01,.02,.03);source.useLighting=true;
const mesh={material:source},component={meshInstances:[mesh],layers:[]};
styled.findComponents=()=>[component];
const styleContext={assetMaterials:new WeakMap(),materialStates:new WeakMap(),materialUidCounter:0,restoreSliceMaterials(){}};
AeroPlayCanvasRenderer.prototype.cloneAssetMaterials.call(styleContext,styled);
AeroPlayCanvasRenderer.prototype.applyAssetAppearance.call(styleContext,styled,"knee-strike/grabber-v1","#2693FF",1,false);
assert.equal(mesh.material.useLighting,false);assert.equal(mesh.material.depthTest,true);assert.equal(mesh.material.depthWrite,true);assert.equal(mesh.material.blendType,BLEND_NONE);
assert.ok(Math.abs(mesh.material.diffuse.r-38/255)<1e-7);assert.ok(Math.abs(mesh.material.emissive.r-(38/255)*.32)<1e-7);assert.equal(source.useLighting,true);
AeroPlayCanvasRenderer.prototype.useGameplayLayer.call({gameplayTargetLayer:{id:77}},styled,"target");assert.deepEqual(component.layers,[77]);
mesh.material.destroy();source.destroy();styled.destroy();
console.log("Approved knee assets: native identities/scale/contact Z0, exact helper XY, both modes, singleton/Seated/progress/loss, actual C1 node remap and pooled handed reset passed (source-only).");
