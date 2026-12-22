// Source-only (aerobeat-web-assembly-8b1ut). Early Spawn draws notes several lane turns and a mode
// switch ahead. A target keeps its own mode layout and its own lane yaw from spawn.
import assert from 'node:assert/strict';
import * as pc from 'playcanvas';
import { createAeroPlayCanvasRenderer } from '../src/index.js';
import { buildGameplaySceneModel } from '../src/gameplay-scene-model.js';

const note = (id, extra = {}) => ({ id, kind: 'punch', hand: 'left', family: 'straight', cell: 5, cells: [], lane: 'left', beatCenterMs: 20000, normalSpawnMs: 8000, judgement: 'pending', ...extra });
const icon = (frame, id) => buildGameplaySceneModel(frame).objects.find(object => object.targetId === id && object.kind === 'icon');

// 1. A Boxing punch drawn during Flow keeps the Boxing layout, matching how it is drawn after the cut.
const before = icon({ presentation: 'flow', nowMs: 12000, targets: [note('b', { presentation: 'boxing_collider' })], earlySpawnDistanceWorldUnits: 69 }, 'b');
const after = icon({ presentation: 'boxing_collider', nowMs: 12000, targets: [note('b')], earlySpawnDistanceWorldUnits: 69 }, 'b');
assert.ok(before && after, 'next-mode note is drawn before the cut');
assert.deepEqual([before.position.x, before.position.y, before.position.z], [after.position.x, after.position.y, after.position.z], 'next-mode note uses its own mode layout');
assert.throws(() => buildGameplaySceneModel({ presentation: 'flow', nowMs: 12000, targets: [note('x', { presentation: 'sideways' })] }), /presentation is invalid/);

// 2. In VR, a target with its own lane yaw is posed on that lane about the current pivot.
const renderer = createAeroPlayCanvasRenderer();
renderer.xr = { presenting: true };
const frame = { gameplayLaneFrame: { pivot: { x: 0, y: 0, z: 2 }, yawDegrees: 90 }, targets: [note('same', { laneYawDegrees: 90 }), note('next', { laneYawDegrees: 0 }), note('plain')] };
const poses = renderer.targetLanePosesFor(frame);
assert.deepEqual([...poses.keys()], ['next'], 'only a target on another lane gets its own pose');
const app = { systems: {}, _entityIndex: {} }; app.root = new pc.Entity('root', app);
const entity = new pc.Entity('note', app); entity.setLocalPosition(0, 1, -10);
renderer.poseOnDestination(entity, poses.get('next'));
const p = entity.getLocalPosition();
// Rotate (0,1,-10) by -90 degrees yaw about pivot (0,0,2): offset (0,1,-12) -> (12,1,0) -> (12,1,2).
assert.ok(Math.abs(p.x - 12) < 1e-5 && Math.abs(p.y - 1) < 1e-5 && Math.abs(p.z - 2) < 1e-5, `own lane pose ${p.x},${p.y},${p.z}`);
assert.throws(() => renderer.targetLanePosesFor({ targets: [note('bad', { laneYawDegrees: Number.NaN })] }), /lane yaw is invalid/);
renderer.xr = null;
assert.equal(renderer.targetLanePosesFor(frame), null, 'flat play has no lane poses');
console.log('validate-early-spawn-own-lane: ok');
