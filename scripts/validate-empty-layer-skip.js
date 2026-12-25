// @ts-check
// Empty forward layer steps are skipped (Quest CPU cut); anything that could draw, clear or light must still run.
import assert from "node:assert/strict";
import {AeroPlayCanvasRenderer} from "../src/renderer-facade.js";

const calls=[];let viewSyncs=0;
class FakeRenderer{constructor(){this.device={renderVersion:1};this.scene={immediate:{batchesMap:new Map(),layerMeshInstances:new Map()},_activeCamera:null};}renderForwardLayer(...args){calls.push(args);}}
const renderer=new FakeRenderer(),facade=new AeroPlayCanvasRenderer();
facade.app=/** @type {any} */({renderer});
const culled={opaque:/** @type {unknown[]} */([]),transparent:/** @type {unknown[]} */([])};
const layer={requiresLightCube:false,getCulledInstances:()=>culled};
const camera={xrActive:false,updateViewTransforms:()=>{viewSyncs+=1;}};
const ran=(transparent=false,options={},stepLayer=layer)=>{const before=calls.length;renderer.renderForwardLayer(camera,null,stepLayer,transparent,0,options);return calls.length>before;};

facade.installEmptyLayerSkip();facade.installEmptyLayerSkip();
assert.equal(ran(),false,"empty step is skipped");
assert.equal(renderer.scene._activeCamera,camera);
assert.equal(ran(false,{clearColor:false,clearDepth:false,clearStencil:false}),false);
for(const clear of ["clearColor","clearDepth","clearStencil"])assert.equal(ran(false,{[clear]:true}),true,`${clear} still runs`);
assert.equal(ran(false,{},/** @type {any} */(null)),true,"layerless (picker, prepass, lightmapper) still runs");
assert.equal(ran(false,{},{...layer,requiresLightCube:true}),true,"light cube still runs");
culled.transparent.push({});assert.equal(ran(true),true);assert.equal(ran(false),false,"sublayers are judged separately");culled.transparent.length=0;
culled.opaque.push({});assert.equal(ran(false),true);assert.equal(ran(true),false);culled.opaque.length=0;
renderer.scene.immediate.layerMeshInstances.set(layer,[]);assert.equal(ran(),false);
renderer.scene.immediate.layerMeshInstances.set(layer,[{}]);assert.equal(ran(),true,"immediate meshes still run");renderer.scene.immediate.layerMeshInstances.clear();
renderer.scene.immediate.batchesMap.set(layer,{});assert.equal(ran(),true,"immediate lines still run");renderer.scene.immediate.batchesMap.clear();

camera.xrActive=true;ran();ran();assert.equal(viewSyncs,1,"XR view transforms refresh once per frame even when every step is empty");
renderer.device.renderVersion+=1;ran();assert.equal(viewSyncs,2);camera.xrActive=false;

facade.removeEmptyLayerSkip();facade.removeEmptyLayerSkip();
assert.equal(Object.prototype.hasOwnProperty.call(renderer,"renderForwardLayer"),false,"original restored");
assert.equal(ran(),true);
// A later wrapper on top survives removal, and the buried skip stops skipping.
facade.installEmptyLayerSkip();const ours=renderer.renderForwardLayer;let outerCalls=0;
renderer.renderForwardLayer=function(...args){outerCalls+=1;return ours.apply(this,args);};
facade.removeEmptyLayerSkip();assert.equal(ran(),true);assert.equal(outerCalls,1);
console.log("empty-layer skip: ok");
