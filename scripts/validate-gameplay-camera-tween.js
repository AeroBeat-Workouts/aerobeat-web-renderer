// @ts-check
// p1ril: flat Mixed Boxing<->Flow camera eases (~300 ms, easeInOut) instead of snapping.
// Song time drives the ease; seek/restart/pause land exactly; VR never tweens.
import assert from "node:assert/strict";
import { createAeroPlayCanvasRenderer, defaultGameplayCameraPose } from "../src/index.js";

const pose=(x,y,z,pitch,fov)=>({...structuredClone(defaultGameplayCameraPose),position:{x,y,z},rotationEulerDegrees:{xPitch:pitch,yYaw:0,zRoll:0},projection:{verticalFovDegrees:fov,nearClip:.1,farClip:100}});
const FLOW=pose(0,2,6,-4,50),BOXING=pose(0,1,4,-10,44);

function setup(){
  const renderer=createAeroPlayCanvasRenderer();
  /** @type {{x:number,y:number,z:number,pitch:number,fov:number,arg:unknown}[]} */ const applied=[];
  const camera={fov:0,nearClip:0,farClip:0};
  // @ts-ignore test camera stub
  renderer.cameraEntity={setPosition(x,y,z){applied.push({x,y,z,pitch:NaN,fov:NaN,arg:null});},setEulerAngles(p){applied.at(-1).pitch=p;},camera,getPosition(){return {x:0,y:0,z:0};}};
  renderer.syncEnvironmentAnchor=()=>{};
  const applyPose=renderer.applyPose.bind(renderer);
  renderer.applyPose=(value)=>{applyPose(value);const last=applied.at(-1);last.fov=camera.fov;last.arg=value;};
  renderer.setGameplayCameraPose("flow",FLOW);renderer.setGameplayCameraPose("boxing",BOXING);
  /** Mirrors renderGameplayScene's camera steps for one frame. */
  const frame=(presentation,nowMs)=>{renderer.activeGameplayCameraMode=presentation;renderer.advanceGameplayCameraTween(presentation,nowMs);renderer.applyGameplayCamera({presentation});return applied.at(-1);};
  return {renderer,frame};
}
const near=(actual,expected,message)=>assert.ok(Math.abs(actual-expected)<1e-9,`${message}: ${actual} != ${expected}`);

{ // Start, midpoint and end of a Boxing -> Flow cut at 60 fps.
  const {renderer,frame}=setup();
  let t=1000;for(;t<1100;t+=16)frame("boxing_collider",t);
  const start=frame("boxing_collider",t);
  assert.deepEqual([start.y,start.z,start.pitch,start.fov],[1,4,-10,44],"steady Boxing pose before the cut");
  const cut=t;t+=16;
  const first=frame("flow",t);
  assert.ok(first.y>1&&first.y<1.05&&first.z>4&&first.z<4.1,"first Flow frame starts at the Boxing pose, not a snap");
  assert.equal(renderer.activeGameplayCameraMode,"flow","presentation (gameplay) cuts immediately; only the camera eases");
  const mid=frame("flow",cut+150);
  near(mid.y,1.5,"midpoint y (easeInOut is symmetric)");near(mid.z,5,"midpoint z");near(mid.pitch,-7,"midpoint pitch");near(mid.fov,47,"midpoint fov");
  const sameScratch=frame("flow",cut+166).arg;assert.equal(frame("flow",cut+182).arg,sameScratch,"tween reuses one preallocated pose (no per-frame allocation)");
  const end=frame("flow",cut+300);
  assert.deepEqual([end.y,end.z,end.pitch,end.fov],[2,6,-4,50],"lands exactly on the Flow pose at 300 ms");
  assert.equal(renderer.gameplayCameraTween.active,false);
  const after=frame("flow",cut+316);assert.deepEqual([after.y,after.z],[2,6],"steady Flow pose after the ease");
}
{ // The assembly projects the portrait track against the pending pose before rendering (renderer.applyProductionCameraPose
  // after setting activeGameplayCameraMode). On the cut frame that must see the presented Boxing pose, not a snapped Flow one.
  const {renderer,frame}=setup();
  frame("boxing_collider",0);frame("boxing_collider",16);
  renderer.activeGameplayCameraMode="flow";renderer.applyProductionCameraPose();
  const projected=renderer.gameplayCameraTween.last;
  assert.deepEqual([projected[1],projected[2]],[1,4],"pre-render projection on the cut frame uses the presented Boxing pose");
  const drawn=frame("flow",32);assert.ok(drawn.y>1&&drawn.y<1.05,"the drawn cut frame still starts the ease");
  renderer.resetProductionCameraParallax();
  renderer.activeGameplayCameraMode="boxing_collider";renderer.applyProductionCameraPose();
  assert.deepEqual([renderer.gameplayCameraTween.last[1]],[1],"after a pause/seek settle the projection uses the exact pose");
}
{ // Flow -> Boxing eases the other way.
  const {frame}=setup();
  frame("flow",0);frame("flow",16);
  const cut=16;frame("boxing_lanes",cut+16);
  const mid=frame("boxing_lanes",cut+150);near(mid.y,1.5,"reverse midpoint y");near(mid.z,5,"reverse midpoint z");
  assert.deepEqual([frame("boxing_lanes",cut+300).y,frame("boxing_lanes",cut+316).z],[1,4],"reverse lands on Boxing");
}
{ // Seek, restart and pause land on the exact pose.
  const {renderer,frame}=setup();
  frame("boxing_collider",5000);frame("boxing_collider",5016);
  assert.deepEqual([frame("flow",9000).y,renderer.gameplayCameraTween.active],[2,false],"forward seek across a cut lands exactly");
  frame("flow",9016);
  assert.deepEqual([frame("boxing_collider",0).y,renderer.gameplayCameraTween.active],[1,false],"restart (backward time) lands exactly");
  frame("boxing_collider",16);frame("flow",32);
  assert.equal(renderer.gameplayCameraTween.active,true,"mid-ease");
  const held=frame("flow",32).y;assert.equal(renderer.gameplayCameraTween.active,true,"an equal song timestamp (clock quantum) holds the ease");
  assert.ok(held>1&&held<2);
  // Host pause/seek stop the frame loop, which resets parallax: that lands on the exact pose now.
  renderer.resetProductionCameraParallax();
  assert.equal(renderer.gameplayCameraTween.active,false,"pause settles the ease");
  const last=frame("flow",32);assert.deepEqual([last.y,last.z],[2,6],"paused redraw shows the exact Flow pose");
  frame("boxing_collider",48);assert.equal(renderer.gameplayCameraTween.active,true);
  renderer.resetProductionCameraParallax();
  assert.deepEqual([frame("boxing_collider",60).y,renderer.gameplayCameraTween.active],[1,false],"small seek (frame loop restart) lands exactly, no tween across it");
}
{ // VR: the head drives the camera; no ease ever starts and no flat pose is written.
  const {renderer,frame}=setup();
  frame("boxing_collider",0);frame("boxing_collider",16);
  // @ts-ignore minimal presenting XR state
  renderer.xr={presenting:true};
  frame("boxing_collider",32);
  frame("flow",48);
  assert.equal(renderer.gameplayCameraTween.active,false,"no tween while presenting VR");
  frame("flow",64);assert.equal(renderer.gameplayCameraTween.active,false);
  renderer.xr=null;
  assert.deepEqual([frame("flow",80).y,renderer.gameplayCameraTween.active],[2,false],"leaving VR shows the exact Flow pose");
}
{ // Debug authoring camera never tweens.
  const {renderer,frame}=setup();
  frame("boxing_collider",0);frame("boxing_collider",16);renderer.debugEnabled=true;
  renderer.advanceGameplayCameraTween("flow",32);assert.equal(renderer.gameplayCameraTween.active,false,"debug camera: no tween");
}
console.log("gameplay camera tween: ok");
