// @ts-check
// Hosted world lifecycle (Beads aerobeat-web-assembly-m5ix.19, .20): the end of a hosted song must be cheap.
// parkHosted keeps the gameplay world in the host scene (hidden) instead of destroying pools, materials and
// layers, and the next attachHosted in the same application reuses it: no entity creation, no destroy, no new
// PlayCanvas application, no shader link. Also: flat hosted mode (startHostedFlat) is driven by the host's
// update, keeps the host camera's pose and restores it at park. Counts, not milliseconds (the machine is
// loaded). Run from package root.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {extname,join,normalize} from "node:path";
import {chromium} from "playwright";

const root=process.cwd();
const server=createServer(async(request,response)=>{try{const path=new URL(request.url??"/","http://127.0.0.1").pathname;const file=normalize(join(root,path.slice(1)));if(!file.startsWith(`${root}/`)){response.writeHead(403).end();return;}const content=await readFile(file);response.writeHead(200,{"content-type":({".html":"text/html",".js":"text/javascript",".json":"application/json",".glb":"model/gltf-binary",".svg":"image/svg+xml",".png":"image/png"})[extname(file)]??"application/octet-stream","cache-control":"no-store"});response.end(content);}catch{response.writeHead(404).end();}});
await new Promise((done)=>server.listen(0,"127.0.0.1",()=>done(undefined)));
const address=server.address();if(!address||typeof address==="string")throw new Error("server missing");
let browser;
try{
  browser=await chromium.launch({headless:true,args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  const page=await browser.newPage({viewport:{width:960,height:600},deviceScaleFactor:1});
  const errors=[];page.on("pageerror",(error)=>errors.push(error.message));
  await page.goto(`http://127.0.0.1:${address.port}/.testbed/demo/index.html`);
  await page.waitForFunction(()=>Boolean(/** @type {any} */(globalThis).__AERO_RENDERER_TEST__?.ready),null,{timeout:60000});
  const result=await page.evaluate(async()=>{
    const {createAeroPlayCanvasRenderer}=await import("/src/index.js");
    const renderer=createAeroPlayCanvasRenderer(),pc=renderer.playcanvas;
    // Count entity additions/destroys and material destroys in the page (shader links when the build reports them).
    const counts={entities:0,destroys:0,materialDestroys:0};
    const EntityProto=pc.Entity.prototype,destroy=EntityProto.destroy;EntityProto.destroy=function(){counts.destroys++;return destroy.call(this);};
    const MaterialProto=pc.Material.prototype,mdestroy=MaterialProto.destroy;MaterialProto.destroy=function(){counts.materialDestroys++;return mdestroy.call(this);};
    const canvas=document.createElement("canvas");canvas.style.cssText="position:fixed;left:0;top:0;width:480px;height:300px";document.body.append(canvas);
    const app=new pc.Application(canvas,{graphicsDeviceOptions:{alpha:false,antialias:false}});
    const addChild=pc.Entity.prototype.addChild;pc.Entity.prototype.addChild=function(child){if(!child.__counted){child.__counted=true;counts.entities++;}return addChild.call(this,child);};
    const rig=new pc.Entity("athlete",app);rig.setPosition(0,1.6,0);app.root.addChild(rig);
    const cam=new pc.Entity("camera",app);cam.addComponent("camera",{clearColor:new pc.Color(.55,.74,.9),fov:40,nearClip:.05,farClip:600});cam.setLocalEulerAngles(-8,0,0);rig.addChild(cam);
    app.start();
    const shaders=()=>app.graphicsDevice._shaderStats?.linked??0;
    const frame={presentation:"flow",nowMs:1000,timingWindowBeforeMs:180,timingWindowAfterMs:180,targets:[{id:"n",kind:"flow",hand:"left",family:"flow",cell:5,cells:[],lane:null,beatCenterMs:1500,direction:"right"}]};
    const snap=()=>({...counts,shaders:shaders(),describe:renderer.describe().hosted,apps:renderer.describe().applicationsCreated,rootChildren:rig.children.length,camLayers:cam.camera.layers.length});
    // Song 1: build.
    renderer.attachHosted({app,camera:cam,parent:rig});await renderer.gameplayAssetLoadPromise;
    let frames=0;renderer.startHostedFlat({onFrame:()=>{frames++;renderer.renderGameplayFrame(frame);}});
    await new Promise((done)=>setTimeout(done,600));
    const flatPose={pos:cam.getLocalPosition().clone(),fov:cam.camera.fov};
    const playing1=snap();const framesSong1=frames;
    // End of song 1: park (the old path was detach + attach of an own canvas = new Application).
    const beforePark=snap();renderer.parkHosted();const afterPark=snap();
    const restoredPose={pos:cam.getLocalPosition().clone(),euler:cam.getLocalEulerAngles().clone(),fov:cam.camera.fov};
    const framesWhileParked=frames;await new Promise((done)=>setTimeout(done,200));const parkedTicks=frames-framesWhileParked;
    // Song 2: reuse.
    const beforeReuse=snap();renderer.attachHosted({app,camera:cam,parent:rig});renderer.startHostedFlat({onFrame:()=>{frames++;renderer.renderGameplayFrame(frame);}});
    await new Promise((done)=>setTimeout(done,400));const afterReuse=snap();
    renderer.parkHosted();
    // Baseline: what the old end-of-song path cost (full detach + own canvas attach).
    const beforeOld=snap();renderer.detach();const own=document.createElement("canvas");document.body.append(own);renderer.attach(own);const afterOld=snap();
    renderer.destroy();app.destroy();
    return {playing1,framesSong1,park:{before:beforePark,after:afterPark},parkedTicks,reuse:{before:beforeReuse,after:afterReuse},old:{before:beforeOld,after:afterOld},flatPose:{y:flatPose.pos.y,fov:flatPose.fov},restoredPose:{x:restoredPose.pos.x,y:restoredPose.pos.y,z:restoredPose.pos.z,pitch:restoredPose.euler.x,fov:restoredPose.fov}};
  });
  console.log(JSON.stringify(result));
  assert.deepEqual(errors,[]);
  const delta=(a,b,k)=>b[k]-a[k];
  assert.ok(result.framesSong1>3,"flat hosted frames come from the host's update");
  assert.equal(result.parkedTicks,0,"a parked world gets no frames");
  for(const k of ["entities","destroys","materialDestroys","shaders","apps"])assert.equal(delta(result.park.before,result.park.after,k),0,`park: ${k} must not change`);
  assert.equal(result.park.after.describe.parked,true);assert.equal(result.park.after.rootChildren,result.park.before.rootChildren,"the world stays in the host scene");
  for(const k of ["entities","destroys","materialDestroys","apps"])assert.equal(delta(result.reuse.before,result.reuse.after,k),0,`reuse: ${k} must not change`);
  assert.equal(delta(result.reuse.before,result.reuse.after,"shaders"),0,"reuse links no shader");
  assert.deepEqual([result.reuse.after.describe.worldBuilds,result.reuse.after.describe.worldReuses],[1,1]);
  assert.equal(result.park.after.camLayers,result.reuse.before.camLayers);assert.equal(result.reuse.after.camLayers,result.playing1.camLayers,"gameplay layers come back on the host camera");
  assert.ok(Math.abs(result.restoredPose.x)<1e-6&&Math.abs(result.restoredPose.y)<1e-6&&Math.abs(result.restoredPose.z)<1e-6&&Math.abs(result.restoredPose.pitch+8)<1e-4&&result.restoredPose.fov===40,"park gives the host camera its pose back");
  assert.ok(delta(result.old.before,result.old.after,"apps")===1&&delta(result.old.before,result.old.after,"destroys")>0,"the old path (detach + own canvas) creates an application and destroys the world");
  console.log(`ORACLE hosted-lifecycle PASS (end of song: park creates/destroys 0 entities, 0 materials, 0 apps; next song reuse 0 new entities/shaders/apps; old path: +${delta(result.old.before,result.old.after,"apps")} app, ${delta(result.old.before,result.old.after,"destroys")} entity destroys, ${delta(result.old.before,result.old.after,"materialDestroys")} material destroys)`);
}finally{if(browser)await browser.close();await new Promise((done)=>server.close(()=>done(undefined)));}
