// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
const {chromium}=require('playwright-core'),path=require('path'),fs=require('fs'),assert=require('assert/strict');
const exe=process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const {zipSync}=require('fflate');
const jar=require('../assets.cjs').findClient();
const html=path.resolve(process.env.KUBOMETR_HTML||'dist/personal/Kubometr.html');
(async()=>{
  const {resourcePack,builtInPack}=await import('../src/models.mjs');
  const embedded=builtInPack(fs.readFileSync(html,'utf8').split('id="clientAssets">')[1].split('</script>')[0]);
  const original=resourcePack(fs.readFileSync(jar));
  const keys=Object.keys(original.files);
  assert.equal(Object.keys(embedded.pack.files).length,keys.length);
  for(const k of keys)assert(Buffer.from(embedded.pack.files[k]).equals(original.files[k]),k);
  console.log('Original resources matched byte for byte',keys.length);
  const {encode,index,palette,parseState,sample}=await import('../src/formats.mjs');
  const pal=palette(),size=[5,3,3],grid=new Uint16Array(45);
  const put=(x,y,z,s)=>grid[index([x,y,z],size)]=pal.add(parseState(s));
  for(let x=0;x<5;x++){
    for(let z=0;z<3;z++)put(x,0,z,x===0?'mossy_stone_bricks':x===4?'cracked_stone_bricks':'stone_bricks');
    for(let y=1;y<3;y++)put(x,y,0,'stone_bricks');
  }
  put(1,1,2,'lantern[hanging=false,waterlogged=false]');
  put(2,1,2,'soul_lantern[hanging=false,waterlogged=false]');
  put(3,1,2,'lantern[hanging=true,waterlogged=false]');
  for(const z of [1,2])put(3,2,z,'spruce_planks');
  const fixture=await encode(sample('Кладка и фонари.litematic',size,grid,pal));
  fs.mkdirSync('results',{recursive:true});
  fs.writeFileSync('results/Кладка и фонари.litematic',fixture);
  const b=await chromium.launch({executablePath:exe,headless:true,args:['--enable-unsafe-swiftshader']});
  try{
    const p=await b.newPage({viewport:{width:1450,height:860},offline:true});
    p.setDefaultTimeout(7000);
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    p.on('request',r=>{if(!r.isNavigationRequest() && /^(https?|file):/.test(r.url()))errors.push(r.url())});
    await p.goto(require('url').pathToFileURL(html).href);
    const idle=async()=>{await p.locator('#busy').waitFor({state:'hidden'});await p.waitForTimeout(200)};
    await idle();await p.click('#toggleLibrary');await p.setInputFiles('#filePicker','results/Кладка и фонари.litematic');await idle();
    const label=await p.locator('#pack').textContent();
    assert(label.includes(embedded.version)&&label.includes('встроены'));
    assert(await p.locator('#resetPack').isHidden());
    await p.keyboard.press('2');
    await p.mouse.move(652,435);await p.mouse.down();await p.mouse.move(598,466,{steps:5});await p.mouse.up();
    await p.click('#zoomOut');await p.mouse.move(1350,110);
    const prefix=process.argv[2]||'materials';
    async function checkIcons(){
      const icons=await p.locator('.mat').evaluateAll(rows=>rows.map(row=>{
        const img=row.querySelector('img'),c=document.createElement('canvas');
        c.width=c.height=16;
        const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
        const data=ctx.getImageData(0,0,16,16).data;
        const rgb=Array.from({length:256},(_,i)=>Array.from(data.slice(i*4,i*4+4)));
        return {name:row.title.split(' · ')[1],rgb}
      }));
      const pixels=name=>icons.find(v=>v.name==='minecraft:'+name).rgb;
      const lamp=pixels('lantern'),soul=pixels('soul_lantern');
      assert(lamp.some(([r,g,b,a])=>a&&r>185&&r>b+80),'warm lamp window');
      assert(lamp.some(([r,g,b,a])=>a&&r<112&&b<165),'dark frame');
      assert(lamp.some(x=>!x[3]),'empty space around lantern');
      assert(soul.some(([r,g,b,a])=>a&&b>188&&b>r+70),'blue flame');
      const stone=pixels('stone_bricks'),meanRow=y=>stone.slice(16*y,16*y+16).reduce((sum,p)=>sum+p[0],0)/16;
      assert(meanRow(7)<meanRow(4)-20 && meanRow(15)<meanRow(12)-20,'two rows of masonry');
    }
    await checkIcons();
    await p.screenshot({path:'results/'+prefix+'-offline.png'});
    const scene=()=>p.locator('#scene').screenshot();
    const builtInImage=await scene();
    await p.setInputFiles('#packPicker',jar);await idle();
    await checkIcons();
    await p.waitForSelector('#toast',{state:'hidden'});
    await p.screenshot({path:'results/'+prefix+'-jar.png'});
    assert(builtInImage.equals(await scene()),'Rendered scene differs from direct client import');
    await p.click('#resetPack');await idle();
    assert.equal(await p.locator('#pack').textContent(),label);
    const overrides=zipSync({'assets/minecraft/textures/block/stone_bricks.png':original.png('spruce_planks')});
    await p.setInputFiles('#packPicker',{name:'custom.zip',mimeType:'application/zip',buffer:Buffer.from(overrides)});
    await idle();await p.waitForSelector('#toast',{state:'hidden'});
    assert(!builtInImage.equals(await scene()),'ZIP was not applied');
    await p.click('#resetPack');await idle();await p.waitForSelector('#toast',{state:'hidden'});
    assert(builtInImage.equals(await scene()),'Default pack was not restored');
    console.log('Offline render matches direct JAR. Texture-only overlay and reset passed.');
    assert.deepEqual(errors,[]);
    console.log(prefix,await p.locator('#pack').textContent(),await p.locator('#total').textContent());
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
