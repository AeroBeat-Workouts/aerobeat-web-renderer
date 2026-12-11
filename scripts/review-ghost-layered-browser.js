// Private layered-ghost review capture: textured base + garments driven by a
// genuine recorded XR capture (frames exported by export-ghost-recording-frames.mjs),
// rendered by the real renderer facade in Chromium, flat and inside a real IWER
// Quest 2 session. Writes a page video plus stills. Renderer-owner evidence only,
// not assembly Play, physical headset or art acceptance.
// Env: AEROBEAT_BROWSER (executable), AEROBEAT_IWER (iwer.min.js),
//      AEROBEAT_GHOST_OUT (output dir), AEROBEAT_GHOST_FIXTURES (fixture dir),
//      AEROBEAT_GHOST_BASE (base GLB filename, default base.glb),
//      AEROBEAT_GHOST_GARMENTS (comma list of garment slots, default shirt,shorts,shoes; empty = none).
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile,readdir,rename} from 'node:fs/promises';
import {join,extname,normalize,resolve} from 'node:path';
import {chromium} from 'playwright';

const root=process.cwd(),out=resolve(process.env.AEROBEAT_GHOST_OUT??join(root,'screenshots/ghost/layered'));
const fixtures=resolve(process.env.AEROBEAT_GHOST_FIXTURES??join(root,'test/fixtures/ghost-layered'));
const iwer=await readFile(process.env.AEROBEAT_IWER??resolve(root,'../aerobeat-theme-frutiger-aero/node_modules/iwer/build/iwer.min.js'),'utf8');
const seconds=Number(process.env.AEROBEAT_GHOST_SECONDS??10);
const baseFile=process.env.AEROBEAT_GHOST_BASE||'base.glb';
const garments=(process.env.AEROBEAT_GHOST_GARMENTS??'shirt,shorts,shoes').split(',').map(s=>s.trim()).filter(Boolean);
const expectedDraws=1+garments.length;
// Optional rigid worn equipment GLB names (without .glb), e.g. saber/glove per hand.
const props=(process.env.AEROBEAT_GHOST_PROPS??'').split(',').map(s=>s.trim()).filter(Boolean);
await mkdir(out,{recursive:true});
const server=createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/favicon.ico'){res.writeHead(204).end();return;}
    const file=path.startsWith('/fixtures/')?normalize(join(fixtures,path.slice(10))):normalize(join(root,path==='/'?'.testbed/demo/index.html':path.slice(1)));
    if(!file.startsWith(root+'/')&&!file.startsWith(fixtures+'/')){res.writeHead(403).end();return;}
    let content=await readFile(file);
    if(path==='/')content=Buffer.from(content.toString()
      .replace('<script type="module" src="./main.js"></script>','')
      .replace(/<main>.*<\/main>/,'<button id="enter" style="position:fixed;right:8px;top:8px;z-index:2">Enter Quest 2</button><canvas id="canvas"></canvas><pre id="hud" style="position:fixed;left:8px;top:8px;margin:0;color:#fff;font:13px monospace;text-shadow:0 0 3px #000"></pre>'));
    res.writeHead(200,{'content-type':({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.glb':'model/gltf-binary'})[extname(file)]??'application/octet-stream'}).end(content);
  }catch{res.writeHead(404).end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const W=1280,H=720;
let browser;
try{
  browser=await chromium.launch({headless:true,...(process.env.AEROBEAT_BROWSER?{executablePath:process.env.AEROBEAT_BROWSER}:{}),args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const context=await browser.newContext({viewport:{width:W,height:H},deviceScaleFactor:1,recordVideo:{dir:out,size:{width:W,height:H}}});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addInitScript({content:iwer+`;(()=>{const d=new IWER.XRDevice(IWER.metaQuest2);d.installRuntime({forceInstall:true});d.position.set(0,1.6,0);d.quaternion.set(0,0,0,1);window.__xrDevice=d;})();`});
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const setup=await page.evaluate(async({W,H,baseFile,garments,props})=>{
    const {createAeroPlayCanvasRenderer}=await import('/src/index.js');
    const get=async p=>new Uint8Array(await (await fetch(p)).arrayBuffer());
    const recordings={flow:await (await fetch('/fixtures/recording-xr-flow.json')).json(),boxing:await (await fetch('/fixtures/recording-xr-boxing.json')).json()};
    const r=createAeroPlayCanvasRenderer({contextAttributes:{alpha:true,antialias:true,preserveDrawingBuffer:true}});
    r.attach(document.querySelector('#canvas'));r.resize({widthCssPx:W,heightCssPx:H,devicePixelRatio:1});
    await r.gameplayAssetLoadPromise;
    const actor=r.ghostActor;
    const t=window.layered={r,actor,recordings,mode:'flow',index:0,frames:0,started:false,startError:null,playing:false,last:null};
    // Flat camera framed on the ghost (debug camera seam), so the layered body is readable.
    const applyFrame=()=>{
      const rec=recordings[t.mode],entry=rec.frames[t.index%rec.frames.length];
      if(entry.frame){r.setGhostFrame({...entry.frame,opacity:1});t.last=entry.songMs;}
      r.renderGameplayFrame({presentation:t.mode==='flow'?'flow':'boxing_collider',nowMs:entry.songMs,targets:[]});
      const d=r.describe().ghost;
      document.querySelector('#hud').textContent=`AeroBeat ghost · layered textured · ${t.mode} · recorded XR ${rec.source.file.split('/').slice(-2).join('/')} · song ${Math.round(entry.songMs)} ms\n`+
        `style ${d.style} · body/clothing draws ${d.bodyDrawCalls} · triangles ${d.bodyTriangleCount} · maps ${d.bodyTextureCount} · layers ${(d.bodyLayers??[]).join('+')} · hidden ${d.bodyHiddenTriangles} · equipment ${d.bodyPropDrawCalls??0} draws ${(d.bodyProps??[]).filter(p=>p.visible).map(p=>p.joint).join('+')} · pose ${d.bodyPoseSource??'-'}${r.app.xr?.active?' · IWER Quest 2':' · flat'}`;
      t.frames++;
    };
    t.applyFrame=applyFrame;
    // First stage a frame so the actor allocates, then install the layered body.
    applyFrame();
    const report=actor.setLayeredBody(await get(`/fixtures/${baseFile}`),await Promise.all(garments.map(s=>get(`/fixtures/${s}.glb`))),await Promise.all(props.map(s=>get(`/fixtures/${s}.glb`))));
    actor.setStyle('textured');
    t.mapsDecoded=await actor.body.mapsReady;
    applyFrame();
    t.loop=()=>{if(!t.playing||r.app.xr?.active)return;t.index++;applyFrame();requestAnimationFrame(t.loop);};
    // Front three-quarter view of the posed outfit (the ghost faces world -Z).
    t.bounds=()=>{const b=actor.bodyInstance.aabb.clone();for(const i of actor.body.layerInstances)b.add(i.aabb);return b;};
    t.focus=()=>{
      const b=t.bounds(),c=b.center,d=Math.max(6,b.halfExtents.y*2.6);
      for(const mode of ['flow','boxing'])r.setGameplayCameraPose(mode,{schema:'aerobeat/gameplay_camera_pose',version:1,
        coordinateSystem:{space:'playcanvas_world',handedness:'right_handed',worldUp:'+Y',cameraForward:'local_-Z',timelineFuture:'world_-Z'},
        position:{x:+(c.x+d*.42).toFixed(6),y:+(c.y+.5).toFixed(6),z:+(c.z-d*.9).toFixed(6)},rotationEulerDegrees:{xPitch:-4,yYaw:155,zRoll:0},projection:{verticalFovDegrees:48,nearClip:.1,farClip:80}});
    };
    document.querySelector('#enter').onclick=()=>{
      const c=t.bounds().center,k=1/.6;
      r.startXrPresentation({rig:{position:{x:c.x+2.6,y:c.y+.4-1.6*k,z:c.z-5.6},yawDegrees:155,scale:k},onFrame:()=>{t.index++;applyFrame();}})
        .then(()=>{t.started=true;},e=>{t.startError=e.message;});
    };
    return {report,mapsDecoded:t.mapsDecoded,describe:r.describe().ghost};
  },{W,H,baseFile,garments,props});
  console.log(JSON.stringify(setup));
  assert.equal(setup.describe.style,'textured');assert.equal(setup.mapsDecoded,setup.describe.bodyTextureCount,'every embedded map decoded on the real GPU path');assert.ok(setup.mapsDecoded>=1+garments.length,'at least a base colour per layer');
  assert.ok(setup.describe.bodyDrawCalls<=expectedDraws);
  const results={setup,flat:{},xr:{},errors};
  for(const mode of ['flow','boxing']){
    await page.evaluate(async mode=>{const t=window.layered;t.mode=mode;t.index=0;t.applyFrame();t.focus();t.applyFrame();t.playing=true;t.loop();},mode);
    await page.waitForTimeout(seconds*500);
    await page.screenshot({path:join(out,`flat-${mode}.png`)});
    await page.waitForTimeout(seconds*500);
    results.flat[mode]=await page.evaluate(()=>{const t=window.layered;t.playing=false;return {frames:t.frames,last:t.last,ghost:t.r.describe().ghost};});
  }
  await page.waitForFunction(()=>window.layered.r.isXrAvailable(),null,{timeout:15000});
  await page.locator('#enter').click();
  await page.waitForFunction(()=>window.layered.startError||window.layered.started&&window.layered.frames>4,null,{timeout:20000});
  assert.equal(await page.evaluate(()=>window.layered.startError),null,'real IWER XR session must start');
  for(const mode of ['flow','boxing']){
    await page.evaluate(mode=>{const t=window.layered;t.mode=mode;t.index=0;},mode);
    await page.waitForTimeout(seconds*500);
    await page.evaluate(()=>{window.__xrDevice.appCanvas.dataset.capture='1';});
    await page.locator('canvas[data-capture="1"]').screenshot({path:join(out,`xr-${mode}.png`)});
    await page.waitForTimeout(seconds*500);
    results.xr[mode]=await page.evaluate(()=>({active:window.layered.r.app.xr.active,frames:window.layered.frames,last:window.layered.last,ghost:window.layered.r.describe().ghost}));
  }
  await page.evaluate(()=>window.layered.r.endXrPresentation());
  const video=page.video();await context.close();
  const path=await video.path();await rename(path,join(out,'layered-recorded-motion.webm'));
  await writeFile(join(out,'results.json'),JSON.stringify(results,null,2));
  for(const k of ['flow','boxing']){assert.equal(results.xr[k].active,true);assert.ok(results.xr[k].ghost.bodyDrawCalls===expectedDraws);}
  assert.deepEqual(errors,[]);
  console.log('Layered textured ghost: recorded XR motion, flat + real IWER Quest 2, video written.',out);
}finally{await browser?.close();server.close();}
