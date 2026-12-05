// @ts-check
import assert from "node:assert/strict";
import { stepGhostSpring } from "../src/ghost-spring.js";

let cases = 0;
/** @param {string} name @param {()=>void} run */
function test(name, run) { run(); console.log(`ok ${++cases} - ${name}`); }
/** @param {number[]} actual @param {number[]} expected */
function near(actual, expected) {
  assert.equal(actual.length, expected.length);
  actual.forEach((v, i) => assert.ok(Math.abs(v - expected[i]) < 1e-12, `${v} != ${expected[i]}`));
}
const initial = stepGhostSpring(null, [0, 0, 0], 1000);
test("first sample snaps to target with zero velocity and copied arrays", () => {
  const target = [1, -2, 3], state = stepGhostSpring(null, target, 500);
  assert.deepEqual(state, {songMs:500, position:target, velocity:[0, 0, 0]});
  assert.notEqual(state.position, target); assert.notEqual(state.position, state.velocity);
});
test("positive song-time step lags target, then settles without overshoot", () => {
  let state = stepGhostSpring(initial, [1, -2, 3], 1016);
  assert.ok(state.position[0] > 0 && state.position[0] < 1);
  assert.ok(state.velocity[0] > 0);
  for (let ms = 1032; ms <= 5000; ms += 16) {
    const next = stepGhostSpring(state, [1, -2, 3], ms);
    assert.ok(next.position[0] >= state.position[0] && next.position[0] <= 1);
    state = next;
  }
  near(state.position, [1, -2, 3]); near(state.velocity, [0, 0, 0]);
});
test("closed form matches analytic critically damped unit response", () => {
  const dt = .032, decay = Math.exp(-12 * dt), state = stepGhostSpring(initial, [1, 1, 1], 1032);
  near(state.position, Array(3).fill(1 - (1 + 12 * dt) * decay));
  near(state.velocity, Array(3).fill(144 * dt * decay));
});
test("one32ms step equals two16ms steps for held target and nonzero velocity", () => {
  const start = {songMs:1000, position:[.2, -.4, 3], velocity:[2, -3, .1]};
  const once = stepGhostSpring(start, [1, 2, -1], 1032);
  const twice = stepGhostSpring(stepGhostSpring(start, [1, 2, -1], 1016), [1, 2, -1], 1032);
  near(once.position, twice.position); near(once.velocity, twice.velocity);
});
test("same timestamp freezes moving position and velocity despite changed target", () => {
  const moving = stepGhostSpring(initial, [1, 2, 3], 1016);
  let paused = moving;
  for (let i = 0; i < 25; i++) paused = stepGhostSpring(paused, [-9, -8, -7], 1016);
  assert.deepEqual(paused, moving); assert.notEqual(paused.position, moving.position);
  assert.notEqual(paused.velocity, moving.velocity);
});
test("inputs are not mutated, including frozen target/state arrays", () => {
  const target = [1, 2, 3], start = {songMs:0, position:[.2, -.3, .4], velocity:[1, 2, -3]};
  const snapshot = structuredClone({target, start});
  Object.freeze(target); Object.freeze(start.position); Object.freeze(start.velocity); Object.freeze(start);
  const result = stepGhostSpring(start, target, 16);
  assert.deepEqual({target, start}, snapshot);
  result.position[0] = 99; result.velocity[0] = 88;
  assert.deepEqual({target, start}, snapshot);
});
test("backward seek resets both channels", () => {
  const moving = stepGhostSpring(initial, [1, 2, 3], 1016);
  assert.deepEqual(stepGhostSpring(moving, [4, 5, 6], 1000), {songMs:1000, position:[4, 5, 6], velocity:[0, 0, 0]});
});
test("250ms gap boundary resets; smaller positive gap integrates", () => {
  const below = stepGhostSpring(initial, [1, 1, 1], 1249.999);
  assert.ok(below.position[0] > 0 && below.position[0] < 1);
  for (const ms of [1250, 1250.001, 50000]) {
    assert.deepEqual(stepGhostSpring(initial, [1, 2, 3], ms), {songMs:ms, position:[1, 2, 3], velocity:[0, 0, 0]});
  }
});
test("null explicitly resets small forward seeks and allows new dimensions", () => {
  assert.deepEqual(stepGhostSpring(null, [8], 1001), {songMs:1001, position:[8], velocity:[0]});
});
test("vector axes are independent and angular frequency is tunable", () => {
  const mixed = stepGhostSpring(initial, [1, -2, 3], 1032, 8);
  for (let i = 0; i < 3; i++) {
    const scalar = stepGhostSpring(stepGhostSpring(null, [0], 1000), [[1, -2, 3][i]], 1032, 8);
    near([mixed.position[i], mixed.velocity[i]], [scalar.position[0], scalar.velocity[0]]);
  }
  assert.ok(mixed.position[0] < stepGhostSpring(initial, [1, -2, 3], 1032).position[0]);
});
test("identical timestamp/target/reset sequences are deterministic", () => {
  const run = () => {
    let state = stepGhostSpring(null, [0, 0], 0);
    return [16, 32, 32, 48, 400, 10, 26].map((ms, i) => {
      state = stepGhostSpring(state, [i * .1, -i], ms); return state;
    });
  };
  assert.deepEqual(run(), run());
});
test("malformed vectors, timestamps, frequency and state reject", () => {
  const badVectors = [[], [NaN], [Infinity], new Array(3), [0, undefined, 0], "1", null];
  for (const target of badVectors) {
    // Deliberately test runtime validation beyond the typed API.
    // @ts-expect-error malformed target
    assert.throws(() => stepGhostSpring(null, target, 0), TypeError);
  }
  for (const ms of [NaN, Infinity, -Infinity]) assert.throws(() => stepGhostSpring(null, [0], ms), TypeError);
  for (const frequency of [0, -1, NaN, Infinity]) assert.throws(() => stepGhostSpring(null, [0], 0, frequency), TypeError);
  for (const previous of [undefined, {}, {songMs:NaN, position:[0], velocity:[0]},
    {songMs:0, position:[0, 0], velocity:[0]}, {songMs:0, position:[0], velocity:[Infinity]}]) {
    // @ts-expect-error malformed previous state
    assert.throws(() => stepGhostSpring(previous, [1], 16), TypeError);
  }
});
test("finite ordinary inputs remain finite; unrepresentable arithmetic rejects", () => {
  const result = stepGhostSpring({songMs:0, position:[1e100], velocity:[-1e100]}, [-1e100], 16);
  assert.ok([...result.position, ...result.velocity].every(Number.isFinite));
  assert.throws(() => stepGhostSpring({songMs:0, position:[Number.MAX_VALUE], velocity:[0]}, [-Number.MAX_VALUE], 16), TypeError);
});
console.log(`PASS: ${cases} pure ghost-spring source tests. No actor integration or rendered proof.`);
