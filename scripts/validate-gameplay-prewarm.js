// Source-only regression: actual facade methods and native PlayCanvas entities/materials.
// NullGraphicsDevice + intercepted renderComposition do NOT prove GPU compilation or performance.
import assert from 'node:assert/strict';
import * as pc from 'playcanvas';
import {createAeroPlayCanvasRenderer} from '../src/index.js';

let fixtureId=0;
const hostTask=()=>new Promise(resolve=>setTimeout(resolve,0));
const pose=entity=>({position:entity.getLocalPosition().clone(),rotation:entity.getLocalRotation().clone(),scale:entity.getLocalScale().clone()});
const materialState=material=>({blendType:material.blendType,depthWrite:material.depthWrite,useLighting:material.useLighting});
function fixture(){
  const canvas={id:`prewarm-${++fixtureId}`,width:64,height:64,style:{},addEventListener(){},removeEventListener(){}};
  const device=new pc.NullGraphicsDevice(canvas);
  const app=new pc.AppBase(canvas);
  app.init({graphicsDevice:device,componentSystems:[pc.RenderComponentSystem,pc.CameraComponentSystem,pc.LightComponentSystem],resourceHandlers:[]});
  app.tick=()=>assert.fail('warmup must never tick production');
  const camera=new pc.Entity('production-camera',app);camera.addComponent('camera');app.root.addChild(camera);
  let generation=1,state='ready';
  const acquisitions=[],draws=[],entities=[],saved=new Map();
  const loader={describe:()=>({state,generation,loadedIds:[],errors:[]}),preload:async()=>{state='ready';return loader.describe();},dispose(){generation++;state='disposed';},handleContextLost(){generation++;state='idle';},resourceFor(assetId){return{instantiateRenderEntity(){
    acquisitions.push(assetId);
    const entity=new pc.Entity(assetId,app);entity.addComponent('render',{type:'box'});
    entity.setLocalPosition(4,5,6);entity.setLocalEulerAngles(10,20,30);entity.setLocalScale(2,3,4);
    entities.push(entity);return entity;
  }};}};
  const renderer=createAeroPlayCanvasRenderer({gameplayAssetLoader:loader,shadows:true});
  renderer.app=app;renderer.canvas=canvas;renderer.cameraEntity=camera;
  // Existing signed-Flow shader linking needs real WebGL (covered by its browser
  // validator). Treat that independent prerequisite as already complete here.
  renderer.assetPoolGeneration=1;renderer.flowSliceWarmupGeneration=1;
  // Observe the real acquisition methods AFTER they have cloned/authored materials.
  for(const name of ['acquireAssetEntity','acquireAftermathAssetEntity']){
    const original=renderer[name].bind(renderer);
    renderer[name]=(...args)=>{const entity=original(...args);if(entity&&!saved.has(entity))saved.set(entity,{pose:pose(entity),enabled:entity.enabled,records:renderer.assetMaterials.get(entity).map(record=>({record,current:record.meshInstance.material,state:materialState(record.meshInstance.material)}))});return entity;};
  }
  // Sliced halves get their own material ahead of play on purpose; warmup must restore that one from then on.
  const applySlice=renderer.applyAftermathAppearance.bind(renderer);
  renderer.applyAftermathAppearance=(object,entity)=>{applySlice(object,entity);const before=saved.get(entity);if(before)before.records=renderer.assetMaterials.get(entity).map(record=>({record,current:record.meshInstance.material,state:materialState(record.meshInstance.material)}));};
  const createGlyph=renderer.createFeedbackGlyph.bind(renderer);
  renderer.createFeedbackGlyph=()=>{const entry=createGlyph();saved.set(entry.root,{pose:pose(entry.root),enabled:false,records:entry.quad.render.meshInstances.map(meshInstance=>({record:{meshInstance},current:meshInstance.material,state:materialState(meshInstance.material)}))});return entry;};
  const target=new pc.RenderTarget({colorBuffer:new pc.Texture(device,{width:2,height:2}),depth:true});
  device.setRenderTarget(target);
  let throwRender=false,program=null,prepareCount=0;
  const nativeDraw=device.draw;
  app.renderComposition=composition=>{
    if(device.draw!==nativeDraw){prepareCount++;device.shader=program;device.draw();return;}
    if(program&&!program.ready){assert.ok(!device.extParallelShaderCompile||program.complete,'never finalize before native parallel completion');program.ready=true;}
    assert.notEqual(composition,app.scene.layers,'never render the production scene composition');
    assert.ok(composition.layerList.length>0);
    assert.ok(composition.layerList.every(layer=>layer.name==='Aero Pool Warmup'));
    const active=entities.filter(entity=>entity.enabled);
    draws.push({submitted:[...new Set(composition.layerList.flatMap(layer=>layer.meshInstances))],active:[...active],states:active.flatMap(entity=>(renderer.assetMaterials.get(entity)??[]).map(record=>({entity,material:record.meshInstance.material,...materialState(record.meshInstance.material)}))),feedback:renderer.feedbackPool.some(entry=>entry.root.enabled),glow:renderer.hazardGlowEntity?.enabled===true});
    // Model the device-side target change made by the real renderer.
    device.setRenderTarget(composition.layerList[0].cameras[0].renderTarget);
    if(throwRender)throw new Error('injected offscreen render failure');
  };
  function restored(){
    assert.ok(device.renderTarget===target,'restore previous device target before yielding');
    for(const [entity,before] of saved){
      assert.equal(entity.enabled,before.enabled,`${entity.name}: enabled restored`);
      assert.deepEqual(pose(entity),before.pose,`${entity.name}: transform restored`);
      for(const {record,current,state:beforeState} of before.records){assert.ok(record.meshInstance.material===current,'material binding restored');assert.deepEqual(materialState(current),beforeState,'material state restored');}
    }
    for(const entry of renderer.feedbackPool)assert.equal(entry.root.enabled,false,'feedback idle at host-task boundary');
    for(const entity of renderer.pool)assert.equal(entity.enabled,false,'procedural pool remains invisible at every host-task boundary');
    if(renderer.hazardGlowEntity)assert.equal(renderer.hazardGlowEntity.enabled,false,'glow idle at host-task boundary');
  }
  return{renderer,app,device,camera,loader,entities,saved,acquisitions,draws,restored,target,setProgram(value){program=value;},get prepareCount(){return prepareCount;},nativeDraw,setGeneration(value){generation=value;},setState(value){state=value;},throwOnRender(){throwRender=true;},cleanup(){renderer.destroyInstantiatedPools();renderer.app=null;renderer.canvas=null;app.root?.destroy();target.colorBuffer.destroy();target.destroy();device.destroy();}};
}

// Real recurring timer observes idle state BETWEEN acquisitions and isolated draws.
async function observe(f,operation,onBoundary=()=>{}){
  let done=false,boundaries=0,error;
  const samples=[];
  const observer=(async()=>{while(!done){await hostTask();if(done)break;try{f.restored();samples.push({acquisitions:f.acquisitions.length,draws:f.draws.length});onBoundary(++boundaries);}catch(caught){error=caught;break;}}})();
  try{return{result:await operation(),samples};}finally{done=true;await observer;if(error)throw error;}
}

{
  const f=fixture();
  try{
    const {samples}=await observe(f,()=>f.renderer.prewarmGameplayPools());
    f.restored();
    assert.ok(samples.some(sample=>sample.acquisitions>0&&sample.acquisitions<11),'real timer must interleave pool acquisition, not just microtasks');
    assert.ok(samples.some(sample=>sample.draws>0&&sample.draws<f.draws.length),'real timer must interleave offscreen draw passes');
    assert.equal(f.renderer.gameplayPoolPrewarmGeneration,1);
    const sliceIds=['directional-arrow/rounded-outline-v1','any-note/outlined-circle-v1'],halves=sliceIds.flatMap(id=>f.renderer.aftermathAssetPools.get(id));
    assert.deepEqual(sliceIds.map(id=>f.renderer.aftermathAssetPools.get(id).length),[8,8],'spare sliced halves ready');
    const spares=new Set([...[...f.renderer.assetPools.values()].flatMap(entries=>entries.slice(1)),...halves]);
    assert.equal(f.acquisitions.length-spares.size,17,'nine live, three aftermath, marker and both hands for each equipment model acquired');
    assert.deepEqual(['any-note/outlined-circle-v1','directional-arrow/rounded-outline-v1','bomb/urchin-v1'].map(id=>f.renderer.assetPools.get(id).length),[8,16,6],'spare notes and bombs ready');
    assert.ok([...spares].every(entity=>!entity.enabled),'spares stay invisible');
    for(const id of ['flow-saber/flow-saber-v1','boxing-glove/boxing-glove-v1'])assert.equal(f.acquisitions.filter(asset=>asset===id).length,2,`${id}: both UV variants warmed`);
    for(const id of ['track/blue-glass-v1','athlete-marker/sphere-v1'])assert.ok(f.acquisitions.includes(id),`${id}: missing native gameplay variant participant`);
    assert.ok([...f.renderer.equipmentPoseRoots.values()].every(root=>!root.enabled),'equipment roots remain invisible');
    assert.deepEqual([...f.renderer.feedbackTextures.keys()],['Great','Good','Almost','Miss']);
    for(const entity of f.entities.filter(entity=>!spares.has(entity))){
      const passes=f.draws.flatMap(draw=>draw.states.filter(state=>state.entity===entity));
      assert.ok(passes.length>=4,`${entity.name}: all material-state passes drawn`);
      const baseline=materialState(f.renderer.assetMaterials.get(entity)[0].meshInstance.material);
      for(const [faded,unlit] of [[false,false],[true,false],[false,true],[true,true]])assert.ok(passes.some(state=>state.blendType===(faded?pc.BLEND_NORMAL:baseline.blendType)&&state.depthWrite===(faded?false:baseline.depthWrite)&&state.useLighting===(unlit?false:baseline.useLighting)),`${entity.name}: faded=${faded}, unlit=${unlit}`);
    }
    assert.ok(f.draws.some(draw=>draw.feedback),'feedback quad warmed');
    const procedural=f.draws.filter(draw=>draw.submitted.some(mesh=>mesh.node===f.renderer.pool[0])).length;
    assert.equal(procedural,9,'ordinary procedural mesh uses the same nine normal state passes');
    // r9y3j: the hazard vignette and the four bomb bursts exist before gameplay; the vignette and the one shared burst program each submit once.
    assert.ok(f.renderer.hazardGlowEntity,'hazard vignette created by prewarm, not lazily mid-song');
    assert.equal(f.renderer.bombExplosionPool.length,4,'four pooled bomb bursts created by prewarm');
    assert.ok(f.draws.some(draw=>draw.glow),'hazard vignette warmed');
    for(const slot of f.renderer.bombExplosionPool)assert.equal(slot.entity.enabled,false,'burst idle after warmup');assert.equal(f.draws.filter(draw=>f.renderer.bombExplosionPool.some(slot=>draw.submitted.includes(slot.meshInstance))).length,1,'one shared burst program submits exactly once');
    // eixjv: plus the one looping saber clash spark emitter.
    assert.ok(f.renderer.saberClashEmitter,'clash spark emitter created by prewarm');assert.equal(f.renderer.saberClashEmitter.entity.enabled,false,'emitter idle after warmup');
    assert.equal(f.draws.filter(draw=>draw.submitted.includes(f.renderer.saberClashEmitter.meshInstance)).length,1,'clash emitter submits exactly once');
    assert.equal(f.draws.length-procedural,162+4*10+12*2+1+1+1,'nine state passes for each of 17 asset instances plus feedback, ten (with the fade) for the first two halves of both sliced notes, two for each spare half, plus vignette, the one shared burst program and the clash emitter');
    const count=f.draws.length;await f.renderer.prewarmGameplayPools();assert.equal(f.draws.length,count,'same completed generation not warmed again');
    const arrows=f.renderer.assetPools.get("directional-arrow/rounded-outline-v1"),before=f.draws.length;arrows[0].enabled=true;f.saved.get(arrows[0]).enabled=true;
    assert.equal(await f.renderer.warmPooledPrograms(),true);
    const rewarmed=new Set(f.draws.slice(before).flatMap(draw=>draw.states.map(state=>state.entity)).filter(entity=>arrows.includes(entity)&&entity!==arrows[0]));
    assert.deepEqual([...rewarmed],[arrows[1]],"rewarm draws one idle copy per asset");
    console.log(`PASS pool acquisition/task interleave, ${f.draws.length} isolated passes, idle restoration and generation reuse`);
  }finally{f.cleanup();}
}

// Direct warmPooledPrograms: signed/current AND base materials, active entity
// exclusion, feedback and hazard glow, plus restoration after a thrown draw.
for(const throws of [false,true]){
  const f=fixture();
  try{
    const idle=f.renderer.acquireAftermathAssetEntity('guard/outlined-shield-v1',0);
    const active=f.renderer.acquireAssetEntity('wall/red-glass-v1',0);active.enabled=true;
    f.saved.get(active).enabled=true;
    const record=f.renderer.assetMaterials.get(idle)[0],variant=record.material.clone();
    record.meshInstance.material=variant;
    f.saved.get(idle).records[0].current=variant;
    f.saved.get(idle).records[0].state=materialState(variant);
    f.renderer.feedbackPool.push(f.renderer.createFeedbackGlyph());
    const glow=new pc.Entity('idle-hazard-glow',f.app);glow.addComponent('render',{type:'plane'});glow.enabled=false;f.app.root.addChild(glow);f.renderer.hazardGlowEntity=glow;
    f.saved.set(glow,{pose:pose(glow),enabled:false,records:glow.render.meshInstances.map(meshInstance=>({record:{meshInstance},current:meshInstance.material,state:materialState(meshInstance.material)}))});
    if(throws)f.throwOnRender();
    const {result,samples}=await observe(f,()=>f.renderer.warmPooledPrograms(),()=>{
      assert.equal(f.renderer.pooledProgramWarmupCount,1,'direct rewarm counted while pending');
      assert.equal(f.renderer.describe().gameplayAssets.state,'loading','direct XR-style rewarm gates readiness');
      assert.equal(f.renderer.getCapabilities().canonicalGameplayAssets,false);
    });
    assert.equal(result,!throws,'render errors retain false result');f.restored();
    assert.equal(f.renderer.pooledProgramWarmupCount,0,'normal/error rewarm drains its counter');
    assert.equal(f.renderer.describe().gameplayAssets.state,throws?'error':'ready');
    assert.ok(f.draws.every(draw=>!draw.submitted.includes(active.render.meshInstances[0])),'in-use production entity is never submitted');
    assert.ok(f.draws.every(draw=>draw.submitted.length===1),'each isolated pass submits only one entity mesh in this single-mesh fixture');
    if(!throws){
      const states=f.draws.flatMap(draw=>draw.states.filter(state=>state.entity===idle));
      for(const material of [variant,record.material])for(const [faded,unlit] of [[false,false],[true,false],[false,true],[true,true]])assert.ok(states.some(state=>state.material===material&&(state.blendType===pc.BLEND_NORMAL)===faded&&state.depthWrite===!faded&&state.useLighting===!unlit),'current/base lit/unlit opaque/faded passes');
      assert.ok(f.draws.some(draw=>draw.glow),'idle hazard glow warmed');
      assert.ok(samples.some(sample=>sample.draws>0&&sample.draws<f.draws.length),'host tasks run between direct draw passes');
    }
    variant.destroy();glow.destroy();f.renderer.hazardGlowEntity=null;
    console.log(`PASS direct pool draws and ${throws?'thrown-render':'normal'} restoration`);
  }finally{f.cleanup();}
}

// A SINGLE entity must yield between every material-state pass, not merely
// between outer entity iterations. This detects an otherwise synchronous inner
// eight-pass loop even when the many-pool interleave checks would still pass.
{
  const f=fixture();
  try{
    f.renderer.acquireAssetEntity('guard/outlined-shield-v1',0);
    const {result,samples}=await observe(f,()=>f.renderer.warmPooledPrograms());
    assert.equal(result,true);assert.equal(f.draws.length,9,'eight current/base states plus restored-current pass');
    const observed=new Set(samples.map(sample=>sample.draws));
    for(let pass=1;pass<9;pass++)assert.ok(observed.has(pass),`real timer must run after single-entity pass ${pass}, before the next pass`);
    f.restored();
    console.log('PASS single-entity host-task interleave between every material-state pass');
  }finally{f.cleanup();}
}

// Cancel a running generation at an actual host-task boundary. No further pool
// acquisition/draw or completed-generation publication may escape the stale job.
for(const kind of ['generation','context-loss','detach']){
  const f=fixture();
  try{
    const pending=f.renderer.prewarmGameplayPools();
    await hostTask();await hostTask();
    f.restored();
    const count=f.acquisitions.length,draws=f.draws.length;
    assert.ok(count>0&&count<11,'cancel during partially acquired pool');
    if(kind==='generation')f.setGeneration(2);
    else if(kind==='context-loss')f.renderer.onContextLost({preventDefault(){}});
    else f.renderer.detach();
    assert.equal(await pending,false,'stale warmup returns false');
    assert.equal(f.acquisitions.length,count,'cancel stops stale acquisition');
    assert.equal(f.draws.length,draws,'cancel stops stale draws');
    assert.notEqual(f.renderer.gameplayPoolPrewarmGeneration,1,'cancel cannot publish completed generation');
    if(kind!=='generation')assert.notEqual(f.renderer.describe().gameplayAssets.state,'ready','lifecycle cancellation never publishes ready');
    console.log(`PASS ${kind} cancellation without stale completion`);
  }finally{f.cleanup();}
}

// Exercise an actual asset-load entry point: context restoration starts preload
// and its public promise must cover the entire asynchronous pool preparation.
for(const throws of [false,true]){
  const f=fixture();
  try{
    if(throws)f.throwOnRender();
    let settled=false;
    f.renderer.onContextRestored();
    const pending=f.renderer.gameplayAssetLoadPromise;
    pending.then(()=>{settled=true;});
    const {result,samples}=await observe(f,()=>pending,()=>{
      assert.equal(settled,false,'asset-load promise stays pending during warmup');
      assert.equal(f.renderer.describe().gameplayAssets.state,'loading','never publish ready between warmup tasks');
      assert.equal(f.renderer.getCapabilities().canonicalGameplayAssets,false);
    });
    assert.ok(samples.length>0,'readiness checked during real host tasks');
    assert.equal(result.state,throws?'error':'ready');
    assert.equal(f.renderer.describe().gameplayAssets.state,throws?'error':'ready');
    if(!throws)assert.equal(f.renderer.gameplayPoolPrewarmGeneration,1);
    else assert.notEqual(f.renderer.gameplayPoolPrewarmGeneration,1);
    f.restored();
    console.log(`PASS actual asset-load promise and ${throws?'error':'ready'} publication`);
  }finally{f.cleanup();}
}

// Cancellation must also interrupt a partially drawn pool, not only allocation.
{
  const f=fixture();
  try{
    const entity=f.renderer.acquireAssetEntity('guard/outlined-shield-v1',0);
    let canceled=false,drawCount;
    const {result}=await observe(f,()=>f.renderer.warmPooledPrograms(),()=>{
      if(!canceled&&f.draws.length){canceled=true;drawCount=f.draws.length;f.setGeneration(2);}
    });
    assert.equal(canceled,true);assert.equal(result,false);
    assert.equal(f.draws.length,drawCount,'generation cancellation stops remaining material passes');
    f.restored();assert.equal(entity.enabled,false);
    console.log('PASS generation cancellation during material passes');
  }finally{f.cleanup();}
}

{
  const f=fixture();
  try{
    f.renderer.onContextRestored();
    const pending=f.renderer.gameplayAssetLoadPromise;
    await hostTask();await hostTask();f.setGeneration(2);
    const result=await pending;
    assert.notEqual(result.state,'ready','stale asset-load completion cannot publish an unwarmed replacement generation ready');
    assert.notEqual(f.renderer.describe().gameplayAssets.state,'ready','replacement generation needs its own completed warmup');
    console.log('PASS no stale asset-load ready publication after generation change');
  }finally{f.cleanup();}
}

for(const kind of ['detach','context-loss']){
  const f=fixture();
  try{
    f.renderer.acquireAssetEntity('guard/outlined-shield-v1',0);
    const first=f.renderer.warmPooledPrograms(),second=f.renderer.warmPooledPrograms();
    assert.equal(f.renderer.pooledProgramWarmupCount,2,'overlapping rewarms both counted');
    await hostTask();f.restored();
    assert.equal(f.renderer.describe().gameplayAssets.state,'loading');
    const draws=f.draws.length;
    if(kind==='detach')f.renderer.detach();else f.renderer.onContextLost({preventDefault(){}});
    assert.deepEqual(await Promise.all([first,second]),[false,false]);
    assert.equal(f.draws.length,draws,'lifecycle cancellation stops both rewarms');
    assert.equal(f.renderer.pooledProgramWarmupCount,0,'canceled overlapping rewarms drain exactly once');
    assert.equal(f.renderer.gameplayPoolPrewarmError,null,'cancellation creates no stale error');
    assert.notEqual(f.renderer.describe().gameplayAssets.state,'ready');
    console.log(`PASS overlapping direct rewarm counters and ${kind} cancellation`);
  }finally{f.cleanup();}
}

// Controlled native-completion responses exercise the actual facade scheduling,
// not a GPU timing claim. The browser gate separately submits real GLB programs.
for(const parallel of [false,true]){
  const f=fixture();
  try{
    f.renderer.acquireAssetEntity('guard/outlined-shield-v1',0);
    let polls=0;
    const program={device:f.device,ready:false,failed:false,complete:false,impl:{isLinked(){polls++;return program.complete=polls>=3;}}};
    f.device.extParallelShaderCompile=parallel?{}:null;f.setProgram(program);
    const {result,samples}=await observe(f,()=>f.renderer.warmPooledPrograms(),()=>{
      assert.equal(f.device.draw,f.nativeDraw,'native method restored before every yield');
      if(!program.complete&&parallel)assert.equal(f.draws.length,0,'no mandatory draw before native completion');
    });
    assert.equal(result,true);assert.equal(program.ready,true);
    assert.equal(polls,parallel?3:0,'query only supported native parallel completion');
    if(parallel)assert.ok(samples.filter(sample=>sample.draws===0).length>=3,'host tasks run while GPU links');
    f.restored();
    console.log(`PASS ${parallel?'parallel completion polling':'nonparallel honest draw fallback'} and scoped native method restoration`);
  }finally{f.cleanup();}
}
for(const cancel of ['abort','generation','context-loss','detach']){
  const f=fixture();
  try{
    f.renderer.acquireAssetEntity('guard/outlined-shield-v1',0);
    const controller=new AbortController();
    const program={device:f.device,ready:false,failed:false,impl:{isLinked(){return false;}}};
    f.device.extParallelShaderCompile={};f.setProgram(program);
    let canceled=false;
    const {result}=await observe(f,()=>f.renderer.warmPooledPrograms({signal:controller.signal}),()=>{
      if(canceled||!f.prepareCount)return;canceled=true;
      if(cancel==='abort')controller.abort();
      else if(cancel==='generation')f.setGeneration(2);
      else if(cancel==='context-loss')f.renderer.onContextLost({preventDefault(){}});
      else f.renderer.detach();
    });
    assert.equal(canceled,true);assert.equal(result,false);assert.equal(f.draws.length,0);
    assert.equal(program.ready,false,'canceled parallel wait never fabricates shader readiness');
    assert.equal(f.device.draw,f.nativeDraw);
    assert.equal(f.renderer.pooledProgramWarmupCount,0);
    console.log(`PASS ${cancel} during parallel link wait`);
  }finally{f.cleanup();}
}
{
  const f=fixture();
  try{
    f.renderer.gameplayAssetLoadPromise=f.renderer.prewarmGameplayPools();
    const result=await f.renderer.prepareGameplayPrograms();
    assert.equal(result,true);assert.equal(f.renderer.frameCount,0);
    const count=f.draws.length,controller=new AbortController();controller.abort();
    assert.equal(await f.renderer.prepareGameplayPrograms({signal:controller.signal}),false);
    assert.equal(f.draws.length,count,'pre-aborted Preview request submits nothing');
    f.restored();
    console.log('PASS normal Preview request joins asset preparation without a production frame and pre-abort is idle');
  }finally{f.cleanup();}
}
// Controlled GL responses check ordering/cancellation only; the existing browser
// gate uses actual WebGL2 fences, native PC programs and real forward/shadow draws.
for(const outcome of ['success','wait-failed','null-sync','invalid-program','abort','generation','context-loss','detach']){
  const f=fixture();
  try{
    f.renderer.acquireAssetEntity('guard/outlined-shield-v1',0);
    const controller=new AbortController(),events=[];
    const program={device:f.device,ready:false,failed:false,complete:false};
    const sync={},gl={SYNC_GPU_COMMANDS_COMPLETE:1,ALREADY_SIGNALED:2,CONDITION_SATISFIED:3,TIMEOUT_EXPIRED:4,WAIT_FAILED:5,
      fenceSync(condition,flags){assert.equal(condition,1);assert.equal(flags,0);events.push('fence');return outcome==='null-sync'?null:sync;},
      flush(){events.push('flush');},isContextLost(){return f.renderer.contextLost;},
      clientWaitSync(value,flags,timeout){assert.equal(value,sync);assert.equal(flags,0);assert.equal(timeout,0);assert.equal(f.device.draw,f.nativeDraw);assert.equal(program.ready,false,'a fence cannot publish shader readiness');events.push('poll');if(outcome==='wait-failed')return 5;if(events.filter(e=>e==='poll').length<3)return 4;program.complete=true;if(outcome==='invalid-program')program.failed=true;return 3;},
      deleteSync(value){assert.equal(value,sync);events.push('delete');}
    };
    f.device.gl=gl;f.device.extParallelShaderCompile=null;f.setProgram(program);
    let canceled=false;
    const {result}=await observe(f,()=>f.renderer.warmPooledPrograms({signal:controller.signal}),()=>{
      assert.equal(f.device.draw,f.nativeDraw,'stock draw restored while queue work progresses');
      if(!program.complete)assert.equal(f.draws.length,0,'no actual finalization/draw before the queue opportunity');
      if(canceled||!events.includes('fence'))return;
      if(outcome==='abort'){controller.abort();canceled=true;}
      if(outcome==='generation'){f.setGeneration(2);canceled=true;}
      if(outcome==='context-loss'){f.renderer.onContextLost({preventDefault(){}});canceled=true;}
      if(outcome==='detach'){f.renderer.detach();canceled=true;}
    });
    assert.equal(result,outcome==='success');
    assert.equal(events.filter(e=>e==='delete').length,outcome==='null-sync'?0:1,'every allocated sync is deleted exactly once');
    if(outcome==='success'){assert.equal(program.ready,true);assert.ok(f.draws.length>0,'stock validation/draw still required after fence');}
    else if(outcome!=='invalid-program'){assert.equal(program.ready,false);assert.equal(f.draws.length,0);}
    assert.equal(f.device.draw,f.nativeDraw);assert.equal(f.renderer.pooledProgramWarmupCount,0);
    console.log(`PASS no-KHR WebGL2 ${outcome}: zero-time polling, honest normal validation and sync cleanup`);
  }finally{f.cleanup();}
}
{
  const f=fixture();
  try{
    f.renderer.createGameplayLayers();f.renderer.createShadowLight();
    f.renderer.acquireAssetEntity('guard/outlined-shield-v1',0);
    const original=f.renderer.shadowLightEntity,light=original.light.light,floor=f.renderer.shadowFloorEntity;
    const before={key:light.key,map:light._shadowMap,data:light._renderData,pose:pose(floor),enabled:floor.enabled};
    const {result}=await observe(f,()=>f.renderer.warmPooledPrograms(),()=>{
      assert.equal(original.enabled,true);assert.equal(light.key,before.key);assert.equal(light._shadowMap,before.map);assert.equal(light._renderData,before.data);
      assert.equal(floor.enabled,before.enabled);assert.deepEqual(pose(floor),before.pose);
      const temporary=f.app.root.findByName('aero-pool-warmup-light');if(temporary)assert.equal(temporary.enabled,false,'private shadow light disabled before every host yield');
    });
    assert.equal(result,true);assert.equal(f.app.root.findByName('aero-pool-warmup-light'),null,'native light clone disposed');
    assert.equal(floor.enabled,before.enabled);assert.deepEqual(pose(floor),before.pose);
    console.log('PASS production shadow light/receiver preserved, matching-key private native light clone disposed');
  }finally{f.cleanup();}
}
console.log('Gameplay prewarm source regression passed (no GPU/installed/performance claim).');
