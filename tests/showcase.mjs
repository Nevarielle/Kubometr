// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
// A self-contained gallery for UI tests and README screenshots.
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {demo} from '../src/demo.mjs';
import {palette,sample,assemble,index,targetBlock,replace,encode} from '../src/formats.mjs';
import {useLanguage} from '../src/language.mjs';

useLanguage('en');
const folder=resolve('results/Workshop'),shots=process.argv.includes('--screenshots')?'docs/images':'results/screens';
mkdirSync(folder,{recursive:true});mkdirSync(shots,{recursive:true});
async function save(doc,name,format='litematic'){
  writeFileSync(resolve(folder,name+'.'+format),await encode(doc,{name,format}))
}
function tower(beacon){
  const size=[19,32,19],grid=new Uint16Array(19*32*19),pal=palette();
  const block=(x,y,z,id)=>{grid[index([x,y,z],size)]=pal.add(targetBlock({pal},id,{props:{}}))};
  for(let x=0;x<19;x++)for(let z=0;z<19;z++){
    const r=Math.hypot(x-9,z-9);
    const round=beacon?r:Math.max(Math.abs(x-9),Math.abs(z-9));
    if(r<9.4){
      block(x,0,z,'stone');
      block(x,1,z,r>7?(beacon?'water':'grass_block'):'cobblestone');
      if(r<6.9)block(x,2,z,'stone_bricks')
    }
    for(let y=3;y<30;y++){
      let radius=y<=4?5.4:y<11?4.4:y<18?3.6:y<=19?5.5:y<=24?3.5:Math.max(.5,5.5-(y-25)*1.3);
      if(round>radius)continue;
      let id='polished_blackstone_bricks';
      if(y>4&&y<18){
        if(round<radius-1.2)continue;
        id=beacon?((y>=7&&y<=9||y>=13&&y<=15)?'red_concrete':'white_concrete'):'stone_bricks';
        if(y%5<2&&(x===9||z===9))id='yellow_stained_glass';
        if(!beacon&&Math.abs(x-9)===Math.abs(z-9))id='dark_oak_log'
      }
      if(y>19&&y<25)id=x===9||z===9?'shroomlight':round>2.5?'orange_stained_glass':'glowstone';
      if(y>=25)id=beacon?'red_nether_bricks':'oxidized_copper';
      block(x,y,z,id)
    }
    if(round>=4.45&&round<5.5)block(x,20,z,'spruce_fence')
  }
  block(9,30,9,'lightning_rod');
  return sample('Tower.litematic',size,grid,pal)
}
const house=demo();
await save(house,'Pond House');
await save(tower(true),'Harbor Light','schem');
await save(tower(false),'Watchtower');
function variations(mapping){
  let d=house;
  for(const [name,text] of Object.entries(mapping))d=replace(d,{name:'minecraft:'+name,text}).doc;
  return d
}
await save(variations({oxidized_cut_copper:'cherry_planks',oxidized_cut_copper_slab:'cherry_slab',spruce_leaves:'cherry_leaves',dark_oak_log:'birch_log'}),'Cherry Lodge','schem');
await save(variations({oxidized_cut_copper:'bricks',oxidized_cut_copper_slab:'brick_slab',smooth_sandstone:'white_concrete'}),'Red Gables');
const twin=house.regions[0];
await save(assemble(house,[twin,{...twin,name:'Second',min:[28,0,0]}]),'Twin Villas','schem');
const exe=process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const b=await chromium.launch({executablePath:exe,headless:true,args:['--enable-unsafe-swiftshader']});
try{
  const p=await b.newPage({viewport:{width:1500,height:930},offline:true});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));
  p.on('request',r=>{if(!r.isNavigationRequest()&&/^(https?|file):/.test(r.url()))errors.push(r.url())});
  p.setDefaultTimeout(10000);
  const idle=async()=>{await p.waitForSelector('#busy',{state:'hidden'});await p.waitForTimeout(150)};
  const lang=async code=>{await p.click('[data-lang='+code+']');await p.waitForSelector('html[lang='+code+']')};
  const english=async()=>{
    const strings=await p.evaluate(()=>Array.from(document.querySelectorAll('body *:not(script):not([lang=ru])')).flatMap(e=>[
      ...Array.from(e.childNodes).filter(n=>n.nodeType===3).map(n=>n.data),e.title,e.placeholder,e.getAttribute('aria-label'),e.label
    ]).filter(v=>v&&/[а-яё]/i.test(v)));
    assert.deepEqual([...new Set(strings)],[])
  };
  const shot=async file=>{
    await p.mouse.move(940,33);await p.evaluate(()=>document.activeElement.blur());
    await p.waitForTimeout(240);await english();
    await p.screenshot({path:shots+'/'+file+'.png'})
  };
  await p.goto(pathToFileURL(resolve(process.env.KUBOMETR_HTML||'dist/Kubometr.html')).href);await idle();
  assert.equal(await p.getAttribute('html','lang'),'en');await english();
  await p.setInputFiles('#folderPicker',folder);
  await p.waitForFunction(()=>document.querySelectorAll('.schemeFile[data-preview=ready]').length===6);
  await p.click('.schemeFile[title="Pond House.litematic"]');await idle();
  await shot('viewer');
  await p.click('[data-mode=one]');await p.fill('#highNum','6');await p.press('#highNum','Tab');
  await p.click('#view');await p.click('[data-view=top]');await shot('layers');
  await lang('ru');
  assert.equal(await p.innerText('#viewName'),'Сверху');
  assert.equal(await p.inputValue('#highNum'),'6');
  assert.equal(await p.innerText('#open'),'Открыть');
  await lang('en');assert.equal(await p.innerText('#viewName'),'Top');
  await p.click('[data-mode=all]');await p.click('#view');await p.click('[data-view=home]');
  await p.click('[data-tab=edit]');await p.click('[data-edit=cut]');
  for(const [k,v] of Object.entries({limit00:5,limit01:19,limit10:3,limit20:3,limit21:19}))await p.fill('#'+k,''+v);
  await shot('crop');
  await p.click('#applyCut');await idle();
  const dims=await p.textContent('#dims');
  assert.equal(dims,'15 × 17 × 17');
  await lang('ru');await lang('en');
  assert(await p.isVisible('#dirty'));assert.equal(await p.textContent('#dims'),dims);
  await p.click('#undo');await idle();
  await p.waitForSelector('#toast',{state:'hidden'});
  await p.click('#save');await p.selectOption('#copyFormat','schem');
  await p.fill('#copyName','Pond House');await shot('export');
  await p.fill('#copyName','nul');await p.click('#confirmCopy');await english();
  assert.match(await p.textContent('#nameError'),/Windows/);
  await p.click('#cancelCopy');await p.click('#help');await english();await p.click('#closeHelp');
  await lang('ru');await p.reload();await idle();
  assert.equal(await p.getAttribute('html','lang'),'ru');
  await lang('en');await p.reload();await idle();await english();
  assert.deepEqual(errors,[]);
  console.log('Offline UI, English text, flag switching, layer, camera, crop undo, persistence, dialogs and screenshots passed.')
}finally{await b.close()}
