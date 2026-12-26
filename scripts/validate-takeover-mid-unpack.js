// @ts-check
// Real PlayCanvas loader and packaged models, no GPU: the menu takes over while a model's images are still loading.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import * as pc from "playcanvas";
import {AeroPlayCanvasRenderer} from "../src/renderer-facade.js";
import {PlayCanvasGameplayAssetPreloader} from "../src/gameplay-asset-loader.js";

const failures=[];process.on("unhandledRejection",(error)=>failures.push(String(error)));
const wait=(ms)=>new Promise((resolve)=>setTimeout(resolve,ms));
let serial=0;
/** @param {string} file @param {{finishUnpacking?:boolean}} options @param {boolean} [stuck] */
async function takeover(file,options,stuck=false){
  failures.length=0;
  const canvas={id:`takeover-${++serial}`,width:64,height:64,style:{}},device=new pc.NullGraphicsDevice(canvas),app=new pc.AppBase(canvas);
  app.init({graphicsDevice:device,componentSystems:[pc.CameraComponentSystem,pc.RenderComponentSystem],resourceHandlers:[pc.ContainerHandler]});
  // A closed WebGL device has no context, so building a mesh on it throws. The null device would carry on; make it throw too.
  const makeBuffer=device.createVertexBufferImpl.bind(device);
  device.createVertexBufferImpl=(...args)=>{if(closed)throw new TypeError("closed graphics device");return makeBuffer(...args);};
  const images=[],finish=[];let closed=false;app.once("destroy",()=>{closed=true;});
  app.loader.addHandler("texture",{load:(url,done)=>{images.push(url);finish.push(()=>done(null,new pc.Texture(device,{width:4,height:4})));},open:(_url,data)=>data,patch(){}});
  const bytes=readFileSync(new URL(`../assets/gameplay/approved/${file}`,import.meta.url)),loader=new PlayCanvasGameplayAssetPreloader({fetch:async()=>{throw new Error("unused");}});
  const asset=new pc.Asset(file,"container",{url:file,filename:file,contents:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)});
  app.assets.add(asset);loader.app=app;loader.records.push({app,asset,definition:{id:file}});
  const renderer=new AeroPlayCanvasRenderer({gameplayAssetLoader:loader});renderer.app=app;
  app.assets.load(asset);
  // The engine starts unpacking in a later task, so take over first: the images are asked for afterwards.
  renderer.detach(options);const atOnce=closed;
  await wait(60);if(!stuck)for(const done of finish)done();
  await wait(60);
  return{atOnce,closed,images:images.length,failures:[...failures],renderer};
}
for(const file of ["knee-pad.glb","flow-saber.glb"]){
  const abrupt=await takeover(file,{});
  assert.ok(abrupt.atOnce&&abrupt.failures.some((text)=>/No resource handler for asset type: 'texture'/.test(text)),`${file}: closing at once shows the reported error`);
  const polite=await takeover(file,{finishUnpacking:true});
  assert.equal(polite.atOnce,false);assert.ok(polite.images>0,`${file}: its images really load`);
  assert.deepEqual(polite.failures,[],`${file}: no error when the model may finish`);
  assert.equal(polite.closed,true,`${file}: the old app closes afterwards`);assert.equal(polite.renderer.closingApps.size,0);
  console.log(`PASS ${file}: ${abrupt.failures.length} errors when closed at once, 0 when the model may finish (${polite.images} images)`);
}
const stuck=await takeover("knee-pad.glb",{finishUnpacking:true},true);
assert.equal(stuck.closed,false);for(const close of [...stuck.renderer.closingApps])close();
assert.equal(stuck.renderer.closingApps.size,0,"a standalone re-attach can close it at once");
console.log("Takeover during model unpacking passed (no GPU or browser claim).");
