// @ts-check
// cg4q6: guide lines upload only the positions in use, only when they moved, and the GPU copy always matches.
// NullGraphicsDevice with a recording buffer: proves bytes and upload sizes, not GPU cost.
import assert from "node:assert/strict";
import * as pc from "playcanvas";
import { createAeroPlayCanvasRenderer } from "../src/index.js";

const device=new pc.NullGraphicsDevice(/** @type {never} */({width:8,height:8}));
/** @type {number[]} */ let uploads=[];
class RecordingBuffer{
  /** @type {Uint8Array|null} */ gpu=null;
  get initialized(){return this.gpu!==null;}
  destroy(){this.gpu=null;}
  loseContext(){this.gpu=null;}
  /** @param {{storage:ArrayBuffer|ArrayBufferView}} buffer */
  unlock({storage}){
    const bytes=ArrayBuffer.isView(storage)?new Uint8Array(storage.buffer,storage.byteOffset,storage.byteLength):new Uint8Array(storage);
    if(this.gpu)this.gpu.set(bytes);else this.gpu=bytes.slice();
    uploads.push(bytes.length);
  }
}
/** @type {any} */(device).createVertexBufferImpl=()=>new RecordingBuffer();
const app=new pc.AppBase(/** @type {never} */({id:"guide-lines",width:8,height:8}));
app.init(/** @type {never} */({graphicsDevice:device,componentSystems:[pc.RenderComponentSystem,pc.CameraComponentSystem],resourceHandlers:[]}));
const renderer=/** @type {any} */(createAeroPlayCanvasRenderer());
renderer.app=app;renderer.gameplayLaneRoot=new pc.Entity("root",app);app.root.addChild(renderer.gameplayLaneRoot);renderer.useGameplayLayer=()=>{};
const box=new pc.BoxGeometry(),vertices=box.positions.length/3;
/** @param {number} z @param {any} [preview] @param {number} [alpha] */
const band=(z,preview,alpha=.32)=>({order:1,object:{position:{x:.1,y:.018,z},scale:{x:4,y:.018,z:.055},alpha,role:"neutral",appearanceColor:"#d9f5ff",state:"active"},preview});
/** What the GPU must hold for these bands. @param {ReturnType<typeof band>[]} bands */
const expected=(bands)=>Float32Array.from(bands.flatMap(({object:{position:p,scale:s},preview})=>Array.from({length:vertices},(_,v)=>{
  const point=new pc.Vec3(Math.fround(p.x+s.x*box.positions[v*3]),Math.fround(p.y+s.y*box.positions[v*3+1]),Math.fround(p.z+s.z*box.positions[v*3+2]));
  if(preview)preview.rotation.transformVector(point.sub(preview.pivot),point).add(preview.pivot);
  return[point.x,point.y,point.z];}).flat()));
/** @param {ReturnType<typeof band>[]} bands @param {string} message */
const check=(bands,message)=>{
  uploads=[];assert.equal(renderer.stageGuidanceBands(bands),bands.length,message);
  const alphas=[...new Set(bands.map((b)=>b.object.alpha))];
  for(const alpha of alphas){
    const batch=renderer.guidanceBatches.get(alpha),group=bands.filter((b)=>b.object.alpha===alpha),want=expected(group),{gpu}=batch.mesh.vertexBuffer.impl;
    assert.deepEqual(new Float32Array(gpu.buffer,0,want.length),want,`${message}: positions`);
    assert.equal(batch.mesh.primitive[0].count,group.length*batch.indexCount,`${message}: drawn count`);
    assert.equal(batch.entity.enabled,true,message);
    assert.deepEqual(gpu.slice(batch.capacity*vertices*12),fixed(batch.capacity),`${message}: normals and UVs untouched`);
  }
  return uploads;
};
/** @param {number} capacity */
const fixed=(capacity)=>new Uint8Array(Float32Array.from([box.normals,box.uvs,box.uvs1].flatMap((data)=>Array.from({length:capacity},()=>[...data]).flat())).buffer);

const still=[band(-1),band(-2),band(-3)];
check(still,"first frame");
assert.deepEqual(check(still,"nothing moved"),[],"unmoved lines upload nothing");
assert.deepEqual(check([band(-1.1),band(-2.1),band(-3.1)],"all moved"),[3*vertices*12],"moved lines upload only their positions");
assert.deepEqual(check([band(-1.1)],"fewer lines"),[],"a shorter list needs no upload");
assert.deepEqual(check([band(-1.1),band(-2.1),band(-3.1)],"same lines back"),[],"lines still held by the GPU return without an upload");
const preview={rotation:new pc.Quat().setFromEulerAngles(0,35,0),pivot:new pc.Vec3(.5,0,-4)};
assert.equal(check([band(-1.1),band(-2.1,preview)],"turned lane").length,1);
assert.deepEqual(check([band(-1.1),band(-2.1,preview)],"turned lane, still"),[]);
check([band(-1),band(-2,undefined,.16)],"two strengths");
renderer.stageGuidanceBands([]);for(const batch of renderer.guidanceBatches.values())assert.equal(batch.entity.enabled,false);
check(still,"after none");
const {vertexBuffer}=renderer.guidanceBatches.get(.32).mesh;
vertexBuffer.loseContext();vertexBuffer.restoreContext();check(still,"context restored");
vertexBuffer.loseContext();assert.deepEqual(check([band(-5)],"moved while the GPU holds nothing"),[vertexBuffer.numBytes]);
let seed=7;const random=()=>(seed=seed*16807%2147483647)/2147483647;
for(let frame=0,bands=still;frame<400;frame++){
  if(random()<.6)bands=Array.from({length:1+Math.floor(random()*40)},()=>band(-random()*40,random()<.3?preview:undefined));
  check(bands,`random frame ${frame}`);
}
console.log("guide line upload: ok");
