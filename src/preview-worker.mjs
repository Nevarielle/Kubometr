// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
import {tr} from './language.mjs';
import {decode} from './formats.mjs';
import {builtInPack,prepare} from './models.mjs';

// Render into a small fixed depth buffer. Even large buildings never need a
// second WebGL context or a mesh containing millions of faces in the sidebar.
const W=768,H=576,sin=.45,cos=Math.sqrt(1-sin*sin);
const project=([x,y,z])=>[.8*x-.6*z,sin*(.6*x+.8*z)-cos*y,cos*(.6*x+.8*z)+sin*y];
const invisible=new Set(['minecraft:barrier','minecraft:structure_void','minecraft:light']);
const textureCache=new Map();
let pack,assets,store,writes=0;

// In an orthographic projection each textured quad is a parallelogram.
// Invert its two edge vectors just once per block state, not per occurrence.
function plane(face,s){
  const [a,b,,c]=face.pts.map(project);
  const ux=(b[0]-a[0])*s,uy=(b[1]-a[1])*s,vx=(c[0]-a[0])*s,vy=(c[1]-a[1])*s;
  const det=ux*vy-uy*vx;
  if(det>=-1e-6)return null;
  const [p,q,,r]=face.uv;
  return {
    x:a[0]*s,y:a[1]*s,z:a[2],zu:b[2]-a[2],zv:c[2]-a[2],
    left:Math.min(0,ux)+Math.min(0,vx),right:Math.max(0,ux)+Math.max(0,vx),
    top:Math.min(0,uy)+Math.min(0,vy),bottom:Math.max(0,uy)+Math.max(0,vy),
    uX:vy/det,uY:-vx/det,vX:-uy/det,vY:ux/det,
    tx:p[0]*16,ty:p[1]*16,txU:(q[0]-p[0])*16,txV:(r[0]-p[0])*16,
    tyU:(q[1]-p[1])*16,tyV:(r[1]-p[1])*16,
    tile:face.tid*1024,light:face.bright*1.06,side:face.cull
  }
}
async function draw(doc){
  if(!doc.total)throw Error(tr('В схеме только воздух','This schematic contains only air'));
  const {models,pixels}=await prepare(doc,pack,textureCache);
  const [w,,l]=doc.size,layer=w*l,grid=doc.grid;
  const [a,b]=doc.bounds,extent=b.map((v,i)=>v-a[i]+1);
  const s=.98*Math.min(W/(.8*extent[0]+.6*extent[2]),H/(cos*extent[1]+sin*(.6*extent[0]+.8*extent[2])));
  const origin=project(a.map((v,i)=>v+extent[i]/2));
  const left=W/2-origin[0]*s,top=H/2-origin[1]*s;
  const rgba=new ImageData(W,H),out=rgba.data,depth=new Float32Array(W*H).fill(-Infinity);
  const neighbors=new Uint16Array(6);
  const faces=models.map((m,id)=>invisible.has(doc.pal.entries[id].name)?[]:m.faces.map(f=>plane(f,s)).filter(Boolean));
  const solid=models.map((m,i)=>m.solid&&faces[i].length>0);
  function raster(f,px,py,pz,glass){
    const x=px+f.x-.5,y=py+f.y-.5,z=pz+f.z;
    const x0=Math.max(0,Math.ceil(x+f.left)),x1=Math.min(W-1,Math.floor(x+f.right));
    if(x0>x1)return;
    const y0=Math.max(0,Math.ceil(y+f.top)),y1=Math.min(H-1,Math.floor(y+f.bottom));
    for(let j=y0;j<=y1;j++){
      let u=(x0-x)*f.uX+(j-y)*f.uY,v=(x0-x)*f.vX+(j-y)*f.vY;
      for(let i=x0,k=j*W+x0;i<=x1;i++,k++,u+=f.uX,v+=f.vX){
        if(u<-.000001||v<-.000001||u>1.000001||v>1.000001)continue;
        const d=z+u*f.zu+v*f.zv;
        if(d<depth[k]-.00001)continue;
        const tx=Math.min(15,Math.max(0,(f.tx+u*f.txU+v*f.txV)|0));
        const ty=Math.min(15,Math.max(0,(f.ty+u*f.tyU+v*f.tyV)|0));
        const t=f.tile+(16*ty+tx)*4,alpha=pixels[t+3];
        if(alpha<14)continue;
        depth[k]=d;
        const o=k*4,opacity=glass?Math.min(.78,alpha/255):1,behind=(1-opacity)*out[o+3]/255;
        const total=opacity+behind,light=f.light*opacity;
        for(let c=0;c<3;c++)out[o+c]=(pixels[t+c]*light+out[o+c]*behind)/total;
        out[o+3]=255*total
      }
    }
  }
  // The second pass blends glass and water over the opaque surfaces behind them.
  const passes=models.some(m=>m.trans)?2:1;
  for(let pass=0;pass<passes;pass++)for(let y=a[1];y<=b[1];y++){
    if(!doc.totals[y])continue;
    for(let z=a[2];z<=b[2];z++){
      let i=y*layer+z*w+a[0];
      for(let x=a[0];x<=b[0];x++,i++){
        const id=grid[i];if(!id||!faces[id].length)continue;
        const m=models[id];if(!!pass!==m.trans)continue;
        neighbors[0]=x<b[0]?grid[i+1]:0;neighbors[1]=x>a[0]?grid[i-1]:0;
        neighbors[2]=y<b[1]?grid[i+layer]:0;neighbors[3]=y>a[1]?grid[i-layer]:0;
        neighbors[4]=z<b[2]?grid[i+w]:0;neighbors[5]=z>a[2]?grid[i-w]:0;
        const fx=left+s*(.8*x-.6*z),fy=top+s*(sin*(.6*x+.8*z)-cos*y),fz=cos*(.6*x+.8*z)+sin*y;
        for(const f of faces[id]){
          const n=f.side<0?0:neighbors[f.side];
          if(n&&(solid[n]||m.full&&models[n].full&&m.k===models[n].k))continue;
          raster(f,fx,fy,fz,m.trans)
        }
      }
    }
  }
  // Trim empty corners, including air around towers or long diagonal builds.
  let x0=W,y0=H,x1=-1,y1=-1;
  for(let y=0,k=3;y<H;y++)for(let x=0;x<W;x++,k+=4)if(out[k]){
    if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;y1=y
  }
  if(x1<0)throw Error(tr('Нет видимых блоков','No visible blocks'));
  const source=new OffscreenCanvas(W,H),target=new OffscreenCanvas(W/2,H/2);
  source.getContext('2d').putImageData(rgba,0,0);
  const ctx=target.getContext('2d'),width=x1-x0+1,height=y1-y0+1;
  const scale=.94*Math.min(target.width/width,target.height/height);
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(source,x0,y0,width,height,(target.width-width*scale)/2,(target.height-height*scale)/2,width*scale,height*scale);
  return target.convertToBlob({type:'image/webp',quality:.92})
}

// Cache by file content, so a replaced or renamed file cannot inherit another
// building's picture. CacheStorage is local to the Windows viewer's own profile.
async function preview(bytes,name){
  let cache,key;
  if(store)try{
    cache=await store;
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    key='https://kubometr.local/preview/'+Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('');
    const hit=await cache.match(key);
    if(hit)return {blob:await hit.blob(),dimensions:hit.headers.get('X-Size')}
  }catch{store=cache=null}
  const doc=await decode(bytes,name);
  if(!pack){pack=builtInPack(assets).pack;assets=null}
  const blob=await draw(doc),dimensions=doc.size.join(' × ');
  if(cache)try{
    await cache.put(key,new Response(blob,{headers:{'X-Size':dimensions}}));
    if(writes++%24===0){
      const keys=await cache.keys();
      for(const old of keys.slice(0,Math.max(0,keys.length-360)))await cache.delete(old)
    }
  }catch{store=null}
  return {blob,dimensions}
}
self.onmessage=async({data})=>{
  if(data.assets){
    assets=data.assets;
    if(data.persist&&self.caches){
      const kind=assets==='portable'?'standard':typeof assets==='string'?'builtin':'local';
      store=caches.open('kubometr-thumbs-2-'+kind).catch(()=>null)
    }
    return
  }
  try{self.postMessage(await preview(data.bytes,data.name))}
  catch(e){self.postMessage({error:e.message||tr('Нет превью','No preview')})}
};
