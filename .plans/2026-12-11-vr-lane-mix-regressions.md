# VR lane continuity, sign placement and Mix regressions

## Current decision and next real check

December 12 resume: C19/session-c19cd218-3f85-4a64-bfcb-ac617b1fc6bc reports only to pico/session-bb753827-0df8-4e8c-ab91-f9a08e21b1d1. Bead `aerobeat-web-renderer-efh`. Knee 53l remains held and 69s open. This section supersedes the historical migration and Spark-C instructions below.

1. DONE: diagnosis below. The human cache and packet remain unknown.
2. Renderer ready for integration: verified workers `56974752-4fc9-418c-947b-dafb2e0d5a7a` (metric track, bounds and endpoint tests) and `00ed095d-adc5-4e85-ad05-9e46bb46d651` (native XR sign and source checks) both finished. Parent integrated the facade, receiver and native pre/post-cut comparison. Node validators validate-transition-sign-source, validate-renderer-facade and validate-gameplay-lane-frame passed source-only. Root 53e09c52 supplies destination. Apply the combined candidate via `git diff -U1 cc39c39^ 887ddd6 -- src` against af66d00; verified isolated index because full context overlaps unrelated held knee types. Never intake the entire knee branch.
3. ACTIVE December 13, 2:10 PM ET: 7941 owns Aqua clearance, UI92 owns HUD B verification, Root467 owns combined recapture. C19 keeps sign depth testing and will inspect the revised eye recording before fresh independent review. Session resumed after context preparation exceeded capacity. The compacted session works. Root467’s revised local Flow90 eye recordings and traces are available under `../aerobeat-web-assembly-menu-integration/.tmp/mix467c/flow-1797182370547/`. Loaded, network and events identify `integration-C2uGD3Nk.js`. Not live or installed proof.
   - C19 measured six cuts across 63ea, a83b and b7aa: 252/252 warning samples matched the requested cue, no trace errors. Track depth within 0.000002 m of 43.2 m. Sign X/Z within 0.000004 m of the next far end. a83b’s second cut went from 90° right to 60° right (30° left). b7aa’s first three warnings had note icons at 3/5/5 distinct times inside the observed windows. Do not assume identical notes to earlier source packets.
   - Visibility still fails. Reproduce with 63ea `cue-782-right.png` and a83b `cue-102-left.png`: geometry hides lettering despite the first draw-order change `887ddd6`. b7aa `cue-250-left.png` shows the score panel over the arrow. Compare movie frames and actual World depth writes vs HUD composition before changing ink. Keep nearer targets readable, preserve V6 and destination. Coordinate HUD with UI92 and recapture via Root467. Fresh reviewer 2 `844f7653-f090-4b46-bd68-33a2f2a12354` assigned read-only eye movie, cue, target and HUD inspection; stopped without a result. Independent review remains required.
   - **Debugging record — December 13.** Problem: the 43.2 m destination warning must remain readable without hiding targets. Observed symptom: three movie samples per warning, starting 63ea 96.8 s, a83b 9.1/14.1 s and b7aa 18.8/26.8/34.9 s, show glass over four labels and a ring across one arrow. The other arrow is behind HUD A. Reproduce by facing the destination in the same Easy Flow90 sequence.
   - Root cause supported by source: Aqua `surroundings.js:201–217` batches 8–30 m shapes as `aqs-glass` with depth writes enabled by `index.js:47–52`. `createGameplayLayers` preserves that depth after World transparency. `syncTransitionSign` routes XR left/right ink there. The ink material in `transition-sign-component.js:22` rejects pixels behind nearer depth. Failed approach: changing blend order alone cannot undo those writes. Evidence: compiled integration SHA256 `b441e20f0a66c8f49fd8e8a95c16466e4ec6d1c47ab9dcdb2e1e17dbfdd609ef` contains glass depth writes, ink insertion after World and camera registration. The stale-build hypothesis is unlikely. HUD A is a separate overlap per UI92; B moves the score left.
   - Corrective action and verification test: 7941 isolates decorative glass in gameplay only. Compare the same angles with the revised theme and UI B. Unchanged occlusion would require checking actual hosted camera order or other depth writers. Check nearer targets, edges, frame, text and arrow through each cut. C19 reran gameplay-lane-frame, renderer-facade and transition-sign-source validators: PASS source-only, including World transparency → ink → Flow outlines, camera inclusion, no depth clear and teardown. Remaining uncertainty: actual revised eye output, not sign geometry. Do not disable sign depth testing.
   - Earlier selected-v1 `../aerobeat-web-assembly-menu-integration/.tmp/mix467/evidence-lane90/` (Root 3f140729, UI c5dbdea) had 62 matched samples on one 60° cut. Translucent shapes crossed TURN RIGHT at 85.9–88.4 s.
   - Isolated hosted browser fixture passed all five endpoint cases. Keep exact X/Y scale; tolerate 1e-12 Z rounding only. Spark-D scratch removed and 4819 closed at 20:08 ET; handoff sent to 7941. No active C19 slot.
   - Coordinator split the movie Dec 12 at 20:10 ET: ordinary warm 360 remains unverified. No cold requests. Root467 owns the revised Flow90 eye capture on its local CPUs 0–7. Coordinator clarified December 13 at 1:16 AM ET: the entire Flow90 capture is local. No D slot, test actor or admin access is needed. December 13, 11:07 AM ET: C19 resumed after a WebSocket disconnect. Root467’s updated plan reports that the revised build reached Home in emulated Quest with XR active. This supersedes the earlier messaging delay. Root467 subsequently completed the local run above. The separate live Flow90 check stopped on a b7aa package hash mismatch before playback; Root467 requested the current reference from Backend2. Do not count local corrected playback as live proof.
   - Review 2 preparation complete. Across eight corrected Mixed packets, Root and renderer agreed on all 90 samples across 30 mode switches. Each warning ended at the cut and the new mode took effect. These are source checks, not visible playback.
   - Source-only: ran all eight corrected `/tmp/w4hsi-1212` Flow/Mixed 90/360 packets through Root’s `authoredXrLaneFrames` at a857b871. In 16 warnings the sign destination stayed fixed through cut minus 0.001 ms and matched the new lane at cut. a83b’s second warning turned left 30° on 90 and right 30° on 360. b7aa Easy had two ordinary Flow notes in each of the first three warnings on all four routes. This does not establish visible playback.
   - Dec 12 22:57 ET: Backend2 reports all 40 Mixed90/360 knees OFF packages warm on saved `daily-2026-12-11` Heavy Metal Friday (1.2.5), not today's rotation. Both routes start Flow; 63ea/a83b/b7aa/18cc expect 5/2/4/4 switches with 1500 ms warnings. Root467 has the capture request. Check loaded times, forwarded MODE, visible switch, ordinary notes and 43.2 m track before/after. Cache readiness is not playback proof.

### Flow90 review 1 — 28f17972-25d5-43b2-9a57-3989a2199050

Problem: Keep TURN RIGHT readable at the destination without covering nearer gameplay.
Observed symptom: In selected-v1 Primo Victoria Easy Flow90, follow the first right cue; translucent polygons cross the lower label at movie 85.9–88.4 s.
Root cause: Likely compositing. The facade puts the sign in Targets before World transparency; blended ink tests depth but writes none. Later decorations can blend over it. Alternative: nearer opaque geometry writing depth, less consistent with the translucent crossing. Pose drift is contradicted by the fixed trace.
Evidence: Parent inspected six frames and compared the last sign with the first post-cut track endpoint.
Failed approaches: Moving the sign to the track end solved pose, not draw order. No ordering fix tried yet.
Corrective action: Pushed 887ddd6. Only XR left/right ink renders after World transparency and before Flow outlines. Opaque depth testing remains enabled. Native layer order, camera membership, teardown, turn selection, facade and V6 sign checks passed source-only. Root467 agreed to prepare recapture; Coordinator asked to confirm its slot and actor. Inspect revised eye video before review 2, not the original bytes.
Verification test: Compare the same first turn before/after, including nearer notes and walls. Persistent crossings would implicate depth writes or later layers; inspect theme materials then.
Related files/components: renderer-facade.js gameplay layer composition, transition-sign-component.js ink.
Remaining uncertainty: Theme ID, actual decoration layer and depth writes not in trace. Review 2 held for revised capture.
4. PENDING: Explorer evidence and authorized working review index button, tracker, push and report.

First identify the actual latest-game build, live1.2.3 preset and today's Daily song/packet. Diagnose the observed path before changing product code. Backend2 owns chart reservation/turn grid/stance emission. C19 owns renderer yaw/sign/Mix geometry; Root467 owns served build, host mapping and integrated capture. Next passing check: a genuine affected faux-VR90/360 plus Mix run with video, then a NEW independent artifact reviewer. Source/component checks do not close this task.

## Requirements

1. Preserve actual authored30-degree hour steps in VR, not just45-degree large turns. Determine whether the observed session has30-degree steps before attributing the failure to rendering.
2. Notes keep playing through the choreography. Only a short grace immediately before the new lane's first notes; no whole-transition silent workout. Agree the bounded interval with chart owner from actual evidence rather than inventing a new duration.
3. J1: the lane-change sign is centered straight ahead in the NEW lane at the far end of the real track, not high over the sky.
4. Mix uses identical physical playfield length for Flow and Boxing. Stance-change signals are visible at the real authored changes.
5. Prove with an actual coherent faux-VR90/360 plus Mix movie and fresh reviewer with no actionable in-scope feedback.

## Boundaries

- Owning repo `/home/derrick/.dsh/projects/aerobeat/.mixed-engine-renderer`, current branch `review/014-quest-ar-c19`; current source b8e7894 plus docs through c482619. Protect unrelated untracked UBO plan. No branch switch.
- Renderer already contains strict knee contract b8e7894. Root must take its pending knee mapper and gameplay097c69a atomically when adopting new renderer; never update renderer alone into an old host mapper.
- C4 renewed Spark-C overnight: CPUs8–11,8GiB, normal shared lock; existing Coordinator claim only. Verify current ownership before a run, keep existing foreign work intact and collect cleanup. No Pico browser/npm/heavy artifacts. Physical Quest human stop remains; faux VR is explicitly requested, not physical-device authority.
- No new models, paid/public/live producer rollout, backend/cohort/credential expansion, scene/world/platform rotation or new UI controls. Keep native assets, true depth, single gameplay lane and caller-owned clocks/judging.
- `ui_fidelity`: behavioral/native-placement fix, no newly approved mockup. Preserve existing V6 sign art; do not redesign it. Existing source coordinates are not proof of actual XR/world placement.

## Executable tasks

1. IN PROGRESS: recover actual build/preset/session packet, complete debug report; Parent traces host and yaw while two independent workers inspect J1 and Mix source paths. No product patch until its diagnosis is complete.
2. PENDING: minimal owned renderer/chart fixes with focused regressions; coordinate host changes, do not edit Root-owned files unilaterally.
3. PENDING: affected source checks, then genuine coherent faux-VR90/360+Mix movie with actual authored events/settings and native transform/target evidence. Stop on a real failure, diagnose before retry.
4. PENDING: Parent inspect actual movie, NEW reviewer, repair actionable feedback and recapture affected states.
5. PENDING: update README/affected docs, acceptance rows and Beads, commit/push explicit owned files and report exact evidence/results to C4. Do not close old53l/69s prematurely.

## Observations versus unknowns

OBSERVED (human report via C4): only big45-degree turns; no30-degree steps; no notes across every transition until final cue; J1 sign high over sky; Mix lengths differ; no stance signals. The actual23:30 video, browser state and session packet have NOT been supplied. Latest-game versus live1.2.3 is the reported selection, not yet a recovered complete build tuple.

Parent asked Root467 for served HTML/build/UI/renderer/gameplay identities, actual settings and today's song/packet/traces. Backend2 confirms source-native30-grid intermediate-step evidence but not this session packet; it is inspecting exact1.2.3 chart reservation and Mix emission. Do not substitute savedDec11 packets for today's Daily without proving identity.

README current source says XR sign height10*distanceScale versus flat4.25*distanceScale, native track72WU with XR X-only expansion. These are leads, not yet root causes. Trace actual native parents/scales and host inputs before fixing symptoms.

## Validation and acceptance

Live acceptance belongs to C19 native acceptance_tracker; retain existing required rows and link new required row keys here after adoption. Source checks and video evidence must identify their actual build. Named states: 90-degree and360-degree choreography including30-degree intermediates, notes before/during/after turns, new-lane sign during cue, Flow→Boxing and Boxing→Flow track metric length, authored stance-change signal. Actual videos and fresh review are required, not standalone component PNGs.

## Delegation and diagnosis

Workers2d1000ec-c05e-4ddc-ad66-7f0afefb3c57 (efh.1 J1) and e473042f-c111-4d89-8708-27050ba0e030 (efh.2 Mix) were verified direct/running at launch and returned complete source diagnoses by23:43. Both are now idle/finished, no code edits or runs. Parent independently read the native sign/track and current Root yaw/calibration path. No live jobs or foreign hardware changes started.

## Complete source diagnosis (23:43ET; before any product patch)

### Exact observed failure and expected behavior

The only first-hand symptom source is Derrick's Quest2 report via C4:45-degree-looking turns but no30-degree steps, notes missing across the entire transition, sky-high sign, unequal Mix lengths and missing stance signals. Expected behavior is the five requirements above. No actual human23:30 packet, settings, video or cached build has been recovered. These source findings explain demonstrated defects, not every unrecorded human symptom.

### Execution path and root causes

**J1 height/depth, demonstrated in current source.** Native track is under `worldRoot → gameplayRoot` at center `nearZ−36`, length72WU (`src/gameplay-scene-model.js:320–323`). Native sign is a sibling. `src/renderer-facade.js:437–443` takes the farthest note/spawn, NOT track end. `src/transition-sign-component.js:27–34` uses `z=min(−20.2,farthest−4.2)`, `k=abs(z)/20.2`, and XR centerY=`10*k` versus flat=`4.25*k`. A −56 bound predicts sign(0,29.80,−60.2)WU, ~26.3degrees above lane origin, not measured eye angle. Parent read these exact lines. A shared rig scale or yaw cannot remove this sign/track height difference. Track end can also disagree with spawn-relative sign depth.

**J1 destination, separate demonstrated source defect.** Root `aerobeat-web-assembly-menu-integration/src/authored-transition-timeline.js:43–46` emits only turn id/kind/start/end, dropping destination heading. Its `authoredTransitionStateAt:80–91` changes heading only at cut, when the half-open arrow ends. Root `src/index.js:983,5133` forwards the cues and CURRENT lane. Renderer `applyGameplayLaneFrame:257–261` applies that exact yaw; sign local zero yaw inherits the OLD lane for every visible cue frame and disappears at cut. Left/right alone cannot identify30 versus45 degrees. No destination data is consumed. This is not evidence of renderer45-degree rounding.

**Mix length, demonstrated source unit mismatch.** Parent verified actual Root `src/index.js:962–970` recalibrates body per mode and calls `setXrRig`. `src/xr-equipment-source.js:206,329,356–359` uses scale s=1/cellMetres, Flow cell=.6m, Boxing cell=armSpan/4. Renderer `src/renderer-facade.js:835–837` applies standalone rig scale s or hosted world inverse1/s. Track model keeps Zscale1 and72WU, compensating X only. Physical length is72/s:43.2m Flow versus30.6m Boxing for a1.7m arm span, equal only at2.4m. Changing near offset translates, not fixes length. Existing width-only repair intentionally did not address depth. Played calibration remains unknown.

**Stance, unresolved boundary.** Root timeline:48–63 maps only `annotations.stanceActions`, absent becomes[]. It accepts exact1000ms switches, normalizes stance names and rejects overlaps rather than silently discarding. Root forwards prepared cues through `setTransitionCueTimeline`; renderer facade:434,437–443 and native component:27–37 sample frame.nowMs and enable valid samples. No stance-specific renderer suppression found. First inspect actual emitted actions (Backend2), then loaded/prepared/forwarded cues and clock (Root), then native enable/eye projection. High placement could hide a valid signal, but absence is not yet attributed. Do NOT synthesize missing signals.

**30-degree steps, unresolved actual packet.** Root heading validation requires `headingDegrees=(clockPosition%12)*30`; conversion:105 is exact normalized negative heading. Renderer applies exact yaw directly without rounding. Current source supports30-degree steps. This does not prove which plan/settings/packet the human saw or rule out a different cached path. Backend2 is inspecting actual1.2.3 emission and note filtering.

### Previous fixes and alternative hypotheses

Previous J1 work fixed webcam visibility and intentionally raised XR signs to clear the HUD. Existing source test explicitly enforces the XR lift and uses mock spawn bounds; lane test uses a stand-in sign. Those protect the wrong placement invariant for this request. Previous Mix width compensation leaves the demonstrated depth mismatch intact. Different played build/settings/packet is the leading alternative for turn/stance symptoms; stale host mapping, missing authored actions and eye framing follow. Perceived approach speed/spawn distance may add to unequal-length perception, but cannot remove the native metric mismatch. No previous failed stance-specific fix is established.

### Minimal reproduction and verification before patch

On the SAME coherent faux-VR Mix run and fixed measured body, cross Flow→Boxing→Flow and measure transformed actual GLB local endpoints(0,0,±36) in reference-space metres, not a world-axis bounding box. Record rig scale, near/far points, platform/receiver, lane yaw and eye video. For J1 capture active turn start/mid/end−1/cut at nonzero initial heading and±30/45/wrap, compare native sign center with the first post-cut actual NEW track far midpoint and actual authored destination. Check notes/HUD/depth and seek/exit/reset. For stance trace actual action ID/time→loaded annotations→prepared cue→frame.nowMs→sample/root enabled→eye pixels. Missing actions cannot validate rendering. Recover actual packet before assigning absent30 or stance to producer/renderer.

### Smallest recommended fix after migration

1. Carry metric track depth through the existing XR join using the actual rig scale; preserve current Flow reference43.2m, depthWU=43.2*s, center=near−depth/2 and trackGLB Z=depthWU/72. Keep flat72WU, calibration, actor/judge geometry and rig unchanged. Update existing receiver far bounds and guidance bound with the same actual depth; no parallel geometry model.
2. Anchor XR turn signs to that actual far midpoint/surface, not spawn bounds or distance-multiplied height. Preserve V6 art, use readable floor-safe sizing/height and verify in eye video rather than assuming coordinates prove it.
3. Root must pass authoritative destination for the active turn through a minimal optional private frame field (e.g. `transitionDestinationLaneFrame`, same shape/convention as gameplayLaneFrame). Derive from actual future state at cue.endMs, not left/right. Transform ONLY sign position/orientation by destination−current in the calibrated pivot frame, absolute each frame; reset for other cues. Never rotate world/track/head early or double-apply yaw. No visible new track exists before cut currently; adding one is distinct unapproved work.
4. Do not patch stance/quantization without first locating the missing actual boundary. Extend existing source/native tests, then actual coherent faux-VR90/360+Mix movie and NEW reviewer. No product patch started before the23:48 quiet deadline.

### Debugging record

Problem: VR lane/Mix human regressions. Observed symptom: report above. Root cause: source-confirmed spawn-relative XR sign lift, missing destination frame and fixed-WU depth under mode-dependent rig; turn/stance/note-filter actual packet still unknown. Evidence: exact source paths/lines above, worker reports and Parent inspection. Failed approaches: webcam-only sign repair and width-only track compensation. Corrective action: metric native depth/shared far point plus authoritative destination-only sign transform; preserve input/world/art. Verification: real endpoint/heading/cue trace and actual affected faux-VR video. Remaining uncertainty: human cache/packet/settings/calibration, actual eye framing and Backend2 reservation/emission findings.

## Served build and migration checkpoint

Parent GET latest-game/integration.html23:36 returned HTTP2002663bytes: release0.0.153, footer game209b2375/UI0a460381 builtDec11 23:15ET, entryintegration-TrqUy9Wl.js. Root467 relayed872's23:38 measured current bundle tuple: Root209b2375+/UI0a46038/rendereraf66d/gameplay44bc/input862f506/Aero8e61577; entry SHA2561b9436def4183b9e95a54a6f205a884fa3bdbe1612f3d5dd149d715479597372. No proof human23:30 cache matches. No saved23:30 Quest file recovered. Privatec5/savedMetal4 is NOT this humanToday'sDailyAuto360Mix run. Root stopped its separate actor23:39; C19 started none.

C4 ordered checkpoint/push/collect and quiet by23:48 for Astra migration, pause same goal and resume around00:10. Finish this source diagnosis, preserve it and report concrete findings; no rushed partial patch or new run. After explicit resume, implement the minimal demonstrated source fixes and coordinate Root destination field, then actual affected capture. Acceptance tracker owner C19/native revision947290,0/64current; new required keys `vr-hour-step-choreography`, `vr-pivot-note-continuity`, `vr-destination-lane-far-sign`, `vr-mix-equal-physical-length`, `vr-mix-stance-change-signals`. All previous59required rows retained,24/64ever proven is NOT current acceptance.

Backend2 final source reports (not human packet): deployed1.2.3 ordinary-note filtering demonstrably clears whole cue-approach→cut+1000ms and additionally tests each note's full approach/prelude/late interval. Saved b7aa first3turns13.235–34.019s lose ALL original28/37/55/56/66 ordinary notes by difficulty, retaining12cue notes, not literally only the final cue. All40corrected Flow charts and4retained90packets match the path. Backend2 owns narrowing ordinary deletion to actual swing conflict plus short pivot grace while preserving native/body/held safety. Saved360 has37steps but only3actual30-degree deltas (twofinalreturns), zero45; most loud-song deltas60/90. An absolute30-grid heading is not proof of30-degree steps. No renderer quantization patch justified.

Backend2 exactdc0ef66/1.2.3CPU replay on4genuine bases emits15Mixedmode switches (18cc4/63ea5/a83b2/b7aa4),1500ms advance,20serializedbindingsPASS. These are `plans[variant=mixed].transitions`, NOT foot `stanceActions`, which are intentionally empty and mean left/right front FOOT. Do not synthesize foot switches from Flow/Boxing changes. Clarify whether human meant MODE signs (likely given Mix context) before any foot-cue change; trace the actual Mixedplan→Rootpreparedmodecue→nativeeye at known cut. First a83bMixedwarning can be227.087s. Actual human packet/settings still unknown. Source fixes and all affected movies/review remain unperformed due explicit migration quiet, not an exhausted blocker.
