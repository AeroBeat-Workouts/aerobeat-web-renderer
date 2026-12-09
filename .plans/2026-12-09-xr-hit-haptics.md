# Native XR haptic promise handling

Decision: approved narrow producer repair for Parent467/C4. Owner06, Bead `aerobeat-web-renderer-2bz`; Root caller Bead `aerobeat-web-assembly-fz8cg.13`. Report to the birth Parent467 (`pico/session-4672642e-3b18-4eaa-b364-1df9269fb221`). Worktree `.mixed-engine-renderer`, branch `review/014-quest-ar-c19`, starting clean at `62d8d81`. Preserve `417f87a`, `183ebcc`, reactive/AR and03's knee work. No browser/hardware/server/model/paid actions.

## Diagnostic before source edit

Derrick reports intermittent no felt VR Flow Great haptic. That physical symptom is NOT conclusively diagnosed. Root separately demonstrated two source errors: it reads result instead of tier for Great strength, and drops direct/canonical required hand data. Root helper/test/plan are pushed `c6d0d570`; shared Root index import/dispatch remains unstaged for Parent combined commit. Current requested duration is **60ms**, with intended Great1.0/other native hit0.7. Do not speculate about different duration/amplitude.

Actual producer path: `AeroPlayCanvasRenderer.pulseXrHaptics` at963 checks current presentation, reads current `app.xr.input.inputSources` each call, matches handedness and uses `hapticActuators[0] ?? vibrationActuator`. It calls `pulse`, otherwise `playEffect`, returning boolean request support. Its synchronous try/catch does not catch a rejected Promise because the returned promise is void-discarded. Source-exact reproduction: use the actual exported renderer/public method and actual PlayCanvas input wrapper with a controlled actuator returning a rejected native Promise; Node's test runner observes an unhandled rejection. A second genuine request must still be attempted, not held behind the first promise.

Most likely source defect: async result has no rejection handler. No in-flight lock, pulse queue/rate gate, cached actuator or frame hand-set exists here. Device unsupported/preempted outcomes, actuator availability, overlap feel and duration perception remain unknown. Root source tests already produce real native judgements and verify every distinct same-hand hit versus native dedup, actual event hands, Great/Good and miss silence. Judgement itself has no hand field; do not infer one.

Minimal repair: silently handle each result using `void Promise.resolve(existingCall).catch(()=>{})` inside the existing synchronous try/catch, preserving exact arguments, current-source lookup, first-actuator/fallback choices, per-request behavior and synchronous boolean return. No retry/fallback after async rejection, no queue/log/UI/provenance layer. No new helper is needed. Announced exact edit region: method963 only; no knee scene/DTO/caller edits. Shared facade stays UNSTAGED; commit only new focused test and this plan. Parent owns the coherent facade commit and normal whole-producer pin after03's work.

## Tasks and next check

1. Claim/read baseline and reproduce rejected Promise: complete. Before the fix,7 tests gave3 PASS/4 FAIL, each failure a real `unhandledRejection` from pulse, playEffect, or the late old-source promise.
2. Apply only the two silent result handlers: complete. Only method963 changed; shared facade remains unstaged.
3. Focused producer source checks and Root/native regression: complete; see results below. Push only owned test/plan and hand off to Parent for combined commit/pin. No serial audit chain.

New focused source regression will exercise actual public method and native promises: pulse and playEffect rejection, later request after rejection, same-hand repeated genuine requests while promises are pending, no accidental retry/actuator fallback, existing unsupported/sync-throw semantics, exact hand/live-source lookup after presentation suspend/source replacement/resume. This is source/API proof, not a real XR-session lifecycle or felt-haptic claim. All old fallback behavior remains unchanged.

Live acceptance is in worker06's existing session tracker; new producer row `vr-hit-haptics-producer-rejections`. Prior Camera source evidence/required failure and Root row remain retained. No installed/physical row is promoted by source checks.

After Parent combined commit/pin/build, Quest still must verify real left/right native Great/Good, chords/rapid hits, deliberate misses, pause/resume and reconnect followed by another genuine hit. Physical acceptance remains PENDING.

## Source results / ready handoff15:53

- `node --test scripts/validate-xr-haptics.js`: **7/7 PASS**, after the exact same tests initially gave3 PASS/4 genuine unhandled-rejection failures. Both native Promise APIs, later genuine calls, same-hand overlapping calls, source replacement after suspension/resume, late old-source rejection, no retry/fallback changes and unsupported/sync-throw cases covered.
- `node --check src/renderer-facade.js`, `npm run check:types`, `check:jsdoc`, `check:imports`, `check:components`: PASS.
- Existing `node scripts/validate-xr-presentation-mode.js`: PASS (VR default, strict AR support/blend/type rejection, state/clear restoration, hosted ownership and cancellation; source fixture only).
- `git diff --check`: PASS. Facade diff is exactly two promise result handlers in method963; no imports, helpers, lookup/fallback/argument changes, other facade edits or03-owned scene/DTO changes.
- Root `node --test test/xr-hit-haptics.test.js test/xr-equipment-source.test.js`: fresh **43/43 PASS** (11 genuine native judgement-to-actuator cases +32 existing XR). This uses Root's existing pinned renderer, NOT a premature partial SDK pin; producer7 cases independently exercise the new producer source. No combined build or integrated/physical acceptance claim.
- Current Root `resolveScoringTier` makes true Flow hit Great and true Boxing hit Great/Good. Almost is `result:miss`; ignored is not a hit. The Root correction gates actual `result:hit` and preserves silence for nonhits. Native judgements carry eventId/tier/result but no hand. Root regressions use actual configured event hand(s), including canonical required right hand despite left endpoint suffix, with genuine native scoring; same-hand distinct event IDs each request a pulse, repeated native judgement does not.
- **Actual current duration60ms, unchanged.** Great1.0/other true-hit0.7 preserves intended strength. No speculative tuning, queue, retry, logging, UI or provenance layer. `pulseXrHaptics` still returns a synchronous boolean indicating request support/attempt, not felt delivery. A rejected/preempted/unsupported actuator can still provide no physical feel; swallowing its rejection is not a demonstrated physical fix.

Custody/next: commit/push only this plan and `scripts/validate-xr-haptics.js`. Leave shared `src/renderer-facade.js` UNSTAGED for Parent combined commit. Root index import/pulseXrHits wiring likewise remains UNSTAGED. Parent then performs the normal coherent whole-producer pin after03's changes and actual Root build/Quest check. Source bug2bz stays in_progress until that integration is accepted. No other follow-up implementation/verification round is needed in this lane.
