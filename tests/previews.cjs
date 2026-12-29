// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
const {chromium}=require('playwright-core'),path=require('path'),fs=require('fs'),assert=require('assert/strict');
const source=process.env.SCHEMS||path.resolve('tests/fixtures');
const exe=process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const html=path.resolve(process.env.KUBOMETR_HTML||'dist/Kubometr.html');

(async()=>{
  const {sample,palette,state,encode}=await import('../src/formats.mjs');
  const {node,byteArray,writeNBT}=await import('../src/nbt.mjs');
  fs.mkdirSync('results',{recursive:true});
  const folder=fs.mkdtempSync(path.resolve('results/thumbs-'));
  const pal=palette(),red=pal.add(state('red_concrete')),blue=pal.add(state('blue_concrete'));
  const cube=async id=>encode(sample('Cube.litematic',[3,3,3],new Uint16Array(27).fill(id),pal));
  const redBytes=await cube(red),blueBytes=await cube(blue);
  fs.writeFileSync(path.join(folder,'01-broken.schem'),Buffer.from([0,1,2]));
  fs.writeFileSync(path.join(folder,'02-red.litematic'),redBytes);
  fs.writeFileSync(path.join(folder,'03-blue.litematic'),blueBytes);
  fs.writeFileSync(path.join(folder,'04-legacy.schematic'),writeNBT({title:'Schematic',root:{
    Width:node(2,2),Height:node(2,1),Length:node(2,1),Blocks:byteArray(Uint8Array.of(5,20)),Data:byteArray(Uint8Array.of(0,0))
  }}));
  for(let i=0;i<22;i++)fs.writeFileSync(path.join(folder,'region-'+i+'.litematic'),i%2?blueBytes:redBytes);
  const b=await chromium.launch({executablePath:exe,headless:true,args:['--enable-unsafe-swiftshader']});
  try{
    const p=await b.newPage({viewport:{width:1440,height:880},offline:true});
    p.setDefaultTimeout(15000);
    const errors=[];
    p.on('pageerror',e=>errors.push(String(e)));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    p.on('request',r=>{if(!r.isNavigationRequest()&&/^(https?|file):/.test(r.url()))errors.push(r.url())});
    await p.goto(require('url').pathToFileURL(html).href);
    await p.waitForSelector('#busy',{state:'hidden'});
    const name=await p.title();
    await p.setInputFiles('#folderPicker',folder);
    await p.waitForSelector('.schemeFile[data-preview=unavailable]');
    await p.waitForSelector('[data-format=schematic][data-preview=ready]');
    assert.equal(await p.locator('[data-format=schematic] .schemeSize').textContent(),'2 × 1 × 1');
    assert.equal(await p.locator('.schemeFile').last().getAttribute('data-preview'),null);
    assert(await p.locator('#alertBox').isHidden());
    const color=async title=>{
      const img=p.locator('[title="'+title+'"][data-preview=ready] img');
      await img.waitFor();
      return img.evaluate(async el=>{
        await el.decode();
        const c=document.createElement('canvas');c.width=384;c.height=288;
        const ctx=c.getContext('2d');ctx.drawImage(el,0,0);
        return [...ctx.getImageData(192,144,1,1).data]
      })
    };
    function checkRed([r,g,b,a]){assert(a===255&&r>b*2&&r>g*2)}
    function checkBlue([r,g,b,a]){assert(a===255&&b>r*1.5&&b>g*1.5)}
    checkRed(await color('02-red.litematic'));checkBlue(await color('03-blue.litematic'));
    await p.hover('[title="02-red.litematic"] .schemeThumb');
    await p.waitForSelector('#previewPopup');
    assert.equal(await p.textContent('#previewPopup strong'),'02-red.litematic');
    await p.keyboard.press('Escape');assert(await p.isHidden('#previewPopup'));
    await p.click('#showThumbs');assert.equal(await p.locator('.schemeThumb').count(),0);
    await p.click('#showThumbs');checkBlue(await color('03-blue.litematic'));
    await p.locator('.schemeFile').last().scrollIntoViewIfNeeded();
    checkBlue(await color('region-21.litematic'));
    await p.fill('#schemeSearch','red');await p.fill('#schemeSearch','blue');await p.fill('#schemeSearch','red');
    checkRed(await color('02-red.litematic'));
    fs.writeFileSync(path.join(folder,'02-red.litematic'),blueBytes);
    await p.setInputFiles('#folderPicker',folder);checkBlue(await color('02-red.litematic'));
    assert.equal(await p.title(),name);assert(await p.locator('#dirty').isHidden());
    console.log('Real block colors, legacy files, hover, compact mode, lazy scroll, filtering, changed files and malformed data passed.');
    if(process.argv.includes('--all')){
      const start=Date.now();
      await p.fill('#schemeSearch','');
      await p.setInputFiles('#folderPicker',source);
      await p.waitForFunction(()=>!document.querySelector('[title="01-broken.schem"]'));
      while(await p.locator('.schemeDir[aria-expanded=false]').count())await p.locator('.schemeDir[aria-expanded=false]').first().click();
      const rows=p.locator('.schemeFile'),total=await rows.count();
      let success=0,failed=0;
      for(let i=0;i<total;i+=6){
        const count=Math.min(6,total-i);
        await rows.nth(i).evaluate(row=>row.scrollIntoView({block:'start'}));
        await p.waitForFunction(([i,count])=>Array.from(document.querySelectorAll('.schemeFile')).slice(i,i+count)
          .every(row=>row.dataset.preview),[i,count],{timeout:60000});
        const flags=await rows.evaluateAll((rows,[i,count])=>rows.slice(i,i+count).map(r=>r.dataset.preview),[i,count]);
        for(const flag of flags)if(flag==='ready')success++;else failed++
      }
      assert.equal(await p.title(),name);
      console.log('Full directory',total,'loaded',success,'failed',failed,'ms',Date.now()-start);
      assert.equal(failed,0)
    }
    assert.deepEqual(errors,[])
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
