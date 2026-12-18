// @ts-check
import * as pc from 'playcanvas';
import { GhostActor } from './ghost-actor.js';

// The renderer owns the fitted assets and poses. The SDK owns presentation.
export function createActorPreview(redraw) {
  const canvas = document.createElement('canvas');
  canvas.width = 840; canvas.height = 1080;
  const app = new pc.Application(canvas, { graphicsDeviceOptions: { alpha: true, antialias: true, preserveDrawingBuffer: true } });
  const cam = new pc.Entity('avatar-camera');
  app.root.addChild(cam);
  cam.addComponent('camera', { projection: pc.PROJECTION_ORTHOGRAPHIC, clearColor: new pc.Color(0,0,0,0), nearClip: 0.01, farClip: 100 });
  let actor, frames, generation = 0, appearance, angle = 0, start, last = -1, signature;
  async function load(path) {
    const response = await fetch(new URL(`../../assets/avatar/${path}`, import.meta.url));
    if (!response.ok) throw Error(`Avatar ${path}: ${response.status}`);
    return path.endsWith('.json') ? response.json() : new Uint8Array(await response.arrayBuffer());
  }
  async function update(value, mode) {
    appearance = value;
    const key = [value.style, mode, value.helmet, value.shoes, value.pads].join(':');
    if (key === signature) { last = -1; return; }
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
    const [base, layers, gear, recording] = await Promise.all([art(value.helmet ? 'boxing-meshy-001' : 'meshy-001'), Promise.all(garments.map(g => art(`${g}-meshy-001`))), Promise.all(props.map(art)), load(`recording-xr-${mode}.json`)]);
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
    // Matched head and wrist poses at the seam of each 30 fps recording.
    frames = mode === 'flow' ? recording.frames.slice(25, 355) : recording.frames.slice(24, 341);
    start = performance.now(); last = -1;
    tick(start);
  }
  function tick(now) {
    if (!frames) return;
    const i = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : Math.floor((now-start)*0.03) % frames.length;
    if (i === last) return;
    last = i;
    const { frame, songMs } = frames[i];
    const style = ({ dots:'particles', wireframe:'mesh' })[appearance.effect] ?? 'textured';
    if (actor.style !== style) actor.setStyle(style);
    actor.setFrame(app, app.root, { ...frame, opacity: 1 }); actor.setEffectTime(songMs);
    // The renderer's mesh style supplies cyan shading, not line topology.
    const topology = style === 'mesh' ? pc.RENDERSTYLE_WIREFRAME : pc.RENDERSTYLE_SOLID;
    for (const part of actor.body.instances) {
      if (part.renderStyle !== topology) part.renderStyle = topology;
    }
    // Retain stance equipment without applying the point shader to triangles.
    actor.body.propInstances.forEach((part, index) => {
      if (style === 'particles') {
        part.visible = actor.layered.props[index].modes.includes(frame.mode);
        part.setParameter('uTextured', 1);
        part.setParameter('uParticles', 0);
      } else {
        part.deleteParameter('uTextured');
        part.deleteParameter('uParticles');
      }
    });
    const rgb = appearance.color.slice(1).match(/../g).map(v => parseInt(v,16)/255);
    for (const part of actor.body.instances) part.setParameter('uAvatarRgb', rgb);
    const box = actor.bodyInstance.aabb, center = box.center, half = box.halfExtents;
    cam.camera.orthoHeight = 1.12 * Math.max(half.y, (Math.abs(Math.cos(angle))*half.x + Math.abs(Math.sin(angle))*half.z)*canvas.height/canvas.width);
    cam.setPosition(center.x+10*Math.sin(angle), center.y, center.z-10*Math.cos(angle)); cam.lookAt(center);
    app.render(); redraw(canvas);
  }
  return { update, tick, rotate(delta) { angle += delta; last = -1; }, destroy() { generation++; frames = null; actor?.destroy(); app.destroy(); } };
}
