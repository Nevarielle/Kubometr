// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
import {tr,locale,useLanguage} from './language.mjs';
import {bindInterface} from './interface.mjs';
import {Viewer} from './viewer.mjs';
import {decode,encode,index,crop,replace,short,parseState} from './formats.mjs';
import {resourcePack,builtInPack} from './models.mjs';
import {catalog,versions,english} from './data.mjs';
import {check} from './nbt.mjs';
import {icon} from './icons.mjs';
import {demo} from './demo.mjs';
import {conversionNotes} from './convert.mjs';
import {createLibrary} from './library.mjs';
const $=id=>document.getElementById(id),all=s=>[...document.querySelectorAll(s)],on=(id,f)=>$(id).onclick=f;
const native=location.origin==='https://kubometr.local'&&window.chrome?.webview;
const send=s=>native.postMessage(s);
const fmt=n=>Number(n).toLocaleString(tr('ru-RU','en-US')),dim=size=>size.join(' × ');
const afterPaint=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const defaultNames={air:'Воздух',oak_planks:'Дубовые доски',grass_block:'Дёрн',spruce_planks:'Еловые доски',stone:'Камень',dirt:'Земля',water:'Вода',andesite:'Андезит',sand:'Песок',dark_oak_log:'Бревно тёмного дуба',dark_oak_planks:'Доски из тёмного дуба',spruce_leaves:'Хвоя',oak_leaves:'Дубовая листва',stone_bricks:'Каменные кирпичи',bricks:'Кирпичи',barrel:'Бочка',ender_chest:'Эндер-сундук',chest:'Сундук',shroomlight:'Грибосвет',smooth_sandstone:'Гладкий песчаник',orange_stained_glass:'Оранжевое стекло',white_concrete:'Белый бетон',red_concrete:'Красный бетон',light_gray_stained_glass:'Светло-серое стекло',dirt_path:'Тропа',yellow_concrete:'Жёлтый бетон',cobblestone:'Булыжник',oxidized_cut_copper:'Окисленная резная медь',oxidized_cut_copper_slab:'Плита из окисленной резной меди'};
Object.assign(defaultNames,{lantern:'Фонарь',soul_lantern:'Фонарь душ',copper_lantern:'Медный фонарь',cracked_stone_bricks:'Потрескавшиеся каменные кирпичи',mossy_stone_bricks:'Замшелые каменные кирпичи',stone_brick_stairs:'Ступеньки из каменного кирпича',stone_brick_slab:'Плита из каменного кирпича',stone_brick_wall:'Ограда из каменного кирпича',mossy_stone_brick_stairs:'Ступеньки из замшелого каменного кирпича',mossy_stone_brick_slab:'Плита из замшелого каменного кирпича',mossy_stone_brick_wall:'Ограда из замшелого каменного кирпича'});
let doc,viewer,pack,clientPack,builtin,lang={},packName='',history=[],future=[],saved,original,selected,selection,corner=null,selectCorners=false;
let lo=0,hi=0,mode='all',tab='inspect',edit='swap',timer,notice,working=false,groups=[],listing=[],layerCache,hidden=new Set();
const nameOf=id=>(locale==='ru'?(lang['block.'+id.replace(':','.')]||defaultNames[short(id)]):english[short(id)])||short(id).replaceAll('_',' ').replace(/\b[a-z]/g,c=>c.toUpperCase());
const fileName=()=>doc.demo?tr('Дом у пруда.litematic','Pond House.litematic'):doc.file;
let currentView='home';
function toast(msg){
  $('toast').textContent=msg;$('toast').hidden=false;clearTimeout(notice);
  notice=setTimeout(()=>$('toast').hidden=true,3000)
}
function dialog(title,msg,ok){
  return new Promise(resolve=>{
    const d=$('alertBox');$('alertTitle').textContent=title;$('alertMsg').textContent=msg;
    $('cancelDlg').hidden=!ok;$('okDlg').textContent=ok||tr('Понятно','OK');
    d.returnValue='';d.onclose=()=>resolve(d.returnValue==='ok');d.showModal();$('okDlg').focus()
  })
}
on('okDlg',()=>$('alertBox').close('ok'));on('cancelDlg',()=>$('alertBox').close());
function report(err){console.error(err);return dialog(tr('Не удалось выполнить действие','Action failed'),err.message||String(err))}
function busy(state,msg){
  working=state;$('busy').hidden=!state;$('task').textContent=msg||''
}
async function run(msg,f){
  if(working)return;
  stop();busy(true,msg);
  try{await afterPaint();await f()}catch(e){await report(e)}finally{busy(false)}
}
function refreshDirty(){
  const dirty=doc!==saved;$('dirty').hidden=!dirty;
  $('undo').disabled=!history.length;$('redo').disabled=!future.length;
  document.title=(dirty?'• ':'')+fileName()+tr(' — Кубометр',' — Kubometr');
  if(native)send('dirty|'+(dirty?'1':'0'))
}
async function canOpen(){
  return doc===saved || await dialog(tr('Открыть другую схему?','Open another schematic?'),tr('Текущие правки не сохранены. Если открыть другой файл, они будут потеряны.','Opening another schematic will discard your unsaved changes.'),tr('Открыть без сохранения','Discard and open'))
}
function stop(){
  clearInterval(timer);timer=null;$('play').innerHTML='<i>'+icon('play')+'</i>'+tr('По слоям','Play layers')
}
function play(){
  if(timer){stop();return}
  if(mode==='all')mode='below';
  if(hi===doc.size[1]-1){hi=0;lo=0}
  $('play').innerHTML='<i>'+icon('pause')+'</i>'+tr('Пауза','Pause');layers();
  timer=setInterval(()=>{if(hi>=doc.size[1]-1){stop();return}hi++;layers()},480)
}
function groupCounts(){
  const records=new Map();
  doc.pal.entries.forEach((s,id)=>{
    if(!doc.counts[id])return;
    if(!records.has(s.name))records.set(s.name,{name:s.name,label:nameOf(s.name),ids:[],icon:viewer.models[id].icon,total:0});
    const m=records.get(s.name);m.ids.push(id);m.total+=doc.counts[id]
  });
  groups=[...records.values()].sort((a,b)=>b.total-a.total);
  $('source').replaceChildren(...groups.map(m=>new Option(m.label+'  ·  '+fmt(m.total),m.name)));
  const opts=new Set([...groups.map(m=>short(m.name)),...Object.keys(catalog),...(pack?.names||[])]);
  $('blockList').replaceChildren(...[...opts].map(s=>new Option(nameOf(s.includes(':')?s:'minecraft:'+s),s)));
  layerCache=new Map()
}
function getListing(){
  const full=lo===0&&hi===doc.size[1]-1;
  let counts=doc.counts;
  if(!full){
    const plane=doc.size[0]*doc.size[2];
    counts=new Uint32Array(doc.pal.entries.length);
    for(let y=lo;y<=hi;y++){
      if(!doc.totals[y])continue;
      if(!layerCache.has(y)){
        const m=new Map();
        for(let i=y*plane;i<(y+1)*plane;i++){
          const v=doc.grid[i];if(v)m.set(v,(m.get(v)||0)+1)
        }
        layerCache.set(y,m)
      }
      for(const [id,n] of layerCache.get(y))counts[id]+=n;
    }
  }
  listing=groups.map(m=>({...m,n:m.ids.reduce((a,k)=>a+counts[k],0)})).filter(m=>m.n).sort((a,b)=>b.n-a.n);
  const total=listing.reduce((sum,m)=>sum+(hidden.has(m.name)?0:m.n),0);
  $('visible').textContent=tr('На экране — ','Visible blocks · ')+fmt(total);
  $('numM').textContent=listing.length;$('csv').disabled=!total;
  $('reveal').hidden=!groups.some(m=>hidden.has(m.name));
  showList()
}
function toggleMaterials(name){
  const next=new Set(hidden);
  if(!name)next.clear();else if(next.has(name))next.delete(name);else next.add(name);
  const change=()=>{
    viewer.showMaterials(next);hidden=next;
    if(selection && hidden.has(selection.name))select(null);
    getListing()
  };
  if(doc.total>80000)run(tr('Обновление видимости…','Updating visible blocks…'),change);
  else try{change()}catch(e){report(e)}
}
function showList(){
  const q=$('filter').value.toLowerCase().trim().replaceAll('ё','е'),rows=document.createDocumentFragment();
  for(const m of listing){
    if(q && !(m.label+' '+m.name).toLowerCase().replaceAll('ё','е').includes(q))continue;
    const row=document.createElement('div');row.className='materialRow'+(hidden.has(m.name)?' off':'');
    const btn=document.createElement('button');btn.className='mat'+(m.name===selection?.name?' selected':'');btn.title=m.label+' · '+m.name+tr(' · Выбрать для замены',' · Select for replacement');
    const img=document.createElement('img');img.alt='';img.src=m.icon;
    const label=document.createElement('span');label.textContent=m.label;
    const num=document.createElement('b');num.textContent=fmt(m.n);btn.append(img,label,num);
    btn.onclick=()=>{
      select(null);$('source').value=m.name;sourceChanged();
      $('scope').value=mode==='all'?'all':'slice';setEdit('swap');setTab('edit');$('dest').focus()
    };
    const eye=document.createElement('button');eye.className='icon eye';
    eye.title=(hidden.has(m.name)?tr('Показать ','Show '):tr('Скрыть ','Hide '))+m.label;
    eye.setAttribute('aria-label',eye.title);
    eye.innerHTML='<i>'+icon(hidden.has(m.name)?'eyeOff':'eye')+'</i>';
    eye.onclick=()=>toggleMaterials(m.name);
    row.append(btn,eye);rows.append(row)
  }
  if(!rows.childElementCount){
    const p=document.createElement('p');p.style.textAlign='center';p.textContent=q?tr('Блок не найден','No matching blocks'):tr('На этих слоях нет блоков','No blocks on these layers');rows.append(p)
  }
  $('materials').replaceChildren(rows)
}
function layers(){
  const max=doc.size[1]-1;
  hi=clamp(hi,0,max);
  if(mode==='all'){lo=0;hi=max}else if(mode==='one')lo=hi;else if(mode==='below')lo=0;else lo=clamp(lo,0,hi);
  for(const el of all('[data-mode]'))el.classList.toggle('active',el.dataset.mode===mode);
  $('lowerRow').hidden=mode!=='range';
  for(const [slider,num,value] of [['lower','lowNum',lo],['upper','highNum',hi]]){
    $(slider).max=$(num).max=max;$(slider).value=$(num).value=value;
    $(slider).style.setProperty('--pos',(max?value/max*100:100)+'%')
  }
  $('layerLabel').textContent='Y '+(lo===hi?lo:lo+' – '+hi);
  $('scopeLayer').textContent=tr('Видимые слои   ·   Y ','Visible layers   ·   Y ')+lo+'–'+hi;
  viewer.slice(lo,hi);
  if(selected && (selected[1]<lo||selected[1]>hi))select(null);
  $('readout').hidden=true;getListing()
}
function moveLayer(value,lower=false){
  stop();if(!Number.isFinite(value))return;
  if(mode==='all')mode='below';
  if(lower)lo=clamp(Math.trunc(value),0,hi);else hi=clamp(Math.trunc(value),mode==='range'?lo:0,doc.size[1]-1);
  layers()
}
function setMode(m){
  stop();
  if(m==='range' && mode==='one')lo=0;
  if(mode==='all' && (m==='one'||m==='below'))hi=doc.bounds[1][1];
  mode=m;layers()
}
function sourceChanged(){
  const id=$('source').value,chosen=selection?.name===id;
  $('sourceId').textContent=chosen?selection.key:id;
  $('scopeOne').disabled=!chosen;
  if($('scope').value==='point'&&!chosen)$('scope').value=mode==='all'?'all':'slice';
  $('exactRow').hidden=!chosen || !Object.keys(selection.props).length;
  $('exact').checked=false;
  $('delete').hidden=!chosen;$('applySwap').disabled=!id;
  $('keep').disabled=doc.kind==='legacy'
}
function select(pos){
  selected=pos;selection=pos?doc.pal.entries[doc.grid[index(pos,doc.size)]]:null;
  viewer.select(pos);$('picked').hidden=!pos;$('tip').hidden=!!pos||selectCorners;
  if(pos){
    $('pickLabel').textContent=nameOf(selection.name);$('pickLabel').title=selection.key;
    $('pickXYZ').textContent='X '+pos[0]+'   Y '+pos[1]+'   Z '+pos[2];
    $('pickTex').src=viewer.models[doc.grid[index(pos,doc.size)]].icon;
    $('source').value=selection.name;$('scope').value='point'
  }
  sourceChanged();showList()
}
function pick(pos){
  if(selectCorners){
    if(!pos){toast(tr('Щёлкни по блоку постройки','Click a block in the build'));return}
    if(!corner){corner=pos;viewer.select(pos);$('pointTip').textContent=tr('Укажи противоположный угол · Esc для отмены','Pick the opposite corner · Esc to cancel');return}
    const a=corner;setPicking(false);
    setBounds([a.map((v,i)=>Math.min(v,pos[i])),a.map((v,i)=>Math.max(v,pos[i]))]);return
  }
  select(pos)
}
function hover(pos){
  $('readout').hidden=!pos;
  if(pos)$('readout').textContent=nameOf(doc.pal.entries[doc.grid[index(pos,doc.size)]].name)+'    ·    '+pos.join(' / ')
}
function setPicking(b){
  selectCorners=b;corner=null;$('viewport').classList.toggle('picking',b);
  $('pointTip').hidden=!b;$('pointTip').textContent=tr('Укажи первый угол на постройке · Esc для отмены','Pick the first corner · Esc to cancel');
  $('corners').classList.toggle('active',b);
  if(b)select(null);else{viewer.select(selected);$('tip').hidden=!!selected}
}
function fullBounds(){return [[0,0,0],doc.size.map(n=>n-1)]}
function setBounds(box){
  for(let a=0;a<3;a++)for(let b=0;b<2;b++){
    const el=$('limit'+a+b);el.max=doc.size[a]-1;el.value=box[b][a]
  }
  preview()
}
function getBounds(){
  return [0,1].map(b=>[0,1,2].map(a=>$('limit'+a+b).valueAsNumber))
}
function preview(){
  const [a,b]=getBounds(),size=b.map((v,i)=>v+1-a[i]);
  const ok=size.every((n,i)=>Number.isInteger(n)&&n>=1&&a[i]>=0&&b[i]<doc.size[i]);
  $('newSize').textContent=ok?dim(size):tr('Проверь границы','Check bounds');
  $('applyCut').disabled=!ok||size.every((n,i)=>n===doc.size[i]);
  viewer.crop(ok && tab==='edit' && edit==='cut'?[a,b]:null)
}
function setTab(key){
  tab=key;stop();setPicking(false);
  for(const b of all('[data-tab]'))b.classList.toggle('active',b.dataset.tab===tab);
  $('edit').hidden=key!=='edit';$('inspect').hidden=key!=='inspect';preview()
}
function setEdit(key){
  edit=key;setPicking(false);
  for(const b of all('[data-edit]'))b.classList.toggle('active',b.dataset.edit===key);
  $('cut').hidden=key!=='cut';$('swap').hidden=key!=='swap';preview()
}
function frame(){
  const v=doc.kind==='litematic'?'Litematica':doc.kind==='legacy'?'MCEdit':'Sponge';
  $('file').textContent=stem(fileName());$('file').title=fileName();
  $('format').textContent=doc.demo?tr('Пример','Example'):doc.file.split('.').pop();
  $('dims').textContent=dim(doc.size);$('total').textContent=fmt(doc.total);
  $('status').textContent=viewer.quick?tr('Упрощённые модели','Simplified models'):v+(doc.version?' v'+doc.version:'');
  const game=versions[doc.dataVersion]?'Minecraft '+versions[doc.dataVersion]:doc.dataVersion?'DataVersion '+doc.dataVersion:tr('Числовые ID','Numeric IDs');
  $('details').textContent=game+'   ·   '+(doc.regions.length>1?tr('Регионов ','Regions · ')+doc.regions.length:tr('1 регион','1 region'));
  const base=builtin.version?'Minecraft '+builtin.version+(builtin.local?tr(' (из игры)',' (local)'):tr(' (встроены)',' (built in)')):tr('Стандартные','Standard');
  $('pack').textContent=tr('Текстуры · ','Textures · ')+(pack===builtin.pack?base:packName);
  $('resetPack').hidden=pack===builtin.pack;
  $('dest').placeholder=doc.kind==='legacy'?tr('Например, 35:14','For example, 35:14'):tr('Например, stone','For example, stone');
  refreshDirty()
}
async function render(next,reset=false,sourceBytes=null){
  const changed=!doc || next.size.some((v,i)=>v!==doc.size[i]);
  const invisible=reset?new Set(['minecraft:barrier','minecraft:light','minecraft:structure_void']):hidden;
  await viewer.load(next,pack,reset||changed,invisible);
  hidden=invisible;
  doc=next;
  if(reset||changed){currentView='home';mode='all';lo=0;hi=doc.size[1]-1;$('viewName').textContent=tr('Изометрия','Isometric')}
  if(reset){
    original={doc,sourceBytes};lastCopy=null;
    clearTimeout(notice);$('toast').hidden=true;
    history=[];future=[];saved=doc;$('dest').value='';$('filter').value='';$('scope').value='all';
    tab='inspect';edit='swap';$('materials').scrollTop=0
  }
  groupCounts();select(null);frame();layers();setBounds(fullBounds());setEdit(edit);setTab(tab);
  if(doc.total===0)toast(tr('В схеме только воздух','This schematic contains only air'))
}
async function commit(next){
  const old=doc;await render(next);history.push(old);future=[];
  let sum=0;
  for(let i=history.length-1;i>=0;i--){
    sum+=history[i].grid.byteLength;
    if(history.length-i>25 || (sum>192*1024*1024&&i<history.length-1)){history.splice(0,i+1);break}
  }
  refreshDirty()
}
function undo(forward){
  const src=forward?future:history,dst=forward?history:future;if(!src.length)return;
  run(tr('Обновление…','Updating…'),async()=>{const old=doc;await render(src.at(-1));dst.push(old);src.pop();refreshDirty();toast(forward?tr('Правка повторена','Edit redone'):tr('Правка отменена','Edit undone'))})
}
async function doReplace(remove=false){
  const text=remove?'air':$('dest').value.trim().toLowerCase();
  if(!text){$('dest').focus();toast(tr('Укажи, на какой блок заменить','Enter a replacement block'));return}
  const name=$('source').value,scope=remove?'point':$('scope').value;
  try{
    const to=parseState(text);
    if(doc.kind!=='legacy' && !catalog[short(to.name)] && !pack?.names.includes(short(to.name)) && !doc.pal.entries.some(s=>s.name===to.name)){
      if(!await dialog(tr('Неизвестный ID','Unknown block ID'),to.name+tr(' отсутствует в локальном списке. Если это блок мода, проверь правильность ID.',' is missing from the local catalog. For a modded block, check the full ID.'),tr('Использовать ID','Use this ID')))return
    }
  }catch(e){return report(e)}
  run(tr('Замена блоков…','Replacing blocks…'),async()=>{
    const {doc:next,count}=replace(doc,{text,name,keep:$('keep').checked,range:scope==='slice'?[lo,hi]:null,point:scope==='point'?selected:null,exact:$('exact').checked?selection?.key:null});
    await commit(next);toast(tr('Заменено блоков — ','Blocks replaced · ')+fmt(count))
  })
}
function extension(format){
  return format==='legacy'?'schematic':format
}
function showFormat(){
  const format=$('copyFormat').value,note=conversionNotes(doc,format);
  $('fileExt').textContent='.'+extension(format);
  $('syncText').textContent=format==='litematic'?tr('Использовать это имя и в Litematica','Use this name in Litematica too'):tr('Записать это имя в данные схемы','Update the name inside the schematic');
  $('formatNote').textContent=note;
  $('formatNote').hidden=!note;
  $('nameError').hidden=true
}
function saveBlob(bytes,filename){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));a.download=filename;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
let pendingFile,lastCopy,library,syncManual=false;
const stem=s=>s.replace(/\.(litematic|schem|schematic)$/i,'');
const suggestedName=()=>stem(fileName())+tr(' — копия',' — copy');
function requestFile(message){
  return new Promise((resolve,reject)=>{
    pendingFile={resolve,reject};send(message)
  })
}
async function write(suggestion,makeBytes){
  // Let Windows settle the actual filename before writing Metadata.Name.
  const file=native?await requestFile('choose|'+encodeURIComponent(suggestion)):suggestion;
  if(!file)return null;
  const bytes=await makeBytes(file);
  if(native){
    let str='';
    for(let i=0;i<bytes.length;i+=24576)str+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
    await requestFile('write|'+str)
  }else saveBlob(bytes,file);
  toast((native?tr('Сохранено — ','Saved · '):tr('Передано в загрузки — ','Sent to downloads · '))+file);
  return file
}
function copyBase(){
  const text=$('copyName').value.trim(),ext=extension($('copyFormat').value);
  const name=stem(text).trim();
  check(name.length>0,tr('Введи имя файла.','Enter a file name.'));
  check(!/[<>:"/\\|?*\u0000-\u001f]/.test(name),tr('Убери путь и недопустимые символы из имени файла.','Remove the path and invalid characters from the file name.'));
  check(!name.endsWith('.'),tr('Убери точку в конце имени.','Remove the trailing dot from the file name.'));
  check(!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name),tr('Это имя зарезервировано в Windows.','Windows reserves this file name.'));
  check(name.length+ext.length+1<=255,tr('Имя файла слишком длинное.','The file name is too long.'));
  check(stem(text)===text||text.toLowerCase().endsWith('.'+ext),tr('Схема сохраняется в формате .','The selected format is .')+ext+tr('. Укажи имя без расширения.','. Enter a name without the extension.'));
  return name
}
function save(){
  if(working||!doc||$('copyDialog').open)return;
  stop();$('nameError').hidden=true;
  $('copyName').value=lastCopy?.name??suggestedName();
  const formats=doc.kind==='legacy'?{legacy:'MCEdit (.schematic)'}:{
    litematic:'Litematica (.litematic)',
    schem:'WorldEdit · Sponge v'+(doc.kind==='schem'?doc.version:3)+' (.schem)'
  };
  $('copyFormat').replaceChildren(...Object.entries(formats).map(([k,v])=>new Option(v+(k===doc.kind?tr('  ·  исходный','  ·  original'):''),k)));
  $('copyFormat').disabled=doc.kind==='legacy';
  $('copyFormat').value=lastCopy?.format??doc.kind;
  showFormat();
  $('syncOptions').hidden=doc.kind==='legacy';
  $('syncName').checked=lastCopy?.sync??false;
  syncManual=lastCopy?.manual??false;
  const current=doc.demo?stem(fileName()):doc.t.Metadata?.v?.Name?.v;
  $('currentName').textContent=current?tr('В оригинале «','Original name “')+current+tr('»','”'):tr('В оригинале название не задано','The original has no internal name');
  $('saveHint').textContent=native?tr('Дальше выбери папку в окне Windows. Оригинал останется на месте.','Choose a folder in the next window. The original will stay intact.'):tr('Копия попадёт в загрузки браузера. Оригинал останется на месте.','Your browser will download a copy. The original will stay intact.');
  $('confirmText').textContent=native?tr('Продолжить','Continue'):tr('Скачать копию','Download copy');
  $('copyDialog').showModal();$('copyName').focus();$('copyName').select()
}
function confirmCopy(e){
  e.preventDefault();
  let name;
  try{name=copyBase()}catch(err){
    $('nameError').textContent=err.message;$('nameError').hidden=false;$('copyName').focus();return
  }
  const sync=doc.kind!=='legacy'&&$('syncName').checked,format=$('copyFormat').value;
  $('copyDialog').close();
  run(tr('Сохранение копии…','Saving a copy…'),async()=>{
    const raw=doc===original?.doc?original.sourceBytes:null;
    const file=await write(name+'.'+extension(format),chosen=>encode(doc,{format,name:sync?stem(chosen):doc.demo?stem(fileName()):null,originalBytes:raw}));
    if(!file)return;
    lastCopy={name:stem(file),sync,format,manual:syncManual};
    if(native&&!conversionNotes(doc,format)){saved=doc;refreshDirty()}
  })
}
function csv(){
  const s=[tr('ID;Материал;Количество;Y от;Y до','ID;Material;Count;Min Y;Max Y'),...listing.filter(m=>!hidden.has(m.name)).map(m=>[m.name,m.label,m.n,lo,hi].map(v=>'"'+String(v).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(';'))].join('\r\n');
  run(tr('Сохранение списка…','Saving material list…'),()=>write(stem(fileName())+tr(' — материалы.csv',' — materials.csv'),()=>new TextEncoder().encode('\uFEFF'+s)))
}
async function switchPack(next,name,asClient){
  const prev=pack,oldName=packName;
  pack=next;packName=name;
  try{
    await render(doc);
    if(asClient)clientPack=pack;
    toast(pack===builtin.pack?tr('Исходные текстуры восстановлены','Default textures restored'):tr('Текстуры подключены','Textures loaded'))
  }catch(err){pack=prev;packName=oldName;throw err}
}
function activeScheme(entry){
  library.select(entry?.path);
  if(native)send('current|'+(entry?.id||''))
}
async function loadFile(file,entry){
  if(!file || working)return;
  const textures=/\.(zip|jar)$/i.test(file.name);
  if(!textures && !await canOpen())return;
  run(textures?tr('Чтение текстур…','Loading textures…'):tr('Открытие схемы…','Opening schematic…'),async()=>{
    check(file.size<=256*1024*1024,tr('Файл больше 256 МБ.','The file exceeds 256 MB.'));
    const b=new Uint8Array(await file.arrayBuffer());
    if(!textures){
      await render(await decode(b,file.name),true,b);
      activeScheme(entry);return
    }
    const jar=/\.jar$/i.test(file.name);
    return switchPack(resourcePack(b,jar?null:clientPack),file.name,jar)
  })
}
function open(){
  if(native)send('open');else $('filePicker').click()
}
async function readNative(url){
  const response=await fetch(url);
  check(response.ok,tr('Файл недоступен или больше 256 МБ. Проверь папку и обнови список.','The file is inaccessible or exceeds 256 MB. Check the folder and refresh the list.'));
  return new Uint8Array(await response.arrayBuffer())
}
async function nativeLoad(name,entry){
  if(working||!await canOpen())return;
  run(tr('Открытие схемы…','Opening schematic…'),async()=>{
    const b=await readNative(entry?'/library/'+entry.id:'/chosen');
    await render(await decode(b,name),true,b);
    if(entry)activeScheme(entry);else{library.select();send('opened')}
  })
}
function setView(el){
  currentView=el.dataset.view;viewer.view(currentView);$('viewName').textContent=el.firstChild.textContent;$('viewMenu').hidden=true
}
function setup(assets){
  for(const el of all('i[data-i]'))el.innerHTML=icon(el.dataset.i);
  for(const el of all('button[title]'))el.setAttribute('aria-label',el.title);
  const translate=bindInterface();
  translate();
  if(native)send('lang|'+locale);
  for(const flag of all('[data-lang]'))flag.onclick=()=>{
    if(working||locale===flag.dataset.lang)return;
    useLanguage(flag.dataset.lang);
    try{localStorage.setItem('kubometr.language',locale)}catch{}
    if(native)send('lang|'+locale);
    translate();
    library.translate();
    if(!doc)return;
    const source=$('source').value,scroll=$('materials').scrollTop;
    groupCounts();$('source').value=source;
    $('viewName').textContent=document.querySelector('[data-view="'+currentView+'"]').firstChild.textContent;
    $('play').innerHTML='<i>'+icon(timer?'pause':'play')+'</i>'+(timer?tr('Пауза','Pause'):tr('По слоям','Play layers'));
    if(selection)$('pickLabel').textContent=nameOf(selection.name);
    if(selectCorners)$('pointTip').textContent=corner?tr('Укажи противоположный угол · Esc для отмены','Pick the opposite corner · Esc to cancel'):tr('Укажи первый угол на постройке · Esc для отмены','Pick the first corner · Esc to cancel');
    for(let a=0;a<3;a++)for(let b=0;b<2;b++)$('limit'+a+b).setAttribute('aria-label','XYZ'[a]+(b?tr(' до',' maximum'):tr(' от',' minimum')));
    $('toast').hidden=true;
    frame();layers();preview();$('materials').scrollTop=scroll
  };
  library=createLibrary({native,assets,send,load:entry=>native?nativeLoad(entry.name,entry):loadFile(entry.file,entry),
    read:async entry=>{
      if(native)return readNative('/library/'+entry.id);
      check(entry.file.size<=256*1024*1024,tr('Файл больше 256 МБ.','The file exceeds 256 MB.'));
      return new Uint8Array(await entry.file.arrayBuffer())
    },
    resize:()=>{if(viewer){viewer.resize();viewer.view('fit')}}});
  for(let a=0;a<3;a++){
    const label=document.createElement('b');label.textContent='XYZ'[a];label.style.color=['#ff8279','#82d49b','#75afff'][a];$('limits').append(label);
    for(let b=0;b<2;b++){
      const el=document.createElement('input');el.type='number';el.id='limit'+a+b;el.min=0;el.setAttribute('aria-label','XYZ'[a]+(b?tr(' до',' maximum'):tr(' от',' minimum')));el.oninput=preview;$('limits').append(el)
    }
  }
  for(const e of all('[data-mode]'))e.onclick=()=>setMode(e.dataset.mode);
  for(const e of all('[data-tab]'))e.onclick=()=>setTab(e.dataset.tab);
  for(const e of all('[data-edit]'))e.onclick=()=>setEdit(e.dataset.edit);
  for(const e of all('[data-step]'))e.onclick=()=>{
    const lower=e.hasAttribute('data-lower');moveLayer((lower?lo:hi)+Number(e.dataset.step),lower)
  };
  for(const e of all('[data-fill]'))e.onclick=()=>$('dest').value=e.dataset.fill;
  for(const e of all('[data-view]'))e.onclick=()=>setView(e);
  on('view',()=>$('viewMenu').hidden=!$('viewMenu').hidden);
  document.addEventListener('click',e=>{if(!e.target.closest('.camera'))$('viewMenu').hidden=true});
  on('fit',()=>viewer.view('fit'));
  on('zoomIn',()=>viewer.zoom(1.25));on('zoomOut',()=>viewer.zoom(.8));
  on('proj',()=>{const perspective=viewer.changeProjection();$('proj').classList.toggle('active',perspective);toast(perspective?tr('Перспектива','Perspective'):tr('Параллельная проекция','Orthographic'))});
  on('grid',()=>$('grid').classList.toggle('active',viewer.toggleGrid()));
  $('upper').oninput=e=>moveLayer(e.target.valueAsNumber);$('lower').oninput=e=>moveLayer(e.target.valueAsNumber,true);
  $('lowNum').onchange=e=>moveLayer(e.target.valueAsNumber,true);$('highNum').onchange=e=>moveLayer(e.target.valueAsNumber);
  $('filter').oninput=showList;
  on('reveal',()=>toggleMaterials());
  on('play',play);on('csv',csv);on('open',open);on('save',save);on('texture',()=>$('packPicker').click());
  on('resetPack',()=>run(tr('Восстановление текстур…','Restoring textures…'),()=>switchPack(builtin.pack,'',true)));
  on('nameCopy',save);
  for(const k of ['closeCopy','cancelCopy'])on(k,()=>$('copyDialog').close());
  $('copyForm').onsubmit=confirmCopy;
  $('copyFormat').onchange=()=>{$('copyName').value=stem($('copyName').value.trim());showFormat()};
  $('syncName').onchange=()=>syncManual=true;
  $('copyName').oninput=()=>{
    $('nameError').hidden=true;
    if(!syncManual)$('syncName').checked=stem($('copyName').value.trim())!==suggestedName()
  };
  on('undo',()=>undo(false));on('redo',()=>undo(true));
  on('deselect',()=>select(null));on('pickEdit',()=>{setTab('edit');setEdit('swap');$('scope').value='point';$('dest').focus()});
  $('source').onchange=sourceChanged;
  on('applySwap',()=>doReplace());on('delete',()=>doReplace(true));
  on('corners',()=>setPicking(!selectCorners));
  on('trim',()=>setBounds(doc.bounds));on('uncut',()=>setBounds(fullBounds()));
  on('byLayers',()=>{const box=getBounds();box[0][1]=lo;box[1][1]=hi;setBounds(box)});
  on('applyCut',()=>run(tr('Обрезка…','Cropping…'),async()=>{const next=crop(doc,...getBounds());await commit(next);setTab('inspect');toast(tr('Новый размер — ','New size · ')+dim(doc.size))}));
  for(const id of ['filePicker','packPicker'])$(id).onchange=e=>{const f=e.target.files[0];e.target.value='';loadFile(f)};
  on('help',()=>$('manual').showModal());on('closeHelp',()=>$('manual').close());
  on('demoBtn',async()=>{$('manual').close();if(await canOpen())run(tr('Открытие примера…','Opening example…'),async()=>{await render(demo(),true);activeScheme()})});
  window.addEventListener('dragover',e=>{e.preventDefault();if(!working)$('drop').hidden=false});
  window.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true});
  window.addEventListener('drop',e=>{e.preventDefault();$('drop').hidden=true;loadFile(e.dataTransfer.files[0])});
  window.addEventListener('wheel',e=>{
    if(e.shiftKey && e.target.id==='scene' && doc && !working){e.preventDefault();e.stopPropagation();moveLayer(hi-Math.sign(e.deltaY))}
  },{passive:false,capture:true});
  window.addEventListener('keydown',e=>{
    if(working||!doc||document.querySelector('dialog[open]'))return;
    if(e.key==='Escape'){
      if(e.target.id==='schemeSearch'&&e.target.value)return;
      if(!$('library').hidden&&matchMedia('(max-width: 1099px)').matches){library.toggle(false);return}
      $('viewMenu').hidden=true;if(selectCorners)setPicking(false);else select(null);return
    }
    const typing=e.target.matches('input:not([type=range]),select,textarea');
    const ctrl=e.ctrlKey||e.metaKey;
    let action;
    if(ctrl && e.code==='KeyO')action=open;
    else if(ctrl && e.code==='KeyB')action=()=>library.toggle();
    else if(ctrl && e.code==='KeyS'||e.key==='F2')action=save;
    else if(typing)return;
    else if(ctrl && e.code==='KeyZ')action=()=>undo(e.shiftKey);
    else if(ctrl && e.code==='KeyY')action=()=>undo(true);
    else if(!ctrl && !e.altKey){
      if(e.key==='ArrowUp'||e.key==='ArrowDown')action=()=>moveLayer(hi+(e.key==='ArrowUp'?1:-1));
      if(e.code==='KeyF')action=()=>viewer.view('fit');
      if(e.code==='KeyP')action=()=>$('proj').click();
      if(e.code==='KeyG')action=()=>$('grid').click();
      if(/^Digit[0-5]$/.test(e.code))action=()=>setView(all('[data-view]')[Number(e.code.at(-1))])
    }
    if(action){e.preventDefault();action()}
  });
  if(!native)window.addEventListener('beforeunload',e=>{if(doc!==saved){e.preventDefault();e.returnValue=''}});
}
async function start(){
  const data=$('clientAssets');
  let assets=data.textContent;
  data.remove();
  let preferred=assets==='portable'?'en':'ru';
  try{preferred=localStorage.getItem('kubometr.language')||preferred}catch{}
  useLanguage(preferred);
  $('task').textContent=tr('Запуск 3D…','Starting 3D viewer…');
  if(native&&assets==='portable'){
    try{
      const response=await fetch('/client');
      if(response.status===200){
        const local=new Uint8Array(await response.arrayBuffer());
        builtin=builtInPack(local);assets=local
      }
    }catch{ /* Keep the standard pack if an installed client is unavailable. */ }
  }
  setup(assets);
  try{viewer=new Viewer($('viewport'),$('axes'),pick,hover)}
  catch(e){throw Error(tr('Не удалось запустить WebGL 2. Проверь аппаратное ускорение и драйвер видеокарты.\n','WebGL 2 failed to start. Check hardware acceleration and graphics drivers.\n')+e.message)}
  builtin??=builtInPack(assets);
  pack=clientPack=builtin.pack;
  lang=builtin.lang;
  let first,firstBytes;
  if(native){
    native.addEventListener('message',e=>{
      if(e.data?.kind==='tree'){library.set(e.data);return}
      const [type,arg]=e.data.split('|'),msg=decodeURIComponent(arg||'');
      if(type==='scanning')library.scan(true);
      if(type==='treeError')library.scan(false,msg);
      if(type==='hint')toast(msg);
      if(type==='load')nativeLoad(msg);
      if(pendingFile && ['chosen','saved','cancel','error'].includes(type)){
        const request=pendingFile;pendingFile=null;
        if(type==='error')request.reject(Error(msg));else request.resolve(type==='cancel'?null:msg)
      }else if(type==='error')report(Error(msg));
    });
    const name=decodeURIComponent(await (await fetch('/env')).text());
    if(name)try{firstBytes=await readNative('/file');first=await decode(firstBytes,name)}catch(e){firstBytes=null;await report(e)}
  }
  try{await render(first||demo(),true,firstBytes)}
  catch(e){if(!first)throw e;await report(e);await render(demo(),true)}
  busy(false);
  if(native){if(doc.demo)send('current|');send('tree')}
}
start().catch(e=>{busy(false);report(e)})
