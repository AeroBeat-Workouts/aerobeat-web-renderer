// @ts-check

import * as pc from "playcanvas";

/**
 * Prebuilt GPU particle bursts (aerobeat-web-assembly-r9y3j). One static mesh of camera-facing quads per
 * effect; every particle is animated in the vertex shader from ONE time uniform, so a pooled burst is
 * one draw with no per-frame geometry, material or JS allocation. Built and warmed at load.
 *
 * Vertex streams: POSITION = unit direction (vec3), TEXCOORD0 = quad corner (vec2, ±1),
 * TEXCOORD1 = (speed WU/s, size WU, life s | loop phase 0..1, flash 0/1).
 * "burst" mode: t = u_elapsed (seconds since the burst). "loop" mode: t = fract(u_time*rate + phase)*life.
 * Billboarding uses matrix_view/matrix_projection, which PlayCanvas sets per XR view (both eyes). Quad sizes are
 * converted to eye units with the view matrix scale, so a scaled standalone XR rig does not inflate them.
 * @typedef {{name:string,mode:"burst"|"loop",count:number,flashCount:number,seed:number,speed:readonly [number,number],size:readonly [number,number],life:readonly [number,number],gravity:number,endSize:number,upBias:number,hotColor:readonly [number,number,number],coolColor:readonly [number,number,number],flashColor:readonly [number,number,number],flashSeconds:number,flashSize:readonly [number,number],streak:number,rate:number}} AeroBurstParticleConfig
 * @typedef {{directions:Float32Array,corners:Float32Array,params:Float32Array,indices:Uint16Array,quadCount:number,vertexCount:number}} AeroBurstParticleGeometry
 */

/** Bomb contact: hot yellow-orange sparks cooling to red, plus a ~120 ms bright core flash in the same mesh. Sizes are
 * chosen to read at arm's length in a headset over a bright sky (the first sizes were sub-centimetre and invisible). */
export const BOMB_EXPLOSION_PARTICLES=/** @type {AeroBurstParticleConfig} */(Object.freeze({name:"aero-bomb-explosion",mode:"burst",count:60,flashCount:4,seed:0x9e3779b1,speed:Object.freeze([1.4,3.6]),size:Object.freeze([.1,.22]),life:Object.freeze([.45,.75]),gravity:3.2,endSize:.3,upBias:.25,hotColor:Object.freeze([1,.85,.4]),coolColor:Object.freeze([1,.25,.05]),flashColor:Object.freeze([1,.95,.8]),flashSeconds:.12,flashSize:Object.freeze([.4,.6]),streak:0,rate:0}));

/** Saber clash (eixjv): ~40 looping yellow-orange streak sparks (warm so they read over a bright sky); each particle replays every `life` seconds from its own phase. */
export const SABER_CLASH_SPARKS=/** @type {AeroBurstParticleConfig} */(Object.freeze({name:"aero-saber-clash-sparks",mode:"loop",count:40,flashCount:0,seed:0x85ebca6b,speed:Object.freeze([.9,2.4]),size:Object.freeze([.022,.04]),life:Object.freeze([.28,.28]),gravity:4,endSize:.45,upBias:.15,hotColor:Object.freeze([1,.9,.45]),coolColor:Object.freeze([1,.5,.08]),flashColor:Object.freeze([1,1,1]),flashSeconds:.001,flashSize:Object.freeze([0,0]),streak:.03,rate:1/.28}));

/** Loop-mode time uniform value in seconds, wrapped to one exact period so fract() stays precise in long songs. @param {AeroBurstParticleConfig} config @param {number} nowMs */
export function burstParticleLoopSeconds(config,nowMs){const period=1/config.rate,seconds=(Number.isFinite(nowMs)?nowMs:0)/1000;return ((seconds%period)+period)%period;}

/** Deterministic 32-bit PRNG (mulberry32). @param {number} seed */
function seededRandom(seed){let a=seed>>>0;return()=>{a=(a+0x6d2b79f5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}

/** Pure, deterministic per-vertex data for one effect (no GPU). @param {AeroBurstParticleConfig} config @returns {AeroBurstParticleGeometry} */
export function buildBurstParticleGeometry(config){
  const quadCount=config.count+config.flashCount,vertexCount=quadCount*4;
  if(!Number.isInteger(quadCount)||quadCount<1||vertexCount>65535)throw new RangeError("Burst particle count is invalid");
  const random=seededRandom(config.seed),lerp=(range,u)=>range[0]+(range[1]-range[0])*u;
  const directions=new Float32Array(vertexCount*3),corners=new Float32Array(vertexCount*2),params=new Float32Array(vertexCount*4),indices=new Uint16Array(quadCount*6);
  const cornerXY=[-1,-1,1,-1,-1,1,1,1];
  for(let quad=0;quad<quadCount;quad++){
    const flash=quad>=config.count;
    let dx=0,dy=0,dz=0;
    if(!flash){const z=2*random()-1,phi=2*Math.PI*random(),r=Math.sqrt(Math.max(0,1-z*z));dx=r*Math.cos(phi);dy=r*Math.sin(phi)+config.upBias;dz=z;const length=Math.hypot(dx,dy,dz)||1;dx/=length;dy/=length;dz/=length;}
    const speed=flash?0:lerp(config.speed,random()),size=flash?lerp(config.flashSize,random()):lerp(config.size,random());
    const third=config.mode==="loop"?random():flash?config.flashSeconds:lerp(config.life,random());
    for(let corner=0;corner<4;corner++){
      const v=quad*4+corner;
      directions[v*3]=dx;directions[v*3+1]=dy;directions[v*3+2]=dz;
      corners[v*2]=cornerXY[corner*2];corners[v*2+1]=cornerXY[corner*2+1];
      params[v*4]=speed;params[v*4+1]=size;params[v*4+2]=third;params[v*4+3]=flash?1:0;
    }
    const base=quad*4,i=quad*6;indices[i]=base;indices[i+1]=base+1;indices[i+2]=base+2;indices[i+3]=base+2;indices[i+4]=base+1;indices[i+5]=base+3;
  }
  return Object.freeze({directions,corners,params,indices,quadCount,vertexCount});
}

/** @param {number} value */
function glslFloat(value){if(!Number.isFinite(value))throw new RangeError("Burst particle constant is not finite");const text=String(value);return /[.e]/u.test(text)?text:`${text}.0`;}
/** @param {readonly [number,number,number]} rgb */
function glslVec3(rgb){return `vec3(${rgb.map(glslFloat).join(",")})`;}

/** The time uniform the effect reads: `u_elapsed` (burst, seconds since start) or `u_time` (loop, seconds). @param {AeroBurstParticleConfig} config */
export function burstParticleTimeUniform(config){return config.mode==="loop"?"u_time":"u_elapsed";}

/** GLSL sources for one effect; constants are baked so each effect is one fixed program. @param {AeroBurstParticleConfig} config */
export function burstParticleShaderSource(config){
  const loop=config.mode==="loop",lifeS=glslFloat(config.life[1]);
  const vertexGLSL=`attribute vec3 a_dir;attribute vec2 a_corner;attribute vec4 a_params;uniform mat4 matrix_model;uniform mat4 matrix_view;uniform mat4 matrix_projection;uniform float ${burstParticleTimeUniform(config)};varying vec2 vAeroCorner;varying vec4 vAeroColor;
void main(){
  float speed=a_params.x;float size=a_params.y;float flash=a_params.w;
  ${loop?`float life=${lifeS};float t=fract(u_time*${glslFloat(config.rate)}+a_params.z)*life;`:`float life=max(a_params.z,0.001);float t=max(u_elapsed,0.0);`}
  float f=clamp(t/life,0.0,1.0);
  vec3 local=(a_dir*speed*t+vec3(0.0,-0.5*${glslFloat(config.gravity)}*t*t,0.0))*(1.0-flash);
  // World units per eye unit: a scaled XR rig makes eye space metres, so corner offsets convert WU -> eye units.
  float scale=length(matrix_model[0].xyz)*length(matrix_view[0].xyz);
  vec4 eye=matrix_view*(matrix_model*vec4(local,1.0));
  vec2 axis=vec2(1.0,0.0);vec2 perp=vec2(0.0,1.0);float stretch=1.0;
  ${config.streak>0?`vec2 vv=(matrix_view*(matrix_model*vec4(a_dir*speed+vec3(0.0,-${glslFloat(config.gravity)}*t,0.0),0.0))).xy;float vl=length(vv);if(vl>0.0001){axis=vv/vl;perp=vec2(-axis.y,axis.x);}stretch=1.0+${glslFloat(config.streak)}*vl/max(size*scale,0.0001);`:""}
  float flashFade=1.0-clamp(t/${glslFloat(Math.max(config.flashSeconds,.001))},0.0,1.0);
  float alpha=mix((1.0-f)*step(t,life),flashFade,flash);
  float s=size*scale*mix(mix(1.0,${glslFloat(config.endSize)},f),0.55+0.45*flashFade,flash)*step(0.0001,alpha);
  eye.xy+=(axis*a_corner.x*stretch+perp*a_corner.y)*s;
  gl_Position=matrix_projection*eye;
  vec3 color=mix(mix(${glslVec3(config.hotColor)},${glslVec3(config.coolColor)},smoothstep(0.0,1.0,f)),${glslVec3(config.flashColor)},flash);
  vAeroCorner=a_corner;vAeroColor=vec4(color,alpha);
}`;
  // Premultiplied output: a white-hot core over the particle colour, boosted so it still reads over a bright sky, and partial
  // coverage so the glow also dims what is behind it. No discard (keeps early depth on tile GPUs); zero alpha adds nothing.
  const fragmentGLSL="precision highp float;varying vec2 vAeroCorner;varying vec4 vAeroColor;void main(){float d=length(vAeroCorner);float a=(1.0-smoothstep(0.1,1.0,d))*vAeroColor.a;float core=1.0-smoothstep(0.0,0.45,d);gl_FragColor=vec4(mix(vAeroColor.rgb,vec3(1.0),core*0.6)*1.6*a,a*0.7);}";
  return Object.freeze({vertexGLSL,fragmentGLSL});
}

/** One static mesh for the effect (built once at load). @param {import("playcanvas").GraphicsDevice} device @param {AeroBurstParticleConfig} config */
export function createBurstParticleMesh(device,config){
  const geometry=buildBurstParticleGeometry(config),mesh=new pc.Mesh(device);
  mesh.setPositions(geometry.directions,3);mesh.setUvs(0,geometry.corners);mesh.setVertexStream(pc.SEMANTIC_TEXCOORD1,geometry.params,4);mesh.setIndices(geometry.indices);mesh.update(pc.PRIMITIVE_TRIANGLES);
  return mesh;
}

/** Premultiplied-alpha blend, depth-tested, no depth write, no face culling. The time uniform starts at 0. @param {AeroBurstParticleConfig} config */
export function createBurstParticleMaterial(config){
  const source=burstParticleShaderSource(config);
  const material=new pc.ShaderMaterial({uniqueName:config.name,attributes:{a_dir:pc.SEMANTIC_POSITION,a_corner:pc.SEMANTIC_TEXCOORD0,a_params:pc.SEMANTIC_TEXCOORD1},vertexGLSL:source.vertexGLSL,fragmentGLSL:source.fragmentGLSL});
  material.blendType=pc.BLEND_PREMULTIPLIED;material.depthTest=true;material.depthWrite=false;material.cull=pc.CULLFACE_NONE;material.setParameter(burstParticleTimeUniform(config),0);material.update();
  return material;
}

/**
 * One pooled, initially disabled burst entity: a single unculled mesh instance (particles leave the mesh AABB)
 * sharing the effect's mesh/material, with its own time parameter on the mesh instance.
 * @param {import("playcanvas").AppBase} app @param {string} name @param {import("playcanvas").Mesh} mesh @param {import("playcanvas").Material} material @param {number} layerId @param {AeroBurstParticleConfig} config
 * @returns {{entity:import("playcanvas").Entity,meshInstance:import("playcanvas").MeshInstance}}
 */
export function createBurstParticleEntity(app,name,mesh,material,layerId,config){
  const entity=new pc.Entity(name,app);
  entity.addComponent("render",{material,castShadows:false,receiveShadows:false});
  const meshInstance=new pc.MeshInstance(mesh,material);meshInstance.cull=false;meshInstance.castShadow=false;
  meshInstance.setParameter(burstParticleTimeUniform(config),0);
  const render=/** @type {import("playcanvas").RenderComponent} */(entity.render);
  render.meshInstances=[meshInstance];render.layers=[layerId];
  entity.enabled=false;
  return{entity,meshInstance};
}
