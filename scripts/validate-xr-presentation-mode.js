// Source-only real-facade-method fixture. Engine/WebXR session boundaries are synthetic;
// this is not browser compositor, passthrough, IWER or headset acceptance.
import assert from "node:assert/strict";
import * as pc from "playcanvas";
import { createAeroPlayCanvasRenderer } from "../src/index.js";

const rig={position:{x:0,y:0,z:0},yawDegrees:0,scale:1};
function fixture({hosted=false,type=pc.XRTYPE_VR,blend="opaque",available=true,startError=null,deferred=false}={}){
  const renderer=createAeroPlayCanvasRenderer(),requests=[],xr=new pc.EventHandler();
  Object.assign(xr,{supported:true,active:hosted,type:hosted?type:null,session:hosted?{environmentBlendMode:blend}:null,isAvailable(mode){requests.push(["available",mode]);return available;},end(callback){requests.push(["end"]);this.active=false;this.fire("end");callback?.();}});
  const app={xr,systems:{list:[]},requestAnimationFrame(){},root:null};
  app.root=new pc.Entity("root",app);
  const camera=new pc.Entity("camera",app);app.root.addChild(camera);
  let complete;
  camera.camera={layers:[],clearColor:new pc.Color(.2,.3,.4,.7),startXr(mode,space,{callback}){requests.push(["start",mode,space]);complete=()=>{if(!startError){xr.active=true;xr.type=type;xr.session={environmentBlendMode:blend};}callback(startError);};if(!deferred)complete();}};
  renderer.app=app;renderer.cameraEntity=camera;
  // No graphics device in this source fixture: retain the real session/clear/rig/listener
  // methods, but exclude unrelated GL warmup and production-camera sizing.
  renderer.applyXrPerformance=()=>{};renderer.applySize=()=>{};renderer.resetProductionCameraParallax=()=>{};
  if(hosted){renderer.hosted={rig:app.root,parked:false};renderer.hostedWorldRoot=new pc.Entity("world",app);}
  return{renderer,xr,app,camera,requests,complete:()=>complete(),options:{rig,onFrame(){}}};
}
{
  const f=fixture();assert.equal(f.renderer.isXrAvailable(),true);assert.equal(f.requests.at(-1)[1],pc.XRTYPE_VR);
  assert.equal(f.renderer.isXrAvailable("ar"),true);assert.equal(f.requests.at(-1)[1],pc.XRTYPE_AR);
  for(const bad of[null,"immersive-ar","AR",false,0,{}]){assert.throws(()=>f.renderer.isXrAvailable(bad),/xr_mode_invalid/);await assert.rejects(f.renderer.startXrPresentation({...f.options,mode:bad}),/xr_mode_invalid/);}
  await f.renderer.startXrPresentation(f.options);assert.equal(f.requests.find(r=>r[0]==="start")[1],pc.XRTYPE_VR);assert.equal(f.renderer.describe().xr.effectiveMode,"vr");assert.equal(f.camera.camera.clearColor.a,1);await f.renderer.endXrPresentation();assert.equal(f.renderer.describe().xr.effectiveMode,null);
}
{
  const f=fixture({type:pc.XRTYPE_AR,blend:"alpha-blend",deferred:true}),original=f.camera.camera.clearColor.clone();
  const pending=f.renderer.startXrPresentation({...f.options,mode:"ar"});assert.equal(f.renderer.describe().xr.requestedMode,"ar");assert.equal(f.renderer.describe().xr.effectiveMode,null);
  f.complete();await pending;assert.equal(f.requests.find(r=>r[0]==="start")[1],pc.XRTYPE_AR);
  assert.equal(f.renderer.describe().xr.environmentBlendMode,"alpha-blend");assert.equal(f.renderer.describe().xr.effectiveMode,"ar");assert.deepEqual(f.camera.camera.clearColor,new pc.Color(0,0,0,0));
  f.renderer.applyClearColor();assert.equal(f.camera.camera.clearColor.a,0);
  let frames=0;f.renderer.xr.onFrame=()=>frames++;f.xr.fire("update",{});assert.equal(frames,1);
  await f.renderer.endXrPresentation();assert.deepEqual(f.camera.camera.clearColor,original);f.xr.fire("update",{});assert.equal(frames,1);assert.equal(f.camera.parent,f.app.root);assert.equal(f.renderer.xr,null);
}
{
  const f=fixture({hosted:true});await f.renderer.startXrPresentation(f.options);assert.equal(f.renderer.describe().xr.effectiveMode,"vr");await f.renderer.endXrPresentation();assert.equal(f.xr.active,false,"explicit hosted VR end retains legacy host-session ending contract");assert.deepEqual(f.requests,[["end"]]);
}
{
  const f=fixture({hosted:true,type:pc.XRTYPE_AR,blend:"alpha-blend"});await assert.rejects(f.renderer.startXrPresentation(f.options),/xr_mode_mismatch/);assert.equal(f.renderer.xr,null);assert.equal(f.xr.active,true);
}
{
  const f=fixture();let attempts=0;const start=f.camera.camera.startXr;f.camera.camera.startXr=(mode,space,options)=>{if(++attempts===1){assert.equal(space,pc.XRSPACE_LOCALFLOOR);options.callback(new Error("floor unavailable"));}else{assert.equal(space,pc.XRSPACE_LOCAL);start(mode,space,options);}};
  await f.renderer.startXrPresentation(f.options);assert.equal(attempts,2,"existing VR reference-space fallback remains intact");await f.renderer.endXrPresentation();
}
for(const hosted of[false,true])for(const [type,blend,error] of[[pc.XRTYPE_VR,"opaque","xr_mode_mismatch"],[pc.XRTYPE_AR,"opaque","xr_ar_blend_unsupported"],[pc.XRTYPE_AR,"additive","xr_ar_blend_unsupported"]]){
  const f=fixture({hosted,type,blend}),original=f.camera.camera.clearColor.clone(),parent=f.camera.parent;
  await assert.rejects(f.renderer.startXrPresentation({...f.options,mode:"ar"}),new RegExp(error));
  assert.equal(f.renderer.xr,null);assert.deepEqual(f.camera.camera.clearColor,original);assert.equal(f.camera.parent,parent);
  assert.equal(f.requests.filter(r=>r[0]==="start").length,hosted?0:1);assert.equal(f.requests.filter(r=>r[0]==="end").length,hosted?0:1);if(hosted)assert.equal(f.xr.active,true);
}
for(const mode of["vr","ar"]){
  const f=fixture({hosted:true,type:mode==="ar"?pc.XRTYPE_AR:pc.XRTYPE_VR,blend:mode==="ar"?"alpha-blend":"opaque"}),original=f.camera.camera.clearColor.clone();
  await assert.rejects(f.renderer.startXrPresentation({...f.options,mode,rig:{...rig,scale:0}}),/xr_rig_invalid/);assert.equal(f.renderer.xr,null,"invalid hosted rig cannot retain a joined state");assert.equal(f.xr.active,true);assert.equal(f.requests.length,0);assert.deepEqual(f.camera.camera.clearColor,original);
}
{
  const f=fixture({type:pc.XRTYPE_AR}),original=f.camera.camera.clearColor.clone();f.camera.camera.startXr=()=>{throw new Error("synchronous start failure");};
  await assert.rejects(f.renderer.startXrPresentation({...f.options,mode:"ar"}),/synchronous start failure/);assert.equal(f.renderer.xr,null);assert.deepEqual(f.camera.camera.clearColor,original);assert.equal(f.camera.parent,f.app.root);
}
{
  const f=fixture({available:false});await assert.rejects(f.renderer.startXrPresentation({...f.options,mode:"ar"}),/xr_unavailable/);assert.equal(f.renderer.xr,null);assert.equal(f.requests.some(r=>r[0]==="start"),false);
}
{
  const f=fixture({type:pc.XRTYPE_AR,startError:new Error("permission denied")}),original=f.camera.camera.clearColor.clone();
  await assert.rejects(f.renderer.startXrPresentation({...f.options,mode:"ar"}),/permission denied/);assert.equal(f.requests.filter(r=>r[0]==="start").length,1,"AR must not retry a rejected session");assert.equal(f.renderer.xr,null);assert.deepEqual(f.camera.camera.clearColor,original);
}
{
  const f=fixture({type:pc.XRTYPE_AR,blend:"alpha-blend",hosted:true}),original=f.camera.camera.clearColor.clone();
  await f.renderer.startXrPresentation({...f.options,mode:"ar"});f.renderer.applyClearColor();assert.deepEqual(f.camera.camera.clearColor,original,"host camera clear belongs to host even when opaque");assert.equal(f.renderer.describe().xr.cameraClearAlpha,.7);
  f.camera.camera.clearColor.a=0;assert.equal(f.renderer.describe().xr.cameraClearAlpha,0);await f.renderer.endXrPresentation();assert.equal(f.xr.active,true);assert.equal(f.requests.length,0,"joining/leaving hosted XR never requests/ends host session");
}
{
  const f=fixture({deferred:true,type:pc.XRTYPE_AR,blend:"alpha-blend"}),original=f.camera.camera.clearColor.clone();
  const pending=f.renderer.startXrPresentation({...f.options,mode:"ar"});const rejection=assert.rejects(pending,/xr_start_cancelled/);await f.renderer.endXrPresentation();await rejection;assert.equal(f.renderer.xr,null);assert.deepEqual(f.camera.camera.clearColor,original);
}
{
  const f=fixture({type:pc.XRTYPE_AR,blend:"alpha-blend"}),original=f.camera.camera.clearColor.clone();
  await f.renderer.startXrPresentation({...f.options,mode:"ar"});
  f.renderer.clear({color:[1,1,1,1]});assert.deepEqual(f.camera.camera.clearColor,new pc.Color(0,0,0,0),"clear cannot make private AR opaque");
  // Exercise detach while native end completion is asynchronous.
  let finishEnd;f.xr.end=(callback)=>{finishEnd=()=>{f.xr.active=false;f.xr.fire("end");callback?.();};};
  f.renderer.detach();assert.deepEqual(f.camera.camera.clearColor,original);assert.equal(f.renderer.xr,null);assert.equal(f.renderer.app,null);finishEnd();assert.deepEqual(f.camera.camera.clearColor,original);
}
console.log("XR presentation-mode source fixture passed: VR default, strict modes, AR support/blend/type rejection, actual state, clear restoration, hosted ownership and cancellation. No compositor/device acceptance claimed.");
