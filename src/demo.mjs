// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
import {tr} from './language.mjs';
import {palette,index,sample,targetBlock} from './formats.mjs';
export function demo(){
  const pal=palette(),size=[27,20,23],grid=new Uint16Array(size[0]*size[1]*size[2]),cache=new Map();
  let seed=137;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  function set(x,y,z,k){
    if(x<0||y<0||z<0||x>=size[0]||y>=size[1]||z>=size[2])return;
    if(!cache.has(k))cache.set(k,pal.add(targetBlock({pal},k,{props:{}})));
    grid[index([x,y,z],size)]=cache.get(k)
  }
  function box(x,y,z,X,Y,Z,k){for(let i=x;i<=X;i++)for(let j=y;j<=Y;j++)for(let l=z;l<=Z;l++)set(i,j,l,k)}
  const wood='dark_oak_log',oak='spruce_planks',roof='oxidized_cut_copper',trim='dark_oak_planks',wall='smooth_sandstone',glass='orange_stained_glass',glow='shroomlight';
  for(let x=0;x<27;x++)for(let z=0;z<23;z++){
    if(Math.pow((x-13)/13.7,4)+Math.pow((z-11)/11.8,4)>1.00+rand()*.2)continue;
    const pond=((x-21)/4.9)**2+((z-17)/4.5)**2<.88+rand()*.25;
    set(x,0,z,rand()<.55?'stone':'andesite');set(x,1,z,pond?'sand':'dirt');
    set(x,2,z,pond?'water':'grass_block');
    if(pond && rand()<.05)set(x,3,z,'lily_pad');
    else if(!pond && rand()<.14)set(x,3,z,['short_grass','poppy','dandelion','oxeye_daisy'][Math.floor(rand()*4)])
  }
  for(let z=12;z<23;z++){
    const cen=z<18?11:11+Math.floor((z-17)*.66);
    for(let x=cen-1;x<=cen+1;x++){set(x,3,z,'air');set(x,2,z,rand()<.35?'coarse_dirt':'dirt_path')}
  }
  function pine(x,z,n){
    for(let y=3;y<n;y++){
      const r=y===n-1?0:y===n-2?1:(n-y)%3===0?1:y<n-4?3:2;
      if(y>4)for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
        if(Math.abs(i)+Math.abs(j)>r+1 || (Math.abs(i)+Math.abs(j)===r+1&&rand()<.34))continue;
        set(x+i,y,z+j,'spruce_leaves[persistent=true]')
      }
      if(y<n-2)set(x,y,z,'spruce_log')
    }
  }
  pine(4,6,14);pine(21,5,16);pine(24,10,11);pine(4,16,10);pine(7,3,11);
  box(6,3,6,18,3,14,'stone_bricks');
  box(7,4,7,17,10,13,'air');box(7,7,7,17,7,13,oak);
  for(let y=4;y<=10;y++){
    const t=y===7||y===10;
    for(const z of [6,14])for(let x=6;x<=18;x++)set(x,y,z,t?trim:[6,9,13,18].includes(x)?wood:wall);
    for(const x of [6,18])for(let z=6;z<=14;z++)set(x,y,z,t?trim:[6,10,14].includes(z)?wood:wall)
  }
  for(const x of [7,8,14,15,16,17])for(const y of [5,6,8,9]){
    if(x===16)continue;set(x,y,14,glass);set(x,y,13,glow)
  }
  for(const z of [7,8,11,12,13])for(const y of [5,6,8,9]){
    set(18,y,z,glass);set(17,y,z,glow)
  }
  for(const z of [6,14])for(let dx=-5;dx<=5;dx++){
    const x=12+dx,top=16-Math.abs(dx);
    box(x,11,z,x,top,z,dx===0||Math.abs(dx)===3?wood:oak);
    if(Math.abs(dx)===1){box(x,11,z,x,13,z,glass);box(x,11,z-1,x,13,z-1,glow)}
  }
  for(let dx=-7;dx<=7;dx++){
    const x=12+dx,y=17-Math.abs(dx);
    box(x,y,4,x,y,16,roof);
    box(x,y-1,5,x,y-1,15,trim);
    for(const z of [4,16])set(x,y,z,trim);
    if(dx===0)box(x,y+1,4,x,y+1,16,'dark_oak_slab');
    else box(x,y+1,5,x,y+1,15,'oxidized_cut_copper_slab')
  }
  box(15,11,7,16,17,8,'bricks');box(15,18,7,16,18,8,'stone_brick_slab');
  for(const x of [9,13]){
    box(x,3,16,x,7,16,wood);set(x,5,17,'lantern[hanging=true]');set(x,6,17,trim)
  }
  box(9,3,14,13,3,16,oak);box(8,7,15,14,7,17,trim);box(9,8,15,13,8,17,'weathered_cut_copper_slab');
  for(const [i,k] of ['lower','upper'].entries())set(11,4+i,14,'spruce_door[half='+k+',facing=north]');
  box(10,3,17,12,3,17,'stone_brick_stairs[facing=north]');
  for(const [x,z] of [[7,15],[8,15],[14,15],[15,15],[16,15],[17,15],[19,10],[19,11],[19,12],[19,13],[6,16],[8,19],[16,19],[17,20]]){
    set(x,3,z,'oak_leaves[persistent=true]');
    if(rand()<.6)set(x,4,z,'flowering_azalea_leaves[persistent=true]')
  }
  for(const x of [9,15]){
    set(x,3,20,'cobblestone_wall');set(x,4,20,'spruce_fence');set(x,5,20,'lantern')
  }
  return sample(tr('Дом у пруда.litematic','Pond House.litematic'),size,grid,pal)
}
