// @ts-check

import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";

const metadata=JSON.parse(execFileSync("npm",["pack","--dry-run","--json","--ignore-scripts"],{encoding:"utf8"}))[0];
const inventory=JSON.parse(await readFile("assets/gameplay/0.0.13/inventory.v1.json","utf8"));
const predecessor=JSON.parse(await readFile("assets/gameplay/0.0.12/inventory.v1.json","utf8"));
const historical=JSON.parse(await readFile("assets/gameplay/0.0.11/inventory.v1.json","utf8"));
const assetFiles=[...inventory.payload.map(({path})=>`assets/gameplay/0.0.13/${path}`),"assets/gameplay/0.0.13/inventory.v1.json","assets/gameplay/0.0.13/proof.v1.json",...predecessor.payload.map(({path})=>`assets/gameplay/0.0.12/${path}`),"assets/gameplay/0.0.12/inventory.v1.json","assets/gameplay/0.0.12/proof.v1.json",...historical.payload.map(({path})=>`assets/gameplay/0.0.11/${path}`),"assets/gameplay/0.0.11/inventory.v1.json","assets/gameplay/0.0.11/proof.v1.json"];
const supplementalFiles=[
 {path:"assets/gameplay/approved/boxing-glove.glb",bytes:1274912,sha256:"465ce5e421bbc587f8377c1404255fa35c3cbb501a60c8ddeaa684a9649745e2"},
 {path:"assets/gameplay/approved/flow-saber.glb",bytes:1240452,sha256:"c23639d56ffe6b4bc645981e91eb1ed411d049ebf1f999095e76b72956133131"},
 {path:"assets/gameplay/approved/knee-pad.glb",bytes:2784224,sha256:"46021c60e164a5212b933982b6fa5d65afd6de9d57f7648eefe6ac3227787cf1"},
 {path:"assets/knee-strike/dcad70e4/grabber.glb",bytes:444468,sha256:"2e659e1dcbb7098bdd9ab64ac8c78ab23fcc9b090206a296293df61a8886b072"},
 {path:"assets/knee-strike/dcad70e4/target.glb",bytes:174444,sha256:"64f7b7e069b590a6b472e409e8ad41371ff335d4039f18b55131e009b392efcd"},
 {path:"assets/knee-strike/dcad70e4/trail.glb",bytes:25740,sha256:"5649696805a7a86e35f4ebaeea6a8787961aab237c7239022556ba1a00cd2fa8"}
];
for(const expected of supplementalFiles){const bytes=await readFile(expected.path);assert.equal(bytes.byteLength,expected.bytes);assert.equal(createHash("sha256").update(bytes).digest("hex"),expected.sha256);assert.equal(metadata.files.find(({path})=>path===expected.path)?.size,expected.bytes);}
const avatarModels = ['male', 'female'].flatMap(style => [
  'meshy-001', 'boxing-meshy-001', 'shirt-meshy-001', 'shorts-meshy-001', 'shoes-meshy-001', 'headgear',
  'left-pad', 'right-pad', 'left-glove', 'right-glove', 'left-saber', 'right-saber'
].map(piece => `assets/avatar/ghost-${style}-${piece}.glb`));
const packageFiles=[
 ...avatarModels, ...['male', 'female'].flatMap(style => ['flow', 'boxing'].map(mode => `assets/avatar/motion-${style}-${mode}.json`)),
 ...['preview', 'ghost-actor', 'ghost-body', 'ghost-body-import', 'ghost-body-render', 'ghost-layered-body',
   'ghost-pose', 'ghost-prop-import', 'ghost-retarget', 'ghost-spring', 'ghost-standard-skin'].map(name => `src/avatar/${name}.js`),
 "LICENSE","LICENSE-ASSETS.md","README.md","docs/decisions/.gitkeep","docs/decisions/0002-playcanvas-world-gameplay-renderer.md","docs/decisions/0003-pinned-gameplay-asset-loader.md","docs/decisions/0004-assembly-environment-lifecycle.md","docs/decisions/flow-direction-cue-visibility-debug.md","docs/decisions/flow-perspective-exact-endpoint-debug.md","docs/decisions/flow-perspective-projection.md","docs/decisions/per-game-gameplay-renderer.md","docs/decisions/world-view-handedness-migration.md","docs/decisions/uniform-wall-browser-oracle-debug.md","package.json","src/test-presentation-config.js","src/gameplay-visual-experiment-config.js","src/environment-asset-owner.js","src/gameplay-asset-loader.js","src/gameplay-assets.js","src/gameplay-camera-pose.js","src/gameplay-scene-model.js","src/icon-atlas.js","src/index.js","src/landmark-mapping.js","src/renderer-facade.js","src/visual-profiles.js",
 "docs/decisions/transition-signs-v6.md","src/transition-cue-model.js","src/transition-sign-art.js","src/transition-sign-component.js",
 "docs/decisions/quest-ar-passthrough.md","src/ar-theme-aperture.js","src/ar-theme-portal.js",
 "docs/decisions/reactive-aqua-review-dec9.md","docs/decisions/theme-music-signal.md","src/theme-music-signal.js",
 ...assetFiles,...supplementalFiles.map(({path})=>path)
].sort();
const actual=metadata.files.map(({path})=>path).sort();
assert.deepEqual(actual,packageFiles,"npm package inventory must remain exact");
assert.equal(metadata.entryCount,142);assert.equal(actual.filter((entry)=>entry.startsWith("assets/gameplay/0.0.13/")).length,23);assert.equal(actual.filter((entry)=>entry.startsWith("assets/gameplay/0.0.11/")).length,19);assert.ok(actual.every((entry)=>!entry.endsWith(".blend")&&!entry.includes("/review/")&&!entry.includes("/0.0.1/")&&!entry.includes("/tools/")));assert.ok(actual.filter((entry)=>entry.endsWith(".glb")).every((entry)=>entry.startsWith("assets/gameplay/0.0.13/")||entry.startsWith("assets/gameplay/0.0.12/")||entry.startsWith("assets/gameplay/0.0.11/")||avatarModels.includes(entry)||supplementalFiles.some(({path})=>path===entry)),"package must contain only pinned gameplay and avatar GLBs, no environment GLB");assert.equal(actual.filter((entry)=>/\.(?:jpe?g|png)$/u.test(entry)).length,0,"package must contain no environment image payload");
console.log(`Exact npm pack inventory passed: ${metadata.entryCount} files including approved knee-strike/dcad70e4, active 0.0.13 and byte-preserved historical 0.0.12/0.0.11.`);
