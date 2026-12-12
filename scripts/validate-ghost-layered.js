// Layered textured body source tests (importer, name-bound garments, coverage,
// budgets, actor draws) on NullGraphicsDevice. NOT GPU pixels or art acceptance.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as pc from 'playcanvas';
import { importGhostBodyGlb, importGhostLayerGlb } from '../src/ghost-body-import.js';
import { composeGhostLayers, importGhostLayeredBody, visibleBaseIndices, ghostLayerBudgets } from '../src/ghost-layered-body.js';
import { importGhostPropGlb } from '../src/ghost-prop-import.js';
import { GhostBodyRender } from '../src/ghost-body-render.js';
import { GhostActor, normalizeGhostFrame } from '../src/ghost-actor.js';

let cases=0;
const test=(name,run)=>{run();console.log(`ok ${++cases} - ${name}`);};
const names=['Root','Hips','Spine','LeftArm','LeftHand'];
const png=new Uint8Array([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,1,2,3,4]);
/** Tiny 5-joint chain; `order` permutes skin joints (names follow nodes). */
function layer({garment=null,coverage=null,order=[0,1,2,3,4],clips=false,maps=true,shift=0,propTag=null}={}){
  const nodes=names.map((name,i)=>({name,translation:[0,i?.5:shift,0],...(i<4?{children:[i+1]}:{})}));
  nodes.push({mesh:0,skin:0});
  const inverse=new Float32Array(25*16/5*1);
  order.forEach((node,slot)=>{const m=Array.from(new pc.Mat4().data);m[13]=-(.5*node+shift);inverse.set(m,slot*16);});
  // Two quads = 4 triangles; vertex joints are skin SLOT indices.
  const positions=new Float32Array([0,0,0,1,0,0,1,1,0,0,1,0,0,2,0,1,2,0]),count=6;
  const normals=new Float32Array(count*3).map((_,i)=>i%3===2?1:0),uvs=new Float32Array(count*2).map((_,i)=>i/12);
  const joints=new Uint8Array(count*4);for(let v=0;v<count;v++)joints[v*4]=order.indexOf(v<3?1:3);
  const weights=new Float32Array(count*4);for(let v=0;v<count;v++)weights[v*4]=1;
  const indices=new Uint16Array([0,1,2,0,2,3,3,2,5,3,5,4]);
  const arrays=[[positions,'VEC3'],[normals,'VEC3'],[joints,'VEC4',5121],[weights,'VEC4'],[indices,'SCALAR',5123],[inverse,'MAT4'],[uvs,'VEC2']];
  const doc={asset:{version:'2.0',extras:{aerobeatRig:'standard-v1',...(garment?{aerobeatGarment:garment}:{}),...(propTag?{aerobeatProp:propTag}:{})}},nodes,scenes:[{nodes:[0,5]}],scene:0,
    skins:[{joints:order,inverseBindMatrices:5}],meshes:[{primitives:[{indices:4,material:0,attributes:{POSITION:0,NORMAL:1,JOINTS_0:2,WEIGHTS_0:3,TEXCOORD_0:6}}]}],
    materials:[{pbrMetallicRoughness:{baseColorFactor:[1,.5,.5,1],metallicFactor:0,roughnessFactor:.8,...(maps?{baseColorTexture:{index:0},metallicRoughnessTexture:{index:0}}:{})},...(maps?{normalTexture:{index:0,scale:.5}}:{})}]};
  if(maps){doc.textures=[{source:0}];doc.images=[{bufferView:7,mimeType:'image/png'}];arrays.push([png,null]);}
  if(coverage){doc.meshes[0].extras={aerobeatCoverage:{}};for(const [k,tris] of Object.entries(coverage)){doc.meshes[0].extras.aerobeatCoverage[k]=arrays.length;arrays.push([new Uint32Array(tris),'SCALAR',5125]);}}
  if(clips){const t=arrays.length;arrays.push([new Float32Array([0]),'SCALAR'],[new Float32Array([0,0,Math.SQRT1_2,Math.SQRT1_2]),'VEC4']);
    doc.animations=['Flow','Boxing'].map(name=>({name,samplers:[{input:t,output:t+1}],channels:[{sampler:0,target:{node:3,path:'rotation'}}]}));}
  return pack(doc,arrays);
}
function pack(doc,arrays){
  let size=0;doc.bufferViews=[];doc.accessors=[];
  arrays.forEach(([a,type,componentType=5126])=>{size=(size+3)&~3;doc.bufferViews.push({buffer:0,byteOffset:size,byteLength:a.byteLength});
    doc.accessors.push(type?{bufferView:doc.bufferViews.length-1,type,count:a.length/{SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[type],componentType}:{bufferView:0,type:'SCALAR',count:1,componentType:5126});size+=a.byteLength;});
  size=(size+3)&~3;doc.buffers=[{byteLength:size}];
  const json=new TextEncoder().encode(JSON.stringify(doc)),len=(json.length+3)&~3,bytes=new Uint8Array(28+len+size),v=new DataView(bytes.buffer);
  v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,bytes.length,true);v.setUint32(12,len,true);v.setUint32(16,0x4e4f534a,true);bytes.fill(32,20,20+len);bytes.set(json,20);v.setUint32(20+len,size,true);v.setUint32(24+len,0x004e4942,true);
  arrays.forEach(([a],i)=>bytes.set(new Uint8Array(a.buffer,a.byteOffset,a.byteLength),28+len+doc.bufferViews[i].byteOffset));return bytes;
}
const reject=bytes=>assert.throws(()=>importGhostLayerGlb(bytes),/ghost_body_glb_invalid/);
const baseBytes=layer({coverage:{torso:[0,1],feet:[3]},clips:true});

test('layered base keeps UV0, embedded maps, factors and coverage groups',()=>{
  const s=importGhostLayerGlb(baseBytes);
  assert.equal(s.uvs.length,12);assert.ok(Math.abs(s.uvs[1]-1/12)<1e-7);
  assert.deepEqual([...s.material.maps.baseColor.bytes],[...png]);assert.equal(s.material.maps.normal.mimeType,'image/png');
  assert.equal(s.material.normalScale,.5);assert.deepEqual(s.material.baseColorFactor,[1,.5,.5,1]);
  assert.deepEqual([...s.coverage.torso],[0,1]);assert.equal(s.standardRig.names.length,5);assert.ok(s.standardRig.clips.Flow);
});
test('layered import tolerates float32 Blender rest noise (<=1e-5) but rejects real scale',()=>{
  const near=layer({shift:0}),f=new TextDecoder().decode(near.subarray(20,20+new DataView(near.buffer).getUint32(12,true)));
  const repack=(scale)=>{const doc=JSON.parse(f);doc.nodes[2].scale=[1,1+scale,1];const json=new TextEncoder().encode(JSON.stringify(doc));const len=(json.length+3)&~3,old=new DataView(near.buffer).getUint32(12,true),bin=near.subarray(20+old),out=new Uint8Array(20+len+bin.length),v=new DataView(out.buffer);
    v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,out.length,true);v.setUint32(12,len,true);v.setUint32(16,0x4e4f534a,true);out.fill(32,20,20+len);out.set(json,20);out.set(bin,20+len);return out;};
  assert.ok(importGhostLayerGlb(repack(4e-6)).standardRig);
  reject(repack(1e-3));
});
test('legacy strict importer still rejects UV/maps (unchanged contract)',()=>{
  assert.throws(()=>importGhostBodyGlb(baseBytes),/ghost_body_glb_invalid/);
});
test('garment without clips/maps imports; clips must be both-or-neither',()=>{
  assert.equal(importGhostLayerGlb(layer({garment:{slot:'shirt',covers:['torso']},maps:false})).garment.slot,'shirt');
  const one=layer({clips:true}),doc=JSON.parse(new TextDecoder().decode(one.subarray(20,20+new DataView(one.buffer).getUint32(12,true))));
  assert.equal(doc.animations.length,2);
});
for(const [name,opts] of [['bad slot',{garment:{slot:'hat',covers:[]}}],['duplicate covers',{garment:{slot:'shirt',covers:['a','a']}}],['out-of-range coverage triangle',{coverage:{torso:[4]}}],['duplicate coverage triangle',{coverage:{torso:[1,1]}}],['garment with coverage',{garment:{slot:'shirt',covers:['torso']},coverage:{torso:[0]}}]])
  test(`reject ${name}`,()=>reject(layer(opts)));
test('reject non-standard layer and external image',()=>{
  const b=layer(),len=new DataView(b.buffer).getUint32(12,true),doc=JSON.parse(new TextDecoder().decode(b.subarray(20,20+len)).trim());
  for(const change of [d=>{d.asset.extras={};},d=>{d.images[0]={uri:'x.png',mimeType:'image/png'};},d=>{d.images[0].mimeType='image/webp';},d=>{d.materials[0].pbrMetallicRoughness.baseColorTexture.texCoord=1;}]){
    const copy=structuredClone(doc);change(copy);const json=new TextEncoder().encode(JSON.stringify(copy));
    // Re-pack with the original BIN chunk.
    const bin=b.subarray(20+len),L=(json.length+3)&~3,out=new Uint8Array(20+L+bin.length),v=new DataView(out.buffer);
    v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,out.length,true);v.setUint32(12,L,true);v.setUint32(16,0x4e4f534a,true);out.fill(32,20,20+L);out.set(json,20);out.set(bin,20+L);
    reject(out);
  }
});
test('garment joints bind by NAME onto base palette order; one shared rig',()=>{
  const garment=importGhostLayerGlb(layer({garment:{slot:'shirt',covers:['torso']},order:[4,2,0,3,1]}));
  const base=importGhostLayerGlb(baseBytes),composed=composeGhostLayers(base,[garment]),bound=composed.layers[0];
  assert.equal(bound.standardRig,base.standardRig);assert.equal(bound.inverseBindMatrices,base.inverseBindMatrices);
  // Vertex 0 skinned to node 1 (Hips): base slot 1 regardless of garment slot order.
  assert.equal(garment.joints[0],[4,2,0,3,1].indexOf(1));assert.equal(bound.joints[0],1);assert.equal(bound.joints[4*4],3);
  assert.deepEqual(bound.points.joints,bound.joints);
});
test('garment with different rest binds or unknown joint name is rejected',()=>{
  const base=importGhostLayerGlb(baseBytes);
  assert.throws(()=>composeGhostLayers(base,[importGhostLayerGlb(layer({garment:{slot:'shirt',covers:['torso']},shift:.1}))]),/ghost_layers_invalid/);
  const g=importGhostLayerGlb(layer({garment:{slot:'shirt',covers:['torso']}}));g.standardRig={...g.standardRig,names:['Root','Hips','Spine','LeftArm','Tail']};
  assert.throws(()=>composeGhostLayers(base,[g]),/ghost_layers_invalid/);
});
test('coverage masks hide only worn groups and restore with the nude master',()=>{
  const base=importGhostLayerGlb(baseBytes);
  assert.deepEqual([...visibleBaseIndices(base,[])],[...base.indices]);
  assert.deepEqual([...visibleBaseIndices(base,['torso'])],[3,2,5,3,5,4]);
  assert.deepEqual([...visibleBaseIndices(base,['torso','feet'])],[3,2,5]);
  assert.throws(()=>visibleBaseIndices(base,['hat']),/ghost_layers_invalid/);
  const shoes=importGhostLayerGlb(layer({garment:{slot:'shoes',covers:['feet']}})),shirt=importGhostLayerGlb(layer({garment:{slot:'shirt',covers:['torso']}}));
  const c=composeGhostLayers(base,[shoes,shirt]);
  assert.deepEqual(c.layers.map(l=>l.garment.slot),['shirt','shoes']);assert.equal(c.hiddenTriangles,3);
  assert.equal(base.indices.length,12,'master retained');
  assert.throws(()=>composeGhostLayers(base,[shirt,shirt]),/ghost_layers_invalid/);
});
test('low-tier budgets and four-draw ceiling',()=>{
  assert.deepEqual({...ghostLayerBudgets},{body:4000,shirt:800,shorts:600,shoes:500,maxDraws:4});
  const base=importGhostLayerGlb(baseBytes),g=s=>importGhostLayerGlb(layer({garment:{slot:s,covers:[]}}));
  const c=composeGhostLayers(base,[g('shirt'),g('shorts'),g('shoes')]);
  assert.deepEqual(c.triangleCounts,{body:4,shirt:4,shorts:4,shoes:4});assert.deepEqual(c.overBudget,[]);
  const big={...g('shirt'),indices:new Uint16Array(801*3)};assert.deepEqual(composeGhostLayers(base,[big]).overBudget,['shirt']);
  assert.throws(()=>composeGhostLayers(base,[g('shirt'),g('shorts'),g('shoes'),g('shirt')]),/ghost_layers_invalid/);
});

const canvas={width:64,height:64,style:{},addEventListener(){},removeEventListener(){},getBoundingClientRect:()=>({left:0,top:0,width:64,height:64})};
const device=new pc.NullGraphicsDevice(canvas,{}),app=new pc.AppBase(canvas),options=new pc.AppOptions();options.graphicsDevice=device;options.componentSystems=[pc.RenderComponentSystem];app.init(options);
test('render: one palette/material for body and garments, <=4 draws, particles keep one draw',()=>{
  const layered=importGhostLayeredBody(baseBytes,['shirt','shorts','shoes'].map(s=>layer({garment:{slot:s,covers:s==='shirt'?['torso']:[]}})));
  const body=new GhostBodyRender(device,app.root,app,undefined,layered);
  assert.equal(body.instances.length,4);assert.ok(body.instances.every(i=>i.material===body.material));
  assert.equal(body.meshes[0].primitive[0].count,6,'covered triangles absent from the body draw');
  body.setStyle('textured');assert.equal(body.drawCount,4);assert.equal(body.material.blendType,pc.BLEND_NONE);assert.ok(body.material.depthWrite);
  body.setStyle('particles');assert.equal(body.drawCount,1);assert.ok(body.layerInstances.every(i=>!i.visible));
  body.setStyle('shader');assert.equal(body.drawCount,4);
  body.setBodyPose('Flow');const flow=body.palette.slice(0,5*16);body.setBodyPose(null);
  assert.notDeepEqual([...flow],[...body.palette.slice(0,5*16)]);
  assert.equal(body.instances[1].parameters.uBaseColorFactor.data.length,4);
  body.destroy();assert.equal(body.textures.length,0);
});
test('actor: setLayeredBody diagnostics, textured style, legacy restore',()=>{
  const actor=new GhostActor();actor.create(app,app.root);
  const result=actor.setLayeredBody(baseBytes,[layer({garment:{slot:'shirt',covers:['torso']}})]);
  assert.deepEqual(result.triangleCounts,{body:4,shirt:4});assert.equal(result.hiddenTriangles,2);
  actor.setStyle('textured');actor.visible=true;
  const d=actor.describe();assert.equal(d.bodyDrawCalls,2);assert.equal(d.bodyTriangleCount,6);assert.equal(d.bodyTextureCount,6);assert.deepEqual(d.bodyLayers,['shirt']);
  actor.setLayeredBody(null);assert.equal(actor.layered,null);assert.equal(actor.body.instances.length,1);assert.equal(actor.describe().bodyTextureCount,0);
  actor.destroy();
});
/** Static rigid prop GLB on the rest pose. */
function prop({joint='LeftHand',modes,scale,emissive=false,translate=null,skin=false,maps=true,blend=false}={}){
  const positions=new Float32Array([2,1,0,2.2,1,0,2,1.2,0]),normals=new Float32Array([0,0,1,0,0,1,0,0,1]),uvs=new Float32Array([0,0,1,0,0,1]),indices=new Uint16Array([0,1,2]);
  const arrays=[[positions,'VEC3'],[normals,'VEC3'],[uvs,'VEC2'],[indices,'SCALAR',5123]];
  const extra={joint,...(modes?{modes}:{}),...(scale?{scale}:{})};
  const mat={...(blend?{alphaMode:'BLEND'}:{}),pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],...(maps?{baseColorTexture:{index:0}}:{})},...(emissive?{emissiveFactor:[1,.5,.2],...(maps?{emissiveTexture:{index:0}}:{}),extensions:{KHR_materials_emissive_strength:{emissiveStrength:2}}}:{})};
  const doc={asset:{version:'2.0',extras:{aerobeatProp:extra}},nodes:[{mesh:0,...(translate?{translation:translate}:{}),...(skin?{skin:0}:{})}],scenes:[{nodes:[0]}],
    meshes:[{primitives:[{indices:3,material:0,attributes:{POSITION:0,NORMAL:1,TEXCOORD_0:2}}]}],materials:[mat],...(skin?{skins:[{joints:[0]}]}:{})};
  if(maps){doc.textures=[{source:0}];doc.images=[{bufferView:4,mimeType:'image/png'}];arrays.push([png,null]);}
  return pack(doc,arrays);
}
test('rigid props: import, joint binding, emissive, equipment scale and rejects',()=>{
  const p=importGhostPropGlb(prop({joint:'RightHand',modes:['flow'],scale:'equipment',emissive:true}));
  assert.equal(p.joint,'RightHand');assert.deepEqual(p.modes,['flow']);assert.equal(p.scaleMode,'equipment');
  assert.deepEqual(p.material.emissiveFactor,[2,1,.4]);assert.ok(p.material.maps.emissive);
  assert.deepEqual(importGhostPropGlb(prop({joint:'Head'})).modes,['flow','boxing']);
  for(const bad of [{joint:'Tail'},{translate:[0,1,0]},{skin:true},{joint:'Head',scale:'equipment'},{modes:['dance']}])
    assert.throws(()=>importGhostPropGlb(prop(bad)),/ghost_prop_glb_invalid/,JSON.stringify(bad));
  const base=importGhostLayerGlb(baseBytes),c=composeGhostLayers(base,[],[importGhostPropGlb(prop({joint:'LeftHand'}))]);
  assert.equal(c.props[0].slot,base.standardRig.names.indexOf('LeftHand'));assert.ok([...c.props[0].weights].filter((_,i)=>i%4===0).every(w=>w===1));
  assert.ok([...c.props[0].joints].filter((_,i)=>i%4===0).every(j=>j===c.props[0].slot));
  assert.throws(()=>composeGhostLayers(base,[],[importGhostPropGlb(prop()),importGhostPropGlb(prop())]),/ghost_layers_invalid/,'one prop per joint and mode');
  assert.equal(composeGhostLayers(base,[],[importGhostPropGlb(prop({modes:['flow']})),importGhostPropGlb(prop({modes:['boxing']}))]).props.length,2,'per-mode props share a joint');
  const missing=importGhostPropGlb(prop({joint:'Head'}));assert.throws(()=>composeGhostLayers(base,[],[missing]),/ghost_layers_invalid/,'joint must exist on the base');
});
test('render: props ride their joint on the shared palette, per-mode visibility, equipment rescale',()=>{
  const layered=importGhostLayeredBody(baseBytes,[],[prop({joint:'LeftHand',modes:['flow'],scale:'equipment'}),prop({joint:'LeftHand',modes:['boxing']})]);
  const body=new GhostBodyRender(device,app.root,app,undefined,layered);body.setStyle('textured');
  assert.equal(body.propInstances.length,2);assert.ok(body.propInstances.every(i=>i.material===body.material));
  assert.equal(body.propDrawCount,0,'no live mode: mode-specific props hidden');
  body.setHandMode('flow');assert.deepEqual(body.propInstances.map(i=>i.visible),[true,false]);
  body.setHandMode('boxing');assert.deepEqual(body.propInstances.map(i=>i.visible),[false,true]);
  body.setStyle('particles');assert.equal(body.propDrawCount,0);body.setStyle('textured');
  body.setRetarget({rotations:{},rootTranslation:[0,0,0],scale:2});body.setPropEquipmentScale({LeftHand:3});
  const pivot=body.propPivots[0],ps=body.propInstances[0].parameters.uPropScale.data;
  assert.deepEqual([...ps].map(v=>+v.toFixed(6)),[...pivot.map(v=>+v.toFixed(6)),1.5],'world = body 2 x prop 1.5 = gameplay 3');
  assert.equal(body.propInstances[1].parameters.uPropScale.data[3],1,'body-scaled props unchanged');
  body.destroy();
});
test('approved per-body budget exception: reviewed Meshy bodies up to 5000, others unchanged',()=>{
  const base=importGhostLayerGlb(baseBytes),big={...base,indices:new Uint16Array(4800*3)};
  assert.deepEqual(composeGhostLayers(big,[]).overBudget,['body']);
  assert.deepEqual(composeGhostLayers(big,[],[],'ghost-male-meshy-001').overBudget,[]);
  assert.deepEqual(composeGhostLayers({...base,indices:new Uint16Array(5001*3)},[],[],'ghost-female-meshy-001').overBudget,['body']);
  assert.deepEqual(composeGhostLayers(big,[],[],'some-other-body').overBudget,['body']);
});
test('morph hand-mode change never overwrites garment/equipment meshes',()=>{
  const base=importGhostLayerGlb(baseBytes),n=base.positions.length;
  base.morphTargets=[{name:'grip',positions:new Float32Array(n).fill(.01),normals:new Float32Array(n)},{name:'fist',positions:new Float32Array(n).fill(.02),normals:new Float32Array(n)}];
  const layered=composeGhostLayers(base,[importGhostLayerGlb(layer({garment:{slot:'shirt',covers:['torso']}}))],[importGhostPropGlb(prop({joint:'LeftHand'}))]);
  const body=new GhostBodyRender(device,app.root,app,undefined,layered);
  const before=body.meshes.slice(2).map(m=>[m.vertexBuffer.numVertices,m.primitive[0].type,m.primitive[0].count]);
  body.setHandMode('boxing');body.setHandMode('flow');
  assert.deepEqual(body.meshes.slice(2).map(m=>[m.vertexBuffer.numVertices,m.primitive[0].type,m.primitive[0].count]),before);
  assert.equal(body.meshes[2].vertexBuffer.numVertices,6);assert.equal(body.meshes[3].vertexBuffer.numVertices,3);
  body.destroy();
});
test('prop cap is per mode: Flow and Boxing hand sets compose together; duplicates reject',()=>{
  const base=importGhostLayerGlb(baseBytes),P=(modes)=>importGhostPropGlb(prop({joint:'LeftHand',modes}));
  const kit=[P(['flow']),P(['boxing'])];const fill=n=>Array.from({length:n},()=>({...P(['flow']),joint:'LeftHand'}));
  assert.equal(composeGhostLayers(base,[],kit).props.length,2);
  assert.throws(()=>composeGhostLayers(base,[],fill(6)),/ghost_layers_invalid/);
});
test('review fixes: base aerobeatBody budget id, factor-only emissive, prop-scale bounds',()=>{
  const base={...importGhostLayerGlb(baseBytes),bodyId:'ghost-male-meshy-001'},big={...base,indices:new Uint16Array(4800*3)};
  assert.deepEqual(composeGhostLayers(big,[]).overBudget,[],'base tag selects the approved exception');
  const p=importGhostPropGlb(prop({joint:'LeftHand',scale:'equipment',emissive:true,maps:false}));
  const body=new GhostBodyRender(device,app.root,app,undefined,composeGhostLayers(importGhostLayerGlb(baseBytes),[],[p]));
  assert.equal(body.propInstances[0].parameters.uEmissiveMap.data,body.whiteMap,'factor-only emissive is not multiplied by black');
  body.setHandMode('flow');body.update([],1);const before=body.localBounds.halfExtents.clone();
  body.setRetarget({rotations:{},rootTranslation:[0,0,0],scale:1});body.setPropEquipmentScale({LeftHand:4});
  assert.equal(body.boundsValid,false,'ratio change dirties bounds');body.update([],1);
  assert.ok(body.localBounds.halfExtents.length()>before.length(),'bounds include the rescaled prop');
  body.destroy();
});
test('skinned prop (e.g. knee pad strap spanning the bend) binds by name with blended weights',()=>{
  const p=importGhostPropGlb(layer({propTag:{joint:'LeftHand',modes:['boxing']},order:[4,2,0,3,1]}));
  assert.ok(p.skin);assert.equal(p.joint,'LeftHand');
  const base=importGhostLayerGlb(baseBytes),c=composeGhostLayers(base,[],[p]),b=c.props[0];
  assert.equal(b.joints[0],1,'Hips by name');assert.equal(b.joints[4*4],3,'LeftArm by name');
  assert.throws(()=>importGhostPropGlb(layer({propTag:{joint:'LeftHand',scale:'equipment'}})),/ghost_prop_glb_invalid/);
  assert.throws(()=>composeGhostLayers(base,[],[importGhostPropGlb(layer({propTag:{joint:'LeftHand'},shift:.1}))]),/ghost_layers_invalid/,'different rest skeleton');
});
test('authored neutral pose keeps equipment following the live mode',()=>{
  const body=new GhostBodyRender(device,app.root,app,undefined,importGhostLayeredBody(baseBytes,[],[prop({joint:'LeftHand',modes:['boxing']})]));
  body.setStyle('textured');body.setHandMode(null);body.setPropMode('boxing');assert.equal(body.propDrawCount,1);
  body.setPropMode('flow');assert.equal(body.propDrawCount,0);body.destroy();
});
test('render: alphaMode BLEND prop uses a blended clone sharing the palette',()=>{
  const layered=importGhostLayeredBody(baseBytes,[],[prop({joint:'LeftHand',blend:true,modes:['flow']}),prop({joint:'LeftHand',modes:['boxing']})]);
  assert.equal(layered.props[0].material.alphaMode,'BLEND');assert.equal(layered.props[1].material.alphaMode,'OPAQUE');
  const body=new GhostBodyRender(device,app.root,app,undefined,layered);body.setStyle('textured');
  assert.ok(body.blendMaterial&&body.propInstances[0].material===body.blendMaterial&&body.propInstances[1].material===body.material);
  assert.equal(body.blendMaterial.blendType,pc.BLEND_NORMAL);assert.equal(body.material.blendType,pc.BLEND_NONE);
  body.update([],1);assert.deepEqual([...body.blendMaterial.getParameter('uBones[0]').data].slice(0,16),[...body.palette].slice(0,16));
  body.destroy();
});
test('actor: worn hand prop replaces that hand proxy; describe reports props',()=>{
  const actor=new GhostActor();actor.create(app,app.root);
  actor.setLayeredBody(baseBytes,[],[prop({joint:'LeftHand'})]);actor.setStyle('textured');
  const d=actor.describe();assert.equal(d.bodyProps.length,1);assert.equal(d.bodyProps[0].joint,'LeftHand');
  actor.destroy();
});
const fixtureDir=new URL('../test/fixtures/ghost-layered/',import.meta.url);
if(existsSync(new URL('base.glb',fixtureDir))){
  test('Blender synthetic fixture: 31 canonical joints, maps, coverage, low-tier budgets',()=>{
    const read=n=>readFileSync(new URL(n,fixtureDir));
    const c=importGhostLayeredBody(read('base.glb'),['shirt.glb','shorts.glb','shoes.glb'].map(read));
    assert.equal(c.base.standardRig.names.length,31);assert.equal(c.base.standardRig.names[30],'RightElbow');
    assert.deepEqual(c.overBudget,[]);assert.ok(c.hiddenTriangles>0);
    for(const s of [c.base,...c.layers])assert.ok(s.material.maps.baseColor&&s.material.maps.normal&&s.material.maps.metallicRoughness);
  });

  test('real Meshy body (Left* at -X): recorded left wrist drives the -X chain',()=>{
    const meshy=new URL('../../.ghosts-runtime-candidate/design/ghosts/evidence/meshy-review-fixes-001/fitted/ghost-male-meshy-001.glb',import.meta.url);
    if(!existsSync(meshy))return;
    const rec=JSON.parse(readFileSync(new URL('recording-xr-boxing.json',fixtureDir),'utf8')),actor=new GhostActor();
    actor.setFrame(app,app.root,normalizeGhostFrame(rec.frames[0].frame));actor.setLayeredBody(readFileSync(meshy),[]);
    assert.equal(actor.minusXChain(),'Left');
    actor.setFrame(app,app.root,normalizeGhostFrame(rec.frames[30].frame));
    const m=actor.boneWorldMatrices,n=actor.surface.standardRig.names,lx=m[n.indexOf('LeftHand')*16+12],rx=m[n.indexOf('RightHand')*16+12];
    assert.ok(lx<rx,'LeftHand stays on the -X side, so the arms do not cross');
    const t=actor.solvedTargets;assert.ok(t.left.hand[0]<t.right.hand[0],'Left* chain (rest -X) is driven by the recorded left wrist (-X)');
    assert.ok(Math.hypot(...[0,1,2].map(k=>m[n.indexOf('LeftHand')*16+12+k]-(actor.root.getPosition().toArray()[k]+actor.body.retarget.handTargets.left[k])))<.1,'left chain follows its mapped goal');
    actor.destroy();
  });
  test('Blender fixture on actor: recorded frames retarget the 31-joint palette; authored clip fallback wins',()=>{
    const read=n=>readFileSync(new URL(n,fixtureDir));
    const rec=JSON.parse(readFileSync(new URL('recording-xr-boxing.json',fixtureDir),'utf8'));
    const actor=new GhostActor();
    actor.setFrame(app,app.root,normalizeGhostFrame(rec.frames[0].frame));
    actor.setLayeredBody(read('base.glb'),['shirt.glb','shorts.glb','shoes.glb'].map(read));
    const hands=[];
    for(const i of [0,60,120]){
      actor.setFrame(app,app.root,normalizeGhostFrame(rec.frames[i].frame));
      assert.equal(actor.describe().bodyPoseSource,'recorded-retarget');
      const m=actor.boneWorldMatrices,names=actor.surface.standardRig.names,h=names.indexOf('RightHand')*16;
      // Recorded left wrist (-X) drives the -X chain; the hand lands on its reach-mapped grip goal
      // (recorded shoulder→grip rescaled to the avatar, from the avatar's own shoulder).
      const target=actor.body.retarget.handTargets.right,root=actor.root.getWorldTransform().data;
      const world=[0,1,2].map(k=>root[12+k]+target[k]);
      assert.ok(Math.hypot(m[h+12]-world[0],m[h+13]-world[1],m[h+14]-world[2])<.02,'hand on recorded grip target');
      hands.push([m[h+12],m[h+13],m[h+14]]);
    }
    assert.ok(Math.hypot(...hands[0].map((v,k)=>v-hands[2][k]))>.01,'recorded motion moves the hand');
    const live=actor.body.palette.slice();
    actor.setBodyPose('Boxing');assert.equal(actor.describe().bodyPoseSource,'authored-rotation-clip');
    assert.notDeepEqual([...actor.body.palette],[...live]);
    actor.destroy();
  });
}
console.log(`PASS: ${cases} layered ghost source tests on NullGraphicsDevice. No GPU pixels or art acceptance.`);
