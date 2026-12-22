// @ts-check
import * as pc from 'playcanvas';
import { paintTransitionSign, transitionSignFrameGeometry } from '@aerobeat/web-ui/transition-signs';
import { VIDEO_PANEL, VIDEO_PANEL_FS, paintVideoPanel, videoPanelLayout, videoPanelStyle } from '@aerobeat/web-ui/video-panel';
import { sampleTransitionCue } from './transition-cue-model.js';

const VIDEO_PANEL_VS='attribute vec3 a_position;attribute vec2 a_uv0;uniform mat4 matrix_model;uniform mat4 matrix_viewProjection;varying vec2 vUv0;void main(){vUv0=a_uv0;gl_Position=matrix_viewProjection*(matrix_model*vec4(a_position,1.0));}';
/** Sign-local panel box: the old video width, bottom edge on the sign's bottom (on the far track). */
export function videoPanelPlacement(){
 const height=8.4*VIDEO_PANEL.height/VIDEO_PANEL.width;
 return {width:8.4,height,y:height/2-4.2,z:-.02};
}

/** Thin engine adapter; shared geometry already contains final-tint LINEAR colours. @param {pc.GraphicsDevice} device @param {'aqua'|'winter'|'newyear'} theme */
function frameMesh(device,theme){
 const {positions,colors}=transitionSignFrameGeometry(theme);
 const mesh=new pc.Mesh(device);mesh.setPositions(positions);mesh.setColors(colors);mesh.update(pc.PRIMITIVE_TRIANGLES);return mesh;
}

/** @typedef {{yawDegrees:number,pivot:{x:number,y:number,z:number}}} SignLane */

/** The sign and video share a lane-local bottom edge, not a head-relative HUD position.
 * @param {{farZ:number,surfaceY:number,currentLane?:SignLane|null}} placement */
export function xrSignBounds(placement){
 const scale=Math.abs(placement.farZ)/20.2*.75;
 return {x:placement.currentLane?.pivot.x??0,bottom:placement.surfaceY+.05*scale,z:placement.farZ,scale};
}

/** One world-space sign. No timers, SDK dispatch, camera movement, or hidden rAF. */
export class TransitionSignComponent{
 /** @param {pc.AppBase} app @param {pc.Entity} parent @param {number} [layer] Existing gameplay target layer keeps translucent walls composited in depth order. */
 constructor(app,parent,layer=pc.LAYERID_WORLD){
  this.app=app;this.layer=layer;this.root=new pc.Entity('aero-authored-transition-sign',app);parent.addChild(this.root);this.root.enabled=false;
  this.canvas=document.createElement('canvas');this.canvas.width=this.canvas.height=1024;
  const context=this.canvas.getContext('2d');if(!context)throw new Error('Transition sign Canvas2D unavailable');this.context=context;
  this.texture=new pc.Texture(app.graphicsDevice,{name:'aero-transition-sign-v6',width:1024,height:1024,format:pc.PIXELFORMAT_RGBA8,mipmaps:false,minFilter:pc.FILTER_LINEAR,magFilter:pc.FILTER_LINEAR,addressU:pc.ADDRESS_CLAMP_TO_EDGE,addressV:pc.ADDRESS_CLAMP_TO_EDGE});
  this.material=new pc.StandardMaterial();this.material.name='aero-transition-sign-ink';this.material.useLighting=false;this.material.diffuse.set(0,0,0);this.material.emissive.set(1,1,1);this.material.emissiveMap=this.texture;this.material.opacityMap=this.texture;this.material.opacityMapChannel='a';this.material.blendType=pc.BLEND_NORMAL;this.material.depthTest=true;this.material.depthWrite=false;this.material.cull=pc.CULLFACE_NONE;this.material.update();
  this.ink=new pc.Entity('aero-transition-sign-native-art',app);this.ink.addComponent('render',{type:'plane',material:this.material,layers:[this.layer],castShadows:false,receiveShadows:false});this.ink.setLocalEulerAngles(90,0,0);this.ink.setLocalScale(8,1,8);this.root.addChild(this.ink);
  this.frameMaterial=new pc.StandardMaterial();this.frameMaterial.name='aero-transition-sign-themed-frame';this.frameMaterial.useLighting=false;this.frameMaterial.diffuse.set(0,0,0);this.frameMaterial.emissive.set(1,1,1);this.frameMaterial.emissiveVertexColor=true;this.frameMaterial.cull=pc.CULLFACE_NONE;this.frameMaterial.update();
  this.frame=new pc.Entity('aero-transition-sign-frame',app);this.root.addChild(this.frame);
  this.lastSignMs=-Infinity;
  /** @type {{plane:pc.Entity,texture:pc.Texture,panel:pc.Texture,canvas:HTMLCanvasElement,material:pc.ShaderMaterial,frame:number,theme:string,aspect:number,alpha:number,media:HTMLVideoElement|null,presented:number,callback:number|null}|null} */this.video=null;
  /** @type {pc.Mesh|null} */this.mesh=null;this.theme='';this.drawnKey='';this.active=null;this.disposed=false;
 }
 /** @param {ReturnType<import('./transition-cue-model.js').createTransitionCueTimeline>} timeline @param {number} nowMs @param {number} farthestNoteZ
  * @param {{farZ:number,surfaceY:number,currentLane?:SignLane|null,destinationLane?:SignLane|null,countdown?:{label:string,progress:number}|null,video?:HTMLVideoElement|null}|null} [xrPlacement] */
 update(timeline,nowMs,farthestNoteZ,xrPlacement=null){
  if(this.disposed)return;
  const countdown=xrPlacement?.countdown;
  const sample=countdown?{cue:{kind:'countdown'},phase:countdown.progress,elapsedMs:150}:sampleTransitionCue(timeline,nowMs);
  this.active=sample;
  const media=xrPlacement?.video;
  if(!sample&&!media){this.hide();return;}
  const signAlpha=sample&&media?Math.min(1,sample.elapsedMs/150):1;
  if(sample)this.lastSignMs=nowMs;
  if(media)this.updateVideo(media,sample?1-signAlpha:Math.min(1,Math.max(0,nowMs-this.lastSignMs)/150),timeline.theme,nowMs);
  else this.releaseVideo();
  this.frame.enabled=this.ink.enabled=!!sample;
  if(sample&&this.material.opacity!==signAlpha){
   this.frameMaterial.blendType=signAlpha<1?pc.BLEND_NORMAL:pc.BLEND_NONE;
   this.frameMaterial.depthWrite=signAlpha===1;
   this.frameMaterial.opacity=this.material.opacity=signAlpha;
   this.frameMaterial.update();this.material.update();
  }
  if(!Number.isFinite(farthestNoteZ))throw new TypeError('Transition spawn depth invalid');
  // Size the V6 frame at its canonical depth before rotating; radius is 4.2.
  const bounds=xrPlacement?xrSignBounds(xrPlacement):null;
  const depth=bounds?.z??Math.min(-20.2,farthestNoteZ-4.2);
  const scale=bounds?.scale??Math.abs(depth)/20.2;
  const localX=bounds?.x??0;
  const localY=bounds?bounds.bottom+4.2*scale:4.25*scale;
  this.root.setLocalPosition(localX,localY,depth);this.root.setLocalEulerAngles(0,0,0);this.root.setLocalScale(scale,scale,scale);this.root.enabled=true;
  if(!sample)return;
  if(this.theme!==timeline.theme){this.frame.removeComponent('render');this.mesh?.destroy();this.mesh=frameMesh(this.app.graphicsDevice,timeline.theme);this.frame.addComponent('render',{meshInstances:[new pc.MeshInstance(this.mesh,this.frameMaterial)],layers:[this.layer],castShadows:false,receiveShadows:false});this.theme=timeline.theme;}
  const key=countdown?`countdown/${countdown.label}/${countdown.progress}`:`${timeline.theme}/${sample.cue.kind}/${sample.phase}/${timeline.durations.boxing}`;if(key===this.drawnKey)return;
  const ctx=this.context;ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,1024,1024);
  if(countdown){
   ctx.save();ctx.translate(512,512);
   ctx.beginPath();ctx.arc(0,0,356,-Math.PI/2,2*Math.PI*countdown.progress-Math.PI/2);
   ctx.lineWidth=32;ctx.strokeStyle='#65eaff';ctx.stroke();
   ctx.font='bold 600px Arial, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.strokeStyle='#05080c';ctx.strokeText(countdown.label,0,20);ctx.fillStyle='#fff';ctx.fillText(countdown.label,0,20);ctx.restore();
  }else{
   ctx.setTransform(128,0,0,-128,512,512);paintTransitionSign(ctx,sample.cue.kind,sample.phase,timeline.theme,timeline.durations.boxing);
  }
  this.texture.setSource(this.canvas);this.drawnKey=key;
 }
 /** The song video plays inside the theme's common panel: one draw, rounded content mask, aspect kept.
  * @param {HTMLVideoElement} media @param {number} alpha @param {string} [theme] @param {number} [nowMs] */
 updateVideo(media,alpha,theme='aqua',nowMs=0){
  if(!alpha){if(this.video)this.video.plane.enabled=false;return;}
  if(!this.video){
   const device=this.app.graphicsDevice;
   const texture=new pc.Texture(device,{name:'aero-song-video',mipmaps:false,minFilter:pc.FILTER_LINEAR,magFilter:pc.FILTER_LINEAR,addressU:pc.ADDRESS_CLAMP_TO_EDGE,addressV:pc.ADDRESS_CLAMP_TO_EDGE});
   const canvas=document.createElement('canvas');canvas.width=VIDEO_PANEL.width*2;canvas.height=VIDEO_PANEL.height*2;
   const panel=new pc.Texture(device,{name:'aero-song-video-panel',width:canvas.width,height:canvas.height,format:pc.PIXELFORMAT_RGBA8,mipmaps:true,minFilter:pc.FILTER_LINEAR_MIPMAP_LINEAR,magFilter:pc.FILTER_LINEAR,addressU:pc.ADDRESS_CLAMP_TO_EDGE,addressV:pc.ADDRESS_CLAMP_TO_EDGE});
   const material=new pc.ShaderMaterial({uniqueName:'aero-song-video-panel',attributes:{a_position:pc.SEMANTIC_POSITION,a_uv0:pc.SEMANTIC_TEXCOORD0},vertexGLSL:VIDEO_PANEL_VS,fragmentGLSL:VIDEO_PANEL_FS});
   material.name='aero-song-video-panel';material.blendType=pc.BLEND_PREMULTIPLIED;material.depthTest=true;material.depthWrite=false;material.cull=pc.CULLFACE_NONE;
   material.setParameter('uPanel',panel);material.setParameter('uVideo',texture);
   material.setParameter('uSize',[VIDEO_PANEL.width,VIDEO_PANEL.height]);material.setParameter('uRadius',VIDEO_PANEL.radius);material.setParameter('uContentRadius',VIDEO_PANEL.contentRadius);
   material.update();
   const plane=new pc.Entity('aero-song-video',this.app);
   plane.addComponent('render',{type:'plane',material,layers:[this.layer],castShadows:false,receiveShadows:false});
   plane.setLocalEulerAngles(90,0,0);this.root.addChild(plane);
   this.video={plane,texture,panel,canvas,material,frame:-1,theme:'',aspect:0,alpha:-1,media:null,presented:0,callback:null};
  }
  const video=this.video,{plane,texture,material}=video;
  if(video.theme!==theme){
   const context=video.canvas.getContext('2d');if(!context)throw new Error('Video panel Canvas2D unavailable');
   paintVideoPanel(context,theme,2);video.panel.setSource(video.canvas);
   material.setParameter('uMode',videoPanelStyle(theme).mode);video.theme=theme;
  }
  // One fit rule (web-ui videoPanelLayout): the source keeps its aspect inside the fixed 16:9 opening; wide letterboxes, 4:3 and portrait pillarbox.
  const aspect=media.videoWidth/media.videoHeight;
  if(aspect!==video.aspect){
   const {content,video:rect}=videoPanelLayout(media.videoWidth,media.videoHeight);
   material.setParameter('uContent',[content.x,content.y,content.width,content.height]);
   material.setParameter('uVideoRect',[rect.x,rect.y,rect.width,rect.height]);video.aspect=aspect;
  }
  const box=videoPanelPlacement();
  plane.enabled=true;plane.setLocalScale(box.width,1,box.height);plane.setLocalPosition(0,box.y,box.z);
  if(video.alpha!==alpha){material.setParameter('uAlpha',alpha);video.alpha=alpha;}
  material.setParameter('uTime',nowMs/1000);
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
  this.video.plane.destroy();this.video.texture.destroy();this.video.panel.destroy();this.video.material.destroy();this.video=null;
 }
 hide(){this.root.enabled=false;this.active=null;this.lastSignMs=-Infinity;this.releaseVideo();}
 dispose(){if(this.disposed)return;this.disposed=true;this.releaseVideo();this.root.destroy();this.mesh?.destroy();this.texture.destroy();this.material.destroy();this.frameMaterial.destroy();this.active=null;}
}
