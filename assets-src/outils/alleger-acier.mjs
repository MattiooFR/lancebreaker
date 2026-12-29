// Comme alleger.mjs, pour les armures : garde les tangentes et des normales plus fines. node alleger-acier.mjs reduire|fermer nom:triangles …
import {NodeIO} from '@gltf-transform/core'; import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {weld,simplify,dedup,prune,reorder,quantize,meshopt} from '@gltf-transform/functions'; import {MeshoptSimplifier,MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer'; import {mkdirSync} from 'node:fs'; import {dirname,join} from 'node:path'; import {fileURLToPath} from 'node:url';
const ici=dirname(fileURLToPath(import.meta.url)),P=join(ici,'../prepare'),S=join(ici,process.env.SORTIE??'../../public/modeles'); mkdirSync(S,{recursive:true}); await Promise.all([MeshoptSimplifier.ready,MeshoptEncoder.ready,MeshoptDecoder.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder}); const [mode,...L]=process.argv.slice(2);
const n=d=>d.getRoot().listMeshes().reduce((a,m)=>a+m.listPrimitives().reduce((b,p)=>b+p.getIndices().getCount()/3,0),0);
for(const a of L){ const [nom,t]=a.split(':');
  if(mode==='reduire'){ const d=await io.read(join(P,nom+'.glb')),n0=n(d); await d.transform(weld(),simplify({simplifier:MeshoptSimplifier,ratio:+t/n0,error:.004,lockBorder:false})); await io.write(join(P,nom+'-leger.glb'),d); console.log(nom,n0,'->',n(d)) }
  else { const d=await io.read(join(P,nom+'-leger.glb')); await d.transform(dedup(),prune({keepAttributes:true,keepLeaves:true}),reorder({encoder:MeshoptEncoder,target:'size'}),quantize({quantizePosition:16,quantizeNormal:12,quantizeTexcoord:14,quantizeWeight:8,quantizeColor:8}),meshopt({encoder:MeshoptEncoder,level:'medium'})); await io.write(join(S,nom+'.glb'),d); console.log(nom,n(d)) } }
