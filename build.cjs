// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
const fs=require('fs'),esbuild=require('esbuild');
const {packClient}=require('./assets.cjs');
const bundle=name=>esbuild.buildSync({entryPoints:['src/'+name+'.mjs'],bundle:true,minify:true,write:false,target:'es2022',legalComments:'inline',charset:'utf8'}).outputFiles[0].text.replace(/<\/script/ig,'<\\/script');
const js=bundle('app'),worker=bundle('preview-worker');
const personal=process.argv.includes('--personal'),dir=personal?'dist/personal':'dist';
const licenses=['NOTICE','LICENSE','THIRD-PARTY.txt'].map(n=>fs.readFileSync(n,'utf8')).join('\n\n');
const html=fs.readFileSync('src/index.html','utf8')
  .replace('/*CSS*/',()=>fs.readFileSync('src/style.css','utf8'))
  .replace('/*CLIENT*/',()=>personal?packClient():'portable')
  .replace('/*LICENSES*/',()=>licenses.replaceAll('&','&amp;').replaceAll('<','&lt;'))
  .replace('/*WORKER*/',()=>worker)
  .replace('/*JS*/',()=>js);
fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(dir+'/Kubometr.html',html);
console.log('HTML',Buffer.byteLength(html));
