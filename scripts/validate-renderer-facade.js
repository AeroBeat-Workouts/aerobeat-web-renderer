// @ts-check

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as pc from "playcanvas";
import { defaultGameplayCameraPose } from "../src/gameplay-camera-pose.js";
import {
  aeroPlayCanvasRendererServiceId,buildGameplaySceneModel,compactRendererVisualProfile,createAeroPlayCanvasRenderer,CURSOR_LOST_DIM_ALPHA,defaultRendererTuning,equipmentPoseContractsCommit,gameplayIconIds,
  gameplayWorldGrid,normalizeBrandingIconManifest,normalizeIconAtlasData,rasterizeBrandingIconAtlas,timestampToWorldZ,worldPositionForCell,colorTokenToRgba
} from "../src/index.js";
import { createSingleDrawNote, singleDrawNoteAssets, syncSingleDrawNote } from "../src/note-single-draw.js";

assert.equal(aeroPlayCanvasRendererServiceId,"aero.renderer.playcanvas");
assert.equal(equipmentPoseContractsCommit,"9544415ee5e42deaa4de99967c961d158d6720d7","renderer cylinder and pose semantics must remain pinned to the shared contracts owner commit");
const debugRenderer=createAeroPlayCanvasRenderer();assert.equal(Object.getOwnPropertySymbols(debugRenderer).length,0,"m5ix.22: the per-song effective-palette seam is removed");assert.equal(debugRenderer[Symbol.for("aerobeat.web-renderer.internal-effective-palette")],undefined);debugRenderer.resetDebugCamera();const debugRotation=new pc.Quat().setFromEulerAngles(debugRenderer.debugPitch*180/Math.PI,debugRenderer.debugYaw*180/Math.PI,0),debugForward=debugRotation.transformVector(new pc.Vec3(0,0,-1));assert.ok(debugForward.z<-.99,"reset debug camera must face negative-Z gameplay");assert.ok(Math.abs(debugForward.y)<1e-12,"reset debug camera must use Derrick-reviewed level pitch");assert.equal(debugRenderer.debugYaw,0);
for(const [supportedFrameRates,expected] of [[[72,90,120],[90]],[[90],[90]],[[72,80],[72]],[[80,120],[]],[null,[]]]){
  const renderer=createAeroPlayCanvasRenderer(),requests=[];
  renderer.xr={hosted:true};
  renderer.app={xr:{supportedFrameRates,updateTargetFrameRate:rate=>requests.push(rate)}};
  renderer.applyXrPerformance(true);
  assert.deepEqual(requests,expected,`XR target for ${supportedFrameRates}`);
  renderer.applyXrPerformance(false);
  assert.deepEqual(requests,expected,"XR exit must not request a frame rate");
}
// cg4q6: the approved guard GLB (charcoal, white, green fill) merges to one opaque draw and falls back to its parts.
{
  const device=new pc.NullGraphicsDevice({width:8,height:8});
  const bytes=readFileSync(new URL("../assets/gameplay/0.0.13/guard/outlined-shield-v1.glb",import.meta.url));
  const jsonLength=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.subarray(20,20+jsonLength).toString()),bin=bytes.subarray(28+jsonLength);
  const read=(index,Type,size)=>{const accessor=gltf.accessors[index],view=gltf.bufferViews[accessor.bufferView],start=(view.byteOffset??0)+(accessor.byteOffset??0);return new Type(Uint8Array.from(bin.subarray(start,start+accessor.count*size*Type.BYTES_PER_ELEMENT)).buffer);};
  const primitives=gltf.meshes[0].primitives,whole=new pc.Mesh(device);
  assert.ok(primitives.every((primitive)=>Object.keys(primitive.attributes).sort().join()==="NORMAL,POSITION"&&primitive.attributes.POSITION===primitives[0].attributes.POSITION),"guard parts share one position/normal buffer");
  whole.setPositions(read(primitives[0].attributes.POSITION,Float32Array,3));whole.setNormals(read(primitives[0].attributes.NORMAL,Float32Array,3));whole.update();
  const node=new pc.GraphNode(),records=primitives.map((primitive)=>{
    const mesh=new pc.Mesh(device),indices=read(primitive.indices,Uint16Array,1),indexBuffer=new pc.IndexBuffer(device,pc.INDEXFORMAT_UINT16,indices.length,pc.BUFFER_STATIC,indices.slice().buffer);
    mesh.vertexBuffer=whole.vertexBuffer;mesh.indexBuffer[0]=indexBuffer;mesh.primitive[0]={type:pc.PRIMITIVE_TRIANGLES,base:0,count:indices.length,indexed:true};
    const material=new pc.StandardMaterial(),name=gltf.materials[primitive.material].name;material.update();
    return{name,material,sourceMaterial:material,meshInstance:new pc.MeshInstance(mesh,material,node)};
  });
  assert.deepEqual(records.map((record)=>record.name),["mat/charcoal","mat/white","mat/green"]);
  const component={meshInstances:records.map((record)=>record.meshInstance)},entity=/** @type {any} */({findComponents:()=>[component]});
  assert.ok(singleDrawNoteAssets.has("guard/outlined-shield-v1"));
  const note=createSingleDrawNote(device,entity,records,new Map(),(material)=>material);
  assert.ok(note,"guard qualifies for the single draw");
  assert.equal(note.meshInstance.mesh.primitive[0].count,primitives.reduce((sum,primitive)=>sum+gltf.accessors[primitive.indices].count,0));
  const shown=()=>[note.meshInstance.visible,...records.map((record)=>record.meshInstance.visible)];
  assert.deepEqual(shown(),[true,false,false,false],"opaque guard draws once");
  for(const record of records){record.material.blendType=pc.BLEND_NORMAL;record.material.depthWrite=false;record.material.opacity=.4;}
  syncSingleDrawNote(note,records);
  assert.deepEqual(shown(),[false,true,true,true],"a fading or removed guard draws its authored parts");
}
const motionFrame=Object.freeze({presentation:"flow",nowMs:0,targets:[]});
const approximate=(actual,expected,message,tolerance=1e-9)=>assert.ok(Math.abs(actual-expected)<=tolerance,`${message}: ${actual} != ${expected}`);
const makeMotionRenderer=(yaw=0)=>{let now=0;const renderer=createAeroPlayCanvasRenderer({now:()=>now});renderer.debugEnabled=true;renderer.debugYaw=yaw;return{renderer,advance(milliseconds){now+=milliseconds;renderer.renderGameplayFrame(motionFrame);}};};
{
  const {renderer,advance}=makeMotionRenderer();renderer.setDebugCameraMovementIntent("forward",true);const start={...renderer.debugPosition};advance(10000);assert.deepEqual(renderer.debugPosition,start,"first debug frame must establish time without movement");advance(50);approximate(renderer.debugPosition.z,start.z-0.175,"held forward must integrate gradually toward world -Z");advance(50);approximate(renderer.debugPosition.z,start.z-0.35,"held forward must continue once per frame toward world -Z");assert.equal(renderer.describe().debugActiveIntentCount,1);renderer.setDebugCameraMovementIntent("forward",false);assert.equal(renderer.describe().debugActiveIntentCount,0);
}
{
  const {renderer,advance}=makeMotionRenderer();const canvas={style:{cursor:"crosshair"}};renderer.debugPosition={x:2,y:3,z:4};renderer.debugYaw=.25;renderer.debugPitch=-.2;renderer.debugProjection={verticalFovDegrees:72,nearClip:.2,farClip:140};renderer.debugCaptureMode="fallback";renderer.debugCaptureCursor={canvas,inline:"crosshair",computed:"crosshair"};renderer.debugKeyboardIntents.add("left");renderer.debugDomIntents.add("forward");renderer.debugShiftActive=true;renderer.debugTouchToggle={startedAt:0,points:new Map(),moved:false,maxTouches:2};const pose={position:{...renderer.debugPosition},yaw:renderer.debugYaw,pitch:renderer.debugPitch,projection:{...renderer.debugProjection}};renderer.setDebugCameraAuthoringInputEnabled(false);assert.deepEqual({capture:renderer.debugCaptureMode,cursor:canvas.style.cursor,keyboard:[...renderer.debugKeyboardIntents],dom:[...renderer.debugDomIntents],shift:renderer.debugShiftActive,touch:renderer.debugTouchToggle},{capture:"none",cursor:"crosshair",keyboard:[],dom:[],shift:false,touch:null},"disabling authoring input must release capture and clear movement state");assert.deepEqual({position:renderer.debugPosition,yaw:renderer.debugYaw,pitch:renderer.debugPitch,projection:renderer.debugProjection},pose,"disabling authoring input must retain debug camera pose and projection");renderer.setDebugCameraMovementIntent("forward",true);renderer.applyDebugLookDelta(10,10,.01);renderer.onDebugTouchStart({touches:[{identifier:1,clientX:0,clientY:0},{identifier:2,clientX:1,clientY:1}],timeStamp:0,preventDefault(){throw new Error("disabled touch input must be ignored");}});advance(100);assert.deepEqual({position:renderer.debugPosition,yaw:renderer.debugYaw,pitch:renderer.debugPitch,touch:renderer.debugTouchToggle},{position:pose.position,yaw:pose.yaw,pitch:pose.pitch,touch:null},"first disabled-input frame must ignore look and touch and establish timing");advance(50);approximate(renderer.debugPosition.z,pose.position.z-0.175*Math.cos(pose.yaw),"explicit on-screen camera movement must work while canvas glove input is disabled");renderer.setDebugCameraMovementIntent("forward",false);renderer.setDebugCameraAuthoringInputEnabled(true);renderer.setDebugCameraMovementIntent("forward",true);renderer.applyDebugLookDelta(10,0,.01);advance(0);advance(100);assert.notDeepEqual(renderer.debugPosition,pose.position,"re-enabling authoring input must resume movement");assert.notEqual(renderer.debugYaw,pose.yaw,"re-enabling authoring input must resume look");assert.throws(()=>renderer.setDebugCameraAuthoringInputEnabled(0),/must be boolean/u);
}
{
  const run=(steps)=>{const {renderer,advance}=makeMotionRenderer();renderer.setDebugCameraMovementIntent("forward",true);advance(0);for(const step of steps)advance(step);return renderer.debugPosition.z;};approximate(run([10,10,10,10,10,10,10,10,10,10]),run([50,50]),"movement must be frame-rate independent");
}
{
  const {renderer,advance}=makeMotionRenderer();renderer.setDebugCameraMovementIntent("forward",true);advance(0);advance(1000);approximate(renderer.debugPosition.z,4.65,"movement delta must clamp to 100 ms");
}
{
  const {renderer,advance}=makeMotionRenderer();renderer.setDebugCameraMovementIntent("forward",true);renderer.setDebugCameraMovementIntent("right",true);advance(0);advance(100);approximate(renderer.debugPosition.x,0.05+0.35/Math.sqrt(2),"reset-camera right must move world positive X");approximate(renderer.debugPosition.z,5-0.35/Math.sqrt(2),"planar diagonal must normalize");
}
{
  const {renderer,advance}=makeMotionRenderer(Math.PI/2);renderer.setDebugCameraMovementIntent("forward",true);advance(0);advance(100);approximate(renderer.debugPosition.x,0.05-0.35,"rotated forward must use camera-relative planar basis");approximate(renderer.debugPosition.z,5,"rotated forward must not leak into orthogonal axis");
}
{
  const {renderer,advance}=makeMotionRenderer();for(const intent of["forward","back","left","right","up","down"])renderer.setDebugCameraMovementIntent(intent,true);advance(0);advance(100);assert.deepEqual(renderer.debugPosition,{x:0.05,y:1,z:5},"opposite intents must cancel exactly");
}
{
  const {renderer,advance}=makeMotionRenderer();renderer.setDebugCameraMovementIntent("forward",true);renderer.setDebugCameraMovementIntent("up",true);advance(0);advance(100);const distance=Math.hypot(renderer.debugPosition.y-1,renderer.debugPosition.z-5);approximate(distance,0.35,"vertical plus planar movement must remain bounded");
}
{
  const {renderer,advance}=makeMotionRenderer();renderer.setDebugCameraMovementIntent("forward",true);renderer.setDebugCameraSpeedMode("boost");advance(0);advance(100);approximate(renderer.debugPosition.z,3.8,"GUI boost must use units-per-second speed");assert.equal(renderer.describe().debugCameraSpeedMode,"boost");assert.equal(renderer.describe().debugCameraBoostActive,true);renderer.debugShiftActive=false;renderer.setDebugCameraSpeedMode("normal");renderer.debugShiftActive=true;renderer.resetDebugCamera();advance(0);advance(100);approximate(renderer.debugPosition.z,3.8,"held Shift must temporarily boost normal GUI speed");
}
{
  const {renderer,advance}=makeMotionRenderer();renderer.debugPosition.z=-71.9;renderer.setDebugCameraMovementIntent("forward",true);renderer.setDebugCameraSpeedMode("boost");advance(0);advance(100);assert.equal(renderer.debugPosition.z,-72,"forward movement must clamp at migrated world -Z bound");
}
{
  const {renderer,advance}=makeMotionRenderer();renderer.debugPosition.z=31.9;renderer.setDebugCameraMovementIntent("back",true);renderer.setDebugCameraSpeedMode("boost");advance(0);advance(100);assert.equal(renderer.debugPosition.z,32,"back movement must clamp at migrated world +Z bound");
}
assert.throws(()=>debugRenderer.setDebugCameraMovementIntent("north",true),/Unknown debug camera movement intent/);assert.throws(()=>debugRenderer.setDebugCameraMovementIntent("forward",1),/active state must be boolean/);assert.throws(()=>debugRenderer.setDebugCameraSpeedMode("turbo"),/Unknown debug camera speed mode/);
const facadeTransform={position:{x:1,y:2,z:3},rotationDegrees:{xPitch:4,yYaw:5,zRoll:6},scale:2};debugRenderer.setEnvironmentTransform(facadeTransform);assert.deepEqual(debugRenderer.environmentOwner.transform,facadeTransform,"private facade must retain a canonical environment transform before descriptor/attachment");const retainedFacadeTransform=debugRenderer.environmentOwner.transform;assert.throws(()=>debugRenderer.setEnvironmentTransform({...facadeTransform,scale:5}),/Environment/);assert.equal(debugRenderer.environmentOwner.transform,retainedFacadeTransform,"facade transform rejection must be atomic");
assert.equal(timestampToWorldZ(1500,1000),-3);assert.equal(timestampToWorldZ(500,1000),3);
assert.deepEqual(worldPositionForCell(0),{x:-1.5,y:2});assert.deepEqual(worldPositionForCell(3),{x:1.5,y:2});assert.deepEqual(worldPositionForCell(8),{x:-1.5,y:0});assert.deepEqual(worldPositionForCell(11),{x:1.5,y:0});assert.equal(worldPositionForCell(12),null);
assert.deepEqual(gameplayWorldGrid.columnX,[-1.5,-0.5,0.5,1.5]);assert.deepEqual(gameplayWorldGrid.rowY,[2,1,0]);assert.deepEqual(gameplayWorldGrid.columnX.slice(1).map((value,index)=>value-gameplayWorldGrid.columnX[index]),[1,1,1]);assert.deepEqual(gameplayWorldGrid.rowY.slice(1).map((value,index)=>gameplayWorldGrid.rowY[index]-value),[1,1],"canonical column and row pitches must be equal world units");
const target=(id,cell,beatCenterMs=1000)=>({id,kind:/** @type {const} */("flow"),hand:/** @type {const} */("left"),family:/** @type {const} */("flow"),cell,cells:[],lane:null,beatCenterMs,direction:/** @type {const} */("right"),judgement:/** @type {const} */("pending")});
const flow=buildGameplaySceneModel({presentation:"flow",nowMs:1000,timingWindowBeforeMs:120,timingWindowAfterMs:240,targets:[target("near",5,1100),target("far",5,1700),target("active",0,1000)]});
assert.equal(flow.camera,defaultGameplayCameraPose);assert.deepEqual(flow.camera.position,{x:0.05,y:1,z:5});assert.deepEqual(flow.camera.rotationEulerDegrees,{xPitch:0,yYaw:0,zRoll:0});assert.equal(flow.camera.projection.verticalFovDegrees,48);assert.ok(flow.camera.position.z>0&&flow.camera.rotationEulerDegrees.yYaw===0,"fixed athlete camera must use the canonical conventional negative-Z pose");
for(const presentation of["flow","boxing_spatial_grid","boxing_lanes"])assert.equal(buildGameplaySceneModel(/** @type {import("../src/gameplay-scene-model.js").AeroGameplayFrame} */({presentation,nowMs:0,targets:[],timingWindowBeforeMs:180,timingWindowAfterMs:180})).camera,defaultGameplayCameraPose,`${presentation} must share the one canonical camera default`);
for(const presentation of["flow","boxing_spatial_grid"]){const hidden=buildGameplaySceneModel({presentation,nowMs:0,targets:[],blockedCells:[0],safeCells:[11]}),shown=buildGameplaySceneModel({presentation,nowMs:0,targets:[],showGameplayGrid:true});assert.equal(hidden.objects.filter((entry)=>entry.id.startsWith("cell-")).length,0,`${presentation} grid defaults hidden`);assert.equal(shown.objects.filter((entry)=>entry.id.startsWith("cell-")).length,12,`${presentation} strict true shows neutral 4x3 cells`);assert.deepEqual(hidden.objects.filter((entry)=>entry.kind==="cell").map((entry)=>entry.id).sort(),["obstacle-0","safe-11"],`${presentation} safe/blocked truth remains visible`);assert.equal(hidden.objects.filter((entry)=>entry.kind==="track").length,1,`${presentation} continuous track remains visible`);}assert.equal(buildGameplaySceneModel({presentation:"boxing_lanes",nowMs:0,targets:[],showGameplayGrid:true,timingWindowBeforeMs:180,timingWindowAfterMs:180}).objects.some((entry)=>entry.id.startsWith("cell-")),false,"Lanes never gains a 4x3 floor");assert.throws(()=>buildGameplaySceneModel({presentation:"flow",nowMs:0,targets:[],showGameplayGrid:1}),/frame is invalid/u,"grid visibility accepts only a strict boolean");
assert.equal(flow.timingZone.startZ,1.44);assert.equal(flow.timingZone.endZ,-.72);assert.deepEqual(flow.timingZone.segments.map((entry)=>entry.name),["late","active","early"]);assert.equal(flow.timingZone.segments[0].endZ,flow.timingZone.startZ);assert.equal(flow.timingZone.segments[2].startZ,flow.timingZone.endZ);const timingTiles=flow.objects.filter((entry)=>entry.kind==="timing");assert.ok(timingTiles.length>12&&timingTiles.every((entry)=>gameplayWorldGrid.columnX.includes(entry.position.x)&&entry.scale.x===.94&&entry.scale.z<=.36&&entry.appearanceColor),"canonical-lane timing surface tiles must be model-derived and boundary-clipped");assert.deepEqual([...new Set(timingTiles.map((entry)=>entry.appearanceColor))],["#39c96b","#f4df62","#e5484d"],"surface order from future toward athlete must be green/yellow/red");
const flowTargets=flow.objects.filter((entry)=>entry.kind==="icon");assert.deepEqual(flowTargets.map((entry)=>entry.targetId),["far","near","active"],"opaque GLB targets must remain deterministic far-near");assert.deepEqual(flowTargets.map((entry)=>entry.position.z),[-4.2,-.6,0]);assert.ok(flowTargets.every((entry)=>!entry.transparent&&entry.iconId===null));assert.deepEqual(flowTargets.map((entry)=>entry.assetId),["directional-arrow/rounded-outline-v1","directional-arrow/rounded-outline-v1","directional-arrow/rounded-outline-v1"]);assert.ok(flowTargets.every((entry)=>entry.tintColor===undefined&&entry.tintMix===undefined&&entry.whiteCore===undefined),"0.0.62 Option A: no white success-core — unresolved notes keep their song color the whole approach");assert.deepEqual(flow.objects.filter((entry)=>entry.kind==="track"&&entry.assetId==="track/blue-glass-v1").map((entry)=>({id:entry.id,z:entry.position.z,scale:entry.scale})),[{id:"track-0",z:-32,scale:{x:1,y:1,z:1}}],"canonical 72-WU track uses one unscaled native GLB");assert.equal(flow.objects.filter((entry)=>entry.kind==="shadow").length,0,"Flow notes must not create fake ground shadows");
assert.equal(flowTargets.find((entry)=>entry.targetId==="active")?.state,"active");
const spent=buildGameplaySceneModel({presentation:"flow",nowMs:1201,timingWindowBeforeMs:120,timingWindowAfterMs:200,targets:[target("spent",5,1000)]});assert.equal(spent.objects.find((entry)=>entry.targetId==="spent")?.state,"spent");
const culled=buildGameplaySceneModel({presentation:"flow",nowMs:2801,timingWindowBeforeMs:120,timingWindowAfterMs:200,targets:[target("culled",5,1000)]});assert.deepEqual(culled.culledTargetIds,["culled"]);assert.equal(culled.objects.some((entry)=>entry.targetId==="culled"),false);
const obstacle={id:"wall",kind:/** @type {const} */("obstacle"),hand:/** @type {const} */("neutral"),family:/** @type {const} */("obstacle"),cell:null,cells:[1,5,9],gameplayGeometry:{schema:/** @type {const} */("aerobeat/obstacle_gameplay_geometry"),version:/** @type {const} */(1),coordinateSpace:/** @type {const} */("aerobeat_top_left_grid"),x:1,y:0,width:1,height:3},lane:null,beatCenterMs:1500,intervalStartMs:1400,intervalEndMs:1900};
const obstacleModel=buildGameplaySceneModel({presentation:"flow",nowMs:1000,targets:[obstacle]});const volumes=obstacleModel.objects.filter((entry)=>entry.targetId==="wall"&&entry.kind==="obstacle");assert.equal(volumes.length,1);assert.equal(obstacleModel.objects.filter((entry)=>entry.kind==="shadow").length,0,"continuous wall emits no fake shadow");assert.deepEqual({x:volumes[0].position.x,y:volumes[0].position.y},{x:-.5,y:1});approximate(volumes[0].position.z,-3.9,"wall interval center is exact");assert.equal(volumes[0].scale.x,1);approximate(volumes[0].scale.y,2.94/.94,"3c9d crouch wall retains above-grid source height");approximate(volumes[0].scale.z,3,"wall depth follows exact interval");assert.ok(volumes.every((entry)=>entry.iconId===null&&entry.transparent&&entry.renderOrder===30&&entry.role==="obstacle"),"wall instance retains translucent authored semantics");
const distantObstacle={...obstacle,id:"distant-wall",beatCenterMs:10000,intervalStartMs:10000,intervalEndMs:10500,normalSpawnMs:8500};const distantSkyGate=8500-1000;const distantBefore=buildGameplaySceneModel({presentation:"flow",nowMs:distantSkyGate-1,targets:[distantObstacle]});assert.equal(distantBefore.objects.some((entry)=>entry.targetId==="distant-wall"),false,"wall stays invisible strictly before its configured sky entry gate even with a bounded normal-spawn boundary");const distantAtRow=buildGameplaySceneModel({presentation:"flow",nowMs:distantSkyGate,targets:[distantObstacle]});const distantWall=distantAtRow.objects.find((entry)=>entry.targetId==="distant-wall"&&entry.kind==="obstacle");assert.ok(distantWall,"wall appears exactly at its derived sky start gate");assert.ok(Math.abs(distantWall.position.y-(1+50))<1e-9,"wall starts elevated by the shared sky height at its geometry center");const expectedHeadZ=-((10000-distantSkyGate)*0.006),expectedTailZ=-((10500-distantSkyGate)*0.006);approximate(distantWall.position.z,(expectedHeadZ+expectedTailZ)/2,"distant wall center preserves exact head/tail ts2z parity at the visible spawn row");approximate(distantWall.scale.z,Math.abs(expectedTailZ-expectedHeadZ),"rigid full-column depth spans the exact authored interval");
const adjacentObstacle={...obstacle,id:"adjacent-wall",cells:[0,1,4,5],gameplayGeometry:{...obstacle.gameplayGeometry,x:0,y:0,width:2,height:2}};const adjacentVolumes=buildGameplaySceneModel({presentation:"flow",nowMs:1000,targets:[adjacentObstacle]}).objects.filter((entry)=>entry.targetId==="adjacent-wall"&&entry.kind==="obstacle");assert.equal(adjacentVolumes.length,1,"multi-cell source geometry must render as one continuous wall");assert.deepEqual({x:adjacentVolumes[0].position.x,y:adjacentVolumes[0].position.y},{x:-1,y:1.5});approximate(adjacentVolumes[0].position.z,-3.9,"wide wall interval center is exact");approximate(adjacentVolumes[0].scale.x,1.94/.94,"continuous wall applies one outer inset without internal gaps");approximate(adjacentVolumes[0].scale.y,1.94/.94,"continuous wall applies one outer inset without internal gaps");
assert.throws(()=>buildGameplaySceneModel({presentation:"flow",nowMs:0,targets:[{...obstacle,intervalEndMs:1300}]}),/interval/u);
const directions=["up","up-right","right","down-right","down","down-left","left","up-left"];
const directionModel=buildGameplaySceneModel({presentation:"flow",nowMs:1000,targets:directions.map((direction,index)=>({...target(`d${index}`,index),direction}))});assert.deepEqual(directionModel.objects.filter((entry)=>entry.kind==="icon").map((entry)=>entry.rotationZRad),[0,-Math.PI/4,-Math.PI/2,-Math.PI*3/4,Math.PI,Math.PI*3/4,Math.PI/2,Math.PI/4],"+Y-authored arrow must rotate only around local Z from authoritative direction");
const directionless=buildGameplaySceneModel({presentation:"flow",nowMs:1000,targets:[{...target("dot",5),direction:null}]}).objects.find((entry)=>entry.targetId==="dot");assert.equal(directionless?.iconId,null);assert.equal(directionless?.assetId,"any-note/outlined-circle-v1");
const bombModel=buildGameplaySceneModel({presentation:"flow",nowMs:1000,targets:[{id:"bomb",kind:"bomb",hand:"neutral",family:"bomb",cell:6,cells:[],lane:null,beatCenterMs:1000,appearanceColor:"#00FF00"}]});const bombObject=bombModel.objects.find((entry)=>entry.targetId==="bomb");assert.equal(bombObject?.assetId,"bomb/urchin-v1","truthful bomb semantics must use the canonical urchin");assert.equal(bombObject?.appearanceColor,null,"bomb appearance must remain fixed even when an appearance field is present");assert.equal(bombModel.objects.some((entry)=>entry.kind==="shadow"),false,"bombs have no fake shadows");const safeModel=buildGameplaySceneModel({presentation:"flow",nowMs:1000,targets:[{id:"safe-beat",kind:"safe",hand:"neutral",family:"safe",cell:6,cells:[],lane:null,beatCenterMs:1000}]});assert.equal(safeModel.objects.some((entry)=>entry.kind==="shadow"),false,"safe beats have no fake shadows");
const privateAppearance=buildGameplaySceneModel({presentation:"flow",nowMs:1000,targets:[{...target("palette-arrow",1,1700),appearanceColor:"#FF0000"},{...target("palette-circle",2,1900),direction:null,appearanceColor:"#808080"}]}).objects.filter((entry)=>entry.kind==="icon");assert.deepEqual(privateAppearance.map((entry)=>[entry.targetId,entry.appearanceColor]),[["palette-circle","#2693ff"],["palette-arrow","#2693ff"]],"m5ix.22: a Flow note fill is its theme hand colour; the song appearanceColor is ignored");const punchAppearance=buildGameplaySceneModel({presentation:"boxing_spatial_grid",nowMs:1000,targets:[{id:"palette-punch",kind:"punch",hand:"left",family:"straight",cell:1,cells:[],lane:"left",beatCenterMs:1700,appearanceColor:"#123ABC"}]}).objects.find((entry)=>entry.targetId==="palette-punch");assert.equal(punchAppearance?.appearanceColor,"#2693ff","m5ix.22: a Boxing punch fill is its theme hand colour");for(const appearanceColor of["#123abc","#123ABCG","red",123,null,undefined])assert.equal(buildGameplaySceneModel({presentation:"flow",nowMs:1000,targets:[{...target("ignored-appearance",1,1700),appearanceColor}]}).objects.find((entry)=>entry.kind==="icon")?.appearanceColor,"#2693ff","m5ix.22: any target appearanceColor is ignored");
const gridTargets=[
  {id:"punch",kind:"punch",hand:"left",family:"straight",cell:1,cells:[],lane:"left",beatCenterMs:1000},
  {id:"guard",kind:"guard",hand:"both",family:"guard",cell:null,cells:[5,6],lane:null,beatCenterMs:1000,appearanceColor:"#00FF00"},
  {...obstacle,id:"squat",family:"squat"}
];
const grid=buildGameplaySceneModel(/** @type {import("../src/gameplay-scene-model.js").AeroGameplayFrame} */({presentation:"boxing_spatial_grid",nowMs:1000,showGameplayGrid:true,blockedCells:[0,4],safeCells:[7,11],targets:gridTargets}));const gridCells=grid.objects.filter((entry)=>entry.id.startsWith("cell-"));assert.equal(grid.objects.filter((entry)=>entry.kind==="cell").length,16);assert.equal(new Set(gridCells.map((entry)=>`${entry.position.x},${entry.position.y}`)).size,12,"all authoritative 4x3 cells must have distinct row/column positions");assert.deepEqual(gridCells.filter((entry)=>["cell-0","cell-4","cell-8","cell-11"].includes(entry.id)).sort((a,b)=>Number(a.id.slice(5))-Number(b.id.slice(5))).map((entry)=>({id:entry.id,position:entry.position})),[{id:"cell-0",position:{x:-1.5,y:2,z:0}},{id:"cell-4",position:{x:-1.5,y:1,z:0}},{id:"cell-8",position:{x:-1.5,y:0,z:0}},{id:"cell-11",position:{x:1.5,y:0,z:0}}]);assert.ok(gridCells.every((entry)=>entry.scale.x===entry.scale.y),"every neutral grid cell must be mathematically square");assert.ok(grid.objects.filter((entry)=>entry.kind==="cell").every((entry)=>entry.scale.x===entry.scale.y),"neutral, blocked, and safe grid faces must share square geometry");assert.deepEqual(grid.objects.filter((entry)=>entry.id.startsWith("obstacle-")).map((entry)=>entry.position.y),[2,1]);assert.deepEqual(grid.objects.filter((entry)=>entry.id.startsWith("safe-")).sort((a,b)=>Number(a.id.slice(5))-Number(b.id.slice(5))).map((entry)=>entry.position.y),[1,0]);const gridVisualTargets=grid.objects.filter((entry)=>entry.kind==="icon");assert.deepEqual(gridVisualTargets.map((entry)=>entry.assetId).sort(),["any-note/outlined-circle-v1","guard/outlined-shield-v1","guard/outlined-shield-v1"].sort());assert.ok(gridVisualTargets.filter((entry)=>entry.targetId==="guard").every((entry)=>entry.appearanceColor===null&&entry.role===(entry.guardPairIndex===0?"left":"right")),"guards retain shield assets but use their respective hand colors");assert.equal(grid.objects.filter((entry)=>entry.kind==="shadow").length,0,"Boxing Grid punches, guard pairs, and walls emit zero fake shadows");const gridWalls=grid.objects.filter((entry)=>entry.targetId==="squat"&&entry.kind==="obstacle");assert.equal(gridWalls.length,1,"Boxing Grid obstacle must be one continuous canonical wall");assert.equal(gridWalls[0].assetId,"wall/red-glass-v1");const gridGuard=gridVisualTargets.filter((entry)=>entry.targetId==="guard");assert.equal(gridGuard.length,2);assert.deepEqual(gridGuard.map((entry)=>entry.position),[{x:-.5,y:1,z:0},{x:.5,y:1,z:0}]);assert.ok(gridGuard.every((entry)=>entry.assetId==="guard/outlined-shield-v1"&&JSON.stringify(entry.scale)===JSON.stringify(gridGuard[0].scale)&&entry.rotationZRad===0&&entry.position.y===gridGuard[0].position.y&&entry.position.z===gridGuard[0].position.z),"guard pair must share exact canonical identity/scale/orientation/Y/Z");
const laneTargets=[
  {id:"straight",kind:"punch",hand:"left",family:"straight",cell:null,cells:[],lane:"left",beatCenterMs:1000},
  {id:"hook",kind:"punch",hand:"right",family:"hook",cell:null,cells:[],lane:"right",beatCenterMs:1000},
  {id:"upper",kind:"punch",hand:"left",family:"uppercut",cell:null,cells:[],lane:"left",beatCenterMs:1000},
  {id:"guard",kind:"guard",hand:"both",family:"guard",cell:null,cells:[],lane:null,beatCenterMs:1000},
    {...obstacle,id:"squat",family:"squat"},
  {...obstacle,id:"wl",hand:"left",family:"weave",lane:"left",appearanceColor:"#00FF00"},
  {...obstacle,id:"wr",hand:"right",family:"weave",lane:"right",appearanceColor:"malformed"}
];
const lanes=buildGameplaySceneModel(/** @type {import("../src/gameplay-scene-model.js").AeroGameplayFrame} */({presentation:"boxing_lanes",nowMs:1000,timingWindowBeforeMs:120,timingWindowAfterMs:240,targets:laneTargets}));assert.equal(lanes.objects.filter((entry)=>entry.kind==="lane").length,0,"legacy lane slabs must be removed");assert.equal(lanes.objects.filter((entry)=>entry.kind==="track"&&entry.assetId==="track/blue-glass-v1").length,1);assert.equal(lanes.objects.filter((entry)=>entry.targetId==="guard"&&entry.kind==="icon").length,2);assert.equal(lanes.objects.filter((entry)=>entry.kind==="shadow").length,0,"Boxing Lanes punches, guard pairs, and obstacles never create fake shadows");const laneWalls=lanes.objects.filter((entry)=>entry.kind==="obstacle");assert.equal(laneWalls.filter((entry)=>entry.targetId==="squat").length,1,"0.0.90: Boxing Lanes squat renders one geometry-derived bar");assert.equal(laneWalls.filter((entry)=>entry.targetId==="wl").length,1);assert.equal(laneWalls.filter((entry)=>entry.targetId==="wr").length,1);assert.ok(laneWalls.every((entry)=>entry.assetId==="wall/red-glass-v1"&&entry.position.y===1&&entry.role==="obstacle"&&entry.appearanceColor===null),"Boxing Lanes walls must retain fixed obstacle appearance and cannot inherit hand or private note colors");for(const entry of laneWalls){approximate(entry.scale.y,2.94/.94,"Boxing Lanes wall must span canonical top through bottom");approximate(entry.scale.z,3,"Boxing Lanes wall depth must use the exact source interval");}const squatWall=laneWalls.find((entry)=>entry.targetId==="squat");assert.equal(squatWall.position.x,-.5,"legacy one-column squat fixture follows its normalized geometry instead of family-specific centering");assert.ok(Math.abs(squatWall.scale.x-(1-0.06)/0.94)<1e-9,"0.0.90: squat bar width follows geometry (1 column)");for(const wallId of["wl","wr"]){const weaveWall=laneWalls.find((entry)=>entry.targetId===wallId);assert.equal(weaveWall.position.x,-0.5,`0.0.61 L-F8: ${wallId} weave wall must render at the AUTHORED column presentation X (geometry x:1 → columnX[1]=-0.5), not the weave-direction lane, got ${weaveWall.position.x}`);assert.equal(weaveWall.scale.x,1,`0.0.61 L-F8: ${wallId} weave wall spans exactly the authored single column`);}assert.equal(laneWalls.length,3,"all three Boxing Lanes continuous walls remain present without fake shadows");assert.ok(lanes.objects.filter((entry)=>entry.kind==="icon").every((entry)=>entry.iconId===null&&["directional-arrow/rounded-outline-v1","any-note/outlined-circle-v1","guard/outlined-shield-v1"].includes(entry.assetId)));
assert.throws(()=>buildGameplaySceneModel({presentation:"boxing_lanes",nowMs:0,targets:[]}),/timing window/u);
assert.throws(()=>buildGameplaySceneModel({presentation:"flow",nowMs:0,targets:Array.from({length:129},(_,index)=>target(String(index),0))}),/128/u);
assert.equal(flow.objects.some((entry)=>entry.kind==="ring"),false,"timing rings must not exist in world truth");
assert.equal(defaultRendererTuning.feedbackDurationMs,350);assert.equal(compactRendererVisualProfile.identity.profileId,"aero.visual.compact");assert.deepEqual(flow.timingZone.segments.map((entry)=>entry.color),["#e5484d","#f4df62","#39c96b"],"near-athlete rows must remain red/yellow/green");
const resolvedAt=(elapsed,judgement="hit")=>buildGameplaySceneModel({presentation:"flow",nowMs:1000+elapsed,targets:[{...target("resolved",5,1000),appearanceColor:"#FF0000",judgement,...(judgement==="miss"?{missCommitMs:1000}:{feedbackProgress:elapsed/350})}]});for(const elapsed of[0,79]){const model=resolvedAt(elapsed);const visual=model.objects.find((entry)=>entry.targetId==="resolved"&&entry.kind==="icon");assert.ok(visual,`resolved target must remain during 80 ms removal at ${elapsed}`);assert.equal(visual?.removal?.durationMs,80);assert.ok((visual?.scale.x??0)<=.92);assert.equal(visual?.position.z,0,"resolved target removal must stay at the exact crossing plane");}assert.equal(resolvedAt(80).objects.some((entry)=>entry.targetId==="resolved"&&entry.kind==="icon"),false,"resolved target must be absent at 80 ms");assert.equal(resolvedAt(81).objects.some((entry)=>entry.targetId==="resolved"&&entry.kind==="icon"),false);const hold=resolvedAt(180).objects.find((entry)=>entry.kind==="feedback");assert.equal(hold?.feedback?.alpha,1);const fading=resolvedAt(181).objects.find((entry)=>entry.kind==="feedback");assert.ok((fading?.feedback?.alpha??1)<1);const end=resolvedAt(350).objects.find((entry)=>entry.kind==="feedback");assert.equal(end,undefined,"feedback must expire exactly at its 350 ms lifetime");const lateMiss=buildGameplaySceneModel({presentation:"flow",nowMs:1281,targets:[{...target("late-miss",5,1000),judgement:/** @type {const} */("miss"),missCommitMs:1181}]}).objects.find((entry)=>entry.kind==="feedback");assert.deepEqual(lateMiss?.position,{x:-1.5,y:1.5,z:1.5},"late judgement feedback stays at the left-hand world spot");assert.equal(buildGameplaySceneModel({presentation:"flow",nowMs:1351,targets:[]}).objects.some((entry)=>entry.kind==="feedback"),false);const miss=resolvedAt(100,"miss").objects.find((entry)=>entry.kind==="feedback");assert.deepEqual({text:miss?.feedback?.text,face:miss?.feedback?.faceColor,outline:miss?.feedback?.separationColor},{text:"Miss",face:"#e5484d",outline:"#171a22"});const great=resolvedAt(100).objects.find((entry)=>entry.kind==="feedback");assert.deepEqual({text:great?.feedback?.text,face:great?.feedback?.faceColor,separation:great?.feedback?.separationColor},{text:"Great",face:"#ffffff",separation:"#171a22"});
const feedbackCap=buildGameplaySceneModel({presentation:"flow",nowMs:1400,targets:[10,20,30,40,50,60].map((elapsed,index)=>({...target(`f${index}`,index,1400-elapsed),judgement:/** @type {const} */("hit"),feedbackProgress:elapsed/350}))}).objects.filter((entry)=>entry.kind==="feedback");assert.equal(feedbackCap.length,4);assert.deepEqual(feedbackCap.map((entry)=>entry.feedback?.elapsedMs),[40,30,20,10],"feedback cap must evict oldest and retain oldest-first order among four labels");const excluded=buildGameplaySceneModel({presentation:"flow",nowMs:1100,targets:[{...obstacle,judgement:"miss",missCommitMs:1000},{id:"bomb-resolved",kind:"bomb",hand:"neutral",family:"bomb",cell:6,cells:[],lane:null,beatCenterMs:1000,judgement:"miss",missCommitMs:1000}]});assert.equal(excluded.objects.some((entry)=>entry.kind==="feedback"),false,"obstacles and bombs never emit feedback");// 0.0.62 Option A: the white success-core is gone — an unresolved note keeps its
// song color the whole approach (no white tint, no whiteCore), through the
// success zone, the crossing, and the late window.
const noWhiteAt=(nowMs)=>buildGameplaySceneModel({presentation:"flow",nowMs,timingWindowBeforeMs:120,timingWindowAfterMs:240,targets:[target("no-white",5,1000)]}).objects.find((entry)=>entry.targetId==="no-white");for(const nowMs of[880,910,940,1010,1040,1100]){const icon=noWhiteAt(nowMs);assert.ok(icon,`unresolved target must remain at ${nowMs}`);assert.equal(icon?.whiteCore,undefined,`no whiteCore field at ${nowMs}`);assert.equal(icon?.tintColor,undefined,`no white tintColor field at ${nowMs}`);assert.equal(icon?.tintMix,undefined,`no tintMix field at ${nowMs}`);}assert.throws(()=>buildGameplaySceneModel({presentation:"flow",nowMs:1000,targets:[{...target("missing-progress",5),judgement:"hit"}]}),/feedback progress is required/);assert.throws(()=>buildGameplaySceneModel({presentation:"flow",nowMs:0,targets:[target("x".repeat(129),5)]}),/target is invalid/);assert.throws(()=>buildGameplaySceneModel({presentation:"flow",nowMs:0,targets:[{...target("unbounded",5),cells:Array.from({length:13},(_,index)=>index)}]}),/Target cells are invalid/,"cell fan-out must remain bounded");assert.throws(()=>buildGameplaySceneModel({presentation:"flow",nowMs:0,targets:[],safeCells:[0,0]}),/Safe cells are invalid/);
const missModel=resolvedAt(100,"miss"),missIcon=missModel.objects.find((entry)=>entry.kind==="icon"),missFeedback=missModel.objects.find((entry)=>entry.kind==="feedback"),greatFeedback=resolvedAt(100).objects.find((entry)=>entry.kind==="feedback");assert.equal(missIcon?.appearanceColor,"#2a3038");approximate(missIcon?.position.z??-1,.6,"missed note must move at exact canonical speed after turning gray");assert.equal(missIcon?.removal,null);assert.ok(resolvedAt(349,"miss").objects.some((entry)=>entry.kind==="icon"));assert.equal(resolvedAt(350,"miss").objects.some((entry)=>entry.kind==="icon"),false,"missed note must expire at the bounded 350 ms lifetime");assert.deepEqual({animation:missFeedback?.feedback?.animation,height:missFeedback?.feedback?.apparentHeightCssPx,y:missFeedback?.feedback?.offsetY,scale:missFeedback?.feedback?.scale},{animation:"shake",height:42,y:0,scale:1.08});assert.notEqual(missFeedback?.feedback?.offsetX,0,"Miss must use deterministic rapid horizontal shake");assert.deepEqual(missFeedback?.feedback,resolvedAt(100,"miss").objects.find((entry)=>entry.kind==="feedback")?.feedback,"feedback motion must derive only from caller time");assert.equal(greatFeedback?.feedback?.animation,"bounce");assert.equal(greatFeedback?.feedback?.apparentHeightCssPx,48);assert.ok((greatFeedback?.feedback?.offsetY??0)>0&&(greatFeedback?.feedback?.scale??1)>1,"Great must use a larger deterministic bounce");

const manifest=normalizeBrandingIconManifest({schemaId:"aerobeat.branding.web-gameplay-icons.v1",schemaVersion:1,colorContract:"currentColor",webglContract:"alpha-mask-atlas-input",assets:gameplayIconIds.map((id)=>({id,file:`${id.replaceAll(".","-")}.svg`,viewBox:id==="feedback.great"?"0 0 128 32":id.includes("guard")?"0 0 48 24":"0 0 64 64"}))});assert.equal(manifest.assets.length,16);
const entries=gameplayIconIds.map((id)=>({id,u0:0,v0:0,u1:1,v1:1}));assert.equal(normalizeIconAtlasData({width:1,height:1,pixels:new Uint8Array([255,255,255,255]),entries}).entries.length,16);
let canvasSize={width:0,height:0};const atlas=await rasterizeBrandingIconAtlas(manifest,{resolveUrl:()=>"https://assets.invalid/a.svg",fetch:async()=>new Response(new Blob(["<svg/>"])),createCanvas:(width,height)=>{canvasSize={width,height};return /** @type {HTMLCanvasElement} */(/** @type {unknown} */({getContext:()=>({clearRect(){},drawImage(){},getImageData(){return{data:new Uint8ClampedArray(width*height*4)};}})}));},createBitmap:async()=>({close(){}})});assert.deepEqual(canvasSize,{width:1024,height:1024});assert.equal(atlas.width,1024);
// 0.0.60 W4-C2b (F4): per-anchor cursor dim. The material-setting path must pass
// CURSOR_LOST_DIM_ALPHA for a dimmed cursor and keep alpha 1 for undimmed ones,
// and the record shape gate must accept an optional boolean `dimmed` only.
{
  assert.equal(CURSOR_LOST_DIM_ALPHA,0.45,"CURSOR_LOST_DIM_ALPHA must stay the agreed 0.45");
  const dimRenderer=createAeroPlayCanvasRenderer();
  const materialCalls=[];
  dimRenderer.updateMaterial=(entity,colorToken,alpha,iconId,spent,depthWrite)=>{materialCalls.push({colorToken,alpha,depthWrite});};
  dimRenderer.acquireFallbackMarker=()=>({enabled:false,name:"",setPosition(){},setLocalPosition(){},setLocalScale(){},setEulerAngles(){},setLocalEulerAngles(){}});
  dimRenderer.app={root:{addChild(){}}};
  dimRenderer.gameplayAssetLoader.activateFallback("unit_test");
  const grid={x:0,y:0,width:1,height:1};
  const mixed=dimRenderer.stageGameplayCursors([{role:"nose",x:.3,y:.4,confidence:.9},{role:"left_wrist",x:.5,y:.5,confidence:.95,dimmed:false},{role:"right_wrist",x:.7,y:.6,confidence:.9,dimmed:true}],{grid,sizeCssPx:32},true);
  assert.equal(mixed.cursorCount,3,"absent-dimmed, dimmed:false, and dimmed:true cursors must all stage");
  assert.deepEqual(mixed.roles,["nose","left_wrist","right_wrist"]);
  assert.deepEqual(materialCalls.map((call)=>call.alpha),[1,1,CURSOR_LOST_DIM_ALPHA],"undimmed cursors must keep alpha 1, dimmed cursors must take CURSOR_LOST_DIM_ALPHA");
  assert.ok(materialCalls.every((call)=>call.depthWrite===true),"fallback marker depth-write flag must stay authored true");
  materialCalls.length=0;
  const rejected=dimRenderer.stageGameplayCursors([{role:"nose",x:.5,y:.5,confidence:1,extra:true},{role:"left_wrist",x:.5,y:.5,confidence:1,dimmed:"yes"}],{grid,sizeCssPx:32},true);
  assert.equal(rejected.cursorCount,0,"an unknown 5th key or a non-boolean dimmed must be rejected");
  assert.deepEqual(materialCalls,[]);
}
console.log("PlayCanvas world model, all presentations, atlas, timing, spent/cull, and bounded-target validation passed.");
  console.log("Equipment pose-root behavior is isolated in validate-equipment-pose-roots.js.");

// Private debug-equipment anchor projection: lifecycle, viewport, ray validity,
// unbounded finite inverse-grid coordinates, immutability, and read-only state.
{
  const renderer=createAeroPlayCanvasRenderer(),box={left:10,top:20,width:100,height:100};
  const canvas={getBoundingClientRect:()=>box};
  const camera={enabled:true,nearClip:1,farClip:10,rect:{x:0,y:0,z:1,w:1},screenToWorld(x,y,destinationZ,out){out.set((x/100)*4-2,2.5-(y/100)*3,5-destinationZ);return out;}};
  renderer.canvas=canvas;renderer.app={graphicsDevice:{clientRect:{width:100,height:100}},tick(){},start(){}};renderer.cameraEntity={enabled:true,camera,getPosition(){return null;}};
  assert.equal(renderer.projectDebugEquipmentAnchor(60,70),null,"an attached camera without a completed frame must fail closed");
  renderer.manualTick();renderer.state="running";
  const before=JSON.stringify({description:renderer.describe(),frameCount:renderer.frameCount,drawCount:renderer.drawCount,state:renderer.state});
  const center=renderer.projectDebugEquipmentAnchor(60,70);assert.deepEqual(center,{x:.5,y:.5});assert.ok(Object.isFrozen(center),"successful projection must return a frozen record");assert.equal(renderer.projectDebugEquipmentAnchor(-100,70),null,"finite client points outside the canvas viewport must reject without clamping");
  assert.equal(JSON.stringify({description:renderer.describe(),frameCount:renderer.frameCount,drawCount:renderer.drawCount,state:renderer.state}),before,"projection query must not mutate public/private render counters or diagnostics");
  for(const [x,y] of [[NaN,70],[60,Infinity],["60",70]])assert.equal(renderer.projectDebugEquipmentAnchor(x,y),null,"only finite numeric CSS client coordinates are accepted");
  box.width=0;assert.equal(renderer.projectDebugEquipmentAnchor(60,70),null,"zero CSS geometry must fail closed");box.width=100;
  renderer.app.graphicsDevice.clientRect.width=0;assert.equal(renderer.projectDebugEquipmentAnchor(60,70),null,"zero PlayCanvas client geometry must fail closed");renderer.app.graphicsDevice.clientRect.width=100;
  renderer.contextLost=true;assert.equal(renderer.projectDebugEquipmentAnchor(60,70),null,"context loss must fail closed");renderer.contextLost=false;renderer.state="error";assert.equal(renderer.projectDebugEquipmentAnchor(60,70),null,"inactive renderer lifecycle must fail closed");renderer.state="running";
  camera.rect={x:.25,y:.25,z:.5,w:.5};assert.equal(renderer.projectDebugEquipmentAnchor(20,70),null,"points outside a non-full camera viewport must fail closed");assert.deepEqual(renderer.projectDebugEquipmentAnchor(60,70),{x:.5,y:.5},"points inside a non-full camera viewport must project");camera.rect={x:0,y:0,z:1,w:1};
  const originalScreenToWorld=camera.screenToWorld;camera.screenToWorld=(x,y,d,out)=>out.set(0,1,d===camera.nearClip?1:1+1e-8);assert.equal(renderer.projectDebugEquipmentAnchor(60,70),null,"a ray parallel to the equipment plane must fail closed");
  camera.screenToWorld=(x,y,d,out)=>out.set(0,1,d===camera.nearClip?5:6);assert.equal(renderer.projectDebugEquipmentAnchor(60,70),null,"a plane behind the camera ray must fail closed");
  camera.screenToWorld=(x,y,d,out)=>out.set(0,1,d===camera.nearClip?5:4);assert.deepEqual(renderer.projectDebugEquipmentAnchor(60,70),{x:.5,y:.5},"a finite forward ray intersection remains valid beyond the far sample");
  const offGrid=[
    {world:[-3,1],expected:{x:-.25,y:.5},name:"left"},{world:[3,1],expected:{x:1.25,y:.5},name:"right"},
    {world:[0,3.25],expected:{x:.5,y:-.25},name:"top"},{world:[0,-1.25],expected:{x:.5,y:1.25},name:"bottom"},
    {world:[-3,3.25],expected:{x:-.25,y:-.25},name:"top-left"},{world:[3,3.25],expected:{x:1.25,y:-.25},name:"top-right"},
    {world:[-3,-1.25],expected:{x:-.25,y:1.25},name:"bottom-left"},{world:[3,-1.25],expected:{x:1.25,y:1.25},name:"bottom-right"}
  ];
  for(const row of offGrid){camera.screenToWorld=(x,y,d,out)=>out.set(row.world[0],row.world[1],d===camera.nearClip?4:-5);assert.deepEqual(renderer.projectDebugEquipmentAnchor(60,70),row.expected,`${row.name} finite off-grid intersection must remain exact and unclamped`);}
  camera.screenToWorld=(x,y,d,out)=>out.set(d===camera.nearClip?0:Infinity,1,d===camera.nearClip?4:-5);assert.equal(renderer.projectDebugEquipmentAnchor(60,70),null,"non-finite ray endpoints must fail closed");
  camera.screenToWorld=originalScreenToWorld;camera.rect={x:0,y:0,z:0,w:1};assert.equal(renderer.projectDebugEquipmentAnchor(60,70),null,"zero camera viewport geometry must fail closed");
  camera.rect={x:0,y:0,z:1,w:1};renderer.destroyed=true;assert.equal(renderer.projectDebugEquipmentAnchor(60,70),null,"destroyed lifecycle must fail closed");
  console.log("Private debug-equipment projection facade validation passed.");
}

// 0.0.90 (htsg): renderScale scales backing-store resolution only.
{
  const { renderer } = makeMotionRenderer();
  renderer.canvas = { style: {}, width: 0, height: 0 };
  renderer.resize({ widthCssPx: 800, heightCssPx: 400, devicePixelRatio: 2 });
  assert.equal(renderer.canvas.width, 1600, "scale 1.0: backing store = css × dpr");
  assert.equal(renderer.canvas.height, 800);
  assert.equal(renderer.renderScale, 1, "default renderScale is 1.0");
  assert.equal(renderer.devicePixelRatio, 2, "default effective DPR is dpr");
  renderer.resize({ widthCssPx: 800, heightCssPx: 400, devicePixelRatio: 2, renderScale: 0.5 });
  assert.equal(renderer.renderScale, 0.5);
  assert.equal(renderer.devicePixelRatio, 1, "effective DPR = dpr × renderScale");
  assert.equal(renderer.canvas.width, 800, "scale 0.5: backing store halved");
  assert.equal(renderer.canvas.height, 400);
  assert.equal(renderer.canvas.style.width, "800px", "CSS width unchanged");
  assert.equal(renderer.canvas.style.height, "400px", "CSS height unchanged");
  renderer.resize({ widthCssPx: 800, heightCssPx: 400, devicePixelRatio: 2, renderScale: 0.1 });
  assert.equal(renderer.devicePixelRatio, 0.5, "renderScale floors at 0.25 × dpr");
  renderer.resize({ widthCssPx: 800, heightCssPx: 400, devicePixelRatio: 2, renderScale: 2 });
  assert.equal(renderer.renderScale, 1, "renderScale caps at 1.0");
  renderer.resize({ widthCssPx: 800, heightCssPx: 400, devicePixelRatio: 2, renderScale: 1 });
  assert.equal(renderer.devicePixelRatio, 2, "restored to dpr at scale 1.0");
  const desc = renderer.describe();
  assert.equal(desc.renderScale, 1, "describe() exposes renderScale");
  console.log("0.0.90 renderScale: backing-store-only scaling (CSS/world geometry untouched) passed.");
}

// Asset-ready prewarm owns its corpse pool across the first scored scene update;
// only a NEW loader generation may dispose that pool. GPU links/pixels are tested
// separately against real GLBs in validate-first-flow-cut-programs-browser.js.
{
  const renderer=createAeroPlayCanvasRenderer();
  const loader=renderer.gameplayAssetLoader;
  loader.describe=()=>({state:"ready",generation:3,release:"unit-ready"});
  const guidance=buildGameplaySceneModel({presentation:"flow",nowMs:0,targets:[]}).guidance;
  let disposed=0;
  const stale={destroy(){disposed++;}};
  renderer.assetPoolGeneration=2;
  renderer.aftermathAssetPools.set("any-note/outlined-circle-v1",[stale]);
  renderer.updateSceneObjects([],guidance);
  assert.equal(disposed,1,"a new asset generation disposes stale corpse entities");
  assert.equal(renderer.assetPoolGeneration,3,"the replacement pool belongs to the ready generation");
  const warmed={destroy(){disposed++;}};
  renderer.aftermathAssetPools.set("any-note/outlined-circle-v1",[warmed]);
  renderer.updateSceneObjects([],guidance);
  assert.equal(renderer.aftermathAssetPools.get("any-note/outlined-circle-v1")?.[0],warmed,"first scored update must reuse the ready-generation prewarmed corpse entity");
  assert.equal(disposed,1,"same-generation scene updates must not dispose warmed corpses");
  renderer.aftermathAssetPools.clear();
  renderer.destroy();
  console.log("Flow corpse pool generation transition and first-update reuse passed.");
}

// aerobeat-web-assembly-m5ix.4: in-world VR HUD input contract (no XR session in node).
{
  const renderer=createAeroPlayCanvasRenderer();
  assert.deepEqual(renderer.describe().xr,{presenting:false,requestedMode:null,effectiveMode:null,environmentBlendMode:null,cameraClearAlpha:null,space:null,floor:null,trackJoin:null,hud:{visible:false,lines:[]},devPanel:{visible:false,lines:[]}},"flat mode exposes a hidden, empty HUD and dev panel, and no track join");
  renderer.setXrHud(null);
  renderer.setXrHud({lines:["3"],emphasis:"countdown"});
  assert.deepEqual(renderer.describe().xr.hud,{visible:false,lines:["3"]},"a HUD request outside VR is retained but never shown");
  assert.equal(renderer.xrHud,null,"no HUD quad is created outside VR presentation");
  for(const bad of[undefined,"x",[],{},{lines:[]},{lines:["a","b","c","d","e"]},{lines:["x".repeat(49)]},{lines:[1]},{lines:["ok"],emphasis:"loud"},{lines:["ok"],extra:true}])assert.throws(()=>renderer.setXrHud(/** @type {never} */(bad)),TypeError,"bad HUD shapes throw TypeError");
  assert.deepEqual(renderer.describe().xr.hud.lines,["3"],"a rejected HUD update leaves the previous request intact");
  renderer.setXrHud(null);assert.deepEqual(renderer.describe().xr.hud,{visible:false,lines:[]});
  renderer.destroy();
  console.log("VR HUD input contract passed.");
}

// Owned XR canvases intentionally read pixels after each changed text key.
// Exercise the production sync methods at canvas/texture boundaries, without a GPU.
{
  const renderer=createAeroPlayCanvasRenderer(),prototype=Object.getPrototypeOf(renderer);renderer.destroy();
  for(const [method,slot,request] of [["syncXrHud","xrHud","xrHudRequest"],["syncXrDevPanel","xrDevPanel","xrDevPanelRequest"]]){
    let reads=0,acquisitions=0,uploads=0;const uploaded=new Uint8Array(4),rig=new pc.Entity(),entity=new pc.Entity();rig.addChild(entity);
    const context={clearRect(){},fillRect(){},strokeRect(){},beginPath(){},moveTo(){},arcTo(){},closePath(){},fill(){},fillText(){},getImageData(x,y,width,height){assert.equal(x,0);assert.equal(y,0);assert.ok(width>0&&height>0);return{data:new Uint8ClampedArray([++reads,2,3,255])};}};
    const canvas={getContext(id,options){assert.equal(id,"2d");assert.deepEqual(options,{willReadFrequently:true},`${method}: request readback-optimized context from first acquisition`);acquisitions++;return context;}};
    const state={app:{},worldRoot:rig,gameplayRoot:rig,destroyed:false,xr:{presenting:true,rig},[slot]:{entity,canvas,texture:{lock(){return uploaded;},unlock(){uploads++;}},drawnKey:""}};
    for(const [index,text] of ["Score 0","Score 0","Score 50","Score 50","Score 75"].entries()){
      state[request]={lines:[text],emphasis:"normal"};prototype[method].call(state);
      const expected=[1,1,2,2,3][index];
      assert.equal(reads,expected,`${method}: only changed keys read pixels`);assert.equal(acquisitions,expected);assert.equal(uploads,expected);
      assert.deepEqual([...uploaded],[expected,2,3,255],`${method}: changed pixels reach texture lock`);
    }
    rig.destroy();
  }
  console.log("Native XR HUD/dev-panel frequent-read context options, changed-key readback/upload and unchanged-key reuse passed (source-only).");
}

// aerobeat-web-assembly-3r8t.6: VR developer panel input contract (athlete score dev mode; no XR session in node).
{
  const renderer=createAeroPlayCanvasRenderer();
  renderer.setXrDevPanel(null);
  const lines=Array.from({length:18},(_,i)=>`line ${i} `.padEnd(72,"."));
  renderer.setXrDevPanel({lines});
  assert.deepEqual(renderer.describe().xr.devPanel,{visible:false,lines},"a dev panel request outside VR is retained but never shown");
  assert.equal(renderer.xrDevPanel,null,"no dev panel quad is created outside VR presentation");
  assert.deepEqual(renderer.describe().xr.hud,{visible:false,lines:[]},"the dev panel leaves the HUD alone");
  for(const bad of[undefined,"x",[],{},{lines:[]},{lines:Array(19).fill("a")},{lines:["x".repeat(73)]},{lines:[1]},{lines:["ok"],extra:true}])assert.throws(()=>renderer.setXrDevPanel(/** @type {never} */(bad)),TypeError,"bad dev panel shapes throw TypeError");
  assert.deepEqual(renderer.describe().xr.devPanel.lines,lines,"a rejected dev panel update leaves the previous request intact");
  renderer.setXrDevPanel(null);assert.deepEqual(renderer.describe().xr.devPanel,{visible:false,lines:[]});
  renderer.destroy();
  console.log("VR developer panel input contract passed.");
}

// aerobeat-web-assembly-m5ix.22: theme gameplay colours (setGameplayTheme) and the VR track join (setXrFloor + rig hitPlaneDistanceM).
{
  const {xrTrackJoinGeometry,defaultRendererThemeTokens:tokens}=await import("../src/index.js");
  const renderer=createAeroPlayCanvasRenderer();
  assert.equal(renderer.describe().gameplayTheme,null,"no gameplay theme by default");
  const theme={noteColors:{left:"#ff2a6d",right:"#05D9E8"},playfieldColor:"#1a1aFF"};
  renderer.setGameplayTheme(theme);
  assert.deepEqual(renderer.describe().gameplayTheme,{noteColors:{left:"#FF2A6D",right:"#05D9E8"},playfieldColor:"#1A1AFF"},"describe exposes the theme, uppercased");
  assert.ok(Object.isFrozen(renderer.describe().gameplayTheme)&&Object.isFrozen(renderer.describe().gameplayTheme.noteColors));
  for(const bad of[undefined,"#FF0000",[],{},{noteColors:{left:"#FF0000",right:"#00FF00"}},{noteColors:{left:"#FF0000",right:"#00FF00"},playfieldColor:"#0000FF",extra:1},{noteColors:{left:"#FF0000"},playfieldColor:"#0000FF"},{noteColors:{left:"#FF0000",right:"#00FF00",x:"#000000"},playfieldColor:"#0000FF"},{noteColors:{left:"#F00",right:"#00FF00"},playfieldColor:"#0000FF"},{noteColors:{left:"#FF0000FF",right:"#00FF00"},playfieldColor:"#0000FF"},{noteColors:{left:"red",right:"#00FF00"},playfieldColor:"#0000FF"},{noteColors:{left:"#FF0000",right:"#00FF00"},playfieldColor:12}])assert.throws(()=>renderer.setGameplayTheme(/** @type {never} */(bad)),/gameplay_theme_invalid/,"bad gameplay themes throw gameplay_theme_invalid");
  assert.equal(renderer.describe().gameplayTheme?.playfieldColor,"#1A1AFF","a rejected update keeps the previous theme");
  // Precedence over setTheme's hand colours; setTheme keeps guard/obstacle/receptor.
  renderer.theme=Object.freeze({...tokens,leftHandColor:"#111111",rightHandColor:"#222222",guardColor:"#333333"});
  assert.equal(renderer.effectiveHandColor("left"),"#FF2A6D");assert.equal(renderer.effectiveHandColor("right"),"#05D9E8");
  assert.equal(renderer.roleColor("left"),"#FF2A6D");assert.equal(renderer.roleColor("guard"),"#333333","setTheme keeps owning the guard colour");
  const pendingNote=(id,hand,appearanceColor)=>({id,kind:/** @type {const} */("flow"),hand,family:/** @type {const} */("flow"),cell:5,cells:[],lane:null,beatCenterMs:1600,direction:/** @type {const} */("up"),appearanceColor});
  const iconColors=(appearance)=>buildGameplaySceneModel({presentation:"flow",nowMs:1000,targets:[pendingNote("l","left",appearance),pendingNote("r","right",appearance)]},renderer.effectiveThemeTokens()).objects.filter((entry)=>entry.kind==="icon").map((entry)=>entry.appearanceColor);
  assert.deepEqual(iconColors("#123456"),["#FF2A6D","#05D9E8"],"live note fills follow the gameplay theme");
  assert.deepEqual(iconColors("#ABCDEF"),iconColors("#123456"),"a target appearanceColor changes nothing");
  // Corpses: an aftermath appearanceColor is tolerated and ignored; the fill source is the hand colour.
  const entry=(appearanceColor)=>({targetId:"c",hitCommitMs:1000,family:/** @type {const} */("punch"),hand:/** @type {const} */("left"),mode:/** @type {const} */("straight"),spawn:{x:0,y:1,z:0},seed:7,shape:/** @type {const} */("arrow"),...(appearanceColor?{appearanceColor}:{})});
  const corpse=(appearanceColor)=>buildGameplaySceneModel({presentation:"boxing_spatial_grid",nowMs:1100,targets:[],aftermath:[entry(appearanceColor)]}).objects.find((object)=>object.kind==="aftermath");
  assert.equal(corpse("#FF0000")?.appearanceColor,null);assert.deepEqual(corpse("#FF0000"),corpse(undefined),"an aftermath appearanceColor is ignored");
  assert.doesNotThrow(()=>buildGameplaySceneModel({presentation:"flow",nowMs:1100,targets:[],aftermath:[entry("not-a-colour")]}),"older callers' appearanceColor never throws");
  const fill=renderer.aftermathCorpsePartColor("note_fill",{role:"left"},{diffuse:{r:1,g:1,b:1}}),hand=colorTokenToRgba("#FF2A6D",[0,0,0,1]),gray=.2126*hand[0]+.7152*hand[1]+.0722*hand[2];
  approximate(fill[0],hand[0]+(gray-hand[0])*.92,"corpse fill desaturates from the theme hand colour");
  renderer.setGameplayTheme(null);assert.equal(renderer.describe().gameplayTheme,null);assert.equal(renderer.effectiveHandColor("left"),"#111111","null restores setTheme's hand colours");
  renderer.theme=tokens;assert.equal(renderer.effectiveHandColor("left"),tokens.leftHandColor);
  // Theme and floor are element configuration: they survive detach.
  renderer.setGameplayTheme(theme);
  const floor={elementId:"floor-disc",shape:"disc",rotates:false,radius:1,topHeight:0,trackJoin:{bearing:0,width:1.2}};
  renderer.setXrFloor(floor);
  assert.deepEqual(renderer.describe().xr.floor,{radius:1,topHeight:0,trackJoin:{bearing:0,width:1.2}},"extra floor keys are ignored");
  for(const bad of[undefined,{},{radius:.8,topHeight:0,trackJoin:{bearing:0,width:1}},{radius:3.1,topHeight:0,trackJoin:{bearing:0,width:1}},{radius:1,topHeight:.2,trackJoin:{bearing:0,width:1}},{radius:1,topHeight:0,trackJoin:{bearing:90,width:1}},{radius:1,topHeight:0,trackJoin:{bearing:0,width:.4}},{radius:1,topHeight:0,trackJoin:{bearing:0,width:3.5}},{radius:1,topHeight:0},{radius:"1",topHeight:0,trackJoin:{bearing:0,width:1}},{radius:NaN,topHeight:0,trackJoin:{bearing:0,width:1}}])assert.throws(()=>renderer.setXrFloor(/** @type {never} */(bad)),/xr_floor_invalid/,"bad floors throw xr_floor_invalid");
  renderer.detach();
  assert.equal(renderer.describe().gameplayTheme?.noteColors.left,"#FF2A6D","the gameplay theme survives detach");
  assert.equal(renderer.describe().xr.floor?.radius,1,"the floor survives detach");
  // eybf4: keep real mode calibration, but ground the full-width substrate beneath the platform centre.
  const rigFor=(cell,hit,shoulder)=>({position:{x:0,y:1-shoulder/cell,z:hit/cell},yawDegrees:0,scale:1/cell,hitPlaneDistanceM:hit});
  const receiver=new pc.Entity("track-width-receiver");receiver.setLocalScale(4.2,.02,72);receiver.setLocalPosition(0,-.88,-32);renderer.shadowFloorEntity=receiver;
  // J3: the real Aqua host writes an opaque 80m sea at worldY0. Reproduce
  // startHostedFlat's native transforms; a below-glass-bottom catcher was submerged.
  const flatModel=buildGameplaySceneModel({presentation:"flow",nowMs:1000,targets:[]});
  const flatTrack=flatModel.objects.find((object)=>object.kind==="track");assert.ok(flatTrack);
  for(const cell of [0,3]){
    const frame={presentation:/** @type {const} */("flow"),nowMs:1000,targets:[{...pendingNote("outer","left",undefined),cell}]};
    const tuning={...defaultRendererTuning,noteScaleFactor:2};
    const enlarged=buildGameplaySceneModel(frame,undefined,tuning);
    const track=enlarged.objects.find(o=>o.kind==="track"),icon=enlarged.objects.find(o=>o.kind==="icon");
    assert.ok(track&&icon);
    assert.ok(Math.abs(icon.position.x)+.39*icon.scale.x<=2.1*track.scale.x,"outer arrow mesh fits at 200% size");
    const empty=buildGameplaySceneModel({...frame,targets:[]},undefined,tuning);
    assert.equal(empty.objects.find(o=>o.kind==="track")?.scale.x,track.scale.x,"glass stays wide between targets");
  }
  renderer.syncShadowReceiverToTrack(flatModel.objects);
  const hostRig=new pc.Entity("actual-flat-rig"),world=new pc.Entity("actual-flat-world");
  hostRig.setLocalPosition(0,1.6,0);hostRig.addChild(world);world.addChild(receiver);
  const anchor=defaultGameplayCameraPose.position,flatScale=(1.6-.04)/(anchor.y-flatTrack.position.y);
  world.setLocalPosition(-anchor.x*flatScale,-anchor.y*flatScale,-anchor.z*flatScale);world.setLocalScale(flatScale,flatScale,flatScale);
  const glassTop=world.getWorldTransform().transformPoint(new pc.Vec3(flatTrack.position.x,flatTrack.position.y,flatTrack.position.z)).y;
  const catcherTop=receiver.getWorldTransform().transformPoint(new pc.Vec3(0,.5,0)).y;
  approximate(glassTop,.04,"real flat glass stays four centimetres above the host sea",1e-6);
  assert.ok(glassTop-.07*flatScale<0,"old below-glass-bottom offset is occluded by the opaque sea");
  assert.ok(catcherTop>0&&catcherTop<glassTop,`J3 native catcher must clear opaque sea but stay below glass top: ${catcherTop}`);
  world.removeChild(receiver);hostRig.destroy();
  for(const topHeight of[0,.012])for(const shoulder of[1.08,1.45,1.8])for(const [mode,cell,hit] of[["flow",.6,.9],["boxing_spatial_grid",1.7/4,.875*(1.7/2-.18)],["boxing_collider",.4,.875*(1.6/2-.18)],["boxing_lanes",.7,.875*(2.8/2-.18)]]){
    const floor={radius:1.5,topHeight,trackJoin:{bearing:0,width:2.52}},rig=rigFor(cell,hit,shoulder),join=xrTrackJoinGeometry(floor,rig);
    assert.ok(join,`${mode} join exists`);
    const s=1/cell,floorTopY=rig.position.y+topHeight*s,widthM=Math.max(2.52,4.2*cell),widthWU=widthM*s;
    approximate(join.floorTopY,floorTopY,`${mode} preserves true floor top`);
    const glassRealY=Math.min(.001,topHeight-.001);
    approximate(join.trackY,rig.position.y+glassRealY*s,`${mode} glass clears reference-floor sea and stays below cap`);
    approximate((join.trackY-rig.position.y)/s,glassRealY,`${mode} glass real height is independent of shoulders and cell scale`);
    if(topHeight>.002)assert.ok(glassRealY>0&&glassRealY<topHeight,"glass cannot go underwater outside the platform");
    approximate(join.edgeZ/s-hit,-1.5,`${mode} front tangent remains truthful`);
    approximate(join.nearZ/s-hit,0,`${mode} endpoint is underneath body/platform centre`);
    approximate(join.joinWidthWU,widthWU,`${mode} compensates for calibrated cell size`);
    approximate(join.joinWidthM,widthM,`${mode} matches Flow physical track width`);
    assert.equal(join.rampRunWU,0);assert.equal(join.rampDropWU,0);
    approximate(xrTrackJoinGeometry({...floor,trackJoin:{bearing:0,width:1.2}},rig).joinWidthWU,widthWU,"old narrow descriptor cannot taper the physical track");
    const frame={presentation:mode,nowMs:1000,...(mode==="boxing_lanes"?{timingWindowBeforeMs:120,timingWindowAfterMs:240}:{}),targets:[pendingNote("height-control","left",undefined)],guidanceBandMode:"song_beat_grid",guidanceBeatTimestampsMs:[1000,1250,1500,1000+(join.depthWU-join.nearZ-1)/.006,1000+(join.depthWU-join.nearZ+1)/.006]};
    const model=buildGameplaySceneModel({...frame,xrTrackJoin:{nearZ:join.nearZ,edgeZ:join.edgeZ,floorTopY:join.floorTopY,trackY:join.trackY,joinWidth:join.joinWidthWU,depthWU:join.depthWU}});
    const track=model.objects.find((object)=>object.kind==="track");assert.ok(track);
    approximate(track.position.y,join.trackY,`${mode} real scene uses floor-aligned surface`);
    approximate(track.position.z+36*track.scale.z,join.nearZ,`${mode} whole GLB extends under centre`);
    approximate(track.scale.x,widthWU/4.2,`${mode} track width compensates native mode scale`);
    assert.ok(track.scale.x>=1,"glass never shrinks below its authored four columns");
    assert.equal(track.scale.y,1);
    approximate(join.depthWU,43.2*s,`${mode} metric depth`);
    approximate((track.position.z-36*track.scale.z)/s-hit,-43.2,`${mode} far endpoint in metres`);
    approximate(4.2*track.scale.x/s,widthM,`${mode} actual staged track width meets physical minimum`);
    if(mode==="boxing_spatial_grid")approximate(4.2/s,1.785,"pre-fix unscaled Boxing track was1.785m at actual1.7m arm span");
    if(mode==="boxing_collider")approximate(4.2/s,1.68,"pre-fix default Boxing track was1.68m");
    renderer.syncShadowReceiverToTrack(model.objects);
    approximate(receiver.getLocalScale().x,widthWU,"actual native receiver width matches track");
    approximate(receiver.getLocalScale().y,.02,"receiver thickness unchanged");
    approximate(receiver.getLocalScale().z,43.2*s,"receiver depth follows metric track");
    renderer.syncShadowReceiverToTrack([{...track,scale:{...track.scale,z:track.scale.z*.5}}]);
    approximate(receiver.getLocalScale().z,21.6*s,"depth-only change invalidates cached receiver");
    renderer.syncShadowReceiverToTrack(model.objects);
    approximate(receiver.getLocalPosition().y,track.position.y-.011,`${mode} receiver follows actual track height, not stale webcam height`);
    approximate(receiver.getLocalPosition().y+.01,track.position.y-.001,"receiver top stays just below the visible glass, not its submerged bottom");
    if(topHeight>.002)assert.ok((receiver.getLocalPosition().y+.01-rig.position.y)/s>0,`${mode} catcher must stay above the host's opaque sea at each real calibration`);
    approximate(receiver.getLocalPosition().z,track.position.z,"receiver centre follows track depth");
    renderer.syncShadowReceiverToTrack([{...track,position:{...track.position,y:track.position.y-.5}}]);
    approximate(receiver.getLocalPosition().y,track.position.y-.511,"height-only change cannot hit stale X/Z early return");
    renderer.syncShadowReceiverToTrack(model.objects);
    approximate(receiver.getLocalPosition().y,track.position.y-.011,"height restores without moving actors");
    renderer.syncShadowReceiverToTrack([{...track,scale:{...track.scale,x:track.scale.x*1.1}}]);
    approximate(receiver.getLocalScale().x,widthWU*1.1,"width-only change must not hit stale depth-only early return");
    renderer.syncShadowReceiverToTrack(model.objects);
    approximate(receiver.getLocalScale().x,widthWU,"receiver width restores after width-only change");
    assert.equal(model.objects.some((object)=>object.kind==="track_ramp"),false,"no elevated/narrowing ramp");
    const marks=model.objects.filter((object)=>object.kind==="timing"||object.kind==="guidance_band");
    assert.ok(marks.some((object)=>object.kind==="timing")&&marks.some((object)=>object.kind==="guidance_band"),"ground checks are non-vacuous");
    assert.ok(marks.every((object)=>object.position.y+object.scale.y/2<floorTopY),"all ground marks remain below the opaque cap");
    if(topHeight>.002)assert.ok(marks.every((object)=>(object.position.y+object.scale.y/2-rig.position.y)/s>0),"ground-mark tops remain visible above sea/land");
    assert.ok(marks.every((object)=>object.position.z+ (object.kind==="timing"?object.scale.z/2:0)<=join.nearZ+1e-9),"ground marks stop at the substrate end");
    // prkcl: Boxing uses Flow's grid: every beat band spans the glass's outer cyan rails (±2 model units).
    for(const band of marks.filter((o)=>o.kind==="guidance_band")){approximate(band.scale.x,4*track.scale.x,`${mode} beat band spans the outer rails`);approximate(band.position.x,0,`${mode} beat band centred`);}
    const farZ=join.nearZ-join.depthWU;
    approximate(Math.min(...marks.filter((o)=>o.kind==="guidance_band").map((o)=>o.position.z)),farZ+1,`${mode} last mapped beat inside metric track`);
    const actors=(objects)=>objects.filter((object)=>!["track","timing","guidance_band"].includes(object.kind));
    const control=actors(buildGameplaySceneModel(frame).objects);assert.ok(control.some((object)=>object.kind==="icon"));
    assert.deepEqual(actors(model.objects),control,"target positions, scales and appearance are unchanged");
    if(cell<=.6)assert.ok(widthM/2<1.47,"normal full physical-width centre endpoint fits the agreed flat platform cap");
  }
  renderer.syncShadowReceiverToTrack(buildGameplaySceneModel({presentation:"flow",nowMs:1000,targets:[]}).objects);
  approximate(receiver.getLocalScale().z,72,"flat/native depth restores after XR");
  approximate(receiver.getLocalScale().x,4.2,"flat/native receiver width restores after XR expansion");
  approximate(receiver.getLocalPosition().y,-.811,"flat/native receiver height restores after XR floor alignment");
  renderer.shadowFloorEntity=null;receiver.destroy();
  // Even an elevated reference floor uses the same flat, inset substrate, never a ramp.
  const high=xrTrackJoinGeometry({radius:1.5,topHeight:0,trackJoin:{bearing:0,width:1}},{position:{x:0,y:0,z:1.5},yawDegrees:0,scale:1/.6,hitPlaneDistanceM:.9});
  assert.equal(high?.rampRunWU,0);approximate(high?.nearZ??NaN,1.5,"track ends under centre, not tangent");
  approximate(high.trackY,-.001/.6,"glass capped below even a zero-height declared floor");
  assert.equal(xrTrackJoinGeometry(renderer.xrFloor,{position:{x:0,y:0,z:0},yawDegrees:0,scale:1}),null,"no join without hitPlaneDistanceM");
  const validJoin={nearZ:1,edgeZ:0,floorTopY:0,trackY:-.01,joinWidth:1,depthWU:72};
  for(const bad of[{...validJoin,edgeZ:2},{...validJoin,joinWidth:0},{...validJoin,trackY:0},{...validJoin,trackY:NaN},{nearZ:1,edgeZ:0,floorTopY:0,trackY:-.01,joinWidth:1},...[0,-1,Infinity,NaN,"72"].map((depthWU)=>({...validJoin,depthWU}))])assert.throws(()=>buildGameplaySceneModel({presentation:"flow",nowMs:0,targets:[],xrTrackJoin:/** @type {never} */(bad)}),/XR track join is invalid/);
  // Guidance bands never render past the moved near end.
  const beats=Array.from({length:40},(_,index)=>500+index*250),flowJoin=xrTrackJoinGeometry(renderer.xrFloor,rigFor(.6,.9,1.45));
  const bands=buildGameplaySceneModel({presentation:"flow",nowMs:1000,targets:[],guidanceBandMode:"song_beat_grid",guidanceBeatTimestampsMs:beats,xrTrackJoin:{nearZ:flowJoin.nearZ,edgeZ:flowJoin.edgeZ,floorTopY:flowJoin.floorTopY,trackY:flowJoin.trackY,joinWidth:flowJoin.joinWidthWU,depthWU:flowJoin.depthWU}}).objects.filter((object)=>object.kind==="guidance_band");
  assert.ok(bands.length>0&&bands.every((band)=>band.position.z<=flowJoin.nearZ),"guidance bands stop at the track's near end");
  // Flat frames are unchanged (no xrTrackJoin): the track keeps its 4 WU extension and there is no ramp.
  const flat=buildGameplaySceneModel({presentation:"flow",nowMs:1000,targets:[]});assert.equal(flat.objects.find((object)=>object.kind==="track")?.position.z,-32);assert.equal(flat.objects.some((object)=>object.kind==="track_ramp"),false);
  // The facade only injects the join while XR presents; rig hitPlaneDistanceM must be finite >= 0.
  assert.equal(renderer.currentXrTrackJoin(),null,"no track join outside VR");
  renderer.xr=/** @type {never} */({presenting:true,rig:{setLocalPosition(){},setLocalEulerAngles(){},setLocalScale(){}}});
  for(const hitPlaneDistanceM of[-.1,NaN,"1"])assert.throws(()=>renderer.setXrRig(/** @type {never} */({...rigFor(.6,.9,1.45),hitPlaneDistanceM})),/xr_rig_invalid/);
  renderer.setXrRig(rigFor(.6,.9,1.45));approximate(renderer.describe().xr.trackJoin?.nearZ??NaN,flowJoin.nearZ,"describe reports the join while presenting");
  const facadeTrack=renderer.renderGameplayFrame({presentation:"flow",nowMs:1000,targets:[]}).model.objects.find((object)=>object.kind==="track");
  approximate(facadeTrack.position.y,flowJoin.trackY,"actual facade propagates independent glass height, not floor top");
  approximate(facadeTrack.position.z+36*facadeTrack.scale.z,flowJoin.nearZ,"actual facade propagates centre overlap");
  renderer.setXrFloor(null);assert.equal(renderer.describe().xr.trackJoin,null,"no floor, no join");
  renderer.xr=null;renderer.destroy();
  console.log("m5ix.22 gameplay theme (validation, precedence, describe, appearanceColor ignored) and VR track join geometry (Flow/Boxing, no-ramp, guidance/timing clipping) passed.");
}

// Public presentation-only toggle: real pooled Entity enable state and real
// acquireFeedbackEntity/updateSceneObjects, without a browser/graphics device.
{
  const renderer=createAeroPlayCanvasRenderer(),other=createAeroPlayCanvasRenderer();
  assert.equal(renderer.getSnapshot().feedbackTextVisible,true,"native words default visible per instance");
  for(const bad of[undefined,null,0,1,"false",{},[]])assert.throws(()=>renderer.setFeedbackTextVisible(bad),/must be boolean/);
  assert.equal(renderer.getSnapshot().feedbackTextVisible,true,"invalid values reject atomically");
  const frame={presentation:"flow",nowMs:1000,targets:[{...target("word",5),judgement:"hit",tier:"great",feedbackProgress:0}]};
  const model=renderer.renderGameplayFrame(frame).model,words=model.objects.filter(object=>object.kind==="feedback");
  assert.equal(words.length,1);
  renderer.setFeedbackTextVisible(false);
  assert.deepEqual(renderer.renderGameplayFrame(frame).model,model,"all model data, feedback, notes, removal and floor stay unchanged");
  assert.equal(other.getSnapshot().feedbackTextVisible,true,"instances do not share visibility");
  renderer.setFeedbackTextVisible(true);
  // Only graphics-bound allocation/texture and hazard drawing are replaced;
  // the production word staging, material setup and public setter run intact.
  renderer.app={renderNextFrame:false};
  renderer.gameplayLaneRoot=new pc.Entity("visibility-fixture");
  renderer.gameplayLaneRoot._onHierarchyStateChanged(true); // same active-root state established by Application
  renderer.makeDetachedEntity=()=>new pc.Entity("feedback-quad");
  let textures=0,hazards=0,acquires=0;
  renderer.feedbackTextureFor=()=>{textures++;return{width:96,height:32};};
  renderer.worldScaleForCssPx=()=>1;
  renderer.cameraInWorldRoot=()=>null;
  renderer.applyHazardGlow=()=>{hazards++;};
  const acquire=renderer.acquireFeedbackEntity.bind(renderer);
  renderer.acquireFeedbackEntity=(index,object)=>{acquires++;return acquire(index,object);};
  const orders=new Map();renderer.applyDrawOrder=(entity,order)=>orders.set(entity,order);
  renderer.manualTick=()=>{throw new Error("visibility must not tick clocks");};
  renderer.updateSceneObjects(words,model.guidance);
  const root=renderer.feedbackPool[0].root;
  assert.equal(root.enabled,true);assert.equal(acquires,1);assert.equal(textures,1);
  const order=orders.get(root),clock={frames:renderer.frameCount,draws:renderer.drawCount,model:renderer.lastModel};
  const otherEntity=new pc.Entity("unchanged-note-glove-or-effect");renderer.gameplayRoot.addChild(otherEntity);renderer.pool.push(otherEntity);
  const before={acquires,textures,hazards};
  renderer.setFeedbackTextVisible(false);
  assert.equal(root.enabled,false,"already-staged word disappears without another gameplay frame");
  assert.equal(otherEntity.enabled,true,"setter touches no nonword entity");
  assert.equal(renderer.app.renderNextFrame,true,"paused scene requests a redraw, not a tick");
  assert.deepEqual({acquires,textures,hazards},before,"hiding does not restage anything");
  renderer.setFeedbackTextVisible(true);
  assert.equal(root.enabled,true,"true restores the paused word immediately");assert.equal(orders.get(root),order);
  assert.equal(hazards,before.hazards,"restoring does not restage hazards or the scene");
  renderer.setFeedbackTextVisible(false);
  const hiddenBefore={acquires,textures};
  const nextWords=words.map(object=>({...object,id:"new-word",feedback:{...object.feedback,text:"Good"}}));
  renderer.updateSceneObjects(nextWords,model.guidance);
  assert.deepEqual({acquires,textures},hiddenBefore,"hidden frames never acquire glyphs or stage new text textures");
  assert.equal(root.enabled,false);
  renderer.setFeedbackTextVisible(true);
  assert.equal(root.enabled,true);assert.equal(root.name,"new-word");assert.equal(renderer.feedbackPool[0].text,"Good","restore uses latest hidden frame, not the old paused word");
  assert.deepEqual({frames:renderer.frameCount,draws:renderer.drawCount,model:renderer.lastModel},clock,"toggle never advances gameplay/render counters or rebuilds the model");
  renderer.setFeedbackTextVisible(false);renderer.updateSceneObjects([],model.guidance);renderer.setFeedbackTextVisible(true);
  assert.equal(root.enabled,false,"empty latest frame cannot resurrect a word");
  renderer.updateSceneObjects(words,model.guidance);renderer.setFeedbackTextVisible(false);renderer.clearSceneObjects();renderer.setFeedbackTextVisible(true);
  assert.equal(root.enabled,false,"cleared scene cannot resurrect cached words");
  renderer.setFeedbackTextVisible(false);renderer.forgetHostedWorld();renderer.setFeedbackTextVisible(true);
  assert.equal(renderer.feedbackTextFrame.length,0,"host teardown forgets cached words");
  const idle=renderer.createFeedbackGlyph.bind(renderer); // fresh pool roots are inactive until actually staged
  renderer.gameplayLaneRoot=new pc.Entity("fresh-world");assert.equal(idle().root.enabled,false);
  renderer.app=null;renderer.destroy();other.destroy();
  assert.doesNotThrow(()=>renderer.setFeedbackTextVisible(false),"valid calls on destroyed instances are safe no-ops");
  console.log("Feedback text visibility: default, strict input, immediate paused hide/restore, latest hidden frame, stage gate, instance isolation, clear/teardown and unchanged model/clocks passed (source-only).");
}
