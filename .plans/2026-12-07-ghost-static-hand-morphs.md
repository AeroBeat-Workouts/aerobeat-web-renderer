# Ghost static hand shapes within the existing rig

## Decision and next check

C4 approved this bounded renderer change on December7 at13:58ET. The current character has31 joints and no finger chains. Adding finger bones would exceed its32-matrix renderer limit. Keep that limit and add only two static hand blend shapes: `grip` for Flow and `fist` for Boxing. Neutral remains open.

The actual importer rejects morph targets, and the custom Ghost vertex-buffer/shader path does not use PlayCanvas's generic morph support. Therefore import the two dense POSITION/NORMAL delta streams and resolve them on mode changes before the existing GPU bone skin. Do not build a generic morph system or change the shader palette, rig, rest transforms, weights or legacy assets.

**Next check:** review/checkpoint the source, import the newly authored003 pair, then run the single actual production003 build and functional QA. Source checks alone are not GPU or art acceptance.

## Ownership

- Owning worktree: `/home/derrick/.dsh/projects/aerobeat/.ghosts-renderer`, detached baseline `453d94aa162b4b3a16f3b3922e8787877b3d6082`. Keep this branch; push completed work to `ghosts-7s3p-renderer-eaf4d05`.
- Renderer Bead: `aerobeat-web-renderer-cw5`, implementer9f783ec9-d444-4e3c-babd-1143554c887b.
- Integration lane: assembly `aerobeat-web-assembly-yddvd.12.2`, under Lead pico/session-ac7c7ec8-461f-4036-a216-16f142311665. C4 is pico/session-43415b9f-d800-4133-977e-393b093a76a8.
- Parent plan: assembly `.plans/2026-12-06-ghosts-round7-reference-first.md`. The original38-row acceptance record remains in that Lead's native tracker; do not duplicate or weaken it here.

## Finite delivery

1. Implement optional standard-v1 targets with exact names `grip`/`fist`, dense float32 VEC3 POSITION/NORMAL deltas, matched counts and zero initial weights. Retain all existing rig/import checks.
2. Resolve base+delta and normalized normals only on mode changes. Upload the same selected surface to triangle and point buffers; update CPU bounds. Neutral restores the original streams. Preserve the32-matrix GPU skin and no-morph behavior.
3. Run existing renderer/type/JSDoc checks and focused import/stream/mode-reset regressions. Worker reports the full renderer/type/JSDoc checks passed. Parent independently ran `node scripts/validate-ghost-standard-skin.js` (38PASS, including explicit neutral authority under changing live modes) and `node scripts/validate-ghost-import.js` (32PASS), then diff-check PASS. An initial parent invocation used a nonexistent `validate-ghost-body-import.js` path; it failed before that check and was corrected to the existing legacy script, with no product change or test waiver. NullGraphicsDevice readbacks are not real GPU proof.
4. Pin the actual SDK commit in the one new assembly production build. Inspect all24 actual body views and desktop/mobile; verify actual GPU stream parity and per-mode weights using the existing review boundary. Then run ONE unchanged original comparison and stop for Derrick. Do not alter the original scorer, masks, camera or0.90 targets.
5. Document the actual result here and in the README, close the finite execution Bead only when its product check is done, and commit/push explicit owned files. Keep failed visual targets and any missing evidence explicit. No publication, default swap, recorded-retarget or Quest approval is implied.

The existing assembly resource sampler has a demonstrated late-sampling defect. Its small launch-order repair stays in the assembly lane; this renderer change does not introduce a new proof system.
