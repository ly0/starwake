"""Original silhouettes for forty-six production lines.
A radial bulkhead, an exposed truss, a ferry slip and a split prow are
different structures, built at both optical resolutions.
"""
from math import sin,cos,pi,tau
from shipworks import AX,AY,AZ
from mathutils import Vector as V
import foundry as F

def glow_arc(f,x,r,w,angle,span,side=1):
 n=max(6,int(abs(span)*10))
 f.ribs.barrel(f.alloy,(0,0),x-w*.38,x+w*.38,r-w*.5,r+w*.17,angle,angle+span,n//2 if f.far else n)
 f.glow.barrel(f.ion,(0,0),x+w*.28,x+w*.47,r-.43*w,r-.29*w,angle,angle+span,n)
 for a in (angle,angle+span):
  radial=AY*cos(a)+AZ*sin(a)
  f.beam(radial*.44+AX*(x+.6),radial*r+AX*x,.15,f.base)
 if f.far:return
 for j in range(n//2):
  a=angle+j*span/(n//2)
  b=a+.88*span/(n//2)
  f.plate.barrel(f.trim if j%7==0 else f.base,(0,0),x-w*.52,x+w*.58,r+w*.038,r+w*(.42+(.16 if j%3==0 else 0)),a,b,3)
  t=(a+b)*.5
  radial=AY*cos(t)+AZ*sin(t)
  f.bits.block(f.alloy,AX*x+radial*(r+w*.47),(.43*w,.14*w,.29*w),(AX,radial,AX.cross(radial)))
  f.glow.block(f.cabin,AX*(x+.24*w)+radial*(r+w*.49),(.055*w,.071*w,.19*w),(AX,radial,AX.cross(radial)))

def hangars(f,x0,x1,y,z,w,h,n,side):
 step=(x1-x0)/n
 for i in range(n):
  x=x0+(i+.5)*step
  f.dock(x,y,side*z,step*.88,w,h)
  f.ribs.block(f.base,(x-step*.47,y,side*z),(.113*step,h*1.32,w*1.23))
  if not f.far:
   f.ident(x-.324*step,y+.56*h,side*(z+.56*w),8,2,.07*step)
   f.ribsAlong(x-step*.3,x+.21*step,y+.67*h,side*z,w*.88,.11*h,10,f.trim)

def boroughs(f,x0,x1,y,z,w,n,side,tall=1.):
 if f.far:return
 from streamform import loft, tube
 # Integrated deckhouses follow the two low shoulders of a curved plinth.
 r=f.rng
 length=x1-x0
 if length<.001:return
 rail=loft([(0,.0,0,.38,.3),(.127,.26,0,.763,.52),
            (.57,.39,0,1,.53),(.89,.1,0,.716,.416),(1.,0,0,.096,.13)],
            .67,(x0,y,z*side),(AX*length,AY*.138*tall,AZ*w))
 rail.body(f.bits,f.alloy,min(22,n+4),10)
 for j in range(n):
  t=(j+.45)/n
  x=x0+length*t
  l=length/n
  p=V((x,y,z*side))
  h=(.112+r.uniform(0,.158))*tall*(.621+.6*sin(pi*t))
  tone=r.choice((f.base,f.alloy,f.trim,f.edge))
  house=loft([(-.17,0.,0.,.43,.37),(.24,0,0,.497,.436),
      (.74,-.113,0,.396,.297),(1.,-.22,0,.186,.191)],.647,p,(AY*h,AX*l,AZ*w))
  house.body(f.bits,tone,4,7)
  house.patch(f.glow,f.ion if j%4==1 else f.cabin,.61,.686, .54,2.493,1,5,1.073,None,0)
  if j%5==0:
   a=p+AY*h*.73
   tube(f.bits,f.edge,lambda t:a+AY*t*.241,.01,2,4,AZ)
   tube(f.glow,f.cabin,lambda t:a+AY*(.234+t*.024),.011,2,4,AZ)

def vanes(f,x0,x1,y,z,side,h,n,chord=.39,inc=.3):
 for j in range(n):
  k=j/max(n-1,1)
  x=x0+(x1-x0)*k
  height=h*(.58+.42*sin(pi*k))
  a=V((x,y,z*side))
  b=a+V((-height*inc,height*.66,side*height*.62))
  f.fin(a,b,chord,chord*.48,.095,f.base if j%3 else f.alloy)
  if not f.far:
   f.beacon(b-AX*(chord*.17),b+AX*(chord*.13),.012)

def trunk(f,x0,x1,w,h,n=9):
 f.skin([(x0,0,0,h*.55,w*.7),(x0+.46,0,0,h*.93,w),(x0+.94,0,0,h,w),(x1-.88,0,0,h*.87,w*.88),(x1-.62,0,0,h,w*.94),(x1,0,0,h*.7,w*.8)],f.alloy,(1,),.82)
 # heavy transverse docks and handling lugs
 for i in range(n):
  k=(i+.45)/n
  x=x0+(x1-x0)*k
  f.ribs.block(f.trim if i%4==0 else f.base,(x,0,0),(.084 if f.big else .061,(2.15-.2*k)*h,(2.10-.16*k)*w))
  if not f.far:
   f.glow.block(f.cabin,(x+.05,0,0),(.013,(2.09-.2*k)*h,(2.04-.16*k)*w))

def cluster(f,x,y,z,r,n,s=.29):
 f.disk(x+.65,y,z,r*.94,.85,f.alloy)
 f.disk(x+.49,y,z,r*1.03,.24,f.base,inner=.72)
 for i in range(n):
  a=tau*(i+.5*(n%2==0))/n
  f.thrust(x,y+r*.68*cos(a),z+r*.68*sin(a),r*s,1.47)
 f.thrust(x-.14,y,z,r*.32,1.76)

def compose(f):
 from cutters import build
 build(f)

