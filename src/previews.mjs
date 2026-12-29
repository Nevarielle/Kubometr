// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
import {tr} from './language.mjs';
const $=id=>document.getElementById(id);

export function createPreviews(tree,read,native,assets){
  const source=$('previewWorker').textContent;
  $('previewWorker').remove();
  const popup=$('previewPopup'),popupImage=popup.querySelector('img');
  const visible=new Map(),cache=new Map(),items=new WeakMap();
  let worker,running=false,hovered,timer;
  function hide(){
    clearTimeout(timer);hovered=null;popup.hidden=true;popupImage.removeAttribute('src')
  }
  function enlarge(row){
    const img=row.querySelector('img');
    if(hovered!==row||!img?.src||!row.isConnected||$('library').hidden)return;
    const box=row.getBoundingClientRect(),right=$('library').getBoundingClientRect().right;
    if(innerWidth-right<185)return;
    popupImage.src=img.src;
    popup.querySelector('strong').textContent=items.get(row).path;
    popup.querySelector('small').textContent=cache.get(items.get(row))?.dimensions||'';
    popup.style.left=right+12+'px';
    popup.style.width=Math.min(innerWidth-right-24,360)+'px';
    popup.hidden=false;
    popup.style.top=Math.max(10,Math.min(innerHeight-popup.offsetHeight-12,(box.top+box.bottom-popup.offsetHeight)/2))+'px'
  }
  function hover(row){
    hide();hovered=row;
    timer=setTimeout(()=>{timer=null;enlarge(row)},220);
    pump()
  }
  tree.addEventListener('scroll',hide);
  tree.addEventListener('pointerdown',hide);
  window.addEventListener('resize',hide);
  window.addEventListener('blur',hide);
  window.addEventListener('keydown',e=>{if(e.key==='Escape')hide()});
  function render(row,result){
    const image=row.querySelector('img'),size=row.querySelector('.schemeSize');
    row.classList.remove('loading');
    if(result.error){
      row.dataset.preview='unavailable';
      size.textContent=tr('Нет превью','No preview');size.title=tr('Не удалось построить миниатюру','Could not render the preview');
      return
    }
    if(!image.hasAttribute('src'))image.src=URL.createObjectURL(result.blob);
    row.dataset.preview='ready';
    size.textContent=result.dimensions;
    if(!timer&&hovered===row)enlarge(row)
  }
  function release(row){
    const img=row.querySelector('img');
    if(img?.hasAttribute('src')){URL.revokeObjectURL(img.src);img.removeAttribute('src')}
    delete row.dataset.preview;
    if(hovered===row)hide()
  }
  function generate(bytes,name){
    return new Promise((resolve,reject)=>{
      if(!worker){
        const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
        try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
        worker.postMessage({assets,persist:!!native})
      }
      const stop=()=>{
        clearTimeout(watchdog);worker.terminate();worker=null;
        reject(Error(tr('Не удалось построить миниатюру','Could not render the preview')))
      };
      const watchdog=setTimeout(stop,30000);
      worker.onerror=stop;
      worker.onmessage=e=>{clearTimeout(watchdog);resolve(e.data)};
      worker.postMessage({bytes,name},[bytes.buffer])
    })
  }
  // One decode at a time bounds memory even when scrolling through large files.
  // Only the current DOM rows may receive the result of an outstanding request.
  async function pump(){
    if(running||!visible.size||$('library').hidden)return;
    const rect=tree.getBoundingClientRect();
    const pending=[...visible.keys()].filter(row=>!row.dataset.preview);
    const row=pending.find(r=>r===hovered)||pending.find(r=>r.classList.contains('current'))||
      pending.find(r=>{const b=r.getBoundingClientRect();return b.top<rect.bottom&&b.bottom>rect.top})||pending[0];
    if(!row)return;
    const item=visible.get(row);
    running=true;row.classList.add('loading');
    let result;
    try{result=await generate(await read(item),item.name)}
    catch(e){result={error:e.message}}
    running=false;row.classList.remove('loading');
    cache.set(item,result);
    while(cache.size>192)cache.delete(cache.keys().next().value);
    for(const [target,file] of visible)if(file===item)render(target,result);
    pump()
  }
  const observer=new IntersectionObserver(changes=>{
    for(const {target:row,isIntersecting} of changes){
      if(!row.isConnected)continue;
      if(!isIntersecting){release(row);visible.delete(row);continue}
      const item=items.get(row);
      visible.set(row,item);
      if(cache.has(item))render(row,cache.get(item))
    }
    pump()
  },{root:tree,rootMargin:'100px 0px'});
  function reset(clear=false){
    hide();observer.disconnect();
    for(const row of visible.keys())release(row);
    visible.clear();if(clear)cache.clear()
  }
  function watch(row,item){
    items.set(row,item);
    const thumb=row.querySelector('.schemeThumb');
    thumb.onpointerenter=e=>{if(e.pointerType!=='touch')hover(row)};
    thumb.onpointerleave=hide;
    row.onfocus=()=>{if(row.matches(':focus-visible'))hover(row)};
    row.onblur=hide;
    observer.observe(row)
  }
  return {watch,reset,hide}
}
