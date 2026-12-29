// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
import {tr} from './language.mjs';
// Big-endian Java NBT. Long arrays stay in their original byte order.
// Keep tag types even for unknown data (item stacks, names, mod metadata).
export const node = (t,v) => ({t,v});
export const byteArray = a => node(7,a);
export const int = v => node(3,v);
export const str = v => node(8,v);
export const compound = v => node(10,v);
export const list = (v=[],sub=10) => ({t:9,v,sub});
export const val = (o,k,d) => o?.[k]?.v ?? d;
export function check(ok,msg=tr('Повреждены данные схемы.','The schematic contains invalid data.')) { if(!ok) throw Error(msg) }
const utf=new TextDecoder('utf-8',{ignoreBOM:true});
const enc=new TextEncoder();
function fromJava(b) {
  // DataInput.readUTF also allows encoded NUL and UTF-16 surrogate pairs.
  if(!b.includes(192) && !b.includes(237)) return utf.decode(b);
  const s=[]; let start=0;
  for(let i=0;i<b.length;i++) {
    if(b[i]===192 && b[i+1]===128) {
      s.push(utf.decode(b.subarray(start,i)),'\0'); start=(i+=1)+1;
    } else if(b[i]===237 && (b[i+1]&224)===160 && i+2<b.length) {
      s.push(utf.decode(b.subarray(start,i)),String.fromCharCode(0xd000|((b[i+1]&63)<<6)|(b[i+2]&63)));
      start=(i+=2)+1;
    }
  }
  return s.join('')+utf.decode(b.subarray(start));
}
function toJava(s) {
  if(!/[\0\ud800-\udfff]/.test(s)) return enc.encode(s);
  const a=[];
  for(let i=0;i<s.length;i++){
    const c=s.charCodeAt(i);
    if(c && c<128) a.push(c);
    else if(c<2048) a.push(192|(c>>6),128|(c&63));
    else a.push(224|(c>>12),128|(c>>6&63),128|(c&63));
  }
  return Uint8Array.from(a);
}
export function readNBT(b){
  let p=0,count=0;
  const d=new DataView(b.buffer,b.byteOffset,b.byteLength);
  function take(n){const i=p;p+=n;check(n>=0 && p<=b.length,tr('Файл оборван или повреждён.','The file is truncated or corrupt.'));return i}
  function length(){const n=d.getInt32(take(4)); check(n>=0 && n<=b.length);return n}
  function string(){const n=d.getUint16(take(2)),i=take(n);return fromJava(b.subarray(i,i+n))}
  function tag(t,h=0){
    check(h<=128 && ++count<3500000,tr('Слишком сложная структура NBT.','The NBT structure is too complex.'));
    switch(t){
      case 1:return node(t,d.getInt8(take(1)));
      case 2:return node(t,d.getInt16(take(2)));
      case 3:return node(t,d.getInt32(take(4)));
      case 4:return node(t,d.getBigInt64(take(8)));
      case 5:return node(t,d.getFloat32(take(4)));
      case 6:return node(t,d.getFloat64(take(8)));
      case 7:case 12:{
        const n=length()*(t===12?8:1),i=take(n);return node(t,b.subarray(i,i+n));
      }
      case 8:return str(string());
      case 9:{
        const sub=b[take(1)],n=length(),a=[];
        check(n<3500000 && (sub || !n));
        for(let i=0;i<n;i++) a.push(tag(sub,h+1));
        return list(a,sub);
      }
      case 10:{
        const o=Object.create(null); let k;
        while(k=b[take(1)]) {const name=string();o[name]=tag(k,h+1)}
        return compound(o);
      }
      case 11:{
        const n=length();check(n*4<=b.length-p);
        const a=new Int32Array(n);
        for(let i=0;i<n;i++)a[i]=d.getInt32(take(4));
        return node(t,a);
      }
      default:throw Error(tr('Неизвестный тип NBT (','Unknown NBT type (')+t+').');
    }
  }
  check(b[take(1)]===10,tr('Ожидался файл схемы в формате Java NBT.','Expected a Java NBT schematic.'));
  const title=string();return {title,root:tag(10).v}
}
export function writeNBT({title,root}){
  let p=0,b=new Uint8Array(16384),d=new DataView(b.buffer);
  function reserve(n){
    if(p+n>b.length) {const a=new Uint8Array(Math.max(p+n,b.length*2));a.set(b);b=a;d=new DataView(a.buffer)}
  }
  function raw(a){reserve(a.length);b.set(a,p);p+=a.length}
  function string(s){const a=toJava(s);check(a.length<=65535,tr('Слишком длинная строка NBT.','An NBT string is too long.'));reserve(2);d.setUint16(p,a.length);p+=2;raw(a)}
  function size(n){reserve(4);d.setInt32(p,n);p+=4}
  function put({t,v,sub}){
    reserve(8);
    switch(t){
      case 1:d.setInt8(p++,v);break;
      case 2:d.setInt16(p,v);p+=2;break;
      case 3:size(v);break;
      case 4:d.setBigInt64(p,v);p+=8;break;
      case 5:d.setFloat32(p,v);p+=4;break;
      case 6:d.setFloat64(p,v);p+=8;break;
      case 7:case 12:size(v.length/(t===12?8:1));raw(v);break;
      case 8:string(v);break;
      case 9:b[p++]=sub;size(v.length);for(const c of v){check(c.t===sub);put(c)}break;
      case 10:
        for(const [k,c] of Object.entries(v)){reserve(1);b[p++]=c.t;string(k);put(c)}
        reserve(1);b[p++]=0;break;
      case 11:size(v.length);for(const n of v)size(n);break;
      default:throw Error(tr('Невозможно записать тип NBT.','Cannot write this NBT type.'));
    }
  }
  b[p++]=10;string(title);put(compound(root));return b.subarray(0,p)
}
export async function inflate(b) {
  check(b.length>2,tr('Файл пуст или повреждён.','The file is empty or corrupt.'));
  if(b[0]===10)return b;
  const kind=b[0]===31 && b[1]===139?'gzip':b[0]===120?'deflate':null;
  check(kind,tr('Это не Litematica, Sponge или MCEdit. Проверь расширение файла.','Unrecognized file. Choose a Litematica, Sponge or MCEdit schematic.'));
  const stream=new Blob([b]).stream().pipeThrough(new DecompressionStream(kind));
  const reader=stream.getReader(),parts=[];let total=0;
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    total+=value.length;
    if(total>320*1024*1024){await reader.cancel();throw Error(tr('Размер распакованных данных превышает 320 МБ.','Decompressed data exceeds 320 MB.'))}
    parts.push(value)
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer())
}
export async function gzip(b) {
  const stream=new Blob([b]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer())
}
