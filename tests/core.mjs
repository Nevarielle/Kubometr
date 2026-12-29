// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
import assert from 'node:assert/strict';
import {demo} from '../src/demo.mjs';
import {assemble,crop,decode,encode,index,replace,sample,palette,state} from '../src/formats.mjs';
import {readNBT,writeNBT,int,list,compound,str,node,byteArray} from '../src/nbt.mjs';
import {test} from 'node:test';
import {conversionNotes} from '../src/convert.mjs';
test('Changing only the embedded title keeps previews, palettes, unknown tags and the input',async()=>{
  const d=demo(),original=await decode(await encode(d),d.file);
  original.t.Metadata.v.PreviewImageData=node(11,Int32Array.of(111,222));
  original.t.Metadata.v.CustomKey=str('sample');
  const raw=writeNBT({title:original.title,root:original.root});
  const input=await decode(raw,d.file);
  const bytes=await encode(input,{originalBytes:raw,name:'Крепость №4'});
  const renamed=await decode(bytes,'Крепость №4.litematic');
  assert.equal(renamed.t.Metadata.v.Name.v,'Крепость №4');
  assert.equal(input.t.Metadata.v.Name.v,'Дом у пруда');
  renamed.t.Metadata.v.Name=input.t.Metadata.v.Name;
  assert.deepEqual(renamed.root,input.root);
  assert.deepEqual(await encode(input,{originalBytes:raw}),raw)
});
test('Mixed UTF, Cyrillic labels, NUL, signed long and nested tag types',()=>{
  const text='🌲 Склад с деревом\0';
  const doc={title:text,root:{x:str(text),L:node(4,-0x7000000000000000n),items:list([compound({id:str('minecraft:glass'),count:int(103)})])}};
  const read=readNBT(writeNBT(doc));
  assert.equal(read.title,text);assert.equal(read.root.x.v,text);assert.equal(read.root.L.v,doc.root.L.v);
  assert.equal(read.root.items.v[0].v.count.v,103)
});
test('Bit fields crossing long boundaries, two regions with opposite directions, crop and rebase',async()=>{
  const pal=palette(),size=[27,3,7],grid=new Uint16Array(567);
  for(let i=0;i<grid.length;i++)grid[i]=pal.add(state('custom:clay_'+i));
  const first=sample('multi.litematic',size,grid,pal),r=first.regions[0];
  const d=assemble(first,[{...r,min:[-3,1,0],sign:[-1,1,-1]},{...r,name:'Second',min:[26,1,0]}]);
  const cut=crop(d,[1,1,2],[53,2,5]);
  const after=await decode(await encode(cut),d.file);
  assert.deepEqual(after.min,[-2,2,2]);assert.deepEqual(after.size,[53,2,4]);assert.equal(after.regions.length,2);
  assert.deepEqual(after.regions[0].sign,[-1,1,-1]);
  for(let z=0;z<4;z++)for(let x=0;x<53;x++)for(let y=0;y<2;y++){
    const v=after.grid[index([x,y,z],after.size)];
    const expected=d.grid[index([x+1,y+1,z+2],d.size)];
    assert.equal(after.pal.entries[v].key,pal.entries[expected].key)
  }
});
test('Keep facing when swapping stairs, preserve independent immutable snapshots',async()=>{
  const base=demo();
  const next=replace(base,{name:'minecraft:stone_brick_stairs',text:'oak_stairs'});
  assert.equal(next.count,3);
  const p=index([11,3,17],base.size);
  assert.equal(base.pal.entries[base.grid[p]].name,'minecraft:stone_brick_stairs');
  const doc=await decode(await encode(next.doc),base.file);
  const result=doc.pal.entries[doc.grid[p]];
  assert.equal(result.name,'minecraft:oak_stairs');assert.equal(result.props.facing,'north')
});
test('Replacing barrel facing keeps inventory, changing block type removes it',async()=>{
  const pal=palette(),barrel=pal.add(state('barrel',{facing:'up',open:'false'}));
  const doc=sample('inv.litematic',[1,1,1],Uint16Array.of(barrel),pal);
  doc.regions[0].o.TileEntities=list([compound({x:int(0),y:int(0),z:int(0),id:str('minecraft:barrel'),Items:list([compound({id:str('minecraft:diamond')})])})]);
  const rotated=replace(doc,{name:'minecraft:barrel',text:'barrel[facing=west]'}).doc;
  const copy=await decode(await encode(rotated),doc.file);
  assert.equal(copy.regions[0].o.TileEntities.v[0].v.Items.v[0].v.id.v,'minecraft:diamond');
  assert.equal(replace(copy,{name:'minecraft:barrel',text:'air'}).doc.regions[0].o.TileEntities.v.length,0);
});
test('Sponge v3: variable-width states and 3D biome data after crop',async()=>{
  const tag=compound({Width:node(2,3),Height:node(2,1),Length:node(2,1),Version:int(3),DataVersion:int(3953),
    Blocks:compound({Palette:compound({'minecraft:stone':int(129),'minecraft:air':int(0)}),Data:byteArray(Uint8Array.of(0,129,1,0))}),
    Biomes:compound({Palette:compound({'minecraft:plains':int(0),'minecraft:taiga':int(1)}),Data:byteArray(Uint8Array.of(0,1,0))})});
  const inDoc=await decode(writeNBT({title:'',root:{Schematic:tag}}),'bio.schem');
  assert.match(conversionNotes(inDoc,'litematic'),/биомы/);
  assert.equal(conversionNotes(inDoc,'schem'),'');
  const out=await decode(await encode(crop(inDoc,[1,0,0],[2,0,0])),'bio.schem');
  assert.deepEqual([...out.t.Biomes.v.Data.v],[1,0]);assert.equal(out.total,1);assert.equal(out.pal.entries[out.grid[0]].name,'minecraft:stone')
});
test('Legacy AddBlocks: unknown IDs above 255 survive a crop, including odd length',async()=>{
  const root={Width:node(2,4),Height:node(2,1),Length:node(2,1),Blocks:byteArray(Uint8Array.of(5,17,9,21)),Data:byteArray(Uint8Array.of(0,1,2,3)),AddBlocks:byteArray(Uint8Array.of(0x21,0xa3))};
  const d=await decode(writeNBT({title:'Schematic',root}),'old.schematic');
  await assert.rejects(()=>encode(d,{format:'schem'}),/MCEdit/);
  const re=await decode(await encode(crop(d,[1,0,0],[3,0,0])),d.file);
  assert.deepEqual([...re.t.AddBlocks.v],[0x32,10]);assert.deepEqual([...re.t.Data.v],[1,2,3]);
  assert.equal(re.pal.entries[re.grid[2]].old,'2581:3')
});
test('Invalid input rejected before editing',async()=>{
  await assert.rejects(()=>decode(Uint8Array.of(1,2,3,4),'broken.schem'));
  await assert.rejects(()=>decode(Uint8Array.of(10,0,0,12,0),'small.schem'));
  assert.throws(()=>crop(demo(),[-1,0,0],[1,1,1]))
});
const posTag=(...a)=>list(a.map(v=>node(6,v)),6);
test('Negative corners, split regions, contents and actors survive conversion via Sponge v3',async()=>{
  const pal=palette(),barrel=pal.add(state('barrel',{facing:'north',open:'false'}));
  const base=sample('Два.litematic',[4,1,1],Uint16Array.of(0,barrel,0,0),pal);
  const r=base.regions[0];
  const box=compound({id:str('minecraft:barrel'),x:int(1),y:int(0),z:int(0),Items:list([compound({id:str('minecraft:diamond'),count:int(17)})])});
  const actor=compound({id:str('minecraft:armor_stand'),Pos:posTag(-1.75,0,.5),Invisible:node(1,1)});
  const d=assemble(base,[{...r,name:'А',sign:[-1,1,1],min:[-8,2,3],o:{...r.o,TileEntities:list([box]),Entities:list([actor])}},
    {...r,name:'Б',min:[1,2,3],o:{...r.o,TileEntities:list([box]),PendingBlockTicks:list([compound({x:int(1),y:int(0),z:int(0)})])}}]);
  const raw=await encode(d);
  const source=await decode(raw,d.file);
  assert.match(conversionNotes(source,'schem'),/Регионы.*обновления/);
  const bytes=await encode(source,{format:'schem',originalBytes:raw,name:'Готово'});
  const copy=await decode(bytes,'Готово.schem');
  assert.equal(copy.kind,'schem');assert.equal(copy.version,3);assert.equal(copy.nested,true);
  assert.deepEqual([...copy.t.Offset.v],[-8,2,3]);assert.equal(copy.t.Metadata.v.Name.v,'Готово');
  assert.equal(copy.total,2);assert.deepEqual(copy.size,[13,1,1]);
  assert.equal(copy.grid[5],0);assert.equal(copy.grid[1],copy.grid[10]);
  assert.deepEqual(copy.t.Blocks.v.BlockEntities.v.map(t=>[...t.v.Pos.v]),[[1,0,0],[10,0,0]]);
  assert.deepEqual(copy.t.Entities.v[0].v.Pos,posTag(1.25,0,.5));assert(!copy.t.Blocks.v.Entities);
  const reopened=await decode(await encode(copy,{format:'litematic'}),'copy.litematic');
  assert.deepEqual(reopened.min,[-8,2,3]);assert.equal(reopened.version,7);
  assert.deepEqual(reopened.regions[0].o.TileEntities.v[0],source.regions[0].o.TileEntities.v[0]);
  assert.equal(reopened.regions[0].o.TileEntities.v[1].v.x.v,10);
  assert.equal(reopened.regions[0].o.Entities.v[0].v.Invisible.v,1);
  assert.deepEqual(source.regions[0].o.Entities.v[0].v.Pos,actor.v.Pos);
  assert.deepEqual(source.regions[0].o.Entities.v[0].v.id,actor.v.id);
  const cut=await decode(await encode(crop(copy,[1,0,0],[3,0,0])),'cut.schem');
  assert.deepEqual(cut.t.Entities.v[0].v.Pos,posTag(.25,0,.5));assert(!cut.t.Blocks.v.Entities);
  const cutLite=crop(source,[1,0,0],[2,0,0]);
  assert.deepEqual(cutLite.regions[0].o.Entities.v[0].v.Pos,posTag(-.75,0,.5));
  const cutSponge=await decode(await encode(cutLite,{format:'schem'}),'cut.schem');
  assert.deepEqual(cutSponge.t.Entities.v[0].v.Pos,posTag(.25,0,.5));
  assert.deepEqual([...cutSponge.t.Offset.v],[-7,2,3])
});
test('WorldEdit v2 world-space actors and relative paste point after a crop',async()=>{
  const t={Width:node(2,3),Height:node(2,1),Length:node(2,1),Version:int(2),DataVersion:int(3465),
    Metadata:compound({WEOffsetX:int(-3),WEOffsetY:int(0),WEOffsetZ:int(2)}),
    Offset:node(11,[420,64,-900]),Palette:compound({'minecraft:chest':int(1),'minecraft:air':int(0)}),
    BlockData:byteArray(Uint8Array.of(0,1,0)),
    BlockEntities:list([compound({Id:str('minecraft:chest'),Pos:node(11,[1,0,0]),CustomName:str('Склад')})]),
    Entities:list([compound({Id:str('minecraft:item_frame'),Pos:posTag(421.5,64,-899.5),TileX:int(421)})])};
  const source=await decode(writeNBT({title:'Schematic',root:t}),'house.schem');
  const cut=crop(source,[1,0,0],[2,0,0]);
  const next=await decode(await encode(cut,{format:'litematic'}),'house.litematic');
  assert.equal(next.dataVersion,3465);assert.equal(next.version,6);assert.deepEqual(next.min,[-2,0,2]);
  const o=next.regions[0].o;
  assert.equal(o.TileEntities.v[0].v.CustomName.v,'Склад');
  assert.equal(o.TileEntities.v[0].v.x.v,0);assert.equal(o.Entities.v[0].v.TileX.v,0);
  assert.deepEqual(o.Entities.v[0].v.Pos,posTag(.5,0,.5));
  const same=await decode(await encode(cut),'cut.schem');
  assert.deepEqual(same.t.Entities.v[0].v.Pos,t.Entities.v[0].v.Pos);
  assert.deepEqual([...same.t.Offset.v],[421,64,-900]);
  assert.equal(crop(source,[2,0,0],[2,0,0]).regions[0].o.Entities.v.length,0)
});
