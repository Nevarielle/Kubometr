# SPDX-License-Identifier: AGPL-3.0-only
# Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
"""Independent check of the native 'Save copy' test output against both input files."""
from pathlib import Path
import os, nbtlib, numpy as np
root=Path(os.environ.get('SCHEMS',Path('tests/fixtures')))
results=Path('results')
def read_lite(t):
    assert len(t['Regions'])==1
    reg=next(iter(t['Regions'].values()))
    w,h,l=(abs(int(reg['Size'][k])) for k in 'xyz')
    def canon(s):return str(s['Name'])+str(sorted((str(k),str(v)) for k,v in s.get('Properties',{}).items()))
    keys=np.array([canon(s) for s in reg['BlockStatePalette']],dtype=object)
    bits=max(2,(len(keys)-1).bit_length())
    data=reg['BlockStates'].astype('<i8').tobytes()
    buf=np.unpackbits(np.frombuffer(data,dtype='uint8'),bitorder='little')[:w*h*l*bits]
    idx=buf.reshape(-1,bits).astype('uint32').dot(1<<np.arange(bits))
    states=keys[idx].reshape((h,l,w))
    assert (states!='minecraft:air[]').sum()==t['Metadata']['TotalBlocks']
    return states,reg
def read_schem(t):
    w,h,l=[int(t[k]) for k in ('Width','Height','Length')]
    fields=t.get('Blocks',t)
    def canon(key):
        name,_,props=key.partition('[')
        return name+str(sorted(tuple(pair.split('=')) for pair in props.rstrip(']').split(',') if pair))
    pal=fields['Palette']
    names=np.array([canon(s) for s in sorted(pal,key=pal.get)],dtype=object)
    data=fields['Data' if t['Version']==3 else 'BlockData'].astype('uint8')
    if max(pal.values())<128:return names[data].reshape(h,l,w)
    ids=[];v=shift=0
    for c in data.tolist():
        v|=(c&127)<<shift
        if c&128:shift+=7
        else:ids.append(v);v=shift=0
    assert shift==0
    return names[ids].reshape(h,l,w)
for name in ['warehouse.litematic','town.schem']:
    ext=Path(name).suffix
    src=nbtlib.load(root/name)
    saved=max(results.glob('ui-*'+ext),key=lambda p:p.stat().st_mtime)
    out=nbtlib.load(saved)
    assert out['Metadata']['Name']==saved.stem
    full=nbtlib.load(results/('full'+ext))
    if ext=='.litematic':
        a,r=read_lite(src);b,s=read_lite(out);f,fr=read_lite(full)
        assert dict(r['Size'])==dict(fr['Size']) and r['Position']==fr['Position']
        assert r['TileEntities']==fr['TileEntities']
        assert s['Size']['x']==-18
        assert tuple(s['Position'][k] for k in 'xyz')==(19,1,3)
        keep=[]
        for t in r['TileEntities']:
            q=t.copy()
            for k,m in zip('xyz',(2,1,3)):q[k]=nbtlib.Int(t[k]-m)
            if min(q[k] for k in 'xyz')>=0:keep.append(q)
        assert keep==s['TileEntities']
        print('Container metadata verified:',len(keep))
        gone=nbtlib.load(results/'nobarrels.litematic')
        assert list(gone['Regions']['Unnamed']['TileEntities'])==[x for x in r['TileEntities'] if x['id']!='minecraft:barrel']
    else:
        a=read_schem(src);b=read_schem(out);f=read_schem(full)
        assert list(out['Offset'])==list(src['Offset']+[2,1,3])
        assert all(src['Metadata']['WEOffset'+axis]+n==out['Metadata']['WEOffset'+axis] for axis,n in zip('XYZ',[2,1,3]))
    assert (a==f).all()
    assert (a[1:,3:,2:]==b).all()
    print(name, 'unchanged cells checked:',a.size,'cropped cells checked:',b.size)
    target=Path(name).stem+('.schem' if ext=='.litematic' else '.litematic')
    converted=max(results.glob('conversion-*/Мои схемы/'+target),key=lambda p:p.stat().st_mtime)
    copy=nbtlib.load(converted)
    if ext=='.litematic':
        copy=copy['Schematic']
        assert copy['Version']==3 and copy['DataVersion']==src['MinecraftDataVersion']
        assert list(copy['Offset'])==[0,0,0]
        actual=read_schem(copy)
        containers={tuple(item['Pos']):item for item in copy['Blocks']['BlockEntities']}
        assert len(containers)==len(r['TileEntities'])==84
        for tile in r['TileEntities']:
            entry=containers[tuple(tile[k] for k in 'xyz')]
            assert entry['Id']==tile['id']
            assert entry['Data']=={k:v for k,v in tile.items() if k not in ['x','y','z','id']}
    else:
        assert copy['Version']==6 and copy['MinecraftDataVersion']==src['DataVersion']
        actual,lite=read_lite(copy)
        assert all(lite['Position'][k]==src['Metadata']['WEOffset'+k.upper()] for k in 'xyz')
    assert copy['Metadata']['Name']==converted.stem
    assert a.shape==actual.shape and (a==actual).all()
    print('Converted copy, state and NBT checks passed:',target,a.size)
