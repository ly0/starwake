"""Assemble the two optical levels, cockpit portraits and physical bounds.
Run from the project root after yard.py and portraits.mjs with the same staging dir.
The installed resource set and limits can be verified without Blender.
Installation also regenerates flight and inspection data using Node and
Chrome. The --check mode never launches the renderer or writes files.
"""
from pathlib import Path
import argparse
import json
import hashlib
import shutil
import struct
import subprocess
import tempfile
import os
import register

HERE=Path(__file__).resolve().parent
RESOURCE=HERE.parents[2]/'web/media/hulls'
LEDGER=HERE/'limits.json'
FILES=('.bin','-far.bin','.webp')

def measure(src, length):
 data=src.read_bytes()
 magic,base,n,i,m,j=struct.unpack_from('<4s5I',data)
 assert magic==b'SWF1' and base==n and min(i,j)>0 and (i+j)%3==0,src
 off=24+(base+3)//4*4
 hi=[-32768]*3
 lo=[32767]*3
 maximum=0
 for v,k in [(n,i),(m,j)]:
  coords=struct.iter_unpack('<hhh6x',memoryview(data)[off:off+v*12])
  for x,y,z in coords:
   if x>hi[0]:hi[0]=x
   if y>hi[1]:hi[1]=y
   if z>hi[2]:hi[2]=z
   if x<lo[0]:lo[0]=x
   if y<lo[1]:lo[1]=y
   if z<lo[2]:lo[2]=z
   maximum=max(maximum,x*x+y*y+z*z)
  off+=v*12
  assert max(memoryview(data)[off:off+k*4].cast('I'))<v,src
  off+=k*4
 assert off==len(data)
 scale=length/(hi[0]-lo[0])
 import math
 return (i+j)//3,math.ceil(scale*1000*math.sqrt(maximum)),round((hi[2]-lo[2])*scale,2),round((hi[1]-lo[1])*scale,2)

def rebuild_views(models):
    """Rebuild the derivatives of the calibrated steel and full envelope.

    The physical, visible and stationary surfaces are different. Vents must
    come before collectors because they reserve space on the same plating.
    The radar baker only needs the refitted models and writes its contact
    sheet outside the project.
    """
    top = HERE.parents[2]
    for script in ('axes', 'vents', 'collectors', 'pioneer/transfers', 'sections'):
        subprocess.run(['node', f'tools/ship/{script}.mjs'], cwd=top, check=True)
    if models:
        env = {k: v for k,v in os.environ.items() if not k.startswith('SW_ONLY_')}
        with tempfile.TemporaryDirectory(prefix='ship-survey-') as proof:
            env.update(SW_ONLY_MODEL=','.join('ship'+m for m in models), SW_TEST_ARTIFACTS=proof)
            subprocess.run(['node','tools/ship/projections.mjs'],cwd=top,env=env,check=True)


def assemble(root,check):
 refreshed=[]
 sheet=RESOURCE/'manifest.json'
 manifest=json.loads(sheet.read_text())
 table={}
 hulls=json.loads((register.SIM/'catalog.json').read_text())['hulls']
 seen={suffix:set()for suffix in FILES}
 for i,h in enumerate(hulls[8:],start=8):
  model=str(register.model_id(i))
  if not check and (root/(model+'.json')).is_file():
   refreshed.append(model)
   raw=json.loads((root/(model+'.json')).read_text())
   assert i==raw['hull'] and raw['drives']
   manifest[model]={k:raw[k]for k in ('color','drives','paint','proxy','triangles')}
   manifest[model]['length']=h['length']
   for field in ('rotors','locks','shutters','vanes','distantVanes','projectors','distantProjectors','kilns','distantKilns'):
    if field in raw:manifest[model][field]=raw[field]
  meta=manifest[model]
  if not check:meta['yard']=h['yard']
  assert meta['yard']==h['yard'] and meta['yard'] in (1,2,3,4)
  assert meta['length']==h['length']
  row={}
  for suffix in FILES:
   src=root/(model+suffix)
   if not src.exists() and not check and not (root/(model+'.json')).is_file():src=RESOURCE/src.name
   data=src.read_bytes()
   tag=hashlib.sha256(data).hexdigest()
   assert tag not in seen[suffix],src
   seen[suffix].add(tag)
   row[suffix]=tag
   if suffix=='.webp':
    assert data[:4]==b'RIFF' and data[8:12]==b'WEBP' and len(data)>4096
   else:
    count,radius,beam,height=measure(src,h['length'])
    assert count==meta['triangles' if suffix=='.bin' else 'proxy']
    if suffix=='.bin':
     row.update(radiusMM=radius,beam=beam,height=height)
    else:row['radiusMM']=max(radius,row['radiusMM'])
   if not check and src.resolve()!=(RESOURCE/src.name).resolve():
    shutil.copyfile(src,RESOURCE/src.name)
  assert row['radiusMM']>=h['length']*500 and min(row['beam'],row['height'])>0
  table[str(i)]=row
 register.emit(sheet,json.dumps(manifest,sort_keys=True,indent=2)+'\n',check)
 register.emit(LEDGER,'{\n'+',\n'.join(json.dumps(k)+':'+json.dumps(v,sort_keys=True) for k,v in table.items())+'\n}\n',check)
 register.build(check)
 # Every gate and station carries the full hull clearance table. Build
 # these charts from the new catalogue before any helm preview can use it.
 subprocess.run(['node', str(HERE.parent/'fairways.mjs')]+(['--check'] if check else []),check=True)
 if not check:rebuild_views(refreshed)
 print('Verified',len(table),'unique hulls per optical level and portrait')

if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('root',type=Path,default=RESOURCE,nargs='?')
 p.add_argument('--check',action='store_true')
 args=p.parse_args()
 assert args.check or args.root!=RESOURCE,'Use a separate build directory'
 assemble(args.root,args.check)

