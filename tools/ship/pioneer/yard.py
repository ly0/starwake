"""Starwake shipwright, Blender 5.2. X is forward, game Y is up.
Build an editable assembly, its optical proxy and the contact envelope
from the same plan. No downloaded meshes or external add-ons.
"""
from pathlib import Path
import math
from math import sin,cos,tau,pi
import json
import os
import sys
import random
import argparse
import struct
import time
import bpy
from mathutils import Vector as V

sys.dont_write_bytecode=True
HOME=Path(__file__).resolve().parent
sys.path[:0]=[str(HOME),str(HOME.parent)]
import foundry as F
import forming
from register import model_id
from processional import prepare, thrust, dawn
from shipworks import AX,AY,AZ,Batch,batches,materials,game,bvec
from shipyard import gallery,export
from sections import compose
from admirals import flagship

OUT=F.BINS
HULLS=F.CATALOG['hulls']
paintsets=[
 # main, undertone, pale, heraldry, engine, windows
 (0xd9c6a1,0x805531,0xfff0c9,0xf6a336,0x5fcaff,0xffe8b4),
 (0x9e5743,0x504438,0xcca778,0xfc6734,0xffa252,0xffc98a),
 (0x71a99c,0x275859,0xd3dfbe,0x20ce9d,0x43efda,0x89ffed),
 (0x8b9bae,0x293b5a,0xe2ecfa,0x4584c6,0x60adff,0x92e2ff),
]
class Yard:
 def __init__(self,k,far,spec=None):
  self.k=k
  h=self.meta=HULLS[k] if spec is None else spec
  self.line=h['line']
  self.school=h['yard']-1
  self.size=h['length']
  self.grade=h['massGroup']
  self.type=h['family']
  self.cap=h['capital']
  self.pressure_doors=self.cap>0 or self.line in ('FT','JF','IT','HF','AR')
  self.big=self.size>=880
  self.model=model_id(k) if spec is None else 214
  self.far=far
  self.section_centers=[]
  self.rotors={}
  self.lanes={}
  self.shutters={}
  self.vanes={}
  self.journal_seats=[]
  self.rigid_span=None
  self.bearers=[]
  self.idx=k-8
  self.u=(sum(ord(a) for a in self.line)+self.idx//4)%11
  self.rng=random.Random(717+k*81)
  self.base,self.alloy,self.trim,self.badge,self.ion,self.cabin=paintsets[self.school]
  if h['grade']=='外环':
   self.base,self.alloy,self.trim,self.badge,self.ion,self.cabin=[
    (0x6b4654,0x341927,0xd39969,0xf15432,0xff7049,0xf8b669),
    (0xd1bda0,0x55433f,0xddd7cd,0x086e84,0x58e1ff,0xffd577),
    (0x487672,0x172332,0x85a49a,0x5bd488,0xc7ff3a,0xbbef5a),
    (0x464a5a,0x24273b,0x9eacbc,0xefa755,0xb393ff,0xa07fff)][self.school]
  elif h['grade']=='舰队':
   self.base,self.trim=self.alloy,self.base
  F.ID=self.model
  F.low=far
  F.mark,F.signal=self.badge,self.ion
  random.seed(k*12343)
  bpy.ops.wm.read_factory_settings(use_empty=True)
  bpy.context.preferences.filepaths.save_version=0
  self.scene=bpy.context.scene
  self.scene.name='星潮 '+h['code']+'  '+h['name']
  batches.clear();materials.clear()
  F.drives=[]
  self.body=F.hull=Batch("01  Backbone and hulls")
  self.plate=F.shell=Batch("02  Replaceable panels")
  self.ribs=F.structure=Batch("03  External frames",0 if far else .006)
  self.motor=F.nozzle=Batch("04  Drives")
  self.bits=F.detail=Batch("05  Deck machinery")
  self.glow=F.light=Batch("10  City lights",lit=True)
  self.metal=F.iron
  self.dark=F.ink
  self.edge=F.silver
  self.fine=.87 if self.size<170 else .97 if self.size<530 else 1.09 if self.size<1550 else 1.25
 def build(self):
  prepare(self)
  if 128 <= self.k < 150:
   from merchant import freight
   freight(self)
   return
  if 100 <= self.k < 128:
   from linewar import battleship
   battleship(self)
   return
  if 84 <= self.k < 100:
   from battleline import battlecruiser
   battlecruiser(self)
   return
  if 56 <= self.k < 84:
   from cruisers import cruiser
   cruiser(self)
   return
  if 40 <= self.k < 56:
   from destroyers import destroyer
   destroyer(self)
   return
  if 8 <= self.k < 40:
   from escorts import escort
   escort(self)
   return
  if self.line in ("IT","CI"):
   from industry import industrial
   industrial(self)
   return
  if self.line in ("FA","FX"):
   from hospitaller import auxiliary
   auxiliary(self)
   return
  if self.line in ("DN","ND","XD","LC"):
   from citadelworks import dreadnought
   dreadnought(self)
   return
  if self.k>=200:
   from seafarers import build
   build(self)
   return
  if self.k in (172,176):
   from candle import candle
   candle(self)
   return
  if self.k in (173,177):
   from skyport import skyport
   skyport(self)
   return
  if self.k in (174,178):
   from heron import heron
   heron(self)
   return
  if self.k in (175,179):
   from isobar import isobar
   isobar(self)
   return
  if self.k==186:
   from coronet import coronet
   coronet(self)
   return
  if self.k==187:
   from armada import armada
   armada(self)
   return
  if self.k==188:
   from canopy import canopy
   canopy(self)
   return
  if self.k==189:
   from snowfield import snowfield
   snowfield(self)
   return
  if self.k==190:
   from nomad import nomad
   nomad(self)
   return
  if self.k==191:
   from jadegate import jadegate
   jadegate(self)
   return
  if self.k==193:
   from caravan import caravan
   caravan(self)
   return
  if self.k==194:
   from roots import roots
   roots(self)
   return
  if self.k==195:
   from icebreaker import icebreaker
   icebreaker(self)
   return
  if self.k==196:
   from sunset import obelisk
   obelisk(self)
   return
  if self.k==197:
   from clipper import clipper
   clipper(self)
   return
  if self.k==198:
   from grove import grove
   grove(self)
   return
  if self.k==199:
   from singularity import singularity
   singularity(self)
   return
  if self.k==192:
   dawn(self)
   return
  if self.cap==2:flagship(self)
  else:compose(self)
  if self.far or not self.cap:return
  # Navigation marker clusters carry the same two colours as the
  # individual yard windows, at a much smaller spacing on dreadnoughts.
  self.ident(-1.36,.07,.95,8)
 def skin(self,stations,c=None,bands=(),detail=1,edge=None,style=None,fill=True):
  return forming.pressed(self,stations,c or self.base,bands,detail,fill)
 def pod(self,x,y,z,l,h,w,c=None,style=0,detail=.78,accent=True,slope=0,splay=0):
  profiles=[
   [(0,.64),(.13,.96),(.28,1),(.71,.91),(.89,.61),(1,.14)],
   [(0,.72),(.12,1),(.69,1),(.82,.84),(.95,.83),(1,.57)],
   [(0,.19),(.19,.79),(.4,1),(.66,.95),(.85,.66),(1,.12)],
   [(0,.4),(.13,.8),(.25,1),(.72,.74),(.82,.5),(1,.34)]]
  stops=profiles[style]
  stations=[(x+l*(t-.5),y+slope*t*t,z+splay*t*t,h*s,w*s)for t,s in stops]
  return self.skin(stations,c, (1,) if accent else (),detail,fill=detail>.64)
 def beam(self,p,q,b,c=None,h=None):self.ribs.beam(c or self.alloy,p,q,b,h)
 def fin(self,p,q,ch,tip,w,c=None):
  forming.foil(self,p,q,ch,tip,w,c or self.base,self.trim)
 def beacon(self,p,q,w=.018,col=None):
  self.glow.beam(col or self.cabin,p,q,w,w*.87)
 def ident(self,x,y,z,n=4,sy=1,step=.075):
  if self.far:return
  for j in range(n):
   for r in range(sy):
    if self.rng.random()<.8:
     self.glow.block(self.cabin,(x+j*step,y+r*step*.63,z),(step*.41,step*.22,step*.20))
 def disk(self,x,y,z,r,w,c=None,light=False,n=24,inner=.01):
  b=self.glow if light else self.ribs
  b.barrel(c or self.trim,(y,z),x-w*.5,x+w*.5,r*inner,r,n=12 if self.far else n)
 def torus(self,x,y,z,r,w,axis=0,n=16,c=None):
  F.wheel(x,y,z,r,w,axis,n,c or self.base)
 def thrust(self,x,y,z,r,length=1.68):
  thrust(self,x,y,z,r,max(1.97,min(4.1,length/r)))
 def deck(self,x,y,z,s=1,n=3):
  forming.conning(self,x,y,z,s,n)
 def ribsAlong(self,x0,x1,y,z,w,h,n,c=None):
  if self.far:return
  self.bits.block(self.dark,((x0+x1)/2,y,z),(x1-x0,h*.78,w*.79))
  for i in range(n):
   x=x0+(i+.5)*(x1-x0)/n
   self.bits.block(c or self.edge,(x,y,z),((x1-x0)*.45/n,h,w))
 def truss(self,p,q,w=.38,n=8,vertical=AY,c=None):
  p,q=V(p),V(q)
  axis=(q-p).normalized()
  openSide=axis.cross(vertical).normalized()
  across=openSide.cross(axis)
  if self.far:
   self.beam(p,q,w*.74,self.alloy)
  for s in (-1,1):
   for t in (-1,1):
    delta=(openSide*s+across*t)*w*.42
    self.beam(p+delta,q+delta,w*.15,c)
    if self.far:continue
    for k in range(n):
     x=p.lerp(q,k/n)+delta
     y=p.lerp(q,(k+1)/n)+delta
     if t>0:y-=openSide*s*w*.84
     else:x+=across*w*.84
     self.bits.beam(c or self.edge,x,y,w*.065)
 def dock(self,x,y,z,l,w,h):
  forming.slip(self,x,y,z,l,w,h)

 def bake(self,folder,blend=None):
  self.build()
  assert len(F.drives)>0
  # Preserve the engine positions even when an exceptionally tall ship
  # needs normalization to the 16-bit local coordinate frame.
  # Retain the registered pressure-section datums even if the planar
  # closure has been recessed into the hull. Summing the float32 loft
  # points can put the original datum one ulp beyond the last ring.
  ext=[v for b in batches for v in b.verts]+self.section_centers
  xs=[v.x for v in ext]
  if self.vanes and self.rigid_span:
   # The shaft seats and the 10-unit calibration must agree at every
   # distance. Only adjust optical tessellation near the bow and exhaust.
   for sign,datum,actual in [(-1,self.rigid_span[0],min(xs)),(1,self.rigid_span[1],max(xs))]:
    correction=datum-actual
    assert abs(correction)<.13,(self.k,datum,actual)
    for v in ext:
     if sign*v.x>3.81:
      v.x+=correction*(sign*v.x-3.81)/(sign*actual-3.81)
   xs=[v.x for v in ext]
  self.rigid_span=(min(xs),max(xs))
  sx=(max(xs)+min(xs))*.5
  fac=min(1,5.69/max(max(abs(v.x-sx),abs(v.y),abs(v.z))for v in ext))
  for b in batches:
   if not b.verts:continue
   b.verts=[(v-AX*sx)*fac for v in b.verts]
   b.create()
  drives=[[(x-sx)*fac,y*fac,z*fac,r*fac] for x,y,z,r in F.drives]
  lanes=[]
  if self.lanes:
   count=5 if self.line in ("SC","XC") else 4
   assert set(self.lanes)==set(range(1,count+1))
   for tube in range(1,count+1):
    p,a,s=self.lanes[tube]
    pt=(p-AX*sx)*fac
    lanes.append([round(u,6) for u in (*pt,*a,s*fac)])
  if blend and not self.far:
   gallery(self.scene,self.size)
   if self.bearers:
    assert len(self.bearers)==len(drives)
    for no,vertices in enumerate(self.bearers):
     plate=self.motor.obj.vertex_groups.new(name='Engine seat %02d'%no)
     plate.add(list(vertices),1.,'REPLACE')
   for tube,attrs in enumerate(lanes,1):
    obj=bpy.data.objects.new('Flight lock %02d'%tube,None)
    obj.empty_display_type='SINGLE_ARROW'
    obj.empty_display_size=.43*attrs[6]
    obj.location=bvec(attrs[:3])
    obj.rotation_mode='QUATERNION'
    obj.rotation_quaternion=bvec(attrs[3:6]).to_track_quat('Z','Y')
    self.scene.collection.objects.link(obj)
   for no,(x,y,z,r) in enumerate(drives):
    obj=bpy.data.objects.new('Exhaust %02d'%no,None)
    obj.empty_display_type='CIRCLE';obj.empty_display_size=r;obj.rotation_euler[1]=pi/2
    obj.location=bvec((x,y,z));self.scene.collection.objects.link(obj)
   bpy.context.view_layer.objects.active=self.body.obj
   if not self.rotors and not self.shutters and not self.vanes:
    bpy.ops.wm.save_as_mainfile(filepath=str(blend/(self.meta['code']+'.blend')),compress=True)
  suffix='-far' if self.far else ''
  dst=folder/f'{self.model}{suffix}.bin'
  count=export(self.scene,dst,self.badge,self.far,self.rotors|self.shutters|self.vanes)
  moving_doors=[]
  if self.shutters:
   from aviation import finish_shutters
   moving_doors=finish_shutters(self.scene,self.shutters,fac,blend)
   assert len(moving_doors)==2*len(lanes)
  mechanisms=[]
  for part in self.rotors.values():
   if part in mechanisms:continue
   assert not self.far and 'steel' in part and 'light' in part
   x,y,z=part['pivot']
   part['pivot']=[round(v*fac,6) for v in (x-sx,y,z)]
   mechanisms.append(part)
  if blend and mechanisms:
   from arsenal import animate_bearings
   animate_bearings(self.scene,self.rotors,mechanisms)
  vents=[]
  if self.vanes:
   if self.line in ('IT','CI'):
    from collectors import finish_collectors as finish
   else:
    from heatwings import finish_vanes as finish
   vents=finish(self.scene,self.vanes,fac,sx,blend)
  if blend and (mechanisms or moving_doors or vents):
   bpy.ops.wm.save_as_mainfile(filepath=str(blend/(self.meta['code']+'.blend')),compress=True)
  radius,beam,height=limits(dst,self.size)
  moving_key='kilns' if self.line in ('IT','CI') else 'projectors' if self.line in ('FA','FX') else 'vanes'
  return dict(**({moving_key:vents} if vents else {}),**({'shutters':moving_doors} if moving_doors else {}),**({'rotors':mechanisms} if mechanisms else {}),**({'locks':lanes} if lanes else {}),triangles=count,length=self.size,drives=[[round(t,5) for t in a]for a in drives],color=self.ion,
              paint=self.badge,radius=radius,beam=beam,height=height)

def limits(path,L):
 # Match the viewer's ten-unit calibration including luminous faces.
 b=path.read_bytes()
 marker,n,solid,ii,lit,jj=struct.unpack_from('<4s5I',b)
 assert marker==b'SWF1' and solid==n and ii>0 and jj>0
 offset=24+(n+3)//4*4
 mx=[-32768]*3
 mn=[32768]*3
 d=0
 for size,num in [(solid,ii),(lit,jj)]:
  for x,y,z in struct.iter_unpack('<hhh6x',b[offset:offset+12*size]):
   d=max(d,x*x+y*y+z*z)
   mx[0],mx[1],mx[2]=max(mx[0],x),max(mx[1],y),max(mx[2],z)
   mn[0],mn[1],mn[2]=min(mn[0],x),min(mn[1],y),min(mn[2],z)
  offset+=12*size+num*4
 assert offset==len(b)
 k=L/(mx[0]-mn[0])
 return math.ceil(k*1000*math.sqrt(d)),round((mx[2]-mn[2])*k,2),round((mx[1]-mn[1])*k,2)

def main():
 p=argparse.ArgumentParser()
 p.add_argument('--ids',default='8-213')
 p.add_argument('--out',type=Path,default=OUT)
 p.add_argument('--blend',type=Path)
 p.add_argument('--resume',action='store_true')
 p.add_argument('--offset',type=int,default=0)
 p.add_argument('--step',type=int,default=1)
 args=p.parse_args(sys.argv[sys.argv.index('--')+1:])
 ids=[]
 for spec in args.ids.split(','):
  ends=list(map(int,spec.split('-')))
  ids+=list(range(ends[0],ends[-1]+1))
 if args.blend:args.blend.mkdir(parents=True,exist_ok=True)
 args.out.mkdir(parents=True,exist_ok=True)
 for k in ids[args.offset::args.step]:
  out=args.out/f'{model_id(k)}.json'
  assert 8<=k<len(HULLS)
  if args.resume and out.is_file():continue
  t=time.monotonic()
  if 150<=k<=171 or 180<=k<=185:
   master=Yard(k,False)
   near=master.bake(args.out,args.blend)
   proxy=Yard(k,True)
   proxy.journal_seats=master.journal_seats.copy()
   proxy.rigid_span=master.rigid_span
   del master
   far=proxy.bake(args.out)
   del proxy
   moving='kilns' if k<156 else 'projectors' if 180<=k<=185 else 'vanes'
   near['distant'+moving.capitalize()]=far[moving]
   assert len(near[moving])==len(far[moving])
  else:
   far=Yard(k,True).bake(args.out)
   near=Yard(k,False).bake(args.out,args.blend)
  near.update(proxy=far['triangles'],proxyRadius=far['radius'],hull=k)
  out.write_text(json.dumps(near,sort_keys=True))
  print('BUILT',k,HULLS[k]['name'],near['triangles'],near['proxy'],near['radius'],round(time.monotonic()-t,2),flush=True)

if __name__=='__main__':main()
