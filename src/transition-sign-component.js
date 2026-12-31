// @ts-check
import * as pc from 'playcanvas';
import { paintTransitionSign, transitionSignFrameGeometry } from '@aerobeat/web-ui/transition-signs';
import { VIDEO_PANEL, createVideoPanel, videoPanelLayout } from '@aerobeat/web-ui/video-panel';
import { sampleTransitionCue } from './transition-cue-model.js';

/** Sign-local panel box. One fixed design-pixel scale (the old 16:9 panel is 8.4 wide); the panel takes the video's
 * aspect (8542l), so a wide video is shorter. The kit frame's outer bottom edge, not the panel's, sits on the sign's
 * bottom on the far track, so no frame is drawn below the playfield surface.
 * @param {{width:number,height:number}} [size] Panel size in design pixels (videoPanelLayout). */
export function videoPanelPlacement(size=VIDEO_PANEL){
 const scale=8.4/VIDEO_PANEL.width,width=size.width*scale,height=size.height*scale;
 return {width,height,scale,y:height/2+VIDEO_PANEL.frameOutset*scale-4.2,z:-.02};
}

/** Thin engine adapter; shared geometry already contains final-tint LINEAR colours. @param {pc.GraphicsDevice} device @param {'aqua'|'winter'|'newyear'} theme */
function frameMesh(device,theme){
 const {positions,colors}=transitionSignFrameGeometry(theme);
 const mesh=new pc.Mesh(device);mesh.setPositions(positions);mesh.setColors(colors);mesh.update(pc.PRIMITIVE_TRIANGLES);return mesh;
}

// Sign ink: one quad. Each moving part of the art and its caption is painted once per kind+theme into a small atlas;
// every frame only poses them. Layers composite in the shader in the art's draw order, so overlaps and the fade
// alpha behave as one flat picture. INK_SIZE is that picture's size; the quad spans 8x8 sign units (128 px each).
const INK_SIZE=1024,INK_LAYERS=3,INK_PAD=2,MEASURE=4;
const INK_VS='attribute vec3 a_position;uniform mat4 matrix_model;uniform mat4 matrix_viewProjection;varying vec2 vInk;void main(){vInk=(a_position.xz+0.5)*1024.0;gl_Position=matrix_viewProjection*(matrix_model*vec4(a_position,1.0));}';
const INK_FS=`uniform sampler2D uAtlas;uniform vec2 uSize;uniform float uAlpha;uniform vec4 uMatrix[3];uniform vec4 uOffset[3];uniform vec4 uRect[3];varying vec2 vInk;
void main(){
 vec3 color=vec3(0.0);float cover=0.0;
 for(int i=0;i<3;i++){
  vec2 p=uMatrix[i].xy*vInk.x+uMatrix[i].zw*vInk.y+uOffset[i].xy;
  vec4 s=texture2D(uAtlas,p/uSize);
  s.a*=step(uRect[i].x,p.x)*step(uRect[i].y,p.y)*step(p.x,uRect[i].z)*step(p.y,uRect[i].w);
  float under=cover*(1.0-s.a);cover=s.a+under;
  color=cover>0.0?(s.rgb*s.a+color*under)/cover:color;
 }
 gl_FragColor=vec4(color,cover*uAlpha);
}`;
const INK_STATE=/** @type {const} */(['lineJoin','lineCap','strokeStyle','fillStyle','lineWidth','font','textAlign','textBaseline']);
/** The gameplay theme's note and equipment colours. @typedef {Readonly<{left:string,right:string}>} HandColors */
/** @typedef {[number,number,number,number,number,number]} Affine Canvas order a,b,c,d,e,f. */
/** @param {Affine} m @param {Affine} n @returns {Affine} */
const multiply=(m,n)=>[m[0]*n[0]+m[2]*n[1],m[1]*n[0]+m[3]*n[1],m[0]*n[2]+m[2]*n[3],m[1]*n[2]+m[3]*n[3],m[0]*n[4]+m[2]*n[5]+m[4],m[1]*n[4]+m[3]*n[5]+m[5]];
/** @param {Affine} m @returns {Affine} */
const invert=(m)=>{const d=m[0]*m[3]-m[1]*m[2];return[m[3]/d,-m[1]/d,-m[2]/d,m[0]/d,(m[2]*m[5]-m[3]*m[4])/d,(m[1]*m[4]-m[0]*m[5])/d];};

/** Run the shared art without rasterizing: its draw calls, grouped by transform, are the sign's rigid parts in draw
 * order. `key` names a part across phases, so a part keeps its picture when its pose or draw order changes.
 * @param {CanvasRenderingContext2D} measure @param {string} kind @param {number} phase @param {'aqua'|'winter'|'newyear'} theme @param {number} boxingMs
 * @param {HandColors|null} [hands] */
export function transitionSignParts(measure,kind,phase,theme,boxingMs,hands=null){
 /** @type {Affine} */let matrix=[128,0,0,-128,INK_SIZE/2,INK_SIZE/2];
 /** @type {{matrix:Affine,state:Record<string,unknown>}[]} */const stack=[];
 /** @type {{matrix:Affine,key:string,ops:{name:'fill'|'stroke'|'fillText'|'strokeText',args:unknown[],state:Record<string,unknown>}[]}[]} */const parts=[];
 const state=()=>Object.fromEntries(INK_STATE.map(name=>[name,recorder[name]]));
 /** @param {'fill'|'stroke'|'fillText'|'strokeText'} name @param {unknown[]} args */
 const draw=(name,args)=>{
  let part=parts.at(-1);
  if(!part||part.matrix.some((value,index)=>value!==matrix[index])){part={matrix:[.../** @type {Affine} */(matrix)],key:'',ops:[]};parts.push(part);}
  const style=recorder[name.startsWith('stroke')?'strokeStyle':'fillStyle'];
  part.ops.push({name,args,state:state()});part.key+=`${name}:${style}:${typeof args[0]==='string'?args[0]:''}|`;
 };
 const recorder={lineJoin:'miter',lineCap:'butt',strokeStyle:'#000000',fillStyle:'#000000',lineWidth:1,font:'10px sans-serif',textAlign:'start',textBaseline:'alphabetic',
  save(){stack.push({matrix,state:state()});},
  restore(){const saved=stack.pop();if(!saved)return;matrix=saved.matrix;Object.assign(recorder,saved.state);},
  transform(/** @type {Affine} */...m){matrix=multiply(matrix,m);},
  translate(/** @type {number} */x,/** @type {number} */y){matrix=multiply(matrix,[1,0,0,1,x,y]);},
  scale(/** @type {number} */x,/** @type {number} */y){matrix=multiply(matrix,[x,0,0,y,0,0]);},
  rotate(/** @type {number} */a){matrix=multiply(matrix,[Math.cos(a),Math.sin(a),-Math.sin(a),Math.cos(a),0,0]);},
  measureText(/** @type {string} */text){measure.font=recorder.font;return measure.measureText(text);},
  fill(/** @type {unknown[]} */...args){draw('fill',args);},stroke(/** @type {unknown[]} */...args){draw('stroke',args);},
  fillText(/** @type {unknown[]} */...args){draw('fillText',args);},strokeText(/** @type {unknown[]} */...args){draw('strokeText',args);}};
 paintTransitionSign(/** @type {CanvasRenderingContext2D} */(/** @type {unknown} */(recorder)),kind,phase,theme,boxingMs,true,0,'',hands);
 return parts;
}

/** @param {CanvasRenderingContext2D} context @param {ReturnType<typeof transitionSignParts>[number]} part @param {number} x @param {number} y @param {number} [scale] */
function drawPart(context,part,x,y,scale=1){
 const [a,b,c,d,e,f]=part.matrix;context.setTransform(a*scale,b*scale,c*scale,d*scale,(e+x)*scale,(f+y)*scale);
 for(const {name,args,state} of part.ops){Object.assign(context,state);Reflect.apply(context[name],context,args);}
}

/** Measure every part at phase 0 (its largest size), pack their boxes and paint them into one atlas canvas.
 * @param {string} kind @param {'aqua'|'winter'|'newyear'} theme @param {number} boxingMs @param {HandColors|null} hands */
function paintAtlas(kind,theme,boxingMs,hands){
 // A full-size read-back per part stutters: find each part roughly at quarter size, then read only that box at full size.
 // A read-back canvas only measures; the atlas itself is painted on a default canvas, rasterized as before.
 const scratch=document.createElement('canvas');scratch.width=scratch.height=INK_SIZE;
 const context=scratch.getContext('2d',{willReadFrequently:true});if(!context)throw new Error('Transition sign Canvas2D unavailable');
 /** @param {number} x0 @param {number} y0 @param {number} w @param {number} h */
 const inkBox=(x0,y0,w,h)=>{
  const {data}=context.getImageData(x0,y0,w,h);let left=w,top=h,right=0,bottom=0;
  for(let y=0,index=3;y<h;y++)for(let x=0;x<w;x++,index+=4)if(data[index]){if(x<left)left=x;if(x>=right)right=x+1;if(y<top)top=y;bottom=y+1;}
  return{left:x0+left,top:y0+top,right:x0+right,bottom:y0+bottom};
 };
 const clear=()=>{context.setTransform(1,0,0,1,0,0);context.clearRect(0,0,INK_SIZE,INK_SIZE);};
 const crops=transitionSignParts(context,kind,0,theme,boxingMs,hands).map(part=>{
  clear();drawPart(context,part,0,0,1/MEASURE);
  const rough=inkBox(0,0,INK_SIZE/MEASURE,INK_SIZE/MEASURE);
  if(rough.right<=rough.left)throw new Error(`Transition sign part is empty: ${kind}`);
  clear();drawPart(context,part,0,0);
  const x0=Math.max(0,(rough.left-1)*MEASURE),y0=Math.max(0,(rough.top-1)*MEASURE);
  let {left,top,right,bottom}=inkBox(x0,y0,Math.min(INK_SIZE,(rough.right+1)*MEASURE)-x0,Math.min(INK_SIZE,(rough.bottom+1)*MEASURE)-y0);
  if(right<=left)throw new Error(`Transition sign part is empty: ${kind}`);
  left=Math.max(0,left-INK_PAD);top=Math.max(0,top-INK_PAD);right=Math.min(INK_SIZE,right+INK_PAD);bottom=Math.min(INK_SIZE,bottom+INK_PAD);
  return{part,key:part.key,matrix:part.matrix,left,top,width:right-left,height:bottom-top,x:0,y:0};
 });
 if(crops.length>INK_LAYERS||new Set(crops.map(crop=>crop.key)).size!==crops.length)throw new Error(`Transition sign parts changed: ${kind}`);
 // Shelves no wider than one ink picture.
 let width=0,height=0,x=0,y=0,shelf=0;
 for(const crop of crops){
  if(x+crop.width>INK_SIZE){x=0;y+=shelf;shelf=0;}
  crop.x=x;crop.y=y;x+=crop.width;shelf=Math.max(shelf,crop.height);width=Math.max(width,x);height=y+shelf;
 }
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const atlas=canvas.getContext('2d');if(!atlas)throw new Error('Transition sign Canvas2D unavailable');
 for(const crop of crops){
  atlas.save();atlas.setTransform(1,0,0,1,0,0);atlas.beginPath();atlas.rect(crop.x,crop.y,crop.width,crop.height);atlas.clip();
  drawPart(atlas,crop.part,crop.x-crop.left,crop.y-crop.top);atlas.restore();
 }
 return{canvas,parts:new Map(crops.map(crop=>[crop.key,crop]))};
}

/** @typedef {{yawDegrees:number,pivot:{x:number,y:number,z:number}}} SignLane */

/** The sign and video share a lane-local bottom edge, not a head-relative HUD position.
 * @param {{farZ:number,surfaceY:number,currentLane?:SignLane|null}} placement */
export function xrSignBounds(placement){
 const scale=Math.abs(placement.farZ)/20.2*.75;
 return {x:placement.currentLane?.pivot.x??0,bottom:placement.surfaceY+.05*scale,z:placement.farZ,scale};
}

/** The countdown's progress line, from the top clockwise. New Year's sign is a diamond, so its line traces a diamond
 * inside the frame (Derrick, Dec 31); other themes keep the circle.
 * @param {CanvasRenderingContext2D} ctx centred on the sign @param {string} theme @param {number} progress 0..1 */
export function countdownPath(ctx,theme,progress){
 if(theme!=='newyear'){ctx.arc(0,0,356,-Math.PI/2,2*Math.PI*progress-Math.PI/2);return;}
 const r=420,corners=[[0,-r],[r,0],[0,r],[-r,0],[0,-r]],along=Math.max(0,Math.min(1,progress))*4;
 ctx.moveTo(0,-r);
 for(let i=0;i<4&&along>i;i++){
  const f=Math.min(1,along-i),[x0,y0]=corners[i],[x1,y1]=corners[i+1];
  ctx.lineTo(x0+(x1-x0)*f,y0+(y1-y0)*f);
 }
 if(along>=4)ctx.closePath();
}

/** One world-space sign. No timers, SDK dispatch, camera movement, or hidden rAF. */
export class TransitionSignComponent{
 /** @param {pc.AppBase} app @param {pc.Entity} parent @param {number} [layer] Existing gameplay target layer keeps translucent walls composited in depth order. */
 constructor(app,parent,layer=pc.LAYERID_WORLD){
  this.app=app;this.layer=layer;this.root=new pc.Entity('aero-authored-transition-sign',app);parent.addChild(this.root);this.root.enabled=false;
  // The countdown alone is repainted while showing (label and progress ring), in its own canvas.
  this.canvas=document.createElement('canvas');this.canvas.width=this.canvas.height=INK_SIZE;
  const context=this.canvas.getContext('2d');if(!context)throw new Error('Transition sign Canvas2D unavailable');this.context=context;
  this.texture=this.inkTexture('aero-transition-sign-v6',INK_SIZE,INK_SIZE);
  /** @type {Map<string,{theme:string,texture:pc.Texture,size:number[],hands:HandColors|null,parts:ReturnType<typeof paintAtlas>['parts']}>} */this.atlases=new Map();
  this.uniforms={matrix:new Float32Array(INK_LAYERS*4),offset:new Float32Array(INK_LAYERS*4),rect:new Float32Array(INK_LAYERS*4)};
  this.material=new pc.ShaderMaterial({uniqueName:'aero-transition-sign-ink',attributes:{a_position:pc.SEMANTIC_POSITION},vertexGLSL:INK_VS,fragmentGLSL:INK_FS});
  this.material.name='aero-transition-sign-ink';this.material.blendType=pc.BLEND_NORMAL;this.material.depthTest=true;this.material.depthWrite=false;this.material.cull=pc.CULLFACE_NONE;
  this.material.setParameter('uAlpha',1);this.material.update();this.alpha=1;
  this.ink=new pc.Entity('aero-transition-sign-native-art',app);this.ink.addComponent('render',{type:'plane',material:this.material,layers:[this.layer],castShadows:false,receiveShadows:false});this.ink.setLocalEulerAngles(90,0,0);this.ink.setLocalScale(8,1,8);this.root.addChild(this.ink);
  this.frameMaterial=new pc.StandardMaterial();this.frameMaterial.name='aero-transition-sign-themed-frame';this.frameMaterial.useLighting=false;this.frameMaterial.diffuse.set(0,0,0);this.frameMaterial.emissive.set(1,1,1);this.frameMaterial.emissiveVertexColor=true;this.frameMaterial.cull=pc.CULLFACE_NONE;this.frameMaterial.update();
  this.frame=new pc.Entity('aero-transition-sign-frame',app);this.root.addChild(this.frame);
  this.lastSignMs=-Infinity;
  /** @type {{texture:pc.Texture,panel:ReturnType<typeof createVideoPanel>|null,frame:number,aspect:number,layout:ReturnType<typeof videoPanelLayout>,media:HTMLVideoElement|null,presented:number,callback:number|null}|null} */this.video=null;
  /** @type {pc.Mesh|null} */this.mesh=null;/** @type {HandColors|null} */this.hands=null;this.theme='';this.drawnKey='';this.active=null;this.disposed=false;
 }
 /** Colour the sabers, gloves, stance feet and turn arrows like the notes; null keeps the sign palette. Parts are told apart by colour, so
  * equal hands also keep it. @param {HandColors|null} hands */
 setHandColors(hands){
  const next=hands&&hands.left!==hands.right?hands:null;
  if(this.hands?.left===next?.left&&this.hands?.right===next?.right)return;
  this.hands=next;this.drawnKey='';
  // Every sign kind paints with the hand colours (sabers, gloves, feet, turn arrows).
  for(const atlas of this.atlases.values())atlas.texture.destroy();this.atlases.clear();
 }
 /** @param {ReturnType<import('./transition-cue-model.js').createTransitionCueTimeline>} timeline @param {number} nowMs @param {number} farthestNoteZ
  * @param {{farZ:number,surfaceY:number,currentLane?:SignLane|null,destinationLane?:SignLane|null,countdown?:{label:string,progress:number}|null,video?:HTMLVideoElement|null}|null} [xrPlacement] */
 update(timeline,nowMs,farthestNoteZ,xrPlacement=null,boxing=false){
  if(this.disposed)return;
  const countdown=xrPlacement?.countdown;
  const sample=countdown?{cue:{kind:'countdown'},phase:countdown.progress,elapsedMs:150}:sampleTransitionCue(timeline,nowMs);
  this.active=sample;
  const media=xrPlacement?.video;
  if(!sample&&!media){this.hide();return;}
  const signAlpha=sample&&media?Math.min(1,sample.elapsedMs/150):1;
  if(sample)this.lastSignMs=nowMs;
  if(media)this.updateVideo(media,sample?1-signAlpha:Math.min(1,Math.max(0,nowMs-this.lastSignMs)/150));
  else this.releaseVideo();
  this.frame.enabled=this.ink.enabled=!!sample;
  if(sample&&this.alpha!==signAlpha){this.fade(signAlpha);this.material.setParameter('uAlpha',signAlpha);this.alpha=signAlpha;}
  if(!Number.isFinite(farthestNoteZ))throw new TypeError('Transition spawn depth invalid');
  // Size the V6 frame at its canonical depth before rotating; radius is 4.2.
  const bounds=xrPlacement?xrSignBounds(xrPlacement):null;
  const depth=bounds?.z??Math.min(-20.2,farthestNoteZ-4.2);
  const scale=bounds?.scale??Math.abs(depth)/20.2;
  const localX=bounds?.x??0;
  const localY=bounds?bounds.bottom+4.2*scale:4.25*scale;
  this.root.setLocalPosition(localX,localY,depth);this.root.setLocalEulerAngles(0,0,0);this.root.setLocalScale(scale,scale,scale);this.root.enabled=true;
  if(!sample)return;
  this.themeFrame(timeline.theme);
  // A Boxing turn is punched across the body. Flow keeps the direction's colour.
  const punch=boxing&&!!this.hands&&(sample.cue.kind==='left'||sample.cue.kind==='right');
  const key=countdown?`countdown/${countdown.label}/${countdown.progress}`:`${timeline.theme}/${sample.cue.kind}/${sample.phase}/${timeline.durations.boxing}${punch?'/punch':''}`;if(key===this.drawnKey)return;
  if(countdown){
   const ctx=this.context;ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,INK_SIZE,INK_SIZE);
   ctx.save();ctx.translate(512,512);
   ctx.beginPath();countdownPath(ctx,this.theme,countdown.progress);
   ctx.lineWidth=32;ctx.lineJoin='miter';ctx.strokeStyle='#65eaff';ctx.stroke();
   ctx.font='bold 600px Arial, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.strokeStyle='#05080c';ctx.strokeText(countdown.label,0,20);ctx.fillStyle='#fff';ctx.fillText(countdown.label,0,20);ctx.restore();
   this.texture.setSource(this.canvas);
   this.poseInk(this.texture,[INK_SIZE,INK_SIZE],[{matrix:[1,0,0,1,0,0],rect:[0,0,INK_SIZE,INK_SIZE]}]);
  }else{
   const atlas=this.atlas(timeline,sample.cue.kind,punch);
   this.poseInk(atlas.texture,atlas.size,transitionSignParts(this.context,sample.cue.kind,sample.phase,timeline.theme,timeline.durations.boxing,atlas.hands).map(part=>{
    const crop=atlas.parts.get(part.key);if(!crop)throw new Error(`Transition sign part unknown: ${part.key}`);
    // Ink pixel -> the pixel painted at phase 0 -> its place in the atlas.
    const matrix=multiply(crop.matrix,invert(part.matrix));matrix[4]+=crop.x-crop.left;matrix[5]+=crop.y-crop.top;
    return{matrix,rect:[crop.x,crop.y,crop.x+crop.width,crop.y+crop.height]};
   }));
  }
  this.drawnKey=key;
 }
 /** Build everything the timeline's signs need, so showing them uploads nothing. With no cues, the frame alone
  * (for the XR countdown). Another theme's art is released.
  * @param {ReturnType<import('./transition-cue-model.js').createTransitionCueTimeline>} timeline @returns {boolean} true when something new was built */
 prepare(timeline){
  if(this.disposed)return false;
  const before=`${this.theme}/${[...this.atlases.keys()].join()}`;
  this.themeFrame(timeline.theme);
  for(const {kind} of timeline.cues){
   this.atlas(timeline,kind);
   if(kind==='left'||kind==='right')this.atlas(timeline,kind,true);
  }
  return before!==`${this.theme}/${[...this.atlases.keys()].join()}`;
 }
 /** Link the ink and both frame programs (opaque and fading) with one offscreen draw, not on a cue's first frame.
  * @param {(composition:pc.LayerComposition)=>void} [render] Replaces the draw, e.g. to only start the links. */
 warmPrograms(render=(composition)=>this.app.renderComposition(composition)){
  const app=this.app,device=app.graphicsDevice;
  const texture=new pc.Texture(device,{name:'aero-transition-sign-warmup',width:4,height:4,format:pc.PIXELFORMAT_RGBA8,mipmaps:false,minFilter:pc.FILTER_NEAREST,magFilter:pc.FILTER_NEAREST});
  const target=new pc.RenderTarget({colorBuffer:texture,depth:true,samples:1,name:'aero-transition-sign-warmup'});
  const layer=new pc.Layer({name:'Aero Sign Warmup',clearColorBuffer:true,clearDepthBuffer:true,clearStencilBuffer:false});
  const camera=new pc.Entity('aero-transition-sign-warmup-camera',app);
  camera.addComponent('camera',{layers:[layer.id],renderTarget:target,priority:-100,clearColorBuffer:true,clearDepthBuffer:true,nearClip:.1,farClip:10});
  camera.setPosition(0,0,3);app.root.addChild(camera);layer.addCamera(camera.camera);
  const composition=new pc.LayerComposition('Aero Sign Warmup Only');composition.pushOpaque(layer);composition.pushTransparent(layer);
  const meshes=[.../** @type {pc.RenderComponent} */(this.ink.render).meshInstances,.../** @type {pc.RenderComponent} */(this.frame.render).meshInstances];
  const culled=meshes.map(mesh=>mesh.cull),renderTarget=device.getRenderTarget();
  // The ink needs a bound sampler to draw; the next update poses the real sign.
  // No cues (Radio): the countdown canvas texture serves.
  const first=this.atlases.values().next().value;if(first)this.poseInk(first.texture,first.size,[]);else this.poseInk(this.texture,[INK_SIZE,INK_SIZE],[]);
  this.drawnKey='';
  try{
   for(const mesh of meshes)mesh.cull=false;
   layer.addMeshInstances(meshes);
   for(const alpha of[.5,this.alpha]){this.fade(alpha);app.root.syncHierarchy();render(composition);}
  }finally{
   meshes.forEach((mesh,index)=>{mesh.cull=culled[index];});
   layer.removeMeshInstances(meshes);layer.removeCamera(camera.camera);camera.destroy();target.destroy();texture.destroy();device.setRenderTarget(renderTarget);
  }
 }
 /** @param {number} alpha */
 fade(alpha){
  this.frameMaterial.blendType=alpha<1?pc.BLEND_NORMAL:pc.BLEND_NONE;
  this.frameMaterial.depthWrite=alpha===1;
  this.frameMaterial.opacity=alpha;this.frameMaterial.update();
 }
 /** @param {'aqua'|'winter'|'newyear'} theme */
 themeFrame(theme){
  if(this.theme===theme)return;
  for(const [key,atlas] of this.atlases)if(atlas.theme!==theme){atlas.texture.destroy();this.atlases.delete(key);}
  this.frame.removeComponent('render');this.mesh?.destroy();this.mesh=frameMesh(this.app.graphicsDevice,theme);this.frame.addComponent('render',{meshInstances:[new pc.MeshInstance(this.mesh,this.frameMaterial)],layers:[this.layer],castShadows:false,receiveShadows:false});
  this.theme=theme;this.drawnKey='';
 }
 /** One upload per kind, theme and hand mapping. @param {ReturnType<import('./transition-cue-model.js').createTransitionCueTimeline>} timeline @param {string} kind */
 atlas(timeline,kind,punch=false){
  const key=`${timeline.theme}/${kind}${punch&&this.hands?'/punch':''}`;let atlas=this.atlases.get(key);
  if(atlas)return atlas;
  const hands=punch&&this.hands?{left:this.hands.right,right:this.hands.left}:this.hands;
  const {canvas,parts}=paintAtlas(kind,timeline.theme,timeline.durations.boxing,hands),texture=this.inkTexture(`aero-transition-sign-${key}`,canvas.width,canvas.height);
  texture.setSource(canvas);
  atlas={theme:timeline.theme,texture,size:[canvas.width,canvas.height],parts,hands};this.atlases.set(key,atlas);this.drawnKey='';
  return atlas;
 }
 /** @param {string} name @param {number} width @param {number} height */
 inkTexture(name,width,height){return new pc.Texture(this.app.graphicsDevice,{name,width,height,format:pc.PIXELFORMAT_RGBA8,mipmaps:false,minFilter:pc.FILTER_LINEAR,magFilter:pc.FILTER_LINEAR,addressU:pc.ADDRESS_CLAMP_TO_EDGE,addressV:pc.ADDRESS_CLAMP_TO_EDGE});}
 /** @param {pc.Texture} texture @param {number[]} size @param {{matrix:Affine,rect:number[]}[]} layers Bottom first; unused layers stay empty. */
 poseInk(texture,size,layers){
  const {matrix,offset,rect}=this.uniforms;matrix.fill(0);offset.fill(0);rect.fill(-1);
  layers.forEach((layer,index)=>{matrix.set(layer.matrix.slice(0,4),index*4);offset.set(layer.matrix.slice(4),index*4);rect.set(layer.rect,index*4);});
  this.material.setParameter('uAtlas',texture);this.material.setParameter('uSize',size);
  this.material.setParameter('uMatrix[0]',matrix);this.material.setParameter('uOffset[0]',offset);this.material.setParameter('uRect[0]',rect);
 }
 /** The active kit owns the video frame and its animation, independently of the sign theme.
  * @param {HTMLVideoElement} media @param {number} alpha */
 updateVideo(media,alpha){
  if(!alpha){if(this.video?.panel)this.video.panel.root.enabled=false;return;}
  if(!this.video){
   const device=this.app.graphicsDevice;
   const texture=new pc.Texture(device,{name:'aero-song-video',mipmaps:false,minFilter:pc.FILTER_LINEAR,magFilter:pc.FILTER_LINEAR,addressU:pc.ADDRESS_CLAMP_TO_EDGE,addressV:pc.ADDRESS_CLAMP_TO_EDGE});
   this.video={texture,panel:null,frame:-1,aspect:0,layout:videoPanelLayout(0,0),media:null,presented:0,callback:null};
  }
  const video=this.video,{texture}=video;
  // One fit rule (web-ui videoPanelLayout): the panel takes the source's aspect, so the video fills its rounded opening.
  // The kit builds the panel's frame at a fixed size, so a new aspect rebuilds the panel (once, when metadata arrives).
  const aspect=media.videoWidth/media.videoHeight;
  if(!video.panel||(aspect!==video.aspect&&media.videoWidth>0&&media.videoHeight>0)){
   const layout=videoPanelLayout(media.videoWidth,media.videoHeight);
   video.panel?.destroy();
   video.panel=createVideoPanel(this.app,this.root,this.layer,texture,layout);
   const {content,video:rect}=layout;
   video.panel.material.setParameter('uContent',[content.x,content.y,content.width,content.height]);
   video.panel.material.setParameter('uVideoRect',[rect.x,rect.y,rect.width,rect.height]);video.aspect=aspect;video.layout=layout;
  }
  const {panel}=video,{root}=panel;
  const box=videoPanelPlacement(video.layout);
  root.enabled=true;root.setLocalScale(box.scale,box.scale,box.scale);root.setLocalPosition(0,box.y,box.z);
  panel.update(alpha);
  // A detached <video> refreshes its paintable frame only about every 250 ms unless a video frame callback is pending.
  // In an XR session Chromium runs these callbacks from the XR frame loop, so each decoded frame is shown and uploaded once.
  if(video.media!==media){
   video.media?.cancelVideoFrameCallback?.(video.callback);
   video.media=media;video.presented=0;video.callback=null;
   if(typeof media.requestVideoFrameCallback==='function'){
    const presented=(/** @type {number} */_now,/** @type {{presentedFrames?:number}} */metadata)=>{
     if(this.video!==video||video.media!==media)return;
     video.presented=metadata?.presentedFrames??video.presented+1;video.callback=media.requestVideoFrameCallback(presented);
    };
    video.callback=media.requestVideoFrameCallback(presented);
   }
  }
  const frame=video.callback!==null?video.presented:media.getVideoPlaybackQuality?.().totalVideoFrames||media.currentTime;
  if(frame!==video.frame||texture.getSource()!==media){texture.setSource(media);video.frame=frame;}
 }
 releaseVideo(){
  if(!this.video)return;
  if(this.video.callback!==null)this.video.media?.cancelVideoFrameCallback?.(this.video.callback);
  this.video.panel?.destroy();this.video.texture.destroy();this.video=null;
 }
 hide(){this.root.enabled=false;this.active=null;this.lastSignMs=-Infinity;this.releaseVideo();}
 dispose(){if(this.disposed)return;this.disposed=true;this.releaseVideo();this.root.destroy();this.mesh?.destroy();this.texture.destroy();for(const atlas of this.atlases.values())atlas.texture.destroy();this.atlases.clear();this.material.destroy();this.frameMaterial.destroy();this.active=null;}
}
