// @ts-check
// Hosted mode depth (Bead aerobeat-web-assembly-m5ix.18): the gameplay world drawn inside a host
// application whose camera has a menu's clip planes (near 0.05 m, far 600 m) must not z-fight.
// The track GLB's cyan lane edges (opaque, depth-writing) share the glass top plane (y = 0). Where the
// blended glass loses the depth test against them the lane line flickers (Derrick, Quest 2). Measure:
// for several tiny camera jitters, render the lane area normally, without the glass, and with the glass forced to
// pass the depth test; a pixel where the glass shows only when forced (normal = no glass) is a
// glass/edge depth failure. Hosted must have none, and the
// flat (non-hosted) renderer must keep its materials untouched. Run from package root.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {extname,join,normalize} from "node:path";
import {chromium} from "playwright";

const root=process.cwd();
const server=createServer(async(request,response)=>{try{const path=new URL(request.url??"/","http://127.0.0.1").pathname;const file=normalize(join(root,path.slice(1)));if(!file.startsWith(`${root}/`)){response.writeHead(403).end();return;}const content=await readFile(file);response.writeHead(200,{"content-type":({".html":"text/html",".js":"text/javascript",".json":"application/json",".glb":"model/gltf-binary",".svg":"image/svg+xml",".png":"image/png"})[extname(file)]??"application/octet-stream","cache-control":"no-store"});response.end(content);}catch{response.writeHead(404).end();}});
await new Promise((done)=>server.listen(0,"127.0.0.1",()=>done(undefined)));
const address=server.address();if(!address||typeof address==="string")throw new Error("server missing");
const expectFight=process.argv.includes("--expect-fight");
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
    const canvas=document.createElement("canvas");canvas.width=960;canvas.height=600;canvas.style.cssText="position:fixed;left:0;top:0;width:960px;height:600px";document.body.append(canvas);
    const app=new pc.Application(canvas,{graphicsDeviceOptions:{alpha:false,antialias:false,preserveDrawingBuffer:true}});
    app.setCanvasFillMode(pc.FILLMODE_NONE,960,600);app.setCanvasResolution(pc.RESOLUTION_FIXED,960,600);
    // The menu's athlete: rig at eye height, camera child (menu clip planes), the sea at y = 0.
    const rig=new pc.Entity("athlete",app);rig.setPosition(0,0,0);app.root.addChild(rig);
    const cam=new pc.Entity("camera",app);cam.addComponent("camera",{clearColor:new pc.Color(.55,.74,.9),fov:90,nearClip:.05,farClip:600});rig.addChild(cam);
    app.start();app.autoRender=false;
    const frame=()=>new Promise((done)=>{app.renderNextFrame=true;requestAnimationFrame(()=>requestAnimationFrame(()=>done(undefined)));});
    renderer.attachHosted({app,camera:cam,parent:rig});
    await renderer.gameplayAssetLoadPromise;
    // Standalone VR Flow rig for a 1.4 m shoulder, 0.6 m cell and 0.9 m hit plane (xrRendererRig).
    const scale=1/.6;renderer.placeHostedWorld({position:{x:0,y:1-1.4*scale,z:.9*scale},yawDegrees:0,scale});
    renderer.renderGameplayFrame({presentation:"flow",nowMs:1000,timingWindowBeforeMs:180,timingWindowAfterMs:180,targets:[]});
    const track=renderer.worldRoot.findByName("track-0");if(!track)throw new Error("track entity missing");
    const records=renderer.assetMaterials.get(track)??[],glass=records.find((r)=>/blue_glass/u.test(r.name))?.meshInstance.material,edge=records.find((r)=>/cyan_edge/u.test(r.name))?.meshInstance.material;
    if(!glass||!edge)throw new Error("track materials missing");
    const scratch=new OffscreenCanvas(960,600),ctx=/** @type {OffscreenCanvasRenderingContext2D} */(scratch.getContext("2d",{willReadFrequently:true}));
    const grab=()=>{ctx.drawImage(canvas,0,0);return ctx.getImageData(0,0,960,600).data.slice();};
    const rows=[];
    // Head at 1.6 m looking down the lanes (standing player), plus tiny head jitters.
    for(const [i,jitter] of [[0,0],[.013,-.007],[-.021,.011],[.034,.019],[-.008,-.027],[.047,.003]].entries()){
      cam.setLocalPosition(jitter[0]*.01,1.6+jitter[1]*.01,0);cam.setLocalEulerAngles(-32+jitter[0],jitter[1],0);
      await frame();const normal=grab();
      glass.depthTest=false;glass.update();await frame();const forced=grab();glass.depthTest=true;glass.update();
      const glassMesh=track.findComponents("render").flatMap((c)=>c.meshInstances).find((m)=>m.material===glass);glassMesh.visible=false;await frame();const bare=grab();glassMesh.visible=true;
      let failures=0;
      for(let p=0;p<normal.length;p+=4){const d=(a,b)=>Math.max(Math.abs(a[p]-b[p]),Math.abs(a[p+1]-b[p+1]),Math.abs(a[p+2]-b[p+2]));if(d(normal,bare)<=2&&d(forced,bare)>6)failures+=1;}
      await frame();const again=grab();let noise=0;for(let p=0;p<normal.length;p++)if(Math.abs(normal[p]-again[p])>6)noise++;rows.push({i,failures,noise});
    }
    const out={hosted:{rows,near:cam.camera.nearClip,edgeDepthWrite:edge.depthWrite}};
    renderer.detach();
    // Flat: the same renderer on its own canvas keeps the authored materials (no bias).
    const flatCanvas=document.createElement("canvas");document.body.append(flatCanvas);renderer.attach(flatCanvas);renderer.resize({widthCssPx:320,heightCssPx:200,devicePixelRatio:1});await renderer.gameplayAssetLoadPromise;
    renderer.renderGameplayFrame({presentation:"flow",nowMs:1000,timingWindowBeforeMs:180,timingWindowAfterMs:180,targets:[]});
    const flatTrack=renderer.worldRoot.findByName("track-0");
    out.flat={edgeDepthWrite:(renderer.assetMaterials.get(flatTrack)??[]).find((r)=>/cyan_edge/u.test(r.name))?.meshInstance.material.depthWrite??null,near:renderer.cameraEntity.camera.nearClip};
    renderer.destroy();app.destroy();
    return out;
  });
  console.log(JSON.stringify(result));
  assert.deepEqual(errors,[]);
  const total=result.hosted.rows.reduce((sum,row)=>sum+row.failures,0);
  if(expectFight){assert.ok(total>0,`expected glass/edge depth failures without the fix, got ${total}`);console.log(`ORACLE hosted-depth (counterfactual) FIGHT ${total} pixels`);}
  else{
    assert.equal(total,0,`hosted lane area: ${total} glass/edge depth-failure pixels over ${result.hosted.rows.length} jittered frames`);
    assert.equal(result.flat.edgeDepthWrite,true,"flat rendering must keep the authored track materials");
    assert.ok(result.hosted.rows.every((row)=>row.noise===0),"the same pose must render identical pixels");
    console.log(`ORACLE hosted-depth PASS (0 glass/edge depth failures over ${result.hosted.rows.length} jittered frames; flat track materials unchanged)`);
  }
}finally{if(browser)await browser.close();await new Promise((done)=>server.close(()=>done(undefined)));}
