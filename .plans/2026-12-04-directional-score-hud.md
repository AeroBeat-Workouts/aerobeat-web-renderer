# Keep the score HUD with the authored gameplay direction

## Approved assignment and observed failure

Continue Lead71's existing Mixed/directional assignment, assembly Bead `aerobeat-web-assembly-vzbl.15`. No new interface or design is proposed. The completed private typed check exposed a real remaining directional issue: actual clock10 image13 keeps the cue centred but clips most of the score HUD offscreen. Source proof: assembly6a8e84c5/renderer475a1167, run20261205T012440Z-3081908; retained image in the parent plan's `evidence/generated-typed-native-6a8e84c5/13-right-playing-gpu.png`. The narrower16-cue consumer task is complete and must not be reopened for more checks.

This worktree is clean at a9c97cd3, which differs from tested475a1167 only in the previous source-plan closure. Preserve frozenfb, public015 and other owners' worktrees. C4 received the completion and proposed next correction in message104931ba.

## Diagnosis before changes

`renderer-facade.js` applies the authoritative gameplay lane to native gameplayRoot with T(pivot)×Ry(yaw)×T(-pivot). The HUD instead lives under xr.rig at the unchanged metric pose(0,1.9,-1.6),90degreesX,width1metre. `syncXrHud` explicitly reparents it back to that rig. Assembly publishes HUD text only when its text key changes, so a heading change with Score0 cannot update it. Neither the headset nor scenery should move to compensate.

Read the existing XR/root placement and HUD/lane tests before choosing the smallest correction. The rig uses metres while the hosted gameplay world may use scaled world units. Do not blindly reparent and reuse metric coordinates. Prefer existing native transforms and hierarchy; avoid a second lane authority, new controls, frame clocks or a new abstraction. Preserve default physical HUD size/position at identity, correct pivot/scale at nonzero headings and existing loading/calibration/countdown/pause/results visibility. Preserve rig, camera, environment and committed body transforms.

## Execution

1. Commit/push this before-code checkpoint on existing review/mixed-engine-cues.
2. One bounded ordinary coder pass: smallest production HUD placement change plus a focused regression in existing source machinery. Use real PlayCanvas entity/matrix behavior where available. Exercise unchanged text while heading changes; identity/reset, both signs of yaw, nonzero pivot/scaled hosted world, and ordinary HUD lifecycle. No new framework, browser, hardware, assembly/producer or public changes in the worker.
3. Run relevant existing HUD/lane/source checks; document exact outcomes and any unavailable runner honestly. Update README placement wording only as needed. Commit/push coherent code after parent review.
4. Parent builds the actual affected coherent tuple and reuses the existing native16 machinery. The modified visual exists across all headings and mode cuts; actual captures at12,1,2,11,10 must keep the score HUD readable below the cue while body/world/input remain unchanged. Add the missing direct HUD-placement assertion to that existing check rather than another runner. Do not repeat unrelated backend, public-policy, physical, scoring or full-circle generation checks. Stop once the affected check passes.
5. Retain actual screenshots/result, report to C4 and close .15 only when actual behavior is corrected. Original six remain unpassed until their separate installed controls/scoring/results evidence exists.

## UI fidelity and boundaries

Design truth remains the approved V6 cue/HUD relation from assembly commit8a155b34addeed0f83d73dd136da327bb2fb1fff, with the unchanged same-world scene, exact source art/labels/colours and structural placement (native cue above HUD; prior approved gap6px). No new artwork, geometry, text, visible controls, theme or camera pose is authorized. Parent retains the actual screenshot/diff/metric/token-parity/residual artifact contract for any new fidelity verdict; source tests alone are not a fidelity pass. The existing published015 fidelity packet is not retagged as this candidate.

The prior first-GPU timeout is deferred .16/P3 and must not generate new gates or retries here unless it actually recurs. Knees/physical C19, default activation, backend generation, public deployment and a fabricated twelve-heading route are out of scope.

## Bounded source outcome — actual parent QA now complete

Coder started clean at checkpoint `f4ff2e15fb585cb99f0b830f57439ed516a8ee9f`; no Git writes. The HUD now shares `gameplayRoot`. Its original rig-metre pose is converted through the existing world/rig matrices before inheriting the lane transform. This preserves identity size/position in standalone and scaled hosted worlds. `setXrRig` refreshes that conversion when calibration changes; heading changes need no text publication or second heading authority.

One focused regression extends the existing native Entity/Mat4 lane check: unchanged Score0 across ±30/±60 degrees, nonzero pivot and rig yaw/scale, identity/reset, calibration refresh, existing HUD states, hide/end, hosted quad reuse under another rig and teardown. The existing canvas-upload fixture only gains its parent-coordinate boundaries. README placement wording is updated. No artwork, camera/world/body/input, theme, clock, API or public-build changes.

PASS: `validate-gameplay-lane-frame.js`, `validate-renderer-facade.js`, `validate-transition-sign-source.js`, and existing `check:types`, `check:jsdoc`, `check:imports`, `check:components`. Initial regression iterations exposed fixture-only omissions (inactive native root, missing camera projection fields, and an incorrect enabled-state expectation after entity destruction); those fixture expectations were corrected. Final checks pass without skips. No browser/build/hardware check was run or claimed.

Completed21:50ET Dec4: parent reviewed and pushed renderer88dab52, then built assembly42d57040 with this exact renderer and other13 frozen dependencies. Actual native16 direct HUD assertions pass at12/1/2/11/10; all16 raw GPU images retain the readable panel. Parent inspected all five headings, including the demonstrated clock10 defect. The run also passed7652 natural original-audio frames/end12/full lifecycle. Fresh same-host V6 fidelity passed the original40-PNG/40-token/diff/metric/residual contract, maximum ink difference0.048637% and6px baseline HUD clearance. All176 native-run and239 fidelity-run owned IDs/profiles/cgroups/listeners are gone; claim retained. Exact retained results are in the parent assembly-plan worktree `.plans/evidence/directional-score-hud-42d57040/README.md`. .15 is complete; stop its verification. No original-six/physical/full-scoring/full-circle installed acceptance or public change is claimed.
