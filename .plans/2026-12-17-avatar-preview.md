# Settings Avatar preview

Approved Settings recovery, Dec 17. Parent: aerobeat-web-ui-gc1s.5 #413, shared-menu-screens plan Dec 8. Actor: aerobeat-web-ui-gc1s.5.1, session-4e2252c4-e0db-4ca7-acbe-f683be732275. Goal cap: Maximum safe integer.

Decision: stage only the reviewed preview on renderer 68781a2b. Keep game rendering and entry point unchanged. Next: build both consumers on SD with UI92 (SDK, Demo) and 467 (game, browser queue). No publish until Derrick reviews captures; Latest only through 467.

1. Located settings92 actor, 89b25ec ghost modules with reviewed dye changes, fitted gear and two XR recordings. Research child da1ce831-49cd-4726-a992-eebbac336195 verified running: check gear and pose sources read-only.
2. 65576e94 pushed and handed to UI92 and 467. Demo and isolated Vite each emitted 24 models and two recordings. Research complete: fitted 8cbb4460 and recordings 89b25ec match; no new assets needed.

   Diagnostic: `npm run check:types` on both unchanged 68781a2b and 65576e94 fails TS2339 at renderer-facade.js:446. The expected transitionDestinationLaneFrame field is read from the local gameplay-scene-model.js:24 AeroGameplayFrame declaration, which lacks it. This rules out preview code and supplier mismatch. No prior fix; leave gameplay to its owner. Separately `check:jsdoc` reports `src/avatar/preview.js: missing // @ts-check` because the review adapter lacked the required first line. Explicit TypeScript check of this entry passes. Add the directive and rerun. The asset and renderer runners expect sibling asset-gameplay and assembly-menu-integration fixtures absent on SD; link existing fixtures and rerun before assessing failures.
   Package check: with the required cf38fa7c asset audit checkout, check:assets reaches validate-pack-inventory.js and fails exact inventory. The old 99-file allowlist does not include the new 11 modules or 26 assets. The reviewed files exist; this is not missing art. Extend only the exact names, preserve the gameplay limits and verify 136 packed files. JSDoc and explicit preview type checks now pass.
   Results: all 136 package entries verified. Renderer suite, import, component, console, JSDoc and focused TypeScript checks passed. Baseline type failure tracked as aerobeat-web-renderer-3c1. Only a type-check directive, test inventory and plan changed after the initial pin.
3. Exercise Settings > Avatar in both builds. Verify appearance, gear, stance, effects, rotation and reopening. Capture candidates, diff and independently review. Tracker: desktop, phone, guest-xr.
4. After review and coordinated publication check latest-game and latest-demo. Record evidence and close only verified work.
