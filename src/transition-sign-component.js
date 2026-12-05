// @ts-check
import * as pc from 'playcanvas';
import { paintTransitionSign, transitionPalettes } from './transition-sign-art.js';
import { sampleTransitionCue } from './transition-cue-model.js';

/** Source-local prism frame, identical radii/faces/colours to V6. One merged mesh. @param {pc.GraphicsDevice} device @param {'aqua'|'winter'|'newyear'} theme */
function frameMesh(device,theme){
 const palette=transitionPalettes[theme],n=theme==='winter'?6:theme==='newyear'?4:72,rotation=theme==='winter'?Math.PI/6:0;
 /** @type {number[]} */ const vertices=[];/** @type {number[]} */const colors=[];
 const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
 const tint=(c,f)=>c.map(x=>x*f);
 // V6 shades display/sRGB values. Decode only the FINAL tint for the engine's
 // linear emissive vertex input; its camera gamma then restores those shades.
 const triangle=(a,b,c,color)=>{const linear=new pc.Color(color[0],color[1],color[2]).linear();for(const p of [a,b,c]){vertices.push(...p);colors.push(linear.r,linear.g,linear.b,1);}};
 const prism=(r,z,depth,color)=>{const face=zz=>Array.from({length:n},(_,i)=>{const x=r*Math.sin(i*2*Math.PI/n),y=r*Math.cos(i*2*Math.PI/n);return [Math.cos(rotation)*x-Math.sin(rotation)*y,Math.sin(rotation)*x+Math.cos(rotation)*y,zz];});const front=face(z+depth/2),back=face(z-depth/2);for(let i=1;i<n-1;i++){triangle(front[0],front[i],front[i+1],color);triangle(back[0],back[i+1],back[i],tint(color,.6));}for(let i=0;i<n;i++){const j=(i+1)%n;triangle(front[i],back[i],back[j],tint(color,.48));triangle(front[i],back[j],front[j],tint(color,.48));}};
 prism(4.2,-.8,.65,tint(rgb(palette[0]),.65));prism(3.93,-.42,.12,rgb(palette[2]));prism(3.72,-.33,.04,tint(rgb(palette[0]),.3));prism(3.64,-.29,.04,rgb(palette[2]));
 const mesh=new pc.Mesh(device);mesh.setPositions(vertices);mesh.setColors(colors);mesh.update(pc.PRIMITIVE_TRIANGLES);return mesh;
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
  /** @type {pc.Mesh|null} */this.mesh=null;this.theme='';this.drawnKey='';this.active=null;this.disposed=false;
 }
 /** @param {ReturnType<import('./transition-cue-model.js').createTransitionCueTimeline>} timeline @param {number} nowMs @param {number} farthestNoteZ @param {boolean} xrPresenting */
 update(timeline,nowMs,farthestNoteZ,xrPresenting){
  if(this.disposed)return;const sample=sampleTransitionCue(timeline,nowMs);this.active=sample;if(!sample){this.hide();return;}
  if(!Number.isFinite(farthestNoteZ))throw new TypeError('Transition spawn depth invalid');
  // V6's plane -20.2 is the minimum. Real spawn may be farther away. Move the
  // entire sign behind it and scale its proportions, without following the head.
  // Flat uses a fixed smaller drawing to fit above the floor; XR keeps HUD clearance/full size.
 const z=Math.min(-20.2,farthestNoteZ-4.2),scale=Math.abs(z)/20.2*(xrPresenting?1:0.8),localY=(xrPresenting?10:4.25)*scale;
  this.root.setLocalPosition(0,localY,z);this.root.setLocalEulerAngles(0,0,0);this.root.setLocalScale(scale,scale,scale);this.root.enabled=true;
  if(this.theme!==timeline.theme){this.frame.removeComponent('render');this.mesh?.destroy();this.mesh=frameMesh(this.app.graphicsDevice,timeline.theme);this.frame.addComponent('render',{meshInstances:[new pc.MeshInstance(this.mesh,this.frameMaterial)],layers:[this.layer],castShadows:false,receiveShadows:false});this.theme=timeline.theme;}
  const key=`${timeline.theme}/${sample.cue.kind}/${sample.phase}/${timeline.durations.boxing}`;if(key===this.drawnKey)return;
  const ctx=this.context;ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,1024,1024);ctx.setTransform(128,0,0,-128,512,512);paintTransitionSign(ctx,sample.cue.kind,sample.phase,timeline.theme,timeline.durations.boxing);this.texture.setSource(this.canvas);this.drawnKey=key;
 }
 hide(){this.root.enabled=false;this.active=null;}
 dispose(){if(this.disposed)return;this.disposed=true;this.root.destroy();this.mesh?.destroy();this.texture.destroy();this.material.destroy();this.frameMaterial.destroy();this.active=null;}
}
