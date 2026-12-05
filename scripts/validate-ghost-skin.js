// Source-only: production null-device meshes/palette and shader LBS math; NOT GPU pixels or installed acceptance.
import assert from 'node:assert/strict';
import * as pc from 'playcanvas';
import { GhostActor } from '../src/ghost-actor.js';
import { ghostBodySurface as surface } from '../src/ghost-body.js';
const epsilon = 2e-6;
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) <= epsilon,
  `${message}: ${actual} != ${expected}`);
const arms = [10, 11, 12, 13, 14, 15];
const names = ['head', 'neck', 'torso', 'hips', 'left-thigh', 'left-shin', 'left-foot',
  'right-thigh', 'right-shin', 'right-foot', 'left-upper-arm', 'left-forearm',
  'left-hand', 'right-upper-arm', 'right-forearm', 'right-hand'];
const count = surface.positions.length / 3;
const bind = Array.from({ length: 16 }, (_, b) =>
  new pc.Mat4().set(surface.bindMatrices.slice(b * 16, b * 16 + 16)));
const inverse = Array.from({ length: 16 }, (_, b) =>
  new pc.Mat4().set(surface.inverseBindMatrices.slice(b * 16, b * 16 + 16)));
const canvas = { id: 'ghost-skin-source', width: 100, height: 100 };
const app = new pc.AppBase(canvas), options = new pc.AppOptions();
options.graphicsDevice = new pc.NullGraphicsDevice(canvas, {});
options.componentSystems = [pc.RenderComponentSystem];
app.init(options);
const actor = new GhostActor();
let cases = 0, maxBindError = 0, maxRestError = 0, maxInvariantError = 0;
function skin(g, vertex, palette) {
  const x = g.positions[vertex * 3], y = g.positions[vertex * 3 + 1], z = g.positions[vertex * 3 + 2];
  const out = [0, 0, 0];
  for (let k = 0; k < 4; k++) {
    const n = vertex * 4 + k, b = g.joints[n] * 16, w = g.weights[n];
    for (let axis = 0; axis < 3; axis++) out[axis] += w * (palette[b + axis] * x +
      palette[b + 4 + axis] * y + palette[b + 8 + axis] * z + palette[b + 12 + axis]);
  }
  return out;
}
function resetBind() {
  for (let b = 0; b < 16; b++) {
    const part = actor.parts[b];
    part.setLocalPosition(bind[b].getTranslation());
    part.setLocalScale(bind[b].getScale());
    // Canonical binds are diagonal: paired negative X/Y is a Z half-turn.
    part.setLocalEulerAngles(0, 0, bind[b].data[0] < 0 ? 180 : 0);
    part.getLocalTransform().data.forEach((v, k) => near(v, bind[b].data[k], `bind node ${b}/${k}`));
  }
  actor.body.update(actor.parts, 1);
}
function checkPalette() {
  for (let b = 0; b < 16; b++) {
    const expected = new pc.Mat4().mul2(actor.parts[b].getLocalTransform(), inverse[b]);
    expected.data.forEach((v, k) => near(actor.body.palette[b * 16 + k], v, `palette order ${b}/${k}`));
  }
}
try {
  actor.create(app, app.root);
  assert.deepEqual(actor.parts.slice(0, 16).map(p => p.name), names.map(n => `ghost-${n}`));
  const streams = actor.body.meshes.map((mesh, style) => {
    const g = {};
    for (const [semantic, key] of [[pc.SEMANTIC_POSITION, 'positions'],
      [pc.SEMANTIC_ATTR8, 'joints'], [pc.SEMANTIC_ATTR9, 'weights']]) {
      const data = []; mesh.getVertexStream(semantic, data); g[key] = data;
      assert.deepEqual(data, Array.from(surface[key]), `uploaded ${style}/${key}`);
      if (key === 'joints') {
        const element = mesh.vertexBuffer.format.elements.find(e => e.name === semantic);
        assert.equal(element.dataType, pc.TYPE_UINT8); assert.equal(element.normalize, false);
      }
    }
    return g;
  });
  resetBind(); checkPalette();
  const baseline = actor.body.palette.slice();
  for (let b = 0; b < 16; b++) for (let k = 0; k < 16; k++) {
    const error = Math.abs(baseline[b * 16 + k] - (k % 5 === 0 ? 1 : 0));
    maxBindError = Math.max(maxBindError, error);
    near(error, 0, `bind * inverse ${b}/${k}`);
  }
  for (let i = 0; i < count; i++) {
    const deformed = skin(streams[0], i, baseline);
    for (let k = 0; k < 3; k++) {
      const error = Math.abs(deformed[k] - surface.positions[i * 3 + k]);
      maxRestError = Math.max(maxRestError, error); near(error, 0, `rest vertex ${i}/${k}`);
    }
    assert.deepEqual(skin(streams[1], i, baseline), deformed, `style rest equality ${i}`);
  }
  // This spatial check bites on the rejected source even before anatomy metadata
  // exists, rather than failing merely because a new API is absent.
  const hipCore = [];
  for (let i = 0; i < count; i++) {
    const x = surface.positions[i * 3], y = surface.positions[i * 3 + 1];
    if (Math.abs(x) <= .30 && y >= 1.32 && y <= 1.70) {
      hipCore.push(i);
      for (let k = 0; k < 4; k++) if (arms.includes(surface.joints[i * 4 + k]))
        assert.equal(surface.weights[i * 4 + k], 0, `hip-core vertex ${i} has arm joint ${surface.joints[i * 4 + k]} weight`);
    }
  }
  assert.ok(hipCore.length > 0, 'nonempty spatial hip selection');
  assert.ok(surface.anatomy instanceof Uint8Array, 'canonical per-vertex anatomy Uint8Array');
  assert.equal(surface.anatomy.length, count);
  const lowerBody = [], hands = [];
  for (let i = 0; i < count; i++) {
    const owner = surface.anatomy[i]; assert.ok(owner < 16, `anatomy owner ${i}`);
    if (owner >= 3 && owner <= 9) {
      lowerBody.push(i);
      for (let k = 0; k < 4; k++) if (arms.includes(surface.joints[i * 4 + k]))
        assert.equal(surface.weights[i * 4 + k], 0, `lower-body vertex ${i} owner ${owner} has arm influence`);
    }
    if (owner === 12 || owner === 15) {
      hands.push(i);
      let ownWeight = 0;
      for (let k = 0; k < 4; k++) {
        const n = i * 4 + k;
        if (surface.joints[n] === owner) ownWeight += surface.weights[n];
        else assert.equal(surface.weights[n], 0, `hand vertex ${i} has foreign influence`);
      }
      assert.equal(ownWeight, 1, `rigid own-hand vertex ${i}`);
    }
  }
  assert.ok(lowerBody.length > 0, 'nonempty anatomical lower body');
  for (const hand of [12, 15]) assert.ok(hands.some(i => surface.anatomy[i] === hand), `nonempty hand ${hand}`);
  const invariant = [...new Set([...hipCore, ...lowerBody])];
  for (const bones of [...arms.map(b => [b]), arms]) for (const kind of ['translate', 'rotate']) {
    resetBind();
    for (const b of bones) {
      const part = actor.parts[b];
      if (kind === 'translate') {
        const p = part.getLocalPosition().clone(); part.setLocalPosition(p.x + 1, p.y, p.z);
      } else {
        const q = new pc.Quat().setFromEulerAngles(0, 0, 90).mul(part.getLocalRotation().clone());
        part.setLocalRotation(q);
      }
    }
    actor.body.update(actor.parts, 1); checkPalette();
    for (let b = 0; b < 16; b++) if (!bones.includes(b))
      assert.deepEqual(actor.body.palette.slice(b * 16, b * 16 + 16), baseline.slice(b * 16, b * 16 + 16),
        `unaffected palette bone ${b}`);
    for (let i = 0; i < count; i++) {
      const deformed = skin(streams[0], i, actor.body.palette);
      assert.deepEqual(skin(streams[1], i, actor.body.palette), deformed, `style posed equality ${i}`);
    }
    for (const i of invariant) {
      const current = skin(streams[0], i, actor.body.palette), rest = skin(streams[0], i, baseline);
      for (let k = 0; k < 3; k++) {
        const error = Math.abs(current[k] - rest[k]); maxInvariantError = Math.max(maxInvariantError, error);
        near(error, 0, `arm-only ${bones}/${kind}, lower-body vertex ${i}/${k}`);
      }
    }
    for (const i of hands) {
      const b = surface.anatomy[i], matrix = new pc.Mat4().set(actor.body.palette.slice(b * 16, b * 16 + 16));
      const expected = matrix.transformPoint(new pc.Vec3(...surface.positions.slice(i * 3, i * 3 + 3))).toArray();
      skin(streams[0], i, actor.body.palette).forEach((v, k) => near(v, expected[k], `own-hand posed vertex ${i}/${k}`));
    }
    cases++;
  }
  console.log(JSON.stringify({ result: 'PASS', evidenceLevel: 'source-only/null-device; no GPU pixels',
    vertices: count, hipCoreVertices: hipCore.length, lowerBodyVertices: lowerBody.length,
    rigidHandVertices: hands.length, isolatedArmCases: cases, maxBindError, maxRestError, maxInvariantError,
    checks: 'actual uploaded streams and production palette ordering; bind/rest identity; zero arm weights on anatomical hips/legs and spatial hip core; arm-only lower-body invariance; rigid own-hand deformation; exact shader/particle deformed vertex equality' }, null, 2));
} finally {
  actor.destroy(); app.destroy();
}
