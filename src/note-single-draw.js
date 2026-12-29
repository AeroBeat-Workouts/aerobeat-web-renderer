// @ts-check
// One opaque draw per note (aerobeat-web-assembly-t4ia3). The pinned note and guard GLBs hold charcoal, white and tintable fill as
// three index lists over one vertex buffer. A fully opaque note draws one merged mesh, indices in that same order, whose
// per-vertex part id picks the diffuse, emissive and gloss each part's own material would have used. A faded note keeps
// the three authored parts, so blending order is unchanged.

import * as pc from "playcanvas";

export const singleDrawNoteAssets=new Set(["directional-arrow/rounded-outline-v1","lane-change-arrow/double-chevron-v1","lane-change-orb/outlined-orb-v1","any-note/outlined-circle-v1","guard/outlined-shield-v1"]);
const partIds=new Map([["mat/charcoal",0],["mat/white",1],["mat/tint_base",2],["mat/green",2]]); // the guard's fill is named mat/green
const sharedValues=Object.freeze(["emissiveIntensity","metalness","useMetalness","opacity","cull","blendType","depthWrite","depthTest","useLighting","twoSidedLighting"]);
const maps=Object.freeze(["diffuseMap","emissiveMap","opacityMap","glossMap","metalnessMap","normalMap"]);

const vertexDeclaration="attribute float aeroPartId;\nvarying float vAeroPart;\n";
const vertexStart="vAeroPart = aeroPartId;\n";
const diffuseChunk=`
uniform vec3 material_diffuse;
uniform vec3 uAeroDiffuse0;
uniform vec3 uAeroDiffuse1;
varying float vAeroPart;
void getAlbedo() {
  dAlbedo = vAeroPart < 0.5 ? uAeroDiffuse0 : (vAeroPart < 1.5 ? uAeroDiffuse1 : material_diffuse.rgb);
}
`;
const emissiveChunk=`
uniform vec3 material_emissive;
uniform float material_emissiveIntensity;
uniform vec3 uAeroEmissive0;
uniform vec3 uAeroEmissive1;
void getEmission() {
  dEmission = (vAeroPart < 0.5 ? uAeroEmissive0 : (vAeroPart < 1.5 ? uAeroEmissive1 : material_emissive)) * material_emissiveIntensity;
}
`;
const glossChunk=`
#ifdef STD_GLOSS_CONSTANT
uniform float material_gloss;
uniform float uAeroGloss0;
uniform float uAeroGloss1;
#endif
void getGlossiness() {
  dGlossiness = 1.0;
  #ifdef STD_GLOSS_CONSTANT
  dGlossiness *= vAeroPart < 0.5 ? uAeroGloss0 : (vAeroPart < 1.5 ? uAeroGloss1 : material_gloss);
  #endif
  #ifdef STD_GLOSS_INVERT
  dGlossiness = 1.0 - dGlossiness;
  #endif
  dGlossiness += 0.0000001;
}
`;

/** @typedef {{meshInstance:any,material:any,name:string,sourceMaterial:any}} PartRecord */

/** The merged mesh, or null when the parts do not fit the single-draw contract. @param {import("playcanvas").GraphicsDevice} device @param {Array<import("playcanvas").Mesh>} meshes @param {number[]} ids */
function mergeParts(device,meshes,ids){
  const buffer=meshes[0].vertexBuffer;
  if(meshes.some((mesh)=>mesh.vertexBuffer!==buffer||mesh.primitive[0].type!==pc.PRIMITIVE_TRIANGLES||mesh.skin||mesh.morph))return null;
  if(buffer.format.elements.map((element)=>element.name).sort().join()!==[pc.SEMANTIC_NORMAL,pc.SEMANTIC_POSITION].sort().join())return null;
  const positions=[],normals=[],indices=[],part=new Float32Array(buffer.numVertices).fill(-1);
  meshes[0].getPositions(positions);meshes[0].getNormals(normals);
  for(const [i,mesh] of meshes.entries()){
    const list=[];mesh.getIndices(list);
    for(const vertex of list){if(part[vertex]!==-1&&part[vertex]!==ids[i])return null;part[vertex]=ids[i];indices.push(vertex);}
  }
  const merged=new pc.Mesh(device);
  merged.setPositions(positions);merged.setNormals(normals);merged.setVertexStream(pc.SEMANTIC_ATTR8,part,1);merged.setIndices(indices);merged.update();
  return merged;
}

/**
 * Add the hidden merged mesh instance to a pooled note entity. The render component only accepts a whole new list, so the
 * part instances are re-made (same mesh and material) and their records re-pointed. Null when the entity does not qualify.
 * @param {import("playcanvas").GraphicsDevice|undefined} device @param {import("playcanvas").Entity} entity @param {PartRecord[]} records @param {Map<any,any>} meshCache per pool lifetime
 * @param {(material:any)=>any} prepare
 */
export function createSingleDrawNote(device,entity,records,meshCache,prepare){
  const components=/** @type {import("playcanvas").RenderComponent[]} */(entity.findComponents?.("render")??[]),component=components[0];
  if(!device||components.length!==1||records.length<2||component.meshInstances.length!==records.length)return null;
  const ids=records.map((record)=>partIds.get(record.name)??-1),fill=records[records.length-1];
  if(partIds.get(fill.name)!==2||ids.some((id,i)=>id<0||i>0&&id<=ids[i-1]))return null;
  if(records.some((record)=>!(record.material instanceof pc.StandardMaterial)||maps.some((name)=>record.material[name])||sharedValues.some((name)=>record.material[name]!==fill.material[name])))return null;
  const source=records[0].meshInstance.mesh;
  let mesh=meshCache.get(source);
  if(mesh===undefined){mesh=mergeParts(device,records.map((record)=>record.meshInstance.mesh),ids);meshCache.set(source,mesh);}
  if(!mesh)return null;
  const material=prepare(fill.sourceMaterial.clone());
  material.name="aero/note_single_draw";
  material.setAttribute("aeroPartId",pc.SEMANTIC_ATTR8);
  const chunks=material.shaderChunks.glsl;
  chunks.set("litUserDeclarationVS",vertexDeclaration);chunks.set("litUserMainStartVS",vertexStart);
  chunks.set("diffusePS",diffuseChunk);chunks.set("emissivePS",emissiveChunk);chunks.set("glossPS",glossChunk);
  material.shaderChunksVersion=pc.CHUNKAPI_2_8;
  const node=records[0].meshInstance.node;
  if(records.some((record)=>record.meshInstance.node!==node))return null;
  const parts=records.map((record)=>new pc.MeshInstance(record.meshInstance.mesh,record.material,node));
  const meshInstance=new pc.MeshInstance(mesh,material,node);
  meshInstance.visible=false;
  component.meshInstances=[...parts,meshInstance];
  records.forEach((record,i)=>{record.meshInstance=parts[i];});
  // The orb has no white part; every uniform of the shared program still needs a value.
  for(const id of [0,1]){material.setParameter(`uAeroDiffuse${id}`,[0,0,0]);material.setParameter(`uAeroEmissive${id}`,[0,0,0]);material.setParameter(`uAeroGloss${id}`,0);}
  const note={meshInstance,material};
  syncSingleDrawNote(note,records);
  return note;
}

const linear=new pc.Color();
/** @param {import("playcanvas").Color} color */
function linearUniform(color){linear.linear(color);return new Float32Array([linear.r,linear.g,linear.b]);}

/**
 * Follow the parts after their appearance changed: show the merged draw only when every part is fully opaque.
 * @param {{meshInstance:any,material:any}} note @param {PartRecord[]} records
 */
export function syncSingleDrawNote(note,records){
  const single=records.every((record)=>record.material.blendType===pc.BLEND_NONE&&record.material.opacity===1&&record.material.depthWrite);
  note.meshInstance.visible=single;
  for(const record of records)record.meshInstance.visible=!single;
  if(!single)return;
  const material=note.material,fill=records[records.length-1].material;
  for(const record of records.slice(0,-1)){
    const id=partIds.get(record.name),part=record.material;
    material.setParameter(`uAeroDiffuse${id}`,linearUniform(part.diffuse));
    material.setParameter(`uAeroEmissive${id}`,linearUniform(part.emissive));
    material.setParameter(`uAeroGloss${id}`,part.gloss);
  }
  material.diffuse.copy(fill.diffuse);material.emissive.copy(fill.emissive);
  material.useLighting=fill.useLighting;material.cull=fill.cull;material.depthTest=fill.depthTest;
  material.update();
}
