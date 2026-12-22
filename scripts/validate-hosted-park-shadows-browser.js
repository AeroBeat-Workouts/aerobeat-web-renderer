// @ts-check
// Hosted park keeps target shadows (Bead aerobeat-web-assembly-ircyr). The game parks the hosted world from
// the menu (attachHosted + parkHosted) before its pool warmup finishes. The warmup used to save the shadow
// receiver's hierarchy-effective `enabled` (false under the parked root) and restore it, so the receiver stayed
// off for good and notes, bombs and walls cast no visible shadow in flat (webcam) play. This reproduces that
// order, unparks into flat hosted play and requires a receiver plus darkened floor pixels under each target.
// Shadows are off by default (Derrick, pending a webcam playtest), so that part runs with the `?shadows=1` flag.
// Without the flag the light must not cast, no shadow map may exist and no receiver floor may be drawn.
// Run from package root.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {extname,join,normalize} from "node:path";
import {chromium} from "playwright";

const root=process.cwd();
const server=createServer(async(request,response)=>{try{const path=new URL(request.url??"/","http://127.0.0.1").pathname;const file=normalize(join(root,path.slice(1)));if(!file.startsWith(`${root}/`)){response.writeHead(403).end();return;}const content=await readFile(file);response.writeHead(200,{"content-type":({".html":"text/html",".js":"text/javascript",".json":"application/json",".glb":"model/gltf-binary",".svg":"image/svg+xml",".png":"image/png"})[extname(file)]??"application/octet-stream","cache-control":"no-store"});response.end(content);}catch{response.writeHead(404).end();}});
await new Promise((done)=>server.listen(0,"127.0.0.1",()=>done(undefined)));
const address=server.address();if(!address||typeof address==="string")throw new Error("server missing");
const geometry={schema:"aerobeat/obstacle_gameplay_geometry",version:1,coordinateSpace:"aerobeat_top_left_grid",x:3,y:0,width:1,height:3};
const cases=[
  {name:"note",target:{id:"n",kind:"flow",hand:"left",family:"flow",cell:4,cells:[],lane:null,beatCenterMs:1700,direction:"down"}},
  {name:"bomb",target:{id:"b",kind:"bomb",hand:"neutral",family:"bomb",cell:5,cells:[],lane:null,beatCenterMs:1700}},
  {name:"wall",target:{id:"w",kind:"obstacle",hand:"neutral",family:"obstacle",cell:null,cells:[3,7,11],gameplayGeometry:geometry,lane:null,beatCenterMs:1700,intervalStartMs:1650,intervalEndMs:1900}}
];
let browser;
try{
  browser=await chromium.launch({headless:true,args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  const page=await browser.newPage({viewport:{width:960,height:600},deviceScaleFactor:1});
  const errors=[];page.on("pageerror",(error)=>errors.push(error.message));
  await page.goto(`http://127.0.0.1:${address.port}/.testbed/demo/index.html?shadows=1`);
  await page.waitForFunction(()=>Boolean(/** @type {any} */(globalThis).__AERO_RENDERER_TEST__?.ready),null,{timeout:60000});
  const result=await page.evaluate(async(cases)=>{
    const {createAeroPlayCanvasRenderer}=await import("/src/index.js");
    const renderer=/** @type {any} */(createAeroPlayCanvasRenderer()),pc=renderer.playcanvas;
    const canvas=document.createElement("canvas");canvas.width=960;canvas.height=600;canvas.style.cssText="position:fixed;left:0;top:0;width:960px;height:600px";document.body.append(canvas);
    const app=new pc.Application(canvas,{graphicsDeviceOptions:{alpha:false,antialias:false,preserveDrawingBuffer:true}});
    app.setCanvasFillMode(pc.FILLMODE_NONE,960,600);app.setCanvasResolution(pc.RESOLUTION_FIXED,960,600);
    const rig=new pc.Entity("athlete",app);rig.setPosition(0,1.6,0);app.root.addChild(rig);
    const cam=new pc.Entity("camera",app);cam.addComponent("camera",{clearColor:new pc.Color(.82,.86,.92),fov:40,nearClip:.05,farClip:600});rig.addChild(cam);
    app.start();
    const host={app,camera:cam,parent:rig};
    // The game's menu-idle order (parkRendererInHost): attach, park at once, the pool warmup finishes while parked.
    renderer.attachHosted(host);renderer.parkHosted();
    const warmed=await renderer.gameplayAssetLoadPromise;
    const floor=renderer.shadowFloorEntity,own=(node)=>Boolean(node?._enabled);
    const parked={floorOwnEnabled:own(floor),assets:warmed?.state??null,warmError:renderer.gameplayPoolPrewarmError??null};
    // Start (hosted flat): unpark the same world.
    renderer.attachHosted(host);
    let frame={presentation:"flow",nowMs:1000,timingWindowBeforeMs:180,timingWindowAfterMs:180,targets:[]};
    renderer.startHostedFlat({onFrame:()=>renderer.renderGameplayFrame(frame)});
    const next=()=>new Promise((done)=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(undefined))));
    const scratch=new OffscreenCanvas(960,600),ctx=/** @type {OffscreenCanvasRenderingContext2D} */(scratch.getContext("2d",{willReadFrequently:true}));
    const grab=()=>{ctx.drawImage(canvas,0,0);return ctx.getImageData(0,0,960,600).data.slice();};
    const unparked={floorEnabled:Boolean(floor?.enabled),receiveShadows:Boolean(floor?.render?.receiveShadows),cast:renderer.shadowLightEntity?.light?.castShadows??null};
    const rows=[];
    for(const spec of cases){
      frame={...frame,targets:[spec.target]};await next();await next();
      const casters=[...renderer.assetPools.values()].flat().filter((e)=>e.enabled).flatMap((e)=>e.findComponents("render").flatMap((c)=>c.meshInstances)).filter((m)=>m.castShadow).length;
      const withReceiver=grab(),was=floor.enabled;floor.enabled=false;await next();const without=grab();floor.enabled=was;await next();
      let darkened=0;for(let p=0;p<withReceiver.length;p+=4){const d=(withReceiver[p]-without[p])+(withReceiver[p+1]-without[p+1])+(withReceiver[p+2]-without[p+2]);if(d<-24)darkened++;}
      rows.push({name:spec.name,casters,darkened});
    }
    renderer.parkHosted();renderer.destroy();app.destroy();
    return {parked,unparked,rows};
  },cases);
  console.log(JSON.stringify(result));
  assert.deepEqual(errors,[]);
  assert.equal(result.parked.assets,"ready","the parked pool warmup completed");
  assert.equal(result.parked.floorOwnEnabled,true,"the pool warmup must restore the receiver's own enabled flag, not the parked hierarchy's");
  assert.deepEqual(result.unparked,{floorEnabled:true,receiveShadows:true,cast:true},"unparked flat hosted play has a live shadow receiver and a casting light");
  for(const row of result.rows){assert.ok(row.casters>0,`${row.name}: target meshes cast shadows`);assert.ok(row.darkened>40,`${row.name}: the receiver darkens the floor under the target (${row.darkened} px)`);}
  // Default (no flag): the same hosted flat journey with a note on screen runs no shadow work at all.
  await page.goto(`http://127.0.0.1:${address.port}/.testbed/demo/index.html`);
  await page.waitForFunction(()=>Boolean(/** @type {any} */(globalThis).__AERO_RENDERER_TEST__?.ready),null,{timeout:60000});
  const off=await page.evaluate(async(note)=>{
    const {createAeroPlayCanvasRenderer}=await import("/src/index.js");
    const renderer=/** @type {any} */(createAeroPlayCanvasRenderer()),pc=renderer.playcanvas;
    const canvas=document.createElement("canvas");canvas.width=960;canvas.height=600;canvas.style.cssText="position:fixed;left:0;top:0;width:960px;height:600px";document.body.append(canvas);
    const app=new pc.Application(canvas,{graphicsDeviceOptions:{alpha:false,antialias:false,preserveDrawingBuffer:true}});
    app.setCanvasFillMode(pc.FILLMODE_NONE,960,600);app.setCanvasResolution(pc.RESOLUTION_FIXED,960,600);
    const rig=new pc.Entity("athlete",app);rig.setPosition(0,1.6,0);app.root.addChild(rig);
    const cam=new pc.Entity("camera",app);cam.addComponent("camera",{clearColor:new pc.Color(.82,.86,.92),fov:40,nearClip:.05,farClip:600});rig.addChild(cam);
    app.start();
    const host={app,camera:cam,parent:rig};
    renderer.attachHosted(host);renderer.parkHosted();await renderer.gameplayAssetLoadPromise;renderer.attachHosted(host);
    const frame={presentation:"flow",nowMs:1000,timingWindowBeforeMs:180,timingWindowAfterMs:180,targets:[note]};
    renderer.startHostedFlat({onFrame:()=>renderer.renderGameplayFrame(frame)});
    const next=()=>new Promise((done)=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(undefined))));
    await next();await next();
    const light=renderer.shadowLightEntity?.light,receiverDraws=(renderer.shadowReceiverLayer?.meshInstances??[]).length;
    const notes=[...renderer.assetPools.values()].flat().filter((e)=>e.enabled).length;
    const out={shadowsEnabled:renderer.shadowsEnabled,lightExists:Boolean(light),cast:light?.castShadows??null,shadowMap:Boolean(light?.light?._shadowMap),floor:renderer.shadowFloorEntity===null?null:"present",receiverDraws,notes};
    renderer.parkHosted();renderer.destroy();app.destroy();
    return out;
  },cases[0].target);
  console.log(JSON.stringify({off}));
  assert.deepEqual(errors,[]);
  assert.ok(off.notes>0,"the default run draws the note");
  assert.deepEqual({...off,notes:undefined},{shadowsEnabled:false,lightExists:true,cast:false,shadowMap:false,floor:null,receiverDraws:0,notes:undefined},"default: the light lights but casts nothing, no shadow map, no receiver floor drawn");
  console.log(`ORACLE hosted-park-shadows PASS (default off: no casting light, map or floor; ?shadows=1: receiver kept through a parked warmup; darkened px ${result.rows.map((r)=>`${r.name} ${r.darkened}`).join(", ")})`);
}finally{if(browser)await browser.close();await new Promise((done)=>server.close(()=>done(undefined)));}
