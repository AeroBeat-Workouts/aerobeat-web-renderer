// @ts-check
import * as pc from 'playcanvas';

// Portal visibility for the AR theme window: what each XR eye can see through the
// circular window. Pure math on plain vectors so it can be unit tested without a GPU.
//
// Each frame, every eye gets:
// - a framebuffer scissor rect that bounds the window's projection in that eye's viewport;
// - a cone (one plane per rim edge, through the eye) for culling theme meshes.
// Both are conservative. The rim is the 16-gon that circumscribes the full radius
// (the mask is exactly 0 outside it), and the rect is padded by 2 px.

const SIDES = 16;
const NEAR_W = 1e-3;
const PAD_PX = 2;
// An eye this close to the window plane sees the plane edge-on: skip culling (show all).
const EDGE_ON_M = 0.05;

/**
 * @typedef {{centerM:number[],right:number[],up:number[],radiusM:number}} PortalWindow
 * @typedef {{x:number,y:number,z:number,w:number}} Viewport  x, y, width, height (WebGL, bottom-up)
 * @typedef {{position:pc.Vec3,projView:pc.Mat4,viewport:Viewport}} PortalEye
 * @typedef {{vx:number,vy:number,vw:number,vh:number,x:number,y:number,w:number,h:number}} EyeRect
 * @typedef {{eye:pc.Vec3,normals:pc.Vec3[]}} EyeCone
 * @typedef {{rects:EyeRect[],cones:EyeCone[],none:boolean,all:boolean}} PortalFrame
 */

/** @param {PortalWindow} window @returns {pc.Vec3[]} */
export function portalRim(window) {
    const [cx,cy,cz] = window.centerM, [rx,ry,rz] = window.right, [ux,uy,uz] = window.up;
    const k = window.radiusM / Math.cos(Math.PI / SIDES), points = [];
    for (let i = 0; i < SIDES; i++) {
        const a = i * 2 * Math.PI / SIDES, c = Math.cos(a) * k, s = Math.sin(a) * k;
        points.push(new pc.Vec3(cx + rx*c + ux*s, cy + ry*c + uy*s, cz + rz*c + uz*s));
    }
    return points;
}

/**
 * Integer framebuffer rect bounding the rim's projection, clamped to the eye viewport.
 * The rim polygon is clipped to the eye's front side first, so a window that is partly
 * behind the head still gets a tight rect. Fully behind or fully off-screen gives w = h = 0.
 * @param {PortalEye} eye @param {pc.Vec3[]} rim @returns {EyeRect}
 */
export function eyeRect(eye, rim) {
    const vp = eye.viewport, empty = {vx:vp.x, vy:vp.y, vw:vp.z, vh:vp.w, x:vp.x, y:vp.y, w:0, h:0};
    const clip = rim.map(p => eye.projView.transformVec4(new pc.Vec4(p.x, p.y, p.z, 1), new pc.Vec4()));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, any = false;
    const add = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w) => {
        any = true; x /= w; y /= w;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    };
    for (let i = 0; i < clip.length; i++) {
        const a = clip[i], b = clip[(i + 1) % clip.length], inA = a.w > NEAR_W, inB = b.w > NEAR_W;
        if (inA) add(a.x, a.y, a.w);
        if (inA !== inB) { const t = (NEAR_W - a.w) / (b.w - a.w); add(a.x + (b.x - a.x)*t, a.y + (b.y - a.y)*t, NEAR_W); }
    }
    if (!any) return empty;
    x0 = Math.max(-1, x0); y0 = Math.max(-1, y0); x1 = Math.min(1, x1); y1 = Math.min(1, y1);
    if (x1 <= x0 || y1 <= y0) return empty;
    const left = Math.max(vp.x, Math.floor(vp.x + (x0*.5 + .5)*vp.z) - PAD_PX);
    const right = Math.min(vp.x + vp.z, Math.ceil(vp.x + (x1*.5 + .5)*vp.z) + PAD_PX);
    const bottom = Math.max(vp.y, Math.floor(vp.y + (y0*.5 + .5)*vp.w) - PAD_PX);
    const top = Math.min(vp.y + vp.w, Math.ceil(vp.y + (y1*.5 + .5)*vp.w) + PAD_PX);
    return {...empty, x:left, y:bottom, w:Math.max(0, right - left), h:Math.max(0, top - bottom)};
}

/**
 * Cone from the eye through the rim: inward plane normals through the eye.
 * Returns null when the eye is edge-on to the window plane, where the cone degenerates.
 * @param {pc.Vec3} eye @param {pc.Vec3[]} rim @param {PortalWindow} window @returns {EyeCone|null}
 */
export function eyeCone(eye, rim, window) {
    const v = (/** @type {number[]} */ a) => new pc.Vec3(a[0], a[1], a[2]);
    const toCenter = new pc.Vec3().sub2(v(window.centerM), eye);
    const normal = new pc.Vec3().cross(v(window.right), v(window.up));
    if (Math.abs(toCenter.dot(normal)) < EDGE_ON_M) return null;
    const normals = [], a = new pc.Vec3(), b = new pc.Vec3();
    for (let i = 0; i < rim.length; i++) {
        a.sub2(rim[i], eye); b.sub2(rim[(i + 1) % rim.length], eye);
        const n = new pc.Vec3().cross(a, b).normalize();
        if (n.dot(toCenter) < 0) n.mulScalar(-1);
        normals.push(n);
    }
    return {eye:eye.clone(), normals};
}

/** @param {PortalEye[]} eyes @param {PortalWindow} window @returns {PortalFrame} */
export function portalFrame(eyes, window) {
    const rim = portalRim(window), rects = eyes.map(eye => eyeRect(eye, rim)), cones = [];
    let all = false;
    eyes.forEach((eye, i) => {
        if (rects[i].w === 0 || rects[i].h === 0) return;
        const cone = eyeCone(eye.position, rim, window);
        if (cone) cones.push(cone); else all = true;
    });
    return {rects, cones, none:!all && cones.length === 0, all};
}

/**
 * Whether a bounding sphere can show through the window in any eye.
 * @param {PortalFrame} frame @param {pc.Vec3} center @param {number} radius
 */
export function portalShows(frame, center, radius) {
    if (frame.all) return true;
    return frame.cones.some(({eye, normals}) => {
        const dx = center.x - eye.x, dy = center.y - eye.y, dz = center.z - eye.z;
        return normals.every(n => n.x*dx + n.y*dy + n.z*dz >= -radius);
    });
}
