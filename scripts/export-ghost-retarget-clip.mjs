// Export genuine recorded-retarget motion for a layered body as per-frame glTF
// node-local joint rotations (absolute, parent space, keyed by joint name) plus
// root placement, for Blender authoring previews. Same actor path as the game.
// Usage: node scripts/export-ghost-retarget-clip.mjs BODY.glb RECORDING.json OUT.json [step=1]
import {readFileSync,writeFileSync} from 'node:fs';import * as pc from 'playcanvas';
import {GhostActor,normalizeGhostFrame} from '../src/ghost-actor.js';
const [bodyPath,recPath,out,stepArg]=process.argv.slice(2),step=Number(stepArg??1);
const canvas={width:64,height:64,style:{},addEventListener(){},removeEventListener(){},getBoundingClientRect:()=>({left:0,top:0,width:64,height:64})};
const device=new pc.NullGraphicsDevice(canvas,{}),app=new pc.AppBase(canvas),o=new pc.AppOptions();o.graphicsDevice=device;o.componentSystems=[pc.RenderComponentSystem];app.init(o);
const rec=JSON.parse(readFileSync(recPath,'utf8')),actor=new GhostActor();
actor.setFrame(app,app.root,normalizeGhostFrame(rec.frames.find(f=>f.frame).frame));actor.setLayeredBody(readFileSync(bodyPath),[]);
const rig=actor.surface.standardRig,names=rig.names,frames=[];
for(let i=0;i<rec.frames.length;i+=step){const f=rec.frames[i];if(!f.frame)continue;
  actor.setFrame(app,app.root,normalizeGhostFrame(f.frame));actor.setEffectTime(f.songMs);
  const r=actor.body.retarget,rot={};
  names.forEach((n,j)=>{const node=rig.jointNodes[j],q=r.rotations[node];
    const m=new pc.Mat4().set(Array.from(rig.localMatrices.subarray(node*16,node*16+16))),rest=new pc.Quat().setFromMat4(m);
    const v=q??[rest.x,rest.y,rest.z,rest.w];rot[n]=v.map(x=>+x.toFixed(6));});
  frames.push({songMs:f.songMs,mode:f.frame.mode,rootTranslation:r.rootTranslation.map(x=>+x.toFixed(6)),scale:+r.scale.toFixed(6),rotations:rot});}
writeFileSync(out,JSON.stringify({schema:'aerobeat/ghost-retarget-clip',version:1,body:bodyPath.split('/').pop(),recording:rec.source,fps:(rec.fps??30)/step,
  conventions:'glTF +Y up, facing -Z, body world units. rotations = absolute node-local quaternions [x,y,z,w] in parent space (unlisted nodes keep rest). Placement: posed point = rootTranslation + scale * skinned palette-space point; applied on the body root, not the joints.',joints:names,frames}));
console.log(out,frames.length,'frames');
