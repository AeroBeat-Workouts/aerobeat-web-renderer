# Shared music-reactive theme signal

`createThemeMusicSignal({timing, analysis, idleBpm = 80})` is a renderer export. It compiles song metadata once and returns a frozen object with `sample(options)`. It does not own audio, settings, transport, a render loop, or gameplay judgement.

```js
const music = createThemeMusicSignal({ timing: song.timing, analysis });
// In the existing theme frame, before environment.update:
ctx.musicSignal = music.sample({
  positionMs: audioClock.positionSeconds * 1000,
  nowMs: performance.now(),
  playing: audioClock.playing,
  enabled: settings.reactiveTheme !== false,
  discontinuity: didSeekOrRestart,
});
```

Create a new sampler when the song/package changes. Use a separate `createThemeMusicSignal()` with no timing for menus; its idle grid is 80 BPM. The default is enabled. Hosts persist and pass the **Reactive theme** setting; the renderer does not persist it. Setting OFF gives `enabled:false`, zero pulses/energy, and no section-change event immediately. Aqua restores its ordinary appearance.

## Inputs

`timing` is the existing canonical song timing: `anchorMs`, `tempoSegments[{startBeat,bpm}]`, `stopSegments[{startBeat,durationMs}]`, and `timeSignatureSegments[{startBeat,numerator,denominator}]`. Beat and bar signals follow this chart grid, including stops and meter changes. They are not acoustic beat detections. The denominator determines the metrical beat: 6/8 counts eighths, for example.

`analysis` is the existing `bsgen.musical-analysis` v1 record from `bundle.audioManifest.musicalAnalysis`. It contains relative RMS energy bins, acoustic section boundaries and analyzed drop candidates in `chartSeconds`. Section energy is the time-weighted relative RMS of overlapping bins, not section-change strength. Without a section, current-bin RMS is used. Missing analysis stays unavailable (`sectionEnergy:null`, `sectionId:null`); no verse/chorus labels or drops are invented. This is relative energy, not calibrated loudness.

At present the assembled game's normal content snapshots do **not** retain the full acoustic record. Its integration owner must retain the current/prepared-next package's incoming analysis at the existing acquisition boundary and bind it to the correct package. Transition plans from `getMusicalVariants()` are not this analysis. Older cached/library songs can have timing but no acoustic metadata.

## Frozen frame fields

- `enabled`, `playing`, `idle`.
- `beatPhase` in `[0,1)`, decaying `beatPulse` in `[0,1]`, and `beatIndex`.
- `barIndex`, `downbeat` (the current metrical beat is the bar's first beat), and decaying `barPulse`.
- `sectionId`, `sectionEnergy` in `[0,1]` or `null`.
- `sectionChanged`: one forward boundary-crossing event.
- `sectionChangePulse`: 600ms decay after an observed crossing.
- `dropPulse`: strength-scaled 800ms decay after an observed real drop crossing.

All samples are frozen; input arrays are copied during compilation. Sample with finite absolute `positionMs` and `nowMs`. Pulse sampling is cheap binary search over compiled rows. Pause freezes phase and clears impulses. First samples, backwards moves, pause/resume and OFF/re-enable suppress stale change/drop events. Hosts must pass `discontinuity:true` on forward seek or restart; the sampler cannot distinguish a seek from a legitimately delayed frame using song position alone.

## Aqua consumer and integration ownership

Aqua reads optional `ctx.musicSignal` before its existing surroundings update. It applies at most 3% scale and 3cm upward movement to the **draw transforms** of existing floating glass shapes. Reduced motion suppresses this bop. Bounded glass/edge color lift uses section energy and the stronger section/drop pulse. No geometry, draw, floor, camera, input root, grab radius or spin clock is added or changed. Other themes can later consume the same immutable fields without changing this API.

C19 owns the sampler and Aqua. The assembly integration owner owns the real audio-clock feed and persisted Settings wiring. The Settings mock row has its own owner. The real-chart Aqua harness and recordings demonstrate this package boundary, not installed host Settings behavior or physical Quest performance. Local song audio and derived review videos must not be published or redistributed.

## Quiet Aqua bubble interactions

Aqua also exports `createAquaPopSound({audioContext, destination, getMuted, getVolume})`. The host supplies its existing running context and master sound destination; it owns audio activation and master mute/volume. The frozen result has `play()` (returns whether a voice was scheduled) and `destroy()`. Set `ctx.playThemePop = sound.play` before Aqua build/update. Aqua invokes it only after a successful real registered bubble interaction, not on ambient recycling, silent probes or beats. Sound is independent of the Reactive theme motion toggle.

Each sound is a quiet110ms falling640→150Hz sine, peak gain at most0.035 times current normalized volume, with four simultaneous voices maximum. Missing/suspended context, muted or zero-volume states are silent. The helper does not create/resume/close the host context. Call destroy on replacement/teardown; connect to the existing master destination so active voices also follow master controls immediately. No asset, FFT or frame-loop audio work is added.

The local review harness routes the actual decoded song and pop into one stereo audio recording track. Its native review button invokes an actual registered bubble interaction callback; this does not claim native hand/picking acceptance. It uses50% ordinary media volume because the retained original source has above-unity decoded peaks. Audio bytes, chart alignment and acoustic metadata are unchanged.

## Checks

- `node scripts/validate-theme-music-signal.js`: canonical timing boundaries, pause/OFF/discontinuity, immutability and real retained 6b55 analysis sections/drops.
- Aqua `npm run check`: actual null-device material/transform/resource regression.
- `python3 scripts/prepare-reactive-aqua-input.py`: extract existing local 6b55 fixture with original audio hash and zero-edit alignment checks. Requires the existing retained source files; it does not fetch or ship audio.
- `node scripts/validate-reactive-aqua-browser.js --build-only`: build the actual public sampler, owning Aqua and shared menu runtime without a browser.
- Authorized Spark: the same runner `--skip-build` records flat and actual stereo IWER, with decoded music and OFF comparisons. Set the existing Playwright package, IWER and Brave environment paths. Do not run on an unassigned browser machine.
