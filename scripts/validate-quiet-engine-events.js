// @ts-check
// Random listener changes, including from inside listeners: the stand-in must behave exactly like the engine's own Map.
import assert from "node:assert/strict";
import { EventHandler } from "playcanvas";
import { quietEngineEvents } from "../src/quiet-engine-events.js";
/** @param {number} seed */
const random = (seed) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** @param {number} seed @param {"never"|"start"|"midway"} when */
function play(seed, when) {
  const rnd = random(seed), source = /** @type {any} */ (new EventHandler()), log = /** @type {string[]} */ ([]), made = /** @type {any[]} */ ([]);
  const names = ["a", "b", "c"]; let depth = 0, next = 0;
  if (when === "start") quietEngineEvents(source);
  const act = () => {
    const roll = rnd(), name = names[Math.floor(rnd() * 3)], old = made[Math.floor(rnd() * made.length)];
    if (roll < .3) { const id = next++; const callback = (/** @type {number} */ value) => { log.push(`${name}${id}:${value}`); if (depth < 3 && rnd() < .5) { depth += 1; act(); depth -= 1; } }; made.push({ name, callback, handle: rnd() < .3 ? source.once(name, callback) : source.on(name, callback) }); }
    else if (roll < .7) { log.push(`>${name}`); source.fire(name, log.length); log.push(`<${name}`); }
    else if (roll < .8 && old) source.off(old.name, old.callback);
    else if (roll < .9 && old) old.handle.off();
    else if (roll < .93) source.off(name);
    else if (roll < .94) source.off();
    else if (when === "midway") quietEngineEvents(source); else rnd;
  };
  for (let step = 0; step < 120; step += 1) act();
  return log.join(" ");
}
let sent = 0;
for (let seed = 1; seed <= 3000; seed += 1) { const expected = play(seed, "never"); sent += expected.split(">").length - 1; assert.equal(play(seed, "start"), expected, `seed ${seed}`); assert.equal(play(seed, "midway"), expected, `seed ${seed}, swapped midway`); }
assert.ok(sent > 50_000);
const failing = /** @type {any} */ (new EventHandler()); quietEngineEvents(failing); failing.on("x", () => { throw new Error("listener"); });
assert.throws(() => failing.fire("x"), /listener/); assert.equal(failing._callbackActive.has("x"), true, "a throwing listener leaves the same state as the engine");
console.log(`Quiet engine events: ${sent} events identical.`);
