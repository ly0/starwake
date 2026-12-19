"""Original propulsion cartridges. Run in a separate background Blender.

blender -b -t 4 -P tools/ship/mobility.py -- web/media/drive
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_cycles import *

# Counter-rotating inertia vanes with two independent gimbals.
rod(Z,.89,.48,carbon)
for z in [-.22,.22]:
    rim((0,0,z),.875,.058,silver)
    rim((0,0,z*.56),.888,.019,ice)
for a,c,s in steps(8,m.pi/8):
    box((.9*c,.9*s,0),(.26,.34,.52),steel,(0,0,a))
    box((1.04*c,1.04*s,0),(.045,.235,.33),orange,(0,0,a))
    for eps in [-1,1]:
        rod((.92*c-.09*s*eps,.92*s+.09*c*eps,.263),.033,.032,silver,n=6)
rod((0,0,.27),.78,.065,navy)
for r,c,w in [(.71,brass,.06),(.57,steel,.06),(.51,ice,.022)]:
    rim((0,0,.34),r,w,c)
rim((0,0,.38),.405,.049,silver,(.87,.21,0))
rim((0,0,.38),.35,.047,brass,(1.1,-.88,0))
rod((0,0,.38),.18,.64,brass,Y)
for a,c,s in steps(4):
    box((.87*c,.87*s,-.235),(.8,.22,.1),steel,(0,0,a))
    for j in range(3):
        strip(((.7+.15*j)*c,(.7+.15*j)*s,-.27),((.91+.15*j)*c,(.91+.15*j)*s,.32),.09,[navy,white,brass][j])
render(17,(3.2,-4.3,4.4),2.86)

# Hollow titanium spine. Tension rods brace a bare load-bearing lattice.
for x in [-1.12,-.44,.44,1.12]:
    rod((x,0,0),.62,.14,carbon,X,6)
    for t in [-.085,.085]:
        rod((x+t,0,0),.632,.038,steel,X,6)
        rim((x+t,0,0),.42,.019,brass,X)
rod(Z,.28,2.6,steel,X)
for x in [-.8,0,.8]:
    rod((x,0,0),.36,.45,green,X)
    for j in range(-2,3):
        rim((x+.08*j,0,0),.37,.018,ice if not j else silver,X)
for a,c,s in steps(6,m.pi/6):
    rod((0,.586*c,.586*s),.065,2.42,silver,X,8)
    for t in [-1,1]:
        box((t*1.07,.575*c,.575*s),(.34,.24,.19),green,(a,0,0))
        rod((t*1.26,.575*c,.575*s),.055,.041,brass,X,6)
    for i,(u,v) in enumerate([(-1.1,-.44),(-.44,.44),(.44,1.1)]):
        r=a+(-1)**i*m.pi/3
        strip((u,.586*c,.586*s),(v,.586*m.cos(r),.586*m.sin(r)),.076,white)
rim((1.285,0,0),.26,.041,brass,X)
rod((1.31,0,0),.16,.033,carbon,X)
rim((1.328,0,0),.108,.018,ice,X)
render(18,(2.8,-4.6,3.6),3.05)


# Pulse injector with concentric discharge elements and six spring clamps.
for x,r,w,col in [(-1,.48,.32,steel),(-.78,.71,.15,brass),(-.29,.58,1.,carbon),
                  (.17,.74,.18,silver),(.36,.72,.13,steel),(.62,.65,.38,carbon),
                  (.81,.735,.2,brass),(.92,.7,.12,steel),(1.,.61,.06,carbon)]:
    rod((x,0,0),r,w,col,X)
for a,c,s in steps(12):
    box((-.3,.62*c,.62*s),(.8,.14,.16),navy,(a,0,0))
    box((-.33,.695*c,.695*s),(.47,.04,.07),violet,(a,0,0))
    box((.66,.752*c,.752*s),(.61,.108,.166),steel,(a,0,0))
    rod((.99,.753*c,.753*s),.043,.09,silver,X,6)
for a,c,s in steps(6):
    rod((-.26,.725*c,.725*s),.04,1.32,brass,X)
    box((.05,.725*c,.725*s),(.24,.19,.22),orange,(a,0,0))
for r,w,color in [(.55,.045,silver),(.49,.034,violet),(.365,.045,steel),(.295,.02,ice),(.21,.05,violet)]:
    rim((1.035,0,0),r,w,color,X)
rod((1.048,0,0),.126,.027,ice,X)
render(19,(5,-4,2.85),2.94)

# Variable-pitch cruise stator. A framed pair of swept ceramic fins.
box(Z,(.58,1.9,.36),carbon)
for y in [-.85,-.46,.46,.85]:
    rod((0,y,0),.336,.12,steel,Y,10)
for side in [-1,1]:
    for i in range(5):
        x=side*(.36+.186*i)
        y=.25-.135*i
        length=1.91-.24*i
        z=.12+.06*i
        col=[orange,white,white,steel,orange][i]
        block=box((x,y,z),(.167,length,.124),col,(0,side*-.15,side*.235))
        block.rotation_euler.z=side*.235
        for j in range(2):
            offset=(-.5*length+.095+j*.062)
            box((x-side*.233*offset,y+.972*offset,z+.065),(.156,.025,.013),carbon,(0,side*-.15,side*.235))
    strip((side*.17,.68,-.14),(side*1.05,-.25,.33),.103,brass)
    strip((side*.2,-.56,-.15),(side*1.18,-.6,.32),.117,steel)
    box((side*.34,-.14,.275),(.15,1.34,.108),steel)
    box((side*.34,-.35,.339),(.06,.7,.035),amber)
rod((0,0,.21),.21,1.8,steel,Y)
for i in range(8):
    rim((0,-.7+i*.16,.21),.22,.036,brass if i%2 else carbon,Y)
rod((0,-.952,.21),.167,.16,carbon,Y)
rim((0,-1.04,.21),.12,.025,ice,Y)
render(20,(1.9,-4.25,5.7),3.05)

