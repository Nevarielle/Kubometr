// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
import {tr} from './language.mjs';
import {icon} from './icons.mjs';
import {createPreviews} from './previews.mjs';

const $=id=>document.getElementById(id);
const byName=new Intl.Collator('ru',{numeric:true,sensitivity:'base'});
const normalize=s=>s.toLowerCase().replaceAll('ё','е');
const supported=/\.(litematic|schem|schematic)$/i;
function element(tag,cls,text){
  const el=document.createElement(tag);
  el.className=cls;
  if(text)el.textContent=text;
  return el
}
function glyph(key){
  const i=element('i',key);
  i.innerHTML=icon(key);
  return i
}
export function createLibrary({native,assets,send,load,resize,read}){
  const panel=$('library'),tree=$('schemeTree'),search=$('schemeSearch'),hint=$('libraryHint');
  const previews=createPreviews(tree,read,native,assets),thumbs=$('showThumbs');
  let showThumbs=true;
  try{showThumbs=localStorage.getItem('kubometr.thumbnails')!=='off'}catch{}
  const compact=matchMedia('(max-width: 1099px)');
  const expanded=new Set(),foldedMatches=new Set();
  let entries=[],root='',active='',scanning=false,warning='';
  function toggle(show=panel.hidden){
    panel.hidden=!show;
    if(!show)previews.hide();
    $('toggleLibrary').classList.toggle('active',show);
    $('toggleLibrary').setAttribute('aria-expanded',String(show));
    if(!compact.matches)resize()
  }
  function reveal(){
    const path=active.split('/');
    for(let k=1;k<path.length;k++)expanded.add(path.slice(0,k).join('/'))
  }
  function mark(row,selected){
    row.classList.toggle('current',selected);
    if(selected)row.setAttribute('aria-current','true');else row.removeAttribute('aria-current')
  }
  function select(path){
    active=path||'';
    for(const row of tree.querySelectorAll('.schemeFile'))mark(row,row.dataset.path===active);
    if(compact.matches)toggle(false)
  }
  function render(scroll=false){
    previews.reset();
    tree.classList.toggle('withThumbs',showThumbs);
    thumbs.classList.toggle('active',showThumbs);
    thumbs.setAttribute('aria-pressed',String(showThumbs));
    const query=normalize(search.value.trim()).split(/\s+/).filter(Boolean);
    const visible=query.length?entries.filter(f=>query.every(q=>f.key.includes(q))):entries;
    $('schemeCount').textContent=(query.length?visible.length+' / ':'')+entries.length;
    $('schemeCount').hidden=!root;
    $('folderName').textContent=root.split(/[\\/]/).filter(Boolean).at(-1)||tr('Выбрать папку','Choose folder');
    $('folder').title=root?root+tr('\nВыбрать другую папку','\nChoose another folder'):tr('Выбрать папку со схемами','Choose a schematic folder');
    $('schemeSearch').disabled=!entries.length;
    $('refreshFolder').hidden=!root||!native;
    if(!visible.length){
      const msg=scanning?tr('Поиск файлов…','Looking for files…'):!root?tr('Выбери папку, чтобы открывать схемы прямо из этого списка.','Choose a folder to open schematics from this list.'):
        !entries.length?tr('В папке нет файлов .litematic, .schem или .schematic.','This folder contains no .litematic, .schem or .schematic files.'):tr('Ничего не найдено. Попробуй другое имя.','No matches. Try another name.');
      tree.replaceChildren(element('p','emptyTree',msg));return
    }
    const makeBranch=()=>({folders:new Map(),files:[]});
    const base=makeBranch();
    for(const file of visible){
      let dir=base;
      for(const part of file.folders){
        if(!dir.folders.has(part))dir.folders.set(part,makeBranch());
        dir=dir.folders.get(part)
      }
      dir.files.push(file)
    }
    const list=document.createDocumentFragment();
    function append(branch,prefix,depth){
      const indent=Math.min(12*depth,72)+'px';
      for(const [folder,sub] of branch.folders){
        const id=prefix+folder,open=query.length?!foldedMatches.has(id):expanded.has(id);
        const row=element('button','schemeDir');
        row.title=id;
        row.style.setProperty('--indent',indent);
        row.setAttribute('aria-expanded',String(open));
        row.append(glyph('down'),glyph('folder'),element('span','',folder));
        row.onclick=()=>{
          if(query.length){if(open)foldedMatches.add(id);else foldedMatches.delete(id)}
          else if(open)expanded.delete(id);else expanded.add(id);
          const offset=tree.scrollTop;render();tree.scrollTop=offset;
          Array.from(tree.querySelectorAll('.schemeDir')).find(el=>el.title===id)?.focus({preventScroll:true})
        };
        list.append(row);
        if(open)append(sub,id+'/',depth+1)
      }
      for(const item of branch.files){
        const row=element('button','schemeFile');
        row.title=item.path;row.dataset.path=item.path;
        row.style.setProperty('--indent',indent);
        row.dataset.format=item.extension;
        const title=element('span','schemeTitle',item.name.replace(supported,'')),ext=element('small','schemeExt',item.extension);
        if(showThumbs){
          const thumb=element('span','schemeThumb'),img=element('img','');
          img.alt='';thumb.title='';thumb.append(glyph('box'),img);
          const info=element('span','schemeInfo'),meta=element('span','schemeMeta');
          meta.append(ext,element('small','schemeSize'));
          info.append(title,meta);
          row.append(thumb,info);previews.watch(row,item)
        }else row.append(glyph('box'),title,ext);
        row.setAttribute('aria-label',item.path);
        mark(row,item.path===active);
        row.onclick=()=>load(item);
        list.append(row)
      }
    }
    append(base,'',0);
    tree.replaceChildren(list);
    if(scroll)tree.querySelector('.current')?.scrollIntoView({block:'nearest'})
  }
  function scan(busy,msg=''){
    scanning=busy;
    $('refreshFolder').disabled=busy;
    warning=msg;
    hint.textContent=msg==='limited'?tr('Показана часть списка. Выбери папку поменьше.','Partial list. Choose a smaller folder.'):
      msg==='partial'?tr('Часть папок недоступна. Проверь путь и обнови список.','Some folders are inaccessible. Check the path and refresh.'):msg;
    hint.hidden=!msg;
    if(!entries.length)render()
  }
  function set({root:dir,entries:files,active:current='',hint:message=''}){
    previews.reset(true);
    const changed=root!==dir;
    if(changed){expanded.clear();foldedMatches.clear();search.value='';tree.scrollTop=0}
    root=dir;
    entries=files.filter(f=>supported.test(f.path)).map(f=>{
      const folders=f.path.split('/'),name=folders.pop();
      return {...f,name,folders,key:normalize(f.path),extension:name.split('.').at(-1).toLowerCase()}
    }).sort((a,b)=>byName.compare(a.path,b.path));
    active=entries.find(f=>f.path===current)?.path||entries.find(f=>f.path.toLowerCase()===current.toLowerCase())?.path||'';
    scan(false,message);
    reveal();render(changed);
  }
  $('folder').onclick=()=>native?send('folder'):$('folderPicker').click();
  $('refreshFolder').onclick=()=>send('refresh');
  $('folderPicker').onchange=e=>{
    const files=Array.from(e.target.files);
    e.target.value='';
    if(!files.length)return;
    set({root:files[0].webkitRelativePath.split('/')[0],
      entries:files.map(file=>({file,path:file.webkitRelativePath.split('/').slice(1).join('/')}))})
  };
  $('toggleLibrary').onclick=()=>toggle();
  thumbs.onclick=()=>{
    const top=tree.getBoundingClientRect().top;
    const index=Array.from(tree.children).findIndex(r=>r.getBoundingClientRect().bottom>top);
    showThumbs=!showThumbs;
    try{localStorage.setItem('kubometr.thumbnails',showThumbs?'on':'off')}catch{}
    render();
    tree.children[index]?.scrollIntoView({block:'start'})
  };
  $('hideLibrary').onclick=()=>toggle(false);
  search.oninput=()=>{tree.scrollTop=0;foldedMatches.clear();if(!search.value)reveal();render(!search.value)};
  search.onkeydown=e=>{
    if(e.key==='Enter')tree.querySelector('.schemeFile')?.click();
    if(e.key==='ArrowDown'){e.preventDefault();tree.querySelector('button')?.focus()}
  };
  tree.onkeydown=e=>{
    if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
    e.stopPropagation();e.preventDefault();
    (e.key==='ArrowDown'?e.target.nextElementSibling:e.target.previousElementSibling||search)?.focus()
  };
  const grip=$('libraryGrip');
  function width(px){
    if(!px)panel.style.removeProperty('--pane');
    else panel.style.setProperty('--pane',Math.max(212,Math.min(560,innerWidth-836,px))+'px');
    grip.setAttribute('aria-valuenow',String(Math.round(panel.offsetWidth*100/innerWidth)))
  }
  grip.onpointerdown=e=>{if(e.button===0)grip.setPointerCapture(e.pointerId)};
  grip.onpointermove=e=>{if(grip.hasPointerCapture(e.pointerId))width(e.clientX)};
  grip.onlostpointercapture=()=>resize();
  grip.ondblclick=()=>{width();resize()};
  grip.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','Home'].includes(e.key))return;
    e.preventDefault();
    width(e.key==='Home'?0:panel.offsetWidth+(e.key==='ArrowLeft'?-24:24));resize()
  };
  compact.onchange=()=>toggle(!compact.matches);
  width();
  toggle(!compact.matches);render();
  return {set,select,scan,toggle,translate:()=>{const offset=tree.scrollTop;scan(scanning,warning);render();tree.scrollTop=offset}}
}
