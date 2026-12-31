// @ts-check
// wluzg: in XR the hit words (Great, Good, Miss) draw after a host's panels; outside XR they stay in World.
// Source-only: proves layer order and assignment, not pixels.
import assert from "node:assert/strict";
import * as pc from "playcanvas";
import { createAeroPlayCanvasRenderer } from "../src/index.js";

const renderer=/** @type {ReturnType<typeof createAeroPlayCanvasRenderer> & Record<string, never>} */(createAeroPlayCanvasRenderer());
const world=new pc.Layer({name:"World",id:pc.LAYERID_WORLD}),composition=new pc.LayerComposition("test");
composition.push(world);
const camera={layers:[world.id]};
Object.assign(renderer,{app:{scene:{layers:composition}},cameraEntity:{camera},createHazardGlowQuad(){},createBombExplosionPool(){},createSaberClashEmitter(){},installEmptyLayerSkip(){}});
renderer.createGameplayLayers();
const words=/** @type {import("playcanvas").Layer} */(renderer.hitWordLayer);
// The menu kit inserts its panel layer right after World, also after the renderer attached.
const panels=new pc.Layer({name:"Panels"});composition.insert(panels,composition.layerList.lastIndexOf(world)+1);
assert.ok(composition.getTransparentIndex(words)>composition.getTransparentIndex(panels),"words draw after panels");
assert.ok(camera.layers.includes(words.id)&&renderer.gameplayLayerIds().includes(words.id),"the camera draws the words, also after parking");
const quad={render:{layers:[pc.LAYERID_WORLD]}};
Object.assign(renderer,{xr:null});renderer.applyFeedbackLayer(quad);assert.deepEqual(quad.render.layers,[pc.LAYERID_WORLD],"flat screens unchanged");
Object.assign(renderer,{xr:{presenting:true}});renderer.applyFeedbackLayer(quad);assert.deepEqual(quad.render.layers,[words.id],"XR words in front");
Object.assign(renderer,{xr:{presenting:false}});renderer.applyFeedbackLayer(quad);assert.deepEqual(quad.render.layers,[pc.LAYERID_WORLD],"back to World after XR");
renderer.removeGameplayLayers();
assert.equal(renderer.hitWordLayer,null);assert.ok(!composition.layerList.includes(words)&&!camera.layers.includes(words.id),"removed cleanly");
console.log("hit word layer: ok");
