import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createTransitionCueTimeline, sampleTransitionCue, transitionSignPose, transitionIconScale, flowPose, boxingPose, footPose } from '../src/transition-cue-model.js';

const cue = (kind = 'flow', extra = {}) => ({ id: kind, kind, startMs: 100, endMs: 5000, ...extra });
const timeline = createTransitionCueTimeline([cue()]);
assert.deepEqual(timeline.durations, { flow: 2400, boxing: 2400, arrow: 600, stance: 1000 });
assert.equal(timeline.theme, 'aqua');
for (const value of [timeline, timeline.cues, timeline.cues[0], timeline.durations]) assert(Object.isFrozen(value));
const input = [cue()];
const options = { durations: { flow: 80 }, theme: 'winter' };
const copied = createTransitionCueTimeline(input, options);
input[0].startMs = 900;
options.durations.flow = 900;
assert.equal(copied.cues[0].startMs, 100);
assert.equal(copied.durations.flow, 80);
assert.equal(copied.theme, 'winter');
for (const now of [-1, 0, 99.999, 5000, 10000]) assert.equal(sampleTransitionCue(timeline, now), null);
assert.equal(sampleTransitionCue(timeline, 100).phase, 0);
assert.equal(sampleTransitionCue(timeline, 1300).phase, .5);
assert.equal(sampleTransitionCue(timeline, 2500).phase, 1);
assert.equal(sampleTransitionCue(timeline, 4999).phase, 1);
assert.equal(sampleTransitionCue(timeline, 1300).elapsedMs, 1200);
assert.deepEqual(sampleTransitionCue(timeline, 1300), sampleTransitionCue(timeline, 1300), 'pause uses same absolute time');
assert.equal(sampleTransitionCue(timeline, 4000).phase, 1);
assert.equal(sampleTransitionCue(timeline, 700).phase, .25, 'seek backwards');
assert.equal(sampleTransitionCue(timeline, 100).phase, 0, 'restart');
assert.equal(sampleTransitionCue(createTransitionCueTimeline([]), 100), null);
const adjacent = createTransitionCueTimeline([cue('flow', { endMs: 200 }), cue('boxing', { startMs: 200, endMs: 300 })]);
assert.equal(sampleTransitionCue(adjacent, 200).cue.kind, 'boxing');
const gap = createTransitionCueTimeline([cue('flow', { endMs: 200 }), cue('boxing', { startMs: 300, endMs: 400 })]);
assert.equal(sampleTransitionCue(gap, 250), null);
for (const [kind, key] of [['flow', 'flow'], ['boxing', 'boxing'], ['left', 'arrow'], ['right', 'arrow']]) {
  const custom = createTransitionCueTimeline([cue(kind)], { durations: { [key]: 200 } });
  assert.equal(sampleTransitionCue(custom, 200).phase, .5);
  assert.equal(sampleTransitionCue(custom, 301).phase, 1);
}
for (const targetStance of ['left_front', 'right_front']) {
  const stance = createTransitionCueTimeline([cue('stance', { targetStance })]);
  const left = targetStance === 'left_front';
  assert.equal(sampleTransitionCue(stance, 100).phase, left ? 1 : 0);
  const quarterPose=(1-Math.cos(Math.PI*.25))/2;
  assert.equal(sampleTransitionCue(stance, 350).phase, left ? 1-quarterPose : quarterPose,'approved one-way cosine clock');
  for(let elapsed=0;elapsed<=1000;elapsed+=10){const sourceClock=(1-Math.cos((elapsed/2000)*2*Math.PI))/2;assert.equal(sampleTransitionCue(stance,100+elapsed).phase,left?1-sourceClock:sourceClock,'V6 stance live clock parity');}
  assert.equal(sampleTransitionCue(stance, 1100).phase, left ? 0 : 1);
  assert.equal(sampleTransitionCue(stance, 4900).phase, left ? 0 : 1);
}
for (const bad of [null, {}, 'flow']) assert.throws(() => createTransitionCueTimeline(bad), TypeError);
for (const extra of [
  { id: '' }, { kind: 'neutral' }, { startMs: -1 }, { startMs: NaN }, { endMs: Infinity },
  { startMs: '100' }, { startMs: 5000 }, { startMs: 6000 }, { targetStance: 'left_front' }
]) assert.throws(() => createTransitionCueTimeline([cue('flow', extra)]), TypeError);
for (const targetStance of [undefined, null, 'neutral', 'left']) assert.throws(() => createTransitionCueTimeline([cue('stance', { targetStance })]), TypeError);
for (const cues of [
  [cue(), cue('boxing', { startMs: 50 })],
  [cue(), cue('boxing', { startMs: 4999 })],
  [cue('flow', { endMs: 200 }), cue('flow', { startMs: 300 })]
]) assert.throws(() => createTransitionCueTimeline(cues), TypeError);
for (const theme of [null, '', 'summer']) assert.throws(() => createTransitionCueTimeline([], { theme }), TypeError);
for (const key of ['flow', 'boxing', 'arrow', 'stance']) for (const value of [0, -1, 1.5, NaN, Infinity, null, '600']) {
  assert.throws(() => createTransitionCueTimeline([], { durations: { [key]: value } }), TypeError);
}
for (const value of [NaN, Infinity, -Infinity]) assert.throws(() => sampleTransitionCue(timeline, value), TypeError);
assert.equal(transitionIconScale('aqua'), 1);
assert.equal(transitionIconScale('winter'), .86);
assert.equal(transitionIconScale('newyear'), .68);
assert.deepEqual(transitionSignPose('flow', -1), transitionSignPose('flow', 0));
assert.deepEqual(transitionSignPose('flow', 2), transitionSignPose('flow', 1));

// Execute only the approved native pure-pose section, never browser setup/Path2D.
// Optional override permits running this focused test from another owner checkout.
const referencePath = process.env.TRANSITION_CUE_V6_REFERENCE || new URL('../../.mixed-direction-plan/.plans/mockups/transition-cue-v6.html', import.meta.url);
const html = readFileSync(referencePath, 'utf8');
const section = html.slice(html.indexOf('function smooth(p)'), html.indexOf('window.signPose=signPose;'));
assert(section.includes('function signPose('), 'approved native pose section exists');
const iconScale = html.match(/function iconScale\(t=theme\)\{[^\n]+\}/)?.[0];
assert(iconScale, 'approved icon scale exists');
const context = vm.createContext({});
vm.runInContext(`const theme='aqua',durations={boxing:2400};function clamp(p){return Math.max(0,Math.min(1,p));}${section}\n${iconScale}`, context);
let comparisons = 0;
for (const theme of ['aqua', 'winter', 'newyear']) {
  for (const kind of ['flow', 'boxing', 'left', 'right', 'stance']) {
    for (let i = 0; i <= 100; i++) {
      const phase = i / 100;
      const approved = vm.runInContext(`signPose('${kind}',${phase},'${theme}')`, context);
      assert.deepEqual(transitionSignPose(kind, phase, theme), structuredClone(approved), `${theme}/${kind}/${phase}`);
      if (kind === 'flow') assert.deepEqual(flowPose(phase), structuredClone(approved));
      if (kind === 'boxing') assert.deepEqual(boxingPose(phase, theme), structuredClone(approved));
      if (kind === 'stance') {
        assert.deepEqual(footPose(-1, phase), structuredClone(approved.left));
        assert.deepEqual(footPose(1, phase), structuredClone(approved.right));
      }
      comparisons++;
    }
  }
}
vm.runInContext('durations.boxing=5000', context);
for (const theme of ['aqua', 'winter', 'newyear']) {
  const approved = vm.runInContext(`signPose('boxing',.12,'${theme}')`, context);
  assert.deepEqual(transitionSignPose('boxing', .12, theme, 5000), structuredClone(approved));
}
console.log(`Transition cue model PASS: timestamps, half-open windows, pause/seek/restart, stance targets, order, defaults, frozen copies; ${comparisons} exact V6 pose comparisons plus custom Boxing duration.`);
