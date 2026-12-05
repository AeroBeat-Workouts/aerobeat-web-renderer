// @ts-check
// Actual production actor and skin palette on NullGraphicsDevice: NOT GPU pixels.
import assert from "node:assert/strict";
import * as pc from "playcanvas";
import { GhostActor, normalizeGhostFrame, alignGhostLegFrames } from "../src/ghost-actor.js";
import { judgeToPresentationPoint } from "@aerobeat/web-contracts/equipment-contracts";
import { createEquipmentConfigIdentity, createResolvedEquipmentPose,
  equipmentEulerDegreesToQuaternion, saberCapsuleGeometry, gloveObbGeometry
} from "@aerobeat/web-contracts/equipment-pose-contracts";

const configIdentity = createEquipmentConfigIdentity({schema:"aerobeat/equipment_config_identity", version:1,
  algorithm:"sha256", value:"1".repeat(64)});
/** @param {'flow'|'boxing'} mode */
function frame(mode = "flow") {
  return {mode, head:{x:1.5, y:2.95, z:.2, orientation:equipmentEulerDegreesToQuaternion({x:3,y:0,z:-4})},
    rig:{eyeHeight:2.95, shoulderWidth:.78, armLength:1.13}, stance: /** @type {'orthodox'|'southpaw'} */ ("orthodox"), opacity:.6,
    equipmentPoses: ["left_wrist", "right_wrist"].map((role, i) => createResolvedEquipmentPose({
      role: /** @type {'left_wrist'|'right_wrist'} */ (role), mode,
      anchor:{x:1.5 + (i ? 1 : -1) * .6, y:2.1, z:.05}, scale:i ? .8 : 1.2,
      orientation:equipmentEulerDegreesToQuaternion(i ? {x:-30,y:25,z:-65} : {x:25,y:-35,z:80}),
      geometryIdentity:mode === "flow" ? saberCapsuleGeometry.identity : gloveObbGeometry.identity, configIdentity}))};
}
const canvas = {id:"ghost-follow-source", width:100, height:100};
const device = new pc.NullGraphicsDevice(canvas, {}), app = new pc.AppBase(canvas), options = new pc.AppOptions();
options.graphicsDevice = device; options.componentSystems = [pc.RenderComponentSystem]; app.init(options);
let cases = 0;
/** @param {number} a @param {number} b @param {string} message @param {number} [epsilon] */
function near(a, b, message, epsilon = 2e-6) { assert.ok(Math.abs(a - b) < epsilon, `${message}: ${a} != ${b}`); }
/** @param {number[]} a @param {number[]} b @param {string} message */
function vectorNear(a, b, message) { assert.equal(a.length, b.length); a.forEach((v, i) => near(v, b[i], message)); }
/** @param {pc.Entity} part @param {number} end */
const endpoint = (part, end) => part.getLocalTransform().transformPoint(new pc.Vec3(0, end * .5, 0)).toArray();
/** @param {GhostActor} actor */
function palette(actor) { assert.ok(actor.body); return Array.from(actor.body.palette); }
/** @param {GhostActor} actor @param {ReturnType<typeof frame>} input */
function stage(actor, input) { const normalized = normalizeGhostFrame(input); assert.ok(normalized); actor.setFrame(app, app.root, normalized); }
/** @param {string} name @param {(actor:GhostActor)=>void} run */
function test(name, run) {
  const actor = new GhostActor();
  try { run(actor); console.log(`ok ${++cases} - ${name}`); } finally { actor.destroy(); }
}
/** Assert raw transforms even while the secondary body is actively moving.
 * @param {GhostActor} actor @param {ReturnType<typeof frame>} input */
function authoritative(actor, input) {
  const projected = judgeToPresentationPoint(input.head);
  vectorNear(actor.parts[0].getLocalPosition().toArray(), [projected.x, projected.y, input.head.z], "raw head anchor");
  vectorNear(actor.parts[0].getLocalRotation().toArray(), Object.values(input.head.orientation), "raw head quaternion");
  for (let side = 0; side < 2; side++) {
    const supplied = input.equipmentPoses.find(p => p.role === (side ? "right_wrist" : "left_wrist")); assert.ok(supplied);
    const anchor = judgeToPresentationPoint(supplied.anchor), q = supplied.orientation;
    const grip = input.mode === "flow" ? new pc.Quat(q.x,q.y,q.z,q.w).transformVector(new pc.Vec3(.09 * supplied.scale,0,0)) : pc.Vec3.ZERO;
    const wrist = actor.wrists[side], hand = actor.parts[12 + side * 3];
    vectorNear(wrist.getLocalPosition().toArray(), [anchor.x, anchor.y, supplied.anchor.z], "raw equipment anchor");
    vectorNear(wrist.getLocalScale().toArray(), [supplied.scale,supplied.scale,supplied.scale], "raw equipment scale");
    vectorNear(wrist.getLocalRotation().toArray(), Object.values(q), "equipment quaternion including roll");
    vectorNear(hand.getLocalRotation().toArray(), Object.values(q), "hand quaternion including roll");
    vectorNear(hand.getLocalPosition().toArray(), [anchor.x + grip.x, anchor.y + grip.y, supplied.anchor.z + grip.z], "canonical hand anchor");
    if (input.mode === "flow") vectorNear(actor.parts[16 + side * 3].getPosition().toArray(), hand.getPosition().toArray(), "actual Flow hilt meets hand");
    near(actor.parts[10 + side * 3].getLocalScale().y, input.rig.armLength * .58 / 1.13, "fixed calibrated upper arm");
    near(actor.parts[11 + side * 3].getLocalScale().y, input.rig.armLength * .55 / 1.13, "fixed calibrated forearm");
    for (const [index, ratio] of [[10,.58], [11,.55]]) {
      const part = actor.parts[index + side * 3], a = endpoint(part, -1), b = endpoint(part, 1);
      near(Math.hypot(...a.map((v,i) => v - b[i])), input.rig.armLength * ratio / 1.13, "actual fixed arm endpoint length");
    }
    for (const [index, length] of [[4,.64], [5,.72]]) {
      const part = actor.parts[index + side * 3], a = endpoint(part, -1), b = endpoint(part, 1);
      near(Math.hypot(...a.map((v,i) => v - b[i])), length * input.rig.eyeHeight / 2.95, "fixed leg segment");
    }
  }
  assert.ok(palette(actor).every(Number.isFinite), "real skin palette remains finite");
}
/** @param {ReturnType<typeof frame>} input */
function moved(input) {
  const result = structuredClone(input); result.head.x += .14; result.head.z += .08;
  result.head.orientation = equipmentEulerDegreesToQuaternion({x:8,y:12,z:7});
  result.equipmentPoses = result.equipmentPoses.map((p, i) => ({...p, anchor:{x:p.anchor.x + .16,y:p.anchor.y + .03,z:p.anchor.z - .06},
    orientation:equipmentEulerDegreesToQuaternion(i ? {x:45,y:30,z:-110} : {x:-35,y:45,z:125})}));
  return result;
}
try {
  for (const mode of /** @type {const} */ (["flow", "boxing"])) {
    test(`${mode}: positive16ms lag and settle preserve raw head/tools and actual skin`, actor => {
      const base = frame(mode), target = moved(base), reference = new GhostActor();
      try {
        stage(actor, base); actor.setEffectTime(1000); authoritative(actor, base);
        const before = endpoint(actor.parts[2], 1), oldPalette = palette(actor);
        stage(reference, target); const settled = endpoint(reference.parts[2], 1);
        stage(actor, target); authoritative(actor, target);
        actor.setEffectTime(1016); authoritative(actor, target);
        const lagged = endpoint(actor.parts[2], 1);
        assert.ok(settled[0] > before[0] + .05, "fixture actually moves inferred chest");
        assert.ok(lagged[0] > before[0] && lagged[0] < settled[0] - .02, "cosmetic chest lags target after positive dt");
        assert.notDeepEqual(palette(actor), oldPalette, "production skin palette follows changed pose");
        const pausePalette = palette(actor), pauseState = structuredClone(actor.bodyFollow);
        for (let i = 0; i < 25; i++) { stage(actor, target); actor.setEffectTime(1016); }
        assert.deepEqual(palette(actor), pausePalette, "same clock and same pose freeze actual skin palette exactly");
        assert.deepEqual(actor.bodyFollow, pauseState, "pause freezes spring velocity as well as position");
        for (let ms = 1032; ms <= 3016; ms += 16) { stage(actor, target); actor.setEffectTime(ms); authoritative(actor, target); }
        vectorNear(endpoint(actor.parts[2], 1), settled, "cosmetic chest settles onto unsmoothed target");
      } finally { reference.destroy(); }
    });
  }
  test("backwards seek and >=250ms gap reset the actual cosmetic pose", actor => {
    const base = frame(), target = moved(base), reference = new GhostActor();
    try {
      stage(actor, base); actor.setEffectTime(1000); stage(actor, target); actor.setEffectTime(1016);
      stage(reference, target); const expected = endpoint(reference.parts[2], 1);
      actor.setEffectTime(900); vectorNear(endpoint(actor.parts[2], 1), expected, "backwards seek snaps");
      stage(actor, base); actor.setEffectTime(916);
      stage(actor, target); actor.setEffectTime(1166);
      vectorNear(endpoint(actor.parts[2], 1), expected, "exact250ms gap snaps");
      assert.ok(actor.bodyFollow); assert.ok(actor.bodyFollow.velocity.every(v => v === 0), "seek/gap zero spring velocity");
    } finally { reference.destroy(); }
  });
  test("explicit reset handles small100ms forward seek", actor => {
    const base = frame(), target = moved(base), reference = new GhostActor();
    try {
      stage(actor, base); actor.setEffectTime(1000); stage(actor, target); actor.setEffectTime(1016);
      actor.resetFollow(); assert.equal(actor.bodyFollow, null); assert.equal(actor.followTarget, null);
      stage(actor, target); actor.setEffectTime(1116); stage(reference, target);
      vectorNear(endpoint(actor.parts[2], 1), endpoint(reference.parts[2], 1), "small explicit seek resets cosmetic body");
      assert.ok(actor.bodyFollow); assert.ok(actor.bodyFollow.velocity.every(v => v === 0));
    } finally { reference.destroy(); }
  });
  test("mode, rig and stance changes clear follow history", actor => {
    for (const change of ["mode", "rig", "stance"]) {
      actor.hide(); const base = frame(); stage(actor, base); actor.setEffectTime(1000);
      stage(actor, moved(base)); actor.setEffectTime(1016);
      let target = moved(base);
      if (change === "mode") target = moved(frame("boxing"));
      if (change === "rig") target.rig = {eyeHeight:3.1, shoulderWidth:.82, armLength:1.2};
      if (change === "stance") target.stance = "southpaw";
      stage(actor, target); actor.setEffectTime(1032); authoritative(actor, target);
      assert.ok(actor.bodyFollow); assert.ok(actor.bodyFollow.velocity.every(v => v === 0), `${change} resets velocity`);
      near(actor.floorY ?? NaN, target.head.y - target.rig.eyeHeight, `${change} resets inferred floor`);
    }
  });
  test("hide, zero opacity and destroy clear current frame/floor/history", actor => {
    const input = frame(); stage(actor, input); actor.setEffectTime(1000);
    actor.hide(); assert.equal(actor.bodyFollow, null); assert.equal(actor.followTarget, null);
    assert.equal(actor.currentFrame, null); assert.equal(actor.floorY, null); assert.equal(actor.visible, false);
    const elevated = frame(); elevated.head.y += .2; stage(actor, elevated); actor.setEffectTime(1016);
    near(actor.floorY ?? NaN, .2, "reappearance establishes new inferred floor");
    stage(actor, {...elevated,opacity:0}); assert.equal(actor.currentFrame, null); assert.equal(actor.floorY, null);
    stage(actor, input); actor.setEffectTime(1032); actor.destroy();
    assert.equal(actor.bodyFollow, null); assert.equal(actor.currentFrame, null); assert.equal(actor.floorY, null);
  });
  test("no-clock repeated frames snap without invented elapsed time", actor => {
    const base = frame(), target = moved(base), reference = new GhostActor();
    try { stage(actor, base); stage(actor, target); stage(reference, target);
      vectorNear(endpoint(actor.parts[2], 1), endpoint(reference.parts[2], 1), "no-clock snap");
      assert.equal(actor.bodyFollow, null); authoritative(actor, target);
    } finally { reference.destroy(); }
  });
  for (const mode of /** @type {const} */ (["flow", "boxing"])) {
    test(`${mode}: modest head crouch keeps reachable foot soles grounded and legs fixed`, actor => {
      const input = frame(mode); stage(actor, input); actor.setEffectTime(1000);
      const floor = input.head.y - input.rig.eyeHeight;
      const soles = () => [6,9].map(index => actor.parts[index].getLocalPosition().y - actor.parts[index].getLocalScale().y / 2);
      for (const sole of soles()) near(sole, floor, "initial cosmetic sole on inferred floor");
      const crouch = structuredClone(input); crouch.head.y -= .18;
      for (let ms = 1016; ms <= 2216; ms += 16) {
        stage(actor, crouch); actor.setEffectTime(ms); authoritative(actor, crouch);
        for (const sole of soles()) near(sole, floor, "reachable crouch keeps foot sole fixed");
        near(actor.floorY ?? NaN, floor, "floor never follows crouching head");
      }
    });
  }
  test("headWidth grows actual deformed head vertices; world bone matrices match runtime skin", actor => {
    const input = frame(); stage(actor, input); actor.setEffectTime(1000);
    const headSpan = () => {
      assert.ok(actor.body);
      const surface = actor.surface, matrices = Array.from({length:16}, (_, i) =>
        new pc.Mat4().set(Array.from(actor.body.palette.slice(i * 16, i * 16 + 16))));
      let min = Infinity, max = -Infinity, count = 0;
      for (let i = 0; i < surface.positions.length / 3; i++) {
        if (surface.anatomy[i] !== 0) continue;
        const rest = new pc.Vec3(...surface.positions.slice(i * 3, i * 3 + 3)), posed = new pc.Vec3();
        for (let k = 0; k < 4; k++) {
          const slot = i * 4 + k;
          posed.add(matrices[surface.joints[slot]].transformPoint(rest).mulScalar(surface.weights[slot]));
        }
        min = Math.min(min, posed.x); max = Math.max(max, posed.x); count++;
      }
      assert.ok(count > 10, "fixture measures actual head-owned surface vertices");
      return max - min;
    };
    const defaultSpan = headSpan(); actor.setBodyProfile({headWidth:1.35});
    const widerSpan = headSpan();
    assert.ok(widerSpan > defaultSpan * 1.2, `profile must survive inverse-bind/runtime cancellation: ${widerSpan} vs ${defaultSpan}`);
    assert.ok(actor.body); assert.ok(actor.bodyEntity);
    const worldBones = actor.boneWorldMatrices; assert.ok(worldBones instanceof Float32Array); assert.equal(worldBones.length, 256);
    const surface = actor.surface, index = surface.anatomy.findIndex(owner => owner === 0);
    assert.ok(index >= 0);
    const rest = new pc.Vec3(...surface.positions.slice(index * 3, index * 3 + 3)), worldSkin = new pc.Vec3(), localSkin = new pc.Vec3();
    for (let k = 0; k < 4; k++) {
      const slot = index * 4 + k, joint = surface.joints[slot], weight = surface.weights[slot];
      const world = new pc.Mat4().set(Array.from(worldBones.slice(joint * 16, joint * 16 + 16)));
      const inverse = new pc.Mat4().set(Array.from(surface.inverseBindMatrices.slice(joint * 16, joint * 16 + 16)));
      worldSkin.add(new pc.Mat4().mul2(world, inverse).transformPoint(rest).mulScalar(weight));
      const local = new pc.Mat4().set(Array.from(actor.body.palette.slice(joint * 16, joint * 16 + 16)));
      localSkin.add(local.transformPoint(rest).mulScalar(weight));
    }
    actor.bodyEntity.getWorldTransform().transformPoint(localSkin, localSkin);
    worldSkin.toArray().forEach((v, i) => near(v, localSkin.toArray()[i], "world LBS includes presentation root exactly once", 2e-5));
  });
  test("solid mask reuses exact production triangle streams/palette and restores particles", actor => {
    const input = frame(); stage(actor, input); actor.setEffectTime(1000); actor.setStyle("particles");
    assert.ok(actor.body); const body = actor.body, beforePalette = palette(actor), instance = body.instance;
    const streams = body.meshes.map(mesh => {
      const positions = [], joints = [], weights = [];
      mesh.getPositions(positions); mesh.getVertexStream(pc.SEMANTIC_ATTR8, joints); mesh.getVertexStream(pc.SEMANTIC_ATTR9, weights);
      return {positions,joints,weights};
    });
    assert.deepEqual(streams[0], streams[1], "triangle and point meshes upload identical positions/joints/weights");
    assert.deepEqual(streams[0].positions, Array.from(actor.surface.positions));
    assert.deepEqual(streams[0].joints, Array.from(actor.surface.joints));
    assert.deepEqual(streams[0].weights, Array.from(actor.surface.weights));
    assert.equal(instance.mesh, body.meshes[1]); actor.setSolidMask(true);
    assert.equal(actor.body, body); assert.equal(body.instance, instance); assert.equal(instance.mesh, body.meshes[0]);
    assert.deepEqual(palette(actor), beforePalette, "mask never changes actual skin matrices");
    assert.equal(body.material.getParameter("uSolidMask").data, 1);
    assert.equal(body.material.getParameter("uParticles").data, 0); assert.equal(body.material.depthWrite, true);
    assert.match(body.material.shaderDesc.fragmentGLSL, /if\(uSolidMask>\.5\)\{gl_FragColor=vec4\(1\.0\);return;\}/,
      "source mask branch outputs opaque white independent of supplied opacity; not a GPU compilation assertion");
    assert.equal(body.entity.render.meshInstances.length, 1); assert.equal(actor.describe().bodyDrawCalls, 1);
    assert.equal(actor.describe().bodyTextureCount, 0);
    actor.setSolidMask(false); assert.equal(instance.mesh, body.meshes[1]);
    assert.equal(body.material.getParameter("uSolidMask").data, 0);
    assert.equal(body.material.getParameter("uParticles").data, 1); assert.equal(body.material.depthWrite, false);
    assert.deepEqual(palette(actor), beforePalette);
    body.meshes.forEach((mesh, i) => {
      const positions = [], joints = [], weights = [];
      mesh.getPositions(positions); mesh.getVertexStream(pc.SEMANTIC_ATTR8, joints); mesh.getVertexStream(pc.SEMANTIC_ATTR9, weights);
      assert.deepEqual({positions,joints,weights}, streams[i], "mask roundtrip never rewrites uploaded vertex streams");
    });
  });
  for (const mode of /** @type {const} */ (["flow", "boxing"])) {
    test(`${mode}: profiled GPU indices and packed streams match the selected CPU surface`, actor => {
      stage(actor, frame(mode)); actor.setEffectTime(1000);
      const defaultIndices = Array.from(actor.surface.indices);
      actor.setBodyProfile({chestWidth:1.06});
      assert.notDeepEqual(Array.from(actor.surface.indices), defaultIndices, "regression fixture must change topology");
      assert.ok(actor.body);
      const uploadedIndices = []; actor.body.meshes[0].getIndices(uploadedIndices);
      assert.deepEqual(uploadedIndices, Array.from(actor.surface.indices), "GPU must upload the provided profile indices, never default topology");
      assert.equal(actor.body.meshes[0].primitive[0].count, actor.surface.indices.length);
      const vertexCount = actor.surface.positions.length / 3;
      for (const index of uploadedIndices) assert.ok(index >= 0 && index < vertexCount);
      for (const mesh of actor.body.meshes) {
        const positions = [], normals = [], joints = [], weights = [];
        mesh.getPositions(positions); mesh.getNormals(normals);
        mesh.getVertexStream(pc.SEMANTIC_ATTR8, joints); mesh.getVertexStream(pc.SEMANTIC_ATTR9, weights);
        for (const [key, actual] of Object.entries({positions,normals,joints,weights})) assert.deepEqual(actual, Array.from(actor.surface[key]), `profile CPU/GPU ${key}`);
      }
      for (let t = 0; t < uploadedIndices.length; t += 3) {
        const owners = uploadedIndices.slice(t,t+3).map(i => actor.surface.anatomy[i]);
        assert.ok(!(owners.some(o => o >= 10) && owners.some(o => o >= 3 && o <= 9)), "actual GPU triangle must not bridge arm to hip/leg");
      }
      actor.setStyle("particles"); actor.setSolidMask(true);
      assert.equal(actor.body.instance.mesh, actor.body.meshes[0]);
      const maskIndices = []; actor.body.instance.mesh.getIndices(maskIndices);
      assert.deepEqual(maskIndices, uploadedIndices, "solid mask retains exact profile-specific topology");
      authoritative(actor, frame(mode));
    });
  }
  for(const mode of /** @type {const} */ (["flow","boxing"])){
    for(const s of [1,1.2]){
      test(`${mode}: canonical bind arm widths scale once with profile and rig ${s}`, actor=>{
        const input=frame(mode);
        input.rig={eyeHeight:2.95*s,shoulderWidth:.78*s,armLength:1.13*s};
        stage(actor,input); authoritative(actor,input);
        const original=[10,11,13,14].map(i=>actor.parts[i].getLocalScale().x);
        for(const radius of [1,1.4]){
          actor.setBodyProfile({armRadius:radius});stage(actor,input);authoritative(actor,input);
          for(const [k,i] of [10,11,13,14].entries()){
            const bindWidth=Math.hypot(...actor.surface.bindMatrices.slice(i*16,i*16+3));
            const scale=actor.parts[i].getLocalScale();
            near(scale.x,bindWidth*s,"actual arm X width equals profiled canonical bind width times rig scale");
            near(scale.z,bindWidth*s,"actual arm Z width equals profiled canonical bind width times rig scale");
            near(scale.x/original[k],radius,"armRadius multiplies width once, not squared");
            const expectedLength=input.rig.armLength*(i===10||i===13 ? .58 : .55)/1.13;
            near(scale.y,expectedLength,"canonical transverse width correction preserves calibrated arm length");
          }
        }
      });
    }
    test(`${mode}: first neutral head calibrates floor0 and later raised head never rebases it`, actor=>{
      const neutral=frame(mode);neutral.head.orientation={x:0,y:0,z:0,w:1};
      stage(actor,neutral);actor.setEffectTime(1000);authoritative(actor,neutral);
      near(actor.floorY??NaN,0,"first head2.95 minus eyeHeight2.95 establishes floor0");
      const current=structuredClone(neutral);current.head.y=mode==="flow"?3:3.1;
      assert.deepEqual(current.rig,neutral.rig);assert.equal(current.mode,neutral.mode);
      assert.ok(current.head.y-current.rig.eyeHeight>0,"raised head would expose accidental floor recalibration");
      stage(actor,current);actor.setEffectTime(1016);authoritative(actor,current);
      near(actor.floorY??NaN,0,"held floor remains0 after current observed head pose");
      for(let ms=1032;ms<=1416;ms+=16){stage(actor,current);actor.setEffectTime(ms);}
      near(actor.floorY??NaN,0,"held floor remains0 after cosmetic follow settles");authoritative(actor,current);
    });
  }
  test("neutral neck skin retains its bind width and never reverses during crouch lag", actor => {
    const input = frame(); input.head.orientation = {x:0,y:0,z:0,w:1};
    input.equipmentPoses = input.equipmentPoses.map(p => createResolvedEquipmentPose({...p,anchor:{...p.anchor,z:.2}}));
    stage(actor,input); actor.setEffectTime(1000);
    const surface = actor.surface;
    let selected = 0, maxRestError = 0;
    for (let i = 0; i < surface.anatomy.length; i++) {
      if (surface.anatomy[i] !== 1) continue;
      const rest = new pc.Vec3(...surface.positions.slice(i*3,i*3+3)), posed = new pc.Vec3();
      for (let k = 0; k < 4; k++) {
        const n = i*4+k, joint = surface.joints[n];
        const matrix = new pc.Mat4().set(Array.from(actor.body.palette.slice(joint*16,joint*16+16)));
        posed.add(matrix.transformPoint(rest).mulScalar(surface.weights[n]));
      }
      const expected = new pc.Vec3(rest.x,rest.y,rest.z+input.head.z);
      maxRestError = Math.max(maxRestError,posed.distance(expected)); selected++;
    }
    assert.ok(selected > 10);
    assert.ok(maxRestError < 2e-6, `actual neutral neck vertices must retain canonical width/rest shape, error=${maxRestError}`);
    const crouch = structuredClone(input); crouch.head.y -= .35;
    stage(actor,crouch); actor.setEffectTime(1016);
    assert.ok(actor.parts[1].getLocalRotation().transformVector(pc.Vec3.UP).y > 0, "neck +Y must still point upward during actual delayed body motion");
    authoritative(actor,crouch);
  });
  test("foot profile grows actual deformed foot width/length without changing foot TRS", actor => {
    const input=frame(); stage(actor,input);
    const span=()=>{
      assert.ok(actor.body);
      const surface=actor.surface, matrices=Array.from({length:16},(_,j)=>
        new pc.Mat4().set(Array.from(actor.body.palette.slice(j*16,j*16+16))));
      const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity]; let count=0;
      for(let i=0;i<surface.anatomy.length;i++) {
        if(surface.anatomy[i]!==6) continue;
        const rest=new pc.Vec3(...surface.positions.slice(i*3,i*3+3)),posed=new pc.Vec3();
        for(let k=0;k<4;k++) { const n=i*4+k; posed.add(matrices[surface.joints[n]].transformPoint(rest).mulScalar(surface.weights[n])); }
        posed.toArray().forEach((v,k)=>{min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],v);}); count++;
      }
      assert.ok(count>10,"measure actual foot-owned surface vertices, not bone/rest extents");
      return max.map((v,k)=>v-min[k]);
    };
    const transforms=[6,9].map(i=>({position:actor.parts[i].getLocalPosition().toArray(),rotation:actor.parts[i].getLocalRotation().toArray(),scale:actor.parts[i].getLocalScale().toArray()}));
    const before=span(), s=input.rig.eyeHeight/2.95;
    for(const i of [6,9]) vectorNear(actor.parts[i].getLocalScale().toArray(),[.25*s,.2*s,.46*s],"original fixed foot part scale");
    actor.setBodyProfile({footWidth:1.5,footLength:1.5});
    const after=span();
    assert.ok(after[0]>=before[0]*1.2,`deformed foot X width grows >=20%: ${before[0]} -> ${after[0]}`);
    assert.ok(after[2]>=before[2]*1.2,`deformed foot Z length grows >=20%: ${before[2]} -> ${after[2]}`);
    for(const [side,i] of [6,9].entries()) {
      vectorNear(actor.parts[i].getLocalPosition().toArray(),transforms[side].position,"geometry-only foot knobs preserve position");
      vectorNear(actor.parts[i].getLocalRotation().toArray(),transforms[side].rotation,"geometry-only foot knobs preserve rotation");
      vectorNear(actor.parts[i].getLocalScale().toArray(),transforms[side].scale,"geometry-only foot knobs preserve scale");
      vectorNear(actor.parts[i].getLocalScale().toArray(),[.25*s,.2*s,.46*s],"profile must not enlarge foot TRS to cancel bind multiplier");
    }
    authoritative(actor,input);
  });
  // Numeric poses from round4-parent-gpu-fit-003/iteration-000 profile.json and
  // runtime-candidate/src/review/ghosts-fit-fixtures.js. Embedded, not an assembly dependency.
  for (const mode of /** @type {const} */ (["flow", "boxing"])) {
    test(`${mode}: observed coarse knee pose retains half-weight skin volume without frame twist`, actor => {
      const input = frame(mode); actor.setBodyProfile({thighRadius:1.36,calfRadius:1.36}); stage(actor,input);
      assert.ok(actor.body);
      // Smallest singular value of an actual weighted palette's linear block.
      const smallest = matrix => {
        let a = Array.from({length:3}, (_,i) => Array.from({length:3}, (_,j) =>
          [0,1,2].reduce((sum,k) => sum + matrix[k+i*4]*matrix[k+j*4],0)));
        for (let n=0;n<32;n++) {
          const [p,q] = [[0,1],[0,2],[1,2]].sort((u,v) => Math.abs(a[v[0]][v[1]])-Math.abs(a[u[0]][u[1]]))[0];
          if (Math.abs(a[p][q]) < 1e-14) break;
          const angle=.5*Math.atan2(2*a[p][q],a[q][q]-a[p][p]), c=Math.cos(angle), s=Math.sin(angle);
          const rotation=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>Number(i===j)));
          rotation[p][p]=rotation[q][q]=c; rotation[p][q]=s; rotation[q][p]=-s;
          a=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>
            [0,1,2].reduce((sum,k)=>sum+[0,1,2].reduce((v,l)=>v+rotation[k][i]*a[k][l]*rotation[l][j],0),0)));
        }
        return Math.sqrt(Math.max(0,Math.min(a[0][0],a[1][1],a[2][2])));
      };
      for (const side of [0,1]) {
        const sign=side ? 1 : -1, index=4+side*3, pelvisY=mode==="flow" ? 1.565 : 1.59;
        const hip=[sign*.20,pelvisY-.10,0], kneeZ=mode==="flow" ? .16 : .08;
        const knee=[sign*.585,hip[1]-Math.sqrt(.64**2-.385**2-kneeZ**2),kneeZ];
        const ankleX=sign*(mode==="flow" ? .57 : .70);
        const ankle=[ankleX,knee[1]-Math.sqrt(.72**2-(ankleX-knee[0])**2-kneeZ**2),0];
        actor.limb(index,hip,knee,.25*1.36); actor.limb(index+1,knee,ankle,.19*1.36);
        actor.pose(index+2,[ankle[0]+sign*.07,ankle[1]-.14,-.10],[.25,.2,.46]);
        const thigh=actor.parts[index], shin=actor.parts[index+1], foot=actor.parts[index+2];
        foot.setLocalEulerAngles(0,-sign*1.05*180/Math.PI,0);
        const unchanged=[thigh,shin,foot].map(part=>({position:part.getLocalPosition().toArray(),scale:part.getLocalScale().toArray(),ends:[endpoint(part,-1),endpoint(part,1)]}));
        const footRotation=foot.getLocalRotation().toArray();
        const thighY=thigh.getLocalRotation().transformVector(pc.Vec3.UP), shinY=shin.getLocalRotation().transformVector(pc.Vec3.UP);
        const bend=Math.acos(Math.max(-1,Math.min(1,thighY.dot(shinY)))), lowerBound=Math.cos(bend/2);
        actor.body.update(actor.parts,1);
        const oldPalette=palette(actor), oldHalf=oldPalette.slice(index*16,index*16+16).map((v,k)=>(v+oldPalette[(index+1)*16+k])/2);
        assert.ok(smallest(oldHalf)<lowerBound-.1,"observed independently rotated fixture reproduces excess twist/collapse");
        alignGhostLegFrames(thigh,shin,foot); actor.body.update(actor.parts,1);
        for (const [i,part] of [thigh,shin,foot].entries()) {
          vectorNear(part.getLocalPosition().toArray(),unchanged[i].position,"alignment preserves center");
          vectorNear(part.getLocalScale().toArray(),unchanged[i].scale,"alignment preserves scale");
          if (i<2) for (const end of [-1,1]) vectorNear(endpoint(part,end),unchanged[i].ends[(end+1)/2],"alignment preserves limb endpoint");
        }
        vectorNear(foot.getLocalRotation().toArray(),footRotation,"foot rotation stays authoritative");
        authoritative(actor,input);
        const matrices=[index,index+1].map(j=>new pc.Mat4().set(Array.from(actor.body.palette.slice(j*16,j*16+16))));
        const linear=matrices.map(m=>Array.from(m.data));
        const relative=Math.acos(Math.max(-1,Math.min(1,([0,1,2].reduce((sum,r)=>sum+[0,1,2].reduce((v,c)=>v+linear[0][r+c*4]*linear[1][r+c*4],0),0)-1)/2)));
        near(relative,bend,"relative frame rotation equals physical bend",2e-5);
        assert.ok(smallest(linear[0].map((v,k)=>(v+linear[1][k])/2))>=lowerBound-2e-5,"actual half palette retains physical-bend volume");
        const bind=new pc.Mat4().set(Array.from(actor.surface.bindMatrices.slice(index*16,index*16+16)));
        const joint=bind.transformPoint(new pc.Vec3(0,.5,0));
        vectorNear(matrices[0].transformPoint(joint).toArray(),matrices[1].transformPoint(joint).toArray(),"bind knee maps to same posed joint");
        let selected=0;
        for (let i=0;i<actor.surface.anatomy.length;i++) {
          const rest=new pc.Vec3(...actor.surface.positions.slice(i*3,i*3+3));
          if (actor.surface.anatomy[i]!==index || Math.abs(rest.y-.72)>.09 || Math.hypot(rest.x-joint.x,rest.z-joint.z)<.03) continue;
          const weights=[0,0]; let foreign=0;
          for (let k=0;k<4;k++) { const n=i*4+k,j=actor.surface.joints[n],w=actor.surface.weights[n]; if (j===index) weights[0]+=w; else if(j===index+1) weights[1]+=w; else foreign+=w; }
          if (weights.some(w=>w<.45 || w>.55) || foreign>1e-7) continue;
          const blended=linear[0].map((v,k)=>weights[0]*v+weights[1]*linear[1][k]);
          assert.ok(smallest(blended)>=lowerBound-2e-5,"actual near-half-weight vertex has no extra collapse");
          const posed=new pc.Vec3(), center=new pc.Vec3();
          for (let k=0;k<4;k++) { const n=i*4+k,j=actor.surface.joints[n],w=actor.surface.weights[n]; const m=new pc.Mat4().set(Array.from(actor.body.palette.slice(j*16,j*16+16))); posed.add(m.transformPoint(rest).mulScalar(w)); center.add(m.transformPoint(joint).mulScalar(w)); }
          assert.ok(posed.distance(center)>=rest.distance(joint)*(lowerBound-2e-5),"actual deformed knee vertex retains physical radial displacement");
          selected++;
        }
        assert.ok(selected>0,"select actual knee-owned half-weight vertices, never a fixed vertex index");
      }
    });
  }
  console.log(`PASS: ${cases} production ghost-follow NullGraphicsDevice tests. Actual transforms/skin palette only; no GPU pixels, floor tracking or installed acceptance.`);
} finally { app.destroy(); }
