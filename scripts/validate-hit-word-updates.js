// @ts-check
// cg4q6: a hit word (Great, Good, Miss) updates its material only when its look changes, and always ends up
// with the same settings as a fresh word. Source-only: proves settings and update counts, not GPU cost.
import assert from "node:assert/strict";
import * as pc from "playcanvas";
import { createAeroPlayCanvasRenderer } from "../src/index.js";

/** @returns {any} */
const make=()=>{
  const renderer=/** @type {any} */(createAeroPlayCanvasRenderer());
  renderer.gameplayLaneRoot=new pc.Entity("words");renderer.heightCssPx=390;renderer.cameraEntity={camera:{fov:48}};
  renderer.cameraInWorldRoot=()=>({position:new pc.Vec3(0,1,5),forward:new pc.Vec3(0,0,-1),rotation:new pc.Quat()});
  renderer.makeDetachedEntity=()=>{const quad=new pc.Entity("quad"),material=new pc.StandardMaterial();renderer.entityMaterials.set(quad,material);return quad;};
  renderer.feedbackTextureFor=(/** @type {string} */ text)=>textures[text];
  return renderer;
};
/** @type {Record<string,any>} */ const textures={Great:{width:94,height:32},Good:{width:76,height:32},Miss:{width:77,height:32}};
const word=(text="Great",alpha=1,faceColor="#40ff80",x=0)=>({id:"word",position:{x,y:1,z:0},feedback:{text,alpha,faceColor,offsetX:0,offsetY:0,depthBias:.1,apparentHeightCssPx:40,scale:1}});
/** @param {any} m */
const look=(m)=>[m.diffuse.toString(),m.emissive.toString(),m.opacity,m.blendType,m.depthTest,m.depthWrite,m.cull,m.diffuseMap,m.emissiveMap,m.opacityMap,m.opacityMapChannel];
const renderer=make();
/** @param {ReturnType<typeof word>} object @param {number} updates @param {string} message */
const stage=(object,updates,message)=>{
  let count=0;const update=pc.StandardMaterial.prototype.update;
  pc.StandardMaterial.prototype.update=function(){count++;return update.call(this);};
  try{renderer.acquireFeedbackEntity(0,object);}finally{pc.StandardMaterial.prototype.update=update;}
  const fresh=make();fresh.acquireFeedbackEntity(0,object);
  const material=renderer.entityMaterials.get(renderer.feedbackPool[0].quad);
  assert.deepEqual(look(material),look(fresh.entityMaterials.get(fresh.feedbackPool[0].quad)),`${message}: same look as a fresh word`);
  if(updates>=0)assert.equal(count,updates,`${message}: material updates`);
  return material;
};
stage(word(),-1,"first, including one-time setup");
stage(word(),0,"unchanged");
stage(word("Great",1,"#40ff80",.5),0,"moved only");
stage(word("Great",.6),1,"faded");
stage(word("Great",.6,"#ff4080"),1,"new color");
stage(word("Good",.6,"#ff4080"),1,"new word");
stage(word("Good",.6,"#40ff80"),0,"face color is unused outside Great");
const material=stage(word("Miss",1),1,"miss");
material.opacity=.2;stage(word("Miss",1),1,"changed by someone else");
material.diffuseMap=null;stage(word("Miss",1),1,"map cleared by someone else");
textures.Miss={width:77,height:32};stage(word("Miss",1),1,"texture recreated");
const words=["Great","Good","Miss"],colors=["#40ff80","#ff4080"];
let seed=5;const pick=(/** @type {number} */ n)=>(seed=seed*16807%2147483647)%n;
for(let i=0;i<500;i++)stage(word(words[pick(3)],1-pick(3)*.4,colors[pick(2)]),-1,`random ${i}`);
console.log("hit word updates: ok");
