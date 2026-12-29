// @ts-check
import * as pc from 'playcanvas';
import { GhostActor } from './ghost-actor.js';
import { shapeFlowOpener } from './flow-opener.js';

// Authored clips are 30 fps; keep the menu's 15 fps render budget.
const IDLE_FRAMES_PER_MS = 0.015;

function createPreviewApp(canvas) {
  // No preserveDrawingBuffer: each render is copied to a 2D snapshot in the same task.
  return new pc.Application(canvas, { graphicsDeviceOptions: { alpha: true, antialias: false, preserveDrawingBuffer: false, powerPreference: 'low-power' } });
}

// The renderer owns the fitted assets and poses. The SDK owns presentation.
// Renders only from tick(): when the visible pose, angle or appearance changed.
export function createActorPreview(redraw, { createApp = createPreviewApp } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 840; canvas.height = 1080;
  // Stable copy for the host: a WebGL canvas may be blank whenever the host repaints later.
  const snapshot = document.createElement('canvas');
  snapshot.width = canvas.width; snapshot.height = canvas.height;
  const app = createApp(canvas);
  const cam = new pc.Entity('avatar-camera', app);
  app.root.addChild(cam);
  // Keep the camera fixed within a stance so planted feet never slide.
  const center = new pc.Vec3(-3.3, 1.5, -4.9);
  cam.addComponent('camera', { projection: pc.PROJECTION_ORTHOGRAPHIC, orthoHeight: 2.18, clearColor: new pc.Color(0,0,0,0), nearClip: 0.01, farClip: 100 });
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let actor = null, frames = null, appearance, generation = 0, angle = 0, start = 0, last = -1, dirty = true, destroyed = false, signature;
  async function load(path) {
    const response = await fetch(new URL(`../../assets/avatar/${path}`, import.meta.url));
    if (!response.ok) throw Error(`Avatar ${path}: ${response.status}`);
    return path.endsWith('.json') ? response.json() : new Uint8Array(await response.arrayBuffer());
  }
  async function update(value, mode) {
    if (destroyed) return;
    appearance = value; dirty = true;
    const key = [value.style, mode, value.helmet, value.shoes, value.pads].join(':');
    if (key === signature) return;
    signature = key;
    const token = ++generation;
    const style = value.style === 'A' ? 'male' : 'female';
    const art = name => load(`ghost-${style}-${name}.glb`);
    const garments = ['shirt','shorts'];
    if (value.shoes) garments.push('shoes');
    const props = value.helmet ? ['headgear'] : [];
    for (const side of ['left','right']) {
      props.push(`${side}-${mode === 'flow' ? 'saber' : 'glove'}`);
      if (value.pads) props.push(`${side}-pad`);
    }
    const [base, layers, gear, clip] = await Promise.all([art(value.helmet ? 'boxing-meshy-001' : 'meshy-001'), Promise.all(garments.map(g => art(`${g}-meshy-001`))), Promise.all(props.map(art)), load(`motion-${style}-${mode}.json`)]);
    if (token !== generation) return;
    actor?.destroy(); actor = null;
    const next = new GhostActor();
    next.setLayeredBody(base, layers, gear);
    // In the editor, changing stance must not hide the selected helmet.
    const helmet = next.layered.props.find(prop => prop.joint === 'Head');
    if (helmet) helmet.modes = ['flow', 'boxing'];
    next.create(app, app.root); next.setStyle('textured');
    // Leave the body and handheld hardware untouched; only wearable surfaces take dye.
    next.body.instance.setParameter('uClothMask', 0);
    next.body.layerInstances.forEach(part => part.setParameter('uClothMask', 1));
    next.body.propInstances.forEach((part, i) => part.setParameter('uClothMask', props[i].endsWith('-saber') ? 0 : 1));
    actor = next; frames = null;
    await next.body.mapsReady;
    if (token !== generation) return;
    // The clip drives all joints, including the planted feet. No tracked-hand solver.
    // Full-size saber tips sweep a radius of 2.85 units at arbitrary drag angles.
    cam.camera.orthoHeight = mode === 'flow' ? 3.85 : 2.18;
    next.mode = mode;
    next.body.setHandMode(mode);
    next.body.setPropMode(mode);
    for (const wrist of next.wrists) wrist.enabled = false;
    next.root.enabled = true;
    if (mode === 'flow') shapeFlowOpener(clip);
    frames = clip;
    start = performance.now(); last = -1; dirty = true;
    tick(start);
  }
  /** Call once per host frame while the editor is open. Hidden pages and unchanged frames do not render. @param {number} now */
  function tick(now) {
    if (destroyed || !frames || !actor || document.hidden) return;
    const i = reducedMotion.matches ? 0 : Math.floor((now - start) * IDLE_FRAMES_PER_MS) * 2 % frames.length;
    if (i === last && !dirty) return;
    last = i; dirty = false;
    const style = ({ dots:'particles', wireframe:'mesh' })[appearance.effect] ?? 'textured';
    if (actor.style !== style) actor.setStyle(style);
    actor.body.setRetarget({ ...frames[i], scale: 1 });
    actor.body.update([], 1);
    actor.body.setEffectTime(i * 1000 / 30);
    // The renderer's mesh style supplies cyan shading, not line topology.
    const topology = style === 'mesh' ? pc.RENDERSTYLE_WIREFRAME : pc.RENDERSTYLE_SOLID;
    for (const part of actor.body.instances) {
      if (part.renderStyle !== topology) part.renderStyle = topology;
    }
    // Retain stance equipment without applying the point shader to triangles.
    const body = actor.body, layered = actor.layered;
    body.propInstances.forEach((part, index) => {
      if (style === 'particles') {
        part.visible = layered.props[index].modes.includes(actor.mode);
        part.setParameter('uTextured', 1);
        part.setParameter('uParticles', 0);
      } else {
        part.deleteParameter('uTextured');
        part.deleteParameter('uParticles');
      }
    });
    const rgb = appearance.color.slice(1).match(/../g).map(v => parseInt(v,16)/255);
    for (const part of body.instances) part.setParameter('uAvatarRgb', rgb);
    cam.setPosition(center.x+10*Math.sin(angle), center.y, center.z-10*Math.cos(angle)); cam.lookAt(center);
    app.render();
    const g = snapshot.getContext('2d');
    g?.clearRect(0, 0, snapshot.width, snapshot.height); g?.drawImage(canvas, 0, 0);
    redraw(snapshot);
  }
  /** Release the second WebGL context and every listener it owns. Safe to call twice. */
  function destroy() {
    if (destroyed) return;
    destroyed = true; generation++; frames = null;
    actor?.destroy(); actor = null;
    const gl = /** @type {{ gl?: WebGLRenderingContext }} */ (/** @type {unknown} */ (app.graphicsDevice))?.gl;
    app.destroy();
    // PlayCanvas destroy() does not release the browser's context slot.
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.remove(); canvas.width = canvas.height = 0;
    snapshot.width = snapshot.height = 0;
  }
  return { update, tick, rotate(delta) { angle += delta; dirty = true; }, destroy };
}
