// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
const {chromium}=require('playwright-core'),path=require('path'),fs=require('fs'),assert=require('assert/strict');
const sampleDir=process.env.SCHEMS||path.resolve('tests/fixtures');
const exe=process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
(async()=>{
const {decode,index}=await import('../src/formats.mjs');
const b=await chromium.launch({executablePath:exe,headless:true,args:['--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage({viewport:{width:1280,height:735},acceptDownloads:true});
 p.setDefaultTimeout(5500);
 const err=[];
 p.on('console',m=>{if(m.type()==='error')err.push(m.text())});p.on('pageerror',e=>err.push(String(e)));
 await p.goto(require('url').pathToFileURL(path.resolve(process.env.KUBOMETR_HTML||'dist/Kubometr.html')).href);
 const idle=async()=>{await p.locator('#busy').waitFor({state:'hidden'});await p.waitForTimeout(80)};
 const num=async id=>+((await p.locator('#'+id).textContent()).replace(/\D/g,''));
 async function download(sel,name,sync){
   const promise=p.waitForEvent('download');await p.click(sel);
   if(sel==='#save'||sel==='#nameCopy'){
     if(name)await p.fill('#copyName',name);
     if(sync!=null)await p.setChecked('#syncName',sync);
     await p.click('#confirmCopy')
   }
   const d=await promise;
   if(name)assert.equal(d.suggestedFilename(),name);
   const data=fs.readFileSync(await d.path());await idle();return data
 }
 async function upload(name){await p.setInputFiles('#filePicker',path.join(sampleDir,name));await idle()}
 await idle();const initial=await num('total');assert(initial>1000);
 await p.click('[data-lang=ru]');
 const scene=await p.locator('#scene').boundingBox();
 await p.mouse.click(scene.x+scene.width/2,scene.y+scene.height/2);await p.waitForSelector('#picked');
 const xyz=(await p.locator('#pickXYZ').textContent()).match(/\d+/g).map(Number);
 await p.click('#pickEdit');await p.click('#delete');await idle();
 assert.equal(await num('total'),initial-1);
 const out=await decode(await download('#save'),'deleted.litematic');
 assert.equal(out.grid[index(xyz,out.size)],0);
 await p.click('#undo');await idle();assert.equal(await num('total'),initial);
 await p.click('#redo');await idle();assert.equal(await num('total'),initial-1);
 await p.click('#undo');await idle();
 console.log('Single pick, remove, save, undo and redo passed',xyz);
 await upload('warehouse.litematic');assert.equal(await num('total'),2695);
 assert.deepEqual(await download('#save'),fs.readFileSync(path.join(sampleDir,'warehouse.litematic')));
 await p.keyboard.press('F2');await p.waitForSelector('#copyDialog[open]');
 for(const value of ['   ','nul','C:\\wrong','ферма.schem','название.']){
    await p.fill('#copyName',value);await p.click('#confirmCopy');await p.waitForSelector('#nameError:visible')
 }
 await p.keyboard.press('Escape');
 assert.equal(await p.locator('#copyDialog').isVisible(),false);
 const renamed=await decode(await download('#nameCopy','Большой склад №2.litematic'),'Большой склад №2.litematic');
 assert.equal(renamed.t.Metadata.v.Name.v,'Большой склад №2');
 assert.equal(renamed.regions[0].o.TileEntities.v.length,84);
 assert.deepEqual(await download('#save','Вариант 3.litematic',false),fs.readFileSync(path.join(sampleDir,'warehouse.litematic')));
 console.log('New names, extension handling, validation, cancel, NBT name and byte-exact copies passed');
 await p.click('#proj');await p.click('#fit');await p.click('#zoomIn');await p.click('#zoomOut');await p.click('#proj');
 await p.click('[data-mode=one]');await p.fill('#highNum','4');await p.press('#highNum','Tab');
 assert.equal(await num('visible'),134);
 await p.click('.materialRow:has-text("Бочка") button.eye');await idle();
 assert.equal(await num('visible'),108);
 assert(!(await download('#csv')).toString().includes('minecraft:barrel'));
 await p.click('#reveal');assert.equal(await num('visible'),134);
 await p.keyboard.press('ArrowUp');assert.equal(await p.inputValue('#upper'),'5');
 await p.keyboard.press('ArrowDown');await p.click('.mat:has-text("Бочка")');
 assert.equal(await p.inputValue('#scope'),'slice');
 await p.fill('#dest','stone');await p.click('#applySwap');await idle();
 const edited=await decode(await download('#save'),'swap.litematic');
 assert.equal(edited.regions[0].o.TileEntities.v.length,58);
 await p.click('#undo');await idle();
 console.log('Layer controls, material visibility, CSV, replace only 26 barrels on Y4 passed');
 await upload('town.schem');
 assert.equal(await num('total'),38074);await p.click('[data-mode=range]');
 await p.fill('#lowNum','1');await p.press('#lowNum','Tab');await p.fill('#highNum','12');await p.press('#highNum','Tab');
 await p.click('[data-tab=edit]');await p.click('[data-edit=cut]');await p.click('#byLayers');
 assert.equal(await p.locator('#newSize').textContent(),'114 × 12 × 161');
 await p.click('#trim');assert.equal(await p.locator('#newSize').textContent(),'114 × 29 × 161');
 await p.screenshot({path:'results/preview-crop.png'});
 await p.click('#applyCut');await idle();
 const cut=await decode(await download('#save','Демо 3.schem'),'Демо 3.schem');
 assert.equal(cut.t.Metadata.v.Name.v,'Демо 3');
 assert.deepEqual(cut.size,[114,29,161]);assert.equal(cut.total,38074);
 await p.click('#undo');await idle();assert.equal(await p.locator('#dims').textContent(),'114 × 70 × 161');
 console.log('Sponge range, trim, downloaded copy and undo passed');
 const folder=path.resolve('results/browser-library');
 fs.mkdirSync(path.join(folder,'Жилые дома'),{recursive:true});
 fs.copyFileSync(path.join(sampleDir,'warehouse.litematic'),path.join(folder,'Склад.litematic'));
 fs.copyFileSync(path.join(sampleDir,'town.schem'),path.join(folder,'Жилые дома','Проект 1.schem'));
 fs.writeFileSync(path.join(folder,'ignored.txt'),'ignored');
 await p.setInputFiles('#folderPicker',folder);
 await p.waitForSelector('.schemeDir');
 assert.equal(await num('schemeCount'),2);
 const grip=await p.locator('#libraryGrip').boundingBox();
 await p.mouse.move(grip.x+3,grip.y+100);await p.mouse.down();await p.mouse.move(grip.x+73,grip.y+100,{steps:4});await p.mouse.up();
 assert((await p.locator('#library').boundingBox()).width>grip.x+50);
 await p.dblclick('#libraryGrip');
 assert.equal(await p.locator('.schemeFile').count(),1);
 await p.click('.schemeDir');
 assert.equal(await p.locator('.schemeFile').count(),2);
 await p.fill('#schemeSearch','ДОМ проект');assert.equal(await p.locator('.schemeFile').count(),1);
 await p.press('#schemeSearch','Enter');await idle();
 assert.equal(await p.locator('#file').textContent(),'Проект 1');
 const convert=async(format,name)=>{
   await p.click('#save');
   await p.fill('#copyName',name+await p.locator('#fileExt').textContent());
   await p.selectOption('#copyFormat',format);
   assert.equal(await p.inputValue('#copyName'),name);
   assert.equal(await p.locator('#fileExt').textContent(),'.'+format);
   const pending=p.waitForEvent('download');await p.click('#confirmCopy');
   const copy=await pending;
   assert.equal(copy.suggestedFilename(),name+'.'+format);
   const result=await decode(fs.readFileSync(await copy.path()),copy.suggestedFilename());await idle();
   assert.equal(result.t.Metadata.v.Name.v,name);assert.equal(result.kind,format);return result
 };
 const house=await convert('litematic','Новый дом');
 assert.equal(house.total,38074);assert.deepEqual(house.min,[-114,0,0]);
 await p.fill('#schemeSearch','склад');await p.click('.schemeFile');await idle();
 assert.equal(await num('total'),2695);
 assert.equal(await p.locator('.current').getAttribute('title'),'Склад.litematic');
 const warehouse=await convert('schem','Новый склад');
 assert(warehouse.nested);assert.equal(warehouse.version,3);assert.equal(warehouse.t.Blocks.v.BlockEntities.v.length,84);
 await p.fill('#schemeSearch','');
 await p.keyboard.press('Control+b');assert(await p.isHidden('#library'));
 await p.keyboard.press('Control+b');assert(await p.isVisible('#library'));
 await p.click('.mat:has-text("Бочка")');await p.fill('#dest','stone');await p.click('#applySwap');await idle();
 await p.click('.schemeFile[data-format=schem]');await p.click('#cancelDlg');
 assert.equal(await p.locator('#file').textContent(),'Склад');assert(await p.isVisible('#dirty'));
 await p.click('.schemeFile[data-format=schem]');await p.click('#okDlg');await idle();
 assert.equal(await p.locator('#file').textContent(),'Проект 1');assert(await p.isHidden('#dirty'));
 await p.setViewportSize({width:960,height:725});await p.waitForSelector('#library',{state:'hidden'});
 await p.click('#toggleLibrary');await p.click('.schemeFile[data-format=litematic]');await idle();
 assert(await p.isHidden('#library'));assert.equal(await num('total'),2695);
 assert.deepEqual(err,[]);
 console.log('Directory, search, nested files, both export formats, unsaved-state guard and narrow layout passed. No JS or WebGL errors.');
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
