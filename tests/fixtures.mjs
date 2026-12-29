// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
// Synthetic fixtures keep the tests independent of real worlds and private builds.
import fs from 'node:fs';
import {sample,assemble,encode,palette,state,index} from '../src/formats.mjs';
import {node,list,compound,int,str,byteArray,writeNBT,gzip} from '../src/nbt.mjs';
const folder='tests/fixtures/';
fs.mkdirSync(folder,{recursive:true});
const size=[20,12,35],grid=new Uint16Array(8400),pal=palette(),objects=[];
const stone=pal.add(state('stone_bricks'));
const barrel=pal.add(state('barrel',{facing:'north',open:'false'}));
const chest=pal.add(state('chest',{facing:'north',type:'single',waterlogged:'false'}));
for(const y of [3,4,5])for(let j=0;j<28;j++){
  const x=3+j%14,z=j<14?8:26,id=j<26?barrel:chest;
  grid[index([x,y,z],size)]=id;
  objects.push(compound({x:int(x),y:int(y),z:int(z),id:str(pal.entries[id].name),
    Items:list([compound({id:str('minecraft:apple'),count:int(j+1),Slot:node(1,0)})])}))
}
let remaining=2695-objects.length;
// Layer 4 has exactly 26 barrels. Place the other blocks on independent rows.
for(const y of [4,0,11,1,2]){
  let left=y===4?106:Math.min(700,remaining);
  for(let j=0;j<700&&left;j++){
    const n=700*y+j;
    if(!grid[n]){grid[n]=stone;left--;remaining--}
  }
}
const doc=sample('warehouse.litematic',size,grid,pal),r=doc.regions[0];
const warehouse=assemble(doc,[{...r,sign:[-1,1,1],name:'Unnamed',o:{...r.o,TileEntities:list(objects)}}]);
fs.writeFileSync(folder+doc.file,await encode(warehouse));
const bytes=new Uint8Array(114*70*161);
bytes.fill(1,0,38073);
bytes[29*114*161-1]=1;
const t={Version:int(2),DataVersion:int(3465),Width:node(2,114),Height:node(2,70),Length:node(2,161),
  Palette:compound({'minecraft:air':int(0),'minecraft:white_concrete':int(1)}),PaletteMax:int(2),
  BlockData:byteArray(bytes),BlockEntities:list(),Entities:list(),Offset:node(11,[320,-30,420]),
  Metadata:compound({WEOffsetX:int(-114),WEOffsetY:int(0),WEOffsetZ:int(0)})};
fs.writeFileSync(folder+'town.schem',await gzip(writeNBT({title:'Schematic',root:t})));
