# Approved knee meshes in real gameplay

Status: renderer source ready for parent integration. Lane of `aerobeat-web-assembly-cj4yw.13`; parent owns genuine import, package/build provenance and Spark QA. Source is the fresh detached worktree `/home/derrick/.dsh/projects/aerobeat/.knee-approved-renderer-c19`, based on exact upper-body commit `0d254f1e306749264dc2c4f29c72c51010363dcf`. No commit, push, browser, remote, release or SDK changes.

## Delivered and next executable step

The existing upper-body frame seam now draws the exact approved ring, starburst and C1 GLBs through native loading, prewarming, pooling and Gameplay Targets layer. Helpers remain the sole phase, cue-position and measured-progress authority. Selected-hand and Seated semantics are unchanged. Source camera/FOV, ordinary targets, judgement, timing, calibration and spawn/lookahead were not changed.

Parent: package/repin this exact source through the legitimate assembly process; run the exact npm pack inventory gate with the parent's authorized environment. Then normally build and check real in-browser imported knee sequences and scored native input in BOTH Flow and Boxing. No source test establishes actual-build visual fidelity or human acceptance.

Design truth: source `dcad70e416c9e443221971c0fd7bb043ff272272`, approved Dec 4 18:25 ET; actual GLBs/media in assembly `review/knee-strike-models`. Geometry and native fill/outline tokens are preserved. Rings/endpoints use native .70-unit envelope and noteScaleFactor, not legacy targetSize. The former small measured-progress circle is now a small approved ring at the same supplied position. C1 stream uses its original 21 beads/hand, mapped to the calibrated polyline with authored lateral deviation, without mesh stretching. Exact hashes/bytes are asserted in the existing asset validator. Historical asset releases/pins are unchanged.

## Diagnosed failures before repair

### Observed failure and expected behavior

The installed upper-body seam emitted guard shields, hover-shell endpoints and primitive segments, all at Z=.45. Approved art requires actual rings/starbursts/C1 at ordinary target contact Z=0. Earlier instruction incorrectly named unrelated main as the source; the later explicit correction names actual upper-body 0d254f1. No upper-body transplant belongs in main.

### Execution path and cause

Assembly passes snapshot `{eventId,trails,view}` to the renderer. Runtime construction supplies calibrated judge XY; shared view supplies cue and actual progress. `kneeHandPresentationPoint` correctly calls `judgeToPresentationPoint` (X minus 1.5, Y unchanged), but previously overwrote Z with .45. Ordinary timestamp contact is Z=0. Review R2 removed the extra .45 because the XR rig already supplies physical hit-plane distance. The hardcoded renderer offset, not calibration/FOV, caused the depth mismatch.

Native approved GLBs do not encode unlit materials. The approved review explicitly sets unlit fill/outline styling; production now applies the same unlit adaptation through `applyAssetAppearance`, retaining native structural colours and hand fill emission .32. Existing default parser lighting alone would not match the approved style.

### Alternatives and previous approaches

No camera, calibration or timing defect was demonstrated; none changed. Paired old-shield raster bias was specific to overlapping shield faces and is removed with those shields, not carried into the new art. No new security/provenance machinery or parallel renderer was added.

### Verification

Focused knee regression tests exact supplied XY and contact Z0, exact identities/native scale, both modes, singleton left/right, Seated parity, measured progress, synchronous loss/absence, duplicate legacy removal, malformed records, actual authored C1 nodes and repeat pooled remapping. It also exercises production native material adaptation and Gameplay Targets layer selection on PlayCanvas entities without a GPU.

Actual checks: `check:types`, full `check:renderer`, `check:jsdoc`, `check:imports`, `check:components`, `check:console`, asset sync/provenance and `validate-gameplay-assets` passed. Final `check:types` and full `check:renderer` rerun after material/prewarm edits both passed (Dec 4 18:55 ET); `git diff --check` passed. No browser/build/installed acceptance in this worker.

Exact npm pack validator was attempted by asset worker and denied writing `/home/derrick/.npm/_cacache/tmp` (EROFS/sandbox); no retry, cache workaround, escalation or bypass. Parent must execute that gate in its legitimate package environment. This package has no separate build command; parent owns the actual normal assembled build.

During art-only transfer a missing main-era HUD context option was accidentally carried across; existing facade regression caught it. Baseline frozen source passed. The accidental delta was removed by restoring the exact 0d254f1 HUD helper; full renderer suite then passed. No change remains to that helper/test.

### Remaining uncertainty and actual QA boundary

The approved static composition uses middle top slots at an explicit reference; current runtime helper instead supplies actual calibrated pickup locations. This lane preserves judged XY rather than shifting drawings to static art slots. Parent must inspect actual calibrated placement and disclose reference differences; no SDK change is authorized by this source lane. Actual visibility/occlusion, scored genuine imported sequences and human comfort remain QA, not inferred from source.

## Source isolation and handoff

Fresh source has only README, this plan, three new GLBs, gameplay-assets/scene-model/facade and three corresponding existing validators changed. Worker `36715203-0238-4c6b-851f-c15aa07650c2` packaged exact assets and checked asset gates; finished.

Original frozen `/home/derrick/.dsh/projects/aerobeat/.knee-private-review-c19/build/aerobeat-web-renderer` remains clean at 0d254f1. Main `/home/derrick/.dsh/projects/aerobeat/aerobeat-web-renderer` retains partial edits from the first instruction, intentionally not reset/reverted after the explicit no-reverts correction. Parent must NOT consume main. Its known dirty paths are scripts/validate-boxing-height-world-y.js, scripts/validate-gameplay-assets.js, scripts/validate-knee-visuals.js, scripts/validate-pack-inventory.js, src/gameplay-assets.js, src/gameplay-scene-model.js, src/renderer-facade.js, this plan and assets/knee-strike/. No unrelated main work existed before this lane; no commits or branch changes occurred.

Concrete avoidable complexity encountered: native staging is one very long compressed statement, making unrelated source drift hard to spot. A small separately planned formatting-only follow-up would improve reviewability without changing architecture; not expanded here.
