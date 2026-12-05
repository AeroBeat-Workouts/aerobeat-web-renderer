import assert from "node:assert/strict";
import { ghostArmLengths, solveGhostArm } from "../src/ghost-pose.js";

let count = 0;
function test(name, check) {
  check();
  count++;
  console.log(`ok ${count} - ${name}`);
}
const length = (a, b) => Math.hypot(...a.map((value, i) => value - b[i]));
const near = (actual, expected, tolerance = 2e-12) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);
function checkPose(shoulder, target, side, exactLengths = true) {
  const saved = structuredClone({ shoulder, target });
  const pose = solveGhostArm(shoulder, target, side);
  assert.deepEqual(Object.keys(pose).sort(), ["elbow", "hand"]);
  for (const point of [pose.elbow, pose.hand]) {
    assert.equal(point.length, 3);
    assert.ok(point.every(Number.isFinite));
  }
  if (exactLengths) {
    near(length(shoulder, pose.elbow), ghostArmLengths.upper);
    near(length(pose.elbow, pose.hand), ghostArmLengths.lower);
  }
  assert.deepEqual(solveGhostArm(shoulder, target, side), pose);
  assert.deepEqual({ shoulder, target }, saved);
  return pose;
}

test("fixed exported dimensions are frozen", () => {
  assert.deepEqual(ghostArmLengths, { upper: .58, lower: .55 });
  assert.ok(Object.isFrozen(ghostArmLengths));
});
for (const side of ["left", "right", -1, 1]) {
  test(`reachable target, ${side}`, () => {
    const shoulder = [.43, 1.7, -.2], target = [.8, 1.3, .1];
    const { hand } = checkPose(shoulder, target, side);
    near(length(hand, target), 0);
  });
}
for (const [name, target, expected] of [
  ["far", [100, 0, 0], 1.13 - 1e-6],
  ["near", [.001, 0, 0], .03 + 1e-6],
  ["zero", [0, 0, 0], .03 + 1e-6],
  ["subnormal", [Number.MIN_VALUE, 0, 0], .03 + 1e-6],
  ["maximum reach boundary", [1.13, 0, 0], 1.13 - 1e-6],
  ["minimum reach boundary", [.03, 0, 0], .03 + 1e-6],
]) {
  test(`${name} target clamps without stretching`, () => {
    const { hand } = checkPose([0, 0, 0], target, "left");
    near(length(hand, [0, 0, 0]), expected);
  });
}
for (let axis = 0; axis < 3; axis++) {
  for (const sign of [-1, 1]) {
    test(`axis ${axis}, direction ${sign}`, () => {
      const target = [0, 0, 0]; target[axis] = sign * .8;
      checkPose([0, 0, 0], target, sign);
    });
  }
}
for (const side of [-1, 1]) {
  for (const sign of [-1, 1]) {
    for (const perturbation of [0, 1e-12, 1e-8, 1e-6]) {
      test(`pole ${side}, parallel sign ${sign}, offset ${perturbation}`, () => {
        checkPose([0, 0, 0], [side * sign * .5 + perturbation, -.65 * sign * .5, .35 * sign * .5], side);
      });
    }
  }
}
test("neutral elbows point outward/down/back and mirror", () => {
  const left = checkPose([0, 0, 0], [0, -.8, 0], "left");
  const right = checkPose([0, 0, 0], [0, -.8, 0], "right");
  assert.ok(left.elbow[0] < 0 && right.elbow[0] > 0);
  assert.ok(left.elbow[1] < 0 && left.elbow[2] > 0);
  near(left.elbow[0], -right.elbow[0]);
  near(left.elbow[1], right.elbow[1]);
  near(left.elbow[2], right.elbow[2]);
});
for (const target of [[1e200, -1e200, 1e200], [Number.MAX_VALUE, Number.MAX_VALUE, -Number.MAX_VALUE]]) {
  test(`extreme target ${target[0]} retains exact arm lengths`, () => {
    const { hand } = checkPose([0, 0, 0], target, "right");
    near(length(hand, [0, 0, 0]), 1.13 - 1e-6);
    near(hand[0], hand[1] * Math.sign(target[1]));
  });
}
test("overflowing subtraction stays finite (large-origin precision limit)", () => {
  const maximum = Number.MAX_VALUE;
  checkPose([-maximum, maximum, -maximum], [maximum, -maximum, maximum], "left", false);
  checkPose([1e200, -1e200, 1e200], [1e200, -1e200, 1e200], "right", false);
});
test("translated ordinary origin retains lengths", () => {
  checkPose([30, -20, 10], [30.2, -20.8, 10.1], "left");
});
test("repeat calls have no history and return independent arrays", () => {
  const first = checkPose([0, 0, 0], [.3, -.4, .2], "left");
  solveGhostArm([0, 0, 0], [20, 20, 20], "right");
  const second = solveGhostArm([0, 0, 0], [.3, -.4, .2], "left");
  assert.deepEqual(first, second);
  first.elbow[0] = 99;
  assert.notDeepEqual(first, second);
});
test("deterministic sweep preserves both lengths", () => {
  for (let i = 0; i < 1000; i++) {
    checkPose([.2, 1.5, -.1], [Math.sin(i) * 2, Math.cos(i * .7) * 2, Math.sin(i * .3)], i % 2 ? "left" : "right");
  }
});
test("calibrated lengths preserve reach without stretch", () => {
  for (const factor of [.4, 1, 2.7]) {
    const lengths={upper:.58*factor,lower:.55*factor};
    for (const target of [[.3*factor,-.6*factor,.2*factor],[99,0,0],[0,0,0]]) {
      const result=solveGhostArm([0,0,0],target,"left",lengths);
      near(length([0,0,0],result.elbow),lengths.upper);
      near(length(result.elbow,result.hand),lengths.lower);
      assert.deepEqual(solveGhostArm([0,0,0],target,"left",lengths),result);
    }
  }
  for (const lengths of [{upper:0,lower:1},{upper:1,lower:-1},{upper:NaN,lower:1},{upper:1,lower:Infinity}])
    assert.throws(()=>solveGhostArm([0,0,0],[0,0,0],"left",lengths),/ghost_arm_invalid/);
});
test("optional pole changes bend direction without moving reachable hand or mutating inputs", () => {
  const shoulder=Object.freeze([0,0,0]), target=Object.freeze([0,-.8,0]);
  const lengths=Object.freeze({upper:.58,lower:.55});
  const poles=[Object.freeze([0,0,1]),Object.freeze([0,0,-1])];
  const saved=structuredClone({shoulder,target,lengths,poles});
  const poses=poles.map(pole=>solveGhostArm(shoulder,target,"left",lengths,pole));
  for(const pose of poses){
    for(const point of [pose.elbow,pose.hand])assert.ok(point.every(Number.isFinite));
    near(length(shoulder,pose.elbow),.58);near(length(pose.elbow,pose.hand),.55);
    assert.deepEqual(pose.hand,target);
  }
  assert.ok(poses[0].elbow[2]>.3&&poses[1].elbow[2]<-.3,"supplied directions choose opposite bend planes");
  assert.notDeepEqual(poses[0].elbow,solveGhostArm(shoulder,target,"left").elbow);
  assert.deepEqual({shoulder,target,lengths,poles},saved);
});
test("omitted pole is bit-exact to explicit historical pole over original sweep", () => {
  for(const side of ["left","right",-1,1]){
    const sign=side==="left"||side===-1?-1:1;
    for(let i=0;i<1000;i++){
      const shoulder=[.2,1.5,-.1],target=[Math.sin(i)*2,Math.cos(i*.7)*2,Math.sin(i*.3)];
      assert.deepEqual(solveGhostArm(shoulder,target,side),solveGhostArm(shoulder,target,side,ghostArmLengths,[sign,-.65,.35]));
    }
  }
});
test("finite extreme pole magnitudes normalize without overflow or underflow", () => {
  const shoulder=[0,0,0],target=[.2,-.7,.1];
  for(const [pole,normalized] of [
    [[Number.MAX_VALUE,Number.MAX_VALUE/2,-Number.MAX_VALUE/4],[1,.5,-.25]],
    [[Number.MIN_VALUE,0,0],[1,0,0]],
    [[0,-Number.MIN_VALUE,0],[0,-1,0]]
  ]){
    const saved=structuredClone(pole),pose=solveGhostArm(shoulder,target,"right",ghostArmLengths,pole);
    assert.deepEqual(pose,solveGhostArm(shoulder,target,"right",ghostArmLengths,normalized));
    assert.ok([...pose.elbow,...pose.hand].every(Number.isFinite));
    near(length(shoulder,pose.elbow),.58);near(length(pose.elbow,pose.hand),.55);
    near(length(pose.hand,target),0);assert.deepEqual(pole,saved);
  }
});
test("explicit parallel pole uses finite perpendicular fallback", () => {
  for(const pole of [[0,1,0],[0,-1,0]]){
    const pose=solveGhostArm([0,0,0],[0,-.8,0],"left",ghostArmLengths,pole);
    assert.ok([...pose.elbow,...pose.hand].every(Number.isFinite));
    near(length([0,0,0],pose.elbow),.58);near(length(pose.elbow,pose.hand),.55);
    assert.deepEqual(pose.hand,[0,-.8,0]);
  }
});
test("malformed optional pole directions reject", () => {
  for(const pole of [null,0,"pole",{},[],[0,0],[0,0,0],[0,-0,0],[0,0,0,1],[NaN,0,1],[0,Infinity,1],[0,-Infinity,1],[0,"1",0]]){
    assert.throws(()=>solveGhostArm([0,0,0],[0,-.8,0],"left",ghostArmLengths,pole),/ghost_arm_invalid/);
  }
  assert.deepEqual(solveGhostArm([0,0,0],[0,-.8,0],"left",ghostArmLengths,undefined),solveGhostArm([0,0,0],[0,-.8,0],"left"));
});
test("malformed inputs reject", () => {
  for (const point of [[], [0, 0], [0, 0, NaN], [0, Infinity, 0], [0, 0, 0, 0], [0, "0", 0]]) {
    assert.throws(() => solveGhostArm(point, [0, 0, 0], "left"), /ghost_arm_invalid/);
    assert.throws(() => solveGhostArm([0, 0, 0], point, "right"), /ghost_arm_invalid/);
  }
  assert.throws(() => solveGhostArm([0, 0, 0], [0, 0, 0], 0), /ghost_arm_invalid/);
});
console.log(`PASS: ${count} ghost-pose tests (including 1000-pose sweep); source-only numerical proof.`);
