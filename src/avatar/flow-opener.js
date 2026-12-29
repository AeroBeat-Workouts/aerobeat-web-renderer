// @ts-check
import { Quat, Vec3 } from 'playcanvas';

// F01: the first solo high up-cut and low down-cut. Retime the fitted
// poses once on load, not the playback clock. Both impacts still land on
// even samples for the editor's 15 Hz playback. [output, authored] at 30 Hz.
const timing = [
  [180,180], [194,184], [205,203], [208,208], [211,213],
  [229,227], [232,232], [235,237], [259,259]
];

// Both fitted clips use the same glTF node order. Hold the ready arm in
// world space while the torso turns, letting it travel with the shoulder.
function chest(rotations) {
  const q = new Quat();
  for (const i of [30,29,20,19,18]) q.mul(new Quat(...rotations[i]));
  return q.normalize();
}

export function shapeFlowOpener(clip) {
  const ready = clip[180].rotations;
  const shoulder = chest(ready).mul(new Quat(...ready[9]));
  // Fold the elbow as the knees dip, rather than dragging the guard down
  // with the chest. Counter-rotate the wrist to keep the saber upright.
  const elbow = shoulder.clone().mul(new Quat(...ready[8])).mul(new Quat(...ready[7]));
  const wrist = elbow.clone().mul(new Quat(...ready[5])).mul(new Quat(...ready[4]));
  const source = clip.slice();
  for (let k = 1; k < timing.length; ++k) {
    const [start, a] = timing[k-1], [end, b] = timing[k];
    for (let frame = start; frame < end; ++frame) {
      const t = a + (b-a)*(frame-start)/(end-start);
      const lo = source[Math.floor(t)], hi = source[Math.ceil(t)], u = t % 1;
      const rootTranslation = lo.rootTranslation.map((x,j) => x + (hi.rootTranslation[j]-x)*u);
      const rotations = { ...lo.rotations };
      for (let i = 0; i <= 30; ++i) {
        if (i >= 2 && i <= 9) rotations[i] = ready[i];
        else if (u) rotations[i] = new Quat().slerp(new Quat(...lo.rotations[i]), new Quat(...hi.rotations[i]), u).toArray();
      }
      // Express a world-space pitch in the joint's parent frame.
      function pitch(parent, joint, degrees) {
        const delta = new Quat().setFromAxisAngle(Vec3.RIGHT, degrees);
        rotations[joint] = parent.clone().invert().mul(delta).mul(parent)
          .mul(new Quat(...rotations[joint])).normalize().toArray();
      }
      const torso = chest(rotations);
      // Draw the cutting arm back against the stroke, then release it
      // into the authored contact. Rotate the entire arm, not the grip.
      const before = (frame < 208 ? 208 : 232) - frame;
      if (before > 0 && before < 14) {
        const windup = (frame < 208 ? -19 : 15)*Math.sin(Math.PI*before/14)**2;
        const parent = torso.clone().mul(new Quat(...rotations[17]));
        pitch(parent, 16, windup);
      }
      rotations[9] = torso.invert().mul(shoulder).toArray();
      const load = Math.min(1, (t-180)/18, (259-t)/18);
      const dip = (source[180].rootTranslation[1]-rootTranslation[1])*load;
      const upper = -95*Math.abs(dip), lower = 110*dip;
      pitch(shoulder, 8, upper);
      pitch(elbow, 5, lower-upper);
      pitch(wrist, 3, -lower);
      clip[frame] = { rootTranslation, rotations };
    }
  }
}
