// 66iaw: a sliced note must not make the engine rebuild shaders at each cut or when its fade starts.
// Real facade methods and PlayCanvas materials on a null device; this does not measure GPU time.
import assert from 'node:assert/strict';
import * as pc from 'playcanvas';
import {createAeroPlayCanvasRenderer} from '../src/index.js';

const canvas={id:'slice-reuse',width:64,height:64,style:{},addEventListener(){},removeEventListener(){}};
const app=new pc.AppBase(canvas);
app.init({graphicsDevice:new pc.NullGraphicsDevice(canvas),componentSystems:[pc.RenderComponentSystem],resourceHandlers:[]});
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
  const solidAndFade=new Set(renderer.sliceVariantMaterials.values());assert.equal(solidAndFade.size,2,'one solid and one fading material');
  count();
  for(const role of ['right','left','right']){
    show(role,1);drawn();
    assert.equal(mesh.material.blendType,pc.BLEND_NONE,'solid half stays opaque');assert.equal(mesh.material.depthWrite,true);
    assert.deepEqual({cleared:count().cleared},{cleared:0},'a new cut rebuilds no shader');
    show(role,1);drawn();assert.deepEqual(count(),{cleared:0,updates:0,bound:0},'an unchanged half is left alone');
    for(const alpha of [.9,.5,.1]){show(role,alpha);drawn();assert.equal(mesh.material.opacity,alpha);assert.equal(mesh.material.blendType,pc.BLEND_NORMAL);assert.equal(mesh.material.depthWrite,false);}
    assert.equal(count().cleared,0,'the fade rebuilds no shader');
  }
  assert.deepEqual(new Set(renderer.sliceVariantMaterials.values()),solidAndFade,'no material is added per cut');
  renderer.restoreSliceMaterials(entity);assert.equal(mesh.material,renderer.assetMaterials.get(entity)[0].record?.material??renderer.assetMaterials.get(entity)[0].material,'a fading half restores the pooled material');
}finally{prototype.clearVariants=clearVariants;prototype.update=update;Object.defineProperty(pc.MeshInstance.prototype,'material',material);}
console.log('Slice material reuse: no shader rebuild per cut or fade.');
