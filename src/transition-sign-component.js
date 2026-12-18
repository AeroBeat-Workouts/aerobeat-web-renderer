// @ts-check
import * as pc from 'playcanvas';
import { paintTransitionSign, transitionSignFrameGeometry } from '@aerobeat/web-ui/transition-signs';
import { sampleTransitionCue } from './transition-cue-model.js';

/** Thin engine adapter; shared geometry already contains final-tint LINEAR colours. @param {pc.GraphicsDevice} device @param {'aqua'|'winter'|'newyear'} theme */
function frameMesh(device,theme){
 const {positions,colors}=transitionSignFrameGeometry(theme);
 const mesh=new pc.Mesh(device);mesh.setPositions(positions);mesh.setColors(colors);mesh.update(pc.PRIMITIVE_TRIANGLES);return mesh;
}

/** @typedef {{yawDegrees:number,pivot:{x:number,y:number,z:number}}} SignLane */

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
  /** @type {pc.Mesh|null} */this.mesh=null;this.theme='';this.drawnKey='';this.active=null;this.disposed=false;
 }
 /** @param {ReturnType<import('./transition-cue-model.js').createTransitionCueTimeline>} timeline @param {number} nowMs @param {number} farthestNoteZ
  * @param {{farZ:number,surfaceY:number,currentLane?:SignLane|null,destinationLane?:SignLane|null,countdown?:{label:string,progress:number}|null}|null} [xrPlacement] */
 update(timeline,nowMs,farthestNoteZ,xrPlacement=null){
  if(this.disposed)return;
  const countdown=xrPlacement?.countdown;
  const sample=countdown?{cue:{kind:'countdown'},phase:countdown.progress}:sampleTransitionCue(timeline,nowMs);this.active=sample;if(!sample){this.hide();return;}
  if(!Number.isFinite(farthestNoteZ))throw new TypeError('Transition spawn depth invalid');
  // Size the V6 frame at its canonical depth before rotating; radius is 4.2.
  const depth=xrPlacement?.farZ??Math.min(-20.2,farthestNoteZ-4.2);
  const scale=Math.abs(depth)/20.2 * (xrPlacement ? .75 : 1);
  const surface=xrPlacement?.surfaceY??0;
  // The gameplay root already rotates with the lane. Anchor the rim to the
  // far edge in that space, never to the athlete's height or head position.
  const localX=xrPlacement?.currentLane?.pivot.x??0;
  const localY=surface+4.25*scale;
  this.root.setLocalPosition(localX,localY,depth);this.root.setLocalEulerAngles(0,0,0);this.root.setLocalScale(scale,scale,scale);this.root.enabled=true;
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
 hide(){this.root.enabled=false;this.active=null;}
 dispose(){if(this.disposed)return;this.disposed=true;this.root.destroy();this.mesh?.destroy();this.texture.destroy();this.material.destroy();this.frameMaterial.destroy();this.active=null;}
}
