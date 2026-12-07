// Production importer/palette/actor source tests, not art or GPU acceptance.
import assert from 'node:assert/strict';
import * as pc from 'playcanvas';
import { importGhostBodyGlb } from '../src/ghost-body-import.js';
import { standardSkinPalette } from '../src/ghost-standard-skin.js';
import { ghostBodySurface, exportGhostBodyGlb } from '../src/ghost-body.js';
import { GhostActor, normalizeGhostFrame } from '../src/ghost-actor.js';
import { GhostBodyRender } from '../src/ghost-body-render.js';
import { createEquipmentConfigIdentity, createResolvedEquipmentPose, equipmentEulerDegreesToQuaternion, saberCapsuleGeometry, gloveObbGeometry } from '@aerobeat/web-contracts/equipment-pose-contracts';
const identity=()=>Array.from(new pc.Mat4().data);
const close=(a,b)=>{assert.equal(a.length,b.length);a.forEach((n,i)=>assert.ok(Math.abs(n-b[i])<2e-5,`${i}: ${n} != ${b[i]}`));};
let cases=0;
const test=(name,run)=>{run();console.log(`ok ${++cases} - ${name}`);};
function fixture(count=29){
  const names=['Root','LeftArm','LeftArmTwist','LeftForeArm','LeftForeArmTwist','LeftWrist','LeftHand'];
  const nodes=Array.from({length:count},(_,i)=>({name:names[i]??`Joint${i}`,translation:[1,0,0],...(i<6?{children:[i+1]}:{})}));
  // Extra joints are root children, not a fixed palette/16-slot correspondence.
  if(count>7)nodes[0].children.push(...Array.from({length:count-7},(_,i)=>i+7));
  nodes.push({mesh:0,skin:0});
  const inverse=new Float32Array(count*16);
  for(let i=0;i<count;i++){const m=identity();m[12]=-(i<=6?i+1:2);inverse.set(m,i*16);}
  const doc={asset:{version:'2.0',extras:{aerobeatRig:'standard-v1'}},nodes,scenes:[{nodes:[0,count]}],scene:0,skins:[{joints:Array.from({length:count},(_,i)=>i),inverseBindMatrices:5}],meshes:[{primitives:[{indices:4,attributes:{POSITION:0,NORMAL:1,JOINTS_0:2,WEIGHTS_0:3}}]}],bufferViews:[],accessors:[],buffers:[],animations:[]};
  const arrays=[new Float32Array([7,0,0,7,1,0,7,0,1]),new Float32Array([0,0,1,0,0,1,0,0,1]),new Uint8Array([6,0,0,0,6,0,0,0,6,0,0,0]),new Float32Array([1,0,0,0,1,0,0,0,1,0,0,0]),new Uint32Array([0,1,2]),inverse];
  function add(array,type,componentType=5126){const id=arrays.length;arrays.push(array);return id;}
  const time=add(new Float32Array([0]),'SCALAR'),q90=[0,0,Math.SQRT1_2,Math.SQRT1_2];
  const flow=add(new Float32Array(q90),'VEC4'),boxing=add(new Float32Array([0,Math.SQRT1_2,0,Math.SQRT1_2]),'VEC4');
  doc.animations=[{name:'Flow',samplers:[{input:time,output:flow}],channels:[{sampler:0,target:{node:1,path:'rotation'}}]},{name:'Boxing',samplers:[{input:time,output:boxing,interpolation:'STEP'}],channels:[{sampler:0,target:{node:5,path:'rotation'}}]}];
  return {doc,arrays};
}
function morphFixture(){
  const f=fixture(31),mesh=f.doc.meshes[0];
  mesh.extras={targetNames:['grip','fist']};mesh.weights=[0,0];
  mesh.primitives[0].targets=[{POSITION:9,NORMAL:10},{POSITION:11,NORMAL:12}];
  f.arrays.push(new Float32Array([.2,0,0,.2,0,0,.2,0,0]),new Float32Array([0,1,-1,0,1,-1,0,1,-1]),new Float32Array([0,.3,0,0,.3,0,0,.3,0]),new Float32Array([1,0,0,1,0,0,1,0,0]));
  return f;
}
function pack(f){
  let size=0;f.doc.bufferViews=[];f.doc.accessors=[];
  f.arrays.forEach((a,i)=>{size=(size+3)&~3;f.doc.bufferViews.push({buffer:0,byteOffset:size,byteLength:a.byteLength});const type=i<2||i>=9?'VEC3':i===4||i===6?'SCALAR':i===5?'MAT4':'VEC4',width={SCALAR:1,VEC3:3,VEC4:4,MAT4:16}[type];f.doc.accessors.push({bufferView:i,type,count:a.length/width,componentType:a instanceof Uint8Array?5121:a instanceof Uint32Array?5125:5126});size+=a.byteLength;});
  size=(size+3)&~3;f.doc.buffers=[{byteLength:size}];
  const json=new TextEncoder().encode(JSON.stringify(f.doc)),len=(json.length+3)&~3,bytes=new Uint8Array(28+len+size),v=new DataView(bytes.buffer);
  v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,bytes.length,true);v.setUint32(12,len,true);v.setUint32(16,0x4e4f534a,true);bytes.fill(32,20,20+len);bytes.set(json,20);v.setUint32(20+len,size,true);v.setUint32(24+len,0x004e4942,true);
  f.arrays.forEach((a,i)=>bytes.set(new Uint8Array(a.buffer,a.byteOffset,a.byteLength),28+len+f.doc.bufferViews[i].byteOffset));return bytes;
}
const bytes=pack(fixture()),surface=importGhostBodyGlb(bytes),rig=surface.standardRig;
test('29-joint actual hierarchy and inverse binds give identity rest palette',()=>{
  assert.equal(rig.jointNodes.length,29);close([...standardSkinPalette(rig,surface.inverseBindMatrices).palette],Array.from({length:29},identity).flat());
  assert.equal(rig.names[4],'LeftForeArmTwist');assert.equal(rig.parents[5],4);assert.equal(rig.parents[6],5);
});
test('rotated rest matrix and non-joint ancestors are honored with real inverse binds',()=>{
  const f=fixture(),rotation=new pc.Quat().setFromEulerAngles(0,0,90),root=new pc.Mat4().setTRS(new pc.Vec3(1,0,0),rotation,pc.Vec3.ONE);
  delete f.doc.nodes[0].translation;f.doc.nodes[0].matrix=[...root.data];
  // Add a helper above the joint root. Mesh stays independent/identity.
  const helper=f.doc.nodes.length;f.doc.nodes.push({translation:[0,0,2],children:[0]});f.doc.scenes[0].nodes=[helper,29];
  for(let i=0;i<29;i++){
    const world=new pc.Mat4().setTRS(new pc.Vec3(1,i<=6?i:1,2),rotation,pc.Vec3.ONE);
    f.arrays[5].set(new pc.Mat4().invert(world).data,i*16);
  }
  const s=importGhostBodyGlb(pack(f)),rest=standardSkinPalette(s.standardRig,s.inverseBindMatrices);
  close([...rest.palette],Array.from({length:29},identity).flat());close([...rest.world.subarray(6*16+12,6*16+15)],[1,6,2]);
  const pose=standardSkinPalette(s.standardRig,s.inverseBindMatrices,'Flow');
  close([...pose.world.subarray(2*16+12,2*16+15)],[0,1,2]);
});
test('parent rotation moves entire arm/twist/wrist/hand chain, not palette slots',()=>{
  const {world,palette}=standardSkinPalette(rig,surface.inverseBindMatrices,'Flow');
  for(let i=1;i<7;i++)close([...world.subarray(i*16+12,i*16+15)],[2,i-1,0]);
  const p=new pc.Mat4().set([...palette.subarray(6*16,7*16)]).transformPoint(new pc.Vec3(7,0,0));close(p.toArray(),[2,5,0]);
  close([...palette.subarray(7*16,8*16)],identity());
});
test('wrist rotation affects hand orientation and vertices, selection/rest are distinct',()=>{
  const rest=standardSkinPalette(rig,surface.inverseBindMatrices),box=standardSkinPalette(rig,surface.inverseBindMatrices,'Boxing');
  close([...box.world.subarray(6*16+12,6*16+15)],[6,0,-1]);
  assert.notDeepEqual(box.palette,rest.palette);assert.throws(()=>standardSkinPalette(rig,surface.inverseBindMatrices,'flow'),/ghost_body_pose_invalid/);
});
test('twist channels rotate at their real hierarchy positions and retain rest translations',()=>{
  const f=fixture();f.doc.animations[0].channels[0].target.node=4;
  const s=importGhostBodyGlb(pack(f)),result=standardSkinPalette(s.standardRig,s.inverseBindMatrices,'Flow');
  close([...result.world.subarray(5*16+12,5*16+15)],[5,1,0]);close([...result.world.subarray(6*16+12,6*16+15)],[5,2,0]);
  const m=new pc.Mat4().set([...result.world.subarray(6*16,7*16)]);close(m.getScale().toArray(),[1,1,1]);
});
for(const [name,change] of [
  ['missing opt-in',f=>delete f.doc.asset.extras],['nonunit rest scale',f=>f.doc.nodes[2].scale=[1,1.1,1]],
  ['translation pose',f=>f.doc.animations[0].channels[0].target.path='translation'],['scale pose',f=>f.doc.animations[0].channels[0].target.path='scale'],
  ['nonunit quaternion',f=>f.arrays[7][3]=.5],['moving quaternion keys',f=>{f.arrays[6]=new Float32Array([0,1]);f.arrays[7]=new Float32Array([0,0,0,1,0,0,1,0]);f.arrays[8]=new Float32Array([0,0,0,1,0,0,0,1]);}],
  ['cubic interpolation',f=>f.doc.animations[0].samplers[0].interpolation='CUBICSPLINE'],['cycle',f=>f.doc.nodes[6].children=[0]],
  ['duplicate parent',f=>f.doc.nodes[7].children=[6]],['bad inverse bind',f=>f.arrays[5][12]+=.1],['missing Boxing',f=>f.doc.animations.pop()],
  ['null placement',f=>f.doc.animations[0].extras={rootTranslation:null}],['nonvertical placement',f=>f.doc.animations[0].extras={rootTranslation:[1,0,0]}],['nonfinite placement',f=>f.doc.animations[0].extras={rootTranslation:[0,Infinity,0]}],
  ['mesh pose',f=>f.doc.animations[0].channels[0].target.node=29],['33 joints',f=>f.doc.skins[0].joints.push(29,30,31,32)],
])test(`reject ${name}`,()=>{const f=fixture();change(f);assert.throws(()=>importGhostBodyGlb(pack(f)),/ghost_body_glb_invalid/);});
test('standard high index65536 and exact point normals/joints/weights survive',()=>{
  const f=fixture(),count=65537;
  f.arrays[0]=new Float32Array(count*3);f.arrays[1]=new Float32Array(count*3);f.arrays[2]=new Uint8Array(count*4);f.arrays[3]=new Float32Array(count*4);f.arrays[4]=new Uint32Array([0,1,65536]);
  for(let i=0;i<count;i++){f.arrays[1][i*3+2]=1;f.arrays[2][i*4]=6;f.arrays[3][i*4]=1;}
  const s=importGhostBodyGlb(pack(f));assert.ok(s.indices instanceof Uint32Array);assert.equal(s.indices[2],65536);
  for(const key of ['positions','normals','joints','weights'])assert.deepEqual(s.points[key],s[key]);
});
test('32 joints supported and identical repeated keys accepted',()=>{
  const f=fixture(32);f.arrays[6]=new Float32Array([0,1]);f.arrays[7]=new Float32Array([...f.arrays[7],...f.arrays[7]]);f.arrays[8]=new Float32Array([...f.arrays[8],...f.arrays[8]]);
  assert.equal(importGhostBodyGlb(pack(f)).standardRig.jointNodes.length,32);
});
test('dense two-target GLB retains names/deltas and exact base31 skin streams',()=>{
  const f=morphFixture(),bytes=pack(f),s=importGhostBodyGlb(bytes),base=importGhostBodyGlb(pack(fixture(31)));
  assert.deepEqual(s.morphTargets.map(t=>t.name),['grip','fist']);assert.equal(s.standardRig.jointNodes.length,31);
  for(const key of ['positions','normals','indices','joints','weights','bindMatrices','inverseBindMatrices'])assert.deepEqual(s[key],base[key]);
  assert.deepEqual(s.morphTargets[0].positions,f.arrays[9]);bytes.fill(0);assert.deepEqual(s.morphTargets[1].normals,f.arrays[12]);
  f.doc.meshes[0].extras.targetNames.reverse();f.doc.meshes[0].primitives[0].targets.reverse();assert.equal(importGhostBodyGlb(pack(f)).morphTargets[0].name,'fist');
});
for(const [name,change] of [
  ['missing names',f=>delete f.doc.meshes[0].extras],['unknown name',f=>f.doc.meshes[0].extras.targetNames[0]='curl'],
  ['one target',f=>f.doc.meshes[0].primitives[0].targets.pop()],['missing normal delta',f=>delete f.doc.meshes[0].primitives[0].targets[0].NORMAL],
  ['short delta',f=>f.arrays[9]=new Float32Array(6)],['nonfinite delta',f=>f.arrays[9][0]=NaN],
  ['zero endpoint normal',f=>f.arrays[10]=new Float32Array([0,0,-1,0,0,-1,0,0,-1])],
  ['nonzero default weight',f=>f.doc.meshes[0].weights=[1,0]],['nonzero node weight',f=>f.doc.nodes[31].weights=[0,1]],
])test(`reject morph ${name}`,()=>{const f=morphFixture();change(f);assert.throws(()=>importGhostBodyGlb(pack(f)),/ghost_body_glb_invalid/);});
const canvas={id:'standard-skin-source',width:100,height:100},app=new pc.AppBase(canvas),options=new pc.AppOptions();options.graphicsDevice=new pc.NullGraphicsDevice(canvas,{});options.componentSystems=[pc.RenderComponentSystem];app.init(options);
const identityConfig=createEquipmentConfigIdentity({schema:'aerobeat/equipment_config_identity',version:1,algorithm:'sha256',value:'1'.repeat(64)});
const frame=normalizeGhostFrame({mode:'flow',head:{x:1.5,y:2.95,z:.2},opacity:.6,equipmentPoses:['left_wrist','right_wrist'].map((role,i)=>createResolvedEquipmentPose({role,mode:'flow',anchor:{x:1.5+(i?1:-1)*.6,y:2.1,z:.05},scale:1,orientation:equipmentEulerDegreesToQuaternion({x:15,y:20,z:30}),geometryIdentity:saberCapsuleGeometry.identity,configIdentity:identityConfig}))});
try{
test('static morph selection updates both real mesh streams and CPU bounds before the unchanged31-bone skin',()=>{
  const s=importGhostBodyGlb(pack(morphFixture())),base=s.positions.slice(),root=new pc.Entity('morph-review',app);app.root.addChild(root);
  const body=new GhostBodyRender(app.graphicsDevice,root,app,s);let uploads=0;
  for(const mesh of body.meshes){const set=mesh.setPositions.bind(mesh);mesh.setPositions=(...args)=>{uploads++;return set(...args);};}
  try{
    assert.equal(body.palette.length,512);assert.deepEqual([...body.morphWeights],[0,0]);assert.equal(body.morphRevision,0);
    for(const [pose,index,normal] of [['Flow',0,[0,1,0]],['Boxing',1,[Math.SQRT1_2,0,Math.SQRT1_2]],[null,-1,[0,0,1]]]){
      body.setBodyPose(pose);const revision=body.morphRevision,positions=base.map((v,i)=>v+(index<0?0:s.morphTargets[index].positions[i]));
      assert.deepEqual([...body.morphWeights],index<0?[0,0]:index===0?[1,0]:[0,1]);
      for(const mesh of body.meshes){
        const p=[],n=[],j=[],w=[];mesh.getPositions(p);mesh.getNormals(n);mesh.getVertexStream(pc.SEMANTIC_ATTR8,j);mesh.getVertexStream(pc.SEMANTIC_ATTR9,w);
        close(p,[...positions]);close(n,[...normal,...normal,...normal]);assert.deepEqual(j,[...s.joints]);assert.deepEqual(w,[...s.weights]);
      }
      const palette=standardSkinPalette(s.standardRig,s.inverseBindMatrices,pose).palette;
      close([...body.palette.subarray(0,palette.length)],[...palette]);assert.equal(body.material.getParameter('uBones[0]').data,body.palette);
      const transformed=[];for(let i=0;i<positions.length;i+=3)transformed.push(new pc.Mat4().set([...palette.subarray(6*16,7*16)]).transformPoint(new pc.Vec3(...positions.subarray(i,i+3))).toArray());
      close(body.localBounds.center.toArray(),[0,1,2].map(k=>(Math.min(...transformed.map(p=>p[k]))+Math.max(...transformed.map(p=>p[k])))/2));
      for(const style of ['mesh','particles','shader']){body.setStyle(style);body.setBodyPose(pose);body.update([],1);assert.equal(body.morphRevision,revision);}
      assert.deepEqual(s.positions,base);
    }
    assert.equal(uploads,6);assert.equal(body.morphRevision,3);const indices=[];body.meshes[0].getIndices(indices);assert.deepEqual(indices,[...s.indices]);
    assert.throws(()=>body.setHandMode('wrong'),/ghost_hand_mode_invalid/);
  }finally{body.destroy();root.destroy();}
});
test('live mode caches grip/fist, but explicit neutral/Flow/Boxing own shape across frames/recreation and restore exact base streams',()=>{
  const actor=new GhostActor();try{
    actor.setBodyGlb(pack(morphFixture()));actor.setFrame(app,app.root,frame);
    assert.deepEqual([...actor.body.morphWeights],[1,0]);const revision=actor.body.morphRevision;
    actor.setFrame(app,app.root,frame);actor.setEffectTime(1000);assert.equal(actor.body.morphRevision,revision);
    const boxing=normalizeGhostFrame({...frame,mode:'boxing',equipmentPoses:frame.equipmentPoses.map(p=>createResolvedEquipmentPose({...p,mode:'boxing',geometryIdentity:gloveObbGeometry.identity}))});
    actor.setFrame(app,app.root,boxing);assert.deepEqual([...actor.body.morphWeights],[0,1]);assert.equal(actor.bodyPose,null);
    for(const [pose,weights] of [[null,[0,0]],['Flow',[1,0]],['Boxing',[0,1]],[null,[0,0]]]){
      actor.setBodyPose(pose);
      for(const inspectionFrame of [frame,boxing,frame]){
        actor.setFrame(app,app.root,inspectionFrame);actor.setEffectTime(1016);
        assert.equal(actor.bodyPose,pose);assert.deepEqual([...actor.body.morphWeights],weights);
        if(pose===null)for(const mesh of actor.body.meshes){
          const positions=[],normals=[];mesh.getPositions(positions);mesh.getNormals(normals);
          assert.deepEqual(new Float32Array(positions),actor.surface.positions);assert.deepEqual(new Float32Array(normals),actor.surface.normals);
        }
      }
    }
    // Explicit neutral survives replacement/recreation even with a Flow frame.
    actor.setBodyGlb(pack(morphFixture()));assert.deepEqual([...actor.body.morphWeights],[0,0]);
    app.graphicsDevice.fire('devicelost');actor.setFrame(app,app.root,frame);assert.deepEqual([...actor.body.morphWeights],[0,0]);
    actor.setBodyGlb(null);assert.equal(actor.body.morphWeights.length,0);assert.equal(actor.authoredBodyPose,false);
  }finally{actor.destroy();}
});
test('direct production body API selects static pose and applies whole-character grounding once',()=>{
  const f=fixture();f.doc.animations[0].extras={rootTranslation:[0,-.3,0]};f.doc.animations[1].extras={rootTranslation:[0,-.6,0]};
  const s=importGhostBodyGlb(pack(f)),root=new pc.Entity('direct-review-root',app);app.root.addChild(root);root.setLocalPosition(3,4,5);
  const body=new GhostBodyRender(app.graphicsDevice,root,app,s),restNodes=s.standardRig.localMatrices.slice();
  try{
    assert.equal(body.bodyPose,null);close(body.entity.getLocalPosition().toArray(),[0,0,0]);
    body.setBodyPose('Flow');const palette=body.palette.slice();
    close([...palette.subarray(0,29*16)],[...standardSkinPalette(s.standardRig,s.inverseBindMatrices,'Flow').palette]);
    close(body.entity.getLocalPosition().toArray(),[0,-.3,0]);
    const skinned=new pc.Mat4().set([...palette.subarray(6*16,7*16)]).transformPoint(new pc.Vec3(7,0,0));
    close(body.entity.getWorldTransform().transformPoint(skinned).toArray(),[5,8.7,5]);
    for(const style of ['mesh','shader','particles']){
      body.setStyle(style);body.update([],0.45);assert.deepEqual(body.palette,palette);assert.equal(body.material.getParameter('uOpacity').data,.45);
      const fake=Array.from({length:16},()=>({getLocalTransform(){throw new Error('old16 must not be consumed');}}));body.update(fake,.45);assert.deepEqual(body.palette,palette);close(body.entity.getLocalPosition().toArray(),[0,-.3,0]);
    }
    body.setBodyPose('Boxing');close(body.entity.getLocalPosition().toArray(),[0,-.6,0]);
    assert.throws(()=>body.setBodyPose('unknown'),/ghost_body_pose_invalid/);assert.equal(body.bodyPose,'Boxing');close(body.entity.getLocalPosition().toArray(),[0,-.6,0]);
    body.setBodyPose(null);close(body.entity.getLocalPosition().toArray(),[0,0,0]);close([...body.palette.subarray(0,29*16)],Array.from({length:29},identity).flat());assert.deepEqual(s.standardRig.localMatrices,restNodes);
  }finally{body.destroy();root.destroy();}
});
test('actor delegates grounding selection and reports world joint placement once',()=>{
  const f=fixture();f.doc.animations[0].extras={rootTranslation:[0,-.3,0]};const actor=new GhostActor();
  try{actor.setBodyGlb(pack(f));actor.setBodyPose('Flow');actor.setFrame(app,app.root,frame);close(actor.body.entity.getLocalPosition().toArray(),[0,-.3,0]);const world=actor.boneWorldMatrices;close([...world.subarray(6*16+12,6*16+15)],[-1.3,4.4,-4.5]);actor.setEffectTime(100);close(actor.body.entity.getLocalPosition().toArray(),[0,-.3,0]);actor.setBodyPose(null);close(actor.body.entity.getLocalPosition().toArray(),[0,0,0]);}finally{actor.destroy();}
});
test('real actor authored palette survives native frames, all styles and root once; default restores',()=>{
  const actor=new GhostActor();try{
    actor.setBodyGlb(bytes);actor.setBodyPose('Flow');actor.setFrame(app,app.root,frame);
    const expected=standardSkinPalette(rig,surface.inverseBindMatrices,'Flow').palette;close([...actor.body.palette.subarray(0,expected.length)],[...expected]);
    const originalParts=actor.parts.slice(0,16).map(n=>[...n.getLocalTransform().data]),tool=actor.wrists[0].getLocalPosition().clone();
    const world=actor.boneWorldMatrices,localWorld=standardSkinPalette(rig,surface.inverseBindMatrices,'Flow').world,root=actor.root.getWorldTransform();
    close([...world.subarray(6*16,7*16)],[...new pc.Mat4().mul2(root,new pc.Mat4().set([...localWorld.subarray(6*16,7*16)])).data]);
    const moved=structuredClone(frame);moved.head.x+=.4;moved.equipmentPoses[0].anchor.x+=.3;actor.setFrame(app,app.root,moved);actor.setEffectTime(100);
    assert.notDeepEqual(actor.parts.slice(0,16).map(n=>[...n.getLocalTransform().data]),originalParts);assert.notDeepEqual(actor.wrists[0].getLocalPosition(),tool);
    close([...actor.body.palette.subarray(0,expected.length)],[...expected]);
    for(const style of ['mesh','particles','shader']){actor.setStyle(style);assert.equal(actor.describe().bodyDrawCalls,1);assert.equal(actor.describe().bodyTextureCount,0);assert.equal(actor.describe().bodyBoneCount,29);assert.equal(actor.describe().bodyPoseSource,'authored-rotation-clip');const p=[];actor.body.meshes[style==='particles'?1:0].getPositions(p);close(p,[...surface.positions]);}
    const prior=actor.bodyPose;assert.throws(()=>actor.setBodyPose('bad'),/ghost_body_pose_invalid/);assert.equal(actor.bodyPose,prior);
    actor.setBodyPose('Boxing');assert.notDeepEqual(actor.body.palette.subarray(0,expected.length),expected);actor.setBodyPose(null);close([...actor.body.palette.subarray(0,expected.length)],Array.from({length:29},identity).flat());assert.equal(actor.describe().bodyPoseSource,'gltf-rest');
    actor.setBodyGlb(null);assert.equal(actor.surface,ghostBodySurface);assert.equal(actor.bodyPose,null);assert.equal(actor.describe().bodyBoneCount,16);assert.ok(!Object.hasOwn(actor.describe(),'bodyPoseSource'));assert.throws(()=>actor.setBodyPose('Flow'),/ghost_body_pose_invalid/);
    assert.equal(importGhostBodyGlb(exportGhostBodyGlb('shader')).standardRig,undefined);
  }finally{actor.destroy();}
});}finally{app.destroy();}
console.log(JSON.stringify({result:'PASS',cases,evidenceLevel:'source-only/null-device',checks:'production hierarchy/inverse binds/static quaternion channels/twists/wrist/hand/rest/clip selection/root once/legacy preservation/style uploads; no actual asset or GPU acceptance'}));
