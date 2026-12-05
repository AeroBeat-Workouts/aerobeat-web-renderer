// @ts-check
import * as pc from "playcanvas";
import { ghostBodySurface } from "./ghost-body.js";

// Both treatments execute the same four-weight skin on the GPU. These matrices
// come exclusively from the verified actor's existing transform-only part nodes.
const vertexGLSL=`
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec4 aJoints;
attribute vec4 aWeights;
uniform mat4 matrix_model;
uniform mat4 matrix_viewProjection;
uniform mat4 uBones[16];
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vRest;
void main(void){
  mat4 skin=uBones[int(aJoints.x)]*aWeights.x+uBones[int(aJoints.y)]*aWeights.y+uBones[int(aJoints.z)]*aWeights.z+uBones[int(aJoints.w)]*aWeights.w;
  vec4 p=matrix_model*skin*vec4(aPosition,1.0);
  mat3 m=mat3(matrix_model*skin);
  // Cofactor normal transform preserves smooth normals under calibrated scales.
  vec3 n=cross(m[1],m[2])*aNormal.x+cross(m[2],m[0])*aNormal.y+cross(m[0],m[1])*aNormal.z;
  vNormal=dot(n,n)>1e-12?normalize(n):vec3(0.0,1.0,0.0);vWorld=p.xyz;vRest=aPosition;
  gl_Position=matrix_viewProjection*p;
  gl_PointSize=clamp(18.0/max(.5,gl_Position.w),1.6,4.5);
}`;
const fragmentGLSL=`
precision highp float;
uniform float uOpacity;
uniform float uParticles;
uniform vec3 view_position;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vRest;
void main(void){
  float coverage=1.0;
  if(uParticles>.5){float r=length(gl_PointCoord-vec2(.5));if(r>.5)discard;coverage=1.0-smoothstep(.30,.50,r);}
  vec3 n=normalize(vNormal),v=normalize(view_position-vWorld);
  float rim=pow(1.0-abs(dot(n,v)),2.4);
  // Sparse contour seams echo B's cyan suit lines without textures or time.
  float chest=abs(vRest.y-(2.10+.22*cos(vRest.x*7.0)));
  float side=abs(abs(vRest.x)-(.23+.06*sin(vRest.y*3.0)));
  float seams=(1.0-smoothstep(.009,.024,min(chest,side)))*step(1.42,vRest.y)*step(vRest.y,2.48);
  vec3 base=vec3(.028,.095,.115),cyan=vec3(.20,.94,1.0);
  vec3 color=mix(base,cyan,clamp(.18+rim*.82+seams*.65+uParticles*.35,0.0,1.0));
  gl_FragColor=vec4(color,uOpacity*coverage);
}`;

/** One pooled body mesh instance; switching styles never draws both bodies. */
export class GhostBodyRender {
  /** @param {pc.GraphicsDevice} device @param {pc.Entity} root @param {pc.AppBase} app */
  constructor(device,root,app){
    this.style="shader";
    this.palette=new Float32Array(16*16);
    this.inverseBind=Array.from({length:16},(_,i)=>new pc.Mat4().set(Array.from(ghostBodySurface.inverseBindMatrices.subarray(i*16,i*16+16))));
    this.scratch=new pc.Mat4();
    this.meshes=[ghostBodySurface,ghostBodySurface.points].map((surface,index)=>{
      const mesh=new pc.Mesh(device);mesh.setPositions(surface.positions);mesh.setNormals(surface.normals);
      mesh.setVertexStream(pc.SEMANTIC_ATTR0,surface.joints,4,surface.joints.length/4,pc.TYPE_UINT8);
      mesh.setVertexStream(pc.SEMANTIC_ATTR1,surface.weights,4);
      if(index===0)mesh.setIndices(ghostBodySurface.indices);
      mesh.update(index===0?pc.PRIMITIVE_TRIANGLES:pc.PRIMITIVE_POINTS);return mesh;
    });
    this.material=new pc.ShaderMaterial({uniqueName:"aerobeat-ghost-contour-v1",attributes:{aPosition:pc.SEMANTIC_POSITION,aNormal:pc.SEMANTIC_NORMAL,aJoints:pc.SEMANTIC_ATTR0,aWeights:pc.SEMANTIC_ATTR1},vertexGLSL,fragmentGLSL});
    this.material.blendType=pc.BLEND_NORMAL;this.material.depthWrite=false;this.material.depthTest=true;this.material.cull=pc.CULLFACE_NONE;
    this.material.setParameter("uBones[0]",this.palette);this.material.setParameter("uOpacity",1);this.material.setParameter("uParticles",0);
    this.instance=new pc.MeshInstance(this.meshes[0],this.material);
    // Skinning happens in the custom shader, so automatic static-mesh bounds are
    // inappropriate for live tracked poses. One body is always considered by culling.
    this.instance.cull=false;this.instance.castShadow=false;this.instance.receiveShadow=false;
    this.entity=new pc.Entity("GhostContourBody",app);this.entity.addComponent("render",{meshInstances:[this.instance],castShadows:false,receiveShadows:false});root.addChild(this.entity);
  }
  /** @param {'shader'|'particles'} style */
  setStyle(style){this.style=style;this.instance.mesh=this.meshes[style==="shader"?0:1];this.material.setParameter("uParticles",style==="particles"?1:0);}
  /** @param {pc.Entity[]} parts @param {number} opacity */
  update(parts,opacity){
    for(let i=0;i<16;i++){this.scratch.mul2(parts[i].getLocalTransform(),this.inverseBind[i]);this.palette.set(this.scratch.data,i*16);}
    this.material.setParameter("uBones[0]",this.palette);this.material.setParameter("uOpacity",opacity);
  }
  destroy(){this.entity.destroy();for(const mesh of this.meshes)mesh.destroy();this.material.destroy();}
}
