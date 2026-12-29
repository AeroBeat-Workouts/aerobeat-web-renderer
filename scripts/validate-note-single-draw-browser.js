// @ts-check
// Single-draw notes (aerobeat-web-assembly-t4ia3): the merged draw must match the three authored parts pixel for pixel,
// faded notes must keep the three parts, and GL draw calls are counted per frame.
// AERO_NOTE_DUMP=<dir> also writes each frame's pixels, so two checkouts can be compared.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {extname,resolve} from "node:path";
import {chromium} from "playwright";

const root=process.cwd(),dump=process.env.AERO_NOTE_DUMP;
const server=createServer(async(request,response)=>{try{const relative=new URL(request.url??"/","http://127.0.0.1").pathname.slice(1),branding=relative.startsWith("branding/"),base=branding?resolve(root,"../aerobeat-branding/icons/web-gameplay"):root,file=resolve(base,branding?relative.slice(9):relative);if(!file.startsWith(`${base}/`))throw Error("outside root");const bytes=await readFile(file);response.writeHead(200,{"content-type":({".js":"text/javascript",".glb":"model/gltf-binary",".html":"text/html",".json":"application/json",".svg":"image/svg+xml"})[extname(file)]??"application/octet-stream","cache-control":"no-store"}).end(bytes);}catch{response.writeHead(404).end();}});
await new Promise((done)=>server.listen(0,"127.0.0.1",()=>done(undefined)));const address=server.address();if(!address||typeof address==="string")throw Error("testbed listen failed");
const browser=await chromium.launch({headless:true});
try{
  const rows=[];
  for(const query of ["","?shadows=1"]){
    const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1}),errors=[];
    page.on("pageerror",(error)=>errors.push(error.message));
    page.on("console",(message)=>{if(message.type()==="error"&&!message.location().url.endsWith("/favicon.ico"))errors.push(`${message.text()} ${message.location().url}`);});
    await page.goto(`http://127.0.0.1:${address.port}/.testbed/demo/index.html${query}`,{waitUntil:"networkidle"});
    await page.waitForFunction(()=>Reflect.get(globalThis,"__AERO_RENDERER_TEST__")?.renderers[0].describe().gameplayAssets.state==="ready");
    const result=await page.evaluate(()=>{
      const renderer=Reflect.get(globalThis,"__AERO_RENDERER_TEST__").renderers[0],canvas=/** @type {HTMLCanvasElement} */(document.querySelector("#primary canvas"));
      renderer.resize({widthCssPx:1280,heightCssPx:720,devicePixelRatio:1});
      const gl=renderer.app.graphicsDevice.gl;let draws=0,links=0,noteLinks=0;
      for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced","drawRangeElements"]){const native=gl[name].bind(gl);gl[name]=(...args)=>{draws++;return native(...args);};}
      // The testbed has prewarmed by now: a single-draw note program linked from here on would be a mid-song compile.
      // (With ?shadows=1 one unrelated program links late with or without this change, so the total is only reported.)
      const link=gl.linkProgram.bind(gl);gl.linkProgram=(program)=>{links++;if(gl.getAttachedShaders(program).some((shader)=>gl.getShaderSource(shader).includes("aeroPartId")))noteLinks++;link(program);};
      const copy=new OffscreenCanvas(canvas.width,canvas.height),context=/** @type {OffscreenCanvasRenderingContext2D} */(copy.getContext("2d",{willReadFrequently:true}));
      const sample=()=>{context.clearRect(0,0,copy.width,copy.height);context.drawImage(canvas,0,0);return context.getImageData(0,0,copy.width,copy.height).data;};
      const differing=(a,b)=>{let count=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])count++;return count;};
      const base64=(bytes)=>{let text="";for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(text);};
      const note=(id,cell,beat,direction,extra={})=>({id,kind:"flow",hand:cell%2?"right":"left",family:"flow",cell,cells:[],lane:null,beatCenterMs:beat,direction,...extra});
      const scenes={
        arrow:[note("a",5,1350,"right"),note("b",2,1600,"up")],
        circle:[note("c",6,1350,null),note("d",1,1600,null)],
        laneChange:[note("e",5,1350,"right",{laneChangeFinal:{turn:"right"}}),note("f",2,1700,"left",{laneChangeFinal:{turn:"left"}})],
        // Guard icons: two per guard, green fill (aerobeat-web-assembly-cg4q6).
        guard:[[1,2,1350],[5,6,1600]].map(([a,b,beat],i)=>({id:`g${i}`,kind:"guard",family:"guard",hand:"both",cell:null,cells:[a,b],lane:null,beatCenterMs:beat})),
        // 13 notes, overlapping in depth.
        dense:Array.from({length:13},(_,i)=>note(`n${i}`,i%12,1150+i*90,i%3===0?null:["up","down","left","right"][i%4]))
      };
      const rows=[];
      for(const [scene,targets] of Object.entries(scenes))for(const faded of [false,true]){
        const frame={presentation:scene==="guard"?"boxing_spatial_grid":"flow",nowMs:1000,timingWindowBeforeMs:180,timingWindowAfterMs:180,overlay:"none",targets:faded?targets.map((t)=>({...t,judgement:"hit",tier:"great",feedbackProgress:.06})):targets};
        renderer.renderGameplayFrame(frame);renderer.renderGameplayFrame(frame);
        draws=0;renderer.manualTick();const frameDraws=draws,pixels=sample();draws=0;
        const notes=[...renderer.assetPools.values()].flat().filter((entity)=>entity.enabled&&renderer.singleDrawNotes?.has(entity)).map((entity)=>({entity,held:renderer.singleDrawNotes.get(entity),records:renderer.assetMaterials.get(entity)}));
        const merged=notes.filter(({held})=>held.meshInstance.visible).length;
        const split=notes.filter(({records})=>records.every((r)=>r.meshInstance.visible)).length;
        // Same frame with every note forced back to its authored parts.
        const shown=notes.map(({held,records})=>[held.meshInstance.visible,...records.map((r)=>r.meshInstance.visible)]);
        for(const {held,records} of notes){held.meshInstance.visible=false;for(const r of records)r.meshInstance.visible=true;}
        draws=0;renderer.manualTick();const partDraws=draws,parts=sample();
        notes.forEach(({held,records},i)=>{held.meshInstance.visible=shown[i][0];records.forEach((r,j)=>{r.meshInstance.visible=shown[i][j+1];});});
        // Guard against an empty comparison: the notes must actually cover pixels.
        renderer.renderGameplayFrame({...frame,targets:[]});renderer.manualTick();const empty=sample();
        rows.push({scene,faded,notes:notes.length,merged,split,draws:frameDraws,partDraws,differing:differing(pixels,parts),covered:differing(pixels,empty),pixels:base64(new Uint8Array(pixels.buffer))});
      }
      return{rows,links,noteLinks,size:[canvas.width,canvas.height],supported:Boolean(renderer.singleDrawNotes)};
    });
    assert.deepEqual(errors,[]);
    for(const row of result.rows){
      const name=`${query?"shadows-":""}${row.scene}-${row.faded?"faded":"opaque"}`;
      if(dump){await mkdir(dump,{recursive:true});await writeFile(resolve(dump,`${name}.rgba`),Buffer.from(row.pixels,"base64"));}
      delete row.pixels;rows.push({name,...row,links:result.links,noteLinks:result.noteLinks,size:result.size});
    }
    if(result.supported)assert.equal(result.noteLinks,0,"note frames must not link single-draw programs after prewarm");
    if(result.supported)for(const row of result.rows){
      assert.ok(row.notes>0&&row.covered>500,`${row.scene}: notes must be visible`);
      assert.equal(row.differing,0,`${row.scene} faded=${row.faded}: merged draw differs from the authored parts`);
      assert.equal(row.merged,row.faded?0:row.notes,`${row.scene}: only fully opaque notes merge`);
      assert.equal(row.split,row.faded?row.notes:0,`${row.scene}: faded notes keep their parts`);
    }
    await page.close();
  }
  console.log(JSON.stringify(rows.map(({pixels,...row})=>row)));
  console.log("Single-draw note pixel and draw-count evidence passed.");
}finally{await browser.close();server.close();}
