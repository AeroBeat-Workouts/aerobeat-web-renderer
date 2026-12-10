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
// Effective jump cannot precede normal spawn; missing bounce timing uses normal spawn.
assert.equal(geometry(model({...note,normalSpawnMs:S,bounceStartMs:12000},S+400))[0].alpha,.5);
assert.equal(geometry(model({...note,normalSpawnMs:S,bounceStartMs:undefined},S+400))[0].alpha,.5);
const wall={...note,id:"wall",kind:"obstacle",family:"obstacle",hand:"neutral",cell:null,cells:[0],intervalStartMs:H,intervalEndMs:24000,ghostStartMs:S,gameplayGeometry:{schema:"aerobeat/obstacle_gameplay_geometry",version:1,coordinateSpace:"aerobeat_top_left_grid",x:0,y:0,width:1,height:1}};
for(const presentation of ["flow","boxing_lanes","boxing_collider"]){
  for(const family of ["obstacle","squat","weave"]){
    const target=Object.freeze({...wall,family,lane:family==="weave"?"left":null});
    const original=structuredClone(target);
    assert.equal(geometry(model(target,S+400,true,presentation))[0].alpha,.5);
    for(const time of [S+800,H,20000,24000])assert.equal(geometry(model(target,time,true,presentation)).length,0,"long wall fades against leading face, never midpoint or tail");
    assert.equal(geometry(model(target,S,true,presentation))[0].alpha,1);
    assert.deepEqual(target,original,"rendering preserves collision interval and geometry records");
  }
}
assert.equal(geometry(model({...wall,ghostStartMs:undefined,normalSpawnMs:S},S+400))[0].alpha,.5,"wall missing timing falls back to normal spawn");
const bomb={...note,kind:"bomb",family:"bomb",hand:"neutral"};
assert.deepEqual(model(bomb,H),model(bomb,H,false),"bombs stay visible");
const fadingHit={...note,judgement:"hit",feedbackProgress:.1};
assert.equal(geometry(model(fadingHit,S+400))[0].alpha,.5*geometry(model(fadingHit,S+400,false))[0].alpha,"Ghost multiplies existing hit-removal alpha");
const hit={...note,judgement:"hit",feedbackProgress:0};
assert.deepEqual(model(hit,H).feedback,model(hit,H,false).feedback,"real hit feedback survives invisibility");
for(const invalid of [null,0,1,"true",{}])assert.throws(()=>buildGameplaySceneModel({presentation:"flow",nowMs:S,targets:[note],ghostNotes:invalid}),/ghost notes/);
for(const invalid of [NaN,Infinity,-1,H+1])assert.throws(()=>model({...wall,ghostStartMs:invalid},S),/ghost start/);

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
console.log("Ghost Notes: onset/mid/end, all ordinary note modes, walls, rewind, OFF parity, feedback, strict validation and native material restore passed (source-only).");
