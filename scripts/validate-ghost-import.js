// Source-only roundtrip/real uploaded buffers on NullGraphicsDevice; NOT anatomy or GPU acceptance.
import assert from 'node:assert/strict';
import * as pc from 'playcanvas';
import { ghostBodySurface as canonical, exportGhostBodyGlb } from '../src/ghost-body.js';
import { importGhostBodyGlb } from '../src/ghost-body-import.js';
import { GhostActor, normalizeGhostFrame } from '../src/ghost-actor.js';
import { createEquipmentConfigIdentity, createResolvedEquipmentPose, equipmentEulerDegreesToQuaternion, saberCapsuleGeometry, gloveObbGeometry } from '@aerobeat/web-contracts/equipment-pose-contracts';

const original=exportGhostBodyGlb('shader');
function unpack(bytes=original){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),length=v.getUint32(12,true);
  return {doc:JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+length))),bin:bytes.slice(28+length)};
}
function pack({doc,bin}){
  const text=new TextEncoder().encode(JSON.stringify(doc)),length=(text.length+3)&~3,bytes=new Uint8Array(28+length+bin.length),v=new DataView(bytes.buffer);
  v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,bytes.length,true);v.setUint32(12,length,true);v.setUint32(16,0x4e4f534a,true);bytes.fill(32,20,20+length);bytes.set(text,20);v.setUint32(20+length,bin.length,true);v.setUint32(24+length,0x004e4942,true);bytes.set(bin,28+length);return bytes;
}
function accessor(f,id){
  const a=f.doc.accessors[id],b=f.doc.bufferViews[a.bufferView],offset=(b.byteOffset??0)+(a.byteOffset??0),n=a.count*({SCALAR:1,VEC3:3,VEC4:4,MAT4:16}[a.type]);
  return new ({5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType])(f.bin.buffer,offset,n);
}
let cases=0;
function test(name,run){run();console.log(`ok ${++cases} - ${name}`);}
function reject(change){const f=unpack();change(f);assert.throws(()=>importGhostBodyGlb(pack(f)),/ghost_body_glb_invalid/);}
const loaded=importGhostBodyGlb(original);
test('exported geometry and binds roundtrip exactly, owning all streams',()=>{
  for(const key of ['positions','normals','indices','joints','weights','bindMatrices','inverseBindMatrices'])assert.deepEqual(loaded[key],canonical[key],key);
  for(const key of ['positions','normals','joints','weights']){assert.deepEqual(loaded.points[key],loaded[key]);assert.notEqual(loaded.points[key],loaded[key]);}
  original.fill(0);assert.deepEqual(loaded.positions,canonical.positions);
  const file=exportGhostBodyGlb('shader'),wrapped=new Uint8Array(file.length+11);wrapped.set(file,7);
  assert.deepEqual(importGhostBodyGlb(wrapped.subarray(7,7+file.length)).indices,canonical.indices);
  assert.deepEqual(importGhostBodyGlb(file.buffer).joints,canonical.joints);
});
// Restore source fixture after input-ownership test.
original.set(exportGhostBodyGlb('shader'));
test('reordered skin joints remap streams and inverse binds exactly',()=>{
  const f=unpack(),skin=f.doc.skins[0],a=f.doc.meshes[0].primitives[0].attributes;
  skin.joints.reverse();const inverse=accessor(f,skin.inverseBindMatrices),copy=inverse.slice();
  for(let i=0;i<16;i++)inverse.set(copy.subarray((15-i)*16,(16-i)*16),i*16);
  const joints=accessor(f,a.JOINTS_0);for(let i=0;i<joints.length;i++)joints[i]=15-joints[i];
  const result=importGhostBodyGlb(pack(f));assert.deepEqual(result.joints,canonical.joints);assert.deepEqual(result.inverseBindMatrices,canonical.inverseBindMatrices);
  const names=['head','neck','torso','hips','left-thigh','left-shin','left-foot','right-thigh','right-shin','right-foot','left-upper-arm','left-forearm','left-hand','right-upper-arm','right-forearm','right-hand'];
  f.doc.nodes.slice(1).forEach((n,i)=>n.name=`ghost-${names[i]}`);
  assert.deepEqual(importGhostBodyGlb(pack(f)).joints,canonical.joints);
});
test('interleaved position accessor and padded offsets decode exactly',()=>{
  const f=unpack(),id=f.doc.meshes[0].primitives[0].attributes.POSITION,a=f.doc.accessors[id],source=accessor(f,id).slice(),offset=f.bin.length,extra=new Uint8Array(a.count*16+4),v=new DataView(extra.buffer);
  for(let i=0;i<a.count;i++)for(let k=0;k<3;k++)v.setFloat32(4+i*16+k*4,source[i*3+k],true);
  const merged=new Uint8Array(offset+extra.length);merged.set(f.bin);merged.set(extra,offset);f.bin=merged;
  a.bufferView=f.doc.bufferViews.length;a.byteOffset=4;f.doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:extra.length,byteStride:16});f.doc.buffers[0].byteLength=merged.length;
  assert.deepEqual(importGhostBodyGlb(pack(f)).positions,canonical.positions);
});
for(const [name,change] of [
  ['external buffer',f=>f.doc.buffers[0].uri='body.bin'],
  ['animation',f=>f.doc.animations=[{}]],['textures',f=>f.doc.textures=[{}]],
  ['compressed primitive',f=>f.doc.meshes[0].primitives[0].extensions={KHR_draco_mesh_compression:{}}],
  ['points instead of triangles',f=>f.doc.meshes[0].primitives[0].mode=0],
  ['extra primitive',f=>f.doc.meshes[0].primitives.push(f.doc.meshes[0].primitives[0])],
  ['morphs',f=>f.doc.meshes[0].primitives[0].targets=[]],
  ['wrong name',f=>f.doc.nodes[1].name='Hips'],
  ['duplicate palette name',f=>f.doc.nodes[2].name=f.doc.nodes[1].name],
  ['duplicate joint',f=>f.doc.skins[0].joints[1]=f.doc.skins[0].joints[0]],
  ['changed bind',f=>f.doc.nodes[1].matrix[12]=.01],
  ['mesh transform',f=>f.doc.nodes[0].translation=[1,0,0]],
  ['hierarchy',f=>f.doc.nodes[1].children=[2]],
  ['missing scene joint',f=>f.doc.scenes[0].nodes.pop()],
  ['changed inverse bind',f=>accessor(f,f.doc.skins[0].inverseBindMatrices)[0]+=.01],
  ['sparse accessor',f=>f.doc.accessors[0].sparse={}],
  ['out-of-view accessor',f=>f.doc.accessors[0].byteOffset=4],
  ['mismatched count',f=>f.doc.accessors[1].count--],
  ['normalized joints',f=>f.doc.accessors[f.doc.meshes[0].primitives[0].attributes.JOINTS_0].normalized=true],
  ['joint16',f=>accessor(f,f.doc.meshes[0].primitives[0].attributes.JOINTS_0)[0]=16],
  ['negative weight',f=>accessor(f,f.doc.meshes[0].primitives[0].attributes.WEIGHTS_0)[0]=-.1],
  ['unnormalized weight',f=>accessor(f,f.doc.meshes[0].primitives[0].attributes.WEIGHTS_0)[0]=2],
  ['nonfinite position',f=>accessor(f,0)[0]=NaN],
  ['out-of-range triangle',f=>accessor(f,f.doc.meshes[0].primitives[0].indices)[0]=65535],
])test(`reject ${name}`,()=>reject(change));
test('reject malformed GLB headers and truncated input',()=>{
  for(const offset of [0,4,8,12,16]){const bytes=original.slice();bytes[offset]^=1;assert.throws(()=>importGhostBodyGlb(bytes),/ghost_body_glb_invalid/);}
  assert.throws(()=>importGhostBodyGlb(original.subarray(0,original.length-1)),/ghost_body_glb_invalid/);
});
// Synthetic high-resolution stream fixture, not a new body or anatomy evidence.
function highFixture(){
  const f=unpack(),arrays=[new Float32Array(65537*3),new Float32Array(65537*3),new Uint8Array(65537*4),new Float32Array(65537*4),new Uint32Array([0,65535,65536]),canonical.inverseBindMatrices.slice()];
  for(let i=0;i<65537;i++){
    for(let k=0;k<3;k++){arrays[0][i*3+k]=canonical.positions[(i%2578)*3+k];arrays[1][i*3+k]=canonical.normals[(i%2578)*3+k];}
    arrays[2][i*4]=i%16;arrays[3][i*4]=1;
  }
  const views=[],accessors=[],parts=[];let offset=0;
  for(let i=0;i<arrays.length;i++){
    const array=arrays[i],size=i<2?3:i<4?4:i===4?1:16;
    views.push({buffer:0,byteOffset:offset,byteLength:array.byteLength});accessors.push({bufferView:i,componentType:i===2?5121:i===4?5125:5126,type:i<2?'VEC3':i<4?'VEC4':i===4?'SCALAR':'MAT4',count:array.length/size});
    const bytes=new Uint8Array(array.buffer);parts.push(bytes);offset+=bytes.length;
  }
  const bin=new Uint8Array(offset);let cursor=0;for(const part of parts){bin.set(part,cursor);cursor+=part.length;}
  f.doc.bufferViews=views;f.doc.accessors=accessors;f.doc.buffers=[{byteLength:offset}];f.bin=bin;return pack(f);
}
const highBytes=highFixture();
test('Uint32 index65536 survives parsing and exact point streams',()=>{
  const high=importGhostBodyGlb(highBytes);assert.ok(high.indices instanceof Uint32Array);assert.deepEqual([...high.indices],[0,65535,65536]);
  for(const key of ['positions','normals','joints','weights'])assert.deepEqual(high.points[key],high[key]);
});
const canvas={id:'ghost-import-source',width:100,height:100},app=new pc.AppBase(canvas),options=new pc.AppOptions();
options.graphicsDevice=new pc.NullGraphicsDevice(canvas,{});options.componentSystems=[pc.RenderComponentSystem];app.init(options);
const configIdentity=createEquipmentConfigIdentity({schema:'aerobeat/equipment_config_identity',version:1,algorithm:'sha256',value:'1'.repeat(64)});
function frame(mode){return normalizeGhostFrame({mode,head:{x:1.5,y:2.95,z:.2},opacity:.6,equipmentPoses:['left_wrist','right_wrist'].map((role,i)=>createResolvedEquipmentPose({role,mode,anchor:{x:1.5+(i?1:-1)*.6,y:2.1,z:.05},scale:1,orientation:equipmentEulerDegreesToQuaternion({x:15,y:20,z:30}),geometryIdentity:mode==='flow'?saberCapsuleGeometry.identity:gloveObbGeometry.identity,configIdentity}))});}
function watchDisposal(body){
  const counts={meshes:0,material:0,entity:0};
  for(const mesh of body.meshes){const destroy=mesh.destroy.bind(mesh);mesh.destroy=()=>{counts.meshes++;destroy();};}
  const destroy=body.material.destroy.bind(body.material);body.material.destroy=()=>{counts.material++;destroy();};body.entity.once('destroy',()=>counts.entity++);return counts;
}
try{
  for(const mode of ['flow','boxing'])test(`${mode}: surface/style swaps preserve pose, clock, tools and dispose replaced resources`,()=>{
    const actor=new GhostActor();try{
      assert.equal(actor.style,'shader');assert.equal(actor.surface,canonical);
      actor.setFrame(app,app.root,frame(mode));actor.setEffectTime(1000);
      const moved=structuredClone(frame(mode));moved.head.x+=.1;actor.setFrame(app,app.root,moved);actor.setEffectTime(1016);
      const before={parts:actor.parts.slice(),tools:actor.wrists.slice(),palette:actor.body.palette.slice(),follow:structuredClone(actor.bodyFollow),floor:actor.floorY,frame:actor.currentFrame};
      const first=actor.body,disposed=watchDisposal(first),root=actor.root;
      actor.setStyle('mesh');actor.setBodyGlb(original);
      assert.deepEqual(disposed,{meshes:2,material:1,entity:1});assert.equal(actor.root,root);assert.deepEqual(actor.parts,before.parts);assert.deepEqual(actor.wrists,before.tools);assert.equal(actor.currentFrame,before.frame);assert.deepEqual(actor.bodyFollow,before.follow);assert.equal(actor.floorY,before.floor);assert.equal(actor.effectTimeMs,1016);assert.deepEqual(actor.body.palette,before.palette);
      assert.equal(actor.body.material.getParameter('uEffectTime').data,1.016);assert.equal(actor.body.material.getParameter('uMesh').data,1);assert.equal(actor.body.material.blendType,pc.BLEND_NONE);assert.equal(actor.body.material.depthWrite,true);assert.equal(actor.describe().bodyTriangleCount,5152);
      const body=actor.body,meshes=body.meshes.slice();
      for(const style of ['particles','shader','mesh','particles','mesh']){
        actor.setStyle(style);assert.equal(actor.body,body);assert.deepEqual(body.meshes,meshes);assert.equal(body.instance.mesh,body.meshes[style==='particles'?1:0]);assert.equal(body.material.depthWrite,style==='mesh');assert.equal(body.material.getParameter('uMesh').data,style==='mesh'?1:0);
        actor.setSolidMask(true);assert.equal(body.instance.mesh,body.meshes[0]);assert.equal(body.material.depthWrite,true);actor.setSolidMask(false);assert.equal(body.instance.mesh,body.meshes[style==='particles'?1:0]);assert.equal(body.material.depthWrite,style==='mesh');
      }
      assert.throws(()=>actor.setStyle('unknown'),/ghost_style_invalid/);assert.equal(actor.style,'mesh');
      const failedState=actor.surface;assert.throws(()=>actor.setBodyGlb(new Uint8Array(4)),/ghost_body_glb_invalid/);assert.equal(actor.surface,failedState);assert.equal(actor.body,body);
      const secondDisposed=watchDisposal(body);actor.setBodyGlb(highBytes);assert.deepEqual(secondDisposed,{meshes:2,material:1,entity:1});
      const indices=[];actor.body.meshes[0].getIndices(indices);assert.deepEqual(indices,[0,65535,65536]);assert.equal(actor.body.meshes[0].indexBuffer[0].format,pc.INDEXFORMAT_UINT32);
      for(const mesh of actor.body.meshes){for(const [semantic,key] of [[pc.SEMANTIC_POSITION,'positions'],[pc.SEMANTIC_NORMAL,'normals'],[pc.SEMANTIC_ATTR8,'joints'],[pc.SEMANTIC_ATTR9,'weights']]){const data=[];mesh.getVertexStream(semantic,data);assert.deepEqual(data,Array.from(actor.surface[key]));}}
      actor.setBodyGlb(null);assert.equal(actor.surface,canonical);assert.equal(actor.importedBody,false);assert.equal(actor.style,'mesh');assert.equal(actor.effectTimeMs,1016);
      const restored=actor.body;actor.setBodyGlb(null);assert.equal(actor.body,restored);
      actor.setBodyProfile({chestWidth:1.1});actor.setBodyGlb(original);assert.equal(actor.profile.chestWidth,1);actor.setBodyProfile({});assert.equal(actor.importedBody,false);
      const end=watchDisposal(actor.body);actor.destroy();assert.deepEqual(end,{meshes:2,material:1,entity:1});assert.equal(actor.body,null);assert.equal(actor.root,null);assert.equal(actor.describe().pooledActorCount,0);actor.destroy();
    }finally{actor.destroy();}
  });
  test('import before allocation, hide and context-loss recreation never revive old motion',()=>{
    const actor=new GhostActor();try{
      actor.setBodyGlb(original);actor.setStyle('mesh');actor.setEffectTime(50);assert.equal(actor.body,null);
      actor.setFrame(app,app.root,frame('flow'));actor.hide();actor.setBodyGlb(highBytes);assert.equal(actor.visible,false);assert.equal(actor.currentFrame,null);assert.equal(actor.root.enabled,false);
      options.graphicsDevice.fire('devicelost');assert.equal(actor.body,null);assert.equal(actor.currentFrame,null);
      actor.setFrame(app,app.root,frame('boxing'));assert.equal(actor.body.surface,actor.surface);assert.equal(actor.body.meshes[0].indexBuffer[0].format,pc.INDEXFORMAT_UINT32);assert.equal(actor.style,'mesh');
    }finally{actor.destroy();}
  });
  assert.equal(app.root.children.length,0);
}finally{app.destroy();}
console.log(JSON.stringify({result:'PASS',cases,evidenceLevel:'source-only/null-device',highVertexCount:65537,highIndex:65536,checks:'exact bind/stream roundtrip and remap, unsupported GLB rejection, packed/interleaved accessors, Uint32 actual uploaded indices, point parity, style/mask/surface/disposal and pose/song-clock preservation; no pixels or anatomy verdict'}));
