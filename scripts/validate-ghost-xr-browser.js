// Renderer-owner IWER Quest 2 framing regression. Run under the project browser lock.
// Not assembly Play/PB acceptance, physical-headset performance or design-fidelity proof.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join,extname,normalize,resolve} from 'node:path';
import {chromium} from 'playwright';

const root=process.cwd(),out=join(root,'screenshots/ghost/xr');
const iwer=await readFile(process.env.AEROBEAT_IWER??resolve(root,'../aerobeat-theme-frutiger-aero/node_modules/iwer/build/iwer.min.js'),'utf8');
await mkdir(out,{recursive:true});
const server=createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/favicon.ico'){res.writeHead(204).end();return;}
    const file=normalize(join(root,path==='/'?'.testbed/demo/index.html':path.slice(1)));
    if(!file.startsWith(root+'/')){res.writeHead(403).end();return;}
    let content=await readFile(file);
    if(path==='/')content=Buffer.from(content.toString()
      .replace('<script type="module" src="./main.js"></script>','')
      .replace(/<main>.*<\/main>/,'<button id="enter">Enter Quest 2</button><canvas id="canvas"></canvas>'));
    res.writeHead(200,{'content-type':({'.html':'text/html','.js':'text/javascript','.json':'application/json','.glb':'model/gltf-binary'})[extname(file)]??'application/octet-stream'}).end(content);
  }catch{res.writeHead(404).end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
let browser;
try{
  browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1440,height:1200},deviceScaleFactor:1}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addInitScript({content:iwer+`;(()=>{const d=new IWER.XRDevice(IWER.metaQuest2);d.installRuntime({forceInstall:true});d.position.set(0,1.6,0);d.quaternion.set(0,0,0,1);window.__xrDevice=d;})();`});
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(async()=>{
    const {createAeroPlayCanvasRenderer}=await import('/src/index.js');
    const {GhostActor}=await import('/src/ghost-actor.js');
    const c=await import('@aerobeat/web-contracts/equipment-pose-contracts');
    const r=createAeroPlayCanvasRenderer({contextAttributes:{alpha:true,antialias:true,preserveDrawingBuffer:true}});
    r.attach(document.querySelector('#canvas'));r.resize({widthCssPx:1440,heightCssPx:1200,devicePixelRatio:1});
    await r.gameplayAssetLoadPromise;
    const identity=c.createEquipmentConfigIdentity({schema:'aerobeat/equipment_config_identity',version:1,algorithm:'sha256',value:'1'.repeat(64)});
    const makeFrame=mode=>({mode,opacity:.65,
      head:{x:1.5,y:1.3361823411918436,z:1.366666666666667,orientation:{x:0,y:0,z:0,w:1}},
      equipmentPoses:['left_wrist','right_wrist'].map((role,i)=>c.createResolvedEquipmentPose({
        role,mode,anchor:{x:i?2.6:.4,y:1,z:0},scale:mode==='flow'?2.52525:1,
        orientation:mode==='flow'?c.equipmentEulerDegreesToQuaternion({x:60,y:90,z:0}):{x:0,y:0,z:0,w:1},
        geometryIdentity:mode==='flow'?c.saberCapsuleGeometry.identity:c.gloveObbGeometry.identity,configIdentity:identity}))});
    const scene=mode=>({presentation:mode==='flow'?'flow':'boxing_collider',nowMs:1000,targets:[]});
    const transform=()=>({position:r.ghostActor.root.getLocalPosition().toArray(),scale:r.ghostActor.root.getLocalScale().toArray(),rotation:r.ghostActor.root.getLocalRotation().toArray(),head:r.ghostActor.parts[0].getPosition().toArray()});
    const t=window.ghostXrTest={r,GhostActor,makeFrame,scene,transform,mode:'flow',stage:true,frames:0,draws:0,startError:null,started:false};
    r.setGhostFrame(makeFrame('flow'));r.renderGameplayFrame(scene('flow'));
    t.flatBefore=transform();t.actorRoot=r.ghostActor.root;t.material=r.ghostActor.material;t.meshes=[...r.ghostActor.meshes];
    r.app.on('postrender',()=>{t.draws++;});
    document.querySelector('#enter').onclick=()=>{
      r.startXrPresentation({rig:{position:{x:0,y:1.3361822366714478-1.6/.6,z:1.3666666746139526},yawDegrees:0,scale:1/.6},
        onFrame:()=>{if(t.stage)r.setGhostFrame(makeFrame(t.mode));r.renderGameplayFrame(scene(t.mode));t.frames++;}
      }).then(()=>{t.started=true;},e=>{t.startError=e.message;});
    };
    // Read real native mesh-instance world AABBs and the actual per-eye render matrices.
    t.measure=()=>{
      const actor=r.ghostActor,parts=actor.parts.filter(p=>p.enabled),pc=r.playcanvas;
      const depth=actor.root.getPosition().z;
      const eyes=r.app.xr.views.list.map(view=>{
        const m=view.projViewOffMat.data;
        const project=(x,y,z)=>{const w=m[3]*x+m[7]*y+m[11]*z+m[15];return{x:(m[0]*x+m[4]*y+m[8]*z+m[12])/w,y:(m[1]*x+m[5]*y+m[9]*z+m[13])/w,w};};
        const points=[];
        for(const part of parts){part.getWorldTransform();for(const mi of part.render.meshInstances){
          const a=mi.aabb,c=a.center,h=a.halfExtents;
          for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1])points.push(project(c.x+sx*h.x,c.y+sy*h.y,c.z+sz*h.z));
        }}
        return{eye:view.eye,cornerCount:points.length,minW:Math.min(...points.map(p=>p.w)),
          minX:Math.min(...points.map(p=>p.x)),maxX:Math.max(...points.map(p=>p.x)),
          minY:Math.min(...points.map(p=>p.y)),maxY:Math.max(...points.map(p=>p.y)),
          laneEdge:project(-2,actor.parts[0].getPosition().y,depth)};
      });
      // Same real XR app, but a separate host-owned root: selection must use app.xr.active,
      // not a facade-private standalone presentation flag. No fake XR manager is installed.
      const hostRoot=new pc.Entity('ghost-xr-host-probe',r.app);r.app.root.addChild(hostRoot);
      const hostedActor=new GhostActor();hostedActor.setFrame(r.app,hostRoot,makeFrame(t.mode));
      const hostedOffset=hostedActor.describe().presentationOffsetWorldUnits;
      hostedActor.destroy();hostRoot.destroy();
      return{mode:t.mode,active:r.app.xr.active,frames:t.frames,draws:t.draws,eyes,depth,
        describe:r.describe().ghost,hostedOffset,transform:transform(),
        stable:actor.root===t.actorRoot&&actor.material===t.material&&actor.meshes.every((mesh,i)=>mesh===t.meshes[i]),
        shared:parts.every(p=>p.render.meshInstances.every(mi=>mi.material===t.material)),
        appCanvas:window.__xrDevice.appCanvas===r.canvas};
    };
  });
  await page.waitForFunction(()=>window.ghostXrTest.r.isXrAvailable(),null,{timeout:15000});
  await page.locator('#enter').click();
  await page.waitForFunction(()=>window.ghostXrTest.startError||window.ghostXrTest.started&&window.ghostXrTest.frames>=4&&window.ghostXrTest.draws>=4,null,{timeout:20000});
  assert.equal(await page.evaluate(()=>window.ghostXrTest.startError),null,'real IWER XR session must start');
  const results=[];
  for(const mode of ['flow','boxing']){
    const after=await page.evaluate(mode=>{const t=window.ghostXrTest;t.mode=mode;return t.frames+4;},mode);
    await page.waitForFunction(after=>window.ghostXrTest.frames>=after,after,{timeout:15000});
    const result=await page.evaluate(()=>window.ghostXrTest.measure());
    // Capture the real IWER-presented application canvas, never a synthetic projection image.
    await page.evaluate(()=>{window.__xrDevice.appCanvas.dataset.ghostXrCapture='true';});
    await page.locator('canvas[data-ghost-xr-capture="true"]').screenshot({path:join(out,`${mode}.png`)});
    results.push(result);
    await writeFile(join(out,'results.json'),JSON.stringify({results,errors},null,2));
    assert.equal(result.active,true);assert.equal(result.appCanvas,true);
    assert.equal(result.stable,true,'one actor/material/mesh pool survives flat to XR and mode switch');
    assert.equal(result.shared,true);assert.equal(result.describe.meshCount,2);assert.equal(result.describe.materialCount,1);
    assert.equal(result.describe.pooledActorCount,1);assert.equal(result.describe.actorCount,1);assert.equal(result.describe.pooledPartCount,22);
    assert.equal(result.describe.presentationScale,.6);
    assert.deepEqual(result.describe.presentationOffsetWorldUnits,{x:-3.3,y:-.3,z:-4.5});
    assert.deepEqual(result.hostedOffset,result.describe.presentationOffsetWorldUnits,'real-XR host-root actor uses XR offset');
    assert.equal(result.eyes.length,2,'Quest 2 must supply both eye views');
    for(const eye of result.eyes){
      assert.ok(eye.cornerCount>=18*8,'all enabled part AABB corners must be projected');
      assert.ok(eye.minW>0&&eye.minX>-1&&eye.maxX<1&&eye.minY>-1&&eye.maxY<1,`whole ${mode} actor must fit in each eye: ${JSON.stringify(eye)}`);
      assert.ok(eye.laneEdge.w>0&&eye.maxX<eye.laneEdge.x,`${mode} actor must remain left of lane edge at ghost depth: ${JSON.stringify(eye)}`);
    }
  }
  const lifecycle=await page.evaluate(async()=>{
    const t=window.ghostXrTest,r=t.r;t.stage=false;r.setGhostFrame(null);
    const hidden=r.describe().ghost,before=t.frames;
    await new Promise(resolve=>{const check=()=>{if(t.frames>before+2){r.app.off('postrender',check);resolve();}};r.app.on('postrender',check);});
    const hiddenAfterFrames=r.describe().ghost;
    r.setGhostFrame(t.makeFrame('flow'));await r.endXrPresentation();
    const ended=r.describe().ghost;
    r.renderGameplayFrame(t.scene('flow'));const flatWithoutFreshFrame=r.describe().ghost;
    r.setGhostFrame(t.makeFrame('flow'));r.renderGameplayFrame(t.scene('flow'));
    const flat=r.describe().ghost,flatAfter=t.transform(),flatBefore=t.flatBefore;
    const stable=r.ghostActor.root===t.actorRoot&&r.ghostActor.material===t.material&&r.ghostActor.meshes.every((mesh,i)=>mesh===t.meshes[i]);
    r.detach();const detached=r.describe().ghost;r.destroy();
    return{hidden,hiddenAfterFrames,ended,flatWithoutFreshFrame,flat,flatAfter,flatBefore,stable,detached};
  });
  for(const key of ['hidden','hiddenAfterFrames','ended','flatWithoutFreshFrame'])assert.equal(lifecycle[key].visible,false,`${key}: hidden ghost must not revive`);
  assert.equal(lifecycle.stable,true);assert.deepEqual(lifecycle.flat.presentationOffsetWorldUnits,{x:-3.3,y:-.3,z:-1.5});
  assert.deepEqual(lifecycle.flatAfter,lifecycle.flatBefore,'fresh flat frame restores exact original flat transform');
  for(const key of ['actorCount','pooledActorCount','meshCount','materialCount','pooledPartCount','visiblePartCount'])assert.equal(lifecycle.detached[key],0,`detach clears ${key}`);
  assert.deepEqual(errors,[]);
  await writeFile(join(out,'results.json'),JSON.stringify({results,lifecycle,errors},null,2));
  console.log('Ghost real IWER Quest 2 per-eye AABB framing, host-root XR selection, bounded pool and flat-return lifecycle passed. Renderer-owner evidence only.');
}finally{await browser?.close();await new Promise(done=>server.close(done));}
