# Single-arm Boxing shields — assembly 4hx67.1

Renderer slice of assembly `.plans/2026-12-28-left-webcam.md`. Assembly owner 4e2252c4 controls judgement, pins, desktop and IWER checks and review. Ready for assembly integration and visual review. README documents the frame fields. Source checks passed: both crossed hands across all three Boxing presentations, active hit word and bonk before and after cull, and default paired bonks. Compared 72 serialized models (paired Boxing and Flow, pending/hit/miss) byte-for-byte to 2dcd3a6d. Full `npm run check:renderer` passed including lane pitch; the checkout lacked sibling analysis and environment fixtures, so the unmodified suite ran in a temporary local layout pointing at this source, early28b, contracts, UI and the canonical environment repo. No new design.

## Diagnosis on 2dcd3a6d

Problem: show only the selected hand and its feedback, even after target removal.
Observed symptom: building boxing_collider at beat 1000 with a right guard [6,5] yields left +0.5 and right −0.5. A right bonk spawned at −0.5 without the target yields left −1 and right 0, not one right at −0.5.
Root cause: targetPositions preserves the pair; the icon mapper always draws both, the word uses their midpoint, and aftermathObjects always emits two offsets. Webcam depth cues accept either wrist for any guard.
Evidence: reproduced directly in buildGameplaySceneModel. The two distinct roles precede material tint and lane pitch, ruling out both as causes. Assembly also currently emits both, but changing only that field cannot select one spawn.
Failed approaches: none attempted here.
Verification test: compare each hand against its exact member of a crossed pair, check the hit word and bonk before/after cull, and retain legacy pair behavior.
Corrective action: select by authored index for Boxing live targets and carry an explicit activeGuardOnly marker on single-shield bonks with actual shield spawn.
Related files/components: gameplay-scene-model.js, validate-w1c-features.js, README.
Remaining uncertainty: assembly must supply matching spawn coordinates and verify the actual build.
