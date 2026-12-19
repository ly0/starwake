"""Ships for the four independent yards of Starwake.
Every production line has a structural role. Family members share drive
housings and window frames but not the same silhouettes, rigging or volume.
"""
from mathutils import Vector as V
from math import cos,sin,tau,pi
from shipworks import AX,AY,AZ
from sections import glow_arc,hangars,boroughs,vanes,trunk,cluster

def build(f):
 if f.line in ('HA','DT','FT','JF','MB','EX','IT','CI'):
  return cargo(f)
 if f.cap==1:return heavy(f)
 return flotilla(f)

def gilded(f,w,h,L,a):
 # An arched, double-skinned keel with outriggers under the prow.
 f.skin([(-4.07,-.11,0,.57*h,.81*w),(-3.42,.05,0,h,.95*w),(-1.82,.13,0,1.12*h,w),(-.3,.14,0,.93*h,.92*w),(L*.31,.06,0,.62*h,.76*w),(.74*L,.08+a*.2,0,.72*h,.64*w),(.9*L,.22+a*.22,0,.44*h,.42*w),(L,.3+a*.21,0,.11,.09)],bands=(1,5),detail=1.28)
 f.pod(-.14,-.51*h,0,6.16,.58*h,.69*w,f.alloy,3,.81,False,-.28*h)
 for s in (-1,1):
  f.pod(-2.01,-.17,.77*w*s,3.95,.39*h,.43*w,f.trim,0,.88,True,.09,-.14*s)
  f.fin((.68,.33*h,.51*w*s),(2.55+.33*a,.74*h,.96*w*s),3.22,.56,.22*f.fine,f.base)
 f.deck(-1.49,.96*h+.06,0,.57 if f.size<350 else .49,3+(f.big))
 if f.big:
  cluster(f,-4.84,-.05,0,.86*w,5,.32)
  glow_arc(f,-3.12,1.39*w,.31,-1.37,2.74)
 else:f.thrust(-4.79,-.08,0,.64*w,1.84)
 for s in (-1,1):
  f.thrust(-4.22,-.16,.79*w*s,.31*w)

def fleetwood(f,w,h,L,a):
 # Exposed engine girder, suspended deck and forward cross-head.
 trunk(f,-4.06,L-.22,w*.59,h*.54,11)
 f.pod(-2.84,.09,0,3.13,h*.95,w*1.05,f.alloy,1,.98)
 f.pod(L-1.63,-a*.2,0,3.26,.88*h,1.01*w,f.base,1,1.03,True,-.35)
 f.pod(.08,-.35*h,0,3.08,.48*h,.63*w,f.trim,1,.72,False,.29)
 for s in (-1,1):
  f.truss((-3.61,.31*h,w*.72*s),(L-.93,-.12,w*.78*s),.46*w,8+f.grade)
  f.pod(-2.63,.07,w*.93*s,3.59,.51*h,.62*w,f.base,1,.93,True,.12,-.22*s)
  f.thrust(-4.99,.04,w*.86*s,.49*w)
  f.fin((L-1.7,.21,.63*w*s),(L-2.54,.83*h,1.31*w*s),2.12,.69,.19*f.fine,f.trim)
  if f.big:
   f.ribsAlong(-2.19,1.43,.39*h,.92*w*s,.34,.27,17)
   f.thrust(-4.44,-.54*h,.26*w*s,.32*w)
 f.thrust(-4.88,.19,0,.41*w)
 f.deck(L-1.78,.59*h-a*.18,.05,.48,3 if not f.big else 5)

def leaf(f,w,h,L,a):
 # Folded leaf skins create a concave waist and a drooping nose.
 f.skin([(-4.1,0,0,.66*h,.57*w),(-3.22,.03,0,.95*h,w),(-1.46,.19,0,h,.85*w),(.49,.21,0,.81*h,.57*w),(L*.39,-.06,0,.75*h,.67*w),(.72*L,-.32,0,.97*h,.87*w),(.94*L,-.44,0,.52*h,.53*w),(L,-.46,0,.28*h,.24*w)],bands=(2,5),detail=1.32)
 for s in (-1,1):
  f.skin([(-3.78,-.24,.28*w*s,.29*h,.28*w),(-3.19,-.39,.87*w*s,.62*h,.45*w),(-1.36,-.28,1.02*w*s,.48*h,.39*w),(.13,.16,1.1*w*s,.42*h,.32*w),(1.73,.27,.89*w*s,.35*h,.31*w),(L*.8,.15,.42*w*s,.09,.08)],f.trim,(2,),.93)
  f.thrust(-4.01,-.31,.77*w*s,.35*w)
  f.fin((-.96,.12,.69*w*s),(-2.62-a*.24,.92*h,1.4*w*s),2.54,.31,.19*f.fine,f.base)
 if f.big:cluster(f,-4.8,0,0,.73*w,4,.34)
 else:f.thrust(-4.83,.02,0,.53*w,1.88)
 f.deck(-1.25,.91*h+.06,0,.41,4)

def machine(f,w,h,L,a):
 # Paired utilitarian box girders. Different termination on each flank.
 f.skin([(-4.12,-.06,0,.78*h,.83*w),(-3.35,.04,0,h,w),(-1.67,.12,0,.9*h,.97*w),(-.93,0,0,.69*h,.77*w),(1.24,.04,0,.62*h,.6*w),(2.14,.18,0,.89*h,.82*w),(L-.41,.09,0,.84*h,.83*w),(L,.19,0,.53*h,.47*w)],bands=(0,4),detail=1.27)
 f.pod(-.36,-.63*h,0,5.83,.45*h,.71*w,f.alloy,1,.8,False)
 for s in (-1,1):
  x=-1.07+(.65+a*.26)*s
  f.pod(x,.13,.87*w*s,5.92,.52*h,.51*w,f.trim if s<0 else f.base,1,.91,True,-.24*s)
  f.ribsAlong(x-1.79,x+1.66,.51*h,.97*w*s,.57,.21,14,f.trim)
  f.thrust(-4.64,.13,.49*w*s,.43*w)
  f.thrust(-4.38,-.5*h,.39*w*s,.32*w)
  if f.big:
   f.pod(2.44,.41,.89*w*s,2.96,.34*h,.39*w,f.trim,1,.84,False,.1)
   f.thrust(x-3.19,.07,.98*w*s,.34*w)
 if not f.big:
  f.fin((-2.67,.38,-.41*w),(-3.54,1.68,-.69*w),1.85,.66,.27)
 f.deck(-2.24,.92*h,-.27*w,.48,5 if f.big else 3)

def hull(f,w,h,L,a):
 from families import pressure_vessel
 if pressure_vessel(f,w,h,L,a):return
 [gilded,fleetwood,leaf,machine][f.school](f,w,h,L,a)

def heavy(f):
 owner=f.school
 w=[1.02,.89,1.06,1.01][owner]
 h=[1.12,.85,.99,.86][owner]
 a=f.u*.13
 hull(f,w,h,4.46,a)
 if f.line in ('FA','FX'):
  # Relay collars, illuminated cross-decks and an underslung repair cradle.
  size=2.16 if f.line=='FA' else 2.74
  if owner in (0,2):
   f.torus(.88,.08,0,size,.51,0,26,f.base)
   f.torus(.49,.08,0,size*.88,.19,0,23,f.trim)
  else:
   f.torus(.32,.13,0,size,.37,1,26,f.trim)
   f.fin((-.77,-.62,0),(-2.65,-2.47,0),3.37,1.08,.4)
  for s in (-1,1):
   f.fin((-1.35,.37,1.02*s),(.47,.37,size*s),3.56,2.1,.42)
   f.pod(.72,.19,size*s,4.14,.54,.49,f.base,owner,1.05,True,-.17,.18*s)
   f.thrust(-1.59,.17,size*s,.41)
   f.pod(.54,-1.23,1.26*s,6.6,.34,.42,f.trim,3,.76)
   f.truss((-2.57,-.48,.74*s),(-1.82,-1.26,1.28*s),.39,5)
   f.truss((1.04,.25,size*s),(2.81,-1.27,1.21*s),.46,7)
   hangars(f,-2.41,2.4,-1.23,1.51,.36,.36,6,s)
   boroughs(f,-.85,1.55,.58,size,.47,16,s)
   f.beacon((-2.51,-1.45,.97*s),(2.72,-1.45,.97*s),.057,f.ion)
   if f.line=='FX':
    f.fin((-1.61,.36,.48*s),(-2.46,2.27,1.32*s),1.56,.79,.25)
  return
 if f.line in ('CC','CV'):
  command=f.line=='CC'
  x=1.31 if command else -.82
  if command:
   f.torus(-1.77,.82,0,1.33,.37,2,19,f.trim)
   f.fin((-1.72,.57,0),(-2.93,2.16,0),2.15,.42,.16)
  for s in (-1,1):
   z=1.69 if command else 1.43
   f.fin((x,.05,.49*s),(x*.66,-.11,s*z),4.89,4.25,.91,f.alloy)
   f.pod(x*.36,-.32,s*z,8.12,.62,.56,f.base,owner,1.13,True,.09,-.12*s)
   f.thrust(x*.36-4.37,-.29,s*z,.44)
   n=6 if command else 4
   hangars(f,-2.31,2.39,-.29,z+.42,.4,.42,n,s)
   f.ribs.block(f.dark,(.22,.38,s*z),(4.95,.16,.73))
   for t in (-1,1):
    f.beacon((-2.22,.46,s*z+.32*t),(2.67,.46,s*z+.32*t),.037,f.ion)
   f.fin((x,.09,s*z),(x-1.49,.46+owner*.18,s*(z+.96)),3.96,.66,.24,f.trim)
   boroughs(f,-2.15,1.87,.33,z-.66,.43,25,s)
  return
 # Dreadnought production lines have different bows and axial housings.
 form=['DN','ND','XD','LC'].index(f.line)
 for s in (-1,1):
  z=[1.08,1.23,1.38,.87][form]
  level=[-.31,.09,-.41,.29][form]
  f.pod(-1.96,level,z*s,4.41,.73,.63,f.alloy,owner,.98,True,.18)
  f.thrust(-4.49,level,z*s,.44)
  if not form:
   f.fin((-1.66,.32,1.36*s),(-2.13,1.42,1.96*s),2.81,.93,.24)
   f.pod(2.57,.12,s*1.18,4.59,.42,.43,f.base,owner,1.06,True,.06,-.22*s)
  if form==1:
   f.pod(1.96,-.26,1.12*s,5.46,.71,.56,f.trim,owner,1.02,True,.12)
   f.fin((2.05,.43,1.06*s),(1.03,.91,1.98*s),3.71,1.34,.32)
   f.dock(1.68,-.19,1.56*s,1.27,.43,.53)
   f.fin((-2.17,.27,1.05*s),(-2.77,-1.63,1.42*s),2.4,.82,.25)
  if form==2:
   f.fin((-1.66,.05,1.29*s),(-3.06,.38,2.38*s),2.33,.61,.24)
   f.fin((1.33,.18,.56*s),(3.27,1.11,1.84*s),3.36,2.71,.37)
   f.pod(3.06,.83,s*1.67,3.93,.34,.29,f.base,owner,.94)
   f.truss((-1.72,-.17,z*s),(3.42,.78,1.72*s),.42,11)
  if form==3:
   f.pod(1.35,.14,.93*s,7.18,.51,.39,f.base,1,.91)
   f.fin((-.42,-.38,.47*s),(-2.02,-1.71,1.42*s),3.42,.43,.25)
   f.beacon((-.62,.55,1.27*s),(4.49,.51,1.26*s),.031,f.ion)
   vanes(f,-.74,2.71,.38,1.05,s,.76,8,.44,.64)
  hangars(f,-3.36,-1.67,level,z+.49,.33,.47,3,s)
  boroughs(f,-3.17,-.81,level+.62,z,.37,16,s)
 if form==0:
  f.torus(1.53,.03,0,1.32,.31,0,24,f.trim)
  f.fin((-1.17,-.61,0),(-2.13,-1.61,0),3.61,.9,.37)
 if form==3:
  for j in range(4):
   x=1.33+j*.88
   f.disk(x,.02,0,.88,.23,f.alloy,inner=.75)
   f.disk(x+.12,.02,0,.82,.039,f.ion,True,inner=.9)
  f.pod(2.99,.04,0,4.33,.47,.51,f.trim,3,.94)


def container(f,x,y,z,l,h,w,index,s):
 # Interchangeable sealed holds seated between the keel and the rails.
 p=V((x,y,z))
 c=[f.alloy,f.base,f.trim,f.base,f.base,f.alloy][index%6]
 f.body.block(c,p,(l*.96,h,w))
 for t in [-1,1]:
  f.ribs.block(f.alloy,p+AX*(l*.45*t),(.081,h*1.08,w*1.04))
  f.ribs.block(f.metal,p+AY*(h*.41*t),(l*1.04,.071,w*1.05))
 if f.far:return
 for i in range(6):
  delta=(i-2.5)*l*.129
  for d in [AY,AZ*s]:
   f.bits.block(c if i%3 else f.trim,p+AX*delta+d*(h*.51 if d==AY else w*.51),(.054,h*.71 if d!=AY else .059,w*.74 if d==AY else .061))
 f.ident(x-l*.38,y+h*.38,z+s*w*.54,6,1,l*.087)
 f.bits.block(f.alloy,p+V((.25*l,.18*h,s*w*.55)),(.27*l,.22*h,.05))
 f.glow.block(f.ion,p+V((.21*l,.18*h,s*(w*.55+.03))),(.084*l,.063*h,.021))

def cargo(f):
 v=f.line
 bulk=v in ('FT','JF','CI')
 mine=v in ('MB','EX','IT','CI')
 a=f.school
 radius=(1.13 if bulk else .84)*[1.01,.96,1.06,.98][a]
 trunk(f,-4.17,4.52,radius*.75,radius*.81,13 if bulk else 8)
 f.pod(-3.39,.04,0,2.13,radius*1.11,radius*1.23,f.alloy,a,1.11)
 f.pod(3.48,.17,0,2.95 if mine else 2.47,radius*1.06,radius*1.24,f.base,a,1.,True,[-.35,-.16,.23,.12][a])
 f.deck(3.23,.11+radius*.99,0,.57,5 if bulk else 3)
 if bulk:
  cluster(f,-4.96,.02,0,radius,6)
 else:
  f.thrust(-4.89,.04,0,.61,1.39)
 if a==0:
  f.pod(.14,.63*radius,0,7.14,.63*radius,1.04*radius,f.trim,0,1.,True,-.11)
  f.torus(-2.84,0,0,1.61*radius,.39,0,22,f.base)
 elif a==1:
  f.truss((-3.82,.91,0),(3.16,1.15,0),.56,15)
  f.fin((-2.54,.31,0),(-3.69,1.93,0),2.45,1.02,.28)
 elif a==2:
  f.pod(-.64,-.76*radius,0,6.99,.55*radius,1.19*radius,f.trim,2,.96)
  f.torus(-.29,.24,0,1.82*radius,.33,1,21,f.alloy)
 elif a==3:
  f.pod(-1.37,.87*radius,0,5.89,.4,.59,f.base,1,.86,True,.14)
  f.pod(-3.12,-.78,-.22,2.43,.67,.89,f.trim,1)
 for s in (-1,1):
  f.pod(-3.11,.02,s*radius,2.61,.59,.57,f.base,a,.84,True,-.24)
  f.thrust(-4.69,.02,s*radius,.42)
  f.truss((-3.46,-.37,s*radius),(3.37,.18,s*radius),.42,10)
  if not mine:
   rows=2 if bulk else 1
   n=[5,6,4,5][a] if bulk else 4 if v=='DT' else 3
   for i in range(n):
    for row in range(rows):
     x=-2.33+(i+.5)*4.92/n
     y=.47-.96*row if bulk else -.14+.34*(a==2)
     z=radius*(1.32 if bulk else 1.43)
     if a==2:
      f.pod(x,y,z*s,4.92/n,.59 if bulk else .83,.89 if bulk else .7,f.base if i%2 else f.alloy,2,.52,False)
     else:
      container(f,x,y,z*s,4.92/n,.92 if bulk else 1.36,1.33 if bulk else 1.02,i+row,s)
   if a==0:
    f.pod(-.14,.79*radius,1.09*radius*s,6.96,.52,.64,f.base,0,.78,False,.12)
   if a==1:
    f.ribsAlong(-2.62,2.37,.97,1.24*radius*s,.59,.23,19,f.trim)
    f.fin((2.47,.49,.74*s),(3.03,1.09,1.84*s),2.08,.51,.24)
   if a==3:
    f.pod(.03,-.94*radius,1.07*radius*s,6.76,.39,.61,f.base,1,.73,True,-.06)
   if v=='DT':
    f.pod(.13,-.73,s*1.48,6.22,.39,.42,f.alloy,3,.86,True,.38)
    f.thrust(-3.17,-.77,s*1.47,.27)
   if v=='JF':
    f.fin((-1.58,.4,1.33*s),(-2.43,1.72,2.24*s),2.7,.67,.24,f.trim)
    f.fin((2.01,-.51,1.44*s),(1.18,-1.96,1.86*s),2.17,.61,.21)
   if bulk:
    boroughs(f,-2.29,1.87,.94,1.57,.53,16,s,.76)
    hangars(f,-3.82,-2.43,-.04,1.52,.31,.43,2,s)
  else:
   z=[1.63,2.04,1.81,1.69][a]
   f.pod(-.79,-.04,s*1.16,4.72,.68,.53,f.alloy,a,.91)
   f.truss((-2.38,.31,.91*s),(2.6,.23,z*s),.69,10)
   f.truss((1.38,-.5,.41*s),(2.31,.23,z*s),.41,5)
   f.pod(2.08,.21,z*s,4.21,.54,.45,f.base,a,.91)
   f.disk(4.03,.21,z*s,.51,.4,f.alloy,inner=.64)
   f.disk(4.22,.21,z*s,.46,.08,f.ion,True,inner=.83)
   for j in range(3):
    x=-1.97+j*1.06
    f.disk(x,.27,s*1.24,.78,.95,f.base,False,16)
    f.disk(x-.38,.27,s*1.24,.82,.16,f.alloy)
    f.disk(x+.32,.27,s*1.24,.81,.074,f.trim)
   if v!='MB':
    f.pod(-2.76,.56,1.66*s,3.14,.48,.56,f.trim,3,.88)
    f.thrust(-4.49,.59,1.66*s,.39)
    f.fin((-.71,.33,1.12*s),(-1.83,.92,2.47*s),2.59,.65,.24,f.base)
   if v in ('IT','CI'):
    f.dock(-1.17,-.36,1.69*s,2.46,.42,.51)
    f.fin((.81,.29,.72*s),(-.63,2.03,1.31*s),2.35,.41,.26)
    f.pod(1.41,-.77,1.04*s,3.96,.47,.54,f.trim,a,.82)
   if v=='CI':
    f.torus(.89,-.61,1.47*s,1.52,.34,2,21,f.trim)
    f.truss((-2.77,-.43,.61*s),(2.53,-1.74,1.71*s),.47,12)
    f.pod(-.63,-1.64,1.11*s,6.79,.42,.74,f.alloy,1,.88)
    f.thrust(-4.32,-1.64,1.17*s,.37)
    hangars(f,-2.44,1.74,-1.61,1.69,.32,.48,5,s)
    boroughs(f,-2.19,.58,1.01,1.14,.51,19,s)
 if v=='JF':
  f.torus(-1.13,0,0,radius*2.16,.44,0,32,f.trim)
  f.torus(-.67,0,0,radius*2.12,.12,0,26,f.base)
 if v=='CI':
  f.torus(1.67,.12,0,2.39,.22,0,36,f.base)
  f.deck(-2.98,1.04,0,.65,6)


# The wings are distinct by duty. Span, rake, chord, height, base, root.
plans={
 'KF':(2.19,-1.16,2.17,.45,-.84,.54),
 'KR':(1.59,1.59,3.44,-.63,.32,.19),
 'PF':(2.44,-.29,1.73,1.1,-1.83,.36),
 'IN':(3.25,-2.41,2.28,-.12,.01,.24),
 'AF':(2.34,-.97,2.93,-1.09,-.86,.64),
 'LF':(2.14,.23,3.08,.76,-.17,.41),
 'WF':(2.84,-1.85,3.75,.24,-.74,.46),
 'FB':(1.94,2.1,3.11,.05,.13,.41),
 'DS':(1.73,-1.36,2.39,.69,-1.7,.52),
 'TS':(2.17,-1.41,2.75,.77,-.98,.32),
 'CD':(1.6,-.71,2.93,-.98,-1.33,.38),
 'ID':(2.73,1.25,2.01,-.51,.33,.35),
 'CL':(1.31,-1.29,3.76,.98,-.92,.73),
 'CA':(1.37,1.29,3.1,-.71,.69,.63),
 'LL':(1.92,-.48,3.23,.18,-.48,.58),
 'HX':(1.88,-1.15,4.37,.49,-.12,.54),
 'RE':(2.18,-.36,2.46,1.28,-1.35,.42),
 'MX':(1.84,-1.54,2.27,-1.13,-.74,.32),
 'IC':(1.43,.27,3.18,.77,-1.08,.62),
 'BC':(1.39,-.47,3.19,1.26,-1.87,.74),
 'BA':(1.76,1.22,2.91,.48,1.26,.41),
 'CO':(1.88,-.82,3.66,-.65,-.21,.71),
 'BN':(1.69,-1.03,3.62,.43,-1.77,.46),
 'BS':(1.92,-1.31,2.75,.88,-1.16,.81),
 'BL':(1.56,.93,3.72,-.42,.24,.42),
 'BH':(1.71,-.65,3.13,-1.02,-1.64,.72),
 'NV':(2.11,.85,2.44,.83,1.57,.65),
 'MR':(1.66,-.73,3.28,.52,-1.76,.86),
 'BO':(2.04,-1.32,3.72,-.54,-.03,.38),
 'PX':(2.35,-1.71,3.14,.34,-1.27,.42)}
def flotilla(f):
 v=f.line
 a=f.school
 wing,rake,chord,y,x,thick=plans[v]
 scale=[1.06,1.14,1.03,.98][a]
 w=([.72,.81,.9,.98,1.05][min(4,f.idx//25)]+.027*(f.u%4))*[1.03,.98,1.01,.99][a]
 h=w*[1.11,.92,1.07,.95][a]
 if v in ('IN','KR','WF','RE','BA','BL','BO'):
  w*=.74;h*=.71
 if v in ('HX','MR','AF','BH'):w*=1.12;h*=1.09
 hull(f,w,h,4.69+f.u*.029,(f.u-4)*.14)
 if v in ('PF','RE','LL','CD'):
  r=[.92,.86,1.27,.91][a] if v in ('PF','CD') else 1.27
  f.torus(1.44,.68*h,0,r,.27,2 if v in ('PF','CD') else 1,19,f.trim)
  f.beam((1.44,-.21,0),(1.44,1.43*h,0),.125)
 if v in ('ID','IC','MX','CO'):
  r=[1.64,1.81,1.54,1.61][a]+(.25 if v=='IC' else 0)
  if v in ('ID','CO'):glow_arc(f,.07,r,.36,-2.17,4.34)
  else:f.torus(.11,0,0,r,.41,0,24,f.trim)
 if v in ('KR','FB','DS','WF','RE'):
  f.fin((-1.28,-.26,0),(-2.18,-(1.96 if v=='RE' else 1.23),0),1.63,.44,.23,f.base)
 if v in ('BC','BS','NV','MR','BH'):
  f.pod(-1.61,-.53*h,0,4.96,.76*h,.83*w,f.alloy,a,.92,False,-.12)
  f.thrust(-4.32,-.71*h,0,.45*w)
  f.fin((.22,-.61,0),(-1.39,-1.83-.12*a,0),3.18,.91,.36,f.trim)
 if v in ('CL','DS','CO','NV'):
  f.pod(1.71,.69*h,0,3.54,.41,.52,f.base,a,.83,True,-.26)
  if v in ('CO','NV'):f.deck(1.76,.96*h,0,.43,3)
 if v=='PX':
  if a==0:
   glow_arc(f,-1.31,2.38,.37,.14,2.76)
   glow_arc(f,-1.31,2.38,.37,-2.9,2.76)
  if a==1:f.fin((-.75,.14,0),(-2.6,2.93,0),4.63,1.31,.23,f.trim)
  if a==2:f.torus(.39,.18,0,2.39,.58,1,31,f.base)
  if a==3:f.torus(2.23,0,0,1.67,.52,0,16,f.trim)
 for s in (-1,1):
  tip=wing*scale
  if a==3 and s<0:tip*=.89
  bias=(a-1)*.18
  root=(x,.04,w*.62*s)
  end=(x+rake+bias,y,s*tip)
  f.fin(root,end,chord,chord*[.21,.45,.16,.32][a],thick,f.base)
  if v in ('IN','TS','AF','BN','PX'):
   f.pod(x+rake+.11,y,s*tip,2.14+f.grade*.38,.26,.29,f.alloy,a,.79)
   f.thrust(x+rake-1.07-f.grade*.19,y,s*tip,.226)
   if v=='IN':
    f.fin((.87,.01,.21*s),(.07,.99,.81*s),1.62,.32,.13,f.trim)
   elif v=='TS':
    f.fin((x,.01,.43*s),(x+.81,-.98,s*1.88),2.63,.76,.19,f.alloy)
   elif v=='AF':
    f.pod(1.68,-.23,w*s,3.74,.45,.38,f.trim,a,.74,True,-.23)
   elif v=='BN':
    f.pod(.87,.13,s*1.08,5.51,.48,.42,f.base,a,.91,True,.02,-.33*s)
   elif v=='PX':
    f.fin((1.79,-.32,.51*s),(3.26,-1.21,1.43*s),3.24,1.11,.26,f.alloy)
    f.pod(.75,-.56,s*1.14,5.44,.35,.35,f.base,a,.92)
  if v in ('PF','WF','RE'):
   f.pod(x+rake,y,s*tip,2.68,.21,.23,f.trim,3,.74)
   f.beam((x+rake+.84,y,s*tip),(x+rake+2.31,y-.17,s*(tip-.27)),.067,f.alloy)
   if v!='WF':
    f.torus(x+rake+.31,y,s*tip,.58,.17,2,11,f.base)
    f.beacon((x+rake+1.83,y-.11,s*(tip-.17)),(x+rake+2.26,y-.17,s*(tip-.27)),.032)
   else:
    f.fin((-.2,0,s*.23),(-2.86,-.43,s*1.57),3.76,.54,.17,f.trim)
  if v in ('LF','LL','CD','CO'):
   j=s*tip
   f.pod(x+rake+.23,y,j,3.71,.39,.35,f.trim,a,.89,True,-.13)
   f.thrust(x+rake-1.76,y,j,.27)
   f.beacon((x+rake-.92,y+.38,j),(x+rake+.96,y+.33,j),.045,f.ion)
   f.fin((1.45,.09,.4*s),(2.26,-.93,.96*s),1.67,.67,.21)
   if v in ('CO','LL'):
    f.truss((1.61,.02,.41*s),(x+rake+1.38,y,j),.27,6)
    f.dock(-1.27,-.14,s*1.11,1.86,.43,.41)
  if v in ('FB','BA','CA','BL','DS','MR'):
   z=[1.01,.88,1.15,.89][a]*s
   x0=2.04 if v=='FB' else 1.18
   f.pod(x0,-.21,z,5.56,.42,.45,f.alloy,a,.83,True,.05,.17*s)
   f.ribsAlong(x0-1.34,x0+1.39,.12,z,.45,.24,14)
   if v in ('FB','BA','BL'):
    f.beam((-.68,-.43,z),(3.86,-.43,z*1.11),.19,f.trim)
    f.pod(3.11,-.25,z*1.06,3.49,.26,.34,f.base,1,.9)
    f.thrust(x0-2.98,-.23,z,.31)
   if v=='MR':
    f.torus(1.76,.11,1.18*s,.76,.32,2,17,f.base)
  if v in ('HX','IC','BC','BS','NV','MR','BH','BO'):
   x0=-1.16 if v in ('BS','BC','BO') else -.59
   z=(1.11 if v in ('BC','NV','BH','MR') else .92)*w
   shift=.09 if v in ('BS','NV','BH') else -.3
   f.pod(x0,shift,s*z,6.15,.57,.61,f.base,a,.98,True,-.26,.13*s)
   f.thrust(x0-3.42,shift,s*z,.46)
   if v in ('BS','NV','MR','BH'):
    f.pod(2.16,-.09,s*.91,4.44,.46,.48,f.trim,a,.94,True,.04,-.31*s)
    hangars(f,-2.78,-.54,shift,z+.47,.32,.42,3,s)
    boroughs(f,-2.53,-.81,.57+shift,z,.32,15,s)
    vanes(f,-1.64,.63,.39+shift,z,s,.71,5,.41,.53)
   if v in ('MR','BH'):
    f.fin((2.17,.21,.71*s),(1.23,1.21,1.49*s),2.62,.79,.27)
    f.pod(-2.49,-.72,1.03*s,3.46,.39,.47,f.alloy,1,.91)
    f.thrust(-4.42,-.72,s*1.03,.31)
   if v=='BO':
    f.fin((-1.14,.17,.87*s),(-2.12,1.44,1.18*s),2.81,.65,.15,f.alloy)
    f.pod(1.59,.21,.86*s,4.61,.29,.38,f.alloy,3,.86,True,.18,-.47*s)
   if v=='HX':
    f.fin((1.19,.04,.36*s),(2.79,-1.08,1.39*s),2.36,.57,.24,f.trim)
  if v in ('ID','MX'):
   f.pod(x+rake,y,s*tip,3.26,.36,.29,f.trim,3,.78,True,.14,-.24*s)
   f.thrust(x+rake-1.81,y,s*tip,.23)
   if v=='MX':
    for j in range(3):
     t=-1.62+j*1.39
     f.pod(t,.04,1.07*s,1.44,.56,.45,[f.trim,f.alloy,f.base][j],1,.71,False)
  if v in ('KF','KR','CL'):
   f.pod(-2.11,-.31,1.06*w*s,3.62,.34,.41,f.base,a,.81,True,.17,-.16*s)
   f.thrust(-4.03,-.33,1.06*w*s,.33)
   if v=='CL':
    f.fin((1.53,-.16,.54*s),(.71,-1.31,.97*s),2.57,.71,.21,f.trim)

