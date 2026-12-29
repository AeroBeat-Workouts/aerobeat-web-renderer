// @ts-check
// cg4q6: when the two hands fall back to their authored parts. The decision only (source-only, no GPU claim).
import assert from "node:assert/strict";
import * as pc from "playcanvas";
import { addInterleaveBox, addInterleavePiece, createInterleaveHand, EQUIPMENT_EYE_OFFSET, equipmentMayInterleave, resetInterleaveHand } from "../src/equipment-interleave.js";

// Camera at the origin looking down -Z: screen position is (x/depth, y/depth).
const view={position:new pc.Vec3(),right:new pc.Vec3(1,0,0),up:new pc.Vec3(0,1,0),forward:new pc.Vec3(0,0,-1),eyeOffset:0};
const identity=new pc.Mat4();
const hands=[createInterleaveHand(),createInterleaveHand()];
/** A thin upright box at (x, depth), 0.02 wide, with the given piece depths. */
const put=(hand,x,depth,{pieces=[depth]}={})=>{
  resetInterleaveHand(hand);
  addInterleaveBox(hand,new pc.BoundingBox(new pc.Vec3(x,0,-depth),new pc.Vec3(.01,.4,.01)),identity);
  for(const d of pieces)addInterleavePiece(hand,view,new pc.Vec3(x,0,-d));
};
const ask=()=>equipmentMayInterleave(hands[0],hands[1],view);

put(hands[0],0,2);put(hands[1],0,2);assert.equal(ask(),true,"on top of each other at one depth");
put(hands[1],.3,2);assert.equal(ask(),false,"side by side at one depth, not overlapping");
put(hands[1],1.5,2.5);assert.equal(ask(),false,"apart");
put(hands[0],0,2,{pieces:[1.9,2.1]});put(hands[1],0,3,{pieces:[2.9,3.1]});assert.equal(ask(),false,"overlapping on screen, one wholly behind");
put(hands[1],0,3,{pieces:[2.05,3.1]});assert.equal(ask(),true,"one piece depth inside the other hand's range");
put(hands[0],0,2,{pieces:[1,3]});put(hands[1],0,2,{pieces:[1.5,2.5]});assert.equal(ask(),true,"one range inside the other");
// Overlap depends on the view: far apart in the world, one behind the other from the camera.
put(hands[0],.5,2,{pieces:[1.5,4.5]});put(hands[1],1,4,{pieces:[4]});assert.equal(ask(),true,"one ray passes both");
put(hands[1],.5,4,{pieces:[4]});assert.equal(ask(),false,"same world x, different screen x");

// Eye margin: depths 1 and 2, so an eye offset e moves them e*(1/near - 1/far) apart on screen.
{
  const gap=(screenGap)=>{put(hands[0],0,1,{pieces:[1,2]});put(hands[1],screenGap*2,2,{pieces:[1.5]});};
  // The inner edges are at the near faces.
  const half=.01,near=1-half,far=2+half,touching=half/near+half/(2-half),margin=EQUIPMENT_EYE_OFFSET*(1/near-1/far);
  gap(touching+margin/2);
  view.eyeOffset=0;assert.equal(ask(),false,"clear of each other from the middle");
  view.eyeOffset=EQUIPMENT_EYE_OFFSET;assert.equal(ask(),true,"but not from one eye");
  gap(touching+margin*1.3);assert.equal(ask(),false,"beyond the margin");
  view.eyeOffset=EQUIPMENT_EYE_OFFSET*3;assert.equal(ask(),true,"a scaled rig widens it");
  // Equal depths have almost no relative shift: side by side stays merged in XR too.
  view.eyeOffset=EQUIPMENT_EYE_OFFSET;put(hands[0],-.15,2);put(hands[1],.15,2);assert.equal(ask(),false,"side by side in XR");
}
view.eyeOffset=0;
// A swapping hand can have more meshes than boxes: fall back rather than miss one.
put(hands[0],0,2);put(hands[1],1.5,2);for(let i=0;i<4;i++)addInterleaveBox(hands[0],new pc.BoundingBox(new pc.Vec3(0,0,-2),new pc.Vec3(.01,.4,.01)),identity);
assert.equal(ask(),true,"box overflow");
put(hands[0],0,.04);put(hands[1],1.5,.04);assert.equal(ask(),true,"reaching the camera");
// The box outline, not a bounding circle or screen rectangle: two parallel slanted rods stay apart.
{
  const slanted=new pc.Mat4().setTRS(new pc.Vec3(0,0,0),new pc.Quat().setFromEulerAngles(0,0,45),pc.Vec3.ONE);
  const rod=(hand,x)=>{resetInterleaveHand(hand);const world=new pc.Mat4().setTranslate(x,0,-2).mul(slanted);addInterleaveBox(hand,new pc.BoundingBox(new pc.Vec3(),new pc.Vec3(.01,.4,.01)),world);addInterleavePiece(hand,view,new pc.Vec3(x,0,-2));};
  rod(hands[0],0);rod(hands[1],.1);assert.equal(ask(),false,"parallel slanted rods");
  rod(hands[1],.01);assert.equal(ask(),true,"touching slanted rods");
}
// One hand only.
put(hands[0],0,2);resetInterleaveHand(hands[1]);assert.equal(ask(),false,"one hand");
console.log("Equipment interleave: depth ranges, view-dependent screen overlap, eye margin and fallbacks passed (source-only).");
