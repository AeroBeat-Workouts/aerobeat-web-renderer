// @ts-check
// tjkri: desktop's lane has VR's real length, width and speed, and the sign sits at the same real distance.
import assert from "node:assert/strict";
import { buildGameplaySceneModel, flatLaneGeometry, xrTrackJoinGeometry } from "../src/gameplay-scene-model.js";
import { xrSignBounds } from "../src/transition-sign-component.js";
const floor={radius:1.75,topHeight:0,trackJoin:{bearing:0,width:2.52}},extension=2;
for(const [mode,cell,hit] of /** @type {const} */([["flow",.6,.9],["boxing_collider",.4,.5425]])){
  const join=xrTrackJoinGeometry(floor,{position:{x:0,y:1-1.4/cell,z:hit/cell},yawDegrees:0,scale:1/cell,hitPlaneDistanceM:hit});
  assert.ok(join);
  const flatLane=flatLaneGeometry(cell,hit,1-1.56/cell);
  const base={presentation:mode,nowMs:1000,targets:[],trackExtensionWorldUnits:extension};
  const trackOf=frame=>{const t=buildGameplaySceneModel(/** @type {any} */(frame)).objects.find(o=>o.kind==="track");assert.ok(t);return {far:(t.position.z-36*t.scale.z)*cell,near:(t.position.z+36*t.scale.z)*cell,width:4.2*t.scale.x*cell,y:t.position.y,object:t};};
  const vr=trackOf({...base,xrTrackJoin:{nearZ:join.nearZ,edgeZ:join.edgeZ,floorTopY:join.floorTopY,trackY:join.trackY,joinWidth:join.joinWidthWU,depthWU:join.depthWU}}),flat=trackOf({...base,flatLane});
  assert.ok(Math.abs(vr.far-flat.far)<1e-9,`${mode} far end ${vr.far} vs ${flat.far}`);
  assert.ok(Math.abs(vr.width-flat.width)<1e-9,`${mode} width`);
  assert.ok(Math.abs(flat.near-extension*cell)<1e-9,`${mode} keeps its near extension`);
  assert.equal(flat.y,flatLane.trackY);
  const sign=t=>xrSignBounds({farZ:t.object.position.z-36*t.object.scale.z,surfaceY:t.y});
  assert.ok(Math.abs(sign(vr).z-sign(flat).z)*cell<1e-9&&Math.abs(sign(vr).scale-sign(flat).scale)<1e-9,`${mode} sign place and size`);
  assert.throws(()=>buildGameplaySceneModel(/** @type {any} */({...base,flatLane:{...flatLane,farWU:0}})),/flat lane/);
}
const old=buildGameplaySceneModel({presentation:"flow",nowMs:1000,targets:[]}).objects.find(o=>o.kind==="track");
assert.ok(old&&old.scale.z===1&&old.position.z===-32&&Math.abs(old.position.y+.8)<1e-9,"no flat lane: canonical track unchanged");
console.log("PASS desktop lane, width and sign match VR in metres (Flow and Boxing)");
