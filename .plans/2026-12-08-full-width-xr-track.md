# Keep the XR track physically 2.52 metres wide

Source implementation and checks complete19:53 ET. Owner: Lead a2f85f1b; Bead aerobeat-web-renderer-2ap. Approved Lead467/C4 exact source coordination19:48 ET. Current review/014-quest-ar-c19 branch, initial HEAD1ba2738 (f1 runtime). Parent assembly lane aerobeat-web-assembly-v45d5/fz8cg owns new supplier pin intake and genuine final installed four-world XR captures.

## Change
The native track is4.2 world units (WU). Flow uses.6m/cell, so renders2.52m. Real Boxing1.7m arm span uses.425m/cell and previously rendered1.785m. Pre-Aqua8087 and f1 scene-model geometry are identical; Aqua causation is unproven.

Only xrTrackJoinGeometry/addTrack and their call in src/gameplay-scene-model.js change: XR width is2.52m×rig.scale WU, and only the track GLB X axis scales by that width/4.2. Flat/webcam remain unchanged. Floor Y/near Z/radius/platform dimensions, poses, genuine calibration and target coordinates/scales/rules remain unchanged. No facade changes; the shadow receiver retains native width and follows track depth. This is the expressly approved two-source-file slice, not a shadow-renderer redesign.

## Source validation
- Existing scripts/validate-renderer-facade.js PASS, including native Flow.6 and Boxing1.7/4=.425 cases at multiple shoulder heights and both zero/raised floor tops. Actual model track X×authored4.2WU/rig.scale is2.52m; Y/Z scales, endpoints, cap clearance and nontrack actors are unchanged. Native pre-fix Boxing mesh width is1.785m.
- node scripts/validate-gameplay-assets.js; validate-boxing-obstacle-shapes.js; validate-gameplay-lane-frame.js PASS. Real pinned asset bounds and native lane transforms retained.
- npm run check:types; check:jsdoc; check:imports; check:components PASS. Final facade rerun and git diff --check PASS. No browser/console/full npm check/server/build/publication.
- Assembly job1076 uses AEROBEAT_RENDERER_SOURCE_URL=file:///home/derrick/.dsh/projects/aerobeat/.mixed-engine-renderer/src/index.js with node --test test/integration-theme-gameplay.test.js test/theme-kit-gameplay.test.js test/xr-equipment-source.test.js:46/46 PASS. This checks the real supplier source and indexed GLB without changing pins/snapshots. Default test resolution still checks the parent's actually pinned supplier after intake.
- Across all4 real manifest startups, indexed glass spans approximately±2.1WU in Flow and±2.964706WU in Boxing:2.52m in both. Actual outer note envelope±1.890000016WU and authored full/side obstacle edges±1.97WU fit. No target edits/clamp/shrink. Aqua/Aero glass remains1mm above reference water and below the.012m platform; other floor geometry is unchanged.

## Handoff
Commit/push explicit owned source, existing regression, README and this plan on the current branch; exact final metadata is in Bead2ap and the parent report. Parent repins f1 to the new runtime commit, refreshes existing snapshots through its normal intake, reruns default assembly checks, then builds/captures actual all4 worlds. No installed or physical Quest acceptance claimed here. Native source acceptance remains with Lead a2f85f1b-3ef5-4d89-8cb9-7484f47828c9 rows track-full-metric-width and track-target-lateral-extents.
