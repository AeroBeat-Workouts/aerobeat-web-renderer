# J1: flat mode-switch sign placement diagnosis

Bead: aerobeat-web-renderer-69s (Parent claimed). Scope: transition-specific source and validation; only syncTransitionSign may change in the shared facade. Base: review/014-quest-ar-c19 at f6fddfc. Diagnosis completed before product edits.

## Exact observed failure

Derrick reports RC2 webcam admin DailyMix Flow/Boxing switch sign is “high/clipped”, instead of centered at the back of the lane. Failed tuple: Root eecf622c / UI a740550 / gameplay 44bcfcd / audio 042 (reported short pin; full pin unverified) / renderer f6fddfc; HTML a24602da, integration-AApyXIQr.js. This is supplied human observation, not a screenshot inspected or reproduced by this worker. Source inspection independently establishes the unconditional elevated anchor described below; it does not establish measured clipping in that build.

## Expected behavior

Flat/webcam: the sign remains horizontally centered at the back of the canonical lane, behind configured spawn/prelude and current target bounds, with its full frame bottom above the floor. Do not use VR HUD clearance to elevate the flat sign. Preserve the currently approved VR placement above its native score HUD, authored art, cue clock, size/depth policy and the single gameplayRoot pivot/yaw transform.

## Execution path

Prepared setTransitionCueTimeline → renderGameplayScene(frame) → applyGameplayLaneFrame → buildGameplaySceneModel → syncTransitionSign(frame,model) → TransitionSignComponent.update → sampleTransitionCue(frame.nowMs) → root local position/scale → shared artwork upload. syncTransitionSign supplies actual spawn/prelude/current target depth. The component sets z=min(-20.2,farthestNoteZ-4.2), scale=abs(z)/20.2 and, unconditionally, localY=10*scale. Its root inherits gameplayRoot once; it has zero local rotation. In contrast, syncXrHud uses a rig only while xr.presenting and explicitly hides without one.

## Most likely cause and evidence

The VR-only score-HUD avoidance height was applied to flat rendering as well. transition-sign-component.js lines30–34 raises all signs to 10*scale; syncTransitionSign passes no presentation distinction. At the existing regression depth -56, root is [0,29.801980198019805,-60.2]. Source validator explicitly requires that height for every presentation. The earlier diagnosis in .plans/2026-12-04-engine-transition-signs.md lines72–92 justified 4.25→10 specifically from LIVE VR/HUD overlap. That change solved the VR overlap but encoded the same lift for webcam where this native HUD is absent. This causal mechanism is supported by source/history and consistent with the reported webcam symptom; actual RC pixels remain unmeasured here.

## Alternatives (ranked)

1. Camera pose/FOV or viewport differences may amplify clipping. They are not needed to explain the presentation-independent VR lift and are outside this bounded repair. Parent must inspect the actual next webcam build with its real camera/settings.
2. Spawn/prelude distance increases absolute Y, but uniform distance scale preserves art proportions; depth is intentionally behind real spawn. Removing depth/size scaling would regress accepted behavior rather than isolate the wrong height policy.
3. Double lane yaw would misalign signs, not explain this constant vertical lift. Existing sign root has zero local yaw and inherits gameplayRoot exactly once. Preserve that hierarchy.
4. Art/texture clipping is less likely: unchanged shared source art and baseline validators pass. This worker has no new artifact capture to rule it out absolutely.

## Earlier approaches

Initial 4.25*scale height was floor-safe but overlapped the native VR score HUD. Commit475a116 raised the anchor to10*scale using actual VR evidence, without distinguishing flat rendering. Later shared-leaf migration preserved it. Current baseline transition tests pass, proving they preserve the overbroad height policy, not that webcam placement is accepted. Do not revert the height globally: that would reintroduce the observed VR HUD overlap.

## Unknowns

Exact RC2 viewport, production camera override/parallax, cue kind/phase at clipping, theme, lane heading and screenshot bounds are not supplied. Parent467 resolves these with the next real build/video. The authored full frame has radius4.2; restoring the earlier floor-safe flat anchor4.25*scale leaves its bottom .05*scale above the floor. This is a source-space guarantee, not a claim of viewport fit or headset comfort.

## Minimal reproduction

On the failed real RC2 tuple, enter webcam admin DailyMix and play an authored Flow→Boxing or Boxing→Flow transition. Observe the whole frame/art/label at the back of the active lane. The source minimum is an active cue at1288ms with farthestNoteZ=-56: the old component always puts its center at29.802WU, including flat rendering. VR intentionally retains that height to clear the score HUD.

## Discriminating test (before repair)

Use existing validate-transition-sign-source.js recorded production adapter. Require flat center Y=4.25*scale and unchanged X/Z/uniform size/local rotation; require explicit XR center Y=10*scale. Execute the real facade sync method with a recording sign to check it forwards the current xr.presenting flag, including true→false. Keep original timing, art, outline, resource and lane guards. The flat assertion must fail against the old unconditional10 policy. This distinguishes the missing presentation split from an art, clock or yaw defect. Parent must then check actual full-frame visibility in webcam and unchanged VR HUD clearance.

## Minimal repair

Add an optional presentation boolean to the private component update method, default false (flat). Use (xrPresenting ? 10 : 4.25)*scale for anchor Y only. Pass this.xr?.presenting===true from syncTransitionSign using a targeted literal edit. No new public API, redraw, camera, art, timing or layer change. VR and hosted-XR keep the prior anchor; flat regains the earlier floor-safe placement at the back of the lane. Keep full gameplayRoot transform and zero sign-local yaw.

## Debugging record

Problem: webcam switch sign high/clipped.
Observed symptom: Derrick's RC2 admin DailyMix report, not locally captured.
Root cause: most likely unconditional application of a VR HUD-clearance height to flat play.
Evidence: component fixed10*scale; facade lacks presentation flag; VR-specific earlier diagnosis; flat native XR HUD absent; baseline tests bless the same height.
Failed approaches: floor-safe4.25 globally overlapped VR HUD; global10 solved that but over-elevates webcam.
Corrective action: presentation-specific anchor only; preserve VR10, restore flat4.25.
Verification test: existing production component/facade recorded regression plus unchanged cue/lane/type checks; real webcam+VR build/video remains Parent-owned.
Related files/components: transition-sign-component.js; renderer-facade.js syncTransitionSign only; validate-transition-sign-source.js.
Remaining uncertainty: actual viewport clipping/readability and physical VR comfort require next real build review.

## Source repair and actual validation results

Changed only component private update signature/height policy, the one syncTransitionSign call forwarding current xr.presenting, and the existing transition source validator. Flat center is now4.25*scale, XR remains10*scale. Current target depth, uniform size, zero local yaw, shared art and authoritative cue clock are unchanged. No other facade method was edited by this worker; concurrent general facade/feedback changes belong to Parent/sibling.

Before repair: `node scripts/validate-transition-sign-source.js` failed with exit1 at the new flat assertion: actualY29.801980198019805 versus expected12.665841584158418, X0/Z-60.2 unchanged. After repair, that same script passed including facade flat→XR→flat forwarding at unchanged song time/depth, XR anchor parity, flat frame-floor clearance, existing artwork/colors/outline/pause/seek/disposal guards. `node scripts/validate-transition-cue-model.js` passed all1515 exact V6 pose comparisons plus timeline/stance/custom-duration checks. `node scripts/validate-gameplay-lane-frame.js` passed existing real Entity/Mat4 shared-pivot/HUD identity/hosted/teardown checks. `node --check` passed for src/transition-sign-component.js, src/renderer-facade.js and scripts/validate-transition-sign-source.js. `npm run check:types` and `git diff --check` passed. These were foreground commands, no background jobs.

Evidence level: source-only, recorded resource adapters/real transform math, not a real GPU frame. No browser/server/hardware/device/model/AWS command, reviewer child, stage, commit, push or peer message. No claim of installed acceptance. Parent owns full suite, coherent supplier pin, assembly build and fresh actual-artifact review.

Next real check:467 repins the supplier, runs real webcam admin DailyMix Flow/Boxing switching, captures full frame/art/label bounds in the actual viewport and current lane, and confirms no high clipping; repeat VR with native score HUD visible to confirm unchanged clearance and no double lane yaw. Review both actual videos with a new reviewer. If flat still clips, inspect the actual camera/FOV/viewport before further anchor changes. Parent should update docs/decisions/transition-signs-v6.md line51 to qualify10*scale as XR-only and document flat4.25*scale; that document is outside this worker's allowed source files.
