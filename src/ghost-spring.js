// @ts-check
// Cosmetic secondary motion only. No engine, tracked poses, or wall clock.

/** @typedef {{songMs:number,position:number[],velocity:number[]}} GhostSpringState */

/** @param {unknown} value @returns {value is number[]} */
function isVector(value) {
  return Array.isArray(value) && value.length > 0 &&
    Array.from(value).every(v => typeof v === "number" && Number.isFinite(v));
}

/**
 * Exact critically damped spring for a target held constant over this song-time step.
 * First sample, backwards time, or a forward gap >=250ms snaps with zero velocity.
 * Equal timestamps freeze position AND velocity, even if the target changes.
 * Pass null on an explicit seek (including small forward seeks), hide, or rig change.
 * Inputs are never mutated; every result owns fresh position/velocity arrays.
 * Only cosmetic targets belong here; head/controller transforms remain authoritative.
 * @param {GhostSpringState|null} previous Prior result, or null to reset.
 * @param {number[]} target Finite nonempty vector, with the same dimension as previous.
 * @param {number} songMs Absolute caller-owned song time in milliseconds.
 * @param {number} [angularFrequency=12] Positive angular frequency in radians/second.
 * @returns {GhostSpringState}
 */
export function stepGhostSpring(previous, target, songMs, angularFrequency = 12) {
  if (!isVector(target) || !Number.isFinite(songMs) ||
      !Number.isFinite(angularFrequency) || angularFrequency <= 0 ||
      (previous !== null && (!previous || !Number.isFinite(previous.songMs) ||
        !isVector(previous.position) || !isVector(previous.velocity) ||
        previous.position.length !== target.length || previous.velocity.length !== target.length))) {
    throw new TypeError("ghost_spring_invalid");
  }
  const deltaMs = previous === null ? 0 : songMs - previous.songMs;
  if (previous === null || deltaMs < 0 || deltaMs >= 250) {
    return {songMs, position: target.slice(), velocity: target.map(() => 0)};
  }
  if (deltaMs === 0) {
    return {songMs, position: previous.position.slice(), velocity: previous.velocity.slice()};
  }
  const dt = deltaMs / 1000, decay = Math.exp(-angularFrequency * dt);
  const position = [], velocity = [];
  for (let i = 0; i < target.length; i++) {
    const offset = previous.position[i] - target[i];
    const rate = previous.velocity[i] + angularFrequency * offset;
    position.push(target[i] + (offset + rate * dt) * decay);
    velocity.push((previous.velocity[i] - angularFrequency * rate * dt) * decay);
  }
  if (!isVector(position) || !isVector(velocity)) throw new TypeError("ghost_spring_invalid");
  return {songMs, position, velocity};
}
