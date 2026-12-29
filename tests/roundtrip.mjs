// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {decode,encode,crop,replace,index,coords} from '../src/formats.mjs';
import {readNBT,writeNBT,str} from '../src/nbt.mjs';
const ru='Склад 🌲\0 сеть';
assert.equal(readNBT(writeNBT({title:ru,root:{name:str(ru)}})).root.name.v,ru);
const dir=process.env.SCHEMS||path.resolve('tests/fixtures');
const files=['warehouse.litematic','town.schem'].map(x=>path.join(dir,x));
files.push(...process.argv.slice(2));
fs.mkdirSync('results',{recursive:true});
function checkEq(a,b){
  assert.deepEqual(a.size,b.size);assert.equal(a.total,b.total);
  const keys=d=>d.pal.entries.map(s=>s.old && d.kind==='legacy'?s.old:s.key);
  const ka=keys(a),kb=keys(b);
  for(let i=0;i<a.grid.length;i++)if(ka[a.grid[i]]!==kb[b.grid[i]])throw Error(i+' '+ka[a.grid[i]]+' != '+kb[b.grid[i]]);
}
for(const [n,file] of files.entries()){
  const originalBytes=fs.readFileSync(file),d=await decode(originalBytes,path.basename(file));
  console.log(d.file,d.kind,d.version,d.size,d.total,d.bounds);
  const round=async (doc,key)=>{
    const bytes=await encode(doc);checkEq(doc,await decode(bytes,file));
    if(n<2)fs.writeFileSync('results/'+key+path.extname(file),bytes);
  };
  await round(d,'full');
  if(d.kind!=='legacy'){
    const format=d.kind==='schem'?'litematic':'schem';
    const converted=await decode(await encode(d,{format,originalBytes}),'copy.'+format);
    assert.equal(converted.kind,format);checkEq(d,converted);
    const restored=await decode(await encode(converted,{format:d.kind}),d.file);
    checkEq(d,restored);
    console.log('Converted both ways',d.grid.length,'cells including air')
  }
  const lo=[1,1,2],hi=d.size.map(x=>x-3);
  const cut=crop(d,lo,hi);
  for(let i=0;i<cut.grid.length;i+=17)assert.equal(cut.grid[i],d.grid[index(coords(i,cut.size).map((v,a)=>v+lo[a]),d.size)]);
  await round(cut,'cut');
  const s=d.pal.entries[d.counts.indexOf(Math.max(...d.counts))];
  const alt=s.name==='minecraft:stone'?'minecraft:bricks':'minecraft:stone';
  const res=replace(d,{name:s.name,text:alt});
  await round(res.doc,'changed');
  if(n===0){
    assert.equal(d.total,2695);assert.equal(d.regions[0].o.TileEntities.v.length,84);
    for(const e of cut.regions[0].o.TileEntities.v){
      const p=['x','y','z'].map(k=>e.v[k].v);
      assert.equal(cut.pal.entries[cut.grid[index(p,cut.size)]].name,e.v.id.v)
    }
    const clear=replace(d,{name:'minecraft:barrel',text:'air'});
    assert.equal(clear.count,78);assert.equal(clear.doc.regions[0].o.TileEntities.v.length,6);await round(clear.doc,'nobarrels');
    console.log('TE after crop',cut.regions[0].o.TileEntities.v.length)
  }
  if(n===1)assert.equal(d.total,38074);
  console.log('OK, replaced',res.count,s.name,'cut',cut.total);
}
