// Native PlayCanvas state/lifecycle with NullGraphicsDevice: source-only, NOT GPU/AR proof.
import assert from 'node:assert/strict';
import * as pc from 'playcanvas';
import {createArThemeAperture} from '../src/ar-theme-aperture.js';

const device = new pc.NullGraphicsDevice({width:64,height:64});
const composition = new pc.LayerComposition();
const theme = new pc.Layer({name:'theme'}), foreground = new pc.Layer({name:'foreground'});
composition.push(theme); composition.push(foreground);
const camera = {camera:{layers:[theme.id,foreground.id]}};
const xr = Object.assign(new pc.EventHandler(), {active:false,type:null,session:null,camera});
const app = Object.assign(new pc.EventHandler(), {graphicsDevice:device,root:new pc.GraphNode(),scene:{layers:composition},xr});
const index = composition.getOpaqueIndex(foreground);
const before = [...composition.layerList];
assert.throws(()=>createArThemeAperture({app,camera,layerIndex:-1}),/host_invalid/);
const aperture = createArThemeAperture({app,camera,layerIndex:index});
assert.equal(Object.isFrozen(aperture),true);
const layer = composition.getLayerById(aperture.layerId);
assert.equal(composition.layerList[index],layer);
assert.equal(composition.subLayerList[index],true,'one transparent sublayer');
assert.equal(layer.enabled,false);
assert.equal(layer.clearDepthBuffer,true);
assert.equal(layer.clearColorBuffer,false);
assert.equal(layer.clearStencilBuffer,false);
assert.equal(layer.meshInstances.length,1);
assert.deepEqual(camera.camera.layers,[theme.id,foreground.id,layer.id]);
const instance = layer.meshInstances[0], material = instance.material;
assert.equal(instance.cull,false);
assert.equal(material.depthTest,false); assert.equal(material.depthWrite,false);
for(const prefix of ['color','alpha']) {
    assert.equal(material.blendState[`${prefix}Op`],pc.BLENDEQUATION_ADD);
    assert.equal(material.blendState[`${prefix}SrcFactor`],pc.BLENDMODE_ZERO);
    assert.equal(material.blendState[`${prefix}DstFactor`],pc.BLENDMODE_SRC_ALPHA);
}
assert.equal(material.alphaWrite,true); assert.equal(material.redWrite,true);
const window = {centerM:{x:0,y:1.5,z:-4},right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},radiusM:2,featherM:.5};
assert.throws(()=>aperture.setWindow(window),/requires_alpha_ar/,'flat rejected');
xr.active=true; xr.type=pc.XRTYPE_VR; xr.session={environmentBlendMode:'alpha-blend'};
assert.throws(()=>aperture.setWindow(window),/requires_alpha_ar/,'VR rejected even with alpha');
xr.type=pc.XRTYPE_AR; xr.session.environmentBlendMode='opaque';
assert.throws(()=>aperture.setWindow(window),/requires_alpha_ar/);
xr.session.environmentBlendMode='alpha-blend'; xr.camera={};
assert.throws(()=>aperture.setWindow(window),/requires_alpha_ar/,'different camera rejected');
xr.camera=camera;
for(const invalid of [undefined,{}, {...window,radiusM:0},{...window,featherM:0},
    {...window,featherM:3},{...window,radiusM:Infinity},
    {...window,right:{x:2,y:0,z:0}},{...window,up:window.right},
    {...window,centerM:{x:NaN,y:0,z:0}},{...window,extra:true}]) {
    assert.throws(()=>aperture.setWindow(invalid),/window_invalid/);
}
aperture.setWindow(window);
assert.equal(layer.enabled,true);
assert.deepEqual(material.getParameter('apertureCenter').data,[0,1.5,-4]);
assert.deepEqual(material.getParameter('apertureRadii').data,[2,.5]);
window.centerM.x=9;
assert.deepEqual(material.getParameter('apertureCenter').data,[0,1.5,-4],'copied window');
aperture.setWindow(null); assert.equal(layer.enabled,false);
aperture.setWindow(window); xr.fire('end'); assert.equal(layer.enabled,false);
xr.fire('start'); assert.equal(layer.enabled,false,'no automatic re-enable');
aperture.setWindow(window); xr.type=pc.XRTYPE_VR; app.fire('prerender');
assert.equal(layer.enabled,false,'mode change fails closed before rendering');
xr.type=pc.XRTYPE_AR;
aperture.setWindow(window); xr.session=null; app.fire('prerender');
assert.equal(layer.enabled,false,'session loss fails closed');

// Projection algebra: asymmetric eye rays project back to the requested NDC.
// This checks the coefficient convention, not shader execution or headset stereo.
const vs=material.shaderDesc.vertexGLSL, fs=material.shaderDesc.fragmentGLSL;
assert.ok(vs.includes('ndc.x + matrix_projection[2][0]'));
assert.ok(vs.includes('ndc.y + matrix_projection[2][1]'));
assert.ok(vs.includes('mat3(matrix_viewInverse) * eyeRay'));
assert.ok(fs.includes('t > 0.0') && fs.includes('abs(denominator) > 0.000001'));
assert.ok(fs.includes('gl_FragColor = vec4(0.0, 0.0, 0.0, mask)'));
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
for(const offset of [-.15,.15]) {
    const p=new pc.Mat4().setPerspective(90,1,.1,100);
    p.data[8]=offset; p.data[9]=.07;
    for(const [x,y] of [[-1,-1],[0,0],[1,1],[.33,-.22]]) {
        const ray=new pc.Vec3((x+p.data[8])/p.data[0],(y+p.data[9])/p.data[5],-1);
        const clip=p.transformVec4(new pc.Vec4(ray.x,ray.y,ray.z,0));
        close(clip.x/clip.w,x); close(clip.y/clip.w,y);
    }
}
// World-space portal geometry: translated plane, both eye origins,
// circle edge and feather reference; parallel/behind rays must be rejected.
const normal=new pc.Vec3(0,0,1), center=new pc.Vec3(0,1.5,-4);
for(const eyeX of [-.032,.032]) {
    const eye=new pc.Vec3(eyeX,1.5,0);
    for(const radius of [0,1.5,1.75,2,3]) {
        const hit=center.clone().add(new pc.Vec3(radius,0,0));
        const ray=hit.clone().sub(eye), denom=ray.dot(normal);
        const t=center.clone().sub(eye).dot(normal)/denom;
        close(t,1); close(eye.clone().add(ray.mulScalar(t)).sub(center).length(),radius);
        const q=Math.max(0,Math.min(1,(radius-1.5)/.5));
        const mask=1-q*q*(3-2*q);
        close(mask,radius<=1.5?1:radius>=2?0:.5);
    }
    assert.equal(new pc.Vec3(1,0,0).dot(normal),0);
    assert.ok(center.clone().sub(eye).dot(normal)/new pc.Vec3(0,0,1).dot(normal)<0);
}
// Lane yaw changes the world plane, not the eye or background scene.
for(const yaw of [-90,37,90]) {
    const q=new pc.Quat().setFromEulerAngles(0,yaw,0);
    const right=q.transformVector(new pc.Vec3(1,0,0));
    const n=q.transformVector(normal), c=q.transformVector(center);
    const origin=q.transformVector(new pc.Vec3(.032,1.5,0));
    const point=c.clone().add(right.clone().mulScalar(1.75));
    const ray=point.clone().sub(origin), t=c.clone().sub(origin).dot(n)/ray.dot(n);
    const offset=origin.clone().add(ray.mulScalar(t)).sub(c);
    close(offset.dot(right),1.75); close(offset.dot(new pc.Vec3(0,1,0)),0);
}
// Portal visibility: theme layers get cone culling and per-eye scissor only while the window is set
// in an actual AR session; World/foreground never does. Destroy restores the device and meshes.
const sky = new pc.Layer({name:'Sky'}), mi = new pc.MeshInstance(new pc.Mesh(device), new pc.StandardMaterial(), new pc.GraphNode());
sky.addMeshInstances([mi]);
const fgMi = new pc.MeshInstance(new pc.Mesh(device), new pc.StandardMaterial(), new pc.GraphNode()); foreground.addMeshInstances([fgMi]);
assert.throws(()=>createArThemeAperture({app,camera,layerIndex:index,themeLayers:[{}]}),/host_invalid/);
const scene = Object.assign(new pc.EventHandler(), {layers:composition});
const camEntity = {camera:{layers:[theme.id,foreground.id],camera:{xrActive:false,xrViews:null,updateViewTransforms(){}}}};
const papp = Object.assign(new pc.EventHandler(), {graphicsDevice:device,root:new pc.GraphNode(),scene,xr:Object.assign(new pc.EventHandler(),{active:true,type:pc.XRTYPE_AR,session:{environmentBlendMode:'alpha-blend'},camera:camEntity}),frame:1});
const deviceViewport = device.setViewport;
const portalAperture = createArThemeAperture({app:papp,camera:camEntity,layerIndex:index,themeLayers:[sky]});
portalAperture.setWindow({centerM:{x:0,y:1.4,z:-3},right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},radiusM:2.5,featherM:.5});
scene.fire('prerender:layer', camEntity.camera, sky, false);
assert.equal(device.setViewport, deviceViewport, 'no XR views: no scissor hook');
const view = new pc.RenderView(); view.setViewport(0,0,32,64);
view.setView(new pc.Mat4().setPerspective(90,.5,.05,100).data, new pc.Mat4().setTranslate(0,1.6,0).data); view.updateTransforms(null);
Object.assign(camEntity.camera.camera, {xrActive:true,xrViews:[view],frustum:new pc.Frustum()});
camEntity.camera.camera.frustum.setFromMat4(view.projViewOffMat);
scene.fire('prerender:layer', camEntity.camera, sky, false);
assert.notEqual(device.setViewport, deviceViewport, 'theme layer renders with the eye scissor');
const scissors = []; const deviceScissor = device.setScissor; device.setScissor = (...r) => scissors.push(r);
device.setViewport(0,0,32,64); device.setScissor = deviceScissor;
assert.equal(scissors.length,1); assert.ok(scissors[0][2] < 32 || scissors[0][3] < 64, 'scissor is smaller than the eye');
scene.fire('postrender:layer', camEntity.camera, sky, false);
assert.equal(device.setViewport, deviceViewport, 'device restored after the layer');
scene.fire('prerender:layer', camEntity.camera, foreground, false);
assert.equal(device.setViewport, deviceViewport, 'gameplay layers are never scissored');
assert.equal(typeof mi.isVisibleFunc, 'function'); assert.equal(fgMi.isVisibleFunc, null);
assert.equal(mi.isVisibleFunc.call(mi, camEntity.camera.camera), false, 'mesh at the origin is beside/below the window');
mi.node.setLocalPosition(0,1.4,-20); mi.node.syncHierarchy?.();
assert.equal(mi.isVisibleFunc.call(mi, camEntity.camera.camera), true, 'mesh straight through the window is drawn');
// A theme's own visibility test is chained, never replaced: its veto survives the portal cull,
// and the portal still culls what the window cannot show.
const ownCalls = []; let ownVerdict = false;
const own = function (c) { ownCalls.push([this, c]); return ownVerdict; };
const ownMi = new pc.MeshInstance(new pc.Mesh(device), new pc.StandardMaterial(), new pc.GraphNode());
ownMi.isVisibleFunc = own; ownMi.node.setLocalPosition(0,1.4,-20); sky.addMeshInstances([ownMi]);
papp.frame++; scene.fire('prerender:layer', camEntity.camera, sky, false); scene.fire('postrender:layer', camEntity.camera, sky, false);
assert.notEqual(ownMi.isVisibleFunc, own, 'portal test chained onto the theme callback');
assert.equal(ownMi.isVisibleFunc.call(ownMi, camEntity.camera.camera), false, 'theme veto survives through the window');
assert.deepEqual(ownCalls.at(-1), [ownMi, camEntity.camera.camera], 'theme callback runs with its mesh and camera');
ownVerdict = true;
assert.equal(ownMi.isVisibleFunc.call(ownMi, camEntity.camera.camera), true, 'both pass: drawn');
ownMi.node.setLocalPosition(40,1.4,-30);
assert.equal(ownMi.isVisibleFunc.call(ownMi, camEntity.camera.camera), false, 'theme says yes, portal still culls beside the window');
const chained = ownMi.isVisibleFunc; papp.frame++; scene.fire('prerender:layer', camEntity.camera, sky, false); scene.fire('postrender:layer', camEntity.camera, sky, false);
assert.equal(ownMi.isVisibleFunc, chained, 'no double chaining on later frames');
// A callback installed later by someone else is left alone on teardown.
const laterMi = new pc.MeshInstance(new pc.Mesh(device), new pc.StandardMaterial(), new pc.GraphNode()); sky.addMeshInstances([laterMi]);
papp.frame++; scene.fire('prerender:layer', camEntity.camera, sky, false); scene.fire('postrender:layer', camEntity.camera, sky, false);
const later = () => true; laterMi.isVisibleFunc = later;
portalAperture.destroy();
assert.equal(mi.isVisibleFunc, null); assert.equal(ownMi.isVisibleFunc, own, 'destroy restores the theme callback');
assert.equal(laterMi.isVisibleFunc, later, 'destroy only restores slots that still hold the portal wrapper');
assert.equal(scene.hasEvent('prerender:layer'), false);
const added = new pc.Layer({name:'later-owner'}); camera.camera.layers.push(added.id);
aperture.destroy(); aperture.destroy(); aperture.setWindow(null);
assert.throws(()=>aperture.setWindow(window),/destroyed/);
assert.equal(composition.getLayerById(aperture.layerId),null);
assert.deepEqual(composition.layerList,before);
assert.deepEqual(camera.camera.layers,[theme.id,foreground.id,added.id]);
assert.equal(app.hasEvent('prerender'),false); assert.equal(xr.hasEvent('end'),false);
device.destroy();
// Portal visibility math (facing/away/near/partly-behind/lane-switch) runs with the aperture checks.
await import('./validate-ar-theme-portal.js');
console.log('AR theme aperture: native material/layer/lifecycle + projection algebra PASS (source-only; no GPU/session/compositor proof)');
