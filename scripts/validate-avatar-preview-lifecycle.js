// Source-only regression for rofj3: the Settings Avatar preview renders only on change,
// skips hidden pages, and releases its WebGL context on close. NullGraphicsDevice does not prove GPU cost.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as pc from 'playcanvas';

const element = () => ({ width: 0, height: 0, style: {}, removed: 0, remove() { this.removed++; }, addEventListener() {}, removeEventListener() {},
  getContext() { return { clearRect() {}, drawImage() {} }; } });
const created = [];
globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {}, createElement() { const e = element(); created.push(e); return e; } };
globalThis.matchMedia = () => ({ matches: false });
globalThis.fetch = async url => { const bytes = await readFile(new URL(url)); return { ok: true, json: async () => JSON.parse(bytes.toString()), arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }; };
const { createActorPreview } = await import('../src/avatar/preview.js');

const apps = [];
function createApp(canvas) {
  const device = new pc.NullGraphicsDevice(canvas);
  const lost = { count: 0 };
  device.gl = { getExtension: name => name === 'WEBGL_lose_context' ? { loseContext() { lost.count++; } } : null };
  const app = new pc.AppBase(canvas);
  app.init({ graphicsDevice: device, componentSystems: [pc.RenderComponentSystem, pc.CameraComponentSystem], resourceHandlers: [] });
  const record = { app, renders: 0, destroyed: 0, lost };
  const render = app.render.bind(app); app.render = () => { record.renders++; render(); };
  const destroy = app.destroy.bind(app); app.destroy = () => { record.destroyed++; destroy(); };
  apps.push(record); return record.app;
}
const appearance = { style: 'A', color: '#33ccff', effect: 'none', helmet: false, shoes: false, pads: false };

// Changes render once; unchanged ticks do not.
let redraws = 0;
const preview = createActorPreview(() => redraws++, { createApp });
const [record] = apps;
await preview.update(appearance, 'flow');
assert.equal(record.renders, 1, 'First pose renders once');
const t0 = performance.now();
for (let i = 0; i < 10; i++) preview.tick(t0 + 1);
assert.equal(record.renders, 1, 'An unchanged frame never re-renders');
preview.rotate(.1); preview.tick(t0 + 1); preview.tick(t0 + 1);
assert.equal(record.renders, 2, 'A drag renders once');
await preview.update({ ...appearance, color: '#ff0000' }, 'flow');
preview.tick(t0 + 1);
assert.equal(record.renders, 3, 'A colour change renders once');
// Idle animation is capped: one second of 60 Hz host ticks renders at most 15 poses.
const before = record.renders;
const camera = record.app.root.findByName('avatar-camera');
const framing = () => [camera.getPosition().clone(), camera.camera.orthoHeight];
const afterDrag = framing();
for (let i = 1; i <= 60; i++) {
  preview.tick(t0 + 1000 + i * 1000 / 60);
  assert.deepEqual(framing(), afterDrag, 'Swinging blades must not pan or zoom the camera');
}
assert.ok(record.renders - before <= 16 && record.renders - before >= 14, `idle renders ${record.renders - before}`);
document.hidden = true; preview.rotate(.1);
for (let i = 0; i < 30; i++) preview.tick(t0 + 5000 + i * 100);
const hidden = record.renders;
for (let i = 0; i < 30; i++) preview.tick(t0 + 9000 + i * 100);
assert.equal(record.renders, hidden, 'Hidden pages never render');
document.hidden = false;
assert.equal(redraws, record.renders, 'Every render hands one snapshot to the host');

// Playback must not depend on the editor tick to keep gear on a particle body.
const { GhostActor, loadGhostOutfit } = await import('../src/avatar/ghost-actor.js');
for (const style of ['A', 'B']) {
  const { base, layers, gear } = await loadGhostOutfit({ style, pads: true }, 'boxing');
  const actor = new GhostActor();
  actor.setLayeredBody(base, layers, gear);
  actor.create(record.app, record.app.root);
  const { body, layered, surface } = actor;
  for (const side of ['Left', 'Right']) {
    const pad = layered.props.find(p => p.joint === `${side}Leg`);
    const bones = new Set();
    pad.weights.forEach((weight, i) => { if (weight > 0) bones.add(surface.standardRig.names[pad.joints[i]]); });
    assert.deepEqual(bones, new Set([`${side}UpLeg`, `${side}Leg`]), `${style} ${side} pad follows thigh and shin`);
  }
  body.setPropMode('boxing');
  actor.setStyle('particles');
  assert.equal(body.propDrawCount, 4, 'Both gloves and pads stay visible on dots');
  for (const part of body.propInstances) {
    assert.equal(part.getParameter('uTextured').data, 1);
    assert.equal(part.getParameter('uParticles').data, 0);
  }
  body.setPropMode('flow');
  assert.deepEqual(layered.props.filter((_, i) => body.propInstances[i].visible).map(p => p.joint).sort(), ['LeftLeg', 'RightLeg']);
  actor.setStyle('textured');
  for (const part of body.propInstances) {
    assert.equal(part.getParameter('uParticles'), undefined);
    assert.equal(part.getParameter('uTextured'), undefined);
  }
  actor.destroy();
}

// Close releases the app, the context and the canvas; a second close is harmless.
preview.destroy(); preview.destroy();
assert.equal(record.destroyed, 1); assert.equal(record.lost.count, 1, 'WEBGL_lose_context runs on close');
assert.equal(record.app.graphicsDevice, null);
preview.tick(t0 + 20000); await preview.update(appearance, 'boxing');
assert.equal(record.renders, hidden, 'A closed preview never renders');

// Repeated open/close leaves no live app, context or canvas behind.
for (let i = 0; i < 5; i++) {
  const again = createActorPreview(() => {}, { createApp });
  await again.update(appearance, i % 2 ? 'boxing' : 'flow');
  again.destroy();
}
assert.equal(apps.length, 6);
assert.ok(apps.every(a => a.destroyed === 1 && a.lost.count === 1 && a.app.graphicsDevice === null));
assert.ok(created.every(c => c.width === 0 && c.height === 0), 'All preview canvases are emptied');
console.log('avatar preview lifecycle ok');
