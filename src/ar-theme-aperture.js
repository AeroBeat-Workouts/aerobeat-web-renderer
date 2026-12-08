// @ts-check
import * as pc from 'playcanvas';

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
 * @param {{app:pc.AppBase,camera:pc.Entity,layerIndex:number}} options
 * @returns {{layerId:number,setWindow:(window:null|{centerM:{x:number,y:number,z:number},right:{x:number,y:number,z:number},up:{x:number,y:number,z:number},radiusM:number,featherM:number})=>void,destroy:()=>void}}
 */
export function createArThemeAperture({app, camera, layerIndex}) {
    const composition = app?.scene?.layers;
    if (!app?.graphicsDevice || !app.root || !camera?.camera || !composition ||
        !Number.isInteger(layerIndex) || layerIndex < 0 || layerIndex > composition.layerList.length) {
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
            layer.enabled = true;
        },
        destroy() {
            if (destroyed) return;
            destroyed = true; disable();
            app.off('prerender', guard); app.xr?.off('end', disable);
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
