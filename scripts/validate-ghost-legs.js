// @ts-check
import assert from "node:assert/strict";
import { solveGhostLeg, solveGhostArm } from "../src/ghost-pose.js";
import { createHash } from "node:crypto";

let cases = 0;
/** @param {string} name @param {()=>void} run */
function test(name, run) { run(); console.log(`ok ${++cases} - ${name}`); }
/** @param {number[]} a @param {number[]} b */
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
/** @param {number} a @param {number} b */
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, `${a} != ${b}`);
/** @param {number[]} hip @param {{knee:number[],ankle:number[]}} result @param {{upper:number,lower:number}} lengths */
function fixed(hip, result, lengths) {
  assert.ok([...result.knee, ...result.ankle].every(Number.isFinite));
  near(distance(hip, result.knee), lengths.upper);
  near(distance(result.knee, result.ankle), lengths.lower);
}
const lengths = {upper:.64, lower:.72}, hip = [0, 1.3, 0];
test("reachable ankle remains exact with fixed thigh/shin for all side aliases", () => {
  for (const side of /** @type {const} */ (["left", "right", -1, 1])) {
    const target = [.1, .1, .1], result = solveGhostLeg(hip, target, side);
    fixed(hip, result, lengths); near(distance(result.ankle, target), 0);
  }
});
test("neutral knees bend outward and forward (-Z), mirrored about X", () => {
  const target = [0, .1, 0], left = solveGhostLeg(hip, target, -1), right = solveGhostLeg(hip, target, 1);
  assert.ok(left.knee[0] < 0 && right.knee[0] > 0);
  assert.ok(left.knee[2] < 0 && right.knee[2] < 0);
  near(left.knee[0], -right.knee[0]); near(left.knee[1], right.knee[1]); near(left.knee[2], right.knee[2]);
});
test("far, near and coincident ankle targets clamp without stretching", () => {
  for (const target of [[0, -99, 0], [0, 1.29, 0], hip]) {
    const result = solveGhostLeg(hip, target, -1); fixed(hip, result, lengths);
    const reach = distance(hip, result.ankle);
    assert.ok(reach >= Math.abs(lengths.upper - lengths.lower));
    assert.ok(reach < lengths.upper + lengths.lower);
    assert.ok(distance(result.ankle, target) > 1e-6);
  }
});
test("calibrated lengths preserve reachable ankle and both segment lengths", () => {
  for (const scale of [.2, .8, 1, 1.5, 3]) {
    const calibrated = {upper:lengths.upper * scale, lower:lengths.lower * scale};
    const start = [2, 3, -4], target = [2 + .1 * scale, 3 - 1.1 * scale, -4 - .15 * scale];
    const result = solveGhostLeg(start, target, 1, calibrated);
    fixed(start, result, calibrated); near(distance(result.ankle, target), 0);
  }
});
test("pole alignment and cardinal directions stay finite with fixed lengths", () => {
  for (const sign of /** @type {const} */ ([-1, 1])) {
    const pole = [sign * .55, -.1, -1], norm = Math.hypot(...pole);
    for (const polarity of [-1, 1]) for (const perturbation of [0, 1e-12, 1e-6]) {
      const target = hip.map((v, i) => v + polarity * pole[i] / norm + (i === 0 ? perturbation : 0));
      fixed(hip, solveGhostLeg(hip, target, sign), lengths);
    }
    for (let axis = 0; axis < 3; axis++) for (const polarity of [-1, 1]) {
      const target = hip.slice(); target[axis] += polarity;
      fixed(hip, solveGhostLeg(hip, target, sign), lengths);
    }
  }
});
test("1000-target sweep preserves fixed lengths and source inputs", () => {
  for (let i = 0; i < 1000; i++) {
    const target = [Math.sin(i) * 3, Math.cos(i) * 3, Math.sin(i * .3) * 3];
    const snapshot = structuredClone({hip, target, lengths});
    fixed(hip, solveGhostLeg(hip, target, i % 2 ? -1 : 1, lengths), lengths);
    assert.deepEqual({hip, target, lengths}, snapshot);
  }
});
test("extreme finite target and overflowing subtraction remain finite", () => {
  for (const target of [[1e200, 1e200, -1e200], [Number.MAX_VALUE, -Number.MAX_VALUE, 0]]) {
    fixed(hip, solveGhostLeg(hip, target, 1), lengths);
  }
  const result = solveGhostLeg([-Number.MAX_VALUE, 0, 0], [Number.MAX_VALUE, 0, 0], 1);
  assert.ok([...result.knee, ...result.ankle].every(Number.isFinite));
  // At astronomical origins doubles cannot retain sub-unit segment offsets.
});
test("repeated calls are deterministic and own independent result arrays", () => {
  const a = solveGhostLeg(hip, [0, .1, 0], -1), b = solveGhostLeg(hip, [0, .1, 0], -1);
  assert.deepEqual(a, b); assert.notEqual(a.knee, b.knee); assert.notEqual(a.ankle, b.ankle);
});
test("malformed points, side and lengths reject", () => {
  for (const point of [[], [0, 1], [NaN, 0, 0], [0, Infinity, 0], new Array(3)]) {
    assert.throws(() => solveGhostLeg(point, [0, 0, 0], -1), TypeError);
    assert.throws(() => solveGhostLeg(hip, point, -1), TypeError);
  }
  for (const side of ["LEFT", "foot", 0, 2, null]) {
    // @ts-expect-error deliberate invalid runtime side
    assert.throws(() => solveGhostLeg(hip, [0, 0, 0], side), TypeError);
  }
  for (const invalid of [{upper:0, lower:1}, {upper:-1, lower:1}, {upper:NaN, lower:1}, {upper:1, lower:Infinity}, null, {}]) {
    // @ts-expect-error deliberate malformed runtime lengths
    assert.throws(() => solveGhostLeg(hip, [0, 0, 0], -1, invalid), TypeError);
  }
});
test("unrepresentable segment arithmetic rejects rather than returning NaN", () => {
  assert.throws(() => solveGhostLeg(hip, [0, 0, 0], -1,
    {upper:Number.MAX_VALUE, lower:Number.MAX_VALUE}), TypeError);
});
test("optional leg pole selects bend without moving reachable ankle or mutating inputs", () => {
  const start=[0,1.3,0],target=[0,.1,0];
  const calibrated=Object.freeze({upper:.64,lower:.72}),poles=[[0,0,-1],[0,0,1]];
  const saved=structuredClone({start,target,calibrated,poles});
  const results=poles.map(pole=>solveGhostLeg(start,target,"left",calibrated,pole));
  for(const result of results){fixed(start,result,calibrated);near(distance(result.ankle,target),0);}
  assert.ok(results[0].knee[2]<-.2&&results[1].knee[2]>.2,"opposite hints choose meaningful opposite knee bends");
  assert.notDeepEqual(results[0].knee,solveGhostLeg(start,target,"left").knee);
  assert.deepEqual({start,target,calibrated,poles},saved);
});
test("omitted leg pole is bit-exact to explicit historical direction across4000 solves", () => {
  for(const side of /** @type {const} */ (["left","right",-1,1])){
    const sign=side==="left"||side===-1?-1:1;
    for(let i=0;i<1000;i++){
      const target=[Math.sin(i)*3,Math.cos(i)*3,Math.sin(i*.3)*3];
      assert.deepEqual(solveGhostLeg(hip,target,side),solveGhostLeg(hip,target,side,lengths,[sign*.55,-.1,-1]));
    }
  }
  assert.deepEqual(solveGhostLeg(hip,[0,.1,0],"left",lengths,undefined),solveGhostLeg(hip,[0,.1,0],"left"));
});
test("optional leg poles normalize extreme finite magnitudes without overflow", () => {
  const target=[.1,.1,.1];
  for(const [pole,normalized] of [
    [[Number.MAX_VALUE,Number.MAX_VALUE/2,-Number.MAX_VALUE/4],[1,.5,-.25]],
    [[Number.MIN_VALUE,0,0],[1,0,0]],
    [[0,0,-Number.MIN_VALUE],[0,0,-1]]
  ]){
    const saved=pole.slice(),result=solveGhostLeg(hip,target,"right",lengths,pole);
    fixed(hip,result,lengths);near(distance(result.ankle,target),0);
    assert.deepEqual(result,solveGhostLeg(hip,target,"right",lengths,normalized));assert.deepEqual(pole,saved);
  }
});
test("explicit parallel leg poles retain finite perpendicular fallback and fixed lengths", () => {
  for(const pole of [[0,1,0],[0,-1,0]]){
    const saved=pole.slice(),target=[0,.1,0],result=solveGhostLeg(hip,target,-1,lengths,pole);
    fixed(hip,result,lengths);near(distance(result.ankle,target),0);assert.deepEqual(pole,saved);
    assert.ok(Math.hypot(result.knee[0],result.knee[2])>.2,"parallel hint still produces a real perpendicular bend");
  }
});
test("malformed optional leg pole directions reject", () => {
  for(const pole of [null,0,"pole",{},[],[0,0],[0,0,0],[0,-0,0],[0,0,0,1],[NaN,0,1],[0,Infinity,1],[0,-Infinity,1],[0,"1",0],new Array(3)]){
    assert.throws(()=>solveGhostLeg(hip,[0,.1,0],"left",lengths,/** @type {any} */ (pole)),/ghost_leg_invalid/);
  }
});
test("original four-argument arm numerical results remain bit-exact", () => {
  // Recorded before factoring the original arm solver: 2000 original results.
  const hash = createHash("sha256");
  for (let i = 0; i < 1000; i++) for (const side of /** @type {const} */ ([-1, 1])) {
    hash.update(JSON.stringify(solveGhostArm([.1, .2, -.1], [Math.sin(i) * 2, Math.cos(i) * 2, Math.sin(i * .3)], side)));
  }
  assert.equal(hash.digest("hex"), "ca51ad5a1875ffd3aeaa09a6271995bd58265641c2e218fa979042468b755989");
});
console.log(`PASS: ${cases} ghost-leg source tests (including1000-target sweep and original arm bit-exact baseline). No floor inference or rendered proof.`);
