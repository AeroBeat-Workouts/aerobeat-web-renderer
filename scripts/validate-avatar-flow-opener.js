// CPU-only: check the fitted blade and guard, not just authored joint angles.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Mat4, Quat, Vec3 } from 'playcanvas';
import { shapeFlowOpener } from '../src/avatar/flow-opener.js';
import { importGhostLayeredBody } from '../src/avatar/ghost-layered-body.js';
import { standardSkinPalette } from '../src/avatar/ghost-standard-skin.js';

const asset = name => readFile(new URL(`../assets/avatar/${name}`, import.meta.url));
for (const style of ['male', 'female']) {
  const art = name => asset(`ghost-${style}-${name}.glb`);
  const { base, props: [blade] } = importGhostLayeredBody(await art('boxing-meshy-001'), [], [await art('right-saber')]);
  const clip = JSON.parse(await asset(`motion-${style}-flow.json`));
  const original = clip.slice();
  shapeFlowOpener(clip);
  assert.ok(clip.every((pose, i) => (i >= 180 && i < 300) || pose === original[i]));

  const matrix = (data, i) => new Mat4().set(data.subarray(i*16, i*16+16));
  const pivot = matrix(base.bindMatrices, blade.slot).getTranslation();
  const tip = pivot.clone();
  for (let i = 0; i < blade.positions.length; i += 3) {
    const v = new Vec3(...blade.positions.subarray(i,i+3));
    if (v.distance(pivot) > tip.distance(pivot)) tip.copy(v);
  }
  const strike = new Vec3().lerp(pivot, tip, .68);
  const left = base.standardRig.jointNodes[base.standardRig.names.indexOf('LeftHand')];
  function sample(pose) {
    const { palette, world } = standardSkinPalette(base.standardRig, base.inverseBindMatrices, pose);
    const root = new Vec3(...pose.rootTranslation);
    const hand = matrix(world, left);
    return {
      blade: matrix(palette, blade.slot).transformPoint(strike).add(root),
      guard: hand.getTranslation().add(root),
      rotation: new Quat().setFromMat4(hand).normalize()
    };
  }
  const poses = clip.slice(180,300).map(sample);
  for (const p of poses) {
    assert.ok(p.guard.distance(poses[0].guard) < .25, `${style} guard drift`);
    assert.ok(Math.abs(p.rotation.dot(poses[0].rotation)) > .9999, `${style} guard roll`);
  }
  for (const [i, direction] of [[208,1], [232,-1]]) {
    const at = n => poses[n-180].blade;
    assert.ok(at(i).distance(sample(original[i]).blade) < .0001, `${style} shifted contact ${i}`);
    for (const j of [i-2,i]) assert.ok(direction*(at(j+2).y-at(j).y) > .2, `${style} incomplete cut ${i}`);
    const speed = at(i+1).distance(at(i-1))*15;
    const baseline = sample(original[i+1]).blade.distance(sample(original[i-1]).blade)*15;
    assert.ok(speed > 1.5*baseline, `${style} slow cut ${i}`);
    console.log(style, i, 'blade units/s', baseline.toFixed(2), '->', speed.toFixed(2));
  }
}
