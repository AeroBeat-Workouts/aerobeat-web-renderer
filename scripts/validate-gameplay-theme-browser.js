// @ts-check
// Theme gameplay colours + VR track join (Bead aerobeat-web-assembly-m5ix.22), real PlayCanvas + pinned GLBs in Chromium.
// Derrick's rules: note shapes are AeroBeat's; left/right note colours and the playfield (track) colour come from the
// active THEME (setGameplayTheme), never from the song (target appearanceColor); in VR the track does not stop short of
// the athlete: it stays full width and runs below the platform cap to its centre (setXrFloor + rig hitPlaneDistanceM).
// (1) Flat: Flow notes and a Boxing punch under two themes and two target appearanceColor values. Note fill pixels follow
//     the theme and are byte-identical when only appearanceColor differs; track pixels change with playfieldColor; flat
//     track geometry is identical with and without setXrFloor.
// (2) VR: hosted mode in a host PlayCanvas app (as the assembly's VR menu -> song scene does) whose XR manager reports a
//     running session (no headset here), so startXrPresentation joins it. With a Flow rig (cell .6 m, hit .9 m,
//     shoulders 1.45 m) and floor (radius1.5, top.012) the GLB remains full width, below the cap and ends under
//     the platform centre. Ground bands share the lowered surface; no ramp is staged. This is a GPU-backed
//     hosted contract fixture, not a headset/composed-theme acceptance claim. Screenshots: ../logs/renderer-gameplay-theme-*.png.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {extname,join,normalize,resolve} from "node:path";
import {chromium} from "playwright";

const root=process.cwd(),logs=resolve(root,"../logs");
const server=createServer(async(request,response)=>{try{const path=new URL(request.url??"/","http://127.0.0.1").pathname;const file=normalize(join(root,path.slice(1)));if(!file.startsWith(`${root}/`)){response.writeHead(403).end();return;}const content=await readFile(file);response.writeHead(200,{"content-type":({".html":"text/html",".js":"text/javascript",".json":"application/json",".glb":"model/gltf-binary",".svg":"image/svg+xml",".png":"image/png"})[extname(file)]??"application/octet-stream","cache-control":"no-store"});response.end(content);}catch{response.writeHead(404).end();}});
await new Promise((done)=>server.listen(0,"127.0.0.1",()=>done(undefined)));
const address=server.address();if(!address||typeof address==="string")throw new Error("server missing");
await mkdir(logs,{recursive:true});
/** @param {string} name @param {string} dataUrl */
const savePng=async(name,dataUrl)=>{const path=resolve(logs,`renderer-gameplay-theme-${name}.png`);await writeFile(path,Buffer.from(dataUrl.split(",")[1],"base64"));return path;};
let browser;
try{
  browser=await chromium.launch({headless:true,args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  const page=await browser.newPage({viewport:{width:960,height:600},deviceScaleFactor:1});
  const errors=[];page.on("pageerror",(error)=>errors.push(error.message));
  await page.goto(`http://127.0.0.1:${address.port}/.testbed/demo/index.html`);
  await page.waitForFunction(()=>Boolean(/** @type {any} */(globalThis).__AERO_RENDERER_TEST__?.ready),null,{timeout:60000});

  // ---- (1) Flat ----
  const flat=await page.evaluate(async()=>{
    const {createAeroPlayCanvasRenderer}=await import("/src/index.js");
    const renderer=createAeroPlayCanvasRenderer(),canvas=document.createElement("canvas");canvas.style.cssText="position:fixed;left:0;top:0;width:640px;height:400px";document.body.append(canvas);
    renderer.attach(canvas,{alpha:true,antialias:false,premultipliedAlpha:true,preserveDrawingBuffer:true});renderer.resize({widthCssPx:640,heightCssPx:400,devicePixelRatio:1});await renderer.gameplayAssetLoadPromise;
    renderer.setEnvironmentVisible(false);renderer.setBackgroundProjection({kind:"solid",colors:["#101418"],angleDeg:0});
    const pixels=()=>{const sample=new OffscreenCanvas(canvas.width,canvas.height),context=/** @type {OffscreenCanvasRenderingContext2D} */(sample.getContext("2d",{willReadFrequently:true}));context.drawImage(canvas,0,0);return context.getImageData(0,0,sample.width,sample.height).data;};
    const flowTargets=(appearanceColor)=>[{id:"flow-left",kind:"flow",hand:"left",family:"flow",cell:5,cells:[],lane:null,beatCenterMs:1400,direction:"up",appearanceColor},{id:"flow-right",kind:"flow",hand:"right",family:"flow",cell:6,cells:[],lane:null,beatCenterMs:1400,direction:null,appearanceColor}];
    const punchTargets=(appearanceColor)=>[{id:"punch-left",kind:"punch",hand:"left",family:"straight",cell:5,cells:[],lane:"left",beatCenterMs:1400,direction:"right",appearanceColor}];
    const frames={flow:(color)=>({presentation:"flow",nowMs:1000,timingWindowBeforeMs:180,timingWindowAfterMs:180,targets:flowTargets(color)}),boxing:(color)=>({presentation:"boxing_spatial_grid",nowMs:1000,timingWindowBeforeMs:180,timingWindowAfterMs:180,targets:punchTargets(color)})};
    const themeA={noteColors:{left:"#E01818",right:"#18D040"},playfieldColor:"#2040C0"},themeB={noteColors:{left:"#1838E8",right:"#E8D018"},playfieldColor:"#2040C0"},themeC={noteColors:{left:"#E01818",right:"#18D040"},playfieldColor:"#C02090"};
    /** Screen box around a scene object. @param {{x:number,y:number,z:number}} p */
    const box=(p)=>{const s=renderer.cameraEntity.camera.worldToScreen(new (renderer.playcanvas.Vec3)(p.x,p.y,p.z));return{x0:Math.max(0,Math.round(s.x-14)),x1:Math.min(canvas.width,Math.round(s.x+14)),y0:Math.max(0,Math.round(s.y-14)),y1:Math.min(canvas.height,Math.round(s.y+14))};};
    const shots={},out={};
    for(const [mode,frameFor] of Object.entries(frames)){
      const render=(theme,color)=>{renderer.setGameplayTheme(theme);const result=renderer.renderGameplayFrame(frameFor(color));return{model:result.model,pixels:pixels(),png:canvas.toDataURL("image/png")};};
      const a1=render(themeA,"#123456"),a2=render(themeA,"#ABCDEF"),b1=render(themeB,"#123456");shots[`${mode}-theme-a`]=a1.png;shots[`${mode}-theme-b`]=b1.png;
      let appearanceDiff=0;for(let i=0;i<a1.pixels.length;i++)if(a1.pixels[i]!==a2.pixels[i])appearanceDiff++;
      const icons=a1.model.objects.filter((o)=>o.kind==="icon"),notes=icons.map((icon)=>{const b=box(icon.position);let n=0;const meanA=[0,0,0],meanB=[0,0,0];for(let y=b.y0;y<b.y1;y++)for(let x=b.x0;x<b.x1;x++){const i=(y*canvas.width+x)*4,d=Math.max(Math.abs(a1.pixels[i]-b1.pixels[i]),Math.abs(a1.pixels[i+1]-b1.pixels[i+1]),Math.abs(a1.pixels[i+2]-b1.pixels[i+2]));if(d>40){n++;for(let c=0;c<3;c++){meanA[c]+=a1.pixels[i+c];meanB[c]+=b1.pixels[i+c];}}}return{id:icon.targetId,role:icon.role,modelColor:icon.appearanceColor,changed:n,meanA:meanA.map((v)=>n?v/n:0),meanB:meanB.map((v)=>n?v/n:0)};});
      out[mode]={appearanceDiff,notes,modelColorsB:b1.model.objects.filter((o)=>o.kind==="icon").map((o)=>o.appearanceColor)};
    }
    // Track: no notes; only the playfield colour differs.
    renderer.setGameplayTheme(themeA);renderer.renderGameplayFrame({presentation:"flow",nowMs:1000,timingWindowBeforeMs:180,timingWindowAfterMs:180,targets:[]});const trackA=pixels();shots["track-playfield-a"]=canvas.toDataURL("image/png");
    renderer.setGameplayTheme(themeC);renderer.renderGameplayFrame({presentation:"flow",nowMs:1000,timingWindowBeforeMs:180,timingWindowAfterMs:180,targets:[]});const trackC=pixels();shots["track-playfield-c"]=canvas.toDataURL("image/png");
    let trackChanged=0;const meanA=[0,0,0],meanC=[0,0,0];for(let i=0;i<trackA.length;i+=4){const d=Math.max(Math.abs(trackA[i]-trackC[i]),Math.abs(trackA[i+1]-trackC[i+1]),Math.abs(trackA[i+2]-trackC[i+2]));if(d>24){trackChanged++;for(let c=0;c<3;c++){meanA[c]+=trackA[i+c];meanC[c]+=trackC[i+c];}}}
    const track=renderer.worldRoot.findByName("track-0"),records=renderer.assetMaterials.get(track)??[],glass=records.find((r)=>/blue_glass/u.test(r.name)),edge=records.find((r)=>/cyan_edge/u.test(r.name));
    out.track={changed:trackChanged,meanA:meanA.map((v)=>v/Math.max(1,trackChanged)),meanC:meanC.map((v)=>v/Math.max(1,trackChanged)),glassDiffuse:[glass.meshInstance.material.diffuse.r,glass.meshInstance.material.diffuse.g,glass.meshInstance.material.diffuse.b],glassOpacity:glass.meshInstance.material.opacity,edgeUnchanged:edge.meshInstance.material.diffuse.equals(edge.diffuse)};
    // Flat geometry with and without a floor (the floor only acts while XR presents).
    const geometry=()=>{const result=renderer.renderGameplayFrame(frames.flow("#123456"));const t=renderer.worldRoot.findByName("track-0").getPosition();return{objects:JSON.stringify(result.model.objects.map((o)=>[o.id,o.kind,o.position,o.scale])),track:[t.x,t.y,t.z],ramp:Boolean(renderer.trackRamp?.entity.enabled),pixels:pixels()};};
    renderer.setXrFloor(null);const withoutFloor=geometry();renderer.setXrFloor({radius:1,topHeight:0,trackJoin:{bearing:0,width:1.2}});const withFloor=geometry();
    let floorPixelDiff=0;for(let i=0;i<withFloor.pixels.length;i++)if(withFloor.pixels[i]!==withoutFloor.pixels[i])floorPixelDiff++;
    out.floor={sameObjects:withoutFloor.objects===withFloor.objects,track:withFloor.track,trackWithout:withoutFloor.track,ramp:withFloor.ramp,floorPixelDiff,trackJoin:renderer.describe().xr.trackJoin};
    out.describeTheme=renderer.describe().gameplayTheme;
    renderer.destroy();canvas.remove();
    return{out,shots};
  });
  const flatShots=[];for(const [name,png] of Object.entries(flat.shots))flatShots.push(await savePng(`flat-${name}`,png));
  const f=flat.out;
  /** @param {number[]} mean @param {string} hex */
  const dominant=(mean,hex)=>{const target=[1,3,5].map((i)=>parseInt(hex.slice(i,i+2),16)),top=target.indexOf(Math.max(...target));return mean.indexOf(Math.max(...mean))===top;};
  for(const mode of ["flow","boxing"]){
    assert.equal(f[mode].appearanceDiff,0,`${mode}: changing only the target appearanceColor changes no pixel`);
    for(const note of f[mode].notes){
      const a=note.role==="left"?"#E01818":"#18D040",b=note.role==="left"?"#1838E8":"#E8D018";
      assert.equal(note.modelColor,a,`${mode} ${note.id}: model fill is the theme ${note.role} note colour`);
      assert.ok(note.changed>40,`${mode} ${note.id}: note fill pixels change with the theme (${note.changed})`);
      assert.ok(dominant(note.meanA,a)&&dominant(note.meanB,b),`${mode} ${note.id}: fill pixels follow the theme colour ${JSON.stringify(note)}`);
    }
  }
  assert.ok(f.track.changed>2000,`track pixels change with playfieldColor (${f.track.changed})`);
  assert.ok(f.track.meanA[2]>f.track.meanA[0]&&f.track.meanC[0]>f.track.meanC[1],`track tint follows playfieldColor ${JSON.stringify(f.track)}`);
  assert.deepEqual(f.track.glassDiffuse.map((v)=>Math.round(v*255)),[0xC0,0x20,0x90],"glass diffuse = playfieldColor");
  assert.ok(Math.abs(f.track.glassOpacity-.52)<1e-6,"authored glass opacity");assert.equal(f.track.edgeUnchanged,true,"lane edges keep their authored colour");
  assert.equal(f.floor.sameObjects,true,"flat scene objects identical with and without setXrFloor");assert.deepEqual(f.floor.track,f.floor.trackWithout);assert.equal(f.floor.ramp,false,"no ramp outside VR");assert.equal(f.floor.floorPixelDiff,0,"flat pixels identical with and without setXrFloor");assert.equal(f.floor.trackJoin,null);
  assert.deepEqual(f.describeTheme,{noteColors:{left:"#E01818",right:"#18D040"},playfieldColor:"#C02090"});

  // ---- (2) VR (hosted, emulated running XR session) ----
  const vr=await page.evaluate(async()=>{
    const {createAeroPlayCanvasRenderer}=await import("/src/index.js");
    const renderer=createAeroPlayCanvasRenderer(),pc=renderer.playcanvas;
    const canvas=document.createElement("canvas");canvas.width=960;canvas.height=600;canvas.style.cssText="position:fixed;left:0;top:0;width:960px;height:600px";document.body.append(canvas);
    const app=new pc.Application(canvas,{graphicsDeviceOptions:{alpha:false,antialias:false,preserveDrawingBuffer:true}});
    app.setCanvasFillMode(pc.FILLMODE_NONE,960,600);app.setCanvasResolution(pc.RESOLUTION_FIXED,960,600);
    // Existing hosted fixture floor: reference-space metres, radius1.5 and top.012, plus a sky colour.
    const rig=new pc.Entity("athlete",app);app.root.addChild(rig);
    const cam=new pc.Entity("camera",app);cam.addComponent("camera",{clearColor:new pc.Color(.55,.74,.9),fov:70,nearClip:.05,farClip:600});rig.addChild(cam);
    const floorMaterial=new pc.StandardMaterial();floorMaterial.diffuse=new pc.Color(.82,.78,.7);floorMaterial.update();
    const floor=new pc.Entity("theme-floor",app);floor.addComponent("render",{type:"cylinder",material:floorMaterial});floor.setLocalScale(3,.04,3);floor.setLocalPosition(0,.012-.02,0);rig.addChild(floor);
    const light=new pc.Entity("sun",app);light.addComponent("light",{type:"directional",intensity:1});light.setLocalEulerAngles(45,30,0);app.root.addChild(light);
    app.start();app.autoRender=false;
    const frame=()=>new Promise((done)=>{app.renderNextFrame=true;requestAnimationFrame(()=>requestAnimationFrame(()=>done(undefined)));});
    // No headset in CI: the host's XR manager reports a running session; the renderer joins it (joinHostedXr).
    Object.defineProperty(app.xr,"active",{configurable:true,get:()=>true});Object.defineProperty(app.xr,"spaceType",{configurable:true,get:()=>"local-floor"});
    Object.defineProperty(app.xr,"type",{configurable:true,get:()=>pc.XRTYPE_VR});
    renderer.setGameplayTheme({noteColors:{left:"#FF3060",right:"#30E0FF"},playfieldColor:"#7040E0"});
    renderer.setXrFloor({elementId:"floor",shape:"disc",rotates:false,radius:1.5,topHeight:.012,trackJoin:{bearing:0,width:2.52}});
    renderer.attachHosted({app,camera:cam,parent:rig});await renderer.gameplayAssetLoadPromise;
    // assembly xrRendererRig for Flow: cell .6 m, hit plane .9 m, shoulders 1.45 m, body centre at the origin, facing -Z.
    const cell=.6,s=1/cell,rigSpec={position:{x:0,y:1-1.45*s,z:.9*s},yawDegrees:0,scale:s,hitPlaneDistanceM:.9};
    await renderer.startXrPresentation({rig:rigSpec,onFrame:()=>{}});
    const targets=[{id:"l",kind:"flow",hand:"left",family:"flow",cell:5,cells:[],lane:null,beatCenterMs:1500,direction:"up"},{id:"r",kind:"flow",hand:"right",family:"flow",cell:6,cells:[],lane:null,beatCenterMs:1800,direction:null}];
    const result=renderer.renderGameplayFrame({presentation:"flow",nowMs:1000,timingWindowBeforeMs:180,timingWindowAfterMs:180,targets,guidanceBandMode:"song_beat_grid",guidanceBeatTimestampsMs:Array.from({length:30},(_,i)=>500+i*250)});
    const describe=renderer.describe(),join=describe.xr.trackJoin;
    const trackEntity=renderer.worldRoot.findByName("track-0"),trackNear=trackEntity?trackEntity.getLocalPosition().z+36*trackEntity.getLocalScale().z:null;
    // Actual staged GLB transform into host reference metres; authored bounds are checked by validate-gameplay-assets.
    const inv=new pc.Mat4().copy(rig.getWorldTransform()).invert(),toRig=(entity,x,y,z)=>{const world=entity.getWorldTransform().transformPoint(new pc.Vec3(x,y,z)),p=inv.transformPoint(world);return[p.x,p.y,p.z];};
    const rigVertices=[[-2.1,0,36],[2.1,0,36],[-2.1,0,-36],[2.1,0,-36]].map((p)=>toRig(trackEntity,...p));
    const bandObjects=result.model.objects.filter((o)=>o.kind==="guidance_band"),bands=bandObjects.map((o)=>o.position.z);
    const bandTops=bandObjects.map((o)=>toRig(renderer.worldRoot.findByName(o.id),0,.5,0)[1]);
    const rampEnabled=Boolean(renderer.trackRamp?.entity.enabled),trackScale=trackEntity.getLocalScale().clone();
    const shots={};
    // Athlete view and side profile of the flat full-width substrate entering the fixture platform.
    cam.setLocalPosition(0,1.6,.15);cam.setLocalEulerAngles(-38,0,0);await frame();shots["vr-athlete"]=canvas.toDataURL("image/png");
    cam.setLocalPosition(2.4,.9,-1.6);cam.setLocalEulerAngles(-16,72,0);await frame();shots["vr-side"]=canvas.toDataURL("image/png");
    // Existing GLB material participates in the host's depth buffer, not an overlay bypass.
    const trackDepth=(renderer.assetMaterials.get(trackEntity)??[]).map((r)=>({name:r.name,depthTest:r.meshInstance.material.depthTest}));
    // Exercise the native receiver through both real mode scales. Its top must
    // follow the staged glass, not remain at the historical flat-view height.
    const receiverSamples=[];
    const sampleReceiver=(mode,cell,yaw=0)=>{
      const track=renderer.worldRoot.findByName("track-0"),receiver=renderer.shadowFloorEntity;
      if(!track||!receiver)throw new Error("Native track/receiver absent");
      const trackTopM=toRig(track,0,0,0)[1],receiverTopM=toRig(receiver,0,.5,0)[1];
      const endpoints=[1,-1].map((sign)=>({track:toRig(track,0,0,36*sign),receiver:toRig(receiver,0,.5,.5*sign)}));
      receiverSamples.push({mode,cell,yaw,trackTopM,receiverTopM,endpoints});
    };
    sampleReceiver("flow",cell);
    const boxingCell=.4,boxingScale=1/boxingCell,boxingHit=.875*(1.6/2-.18);
    renderer.setXrRig({position:{x:0,y:1-1.45*boxingScale,z:boxingHit*boxingScale},yawDegrees:0,scale:boxingScale,hitPlaneDistanceM:boxingHit});
    renderer.renderGameplayFrame({presentation:"boxing_collider",nowMs:1000,targets:[{id:"vr-punch",kind:"punch",hand:"left",family:"straight",cell:5,cells:[],lane:"left",beatCenterMs:1100},{id:"vr-wall",kind:"obstacle",hand:"neutral",family:"obstacle",cell:null,cells:[1,5,9],gameplayGeometry:{schema:"aerobeat/obstacle_gameplay_geometry",version:1,coordinateSpace:"aerobeat_top_left_grid",x:1,y:0,width:1,height:3},lane:null,beatCenterMs:1100,intervalStartMs:1070,intervalEndMs:1250}]});
    sampleReceiver("boxing_collider",boxingCell);
    cam.setLocalPosition(2.4,.9,-1.6);cam.setLocalEulerAngles(-16,72,0);await frame();shots["vr-boxing-side"]=canvas.toDataURL("image/png");
    // Switch back and forth with the actual gameplay lane rotated about the athlete.
    for(const [mode,size,hit,yaw] of [["flow",cell,.9,30],["boxing_collider",boxingCell,boxingHit,-60],["flow",cell,.9,-60]]){
      const position={x:0,y:1-1.45/size,z:hit/size};
      renderer.setXrRig({position,yawDegrees:0,scale:1/size,hitPlaneDistanceM:hit});
      renderer.renderGameplayFrame({presentation:mode,nowMs:1000,targets:[],gameplayLaneFrame:{pivot:position,yawDegrees:yaw}});
      sampleReceiver(mode,size,yaw);
    }
    // Ending the session hides the ramp and clears the join.
    await renderer.endXrPresentation();const afterEnd={trackJoin:renderer.describe().xr.trackJoin,rampEnabled:Boolean(renderer.trackRamp?.entity.enabled)};
    renderer.parkHosted();renderer.destroy();app.destroy();canvas.remove();
    return{join,rigVertices,trackNear,bands,bandTops,shots,rampEnabled,trackScale:[trackScale.x,trackScale.y,trackScale.z],trackDepth,receiverSamples,afterEnd,presenting:describe.xr.presenting,floor:describe.xr.floor};
  });
  const vrShots=[];for(const [name,png] of Object.entries(vr.shots))vrShots.push(await savePng(name,png));
  const close=(a,b,m,t=1e-4)=>assert.ok(Math.abs(a-b)<=t,`${m}: ${a} != ${b}`);
  assert.equal(vr.presenting,true,"hosted XR presentation joined");assert.ok(vr.join,"describe().xr.trackJoin while presenting");
  assert.deepEqual(vr.floor,{radius:1.5,topHeight:.012,trackJoin:{bearing:0,width:2.52}});
  const s=1/.6,j=vr.join;
  close(j.edgeZ,(.9-1.5)*s,"truthful front tangent");close(j.floorTopY,1-1.45*s+.012*s,"true floor top y");
  close(j.trackY,1-1.45*s+.001*s,"glass clears real sea/land by1mm");close(j.joinWidthWU,4.2,"full authored width");
  close(j.nearZ,.9*s,"endpoint underneath platform centre");close(vr.trackNear,j.nearZ,"staged GLB reaches centre");
  assert.equal(j.rampRunWU,0);assert.equal(j.rampDropWU,0);assert.equal(vr.rampEnabled,false,"no taper/ramp entity");
  assert.deepEqual(vr.trackScale.slice(0,2),[1,1],"no GLB width or height squeeze");
  close(vr.trackScale[2],1,"Flow retains authored depth",1e-12);
  for(const vertex of vr.rigVertices)close(vertex[1],.001,"actual staged glass is above sea and below cap in reference metres");
  for(const vertex of vr.rigVertices.slice(0,2))close(vertex[2],0,"near vertices underneath platform centre");
  close(vr.rigVertices[0][0],-1.26,"full-width left edge");close(vr.rigVertices[1][0],1.26,"full-width right edge");
  close(vr.rigVertices[2][0],-1.26,"far width is identical");close(vr.rigVertices[3][0],1.26,"no taper");
  assert.ok(vr.bands.length>0&&vr.bands.every((z)=>z<=j.nearZ+1e-9),"guidance bands stop at the substrate end");
  assert.ok(vr.bandTops.length>0&&vr.bandTops.every((y)=>y<.012),"actual staged ground bands stay below platform cap");
  assert.ok(vr.trackDepth.length>0&&vr.trackDepth.every((r)=>r.depthTest===true),"track uses shared depth testing");
  assert.equal(vr.receiverSamples.length,5,"both switch directions and yaw measured");
  for(const row of vr.receiverSamples){
    const angle=row.yaw*Math.PI/180;
    for(const [i,end] of row.endpoints.entries())for(const [name,point] of Object.entries(end)){
      const label=`${row.mode} ${row.yaw}° ${name} ${i?"far":"near"}`;
      close(point[0],-43.2*i*Math.sin(angle),`${label} X`);
      close(point[2],-43.2*i*Math.cos(angle),`${label} Z`);
      close(point[1],name==="track"?.001:.001-.001*row.cell,`${label} Y`);
    }
    close(row.trackTopM,.001,`${row.mode} native track retains the real-floor clearance`);
    close(row.receiverTopM,row.trackTopM-.001*row.cell,`${row.mode} native receiver hugs visible glass above the opaque sea`);
    assert.ok(row.receiverTopM>0,`${row.mode} receiver cannot be buried under the depth-writing sea`);
  }
  assert.deepEqual(vr.afterEnd,{trackJoin:null,rampEnabled:false},"ending XR clears the join");
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({flat:{flow:f.flow.notes.map((n)=>[n.id,n.changed]),boxing:f.boxing.notes.map((n)=>[n.id,n.changed]),track:f.track.changed},vr:{join:vr.join,rigTrackCorners:vr.rigVertices},screenshots:[...flatShots,...vrShots]}));
  console.log("ORACLE gameplay-theme PASS (note fills follow the theme, appearanceColor ignored, track tint follows playfieldColor, flat geometry unchanged by setXrFloor; hosted VR glass clears sea and stays below cap, full width under centre, no ramp (fixture, not headset acceptance))");
}finally{if(browser)await browser.close();await new Promise((done)=>server.close(()=>done(undefined)));}
