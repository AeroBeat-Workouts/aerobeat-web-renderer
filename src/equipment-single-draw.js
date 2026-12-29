// @ts-check
// One opaque draw per saber and glove model (aerobeat-web-assembly-cg4q6). The approved GLBs have one mesh piece per
// material. A fully opaque, not-swapping model draws one merged mesh whose per-vertex part id picks the texture, colours,
// alpha cutout, back-face culling and lighting each part's own material would have used. Anything else (mid-swap, faded,
// scene reflections) draws the authored parts.
// The parts are alpha blended with depth write, so the soft edge of a label depends on whether the engine drew it before or
// after the surface under it. The merged indices are kept in that same back-to-front order. Mirrored decal UVs are baked into the merged mesh.
//
// The merged material is a copy of the first part (saber hilt, glove body). Every later part is unlit.

import * as pc from "playcanvas";

/** @typedef {{meshInstance:any,material:any,name:string}} PartRecord */
/** @typedef {{meshInstance:any,material:any}} EquipmentSingleDraw */

const sharedValues=Object.freeze(["emissiveIntensity","opacity","blendType","depthWrite","depthTest","alphaToCoverage","opacityFadesSpecular"]);
const refusedMaps=Object.freeze(["normalMap","aoMap","specularMap","lightMap","heightMap"]);
const attributes=Object.freeze([pc.SEMANTIC_NORMAL,pc.SEMANTIC_POSITION,pc.SEMANTIC_TEXCOORD0].sort().join());

const linear=new pc.Color();
/** @param {import("playcanvas").Color} color */
function linearUniform(color){linear.linear(color);return new Float32Array([linear.r,linear.g,linear.b]);}
/** @param {number} part */
const isPart=(part)=>`abs(vAeroGear - ${part}.0) < 0.5`;

/** @param {import("playcanvas").StandardMaterial} material the part's material; its UV transform, or null when the maps disagree or rotate. */
function uvTransform(material){
  let found=null;
  for(const name of ["diffuseMap","opacityMap","emissiveMap"]){
    if(!material[name])continue;
    const tiling=material[`${name}Tiling`],offset=material[`${name}Offset`],next=[tiling.x,tiling.y,offset.x,offset.y];
    if(material[`${name}Rotation`]!==0||material[`${name}Uv`]!==0||found&&next.join()!==found.join())return null;
    found=next;
  }
  return found??[1,1,0,0];
}

/** @param {import("playcanvas").StandardMaterial[]} materials the parts' materials, first one the base */
function fits(materials){
  const base=materials[0];
  if(!materials.every((material)=>material instanceof pc.StandardMaterial)||!base.diffuseMap||!base.opacityMap||base.alphaTest>0)return false;
  if(uvTransform(base)?.join()!=="1,1,0,0")return false;
  const cutoff=materials.find((material)=>material.alphaTest>0)?.alphaTest;
  return materials.every((material,i)=>
    !refusedMaps.some((name)=>material[name])&&uvTransform(material)!==null&&
    sharedValues.every((name)=>material[name]===base[name])&&material.ambient.equals(base.ambient)&&
    (material.cull===pc.CULLFACE_NONE||material.cull===pc.CULLFACE_BACK)&&
    (material.alphaTest===0||material.alphaTest===cutoff&&material.opacityMap)&&(!material.opacityMap||material.opacityMapChannel==="a")&&
    (i===0||!material.useLighting)&&
    ["diffuseMap","emissiveMap"].every((name)=>!material[name]||material[name].encoding===base.diffuseMap.encoding&&material[`${name}Channel`]==="rgb"));
}

/** @param {import("playcanvas").GraphicsDevice} device @param {PartRecord[]} records */
function mergeParts(device,records){
  const positions=[],normals=[],uvs=[],indices=[],part=[],ranges=[];
  for(const [id,record] of records.entries()){
    const mesh=record.meshInstance.mesh;
    if(mesh.primitive[0].type!==pc.PRIMITIVE_TRIANGLES||mesh.skin||mesh.morph||mesh.vertexBuffer.format.elements.map((element)=>element.name).sort().join()!==attributes)return null;
    const p=[],n=[],uv=[],list=[],first=part.length,[tx,ty,ox,oy]=/** @type {number[]} */(uvTransform(record.material));
    mesh.getPositions(p);mesh.getNormals(n);mesh.getUvs(0,uv);mesh.getIndices(list);
    for(const value of p)positions.push(value);
    for(const value of n)normals.push(value);
    // The same arithmetic as PlayCanvas's UV transform rows.
    for(let i=0;i<uv.length;i+=2)uvs.push(uv[i]*tx+ox,uv[i+1]*ty+(1-ty-oy));
    ranges.push(Uint16Array.from(list,(vertex)=>first+vertex));
    for(const vertex of list)indices.push(first+vertex);
    for(let i=0;i<mesh.vertexBuffer.numVertices;i++)part.push(id);
  }
  const merged=new pc.Mesh(device);
  merged.setPositions(positions);merged.setNormals(normals);merged.setUvs(0,uvs);merged.setVertexStream(pc.SEMANTIC_ATTR8,part,1);merged.setIndices(indices);merged.update();
  return{mesh:merged,ranges};
}

/**
 * The engine's sort hook: put the parts' index ranges in the order it would draw the parts, and sort the whole model at
 * the glowing blade or glove body. Rewrites the index buffer only when that order changes; allocates nothing per frame.
 * @param {import("playcanvas").GraphicsDevice} device @param {import("playcanvas").Mesh} mesh @param {Uint16Array[]} ranges
 * @param {PartRecord[]} records @param {number} anchor
 */
function partSorter(device,mesh,ranges,records,anchor){
  const keys=new Float64Array(records.length),order=records.map((_,i)=>i),applied=order.slice();
  return(/** @type {unknown} */_,/** @type {import("playcanvas").Vec3} */position,/** @type {import("playcanvas").Vec3} */forward)=>{
    for(let i=0;i<records.length;i++){
      const centre=records[i].meshInstance.aabb.center;
      keys[i]=(centre.x-position.x)*forward.x+(centre.y-position.y)*forward.y+(centre.z-position.z)*forward.z;
      // Stable insertion sort, farthest first.
      let j=i;while(j>0&&keys[order[j-1]]<keys[i]){order[j]=order[j-1];j--;}order[j]=i;
    }
    let changed=false;for(let i=0;i<order.length;i++)if(order[i]!==applied[i]){changed=true;applied[i]=order[i];}
    if(changed){
      const buffer=mesh.indexBuffer[0];
      // Never edit the element binding of a vertex array the device still has bound.
      /** @type {{unbindVertexArray?:()=>void}} */(/** @type {unknown} */(device)).unbindVertexArray?.();
      const target=new Uint16Array(/** @type {ArrayBuffer} */(buffer.lock()));
      for(let i=0,offset=0;i<order.length;i++){target.set(ranges[order[i]],offset);offset+=ranges[order[i]].length;}
      buffer.unlock();
    }
    return keys[anchor];
  };
}

/** Install the per-part chunks. @param {import("playcanvas").StandardMaterial} material @param {import("playcanvas").StandardMaterial[]} materials */
function installParts(material,materials){
  // The glove body brings its own albedo (hand dye) and emission chunks.
  const bodyAlbedo=materials[0].shaderChunks.glsl.get("diffusePS"),bodyEmission=materials[0].shaderChunks.glsl.get("emissivePS");
  const textures=[],samplerOf=(texture)=>{let i=textures.indexOf(texture);if(i<0)i=textures.push(texture)-1;return i;};
  const parts=materials.map((source,i)=>({
    custom:i===0&&Boolean(bodyAlbedo),
    color:i===0&&bodyAlbedo||!source.diffuseMap?-1:samplerOf(source.diffuseMap),
    glow:i===0&&bodyEmission||!source.emissiveMap?-1:samplerOf(source.emissiveMap),
    alpha:source.opacityMap?samplerOf(source.opacityMap):-1,
    culled:source.cull===pc.CULLFACE_BACK
  }));
  const used=(key)=>[...new Set(parts.map((part)=>part[key]).filter((i)=>i>=0))];
  const fetch=(i,uv)=>`texture2DBias(uAeroMap${i}, ${uv}, textureBias)`;
  const decoded=(i)=>`\tvec3 aeroTexel${i} = {STD_DIFFUSE_TEXTURE_DECODE}(${fetch(i,"{STD_DIFFUSE_TEXTURE_UV}")}).rgb;\n`;
  // Every map is sampled for every part, then selected, so mip selection sees no branches.
  const culled=parts.flatMap((part,i)=>part.culled?[isPart(i)]:[]);
  const chunks=material.shaderChunks.glsl;
  chunks.set("litUserDeclarationVS","attribute float aeroGearPart;\nvarying float vAeroGear;\n");
  chunks.set("litUserMainStartVS","vAeroGear = aeroGearPart;\n");
  chunks.set("litUserDeclarationPS",["varying float vAeroGear;\n",...textures.map((_,i)=>`uniform sampler2D uAeroMap${i};\n`),
    ...parts.map((_,i)=>`uniform vec3 uAeroDiffuse${i};\nuniform vec3 uAeroEmissive${i};\n`)].join(""));
  // Runs in the forward and shadow passes: what CULLFACE_BACK did for the authored part.
  chunks.set("litUserMainStartPS",culled.length?`if (!gl_FrontFacing && (${culled.join(" || ")})) discard;\n`:"");
  chunks.set("opacityPS",`
uniform float material_opacity;
uniform float material_alphaDitherScale;
void getOpacity() {
${used("alpha").map((i)=>`\tfloat aeroAlpha${i} = ${fetch(i,"{STD_OPACITY_TEXTURE_UV}")}.a;\n`).join("")}	dAlpha = material_opacity;
${parts.flatMap((part,i)=>part.alpha<0?[]:[`\tif (${isPart(i)}) dAlpha *= aeroAlpha${part.alpha};\n`]).join("")}}
`);
  chunks.set("diffusePS",`
${bodyAlbedo?bodyAlbedo.replace("void getAlbedo()","void aeroBodyAlbedo()"):""}
void getAlbedo() {
${used("color").map(decoded).join("")}${bodyAlbedo?"\taeroBodyAlbedo();\n":""}${parts.map((part,i)=>part.custom?"":`\tif (${isPart(i)}) dAlbedo = uAeroDiffuse${i}${part.color<0?"":` * aeroTexel${part.color}`};\n`).join("")}}
`);
  chunks.set("emissivePS",`
uniform float material_emissiveIntensity;
void getEmission() {
${used("glow").map((i)=>`\tvec3 aeroGlow${i} = {STD_DIFFUSE_TEXTURE_DECODE}(${fetch(i,"{STD_DIFFUSE_TEXTURE_UV}")}).rgb;\n`).join("")}	dEmission = vec3(0.0);
${parts.map((part,i)=>i===0&&bodyEmission?`\tif (${isPart(0)}) dEmission = aeroTrimGlow;\n`
    :`\tif (${isPart(i)}) dEmission = uAeroEmissive${i} * material_emissiveIntensity${part.glow<0?"":` * aeroGlow${part.glow}`};\n`).join("")}}
`);
  // A lit base (the glove body) shares the draw with unlit labels: give those the unlit result (albedo x ambient + glow).
  chunks.set("litUserMainEndPS",materials[0].useLighting?`
#if !defined(SHADOW_PASS) && !defined(PICK_PASS) && !defined(PREPASS_PASS)
if (vAeroGear > 0.5) {
  gl_FragColor.rgb = gammaCorrectOutput(toneMap(addFog(dAlbedo * (light_globalAmbient * material_ambient) + dEmission)));
  gl_FragColor.a = dAlpha;
}
#endif
`:"");
  material.shaderChunksVersion=pc.CHUNKAPI_2_8;
  textures.forEach((texture,i)=>material.setParameter(`uAeroMap${i}`,texture));
}

/**
 * Add the merged draw to a pooled equipment entity, as a child that shares the parts' node. Null when the model does not
 * fit, which leaves the authored parts in charge. Its mesh goes with the child's render component.
 * @param {import("playcanvas").GraphicsDevice|undefined} device @param {import("playcanvas").AppBase} app
 * @param {import("playcanvas").Entity} entity @param {PartRecord[]} records @param {(material:any)=>any} prepare
 * @returns {EquipmentSingleDraw|null}
 */
export function createEquipmentSingleDraw(device,app,entity,records,prepare){
  const components=/** @type {import("playcanvas").RenderComponent[]} */(entity.findComponents?.("render")??[]),component=components[0];
  if(!device||components.length!==1||records.length<2||component.meshInstances.length!==records.length)return null;
  const materials=records.map((record)=>record.material),node=records[0].meshInstance.node;
  if(records.some((record)=>record.meshInstance.node!==node||!record.meshInstance.mesh?.vertexBuffer)||!fits(materials))return null;
  const merged=mergeParts(device,records);
  if(!merged)return null;
  const{mesh,ranges}=merged;
  const material=prepare(materials[0].clone());
  material.name="aero/equipment_single_draw";
  material.setAttribute("aeroGearPart",pc.SEMANTIC_ATTR8);
  material.cull=pc.CULLFACE_NONE;
  material.alphaTest=materials.find((source)=>source.alphaTest>0)?.alphaTest??0;
  installParts(material,materials);
  const meshInstance=new pc.MeshInstance(mesh,material,node);
  meshInstance.visible=false;
  meshInstance.calculateSortDistance=partSorter(device,mesh,ranges,records,Math.max(0,records.findIndex((record)=>record.name==="mat/saber_blade")));
  const child=new pc.Entity("equipment-single-draw",app);
  child.addComponent("render",{layers:component.layers.slice(),castShadows:component.castShadows,receiveShadows:component.receiveShadows});
  /** @type {import("playcanvas").RenderComponent} */(child.render).meshInstances=[meshInstance];
  entity.addChild(child);
  return{meshInstance,material};
}

/** Copy the parts' appearance into the merged material. Call only after a part material changed. @param {EquipmentSingleDraw} single @param {PartRecord[]} records */
export function syncEquipmentSingleDraw(single,records){
  const material=single.material,base=records[0].material;
  records.forEach((record,i)=>{
    material.setParameter(`uAeroDiffuse${i}`,linearUniform(record.material.diffuse));
    material.setParameter(`uAeroEmissive${i}`,linearUniform(record.material.emissive));
  });
  const dye=base.getParameter("uAeroGloveDye");
  if(dye)material.setParameter("uAeroGloveDye",dye.data);
  material.blendType=base.blendType;material.depthWrite=base.depthWrite;material.opacity=base.opacity;
  material.diffuse.copy(base.diffuse);material.useLighting=base.useLighting;
  material.update();
}

/**
 * Show the merged draw or the authored parts; never both. Allocation free.
 * @param {EquipmentSingleDraw} single @param {PartRecord[]} records @param {import("playcanvas").Scene} scene @param {boolean} swapping per-part overrides are live
 */
export function showEquipmentSingleDraw(single,records,scene,swapping){
  // Scene reflections would reach each part through its own metalness and gloss.
  let merged=!swapping&&!scene.envAtlas&&!scene.skybox;
  for(let i=0;merged&&i<records.length;i++){const material=records[i].material;merged=material.opacity===1&&material.depthWrite&&material.blendType===single.material.blendType;}
  single.meshInstance.visible=merged;
  for(let i=0;i<records.length;i++)records[i].meshInstance.visible=!merged;
}
