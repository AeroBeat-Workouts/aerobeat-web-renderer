// @ts-check
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {buildGameplaySceneModel,defaultRendererTuning,timestampToWorldZ} from "../src/gameplay-scene-model.js";
import {defaultTestPresentationConfig,parseTestPresentationConfig} from "../src/test-presentation-config.js";
import {AeroPlayCanvasRenderer} from "../src/renderer-facade.js";
import {Entity,Vec3,StandardMaterial,BLEND_NONE} from "playcanvas";

const trails={left:[{x:1,y:2.8},{x:1.2,y:1.8},{x:1.5,y:.4}],right:[{x:2,y:2.8},{x:1.8,y:1.8},{x:1.5,y:.4}]};
const hand=(cuePosition,actualPosition=null,actualProgress=null)=>({cuePosition,actualPosition,actualProgress});
const view={cuePhase:"hold",sequencePhase:"wait",active:true,expectedProgress:0,hands:{left:hand(trails.left[0]),right:hand(trails.right[0])}};
const sequence={eventId:"drop",beatCenterMs:1000,trails,view};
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
const movingFrame={nowMs:123456,kneeHandSequences:[{...sequence,beatCenterMs:123456,trails:{left:trails.left},view:movingView}]};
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

// Actual runtime SceneModel, not a second board/clock. Geometry is caller-owned:
// canonical cells here exercise the approved renderer requirement, not native judge acceptance.
const canonicalTrails={left:[{x:1,y:2},{x:1,y:0}],right:[{x:2,y:2},{x:2,y:0}]};
const timedSequence={...sequence,eventId:"travel",beatCenterMs:10000,normalSpawnMs:1000,skyPreludeStartMs:0,trails:canonicalTrails};
const arrow={id:"ordinary-arrow",kind:"flow",family:"flow",hand:"left",cell:1,cells:[],lane:null,beatCenterMs:10000,normalSpawnMs:1000,skyPreludeStartMs:0,bounceStartMs:1000,direction:"up",requiresDirection:true};
for(const presentation of ["flow","boxing_collider"]){
  for(const [nowMs,cuePhase,active,progress] of [[1000,"inactive",false,0],[5500,"hold",true,0],[10000,"recovery",true,1]]){
    const hands=Object.fromEntries(["left","right"].map(side=>[side,hand(canonicalTrails[side][progress===1?1:0])]));
    const row={...timedSequence,view:{...view,cuePhase,active,expectedProgress:progress,hands}};
    const frame={...base,presentation,nowMs,targets:[arrow],kneeHandSequences:[row]};
    const scene=buildGameplaySceneModel(frame),parts=scene.objects.filter(o=>o.targetId==="travel");
    const ordinaryIcon=scene.objects.find(o=>o.targetId===arrow.id&&o.kind==="icon");
    assert.equal(parts.length,6,`${presentation} far/mid/arrival has both rings, stars and C1 streams`);
    assert.ok(ordinaryIcon);
    for(const side of ["left","right"]){
      const findPart=part=>parts.find(o=>o.id===`knee-hand-travel-${side}-${part}`);
      const ring=findPart("cue"),star=findPart("endpoint"),trail=findPart("trail"),x=side==="left"?-.5:.5;
      for(const object of [ring,star,trail]){
        assert.equal(object.position.z,ordinaryIcon.position.z,"same ordinary note approach, not a phase timer");
        assert.equal(object.position.z,timestampToWorldZ(10000,nowMs));
        assert.equal(object.sortDepth,object.position.z);
      }
      assert.equal(ring.position.x,x);assert.equal(star.position.x,x,"same authoritative hand lane");
      assert.equal(ring.position.y,progress===1?0:2,"helper owns PREP/descent contact XY");
      assert.equal(star.position.y,0);assert.equal(star.kneeTiltXRad,-Math.PI/4);
      assert.equal(ring.kneeTiltXRad,0);assert.equal(ring.assetId,"knee-strike/grabber-v1");
      assert.equal(star.assetId,"knee-strike/target-v1");assert.equal(trail.assetId,"knee-strike/trail-v1");
      assert.deepEqual(trail.kneeTrailPoints,[{x,y:2,z:0},{x,y:0,z:0}],"C1 local XY is not stretched or retimed");
      for(const point of trail.kneeTrailPoints)assert.equal(trail.position.z+point.z,ring.position.z);
    }
  }
  for(const skyMode of ["off","prelude"]){
    const config=parseTestPresentationConfig(JSON.stringify({...defaultTestPresentationConfig,skyMode})),row={...timedSequence,view:{...view,active:false,cuePhase:"inactive"}};
    const count=nowMs=>buildGameplaySceneModel({...base,presentation,nowMs,targets:[arrow],kneeHandSequences:[row]},undefined,undefined,config).objects;
    const spawn=skyMode==="prelude"?0:1000;
    assert.equal(count(spawn-1).filter(o=>o.targetId==="travel").length,0);
    assert.equal(count(spawn).filter(o=>o.targetId==="travel").length,6,"same actual ordinary spawn boundary");
    assert.equal(count(spawn).filter(o=>o.targetId===arrow.id&&o.kind==="icon").length,1);
  }
  // Default spawn distance and tuning speed are shared too, not hard-coded knee constants.
  const speed={...defaultRendererTuning,worldUnitsPerMs:.003};
  const row={...sequence,beatCenterMs:20000};
  const normalSpawn=Math.max(0,20000-defaultTestPresentationConfig.normalSpawnDistanceWorldUnits/speed.worldUnitsPerMs);
  const spawn=Math.max(0,normalSpawn-defaultTestPresentationConfig.skyPreludeDurationMs);
  const at=nowMs=>buildGameplaySceneModel({...base,presentation,nowMs,kneeHandSequences:[row]},undefined,speed);
  assert.equal(at(spawn-1).objects.filter(o=>o.targetId==="drop").length,0);
  assert.equal(find(at(spawn).objects,"left","cue").position.z,timestampToWorldZ(20000,spawn,.003));
}
for(const sequencePhase of ["failed","cancelled","complete"])assert.equal(objects({kneeHandSequences:[{...sequence,view:{...view,active:false,cuePhase:"inactive",sequencePhase}}]}).length,0,"far preview never resurrects terminal native gestures");
for(const invalid of [undefined,NaN,Infinity,-1])assert.throws(()=>objects({kneeHandSequences:[{...sequence,beatCenterMs:invalid}]}),/contact time/i);
for(const timing of [{normalSpawnMs:1001},{normalSpawnMs:-1},{normalSpawnMs:NaN},{skyPreludeStartMs:0},{normalSpawnMs:500,skyPreludeStartMs:501}])assert.throws(()=>objects({kneeHandSequences:[{...sequence,...timing}]}),/spawn|prelude/i);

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
// Apply the real facade transform to the actual pinned GLB node hierarchy.
// A Z spin alone would leave the face normal (0,0,1) and fail this check.
for(const [asset,part,tilt] of [["grabber","cue",0],["target","endpoint",-Math.PI/4]]){
  const bytes=await readFile(`assets/knee-strike/dcad70e4/${asset}.glb`);
  const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString("utf8"));
  const nodes=json.nodes.map(node=>{const entity=new Entity(node.name);if(node.translation)entity.setLocalPosition(...node.translation);if(node.rotation)entity.setLocalRotation(...node.rotation);return entity;});
  for(const [i,node] of json.nodes.entries())for(const child of node.children??[])nodes[i].addChild(nodes[child]);
  const native=new Entity(`native-${asset}`);native.addChild(nodes[0]);
  native._notifyHierarchyStateChanged(native,true);
  for(const side of ["left","right","left"]){
    const object=find(held,side,part),group=native.findByName(side);
    native.setLocalPosition(object.position.x,object.position.y,object.position.z);
    AeroPlayCanvasRenderer.prototype.applyKneeHandAsset.call(context,native,object);
    assert.equal(group.enabled,true);assert.equal(native.findByName(side==="left"?"right":"left").enabled,false);
    assert.deepEqual([...group.getLocalPosition().toArray()],[0,0,0]);
    assert.ok(Math.abs(group.getLocalEulerAngles().x-tilt*180/Math.PI)<1e-5);
    const face=native.findByName(`${side}/${asset==="target"?"starburst":"ring"}`);
    const normal=face.getWorldTransform().transformVector(new Vec3(0,0,1));
    assert.ok(Math.abs(normal.x)<1e-6);
    assert.ok(Math.abs(normal.y+Math.sin(tilt))<1e-6);
    assert.ok(Math.abs(normal.z-Math.cos(tilt))<1e-6,"star face tips UP and toward athlete +Z for downward hands");
    if(asset==="target"){
      assert.equal(json.nodes.find(n=>n.name===`${side}/starburst`).extras.points,12);
      assert.ok(Math.abs(face.getLocalRotation().z-Math.sin(Math.PI/8))<1e-7,"authored in-plane45° remains separate");
    }
  }
  native.destroy();
}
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
console.log("Knee lane source checks passed: real SceneModel far/mid/arrival in Flow+Boxing, shared note spawn/Z clock, native XY/progress, actual GLB45-degree athlete-facing tilt/C1 remap, singleton/Seated/loss and pooled handed reset. Source-only; no installed visual acceptance.");
