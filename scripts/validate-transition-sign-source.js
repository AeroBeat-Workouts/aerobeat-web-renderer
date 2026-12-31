// Node regression: real source methods with recorded Canvas/GPU adapters, not browser rendering evidence.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as sharedSigns from '@aerobeat/web-ui/transition-signs';
import { transitionSignFrameGeometry } from '@aerobeat/web-ui/transition-signs';
import * as compatibilityArt from '../src/transition-sign-art.js';
import * as compatibilityModel from '../src/transition-cue-model.js';
import vm from 'node:vm';
import * as pc from 'playcanvas';
import { createAeroPlayCanvasRenderer } from '../src/index.js';
import { createTransitionCueTimeline } from '../src/transition-cue-model.js';
import { TransitionSignComponent, videoPanelPlacement, transitionSignParts, countdownPath } from '../src/transition-sign-component.js';
import { VIDEO_PANEL, videoPanelLayout, bindVideoPanel } from '@aerobeat/web-ui/video-panel';
import { saberPath,gloveSource,footPaths,arrowSource,transitionLabels,transitionPalettes } from '../src/transition-sign-art.js';
// Keep the old module surfaces exact; do not expose the leaf's extra frame/draw API.
assert.deepEqual(Object.keys(compatibilityArt).sort(),['paintTransitionSign','transitionLabels','transitionPalettes','saberPath','gloveSource','footPaths','arrowSource'].sort());
assert.deepEqual(Object.keys(compatibilityModel).sort(),['createTransitionCueTimeline','sampleTransitionCue','transitionSignPose','transitionIconScale','flowPose','boxingPose','footPose'].sort());
// Compatibility paths must expose the shared identities (and types), not local copies.
for(const exports of [compatibilityArt,compatibilityModel]){
 for(const [name,value] of Object.entries(exports))assert.equal(value,sharedSigns[name],`${name}: exact shared leaf export identity`);
}
for(const file of ['transition-sign-art.js','transition-cue-model.js','transition-sign-component.js']){
 const source=readFileSync(new URL(`../src/${file}`,import.meta.url),'utf8');
 assert.doesNotMatch(source,/["']@aerobeat\/web-ui["']/,`${file}: never import the web-ui root`);
}
const reference=readFileSync(process.env.TRANSITION_CUE_V6_REFERENCE??new URL('../../.mixed-direction-plan/.plans/mockups/transition-cue-v6.html',import.meta.url),'utf8');
const expected=vm.runInNewContext(reference.slice(reference.indexOf('const saberPath='),reference.indexOf('const paths='))+';JSON.stringify({saberPath,gloveSource,footPaths,arrowSource})');
assert.equal(JSON.stringify({saberPath,gloveSource,footPaths,arrowSource}),expected);
assert.deepEqual(Object.values(transitionLabels),['FLOW','BOXING','TURN LEFT','TURN RIGHT','SWITCH STANCE']);
assert.deepEqual(transitionPalettes,{aqua:['#39dcff','#ff639c','#101c2c'],winter:['#dcefff','#e9ca86','#10243d'],newyear:['#ffd972','#f79cc9','#251c39']});
// Invoke the real private mesh builder, recording GPU-bound float32 colors only.
// No public test API and no parallel renderer; production tint order is exercised.
{
 const source=readFileSync(new URL('../src/transition-sign-component.js',import.meta.url),'utf8');
 class RecordedMesh{setPositions(v){this.positions=v;}setColors(c){this.colors=new Float32Array(c);}update(primitive){assert.equal(primitive,pc.PRIMITIVE_TRIANGLES);}}
 const start=source.indexOf('function frameMesh('),end=source.indexOf('\n}',start)+2;
 assert.ok(start>=0&&end>start,'real private frameMesh source is present');
 const frameMesh=vm.runInNewContext(source.slice(start,end)+';frameMesh',{pc:{Mesh:RecordedMesh,PRIMITIVE_TRIANGLES:pc.PRIMITIVE_TRIANGLES},transitionSignFrameGeometry});
 for(const [theme,palette]of Object.entries(transitionPalettes)){
  const n=theme==='aqua'?72:theme==='winter'?6:4,expected=[];
  const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  const shade=(rgb,f)=>rgb.map(v=>v*f),emit=(color,count)=>{for(let i=0;i<count;i++)expected.push(color);};
  for(const front of[shade(rgb(palette[0]),.65),rgb(palette[2]),shade(rgb(palette[0]),.3),rgb(palette[2])]){
   for(let i=1;i<n-1;i++){emit(front,3);emit(shade(front,.6),3);}emit(shade(front,.48),6*n);
  }
  const mesh=frameMesh(undefined,theme),geometry=transitionSignFrameGeometry(theme);
  assert.deepEqual(Array.from(mesh.positions),geometry.positions,`${theme}: native adapter preserves shared positions and triangle order`);
  assert.deepEqual(mesh.colors,new Float32Array(geometry.colors),`${theme}: native adapter preserves shared linear RGBA`);
  assert.equal(mesh.positions.length,expected.length*3);assert.equal(mesh.colors.length,expected.length*4);
  expected.forEach((srgb,index)=>{
   for(let channel=0;channel<3;channel++){
    const linear=mesh.colors[index*4+channel],wanted=srgb[channel];
    assert.ok(Math.abs(linear-Math.pow(wanted,2.2))<1e-7,`${theme} vertex${index} channel${channel}: decode AFTER final V6 tint`);
    // Exact installed GLSL GAMMA_SRGB output, including its epsilon.
    assert.equal(Math.round(Math.pow(linear+1e-7,1/2.2)*255),Math.round(wanted*255),`${theme} shaded display-byte roundtrip`);
   }
   assert.equal(mesh.colors[index*4+3],1);
  });
  if(theme==='aqua'){
   const firstPlateVertex=(12*n-12)*4;
   assert.deepEqual(Array.from(mesh.colors.slice(firstPlateVertex,firstPlateVertex+3),v=>Math.round(Math.pow(v+1e-7,1/2.2)*255)),[16,28,44],'opaque Aqua plate returns approved display bytes');
  }
 }
}
const renderer=createAeroPlayCanvasRenderer();assert.deepEqual(renderer.transitionCueTimeline.cues,[]);
const timeline=[{id:'box',kind:'boxing',startMs:1000,endMs:4000}];renderer.setTransitionCueTimeline(timeline);const retained=renderer.transitionCueTimeline;assert.throws(()=>renderer.setTransitionCueTimeline([{...timeline[0],endMs:0}]));assert.equal(renderer.transitionCueTimeline,retained);
let hidden=0,disposed=0;renderer.transitionSign={hide(){hidden++;},dispose(){disposed++;}};
renderer.setTransitionCueTimeline([]);assert.equal(hidden,1);
{
 // Setting a timeline on an attached renderer prepares and links its signs right away; context loss drops them.
 const facade=createAeroPlayCanvasRenderer(),events=[],saved=globalThis.document;globalThis.document=/** @type {any} */({});
 facade.app={graphicsDevice:{}};facade.transitionSign={hide(){},setHandColors(){},prepare(value){events.push(['prepare',value.theme]);return events.length===1;},warmPrograms(){events.push(['warm']);},dispose(){events.push(['dispose']);}};
 // xydoa: no cues (Radio) still prepares and links, for the XR countdown drawn on this sign.
 facade.setTransitionCueTimeline([],{theme:'winter'});assert.deepEqual(events,[['prepare','winter'],['warm']]);
 facade.setTransitionCueTimeline(timeline,{theme:'winter'});assert.deepEqual(events.at(-1),['prepare','winter'],'same theme links nothing new');
 facade.prepareTransitionSign();assert.deepEqual(events.at(-1),['prepare','winter'],'warm-up repeat links nothing new');
 facade.contextLost=true;facade.setTransitionCueTimeline(timeline);assert.equal(events.length,4);
 facade.disposeTransitionSign();assert.equal(facade.transitionSign,null);
 if(saved===undefined)delete globalThis.document;else globalThis.document=saved;facade.app=null;facade.destroy();
}renderer.clear();assert.equal(hidden,2);renderer.detach();assert.equal(disposed,1);assert.equal(renderer.transitionSign,null);renderer.destroy();
// Exercise the real facade presentation/depth handoff without a browser or GPU.
{
 const facade=createAeroPlayCanvasRenderer(),updates=[];
 facade.setTransitionCueTimeline(timeline);facade.app={};
 facade.transitionSign={update(...args){updates.push(args);},hide(){}};
 const model={objects:[{id:'track-0',kind:'track',position:{x:0,y:-2,z:-34},scale:{x:1,y:1,z:1}},{targetId:'far-note',kind:'icon',position:{z:-80},scale:{z:2}}]};
 facade.syncTransitionSign({nowMs:1288},{...model,presentation:'boxing_lanes'});
 facade.xr={presenting:true};facade.syncTransitionSign({nowMs:1288},{...model,presentation:'boxing_collider'});
 facade.xr.presenting=false;facade.syncTransitionSign({nowMs:1288},{...model,presentation:'flow'});
 assert.deepEqual(updates.map(args=>args[4]),[true,true,false],'use the current presentation for turn colours in flat and XR');
 assert.deepEqual(updates.map(args=>args.slice(1,3)),Array(3).fill([1288,-81]),'facade preserves actual target depth and song time');
 assert.deepEqual(updates.map(([, , ,placement])=>placement?[placement.farZ,placement.surfaceY]:null),[null,[-70,-2],null],'only XR forwards the actual track end and floor');
 facade.app=null;facade.setTransitionCueTimeline([]);facade.app={};updates.length=0;
 const frame={nowMs:0,signCountdown:{label:'3',progress:0},songVideo:{}};
 facade.syncTransitionSign(frame,model);
 assert.equal(updates.length,0,'ordinary flat view has no track sign');
 facade.hosted={flat:{lane:{}}};facade.syncTransitionSign(frame,model);
 assert.equal(updates.length,1,'hosted webcam start shows a sign without timeline cues');
 const placement=updates[0][3];
 assert.deepEqual([placement.farZ,placement.surfaceY,placement.countdown,placement.video],[-70,-2,frame.signCountdown,null]);
 facade.hosted=null;facade.xr.presenting=true;facade.syncTransitionSign(frame,model);
 assert.deepEqual(updates[1][3],{...placement,video:frame.songVideo},'XR keeps video and the same countdown placement');
 facade.app=null;facade.xr=null;facade.transitionSign=null;facade.destroy();
}
// Recorded Canvas: every read has ink in one small box, so production cropping and packing run.
function recordedCanvas(calls){
 const context=new Proxy({measureText:()=>({width:4.8}),getImageData(x,y,width,height){const data=new Uint8ClampedArray(width*height*4);if(width>200&&height>100){data[(100*width+100)*4+3]=255;data[(199*width+299)*4+3]=255;}return{data,width,height};}},{get:(target,key)=>key in target?target[key]:(...args)=>calls.push([key,...args])});
 return{width:0,height:0,getContext:()=>context};
}
// Exercise production update/hide/dispose while recording resource operations.
const oldDocument=globalThis.document;
const oldPath=globalThis.Path2D;globalThis.Path2D=class {constructor(path){this.path=path;}};
try{
 const calls=[];globalThis.document=/** @type {any} */({createElement:()=>recordedCanvas(calls)});
 const canvas=recordedCanvas(calls),ctx=canvas.getContext();
 const root={enabled:false,setLocalPosition(...p){this.position=p;},setLocalEulerAngles(...a){this.euler=a;},setLocalScale(...s){this.scale=s;},destroy(){calls.push(['destroy-root']);}};
 const component=Object.assign(Object.create(TransitionSignComponent.prototype),{root,context:ctx,canvas,texture:{setSource(){calls.push(['upload']);},destroy(){calls.push(['destroy-texture']);}},atlases:new Map(),uniforms:{matrix:new Float32Array(12),offset:new Float32Array(12),rect:new Float32Array(12)},alpha:1,inkTexture:(name)=>({name,setSource(){calls.push(['upload']);},destroy(){calls.push(['destroy-atlas',name]);}}),material:{params:{},setParameter(key,value){this.params[key]=value;},destroy(){calls.push(['destroy-material']);}},frameMaterial:{destroy(){calls.push(['destroy-frame-material']);}},mesh:{destroy(){calls.push(['destroy-mesh']);}},theme:'aqua',drawnKey:'',disposed:false});
 component.frame={};component.ink={};
 Object.assign(component.frameMaterial,{opacity:1,update(){}});
 const prepared=createTransitionCueTimeline(timeline);
 component.update(prepared,999,-56);assert.equal(root.enabled,false);
 component.update(prepared,1288,-56);assert.equal(root.enabled,true);assert.ok(root.position[2]<-56);assert.equal(root.euler[1],0);assert.ok(root.scale[0]>1);assert.equal(component.active.phase,.12);assert.equal(calls.filter(([key])=>key==='upload').length,1);
 const distanceScale=60.2/20.2;
 assert.deepEqual(root.position,[0,4.25*distanceScale,-60.2],'flat cue is centered at the back of the lane without the VR HUD lift');
 assert.ok(root.position[1]-4.2*distanceScale>0,'full flat frame stays above the lane floor');
 const pivot={x:2,y:1,z:3},xr={farZ:-70,surfaceY:-2,currentLane:{pivot,yawDegrees:30},destinationLane:{pivot,yawDegrees:120}};
 const k=70/20.2;
 component.update(prepared,1288,-56,xr);
 const modePosition=[...root.position],modeScale=[...root.scale];
 const distance=pivot.z-modePosition[2],radius=4.2*modeScale[0];
 assert.ok(Math.abs(modeScale[0]/distance-.75*k/73)<1e-8,'mode diameter is 75% of original');
 assert.equal(modePosition[0],pivot.x);
 assert.equal(modePosition[2],xr.farZ,'sign must be at the far edge, not projected near the athlete');
 const gap=modePosition[1]-radius-xr.surfaceY;
 assert.ok(gap>0&&gap<.02*radius,'lower rim sits immediately above the playfield');
 assert.ok(modePosition[1]+radius<pivot.y+.5*distance,'upper rim below the video band');
 component.update(prepared,1288,-56,null);
 assert.deepEqual(root.position,[0,4.25*distanceScale,-60.2],'XR exit restores flat placement even at a paused cue time');
 assert.deepEqual(root.scale,[distanceScale,distanceScale,distanceScale],'original distance-proportional angular size retained');
 assert.deepEqual(root.euler,[0,0,0],'no cue/camera/head/world rotation');
 component.update(prepared,1288,-56);assert.equal(calls.filter(([key])=>key==='upload').length,1,'paused clock reuses uploaded ink');
 component.update(prepared,1000,-56);assert.equal(root.euler[1],0,'only the shared native gameplay lane parent rotates');assert.equal(root.position[0],0);assert.equal(component.active.phase,0,'seek/restart recomputes from true clock');
 assert.ok(calls.some(([key,text])=>key==='strokeText'&&text==='BOXING'));assert.ok(calls.some(([key,text])=>key==='fillText'&&text==='BOXING'));assert.ok(!calls.some(([key])=>key==='fillRect'||key==='strokeRect'),'no label backing or border');
 for(const [kind,destinationYaw] of [['left',120],['right',-60]]){
  const arrow=createTransitionCueTimeline([{...timeline[0],kind}]);
  const placement={...xr,destinationLane:{pivot,yawDegrees:destinationYaw}};
  for(let i=0;i<2;i++){
   component.update(arrow,1288,-81,placement);
   assert.deepEqual(root.euler,[0,0,0],'turn stays aligned with the departing lane');
   assert.ok(Math.abs(root.scale[0]/(pivot.z-root.position[2])/(k/(pivot.z+70))-.75)<1e-8);
   assert.ok(root.position[1]-4.2*root.scale[0]>xr.surfaceY);
   assert.deepEqual(root.position.slice(1),modePosition.slice(1),'same height and depth for turn and mode');
   assert.deepEqual(root.scale,modeScale,'same size for turn and mode');
   assert.equal(root.position[0],pivot.x);
  }
  component.update(arrow,1288,-81,{...placement,farZ:-101,surfaceY:-3});
  assert.equal(root.position[2],-101);
  assert.ok(Math.abs(root.position[1]-4.25*root.scale[0]+3)<1e-8,'deeper track keeps the same relative clearance');
  assert.ok(Math.abs(root.scale[0]/(pivot.z-root.position[2])-3.75/(pivot.z+101))<1e-8);
  component.update(arrow,1288,-81,{...placement,destinationLane:null});
  assert.deepEqual(root.position,modePosition);assert.deepEqual(root.euler,[0,0,0]);
  component.update(createTransitionCueTimeline([{...timeline[0],kind:'stance',targetStance:kind==='right'?'right_front':'left_front'}]),1288,-81,placement);
  assert.deepEqual(root.position,modePosition,'stance shares mode center and depth');
  assert.deepEqual(root.scale,modeScale,'stance shares mode size');
  component.update(arrow,1288,-81,placement);
  component.update(arrow,1288,-56,null);
  assert.deepEqual(root.position,[0,4.25*distanceScale,-60.2]);assert.deepEqual(root.euler,[0,0,0]);
  component.update(arrow,1288,-81,placement);
  component.update(prepared,1288,-81,placement);
  assert.deepEqual(root.position,modePosition);assert.deepEqual(root.euler,[0,0,0]);
  component.update(createTransitionCueTimeline([{...timeline[0],kind:'flow'}]),1288,-81,placement);
  assert.deepEqual(root.position,modePosition);assert.deepEqual(root.scale,modeScale);
 }
 component.update(prepared,4000,-56);assert.equal(root.enabled,false);assert.equal(component.active,null);
 const empty=createTransitionCueTimeline([]);
  const media={videoWidth:1920,videoHeight:1080,currentTime:1};
  const videoPlacement={...xr,video:media};
  // The kit factory is recorded: each panel remembers its design size, uniforms and fade calls.
  const kitPanels=[];
  component.app={};
  bindVideoPanel(component.app,(parent,layer,texture,size)=>{
   const root={size,setLocalPosition(...p){this.position=p;},setLocalScale(...s){this.scale=s;}};
   const material={params:{},setParameter(key,value){this.params[key]=value;}};
   const panel={root,material,alphas:[],update(alpha){this.alphas.push(alpha);},destroy(){calls.push(['destroy-panel']);}};
   kitPanels.push(panel);return panel;
  });
  function recordedVideo(uploads=[]){
   const texture={getSource(){return this.source;},setSource(source){this.source=source;uploads.push(source);},destroy(){calls.push(['destroy-video']);}};
   return {panel:null,texture,frame:-1,aspect:0,layout:videoPanelLayout(0,0),media:null,presented:0,callback:null};
  }
  component.video=recordedVideo();
  const box16=videoPanelPlacement();
  assert.equal(box16.width,8.4,'a 16:9 panel keeps the old video width');
  assert.ok(Math.abs(box16.height/box16.width-VIDEO_PANEL.height/VIDEO_PANEL.width)<1e-12,'16:9 keeps the common panel design aspect');
  // 8542l: the panel takes each source's aspect, so the video fills the rounded opening and no panel background shows beside it.
  for(const [w,h] of [[1920,1080],[854,480],[640,480],[1440,1080],[1114,480],[2560,1080],[1160,480],[1080,1920]]){
   media.videoWidth=w;media.videoHeight=h;
   const created=kitPanels.length,changed=component.video.aspect!==w/h;
   component.update(empty,900,-56,videoPlacement);
   component.update(empty,900,-56,videoPlacement);
   assert.equal(kitPanels.length,created+(changed?1:0),`${w}x${h}: a panel is rebuilt only when the aspect changes, never per frame`);
   const {root:panelRoot,material:{params}}=component.video.panel,expected=videoPanelLayout(w,h),box=videoPanelPlacement(expected);
   assert.deepEqual(root.position,modePosition,'video panel uses the switch anchor even without cues');
   assert.deepEqual(panelRoot.size,{width:expected.width,height:expected.height},'the kit builds the panel at the fitted size');
   const scale=8.4/VIDEO_PANEL.width;
   assert.deepEqual(panelRoot.scale,[scale,scale,scale],'fixed uniform scale from design pixels to sign units');
   assert.ok(Math.abs(panelRoot.position[1]-scale*(expected.height/2+VIDEO_PANEL.frameOutset)+4.2)<1e-12,'frame outer bottom sits on the sign lower rim at the far track (never below the playfield)');
   assert.equal(panelRoot.position[0],0,'centred on the sign');
   assert.equal(panelRoot.position[2],-.02,'behind the sign');
   assert.ok(Math.abs(box.width/box.height-expected.width/expected.height)<1e-12);
   const [cx,cy,cw,ch]=params.uContent,[vx,vy,vw,vh]=params.uVideoRect;
   assert.deepEqual(params.uContent,[expected.content.x,expected.content.y,expected.content.width,expected.content.height]);
   assert.deepEqual([vx,vy,vw,vh],[cx,cy,cw,ch],`${w}x${h}: video fills the whole opening`);
   assert.ok(Math.abs(vw/vh-w/h)<1e-9,`${w}x${h}: video keeps the source aspect ratio (no stretch)`);
   assert.equal(component.ink.enabled,false);
  }
  const {root:panelRoot,material:{params},alphas}=component.video.panel;
  // 8d2nh: with video frame callbacks, upload once per presented frame, not once per XR frame; cancel on release.
  {
   const uploads=[],pending=new Map(),cancelled=[];let next=1;
   const vfc={videoWidth:1114,videoHeight:480,currentTime:5,getVideoPlaybackQuality(){return {totalVideoFrames:999};},
    requestVideoFrameCallback(cb){pending.set(next,cb);return next++;},cancelVideoFrameCallback(id){cancelled.push(id);pending.delete(id);}};
   const present=n=>{const [[id,cb]]=pending;pending.delete(id);cb(0,{presentedFrames:n});};
   const saved=component.video;
   component.video=recordedVideo(uploads);
   const tick=()=>component.update(empty,900,-56,{...xr,video:vfc});
   tick();assert.equal(uploads.length,1,'first frame uploads');assert.equal(pending.size,1,'one callback pending');
   tick();tick();assert.equal(uploads.length,1,'XR frames without a new video frame do not re-upload');
   present(1);tick();tick();assert.equal(uploads.length,2,'a presented frame uploads exactly once');
   present(2);tick();assert.equal(uploads.length,3);assert.equal(pending.size,1,'callback re-armed after each frame');
   const id=[...pending.keys()][0];component.releaseVideo();assert.deepEqual(cancelled,[id],'release cancels the pending callback');
   component.video=saved;
  }
  const beforeFade=alphas.length;
  component.update(prepared,1075,-56,videoPlacement);
  assert.equal(component.material.params.uAlpha,.5);assert.equal(component.frameMaterial.opacity,.5);assert.equal(alphas.at(-1),.5);
  component.update(prepared,1150,-56,videoPlacement);
  assert.equal(component.frameMaterial.opacity,1);assert.equal(panelRoot.enabled,false);
  component.update(empty,1225,-56,videoPlacement);
  assert.equal(panelRoot.enabled,true);assert.equal(alphas.at(-1),.5);
  component.update(empty,1300,-56,videoPlacement);
  assert.equal(alphas.at(-1),1);
  component.update(empty,1300,-56,videoPlacement);
  assert.deepEqual(alphas.slice(beforeFade),[.5,.5,1,1],'kit updates every visible tick, even with paused song time');
  assert.deepEqual([params.uTime,params.uAlpha],[undefined,undefined],'kit owns animation time and fade uniforms');
 component.hide();assert.equal(component.video,null);
 assert.equal(calls.filter(([key])=>key==='destroy-panel').length,kitPanels.length,'each kit panel released once (aspect changes replace it)');
 assert.equal(calls.filter(([key])=>key==='destroy-video').length,2,'each video texture released once');
 for(const label of ['3','2','1']){
  component.update(empty,0,-56,{farZ:-72,surfaceY:-2,countdown:{label,progress:(3-Number(label))/3}});
  assert.equal(root.enabled,true);assert.equal(root.position[2],-72);
  assert.equal(calls.findLast(([key])=>key==='fillText')[1],label);
 }
 component.update(empty,0,-56);assert.equal(root.enabled,false);
 // Dec 31: New Year's countdown fills a diamond (its frame's shape) from the top, clockwise; other themes keep the circle.
 {
  const path=(theme,progress)=>{const rec=[];countdownPath(new Proxy({},{get:(_,key)=>(...args)=>rec.push([key,...args.map(v=>Math.round(v))])}),theme,progress);return rec;};
  assert.deepEqual(path('aqua',.5).map(([key])=>key),['arc']);assert.deepEqual(path('winter',.5).map(([key])=>key),['arc']);
  assert.deepEqual(path('newyear',0),[['moveTo',0,-420]]);
  assert.deepEqual(path('newyear',1/3),[['moveTo',0,-420],['lineTo',420,0],['lineTo',280,140]]);
  assert.deepEqual(path('newyear',2/3),[['moveTo',0,-420],['lineTo',420,0],['lineTo',0,420],['lineTo',-280,140]]);
  assert.deepEqual(path('newyear',1).map(([key])=>key),['moveTo','lineTo','lineTo','lineTo','lineTo','closePath']);
  assert.ok(path('newyear',.99).every(([key])=>key!=='arc'));
 }
 component.dispose();component.dispose();assert.equal(calls.filter(([key])=>key==='destroy-texture').length,1);
 assert.equal(calls.filter(([key])=>key==='destroy-atlas').length,5,'all five prepared atlases released once');assert.equal(component.atlases.size,0);assert.equal(calls.filter(([key])=>key==='destroy-root').length,1);assert.equal(calls.filter(([key])=>key==='destroy-mesh').length,1);
 // 8 MB saved per frame: after prepare(), a full cue of every kind poses parts and uploads nothing.
 {
  const durations={flow:2400,boxing:2400,left:600,right:600,stance:1000};
  const cues=Object.keys(durations).map((kind,index)=>({id:kind,kind,startMs:index*5000,endMs:index*5000+durations[kind],...(kind==='stance'?{targetStance:'right_front'}:{})}));
  const fresh=()=>Object.assign(Object.create(TransitionSignComponent.prototype),{
   root:{enabled:false,setLocalPosition(){},setLocalEulerAngles(){},setLocalScale(){}},context:ctx,canvas,frame:{removeComponent(){},addComponent(){}},ink:{},
   texture:{setSource(){calls.push(['upload']);},destroy(){}},atlases:new Map(),uniforms:{matrix:new Float32Array(12),offset:new Float32Array(12),rect:new Float32Array(12)},alpha:1,
   inkTexture:(name)=>({name,setSource(){calls.push(['upload']);},destroy(){calls.push(['destroy-atlas',name]);}}),
   material:{setParameter(){},destroy(){}},frameMaterial:{update(){},destroy(){}},theme:'',drawnKey:'',disposed:false,app:{graphicsDevice:null}});
  const count=(name)=>calls.filter(([key])=>key===name).length;
  const sign=fresh();
  // Frame geometry needs a device; theme switching is recorded without building a GPU mesh.
  sign.themeFrame=function(theme){if(this.theme===theme)return;for(const [key,atlas] of this.atlases)if(atlas.theme!==theme){atlas.texture.destroy();this.atlases.delete(key);}this.theme=theme;this.drawnKey='';};
  let released=count('destroy-atlas');
  for(const theme of Object.keys(transitionPalettes)){
   const timeline=createTransitionCueTimeline(cues,{theme}),before=count('upload');
   assert.equal(sign.prepare(timeline),true);assert.equal(count('upload')-before,5,`${theme}: one upload per kind`);
   assert.deepEqual([...sign.atlases.keys()],cues.map(cue=>`${theme}/${cue.kind}`),'only the current theme stays in memory');
   assert.equal(count('destroy-atlas'),released,'previous theme released');released+=5;
   assert.equal(sign.prepare(timeline),false,'already prepared');
   assert.equal(sign.prepare(createTransitionCueTimeline(cues,{theme,durations:{boxing:1800}})),false,'the phase-0 art serves every duration');
   for(const cue of cues)for(let nowMs=cue.startMs;nowMs<cue.endMs;nowMs+=1000/90){sign.update(timeline,nowMs,-56);assert.equal(sign.active.cue.kind,cue.kind);}
   assert.equal(count('upload')-before,5,`${theme}: full cues upload nothing`);
  }
  // Every phase's parts exist in the phase-0 atlas with the same draw styles (names a moved/reordered part).
  for(const theme of Object.keys(transitionPalettes))for(const kind of Object.keys(durations)){
   const first=transitionSignParts(ctx,kind,0,theme,2400),keys=first.map(part=>part.key);
   assert.equal(new Set(keys).size,keys.length);assert.equal(keys.length,3,`${kind}: moving parts and caption`);
   for(let phase=0;phase<=1;phase+=1/256){
    const parts=transitionSignParts(ctx,kind,phase,theme,2400);
    assert.deepEqual([...parts.map(part=>part.key)].sort(),[...keys].sort(),`${theme}/${kind}/${phase}`);
    for(const part of parts){
     // No moving part grows past its phase-0 raster, so posing only ever samples down (or 1:1).
     const reference=first.find(other=>other.key===part.key).matrix,size=m=>Math.hypot(m[0],m[1]);
     assert.ok(size(part.matrix)<=size(reference)+1e-9,`${theme}/${kind}/${phase}: scale`);
    }
   }
  }
  // On a seek to the same phase in Mixed, only Boxing turns change hand.
  const hands={left:'#112233',right:'#445566'},mixed=createTransitionCueTimeline(cues);
  sign.setHandColors(hands);sign.prepare(mixed);
  const warmed=count('upload');
  sign.material.setParameter=(name,value)=>{if(name==='uAtlas')sign.bound=value;};
  for(const cue of cues)for(const boxing of [false,true,false]){
   sign.update(mixed,cue.startMs+150,-56,null,boxing);
   const atlas=[...sign.atlases.values()].find(item=>item.texture===sign.bound);
   if(cue.kind==='left'||cue.kind==='right'){
    const expected=boxing?(cue.kind==='left'?'right':'left'):cue.kind;
    const ink=[...atlas.parts.keys()].join('');
    assert.ok(ink.includes(hands[expected])&&!ink.includes(hands[expected==='left'?'right':'left']),`${cue.kind} boxing=${boxing}: ${ink}`);
   }else assert.deepEqual(atlas.hands,hands);
  }
  assert.equal(count('upload'),warmed,'mode changes reuse prepared turn colours');
  sign.setHandColors(null);sign.prepare(mixed);
  const before=count('destroy-atlas');sign.mesh={destroy(){}};sign.texture={destroy(){}};sign.root={destroy(){}};sign.dispose();
  assert.equal(count('destroy-atlas')-before,5);
  const late=fresh();late.disposed=true;assert.equal(late.prepare(createTransitionCueTimeline(cues)),false);
 }
}finally{if(oldPath===undefined)delete globalThis.Path2D;else globalThis.Path2D=oldPath;if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;}
console.log('PASS exact shared leaf compatibility identities/no web-ui root imports; all-theme shared geometry/native adapter positions/triangle-order/linear-RGBA parity; final-tint linear frame vertex encoding/display-byte roundtrip (3792 vertices, all V6 shades); native artwork/palette/labels parity; facade atomic configuration/hide/detach; recorded production update absolute-time pause/seek/lane/depth/outline/resource disposal; one atlas upload per kind+theme and none during full cues, theme change and disposal release. Source-only, no browser/GPU acceptance.');

{
 // xkj71/aq3a7: the signs' sabers, gloves, stance feet and turn arrows follow the gameplay theme's note colours.
 const facade=createAeroPlayCanvasRenderer(),hands=[],saved=globalThis.document;globalThis.document=/** @type {any} */({});
 try{
  facade.app={graphicsDevice:{}};facade.transitionSign={hide(){},setHandColors(value){hands.push(value);},prepare(){return false;},warmPrograms(){},dispose(){}};
  facade.setTransitionCueTimeline([{id:'f',kind:'flow',startMs:0,endMs:10}]);assert.equal(hands.at(-1),null);
  facade.setGameplayTheme({noteColors:{left:'#2F8CFF',right:'#F2C14E'},playfieldColor:'#FFFFFF'});
  assert.deepEqual(hands.at(-1),{left:'#2F8CFF',right:'#F2C14E'},'a theme change recolours prepared signs');
  facade.setGameplayTheme(null);assert.equal(hands.at(-1),null);
 }finally{globalThis.document=saved;}
 const destroyed=[],atlas=key=>[key,{theme:'aqua',texture:{destroy(){destroyed.push(key);}}}];
 const sign=Object.assign(Object.create(TransitionSignComponent.prototype),{hands:null,drawnKey:'x',atlases:new Map(['aqua/flow','aqua/boxing','aqua/left','aqua/stance'].map(atlas))});
 sign.setHandColors({left:'#112233',right:'#445566'});
 assert.deepEqual(destroyed,['aqua/flow','aqua/boxing','aqua/left','aqua/stance']);assert.equal(sign.atlases.size,0);
 sign.setHandColors({left:'#112233',right:'#445566'});assert.equal(destroyed.length,4,'same colours repaint nothing');
 sign.setHandColors({left:'#112233',right:'#112233'});assert.equal(sign.hands,null,'equal hands keep the sign palette');
}
