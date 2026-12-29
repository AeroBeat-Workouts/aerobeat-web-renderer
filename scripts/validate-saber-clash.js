// @ts-check
// eixjv: segment closest points, clash hysteresis and the pooled looping spark emitter driven by real staging.
// Source-only (NullGraphicsDevice): proves geometry, state and reuse, not GPU rendering, VR visibility or rumble feel.
import assert from "node:assert/strict";
import * as pc from "playcanvas";
import { createEquipmentConfigIdentity, equipmentEulerDegreesToQuaternion, saberCapsuleGeometry } from "@aerobeat/web-contracts/equipment-pose-contracts";
import { createAeroPlayCanvasRenderer } from "../src/index.js";
import { buildBurstParticleGeometry, burstParticleLoopSeconds, burstParticleShaderSource, SABER_CLASH_SPARKS } from "../src/burst-particles.js";
import { closestPointsBetweenSegments, nextSaberClashActive, SABER_CLASH_ENTER_MARGIN, SABER_CLASH_RELEASE_MARGIN, SABER_HALO_RADIUS } from "../src/saber-clash.js";

const near=(a,b,message,epsilon=1e-9)=>assert.ok(Math.abs(a-b)<=epsilon,`${message}: ${a} != ${b}`);
const v=(x,y,z)=>new pc.Vec3(x,y,z);
const outA=new pc.Vec3(),outB=new pc.Vec3();

// --- Segment distance ---
{
  // Crossing: X-axis segment and Z-axis segment offset 0.3 in Y meet above the origin.
  near(closestPointsBetweenSegments(v(-1,0,0),v(1,0,0),v(0,.3,-1),v(0,.3,1),outA,outB),.3,"crossing distance");
  near(outA.x,0,"crossing point on A");near(outB.z,0,"crossing point on B");near(outB.y,.3,"crossing B y");
  near(closestPointsBetweenSegments(v(-1,0,0),v(1,0,0),v(0,-1,0),v(0,1,0),outA,outB),0,"intersecting distance");
  // Parallel, overlapping and non-overlapping.
  near(closestPointsBetweenSegments(v(0,0,0),v(1,0,0),v(.5,.2,0),v(1.5,.2,0),outA,outB),.2,"parallel overlapping");
  near(closestPointsBetweenSegments(v(0,0,0),v(1,0,0),v(2,0,0),v(3,0,0),outA,outB),1,"collinear apart");
  near(outA.x,1,"collinear A clamps to its end");near(outB.x,2,"collinear B clamps to its start");
  near(closestPointsBetweenSegments(v(0,0,0),v(1,0,0),v(1,.1,0),v(0,.1,0),outA,outB),.1,"antiparallel");
  // Apart: endpoints clamp.
  near(closestPointsBetweenSegments(v(0,0,0),v(1,0,0),v(2,1,0),v(2,2,0),outA,outB),Math.hypot(1,1),"apart clamps both");
  near(outA.x,1,"apart A end");near(outB.y,1,"apart B start");
  // Degenerate point segments.
  near(closestPointsBetweenSegments(v(0,0,0),v(0,0,0),v(0,1,0),v(0,1,0),outA,outB),1,"two points");
  near(closestPointsBetweenSegments(v(.5,.5,0),v(.5,.5,0),v(0,0,0),v(1,0,0),outA,outB),.5,"point to segment");
}
// --- Hysteresis ---
{
  const touch=2*SABER_HALO_RADIUS;
  assert.equal(nextSaberClashActive(false,touch+SABER_CLASH_ENTER_MARGIN-1e-4,1),true,"enters below the enter threshold");
  assert.equal(nextSaberClashActive(false,touch+SABER_CLASH_ENTER_MARGIN+1e-4,1),false,"inactive just above the enter threshold");
  assert.equal(nextSaberClashActive(true,touch+SABER_CLASH_ENTER_MARGIN+1e-4,1),true,"holds inside the hysteresis band");
  assert.equal(nextSaberClashActive(true,touch+SABER_CLASH_RELEASE_MARGIN-1e-4,1),true,"holds until the release threshold");
  assert.equal(nextSaberClashActive(true,touch+SABER_CLASH_RELEASE_MARGIN+1e-4,1),false,"releases above it");
  assert.equal(nextSaberClashActive(false,2*(touch+SABER_CLASH_ENTER_MARGIN)-1e-4,2),true,"halo and margin scale with the pose");
  assert.equal(nextSaberClashActive(false,2*(touch+SABER_CLASH_ENTER_MARGIN)+1e-4,2),false,"scaled enter threshold");
  assert.equal(nextSaberClashActive(true,.5*(touch+SABER_CLASH_RELEASE_MARGIN)+1e-4,.5),false,"scaled release threshold");
  assert.equal(nextSaberClashActive(true,Number.NaN,1),false,"nonfinite distance is inactive");
}
// --- Spark mesh ---
{
  const geometry=buildBurstParticleGeometry(SABER_CLASH_SPARKS);
  assert.equal(geometry.quadCount,40,"~40 spark quads");assert.equal(geometry.vertexCount,160);
  for(let q=0;q<40;q++){const phase=geometry.params[q*16+2];assert.ok(phase>=0&&phase<1,"per-particle loop phase in [0,1)");}
  const source=burstParticleShaderSource(SABER_CLASH_SPARKS).vertexGLSL;
  assert.match(source,/uniform float u_time;/u);assert.match(source,/fract\(u_time\*/u,"t = fract(u_time*rate + phase)");
  near(burstParticleLoopSeconds(SABER_CLASH_SPARKS,0),0,"loop time at 0");
  {const period=1/SABER_CLASH_SPARKS.rate,wrapped=burstParticleLoopSeconds(SABER_CLASH_SPARKS,3_600_000+140);assert.ok(wrapped>=0&&wrapped<period,"long-song loop time stays within one period");near(wrapped,(3600.14%period),"long-song wrap",1e-9);near(burstParticleLoopSeconds(SABER_CLASH_SPARKS,280*1000+140),.14,"exact period multiple",1e-6);}
}

// --- Facade: both Flow sabers staged through real stageGameplayEquipment ---
const configIdentity=createEquipmentConfigIdentity({schema:"aerobeat/equipment_config_identity",version:1,algorithm:"sha256",value:"1".repeat(64)});
const flow=(role,anchor,euler,scale=1)=>({role,mode:"flow",anchor,scale,orientation:equipmentEulerDegreesToQuaternion(euler),geometryIdentity:saberCapsuleGeometry.identity,configIdentity});
{
  const canvas={id:"saber-clash",width:64,height:64,style:{},addEventListener(){},removeEventListener(){}};
  const device=new pc.NullGraphicsDevice(/** @type {never} */(canvas));
  const app=new pc.AppBase(/** @type {never} */(canvas));
  app.init({graphicsDevice:device,componentSystems:[pc.RenderComponentSystem,pc.CameraComponentSystem],resourceHandlers:[]});
  const camera=new pc.Entity("camera",app);camera.addComponent("camera");app.root.addChild(camera);
  const renderer=createAeroPlayCanvasRenderer();
  renderer.app=app;renderer.canvas=canvas;renderer.cameraEntity=camera;
  renderer.gameplayAssetLoader.describe=()=>/** @type {never} */({state:"fallback"});
  renderer.createGameplayLayers();
  const emitter=renderer.saberClashEmitter;
  assert.ok(emitter,"spark emitter exists at load");assert.equal(emitter.entity.enabled,false,"idle at load");
  assert.equal(emitter.entity.render.meshInstances.length,1,"one draw");assert.equal(emitter.meshInstance.cull,false);
  assert.equal(emitter.meshInstance.mesh.vertexBuffer.numVertices,160);
  const parameter=()=>emitter.meshInstance.parameters.u_time;
  const stage=(records)=>renderer.stageGameplayEquipment(records,null,true);
  // Crossing: left blade points +X from x=-0.4 (presentation), right blade points -Z through it. Judge x = presentation x + 1.5.
  const leftCross=flow("left_wrist",{x:1.1,y:1,z:0},{x:0,y:0,z:0});
  const rightCross=flow("right_wrist",{x:1.5,y:1,z:-.4},{x:0,y:-90,z:0});
  stage([leftCross,rightCross]);
  assert.equal(renderer.saberClashActive(),true,"clash tracked outside VR (rumble state)");assert.equal(emitter.entity.enabled,false,"no sparks unless presenting in XR");
  renderer.xr=/** @type {never} */({presenting:true});stage([leftCross,rightCross]);
  const leftRoot=renderer.equipmentPoseRoots.get("left_wrist"),rightRoot=renderer.equipmentPoseRoots.get("right_wrist");
  const leftTip=leftRoot.getWorldTransform().transformPoint(v(.75,0,0),new pc.Vec3()),rightTip=rightRoot.getWorldTransform().transformPoint(v(.75,0,0),new pc.Vec3());
  near(leftTip.x,.35,"left blade tip world x",1e-6);near(rightTip.z,.35,"right blade tip world z",1e-6);
  assert.equal(renderer.saberClashActive(),true,"crossing blades clash");
  const clash=renderer.describe().equipment.saberClash;
  assert.equal(clash.active,true);near(clash.x,0,"clash midpoint x",1e-6);near(clash.y,1,"clash midpoint y",1e-6);near(clash.z,0,"clash midpoint z",1e-6);
  assert.equal(emitter.entity.enabled,true,"emitter enabled while clashing");
  const position=emitter.entity.getPosition();near(position.x,0,"emitter at midpoint x",1e-6);near(position.y,1,"emitter at midpoint y",1e-6);near(position.z,0,"emitter at midpoint z",1e-6);
  assert.equal(typeof parameter().data,"number","time uniform is a number");
  const firstParameter=parameter(),stateRecord=renderer.saberClash,scratch=renderer.saberClashScratch;
  // Hysteresis through staging: lift the right blade just past the enter threshold, still held; past release, off.
  const touch=2*SABER_HALO_RADIUS;
  stage([leftCross,flow("right_wrist",{x:1.5,y:1+touch+.015,z:-.4},{x:0,y:-90,z:0})]);
  assert.equal(renderer.saberClashActive(),true,"held inside the hysteresis band");
  stage([leftCross,flow("right_wrist",{x:1.5,y:1+touch+.025,z:-.4},{x:0,y:-90,z:0})]);
  assert.equal(renderer.saberClashActive(),false,"released past the release margin");assert.equal(emitter.entity.enabled,false,"emitter disabled after release");
  stage([leftCross,flow("right_wrist",{x:1.5,y:1+touch+.015,z:-.4},{x:0,y:-90,z:0})]);
  assert.equal(renderer.saberClashActive(),false,"does not re-enter inside the band");
  // Parallel but apart.
  stage([leftCross,flow("right_wrist",{x:1.1,y:1.3,z:0},{x:0,y:0,z:0})]);
  assert.equal(renderer.saberClashActive(),false,"parallel blades 0.3 apart do not clash");
  // Parallel and touching.
  stage([leftCross,flow("right_wrist",{x:1.1,y:1+touch,z:0},{x:0,y:0,z:0})]);
  assert.equal(renderer.saberClashActive(),true,"parallel blades with touching halos clash");assert.equal(emitter.entity.enabled,true);
  // Hilts only (blade segment starts at x=0.18): crossing below 0.18 is not a blade clash.
  stage([flow("left_wrist",{x:1.5,y:1,z:0},{x:0,y:0,z:0}),flow("right_wrist",{x:1.6,y:1,z:-.1},{x:0,y:90,z:0})]);
  assert.equal(renderer.saberClashActive(),false,"hilt overlap is not a blade clash");
  // One saber only, or gloves: never clashing.
  stage([leftCross,rightCross]);assert.equal(renderer.saberClashActive(),true);
  stage([leftCross]);assert.equal(renderer.saberClashActive(),false,"one saber cannot clash");assert.equal(emitter.entity.enabled,false);
  stage([leftCross,rightCross]);assert.equal(renderer.saberClashActive(),true);
  stage([{...leftCross,mode:"boxing"},{...rightCross,mode:"boxing"}]);assert.equal(renderer.saberClashActive(),false,"gloves never clash");
  stage([leftCross,rightCross]);assert.equal(renderer.saberClashActive(),true);
  renderer.clearOverlayEntities();assert.equal(renderer.saberClashActive(),false,"clearing equipment clears the clash");assert.equal(emitter.entity.enabled,false);
  // Time uniform follows the frame clock; no new records.
  renderer.lastModel=/** @type {never} */({nowMs:1140});stage([leftCross,rightCross]);
  near(parameter().data,burstParticleLoopSeconds(SABER_CLASH_SPARKS,1140),"u_time from frame nowMs",1e-12);
  assert.equal(parameter(),firstParameter,"uniform record reused");assert.equal(renderer.saberClash,stateRecord,"clash state object reused");assert.equal(renderer.saberClashScratch,scratch,"scratch reused");
  assert.equal(renderer.saberClashEmitter,emitter,"single emitter");
  // cg4q6: the glow material is rebuilt only for a new colour or alpha, or when the material itself is new.
  {
    const key="equipment/flow-saber-v1:left_wrist",updated=[],update=pc.ShaderMaterial.prototype.update;
    pc.ShaderMaterial.prototype.update=function(){updated.push(this);update.call(this);};
    try{
      const glow=()=>renderer.equipmentPools.get(key).find((entity)=>entity.name==="equipment-left_wrist-glow");
      const material=()=>renderer.entityMaterials.get(glow());
      const acquire=(color,alpha)=>{updated.length=0;renderer.acquireSaberGlow(key,"left_wrist",color,alpha);return updated.filter((entry)=>entry===material()).length;};
      stage([leftCross]);
      const first=material();
      acquire("#2693FF",1);
      assert.equal(acquire("#2693FF",1),0,"unchanged colour and alpha: no material.update()");
      assert.equal(acquire("#FF4B4B",1),1,"new colour updates once");
      assert.equal(acquire("#FF4B4B",.5),1,"new alpha updates once");
      assert.equal(acquire("#FF4B4B",.5),0,"and is then unchanged");
      assert.equal(material(),first,"same material throughout");
      renderer.destroyEquipmentPools();updated.length=0;stage([leftCross]);
      const recreated=material();
      assert.notEqual(recreated,first,"pool destruction recreates the glow material");
      assert.equal(updated.filter((entry)=>entry===recreated).length,1,"the recreated material is updated once");
      assert.ok(recreated.getParameter("u_haloColor")&&recreated.getParameter("u_haloGain"),"and has its parameters");
      updated.length=0;stage([leftCross]);assert.equal(updated.length,0,"restaging it is unchanged");
      // The very colour and alpha the destroyed material had must not count as applied to the new one.
      const applied=renderer.haloInputs.get(recreated);
      renderer.destroyEquipmentPools();stage([leftCross]);
      assert.deepEqual(renderer.haloInputs.get(material()),applied,"same inputs as before");
      assert.equal(updated.filter((entry)=>entry===material()).length,1,"and still updated");
    }finally{pc.ShaderMaterial.prototype.update=update;}
  }
  // cg4q6: the two hands' interleave decision from the facade's own pooled entities and camera.
  camera.setPosition(0,1,5);stage([flow("left_wrist",{x:1.16,y:.66,z:0},{x:0,y:0,z:45}),flow("right_wrist",{x:1.84,y:.66,z:0},{x:0,y:0,z:135})]);assert.equal(renderer.equipmentHandsMayInterleave(),true,"sabers crossed at one depth may interleave");
  stage([leftCross,flow("right_wrist",{x:2.6,y:1,z:0},{x:0,y:0,z:0})]);assert.equal(renderer.equipmentHandsMayInterleave(),false,"sabers apart stay merged");
  stage([leftCross]);assert.equal(renderer.equipmentHandsMayInterleave(),false,"one hand stays merged");
  renderer.destroySaberClashEmitter();assert.equal(renderer.saberClashEmitter,null);assert.equal(renderer.saberClashActive(),false);
  renderer.xr=null;renderer.app=null;app.root.destroy();
}
console.log("Saber clash: segment closest points (crossing/parallel/apart/degenerate), hysteresis, 40-spark looping emitter at the blade midpoint via real staging, enable/disable, saberClashActive(), describe().equipment.saberClash and the glow-material update cache passed (source-only; no GPU/VR/rumble claim).");
