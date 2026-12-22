// AR theme portal visibility math (per-eye scissor rect + cone cull), source-only.
// Poses: facing the window, facing away, head near the portal, window partly behind
// the head, and a lane switch that moves the window. Brute force checks that every
// visible window pixel stays inside the scissor and everything seen through the
// window survives the cull (the change must be invisible).
import assert from 'node:assert/strict';
import * as pc from 'playcanvas';
import {eyeRect, portalFrame, portalRim, portalShows} from '../src/ar-theme-portal.js';

const W = 640, H = 720, IPD = 0.064;
/** Stereo eyes at head position, turned by yawDeg (0 looks down -Z), side-by-side viewports. */
function eyes(head, yawDeg) {
    const q = new pc.Quat().setFromEulerAngles(0, yawDeg, 0);
    return [-1, 1].map((side, i) => {
        const position = head.clone().add(q.transformVector(new pc.Vec3(side * IPD / 2, 0, 0)));
        const world = new pc.Mat4().setTRS(position, q, pc.Vec3.ONE);
        const proj = new pc.Mat4().setPerspective(90, W / H, 0.05, 100);
        return {position, projView:new pc.Mat4().mul2(proj, world.clone().invert()), viewport:{x:i * W, y:0, z:W, w:H}};
    });
}
/** Lane window: 3 m ahead of the lane pivot, 1.4 m up, radius 2.5 m, turned by laneYawDeg. */
function laneWindow(laneYawDeg) {
    const q = new pc.Quat().setFromEulerAngles(0, laneYawDeg, 0), v = p => { const r = q.transformVector(new pc.Vec3(...p)); return [r.x, r.y, r.z]; };
    return {centerM:v([0, 1.4, -3]), right:v([1, 0, 0]), up:v([0, 1, 0]), radiusM:2.5};
}
const project = (eye, p) => {
    const c = eye.projView.transformVec4(new pc.Vec4(p.x, p.y, p.z, 1), new pc.Vec4());
    if (c.w <= 1e-6) return null;
    const x = c.x / c.w, y = c.y / c.w;
    if (Math.abs(x) > 1 || Math.abs(y) > 1) return null;
    const vp = eye.viewport;
    return [vp.x + (x * .5 + .5) * vp.z, vp.y + (y * .5 + .5) * vp.w];
};
/** Points across the whole window disc, out to the full radius (mask is 0 beyond it). */
function discPoints(w) {
    const C = new pc.Vec3(...w.centerM), R = new pc.Vec3(...w.right), U = new pc.Vec3(...w.up), out = [];
    for (let r = 0; r <= w.radiusM + 1e-9; r += w.radiusM / 10) {
        for (let a = 0; a < 360; a += r ? 3 : 360) {
            const t = a * Math.PI / 180;
            out.push(C.clone().add(R.clone().mulScalar(Math.cos(t) * r)).add(U.clone().mulScalar(Math.sin(t) * r)));
        }
    }
    return out;
}
/** Invisibility: every window pixel is inside its eye's rect; anything seen through it survives the cull. */
function assertConservative(es, w, label) {
    const f = portalFrame(es, w);
    let seen = 0;
    for (const p of discPoints(w)) {
        es.forEach((eye, i) => {
            const px = project(eye, p); if (!px) return;
            seen++;
            const r = f.rects[i];
            assert.ok(px[0] >= r.x && px[0] <= r.x + r.w && px[1] >= r.y && px[1] <= r.y + r.h, `${label}: window pixel outside eye ${i} scissor`);
            for (const k of [0.01, 1, 10]) {
                const beyond = p.clone().add(p.clone().sub(eye.position).mulScalar(k));
                assert.ok(portalShows(f, beyond, 0.05), `${label}: mesh seen through the window was culled`);
            }
        });
    }
    return {f, seen};
}
const area = r => r.w * r.h / (r.vw * r.vh);
const head = new pc.Vec3(0, 1.6, 0);

// 1. Facing the window: tight rect in both eyes, things beside/behind the window culled.
{
    const w = laneWindow(0), es = eyes(head, 0), {f, seen} = assertConservative(es, w, 'facing');
    assert.ok(seen > 0);
    assert.equal(f.none, false); assert.equal(f.cones.length, 2);
    for (const r of f.rects) assert.ok(area(r) > 0.3 && area(r) < 0.95, `facing rect is partial: ${area(r)}`);
    assert.ok(f.rects[0].x >= 0 && f.rects[0].x + f.rects[0].w <= W, 'left eye rect stays in its viewport');
    assert.ok(f.rects[1].x >= W && f.rects[1].x + f.rects[1].w <= 2 * W, 'right eye rect stays in its viewport');
    assert.equal(portalShows(f, new pc.Vec3(0, 1.4, -30), 1), true, 'straight through the window');
    assert.equal(portalShows(f, new pc.Vec3(40, 1.4, -30), 1), false, 'far beside the window');
    assert.equal(portalShows(f, new pc.Vec3(0, 1.6, 5), 1), false, 'behind the head');
    assert.equal(portalShows(f, new pc.Vec3(40, 1.4, -30), 30), true, 'a large mesh overlapping the cone survives');
}
// 2. Facing away: no eye sees the window, nothing is drawn.
{
    const w = laneWindow(0), es = eyes(head, 180), f = portalFrame(es, w);
    for (const r of f.rects) { assert.equal(r.w * r.h, 0); }
    assert.equal(f.none, true); assert.equal(f.cones.length, 0);
    assert.equal(portalShows(f, new pc.Vec3(0, 1.4, -30), 1), false);
}
// 3. Head near the portal (1 m from the plane): the window fills the view, rect is the full eye.
{
    const w = laneWindow(0), es = eyes(new pc.Vec3(0, 1.4, -2), 0), {f} = assertConservative(es, w, 'near');
    for (const r of f.rects) assert.ok(area(r) > 0.99, `near rect covers the eye: ${area(r)}`);
    assert.equal(portalShows(f, new pc.Vec3(0, 1.4, 5), 1), false, 'still culls behind the head');
}
// 4. Window partly behind the head (turned 60 degrees away): clip at the eye plane, rect stays tight.
{
    const w = laneWindow(0), es = eyes(head, 60), rim = portalRim(w);
    const behind = rim.filter(p => es[0].projView.transformVec4(new pc.Vec4(p.x, p.y, p.z, 1), new pc.Vec4()).w <= 0).length;
    assert.ok(behind > 0 && behind < rim.length, 'some rim points are behind the eye');
    const {f, seen} = assertConservative(es, w, 'partly behind');
    assert.ok(seen > 0, 'part of the window is on screen');
    for (const [i, r] of f.rects.entries()) {
        assert.ok(r.w > 0 && area(r) < 0.8, `partly-behind rect is tight, not the full eye: ${area(r)}`);
        assert.equal(r.x + r.w, es[i].viewport.x + W, 'window runs off the right edge');
    }
    assert.deepEqual(eyeRect(es[0], rim), f.rects[0]);
}
// 5. Lane switch: the window moves to a new lane yaw; the old view loses it, turning finds it.
{
    const w = laneWindow(90);
    assert.equal(portalFrame(eyes(head, 0), w).none, true, 'window now 90 degrees to the left is not visible');
    for (const yaw of [30, 60, 90]) assertConservative(eyes(head, yaw), w, `turning ${yaw}`);
    const f = portalFrame(eyes(head, 90), w);
    assert.equal(f.none, false);
    for (const r of f.rects) assert.ok(area(r) > 0.3 && area(r) < 0.95);
}
// 6. An eye edge-on to the window plane disables culling rather than building a degenerate cone.
{
    const w = laneWindow(0), es = eyes(new pc.Vec3(0, 1.4, -3.02), 90), f = portalFrame(es, w);
    if (f.rects.some(r => r.w > 0 && r.h > 0)) { assert.equal(f.all, true); assert.equal(portalShows(f, new pc.Vec3(50, 0, 50), 0.1), true); }
}
console.log('AR theme portal: facing/away/near/partly-behind/lane-switch scissor + cull math PASS (source-only)');
