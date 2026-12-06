# Renderer adopts shared V6 transition signs

Status: source validated; review publication and Integration handoff.
Approval: C4, December 6, 2026, 18:28 ET.
Owner: C19, session-c19cd218-3f85-4a64-bfcb-ac617b1fc6bc.
Coordinator: pico/session-43415b9f-d800-4133-977e-393b093a76a8.
Bead: aerobeat-web-assembly-cyhfy (assembly ledger).
Baseline: renderer1fd68545d039653654711e3b92f9d03d545871a3.
Supplier: Lead92, web-ui-zrd; final published UIe4f9bcb2c2887aa76c14c3a10b8b9158eee5640e, tree81d5cd5cca22ffbce6b29d639142eb4a36fc95a4.
Review branch: review/014-shared-transition-signs-c19.
Goal cap: Maximum safe integer.

## Decision and next check

Renderer now consumes only the engine-free `@aerobeat/web-ui/transition-signs` leaf. Publish the validated review successor, verify remote and clean status, then give its exact commit/tree and supplier pin to Integration467/C4. Combined next-build visual acceptance remains theirs. Do not resume paused71, change immutable17, or change the existing world-sign placement.

## Scope and result

The UI leaf owns the single art implementation, pure cue model and four-prism frame recipe. Old renderer art/model paths preserve exactly their old named exports and type aliases through compatibility re-exports. The native adapter creates a PlayCanvas mesh and uploads shared xyz positions and already-linear rgba colors. No second gamma conversion, duplicated paths/model, web-ui root import, new control or gameplay change remains.

Materials, textures, placement, clock sampling and lifecycle are unchanged. The original SVG files are not touched. README and the existing V6 decision document explain ownership and the unchanged contract. Package metadata adds the UI file dependency. Normal offline npm install regenerated the lock and corrected its previously missing already-declared gameplay dependency metadata. No new package manager or global install was used.

## Tasks

1. COMPLETE — confirmed clean approved baseline, claimed Bead and verified supplier pin locally and on origin/main. Existing source and full renderer baselines passed.
2. COMPLETE — compatibility exports, thin native mesh and package/lock metadata implemented in the owning renderer source.
3. COMPLETE — focused worker e9014a1a adapted only the existing source validator. Parent verified its diff and focused results. Actual renderer build and final suite passed. No extra framework or permanent Git-history dependency was added.
4. PUBLICATION — stage only owned files, commit/push the named review branch, remote readback, close producer Bead and send exact paired pins/results to467/C4/92. Archive this plan with the source commit. Installed/composed acceptance remains external, not silently waived.

## Validation

- Baseline2081: cue model1515 exact V6 poses and source art/palette/labels/placement/lifecycle/color regression PASS. Baseline2082: types and18renderer validators PASS.
- Normal install2085 and npm ls PASS; UI's renderer dependency resolves through ordinary local-file metadata. Its types step exposed supplier TS2308 duplicate TransitionCueTheme. Lead92 fixed the leaf with explicit frame-function exports; corrected published pin above was read back from origin/main. No type check was weakened.
- Worker one-time original1fd private frameMesh comparison: exact every-position/triangle order and GPU Float32 rgba for Aqua3408/Winter240/NewYear144 vertices (3792 total). Report-only original comparison; permanent validator is portable.
- Parent final2094: check:types, focused cue model/source validators, JSDoc, imports, components, all18 check:renderer validators and git diff --check PASS. Focused source checks preserve exact legacy export-name sets/leaf identities, native adapter geometry, independent all-theme final-tint linear/display-byte expectations, raw artwork strings and all old placement/lifecycle assertions.
- Actual renderer Vite library build2090 and final2095: consumes src/index.js and normal installed dependencies. UI graph contains only transition-signs, art, cue-model and frame modules; no UI root or runtime cycle. Output retained at ignored .tmp/shared-sign-consumer-build/renderer.js. PlayCanvas emitted browser-externalized node:worker_threads warnings for its workers; build succeeded, not browser acceptance.
- No browser/server/hardware run or release by C19. Lead92 reports its own real built browser QA separately; this does not replace Integration's actual combined world-scene check.

## Fidelity and external acceptance

No design change. Approved design truth stays V6 at assembly8a155b34addeed0f83d73dd136da327bb2fb1fff, `.plans/mockups/transition-cue-v6.html`, revision6. Existing renderer docs/decisions/transition-signs-v6.md retains token and world-projection notes. All five labels and native SVG curves, three palettes, frame triangles/tints and1515 poses remain exact. Flat0.8/4.25 and XR1/10 anchors, depth/time and ink reuse remain unchanged.

Existing assembly acceptance tracker and required golden/functionality rows stay with C4; no denominator, screenshot, build evidence or fidelity requirement changed by this source slice. Actual composed screenshots/token comparisons/diffs and human/headset acceptance remain Integration467-owned. Source comparisons and the library build are not a new visual verdict. No unrelated follow-up or demonstrated remaining source defect was found in this bounded slice.
