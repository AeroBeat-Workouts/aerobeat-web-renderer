// 66iaw: a cut or missed note must not make the engine rebuild shaders at each hit or when its fade starts.
// Real facade methods and PlayCanvas materials on a null device; this does not measure GPU time.
import assert from 'node:assert/strict';
import * as pc from 'playcanvas';
import {createAeroPlayCanvasRenderer} from '../src/index.js';

const canvas={id:'slice-reuse',width:64,height:64,style:{},addEventListener(){},removeEventListener(){}};
const app=new pc.AppBase(canvas);
app.init({graphicsDevice:new pc.NullGraphicsDevice(canvas),componentSystems:[pc.RenderComponentSystem,pc.CameraComponentSystem],resourceHandlers:[]});
const assetId='directional-arrow/rounded-outline-v1';
const loader={describe:()=>({state:'ready',generation:1,loadedIds:[],errors:[]}),preload:async()=>loader.describe(),dispose(){},handleContextLost(){},resourceFor:()=>({instantiateRenderEntity(){const entity=new pc.Entity(assetId,app);entity.addComponent('render',{type:'box'});return entity;}})};
const renderer=createAeroPlayCanvasRenderer({gameplayAssetLoader:loader});
renderer.app=app;renderer.assetPoolGeneration=1;
const entity=renderer.acquireAftermathAssetEntity(assetId,0),mesh=renderer.assetMaterials.get(entity)[0].meshInstance;
const show=(role,alpha)=>renderer.applyAftermathAppearance({assetId,role,alpha,aftermath:{sliceSign:1}},entity);
let cleared=0,updates=0,bound=0;
const count=()=>{const now={cleared,updates,bound};cleared=updates=bound=0;return now;};
const prototype=pc.Material.prototype,clearVariants=prototype.clearVariants,update=prototype.update,material=Object.getOwnPropertyDescriptor(pc.MeshInstance.prototype,'material');
prototype.clearVariants=function(){cleared++;return clearVariants.call(this);};
prototype.update=function(){updates++;return update.call(this);};
Object.defineProperty(pc.MeshInstance.prototype,'material',{...material,set(value){bound++;material.set.call(this,value);}});
// The engine clears variants in updateUniforms when _dirtyShader is set; stand in for that part of a draw.
const drawn=()=>{const m=mesh.material;if(m._dirtyShader){m.clearVariants();m._dirtyShader=false;}};
try{
  show('left',1);drawn();show('left',.5);drawn();
  const materials=new Set(renderer.sliceVariantMaterials.values());assert.equal(materials.size,1,'one material per half');
  count();
  for(const role of ['right','left','right']){
    show(role,1);drawn();
    assert.equal(mesh.material.blendType,pc.BLEND_NONE,'solid half stays opaque');assert.equal(mesh.material.depthWrite,true);
    assert.deepEqual({cleared:count().cleared},{cleared:0},'a new cut rebuilds no shader');
    show(role,1);drawn();assert.deepEqual(count(),{cleared:0,updates:0,bound:0},'an unchanged half is left alone');
    for(const alpha of [.9,.5,.1]){show(role,alpha);drawn();assert.equal(mesh.material.opacity,alpha);assert.equal(mesh.material.blendType,pc.BLEND_NORMAL);assert.equal(mesh.material.depthWrite,false);}
    assert.equal(count().cleared,0,'the fade rebuilds no shader');
  }
  assert.deepEqual(new Set(renderer.sliceVariantMaterials.values()),materials,'no material is added per cut');
  renderer.restoreSliceMaterials(entity);assert.equal(mesh.material,renderer.assetMaterials.get(entity)[0].record?.material??renderer.assetMaterials.get(entity)[0].material,'a fading half restores the pooled material');
  // Variants follow the blend, on a pooled (uncut) material too.
  const pooled=mesh.material,solid=new Map([[1,'solid']]),fading=new Map([[1,'fading']]);let meshCleared=0;const clearShaders=mesh.clearShaders;mesh.clearShaders=()=>{meshCleared++;};
  if(pooled._dirtyShader)drawn();pooled.blendType=pc.BLEND_NONE;pooled.variants=solid;pooled.blendType=pc.BLEND_NORMAL;assert.equal(pooled.variants.size,0,'a new blend starts empty, never with the other blend\'s program');
  pooled.variants=fading;pooled.opacity=1;pooled.opacity=.5;pooled.opacity=0;assert.equal(pooled._dirtyShader,false,'opacity alone rebuilds nothing');assert.equal(pooled.opacity,0);
  meshCleared=0;pooled.blendType=pc.BLEND_NONE;assert.equal(pooled.variants,solid);assert.equal(meshCleared,1,'the mesh looks its program up again');pooled.blendType=pc.BLEND_NONE;assert.equal(meshCleared,1);
  pooled.blendType=pc.BLEND_NORMAL;assert.equal(pooled.variants,fading);
  // A real shader change drops both sets.
  pooled.useLighting=!pooled.useLighting;assert.equal(pooled._dirtyShader,true);drawn();pooled.blendType=pc.BLEND_NONE;assert.equal(pooled.variants.size,0,'no stale solid program after a shader change');mesh.clearShaders=clearShaders;
  // The engine's own lookup: each blend gets its own program, and switching back finds the same one without a new build.
  const real=mesh.material;let builds=0;const getShaderVariant=real.getShaderVariant;real.getShaderVariant=function(params){builds++;return getShaderVariant.call(this,params);};
  const viewer=new pc.Entity("viewer",app);viewer.addComponent("camera");const cameraShaderParams=viewer.camera.shaderParams,lookup=()=>{if(real.dirty){real.updateUniforms(app.graphicsDevice,app.scene);real.dirty=false;}return mesh.getShaderInstance(pc.SHADER_FORWARD,0,app.scene,cameraShaderParams,undefined,[[],[],[]]).shader;};
  const at=(blendType,opacity)=>{real.blendType=blendType;real.opacity=opacity;real.update();return lookup();};
  const solidShader=at(pc.BLEND_NONE,1),fadingShader=at(pc.BLEND_NORMAL,.5);assert.notEqual(solidShader,fadingShader);assert.equal(builds,2);
  assert.equal(at(pc.BLEND_NONE,1),solidShader);assert.equal(at(pc.BLEND_NORMAL,.2),fadingShader);assert.equal(at(pc.BLEND_NORMAL,1),fadingShader);assert.equal(builds,2,'switching blend or opacity builds no shader');
  // A shader change made just before a blend switch, with no draw in between, must not leave the other blend's old program.
  real.useFog=!real.useFog;real.blendType=pc.BLEND_NONE;real.update();lookup();assert.equal(builds,3,'the solid program is rebuilt');at(pc.BLEND_NORMAL,.5);assert.equal(builds,4,'and so is the fading one');
  delete real.getShaderVariant;
}finally{prototype.clearVariants=clearVariants;prototype.update=update;Object.defineProperty(pc.MeshInstance.prototype,'material',material);}
console.log('Slice material reuse: no shader rebuild per cut or fade.');
