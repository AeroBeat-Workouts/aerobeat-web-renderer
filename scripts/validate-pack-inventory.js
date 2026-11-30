// @ts-check

import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";

const metadata=JSON.parse(execFileSync("npm",["pack","--dry-run","--json","--ignore-scripts"],{encoding:"utf8"}))[0];
const inventory=JSON.parse(await readFile("assets/gameplay/0.0.13/inventory.v1.json","utf8"));
const predecessor=JSON.parse(await readFile("assets/gameplay/0.0.12/inventory.v1.json","utf8"));
const historical=JSON.parse(await readFile("assets/gameplay/0.0.11/inventory.v1.json","utf8"));
const assetFiles=[...inventory.payload.map(({path})=>`assets/gameplay/0.0.13/${path}`),"assets/gameplay/0.0.13/inventory.v1.json","assets/gameplay/0.0.13/proof.v1.json",...predecessor.payload.map(({path})=>`assets/gameplay/0.0.12/${path}`),"assets/gameplay/0.0.12/inventory.v1.json","assets/gameplay/0.0.12/proof.v1.json",...historical.payload.map(({path})=>`assets/gameplay/0.0.11/${path}`),"assets/gameplay/0.0.11/inventory.v1.json","assets/gameplay/0.0.11/proof.v1.json"];
const packageFiles=[
 "LICENSE","LICENSE-ASSETS.md","README.md","docs/decisions/.gitkeep","docs/decisions/0002-playcanvas-world-gameplay-renderer.md","docs/decisions/0003-pinned-gameplay-asset-loader.md","docs/decisions/0004-assembly-environment-lifecycle.md","docs/decisions/flow-direction-cue-visibility-debug.md","docs/decisions/flow-perspective-exact-endpoint-debug.md","docs/decisions/flow-perspective-projection.md","docs/decisions/per-game-gameplay-renderer.md","docs/decisions/world-view-handedness-migration.md","docs/decisions/uniform-wall-browser-oracle-debug.md","package.json","src/test-presentation-config.js","src/gameplay-visual-experiment-config.js","src/environment-asset-owner.js","src/gameplay-asset-loader.js","src/gameplay-assets.js","src/gameplay-camera-pose.js","src/gameplay-scene-model.js","src/icon-atlas.js","src/index.js","src/landmark-mapping.js","src/renderer-facade.js","src/visual-profiles.js",
 ...assetFiles
].sort();
const actual=metadata.files.map(({path})=>path).sort();
assert.deepEqual(actual,packageFiles,"npm package inventory must remain exact");
assert.equal(metadata.entryCount,87);assert.equal(actual.filter((entry)=>entry.startsWith("assets/gameplay/0.0.13/")).length,23);assert.equal(actual.filter((entry)=>entry.startsWith("assets/gameplay/0.0.11/")).length,19);assert.ok(actual.every((entry)=>!entry.endsWith(".blend")&&!entry.includes("/review/")&&!entry.includes("/0.0.1/")&&!entry.includes("/tools/")));assert.ok(actual.filter((entry)=>entry.endsWith(".glb")).every((entry)=>entry.startsWith("assets/gameplay/0.0.13/")||entry.startsWith("assets/gameplay/0.0.12/")||entry.startsWith("assets/gameplay/0.0.11/")),"package must contain no environment GLB");assert.equal(actual.filter((entry)=>/\.(?:jpe?g|png)$/u.test(entry)).length,0,"package must contain no environment image payload");
console.log(`Exact npm pack inventory passed: ${metadata.entryCount} files including active 0.0.13 and byte-preserved historical 0.0.12/0.0.11.`);
