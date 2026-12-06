# Let shared UI replace native feedback words

Status: source implementation and focused checks COMPLETE; ready for Root integration. Publish this source-ready snapshot on review/014-feedback-text-c19 and record its exact pin in Bead2z70j and the467/C4 handoff. Actual composed acceptance is external. C4 GO December 6 at04:08 and04:10 ET. Bead aerobeat-web-assembly-2z70j, in_progress/C19. Coordinator pico/session-43415b9f-d800-4133-977e-393b093a76a8; integration owner4672642e-3b18-4eaa-b364-1df9269fb221.

## Outcome and next check

Add public per-instance `setFeedbackTextVisible(boolean)`, default true. False immediately hides the existing Great/Good/Almost/Miss glyph entities, including a paused scene, and prevents new word staging. True restores the latest staged frame's words without advancing time or restaging other objects. Keep judgements, model feedback, notes, equipment, removal/flash/aftermath, hazards, floor and all clocks unchanged. Invalid non-booleans reject atomically.

Source: isolated .boxing-field-renderer-c19, clean HEAD69a3d2525d9b1cbb202af74ded48dc46c43513aa, a plan-only child of runtime295b857b3d81cd5c38d3011af3eeb1dd956a600c. Publish a normal fast-forward successor on a review ref, no force. Do not edit Root or themes. Pair final Aero8e615775d094bc0119dba96853f1e29930ecc390 / Aqua276a1ef67b7a1e0381caea46b9bc68a0d8100a29 through Integration's ordinary supplier intake.

Next passing check: focused existing facade regression exercises default-visible words, paused hide/restore, hidden-frame staging suppression/latest-frame restore, empty/cleared scenes, instance isolation, and malformed values. Then relevant source checks (types/JSDoc/imports/components and all18renderer/model validators). Update README, review diff, commit/push/verify pin, hand to467/C4. No browser authorized: Root's SparkA window is active; no concurrent browser or new hardware claim. Actual composed shared-UI NoOldUI proof belongs to Root, not these source tests. Existing required VR field rows remain pending and unchanged. This is one additive presentation capability; no new matrix or proof framework. ui_fidelity is not declared for this source-only visibility API; replacement shared UI/art remains Root-owned.

## Diagnosis before code

Observed failure: Rootfuture8 actual sharedkit Playing can hide the native HUD and old signs through public APIs, but Great/Good/Almost/Miss remain as separate world `kind="feedback"` glyph entities. Expected: assembly can replace only the words, with no duplicate native text or gameplay changes.

Path: renderGameplayFrame* → renderGameplayScene → buildGameplaySceneModel → updateSceneObjects → acquireFeedbackEntity → pooled root/quad and glyph texture. updateSceneObjects stages every feedback object unconditionally; there is no presentation-only visibility flag. setXrHud(null) affects a different pool. Root's public-API gap plus this direct source path establishes the cause. An alternative model-generation bug does not explain the absence of the public toggle. No failed code fixes were attempted.

Minimal reproduction: stage a judged target's feedback, pause without submitting another frame, then request public word suppression. Before this patch there is no supported request. Verification: the new setter must disable that actual pooled root without another gameplay frame, and hidden updates must not call acquireFeedbackEntity or create text textures. Restore must use the latest frame, not resurrect old words after a clear.

Minimal correction: one default-visible setting, cache only the current frame's word staging records for paused restoration, gate only the feedback branch, and clear those records with scene/pool teardown. Request a redraw without a gameplay tick. Source tests can cover entity state and calls without a browser; the actual composed text replacement remains an explicit Root proof gap.

Problem: no public native feedback-word visibility control.
Evidence: renderer-facade.js updateSceneObjects feedback branch and acquireFeedbackEntity; Root actualfuture8 report.
Failed approaches: none; do not hide/remove targets or mutate judgement.
Corrective action: additive default-visible setter and feedback-only stage gate.
Remaining uncertainty: actual composed shared84px text and zero old glyphs need Root's coordinated browser check.

## Tasks

1. DONE — confirm authority, clean source and exact staging path; claim Bead.
2. DONE — minimal public setter and focused facade regression. Immediate paused hide/restore, latest hidden frame, staging gate, instance isolation, clear/teardown and unchanged model/clocks pass directly in the existing facade validator. Cached draw order preserves nonword ordering. New idle pool glyphs start disabled, so prewarming cannot leak text while visibility is off.
3. DONE — README updated and production diff reviewed. Final complete source suite bash-1753 PASS/exit0, collected: types/JSDoc/imports/components, all18renderer/model validators, direct asset validation and diff whitespace. Types/JSDoc also passed bash-1750, collected. Initial bash-1751 failed fixture setup (gameplayRoot is a getter); the direct focused rerun then identified the unattached Entity hierarchy. Both fixture mistakes were corrected using the actual lane root and Application-equivalent active hierarchy, confirmed by a native Entity probe. No production fix was needed for those test setup failures. All finished jobs were collected; no browser was launched.
4. HANDOFF — publish only the four owned paths (facade, existing validator, README and this plan) on review/014-feedback-text-c19. Record the exact successor commit/tree in Bead2z70j and send467/C4 the public contract and passing source results. Source-ready, not browser/installed acceptance. Integration's next real check is ordinary three-supplier intake plus sharedkit Playing: new shared text visible, zero old world words, paused false/true behavior, and unchanged note/equipment/effect/floor behavior. No extra renderer art loop, hardware claim or proof framework.
