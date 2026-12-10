# Ghost layered textured body with recorded-motion retargeting

## Decision and next check

Derrick approved this renderer lane on December 10 at 06:48 ET, in parallel with the asset cleanup (C4 assignment). It closes the runtime gaps named in the assembly plan `.ghosts-runtime-candidate/.plans/2026-12-09-meshy-avatar-inspection.md` ("Runtime work that asset cleanup alone cannot solve"). Real cleaned assets arrive later from the asset Lead; this lane starts from a small synthetic Blender fixture.

**Next check:** synthetic fixture imports through the new layered path, unit tests pass, then a real browser/IWER video on spark-a shows a textured clothed ghost performing a recorded capture.

## Ownership

- Worktree: `/home/derrick/.dsh/projects/aerobeat/.ghosts-renderer`, detached at `1a45a042`; push to `origin ghosts-7s3p-renderer-eaf4d05`.
- Bead: `aerobeat-web-assembly-77urm` (assembly ledger). Task Lead pico/session-982755c7-296a-45c3-b172-a864fce56e39. Coordinator C4 pico/session-43415b9f-d800-4133-977e-393b093a76a8.
- Acceptance rows: native `acceptance_tracker` on the Lead session, keys `layered.*`.
- Hardware: spark-a claim `9d6d3c88` (C4), CPUs 0–7 only; Integration 467 uses 8–15. No browsers or Blender on pico.
- Non-goals: game default, publication, wardrobe UI, DLC, cloth physics, body customization. Integration 467 adopts later.

## Contract (new, additive)

- Base body GLB: `asset.extras.aerobeatRig: "standard-v1"`, canonical 31-joint `jointOrder` from `design/ghosts/evidence/round6-standard-001/contract-005/rig-contract.json`; one skinned primitive with POSITION/NORMAL/TEXCOORD_0/JOINTS_0/WEIGHTS_0, optional TANGENT ignored; one material with optional embedded baseColor (sRGB), normal and metallicRoughness (linear) PNG/JPEG textures. Coverage groups: `mesh.extras.aerobeatCoverage: {groupName: accessorIndex}` where each accessor is a SCALAR unsigned list of base triangle indices.
- Garment GLB: same rig marker, one skinned primitive, its own skin whose joints are matched to the base **by canonical name**; rest/inverse binds must match the base within tolerance. `asset.extras.aerobeatGarment: {slot:'shirt'|'shorts'|'shoes', covers:[groupName...]}`.
- Runtime: one shared 31-joint palette computed once per frame, up to 4 body/garment draws (body + 3 slots), no duplicate skeleton. Covered base triangles are removed from the body index buffer only when the outfit changes; nude master streams are retained.
- Material: `textured` style (PBR-ish lit with maps) added beside existing `shader`/`particles`/`mesh` ghost styles.
- Motion: with no explicit authored clip, the standard rig is retargeted every frame from the existing inferred body solve (raw recorded head + wrist anchors/orientations, inferred torso/legs). `setBodyPose('Flow'|'Boxing')` remains the explicit authored fallback.
- Low-tier budgets (exported constant, checked by the layered importer helper): body 4,000, shirt 800, shorts 600, shoes 500 triangles; ≤4 body/clothing draws per view.

## Finite delivery

1. Synthetic Blender fixture on spark-a (pinned Blender copied from spark-b): base + shirt + shorts + shoes GLBs with 31 joints, UVs, three small maps, coverage groups. Source script under `scripts/blender/`, outputs under `test/fixtures/ghost-layered/`.
2. Layered importer + render + textured material with Node/NullGraphicsDevice tests.
3. Retargeting module wired into the actor, clip fallback retained, tests.
4. Integration on actor (`setLayeredBody`, `describe()` draw/triangle diagnostics) and README/decision doc.
5. Real browser + IWER video on spark-a, replaying a genuine recorded capture (decoded to frames on pico with the assembly parser). Commit/push, close or update Bead, report to C4.

## Decisions

- Side mapping: contract-005 rests `Left*` at +X facing −Z. The recorded `left_wrist` sits at presentation −X, so it drives the −X chain (`Right*`). The rig is not yawed 180°.
- Arms and legs use fixed-length two-bone IK on the rig's own bone lengths. The inferred elbow and knee points only choose the bend plane. Unreachable targets leave a gap instead of stretching a bone.
- A garment's skin must reuse the base's rest skeleton: its inverse binds must equal the base's within 1e-4.

## Status

- 2026-12-10 07:10 — plan written; Bead claimed; workers launched.
- 2026-12-10 07:50 — steps 1–5 done on the synthetic fixture.
  - The full `check:renderer` and `check:types` pass, including new layered (17) and retarget (11) cases.
  - A real Brave/Chromium run with IWER Quest 2 on spark-a (CPUs 0–7) replayed the genuine XR Flow/Boxing captures. It ran flat and in XR, with 4 body/clothing draws, 1,662 visible triangles, 12 decoded maps and `recorded-retarget` pose. It produced a 36.7 s video and stills in `docs/evidence/ghost-layered-001/`.
  - **Remaining:** import the real cleaned assets when the asset Lead (Bead 4s8b4) delivers them; Integration 467 adopts later.
- 2026-12-10 08:13 — raw Meshy smoke test (6934f61, 1f82e70). Derrick's raw male body was decimated to 3,800 triangles, given 1024² JPEG/PNG maps, auto-weighted onto the contract rig, and run through the same path.
  - The importer accepted it, and the flat and IWER runs had 0 errors. Evidence: `docs/evidence/ghost-layered-meshy-autofit-001/`.
  - No renderer defect appeared with real texture formats. The rough elbows, wrists and hand-to-glove offset are fit and weight problems for the asset lane, not renderer bugs.
  - The fixture GLB writer now labels JPEG maps correctly. The asset lane can reuse its postprocess, which sets the coverage and garment extras.
  - Still waiting for the cleaned assets from 4s8b4.
- 2026-12-10 09:23 — checkpoint before the pico DSH restart.
  - Derrick (08:17, via C4) said the skeleton is forced into broken poses. The diagnosis is in `docs/decisions/2026-12-10-ghost-retarget-stance-findings.md`: legacy-proportion pelvis and floor give a constant 52° knee, elbow poles flare sideways, and there are no joint limits.
  - A stance fix (rig-proportion body, anatomical poles, joint limits) is IN PROGRESS by worker 26cde8ce. `src/ghost-retarget.js` is uncommitted and partial.
  - **Resume:** collect the worker result, or redo per the findings doc. Then run `node scripts/_diag2.mjs` before/after, check:renderer, and a spark-a video rerun; commit, push and report to C4.
- 2026-12-10 10:33 — checkpoint before the 10:45 restart. Stance fix, reach mapping and real meshy-remesh-001 sets are all pushed (ef04397).
  - Evidence: `docs/evidence/ghost-layered-meshy001-*`.
  - Waiting on the asset fixes listed in the 09:49 message to session-586efecf: shirt leg weights, boxy shorts, male shirt colour, grip/fist morphs, normal maps, measured eye Y. Then rerun the capture with `AEROBEAT_GHOST_FIXTURES`, `AEROBEAT_GHOST_BASE` and `AEROBEAT_GHOST_GARMENTS`.
