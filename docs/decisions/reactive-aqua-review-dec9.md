# Aqua reactive review — Dec9

C19's renderer and owning Aqua slice is complete and ready for host integration. The actual source build and local flat/stereo review passed. These clips are for Derrick's motion and sound review, not a physical Quest or installed Settings acceptance claim.

## Source and ownership

- Renderer sampler: `review/014-quest-ar-c19` at `417f87a` (this documentation/fixture commit follows it). Public API and host contract: `docs/decisions/theme-music-signal.md`.
- Aqua: owning `aerobeat-theme-frutiger-aqua` main at `8cfdce6`. Existing floating shapes get bounded beat response and glass lift. Optional quiet pop audio helper is exported by the same package.
- Host integration:467 owns persisted **Reactive theme**, defaultON, the authoritative audio-clock feed, correct current/prepared-next analysis retention and the optional pop callback. Mock Settings813 and other themes are separate owners. No dirty host files were touched.
- Bead `aerobeat-web-assembly-zekyw`; parent plan `.plans/2026-12-09-reactive-theme-aqua.md`.

## Open the local videos

All are retained on Pico under `/home/derrick/.dsh/projects/aerobeat/.mixed-engine-renderer/.tmp/reactive-aqua/`:

- `aqua-flat-on.webm`
- `aqua-flat-off.webm`
- `aqua-vr-stereo-on.webm`
- `aqua-vr-stereo-off.webm`

Each is about16seconds,1280×720, VP8 video plus one Opus stereo music/pop mix. Both XR eyes come from the actual native framebuffer: left and right640×720 viewports. The athlete remains at the standing point and turns90degrees toward existing side scenery; Aqua intentionally leaves north clear for menus. No scene objects were moved to make the recordings.

The clips use genuine retained6b55 **The Wall**, canonical Hard timing at172BPM/4-4, original audio with no lead/gain edits, and aligned existing acoustic analysis. The interval96–112s includes the analyzed drop near101.5s. There is no invented song clock, acoustic detector or verse/chorus label. The original source's decoded peaks exceeded unity, so the review uses ordinary media volume50%; original audio bytes and chart alignment stay unchanged.

A quiet bubble interaction occurs about4seconds into each recording. The review fixture invokes a real registered successful bubble-interaction callback. It does not claim actual hand/picking acceptance. Reactive OFF restores the new draw response only; original ambient floating/spinning/water animation and interaction sounds remain, as designed. Pop taste and perceptibility still need Derrick's review.

**Keep these recordings and song files local. Do not publish or redistribute them.** No archive fetch or public upload occurred.

## Actual final verification

Final R7 runner returned `pass-local-harness` with empty warning/error console. The Vite build transformed64modules and produced `reactive-aqua-BretT0Ge.js`. Retained raw result: `.tmp/reactive-aqua/result.json`; each clip has `-samples.json` and an actual `-middle.png` still. Parent visually inspected the final flat and both-eye stills.

- Real ON sampling observes beat impulses and acoustic section/drop crossings; every OFF sample has zero impulses.
- Each recording actually decodes to non-silent stereo48kHz audio. RMS was0.2478–0.2481; peaks0.6832–0.7288, below unity. One successful quiet pop was scheduled per clip; mute and volume0 each refused new sound in the actual running browser context.
- Sampler p95 about0.1ms; whole owning Aqua environment update p95 about0.2ms on software-rendered Spark-c. Actual max draws match ON/OFF:9flat and28stereo. The normal Aqua regression also retains20meshinstances,26890submitted mesh triangles including disabled burst pool, four shape batches,28shapes and23spin handles.
- Capture delivered144–148frames per clip (about9fps); this software readback/encoding rate is **not** the app's rendering rate or a Quest performance result.
- Normal renderer types/JSDoc/import/component/full-renderer checks passed. All six normal Aqua checks passed, including real null-device transform/material/resource and optional sound/callback regressions.
- Assigned Spark-c claim `f54952b6` only: effective CPUs8–15 and memory maximum8589934592bytes verified in the actual service cgroup. One browser, software rendering. After R7 the unit was inactive/dead and no owned browser/server remained. Coordinator owns the claim; C19 did not release it. Ghosts on0–7 and Spark-a were untouched.

## Remaining integration and acceptance

C4 should give467 the source pins and documented API. Retain acoustic analysis when `bundle.audioManifest.musicalAnalysis` arrives; current normal content snapshots otherwise omit it. Bind a new sampler to each song/package, use the actual audio clock, and mark forward seeks/restarts as discontinuities. Use a separate no-timing sampler for80BPM idle menus. Pass the persisted defaultON setting before the owning environment update.

For sound, provide the existing running AudioContext and master destination to `createAquaPopSound`; set `ctx.playThemePop` and dispose the helper on replacement. The host's master gain must govern active voices as well as new-play mute/volume getters. The theme never creates/resumes/closes a context.

Actual assembled host Settings persistence and song transitions, physical Quest tracking/compositor/performance, and subjective motion/sound approval were not exercised by this package harness. The historical C19 tracker rows remain untouched/stale; the four Dec9 scoped local-built rows pass, not an overall release percentage.
