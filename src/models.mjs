// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
import {tr} from './language.mjs';
import {unzipSync,inflateSync} from 'fflate';
import {short} from './formats.mjs';
import {check} from './nbt.mjs';
const decoder=new TextDecoder();
const prefix='assets/minecraft/';
export function builtInPack(encoded){
  if(encoded==='portable')return {pack:fromFiles({}),lang:{},version:null};
  const local=typeof encoded!=='string';
  const files=unzipSync(local?encoded:inflateSync(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))));
  const meta=JSON.parse(decoder.decode(files['kubometr.json']));
  delete files['kubometr.json'];
  return {...meta,local,pack:fromFiles(files)}
}
export function resourcePack(bytes,base=null){
  let size=0;
  const files=unzipSync(bytes,{filter:f=>{
    if(!/^assets\/minecraft\/(?:(?:blockstates|models\/block)\/[^/]+\.json|textures\/block\/[^/]+\.png|textures\/item\/\w*lantern\.png)$/.test(f.name))return false;
    size+=f.originalSize;
    check(size<180*1024*1024 && f.originalSize<4194304,tr('Слишком большой набор текстур.','The resource pack is too large.'));return true
  }});
  check(Object.keys(files).some(x=>x.endsWith('.png')),tr('В архиве не найдены assets/minecraft/textures/block/*.png.','No files matching assets/minecraft/textures/block/*.png were found.'));
  // A texture-only resource pack can override sprites without losing the client's models.
  if(base)for(const [k,v] of Object.entries(base.files))files[k]??=v;
  return fromFiles(files)
}
function fromFiles(files){
  const cache=new Map();
  const json=p=>{
    const a=files[prefix+p+'.json'];if(!a)return;
    if(!cache.has(p))cache.set(p,JSON.parse(decoder.decode(a)));
    return cache.get(p)
  };
  const resolve=(ref,depth=0)=>{
    if(depth>12 || !ref)return {};
    const obj=json('models/'+short(ref));
    if(!obj)return {};
    const base=resolve(obj.parent,depth+1);
    return {...base,...obj,textures:{...base.textures,...obj.textures}}
  };
  const names=Object.keys(files).filter(n=>n.startsWith(prefix+'blockstates/')).map(n=>n.slice((prefix+'blockstates/').length,-5));
  return {files,names,resolve,states:k=>json('blockstates/'+k),png:(k,type='block')=>files[prefix+'textures/'+type+'/'+k+'.png']}
}
const colors={white:'e8e7df',orange:'ed8128',magenta:'bc47b2',light_blue:'53b5dc',yellow:'f6bf27',lime:'83be31',pink:'ea94b6',gray:'464849',light_gray:'9d9e97',cyan:'259298',purple:'77349d',blue:'34499c',brown:'795037',green:'56782c',red:'b13931',black:'232329'};
const shades=[
  [/grass_block_top|grass_block_side_overlay|grass$|fern|lily_pad/,'7fad4f'],[/spruce_leaves/,'396858'],[/birch_leaves/,'92a94f'],[/cherry_leaves/,'eda6bb'],[/leaves|azalea|vine|lily_of/,'5c8c3b'],[/moss_block|moss_carpet/,'66853a'],
  [/dirt_path/,'b79b59'],[/grass_block|dirt|farmland|soul_sand/,'886040'],[/water(?!log)/,'359bba'],[/glass|ice/,'aad9e6'],[/lava|magma|pumpkin/,'eb6623'],[/lantern|glow|torch|shroomlight|honey/,'ffbd53'],
  [/oxidized_copper|oxidized_cut|prismarine/,'388c7c'],[/weathered/,'5d9976'],[/exposed/,'a16f5c'],[/copper/,'c77550'],[/gold|dandelion/,'ecc246'],[/diamond/,'57d8d1'],[/emerald/,'22b355'],[/amethyst|purpur/,'aa77ce'],
  [/dark_oak/,'4e331d'],[/spruce/,'815b39'],[/birch/,'d6c88e'],[/jungle/,'b8875c'],[/cherry/,'e8b3ab'],[/acacia/,'af5b32'],[/crimson/,'7c334d'],[/warped/,'337c7a'],[/mangrove/,'7f372f'],[/oak|barrel|chest|crafting|bamboo|scaffolding/,'b78a4f'],
  [/end_stone|sand|birch/,'e4d49e'],[/quartz|snow|bone|calcite/,'f1ede5'],[/polished_blackstone|blackstone|obsidian/,'302b3c'],[/deepslate|basalt|coal|anvil/,'4c4c55'],[/iron|diorite|clay/,'bdbdc1'],[/nether_brick|netherrack/,'572831'],[/granite|^brick|flower_pot/,'a95e4a'],[/mossy|tuff/,'78836d'],[/stone|andesite|gravel|rail|chain/,'8c8b8c'],[/redstone|poppy|tnt/,'cb3026']
];
function hash(s){let n=0;for(let i=0;i<s.length;i++)n=(n*31+s.charCodeAt(i))|0;return n>>>0}
export function baseColor(name){
  const k=short(name),color=Object.keys(colors).find(c=>k.startsWith(c+'_'));
  if(color && !/redstone|red_sand|red_nether/.test(k)){
    if(k.includes('terracotta'))return {white:'d2b2a1',orange:'a75428',purple:'784656',yellow:'ba8423',red:'963e2b'}[color]||colors[color];
    return colors[color]
  }
  return shades.find(([re])=>re.test(k))?.[1]||((hash(k)&0x7f7f7f)|0x484848).toString(16).padStart(6,'0')
}
const isLamp=k=>/^(?:soul_|(?:(?:waxed_)?(?:exposed_|weathered_|oxidized_)?copper_))?lantern$/.test(k);

// The built-in material uses the same UV regions as a client lantern texture.
// Keep the handle and the empty space around the links transparent.
function lampPixels(k){
  const a=new Uint8Array(16*16*4);
  const pixel=(x,y,color)=>{
    const i=(x+16*y)*4;
    a[i]=color>>16;a[i+1]=color>>8;a[i+2]=color;a[i+3]=255
  };
  const soul=k==='soul_lantern',copper=k.includes('copper');
  const rim=copper?(k.includes('oxidized')?0x28786f:k.includes('weathered')?0x508675:0x9b4a32):0x353b50;
  const steel=rim+0x191c20,edge=steel+0x161514;
  const glow=soul?[0x075372,0x00a3bb,0x20e9ef,0x90ffff,0xe5ffff]:
    [0x8c3616,0xca531e,0xff9227,0xffca4b,0xfff6ab];
  for(let x=1;x<5;x++){
    pixel(x,0,x===1?edge:steel);pixel(x,1,soul?rim:glow[0])
  }
  for(let y=0;y<6;y++)for(let x=0;x<6;x++){
    const outside=x===0||x===5;
    if(!y){pixel(x,2,outside?rim:steel);pixel(x,8,outside?rim:steel)}
    if(y<5)pixel(x,y+3,glow[Math.max(0,4-Math.floor(Math.hypot((x-2.5)*1.4,(y-2.7)*1.2)))]);
    pixel(x,9+y,outside||!y||y===5?rim:steel)
  }
  for(const [y,h] of [[1,4],[6,6]]){
    for(let j=0;j<h;j++){
      const cap=j===0||j===h-1;
      if(cap||j===h-2)pixel(12,y+j,steel);
      if(!cap){pixel(11,y+j,edge);pixel(13,y+j,rim)}
    }
  }
  return a
}
function paint(k){
  if(isLamp(k))return lampPixels(k);
  const color=parseInt(baseColor(k),16),b=new Uint8ClampedArray(1024);
  let seed=hash(k);
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  const masonry=/^(?:mossy_|cracked_)?stone_bricks$/.test(k);
  const grain=masonry?Array.from({length:64},()=>random()*19-10):null;
  for(let v=0,p=0;v<16;v++)for(let u=0;u<16;u++,p+=4){
    let shade=(random()-.5)*(/concrete$|quartz/.test(k)?9:32),alpha=255,c=color;
    if(masonry){
      // Two courses per block. Stagger joints by half a stone across the tile boundary.
      const x=(u+(v<8?2:10))%16,y=v%8;
      const seam=x===15||y===7;
      c=seam?0x48484a:0x818183;
      shade=shade*.45+grain[(v>>1)*8+(u>>1)];
      if(!seam)shade+=!y||!x?21:y===6||x===14?-21:y===5?-8:0;
      if(k.startsWith('mossy') && (Math.sin(u*.77)+Math.cos(v*.62)+random()+(seam ? .9 : 0)>1.32)){
        c=seam?0x404b34:0x75844c;shade+=random()*26-13
      }
      if(k.startsWith('cracked') && (x===[6,7,7,8,7,8,9,9][y] || x===13-y&&y>2&&v<8 || x===y-1&&v>10))shade-=49
    }else if(/planks|barrel/.test(k)){
      if(v%4===3)shade-=42;if(v%4===0)shade+=9;
      if((u+Math.floor(v/4)*8)%16===2)shade-=36
    }else if(/_log|_wood/.test(k)){
      shade-=24+22*Math.sin(u*9)+8*Math.sin(v*.4)
    }else if(/brick|cobblestone/.test(k)){
      if(v%5===0 || ((u+(v/5|0)*4)%8===0))shade-=44;
      else if(v%5===1)shade+=20
    }else if(k.includes('glass')){
      alpha=u===0||v===0||u===15||v===15?215:(u+v===9||u+v===10||u+v===18?140:51)
    }else if(k==='grass_block_side' && v<3+random()*3)c=0x77a946;
    else if(k.includes('leaves')){shade+=random()*46-23;if(random()<.08)alpha=0}
    else if(k.includes('copper') && (v%8===0||u%8===0))shade-=23;
    else if(k==='water_still')shade+=Math.cos(v*2+u*.7)*12;
    b[p]=(c>>16)+shade;b[p+1]=(c>>8&255)+shade;b[p+2]=(c&255)+shade;b[p+3]=alpha;
  }
  return new Uint8Array(b.buffer)
}
const sides=['east','west','up','down','south','north'];
export const D=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const corners=[
  [5,1,3,7],[0,4,6,2],[6,7,3,2],[0,1,5,4],[4,5,7,6],[1,0,2,3]
];
const white=[1,1,1];
function tint(k){
  if(/spruce/.test(k))return [.38,.6,.51];
  if(/birch/.test(k))return [.58,.72,.37];
  if(/water/.test(k))return [.25,.6,.96];
  if(/redstone/.test(k))return [.9,.08,.04];
  return /leaves|vine/.test(k)?[.42,.73,.26]:[.54,.81,.31]
}
function rotate(v,axis,degrees,around=[0,0,0],rescale=false){
  if(!degrees)return v;
  const i=(axis+1)%3,j=(axis+2)%3;
  const rad=degrees*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
  const x=v[i]-around[i],y=v[j]-around[j],z=rescale?1/Math.max(.1,Math.abs(c)):1;
  const a=v.slice();a[i]=(x*c-y*s)*z+around[i];a[j]=(x*s+y*c)*z+around[j];return a
}
function applyRot(v,r,pivot){
  return rotate(rotate(v,0,-(r.x||0),pivot),1,-(r.y||0),pivot)
}
function dir(n){return D.findIndex(t=>t.every((v,i)=>Math.abs(n[i]-v)<.01))}
function matches(when,p){
  if(!when)return true;
  if(when.OR)return when.OR.some(q=>matches(q,p));
  if(when.AND)return when.AND.every(q=>matches(q,p));
  return Object.keys(when).every(k=>{
    const s=String(when[k]),neg=s.startsWith('!');
    return neg!==s.replace(/^!/,'').split('|').includes(p[k])
  })
}
function variants(s,p){
  if(s?.variants){
    const keys=Object.keys(s.variants);
    const found=keys.find(key=>!key || key.split(',').every(x=>{
      const [k,v]=x.split('=');return v.split('|').includes(p[k])
    }));
    return [s.variants[found??keys[0]]]
  }
  return s?.multipart?.filter(x=>matches(x.when,p)).map(x=>x.apply)||[]
}
const aliases={grass:'short_grass',chain:'iron_chain',stone_slab:'smooth_stone_slab',grass_path:'dirt_path',sign:'oak_sign'};
function lampParts(k,hanging){
  const y=Number(hanging);
  const sheet=(from,to,uv,top)=>{
    const faces={};
    for(const side of sides)faces[side]={texture:k,uv:side==='up'||side==='down'?top:uv};
    if(!from[1])faces.down.cullface='down';
    return {from,to,faces}
  };
  const parts=[sheet([5,y,5],[11,y+7,11],[0,2,6,9],[0,9,6,15]),
    sheet([6,y+7,6],[10,y+9,10],[1,0,5,2],[1,10,5,14])];
  for(const zPlane of [true,false]){
    const start=hanging?(zPlane?11:10):9,end=hanging?(zPlane?15:16):11;
    const v=zPlane?1:hanging?6:10;
    const from=zPlane?[6.5,start,8]:[8,start,6.5],to=zPlane?[9.5,end,8]:[8,end,9.5];
    const faces={};
    for(const side of zPlane?['north','south']:['west','east'])faces[side]={texture:k,uv:[11,v,14,v+end-start]};
    parts.push({from,to,faces,rotation:{origin:[8,8,8],axis:'y',angle:45}})
  }
  return parts
}
function fallback(k,p){
  if(isLamp(k))return lampParts(k.replace(/^waxed_/,''),p.hanging==='true');
  let tex=k.replace(/_stairs$|_slab$|_wall$/,'');
  if(/_brick$|^brick$|_tile$/.test(tex))tex+='s';
  if(/^(oak|spruce|dark_oak|jungle|birch|acacia|cherry|crimson|mangrove|warped)$/.test(tex))tex+='_planks';
  if(k.includes('water'))tex='water_still';
  if(k==='lava')tex='lava_still';
  if(k.endsWith('_pane'))tex=k.slice(0,-5);
  if(k.endsWith('chest'))tex=k.includes('ender')?'obsidian':'oak_planks';
  const out=[];
  function box(from=[0,0,0],to=[16,16,16],texture=tex) {
    const faces={};
    sides.forEach((side,i)=>{
      const edge=[to[0],from[0],to[1],from[1],to[2],from[2]][i]===(i%2?0:16);
      let name=texture;
      if(k==='grass_block')name=i===2?'grass_block_top':i===3?'dirt':'grass_block_side';
      if(k==='barrel')name=i===2?'barrel_top':'barrel_side';
      faces[side]={texture:name,cullface:edge?side:null,tintindex:name==='grass_block_top'?0:undefined}
    });
    out.push({from,to,faces})
  }
  if(k.endsWith('_slab') && p.type!=='double'){const y=p.type==='top'?8:0;box([0,y,0],[16,y+8,16])}
  else if(k.endsWith('_stairs')){
    const y=p.half==='top'?8:0;box([0,y,0],[16,y+8,16]);
    const a=[0,8-y,0],b=[16,16-y,16];
    if(p.facing==='south')a[2]=8;else if(p.facing==='east')a[0]=8;else if(p.facing==='west')b[0]=8;else b[2]=8;
    box(a,b)
  }else if(k.endsWith('_pane')||k==='iron_bars'){
    box([7,0,7],[9,16,9]);
    if(p.north==='true'||p.south==='true')box([7,0,p.north==='true'?0:7],[9,16,p.south==='true'?16:9]);
    if(p.east==='true'||p.west==='true')box([p.west==='true'?0:7,0,7],[p.east==='true'?16:9,16,9])
  }else if(/_fence$|_wall$/.test(k)){
    const w=k.endsWith('wall')?4:2;box([8-w,0,8-w],[8+w,16,8+w]);
    for(const t of ['north','south','east','west'])if(['true','low','tall'].includes(p[t])){
      for(const y of w===4?[0]:[6,12])box([t==='west'?0:6,y,t==='north'?0:6],[t==='east'?16:10,w===4?13:y+3,t==='south'?16:10])
    }
  }else if(/chest$/.test(k)){
    box([1,0,1],[15,14,15]);box([7,6,0],[9,10,2],'iron_block')
  }else if(/torch|short_grass|tall_grass|dandelion|poppy|tulip|sapling|chain$|flower$|cornflower|daisy/.test(k))box([6,0,6],[10,10,10]);
  else if(/_carpet$|pressure_plate|rail/.test(k))box([0,0,0],[16,1,16]);
  else if(/_trapdoor$/.test(k))box([0,0,0],[16,3,16]);
  else if(/_door$/.test(k))box([0,0,13],[16,16,16]);
  else box();
  return out
}
function faceUV(side,pt){
  const [x,y,z]=pt;
  return [[16-z,16-y],[z,16-y],[x,z],[x,16-z],[x,16-y],[16-x,16-y]][side]
}
function model(s,pack,tile,quick){
  if(s.empty)return {faces:[],solid:false};
  let k=short(s.name);
  if(!pack?.states(k) && aliases[k])k=aliases[k];
  const faces=[],p=s.props;
  const trans=/glass(?!_bottle)|^water$|^ice$|^slime_block$|^honey_block$|^bubble_column$/.test(k);
  const light=/glowstone|shroomlight|lantern|torch|lava|froglight/.test(k)||p.lit==='true';
  let full=false,first='';
  const add=(el,m={},r={})=>{
    const a=el.from,b=el.to,er=el.rotation;
    if(!a||!b||!el.faces)return;
    const whole=!er && a.every(x=>x===0) && b.every(x=>x===16);
    if(whole && Object.keys(el.faces).length===6)full=true;
    const axis='xyz'.indexOf(er?.axis);
    for(const [side,f] of Object.entries(el.faces)){
      const i=sides.indexOf(side);if(i<0)continue;
      let tex=f.texture||'';
      for(let j=0;j<10;j++){
        if(typeof tex!=='string')tex=tex?.sprite||'';
        if(!tex.startsWith('#'))break;
        tex=m.textures?.[tex.slice(1)]||'';
      }
      tex=short(tex).replace(/^block\//,'')||k;
      if(!first || i===4)first=tex;
      let norm=D[i];if(er && axis>=0)norm=rotate(norm,axis,er.angle);
      norm=applyRot(norm,r);
      const cull=f.cullface?dir(applyRot(D[sides.indexOf(f.cullface)]||D[i],r)):-1;
      const pts=[],uv=[],d=dir(norm);
      for(let j=0;j<4;j++){
        const id=corners[i][j],org=[id&1?b[0]:a[0],id&2?b[1]:a[1],id&4?b[2]:a[2]];
        let pt=org;
        if(er && axis>=0)pt=rotate(pt,axis,er.angle,er.origin,er.rescale);
        pt=applyRot(pt,r,[8,8,8]);
        pts.push(pt.map(n=>n/16));
        const j2=(j+(f.rotation||0)/90)%4;
        let pair=faceUV(i,org);
        if(f.uv)pair=[f.uv[j2===1||j2===2?2:0],f.uv[j2<2?3:1]];
        if(r.uvlock && whole && d>=0)pair=faceUV(d,pt);
        uv.push(pair.map(n=>n/16))
      }
      const tintRGB=f.tintindex>=0||k==='water'?tint(k):white;
      const tid=tile(tex,tintRGB);
      const bright=light?1.14:Math.max(.61,.84+norm[1]*.24+norm[2]*.10-norm[0]*.095);
      faces.push({pts,uv,cull,tid,bright,ao:!light&&whole&&cull>=0,normal:d})
    }
  };
  for(let spec of variants(pack?.states(k),p)){
    if(Array.isArray(spec))spec=spec[0];
    if(!spec)continue;
    const m=pack.resolve(spec.model);
    for(const el of m.elements||[])add(el,m,spec)
  }
  if(!faces.length)for(const el of fallback(k,p))add(el);
  if(quick && !isLamp(k) && (faces.length>6 || !full)){
    const t=faces[0]?.tid;faces.length=0;
    const cube=fallback('stone',{})[0];add(cube);for(const f of faces)f.tid=t??f.tid;full=true;
  }
  return {faces,trans,full,solid:full && !trans && !/leaves|grate|spawner|barrier|scaffolding/.test(k),k,first}
}
export async function prepare(doc,pack,previewTiles=null){
  const tiles=[],ids=new Map();
  function tile(name,rgb){
    const key=name+rgb.join('|');
    if(!ids.has(key)){ids.set(key,tiles.length);tiles.push({name,rgb})}return ids.get(key)
  }
  tile('stone',white);
  const quick=doc.total>400000;
  const models=doc.pal.entries.map((s,i)=>doc.counts[i]?model(s,pack,tile,quick):{faces:[],solid:false});
  const canvas=previewTiles?new OffscreenCanvas(16,16):document.createElement('canvas');canvas.width=canvas.height=16;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=false;
  const pixels=new Uint8Array(tiles.length*1024),icons=[];
  for(let i=0;i<tiles.length;i+=32)await Promise.all(tiles.slice(i,i+32).map(async ({name,rgb},j)=>{
    const key=name+rgb.join('|');
    if(previewTiles?.has(key)){pixels.set(previewTiles.get(key),(i+j)*1024);return}
    let bytes,src=pack?.png(name);
    if(src){
      try{
        const bitmap=await createImageBitmap(new Blob([src],{type:'image/png'}));
        ctx.clearRect(0,0,16,16);
        ctx.drawImage(bitmap,0,0,bitmap.width,Math.min(bitmap.height,bitmap.width),0,0,16,16);bitmap.close();
        bytes=ctx.getImageData(0,0,16,16).data;
        for(let k=0;k<bytes.length;k+=4){
          bytes[k]*=rgb[0];bytes[k+1]*=rgb[1];bytes[k+2]*=rgb[2];
          if(name==='glass' && !bytes[k+3]){bytes[k]=168;bytes[k+1]=214;bytes[k+2]=235;bytes[k+3]=36}
        }
      }catch{src=null}
    }
    if(!bytes)bytes=paint(name);
    pixels.set(bytes,(i+j)*1024);
    if(previewTiles){
      if(previewTiles.size<3000)previewTiles.set(key,bytes);
      return
    }
    ctx.putImageData(new ImageData(new Uint8ClampedArray(bytes),16,16),0,0);
    icons[i+j]=canvas.toDataURL()
  }));
  if(previewTiles)return {pixels,models,quick};
  const lampIcons=new Map();
  for(const m of models){
    if(!m.faces.length)continue;
    const id=(m.faces.find(f=>f.normal===4)||m.faces[0]).tid;
    if(!isLamp(m.k)){m.icon=icons[id];continue}
    if(!lampIcons.has(id)){
      const item=pack?.png(tiles[id].name,'item');
      ctx.clearRect(0,0,16,16);
      let bitmap;
      if(item)try{bitmap=await createImageBitmap(new Blob([item],{type:'image/png'}))}catch{ /* use the block sprite below */ }
      if(bitmap){
        ctx.drawImage(bitmap,0,0,bitmap.width,bitmap.width,0,0,16,16);bitmap.close()
      }else{
        const tile=new ImageData(new Uint8ClampedArray(pixels.buffer,id*1024,1024),16,16);
        ctx.putImageData(tile,5,5,0,2,6,7);
        ctx.putImageData(tile,5,5,1,0,4,2);
        ctx.putImageData(tile,-4,2,11,1,3,2)
      }
      lampIcons.set(id,canvas.toDataURL())
    }
    m.icon=lampIcons.get(id)
  }
  return {pixels,models,quick}
}
