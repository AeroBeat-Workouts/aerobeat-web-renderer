// @ts-check
// r9y3j: bomb explosion model emission, strict frame validation, the 4-slot prebuilt pool and its static mesh.
// Source-only (NullGraphicsDevice): proves structure and per-frame reuse, not GPU rendering or VR visibility.
import assert from "node:assert/strict";
import * as pc from "playcanvas";
import { BOMB_EXPLOSION_MAX_ENTRIES, BOMB_EXPLOSION_MS, buildGameplaySceneModel, createAeroPlayCanvasRenderer, timestampToWorldZ } from "../src/index.js";
import { BOMB_EXPLOSION_PARTICLES, buildBurstParticleGeometry, burstParticleShaderSource } from "../src/burst-particles.js";

const near=(a,b,message)=>assert.ok(Math.abs(a-b)<1e-9,`${message}: ${a} != ${b}`);
const explosions=(model)=>model.objects.filter((object)=>object.kind==="bomb_explosion");
const bomb=(id,cell,beatCenterMs)=>({id,kind:"bomb",hand:"neutral",family:"bomb",cell,cells:[],lane:null,beatCenterMs});

// --- Model: constant, timing window, position, cap and strict validation ---
assert.equal(BOMB_EXPLOSION_MS,650,"burst lasts about 650 ms");
assert.equal(BOMB_EXPLOSION_MAX_ENTRIES,4,"at most four bursts");
{
  const entry={eventId:"b1",atMs:1000,cell:5,beatCenterMs:1040};
  const at=(nowMs)=>explosions(buildGameplaySceneModel({presentation:"flow",nowMs,targets:[],bombExplosions:[entry]}));
  assert.equal(at(999).length,0,"nothing before contact");
  assert.equal(at(1000).length,1,"present at contact (elapsed 0)");
  assert.equal(at(1000+BOMB_EXPLOSION_MS).length,1,"present at the window end");
  assert.equal(at(1001+BOMB_EXPLOSION_MS).length,0,"gone after the window");
  const [object]=at(1300);
  assert.equal(object.aftermath.elapsedMs,300,"carries elapsed ms");
  assert.equal(object.aftermath.durationMs,BOMB_EXPLOSION_MS);
  assert.equal(object.aftermath.eventId,"b1");
  assert.equal(object.id,"bomb-explosion:b1");
  assert.equal(explosions(buildGameplaySceneModel({presentation:"flow",nowMs:1000,targets:[]})).length,0,"absent field means none");
}
// Position equals the bomb icon drawn at the contact moment, in flat Flow, VR Flow rows and Boxing grid.
for(const [label,extra] of [["flat flow",{presentation:"flow"}],["VR flow rows",{presentation:"flow",flowRowY:[1.6,1.1,.55]}],["boxing grid",{presentation:"boxing_spatial_grid"}]]){
  for(const [cell,beatCenterMs,atMs] of [[0,2000,1950],[6,2000,2000],[11,3000,3060]]){
    const live=buildGameplaySceneModel({...extra,nowMs:atMs,targets:[bomb("bomb-a",cell,beatCenterMs)]});
    const icon=live.objects.find((object)=>object.kind==="icon"&&object.targetId==="bomb-a");
    assert.ok(icon,`${label}: bomb icon drawn at contact`);
    const later=buildGameplaySceneModel({...extra,nowMs:atMs+200,targets:[],bombExplosions:[{eventId:"e",atMs,cell,beatCenterMs}]});
    const [object]=explosions(later);
    near(object.position.x,icon.position.x,`${label} cell ${cell}: x`);near(object.position.y,icon.position.y,`${label} cell ${cell}: y`);near(object.position.z,icon.position.z,`${label} cell ${cell}: z`);
    near(object.position.z,timestampToWorldZ(beatCenterMs,atMs),`${label}: z is the bomb's timeline z at atMs`);
  }
}
{
  const list=Array.from({length:4},(_,index)=>({eventId:`b${index}`,atMs:100*index,cell:index,beatCenterMs:100*index}));
  assert.equal(explosions(buildGameplaySceneModel({presentation:"flow",nowMs:400,targets:[],bombExplosions:list})).length,4,"four concurrent bursts");
  const invalid=[
    [...list,{eventId:"b4",atMs:0,cell:0,beatCenterMs:0}],
    [{eventId:"x",atMs:0,cell:0}],
    [{eventId:"x",atMs:0,cell:0,beatCenterMs:0,extra:1}],
    [{eventId:"",atMs:0,cell:0,beatCenterMs:0}],
    [{eventId:"x",atMs:-1,cell:0,beatCenterMs:0}],
    [{eventId:"x",atMs:Number.NaN,cell:0,beatCenterMs:0}],
    [{eventId:"x",atMs:0,cell:12,beatCenterMs:0}],
    [{eventId:"x",atMs:0,cell:1.5,beatCenterMs:0}],
    [{eventId:"x",atMs:0,cell:0,beatCenterMs:Infinity}],
    [{eventId:"x",atMs:0,cell:0,beatCenterMs:0},{eventId:"x",atMs:1,cell:1,beatCenterMs:1}],
    [null],"nope",{length:0}
  ];
  for(const value of invalid)assert.throws(()=>buildGameplaySceneModel({presentation:"flow",nowMs:0,targets:[],bombExplosions:/** @type {never} */(value)}),TypeError,`rejects ${JSON.stringify(value)}`);
  const getter={eventId:"x",atMs:0,cell:0,get beatCenterMs(){return 0;}};
  assert.throws(()=>buildGameplaySceneModel({presentation:"flow",nowMs:0,targets:[],bombExplosions:[getter]}),TypeError,"rejects accessors");
}

// --- Static mesh: 64 deterministic camera-facing quads, one draw ---
{
  const geometry=buildBurstParticleGeometry(BOMB_EXPLOSION_PARTICLES),again=buildBurstParticleGeometry(BOMB_EXPLOSION_PARTICLES);
  assert.equal(geometry.quadCount,64,"64 particle quads (60 sparks + 4 flash)");
  assert.equal(geometry.vertexCount,256,"4 vertices per quad");
  assert.equal(geometry.indices.length,64*6,"two triangles per quad");
  assert.deepEqual([...geometry.directions],[...again.directions],"fixed seed: deterministic directions");
  assert.deepEqual([...geometry.params],[...again.params],"fixed seed: deterministic speed/size/life");
  for(let v=0;v<BOMB_EXPLOSION_PARTICLES.count*4;v++)assert.ok(Math.abs(Math.hypot(geometry.directions[v*3],geometry.directions[v*3+1],geometry.directions[v*3+2])-1)<1e-6,"unit spark direction (float32)");
  const source=burstParticleShaderSource(BOMB_EXPLOSION_PARTICLES);
  assert.match(source.vertexGLSL,/uniform float u_elapsed;/u,"one float time uniform");
  // GPU regression (Cookie IWER, Quest 3 emulation): the first 4.5-11 cm sparks and squared fades were drawn but invisible.
  assert.ok(BOMB_EXPLOSION_PARTICLES.size[0]>=.1&&BOMB_EXPLOSION_PARTICLES.flashSize[0]>=.4,"sparks and flash are large enough to read in a headset");
  assert.doesNotMatch(source.fragmentGLSL,/discard/u,"no discard in the particle fragment shader");
  assert.match(source.vertexGLSL,/matrix_view\*/u,"billboard in view space (per XR eye)");
  assert.ok(source.vertexGLSL.includes("length(matrix_model[0].xyz)*length(matrix_view[0].xyz)"),"quad size converted to eye units (scaled XR rig)");
  assert.match(source.vertexGLSL,/length\(matrix_model\[0\]\.xyz\)\*length\(matrix_view\[0\]\.xyz\)/u,"quad size converted to eye units (scaled XR rig)");
}

// --- Facade: pool of 4 built at load, per-frame slot reuse, diagnostics ---
{
  const canvas={id:"bomb-explosion",width:64,height:64,style:{},addEventListener(){},removeEventListener(){}};
  const device=new pc.NullGraphicsDevice(/** @type {never} */(canvas));
  const app=new pc.AppBase(/** @type {never} */(canvas));
  app.init({graphicsDevice:device,componentSystems:[pc.RenderComponentSystem,pc.CameraComponentSystem],resourceHandlers:[]});
  const camera=new pc.Entity("camera",app);camera.addComponent("camera");app.root.addChild(camera);
  const renderer=createAeroPlayCanvasRenderer();
  renderer.app=app;renderer.canvas=canvas;renderer.cameraEntity=camera;
  renderer.createGameplayLayers();
  const pool=renderer.bombExplosionPool;
  assert.equal(pool.length,4,"four burst slots exist right after layer creation (load), before any frame");
  assert.ok(renderer.hazardGlowEntity,"hazard vignette exists at load, not lazily");
  const glowMesh=renderer.hazardGlowEntity.render.meshInstances[0];
  assert.equal(glowMesh.cull,false,"vignette is never frustum-culled (XR eyes)");
  assert.deepEqual(renderer.hazardGlowEntity.render.layers,[renderer.gameplayHazardGlowLayer.id],"vignette stays on the hazard glow layer");
  assert.ok(renderer.gameplayLayerIds().includes(renderer.gameplayHazardGlowLayer.id),"XR/hosted camera layer list includes the vignette layer");
  const mesh=pool[0].meshInstance.mesh,material=pool[0].meshInstance.material;
  assert.equal(mesh.vertexBuffer.numVertices,256,"static mesh vertex count");
  assert.equal(mesh.primitive[0].count,384,"one indexed draw of 64 quads");
  for(const slot of pool){
    assert.equal(slot.entity.enabled,false,"idle at load");
    assert.equal(slot.entity.render.meshInstances.length,1,"one draw per burst");
    assert.equal(slot.meshInstance.mesh,mesh,"slots share the prebuilt mesh");assert.equal(slot.meshInstance.material,material,"slots share one material/program");
    assert.equal(slot.meshInstance.cull,false,"particles leave the AABB: unculled");
    assert.deepEqual(slot.entity.render.layers,[renderer.gameplayTargetLayer.id]);
  }
  assert.equal(material.blendType,pc.BLEND_PREMULTIPLIED);assert.equal(material.depthWrite,false);assert.equal(material.depthTest,true);assert.equal(material.cull,pc.CULLFACE_NONE);
  const identities=pool.map((slot)=>[slot.entity,slot.meshInstance,slot.meshInstance.parameters.u_elapsed]);
  const frame=(nowMs,list)=>buildGameplaySceneModel({presentation:"flow",nowMs,targets:[],bombExplosions:list}).objects;
  const a={eventId:"a",atMs:1000,cell:1,beatCenterMs:1000},b={eventId:"b",atMs:1100,cell:2,beatCenterMs:1150};
  assert.equal(renderer.applyBombExplosions(frame(1200,[a,b])),2);
  const elapsed=()=>pool.filter((slot)=>slot.entity.enabled).map((slot)=>slot.meshInstance.parameters.u_elapsed.data).sort();
  assert.deepEqual(elapsed(),[.1,.2],"u_elapsed in seconds, a number per active slot");
  const slotB=pool.find((slot)=>slot.meshInstance.parameters.u_elapsed.data===.1);
  near(slotB.entity.getLocalPosition().z,timestampToWorldZ(1150,1100),"entity at the explosion position");
  assert.equal(pool.filter((slot)=>slot.entity.enabled).length,2,"unused slots disabled");
  // Next frame: a expired; b and c take the first two slots, the rest disabled.
  const c={eventId:"c",atMs:1700,cell:3,beatCenterMs:1700};
  assert.equal(renderer.applyBombExplosions(frame(1700,[a,b,c])),2,"a is past its window");
  assert.deepEqual(elapsed(),[0,.6],"b animates from its own elapsed time; c starts at contact");
  assert.ok(pool.slice(2).every((slot)=>!slot.entity.enabled),"unused slots disabled");
  pool.forEach((slot,index)=>{const [entity,meshInstance,parameter]=identities[index];assert.equal(slot.entity,entity);assert.equal(slot.meshInstance,meshInstance);assert.equal(slot.meshInstance.parameters.u_elapsed,parameter,"uniform record reused, no per-frame allocation");});
  assert.equal(pool.length,4,"pool never grows");
  // Full staging path + diagnostics.
  const model=buildGameplaySceneModel({presentation:"flow",nowMs:1200,targets:[],bombExplosions:[a,b]});
  renderer.updateSceneObjects(model.objects,model.guidance);
  assert.deepEqual(renderer.describe().sceneVisuals.bombExplosions,{active:2,poolSize:4},"describe().sceneVisuals counts");
  renderer.clearSceneObjects();
  assert.ok(pool.every((slot)=>!slot.entity.enabled),"clear disables every burst");
  assert.deepEqual(renderer.describe().sceneVisuals.bombExplosions,{active:0,poolSize:4});
  // cg4q6: staging and describe() build no scene diagnostics; a late read returns that frame's values.
  let builds=0;
  const watched=model.objects.map((object)=>Object.defineProperty({...object},"guardPairKey",{enumerable:true,get(){builds++;return object.guardPairKey;}}));
  renderer.updateSceneObjects(watched,model.guidance);
  const early=renderer.describe();
  assert.equal(builds,0,"diagnostics are not built until read");
  renderer.clearSceneObjects();
  assert.deepEqual(renderer.describe().sceneVisuals.bombExplosions,{active:0,poolSize:4});
  assert.equal(builds,0);
  assert.deepEqual(early.sceneVisuals.bombExplosions,{active:2,poolSize:4},"an earlier snapshot keeps its own frame");
  assert.ok(builds>0);
  const built=builds;
  assert.equal(early.sceneVisuals,early.sceneVisuals);assert.equal(builds,built,"built once per frame");
  assert.ok(Object.isFrozen(early)&&Object.keys(early).includes("sceneVisuals")&&JSON.stringify(early).includes('"sceneVisuals"'));
  // A late read equals an immediate one for guard pairs, removals and feedback too.
  const guard={id:"g",kind:"guard",family:"guard",hand:"both",cell:null,cells:[1,2],lane:null,beatCenterMs:1200};
  const busy=buildGameplaySceneModel({presentation:"boxing_spatial_grid",nowMs:1200,targets:[guard,{...guard,id:"h",judgement:"hit",tier:"great",feedbackProgress:.06}]});
  renderer.updateSceneObjects(busy.objects,busy.guidance);const immediate=renderer.describe().sceneVisuals;
  renderer.updateSceneObjects(busy.objects,busy.guidance);const late=renderer.describe();renderer.clearSceneObjects();
  assert.ok(immediate.guardPairs.length&&immediate.removals.length&&immediate.feedback.length,"fixture covers each list");
  assert.deepEqual(late.sceneVisuals,immediate);
  renderer.destroyBombExplosionPool();renderer.destroyHazardGlow();
  assert.equal(renderer.bombExplosionPool.length,0);
  renderer.app=null;app.root.destroy();
}
console.log("Bomb explosion: model window/position/cap/strict validation, 64-quad deterministic static mesh, 4-slot load-time pool with per-frame reuse, unculled vignette and diagnostics passed (source-only; no GPU/VR claim).");
