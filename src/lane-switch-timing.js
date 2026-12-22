// @ts-check

/** VR lane-switch (turn) glass timing. Tune here only.
 * The trigger is the moment the old lane's final note is hit or missed
 * (its scored commit time). With no judgement yet, it is the final note's
 * time plus the frame's late timing window.
 * - The old glass waits `withdrawDelayMs` after the trigger, then shrinks to
 *   nothing over `withdrawDurationMs`, toward the athlete's platform end.
 * - The new glass waits `revealDelayMs` after the trigger, then grows to full
 *   length over `revealDurationMs`.
 * A turn warning with no remaining old-lane note triggers at the warning start.
 */
export const laneSwitchTiming = Object.freeze({
  withdrawDelayMs: 0,
  withdrawDurationMs: 350,
  revealDelayMs: 0,
  revealDurationMs: 350
});
