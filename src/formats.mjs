// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
import {tr} from './language.mjs';
import {node,int,str,byteArray,compound,list,val,check,readNBT,writeNBT,gzip,inflate} from './nbt.mjs';
import {catalog,old} from './data.mjs';
import {convert,worldMinimum,cutEntities} from './convert.mjs';
const axes=['x','y','z'],zero=[0,0,0];
const plus=(a,b)=>a.map((n,i)=>n+b[i]),minus=(a,b)=>a.map((n,i)=>n-b[i]);
const vector=o=>axes.map(k=>val(o,k));
const putVec=a=>compound(Object.fromEntries(axes.map((k,i)=>[k,int(a[i])])));
export const volume=s=>s[0]*s[1]*s[2];
export const index=([x,y,z],s)=>x+s[0]*(z+s[2]*y);
export const coords=(i,s)=>[i%s[0],Math.floor(i/(s[0]*s[2])),Math.floor(i/s[0])%s[2]];
const validSize=s=>{
  check(s.every(n=>Number.isInteger(n)&&n>0&&n<=65535),tr('Некорректные размеры постройки.','Invalid schematic dimensions.'));
  const n=volume(s);check(n<=67108864,tr('Схема слишком большая. Предел по объёму — 67 млн ячеек, включая воздух.','The schematic exceeds 67 million cells, including air.'));return n;
};
export const air=name=>/^minecraft:(air|cave_air|void_air)$/.test(name);
export const short=name=>name.replace(/^minecraft:/,'');
export function state(name,props={}){
  if(!name.includes(':'))name='minecraft:'+name;
  const p=Object.keys(props).sort().map(k=>k+'='+props[k]);
  return {name,props,key:name+(p.length?'['+p.join(',')+']':''),empty:air(name)}
}
export function parseState(text){
  const m=/^([a-z0-9_.:/-]+)(?:\[(.*)\])?$/.exec(text.trim());
  check(m,tr('Непонятный ID блока. Например, minecraft:stone.','Invalid block ID. Try minecraft:stone.'));
  const p=Object.create(null);
  if(m[2])for(const part of m[2].split(',')){
    const pair=part.trim().split('=');
    check(pair.length===2 && pair.every(s=>/^[\w.:/-]+$/.test(s)),tr('Проверь свойства блока в квадратных скобках.','Check the block properties in brackets.'));
    p[pair[0]]=pair[1];
  }
  return state(m[1],p)
}
export function palette(){
  const ids=new Map(),entries=[];
  function add(s){
    const key=s.old??s.key;
    if(!ids.has(key)){check(entries.length<65536,tr('Палитра слишком большая.','The block palette is too large.'));ids.set(key,entries.length);entries.push(s)}
    return ids.get(key)
  }
  add({...state('air'),old:'0:0'});ids.set('minecraft:air',0);
  return {entries,add}
}
function legacy(key){
  const [id,data]=key.split(':');
  let text=old[key] || old[id+':0'] || 'legacy:block_'+id+'_'+data;
  // Legacy stair lookup tables lack neighbourhood information.
  const s=parseState(text);
  if(s.name.endsWith('_stairs'))text=state(s.name,{...s.props,shape:'straight'}).key;
  return {...parseState(text),old:key}
}
const legacyMap=new Map();
for(const [code,text] of Object.entries(old)){
  const name=text.split('[')[0];if(!legacyMap.has(name))legacyMap.set(name,code)
}
export function targetBlock(doc,text,source,keep=true){
  let to=parseState(text.trim().toLowerCase());
  if(doc.kind==='legacy'){
    if(/^\d+:\d+$/.test(text)){
      const [a,b]=text.split(':').map(Number);check(a<=4095 && b<=15,tr('Проверь числовой ID и метаданные MCEdit.','Check the MCEdit numeric ID and metadata.'));return legacy(text)
    }
    const same=doc.pal.entries.find(v=>v.key===to.key && v.old);
    const code=same?.old??legacyMap.get(to.name);
    check(code && (!Object.keys(to.props).length || same),tr('Для MCEdit укажи старый ID вида 35:14 или блок версии 1.12.','For MCEdit use a legacy ID like 35:14 or a block from version 1.12.'));
    return legacy(code)
  }
  const props=catalog[short(to.name)];
  if(!props) return to;
  const p={};
  for(const [k,allowed] of Object.entries(props)){
    p[k]=keep && allowed.includes(source.props[k])?source.props[k]:allowed[0];
  }
  for(const [k,v] of Object.entries(to.props)){
    check(props[k]?.includes(v) || doc.pal.entries.some(s=>s.key===to.key),tr('У блока ','Block ')+short(to.name)+tr(' нет свойства ',' does not support ')+k+'='+v+'.');
    p[k]=v
  }
  return state(to.name,p)
}
function readVar(bytes,n,lookup){
  check(bytes?.length>=n,tr('Массив блоков короче объёма схемы.','The block array is smaller than the schematic volume.'));
  const out=new Uint16Array(n);let p=0;
  for(let i=0;i<n;i++){
    let value=0,shift=0,c;
    do{check(p<bytes.length && shift<32,tr('Ошибка VarInt.','Invalid VarInt.'));c=bytes[p++];value|=(c&127)<<shift;shift+=7}while(c&128);
    const v=lookup?lookup[value]:value;
    check(v!==undefined && v>=0 && v<=65535,tr('В схеме неверный индекс палитры.','Invalid palette index.'));
    out[i]=v;
  }
  return out
}
function writeVar(grid){
  const b=new Uint8Array(grid.length*3);let j=0;
  for(let i=0;i<grid.length;i++){
    let v=grid[i];while(v>=128){b[j++]=(v&127)|128;v>>>=7}b[j++]=v
  }
  return byteArray(b.subarray(0,j))
}
// Values are packed continuously across signed, big-endian NBT longs, LSB first.
function unpack(bytes,n,lookup){
  const bits=Math.max(2,Math.ceil(Math.log2(lookup.length))),mask=(1<<bits)-1;
  check(bytes?.byteLength===Math.ceil(n*bits/64)*8,tr('Длина BlockStates не совпадает с размером региона.','BlockStates does not match the region size.'));
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const words=new Uint32Array(bytes.length/4+1),out=new Uint16Array(n);
  for(let i=0;i<words.length-1;i++)words[i]=d.getUint32((i^1)*4);
  for(let i=0,j=0;i<n;i++,j+=bits){
    const wi=j>>>5,lo=j&31;
    let v=words[wi]>>>lo;
    if(lo+bits>32)v|=words[wi+1]<<(32-lo);
    const id=lookup[v&mask];check(id!==undefined,tr('Повреждена палитра региона.','The region palette is corrupt.'));out[i]=id
  }
  return out
}
function pack(grid,k){
  const bits=Math.max(2,Math.ceil(Math.log2(k)));
  const words=new Uint32Array(Math.ceil(grid.length*bits/64)*2);
  for(let i=0,j=0;i<grid.length;i++,j+=bits){
    const wi=j>>>5,lo=j&31;words[wi]|=grid[i]<<lo;
    if(lo+bits>32)words[wi+1]|=grid[i]>>>(32-lo);
  }
  const d=new DataView(words.buffer);
  for(let i=0;i<words.length;i+=2){const a=words[i],b=words[i+1];d.setUint32(i*4,b);d.setUint32(i*4+4,a)}
  return node(12,new Uint8Array(words.buffer))
}
function localPalette(pal,src){
  const ids=new Int32Array(pal.entries.length).fill(-1),states=[pal.entries[0]],grid=new Uint16Array(src.length);
  ids[0]=0;
  for(let i=0;i<src.length;i++){
    const id=src[i];if(ids[id]<0){ids[id]=states.length;states.push(pal.entries[id])}
    grid[i]=ids[id];
  }
  return {states,grid}
}
function readLegacy(t,n,pal){
  const blocks=val(t,'Blocks'),data=val(t,'Data'),add=val(t,'AddBlocks');
  check(blocks?.length>=n && (!data||data.length>=n) && (!add||add.length*2>=n),tr('Повреждены Blocks или Data.','The Blocks or Data array is corrupt.'));
  const grid=new Uint16Array(n),ids=new Int32Array(65536).fill(-1);
  for(let i=0;i<n;i++){
    const hi=add?(add[i>>1]>>((i&1)*4))&15:0;
    const id=blocks[i]|hi<<8,m=(data?.[i]??0)&15,k=(id<<4)|m;
    if(ids[k]<0)ids[k]=pal.add(legacy(id+':'+m));
    grid[i]=ids[k]
  }
  return grid
}
function writeLegacy(t,grid,pal){
  const blocks=new Uint8Array(grid.length),data=new Uint8Array(grid.length),add=new Uint8Array(Math.ceil(grid.length/2));
  let high=false;
  const keys=pal.entries.map(s=>s.old?.split(':').map(Number));
  for(let i=0;i<grid.length;i++){
    const [id,m]=keys[grid[i]];blocks[i]=id;data[i]=m;
    if(id>255){high=true;add[i>>1]|=(id>>8)<<((i&1)*4)}
  }
  t.Blocks=byteArray(blocks);t.Data=byteArray(data);
  if(high)t.AddBlocks=byteArray(add);else delete t.AddBlocks
}
export function assemble(doc,regions){
  check(regions.length,tr('Нет ни одного региона в выделенной области.','No regions intersect the selection.'));
  const min=axes.map((_,a)=>Math.min(...regions.map(r=>r.min[a])));
  const size=min.map((m,a)=>Math.max(...regions.map(r=>r.min[a]+r.size[a]))-m);
  const n=validSize(size),pal=doc.pal.entries;
  let grid=regions[0].grid;
  if(regions.length>1){
    grid=new Uint16Array(n);
    for(const r of regions){
      const p=minus(r.min,min);let k=0;
      for(let y=0;y<r.size[1];y++)for(let z=0;z<r.size[2];z++){
        const start=index([p[0],p[1]+y,p[2]+z],size);
        for(let x=0;x<r.size[0];x++,k++)if(!pal[r.grid[k]].empty)grid[start+x]=r.grid[k];
      }
    }
  }
  const totals=new Uint32Array(size[1]),counts=new Uint32Array(pal.length);
  const low=size.slice(),high=[-1,-1,-1];let total=0;
  for(let y=0,i=0;y<size[1];y++)for(let z=0;z<size[2];z++){
    let x0=size[0],x1=-1;
    for(let x=0;x<size[0];x++,i++){
      const id=grid[i];if(!id || pal[id].empty)continue;
      x0=Math.min(x,x0);x1=x;counts[id]++;totals[y]++;total++
    }
    if(x1>=0){
      low[0]=Math.min(x0,low[0]);high[0]=Math.max(x1,high[0]);
      low[1]=Math.min(y,low[1]);high[1]=y;
      low[2]=Math.min(z,low[2]);high[2]=Math.max(z,high[2]);
    }
  }
  const bounds=total?[low,high]:[zero,size.map(n=>n-1)];
  return {...doc,regions,grid,min,size,counts,totals,total,bounds}
}
export async function decode(bytes,file){
  const {title,root}=readNBT(await inflate(bytes)),pal=palette(),regions=[];
  const nested=root.Schematic?.t===10,t=nested?root.Schematic.v:root;
  const version=val(t,'Version',0),dataVersion=val(t,'MinecraftDataVersion',val(t,'DataVersion',0));
  const doc={title,nested,file,pal,version,dataVersion,t,kind:'litematic'};
  if(t.Regions){
    let cells=0;
    for(const [name,reg] of Object.entries(t.Regions.v)){
      const o=reg.v,shape=vector(val(o,'Size')),size=shape.map(Math.abs),n=validSize(size);
      cells+=n;check(cells<=67108864 && regions.length<4096,tr('Суммарный размер регионов слишком велик.','The combined region size is too large.'));
      const min=vector(val(o,'Position')).map((p,i)=>p+Math.min(0,shape[i]+1));
      check(min.every(Number.isInteger));
      const lookup=val(o,'BlockStatePalette',[]).map(({v})=>{
        const props=Object.fromEntries(Object.entries(val(v,'Properties',{})).map(([k,c])=>[k,String(c.v)]));
        return pal.add(state(val(v,'Name'),props))
      });
      check(lookup.length,tr('Нет палитры блоков.','Missing block palette.'));
      const grid=unpack(val(o,'BlockStates'),n,lookup);
      regions.push({name,min,size,sign:shape.map(Math.sign),grid,o})
    }
  } else {
    check(t.Width && t.Height && t.Length,tr('Не найдены размеры. Поддерживаются .litematic, .schem и .schematic.','Missing dimensions. Supported extensions are .litematic, .schem and .schematic.'));
    const size=['Width','Height','Length'].map(k=>val(t,k)&65535),n=validSize(size);
    let grid,o=t;
    if(t.Blocks?.t===7){
      doc.kind='legacy';grid=readLegacy(t,n,pal)
    } else {
      doc.kind='schem';check([1,2,3].includes(version),tr('Неизвестная версия Sponge ','Unsupported Sponge version ')+version+'.');
      const v3=version===3;o=v3?val(t,'Blocks'):t;
      check(o?.Palette,tr('Схема без локальной палитры не поддерживается.','This schematic has no local palette.'));
      if(v3&&t.Entities)o={...o,Entities:t.Entities};
      const lookup=[];
      for(const [key,entry] of Object.entries(o.Palette.v)){
        check(Number.isInteger(entry.v) && entry.v>=0 && entry.v<=65535);
        lookup[entry.v]=pal.add(parseState(key))
      }
      grid=readVar(val(o,v3?'Data':'BlockData'),n,lookup)
    }
    const worldMin=doc.kind==='schem'&&version<3?worldMinimum(t,size):undefined;
    regions.push({min:zero,size,grid,o,worldMin})
  }
  doc.root=root;
  return assemble(doc,regions)
}
function writeLite(doc,t){
  const regions=Object.create(null);
  let total=0,cells=0;
  for(const r of doc.regions){
    const o={...r.o},shape=r.size.map((n,i)=>n*r.sign[i]);
    o.Size=putVec(shape);o.Position=putVec(r.min.map((p,i)=>p-Math.min(0,shape[i]+1)));
    const {states,grid}=localPalette(doc.pal,r.grid);
    o.BlockStatePalette=list(states.map(s=>{
      const c={Name:str(s.name)};
      if(Object.keys(s.props).length)c.Properties=compound(Object.fromEntries(Object.entries(s.props).map(([k,v])=>[k,str(v)])));
      return compound(c)
    }));
    for(let i=0;i<grid.length;i++)if(!states[grid[i]].empty)total++;
    cells+=grid.length;
    o.BlockStates=pack(grid,states.length);regions[r.name]=compound(o)
  }
  t.Regions=compound(regions);
  const meta={...val(t,'Metadata'),TotalBlocks:int(total),TotalVolume:int(cells),RegionCount:int(doc.regions.length),EnclosingSize:putVec(doc.size),TimeModified:node(4,BigInt(Date.now()))};
  delete meta.PreviewImageData;t.Metadata=compound(meta)
}
function cutArray(grid,size,from,to,Type=Uint16Array){
  const out=new Type(volume(to));let j=0;
  for(let y=0;y<to[1];y++)for(let z=0;z<to[2];z++){
    const i=index([from[0],from[1]+y,from[2]+z],size);
    out.set(grid.subarray(i,i+to[0]),j);j+=to[0]
  }
  return out
}
function writeSponge(doc,t){
  const r=doc.regions[0],v3=doc.kind==='schem' && doc.version===3,offset=doc.min;
  const size=['Width','Height','Length'].map(k=>t[k].v&65535);
  if(!v3)Object.assign(t,r.o);
  ['Width','Height','Length'].forEach((k,i)=>t[k]=node(2,doc.size[i]));
  if(doc.kind==='legacy')writeLegacy(t,r.grid,doc.pal);
  else{
    const o=v3?{...r.o}:t;
    const {states,grid}=localPalette(doc.pal,r.grid);
    o.Palette=compound(Object.fromEntries(states.map((s,i)=>[s.key,int(i)])));
    o[v3?'Data':'BlockData']=writeVar(grid);
    if(!v3)o.PaletteMax=int(states.length);
    else{
      if(o.Entities){t.Entities=o.Entities;delete o.Entities}
      t.Blocks=compound(o)
    }
  }
  if(size.every((n,i)=>n===doc.size[i]))return;
  if(t.Offset?.t===11)t.Offset=node(11,plus(Array.from(t.Offset.v),offset));
  if(t.Metadata)t.Metadata=compound({...t.Metadata.v});
  for(const meta of [t,t.Metadata?.v])if(meta)axes.forEach((k,i)=>{
    const key='WEOffset'+k.toUpperCase();if(meta[key])meta[key]=int(meta[key].v+offset[i])
  });
  if(v3 && t.Biomes?.v.Data){
    const b=t.Biomes.v,cells=readVar(b.Data.v,volume(size));
    t.Biomes=compound({...b,Data:writeVar(cutArray(cells,size,offset,doc.size))})
  }
  for(const key of ['BiomeData','Biomes'])if(t[key]?.t===7 || t[key]?.t===11){
    const b=t[key],s=[size[0],1,size[2]],from=[offset[0],0,offset[2]],to=[doc.size[0],1,doc.size[2]];
    const encoded=key==='BiomeData' && b.t===7;
    const a=encoded?readVar(b.v,volume(s)):b.v;check(a.length===volume(s),tr('Неизвестный формат биомов.','Unsupported biome format.'));
    const cropped=cutArray(a,s,from,to,a.constructor);
    t[key]=encoded?writeVar(cropped):node(b.t,cropped)
  }
}
export async function encode(doc,{name,originalBytes,format=doc.kind}={}){
  if(format!==doc.kind){doc=convert(doc,format,name);originalBytes=null}
  // A rename alone must not rebuild palettes, drop previews or touch entity NBT.
  if(originalBytes && (!name || name===val(val(doc.t,'Metadata'),'Name')))return originalBytes;
  const t={...doc.t};
  if(!originalBytes){
    if(doc.kind==='litematic')writeLite(doc,t);else writeSponge(doc,t);
  }
  if(name && doc.kind!=='legacy')t.Metadata=compound({...val(t,'Metadata'),Name:str(name)});
  return gzip(writeNBT({title:doc.title,root:doc.nested?{...doc.root,Schematic:compound(t)}:t}))
}
// Coordinates of block entities and ticks are local to the minimum region corner.
function updateExtra(r,from,size,changed){
  const o={...r.o};
  for(const key of ['TileEntities','BlockEntities','PendingBlockTicks','PendingFluidTicks']){
    const tag=o[key];if(!tag || tag.t!==9)continue;
    const a=[];
    for(const entry of tag.v){
      const e=entry.v,pos=e.Pos;
      let p=pos?.t===11?Array.from(pos.v):pos?.t===9?pos.v.map(x=>x.v):vector(e);
      if(p.length!==3 || !p.every(Number.isFinite)){a.push(entry);continue}
      const q=minus(p,from);
      if(q.some((n,i)=>n<0 || n>=size[i])){
        if(changed)a.push(entry);
        continue
      }
      if(changed?.(index(p,r.size)))continue;
      if(!from.some(Boolean)){a.push(entry);continue}
      const next={...e};
      if(pos?.t===11)next.Pos=node(11,q);
      else if(pos?.t===9)next.Pos=list(q.map(n=>node(pos.sub,n)),pos.sub);
      else axes.forEach((k,i)=>next[k]=node(e[k].t,q[i]));
      a.push(compound(next))
    }
    o[key]=list(a,tag.sub)
  }
  return o
}
export function crop(doc,lo,hi){
  check(lo.every((n,i)=>Number.isInteger(n)&&Number.isInteger(hi[i])&&n>=0&&n<=hi[i]&&hi[i]<doc.size[i]),tr('Проверь границы обрезки.','Check the crop bounds.'));
  const regions=[];
  for(const r of doc.regions){
    const rel=minus(r.min,doc.min);
    const from=lo.map((n,i)=>Math.max(0,n-rel[i])),size=hi.map((n,i)=>Math.min(n-rel[i]+1,r.size[i])-from[i]);
    if(size.some(n=>n<=0))continue;
    const cut={...r,min:plus(r.min,from),size,grid:cutArray(r.grid,r.size,from,size),o:updateExtra(r,from,size)};
    if(r.worldMin)cut.worldMin=plus(r.worldMin,from);
    if(r.o.Entities)cut.o.Entities=cutEntities(r.o.Entities,r,cut,from);
    regions.push(cut)
  }
  return assemble(doc,regions)
}
export function replace(doc,{name,text,keep=true,point,range,exact}){
  const ids=new Map();
  let count=0;
  const regions=doc.regions.map(r=>{
    const delta=minus(r.min,doc.min),grid=r.grid.slice();
    let start=0,end=grid.length;
    if(point){
      const q=minus(point,delta);if(q.some((n,i)=>n<0 || n>=r.size[i]))return r;
      start=index(q,r.size);end=start+1
    }else if(range){
      const plane=r.size[0]*r.size[2];
      start=Math.max(0,range[0]-delta[1])*plane;end=Math.min(r.size[1],range[1]+1-delta[1])*plane
    }
    let edits=0;
    for(let i=start;i<end;i++){
      const id=grid[i],s=doc.pal.entries[id];
      if(s.name!==name || (exact && exact!==s.key))continue;
      if(!ids.has(id))ids.set(id,doc.pal.add(targetBlock(doc,text,s,keep)));
      if(id!==ids.get(id)){grid[i]=ids.get(id);edits++}
    }
    if(!edits)return r;
    count+=edits;
    // Rotation and other same-block property edits preserve the block's inventory.
    return {...r,grid,o:updateExtra(r,zero,r.size,i=>r.grid[i]!==grid[i] &&
      doc.pal.entries[r.grid[i]].name!==doc.pal.entries[grid[i]].name)}
  });
  check(count,tr('Подходящих блоков нет или замена ничего не меняет.','No matching blocks or the replacement would have no effect.'));
  return {doc:assemble(doc,regions),count}
}
export function sample(file,size,grid,pal){
  const t={Version:int(6),SubVersion:int(1),MinecraftDataVersion:int(3953),Metadata:compound({Name:str(file.replace(/\.litematic$/,'')),Author:str(tr('Кубометр','Kubometr')),Description:str(''),TimeCreated:node(4,BigInt(Date.now()))})};
  const o={Entities:list(),TileEntities:list(),PendingBlockTicks:list(),PendingFluidTicks:list()};
  return assemble({title:'',kind:'litematic',version:6,dataVersion:3953,pal,file,t,demo:true},[{name:'House',size,grid,min:zero,sign:[1,1,1],o}])
}
