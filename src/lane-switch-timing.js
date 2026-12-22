// @ts-check

/** VR lane-switch (turn) glass timing. Tune here only.
 * The trigger is the moment the old lane's final note is hit or missed
 * (its scored commit time). A note that leaves unjudged triggers when it leaves.
 * - The old glass waits `withdrawDelayMs` after the trigger, then shrinks to
 *   nothing over `withdrawDurationMs`, toward the athlete's platform end.
 * - The new glass waits `revealDelayMs` after the trigger, then grows to full
 *   length over `revealDurationMs`.
 * Bombs and walls never count. With no old-lane note left, the trigger is
 * the cut minus the spawn lead (or the warning start, if later).
 */
export const laneSwitchTiming = Object.freeze({
  withdrawDelayMs: 0,
  withdrawDurationMs: 350,
  revealDelayMs: 0,
  revealDurationMs: 350
});
