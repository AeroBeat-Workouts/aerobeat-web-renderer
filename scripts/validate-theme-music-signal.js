import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createThemeMusicSignal } from '../src/theme-music-signal.js';
import { createAuthoredBeatToTimelineMs } from '../../aerobeat-web-contracts/src/authored-timing.js';

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
const point = chartSeconds => ({ chartSeconds });
const simpleTiming = () => ({ anchorMs: 0, tempoSegments: [{ startBeat: 0, bpm: 120 }], stopSegments: [], timeSignatureSegments: [{ startBeat: 0, numerator: 4, denominator: 4 }] });
const timing = {
  anchorMs: 100,
  tempoSegments: [{ startBeat: 0, bpm: 120 }, { startBeat: 4, bpm: 60 }],
  stopSegments: [{ startBeat: 2, durationMs: 1000 }, { startBeat: 4, durationMs: 500 }],
  timeSignatureSegments: [{ startBeat: 0, numerator: 4, denominator: 4 }, { startBeat: 4, numerator: 6, denominator: 8 }]
};
const sourceMap = createAuthoredBeatToTimelineMs(timing);
const signal = createThemeMusicSignal({ timing });
assert.ok(Object.isFrozen(signal));
assert.deepEqual(Object.keys(signal), ['sample']);
const sample = positionMs => signal.sample({ positionMs });
let frame = sample(-150);
close(frame.beatPhase, .5);
assert.equal(frame.beatIndex, -1);
assert.equal(frame.barIndex, -1);
assert.equal(frame.downbeat, false);
for (const beat of [0, 1, 2, 3, 4, 4.5, 5, 6, 7, 10]) {
  const positionMs = sourceMap(beat);
  const value = sample(positionMs);
  close(value.beatPhase, 0);
  close(value.beatPulse, 1);
  assert.equal(value.sectionEnergy, null);
  assert.equal(value.sectionChanged, false);
}
for (const positionMs of [1100, 1500, 2099, 3100, 3400, 3599]) {
  frame = sample(positionMs);
  close(frame.beatPhase, 0);
  assert.equal(frame.beatPulse, 0, 'no sustained bop inside a stop');
  assert.equal(frame.barPulse, 0);
}
frame = sample(sourceMap(4));
assert.equal(frame.barIndex, 1);
assert.equal(frame.beatIndex, 4);
assert.equal(frame.downbeat, true);
close(sample(sourceMap(4.25)).beatPhase, .5);
frame = sample(sourceMap(4.5));
assert.equal(frame.downbeat, false);
assert.equal(frame.barPulse, 0);
assert.equal(frame.beatIndex, 5);
assert.equal(sample(sourceMap(7)).barIndex, 2);
assert.equal(sample(sourceMap(7)).downbeat, true);
const startStop = createThemeMusicSignal({ timing: { ...simpleTiming(), stopSegments: [{ startBeat: 0, durationMs: 200 }] } });
assert.equal(startStop.sample({ positionMs: 0 }).beatPulse, 0);
assert.equal(startStop.sample({ positionMs: 199 }).beatPulse, 0);
assert.equal(startStop.sample({ positionMs: 200 }).beatPulse, 1);
// A meter change starts a new bar even when it truncates the prior bar.
const partial = createThemeMusicSignal({ timing: { ...simpleTiming(), timeSignatureSegments: [{ startBeat: 0, numerator: 4, denominator: 4 }, { startBeat: 3, numerator: 3, denominator: 4 }] } });
assert.equal(partial.sample({ positionMs: 1500 }).barIndex, 1);
assert.equal(partial.sample({ positionMs: 1500 }).downbeat, true);

const analysis = {
  schema: 'bsgen.musical-analysis', schemaVersion: 1,
  energy: { bins: [
    { start: point(0), end: point(1), rmsRelative: .2, peakRelative: 1 },
    { start: point(1), end: point(3), rmsRelative: .8, peakRelative: 1 }
  ] },
  sections: [
    { id: 'section-0', start: point(0), end: point(2), strength: .99, confidence: .99 },
    { id: 'section-1', start: point(2), end: point(4), strength: .01, confidence: .01 }
  ],
  drops: [{ id: 'drop-0', chartSeconds: 2.1, strength: .6, confidence: .99 }]
};
const music = createThemeMusicSignal({ timing: simpleTiming(), analysis });
frame = music.sample({ positionMs: 0 });
assert.equal(frame.sectionId, 'section-0');
close(frame.sectionEnergy, .5); // time weighted RMS, NOT strength or peak
assert.equal(frame.sectionChanged, false);
assert.equal(frame.sectionChangePulse, 0);
frame = music.sample({ positionMs: 1999 });
assert.equal(frame.sectionId, 'section-0');
frame = music.sample({ positionMs: 2000 });
assert.equal(frame.sectionId, 'section-1');
assert.equal(frame.sectionChanged, true);
close(frame.sectionEnergy, .8);
assert.equal(frame.sectionChangePulse, 1);
frame = music.sample({ positionMs: 2000 });
assert.equal(frame.sectionChanged, false, 'edge only, even on repeated frames');
assert.equal(frame.sectionChangePulse, 1);
frame = music.sample({ positionMs: 2100 });
close(frame.dropPulse, .6);
frame = music.sample({ positionMs: 2400 });
close(frame.sectionChangePulse, 1 / 3);
close(frame.dropPulse, .375);
frame = music.sample({ positionMs: 3000 });
assert.equal(frame.dropPulse, 0);
assert.equal(frame.sectionChangePulse, 0);
frame = music.sample({ positionMs: 4000 });
assert.equal(frame.sectionId, null, 'section intervals are half-open');
assert.equal(frame.sectionEnergy, null);

// Pause freezes phase, not a visible pulse. Resume and seek never replay events.
music.sample({ positionMs: 0, discontinuity: true });
frame = music.sample({ positionMs: 175, playing: false });
close(frame.beatPhase, .35);
frame = music.sample({ positionMs: 2000, playing: false });
close(frame.beatPhase, .35);
assert.equal(frame.beatPulse, 0);
assert.equal(frame.barPulse, 0);
assert.equal(frame.sectionChangePulse, 0);
assert.equal(frame.dropPulse, 0);
assert.equal(frame.sectionChanged, false);
frame = music.sample({ positionMs: 2100 });
assert.equal(frame.sectionChanged, false);
assert.equal(frame.dropPulse, 0);
music.sample({ positionMs: 0 });
frame = music.sample({ positionMs: 2200, discontinuity: true });
assert.equal(frame.sectionChanged, false);
assert.equal(frame.sectionChangePulse, 0);
assert.equal(frame.dropPulse, 0);
frame = music.sample({ positionMs: 2000 }); // backwards
assert.equal(frame.sectionChanged, false);
assert.equal(frame.dropPulse, 0);
frame = music.sample({ positionMs: 2100, enabled: false });
assert.equal(frame.enabled, false);
for (const key of ['beatPulse', 'barPulse', 'sectionEnergy', 'sectionChangePulse', 'dropPulse']) assert.equal(frame[key], 0);
assert.equal(frame.sectionChanged, false);
frame = music.sample({ positionMs: 2200 });
assert.equal(frame.dropPulse, 0);
assert.equal(frame.sectionChanged, false);
assert.ok(Object.isFrozen(frame));
assert.throws(() => { frame.beatPulse = 9; }, TypeError);
assert.throws(() => { music.sample = () => ({}); }, TypeError);

const idle = createThemeMusicSignal({ analysis });
frame = idle.sample({ positionMs: 9000, nowMs: 375 });
assert.equal(frame.idle, true);
close(frame.beatPhase, .5);
assert.equal(frame.sectionEnergy, null);
assert.equal(frame.sectionId, null);
assert.equal(frame.dropPulse, 0);
assert.equal(idle.sample({ nowMs: 750 }).beatIndex, 1);
assert.equal(idle.sample({ nowMs: -1 }).beatIndex, -1);
assert.equal(createThemeMusicSignal({ idleBpm: 60 }).sample({ nowMs: 1000 }).beatIndex, 1);

const mutationTiming = simpleTiming();
const mutationAnalysis = structuredClone(analysis);
const immutable = createThemeMusicSignal({ timing: mutationTiming, analysis: mutationAnalysis });
mutationTiming.tempoSegments[0].bpm = 1;
mutationTiming.timeSignatureSegments[0].denominator = 32;
mutationAnalysis.energy.bins[0].rmsRelative = 1;
mutationAnalysis.sections[0].id = 'changed';
mutationAnalysis.drops[0].strength = 1;
frame = immutable.sample({ positionMs: 250 });
close(frame.beatPhase, .5);
close(frame.sectionEnergy, .5);
assert.equal(frame.sectionId, 'section-0');
frame = immutable.sample({ positionMs: 2100 });
close(frame.dropPulse, .6);

// Ordinary optional-data degradation, unsupported schemas, and current RMS fallback.
for (const malformed of [null, {}, { schema: 'bsgen.musical-analysis', schemaVersion: 2 }, { schema: 'bsgen.musical-analysis', schemaVersion: 1, energy: { bins: [null, {}] }, sections: [null, {}], drops: [null, {}] }]) {
  const value = createThemeMusicSignal({ timing: simpleTiming(), analysis: malformed }).sample({ positionMs: 10 });
  assert.equal(value.sectionEnergy, null);
  assert.equal(value.sectionChanged, false);
  assert.equal(value.dropPulse, 0);
}
const fallback = createThemeMusicSignal({ timing: simpleTiming(), analysis: { ...analysis, sections: [] } });
close(fallback.sample({ positionMs: 1000 }).sectionEnergy, .8);
assert.equal(fallback.sample({ positionMs: 3000 }).sectionEnergy, null);
assert.throws(() => createThemeMusicSignal({ idleBpm: 0 }), TypeError);
assert.throws(() => createThemeMusicSignal({ timing: {} }), TypeError);
assert.throws(() => music.sample({ positionMs: NaN }), TypeError);
assert.throws(() => music.sample({ enabled: 'yes' }), TypeError);

// Retained production analysis: every actual section's RMS uses its real overlap.
const retained = JSON.parse(await readFile(new URL('../../aerobeat-web-assembly-menu-integration/src/knee-analysis/6b55.json', import.meta.url), 'utf8')).analysis;
assert.equal(retained.schema, 'bsgen.musical-analysis');
assert.equal(retained.schemaVersion, 1);
assert.ok(retained.sections.length > 0 && retained.drops.length > 0 && retained.energy.bins.length > 0);
const real = createThemeMusicSignal({ timing: simpleTiming(), analysis: retained });
for (const section of retained.sections) {
  const start = section.start.chartSeconds, end = section.end.chartSeconds;
  let weight = 0, sum = 0;
  for (const bin of retained.energy.bins) {
    const overlap = Math.max(0, Math.min(end, bin.end.chartSeconds) - Math.max(start, bin.start.chartSeconds));
    weight += overlap;
    sum += overlap * bin.rmsRelative;
  }
  frame = real.sample({ positionMs: (start + end) * 500, discontinuity: true });
  assert.equal(frame.sectionId, section.id);
  close(frame.sectionEnergy, sum / weight);
  assert.equal(frame.sectionChanged, false);
}
for (const drop of retained.drops) {
  real.sample({ positionMs: drop.chartSeconds * 1000 - 1, discontinuity: true });
  frame = real.sample({ positionMs: drop.chartSeconds * 1000 });
  close(frame.dropPulse, drop.strength);
  assert.equal(real.sample({ positionMs: drop.chartSeconds * 1000 + 800 }).dropPulse, 0);
}
console.log(`Theme music signal passed: canonical tempo/stops/meter/preroll; pause/OFF/seek/idle; frozen mutation-safe snapshots; actual 6b55 analysis (${retained.energy.bins.length} bins, ${retained.sections.length} sections, ${retained.drops.length} drops). Source-only API evidence; no browser/host acceptance claimed.`);
