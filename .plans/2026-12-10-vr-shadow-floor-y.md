# VR Boxing shadows: follow the real track height

Status: source repair and full source checks complete; ready for approved normal-build QA. Approved C4 Dec10.
Owner: C19; report to pico/session-43415b9f-d800-4133-977e-393b093a76a8.
Bead: aerobeat-web-renderer-1vh, claimed C19.
Source: review/014-quest-ar-c19@8f1c9c7127e6f2924fcaa9d14c1d4b82e3377934, clean. C4 approved this branch;467 independently confirmed currentHEAD/origin clean, no remaining build/device consumers and permission to repair without resetting later work.

## Diagnosis

Derrick reports VR Boxing notes/obstacles appear to float because their shadows do not align with the playfield. Actual native Entity reproduction: .4m cells and1.45m shoulders produce trackY=-2.6225WU, while receiver center stays-.88WU instead of-2.7025WU. It is .729m too high. The existing syncShadowReceiverToTrack adjusts width and depth but ignores vertical position. Existing validate-renderer-facade assertion337 explicitly requires that stale height across48 floor/calibration/mode combinations.

The track itself already follows the true floor. Actor/judgement calibration and the shared standing platform are not the demonstrated cause; preserve them. The pinned glass is .06WU thick; receiver top belongs .01WU below its bottom. Retain those constants, receiver thickness, lighting, layers, width, depth and all lifecycle rules. No previous repair was attempted in this assignment. Pre-fix full renderer npmtest PASS, demonstrating the stale test gap; independent actual receiver assertion FAILS with the error above.

## Bounded work

1. Complete: diagnose source, reproduce actual receiver error, confirm current branch owner and coordinate with f68/92 on common floor and360 preview.
2. Complete: actual trackY now drives receiver synchronization; height-only changes invalidate the early return. Replaced stale-height expectation across48 floor/shoulder/mode combinations, with height-only refresh and XR-to-flat restoration. Actor geometry, gap, thickness, lighting, lifecycle and all unrelated checks remain unchanged.
3. Source PASS; built check pending: full renderer npmtest PASS, including types, assets, exact pack and all renderer scripts. Extended the existing hosted theme/track fixture to measure native Flow and Boxing receiver tops and capture Boxing side view. Latest fixture syntax checked, but no successful browser run is claimed. The existing flat shadow regression was not reached.
4. Ready to commit/push source/tests/docs and send exact pin/results/gap to C4 and467. Root stays pinned8f until separate approved producer intake. No public release or hardware claim.

## Verification limits and next executable check

Pre-fix npmtest initially failed only because npm pack could not write outside-workspace npm cache. Retried the exact command with native approved wider access; full suite passed before and after the repair. Independent pre-fix native receiver assertion failed with the .729m error; new receiver regression now passes.

Two local browser attempts ended unsuccessfully: the older hosted fixture omitted the VR manager type required by the current renderer; after updating that mock, a mutable Flow scale vector was changed by the new Boxing render before serialization. Both fixture issues are corrected in source (explicit VR type and cloned snapshot). The latest fixture has not run. C19 learned of the newer goal167 restriction `no browser on pico` after launching these attempts, attempted cancellation of the last job (already finished), informed C4 and stopped all further browser work. No successful browser, physical XR, screenshot comparison or installed acceptance is claimed.

Next C4/467 approved window: run `node scripts/validate-gameplay-theme-browser.js && node scripts/validate-shadow-receiver-browser.js`; then consume this supplier in the normal host and inspect real VR Boxing note/obstacle shadows. Root remains pinned8f until approved intake. Test screenshots from failed attempts are diagnostic only, not updated goldens or acceptance evidence. All browser processes closed by the existing runner finally blocks; all shell jobs collected before handoff.

## Evidence and ownership

Owning session C19 acceptance row vr-shadow-floor-y. Source evidence first; local-built row requires actual browser screenshot/test. Installed acceptance remains external: consume new pin in normal build and check VR Boxing notes/obstacles with real shadow alignment. f68/92 own common platform diameter and theme clear corridors; no platform edits here. No changes to Ghost, target height, collider geometry, judgement policy, clock or previous obstacle repair.
