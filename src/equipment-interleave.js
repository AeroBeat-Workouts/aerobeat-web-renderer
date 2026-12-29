// @ts-check
// Could the two hands' equipment interleave this frame (aerobeat-web-assembly-cg4q6)? A merged model sorts as one object,
// so it only matches the authored parts when nothing of the other hand falls between its parts. That takes both:
//   1. sort depths: the two hands' ranges of piece depths (the engine's own sort key) overlap, and
//   2. screen: a projected box of one hand's model or glow overlaps one of the other's, seen from the camera.
// One sort serves both XR eyes, but each eye sees a different overlap. A sideways eye offset e moves two points at depths
// d1 and d2 apart on screen by e * |1/d1 - 1/d2|, so that bound is added to the screen test.
// Nothing here allocates per frame.
import * as pc from "playcanvas";

/** Metres from the sort camera to an eye: half of a very wide 80 mm eye separation. */
export const EQUIPMENT_EYE_OFFSET = .04;
/** Model and glow of both sets, for a hand mid-swap. */
const BOXES = 4;

/** @typedef {{corners:pc.Vec3[]}} WorldBox the eight world-space corners of a mesh's local box */
/** @typedef {{boxes:WorldBox[],count:number,overflow:boolean,near:number,far:number}} InterleaveHand near/far: range of piece sort depths */
/** @typedef {{position:pc.Vec3,right:pc.Vec3,up:pc.Vec3,forward:pc.Vec3,eyeOffset:number}} InterleaveView */

/** @returns {InterleaveHand} */
export function createInterleaveHand() {
  return { boxes: Array.from({ length: BOXES }, () => ({ corners: Array.from({ length: 8 }, () => new pc.Vec3()) })), count: 0, overflow: false, near: Infinity, far: -Infinity };
}

/** @param {InterleaveHand} hand */
export function resetInterleaveHand(hand) { hand.count = 0; hand.overflow = false; hand.near = Infinity; hand.far = -Infinity; }

/** A piece the engine sorts on its own. @param {InterleaveHand} hand @param {InterleaveView} view @param {pc.Vec3} centre its world bounds centre */
export function addInterleavePiece(hand, view, centre) {
  const eye = view.position, f = view.forward;
  const depth = (centre.x - eye.x) * f.x + (centre.y - eye.y) * f.y + (centre.z - eye.z) * f.z;
  if (depth < hand.near) hand.near = depth;
  if (depth > hand.far) hand.far = depth;
}

/** A mesh's local box, turned and scaled with its node. @param {InterleaveHand} hand @param {pc.BoundingBox} box @param {pc.Mat4} world */
export function addInterleaveBox(hand, box, world) {
  if (hand.count === BOXES) { hand.overflow = true; return; }
  const { corners } = hand.boxes[hand.count++], c = box.center, h = box.halfExtents;
  for (let i = 0; i < 8; i++) {
    corners[i].set(c.x + (i & 1 ? h.x : -h.x), c.y + (i & 2 ? h.y : -h.y), c.z + (i & 4 ? h.z : -h.z));
    world.transformPoint(corners[i], corners[i]);
  }
}

const screen = Array.from({ length: 2 }, () => ({ points: Array.from({ length: 8 }, () => new pc.Vec3()), near: 0, far: 0 }));
const offset = new pc.Vec3();

/** Perspective-project a box onto the plane one unit ahead. False when it reaches the camera. @param {WorldBox} box @param {InterleaveView} view @param {typeof screen[number]} out */
function project(box, view, out) {
  out.near = Infinity;
  out.far = -Infinity;
  for (let i = 0; i < 8; i++) {
    offset.sub2(box.corners[i], view.position);
    const depth = offset.dot(view.forward);
    if (depth < .05) return false;
    out.points[i].set(offset.dot(view.right) / depth, offset.dot(view.up) / depth, 0);
    out.near = Math.min(out.near, depth);
    out.far = Math.max(out.far, depth);
  }
  return true;
}

/** Separating axis test over the box edges (the projected outlines' edges are among them).
  * True when one of `from`'s edge normals leaves more than `margin` between the two outlines.
  * @param {pc.Vec3[]} from @param {pc.Vec3[]} other @param {number} margin */
function separatedBy(from, other, margin) {
  for (let i = 0; i < 8; i++) for (let bit = 1; bit < 8; bit <<= 1) {
    if (i & bit) continue;
    let x = from[i].y - from[i | bit].y, y = from[i | bit].x - from[i].x;
    const length = Math.hypot(x, y);
    if (length < 1e-9) continue;
    x /= length;
    y /= length;
    let low = Infinity, high = -Infinity, otherLow = Infinity, otherHigh = -Infinity;
    for (let k = 0; k < 8; k++) {
      const a = from[k].x * x + from[k].y * y, b = other[k].x * x + other[k].y * y;
      low = Math.min(low, a); high = Math.max(high, a);
      otherLow = Math.min(otherLow, b); otherHigh = Math.max(otherHigh, b);
    }
    if (otherLow - high > margin || low - otherHigh > margin) return true;
  }
  return false;
}

/** @param {InterleaveHand} first @param {InterleaveHand} second @param {InterleaveView} view */
export function equipmentMayInterleave(first, second, view) {
  if (!(first.near <= second.far + 1e-4 && second.near <= first.far + 1e-4)) return false;
  if (first.overflow || second.overflow) return true;
  const p = screen[0], q = screen[1];
  for (let i = 0; i < first.count; i++) for (let j = 0; j < second.count; j++) {
    if (!project(first.boxes[i], view, p) || !project(second.boxes[j], view, q)) return true;
    const margin = view.eyeOffset * (1 / Math.min(p.near, q.near) - 1 / Math.max(p.far, q.far));
    if (!separatedBy(p.points, q.points, margin) && !separatedBy(q.points, p.points, margin)) return true;
  }
  return false;
}
