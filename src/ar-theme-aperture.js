// @ts-check
import * as pc from 'playcanvas';
import {portalFrame, portalShows} from './ar-theme-portal.js';

// Clip-space vertices use each XR eye's projection (including asymmetric offsets).
const vertexGLSL = `
attribute vec3 aPosition;
uniform mat4 matrix_projection;
uniform mat4 matrix_viewInverse;
varying vec3 apertureOrigin;
varying vec3 apertureRay;
void main() {
    vec2 ndc = aPosition.xy;
    vec3 eyeRay = vec3((ndc.x + matrix_projection[2][0]) / matrix_projection[0][0],
                       (ndc.y + matrix_projection[2][1]) / matrix_projection[1][1], -1.0);
    apertureOrigin = matrix_viewInverse[3].xyz;
    apertureRay = mat3(matrix_viewInverse) * eyeRay;
    gl_Position = vec4(ndc, 0.0, 1.0);
}`;
const fragmentGLSL = `
uniform vec3 apertureCenter;
uniform vec3 apertureRight;
uniform vec3 apertureUp;
uniform vec2 apertureRadii;
varying vec3 apertureOrigin;
varying vec3 apertureRay;
void main() {
    vec3 normal = cross(apertureRight, apertureUp);
    float denominator = dot(apertureRay, normal);
    float mask = 0.0;
    if (abs(denominator) > 0.000001) {
        float t = dot(apertureCenter - apertureOrigin, normal) / denominator;
        if (t > 0.0) {
            vec3 offset = apertureOrigin + t * apertureRay - apertureCenter;
            float radius = length(vec2(dot(offset, apertureRight), dot(offset, apertureUp)));
            mask = 1.0 - smoothstep(apertureRadii.x - apertureRadii.y, apertureRadii.x, radius);
        }
    }
    gl_FragColor = vec4(0.0, 0.0, 0.0, mask);
}`;

/**
 * A theme-only RGBA aperture, not a final scene effect. Host inserts layerIndex AFTER
 * every theme sublayer and BEFORE every gameplay/UI/hand sublayer. It clears theme
 * depth: all subsequent foreground intentionally ignores theme occlusion. No target,
 * camera clear, session, frame loop or environment ownership is acquired.
 * Window coordinates are host world metres, not renderer gameplay world units.
 *
 * Portal visibility (optional `themeLayers`, the host's theme layers that precede the
 * aperture): while the window is set, theme draws are limited to what each eye can see
 * through it. Each eye's draws of those layers and of the aperture are scissored to the
 * window's projected rect, and cullable theme meshes outside every eye's cone through
 * the rim are culled. Outside the window the mask is already 0 and the AR clear is
 * transparent, so the image is unchanged; only hidden work is skipped.
 * @param {{app:pc.AppBase,camera:pc.Entity,layerIndex:number,themeLayers?:pc.Layer[]}} options
 * @returns {{layerId:number,setWindow:(window:null|{centerM:{x:number,y:number,z:number},right:{x:number,y:number,z:number},up:{x:number,y:number,z:number},radiusM:number,featherM:number})=>void,destroy:()=>void}}
 */
export function createArThemeAperture({app, camera, layerIndex, themeLayers = []}) {
    const composition = app?.scene?.layers;
    if (!app?.graphicsDevice || !app.root || !camera?.camera || !composition ||
        !Number.isInteger(layerIndex) || layerIndex < 0 || layerIndex > composition.layerList.length ||
        !Array.isArray(themeLayers) || !themeLayers.every(l => l instanceof pc.Layer)) {
        throw new TypeError('ar_aperture_host_invalid');
    }
    const layer = new pc.Layer({name:'Aero AR Theme Aperture', enabled:false,
        clearColorBuffer:false, clearDepthBuffer:true, clearStencilBuffer:false,
        transparentSortMode:pc.SORTMODE_MANUAL});
    const material = new pc.ShaderMaterial({uniqueName:'aero-ar-theme-aperture-v1',
        attributes:{aPosition:pc.SEMANTIC_POSITION}, vertexGLSL, fragmentGLSL});
    // Destination premultiplied RGB AND alpha are multiplied by the same mask.
    material.blendState = new pc.BlendState(true, pc.BLENDEQUATION_ADD,
        pc.BLENDMODE_ZERO, pc.BLENDMODE_SRC_ALPHA, pc.BLENDEQUATION_ADD,
        pc.BLENDMODE_ZERO, pc.BLENDMODE_SRC_ALPHA);
    material.depthTest = false; material.depthWrite = false; material.cull = pc.CULLFACE_NONE;
    material.update();
    const mesh = new pc.Mesh(app.graphicsDevice);
    mesh.setPositions([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0]);
    mesh.setIndices([0,1,2, 0,2,3]); mesh.update();
    const instance = new pc.MeshInstance(mesh, material); instance.cull = false;
    // Add directly: no entity/component ownership or additional camera required.
    instance.node = new pc.GraphNode('aero-ar-theme-aperture');
    layer.addMeshInstances([instance]);
    composition.insertTransparent(layer, layerIndex);
    camera.camera.layers = [...camera.camera.layers, layer.id];
    let destroyed = false;
    const actualAr = () => Boolean(app.xr?.active && app.xr.type === pc.XRTYPE_AR &&
        app.xr.camera === camera && app.xr.session?.environmentBlendMode === 'alpha-blend');
    const disable = () => { layer.enabled = false; };
    const guard = () => { if (layer.enabled && !actualAr()) disable(); };
    app.on('prerender', guard); app.xr?.on('end', disable);
    const portal = createPortalVisibility({app, camera, aperture:layer, themeLayers});

    return Object.freeze({
        layerId:layer.id,
        setWindow(window) {
            if (destroyed) { if (window === null) return; throw new Error('ar_aperture_destroyed'); }
            if (window === null) { disable(); return; }
            const w = validateWindow(window);
            if (!actualAr()) throw new Error('ar_aperture_requires_alpha_ar');
            material.setParameter('apertureCenter', w.centerM);
            material.setParameter('apertureRight', w.right);
            material.setParameter('apertureUp', w.up);
            material.setParameter('apertureRadii', [w.radiusM, w.featherM]);
            portal.setWindow(w);
            layer.enabled = true;
        },
        destroy() {
            if (destroyed) return;
            destroyed = true; disable();
            app.off('prerender', guard); app.xr?.off('end', disable);
            portal.destroy();
            camera.camera.layers = camera.camera.layers.filter(id => id !== layer.id);
            composition.remove(layer); layer.removeMeshInstances([instance]);
            instance.destroy(); material.destroy();
        }
    });
}

/** @param {unknown} value @returns {Record<string,unknown>} */
function plain(value) {
    if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) {
        throw new TypeError('ar_aperture_window_invalid');
    }
    return /** @type {Record<string,unknown>} */ (value);
}
/** @param {unknown} value @returns {number[]} */
function vector(value) {
    const v = plain(value);
    if (Object.keys(v).sort().join(',') !== 'x,y,z' ||
        ![v.x,v.y,v.z].every(n => typeof n === 'number' && Number.isFinite(n))) {
        throw new TypeError('ar_aperture_window_invalid');
    }
    return /** @type {number[]} */ ([v.x,v.y,v.z]);
}
/** @param {unknown} value */
function validateWindow(value) {
    const w = plain(value);
    if (Object.keys(w).sort().join(',') !== 'centerM,featherM,radiusM,right,up') {
        throw new TypeError('ar_aperture_window_invalid');
    }
    const centerM = vector(w.centerM), right = vector(w.right), up = vector(w.up);
    if (Math.abs(Math.hypot(...right)-1) > 1e-5 || Math.abs(Math.hypot(...up)-1) > 1e-5 ||
        Math.abs(right.reduce((sum,v,i) => sum+v*up[i],0)) > 1e-5 ||
        typeof w.radiusM !== 'number' || !Number.isFinite(w.radiusM) || w.radiusM <= 0 ||
        typeof w.featherM !== 'number' || !Number.isFinite(w.featherM) ||
        w.featherM <= 0 || w.featherM > w.radiusM) {
        throw new TypeError('ar_aperture_window_invalid');
    }
    return {centerM,right,up,radiusM:w.radiusM,featherM:w.featherM};
}

/**
 * Per-eye portal scissor and cone culling for the theme layers and the aperture.
 * Computed once per rendered frame, lazily at cull time, from this frame's XR views.
 * @param {{app:pc.AppBase,camera:pc.Entity,aperture:pc.Layer,themeLayers:pc.Layer[]}} options
 */
function createPortalVisibility({app, camera, aperture, themeLayers}) {
    if (!themeLayers.length) return {setWindow() {}, destroy() {}};
    const cam = camera.camera.camera, scene = app.scene;
    // WebGL device: per-draw viewport and scissor setters (not on the GraphicsDevice typing).
    const device = /** @type {pc.WebglGraphicsDevice} */ (app.graphicsDevice);
    const scissored = new Set([...themeLayers, aperture]), sphere = new pc.BoundingSphere();
    /** @type {null|{centerM:number[],right:number[],up:number[],radiusM:number}} */
    let window = null, computedFrame = -1;
    /** @type {null|import('./ar-theme-portal.js').PortalFrame} */
    let frame = null;
    const active = () => aperture.enabled && window !== null && Boolean(cam.xrActive && cam.xrViews?.length);
    const current = () => {
        if (!active()) return null;
        if (computedFrame === app.frame && frame) return frame;
        cam.updateViewTransforms();
        const eyes = /** @type {pc.RenderView[]} */ (cam.xrViews).map(view => ({
            position:view.viewInvOffMat.getTranslation(new pc.Vec3()), projView:view.projViewOffMat, viewport:view.viewport}));
        frame = portalFrame(eyes, /** @type {NonNullable<typeof window>} */ (window));
        computedFrame = app.frame;
        // Theme meshes come and go with theme swaps: adopt any new cullable one.
        for (const l of themeLayers) for (const mi of l.meshInstances) if (mi.cull) adopt(mi);
        return frame;
    };
    // A theme may install its own visibility test (e.g. a union AABB with per-member checks).
    // Chain it, never replace it: a mesh draws only if its own test AND the portal test pass.
    /** @type {WeakMap<pc.MeshInstance,{chained:Function,prior:Function|null}>} */
    const chains = new WeakMap();
    /** @param {pc.MeshInstance} mi */
    const adopt = mi => {
        const known = chains.get(mi);
        if (known && mi.isVisibleFunc === known.chained) return;
        const prior = mi.isVisibleFunc ?? null;
        /** @this {pc.MeshInstance} @param {pc.Camera} c */
        const chained = function (c) { return (!prior || prior.call(this, c)) && inFrustum(this, c) && throughPortal(this, c); };
        chains.set(mi, {chained, prior}); mi.isVisibleFunc = chained;
    };
    /** The engine's default test. @param {pc.MeshInstance} mi @param {pc.Camera} c */
    const inFrustum = (mi, c) => {
        const aabb = mi.aabb; sphere.center.copy(aabb.center); sphere.radius = aabb.halfExtents.length();
        return c.frustum.containsSphere(sphere) > 0;
    };
    /** Portal cones for this camera while the window is set. @param {pc.MeshInstance} mi @param {pc.Camera} c */
    const throughPortal = (mi, c) => {
        const f = c === cam ? current() : null;
        if (!f) return true;
        const aabb = mi.aabb; sphere.center.copy(aabb.center); sphere.radius = aabb.halfExtents.length();
        return portalShows(f, sphere.center, sphere.radius);
    };
    // The forward renderer sets each eye's viewport before each draw, and setupViewport resets
    // the scissor to the full target before any layer clear. While a scissored layer renders,
    // follow each eye viewport with that eye's rect; clears stay full size.
    /** @type {null|((x:number,y:number,w:number,h:number)=>void)} */
    let deviceSetViewport = null;
    /** @param {number} x @param {number} y @param {number} w @param {number} h */
    const eyeViewport = (x, y, w, h) => {
        deviceSetViewport?.call(device, x, y, w, h);
        const r = frame?.rects.find(r => r.vx === x && r.vy === y && r.vw === w && r.vh === h);
        if (r) device.setScissor(r.x, r.y, r.w, r.h);
    };
    /** @param {pc.CameraComponent} c @param {pc.Layer} l */
    const before = (c, l) => {
        if (deviceSetViewport || c !== camera.camera || !scissored.has(l) || !current()) return;
        deviceSetViewport = device.setViewport; device.setViewport = eyeViewport;
    };
    const after = () => {
        if (!deviceSetViewport) return;
        device.setViewport = deviceSetViewport; deviceSetViewport = null;
    };
    scene.on('prerender:layer', before); scene.on('postrender:layer', after);
    return {
        /** @param {{centerM:number[],right:number[],up:number[],radiusM:number}} w */
        setWindow(w) { window = w; computedFrame = -1; },
        destroy() {
            scene.off('prerender:layer', before); scene.off('postrender:layer', after); after();
            for (const l of themeLayers) for (const mi of l.meshInstances) {
                const known = chains.get(mi);
                if (known && mi.isVisibleFunc === known.chained) mi.isVisibleFunc = known.prior;
            }
        }
    };
}
