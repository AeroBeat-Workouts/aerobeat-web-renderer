import assert from 'node:assert/strict';
import * as pc from 'playcanvas';
import { buildGameplaySceneModel, createAeroPlayCanvasRenderer } from '../src/index.js';

const near = (a,b) => assert.ok(Math.abs(a-b)<1e-6, `${a} != ${b}`);
const renderer = createAeroPlayCanvasRenderer();
renderer.app = {};
renderer.gameplayLaneRoot = new pc.Entity('lane');
renderer.hosted = {flat:{offUpdate(){}}};
const root = renderer.createEquipmentPoseRoot('equipment/flow-saber-v1:left_wrist');
const tip = new pc.Entity('tip');
root.addChild(tip);
tip.setLocalPosition(.75,0,0);
const orientation = new pc.Quat().setFromEulerAngles(0,0,45);
for(const k of [.85,.7,1]) {
  renderer.setHostedFlatLanePitch(k);
  for(const column of [0,1,2,3]) {
    renderer.applyResolvedEquipmentPose(root,{anchor:{x:column,y:1,z:0},scale:1,orientation});
    near(root.getPosition().x,(column-1.5)*k);
    near(tip.getPosition().x,(column-1.5+.75*Math.SQRT1_2)*k);
    near(tip.getPosition().y,1+.75*Math.SQRT1_2);
  }
}
renderer.setHostedFlatLanePitch(.7);
renderer.stopHostedFlat();
assert.equal(root.parent,renderer.gameplayRoot);
renderer.xr={presenting:true};
renderer.setHostedFlatLanePitch(.85);
assert.equal(root.parent,renderer.gameplayRoot);

const note={id:'note',kind:'flow',hand:'left',family:'flow',cell:0,cells:[],lane:null,beatCenterMs:1000,direction:'right',judgement:'pending'};
const bomb={...note,id:'bomb',kind:'bomb',family:'bomb',hand:'neutral',cell:3};
const wall={...note,id:'wall',kind:'obstacle',family:'weave',cell:null,cells:[2,3,6,7,10,11],lane:'left',intervalStartMs:900,intervalEndMs:1100,gameplayGeometry:{schema:'aerobeat/obstacle_gameplay_geometry',version:1,coordinateSpace:'aerobeat_top_left_grid',x:2,y:0,width:2,height:3}};
for(const presentation of ['flow','boxing_lanes','boxing_spatial_grid']) {
  const frame={presentation,nowMs:1000,timingWindowBeforeMs:180,timingWindowAfterMs:180,targets:presentation==='flow'?[note,bomb,wall]:[wall]};
  const original=buildGameplaySceneModel(frame);
  assert.deepEqual(buildGameplaySceneModel({...frame,lanePitch:1}),original);
  for(const lanePitch of [.85,.7]) {
    const projected=buildGameplaySceneModel({...frame,lanePitch});
    for(const {id} of frame.targets) {
      const obj=original.objects.find(o=>o.targetId===id && o.assetId);
      assert.ok(obj,id);
      const result=projected.objects.find(o=>o.id===obj.id);
      near(result.position.x,obj.position.x*lanePitch);
      near(result.scale.x,obj.scale.x*(id==='wall'?lanePitch:1));
    }
    assert.deepEqual(buildGameplaySceneModel(frame),original);
  }
}
console.log('Hosted lane pitch: four anchors, rotated tips, reset, glyphs and walls passed.');
