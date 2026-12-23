// @ts-check
// Radio live entry (4cfzk.6.3): ghost preview draws notes, bombs and walls translucent with
// unchanged hand colours and shapes; absent flags leave today's scene objects untouched.
import assert from "node:assert/strict";
import { buildGameplaySceneModel } from "../src/index.js";

const geometry = { schema: "aerobeat/obstacle_gameplay_geometry", version: 1, coordinateSpace: "aerobeat_top_left_grid", x: 0, y: 0, width: 1, height: 1 };
const targets = [
  { id: "left-arrow", kind: "flow", hand: "left", family: "flow", cell: 5, cells: [], lane: null, beatCenterMs: 1300, direction: "right" },
  { id: "right-orb", kind: "flow", hand: "right", family: "flow", cell: 6, cells: [], lane: null, beatCenterMs: 1600, direction: null },
  { id: "bomb", kind: "bomb", hand: "neutral", family: "bomb", cell: 1, cells: [], lane: null, beatCenterMs: 1500 },
  { id: "wall", kind: "obstacle", hand: "left", family: "weave", cell: null, cells: [0], gameplayGeometry: geometry, lane: "left", beatCenterMs: 1200, intervalStartMs: 1200, intervalEndMs: 1800 }
];
const base = { presentation: "flow", nowMs: 1000, timingWindowBeforeMs: 180, timingWindowAfterMs: 180, targets };
/** @param {ReturnType<typeof buildGameplaySceneModel>} model */
const targetObjects = (model) => model.objects.filter((entry) => entry.targetId !== null && (entry.kind === "icon" || entry.kind === "obstacle"));

const today = buildGameplaySceneModel(base);
const todayTargets = targetObjects(today);
assert.equal(todayTargets.length, 4, "every note, bomb and wall renders");
assert.ok(todayTargets.every((entry) => entry.alpha === 1), "default targets stay opaque");

// Flag absent or false: identical objects to today.
assert.deepEqual(buildGameplaySceneModel({ ...base, livePreview: false }), today, "livePreview:false must not change the scene");

// Ghost preview: every note, bomb and wall translucent; colour, asset, rotation and position unchanged.
const preview = buildGameplaySceneModel({ ...base, livePreview: true });
const previewTargets = targetObjects(preview);
assert.equal(previewTargets.length, todayTargets.length);
for (const object of previewTargets) {
  const original = todayTargets.find((entry) => entry.id === object.id);
  assert.ok(original, `${object.id} exists in the default scene`);
  assert.equal(object.alpha, 0.35, `${object.id} is translucent in ghost preview`);
  assert.equal(object.transparent, true, `${object.id} renders transparent`);
  assert.equal(object.appearanceColor, original.appearanceColor, `${object.id} keeps its hand colour`);
  assert.equal(object.assetId, original.assetId, `${object.id} keeps its shape`);
  assert.equal(object.rotationZRad, original.rotationZRad, `${object.id} keeps its direction`);
  assert.deepEqual(object.position, original.position, `${object.id} keeps its position`);
  assert.equal(object.role, original.role, `${object.id} keeps its hand role`);
}
assert.notEqual(previewTargets.find((entry) => entry.targetId === "left-arrow")?.appearanceColor, previewTargets.find((entry) => entry.targetId === "right-orb")?.appearanceColor, "left and right notes keep distinct hand colours");
const nonTargets = (/** @type {ReturnType<typeof buildGameplaySceneModel>} */ model) => model.objects.filter((entry) => !targetObjects(model).includes(entry));
assert.deepEqual(nonTargets(preview), nonTargets(today), "track, grid and other non-target objects are unchanged");

// After go: only targets due at or before the exclusion boundary stay translucent.
const afterGo = buildGameplaySceneModel({ ...base, livePreview: false, liveExcludedThroughMs: 1500 });
const alphaFor = (/** @type {string} */ targetId) => targetObjects(afterGo).find((entry) => entry.targetId === targetId)?.alpha;
assert.equal(alphaFor("wall"), 0.35, "a wall starting before the boundary stays translucent");
assert.equal(alphaFor("left-arrow"), 0.35, "a note before the boundary stays translucent");
assert.equal(alphaFor("bomb"), 0.35, "a bomb exactly at the boundary stays translucent");
assert.equal(alphaFor("right-orb"), 1, "a note after the boundary is live and opaque");

// Validation like other frame fields.
assert.throws(() => buildGameplaySceneModel({ ...base, livePreview: "yes" }), /live preview/u);
assert.throws(() => buildGameplaySceneModel({ ...base, liveExcludedThroughMs: -1 }), /live exclusion/u);
assert.throws(() => buildGameplaySceneModel({ ...base, liveExcludedThroughMs: Number.NaN }), /live exclusion/u);

console.log("Live preview: translucent notes, bombs and walls with unchanged colours; default scene unchanged; pre-go exclusion boundary passed.");
