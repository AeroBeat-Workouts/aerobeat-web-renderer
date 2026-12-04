// @ts-check
import assert from "node:assert/strict";
import {buildGameplaySceneModel} from "../src/gameplay-scene-model.js";
import {AeroPlayCanvasRenderer} from "../src/renderer-facade.js";
import {StandardMaterial} from "playcanvas";

const trails={left:[{x:1,y:2.8},{x:1.2,y:1.8},{x:1.5,y:.4}],right:[{x:2,y:2.8},{x:1.8,y:1.8},{x:1.5,y:.4}]};
const hand=(cuePosition,actualPosition=null,actualProgress=null)=>({cuePosition,actualPosition,actualProgress});
const view={cuePhase:"hold",sequencePhase:"wait",active:true,expectedProgress:0,hands:{left:hand(trails.left[0]),right:hand(trails.right[0])}};
const sequence={eventId:"drop",trails,view};
const base={presentation:"boxing_collider",nowMs:1000,targets:[],kneeEnabled:true,kneeHandSequences:[sequence]};
const model=(change={})=>buildGameplaySceneModel({...base,...change});
const objects=(change={})=>model(change).objects.filter(o=>o.targetId==="drop");
const find=(list,hand,part)=>list.find(o=>o.id===`knee-hand-drop-${hand}-${part}`);
const held=objects();
assert.deepEqual(objects({presentation:"flow"}),held,"Flow and Boxing consume the exact same held helper objects");
assert.equal(held.length,8,"two hands each have cue, endpoint and two connected trail segments; no invented progress");
for(const side of ["left","right"]){
  const cue=find(held,side,"cue"),endpoint=find(held,side,"endpoint");
  assert.equal(cue.assetId,"guard/outlined-shield-v1");
  assert.equal(endpoint.assetId,"knee-target/hover-shell-strike-v1");
  assert.deepEqual(cue.position,{x:trails[side][0].x-1.5,y:2.8,z:.45});
  assert.deepEqual(endpoint.position,{x:0,y:.4,z:.45});
  for(let i=0;i<2;i++){
    const segment=find(held,side,`trail-${i}`),a=trails[side][i],b=trails[side][i+1];
    assert.equal(segment.kind,"knee_hand_trail");
    assert.ok(Math.abs(segment.position.x-((a.x+b.x)/2-1.5))<1e-12);
    assert.ok(Math.abs(segment.position.y-(a.y+b.y)/2)<1e-12);
    assert.equal(segment.position.z,.45);
    assert.ok(Math.abs(segment.scale.x-Math.hypot(b.x-a.x,b.y-a.y))<1e-12);
    assert.ok(Math.abs(segment.rotationZRad-Math.atan2(b.y-a.y,b.x-a.x))<1e-12);
  }
}
// Deliberately supply a cue that cannot be reconstructed from this clock/progress.
const movingView={...view,cuePhase:"descent",sequencePhase:"descent",expectedProgress:.9,hands:{left:hand({x:.9,y:1.9},{x:1.1,y:2.2},.3)}};
const movingFrame={nowMs:123456,kneeHandSequences:[{...sequence,trails:{left:trails.left},view:movingView}]};
const moved=objects(movingFrame);
assert.deepEqual(objects({...movingFrame,presentation:"flow"}),moved,"Flow preserves exact singleton cue and measured progress without inventing the opposite hand");
assert.deepEqual(find(moved,"left","cue").position,{x:-.6,y:1.9,z:.45},"consume helper cue directly, never reconstruct timing");
assert.deepEqual(find(moved,"left","progress").position,{x:1.1-1.5,y:2.2,z:.45},"actual progress remains distinct from authored cue");
assert.equal(find(moved,"left","progress").assetId,"any-note/outlined-circle-v1");
assert.equal(moved.some(o=>o.role==="right"),false,"explicit single-hand data does not synthesize another hand");
const rightFrame={kneeHandSequences:[{...sequence,trails:{right:trails.right},view:{...view,hands:{right:view.hands.right}}}]};
const rightOnly=objects(rightFrame);
assert.deepEqual(objects({...rightFrame,presentation:"flow"}),rightOnly,"Flow right-only draws no invented left hand");
assert.equal(rightOnly.length,4);assert.ok(rightOnly.every(o=>o.role==="right"),"right-only uses the same cue/path without synthesizing left");
assert.deepEqual(objects({seated:true}),held,"Seated does not change the move");
assert.deepEqual(objects({presentation:"flow",seated:true}),held,"Flow Seated retains the same shared geometry");
assert.equal(objects({kneeHandSequences:[],kneeJoints:{left:{hip:{x:0,y:0},knee:{x:0,y:1},ankle:{x:0,y:2}},right:null},kneePreview:true}).length,0,"removed leg/preview inputs cannot render a fallback");
const unchanged=JSON.stringify(sequence);objects();assert.equal(JSON.stringify(sequence),unchanged,"scene construction does not advance helper state or rewrite judge geometry");
for(const presentation of ["boxing_collider","flow"])for(const change of [{kneeHandSequences:[]},{kneeHandSequences:undefined},{kneeEnabled:false},{overlay:"tracking_lost"},{kneeHandSequences:[{...sequence,view:{...view,active:false,cuePhase:"complete"}}]}])assert.equal(objects({...change,presentation}).length,0,"no retained/stale sequence visuals in either presentation");
const kneeTarget={id:"drop",kind:"knee",family:"knee_left",hand:"left",cell:9,cells:[],lane:"left",beatCenterMs:1000};
assert.deepEqual(objects({targets:[kneeTarget]}),held,"one sequence has no duplicate ordinary moving knee icon or Show overlays");
assert.throws(()=>model({kneeHandSequences:[],targets:[kneeTarget]}),/knee/i,"legacy target has no leg-tracking fallback");
assert.deepEqual(objects({presentation:"flow",targets:[kneeTarget]}),held,"Flow also excludes duplicate ordinary knee icons");
assert.throws(()=>model({presentation:"flow",kneeHandSequences:[],targets:[kneeTarget]}),/knee/i,"Flow admits no legacy leg-tracking fallback");
for(const bad of [null,{},[{...sequence,eventId:""}],[sequence,sequence],[{...sequence,trails:{left:[{x:NaN,y:2},trails.left[1]],right:trails.right}}],[{...sequence,view:{...view,hands:{left:hand({x:Infinity,y:1})}}}],[{...sequence,view:{...view,hands:{left:hand({x:1,y:2},{x:1,y:2},2)}}}]])assert.throws(()=>model({kneeHandSequences:bad}),/knee|sequence|trail|hand/i);
const ordinary={id:"punch",kind:"punch",family:"straight",hand:"left",cell:4,cells:[],lane:"left",beatCenterMs:1000};
const paused=model({overlay:"paused",targets:[ordinary]});
assert.equal(paused.overlay.kind,"paused");
assert.ok(paused.objects.some(o=>o.targetId==="punch"&&o.kind==="icon"),"ordinary targets survive");
assert.ok(paused.objects.some(o=>o.kind==="track"),"same world track survives");
// Real paired preparation uses overlapping translated copies of the same shield.
// Preserve all helper coordinates; separate only their native raster depth states.
const paired=objects({kneeHandSequences:[{...sequence,view:{...view,hands:{left:hand({x:1.4,y:2.8}),right:hand({x:1.6,y:2.8})}}}]});
const pairedLeft=find(paired,"left","cue"),pairedRight=find(paired,"right","cue");
assert.deepEqual(pairedLeft.position,{x:1.4-1.5,y:2.8,z:.45});
assert.deepEqual(pairedRight.position,{x:1.6-1.5,y:2.8,z:.45});
assert.deepEqual(pairedLeft.scale,pairedRight.scale);
assert.equal(pairedLeft.kneeCueDepthBias,0);
assert.equal(pairedRight.kneeCueDepthBias,-4,"right paired shield resolves equal-depth faces without world displacement");
assert.equal(find(moved,"left","cue").kneeCueDepthBias,0);
assert.equal(find(rightOnly,"right","cue").kneeCueDepthBias,0,"right singleton stays authored");
assert.ok(paired.filter(o=>!o.id.endsWith("-cue")).every(o=>o.kneeCueDepthBias===undefined),"endpoint/trail/progress geometry is untouched");
// Exercise production state application on actual PlayCanvas material clones, no GPU.
const source=new StandardMaterial();source.depthBias=.5;source.slopeDepthBias=.25;
const materials=[source.clone(),source.clone(),source.clone()];
const entity={};const context={assetMaterials:new Map([[entity,materials.map(material=>({sourceMaterial:source,meshInstance:{material}}))]])};
const apply=(object)=>AeroPlayCanvasRenderer.prototype.applyKneeCueDepthBias.call(context,entity,object);
apply(pairedRight);
for(const material of materials){assert.equal(material.depthBias,-3.5);assert.equal(material.slopeDepthBias,-.75);assert.equal(material.depthTest,true);assert.equal(material.depthWrite,true);}
assert.equal(source.depthBias,.5);assert.equal(source.slopeDepthBias,.25,"source GLB materials remain immutable");
const ordinaryGuard=model({kneeHandSequences:[],targets:[{...ordinary,id:"guard",kind:"guard",family:"guard",hand:"both",cell:null,cells:[4,7],lane:null}]}).objects.find(o=>o.targetId==="guard"&&o.kind==="icon");
for(const reuse of [find(rightOnly,"right","cue"),pairedLeft,ordinaryGuard]){
  apply(pairedRight);apply(reuse);
  for(const material of materials){assert.equal(material.depthBias,.5);assert.equal(material.slopeDepthBias,.25,"pooled singleton/ordinary art must not inherit paired cue bias");}
}
for(const material of [...materials,source])material.destroy();
console.log("Paired knee cue raster bias, unchanged pickup geometry, singleton/ordinary pooled reset and immutable native source materials passed.");
console.log("Upper-body knee scene model: direct helper positions, trail geometry, measured progress, endpoint, single-hand, Seated parity, synchronous loss and duplicate/legacy removal passed.");
