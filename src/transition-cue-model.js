// @ts-check

/** @typedef {'flow'|'boxing'|'left'|'right'|'stance'} TransitionCueKind */
/** @typedef {'aqua'|'winter'|'newyear'} TransitionCueTheme */
/** @typedef {Readonly<{id:string,kind:TransitionCueKind,startMs:number,endMs:number,targetStance?:'left_front'|'right_front'}>} TransitionCue */
/** @typedef {Readonly<{flow:number,boxing:number,arrow:number,stance:number}>} TransitionCueDurations */
/** @typedef {Readonly<{cues:readonly TransitionCue[],theme:TransitionCueTheme,durations:TransitionCueDurations}>} TransitionCueTimeline */

const defaults = Object.freeze({ flow: 2400, boxing: 2400, arrow: 600, stance: 1000 });

/** Prepare caller-owned absolute windows; copy and freeze all retained data.
 * @param {unknown} cues
 * @param {unknown} [options]
 * @returns {TransitionCueTimeline}
 */
export function createTransitionCueTimeline(cues, options = {}) {
  if (!Array.isArray(cues)) throw new TypeError('Transition cues must be an array');
  const config = record(options, 'options');
  const theme = validateTheme(config.theme === undefined ? 'aqua' : config.theme);
  const overrides = config.durations === undefined ? {} : record(config.durations, 'durations');
  const durations = Object.freeze({
    flow: duration(overrides.flow === undefined ? defaults.flow : overrides.flow),
    boxing: duration(overrides.boxing === undefined ? defaults.boxing : overrides.boxing),
    arrow: duration(overrides.arrow === undefined ? defaults.arrow : overrides.arrow),
    stance: duration(overrides.stance === undefined ? defaults.stance : overrides.stance)
  });
  const ids = new Set();
  let previousEnd = 0;
  const prepared = cues.map((value) => {
    const cue = record(value, 'cue');
    if (typeof cue.id !== 'string' || cue.id.trim().length === 0 || ids.has(cue.id)) throw new TypeError('Transition cue id must be unique and nonempty');
    const kind = validateKind(cue.kind);
    const startMs = timestamp(cue.startMs);
    const endMs = timestamp(cue.endMs);
    if (startMs >= endMs || startMs < previousEnd) throw new TypeError('Transition cue windows must be ordered, nonoverlapping and nonempty');
    previousEnd = endMs;
    ids.add(cue.id);
    /** @type {TransitionCue} */
    let result;
    if (kind === 'stance') {
      if (cue.targetStance !== 'left_front' && cue.targetStance !== 'right_front') throw new TypeError('Stance cue requires left_front or right_front targetStance');
      result = { id: cue.id, kind, startMs, endMs, targetStance: cue.targetStance };
    } else {
      if (cue.targetStance !== undefined) throw new TypeError('Only stance cues accept targetStance');
      result = { id: cue.id, kind, startMs, endMs };
    }
    return Object.freeze(result);
  });
  return Object.freeze({ cues: Object.freeze(prepared), theme, durations });
}

/** Sample without advancing a clock: pause, seek and restart are just repeated queries.
 * @param {TransitionCueTimeline} timeline
 * @param {number} nowMs
 * @returns {{cue:TransitionCue,phase:number,elapsedMs:number}|null}
 */
export function sampleTransitionCue(timeline, nowMs) {
  if (!Number.isFinite(nowMs)) throw new TypeError('Transition sample time must be finite');
  for (const cue of timeline.cues) {
    if (nowMs < cue.startMs) return null;
    if (nowMs >= cue.endMs) continue;
    const elapsedMs = nowMs - cue.startMs;
    const key = cue.kind === 'left' || cue.kind === 'right' ? 'arrow' : cue.kind;
    const progress = clamp(elapsedMs / timeline.durations[key]);
    // V6's one-way stance clock uses cosine easing; the native foot pose takes
    // the eased progress. Other poses already contain their approved easing.
    const poseProgress = cue.kind === 'stance' ? (1 - Math.cos(progress * Math.PI)) / 2 : progress;
    const phase = cue.kind === 'stance' && cue.targetStance === 'left_front' ? 1 - poseProgress : poseProgress;
    return { cue, phase, elapsedMs };
  }
  return null;
}

/** Exact V6 native pose math. Angles are radians in y-up sign space.
 * @param {TransitionCueKind} kind
 * @param {number} phase
 * @param {TransitionCueTheme} [theme]
 * @param {number} [boxingDurationMs]
 */
export function transitionSignPose(kind, phase, theme = 'aqua', boxingDurationMs = 2400) {
  validateKind(kind);
  validateTheme(theme);
  if (!Number.isFinite(phase)) throw new TypeError('Transition phase must be finite');
  duration(boxingDurationMs);
  const p = clamp(phase);
  if (kind === 'flow') return flowPose(p);
  if (kind === 'boxing') return boxingPose(p, theme, boxingDurationMs);
  if (kind === 'stance') return { phase: p, left: footPose(-1, p), right: footPose(1, p) };
  const travel = (1 - Math.cos(p * 2 * Math.PI)) / 2, direction = kind === 'left' ? -1 : 1;
  return { phase: p, direction, travel, x: direction * travel * .65 };
}

/** @param {TransitionCueTheme} theme */
export function transitionIconScale(theme) {
  validateTheme(theme);
  return theme === 'aqua' ? 1 : theme === 'winter' ? .86 : .68;
}

/** @param {number} p */
function clamp(p) { return Math.max(0, Math.min(1, p)); }
/** @param {number} p */
function smooth(p) { p = clamp(p); return p * p * (3 - 2 * p); }
/** @param {number} p */
export function flowPose(p) {
  const swing = p < .08 ? 0 : p < .70 ? smooth((p - .08) / .62) : 1;
  return { phase: p, swing, crossed: swing > .75, hands: [-1, 1].map(sign => ({ side: sign < 0 ? 'left' : 'right', sign, x: sign * .88, y: -.86, angle: -sign * .45 + sign * 1.07 * swing, scale: .72, pivotY: -2.1 })) };
}
/** @param {number} p @param {number} start */
function jabPulse(p, start) {
  const elapsed = p - start;
  return elapsed <= 0 || elapsed >= .24 ? 0 : elapsed < .04 ? smooth(elapsed / .04) : 1 - smooth((elapsed - .04) / .20);
}
/** @param {number} p @param {TransitionCueTheme} [t] @param {number} [boxingDurationMs] */
export function boxingPose(p, t = 'aqua', boxingDurationMs = 2400) {
  const left = jabPulse(p, .08), right = jabPulse(p, .55), themeScale = transitionIconScale(t);
  return { phase: p, activeHand: left > 0 ? 'left' : right > 0 ? 'right' : null, depthConvention: 'positive-away', attackFraction: .04, attackMs: boxingDurationMs * .04, returnMs: boxingDurationMs * .20, peakPhases: { left: .12, right: .59 }, hands: [-1, 1].map(sign => {
    const jab = sign < 0 ? left : right, depth = 1.2 * jab, sourceX = sign * .95, sourceY = .55 + 1.30 * jab, perspective = 4 / (4 + depth), x = sourceX * perspective, y = sourceY * perspective;
    return { side: sign < 0 ? 'left' : 'right', sign, x, y, z: depth, depth, scale: .66 * perspective, jab, perspective, sourceCenter: { x: sourceX, y: sourceY, z: depth }, worldCenter: { x: sourceX * themeScale, y: 4.15 + sourceY * themeScale, z: -20.2 - depth }, projectedCenter: { x: x * themeScale, y: y * themeScale }, projectedWorldCenter: { x: x * themeScale, y: 4.15 + y * themeScale, z: -20.2 }, textureCenter: { x: 512 + 128 * x * themeScale, y: 512 - 128 * y * themeScale } };
  }) };
}
/** @param {number} sign @param {number} p */
export function footPose(sign, p) {
  const rear = Math.max(0, sign < 0 ? 2 * p - 1 : 1 - 2 * p);
  return { x: sign * .91, y: sign * .72 * (2 * p - 1), angle: -sign * .32 * rear };
}
/** @param {unknown} value @param {string} label @returns {Record<string,unknown>} */
function record(value, label) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`Transition ${label} must be a record`);
  return /** @type {Record<string,unknown>} */ (value);
}
/** @param {unknown} value @returns {TransitionCueKind} */
function validateKind(value) {
  if (value !== 'flow' && value !== 'boxing' && value !== 'left' && value !== 'right' && value !== 'stance') throw new TypeError('Invalid transition cue kind');
  return value;
}
/** @param {unknown} value @returns {TransitionCueTheme} */
function validateTheme(value) {
  if (value !== 'aqua' && value !== 'winter' && value !== 'newyear') throw new TypeError('Invalid transition cue theme');
  return value;
}
/** @param {unknown} value @returns {number} */
function duration(value) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) throw new TypeError('Transition durations must be positive integer milliseconds');
  return value;
}
/** @param {unknown} value @returns {number} */
function timestamp(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new TypeError('Transition timestamps must be finite and nonnegative');
  return value;
}
