// @ts-check
// Single-draw sabers and gloves (aerobeat-web-assembly-cg4q6): the merged draw must match the authored parts pixel for
// pixel, a mid-swap hand must use the parts, no merged program may link after prewarm, and GL draw calls are counted.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {extname,resolve} from "node:path";
import {chromium} from "playwright";
import {createEquipmentConfigIdentity,createResolvedEquipmentPose,equipmentEulerDegreesToQuaternion,gloveObbGeometry,saberCapsuleGeometry} from "@aerobeat/web-contracts/equipment-pose-contracts";

const configIdentity=createEquipmentConfigIdentity({schema:"aerobeat/equipment_config_identity",version:1,algorithm:"sha256",value:"1".repeat(64)});
// y90 / y-90 point the saber almost along the view, where the draw order against the glow matters.
const eulers={identity:[0,0,0],up:[0,0,90],away:[0,90,0],toward:[0,-90,0],skew:[35,-20,55],under:[-60,140,-30]};
const cases=[];
for(const mode of /** @type {const} */(["flow","boxing"]))for(const role of /** @type {const} */(["left_wrist","right_wrist"]))for(const [name,[x,y,z]] of Object.entries(eulers))
  cases.push({name:`${mode}-${role}-${name}`,mode,role,pose:createResolvedEquipmentPose({role,mode,anchor:{x:role==="left_wrist"?1.2:1.8,y:1,z:.45},scale:2,orientation:equipmentEulerDegreesToQuaternion({x,y,z}),geometryIdentity:mode==="flow"?saberCapsuleGeometry.identity:gloveObbGeometry.identity,configIdentity})});
const colors=[{left:"#2693FF",right:"#FF4B4B"},{left:"#35D07F",right:"#B45CFF"}];

const root=process.cwd();
const server=createServer(async(request,response)=>{try{const relative=new URL(request.url??"/","http://127.0.0.1").pathname.slice(1),branding=relative.startsWith("branding/"),base=branding?resolve(root,"../aerobeat-branding/icons/web-gameplay"):root,file=resolve(base,branding?relative.slice(9):relative);if(!file.startsWith(`${base}/`))throw Error("outside root");const bytes=await readFile(file);response.writeHead(200,{"content-type":({".js":"text/javascript",".glb":"model/gltf-binary",".html":"text/html",".json":"application/json",".svg":"image/svg+xml"})[extname(file)]??"application/octet-stream","cache-control":"no-store"}).end(bytes);}catch{response.writeHead(404).end();}});
await new Promise((done)=>server.listen(0,"127.0.0.1",()=>done(undefined)));const address=server.address();if(!address||typeof address==="string")throw Error("testbed listen failed");
const browser=await chromium.launch({headless:true});
try{
  for(const query of ["","?shadows=1"]){
    const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1}),errors=[];
    page.on("pageerror",(error)=>errors.push(error.message));
    page.on("console",(message)=>{if(message.type()==="error"&&!message.location().url.endsWith("/favicon.ico"))errors.push(`${message.text()} ${message.location().url}`);});
    await page.goto(`http://127.0.0.1:${address.port}/.testbed/demo/index.html${query}`,{waitUntil:"networkidle"});
    await page.waitForFunction(()=>Reflect.get(globalThis,"__AERO_RENDERER_TEST__")?.renderers[0].describe().gameplayAssets.state==="ready");
    const result=await page.evaluate(({cases,colors})=>{
      const renderer=Reflect.get(globalThis,"__AERO_RENDERER_TEST__").renderers[0],canvas=/** @type {HTMLCanvasElement} */(document.querySelector("#primary canvas"));
      renderer.resize({widthCssPx:1280,heightCssPx:720,devicePixelRatio:1});renderer.setEnvironmentVisible(false);
      const gl=renderer.app.graphicsDevice.gl;let draws=0,lateLinks=0;
      for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced","drawRangeElements"]){const native=gl[name].bind(gl);gl[name]=(...args)=>{draws++;return native(...args);};}
      const link=gl.linkProgram.bind(gl);gl.linkProgram=(program)=>{if(gl.getAttachedShaders(program).some((shader)=>gl.getShaderSource(shader).includes("aeroGearPart")))lateLinks++;link(program);};
      const copy=new OffscreenCanvas(canvas.width,canvas.height),context=/** @type {OffscreenCanvasRenderingContext2D} */(copy.getContext("2d",{willReadFrequently:true}));
      const sample=()=>{context.clearRect(0,0,copy.width,copy.height);context.drawImage(canvas,0,0);return context.getImageData(0,0,copy.width,copy.height).data;};
      const differing=(a,b)=>{let count=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])count++;return count;};
      const tick=()=>{draws=0;renderer.manualTick();return{draws,pixels:sample()};};
      const stage=(poses,nowMs)=>renderer.renderGameplayFrameWithCursorsAndEquipment({presentation:poses[0]?.mode==="boxing"?"boxing_collider":"flow",nowMs,targets:[]},[],null,poses,null);
      const gear=(mode,role)=>{const entity=renderer.equipmentGlbEntities.get(`equipment/${mode==="flow"?"flow-saber":"boxing-glove"}-v1:${role}`);return{single:renderer.equipmentSingleDraws.get(entity),records:renderer.assetMaterials.get(entity)};};
      const state=({single,records})=>({merged:single.meshInstance.visible,parts:records.filter((record)=>record.meshInstance.visible).length,total:records.length});
      const rows=[];
      for(const [c,noteColors] of colors.entries()){
        renderer.setGameplayTheme({noteColors,playfieldColor:"#2693FF"});
        for(const {name,mode,role,pose} of cases){
          // An unchanged song time never starts a swap.
          stage([],1000);renderer.manualTick();const empty=sample();
          stage([pose],1000);
          const held=gear(mode,role);
          if(!held.single){rows.push({name,missing:true});continue;}
          const merged=tick(),shown=state(held);
          // Same frame forced back to the authored parts.
          held.single.meshInstance.visible=false;for(const record of held.records)record.meshInstance.visible=true;
          const parts=tick();
          held.single.meshInstance.visible=true;for(const record of held.records)record.meshInstance.visible=false;
          rows.push({name:`${name}-colour${c}`,mode,...shown,draws:merged.draws,partDraws:parts.draws,differing:differing(merged.pixels,parts.pixels),covered:differing(merged.pixels,empty)});
        }
      }
      // Mid-swap: saber to glove on each hand uses the authored parts, then returns to the merged draw.
      const swaps=[];
      for(const role of ["left_wrist","right_wrist"]){
        const flow=cases.find((entry)=>entry.mode==="flow"&&entry.role===role).pose,boxing=cases.find((entry)=>entry.mode==="boxing"&&entry.role===role).pose;
        let now=role==="left_wrist"?10000:20000;
        stage([flow],now);stage([flow],now+=100);const before=state(gear("flow",role));
        stage([boxing],now+=100);stage([boxing],now+=100);
        const during={saber:state(gear("flow",role)),glove:state(gear("boxing",role))};
        for(let i=0;i<4;i++)stage([boxing],now+=200);
        swaps.push({role,before,during,after:state(gear("boxing",role))});
      }
      return{rows,swaps,lateLinks};
    },{cases,colors});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({query,...result}));
    assert.equal(result.lateLinks,0,"equipment frames must not link single-draw programs after prewarm");
    for(const row of result.rows){
      assert.ok(!row.missing,`${row.name}: no merged draw was built`);
      assert.ok(row.covered>200,`${row.name}: equipment must cover pixels`);
      assert.equal(row.differing,0,`${query}${row.name}: merged draw differs from the authored parts`);
      assert.ok(row.merged&&row.parts===0,`${row.name}: the merged draw replaces every part`);
      assert.equal(row.total,row.mode==="flow"?5:3);
      if(query)assert.ok(row.partDraws-row.draws>=row.total-1,`${row.name}: ${row.draws} draws against ${row.partDraws}`);
      else assert.equal(row.partDraws-row.draws,row.total-1,`${row.name}: ${row.draws} draws against ${row.partDraws}`);
    }
    for(const swap of result.swaps){
      assert.ok(swap.before.merged,`${swap.role}: merged before the swap`);
      for(const held of [swap.during.saber,swap.during.glove])assert.ok(!held.merged&&held.parts===held.total,`${swap.role}: mid-swap shows the authored parts`);
      assert.ok(swap.after.merged&&swap.after.parts===0,`${swap.role}: merged again after the swap`);
    }
    await page.close();
  }
  console.log("Single-draw equipment pixel and draw-count evidence passed.");
}finally{await browser.close();server.close();}
