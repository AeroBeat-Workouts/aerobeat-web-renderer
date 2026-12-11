# RC2 gameplay visibility repairs: J1–J3

## Current decision and next check

C4 approved this bounded lane at11:41ET on December11. AR intake remains HELD. J1 and J2 source fixes are ready for a coherent supplier publication; C4 explicitly approved publishing that slice at12:32. The complete normal `npm test` passed. J3 remains under causal investigation, not fixed. Actual acceptance of every row remains open until real webcam AND VR gameplay videos plus new independent reviewers report no further changes.

Owner: C19/session-c19cd218-3f85-4a64-bfcb-ac617b1fc6bc. Coordinator: session-43415b9f-d800-4133-977e-393b093a76a8. Root owner: pico/session-4672642e-3b18-4eaa-b364-1df9269fb221. Audit:839, rows J1–J3. Bead: aerobeat-web-renderer-69s, in_progress. Repo: `.mixed-engine-renderer`, branch `review/014-quest-ar-c19`, starting f6fddfc. Protect existing untracked hosted-XR UBO diagnosis.

Failed tuple supplied by467: Root eecf622c, UIA2 a740550, gameplay44bcfcd, audio042 (reported short pin; full pin unverified), renderer f6fddfc. HTML a24602da; main integration-AApyXIQr.js. Derrick's actual RC2 webcam admin DailyMix is the failure boundary. C4 clarified that this was manual Brave use without a recording; his report is the original evidence. No natural Daily/5E acceptance is inferred.

## Required behavior

- J1: Flow/Boxing mode-switch sign is centered at the back of the lane, not high/clipped. Preserve authored timing, sign art and mode semantics.
- J2: Great and other native feedback remain readable without intersecting the playfield. Preserve judgement, score, timing and word budgets.
- J3: actual shadows under notes, bombs and obstacles return in both webcam and VR. Preserve the floor-relative receiver repair, real lights/casters, single world and shader safety. No fake decals/floor replacement.

ui_fidelity: regression repair against existing gameplay art and Derrick's specific placement requirements; no new mockup or art. Retain accepted design and relevant project goldens. Captures remain candidates unless accepted. Relevant default golden tolerance5%; screenshots alone are not functional/video acceptance.

## Completed source slice and checks

J1 diagnosis precedes edits in `.plans/2026-12-11-j1-sign-diagnosis.md`. The old VR-score-HUD lift applied unconditionally to webcam. Flat/webcam now uses the earlier floor-safe4.25×distanceScale center; only presenting XR retains10×scale. Actual spawn/prelude/current-target depth, artwork, timing and one-time lane transform remain unchanged. Its new flat assertion failed against the old code and passed after repair. Relevant transition/cue/lane, syntax and type checks pass.

J2 diagnosis precedes edits in `.plans/2026-12-11-j2-feedback-diagnosis.md`. Native plane-corner geometry demonstrates a legal Great billboard intersecting the floor. Only intersecting glyph geometry lifts above the CURRENT model track, leaving its true hit root, depth testing, timing and animation unchanged. Parent review caught the initial flat-floor assumption; the integrated repair uses actual trackY, caches it for paused restoration, and covers lowered XR floors, floor changes and pooled reuse. Feedback, Boxing-height, lane, facade, type/JSDoc/import/component checks pass.

Parent complete normal package check: `npm test`, exit0, log `.tmp/rc2-j1-j3/npm-test-20261211-1225.log`. No browser runs as part of that command. README and transition placement decision describe the changed behavior. Source checks are not installed acceptance. The12:25 source-pin estimate was conditional; the first source-boundary report went to467 at12:14, and publication proceeds with J1/J2 rather than waiting on an unproved J3 fix.

## J3 causal investigation before any shadow product edit

Observed: Derrick reports missing note/bomb/obstacle shadows in RC2 webcam. Actual gameplay pixels have not yet been reproduced by this lane. Earlier f6fddfc moved the real receiver to the actual trackY, .01WU below its .06WU glass bottom. That repair had source checks, not a successful browser/installed shadow verdict.

Execution: hosted attach creates native gameplay layers and directional light; native target GLBs cast into that light, and the multiplicative shadow-catcher receiver draws after World transparency with depth testing. Hosted XR performance does NOT disable that light's shadows. Current track GLB blue glass is BLEND with declared depthWritefalse; hosted cyan-edge depth writes are also disabled. No missing-light/global shadow-disable cause has been demonstrated.

Candidate only: hosted flat solves a .04m glass-to-ground gap while the receiver top sits another .07WU lower. At nominal rigY1.6/default camera, scale.8667 would put receiver top at-.020667m relative to reference ground. An overlapping opaque theme floor could occlude it. This is NOT yet the selected cause: actual floor transforms/enabled state and overlap must be measured. Frozen RC2 suppliers differ: Aqua276a1ef disc radius1.5/top.012 local, opaque/depth-write; Aero8e61577 similar top with alpha1/depth-write; Winter38ea106 top0/timberrim+.04 and non-depth-writing material; NYfaa643b top0 with depth-write. There is no universal common-cap mesh. Current flat has no XR join. Never substitute unadopted theme candidates or assume local topHeight equals actual flat worldY.

Next discriminating check: reach real frozen RC2 gameplay through native Webcam/CV/calibration, capture missing shadows and read current receiver/caster/light/layer and opaque-floor transforms. Then choose the smallest demonstrated renderer repair and a focused existing regression. Do not disable depth or move the whole scene speculatively.

## Actual browser window and current reproduction

C4 granted shared Spark-C claimf54952b6c61c43f79c91ed2b1958f83a, CPUs8–11/8GiB, CPU-only headless browser through13:00ET. Pico stays browser-free. Both lanes use nonblocking `/home/derrick/.aerobeat-sparkrun.lock`; f68 owns separate source work and was notified of browser starts/stops. No GPU/new claim/device/model/AWS or Root source edits.

Worker9af1f581-b324-421f-933a-a018f56866e6 owns one actual RC2 browser at the mandatory frozen URL. First attempt12:22–12:28 reached genuine Webcam/CV/video but moving person-shifted.y4m failed held/current T-pose (12/13,142s); no Home/gameplay/J3 proof. Native artifacts are Root `.tmp/integration-e2e/public-20261211-172326/`, log `.review/c19-rc2-browser-1217/runner.log`. That browser ended and released its scope/lock.

C4 confirmed existing `.tmp/013-held-tpose.y4m`,25,920,528bytes, SHA256f6135a7ce6200a79c97b51c5a709a5f363144840f4e8d23f09eddb3e44b8ba52. Worker independently recovered it and began the retry12:31:27; Parent also verified/copied the exact bytes to Spark-C `/home/derrick/c19-rc2-held-tpose-20261211.y4m`. Preserve the existing healthy retry, do not launch a second browser. Owner1758945/browser1758980, unitc19-rc2-webcam-1219.scope, hard stop12:59. The recorded still is authorized synthetic camera input, not fresh human webcam or physical VR acceptance.

## Publication and remaining acceptance

Publish only the coherent J1/J2 source, regression tests, diagnoses and affected docs to the existing branch. Parent467 owns intake/build/private hosting. No Root app/index/runtime edits: concurrent P0 owners9f/a6/f324 retain those files. Continue J3 separately and supply a follow-up pin when causal repair is ready.

Next RC must provide real webcam AND VR gameplay videos showing all three behaviors, followed by NEW independent actual-artifact reviewers until no change feedback. Hand artifacts/results to839/C4. Acceptance tracker is owned by C19/session-c19cd218-3f85-4a64-bfcb-ac617b1fc6bc; live keys `rc2-j1-back-lane-sign`, `rc2-j2-feedback-playfield-clearance`, `rc2-j3-native-target-shadows` remain failing/open. Preserve all historical required rows; do not duplicate the live matrix here.

AR shared intake and60uom remain HELD. AR requires BOTH physicalQuest RC2-input/audio-lead P0 repairs to pass plus explicitC4 release. Quest3 human stop and all device/CDP/retry/reclaim restrictions remain binding.

## Exact resume point

Publish the completed J1/J2 slice after explicit-file Git review. Worker9af owns the existing real RC2 held-still retry; collect it without restarting a healthy browser, then diagnose J3 from actual gameplay if reached. Stop/collect every owned remote process by12:59 and notify f68. Parent source test jobbash-552 completed exit0 and was collected. No other Parent background job remains. Re-ground in this plan, Bead, Git and current C4 messages on restore; do not reopen AR or Root shared files.
