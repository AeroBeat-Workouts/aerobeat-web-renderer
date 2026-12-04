// Native renderer-owner boundary check; run under the project .browser.lock.
// Not assembly Play/IWER acceptance, a mockup-fidelity verdict, or Quest 2 performance proof.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join,extname,normalize} from 'node:path';
import {chromium} from 'playwright';
const root=process.cwd(),out=join(root,'screenshots/ghost/visibility');await mkdir(out,{recursive:true});
const server=createServer(async(req,res)=>{try{const path=new URL(req.url,'http://localhost').pathname;if(path==='/favicon.ico'){res.writeHead(204).end();return;}const file=normalize(join(root,path==='/'?'.testbed/demo/index.html':path.slice(1)));if(!file.startsWith(root+'/')){res.writeHead(403).end();return;}let content=await readFile(file);if(path==='/')content=Buffer.from(content.toString().replace('<script type="module" src="./main.js"></script>','').replace(/<main>.*<\/main>/,'<canvas id="canvas"></canvas>'));res.writeHead(200,{'content-type':({'.html':'text/html','.js':'text/javascript','.json':'application/json','.glb':'model/gltf-binary'})[extname(file)]??'application/octet-stream'}).end(content);}catch{res.writeHead(404).end();}});
await new Promise(done=>server.listen(0,'127.0.0.1',done));let browser;
try{
 browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});const page=await browser.newPage({viewport:{width:960,height:600},deviceScaleFactor:1}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(`http://127.0.0.1:${server.address().port}/`);
 const initial=await page.evaluate(async()=>{
  const {createAeroPlayCanvasRenderer}=await import('/src/index.js');const c=await import('@aerobeat/web-contracts/equipment-pose-contracts');const renderer=createAeroPlayCanvasRenderer();globalThis.ghostTest={renderer,c};renderer.attach(document.querySelector('canvas'));renderer.resize({widthCssPx:960,heightCssPx:600,devicePixelRatio:1});await renderer.gameplayAssetLoadPromise;
  // Deliberately keep the real default gameplay camera; this captures companion placement alongside the lane.
  // Actual mesh world-AABB corners, with floor-left comparison at the SAME screen Y.
   globalThis.ghostTest.measureFlatGeometry=()=>{
    const r=renderer,pc=r.playcanvas,camera=r.cameraEntity.camera,origin=r.cameraEntity.getPosition(),forward=r.cameraEntity.forward;
    const project=(x,y,z)=>camera.worldToScreen(new pc.Vec3(x,y,z));
    const track=r.lastModel.objects.find(o=>o.kind==='track'&&o.id==='track-0');
    if(!track)throw new Error('actual track model unavailable');
    const floorEdge=[project(-2,-.8,track.position.z-36),project(-2,-.8,track.position.z+36)],corners=[];
    for(const part of r.ghostActor.parts.filter(p=>p.enabled)){
     part.getWorldTransform();
     for(const mi of part.render.meshInstances){const {center:c,halfExtents:h}=mi.aabb;
      for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1]){
       const world=new pc.Vec3(c.x+sx*h.x,c.y+sy*h.y,c.z+sz*h.z),screen=camera.worldToScreen(world);
       const depth=new pc.Vec3().sub2(world,origin).dot(forward),[a,b]=floorEdge,t=(screen.y-a.y)/(b.y-a.y);
       const laneX=t>=0&&t<=1?a.x+t*(b.x-a.x):null;
       corners.push({part:part.name,x:screen.x,y:screen.y,depth,laneGap:laneX===null?null:laneX-screen.x});
      }
     }
    }
    const gaps=corners.filter(p=>p.laneGap!==null),minLane=gaps.reduce((a,b)=>!a||b.laneGap<a.laneGap?b:a,null);
    return{partCount:r.ghostActor.parts.filter(p=>p.enabled).length,cornerCount:corners.length,
     bounds:{minX:Math.min(...corners.map(p=>p.x)),maxX:Math.max(...corners.map(p=>p.x)),minY:Math.min(...corners.map(p=>p.y)),maxY:Math.max(...corners.map(p=>p.y))},
     minDepth:Math.min(...corners.map(p=>p.depth)),laneSamples:gaps.length,minLaneGap:minLane?.laneGap??null,minLaneCorner:minLane,
     floorEdge:floorEdge.map(p=>({x:p.x,y:p.y})),width:r.canvas.width,height:r.canvas.height};
   };
   return renderer.describe().ghost;
 });assert.equal(initial.pooledActorCount,0);
 const results=[],stressResults=[];
 const assertFraming=(geometry,label)=>{
  const b=geometry.bounds;
  assert.equal(geometry.partCount,20,`${label}: all 20 mode parts enabled`);
  assert.equal(geometry.cornerCount,160,`${label}: every world-AABB corner measured`);
  assert.ok(geometry.minDepth>0&&b.minX>0&&b.maxX<geometry.width&&b.minY>0&&b.maxY<geometry.height,`${label}: full actor fits canvas ${JSON.stringify(geometry)}`);
  assert.ok(geometry.laneSamples>0&&geometry.minLaneGap>0,`${label}: actor stays left of finite track-floor footprint at matching screen Y ${JSON.stringify(geometry)}`);
 };
 for(const mode of ['flow','boxing']){
  const result=await page.evaluate(mode=>{
   const {renderer:r,c}=globalThis.ghostTest,configIdentity=c.createEquipmentConfigIdentity({schema:'aerobeat/equipment_config_identity',version:1,algorithm:'sha256',value:'1'.repeat(64)});
   const poses=['left_wrist','right_wrist'].map((role,i)=>c.createResolvedEquipmentPose({role,mode,anchor:{x:i?2.1:.9,y:1.2,z:.45},scale:1,orientation:c.equipmentEulerDegreesToQuaternion({x:0,y:0,z:mode==='flow'?90:0}),geometryIdentity:mode==='flow'?c.saberCapsuleGeometry.identity:c.gloveObbGeometry.identity,configIdentity}));
   const headOrientation=mode==='flow'?c.equipmentEulerDegreesToQuaternion({x:20,y:55,z:0}):null;const frame={mode,head:{x:1.5,y:2.5,z:.45,...(headOrientation?{orientation:headOrientation}:{})},equipmentPoses:poses,opacity:.65};r.renderGameplayFrame({presentation:'flow',nowMs:1000,targets:[{id:'near',kind:'flow',hand:'left',family:'flow',cell:5,cells:[],lane:null,beatCenterMs:1350,direction:'right'},{id:'far',kind:'flow',hand:'right',family:'flow',cell:6,cells:[],lane:null,beatCenterMs:2500,direction:null}]});r.setGhostFrame(null);r.manualTick();
   const canvas=r.canvas,sample=()=>{const out=new OffscreenCanvas(canvas.width,canvas.height),ctx=out.getContext('2d',{willReadFrequently:true});ctx.drawImage(canvas,0,0);return ctx.getImageData(0,0,out.width,out.height).data;},baseline=sample();
   r.setGhostFrame(frame);r.manualTick();const pixels=sample();let changed=0,cyan=0,minX=canvas.width,minY=canvas.height,maxX=-1,maxY=-1;for(let i=0;i<pixels.length;i+=4){if(Math.abs(pixels[i]-baseline[i])+Math.abs(pixels[i+1]-baseline[i+1])+Math.abs(pixels[i+2]-baseline[i+2])>12){changed++;const x=(i/4)%canvas.width,y=Math.floor(i/4/canvas.width);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);if(pixels[i+1]>pixels[i]+8&&pixels[i+2]>pixels[i]+8)cyan++;}}
   const actor=r.ghostActor,root=actor.root,head=actor.parts[0].getPosition(),wrist=actor.wrists[0].getPosition(),body=actor.parts[0],rootIdentity=actor.root,material=actor.material,mesh=actor.meshes[0];for(let i=0;i<300;i++)r.setGhostFrame(frame);
   const bounded=actor.root===rootIdentity&&actor.material===material&&actor.meshes[0]===mesh;const shared=actor.parts.every(p=>p.render.meshInstances.every(mi=>mi.material===material&&!mi.castShadow&&!mi.receiveShadow));
   const geometry=globalThis.ghostTest.measureFlatGeometry();const result={geometry,mode,opacity:frame.opacity,changed,cyan,bounds:{minX,minY,maxX,maxY},bounded,shared,camera:r.cameraEntity.getPosition().toString(),meshInstances:body.render.meshInstances.length,worldDraws:r.app.scene.layers.getLayerById(0).transparentMeshInstances?.length,headOrientation:body.getLocalRotation().toArray(),expectedHeadOrientation:headOrientation?[headOrientation.x,headOrientation.y,headOrientation.z,headOrientation.w]:[0,0,0,1],head:[head.x,head.y,head.z],wrist:[wrist.x,wrist.y,wrist.z],describe:r.describe().ghost,sceneUnaffected:r.lastModel.objects.every(o=>!String(o.id).includes('ghost'))};globalThis.ghostTest.frame=frame;return result;
  },mode);
  await page.locator('canvas').screenshot({path:join(out,`${mode}.png`)});
  assert.equal(result.opacity,.65);assert.ok(result.changed>0,`ghost must change actual framebuffer pixels: ${JSON.stringify(result)}`);assert.ok(result.cyan>result.changed*.4,JSON.stringify(result));assert.equal(result.bounded,true);assert.equal(result.shared,true);assert.equal(result.sceneUnaffected,true);assert.ok(Math.abs(result.head[0]+3.3)<1e-5);assert.ok(Math.abs(result.head[1]-2.2)<1e-5);assert.ok(Math.abs(result.head[2]+4.05)<1e-5);assert.ok(Math.abs(result.wrist[0]+3.9)<1e-5);assert.ok(Math.abs(result.wrist[1]-.9)<1e-5);assert.ok(Math.abs(result.wrist[2]+4.05)<1e-5,'reachable wrist keeps exact unshrunk anchor');assert.equal(result.describe.presentationScale,1);assertFraming(result.geometry,`default ${mode}`);assert.ok(result.headOrientation.every((v,i)=>Math.abs(v-result.expectedHeadOrientation[i])<1e-6),'real XR rotation preserved; omitted webcam orientation resets neutral');assert.equal(result.describe.materialCount,1);assert.equal(result.describe.meshCount,4);assert.equal(result.describe.pooledPartCount,22);
  await page.locator('canvas').screenshot({path:join(out,`${mode}.png`)});results.push(result);
 }
 await page.setViewportSize({width:1440,height:1200});
  await page.evaluate(async()=>{
   const {renderer:r}=globalThis.ghostTest,{defaultGameplayCameraPose}=await import('/src/index.js');
   const camera={...structuredClone(defaultGameplayCameraPose),position:{x:.05,y:2,z:5},rotationEulerDegrees:{xPitch:-5,yYaw:0,zRoll:0},projection:{...defaultGameplayCameraPose.projection,verticalFovDegrees:49.24713}};
   r.resize({widthCssPx:1440,heightCssPx:1200,devicePixelRatio:1});
   r.setGameplayCameraPose('flow',camera);r.setGameplayCameraPose('boxing',camera);
  });
  for(const mode of ['boxing','flow']){
   const cases=[{name:'rest',left:-.4,right:2,y:.25}];
   for(const left of [-.4,0,.9])for(const right of [2,2.6,3.4])for(const y of [.25,1,2.3])
    cases.push({name:`range-${left}-${right}-${y}`,left,right,y});
   for(const fixture of cases){
    const result=await page.evaluate(({mode,fixture})=>{
     const {renderer:r,c,measureFlatGeometry}=globalThis.ghostTest;
     const configIdentity=c.createEquipmentConfigIdentity({schema:'aerobeat/equipment_config_identity',version:1,algorithm:'sha256',value:'1'.repeat(64)});
     const frame={mode,head:{x:1.5,y:1.6666667,z:0},opacity:.65,
      equipmentPoses:['left_wrist','right_wrist'].map((role,i)=>c.createResolvedEquipmentPose({role,mode,anchor:{x:i?fixture.right:fixture.left,y:fixture.y,z:0},scale:1,
       orientation:mode==='flow'?c.equipmentEulerDegreesToQuaternion({x:0,y:0,z:90}):{x:0,y:0,z:0,w:1},
       geometryIdentity:mode==='flow'?c.saberCapsuleGeometry.identity:c.gloveObbGeometry.identity,configIdentity}))};
     const root=r.ghostActor.root,material=r.ghostActor.material,meshes=[...r.ghostActor.meshes];
     const scene={presentation:mode==='flow'?'flow':'boxing_collider',nowMs:1000,targets:[]};
     r.setGhostFrame(frame);r.renderGameplayFrame(scene);
     let oldPlacement=null,oldPng=null;
     if(mode==='boxing'&&fixture.name==='rest'){
      const position=root.getLocalPosition().clone();
      try{
       root.setLocalPosition(position.x,position.y,-1.5);r.manualTick();
       oldPlacement=measureFlatGeometry();oldPng=r.canvas.toDataURL('image/png');
      }finally{
       root.setLocalPosition(position);r.renderGameplayFrame(scene);
      }
     }
     return{mode,fixture,oldPlacement,oldPng,geometry:measureFlatGeometry(),camera:{position:r.cameraEntity.getPosition().toArray(),euler:r.cameraEntity.getEulerAngles().toArray(),fov:r.cameraEntity.camera.fov},
      stable:r.ghostActor.root===root&&r.ghostActor.material===material&&r.ghostActor.meshes.every((m,i)=>m===meshes[i]),describe:r.describe().ghost};
    },{mode,fixture});
    if(result.oldPng){
     await writeFile(join(out,'boxing-production-rest-old-depth.png'),Buffer.from(result.oldPng.split(',')[1],'base64'));
     delete result.oldPng;
    }
    stressResults.push(result);
    if(result.oldPlacement)assert.ok(result.oldPlacement.bounds.minX<0,'same-camera/rest-pose old root depth must reproduce left clipping');
    if(fixture.name==='rest'||fixture.left===-.4&&fixture.right===3.4&&fixture.y===2.3)
     await page.locator('#canvas').screenshot({path:join(out,`${mode}-production-${fixture.name==='rest'?'rest':'stress'}.png`)});
    await writeFile(join(out,'results.json'),JSON.stringify({results,stressResults,errors},null,2));
    assert.equal(result.stable,true,'normal wrist range must reuse the same actor/material/meshes');
    assert.ok(result.camera.position.every((v,i)=>Math.abs(v-[.05,2,5][i])<1e-5),'production camera position retained');assert.ok(result.camera.euler.every((v,i)=>Math.abs(v-[-5,0,0][i])<1e-5),'production camera -5 degree pitch retained after rendering');assert.ok(Math.abs(result.camera.fov-49.24713)<1e-5,'production camera FOV retained');
    assert.equal(result.describe.meshCount,4);assert.equal(result.describe.materialCount,1);assert.equal(result.describe.pooledPartCount,22);
    assertFraming(result.geometry,`${mode} ${fixture.name}`);
   }
  }
  const lifecycle=await page.evaluate(async()=>{const {renderer:r,frame}=globalThis.ghostTest;r.setGhostFrame(null);r.manualTick();const hidden=r.describe().ghost;r.setGhostFrame(frame);const device=r.app.graphicsDevice;device.fire('devicelost');const lost=r.describe().ghost;r.setGhostFrame(frame);const extension=r.app.graphicsDevice.gl.getExtension('WEBGL_lose_context');if(!extension)throw new Error('WEBGL_lose_context unavailable');const lostEvent=new Promise((done,reject)=>{r.canvas.addEventListener('webglcontextlost',done,{once:true});setTimeout(()=>reject(new Error('context loss event timed out')),10000);});extension.loseContext();await lostEvent;r.setGhostFrame(frame);const actualContextLost=r.describe().ghost;const restoredEvent=new Promise((done,reject)=>{r.canvas.addEventListener('webglcontextrestored',done,{once:true});setTimeout(()=>reject(new Error('context restore event timed out')),10000);});await new Promise(done=>setTimeout(done,100));extension.restoreContext();await restoredEvent;const restored=r.describe().ghost;await r.gameplayAssetLoadPromise;r.setGhostFrame(frame);r.clear();const cleared=r.describe().ghost;r.detach();const detached=r.describe().ghost;const pc=r.playcanvas,canvas=document.createElement('canvas');document.body.append(canvas);const app=new pc.Application(canvas);app.requestAnimationFrame=()=>{};const rig=new pc.Entity('host-rig',app),camera=new pc.Entity('host-camera',app);app.root.addChild(rig);rig.addChild(camera);camera.addComponent('camera');r.attachHosted({app,camera,parent:rig});r.setGhostFrame(frame);r.parkHosted();const parked=r.describe().ghost;r.attachHosted({app,camera,parent:rig});const reused=r.describe().ghost;r.setGhostFrame(frame);app.destroy();const hostDestroyed=r.describe().ghost;r.detach();const deadHost=r.describe().ghost;r.destroy();return{hidden,lost,actualContextLost,restored,cleared,detached,parked,reused,hostDestroyed,deadHost,destroyed:r.describe().ghost};});
 assert.equal(lifecycle.hidden.visible,false);assert.equal(lifecycle.hidden.pooledActorCount,1);assert.equal(lifecycle.lost.pooledActorCount,0);assert.equal(lifecycle.cleared.visible,false);assert.equal(lifecycle.detached.pooledActorCount,0);assert.equal(lifecycle.destroyed.pooledActorCount,0);assert.equal(lifecycle.actualContextLost.pooledActorCount,0);assert.equal(lifecycle.restored.visible,false);assert.equal(lifecycle.parked.visible,false);assert.equal(lifecycle.reused.visible,false);assert.equal(lifecycle.hostDestroyed.pooledActorCount,0);assert.equal(lifecycle.deadHost.pooledActorCount,0);assert.deepEqual(errors,[]);
 await writeFile(join(out,'results.json'),JSON.stringify({results,stressResults,lifecycle,errors},null,2));console.log('Ghost native framebuffer, cyan signal, mode equipment, unshrunk head world translation and retargeted wrist, one-material/shared-mesh pool reuse, no model participation and lifecycle checks passed.',JSON.stringify({results,lifecycle}));
}finally{await browser?.close();await new Promise(done=>server.close(done));}
