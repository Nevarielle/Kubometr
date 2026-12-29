// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
// Build-time only. Select exactly the same block resources the viewer uses
// when importing a client, then compress them together for the standalone UI.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {deflateRawSync}=require('node:zlib');
const {unzipSync,zipSync,strToU8}=require('fflate');
const {resourcePack}=require('./src/models.mjs');
const readJson=p=>JSON.parse(fs.readFileSync(p,'utf8'));
function findClient(){
  if(process.env.MC_JAR)return path.resolve(process.env.MC_JAR);
  const roots=[path.join(os.homedir(),'curseforge/minecraft/Install'),path.join(process.env.APPDATA||os.homedir(),'.minecraft')];
  const candidates=[];
  for(const root of roots){
    const dir=path.join(root,'versions');
    if(!fs.existsSync(dir))continue;
    for(const v of fs.readdirSync(dir)){
      if(!/^\d+\.\d+(?:\.\d+)?$/.test(v))continue;
      const file=path.join(dir,v,v+'.jar');
      if(fs.existsSync(file))candidates.push({file,v});
    }
  }
  candidates.sort((a,b)=>b.v.localeCompare(a.v,'en',{numeric:true}));
  if(!candidates.length)throw Error('For personal builds, set MC_JAR to a local Minecraft client JAR.');
  return candidates[0].file
}
function russian(jar,blocks){
  const descriptor=jar.replace(/\.jar$/i,'.json');
  let filename=process.env.MC_RU;
  if(!filename && descriptor!==jar && fs.existsSync(descriptor)){
    const id=readJson(descriptor).assetIndex?.id;
    const assets=path.resolve(path.dirname(jar),'../../assets');
    const index=path.join(assets,'indexes',id+'.json');
    if(id && fs.existsSync(index)){
      const hash=readJson(index).objects?.['minecraft/lang/ru_ru.json']?.hash;
      if(/^[a-f0-9]{40}$/.test(hash))filename=path.join(assets,'objects',hash.slice(0,2),hash);
    }
  }
  if(!filename || !fs.existsSync(filename))return {};
  const lang=readJson(filename);
  return Object.fromEntries(blocks.map(id=>'block.minecraft.'+id).filter(k=>typeof lang[k]==='string').map(k=>[k,lang[k]]))
}
function packClient(){
  const jar=findClient(),bytes=fs.readFileSync(jar);
  const info=unzipSync(bytes,{filter:f=>f.name==='version.json'})['version.json'];
  const version=info?JSON.parse(new TextDecoder().decode(info)).id:path.basename(jar,'.jar');
  const {files,names}=resourcePack(bytes);
  if(!names.length || !files['assets/minecraft/textures/block/stone_bricks.png'] ||
    !files['assets/minecraft/models/block/lantern.json'])throw Error('A complete Java Edition client with block models and textures is required.');
  const lang=russian(jar,names);
  const manifest=strToU8(JSON.stringify({version,lang}));
  // A single outer compression pass deduplicates paths and repeating model JSON.
  const zip=zipSync({...files,'kubometr.json':manifest},{level:0,mtime:new Date(2000,0,1)});
  const encoded=deflateRawSync(zip,{level:9}).toString('base64');
  console.log('Minecraft',version,'resources',Object.keys(files).length,'localized names',Object.keys(lang).length,'embedded bytes',encoded.length);
  return encoded
}
module.exports={findClient,packClient};
