import { build } from 'esbuild';
import { readFile,writeFile,readdir,mkdir } from 'node:fs/promises';
import path from 'node:path';
const qa=process.argv.includes('--qa');
const license=await readFile('node_modules/three/LICENSE','utf8');
if(!qa)await writeFile('dist/THREE-LICENSE.txt',license);
await build({entryPoints:['src/game.js'],bundle:true,minify:true,format:'iife',target:'es2020',legalComments:'inline',define:{__DEVTEST__:String(qa)},outfile:qa?'../qa-game.js':'dist/game.js'});
const dest=process.argv.find(a=>a.startsWith('--standalone='));
if(dest){
 const target=dest.slice('--standalone='.length),root='dist',assets={};
 for(const f of await readdir(root+'/assets')){
 const bytes=await readFile(root+'/assets/'+f);assets[f]='data:'+(f.endsWith('.png')?'image/png':'model/gltf-binary')+';base64,'+bytes.toString('base64');}
 const js=await readFile(root+'/game.js','utf8');
 let html=await readFile(root+'/index.html','utf8');
 for(const match of [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)]){
  const css=await readFile(path.join(root,match[1]),'utf8');html=html.replace(match[0],()=>'<style>'+css+'</style>');
 }
 html=html.replace('<script src="game.js"></script>',()=>'<script>window.MOOR_ASSETS='+JSON.stringify(assets)+'</script><script>'+js.replace(/<\/script/gi,'<\\/script')+'</script>');
 html=html.replace('</head>',()=>'<script type="text/plain" id="three-license">'+license+'</script></head>');
 await mkdir(path.dirname(target),{recursive:true});await writeFile(target,html);
}
