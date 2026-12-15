// @ts-check
import assert from "node:assert/strict";
import { buildGameplaySceneModel, createAeroPlayCanvasRenderer, defaultRendererThemeTokens, defaultRendererTuning } from "../src/index.js";
import * as pc from "playcanvas";
import { gameplayWorldGrid } from "../src/gameplay-scene-model.js";

const CENTER_MS = 1000;
const COMMIT_MS = 1181;
// m5ix.22: the fill is the theme hand colour; the target's song appearanceColor is ignored.
const APPEARANCE = defaultRendererThemeTokens.leftHandColor, SONG_COLOR = "#2468AC";
const targetFor = (judgement, tier) => ({
  id: "tier-test", kind: "flow", hand: "left", family: "flow", cell: 5, cells: [],
  lane: "left", beatCenterMs: CENTER_MS, direction: "right",
  appearanceColor: SONG_COLOR, judgement, tier,
  ...(judgement === "hit" ? { feedbackProgress: 0 } : { missCommitMs: COMMIT_MS }),
});
const frame = (nowMs, target) => ({
  presentation: "flow", nowMs, timingWindowBeforeMs: 180,
  timingWindowAfterMs: 180, targets: [target],
});
const parts = (model) => ({
  label: model.objects.find((entry) => entry.kind === "feedback" && entry.targetId === "tier-test"),
  icon: model.objects.find((entry) => entry.kind === "icon" && entry.targetId === "tier-test"),
});

// A finalized qualifying near miss retains its intact note and authoritative miss state.
for (const tier of ["almost"]) {
  for (const nowMs of [COMMIT_MS, COMMIT_MS + 50, COMMIT_MS + 179]) {
    const { label, icon } = parts(buildGameplaySceneModel(frame(nowMs, targetFor("miss", tier)), undefined, defaultRendererTuning));
    assert.equal(label?.feedback?.text, "Almost", `${tier} near contact spells Almost`);
    assert.equal(label?.feedback?.faceColor, "#facc15", `${tier} near contact is yellow`);
    assert.equal(label?.feedback?.apparentHeightCssPx, 44);
    assert.equal(label?.feedback?.animation, "bounce");
    assert.equal(label?.feedback?.depthBias, .5, "near label clears the GLB face without disabling depth testing");
    assert.deepEqual(label?.position, { x: -.5, y: 1, z: 0 }, "Almost stays over the target crossing");
    assert.equal(icon?.state, "miss", "judgement remains miss");
    assert.equal(icon?.appearanceColor, APPEARANCE, "near icon keeps its authored fill");
    assert.equal(icon?.position.z, (nowMs - CENTER_MS) * .006, "near icon retains committed miss motion");
    assert.equal(icon?.removal, null, "near miss cannot start hit removal or fake slice");
  }
}
// Boxing's genuine miss/good remains blue Good, with the same intact tinted icon and crossing anchor.
const boxer = { ...targetFor("miss", "good"), kind: "punch", family: "straight" };
const boxingFrame = { ...frame(COMMIT_MS + 50, boxer), presentation: "boxing_spatial_grid" };
const boxing = parts(buildGameplaySceneModel(boxingFrame, undefined, defaultRendererTuning));
assert.equal(boxing.label?.feedback?.text, "Good", "Boxing miss/good retains Good, not Flow Almost");
assert.equal(boxing.label?.feedback?.faceColor, "#6ec6ff", "Boxing miss/good remains blue");
assert.deepEqual(boxing.label?.position, { x: -.5, y: 1, z: 0 }, "Boxing near label stays at target crossing");
assert.equal(boxing.label?.feedback?.depthBias, .5);
assert.equal(boxing.icon?.state, "miss");
assert.equal(boxing.icon?.appearanceColor, APPEARANCE, "Boxing near icon keeps authored color");
assert.equal(boxing.icon?.removal, null, "Boxing miss/good cannot fabricate hit removal");
const great = parts(buildGameplaySceneModel(frame(CENTER_MS, targetFor("hit", "great")), undefined, defaultRendererTuning));
assert.equal(great.label?.feedback?.text, "Great");
assert.equal(great.label?.feedback?.faceColor, "#ffffff");
assert.deepEqual(great.label?.position, { x: -.5, y: 1, z: 0 });
assert.equal(great.icon?.state, "hit");
const miss = parts(buildGameplaySceneModel(frame(COMMIT_MS + 50, targetFor("miss", "miss")), undefined, defaultRendererTuning));
assert.equal(miss.label?.feedback?.text, "Miss");
assert.equal(miss.label?.feedback?.faceColor, "#e5484d");
assert.equal(miss.label?.feedback?.animation, "shake");
assert.deepEqual(miss.label?.position, { x: -1.5, y: 1.5, z: 1.5 });
assert.equal(miss.icon?.appearanceColor, "#2a3038");
assert.equal(miss.icon?.state, "miss");
const contradictory = parts(buildGameplaySceneModel(frame(COMMIT_MS, targetFor("miss", "great")), undefined, defaultRendererTuning));
assert.equal(contradictory.label?.feedback?.text, "Miss", "a raw miss cannot become Great from its tier");
assert.equal(contradictory.icon?.appearanceColor, "#2a3038");
for (const tier of ["good", "almost"]) {
  const hit = parts(buildGameplaySceneModel(frame(CENTER_MS, targetFor("hit", tier)), undefined, defaultRendererTuning));
  assert.equal(hit.label?.feedback?.text, "Good", `${tier} hit compatibility displays Good, never yellow Almost`);
  assert.equal(hit.label?.feedback?.faceColor, "#6ec6ff");
}
const defaultHit = targetFor("hit", "great");
delete defaultHit.tier;
assert.equal(parts(buildGameplaySceneModel(frame(CENTER_MS, defaultHit))).label?.feedback?.text, "Great");
const guard = { id: "tier-test", kind: "guard", hand: "both", family: "guard", cell: null,
  cells: [4, 7], lane: null, beatCenterMs: CENTER_MS, judgement: "miss", tier: "good", missCommitMs: COMMIT_MS };
assert.deepEqual(parts(buildGameplaySceneModel(frame(COMMIT_MS, guard))).label?.position, { x: 0, y: 1, z: 0 }, "dual guard near label uses shared crossing midpoint");
assert.throws(() => buildGameplaySceneModel(frame(CENTER_MS, targetFor("hit", "perfect"))), /tier is invalid/);
// Hosted words use filtered, outlined font textures once per tier, not five-row bitmap letters.
{
  const renderer = createAeroPlayCanvasRenderer(), draws = [];
  const context = {
    measureText: () => ({ actualBoundingBoxAscent: 72, actualBoundingBoxDescent: 2 }),
    strokeText(...args) { draws.push(['stroke', ...args]); },
    fillText(...args) { draws.push([this.fillStyle, ...args]); },
    getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
  };
  const canvas = { width: 64, height: 64, ownerDocument: { createElement: () => ({ getContext: () => context }) } };
  const device = new pc.NullGraphicsDevice(canvas);
  renderer.canvas = canvas; renderer.app = { graphicsDevice: device }; renderer.hosted = {};
  for (const [word, color] of [['Great', '#ffffff'], ['Miss', '#e5484d']]) {
    const texture = renderer.feedbackTextureFor(word);
    assert.equal(renderer.feedbackTextureFor(word), texture);
    assert.equal(texture.width / texture.height, 3);
    assert.equal(texture.minFilter, pc.FILTER_LINEAR_MIPMAP_LINEAR);
    assert.equal(texture.magFilter, pc.FILTER_LINEAR);
    assert.deepEqual(draws.splice(0), [['stroke', word, 144, 83, 270], [color, word, 144, 83, 270]]);
    texture.destroy();
  }
  device.destroy();
}
// J2: exercise the actual feedback staging and native plane transforms without a GPU/browser.
// A legal low Boxer contact at -.7 previously put Great's bottom at -.973986864, through the -.8 track.
{
  const renderer = createAeroPlayCanvasRenderer();
  renderer.gameplayLaneRoot = new pc.Entity("feedback-clearance-fixture");
  renderer.makeDetachedEntity = () => new pc.Entity("feedback-quad");
  renderer.feedbackTextureFor = (text) => ({ width: Math.max(96, text.length * 18 + 4), height: 32 });
  renderer.heightCssPx = 390;
  renderer.cameraEntity = { camera: { fov: 48 } };
  const material = new pc.StandardMaterial();
  let rotation = new pc.Quat();
  renderer.cameraInWorldRoot = () => ({ position: new pc.Vec3(.05, 1, 5), forward: rotation.transformVector(new pc.Vec3(0, 0, -1)), rotation });
  const stage = (object, trackY = gameplayWorldGrid.floorY - .08) => {
    renderer.acquireFeedbackEntity(0, object, trackY);
    const entry = renderer.feedbackPool[0];
    renderer.entityMaterials.set(entry.quad, material);
    renderer.acquireFeedbackEntity(0, object, trackY);
    let bottom = Infinity;
    for (const x of [-.5, .5]) for (const z of [-.5, .5]) {
      bottom = Math.min(bottom, entry.quad.getWorldTransform().transformPoint(new pc.Vec3(x, 0, z)).y);
    }
    assert.ok(bottom >= trackY + .006 - 1e-5, `full feedback plane clears playfield: ${bottom}`);
    assert.equal(material.depthTest, true, "feedback retains physical world occlusion");
    assert.equal(material.depthWrite, false, "words do not write depth");
    const forward = renderer.cameraInWorldRoot().forward;
    const expected = new pc.Vec3(object.position.x + object.feedback.offsetX, object.position.y + object.feedback.offsetY, object.position.z).sub(forward.mulScalar(object.feedback.depthBias));
    assert.ok(entry.root.getLocalPosition().distance(expected) < 1e-6, "real anchor/bounce/depth-bias root remains unchanged");
    const offset = entry.root.getLocalRotation().transformVector(entry.quad.getLocalPosition());
    assert.ok(Math.abs(offset.x) < 1e-6 && Math.abs(offset.z) < 1e-6, "clearance shifts geometry only vertically in gameplay space");
    return entry;
  };
  const lowTarget = { ...targetFor("hit", "great"), kind: "punch", family: "straight", cell: 9, heightWorldY: -.7 };
  const low = parts(buildGameplaySceneModel({ ...frame(CENTER_MS, lowTarget), presentation: "boxing_collider" })).label;
  assert.deepEqual(low.position, { x: -.5, y: -.7, z: 0 }, "actual contact model anchor is not relocated");
  const first = stage(low);
  assert.ok(first.quad.getLocalPosition().y > .17, "demonstrated default-scale low contact receives only required clearance");
  for (const euler of [[0, 0, 0], [-30, 20, 0], [25, -15, 35], [0, 90, 80]]) {
    rotation = new pc.Quat().setFromEulerAngles(...euler);
    for (const source of [low, boxing.label, great.label, miss.label]) {
      for (const scale of [1, 1.2, 4]) stage({ ...source, feedback: { ...source.feedback, scale } });
    }
  }
  rotation = new pc.Quat();
  const ordinary = stage(great.label);
  assert.deepEqual(ordinary.quad.getLocalPosition().toArray(), [0, 0, 0], "pooled glyph resets clearance at an ordinary safe anchor");
  // Parent's lowered XR track case must not be mistaken for the default flat floor.
  const xrJoin = { nearZ: 4, edgeZ: 0, floorTopY: -2.62, trackY: -2.6225, joinWidth: 6.3, depthWU: 108 };
  // Guest Flow: eye at 1.6 m, lane origin at .798 m, .6 m per world unit.
  // The full word must sit just above water without requiring an upward glance.
  const flowJoin = { ...xrJoin, nearZ: 1.51, joinWidth: 4.2, depthWU: 72 };
  for (const cell of [5, 6]) {
    const missTarget = { ...targetFor('miss', 'miss'), cell };
    const word = parts(buildGameplaySceneModel({ ...frame(COMMIT_MS, missTarget), xrTrackJoin: flowJoin })).label;
    assert.equal(word.position.x, (cell === 5 ? -1 : 1) * .78 * flowJoin.joinWidth);
    const elevation = Math.atan2(.798 + .6 * word.position.y - 1.6, .82 - .6 * word.position.z);
    const clearance = 400 * .8492 * Math.tan(elevation) - word.feedback.apparentHeightCssPx / 2;
    assert.ok(clearance > 0 && clearance < 12, 'XR Miss stays just above the Quest 3 horizon');
  }
  const xrModel = buildGameplaySceneModel({ ...frame(CENTER_MS, { ...lowTarget, heightWorldY: -1.6 }), presentation: "boxing_collider", xrTrackJoin: xrJoin });
  const xrTrack = xrModel.objects.find((object) => object.kind === "track");
  const split = parts(xrModel).label;
  assert.ok(split.position.x < -xrJoin.joinWidth/2 && split.position.y > 0 && split.position.z < 0);
  for(const [cell,side,hand] of [[5,-1,'right'],[6,1,'left']]){
    for(const judgement of ['hit','miss']){
      const target={...targetFor(judgement,judgement==='hit'?'great':'miss'),cell,hand};
      const label=parts(buildGameplaySceneModel({...frame(judgement==='hit'?CENTER_MS:COMMIT_MS,target),xrTrackJoin:xrJoin})).label;
      assert.ok(label.position.x*side>xrJoin.joinWidth/2,'physical column wins over crossing hand');
      assert.equal(label.position.y,split.position.y);
      assert.equal(label.position.y, .54*xrJoin.joinWidth, 'keep both sides at the low gaze height');
      assert.ok(label.feedback.apparentHeightCssPx <= 24,'keep split words inside the panel gap');
      const glyph=stage(label,xrTrack.position.y);
      const color=renderer.entityMaterials.get(glyph.quad).diffuse;
      assert.equal(color.toString(false),judgement==='hit'?'#ffd166':'#ffffff','gold Great tint resets for colored Miss texture');
    }
  }
  // A late miss can still be visible when the next hit lands on the same side.
  const concurrent = { ...frame(COMMIT_MS + 50, null), targets: [
    { ...targetFor('miss','miss'), id:'old-left' },
    { ...targetFor('hit','great'), id:'new-left', beatCenterMs:COMMIT_MS+50 },
    { ...targetFor('miss','miss'), id:'right', cell:6 },
  ] };
  const words = model => model.objects.filter(o => o.kind === 'feedback').map(o => o.targetId).sort();
  assert.deepEqual(words(buildGameplaySceneModel(concurrent)), ['new-left','old-left','right']);
  assert.deepEqual(words(buildGameplaySceneModel({...concurrent,xrTrackJoin:xrJoin})), ['new-left','right']);
  // Keep exercising the low-anchor floor guard independently of split placement.
  const xrWord = {...split,position:{x:-.5,y:-1.6,z:0}};
  assert.equal(xrTrack.position.y, -2.6225, "clearance consumes the actual current model track top");
  assert.deepEqual(stage(xrWord, xrTrack.position.y).quad.getLocalPosition().toArray(), [0, 0, 0], "safe XR word is not spuriously raised toward the flat floor");
  const penetratingXr = {...split,position:{x:-.5,y:-2.5,z:0}};
  assert.ok(stage(penetratingXr, xrTrack.position.y).quad.getLocalPosition().y > 0, "real penetration still receives clearance at a lowered XR floor");
  const flatTrack = buildGameplaySceneModel(frame(CENTER_MS, targetFor("hit", "great"))).objects.find((object) => object.kind === "track");
  renderer.acquirePrimitiveEntity = () => null; // unrelated track GPU staging is not part of this source-only check
  renderer.applyHazardGlow = () => {};
  renderer.app = { renderNextFrame: false };
  for (const track of [flatTrack, xrTrack, flatTrack, xrTrack]) {
    renderer.updateSceneObjects([track, xrWord], xrModel.guidance);
    assert.equal(renderer.feedbackTextFrame[0].trackY, track.position.y, "feedback dispatch refreshes the current surface each frame");
    assert.equal(renderer.feedbackPool[0].quad.getLocalPosition().y > 0, track === flatTrack, "same pooled label refreshes clearance on each floor switch");
  }
  renderer.setFeedbackTextVisible(false);
  renderer.updateSceneObjects([flatTrack, xrWord], xrModel.guidance);
  renderer.setFeedbackTextVisible(true);
  assert.ok(renderer.feedbackPool[0].quad.getLocalPosition().y > 0, "paused restore uses latest hidden frame's flat track");
  renderer.setFeedbackTextVisible(false);
  renderer.updateSceneObjects([xrTrack, xrWord], xrModel.guidance);
  renderer.setFeedbackTextVisible(true);
  assert.deepEqual(renderer.feedbackPool[0].quad.getLocalPosition().toArray(), [0, 0, 0], "paused restore uses latest hidden frame's lowered XR track");
  assert.equal(renderer.feedbackPool.length, 1, "clearance reuses the normal bounded glyph pool");
  renderer.gameplayLaneRoot.destroy();
  material.destroy();
}
console.log("Feedback validation passed: four tiers, unchanged anchors/timing, native billboard floor clearance, pooled reset and physical depth.");
