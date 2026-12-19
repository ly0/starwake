"""Machining berth for the industry window. All dimensions use the
workholding ring as the unit; the shipping volumes come from catalog.json.

Blender -b --factory-startup --python-exit-code 2 -P tools/ship/press_bay.py -- web/media/assembly
"""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_module import *

ink=mat("Blue steel",(.014,.038,.075),.79,.39)
tin=mat("Titanium",(.095,.135,.175),.84,.255)
seal=mat("Vacuum seal",(.007,.014,.021),.23,.63)
paint=mat("Warning lacquer",(.72,.282,.032),.57,.25)
glass=mat("Phosphor",(.09,.46,.9),.2,.19,1.72)
striplight=mat("Inspection white",(.7,.86,1.),.16,.18,2.5)
# All attachment origins lie on the table centre line, with the inner
# collet at z=0. The two lift slides are separate assemblies in the export.
layer("基座")
rod((0,0,-.42),1.36,.36,carbon,n=72)
rod((0,0,-.29),1.474,.187,ink,n=80)
rod((0,0,-.207),1.486,.026,steel,n=80)
rod((0,0,-.159),1.444,.076,tin,n=80)
rod((0,0,-.101),1.37,.09,seal,n=80)
rim((0,0,-.091),1.375,.013,ice)
rim((0,0,-.32),1.47,.009,brass)
rim((0,0,-.4),1.346,.031,steel)
rim((0,0,-.456),1.352,.012,amber)
for i,(a,x,y) in enumerate(steps(24)):
    r=(0,0,a)
    box((x*1.399,y*1.399,-.202),(.223,.329,.228),ink if i%3 else tin,r,.026)
    box((x*1.509,y*1.509,-.204),(.043,.252,.139),tin if i%3 else paint,r,.012)
    box((x*1.529,y*1.529,-.181),(.018,.184,.022),seal,r,.003)
    box((x*1.54,y*1.54,-.181),(.011,.083,.012),striplight if i%3 else amber,r,0)
    if i%3==0:
        box((x*1.443,y*1.443,-.091),(.094,.269,.024),brass,r,.004)
    for d in (-1,1):
        box((x*1.46-d*y*.093,y*1.46+d*x*.093,-.087),(.041,.017,.012),seal,r,0)

layer("分度盘")
rod((0,0,-.079),1.316,.097,lead,n=88)
rod((0,0,-.041),1.105,.043,ink,n=84)
rod((0,0,-.018),.785,.036,carbon,n=80)
for a,colour,h in ((1.281,brass,-.03),(1.146,seal,-.029),(1.117,glass,-.038),
                   (.994,tin,-.014),(.891,ice,-.025),(.712,tin,.0),(.55,seal,.0),(.402,glass,-.009)):
    rim((0,0,h),a,.013,colour)
for i,(a,x,y) in enumerate(steps(72)):
    r=(0,0,a)
    box((x*1.204,y*1.204,-.03),(.11 if i%3==0 else .053,.015,.009),silver if i%6 else ice,r,0)
    if i%3==0:
        box((x*.932,y*.932,-.015),(.205,.117,.023),ink,r,.005)
        box((x*.997,y*.997,.001),(.038,.088,.012),steel,r,0)
    if i%6==0:
        box((x*.73,y*.73,.009),(.25,.167,.044),tin,r,.006)
        box((x*.687,y*.687,.033),(.088,.128,.028),ink,r,.008)
        box((x*.706,y*.706,.051),(.018,.097,.01),glass,r,0)
for i,(a,x,y) in enumerate(steps(8)):
    for k in range(6):
        radius=.22+.032*k
        box((x*radius,y*radius,.001),(.014,.06,.007),tin,(0,0,a),0)
# Lateral travel belongs to the entire column. Vertical carriages
# travel on its two posts and each spindle telescopes in its own sleeve.
layer("横移轨道")
for d in (-1,1):
    box((d*2.098,.0,-.34),(1.78,.49,.285),ink,edge=.047)
    box((d*2.11,.0,-.19),(1.64,.36,.054),steel)
    box((d*2.12,.0,-.151),(1.55,.19,.049),seal)
    for l in (-1,1):
        rod((d*2.16,.21*l,-.116),.032,1.55,silver,X,n=12)
    for j in range(11):
        box((d*(1.932+j*.083),0,-.121),(.027,.146,.017),brass if j%4==0 else tin,edge=0)

for d,name in ((-1,"左立架"),(1,"右立架")):
    layer(name)
    xx=d*1.68
    box((xx,.0,-.091),(.36,.65,.291),carbon,edge=.04)
    box((xx,.0,.048),(.31,.52,.045),paint)
    box((xx,.242,.72),(.151,.131,1.55),ink,edge=.023)
    box((xx,.194,.742),(.078,.063,1.324),steel)
    for l in (-1,1):
        x=d*1.655
        y=l*.135
        rod((x,y,.764),.038,1.454,silver,n=16)
        for z in (.086,1.414):
            rod((x,y,z),.056,.113,brass,n=16)
            rod((x,y,z),.061,.046,seal,n=16)
    box((xx,.032,1.522),(.253,.512,.138),carbon,edge=.014)
    box((xx,.032,1.603),(.244,.46,.034),tin)
    box((xx,-.201,1.521),(.174,.044,.075),seal)
    box((xx,-.226,1.522),(.103,.008,.028),ice,edge=0)
    box((d*1.724,-.22,.782),(.038,.056,1.465),tin)
    box((d*1.724,-.252,.763),(.016,.01,1.316),glass,edge=0)
    for k in range(17):
        box((xx+d*.075,.201,.243+k*.065),(.022,.057,.018),steel,edge=0)

for d,name in ((-1,"左滑台"),(1,"右滑台")):
    layer(name)
    xx=d*1.674
    box((xx,0,0),(.342,.417,.271),lead,edge=.031)
    box((xx,-.025,.021),(.384,.359,.194),paint)
    box((xx,-.218,.024),(.304,.038,.152),ink,edge=.022)
    for i in range(6):
        box((xx-.093+.037*i,-.239,.024),(.018,.012,.097),steel if i<4 else amber,edge=0)
    box((xx,.209,0),(.34,.063,.193),seal)
    rod((d*1.463,0,0),.153,.213,ink,X,n=24)
    rim((d*1.433,0,0),.15,.008,brass,X)
    rod((d*1.344,0,0),.102,.12,lead,X,n=20)
    rim((d*1.318,0,0),.103,.007,ice,X)
    for k in (-1,1):
        box((d*1.349,.129*k,0),(.29,.047,.095),tin)
        box((d*1.217,.129*k,0),(.04,.043,.055),brass)
        box((d*1.189,.129*k,0),(.013,.025,.038),striplight,edge=.003)
    box((xx,0,.143),(.312,.301,.034),steel)
    box((xx,0,.169),(.245,.254,.041),ink)
    for k in (-1,1):
        box((xx+.081*k,0,.194),(.022,.156,.013),silver,edge=.002)

for d,name in ((-1,"左伸缩头"),(1,"右伸缩头")):
    layer(name)
    rod((d*1.332,0,0),.061,.280,silver,X,n=24)
    for k in range(6):
        rim((d*(1.24+.023*k),0,0),.061,.004,tin,X)
    rod((d*1.19,0,0),.074,.043,carbon,X,n=24)
    rod((d*1.16,0,0),.042,.028,amber,X,n=24)
    rim((d*1.152,0,0),.053,.005,ice,X)
    rod((d*1.145,0,0),.021,.009,striplight,X,n=16)
export(1,(0,-6,3),(0,-6,2.5),base=400)

