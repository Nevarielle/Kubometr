// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
import {tr} from './language.mjs';
import {node,int,str,compound,list,val,check} from './nbt.mjs';

const axes=['x','y','z'];
const vector=o=>axes.map(k=>val(o,k));
const pos=a=>list(a.map(x=>node(6,x)),6);
const plus=(a,b)=>a.map((n,i)=>n+b[i]);
const minus=(a,b)=>a.map((n,i)=>n-b[i]);
const inside=(p,size)=>p.every((n,i)=>n>=0&&n<size[i]);
const stamp=()=>node(4,BigInt(Date.now()));

function coordinates(e){
  const tag=e.Pos;
  if(tag?.t===11)return Array.from(tag.v);
  if(tag?.t===9)return tag.v.map(c=>c.v);
  return vector(e)
}
function checkedPosition(e){
  const a=coordinates(e);
  check(a.length===3&&a.every(Number.isFinite),tr('У объекта в схеме отсутствуют координаты.','An object is missing its coordinates.'));
  return a
}
function identifier(e){
  const id=val(e,'Id',val(e,'id'));
  check(typeof id==='string'&&id.length,tr('У объекта в схеме нет идентификатора.','An object is missing its ID.'));
  return str(id)
}
// WorldEdit v2 stores entity positions in world space, while v3 is relative.
// Other v2 writers can already use local coordinates.
export function worldMinimum(t,size){
  const min=Array.from(val(t,'Offset',[])),entities=val(t,'Entities',[]);
  if(min.length!==3||!min.some(Boolean)||!entities.length)return;
  let local=0,absolute=0;
  for(const {v} of entities){
    const p=coordinates(v);
    if(inside(p,size))local++;
    if(inside(minus(p,min),size))absolute++
  }
  if(absolute>local||absolute===local&&t.Metadata?.v.WEOffsetX)return min
}
export function entityOrigin(r){
  if(r.worldMin)return r.worldMin.map(x=>-x);
  // Litematica entities use the first signed corner, block entities use the minimum.
  return r.size.map((n,i)=>r.sign?.[i]<0?n-1:0)
}
function shiftAttachments(e,delta){
  const data={...e};
  for(let a=0;a<3;a++){
    const field='Tile'+axes[a].toUpperCase();
    if(e[field])data[field]=int(e[field].v+delta[a])
  }
  if(e.block_pos?.t===11 && e.block_pos.v.length===3)data.block_pos=node(11,plus(Array.from(e.block_pos.v),delta));
  return data
}
export function cutEntities(tag,oldRegion,newRegion,from){
  const result=[],base=entityOrigin(oldRegion),delta=minus(minus(base,from),entityOrigin(newRegion));
  for(const entry of tag.v){
    const e=entry.v,p=checkedPosition(e);
    if(!inside(minus(plus(p,base),from),newRegion.size))continue;
    if(!delta.some(Boolean)){result.push(entry);continue}
    const next=shiftAttachments(e,delta);
    if(e.Data?.t===10)next.Data=compound(shiftAttachments(e.Data.v,delta));
    next.Pos=pos(plus(p,delta));
    result.push(compound(next))
  }
  return list(result,tag.sub)
}
function offsetFor(doc){
  const meta=doc.t.Metadata?.v,keys=['WEOffsetX','WEOffsetY','WEOffsetZ'];
  const we=keys.map(k=>val(meta,k));
  const offset=doc.version<3&&we.every(Number.isInteger)?we:Array.from(val(doc.t,'Offset',[0,0,0]));
  check(offset.length===3&&offset.every(Number.isInteger),tr('Некорректная точка вставки схемы.','The schematic has an invalid paste origin.'));
  return plus(offset,doc.min)
}
function toLite(doc,title,meta){
  const r=doc.regions[0],v3=doc.version===3;
  const convert=(e,block)=>{
    const p=checkedPosition(e),data=v3?{...val(e,'Data',{})}:{...e};
    if(!v3){delete data.Id;delete data.Pos}
    data.id=identifier(e);
    if(block){
      check(p.every(Number.isInteger)&&inside(p,r.size),tr('Координаты блока с данными вне схемы.','A block entity is outside the schematic.'));
      axes.forEach((k,i)=>data[k]=int(p[i]))
    }else{
      const delta=entityOrigin(r);
      data.Pos=pos(plus(p,delta));
      return compound(shiftAttachments(data,delta))
    }
    return compound(data)
  };
  const format=doc.dataVersion>3700?7:6;
  const metadata={Name:str(title),Author:meta.Author??str(''),Description:meta.Description??str(''),
    TimeCreated:meta.Date?.t===4?meta.Date:stamp()};
  const t={Version:int(format),SubVersion:int(1),MinecraftDataVersion:int(doc.dataVersion||1631),Metadata:compound(metadata)};
  const o={
    TileEntities:list(val(r.o,'BlockEntities',val(r.o,'TileEntities',[])).map(({v})=>convert(v,true))),
    Entities:list(val(r.o,'Entities',[]).map(({v})=>convert(v,false))),
    PendingBlockTicks:list(),PendingFluidTicks:list()
  };
  const region={name:title,min:offsetFor(doc),sign:[1,1,1],size:doc.size,grid:doc.grid,o};
  return {...doc,kind:'litematic',version:format,title:'',t,nested:false,min:region.min,regions:[region]}
}
function toSponge(doc,title,meta){
  const tiles=new Map(),actors=[],[w,h,l]=doc.size;
  for(const r of doc.regions){
    const shift=minus(r.min,doc.min),entityShift=plus(shift,entityOrigin(r));
    for(const {v:e} of val(r.o,'TileEntities',[])){
      const p=checkedPosition(e),q=plus(p,shift);
      check(p.every(Number.isInteger)&&inside(p,r.size),tr('Координаты блока с данными вне региона.','A block entity is outside its region.'));
      const i=q[0]+w*(q[2]+q[1]*l),local=p[0]+r.size[0]*(p[2]+p[1]*r.size[2]);
      // Resolve overlapping regions just as the viewport resolves blocks.
      if(r.grid[local]!==doc.grid[i])continue;
      const data={...e};delete data.id;delete data.x;delete data.y;delete data.z;
      tiles.set(i,compound({Id:identifier(e),Pos:node(11,q),Data:compound(data)}))
    }
    for(const {v:e} of val(r.o,'Entities',[])){
      const data=shiftAttachments(e,entityShift);
      delete data.id;delete data.Pos;
      data.Rotation??=list([node(5,0),node(5,0)],5);
      actors.push(compound({Id:identifier(e),Pos:pos(plus(checkedPosition(e),entityShift)),Data:compound(data)}))
    }
  }
  const metadata={Name:str(title),Date:stamp()};
  if(meta.Author)metadata.Author=meta.Author;
  if(meta.Description)metadata.Description=meta.Description;
  const t={Version:int(3),DataVersion:int(doc.dataVersion||1631),Width:node(2,w),Height:node(2,h),Length:node(2,l),
    Offset:node(11,doc.min),Metadata:compound(metadata),Entities:list(actors)};
  const region={size:doc.size,min:[0,0,0],grid:doc.grid,o:{BlockEntities:list([...tiles.values()])}};
  return {...doc,kind:'schem',version:3,root:{},title:'',t,nested:true,min:region.min,regions:[region]}
}
export function conversionNotes(doc,target){
  if(doc.kind===target)return '';
  const notes=[];
  if(doc.regions.length>1)notes.push(tr('Регионы объединятся в один объём, как в 3D. Промежутки заполнятся воздухом.','Regions will merge into one volume as shown in 3D. Gaps will become air.'));
  if(doc.regions.some(r=>['PendingBlockTicks','PendingFluidTicks'].some(k=>r.o[k]?.v?.length)))
    notes.push(tr('Запланированные обновления блоков и жидкостей не переносятся.','Scheduled block and fluid updates will be omitted.'));
  if(doc.t.Biomes||doc.t.BiomeData)notes.push(tr('В Litematica не переносятся биомы.','Litematica copies omit biomes.'));
  if(!doc.dataVersion)notes.push(tr('Версия игры не записана. Для копии будет указана Java 1.13.2.','The game version is missing. The copy will use Java 1.13.2.'));
  return notes.join(' ')
}
export function convert(doc,target,name){
  check(['schem','litematic'].includes(doc.kind)&&['schem','litematic'].includes(target),tr('Для MCEdit доступна копия в исходном формате.','MCEdit files can only be copied in their original format.'));
  const meta=val(doc.t,'Metadata',{}),title=name||val(meta,'Name')||doc.file.replace(/\.[^.]+$/,'')||tr('Кубометр','Kubometr');
  return target==='schem'?toSponge(doc,title,meta):toLite(doc,title,meta)
}
