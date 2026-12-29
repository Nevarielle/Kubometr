// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
const {chromium}=require('playwright-core'),path=require('path'),fs=require('fs'),{spawn}=require('child_process'),assert=require('assert/strict');
const profile=path.resolve('results/test-profile');
const dir=process.env.SCHEMS||path.resolve('tests/fixtures');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
const port=20800+Math.floor(Math.random()*1000);
const file=process.argv[2]||'warehouse.litematic';
fs.mkdirSync('results',{recursive:true});
let base=dir;
if(process.argv.includes('--convert')){
  base=path.join(fs.mkdtempSync(path.resolve('results/conversion-')),'Мои схемы');
  fs.mkdirSync(base);
  for(const n of ['warehouse.litematic','town.schem'])fs.copyFileSync(path.join(dir,n),path.join(base,n));
}
const startup=process.argv.includes('--startup');
const app=spawn(path.resolve(process.env.KUBOMETR_EXE||'dist/Kubometr.exe'),startup?[]:[path.join(base,file)],{windowsHide:true,env:{...process.env,WEBVIEW2_USER_DATA_FOLDER:profile,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port='+port+' --remote-debugging-address=127.0.0.1'}});
function submitDialog(out){
  const result=require('child_process').spawnSync('pwsh.exe',['-NoProfile','-File',path.resolve('tests/dialog.ps1'),app.pid.toString(),out],{windowsHide:true,encoding:'utf8',timeout:13000});
  if(result.status!==0)throw Error(result.stderr||'Native save test failed')
}
let b,p;
try{
 for(let i=0;i<70;i++){
   if(app.exitCode!=null)throw Error('Application ended '+app.exitCode);
   try{const r=await fetch('http://127.0.0.1:'+port+'/json/list');if((await r.json()).some(x=>x.url==='https://kubometr.local/'))break}catch{}
   await sleep(160)
 }
 b=await chromium.connectOverCDP('http://127.0.0.1:'+port);
 p=b.contexts().flatMap(c=>c.pages()).find(p=>p.url()==='https://kubometr.local/');
 p.setDefaultTimeout(8000);
 p.on('pageerror',e=>console.error(e));p.on('console',e=>{if(e.type()==='error')console.log('Console',e.text())});
 await p.waitForSelector('#busy',{state:'hidden'});
 await p.click('[data-lang=en]');
 assert.equal(await p.locator('#open').innerText(),'Open');
 await p.waitForSelector('.schemeFile');
 if(startup){
   console.log('Default directory',await p.locator('#folderName').textContent(),await p.locator('#schemeCount').textContent());
   await p.fill('#schemeSearch',file);
   await p.getByRole('button',{name:file,exact:true}).click();
   await p.waitForSelector('#busy',{state:'hidden'});
   await p.fill('#schemeSearch','')
 }
 assert.equal(await p.locator('.schemeFile.current').getAttribute('title'),file);
 const selected=p.locator('.current[data-preview=ready] .schemeThumb img');
 await selected.waitFor();
 await selected.evaluate(el=>el.decode());
 assert.equal(await selected.evaluate(el=>el.naturalWidth),384);
 assert.equal(await p.locator('.current .schemeSize').textContent(),await p.locator('#dims').textContent());
 const stored=await p.evaluate(async()=>{
   const result={};
   for(const k of await caches.keys())if(k.startsWith('kubometr-thumbs-'))result[k]=(await (await caches.open(k)).keys()).length;
   return result
 });
 console.log('Local previews',stored);
 assert(Object.values(stored).some(n=>n>0));
 if(process.argv.includes('--convert')){
   await p.waitForFunction(()=>document.querySelectorAll('.schemeFile[data-preview=ready]').length===2);
   await p.mouse.move(895,49);
 }
 await sleep(500);
 console.log(await p.title(),await p.locator('#dims').textContent(),await p.locator('#total').textContent(),await p.locator('#pack').textContent(),await p.locator('#alertMsg').textContent());
 console.log((await p.locator('#materials').textContent()).slice(0,150));
 await p.screenshot({path:'results/native.png'});
 await selected.hover();
 await p.waitForSelector('#previewPopup:not([hidden]) img');
 await p.locator('#previewPopup img').evaluate(e=>e.decode());
 assert.equal(await p.locator('#previewPopup strong').textContent(),file);
 await p.screenshot({path:'results/preview-hover.png'});
 await p.mouse.move(895,49);
 await p.waitForSelector('#previewPopup',{state:'hidden'});
 if(startup){
   await p.locator('#schemeSearch').blur();
   const other=p.locator('.schemeFile:not(.current)').nth(1);
   await other.locator('img[src]').evaluate(img=>img.decode());
   await other.locator('.schemeThumb').hover();
   await p.waitForSelector('#previewPopup:not([hidden]) img');
   await p.locator('#previewPopup img').evaluate(e=>e.decode());
   assert.equal(await p.locator('#previewPopup strong').textContent(),await other.getAttribute('title'));
   assert.equal(await p.locator('#file').getAttribute('title'),file);
   await p.screenshot({path:'results/library-hover.png'});
   await p.mouse.move(895,49)
 }
 assert.equal(await p.locator('#file').getAttribute('title'),file);
 const textureLabel=await p.locator('#pack').textContent();
 assert.match(textureLabel,/Textures · (?:Minecraft .+ \((?:local|built in)\)|Standard)/);
 if(process.env.EXPECT_PACK)assert(textureLabel.includes(process.env.EXPECT_PACK),textureLabel);
 const urls=await p.evaluate(()=>performance.getEntriesByType('resource').map(r=>r.name));
 assert(!urls.some(u=>/\/(?:pack|lang)$|\.jar$/.test(u)));
 console.log('Startup requests',urls.filter(u=>u.startsWith('https:')));
 if(process.argv.includes('--convert')){
   const input=fs.readFileSync(path.join(base,file));
   const {decode}=await import('../src/formats.mjs');
   const src=await decode(input,file),format=src.kind==='litematic'?'schem':'litematic';
   const target=path.parse(file).name+'.'+format,out=path.join(base,target);
   await p.click('#save');
   await p.fill('#copyName',format==='schem'?'Warehouse copy':'Town copy');
   await p.selectOption('#copyFormat',format);
   assert.equal(await p.isChecked('#syncName'),true);
   await p.screenshot({path:'results/convert.png'});
   await p.click('#confirmCopy');submitDialog(out);
   await p.waitForSelector('#busy',{state:'hidden'});
   const row=p.locator('.schemeFile[title="'+target+'"]');
   await row.waitFor();
   await row.locator('img[src]').evaluate(img=>img.decode());
   assert.equal(await row.locator('.schemeSize').textContent(),src.size.join(' × '));
   const compare=await p.evaluate(async names=>{
     const pixels=await Promise.all(names.map(async title=>{
       const image=Array.from(document.querySelectorAll('.schemeFile')).find(r=>r.title===title).querySelector('img');
       await image.decode();
       const canvas=document.createElement('canvas');canvas.width=384;canvas.height=288;
       const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
       return ctx.getImageData(0,0,384,288).data
     }));
     return pixels[0].every((v,i)=>v===pixels[1][i])
   },[file,target]);
   assert(compare,'Original and converted thumbnails differ');
   assert.equal(await p.locator('#schemeCount').textContent(),'3');
   assert.equal(await p.locator('.schemeFile.current').getAttribute('title'),file);
   const output=await decode(fs.readFileSync(out),target);
   assert.equal(output.t.Metadata.v.Name.v,path.parse(out).name);
   assert.equal(output.kind,format);assert.equal(output.total,src.total);
   assert.deepEqual(output.size,src.size);assert.deepEqual(input,fs.readFileSync(path.join(base,file)));
   await row.click();await p.waitForSelector('#busy',{state:'hidden'});
   assert.equal(await p.locator('#file').getAttribute('title'),target);
   await p.click('#refreshFolder');await p.waitForSelector('#refreshFolder:enabled');
   await p.locator('.schemeFile[title="'+file+'"]').click();await p.waitForSelector('#busy',{state:'hidden'});
   assert.equal(await p.locator('#file').getAttribute('title'),file);
   console.log('Converted copy verified, appeared in tree, reopened, switched back',target);
 }
 await p.click('[data-mode=one]');await p.fill('#highNum','4');await p.press('#highNum','Tab');await p.click('#view');await p.click('[data-view=top]');
 await sleep(250);console.log('Y4',await p.locator('#visible').textContent());
 await p.screenshot({path:'results/native-layer.png'});
 await p.click('[data-lang=ru]');
 assert.equal(await p.inputValue('#upper'),'4');
 assert.equal(await p.locator('#viewName').textContent(),'Сверху');
 if(file==='warehouse.litematic'){
   assert.match(await p.locator('#visible').textContent(),/134/);
   await p.locator('#materials').getByText('Бочка',{exact:true}).click();await p.click('[data-fill=stone]');await p.click('#applySwap');
   await p.waitForSelector('#busy',{state:'hidden'});
   console.log('Edit',await p.locator('#toast').textContent(),await p.title());
   await p.click('#undo');await p.waitForSelector('#busy',{state:'hidden'});await sleep(200);
   console.log('Undo',await p.title());
 }
 if(process.argv.includes('--save')){
   await p.click('[data-tab=inspect]');await p.click('[data-mode=all]');
   await p.click('[data-tab=edit]');await p.click('[data-edit=cut]');
   await p.fill('#limit00','2');await p.fill('#limit10','1');await p.fill('#limit20','3');
   await p.click('#applyCut');await p.waitForSelector('#busy',{state:'hidden'});
   console.log('Crop',await p.locator('#dims').textContent());
   const out=path.resolve('results/ui-Новая схема '+Date.now()+path.extname(file));
   await p.click('#save');
   await p.fill('#copyName','Тестовая копия');
   assert.equal(await p.isChecked('#syncName'),true);
   await p.screenshot({path:'results/rename.png'});
   await p.click('#confirmCopy');
   submitDialog(out);
   await p.waitForSelector('#dirty',{state:'hidden'});console.log('Saved',out,fs.statSync(out).size);
   const {decode}=await import('../src/formats.mjs');
   const saved=await decode(fs.readFileSync(out),path.basename(out));
   assert.equal(saved.t.Metadata.v.Name.v,path.parse(out).name);
   console.log('Native filename matches Metadata.Name',saved.t.Metadata.v.Name.v)
 }
}finally{
 if(b)await b.close();
 if(app.exitCode==null)app.kill();
}
})().catch(e=>{console.error(e);process.exitCode=1})
