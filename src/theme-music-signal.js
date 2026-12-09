// @ts-check

/** @typedef {{startBeat:number,bpm:number}} Tempo */
/** @typedef {{startBeat:number,durationMs:number}} Stop */
/** @typedef {{startBeat:number,numerator:number,denominator:number}} Meter */
/** @typedef {{anchorMs:number,tempoSegments:readonly Tempo[],stopSegments:readonly Stop[],timeSignatureSegments:readonly Meter[]}} Timing */
/** @typedef {{start:number,end:number,rms:number}} EnergyBin */
/** @typedef {{start:number,end:number,id:string,energy:number|null}} Section */

/** @param {unknown} value @returns {Record<string, unknown>} */
function record(value) {
  return value !== null && typeof value === 'object' ? /** @type {Record<string, unknown>} */ (value) : {};
}
/** @param {unknown} value @returns {unknown[]} */
function rows(value) { return Array.isArray(value) ? value : []; }
/** @param {unknown} value @returns {value is number} */
function finite(value) { return typeof value === 'number' && Number.isFinite(value); }
/** @param {unknown} value */
function numeric(value) { return finite(value) ? value : NaN; }
/** @param {number} value */
function unit(value) { return Math.max(0, Math.min(1, value)); }
/** @param {unknown} point */
function chartMs(point) {
  const seconds = record(point).chartSeconds;
  return finite(seconds) && Number.isFinite(seconds * 1000) ? seconds * 1000 : NaN;
}
/** Last row starting at or before value; all sampled lists are compiled/sorted once.
 * @template {{start:number}} T
 * @param {readonly T[]} list @param {number} value
 */
function at(list, value) {
  let lo = 0, hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (list[mid].start <= value) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

/** Compile the inverse of canonical authored timing. Stops precede their beat:
 * the stop interval freezes at startBeat, and the beat arrives at its END.
 * @param {unknown} input
 */
function compileTiming(input) {
  const raw = record(input);
  const tempos = rows(raw.tempoSegments).map(value => {
    const r = record(value);
    return { startBeat: numeric(r.startBeat), bpm: numeric(r.bpm) };
  });
  const stops = rows(raw.stopSegments).map(value => {
    const r = record(value);
    return { startBeat: numeric(r.startBeat), durationMs: numeric(r.durationMs) };
  });
  const meters = rows(raw.timeSignatureSegments).map(value => {
    const r = record(value);
    return { startBeat: numeric(r.startBeat), numerator: numeric(r.numerator), denominator: numeric(r.denominator) };
  });
  /** @param {{startBeat:number}[]} list @param {boolean} required */
  const ordered = (list, required) => (!required || list.length > 0 && list[0].startBeat === 0) &&
    list.every((r, i) => finite(r.startBeat) && r.startBeat >= 0 && (i === 0 || r.startBeat > list[i - 1].startBeat));
  if (!Array.isArray(raw.tempoSegments) || !Array.isArray(raw.stopSegments) || !Array.isArray(raw.timeSignatureSegments) ||
      !finite(raw.anchorMs) || raw.anchorMs < 0 || !ordered(tempos, true) || !ordered(stops, false) || !ordered(meters, true) ||
      !tempos.every(r => finite(r.bpm) && r.bpm > 0) || !stops.every(r => finite(r.durationMs) && r.durationMs > 0) ||
      !meters.every(r => Number.isSafeInteger(r.numerator) && r.numerator > 0 && Number.isSafeInteger(r.denominator) && r.denominator > 0)) {
    throw new TypeError('Invalid theme music authored timing');
  }
  const beats = [...new Set([...tempos, ...stops].map(r => r.startBeat))].sort((a, b) => a - b);
  /** @type {{start:number,beat:number,msPerBeat:number,stopped:boolean}[]} */
  const spans = [];
  let time = raw.anchorMs, beat = 0, tempoIndex = 0, stopIndex = 0;
  for (const nextBeat of beats) {
    time += (nextBeat - beat) * 60000 / tempos[tempoIndex].bpm;
    beat = nextBeat;
    if (tempos[tempoIndex + 1]?.startBeat === beat) tempoIndex++;
    if (stops[stopIndex]?.startBeat === beat) {
      spans.push({ start: time, beat, msPerBeat: 60000 / tempos[tempoIndex].bpm, stopped: true });
      time += stops[stopIndex++].durationMs;
    }
    spans.push({ start: time, beat, msPerBeat: 60000 / tempos[tempoIndex].bpm, stopped: false });
  }
  let bar = 0, metricalBeat = 0;
  const signatures = meters.map((r, i) => {
    if (i > 0) {
      const previous = meters[i - 1];
      const units = (r.startBeat - previous.startBeat) * previous.denominator / 4;
      bar += Math.ceil(units / previous.numerator);
      metricalBeat += units;
    }
    return { start: r.startBeat, numerator: r.numerator, unitBeats: 4 / r.denominator, bar, metricalBeat };
  });
  return { spans, signatures, anchorMs: raw.anchorMs, initialMsPerBeat: 60000 / tempos[0].bpm };
}

/** Missing/unsupported analysis yields no energy/events. Ordinary malformed rows
 * are ignored; intervals are sorted and later overlaps discarded. Values are
 * clamped to [0,1]. No semantic section names are inferred from strength/reasons.
 * @param {unknown} input
 */
function compileAnalysis(input) {
  const raw = record(input);
  /** @type {EnergyBin[]} */
  const bins = [];
  /** @type {Section[]} */
  const sections = [];
  /** @type {{start:number,strength:number}[]} */
  const drops = [];
  if (raw.schema !== 'bsgen.musical-analysis' || raw.schemaVersion !== 1) return { bins, sections, drops };
  for (const value of rows(record(raw.energy).bins)) {
    const r = record(value), start = chartMs(r.start), end = chartMs(r.end);
    if (finite(start) && finite(end) && end > start && finite(r.rmsRelative)) bins.push({ start, end, rms: unit(r.rmsRelative) });
  }
  bins.sort((a, b) => a.start - b.start);
  let previousEnd = -Infinity;
  const cleanBins = bins.filter(r => {
    if (r.start < previousEnd) return false;
    previousEnd = r.end;
    return true;
  });
  for (const value of rows(raw.sections)) {
    const r = record(value), start = chartMs(r.start), end = chartMs(r.end);
    if (!finite(start) || !finite(end) || end <= start || typeof r.id !== 'string' || !r.id) continue;
    let weight = 0, sum = 0;
    for (const bin of cleanBins) {
      const overlap = Math.max(0, Math.min(end, bin.end) - Math.max(start, bin.start));
      weight += overlap;
      sum += overlap * bin.rms;
    }
    sections.push({ start, end, id: r.id, energy: weight > 0 ? unit(sum / weight) : null });
  }
  sections.sort((a, b) => a.start - b.start);
  previousEnd = -Infinity;
  const cleanSections = sections.filter(r => {
    if (r.start < previousEnd) return false;
    previousEnd = r.end;
    return true;
  });
  for (const value of rows(raw.drops)) {
    const r = record(value), start = finite(r.chartSeconds) ? r.chartSeconds * 1000 : NaN;
    if (finite(start) && finite(r.strength)) drops.push({ start, strength: unit(r.strength) });
  }
  drops.sort((a, b) => a.start - b.start);
  return { bins: cleanBins, sections: cleanSections, drops };
}

/**
 * Compile a caller-owned source timeline once; no audio, FFT, timers or RAF.
 * Timing may be null (menu idle); malformed supplied timing throws TypeError.
 * Analysis accepts the raw `.analysis` bsgen v1 record, not its import wrapper.
 * All retained values are copied; both API and flat sample snapshots are frozen.
 *
 * Beat phase/index use the active meter's denominator (6/8 has six eighth-note
 * beats per bar). Each meter change begins a new bar, including a partial prior
 * bar. Preroll extends the first tempo/meter backwards using floor, not remainder.
 * Beat/bar pulses decay linearly over 45% of a metrical beat; stopped/pause/OFF
 * pulses are zero. Section/drop envelopes decay over 600/800ms of source time.
 *
 * `sectionChanged` fires only on a forward crossing of a section start, never on
 * first sample, pause/resume, disabled/re-enabled, backward time, or discontinuity.
 * Pass `discontinuity:true` on forward seeks/restarts/song-clock reattachment;
 * absolute times alone cannot distinguish a forward seek from a delayed frame.
 * Paused calls freeze the first paused phase. OFF keeps phase but flattens energy
 * and every pulse to zero. Missing energy is null, never synthesized from strength.
 *
 * @param {{timing?:Timing|null,analysis?:unknown,idleBpm?:number}} [options]
 */
export function createThemeMusicSignal({ timing = null, analysis = null, idleBpm = 80 } = {}) {
  if (!finite(idleBpm) || idleBpm <= 0) throw new TypeError('Invalid theme music idle BPM');
  const clock = timing === null ? null : compileTiming(timing);
  const data = compileAnalysis(analysis);
  /** @type {number|null} */
  let previous = null, pausedTime = null, sectionEvent = null, dropEvent = null;
  let wasActive = false, dropStrength = 0;
  return Object.freeze({
    /** @param {{positionMs?:number,nowMs?:number,playing?:boolean,enabled?:boolean,discontinuity?:boolean}} [input] */
    sample({ positionMs = 0, nowMs = 0, playing = true, enabled = true, discontinuity = false } = {}) {
      if (!finite(positionMs) || !finite(nowMs)) throw new TypeError('Theme music sample times must be finite');
      if (typeof playing !== 'boolean' || typeof enabled !== 'boolean' || typeof discontinuity !== 'boolean') throw new TypeError('Invalid theme music sample flags');
      const source = clock === null ? nowMs : positionMs;
      if (playing) pausedTime = null;
      else if (pausedTime === null || discontinuity) pausedTime = source;
      const time = pausedTime ?? source;
      let beat, msPerBeat, stopped = false;
      if (clock === null) { msPerBeat = 60000 / idleBpm; beat = time / msPerBeat; }
      else {
        const span = clock.spans[at(clock.spans, time)];
        if (!span) { msPerBeat = clock.initialMsPerBeat; beat = (time - clock.anchorMs) / msPerBeat; }
        else { msPerBeat = span.msPerBeat; stopped = span.stopped; beat = span.beat + (stopped ? 0 : (time - span.start) / msPerBeat); }
      }
      const meter = clock?.signatures[Math.max(0, at(clock.signatures, beat))] ?? { start: 0, numerator: 4, unitBeats: 1, bar: 0, metricalBeat: 0 };
      const units = (beat - meter.start) / meter.unitBeats;
      const withinBar = units - Math.floor(units / meter.numerator) * meter.numerator;
      const beatPhase = unit(units - Math.floor(units));
      const downbeat = withinBar < 1;
      const active = enabled && playing;
      const continuous = active && wasActive && previous !== null && time >= previous && !discontinuity;
      let sectionChanged = false;
      const section = clock === null ? undefined : data.sections[at(data.sections, time)];
      const currentSection = section && time < section.end ? section : undefined;
      const bin = clock === null ? undefined : data.bins[at(data.bins, time)];
      const rms = bin && time < bin.end ? bin.rms : null;
      if (!continuous) { sectionEvent = null; dropEvent = null; }
      if (continuous && clock !== null) {
        if (section && section.start > /** @type {number} */ (previous)) {
          sectionEvent = section.start;
          sectionChanged = true;
        }
        const drop = data.drops[at(data.drops, time)];
        if (drop && drop.start > /** @type {number} */ (previous)) { dropEvent = drop.start; dropStrength = drop.strength; }
      }
      previous = time;
      wasActive = active;
      const beatPulse = active && !stopped ? unit(1 - beatPhase / .45) : 0;
      return Object.freeze({
        enabled, playing, idle: clock === null,
        beatPhase, beatPulse, beatIndex: Math.floor(meter.metricalBeat + units),
        barIndex: meter.bar + Math.floor(units / meter.numerator), downbeat,
        barPulse: downbeat ? beatPulse : 0,
        sectionId: currentSection?.id ?? null,
        sectionEnergy: enabled ? currentSection?.energy ?? rms : 0,
        sectionChangePulse: active && sectionEvent !== null ? unit(1 - (time - sectionEvent) / 600) : 0,
        dropPulse: active && dropEvent !== null ? dropStrength * unit(1 - (time - dropEvent) / 800) : 0,
        sectionChanged
      });
    }
  });
}
