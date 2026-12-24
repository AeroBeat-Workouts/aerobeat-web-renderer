// @ts-check
import assert from "node:assert/strict";
import * as pc from "playcanvas";
import {buildGameplaySceneModel,ghostNotesAlpha} from "../src/gameplay-scene-model.js";
import {createAeroPlayCanvasRenderer} from "../src/index.js";

const S=14000,H=16000;
assert.equal(ghostNotesAlpha(S-1,S,H),1);
assert.equal(ghostNotesAlpha(S,S,H),1);
assert.equal(ghostNotesAlpha(S+400,S,H),.5);
assert.equal(ghostNotesAlpha(S+800,S,H),0);
assert.equal(ghostNotesAlpha(H+500,S,H),0);
assert.equal(ghostNotesAlpha(H-1,H,H),1);
assert.equal(ghostNotesAlpha(H,H,H),0);
assert.throws(()=>ghostNotesAlpha(NaN,S,H),/finite/);
const note={id:"note",kind:"flow",family:"flow",hand:"left",cell:1,cells:[],lane:null,beatCenterMs:H,normalSpawnMs:13000,bounceStartMs:S,skyPreludeStartMs:12000,judgement:"pending"};
const model=(target,nowMs,ghostNotes=true,presentation="flow")=>buildGameplaySceneModel({presentation,nowMs,targets:[target],ghostNotes,timingWindowBeforeMs:180,timingWindowAfterMs:180});
const geometry=m=>m.objects.filter(o=>o.kind==="icon"||o.kind==="obstacle");
for(const presentation of ["flow","boxing_spatial_grid","boxing_lanes","boxing_collider"]){
  for(const kind of ["flow","punch","guard"]){
    const target={...note,kind,family:kind==="punch"?"straight":kind,hand:kind==="guard"?"both":"left",lane:presentation==="boxing_lanes"?"left":null};
    for(const [time,alpha] of [[S-1,1],[S,1],[S+400,.5]]){
      const off=model(target,time,false,presentation),on=model(target,time,true,presentation);
      assert.ok(geometry(on).length,`${presentation}/${kind} exists before fade completion`);
      assert.ok(geometry(on).every(o=>o.alpha===alpha));
      assert.deepEqual(geometry(on).map(o=>({...o,alpha:1})),geometry(off));
      assert.deepEqual(on.objects.filter(o=>!geometry(on).includes(o)),off.objects.filter(o=>!geometry(off).includes(o)),"track and timing unchanged");
    }
    assert.equal(geometry(model(target,S+800,true,presentation)).length,0,"complete fade omits geometry/shadows");
    assert.ok(geometry(model(target,S,true,presentation)).every(o=>o.alpha===1),"rewind restores full alpha without retained state");
    assert.deepEqual(model(target,S+400,false,presentation),buildGameplaySceneModel({presentation,nowMs:S+400,targets:[target],timingWindowBeforeMs:180,timingWindowAfterMs:180}),"default OFF parity");
  }
}
// 5ovqk: the ">>" lane-change final note is the turn warning. Ghost never fades it, its icon or its orbs.
// bxmym: a One-handed Flow final made Any is marked {any:true} and keeps its circle, like the jab.
// Without the mark (two hands) a Flow final, with or without direction, keeps the ">>" look.
for(const presentation of ["flow","boxing_collider"])for(const [kind,family,any] of [["flow","flow",false],["punch","straight",false],["flow","flow",true]]){
  const final={...note,kind,family,laneChangeFinal:any?{turn:"right",any:true}:{turn:"right"}};
  for(const time of [S,S+400,S+800,H-1]){
    const on=geometry(model(final,time,true,presentation)),off=geometry(model(final,time,false,presentation));
    // ppbpj: a straight (jab) final keeps its own note glyph; only the orbs lead the turn.
    const circle=family==="straight"||any;
    const icon=circle?"any-note/outlined-circle-v1":"lane-change-arrow/double-chevron-v1";
    assert.ok(on.some(o=>o.assetId===icon)&&(!circle||!on.some(o=>o.assetId==="lane-change-arrow/double-chevron-v1")),`${presentation}/${kind}${any?" any":""} lane-change icon survives Ghost`);
    assert.equal(on.filter(o=>o.id.includes(":lane-orb:")).length,3,"lane-change orbs survive Ghost");
    assert.ok(on.every(o=>o.alpha===1),"lane-change final stays full alpha with Ghost ON");
    assert.deepEqual(on,off,"Ghost leaves the lane-change final unchanged");
  }
}
// Effective jump cannot precede normal spawn; missing bounce timing uses normal spawn.
assert.equal(geometry(model({...note,normalSpawnMs:S,bounceStartMs:12000},S+400))[0].alpha,.5);
assert.equal(geometry(model({...note,normalSpawnMs:S,bounceStartMs:undefined},S+400))[0].alpha,.5);
const wall={...note,id:"wall",kind:"obstacle",family:"obstacle",hand:"neutral",cell:null,cells:[0],intervalStartMs:H,intervalEndMs:24000,gameplayGeometry:{schema:"aerobeat/obstacle_gameplay_geometry",version:1,coordinateSpace:"aerobeat_top_left_grid",x:0,y:0,width:1,height:1}};
for(const presentation of ["flow","boxing_lanes","boxing_collider"]){
  for(const family of ["obstacle","squat","weave"]){
    const target=Object.freeze({...wall,family,lane:family==="weave"?"left":null});
    const original=structuredClone(target);
    for(const time of [S,S+400,S+800,H,20000,24000]){
      assert.deepEqual(model(target,time,true,presentation),model(target,time,false,presentation),"walls stay exactly unchanged with Ghost ON");
      assert.equal(geometry(model(target,time,true,presentation))[0].alpha,1);
    }
    assert.deepEqual(target,original,"rendering preserves collision interval and geometry records");
  }
}
const trails={left:[{x:1,y:2.8},{x:1.5,y:.4}],right:[{x:2,y:2.8},{x:1.5,y:.4}]};
const hands=Object.fromEntries(Object.entries(trails).map(([side,points])=>[side,{cuePosition:points[0],actualPosition:points[0],actualProgress:.1}]));
const sequence={eventId:"knee",beatCenterMs:H,normalSpawnMs:13000,ghostStartMs:12000,endpointSide:"left",phases:{prepareStartMs:12000,holdStartMs:14000,descentStartMs:S+1000,contactMs:H,recoveryEndMs:H+800},trails,view:{cuePhase:"hold",sequencePhase:"wait",active:true,expectedProgress:0,contactTimeMs:null,hands}};
const kneeModel=(nowMs,ghostNotes=true,row=sequence,presentation="boxing_collider")=>buildGameplaySceneModel({presentation,nowMs,ghostNotes,targets:[],kneeEnabled:true,kneeHandSequences:[row]});
const kneeObjects=m=>m.objects.filter(o=>o.targetId==="knee");
for(const presentation of ["flow","boxing_collider"]){
  // Rings fade on their own approach, before the knee fades on its own.
  for(const [time,ring,knee] of [[11999,1,null],[12000,1,1],[12400,.5,1],[12800,0,1],[13600,0,.5]]){
    const on=kneeObjects(kneeModel(time,true,sequence,presentation)),off=kneeObjects(kneeModel(time,false,sequence,presentation));
    const stars=on.filter(o=>o.assetId==="knee-strike/target-v1"),rest=on.filter(o=>o.assetId!=="knee-strike/target-v1");
    assert.equal(rest.length,ring===0?0:3);assert.ok(rest.every(o=>o.alpha===ring));
    assert.equal(stars.length,knee===null?0:1);assert.ok(stars.every(o=>o.alpha===knee));
    assert.deepEqual(on.map(o=>({...o,alpha:1})),off.filter(o=>on.some(n=>n.id===o.id)),"only alpha changes, not supplied judge-space geometry");
  }
  for(const time of [14200,H,H+500])assert.equal(kneeObjects(kneeModel(time,true,sequence,presentation)).length,0,"all knee parts end hidden without shadows");
  assert.ok(kneeObjects(kneeModel(12000,true,sequence,presentation)).every(o=>o.alpha===1),"knee rewind restores alpha");
}
assert.ok(kneeObjects(kneeModel(S+400,true,{...sequence,normalSpawnMs:S,ghostStartMs:12000})).every(o=>o.alpha===.5),"knee fade clips preparation start to normal spawn");
const {ghostStartMs:omitted,...withoutGhostStart}=sequence;
assert.ok(kneeObjects(kneeModel(13600,true,withoutGhostStart)).every(o=>o.alpha===.5),"missing knee timing uses normal spawn");
assert.deepEqual(kneeModel(S+400,false),buildGameplaySceneModel({presentation:"boxing_collider",nowMs:S+400,targets:[],kneeEnabled:true,kneeHandSequences:[sequence]}),"knee default OFF parity");
for(const invalid of [undefined,null,"14000",NaN,Infinity,-1,H+1])assert.throws(()=>kneeModel(S,true,{...sequence,ghostStartMs:invalid}),/ghost start/);
for(const invalid of [{...sequence,extra:true},Object.defineProperty({...sequence},"ghostStartMs",{enumerable:true,get(){throw new Error("getter must not execute");}})])assert.throws(()=>kneeModel(S,true,invalid),/sequence event/);
const bomb={...note,kind:"bomb",family:"bomb",hand:"neutral"};
for(const time of [S,S+400,S+800,H])assert.deepEqual(model(bomb,time),model(bomb,time,false),"bombs stay exactly unchanged");
const fadingHit={...note,judgement:"hit",feedbackProgress:.1};
assert.equal(geometry(model(fadingHit,S+400))[0].alpha,.5*geometry(model(fadingHit,S+400,false))[0].alpha,"Ghost multiplies existing hit-removal alpha");
const hit={...note,judgement:"hit",feedbackProgress:0};
assert.deepEqual(model(hit,H).feedback,model(hit,H,false).feedback,"real hit feedback survives invisibility");
for(const invalid of [null,0,1,"true",{}])assert.throws(()=>buildGameplaySceneModel({presentation:"flow",nowMs:S,targets:[note],ghostNotes:invalid}),/ghost notes/);

// Execute the existing native material path with real PlayCanvas materials, no browser/device.
const renderer=createAeroPlayCanvasRenderer();
const source=new pc.StandardMaterial();source.name="white structure";source.opacity=.8;source.blendType=pc.BLEND_NONE;source.depthWrite=true;
const mesh={material:source};
const entity={findComponents:()=>[{meshInstances:[mesh]}]};
renderer.cloneAssetMaterials(entity);
assert.notEqual(mesh.material,source,"instance clones isolate other objects");
renderer.applyAssetAppearance(entity,"any-note/outlined-circle-v1","#ffffff",.5,false);
assert.equal(mesh.material.opacity,.4);assert.equal(mesh.material.blendType,pc.BLEND_NORMAL);assert.equal(mesh.material.depthWrite,false);
renderer.applyAssetAppearance(entity,"any-note/outlined-circle-v1","#ffffff",1,false);
assert.equal(mesh.material.opacity,.8);assert.equal(mesh.material.blendType,pc.BLEND_NONE);assert.equal(mesh.material.depthWrite,true);
assert.equal(source.opacity,.8,"shared source material unchanged");
mesh.material.destroy();source.destroy();
// Actual scene staging must forward the knee object's alpha, remap its handed
// native groups, disable vanished pooled actors, and restore them on rewind.
const staged=createAeroPlayCanvasRenderer(),sources=[];
const nativeScene=new pc.Entity("native-fixture-scene");nativeScene._notifyHierarchyStateChanged(nativeScene,true);
const loaderDescription=staged.gameplayAssetLoader.describe();
staged.gameplayAssetLoader.describe=()=>({...loaderDescription,state:"ready",generation:1});
staged.assetPoolGeneration=1;
staged.acquireAssetEntity=(assetId,index)=>{
  let entries=staged.assetPools.get(assetId);if(!entries){entries=[];staged.assetPools.set(assetId,entries);}
  while(entries.length<=index){
    const root=new pc.Entity("knee-fixture");
    for(const side of ["left","right"]){
      const group=new pc.Entity(side);root.addChild(group);
      if(assetId==="knee-strike/trail-v1")for(let i=0;i<21;i++){const bead=new pc.Entity(`${side}/bead-${String(i).padStart(2,"0")}`);bead.setLocalPosition(0,-i/20,0);group.addChild(bead);}
    }
    nativeScene.addChild(root);
    const authored=new pc.StandardMaterial();authored.opacity=.8;authored.blendType=pc.BLEND_NONE;authored.depthWrite=true;sources.push(authored);
    const component={meshInstances:[{material:authored}],layers:[]};root.findComponents=()=>[component];
    staged.cloneAssetMaterials(root);entries.push(root);
  }
  return entries[index];
};
const stage=(time,ghostNotes=true)=>{const m=kneeModel(time,ghostNotes);staged.updateSceneObjects(kneeObjects(m),m.guidance);};
stage(12400);
for(const [assetId,entries] of staged.assetPools)for(const root of entries){assert.equal(staged.assetMaterials.get(root)[0].material.opacity,assetId==="knee-strike/target-v1"?.8:.4);assert.equal(root.enabled,true);}
stage(14200);
for(const entries of staged.assetPools.values())for(const root of entries)assert.equal(root.enabled,false,"zero-alpha knee pool roots cannot cast shadows");
stage(11999);
for(const [assetId,entries] of staged.assetPools)for(const root of entries){
  assert.equal(root.enabled,assetId!=="knee-strike/target-v1","rewind restores rings/trails but keeps the target absent before its own fly-in");
  if(root.enabled)assert.equal(staged.assetMaterials.get(root)[0].material.opacity,.8);
}
stage(14500,false);
for(const entries of staged.assetPools.values())for(const root of entries){const material=staged.assetMaterials.get(root)[0].material;assert.equal(root.enabled,true);assert.equal(material.opacity,.8);assert.equal(material.blendType,pc.BLEND_NONE);assert.equal(material.depthWrite,true);material.destroy();root.destroy();}
for(const material of sources)material.destroy();
console.log("Ghost Notes: ordinary notes + complete knee cues, wall/bomb ON-OFF parity, rewind, strict timing and native knee staging/material restoration passed (source-only).");
