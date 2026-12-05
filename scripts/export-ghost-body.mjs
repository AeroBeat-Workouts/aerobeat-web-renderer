#!/usr/bin/env node
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {ghostBodySurface,exportGhostBodyGlb} from '../src/ghost-body.js';

if(process.argv.length!==3){
  console.error('Usage: node scripts/export-ghost-body.mjs <outdir>');
  process.exitCode=1;
}else{
  const outdir=resolve(process.argv[2]);
  await mkdir(outdir,{recursive:true});
  const exports=[];
  for(const style of ['shader','particles']){
    const bytes=exportGhostBodyGlb(style),path=join(outdir,`${style}.glb`);
    await writeFile(path,bytes);
    exports.push({style,path,bytes:bytes.byteLength});
  }
  console.log(JSON.stringify({vertices:ghostBodySurface.positions.length/3,triangles:ghostBodySurface.indices.length/3,points:ghostBodySurface.points.positions.length/3,exports,effectPortability:'Geometry and skin only; custom runtime effects are not embedded.'},null,2));
}
