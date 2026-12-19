"""Starwake fleet — parametric shipyard and non-destructive scene packer.

Run from the root with tools/ship/build-fleet.sh. Model vectors are in
flight space (+X bow, +Y zenith, +Z starboard). Real lengths in metres
come from the authoritative catalog. No add-ons or downloaded meshes.
"""
import argparse
import json
import math
import os
import random
import struct
import sys
from pathlib import Path

import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

BASE=Path(__file__).resolve().parent
sys.path.insert(0,str(BASE))
from shipworks import AX,AY,AZ, Batch, batches, materials, game, bvec, rgb, paint

ROOT=BASE.parent.parent
BINS=ROOT/"web/media/hulls"
SCENES=BASE/"hangar"
CATALOG=json.loads((ROOT/"internal/sim/catalog.json").read_text())
# The first eight ships and fourteen traffic hulls occupy fixed render IDs.
# Pioneer yards use their own registry from 22 onwards.
HULLS=CATALOG["hulls"][:8]+CATALOG["npcHulls"]
cos,sin,tau=math.cos,math.sin,math.tau
pick,rand=random.choice,random.random
ink,iron,basalt,slate,silver=0x10151C,0x222F3C,0x384351,0x647589,0x929FA8
pearl,bone,snow=0xC5D1D4,0xEBDCC7,0xF0F2EC
gold,copper,brass=0xE8B759,0xA06736,0xBD924D
amber,cerulean,arctic,ruby=0xFFB13D,0x32C1FF,0xCEFAFF,0xFF3118
marks=[0xFF6015,0x1799DB,0xEDA123,0x13988E,0xDC3921,0xC46830,0x285F97,0xE69A3C,0xB63D23]
drive_colors=[cerulean,0x3CB6FF,0xFF9C42,0x21F1DE,0x71CDFF,0x52E1FF,0x36A5FF,0xFF9B51,0xFC3025]
names=["Courier","Petrel","Leviathan","Parallax","Springtide","Cairn","Reliquary","Corona","Threshold"]
for entry in HULLS[9:]:
    names.append(entry["art"])
    marks.append(int(entry["paint"],16))
    drive_colors.append(int(entry["drive"],16))
drives=[]

def plate(tint,p0,p1,p2,p3,depth,b=None):
    """A closed cover with a raised top and a real edge, following its parent surface."""
    b=b or shell
    normal=(p1-p0).cross(p3-p0).normalized()
    if normal.length_squared<.1:return
    d=normal*depth
    b.shape([p0,p1,p2,p3,p0+d,p1+d,p2+d,p3+d],
        [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],tint)

def skin(stations,base,*,scale=1.,edge=.64,stripes=(),style=0,fill=True):
    from forming import pressed
    return pressed(works,stations,base,stripes,scale,fill)

def duct(x,y,z,r,length=1.85,*,tone=slate,far=False):
    """Segmented thrust bells, heat shields, external feeds, backlit aperture."""
    drives.append([x-.045*r,y,z,r])
    sides=10 if low else 24
    nozzle.barrel(ink,(y,z),x,x+length,r*.24,r*.82,n=sides)
    nozzle.barrel(tone,(y,z),x+r*.39,x+length*.93,r*.81,r*.96,n=sides)
    light.barrel(arctic if ID!=8 else ruby,(y,z),x-.01*r,x+.19*r,r*.001,r*.56,n=sides)
    light.barrel(signal,(y,z),x-.035*r,x+.05*r,r*.57,r*.69,n=sides)
    if low:return
    for f,h,lo,hi,color in [(0,.075,.68,.84,silver),(.092,.24,.77,.91,basalt),(.14,.06,.90,.95,brass),
        (.33,.055,.81,.97,silver),(.39,.11,.87,1.,iron),(.50,.05,.91,1.02,brass)]:
        nozzle.barrel(color,(y,z),x+f*r,x+(f+h)*r,r*lo,r*hi,n=sides)
    for j in range(12 if not far else 8):
        n=(12 if not far else 8)
        start=j*tau/n;end=start+tau/n*.925
        t=(start+end)/2
        u=AY*cos(t)+AZ*sin(t)
        v=AX.cross(u)
        root=V((x,y,z))
        nozzle.barrel(pick([tone,tone,slate,basalt]),(y,z),x+.61*r,x+length*.78,r*.93,r*1.025,start,end,3)
        nozzle.block(iron,root+u*r*.82+AX*.29*r,(r*.48,r*.18,r*.09),(AX,u,v))
        light.block(signal,root+u*r*.93+AX*.27*r,(r*.07,r*.019,r*.047),(AX,u,v))
        if far:continue
        line=root+u*r*1.04
        detail.block(pick([iron,brass,silver]),line+AX*length*.48,(length*.42,r*.057,r*.06),(AX,u,v))
        for d in (.1,.9):
            detail.block(iron,line+AX*length*(.27+.42*d),(r*.09,r*.084,r*.13),(AX,u,v))
    for f,tint in ((.81,ink),(.86,mark),(.96,iron)):
        nozzle.barrel(tint,(y,z),x+length*f,x+length*(f+.032),r*.83,r*1.04,n=24)

def mast(x,y,z,h,scale=1.,direc=1):
    if low:return
    stem=V((x,y,z))
    up=AY*direc
    structure.block(iron,stem+up*h*.14,(.116*scale,h*.28,.094*scale))
    detail.beam(silver,stem+up*h*.27,stem+up*h,.016*scale)
    for frac in [.39,.52,.7]:
        detail.block(basalt,stem+up*h*frac,(.031*scale,.024*scale,.25*(1.1-frac)*scale))
    light.block(ruby if z>=0 else arctic,stem+up*h,(.019*scale,)*3)


def bridge(x,y,z,s,decks=3,tint=pearl):
    from forming import conning
    conning(works,x,y,z,s,decks,tint)
    if not low:
        mast(x-.31*s,y+.148*s*decks,z,.57*s,s*.71)

def fin(base,tip,chord,tipChord,width,tint,trail=None):
    from forming import foil
    foil(works,base,tip,chord,tipChord,width,tint,trail)

def rail(a,b,r,tint=slate,count=7,side=1):
    p,q=V(a),V(b)
    direction=(q-p).normalized()
    u=(AY if abs(direction.y)<.89 else AZ).cross(direction).normalized()
    v=direction.cross(u)
    structure.beam(iron,p,q,r*1.58,r*1.58)
    if low:return
    for vector in (u,-u,v,-v):
        for k in (-1,1):
            off=vector*r*.86+direction.cross(vector)*(r*.63*k)
            detail.beam(copper if k==side else tint,p+off,q+off,r*.175)
    for i in range(count):
        pt=p.lerp(q,i/(count-1))
        structure.block(tint if i%3 else basalt,pt,(r*.55,r*2.04,r*2.04),(direction,u,v))
        if i%3==1:light.block(amber,pt+v*r*1.034,(r*.11,r*.7,r*.088),(direction,u,v))

def track(x0,x1,y,z,num=12,vertical=False):
    if low:return
    c=V(((x0+x1)*.5,y,z));n=AZ if vertical else AY
    u=n.cross(AX)
    wide=min(.32,(x1-x0)*.25)
    detail.block(ink,c,((x1-x0)*1.03,.039,wide*1.1),(AX,n,-u))
    for j in range(num):
        along=(x1-x0)/num
        detail.block(slate,c+AX*along*(j+.5-num*.5)+n*.019,(along*.56,.047,wide),(AX,n,-u))

def wheel(x,y,z,r,w,axis=1,segments=18,tone=pearl):
    """A segmented annular sensor. axis 0 X, 1 Y or 2 Z."""
    a,b,c=[(AX,AY,AZ),(AY,AZ,AX),(AZ,AX,AY)][axis]
    center=V((x,y,z))
    def part(offset,length,lo,hi,col,layer=structure,begin=0,span=tau,n=48):
        start=len(layer.verts)
        layer.barrel(col,(0,0),offset-length*.5,offset+length*.5,lo,hi,begin,begin+span,n=n)
        for i in range(start,len(layer.verts)):
            p=layer.verts[i];layer.verts[i]=center+p.x*a+p.y*b+p.z*c
    part(0,w*.74,r-w*.42,r,basalt,n=24 if low else 64)
    part(w*.36,w*.18,r-w*.33,r-w*.04,signal,light,n=24 if low else 64)
    if low:return
    part(-w*.36,w*.12,r-w*.48,r-.022,copper,n=64)
    for j in range(segments):
        t=j*tau/segments;step=tau/segments
        u=b*cos(t)+c*sin(t);v=a.cross(u)
        part(0,w,r-w*.38,r+w*.13,mark if j%6==0 else tone,structure,t+.033,step*.79,3)
        outer=center+u*(r+w*.08)
        detail.block(iron,outer,(w*1.28,w*.48,w*.34),(a,u,v))
        detail.block(brass,outer+u*w*.21,(w*.83,w*.21,w*.17),(a,u,v))
        light.block(amber if j%4 else arctic,outer+u*w*.33,(w*.15,w*.06,w*.08),(a,u,v))
        if j%3==0:
            structure.beam(slate,center+u*r*.28,outer,w*.21,w*.18)
            detail.beam(copper,center+u*r*.32+a*w*.08,outer+a*w*.11,w*.08)

def coupler(x,y,z,r,tint,wing=False):
    """External sensor or a service cap; the orientation follows the supporting chine."""
    a=AZ*(1 if z>=0 else -1) if wing else AY*(1 if y>=0 else -1)
    b=AX;c=a.cross(b)
    center=V((x,y,z))
    for t,size,col in [(0,.94,iron),(.38,1.05,slate),(.64,.82,tint),(.88,.54,basalt)]:
        x0=center+a*r*(t-.16);x1=x0+a*r*.36
        pts=[]
        for k in range(12):
            v=b*cos(k*tau/12)+c*sin(k*tau/12)
            pts.extend([x0+v*r*size,x1+v*r*size])
        faces=[tuple(range(0,24,2))[::-1],tuple(range(1,24,2))]
        faces.extend((j,(j+2)%24,(j+3)%24,j+1) for j in range(0,24,2))
        structure.shape(pts,faces,col)
    if low:return
    for k in [-.38,.38]:
        detail.block(silver,center+a*r*1.08+c*r*k,(r*.12,r*1.42,r*.14),(a,b,c))
        light.block(signal,center+a*r*1.15+c*r*k,(r*.05,r*.92,r*.08),(a,b,c))
    mast(*(center+a*r*1.1),.25,r*2)

def petrel():
    """Rain-swift. Splayed engine pack on forward-canted twin swept wings."""
    skin([(-3.97,-.10,0,.22,.36),(-2.78,.02,0,.55,.77),(-1.75,.05,0,.6,.86),
        (-1.16,.04,0,.55,.77),(.02,0,0,.42,.56),(2.8,-.16,0,.24,.28),(4.76,-.31,0,.09,.125)],
        snow,edge=.42,stripes=(2,),style=1)
    skin([(-1.01,.39,0,.17,.35),(-.43,.51,0,.20,.28),(1.28,.32,0,.075,.204),(2.2,.22,0,.04,.123)],ink,style=3,fill=False)
    if not low:
        for s in (-1,1):
            light.beam(arctic,(-.67,.565,s*.293),(1.26,.345,s*.207),.024)
            detail.beam(brass,(-.5,.704,s*.097),(1.4,.386,s*.077),.031)
    for s in (-1,1):
        fin((-.50,.01,.41*s),(-3.02,-.24,3.96*s),3.42,.84,.29,snow,iron)
        fin((-2.72,.24,s*1.25),(-4.39,1.42,s*1.98),1.75,.44,.16,pearl)
        fin((-2.57,-.11,1.22*s),(-3.89,-.91,1.9*s),1.35,.36,.12,basalt)
        z=1.164*s
        skin([(-4.35,.04,z,.39,.41),(-3.79,.07,z,.55,.48),(-2.57,.08,z,.55,.5),
             (-1.74,0,z,.4,.44),(-.29,-.03,s*.92,.24,.21),(1.77,-.18,s*.44,.091,.12)],
             pearl,edge=.55,stripes=(1,),style=1)
        duct(-5.03,.04,z,.49,1.52,tone=basalt)
        rail((-3.48,-.03,.45*s),(-2.48,.03,1.07*s),.16)
        track(-3.79,-2.66,.62,z,9)
        fin((1.17,-.12,.25*s),(-.11,-.46,s*1.77),1.65,.33,.145,snow)
        detail.beam(silver,(-3.1,-.25,3.88*s),(-1.72,-.21,3.79*s),.049)
        light.block(amber,(-1.72,-.21,3.79*s),(.113,.047,.045))
    duct(-4.29,-.06,0,.34,1.2,far=True)
    mast(-2.31,.66,0,.54,.72)
    rail((3.7,-.33,0),(5.089,-.33,0),.061,slate,4)



def leviathan():
    """Open scoop and outriggers, four crushers and paired refinery drums."""
    skin([(-4.14,.0,0,.77,1.25),(-2.52,.02,0,.89,1.38),(-1.68,-.08,0,.77,1.25),
          (.13,-.34,0,.59,.98),(2.9,-.49,0,.37,1.04),(3.7,-.6,0,.22,1.27)],
          basalt,scale=1.06,edge=.74,stripes=(1,),style=3)
    bridge(-2.28,.82,.04,1.58,4,bone)
    skin([(-2.02,-.8,0,.43,.8),(-1.01,-1,0,.42,.69),(.47,-1.23,0,.49,.82),
          (2.5,-1.21,0,.29,.74)],slate,stripes=(0,))
    for s in (-1,1):
        z=s*.746
        duct(-5.01,-.12,z,.61,1.69)
        duct(-4.83,.59,z*1.25,.31,.98,tone=brass,far=True)
        z=s*1.69
        rail((-2.41,.1,s*.77),(-1.7,.1,z),.27)
        rail((-.1,-.37,s*.61),(1,-.32,z),.24)
        skin([(-3.66,.26,z,.32,.31),(-3.18,.2,z,.51,.48),(-2.79,.2,z,.56,.51),
             (-1.51,.18,z,.59,.53),(-1.15,.18,z,.52,.5),(.31,.18,z,.42,.44),(.88,.1,z,.31,.34)],
             mark,edge=.78,stripes=(),style=2)
        track(-2.86,-1.61,.78,z,11)
        for j in range(3):
            x=-2.91+1.33*j
            structure.block(basalt,(x,.205,z),(.09,1.21,1.08))
            detail.block(silver,(x,.844,z),(.143,.084,.64))
            light.block(amber,(x,.37,z+s*.55),(.038,.31,.018))
        if not low:
            for y in [-.08,.05,.19]:
                rail((-3.16,y,s*2.25),(-.28,y,s*2.18),.042,slate,6)
        # Each suspended forward collection arm has its own industrial grapple.
        rail((-.58,-.52,s*1.67),(2.79,-.45,s*2.05),.31)
        rail((1.2,-.72,s*.74),(2.91,-.42,s*2.04),.24)
        skin([(1.13,-.02,s*1.81,.29,.36),(2.04,0,s*2.01,.53,.54),
              (2.45,.02,s*2.02,.54,.55),(3.45,.02,s*2.03,.49,.43),
              (4.47,.13,s*1.82,.37,.31)],mark,style=3)
        coupler(2.5,.06,s*2.5,.38,mark,True)
        for level in (-1,1):
            x,y=4.34,.136+level*.34
            structure.beam(basalt,(3.59,.1,s*1.96),(4.51,y*1.5,s*1.84),.29,.33)
            wheel(x+.13,y,s*1.83,.32,.18,0,12,slate)
            if not low:
                for j in range(10):
                    t=j*tau/10
                    u=AY*cos(t)+AZ*sin(t)
                    detail.block(silver,V((x+.29,y,s*1.83))+u*.259,(.24,.112,.1),(AX,u,AX.cross(u)))
            detail.block(ink,(x+.19,y,s*1.83),(.26,.28,.28))
            light.block(amber,(x+.33,y,s*1.83),(.037,.17,.17))
        mast(2.2,.51,s*2.06,.88)
        # Hinged collector vanes curve up from the belly flanking the hopper.
        fin((2.78,-.61,s*.34),(4.37,-.26,s*1.61),2.45,.8,.27,slate)
        fin((2.3,-.76,s*.39),(3.87,-1.31,s*1.56),2.34,.67,.28,basalt)
        rail((-1.98,.61,s*.72),(1.22,.07,s*.71),.079,brass)
    for x in [-.71,.21,1.13,2.05]:
        structure.block(ink,(x,.40,0),(.78,.41,1.65))
        structure.block(brass,(x,.61,0),(.67,.035,1.46))
        track(x-.31,x+.31,.654,0,10)
        if not low:
            for s in (-1,1):
                for k in range(5):
                    detail.block(iron,(x+(k-2)*.127,.648,.51*s),(.036,.047,.42))
                    light.block(amber,(x+(k-2)*.127,.646,.27*s),(.076,.054,.061))



def parallax():
    """Parallax — a slender survey keel threaded through a three-axis optical armature."""
    skin([(-4.21,-.09,0,.36,.34),(-3.25,.03,0,.55,.53),(-2.19,.0,0,.56,.62),
        (-1.61,-.06,0,.45,.51),(.93,-.11,0,.27,.29),(2.49,-.08,0,.46,.44),
        (3.56,.04,0,.37,.38),(4.19,.07,0,.18,.21)],bone,edge=.44,stripes=(2,6),style=2)
    duct(-4.94,-.09,0,.46,1.47)
    bridge(-2.48,.53,0,.87,3,snow)
    for s in (-1,1):
        z=s*.87
        skin([(-3.68,-.36,z,.24,.26),(-2.79,-.18,z,.38,.3),
              (-1.18,.03,s*.79,.29,.21),(.25,-.15,s*.5,.14,.16)],
             pearl,style=1,stripes=(1,))
        duct(-4.16,-.35,z,.278,1.01,tone=pearl,far=True)
        rail((-3.1,.2,s*.32),(-2.57,-.3,z),.11)
        rail((-2.48,-.26,z),(-.21,-.1,s*1.01),.11,slate)
        fin((-2.15,.15,s*.56),(-3.3,.93,s*1.76),1.24,.41,.107,bone)
        fin((-.07,-.12,s*.14),(.49,-.89,s*.54),.62,.33,.112,basalt)
        # Dorsal and ventral outrigger booms carry paired ranging probes.
        for d in (-1,1):
            end=(.27,1.62*d,1.62*s)
            structure.beam(iron,(-.06,-.11,0),end,.115,.14)
            detail.beam(silver,(.1,-.11,0),(.40,1.63*d,1.63*s),.035)
            skin([(-.61,1.57*d,1.57*s,.12,.12),(.29,1.62*d,1.62*s,.214,.2),
                (.56,1.66*d,1.66*s,.181,.18),(2.0,1.55*d,1.55*s,.061,.06)],
                snow,style=3,stripes=(1,))
            light.block(signal,(2.05,1.55*d,1.55*s),(.13,.055,.057))
            detail.beam(silver,(1.91,1.54*d,1.55*s),(2.56,1.56*d,1.55*s),.024)
            light.block(arctic,(2.57,1.56*d,1.55*s),(.037,)*3)
        rail((2.45,-.06,s*.38),(3.71,.11,s*.52),.064,brass,5)
        fin((2.71,.12,s*.31),(3.61,.45,s*1.26),1.29,.36,.13,pearl)
    wheel(.17,-.12,0,2.43,.287,0,28,pearl)
    wheel(.76,-.12,0,1.75,.15,0,20,brass)
    wheel(-.56,-.12,0,1.96,.118,0,24,basalt)
    if not low:
        for j in range(20):
            u=AY*cos(j*tau/20)+AZ*sin(j*tau/20)
            a=u*1.74+V((.76,-.12,0))
            b=u*1.96+V((-.56,-.12,0))
            detail.beam(ink,a,b,.024)
            light.beam(signal,a.lerp(b,.41),a.lerp(b,.68),.026)
    # Forward reflector, offset telescope and fine antenna cluster.
    wheel(4.18,.07,0,.56,.21,0,12,brass)
    rail((3.7,.06,0),(4.89,.06,0),.061,silver,6)
    light.block(signal,(4.935,.06,0),(.075,.13,.13))
    mast(2.27,.36,0,.64)
    coupler(2.94,.42,0,.266,snow)

def springtide():
    """Springtide. A broad faceted corvette with unequal bows and an inset observation trench."""
    skin([(-4.1,-.02,0,.61,.94),(-3.18,.02,0,.86,1.19),(-1.96,.06,0,.87,1.17),
          (-.11,.12,0,.71,.94),(.5,0,0,.52,.76),(1.83,-.06,0,.47,.66),
          (2.85,-.19,0,.29,.47)],slate,edge=.72,style=1,stripes=(3,))
    skin([(-3.26,.6,0,.25,.72),(-2.48,.88,0,.37,.67),(-1.53,.96,0,.33,.61),
          (-.58,.78,0,.21,.37),(.29,.61,0,.095,.21)],basalt,stripes=(1,))
    bridge(-2.03,1.23,0,1.07,3,slate)
    rail((-.4,.65,0),(2.81,.18,0),.111,silver,12)
    track(-3.92,-2.97,.812,0,9)
    duct(-5.02,.031,0,.58,1.61,tone=iron)
    for s in [-1,1]:
        z=1.24*s
        rail((-2.7,0,.82*s),(-2.16,-.16,1.51*s),.31)
        rail((.13,-.27,s*.49),(1.14,-.19,z),.205)
        skin([(-4.02,.07,z,.41,.4),(-3.23,.02,z,.59,.51),(-1.4,-.08,s*1.52,.65,.57),
              (-.73,-.1,s*1.48,.57,.61),(.22,-.13,s*1.31,.44,.48),(2.22,-.18,s*.96,.36,.45),
              (2.83,-.24,s*.88,.34,.39),(5.004 if s==1 else 4.294,-.32,s*.65,.126,.26)],
              basalt if s==1 else silver,edge=.54,style=3,stripes=(2,5))
        duct(-4.74,.07,z,.49,1.52,tone=iron)
        for y in (-1,1):
            duct(-4.47,y*.45,s*.737,.253,.85,far=True)
            fin((-2.71,y*.31,s*1.18),(-3.78,.895*y,s*1.99),2.03,.41,.15,iron,mark)
        fin((-1.78,-.34,s*1.39),(-2.98,-1.52,s*2.33),2.48,.72,.24,basalt)
        fin((.28,.19,s*1.1),(1.21,.52,s*1.99),1.44,.54,.145,slate)
        track(-2.61,-1.56,.62,s*1.38)
        coupler(-1.14,-.10,s*2.01,.295,mark,True)
        for x,y,k in [(-2.64,.93,.68),(-.73,.73,.76),(.81,.27,1.12),(2.51,.135,.92)]:
            coupler(x,y,s*k,.172,silver)
        if not low:
            for j in [-1,1]:
                rail((.34,j*.08-.18,s*1.76),(4.11,j*.08-.32,s*1.03),.036,slate,10)
            for j in range(18):
                p=V((-.8+j*.151,-.004-j*.012,s*(.76-.014*j)))
                detail.block(ink,p,(.09,.082,.08))
                light.block(amber if j%4 else arctic,p+AY*.045,(.067,.024,.05))
            rail((1.16,-.51,s*.82),(4.12,-.5,s*.68),.057,copper,8)
    fin((-2.19,-.55,0),(-.48,-1.74,0),3.15,.78,.31,basalt)
    mast(-.58,.94,0,.84)
    mast(-2.4,-.92,.14,.84,.68,-1)



def freight(x,y,z,ax,sz,tint):
    """A sealed cargo cartridge, structural corners and a heat-sunk hatch."""
    c=V((x,y,z));u,v,w=sz
    structure.block(tint,c,(u,v,w))
    if low:return
    side=AZ*(1 if z>0 else -1)
    up=AY*(1 if y>0 else -1)
    detail.block(basalt,c+side*w*.51,(u*.96,v*.89,.024))
    detail.block(tint,c+side*w*.53,(u*.89,v*.82,.025))
    detail.block(ink,c+side*w*.557+AY*v*.178,(u*.45,v*.21,.025))
    for d in (-1,1):
        detail.block(silver,c+side*w*.522+AX*u*.467*d,(.031,v*.94,.04))
        detail.block(iron,c+AX*u*.473*d+up*v*.519,(.048,.041,w))
        detail.block(brass,c+up*v*.55+AZ*w*.36*d,(u*.87,.019,.031))
    for j in range(3):
        detail.block(pearl,c+side*w*.589-AX*u*(.16-.093*j)+AY*v*.178,(.036,.108,.016))
    light.block(amber,c+side*w*.596+AX*u*.14+AY*v*.18,(.091,.019,.02))
    for k in range(7):
        detail.block(basalt,c+side*w*.548-AY*v*.212+AX*(k-3)*.105*u,(u*.037,v*.26,.034))
    if ax==0:detail.block(silver,c+up*v*.505,(u*.46,.03,w*.42))

def cairn():
    """Cairn — a commercial orbital tug built around a loaded bridge truss."""
    skin([(-4.26,-.01,0,.83,1.24),(-3.93,-.05,0,1.26,1.6),
          (-3.22,-.04,0,1.24,1.58),(-2.61,-.01,0,.73,1.02)],
         pearl,edge=.76,stripes=(1,),scale=1.22)
    for s in (-1,1):
        for d in (-1,1):
            duct(-5.12,d*.534,s*.69,.55,1.31,tone=slate,far=True)
        duct(-4.86,.015,1.29*s,.27,1.17,far=True)
        mast(-3.38,-1.22,s*.92,.68,.85,-1)
        coupler(-3.56,.026,s*1.61,.32,mark,True)
        rail((-3.49,.97,.77*s),(3.74,.96,.72*s),.117,slate,12)
        rail((-3.31,-.87,s*.67),(3.88,-.86,s*.67),.11,iron,10)
    rail((-3.29,.0,0),(4.3,.0,0),.70,silver,9)
    bridge(-3.57,1.17,.19,.83,3,silver)
    colors=[0xC67637,0xB7B6A9,0x375162,0x6E7E7E,0xBFAA77,0x8D4830]
    for k in range(6):
        x=k*.95-2.19
        for s in (-1,1):
            for d in (-1,1):
                freight(x,.46*d,s*1.11,k,(.797,.796,.815),colors[(k*2+(1 if d==s else 0))%6])
            structure.block(ink,(x-.434,0,1.16*s),(.067,1.997,.865))
            detail.block(silver,(x-.42,0,1.59*s),(.047,1.91,.03))
            light.block(amber,(x-.413,.814,1.625*s),(.026,.109,.025))
            if not low:
                a=V((x-.432,.946,.7*s));b=V((x+.44,.946,-.7*s))
                detail.beam(slate,a,b,.049)
                detail.beam(iron,a-AY*1.85,b-AY*1.85,.047)
                rail((x-.4,1.02,s*.47),(x+.37,1.02,s*.47),.039,brass,3)
    skin([(3.09,0,0,.68,.88),(3.41,.04,0,1.03,1.21),
          (3.98,.21,0,1.12,1.33),(4.59,.18,0,.92,1.17),(4.879,.32,0,.53,.75)],
          bone,style=2,edge=.72,stripes=(1,),scale=1.17)
    bridge(4.05,1.25,0,1.37,4,slate)
    for s in (-1,1):
        coupler(4.12,.09,s*1.33,.23,pearl,True)
        mast(3.89,1.23,s*.85,.88)
        if not low:track(-3.8,-3.09,1.24,.856*s,7)
        structure.beam(iron,(4,.41,s*1.26),(4.81,.34,s*1.03),.18)
        light.beam(arctic,(4.06,.424,s*1.359),(4.87,.354,s*1.13),.043)
    rail((4.12,-.69,0),(4.68,-1.48,0),.22)
    coupler(4.62,-1.44,0,.26,copper)
    mast(4.62,-1.5,0,.78,.81,-1)

def reliquary():
    """Reliquary — a tall white hospital vessel with forked docking spires."""
    skin([(-4.23,.14,0,.55,.69),(-3.45,.31,0,.82,.86),(-1.89,.26,0,.87,.77),
          (-.95,.24,0,1.02,.85),(.36,.49,0,.81,.69),(2.2,.39,0,.52,.48),
          (4.51,.24,0,.27,.27),(5.001,.31,0,.13,.18)],
          snow,edge=.39,stripes=(2,),style=2,scale=1.22)
    # Upper and lower fins are much taller than the hull is wide.
    fin((-.89,1.,0),(-3.22,3.28,.0),3.84,.83,.71,pearl,brass)
    fin((-.46,-.65,.0),(-1.55,-3.5,.0),3.33,.84,.64,pearl,brass)
    rail((-1.53,-.46,0),(-2.03,-3.21,0),.039,brass,6)
    bridge(-2.79,2.72,0,.875,4,snow)
    bridge(1.02,1.014,0,.80,3,bone)
    duct(-5.01,.29,0,.57,1.49,tone=pearl)
    for s in (-1,1):
        skin([(-3.96,-.49,s*.89,.32,.27),(-2.87,-.31,s*1.02,.47,.33),(-1.68,-.54,s*1.12,.51,.33),
            (-.24,-.3,s*1.12,.34,.31),(1.99,-.43,s*1.08,.271,.186),(3.44,-.67,s*.65,.077,.118)],
             bone,style=3,stripes=(2,),scale=1.13)
        duct(-4.51,-.51,.89*s,.314,1.16,tone=brass,far=True)
        rail((-2.8,.48,s*.66),(-1.77,-.64,1.1*s),.12)
        rail((2.04,.15,s*.22),(2.68,-.47,s*.81),.084)
        fin((-.69,.31,s*.39),(-2.13,1.68,s*2.24),2.49,.51,.21,snow)
        fin((-1.24,-.24,s*.74),(-2.36,-1.26,s*2.32),2.13,.57,.186,bone)
        # Side-mounted convalescence rings. Gangway lights and relief bay.
        wheel(-1.64,.11,s*1.96,1.23,.227,2,18,pearl)
        coupler(-1.64,.11,s*1.96,.34,mark,True)
        rail((-1.64,.09,s*.47),(-1.64,.11,s*1.93),.107,silver,6)
        if not low:
            for j in range(18):
                t=j*tau/18
                pos=V((-1.64+cos(t)*1.033,.11+sin(t)*1.033,s*1.91))
                detail.block(ink,pos,(.21,.15,.25),(V((-sin(t),cos(t),0)),V((-cos(t),-sin(t),0)),AZ))
                light.block(arctic,pos+AZ*.129*s,(.135,.057,.024))
            for j in range(6):
                k=j/6
                detail.beam(brass,(.28+2.53*k,.52-.224*k,s*(.71-.32*k)),(.55+2.53*k,.47-.24*k,s*(.719-.32*k)),.048)
        coupler(.83,-.61,s*1.11,.135,pearl)
        mast(3.29,.74,s*.17,.58,.72)
    wheel(1.16,.11,0,1.61,.13,0,20,brass)
    rail((-.85,-2.46,0),(.02,-2.75,0),.097,basalt)
    mast(-1.67,-3.46,0,.64,.81,-1)
    if not low:
        for j in range(11):
            v=V((-2.12+.18*j,1.46+.018*j,0))
            detail.beam(silver,v-AZ*.21,v+AZ*.21,.06)
        for s in (-1,1):
            light.beam(cerulean,(-2.28,1.44,.28*s),(-3.21,2.77,.23*s),.043)
            light.beam(cerulean,(-.43,-1.56,.29*s),(-1.42,-3.47,.19*s),.046)



def corona():
    """Corona — long, stepped basalt citadel with a flared solar mantel."""
    skin([(-4.24,0,0,.73,1.12),(-3.75,.1,0,1.05,1.46),(-2.48,.14,0,1.11,1.37),
        (-1.76,.11,0,1.06,1.31),(.48,.07,0,.89,1.25),(1.42,.04,0,.83,1.11),
        (2.45,.02,0,.71,.891),(4.61,.00,0,.36,.58),(5.046,.02,0,.273,.313)],
        basalt,edge=.74,scale=1.66,style=3,stripes=(2,7))
    skin([(-3.83,.89,0,.28,.67),(-3.42,1.16,0,.44,.73),(-2.41,1.38,0,.62,.62),
          (-1.76,1.33,0,.57,.56),(-.83,1.07,0,.28,.44),(2.38,.67,0,.17,.24)],
         slate,edge=.52,scale=1.45,stripes=(1,),style=2)
    bridge(-2.21,1.93,0,1.36,5,basalt)
    bridge(-1.19,1.29,0,.893,3,brass)
    fin((-2.55,1.47,0),(-3.82,3.22,0),1.48,.53,.276,basalt,brass)
    mast(-3.82,3.21,0,.51,.81)
    rail((-3.31,-.82,0),(-1.85,-1.71,0),.19,brass)
    skin([(-3.03,-.85,0,.35,.68),(-1.81,-1.33,0,.52,.61),
          (-.82,-1.44,0,.361,.51),(1.31,-.87,0,.139,.209)],iron,edge=.38,stripes=(1,),scale=1.13)
    fin((-1.73,-1.48,0),(-.67,-2.34,0),2.81,.68,.38,slate)
    duct(-5.15,.05,0,.68,1.35,tone=brass)
    for s in (-1,1):
        duct(-4.93,.54,s*.85,.43,1.07,tone=basalt)
        duct(-4.94,-.44,s*.85,.43,1.09,tone=brass,far=True)
        rail((-3.19,0,.86*s),(-2.67,-.11,s*1.8),.4)
        rail((.61,-.18,.47*s),(-.35,-.27,s*1.88),.37)
        # Port and starboard flight decks wrap around the central citadel.
        skin([(-4.01,.1,s*1.71,.433,.5),(-3.24,.05,s*1.926,.771,.749),
             (-2.73,.05,s*1.98,.77,.737),(-1.82,.01,s*1.98,.76,.73),
             (-.16,-.09,s*1.857,.62,.59),(.58,-.09,s*1.67,.56,.47),
             (1.99,-.25,s*1.42,.38,.34),(3.21,-.18,s*.95,.24,.208),(4.095,-.25,s*.82,.127,.143)],
             iron,edge=.61,scale=1.47,stripes=(1,4),style=3)
        duct(-4.68,.08,s*1.77,.5,1.56,tone=basalt)
        for v in (-1,1):
            duct(-4.04,.31*v,s*2.25,.248,1.27,tone=slate,far=True)
            fin((-2.12,.43*v,s*2.08),(-3.94,1.07*v,s*3.36),3.48,.72,.24,basalt,brass)
            fin((-1.32,.39*v,s*1.85),(-2.55,.78*v,s*3.27),2.91,.66,.178,slate,brass)
            fin((-.57,.29*v,s*1.69),(-1.28,.57*v,s*3.15),2.39,.52,.13,iron,brass)
        fin((.89,.65,s*.67),(2.08,.84,s*1.92),3.08,.61,.24,basalt,brass)
        fin((1.06,-.69,s*.63),(2.76,-1.26,s*1.16),2.97,.64,.153,iron,brass)
        # Stacked command galleries and a long light well.
        bridge(-2.44,.75,s*1.94,.81,3,slate)
        rail((-1.55,.74,s*1.54),(3.59,.32,s*.58),.062,brass,12)
        rail((-1.72,-.46,s*2.42),(3.14,-.235,s*1.21),.044,gold,12)
        rail((-1.22,.54,s*1.89),(.16,.43,s*1.68),.058,copper,6)
        coupler(-.41,.49,s*1.86,.247,brass)
        coupler(-2.43,-.81,s*1.81,.31,slate)
        for i,hh in enumerate([.965,.914,.833,.74,.64,.55]):
            x=-.52+i*.736;z=(.639-.024*i)*s
            coupler(x,hh,z,.18 if i<3 else .141,basalt)
            if low:continue
            rail((x,hh+.08,z),(x+.48,hh+.012,z),.021,copper,4)
        for j in (-1,1):
            rail((1.83,.19*j,s*1.004),(5.14,j*.18,s*.41),.056,copper,8)
        if low:continue
        for j in range(34):
            u=j/34
            a=V((-2.8+3.55*u,-.36-.149*u,s*(2.703-.58*u*u)))
            detail.block(iron,a,(.086,.171,.21))
            detail.block(silver,a-AY*.046,(.091,.033,.244))
            light.block(amber if j%4 else arctic,a+AZ*.109*s+AY*.024,(.062,.021,.023))
        for j in range(7):
            angle=-.62+.21*j
            x=-3.11+.162*j
            detail.beam(copper,(x,1.12,.836*s),(x-.29,.94,1.428*s),.046)
        for j in range(4):
            mast(-3.53+.14*j,1.29,s*.48,.38+.11*j,.61)
        mast(-2.43,1.08,s*1.88,.73,.95)
        track(-1.57,-.52,.689,s*2.05,13)
    # Experimental stellar capacitor seated between the forward spines.
    wheel(3.19,.04,0,.885,.162,0,24,brass)
    wheel(3.55,.04,0,.787,.111,0,18,slate)
    rail((1.25,.899,0),(4.7,.341,0),.064,brass,10)
    light.beam(amber,(1.65,.911,0),(4.55,.452,0),.032)


def threshold():
    """A lost orbital machine — open, nested toroidal core and radial ruined spires."""
    skin([(-2.74,0,0,.56,.54),(-1.91,0,0,.96,.99),(-1.47,0,0,1.42,1.38),
          (-.43,0,0,1.61,1.61),(.35,0,0,1.54,1.54),(1.54,0,0,.72,.71),
          (2.68,0,0,.22,.22)],iron,edge=.42,style=3,stripes=(1,4),scale=1.12)
    duct(-2.91,0,0,.56,1.34,tone=copper)
    for i,(r,x,w,n) in enumerate([(2.61,-.91,.46,16),(3.39,-.24,.52,24),(3.51,.56,.23,32),(2.76,1.13,.26,24),(1.44,1.78,.28,18)]):
        wheel(x,0,0,r,w,0,n,brass if i%2 else basalt)
    wheel(.22,0,0,3.89,.16,1,24,iron)
    for i in range(8):
        a=i*tau/8
        v=AY*cos(a)+AZ*sin(a);u=AX.cross(v)
        long=i%2==0
        base=v*3.25+AX*.04
        tip=v*(4.74 if long else 4.06)+AX*(2.83 if long else 1.74)
        fin(base,tip,2.64 if long else 2.14,.522,.53,iron,brass)
        rail(v*1.32-AX*.44,v*3.67+AX*.25,.112,brass,6)
        rail(v*2.87-AX*.34,v*2.65-AX*2.31,.134,copper,6)
        p=v*2.65-AX*2.34
        structure.block(iron,p,(.92,.54,.47),(AX,v,u))
        light.block(ruby,p-AX*.465,(.04,.32,.23),(AX,v,u))
        if long:
            fin(v*3.0-AX*.36,v*3.78-AX*3.84,1.28,.77,.43,basalt,brass)
            if not low:
                for k in range(4):
                    start=v*3.48-AX*(.58+k*.44)
                    detail.beam(copper,start,start+v*(.39+.17*k)-AX*.52,.077)
                    light.block(amber,start+v*(.39+.17*k)-AX*.52,(.061,)*3)
        if not low:
            for j in range(9):
                d=-.31+.078*j
                e=AY*cos(a+d)+AZ*sin(a+d)
                pos=e*(2.54+rand()*.39)+AX*(1.5+rand()*.86)
                detail.beam(iron,e*2.54+AX*1.03,pos,.103)
                light.block(ruby if j%3 else amber,pos,(.071,.06,.06))
    for x,r in [(1.681,1.25),(1.9,1.074),(2.08,.844),(2.38,.633),(2.74,.39),(2.97,.284)]:
        light.barrel(ruby if r>.5 else amber,(0,0),x,x+.08,r*.71,r,n=12 if low else 32)
        structure.barrel(ink,(0,0),x-.21,x+.02,r*.15,r*.89,n=12 if low else 32)


def build(index,low_detail):
    global ID,low,mark,signal,hull,shell,nozzle,detail,structure,light,drives
    from shipyard import gallery,export
    ID=index
    low=low_detail
    mark,signal=marks[ID],drive_colors[ID]
    random.seed(718+ID*333)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    scene=bpy.context.scene
    scene.name=f"Starwake - {names[ID]}"
    batches.clear();materials.clear();drives=[]
    hull=Batch("01  Pressure vessel")
    shell=Batch("02  Articulated plating")
    structure=Batch("03  Support structures",0 if low else .007)
    nozzle=Batch("04  Propulsion")
    detail=Batch("05  Surface machinery")
    light=Batch("10  Luminous elements",lit=True)
    from types import SimpleNamespace
    global works
    # The eight founding hulls and traffic ships predate the four yards.
    # Choose their dies by role. Their sensor rigs and landing struts are
    # still drawn from each vessel's own drawing.
    family=(3,3,1,2,3,1,0,0,1,3,1,1,1,0,2,0,1,0,2,2,3,0)[ID]
    length=HULLS[ID]['length']
    works=SimpleNamespace(model=ID,school=family,body=hull,plate=shell,
        ribs=structure,motor=nozzle,bits=detail,glow=light,base=silver,metal=iron,
        dark=ink,alloy=basalt,badge=mark,ion=signal,cabin=arctic,edge=slate,trim=pearl,
        far=low,size=length,big=length>=880,cap=False)
    for group in batches:
        group.faired=True
        group.bevel=0
    design=names[ID].lower()
    if ID<9:
        globals()[design]()
        if 1<=ID<=7:
            import facade
            getattr(facade,design)(SimpleNamespace(**globals()))
    else:
        if ID >= 19:
            import harbourwatch as yard
        else:
            import flotilla as yard
        getattr(yard,design)(SimpleNamespace(**globals()))
    for group in batches:
        if group.verts:group.create()
    if not low:
        gallery(scene,HULLS[ID]["length"])
        for num,(x,y,z,r) in enumerate(drives):
            nozzle_obj=bpy.data.objects.new(f"Drive {num:02d}",None)
            nozzle_obj.empty_display_type="CIRCLE";nozzle_obj.empty_display_size=r
            nozzle_obj.rotation_euler[1]=math.pi*.5
            nozzle_obj.location=bvec((x,y,z))
            scene.collection.objects.link(nozzle_obj)
        bpy.context.view_layer.objects.active=hull.obj
        bpy.ops.wm.save_as_mainfile(filepath=str(SCENES/f"{names[ID]}.blend"),compress=True)
    n=export(scene,BINS/f'{ID}{"-far" if low else ""}.bin',mark,low)
    print("Hull",ID,names[ID],"proxy" if low else "detail",n,"triangles",flush=True)
    return {"triangles":n,"drives":[[round(t,5) for t in d] for d in drives],"color":signal,"paint":mark}

def main():
    from shipyard import export
    p=argparse.ArgumentParser()
    p.add_argument("--ids",default=",".join(str(i) for i in range(1,len(HULLS))))
    p.add_argument("--scene")
    p.add_argument("--out")
    opts=p.parse_args(sys.argv[sys.argv.index("--")+1:])
    ids=[int(n) for n in opts.ids.split(",")]
    if opts.scene or opts.out:
        if len(ids)!=1 or not opts.out or not opts.scene:raise ValueError("Specify a single ID, --scene and --out")
        if Path(opts.out).suffix!=".bin":raise ValueError("Output must be .bin")
        bpy.ops.wm.open_mainfile(filepath=str(Path(opts.scene).resolve()),load_ui=False,use_scripts=False)
        n=export(bpy.context.scene,Path(opts.out),marks[ids[0]])
        print("Edited scene:",n,"triangles")
        return
    SCENES.mkdir(exist_ok=True)
    BINS.mkdir(exist_ok=True)
    info=BINS/"manifest.json"
    fleet=json.loads(info.read_text()) if info.exists() else {}
    for i in ids:
        far=build(i,True)
        stats=build(i,False)
        stats["proxy"]=far["triangles"]
        stats["length"]=HULLS[i]["length"]
        if stats["drives"]!=far["drives"]: raise ValueError("Drive mismatch")
        fleet[str(i)]=stats
        info.write_text(json.dumps(fleet,ensure_ascii=False,indent=2,sort_keys=True)+"\n")

if __name__=="__main__":
    main()

