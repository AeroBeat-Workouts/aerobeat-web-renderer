// Source-only native PlayCanvas transforms. No browser, GPU, or simulated scene model.
import assert from 'node:assert/strict';
import * as pc from 'playcanvas';
import { createAeroPlayCanvasRenderer, sampleTransitionCue } from '../src/index.js';
import { TransitionSignComponent } from '../src/transition-sign-component.js';

const epsilon=1e-5;
const values=(v)=>[v.x,v.y,v.z];
function near(actual,expected,label){
  assert.equal(actual.length,expected.length,label);
  actual.forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<=epsilon,`${label}[${i}]: ${v} != ${expected[i]}`));
}
const matrix=(entity)=>Array.from(entity.getWorldTransform().data);
const localMatrix=(entity)=>Array.from(entity.getLocalTransform().data);

function fixture(hosted){
  const renderer=createAeroPlayCanvasRenderer();
  // Entity needs its owning app, but transform-only tests need no Application/device.
  const app={systems:{},_entityIndex:{}};
  app.root=new pc.Entity('app-root',app);
  renderer.app=app;
  const rig=new pc.Entity('fixed-xr-rig',app);app.root.addChild(rig);
  rig.setLocalPosition(7,2,-3);rig.setLocalEulerAngles(0,-25,0);
  if(hosted){
    renderer.hostedWorldRoot=new pc.Entity('hosted-world',app);
    rig.addChild(renderer.hostedWorldRoot);
    renderer.hostedWorldRoot.setLocalPosition(-2,1,4);
    renderer.hostedWorldRoot.setLocalScale(2,2,2);
  }
  const world=renderer.worldRoot;
  const camera=new pc.Entity('fixed-camera',app);world.addChild(camera);camera.setLocalPosition(.05,1,5);
  const environment=new pc.Entity('fixed-environment',app);world.addChild(environment);environment.setLocalEulerAngles(0,32,0);
  renderer.cameraEntity=camera;
  assert.equal(typeof renderer.applyGameplayLaneFrame,'function','facade must provide applyGameplayLaneFrame(lane?)');
  const lane=renderer.gameplayRoot;
  assert.ok(lane instanceof pc.Entity,'gameplayRoot must be a real PlayCanvas Entity');
  assert.notEqual(lane,world,'gameplayRoot must not replace worldRoot');
  assert.equal(lane.parent,world,'dedicated lane root is a child of the unchanged worldRoot');
  assert.equal(renderer.gameplayRoot,lane,'getter reuses one root');

  // Exercise actual facade pool ancestry; only asset loading/materials are absent.
  renderer.gameplayAssetLoader.resourceFor=()=>({instantiateRenderEntity:()=>new pc.Entity('native-asset-fixture',app)});
  const note=renderer.acquireAssetEntity('any-note/outlined-circle-v1',0);
  const track=renderer.acquireAssetEntity('track/blue-glass-v1',0);
  const equipment=renderer.createEquipmentPoseRoot('equipment/flow-saber-v1:left_wrist');
  const cursor=renderer.acquireMarkerEntity(0);
  const aftermath=renderer.acquireAftermathAssetEntity('any-note/outlined-circle-v1',0);
  renderer.makeDetachedEntity=(name)=>new pc.Entity(name,app);
  const feedback=renderer.createFeedbackGlyph().root;
  // The sign's Canvas artwork is outside this transform test. Its native child root
  // uses the same parent supplied to TransitionSignComponent by the facade.
  const sign=new pc.Entity('transition-sign-transform-fixture',app);lane.addChild(sign);
  const roots=[note,track,equipment,cursor,aftermath,feedback,sign];
  for(const root of roots){assert.equal(root.parent,lane,`${root.name} shares gameplayRoot`);root.setLocalPosition(3,2,-6);}
  const tip=new pc.Entity('equipment-child-tip',app);equipment.addChild(tip);tip.setLocalPosition(0,0,-1);
  return {renderer,app,world,rig,camera,environment,lane,roots,tip};
}

{
  const {renderer,tip,app}=fixture(true),root=tip.parent;
  app.root._enabledInHierarchy=true;app.root._notifyHierarchyStateChanged(app.root,true);
  renderer.xr={presenting:true};
  renderer.applyGameplayLaneFrame({pivot:{x:1,y:1,z:2},yawDegrees:-60});
  root.enabled=true;root.setLocalScale(.8,.8,.8);root.setLocalEulerAngles(0,55,10);
  for(const [asset,x,z] of [['flow-saber-v1',.75,0],['boxing-glove-v1',0,.05]]){
    renderer.equipmentPools.clear();
    renderer.equipmentPools.set(`equipment/${asset}:left_wrist`,[root,tip]);
    tip.enabled=true;tip.setLocalPosition(x,0,z);
    near(values(renderer.getXrEquipmentRayOrigin('left')),values(tip.getPosition()),asset);
    assert.equal(renderer.getXrEquipmentRayOrigin('right'),null);
    tip.enabled=false;assert.equal(renderer.getXrEquipmentRayOrigin('left'),null);
  }
  tip.enabled=true;renderer.xr.presenting=false;
  assert.equal(renderer.getXrEquipmentRayOrigin('left'),null);
}

for(const hosted of [false,true]){
  const {renderer,app,world,rig,camera,environment,lane,roots,tip}=fixture(hosted);
  const fixed=[world,rig,camera,environment];
  const before=fixed.map(matrix);
  const pivot={x:1,y:1.5,z:2};
  const turn={pivot,yawDegrees:90};
  const worldPoint=(point)=>values(world.getWorldTransform().transformPoint(new pc.Vec3(...point),new pc.Vec3()));
  renderer.applyGameplayLaneFrame(turn);
  assert.equal(renderer.worldRoot,world,'original worldRoot identity survives the turn');
  assert.equal(renderer.gameplayRoot,lane,'turn retains the lane entity');
  // Native matrix oracle: T(pivot) * Ry(yaw) * T(-pivot).
  const expected=new pc.Mat4().setTranslate(pivot.x,pivot.y,pivot.z)
    .mul(new pc.Mat4().setFromEulerAngles(0,90,0))
    .mul(new pc.Mat4().setTranslate(-pivot.x,-pivot.y,-pivot.z));
  near(localMatrix(lane),Array.from(expected.data),'pivot rotation matrix');
  near(values(lane.getLocalTransform().transformPoint(new pc.Vec3(1,1.5,2),new pc.Vec3())),[1,1.5,2],'pivot stays fixed');
  near(values(lane.getLocalTransform().transformVector(new pc.Vec3(0,0,-1),new pc.Vec3())),[-1,0,0],'positive yaw maps forward -Z to LEFT -X');
  for(const root of roots){
    near(values(root.getLocalPosition()),[3,2,-6],'lane-local input remains unchanged');
    near(values(root.getPosition()),worldPoint([-7,2,0]),'all native child roots share the same 90-degree turn');
  }
  near(values(tip.getPosition()),worldPoint([-8,2,0]),'equipment descendant inherits rotation exactly once');
  fixed.forEach((entity,i)=>near(matrix(entity),before[i],`${entity.name} unchanged`));
  renderer.applyGameplayLaneFrame(turn);
  near(localMatrix(lane),Array.from(expected.data),'repeated absolute turn does not accumulate');
  renderer.applyGameplayLaneFrame({pivot,yawDegrees:-90});
  for(const root of roots)near(values(root.getPosition()),worldPoint([9,2,4]),'seek to opposite turn replaces, not adds');
  renderer.applyGameplayLaneFrame(turn);
  const retained=localMatrix(lane),retainedPoints=roots.map((root)=>values(root.getPosition()));
  const invalid=[{}, {pivot}, {yawDegrees:90}, {pivot:{x:1,y:2},yawDegrees:90},
    ...[NaN,Infinity,-Infinity,'90'].map((yawDegrees)=>({pivot,yawDegrees})),
    ...['x','y','z'].flatMap((axis)=>[NaN,Infinity,-Infinity,'1'].map((value)=>({pivot:{...pivot,[axis]:value},yawDegrees:90})))];
  for(const value of invalid){
    assert.throws(()=>renderer.applyGameplayLaneFrame(value),'malformed finite/pivot/yaw input must reject');
    assert.equal(renderer.gameplayRoot,lane,'invalid input retains root identity');
    near(localMatrix(lane),retained,'invalid input must not change retained transform');
    roots.forEach((root,i)=>near(values(root.getPosition()),retainedPoints[i],'invalid input leaves native points unchanged'));
  }
  for(const reset of [undefined,{pivot,yawDegrees:0}]){
    renderer.applyGameplayLaneFrame(turn);
    renderer.applyGameplayLaneFrame(reset);
    near(localMatrix(lane),Array.from(new pc.Mat4().data),'omitted/identity hook resets transform');
    for(const root of roots)near(values(root.getPosition()),worldPoint([3,2,-6]),'reset restores canonical lane points');
    fixed.forEach((entity,i)=>near(matrix(entity),before[i],`${entity.name} unchanged after reset`));
  }
  // Test the explicit root lifecycle seam if provided; never stub renderer detach.
  if(typeof renderer.destroyGameplayLaneRoot==='function'){
    let disposed=0;lane.on('destroy',()=>disposed++);
    const childDisposals=new Map(roots.map((root)=>[root,0]));
    for(const root of roots)root.on('destroy',()=>childDisposals.set(root,childDisposals.get(root)+1));
    renderer.destroyGameplayLaneRoot();renderer.destroyGameplayLaneRoot();
    assert.equal(disposed,1,'lane disposal is idempotent');
    for(const count of childDisposals.values())assert.equal(count,1,'lane disposal destroys each native child exactly once');
    assert.equal(lane.parent,null,'disposed lane detaches from world');
    fixed.forEach((entity,i)=>near(matrix(entity),before[i],`${entity.name} survives lane disposal`));
    const rebuilt=renderer.gameplayRoot;
    assert.notEqual(rebuilt,lane,'next lifecycle creates a fresh lane root');
    assert.equal(rebuilt.parent,world);near(localMatrix(rebuilt),Array.from(new pc.Mat4().data),'rebuilt lane starts at identity');
    renderer.destroyGameplayLaneRoot();
  }else{
    console.log('GAP: destroyGameplayLaneRoot() not exposed; native matrix coverage only, lane disposal needs parent lifecycle QA.');
  }
  app.root.destroy();
}
// Actual PlayCanvas composition, without a graphics device or glow quad.
{
  const renderer=createAeroPlayCanvasRenderer(),layers=new pc.LayerComposition('turn-order');
  const world=new pc.Layer({id:pc.LAYERID_WORLD,name:'World'});
  layers.push(world);
  renderer.app={scene:{layers}};
  renderer.cameraEntity={camera:{layers:[world.id]}};
  renderer.createHazardGlowQuad=()=>{};
  renderer.createGameplayLayers();
  const ink=renderer.xrTurnInkLayer;
  assert.ok(layers.getTransparentIndex(world)<layers.getTransparentIndex(ink));
  assert.ok(layers.getTransparentIndex(ink)<layers.getTransparentIndex(renderer.flowColliderOverlayLayer));
  assert.equal(ink.clearDepthBuffer,false);
  assert.ok(renderer.cameraEntity.camera.layers.includes(ink.id));
  renderer.removeGameplayLayers();
  assert.equal(layers.getTransparentIndex(ink),-1);
  assert.deepEqual(renderer.cameraEntity.camera.layers,[world.id]);
}
// Compare the native pre-cut arrow to the real post-cut lane endpoint.
// Retain the ink cache so only Canvas/GPU allocation is skipped.
for(const hosted of [false,true]){
  const {renderer,app,lane,roots}=fixture(hosted),track=roots[1],root=roots.at(-1);
  renderer.xr={presenting:true};
  const pivot={x:1,y:1.5,z:2},surfaceY=-2;
  track.setLocalPosition(0,surfaceY,-49);track.setLocalScale(1,1,102/72);
  const model={objects:[{kind:'track',position:track.getLocalPosition(),scale:track.getLocalScale()}]};
  const ink={render:{layers:[17]}};
  renderer.xrTurnInkLayer={id:23};
  renderer.transitionSign=Object.assign(Object.create(TransitionSignComponent.prototype),{root,ink,layer:17});
  for(const [from,to,kind] of [
    [30,60,'left'],[-30,-60,'right'],[150,-180,'left'],[-180,150,'right'],
    // Native clock positions 11 ↔ 12 wrap between -330° and identity.
    [-330,0,'right'],[0,-330,'left'],[-300,-30,'right'],[-30,-300,'left'],
  ]){
    renderer.setTransitionCueTimeline([{id:'turn',kind,startMs:100,endMs:700}]);
    const timeline=renderer.transitionCueTimeline,current={pivot,yawDegrees:from},destination={pivot,yawDegrees:to};
    renderer.applyGameplayLaneFrame(current);
    const before=matrix(lane);
    for(const nowMs of [100,699,300,300]){
      const {phase}=sampleTransitionCue(timeline,nowMs);
      Object.assign(renderer.transitionSign,{theme:timeline.theme,drawnKey:`${timeline.theme}/${kind}/${phase}/${timeline.durations.boxing}`});
      renderer.syncTransitionSign({nowMs,gameplayLaneFrame:current,transitionDestinationLaneFrame:destination},model);
      assert.deepEqual(ink.render.layers,[23],'XR turn ink uses the post-scenery layer');
      near(matrix(lane),before,'arrow never moves current track early');
    }
    const targets=[{id:'old',beatCenterMs:699},{id:'cut',beatCenterMs:700},{id:'future',beatCenterMs:1100}];
    const previewAt=nowMs=>renderer.lanePreview({nowMs,targets,gameplayLaneFrame:current,transitionDestinationLaneFrame:destination});
    const preview=previewAt(699);
    assert.deepEqual([...preview.arriving],['cut','future']);
    assert.equal(previewAt(700),null);
    for(const [time,oldLength,newLength] of [[250,1,.5],[550,1,1],[699,1,1],[250,1,.5]]){
      const tracks=renderer.previewTracks(model.objects,previewAt(time));
      near(tracks.map(t=>t.scale.z*72),[102*oldLength,102*newLength],'extend then retract, including seek');
      near(tracks.map(t=>t.position.z+36*t.scale.z),[2,2],'platform ends stay fixed');
    }
    for(const last of [{beatCenterMs:600},{intervalStartMs:440,intervalEndMs:600,beatCenterMs:520}]){
      for(const [nowMs,length] of [[600,1],[650,.5],[675,.25],[550,1]]){
        const late=renderer.lanePreview({nowMs,targets:[{id:'late',...last},targets[1]],gameplayLaneFrame:current,transitionDestinationLaneFrame:destination});
        const tracks=renderer.previewTracks(model.objects,late);
        near(tracks.map(t=>t.scale.z*72/102),[length,1],'retract only after the final departing beat or interval, including seek');
      }
    }
    // Identical local poses separate before the cut. The arriving note then
    // takes the old slot without jumping or leaving a duplicate behind.
    renderer.gameplayAssetLoader.describe=()=>({state:'ready',generation:renderer.assetPoolGeneration});
    const icons=['old','cut'].map(targetId=>({kind:'icon',id:`icon:${targetId}`,targetId,
      assetId:'any-note/outlined-circle-v1',position:{x:1.5,y:.4,z:-12},scale:{x:1,y:1,z:1},
      rotationZRad:Math.PI/4,renderOrder:1,role:'left',alpha:1}));
    renderer.updateSceneObjects(icons,{});
    const [old,note]=renderer.assetPools.get(icons[0].assetId);
    const original=matrix(old);
    renderer.updateSceneObjects(icons,{},preview);
    const approach=matrix(note);
    near(matrix(old),original,'old note stays on current heading');
    assert.notDeepEqual(original,approach,'cut note changes heading early');
    renderer.applyGameplayLaneFrame(destination);
    renderer.updateSceneObjects(icons.slice(1),{});
    assert.equal(old.name,'icon:cut');
    assert.equal(note.enabled,false,'no duplicate in the previous slot');
    near(matrix(old),approach,'cut note keeps its world pose across pooled slot reuse');
    renderer.applyGameplayLaneFrame(current);
    const arrow=root.getPosition().clone(),forward=root.forward.clone();
    const far=track.getWorldTransform().transformPoint(new pc.Vec3(0,0,-36));
    assert.ok(Math.hypot(arrow.x-far.x,arrow.z-far.z)<.00005,'arrow centered over departing track end');
    near(values(forward),values(track.forward),'arrow faces with departing lane, including clock wrap');
    renderer.applyGameplayLaneFrame(destination);renderer.syncTransitionSign({nowMs:700,gameplayLaneFrame:destination},model);
    assert.equal(root.enabled,false,'cut ends arrow');
  }
  // Long Mixed 360 warnings must not stretch the extension across the whole cue.
  for(const endMs of [3764,4114]){
    renderer.setTransitionCueTimeline([{id:'long',kind:'right',startMs:0,endMs}]);
    const frame={gameplayLaneFrame:{pivot,yawDegrees:-330},transitionDestinationLaneFrame:{pivot,yawDegrees:0},targets:[{id:'due',beatCenterMs:endMs}]};
    for(const [nowMs,lengths] of [[0,[1]],[175,[1,.5]],[350,[1,1]],[endMs-350,[1,1]],[endMs-175,[.5,1]]]){
      const preview=renderer.lanePreview({...frame,nowMs});
      assert.ok(preview.arriving.has('due'),'cut note belongs to destination from cue onset');
      const tracks=renderer.previewTracks(model.objects,preview);
      near(tracks.map(t=>t.scale.z*72/102),lengths,'long cue uses bounded extension and retraction');
    }
  }
  // A cached turn must not leave subsequent MODE cues or flat play on the XR ink layer.
  for(const [presenting,kind,expected] of [[true,'boxing',17],[true,'right',23],[false,'right',17]]){
    renderer.xr.presenting=presenting;
    renderer.setTransitionCueTimeline([{id:'reuse',kind,startMs:100,endMs:1600}]);
    const timeline=renderer.transitionCueTimeline,{phase}=sampleTransitionCue(timeline,300);
    Object.assign(renderer.transitionSign,{theme:timeline.theme,drawnKey:`${timeline.theme}/${kind}/${phase}/${timeline.durations.boxing}`});
    renderer.syncTransitionSign({nowMs:300},model);
    assert.deepEqual(ink.render.layers,[expected],`reused ${kind} ink (XR=${presenting})`);
  }
  app.root.destroy();
}
// Directional score regression: execute production HUD placement with native
// Entity/Mat4 transforms. Only canvas/material/texture allocation is absent.
for(const hosted of [false,true]){
  const {renderer,app,world,rig,camera,environment,lane}=fixture(hosted);
  // AppBase normally activates the root; this transform-only app has no device.
  app.root._notifyHierarchyStateChanged(app.root,true);
  camera.camera={}; // Projection fields only; no camera component/device in this fixture.
  renderer.hosted=hosted?{rig,parked:false}:null;
  renderer.xr={presenting:true,hosted,rig};
  const entity=new pc.Entity('retained-hud',app);rig.addChild(entity);
  let disposed=0;
  renderer.xrHud={entity,canvas:{getContext:()=>null},material:{destroy(){disposed++;}},texture:{destroy(){}},drawnKey:'normal\nScore 0'};
  const reference=new pc.Entity('original-metric-hud',app);rig.addChild(reference);
  reference.setLocalPosition(0,1.9,-1.6);reference.setLocalEulerAngles(90,0,0);reference.setLocalScale(1,1,384/1024);
  const calibration={position:{x:2.4,y:-.7,z:1.3},yawDegrees:23,scale:3.2};
  renderer.setXrRig(calibration);renderer.setXrHud({lines:['Score 0']});
  assert.equal(entity.parent,lane,'HUD shares the actual gameplay lane');
  near(matrix(entity),matrix(reference),'identity preserves original metric pose, orientation and physical size');
  const fixed=[world,rig,camera,environment],before=fixed.map(matrix),pivot={x:1.2,y:1.5,z:-.8};
  const baseline=new pc.Mat4().copy(reference.getWorldTransform());
  const canonical=new pc.Mat4().mul2(new pc.Mat4().copy(world.getWorldTransform()).invert(),baseline);
  for(const yaw of [30,60,-30,-60,0]){
    // No new setXrHud or text publication: unchanged Score 0 follows the lane.
    renderer.applyGameplayLaneFrame({pivot,yawDegrees:yaw});
    const turn=new pc.Mat4().setTranslate(pivot.x,pivot.y,pivot.z).mul(new pc.Mat4().setFromEulerAngles(0,yaw,0)).mul(new pc.Mat4().setTranslate(-pivot.x,-pivot.y,-pivot.z));
    const expected=new pc.Mat4().mul2(world.getWorldTransform(),turn).mul(canonical);
    near(matrix(entity),Array.from(expected.data),'HUD follows authoritative pivot/yaw exactly once');
    assert.equal(renderer.xrHud.drawnKey,'normal\nScore 0','heading requires no canvas redraw');
    fixed.forEach((node,i)=>near(matrix(node),before[i],`${node.name} unchanged by HUD heading`));
  }
  renderer.applyGameplayLaneFrame();near(matrix(entity),matrix(reference),'ordinary frame resets identity');
  renderer.setXrRig({...calibration,scale:1.7,yawDegrees:-17});
  near(matrix(entity),matrix(reference),'rig calibration change refreshes metric conversion without a text update');
  for(const [text,emphasis] of [['Loading','normal'],['Calibrate','normal'],['3','countdown'],['Paused','normal'],['Completed','normal']]){
    renderer.setXrHud({lines:[text],emphasis});assert.equal(entity.enabled,true);
    near(matrix(entity),matrix(reference),'HUD states preserve identity placement');
  }
  renderer.setXrHud(null);assert.equal(entity.enabled,false);
  renderer.xr.presenting=false;renderer.setXrHud({lines:['Score 0']});assert.equal(entity.enabled,false);
  renderer.xr.presenting=true;renderer.syncXrHud();assert.equal(entity.enabled,true);
  renderer.finishXrPresentation(renderer.xr);
  assert.equal(renderer.xrHudRequest,null);
  if(hosted){
    assert.equal(entity.enabled,false);
    assert.equal(renderer.xrHud.entity,entity,'hosted end retains the hidden quad');
    const nextRig=new pc.Entity('next-host-rig',app);app.root.addChild(nextRig);nextRig.setLocalPosition(-4,1,2);nextRig.setLocalEulerAngles(0,42,0);
    world.reparent(nextRig);reference.reparent(nextRig);
    renderer.hosted.rig=nextRig;renderer.xr={presenting:true,hosted:true,rig:nextRig};
    renderer.setXrRig(calibration);renderer.setXrHud({lines:['Score 0']});
    assert.equal(renderer.xrHud.entity,entity,'next hosted run reuses the quad');
    near(matrix(entity),matrix(reference),'reused HUD converts the replacement rig correctly');
    renderer.destroyXrHud();
  }else assert.equal(renderer.xrHud,null,'standalone end releases the quad');
  assert.equal(disposed,1,'HUD material is released exactly once');
  app.root.destroy();renderer.forgetHostedWorld();
  assert.equal(renderer.xrHud,null);assert.equal(renderer.gameplayLaneRoot,null,'lost host context drops lane/HUD references');
}
console.log('PASS gameplay lane and directional HUD: native Entity/Mat4 pivot yaw, metric scale/pose, unchanged text, rig refresh, identity/reset, HUD states, hosted reuse and teardown. Source-only; no browser/GPU/fidelity acceptance.');
