// Source-only native PlayCanvas transforms. No browser, GPU, or simulated scene model.
import assert from 'node:assert/strict';
import * as pc from 'playcanvas';
import { createAeroPlayCanvasRenderer, laneSwitchTiming, sampleTransitionCue } from '../src/index.js';
import { TransitionSignComponent } from '../src/transition-sign-component.js';
import { buildGameplaySceneModel, xrTrackJoinGeometry } from '../src/gameplay-scene-model.js';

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
  // cg4q6: an identical pose writes nothing; a changed or externally overwritten one is written again.
  const writes=[],spied=['setLocalPosition','setLocalEulerAngles','setLocalScale'];
  for(const name of spied)lane[name]=(...args)=>{writes.push(name);return pc.Entity.prototype[name].apply(lane,args);};
  renderer.applyGameplayLaneFrame(turn);renderer.applyGameplayLaneFrame({pivot:{...pivot},yawDegrees:90});
  assert.deepEqual(writes,[],'identical lane pose is not rewritten');
  renderer.applyGameplayLaneFrame({pivot,yawDegrees:45});
  assert.deepEqual(writes.splice(0),['setLocalPosition','setLocalEulerAngles'],'a new yaw is written');
  pc.Entity.prototype.setLocalEulerAngles.call(lane,0,12,0);pc.Entity.prototype.setLocalScale.call(lane,2,2,2);
  renderer.applyGameplayLaneFrame({pivot,yawDegrees:45});
  assert.deepEqual(writes.splice(0),['setLocalEulerAngles','setLocalScale'],'an outside write is overwritten');
  for(const name of spied)delete lane[name];
  renderer.applyGameplayLaneFrame(turn);
  near(localMatrix(lane),Array.from(expected.data),'returning to the turn restores the pose');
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
// Actual PlayCanvas composition, without a graphics device, glow quad, bomb-burst pool or clash emitter.
{
  const renderer=createAeroPlayCanvasRenderer(),layers=new pc.LayerComposition('turn-order');
  const world=new pc.Layer({id:pc.LAYERID_WORLD,name:'World'});
  layers.push(world);
  renderer.app={scene:{layers}};
  renderer.cameraEntity={camera:{layers:[world.id]}};
  renderer.createHazardGlowQuad=()=>{};renderer.createBombExplosionPool=()=>{};renderer.createSaberClashEmitter=()=>{};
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
  // jmtpr crossfade: update() toggles the themed frame and reads sign opacity; stub them (no GPU material here).
  const frameEntity={enabled:false};
  renderer.transitionSign=Object.assign(Object.create(TransitionSignComponent.prototype),{root,ink,layer:17,frame:frameEntity,alpha:1,material:{},frameMaterial:{}});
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
      assert.equal(frameEntity.enabled,true,'themed frame shown with its turn sign');
      near(matrix(lane),before,'arrow never moves current track early');
    }
    const targets=[{id:'old',beatCenterMs:699},{id:'cut',beatCenterMs:700},{id:'future',beatCenterMs:1100}];
    const previewAt=nowMs=>renderer.lanePreview({nowMs,targets,gameplayLaneFrame:current,transitionDestinationLaneFrame:destination});
    const preview=previewAt(699);
    assert.deepEqual([...preview.arriving],['cut','future']);
    assert.equal(previewAt(700),null);
    // 244mr: the old lane (glass + grid) withdraws from the old lane's final note's scheduled
    // arrival (chart time, not the hit), and the new lane appears at that moment (laneSwitchTiming).
    const W=laneSwitchTiming.withdrawDurationMs,R=laneSwitchTiming.revealDurationMs;
    assert.deepEqual([laneSwitchTiming.withdrawDelayMs,laneSwitchTiming.revealDelayMs],[0,0],'withdraw and reveal start at the final note');
    const lengthsAt=(nowMs,trigger,outgoing=false)=>{
      const clamp=v=>Math.min(1,Math.max(0,v)),old=1-clamp((nowMs-trigger)/W),next=clamp((nowMs-trigger)/R);
      return (outgoing?[next,old]:[old,next]).filter(v=>v>0);
    };
    // Grid lines every 10 WU along the glass (z 2 → -100).
    const bands=Array.from({length:11},(_,k)=>({kind:'guidance_band',id:`guidance-band-${k}`,position:{x:0,y:0,z:-5-10*k},scale:{x:4,y:.018,z:.055},alpha:.32}));
    const scene={objects:[...model.objects,...bands]};
    const staged=(frame)=>{const preview=renderer.lanePreview(frame);return preview?renderer.previewTracks(scene.objects,preview):scene.objects;};
    const glassAt=(frame)=>staged(frame).filter(o=>o.kind==='track');
    const turnFrame=(nowMs,list)=>({nowMs,targets:[...list,targets[1]],gameplayLaneFrame:current,transitionDestinationLaneFrame:destination});
    const afterCut=(nowMs)=>({nowMs,targets:[],gameplayLaneFrame:destination});
    const check=(tracks,expected,label)=>{near(tracks.map(t=>t.scale.z*72/102),expected,label);near(tracks.map(t=>t.position.z+36*t.scale.z),expected.map(()=>2),'platform ends stay fixed');};
    // Each glass keeps exactly the grid lines over it.
    const checkGrid=(frame,label)=>{
      const objects=staged(frame),glass=objects.filter(o=>o.kind==='track');
      const over=t=>bands.filter(b=>b.position.z>=t.position.z-36*t.scale.z).length;
      const mine=objects.filter(o=>o.kind==='guidance_band'&&!o.onPreviewLane).length,other=objects.filter(o=>o.onPreviewLane).length;
      const expected=glass.map(t=>over(t));
      assert.deepEqual([mine,other].slice(0,glass.length),expected,label);
    };
    // Before the final note's arrival (600) nothing changes, hit or not, however long the warning.
    renderer.setTransitionCueTimeline([{id:'turn',kind,startMs:100,endMs:700}]);
    for(const nowMs of [100,250,550,599])check(glassAt(turnFrame(nowMs,[{id:'last',beatCenterMs:600}])),[1],'no new glass before the final note arrives');
    check(glassAt(turnFrame(580,[{id:'last',beatCenterMs:600,judgement:'hit',feedbackProgress:.1}])),[1],'an early hit does not start the switch');
    // From 600: both glasses animate over 350 ms, then finish after the cut; the result does not depend on the hit time.
    for(const hitAt of [560,640]){
      renderer.setTransitionCueTimeline([{id:'turn',kind,startMs:100,endMs:700}]);
      const last=(nowMs)=>nowMs<hitAt?{id:'last',beatCenterMs:600}:{id:'last',beatCenterMs:600,judgement:'hit',feedbackProgress:(nowMs-hitAt)/renderer.tuning.feedbackDurationMs};
      for(const nowMs of [550,620,680,699]){check(glassAt(turnFrame(nowMs,[last(nowMs)])),lengthsAt(nowMs,600),'withdraw and reveal from the scheduled arrival');checkGrid(turnFrame(nowMs,[last(nowMs)]),'grid follows the glass');}
      for(const nowMs of [700,800,949]){check(glassAt(afterCut(nowMs)),lengthsAt(nowMs,600,true),'animations finish after the cut');checkGrid(afterCut(nowMs),'grid follows the glass after the cut');}
      check(glassAt(afterCut(950)),[1],'only the new glass remains');
    }
    // A miss, or a note that leaves the projection, does not change it; an interval note uses its end.
    renderer.setTransitionCueTimeline([{id:'turn',kind,startMs:100,endMs:700}]);
    check(glassAt(turnFrame(560,[{id:'late',beatCenterMs:600}])),[1],'pending');
    for(const nowMs of [610,650])check(glassAt(turnFrame(nowMs,[])),lengthsAt(nowMs,600),'leaving does not move the trigger');
    renderer.setTransitionCueTimeline([{id:'turn',kind,startMs:100,endMs:700}]);
    for(const nowMs of [560,640,690])check(glassAt(turnFrame(nowMs,[{id:'held',intervalStartMs:440,intervalEndMs:620,beatCenterMs:520,judgement:nowMs>=640?'miss':undefined,missCommitMs:nowMs>=640?640:undefined}])),lengthsAt(nowMs,620),'interval note triggers at its end');
    // Seeking back restores the whole old lane.
    check(glassAt(turnFrame(550,[{id:'held',intervalStartMs:440,intervalEndMs:620,beatCenterMs:520}])),[1],'seek back restores the old lane');
    // Bombs and walls are never judged: they do not hold the old glass.
    renderer.setTransitionCueTimeline([{id:'turn',kind,startMs:100,endMs:700}]);
    for(const nowMs of [580,650,699])check(glassAt(turnFrame(nowMs,[{id:'last',beatCenterMs:560},{id:'bomb',kind:'bomb',beatCenterMs:650},{id:'wall',kind:'obstacle',intervalStartMs:500,intervalEndMs:900,beatCenterMs:500}])),lengthsAt(nowMs,560),'hazards do not delay the switch');
    // A short spawn lead hides later old-lane notes: never switch before cut - lead.
    const fullConfig=renderer.testPresentationConfig;
    renderer.testPresentationConfig={...fullConfig,normalSpawnDistanceWorldUnits:1.2,skyMode:'off'};
    renderer.setTransitionCueTimeline([{id:'turn',kind,startMs:100,endMs:700}]);
    check(glassAt(turnFrame(200,[])),[1],'no switch before every old-lane note can be seen');
    check(glassAt(turnFrame(600,[])),lengthsAt(600,500),'switch from cut - spawn lead');
    renderer.testPresentationConfig=fullConfig;
    renderer.setTransitionCueTimeline([{id:'turn',kind,startMs:100,endMs:700}]);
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
    const local=track.getWorldTransform().clone().invert().transformPoint(arrow);
    near([root.getLocalPosition().x],[pivot.x],'arrow centered in departing lane');
    assert.ok(root.getLocalPosition().y-4.2*root.getLocalScale().x>track.getLocalPosition().y,'arrow above departing track');
    assert.ok(Math.abs(local.z+36)<.001,'arrow at the far edge of departing glass');
    near(values(forward),values(track.forward),'arrow faces with departing lane, including clock wrap');
    renderer.applyGameplayLaneFrame(destination);renderer.syncTransitionSign({nowMs:700,gameplayLaneFrame:destination},model);
    assert.equal(root.enabled,false,'cut ends arrow');
  }
  // Long Mixed 360 warnings must not stretch the extension across the whole cue.
  for(const endMs of [3764,4114]){
    renderer.setTransitionCueTimeline([{id:'long',kind:'right',startMs:0,endMs}]);
    const frame={gameplayLaneFrame:{pivot,yawDegrees:-330},transitionDestinationLaneFrame:{pivot,yawDegrees:0},targets:[{id:'due',beatCenterMs:endMs}]};
    // No old-lane note left in the warning: the switch starts at the warning onset.
    for(const [nowMs,lengths] of [[0,[1]],[175,[.5,.5]],[350,[1]],[endMs-350,[1]],[endMs-175,[1]]]){
      const preview=renderer.lanePreview({...frame,nowMs});
      assert.ok(preview.arriving.has('due'),'cut note belongs to destination from cue onset');
      const tracks=renderer.previewTracks(model.objects,preview);
      near(tracks.map(t=>t.scale.z*72/102),lengths,'empty warning switches at onset');
    }
  }
  // 5ovqk: the switch is timed from the cue's chart-final ">>" note (laneChangeFinal) and the real
  // spawn lead the notes use (1.9 s here), not the Test spawn setting (~9.3 s). With no old-lane note on
  // screen yet the scene must not turn at the warning start, then flip back when notes spawn.
  {
    const oldLane={pivot,yawDegrees:-30},newLane={pivot,yawDegrees:-60},cut=9000;
    const note=(id,beatCenterMs,extra={})=>({id,kind:'flow',beatCenterMs,normalSpawnMs:beatCenterMs-1400,skyPreludeStartMs:beatCenterMs-1900,...extra});
    const chart=[note('a',6000),note('b',7000),note('final',8000,{laneChangeFinal:{turn:'right'}}),note('next',9500)];
    const visible=nowMs=>chart.filter(t=>nowMs>=t.skyPreludeStartMs&&nowMs<=t.beatCenterMs+100);
    const reveal=(nowMs,targets=visible(nowMs))=>renderer.lanePreview({nowMs,targets,gameplayLaneFrame:oldLane,transitionDestinationLaneFrame:newLane})?.newLength;
    renderer.setTransitionCueTimeline([{id:'late',kind:'right',startMs:1000,endMs:cut}]);
    let last=0;
    for(let nowMs=1000;nowMs<cut;nowMs+=50){
      const length=reveal(nowMs);
      assert.ok(length>=last,`lane switch turns once, no flicker (${nowMs} ms: ${length} < ${last})`);
      if(nowMs<8000)assert.equal(length,0,`no switch before the final >> note passes (${nowMs} ms)`);
      last=length;
    }
    assert.equal(reveal(8175),.5,'switch runs from the final >> note arrival');
    // Early Spawn: a warning is not a reveal. Keep the fade across a cut
    // just after the last note, without changing a still-falling note's alpha.
    const targets=[note('last',8900,{laneChangeFinal:{turn:'right'}}),note('landed',9500),note('falling',10400)];
    const icons=targets.map(({id})=>({kind:'icon',targetId:id,alpha:.8}));
    const stagedNotes=(nowMs,distance)=>{
      const preview=renderer.lanePreview({nowMs,targets,earlySpawnDistanceWorldUnits:distance,
        gameplayLaneFrame:nowMs<cut?oldLane:newLane,transitionDestinationLaneFrame:nowMs<cut?newLane:null});
      return (preview?renderer.previewTracks(icons,preview):icons).map(o=>[o.targetId,o.alpha]);
    };
    for(const distance of [42,72]){
      renderer.setTransitionCueTimeline([{id:'near-cut',kind:'right',startMs:1000,endMs:cut}]);
      assert.deepEqual(stagedNotes(8899,distance),[['last',.8]]);
      assert.deepEqual(stagedNotes(8900,distance),[['last',.8],['falling',.8]]);
      assert.deepEqual(stagedNotes(9075,distance),[['last',.8],['landed',.4],['falling',.8]]);
      assert.deepEqual(stagedNotes(9250,distance),[['last',.8],['landed',.8],['falling',.8]]);
    }
    renderer.setTransitionCueTimeline([{id:'normal',kind:'right',startMs:1000,endMs:cut}]);
    assert.equal(stagedNotes(8899,undefined).length,3,'normal spawn is unchanged');
    for(const kind of ['bomb','obstacle']){
      const hazard=(id,ms)=>note(id,ms,{kind,...(kind==='obstacle'?{intervalStartMs:ms,intervalEndMs:ms+500}:{})});
      targets.splice(1,targets.length-1,hazard('landed',9500),hazard('falling',10400),hazard('outgoing',8800));
      icons.splice(1,icons.length-1,...targets.slice(1).map(({id})=>({kind,targetId:id,alpha:.8})));
      for(const distance of [42,72,undefined]){
        renderer.setTransitionCueTimeline([{id:`${kind}-${distance}`,kind:'right',startMs:1000,endMs:cut}]);
        const visible=[['last',.8],['landed',.8],['falling',.8],['outgoing',.8]];
        if(distance===undefined){assert.deepEqual(stagedNotes(8899,distance),visible);continue;}
        assert.deepEqual(stagedNotes(8899,distance),[['last',.8],['outgoing',.8]],`${kind} hidden through warning at ${distance}`);
        assert.deepEqual(stagedNotes(8900,distance),[['last',.8],['falling',.8],['outgoing',.8]]);
        assert.deepEqual(stagedNotes(9075,distance),[['last',.8],['landed',.4],['falling',.8],['outgoing',.8]]);
        assert.deepEqual(stagedNotes(9250,distance),visible);
      }
    }
    // Without a >> mark, the real lead bounds it: every old-lane note has spawned by cut - 1.9 s.
    renderer.setTransitionCueTimeline([{id:'late',kind:'right',startMs:1000,endMs:cut}]);
    renderer.lanePreview({nowMs:500,targets:[note('seen',2000)],gameplayLaneFrame:oldLane});
    for(const nowMs of [1000,4000,7000])assert.equal(reveal(nowMs,[]),0,`real spawn lead, not the Test setting, bounds the switch (${nowMs} ms)`);
    assert.ok(reveal(7300,[])>0,'switch from cut - real spawn lead');
    // A >> note up to 6 s before the warning (the assembly looks back that far) has left the frame
    // when the warning starts: it is remembered and still triggers the switch.
    renderer.setTransitionCueTimeline([{id:'late',kind:'right',startMs:5000,endMs:cut}]);
    const early=[note('early-final',4000,{laneChangeFinal:{turn:'right'}})];
    for(const nowMs of [2200,3000,4000])renderer.lanePreview({nowMs,targets:early,gameplayLaneFrame:oldLane});
    assert.equal(reveal(5000,[]),0);assert.equal(reveal(5175,[]),.5,'a >> note before the warning switches at the warning start');
    // Guards and knees are never the >> note; one after it must not flip the glass back.
    renderer.setTransitionCueTimeline([{id:'late',kind:'right',startMs:1000,endMs:cut}]);
    const mix=[note('punch-final',6000,{kind:'punch',laneChangeFinal:{turn:'right'}}),note('guard',8500,{kind:'guard'}),note('knee',8000,{kind:'knee'})];
    last=0;
    for(let nowMs=1000;nowMs<cut;nowMs+=50){
      const length=reveal(nowMs,mix.filter(t=>nowMs>=t.skyPreludeStartMs&&nowMs<=t.beatCenterMs+100));
      assert.ok(length>=last,`a guard or knee after the >> note does not flip the glass back (${nowMs} ms)`);
      last=length;
    }
    assert.equal(last,1,'switch completed from the >> note');
    // Notes whose spawn is clipped at song start understate the lead; a real lead wins.
    renderer.setTransitionCueTimeline([{id:'late',kind:'right',startMs:1000,endMs:cut}]);
    renderer.lanePreview({nowMs:0,targets:[note('opening',300,{normalSpawnMs:0,skyPreludeStartMs:0}),note('seen',2000)],gameplayLaneFrame:oldLane});
    assert.ok(reveal(7300,[])>0,'clipped song-start spawn does not delay the fallback to the cut');
  }
  // Assembly V4 lane-turns (360 selection), authoredXrLaneFrames at 5→6→5
  // o'clock. The cut drops transitionDestinationLaneFrame, not just the cue.
  const join=xrTrackJoinGeometry({radius:1,topHeight:.1},{scale:1/.42,position:{y:-1.4/.42},hitPlaneDistanceM:.84});
  const xrTrackJoin={nearZ:join.nearZ,edgeZ:join.edgeZ,floorTopY:join.floorTopY,trackY:join.trackY,joinWidth:join.joinWidthWU,depthWU:join.depthWU};
  const glass=buildGameplaySceneModel({presentation:'flow',nowMs:0,targets:[],xrTrackJoin}).objects.filter(o=>o.kind==='track');
  const body={x:0,y:0,z:2};
  renderer.setTransitionCueTimeline([{id:'six',kind:'right',startMs:1000,endMs:4764},{id:'five',kind:'left',startMs:6000,endMs:9764}]);
  for(const [cut,from,to] of [[4764,-150,-180],[9764,-180,-150]]){
    const oldLane={pivot:body,yawDegrees:from},newLane={pivot:body,yawDegrees:to};
    let heading;
    // Final old-lane note arrives 200 ms before the cut.
    const hitAt=cut-200,clamp=v=>Math.min(1,Math.max(0,v));
    for(const offset of [-3763,-3589,-200,-1,0,149,149,300]){
      const nowMs=cut+offset,oldLength=1-clamp((nowMs-hitAt)/350),newLength=clamp((nowMs-hitAt)/350);
      const final=nowMs<hitAt?{id:'final',beatCenterMs:hitAt}:{id:'final',beatCenterMs:hitAt,judgement:'hit',feedbackProgress:(nowMs-hitAt)/renderer.tuning.feedbackDurationMs};
      const frame={nowMs,targets:offset<0?[final]:[],
        ...(offset<0?{gameplayLaneFrame:oldLane,transitionDestinationLaneFrame:newLane}:{gameplayLaneFrame:newLane})};
      renderer.applyGameplayLaneFrame(frame.gameplayLaneFrame);
      renderer.updateSceneObjects(glass,{},renderer.lanePreview(frame));
      const [primary,other]=renderer.assetPools.get(glass[0].assetId);
      const [departing,arriving]=offset<0?[primary,other]:[other,primary];
      if(offset===-3763)heading=values(departing.forward);
      if(oldLength){
        near(values(departing.forward),heading,'old glass stays on original heading through cut');
        near([departing.getLocalScale().z/glass[0].scale.z],[oldLength],'late beat retains visible retraction');
      }else assert.equal(departing.enabled,false,'spent glass released');
      if(newLength)near([arriving.getLocalScale().z/glass[0].scale.z],[newLength],'destination grows from the final hit and remains full');
      else assert.ok(!arriving?.enabled,'no destination glass before the final hit');
      if(offset===-1){
        const timeline=renderer.transitionCueTimeline,{phase,cue}=sampleTransitionCue(timeline,nowMs);
        Object.assign(renderer.transitionSign,{theme:timeline.theme,drawnKey:`${timeline.theme}/${cue.kind}/${phase}/${timeline.durations.boxing}`});
        renderer.syncTransitionSign(frame,{objects:glass});
        const p=root.getLocalPosition(),s=root.getLocalScale().x;
        near(values(root.forward),heading,'360 sign faces down departing lane');
        near([p.x,p.y,p.z],[body.x,join.trackY+4.25*s,body.z-join.depthWU],'360 sign centered just above the far edge');
        assert.ok(p.y-4.2*s>join.trackY,'entire 360 frame clears glass');
        const modeScale=(join.depthWU-body.z)/20.2;
        near([s/(body.z-p.z)/(modeScale/join.depthWU)],[.75],'projected width relative to mode');
      }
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
