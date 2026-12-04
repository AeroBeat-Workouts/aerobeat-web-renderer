// Source-only native PlayCanvas transforms. No browser, GPU, or simulated scene model.
import assert from 'node:assert/strict';
import * as pc from 'playcanvas';
import { createAeroPlayCanvasRenderer } from '../src/index.js';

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
console.log('PASS gameplay lane: real Entity/Mat4 pivot yaw, pooled note/track/equipment/cursor/aftermath/feedback ancestry, sign child transform, fixed world/camera/environment/rig, seek/reset, atomic invalid input. Source-only; no browser/GPU acceptance.');
