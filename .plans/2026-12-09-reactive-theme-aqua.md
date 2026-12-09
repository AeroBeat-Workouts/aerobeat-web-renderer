# Shared music signal and reactive Aqua

Status: APPROVED Dec9,2026 10:59 via C4; implementation starting.
Owner: C19 session-c19cd218-3f85-4a64-bfcb-ac617b1fc6bc.
Coordinator: pico/session-43415b9f-d800-4133-977e-393b093a76a8.
Bead: aerobeat-web-assembly-zekyw, claimed in assembly ledger .vr-height-dec3.
Renderer: .mixed-engine-renderer, current review/014-quest-ar-c19 at cleanf3cccc5. Preserve delivered AR and newer P0/calibration changes.

## Current decision and next check

Build the smallest shared read-only music signal from existing chart/analysis and caller-owned absolute song time; no FFT, score changes or new audio clock. Aqua is the first and only consumer changed. Next check: actual data/hook inspection pins the signal API and Aqua owning runtime module; then source tests and an actual built Aqua harness from a real chart. Deliver flat and VR stereo videos through clear beats and a drop, with reactive OFF comparison. Videos are for Derrick's approval, not automatic design acceptance.

## Approved split and boundaries

C4 clarified11:07: C19 owns shared signal in renderer and Aqua in its existing theme-kit/menu-themes pipeline repo, with a bounded worker. 467 owns actual host song-clock and persisted Settings wiring after its P0 work. 813 owns the mock Settings row labelled "Reactive theme", default ON. C19 delivers the API and a real-chart-driven Aqua harness/videos. Do not edit Aero or holiday themes; f68 owns Aero. Host wiring and final installed flow remain separate dependencies, not fabricated harness acceptance.

Signal provides beat phase and decaying pulse0..1, bar/downbeat, section energy and section-change. Menus without a song use idle tempo. Themes cannot mutate source data or drive transport. Toggle OFF provides flat/idle output and restores Aqua base appearance. Use only existing geometry with small transforms/material/uniform changes. Pause/seek/restart/song change must be deterministic and not replay stale section-change events.

## Work

1. COMPLETE — actual canonical timing and acoustic RMS/sections/drops pinned; API createThemeMusicSignal accepts timing/analysis and returns frozen sample frames. Actual host snapshots omit full analysis: 467 must capture it at existing bundle acquisition and bind the current/next package. Missing analysis stays null; no verse/chorus labels inferred. Bead claimed.
2. COMPLETE SOURCE — worker6e58 implemented renderer sampler/regression; parent exports and docs integrated. Worker6911 implemented only owning Aqua surroundings/shaders, tests and docs: maximum3%/3cm draw-only bop and bounded glass/edge uniform lift, reduced-motion suppression, immediate OFF, unchanged20 mesh instances/26890 submitted triangles/four shape batches. Normal source checks pass; no browser acceptance inferred.
3. IN PROGRESS — actual Vite build passed63modules; real6b55 audio/chart/analysis inputs extracted and bound, audioSHA256beb038528522b98dd48b8d8db456c5258093ac7047dec69590ed2010cf8835af, zero lead/gain edits. No download needed. R1 exposed external Playwright CJS export compatibility, fixed. R2 old harness failed to unwrap canonical package export entry, fixed. R3 real browser caught missing runtime-relative Aqua panorama/font assets, copied now. R4 running on Spark-c; source types/JSDoc/import/component/full renderer regression job244PASS. Actual standing menu/Aqua environment wrapper samples decoded HTMLAudio clock before owning update; native XR first-view guard added. No fake song clock or new host implementation.
4. IN PROGRESS — record standing flat and actual VR stereo16second clips around source96–112s/drop101.5s, ON/OFF, with decoded music. Videos remain candidates and local-only. Parent owns runner/media; child809 harness frozen. Final source pins, video paths and remaining host/device acceptance go to C4.

## Approved addition Dec9 11:34

Derrick requested a quiet soft bubble-pop sound that respects mute/volume and is included in the videos with audio. Choose interaction pops only, not constant beat-triggered noise. Bounded worker6911 adds an optional theme-pop callback and a small procedural helper using the host's existing audio context/master destination. No extra audio asset or audio clock. Parent wires harness mixed song/pop audio capture. Actual host callback remains467-owned. Do not publish the song audio or review recordings. C4 approved a read-only public archive fetch if cached audio were absent, but cached6b55 was found, so no fetch occurred.

## Test authority

Updated C4 delegation11:07 supersedes initial spark-a goal text: do NOT use Spark-a;467 actively owns its single browser. Use Spark-c claimf54952b6, CPUs8–15,8GiB, software rendering, ONE browser, now–23:00ET Dec9. Ghosts uses CPUs0–7; stay off them. Verify destination and effective cgroup caps before launch, run bounded user unit, close owned server/browser/unit after every run. No GPU use, new accounts, cloud publication or release authority. Reuse existing dependencies read-only where possible.

## Proof and documentation

Use live acceptance_tracker in this session for independent signal/Aqua/video required rows, preserving historical scope. Record actual built evidence separately from host/installed acceptance. No approved motion mockup exists yet; videos are review candidates. Documentation covers signal fields, timeline inputs, toggle semantics, Aqua limits and host wiring ownership. Source/artifacts may be pushed, no release or stable0.1.2 change.
