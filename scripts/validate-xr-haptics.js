// @ts-check
// Source/API checks, not physical Quest feel or full XR session acceptance.
import test from "node:test";
import assert from "node:assert/strict";
import { XrInputSource } from "playcanvas";
import { AeroPlayCanvasRenderer } from "../src/index.js";

const settle = () => new Promise(resolve => setImmediate(resolve));
const input = (hand, gamepad) => new XrInputSource({}, { handedness: hand, gamepad });
function presenting(sources) {
  const renderer = new AeroPlayCanvasRenderer();
  renderer.xr = { presenting: true };
  renderer.app = { xr: { input: { inputSources: sources } } };
  return renderer;
}

for (const api of ["pulse", "playEffect"]) {
  test(`${api}: rejected real promise is handled silently and the next request still reaches the actuator`, async () => {
    const calls = [];
    const actuator = { [api](...args) {
      calls.push(args);
      return calls.length === 1 ? Promise.reject(new Error("controlled actuator rejection")) : Promise.resolve(true);
    } };
    const renderer = presenting([input("left", api === "pulse" ? { hapticActuators: [actuator] } : { vibrationActuator: actuator })]);
    assert.equal(renderer.pulseXrHaptics("left", 1, 60), true, "boolean means request supported, not physical delivery");
    await settle(); // Node observes a genuinely unhandled rejection before the repair.
    assert.equal(renderer.pulseXrHaptics("left", 0.7, 60), true);
    await settle();
    assert.deepEqual(calls, api === "pulse" ? [[1, 60], [0.7, 60]] : [
      ["dual-rumble", { duration: 60, strongMagnitude: 1, weakMagnitude: 1 }],
      ["dual-rumble", { duration: 60, strongMagnitude: 0.7, weakMagnitude: 0.7 }]
    ]);
  });
}

test("two same-hand requests both execute before either earlier promise settles; no queue or coalescing", async () => {
  const calls = [], pending = [];
  const renderer = presenting([input("right", { hapticActuators: [{ pulse(...args) {
    calls.push(args);
    return new Promise(resolve => pending.push(resolve));
  } }] })]);
  assert.equal(renderer.pulseXrHaptics("right", 1, 60), true);
  assert.equal(renderer.pulseXrHaptics("right", 0.7, 60), true);
  assert.deepEqual(calls, [[1, 60], [0.7, 60]]);
  pending.forEach(resolve => resolve(false)); // Preemption/false must not invent a retry.
  await settle();
  assert.equal(calls.length, 2);
});

test("suspend/source replacement/resume reads the current matching source; late old rejection cannot retry or suppress", async () => {
  const calls = [];
  let rejectOld;
  const old = input("left", { hapticActuators: [{ pulse(...args) {
    calls.push(["old", ...args]);
    return new Promise((resolve, reject) => { rejectOld = reject; });
  } }] });
  const wrong = input("right", { hapticActuators: [{ pulse(...args) { calls.push(["wrong", ...args]); return Promise.resolve(true); } }] });
  const fresh = input("left", { hapticActuators: [{ pulse(...args) { calls.push(["fresh", ...args]); return Promise.resolve(true); } }] });
  const renderer = presenting([wrong, old]);
  assert.equal(renderer.pulseXrHaptics("left", 1, 60), true);
  renderer.xr.presenting = false;
  renderer.app.xr.input.inputSources = [wrong, fresh];
  assert.equal(renderer.pulseXrHaptics("left", 1, 60), false);
  renderer.xr = { presenting: true };
  assert.equal(renderer.pulseXrHaptics("left", 0.7, 60), true);
  rejectOld(new Error("old session actuator rejected"));
  await settle();
  assert.equal(renderer.pulseXrHaptics("left", 1, 60), true);
  await settle();
  assert.deepEqual(calls, [["old", 1, 60], ["fresh", 0.7, 60], ["fresh", 1, 60]]);
});

test("existing first-actuator and nullish vibration fallback semantics remain unchanged", async () => {
  const calls = [];
  const pulse = { pulse(...args) { calls.push(["primary", ...args]); return Promise.resolve(true); } };
  const secondary = { pulse() { calls.push(["forbidden-second-actuator"]); } };
  const vibration = { playEffect(...args) { calls.push(["vibration", ...args]); return Promise.resolve("complete"); } };
  const renderer = presenting([input("left", { hapticActuators: [pulse, secondary], vibrationActuator: vibration })]);
  assert.equal(renderer.pulseXrHaptics("left", 1, 60), true);
  renderer.app.xr.input.inputSources = [input("left", { hapticActuators: [], vibrationActuator: vibration })];
  assert.equal(renderer.pulseXrHaptics("left", 0.7, 60), true);
  renderer.app.xr.input.inputSources = [input("left", { hapticActuators: [{} , secondary], vibrationActuator: vibration })];
  assert.equal(renderer.pulseXrHaptics("left", 1, 60), false, "unsupported nonnull first actuator does not introduce a new fallback");
  await settle();
  assert.deepEqual(calls, [["primary", 1, 60], ["vibration", "dual-rumble", { duration: 60, strongMagnitude: 0.7, weakMagnitude: 0.7 }]]);
});

test("async rejection never retries another actuator or source", async () => {
  let attempts = 0;
  const alternatives = [];
  const forbidden = { pulse() { alternatives.push("other-source"); return Promise.resolve(true); }, playEffect() { alternatives.push("vibration-fallback"); return Promise.resolve("complete"); } };
  const renderer = presenting([
    input("right", { hapticActuators: [{ pulse() { attempts++; return Promise.reject(new Error("controlled unsupported request")); } }], vibrationActuator: forbidden }),
    input("right", { hapticActuators: [forbidden] })
  ]);
  assert.equal(renderer.pulseXrHaptics("right", 1, 60), true);
  await settle();
  assert.equal(attempts, 1);
  assert.deepEqual(alternatives, []);
});

test("existing unsupported/presentation and synchronous-throw behavior remains silent without actuation", () => {
  const renderer = new AeroPlayCanvasRenderer();
  assert.equal(renderer.pulseXrHaptics("left", 1, 60), false);
  renderer.xr = { presenting: true };
  renderer.app = { xr: { input: { inputSources: [input("right", {}), input("left", { hapticActuators: [{ pulse() { throw new Error("controlled sync error"); } }] })] } } };
  assert.equal(renderer.pulseXrHaptics("left", 1, 60), false);
  renderer.app.xr.input.inputSources = [];
  assert.equal(renderer.pulseXrHaptics("right", 1, 60), false);
});
