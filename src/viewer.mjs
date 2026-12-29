// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
import {tr} from './language.mjs';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {prepare,D} from './models.mjs';
import {check} from './nbt.mjs';

const V=(...v)=>new T.Vector3(...v);
const shader={
  vertexShader:`attribute vec3 tile; attribute float light;
    varying vec3 tc,xyz; varying float lum;
    void main(){
      tc=tile; xyz=position; lum=light/200.;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader:`precision highp sampler2DArray;
    uniform sampler2DArray tex;
    uniform bool glass, outlines;
    varying vec3 tc,xyz; varying float lum;
    void main(){
      vec4 c=texture(tex,tc);
      if(outlines){
        vec3 w=fwidth(xyz);
        vec3 dist=abs(fract(xyz-.5)-.5)/max(w,vec3(.000001));
        vec3 lines=(1.-smoothstep(vec3(.05),vec3(.93),dist))*step(vec3(.00001),w)*(1.-smoothstep(vec3(.09),vec3(.23),w));
        c.rgb=mix(c.rgb,vec3(.026,.045,.065),.52*max(lines.x,max(lines.y,lines.z)));
      }
      if(c.a<0.055)discard;
      float a=glass?min(.78,c.a):1.;
      gl_FragColor=vec4(c.rgb*lum,a);
    }`
};
const MAX=16384;
class Builder {
  constructor(group,material){
    this.group=group;this.material=material;this.n=0;
    this.positions=new Float32Array(MAX*12);this.tile=new Float32Array(MAX*12);
    this.light=new Uint8Array(MAX*4);this.indices=new Uint16Array(MAX*6);this.ranges=[];
  }
  face(f,x,y,z,occlusion){
    if(this.n===MAX)this.flush();
    let last=this.ranges[this.ranges.length-1];
    if(!last||last.y!==y){last={y,start:this.n*6,end:0};this.ranges.push(last)}
    const v=this.n*4;
    for(let k=0;k<4;k++){
      const i=(v+k)*3,p=f.pts[k];
      this.positions[i]=x+p[0];this.positions[i+1]=y+p[1];this.positions[i+2]=z+p[2];
      this.tile[i]=f.uv[k][0];this.tile[i+1]=f.uv[k][1];this.tile[i+2]=f.tid;
      this.light[v+k]=Math.round(200*f.bright*(occlusion?occlusion[k]:1))
    }
    const i=this.n*6,b=this.indices;
    if(occlusion && occlusion[0]+occlusion[2]>occlusion[1]+occlusion[3]){
      b[i]=v;b[i+1]=v+1;b[i+2]=v+3;b[i+3]=v+1;b[i+4]=v+2;b[i+5]=v+3
    }else{
      b[i]=v;b[i+1]=v+1;b[i+2]=v+2;b[i+3]=v;b[i+4]=v+2;b[i+5]=v+3
    }
    last.end=++this.n*6
  }
  flush(){
    if(!this.n)return;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(this.positions.slice(0,this.n*12),3));
    g.setAttribute('tile',new T.BufferAttribute(this.tile.slice(0,this.n*12),3));
    g.setAttribute('light',new T.BufferAttribute(this.light.slice(0,this.n*4),1,false));
    g.setIndex(new T.BufferAttribute(this.indices.slice(0,this.n*6),1));
    const mesh=new T.Mesh(g,this.material);mesh.userData.ranges=this.ranges;
    this.group.add(mesh);this.ranges=[];this.n=0;
  }
}
function clearGroup(group){
  for(const m of group.children)m.geometry.dispose();
  group.clear()
}
function surface(doc,models,quick,materials){
  const [w,h,l]=doc.size,plane=w*l,grid=doc.grid;
  const solid=new Uint8Array(models.map(m=>m.solid?1:0));
  const group=new T.Group(),caps=new T.Group();
  const a=new Builder(group,materials[0]),b=new Builder(group,materials[1]);
  const top=new Builder(caps,materials[0]),topGlass=new Builder(caps,materials[1]);
  const neighbors=new Int32Array(6),shades=[1,1,1,1];
  const ambient=(x,y,z)=>x>=0&&x<w&&y>=0&&y<h&&z>=0&&z<l?solid[grid[x+z*w+y*plane]]:0;
  function occlude(f,x,y,z){
    const d=D[f.cull];x+=d[0];y+=d[1];z+=d[2];
    for(let k=0;k<4;k++){
      const p=f.pts[k],i=p[0]<.5?-1:1,j=p[1]<.5?-1:1,q=p[2]<.5?-1:1;
      let a,b,c;
      if(d[0]){a=ambient(x,y+j,z);b=ambient(x,y,z+q);c=ambient(x,y+j,z+q)}
      else if(d[1]){a=ambient(x+i,y,z);b=ambient(x,y,z+q);c=ambient(x+i,y,z+q)}
      else{a=ambient(x+i,y,z);b=ambient(x,y+j,z);c=ambient(x+i,y+j,z)}
      shades[k]=1-(a&&b?3:a+b+c)*.105;
    }
    return shades
  }
  let faces=0;
  function layer(y,cap=-1){
    if(y<0||y>=h||!doc.totals[y])return;
    let i=y*plane;
    for(let z=0;z<l;z++)for(let x=0;x<w;x++,i++){
      const id=grid[i];if(!id)continue;
      const m=models[id];if(!m.faces.length)continue;
      neighbors[0]=x<w-1?grid[i+1]:0;neighbors[1]=x?grid[i-1]:0;
      neighbors[2]=y<h-1?grid[i+plane]:0;neighbors[3]=y?grid[i-plane]:0;
      neighbors[4]=z<l-1?grid[i+w]:0;neighbors[5]=z?grid[i-w]:0;
      for(let j=0;j<m.faces.length;j++){
        const f=m.faces[j],d=f.cull;
        if(cap>=0 && d!==cap)continue;
        const n=d>=0?neighbors[d]:0;
        const hidden=!!solid[n] || (m.full && models[n].full && m.k===models[n].k);
        if(cap>=0){
          if(hidden)(m.trans?topGlass:top).face(f,x,y,z,null);
        }else if(!hidden){
          if(++faces>2300000)throw Error(tr('Слишком много видимых граней. Попробуй схему меньшего размера.','Too many visible faces. Try a smaller schematic.'));
          (m.trans?b:a).face(f,x,y,z,!quick&&f.ao?occlude(f,x,y,z):null)
        }
      }
    }
  }
  for(let y=0;y<h;y++)layer(y);
  a.flush();b.flush();
  function slice(lo,hi){
    for(const mesh of group.children){
      const ranges=mesh.userData.ranges;
      let start=-1,end=0;
      for(const r of ranges){
        if(r.y<lo)continue;if(r.y>hi)break;
        if(start<0)start=r.start;end=r.end
      }
      mesh.visible=start>=0;
      if(mesh.visible)mesh.geometry.setDrawRange(start,end-start)
    }
    clearGroup(caps);
    if(hi<h-1)layer(hi,2);
    if(lo>0)layer(lo,3);
    top.flush();topGlass.flush()
  }
  return {group,caps,slice,faces}
}
function outline(color,all=false) {
  const edges=new T.EdgesGeometry(new T.BoxGeometry(1,1,1));
  const m=new T.LineSegments(edges,new T.LineBasicMaterial({color,depthTest:!all,transparent:true,opacity:.98}));
  m.renderOrder=5;m.visible=false;return m
}
function setBox(m,box) {
  m.visible=!!box;if(!box)return;
  m.position.fromArray(box[0].map((n,i)=>(n+box[1][i]+1)/2));
  m.scale.fromArray(box[0].map((n,i)=>box[1][i]-n+1.016))
}
function floorGrid(){
  const m=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    uniforms:{stepSize:{value:1},center:{value:V()},radius:{value:1}},
    vertexShader:'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
    fragmentShader:'varying vec3 p;uniform float stepSize;uniform float radius;uniform vec3 center;float line(vec2 s){vec2 d=abs(fract(s-.5)-.5)/max(fwidth(s),vec2(.00001));return 1.-min(min(d.x,d.y),1.);}void main(){vec2 q=p.xz/stepSize;float f=1.-smoothstep(radius*.19,radius,length(p.xz-center.xz));float a=line(q)*.115+line(q/5.)*.118;gl_FragColor=vec4(.60,.72,.82,a*f);}'
  }));
  m.rotation.x=-Math.PI/2;m.renderOrder=-4;return m
}
function shadow(doc){
  const c=document.createElement('canvas'),[w,h,l]=doc.size;
  const factor=Math.min(6,640/Math.max(w,l));
  c.width=Math.ceil((w+6)*factor);c.height=Math.ceil((l+6)*factor);
  const ctx=c.getContext('2d');
  const mask=document.createElement('canvas');mask.width=c.width;mask.height=c.height;
  const p=mask.getContext('2d');
  p.fillStyle='#01050a';
  const y=doc.bounds[0][1];
  for(let z=0;z<l;z++)for(let x=0;x<w;x++){
    for(let b=y;b<Math.min(h,y+6);b++)if(doc.grid[x+w*(z+l*b)]){
      p.fillRect((x+3)*factor,(z+3)*factor,factor+.5,factor+.5);break;
    }
  }
  ctx.filter='blur('+Math.max(2,factor*.85)+'px)';ctx.drawImage(mask,0,0);
  const m=new T.Mesh(new T.PlaneGeometry(w+6,l+6),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,opacity:.72,depthWrite:false}));
  m.rotation.x=-Math.PI/2;m.position.set(w/2,y-.025,l/2);m.renderOrder=-2;return m
}
const directions={home:[.84,.68,1.12],top:[0,1,.00002],front:[0,0,1],right:[1,0,0],back:[0,0,-1],left:[-1,0,0]};
export class Viewer{
  constructor(host,axis,onPick,onHover){
    this.host=host;this.axis=axis;
    const renderer=this.renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));host.prepend(renderer.domElement);
    const canvas=renderer.domElement;canvas.id='scene';
    const scene=this.scene=new T.Scene();
    this.cropBox=outline(0xffbc53,true);this.hover=outline(0xffffff);this.selection=outline(0xffaf35,true);
    this.floor=floorGrid();scene.add(this.floor,this.cropBox,this.hover,this.selection);
    this.ortho=new T.OrthographicCamera(-1,1,1,-1,.02,10000);
    this.persp=new T.PerspectiveCamera(32,1,.05,10000);
    this.cam=this.ortho;this.cam.position.set(22,15,25);
    const c=this.c=new OrbitControls(this.cam,canvas);c.enableDamping=false;c.zoomToCursor=true;
    c.minDistance=.6;c.maxPolarAngle=Math.PI-.00002;c.screenSpacePanning=true;
    c.addEventListener('change',()=>this.draw());
    let press,point;
    canvas.addEventListener('pointerdown',e=>{press=[e.clientX,e.clientY];this.hover.visible=false;onHover(null);this.draw()});
    canvas.addEventListener('pointerup',e=>{
      if(press && e.button===0 && Math.hypot(press[0]-e.clientX,press[1]-e.clientY)<4)onPick(this.pick(e));
      press=null
    });
    canvas.addEventListener('pointerleave',()=>{this.hover.visible=false;point=null;onHover(null);this.draw()});
    canvas.addEventListener('pointermove',e=>{
      if(e.buttons||!this.doc)return;
      const pos=this.pick(e);
      if(String(pos)===String(point) && this.hover.visible)return;
      point=pos;setBox(this.hover,pos&&[pos,pos]);onHover(pos);this.draw()
    });
    new ResizeObserver(()=>this.resize()).observe(host);this.resize()
  }
  resize(){
    const w=this.host.clientWidth,h=this.host.clientHeight;if(!w||!h)return;
    this.renderer.setSize(w,h,false);this.aspect=w/h;
    this.persp.aspect=this.aspect;this.persp.updateProjectionMatrix();
    this.ortho.left=-this.aspect;this.ortho.right=this.aspect;this.ortho.updateProjectionMatrix();this.draw()
  }
  async load(doc,pack,reset=true,hidden=new Set()){
    const {models:source,pixels,quick}=await prepare(doc,pack);
    const models=this.masked(doc,source,hidden);
    const tex=new T.DataArrayTexture(pixels,16,16,pixels.length/1024);
    const gl=this.renderer.getContext();
    check(tex.image.depth<=gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS),tr('В файле слишком много разных текстур для этой видеокарты.','This schematic uses more textures than your graphics card supports.'));
    tex.magFilter=T.NearestFilter;tex.minFilter=T.NearestMipmapLinearFilter;
    tex.generateMipmaps=true;tex.needsUpdate=true;
    const materials=[false,true].map(glass=>new T.ShaderMaterial({...shader,
      uniforms:{tex:{value:tex},glass:{value:glass},outlines:{value:false}},transparent:glass,depthWrite:!glass,side:glass?T.DoubleSide:T.FrontSide
    }));
    const geometry=surface(doc,models,quick,materials);
    if(this.surf){
      for(const g of [this.surf.group,this.surf.caps]){clearGroup(g);this.scene.remove(g)}
      this.materials.forEach(m=>m.dispose());this.tex.dispose();
      this.scene.remove(this.shade);this.shade.geometry.dispose();this.shade.material.map.dispose();this.shade.material.dispose()
    }
    this.doc=doc;this.models=models;this.source=source;this.surf=geometry;this.materials=materials;this.tex=tex;this.quick=quick;
    this.shade=shadow(doc);this.scene.add(geometry.group,geometry.caps,this.shade);
    this.hover.visible=this.cropBox.visible=this.selection.visible=false;
    const [w,h,l]=doc.size,R=Math.max(...doc.size,10);
    this.floor.position.set(w/2,doc.bounds[0][1]-.06,l/2);this.floor.scale.setScalar(R*2);
    const u=this.floor.material.uniforms;u.center.value.copy(this.floor.position);u.radius.value=R*1.38;
    u.stepSize.value=R>380?8:R>150?4:R>80?2:1;
    this.c.maxDistance=R*10;this.c.minZoom=.16/R;this.c.maxZoom=3;
    this.slice(0,h-1);
    if(reset)this.view('home');else this.draw();
  }
  masked(doc,source,hidden){
    return source.map((m,i)=>hidden.has(doc.pal.entries[i].name)?{faces:[],solid:false,icon:m.icon}:m)
  }
  showMaterials(hidden){
    const models=this.masked(this.doc,this.source,hidden);
    const geometry=surface(this.doc,models,this.quick,this.materials);
    for(const g of [this.surf.group,this.surf.caps]){clearGroup(g);this.scene.remove(g)}
    this.models=models;this.surf=geometry;
    this.scene.add(geometry.group,geometry.caps);this.slice(this.lo,this.hi)
  }
  slice(lo,hi){
    this.lo=lo;this.hi=hi;this.surf.slice(lo,hi);
    for(const m of this.materials)m.uniforms.outlines.value=this.floor.visible && lo===hi;
    this.shade.visible=lo<=this.doc.bounds[0][1];
    this.floor.position.y=Math.max(lo,this.doc.bounds[0][1])-.06;
    this.hover.visible=false;this.draw()
  }
  select(pos){setBox(this.selection,pos&&[pos,pos]);this.draw()}
  crop(box){setBox(this.cropBox,box);this.draw()}
  changeProjection(){
    const c=this.c,old=this.cam,d=old.position.clone().sub(c.target);
    const tan=Math.tan(this.persp.fov*Math.PI/360);
    if(old===this.persp){
      this.cam=this.ortho;this.ortho.zoom=1/(d.length()*tan);
      d.setLength(Math.max(...this.doc.size)*2+10)
    }else{
      this.cam=this.persp;d.setLength(1/(this.ortho.zoom*tan))
    }
    this.cam.position.copy(c.target).add(d);this.cam.updateProjectionMatrix();
    c.object=this.cam;c.update();this.draw();return this.cam===this.persp
  }
  view(mode){
    if(!this.doc)return;
    const [lo,hi]=this.doc.bounds.map(x=>x.slice());
    if(this.lo>lo[1]||this.hi<hi[1]){
      lo[1]=this.lo;hi[1]=this.hi;
    }
    const c=this.c,cam=this.cam;
    const dir=directions[mode]?V(...directions[mode]):cam.position.clone().sub(c.target);dir.normalize();
    c.target.fromArray(lo.map((n,i)=>(n+hi[i]+1)*.5));
    const right=V().crossVectors(cam.up,dir).normalize(),up=V().crossVectors(dir,right).normalize();
    const ext=lo.map((n,i)=>(hi[i]+1-n)*.5);
    let half=0,distance=0;
    for(let i=0;i<8;i++){
      const a=V(...ext.map((n,k)=>i&(1<<k)?n:-n));
      const need=Math.max(Math.abs(a.dot(right))/this.aspect,Math.abs(a.dot(up)));
      half=Math.max(half,need);distance=Math.max(distance,need*1.21/Math.tan(16*Math.PI/180)+a.dot(dir))
    }
    const R=Math.max(...this.doc.size);
    cam.far=R*25+100;cam.near=.025;
    if(cam===this.ortho){cam.zoom=.815/half;distance=R*3+10}
    cam.position.copy(c.target).addScaledVector(dir,distance);
    cam.updateProjectionMatrix();c.update();this.draw()
  }
  zoom(factor){
    if(this.cam===this.ortho){
      this.cam.zoom=T.MathUtils.clamp(this.cam.zoom*factor,this.c.minZoom,this.c.maxZoom);
      this.cam.updateProjectionMatrix()
    }else this.cam.position.sub(this.c.target).divideScalar(factor).add(this.c.target);
    this.c.update();this.draw()
  }
  toggleGrid(){
    this.floor.visible=!this.floor.visible;
    for(const m of this.materials)m.uniforms.outlines.value=this.floor.visible && this.lo===this.hi;
    this.draw();return this.floor.visible
  }
  draw(){
    if(this.pending)return;
    this.pending=requestAnimationFrame(()=>{
      this.pending=0;this.renderer.render(this.scene,this.cam);this.drawAxes()
    })
  }
  drawAxes(){
    const c=this.axis.getContext('2d');c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,88,88);
    c.textAlign='center';c.textBaseline='middle';c.font='bold 11px Segoe UI';
    const q=this.cam.quaternion.clone().invert();
    const a=['#ff8279','#82d49b','#75afff'].map((color,i)=>({color,v:V(...D[i*2]).applyQuaternion(q),label:'XYZ'[i]})).sort((a,b)=>a.v.z-b.v.z);
    for(const {color,v,label} of a){
      c.strokeStyle=color;c.fillStyle=color;c.lineWidth=1.9;c.beginPath();c.moveTo(44,44);c.lineTo(44+v.x*23,44-v.y*23);c.stroke();
      c.fillText(label,44+v.x*33,44-v.y*33)
    }
    c.fillStyle='#c4cdd6';c.beginPath();c.arc(44,44,3,0,7);c.fill()
  }
  // Traverse the grid along a single ray. Picking cost depends on depth, not face count.
  pick(e){
    if(!this.doc)return null;
    const r=this.renderer.domElement.getBoundingClientRect(),caster=new T.Raycaster();
    caster.setFromCamera({x:(e.clientX-r.left)/r.width*2-1,y:1-(e.clientY-r.top)/r.height*2},this.cam);
    const ray=caster.ray,[w,h,l]=this.doc.size;
    const box=new T.Box3(V(0,this.lo,0),V(w,this.hi+1,l));
    let start=box.containsPoint(ray.origin)?ray.origin.clone():ray.intersectBox(box,V());if(!start)return null;
    const p=start.addScaledVector(ray.direction,.00001).toArray(),d=ray.direction.toArray(),at=p.map(Math.floor);
    const step=d.map(v=>v>0?1:-1),delta=d.map(v=>Math.abs(1/v)),next=d.map((v,i)=>v?(at[i]+(v>0?1:0)-p[i])/v:Infinity);
    const tmp=V(),offset=V(),a=V(),b=V(),c=V(),u=V();
    while(at[0]>=0&&at[0]<w&&at[1]>=this.lo&&at[1]<=this.hi&&at[2]>=0&&at[2]<l){
      const id=this.doc.grid[at[0]+w*(at[2]+at[1]*l)],m=this.models[id];
      if(m.full)return at;
      if(id && m.faces.length){
        offset.fromArray(at);
        for(const f of m.faces){
          a.fromArray(f.pts[0]).add(offset);b.fromArray(f.pts[1]).add(offset);c.fromArray(f.pts[2]).add(offset);u.fromArray(f.pts[3]).add(offset);
          if(ray.intersectTriangle(a,b,c,false,tmp)||ray.intersectTriangle(a,c,u,false,tmp))return at
        }
      }
      const k=next[0]<next[1]?(next[0]<next[2]?0:2):(next[1]<next[2]?1:2);
      at[k]+=step[k];next[k]+=delta[k]
    }
    return null
  }
}
