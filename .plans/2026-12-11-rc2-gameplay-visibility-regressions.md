# RC2 gameplay visibility repairs: J1–J3

## Current decision and next step

The coherent J1–J3 plus Pro Ghost Notes runtime supplier **af66d00cb0ed39d237eeaf893dd34f3f9b9191d6** is published and handed to Root467. Full package tests and all three existing component browser checks pass. Ghost Notes fades every knee cue while preserving walls and bombs. A testbed-only favicon declaration repaired the two strict console failures without changing runtime code, filters or pixel controls. C19 released its Spark-C priority window early after cleanup14:40:55.892. **Next-RC webcam/VR gameplay and final acceptance remain unproved.** Root467 owns those movies; C19 then assigns a NEW independent reviewer.

Root467 confirmed15:05 that **af66/tree323ffe is intaken and pushed in Root36ffe2a1**. No further renderer-source dependency or action is requested. There is no frozen new candidate or movie yet. Root's current dependencies are Derrick's14:46 browser-only per-mode calibration policy and native index handoff for the two Ghost frame fields; those belong to Root, not C19. Keep runtimeaf66 stable. Do not repeatedly poll or close from source proof. Next useful handoff is the exact immutable build plus actual webcam/VR movies, then C19's NEW reviewer.

Owner: C19/session-c19cd218-3f85-4a64-bfcb-ac617b1fc6bc. Coordinator: session-43415b9f-d800-4133-977e-393b093a76a8. Root: pico/session-4672642e-3b18-4eaa-b364-1df9269fb221. Audit839 owns J1–J3 intake. Bead aerobeat-web-renderer-69s remains in_progress. Repo `.mixed-engine-renderer`, branch `review/014-quest-ar-c19`. Protect unrelated untracked `.plans/2026-12-10-hosted-xr-ubo-diagnosis.md`.

## Approved scope and acceptance

C4 approved this lane11:41ET December11. Required behavior:

- J1: Flow/Boxing switch sign centered at the back of the lane, not high/clipped. Preserve timing, art and mode semantics.
- J2: Great and other native feedback clear the playfield. Preserve true hit root, depth test, judgement, score, timing and word budgets.
- J3: real directional shadows under notes, bombs and obstacles in webcam and VR. Preserve actual-floor following, real light/casters, one world and shader safety. No fake decals or floor replacement.

ui_fidelity: regression repair against existing gameplay art and Derrick's placement requirements, not a new design. Existing relevant goldens retain5% tolerance. Captures are candidates until accepted. Source checks and synthetic camera/simulated-VR artifacts are not final installed acceptance.

Acceptance tracker owner is C19/session-c19cd218-3f85-4a64-bfcb-ac617b1fc6bc. Live keys: `rc2-j1-back-lane-sign`, `rc2-j2-feedback-playfield-clearance`, `rc2-j3-native-target-shadows`. Required installed video/fresh-review gates remain open. Preserve every historical required row; do not duplicate the live matrix here. The older below-glass-bottom source expectation is superseded by C4's December11 receiver-surface repair, not a removal of the floor-following requirement.

Original failure: Derrick's manual Brave webcam admin DailyMix on RC2, with NO recording. Root eecf622c2469563f930752e62c367517c3e0fb01, UIa74055030bf4c06b40db4a5d54098c3c5579007f, gameplay44bcfcd7ae7acc78c916820ac1e8498d2a8777e0, rendererf6fddfcab31d0ca25fd17be4c5b9de5ecee56a9d. Audio was reported042; later actual metadata displayed short0424390, full pin unknown. HTMLa24602da/mainintegration-AApyXIQr. No natural Daily/5E pass is inferred.

## J1/J2 published source

J1 diagnosis before edits: `.plans/2026-12-11-j1-sign-diagnosis.md`. The VR score-HUD lift was applied unconditionally to webcam. Flat now uses the earlier floor-safe4.25×distanceScale center; presentingXR retains10×scale. Spawn depth, art, timing and single lane transform are unchanged. The new flat assertion failed old code and passed the repair.

J2 diagnosis before edits: `.plans/2026-12-11-j2-feedback-diagnosis.md`. Native plane corners demonstrated a legal Great billboard intersecting the floor. Only intersecting glyph geometry lifts above the CURRENT model track. Parent caught the initial flat-floor assumption; final source follows real trackY and retains it for paused restoration, including loweredXR floors and pooled reuse. The true hit root, animation and normal depth test remain unchanged.

Pin41bd contains both slices, tests and affected docs. Complete `npm test` exit0: `.tmp/rc2-j1-j3/npm-test-20261211-1225.log`. Root329ddaff/RC4 intook41bd with its separate Audio07/native-input/HUD repairs. No J1/J2 installed pass is claimed.

## J3 diagnosis before product edit

Derrick reported missing shadows. Source inspection found native layers/light/caster setup present and hostedXR performance did not disable shadows. The f6 floor-following repair placed the receiver top .01WU below the .06WU glass bottom: .07WU below the visible top. That was source-checked, not an installed shadow pass.

The frozen Aqua scene has an opaque, depth-writing80m ocean at worldY0: `src/index.js:345–349`, `src/geometry.js:92–105`, under `.review/i176z-captures/input/frutiger-aqua/`. Its eyeHeight is1.6m. Frozen Root uses attachHosted/startHostedFlat. The flat transform leaves glass top .04m above ground but the old catcher -.020667m below it. XR glass is .001m above sea, while its old catcher is .07WU lower. These are SOURCE/NATIVE-GEOMETRY DERIVATIONS, not captured actual world matrices.

C4 stopped the live Search attempt13:21 and directed reuse of467's existing affected-product gameplay. Parent inspected actual f6 simulated-VR framebuffer and video stills under Root:

`/home/derrick/.dsh/projects/aerobeat/aerobeat-web-assembly-menu-integration/.tmp/integration-e2e/public-20261211-173304/`

- `workout-entitlements-admin-on-vr-today-daily-playing-left-eye.png`: many real bombs over the transparent Aqua lane, no visible ground shadows.
- `workout-entitlements-admin-on-vr-today-2026-12-11-first-load-1.png`: actual obstacles above the same lane/ocean, no visible ground shadows.
- `workout-entitlements-admin-on-vr-today-daily-playing-frame.json`: publicXRWebGLLayer framebuffer, simulatedVR=true, candidate=true, goldenApproval=false.
- `workout-entitlements-admin-on-vr-today-2026-12-11-first-load.seekable.webm`: retained299.160s actual product recording, first song252s then next preparation error; no audio track.

Root467 reports Root eec3/Audio07 with rendererf6. Shadow code is unchanged f6→41bd. No independent receiver/ocean matrix capture was retained. The missing-shadow pixels plus matching opaque-depth geometry support this bounded repair, not a claim of physicalQuest acceptance or measured transforms. Small platform caps still intentionally occlude lane overlap; the broad sea is the supported regression mechanism outside them.

## J3 minimal repair and validation

`createShadowLight` and `syncShadowReceiverToTrack` now put the ONE existing native catcher's top .001WU below the visible glass upper face. Previously it was .01WU below the glass bottom. Its .02WU thickness, full72WU depth, width/height-only updates, current flat/XR floor following, directional light, caster/layer setup and normal depth test remain unchanged. No scene/track move, extra overlay, fake shadow, new shader, art/input/score change or Root edit.

Focused regression extends existing `validate-renderer-facade.js` with native PlayCanvas Entity transforms from the real1.6m Aqua flat rig. BEFORE source fix it failed with actual computed catcher top -0.02066665329039097m; log `.tmp/rc2-j1-j3/j3-before.log`. AFTER fix the native geometry check passes, including receiver above sea/below glass, all normal Flow/Boxing calibration cases, width/height-only updates and XR→flat restoration. Existing browser assertions/ROI now target the corrected surface; caster/receiver pixel controls are retained, not weakened.

Complete fresh `npm test` after all edits: exit0, Parent jobbash-663 collected; log `.tmp/rc2-j1-j3/npm-test-j3-20261211-1331.log`. `git diff --check` passes. This suite is SOURCE-only and does not run browser tests. Updated `validate-shadow-receiver-browser.js`, `validate-target-shadows-browser.js`, and `validate-gameplay-theme-browser.js` were NOT executed against the repaired source in this window. Actual corrected framebuffer, webcam/VR videos and fresh reviews are the next RC's required checks.

## Actual browser attempts and cleanup

C4 assigned Spark-C CPUs8–11/8GiB, SwiftShader/headless/no physicalGPU, normal nonblocking `/home/derrick/.aerobeat-sparkrun.lock`. Pico remained browser-free. Worker9af1f581-b324-421f-933a-a018f56866e6 used one browser at a time.

RC2 first moving fixture failed current heldTpose before Home. Approved held fixture SHA256f6135a7ce6200a79c97b51c5a709a5f363144840f4e8d23f09eddb3e44b8ba52 later measured Tpose and actually reached GuestHome. Continue witness failed16/17 despite actualHome screenshot/live route; the runner disposed its context. Keep witnessFAIL, but do not call actualHome blocked. RC2 browser ended12:59. Evidence `.review/c19-rc2-browser-1217/RESULTS.md`.

C4 approved RC4 first-song through13:30 and ONE normal Search pick for63ea/Easy/Flow. Parent owned reverse bridge jobbash-617, Spark-C5173→Pico5217, verified immutableRC4 HTML SHA256dceffb1bacfdb5e9880d53f81b0fcd32e67c895584bfe862cead0297858f51f1. RC4 browser began13:07 in c19-rc4-webcam-1302.scope, owner1965916/browser1965930. Genuine webcam calibration→GuestHome→normal titleSearch→EXACT63ea→Flow/Easy Preview→PlaylistCTA succeeded. The ID text search first returned an unapproved RADIO TAPOK cover; it was NOT selected. Normal titleSearch subsequently found the correct original map.

Warm63ea confirmed by467: versiond18d33e15faab989cc67b7a1ce0b03950295764f, archive800f814d9cf29ec52724e7762770985d9445992968a5b85758da80f2f50ca549; package `ab-songpkg-primo-victoria-bsgen-800f814d9cf2-easy`. The800f prefix is archiveSHA, not versionHash. Music251.073s+lead1.3s explains252.373s; no warm identity conflict remains.

Newer C4STOP overrode earlier pick permission. CTA was NOT clicked; pick POST count0, no enqueue/cold generation. Both PIDs absent, scopeinactive, no lock holder by13:24:45ET. Exact release instant was not timestamped; do not infer overlap/namespace faults from delayed reports. Parent bridgebash-617 killed and collected; no live Parent jobs or browser remain. RC4 evidence `.review/c19-rc4-browser-1302/RESULTS.md`; video is PREGAME ONLY. f68 notified actual end. C4's13:45 extension is cleanup only, not permission to restart.

## Approved Ghost Notes merge and current browser window

C4 at14:01 authorized the existing receiver, target-shadow and theme browser checks on Spark-C, claimf54952b6c61c43f79c91ed2b1958f83a: CPUs8–11,8GiB, software rendering, normal nonblocking flock, until15:00ET. Worker9af owns serial checks and cleanup14:59. ALL test outputs remain on Spark-C because Pico is full; no local log/screenshot/archive staging or artifact copyback. This new grant is for component checks, NOT a restart of the stopped Root journey or device work. Root467 owns the next coherent RC and its webcam/VR gameplay movies; Parent then inspects them and assigns a NEW J1–J3 reviewer.

C4 at14:05 explicitly approved Derrick's Pro Ghost Notes renderer merge. Bring held tip7c819604847806ce3819d83c39eee0a3a0078b83 onto085, keeping all J1–J3 repairs. Git inspection found only two missing commits: initial6fb569d and corrected7c8196. They add the frame flag, fade model, existing native staging regressions and docs; no unrelated held changes are imported. Preserve Derrick's spec: ordinary notes and all knee cue parts fade, while walls/obstacles and bombs stay visible. Knee grabbers, endpoint stars, whole trails and measured-progress rings share caller-time opacity, with defaultOFF parity and native pooled restoration. No scoring/input/time ownership changes. Root9f ports its separate kd07u seam; renderer does not touch Root files.

The full combined suite passed on exactaf66 and the single runtime pin was published to467. All logs remain on Spark-C. Earlier component tests used085; the final two strict shadow checks used harness-only1dfc, whose runtime files are identical toaf66. Do not mislabel these as installed Ghost gameplay proof. Actual Pro behavior and physical gameplay acceptance remain separate. Ghost Notes approval does NOT release AR or60uom.

## Published coherent source and browser-fixture diagnosis

The ONE runtime supplier pin is **af66d00cb0ed39d237eeaf893dd34f3f9b9191d6**, published on the existing branch and handed467/C4/839 at14:31. It contains J1–J3 plus the approved Ghost Notes commits. FULL `npm test` on EXACTaf66 passed exit0 at14:29:47 on Spark-C, including all Ghost cue/hazard/defaultOFF/native-material checks. Private declared TypeScript5.9.3 and real canonical asset Git,6b55 and panorama inputs repaired missing test setup, not product code. Results/logs stay on Spark-C under `/home/derrick/c19-j3-af66-20261211/`; no Pico copies. The earlier local-only language above describes the pre-publication gate, now satisfied.

### Exact observed failure

The receiver and target-shadow browser scripts fail their unchanged strict console gates with `Failed to load resource: the server responded with a status of 404 (Not Found)`. Theme passes. An unchanged-response HTTP observer on the receiver recorded GET `/favicon.ico` at14:29:49.192 and response404 at14:29:49.193. Receiver geometry/pixel controls pass; target recorded30 native loaded GLB states, but its per-row assertions follow the failed console gate and are not yet claimed passed.

### Expected behavior and execution path

Opening the self-contained renderer testbed should load only available resources and pass the existing no-unexpected-console-error rule. Both failed scripts navigate to `.testbed/demo/index.html`. Its head declares no favicon. Full Chromium requests the conventional root favicon; each unchanged static file server attempts to read the nonexistent file and returns404; the browser emits an error that the strict gate correctly rejects.

### Root cause and alternatives

The missing declared testbed icon is the demonstrated cause of this console failure. The sole observed failed URL is `/favicon.ico`; native asset readiness and pixel controls contradict a missing gameplay GLB. No pageerror was recorded. A shader/runtime fault is unsupported. Prior full-suite compiler/fixture omissions were separate setup failures and are already repaired with genuine inputs.

### Previous approaches and unknowns

No favicon fix or console suppression was tried. The first runs faithfully remained FAIL. A targeted request/response observer confirmed the formerly hypothesized URL without changing responses, tests or filters. Unknown until rerun: whether all target per-row assertions and both whole strict scripts pass once this actual missing request is removed.

### Minimal reproduction and proposed verification

Run the existing receiver or target-shadow script on native Chrome151 against the unchanged testbed: the automatic favicon request404 reproduces the strict failure. Declare an intentional empty data-URI favicon in this testbed only, then rerun ONLY these two failed scripts on the same runtime source, unchanged geometry assertions and console filters. No Root/browser journey or physical headset is involved. Theme already passes and is not affected by this testbed-only head change.

### Recommended fix and compact debugging record

Add one explicit empty favicon declaration in the testbed head. This makes the fixture self-contained rather than suppressing an error class or teaching the server to ignore arbitrary missing assets. It changes no published runtime module or packaged file. Preserve runtime supplier af66; a subsequent harness/docs-only commit is NOT a replacement runtime intake pin.

Problem: strict shadow browser checks fail. Observed symptom: one404 console error. Root cause: automatic request for missing testbed favicon. Evidence: actual GET/404 timestamps and absent head declaration. Failed approaches: none; first failures preserved. Corrective action: explicit empty testbed icon. Verification: both complete existing scripts, all controls/console gates unchanged. Related files: testbed head and existing receiver/target scripts. Remaining uncertainty: whole-script outcomes until actual rerun.

Final previous guard released14:29:57; cleanup14:31:09 confirmed all owned PIDs absent, scope inactive and no flock holder. A final bounded two-check rerun remains under C4's existing15:00 window; outputs stay Spark-C. End the priority window early after real cleanup so f68/ec39 can stage their canonical integration context. No verified20-Git/Vite integration context is claimed by this renderer-only fixture.

## Final local QA result and resource handback

Both previously failed scripts ran serially ONCE on exact harness/docs commit1dfc5616e3034a6e9efe8d7bd5a6448256b8edf4 and passed: receiver exit0 at14:39:34, target-shadow exit0 at14:39:51. Every target assertion after the console gate actually executed, including paired walls and two-shield guards. Unexpected console/pageerror arrays are empty. The unchanged-response observer recorded zero favicon requests and zero HTTP400+ responses. Historical failure artifacts remain intact. Theme had already passed; all three agreed component checks are now green. No unrelated healthy checks were rerun.

Receiver: topY-.8009999895WU, empty-scene delta0 for all three views; saber/glove shadow-darkened pixels419/1999(top),454/4120(three-quarter),358/2694(side). Broken-blend negative control181881pixels. Targets:30 genuine ready GLB states, fake0, empty delta0, all intended casters enabled/glass never casts. Caster/receiver-removal controls darkened246–11504pixels; visible target pixels1837–58618. Paired-wall ratios.9933665/.9965957/.9994107 clear the unchanged.75 control. All36 real PNGs stay on Spark-C under `/home/derrick/c19-j3-1dfc-20261211/renderer/screenshots/`; `RESULTS.md` and logs/exits/summary/cleanup stay in that run directory. No Pico artifact copies.

Actual final flock acquired14:39:24(owner2429803), browser2430003 then2430864 serially. Lock released14:39:51. Cleanup14:40:55.892 verified all three PIDs absent, scopeinactive and no holder; job753collected exit0. C19 explicitly ended its priority window early and notified C4/f68 at14:42. No C19 compute/browser/queued follow-up remains. Do not reuse the old grant or probe C after handback. The existing C4 claim was not released by C19. f68/ec39 own their separately approved subsequent canonical integration staging.

Runtime supplier remainsaf66: the later favicon/docs commits have NO changes to src/package/README/assets and are not replacement runtime intake pins. These checks are local built fixtures, NOT installed webcam/physicalQuest or final J1–J3 acceptance.

## Holds and exact continuation

Source and local QA handoff are complete. Await Root467's NEXT coherent RC webcam AND VR gameplay movies, inspect the actual artifacts, then launch a NEW independent J1–J3 reviewer until no actionable changes. No capture artifact has arrived yet. Keep the same goal/session and Bead in_progress; this is dependency waiting, not terminal blocking. Root owns intake/build/hosting. Next RC must show native note/bomb/obstacle shadows and J1/J2 placement in real webcam AND VR gameplay VIDEO, followed by NEW actual-artifact reviewers until no actionable change feedback. Do not mark the lane complete with source checks or these baseline artifacts.

AR xp5kw and60uom remain HELD. AR requires BOTH realQuest input/audio-lead P0 repairs to pass AND explicitC4 release. Quest3 human stop remains; no device/CDP/navigation/retry/reclaim without authorization. No Root app/index/runtime edits (9f/a6/f324 own concurrent P0 work), new claim/model/AWS provisioning, paid/public/customer deployment or new browser attempt. Keep the hourly timer armed. Current owning plan, Bead and Git are authoritative.
