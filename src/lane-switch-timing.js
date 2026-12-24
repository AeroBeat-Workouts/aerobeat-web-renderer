// @ts-check

/** VR lane-switch (turn) glass and grid timing. Tune here only.
 * The trigger is the old lane's final note's scheduled arrival at the athlete
 * (its chart time, the ">>" laneChangeFinal note), not the hit, so every run switches the same way.
 * - The old glass and its grid lines wait `withdrawDelayMs` after the trigger,
 *   then shrink to nothing over `withdrawDurationMs`, toward the athlete.
 * - The new glass and its grid lines wait `revealDelayMs` after the trigger,
 *   then grow to full length over `revealDurationMs`.
 * Bombs and walls never count. Without a ">>" note the trigger is never before
 * every old-lane note can have spawned (the cut minus the notes' real spawn lead,
 * or the warning start); before any note has spawned, it is the cut.
 */
export const laneSwitchTiming = Object.freeze({
  withdrawDelayMs: 0,
  withdrawDurationMs: 350,
  revealDelayMs: 0,
  revealDurationMs: 350
});
