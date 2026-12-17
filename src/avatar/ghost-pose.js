// @ts-check
// Cosmetic inference only: no tracked anatomy, frame history, score or collision state.
export const ghostArmLengths = Object.freeze({ upper: .58, lower: .55 });
const epsilon = 1e-6;

/** @param {number[]} point */
function isPoint(point) {
  return Array.isArray(point) && point.length === 3 &&
    [point[0], point[1], point[2]].every(Number.isFinite);
}

/**
 * Deterministic two-bone arm in +Y-up world coordinates; back is +Z.
 * The pole prefers outward X, down Y and back Z. At pole alignment a
 * least-aligned world axis supplies a deterministic perpendicular instead.
 * Targets clamp to [abs(upper-lower)+1e-6, upper+lower-1e-6] WU.
 * Absolute coordinates use ordinary doubles: sub-unit joint offsets cannot be
 * preserved on astronomically large shoulders (although results stay finite).
 * @param {number[]} shoulder Three finite world coordinates.
 * @param {number[]} target Three finite world coordinates.
 * @param {'left'|'right'|-1|1} side Left/-1 or right/+1.
 * @param {{upper:number,lower:number}} lengths Fixed inferred segment lengths.
 * @param {number[]} [pole] Optional finite nonzero bend direction, not a joint position.
 * Omission preserves the original runtime pole and operation order exactly.
 * @returns {{elbow:number[],hand:number[]}}
 */
export function solveGhostArm(shoulder, target, side, lengths = ghostArmLengths, pole = undefined) {
  if (!isPoint(shoulder) || !isPoint(target) ||
      !["left", "right", -1, 1].includes(side) ||
      ![lengths.upper,lengths.lower].every(v=>Number.isFinite(v)&&v>0)) {
    throw new TypeError("ghost_arm_invalid");
  }
  const sign = side === "left" || side === -1 ? -1 : 1;
  if (pole === undefined) return solveTwoBone(shoulder, target, lengths, [sign, -.65, .35]);
  if (!isPoint(pole)) throw new TypeError("ghost_arm_invalid");
  const poleScale = Math.max(...pole.map(Math.abs));
  if (poleScale === 0) throw new TypeError("ghost_arm_invalid");
  return solveTwoBone(shoulder, target, lengths, pole.map(value => value / poleScale));
}

/**
 * Cosmetic fixed-length leg; world forward is -Z. No floor or foot history.
 * Reach clamps exactly like the arm; impossible targets never stretch the leg.
 * @param {number[]} hip Three finite world coordinates.
 * @param {number[]} ankleTarget Three finite world coordinates.
 * @param {'left'|'right'|-1|1} side Left/-1 or right/+1.
 * @param {{upper:number,lower:number}} lengths Fixed thigh/shin lengths.
 * @param {number[]} [pole] Optional finite nonzero bend direction; omitted runtime pole is unchanged.
 * @returns {{knee:number[],ankle:number[]}}
 */
export function solveGhostLeg(hip, ankleTarget, side, lengths = {upper:.64, lower:.72}, pole = undefined) {
  if (!isPoint(hip) || !isPoint(ankleTarget) ||
      !["left", "right", -1, 1].includes(side) ||
      !lengths || ![lengths.upper, lengths.lower].every(v => Number.isFinite(v) && v > 0)) {
    throw new TypeError("ghost_leg_invalid");
  }
  const sign = side === "left" || side === -1 ? -1 : 1;
  let bendPole = [sign * .55, -.1, -1];
  if (pole !== undefined) {
    if (!isPoint(pole)) throw new TypeError("ghost_leg_invalid");
    const poleScale = Math.max(...pole.map(Math.abs));
    if (poleScale === 0) throw new TypeError("ghost_leg_invalid");
    bendPole = pole.map(value => value / poleScale);
  }
  const result = solveTwoBone(hip, ankleTarget, lengths, bendPole);
  if (!isPoint(result.elbow) || !isPoint(result.hand)) throw new TypeError("ghost_leg_invalid");
  return {knee:result.elbow, ankle:result.hand};
}

/** Shared numeric solve; preserve arm operation order and original pole exactly.
 * @param {number[]} shoulder
 * @param {number[]} target
 * @param {{upper:number,lower:number}} lengths
 * @param {number[]} pole
 * @returns {{elbow:number[],hand:number[]}}
 */
function solveTwoBone(shoulder, target, lengths, pole) {
  let delta = target.map((value, i) => value - shoulder[i]);
  let scale = Math.max(...delta.map(Math.abs));
  // Opposite finite coordinates can overflow subtraction. Divide first only
  // in that case, preserving small ordinary displacements at large origins.
  if (!Number.isFinite(scale)) {
    scale = Math.max(...target.map(Math.abs), ...shoulder.map(Math.abs));
    delta = target.map((value, i) => value / scale - shoulder[i] / scale);
  } else if (scale > 0) {
    delta = delta.map(value => value / scale);
  }
  const norm = Math.hypot(...delta);
  const direction = norm > 0 ? delta.map(value => value / norm) : [0, -1, 0];
  const { upper, lower } = lengths;
  const margin = Math.min(epsilon, Math.min(upper,lower)*.01);
  const distance = Math.max(Math.abs(upper - lower) + margin,
    Math.min(upper + lower - margin, scale * norm));
  let dot = pole.reduce((sum, value, i) => sum + value * direction[i], 0);
  let bend = pole.map((value, i) => value - dot * direction[i]);
  let bendLength = Math.hypot(...bend);
  if (bendLength < 1e-8) {
    const axis = direction.map(Math.abs).indexOf(Math.min(...direction.map(Math.abs)));
    pole = [0, 0, 0];
    pole[axis] = 1;
    dot = direction[axis];
    bend = pole.map((value, i) => value - dot * direction[i]);
    bendLength = Math.hypot(...bend);
  }
  bend = bend.map(value => value / bendLength);
  // Reproject once after normalization to remove cancellation near the pole.
  dot = bend.reduce((sum, value, i) => sum + value * direction[i], 0);
  bend = bend.map((value, i) => value - dot * direction[i]);
  bendLength = Math.hypot(...bend);
  bend = bend.map(value => value / bendLength);
  const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
  const height = Math.sqrt(Math.max(0, upper * upper - along * along));
  return {
    elbow: shoulder.map((value, i) => value + direction[i] * along + bend[i] * height),
    hand: shoulder.map((value, i) => value + direction[i] * distance),
  };
}
