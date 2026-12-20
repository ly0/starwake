"""Original indexed workshop castings for Starwake refraction media."""
from pathlib import Path
import sys

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from ring_projector import (PRODUCTS, Matrix, bpy, parts, mat, scene, layer, band, turned, rod, orb,
                            steps, m, export, render, harbor_shadows, aperture, cobalt, ruby,
                            mercury, brass, navy, silver, porcelain, carbon, gilt, steel, verdant,
                            bronze, copper, sun, indigo, sage)

blue=mat('Ion core',(.064,.32,.99),.24,.16,2.9)
pink=mat('Thermal fluid',(.94,.115,.064),.2,.16,2.6)
jade=mat('Ice vapour',(.057,.83,.45),.19,.16,2.4)
amber=mat('Plasma syrup',(.99,.47,.035),.26,.15,2.84)


def emit(key):
    info=PRODUCTS[key-5000]
    assert info['role']=='prismDose'
    a=info['stats']
    level=a['phaseRank']
    mode=a['waveType']
    size=a['pulseSize']-2
    h=[.382,.471,.578][size]
    dye,metal,strip=[(blue,cobalt,mercury),(pink,copper,ruby),(jade,sage,verdant),(amber,bronze,sun)][mode]
    bone,trim=[(steel,silver),(porcelain,brass),(indigo,gilt)][level]
    fins=4+size
    # The iris and the retaining ferrule seat together when the tool is closed.
    for sign,section in ((-1,'承压座'),(1,'输注阀')):
        layer(section,(0,0,sign*.41))
        turned([(.161,h*sign),(.275,(h-.113)*sign),(.349,(h-.062)*sign),(.371,h*sign),
                (.315,(h+.066)*sign),(.218,(h+.088)*sign),(.154,(h+.069)*sign)][::sign],carbon)
        band(.345,sign*(h+.058),.132,.116,metal)
        band(.379,sign*(h+.071),.109,.051,trim,flutes=32,depth=.012)
        band(.367,sign*(h+.115),.027,.047,brass)
        band(.354,sign*(h+.16),.07,.136,navy)
        band(.348,sign*(h+.168),.022,.025,dye)
        rod((0,0,sign*(h+.226)),.313,.101,bone,n=12)
        rod((0,0,sign*(h+.283)),.221,.068,steel)
        band(.241,sign*(h+.303),.029,.028,trim)
        rod((0,0,sign*(h+.321)),.159,.047,carbon)
        band(.144,sign*(h+.344),.012,.027,dye)
        for _,c,s in steps(3+mode):
            rod((.077*c,.077*s,sign*(h+.341)),.026,.031,silver,n=12)
        orb((0,0,sign*(h+.35)),(.044,.044,.017),dye,2)
    layer('重构介质',(0.,0.,0.),spin=.22)
    rod((0,0,0),.155,2*h+.135,carbon)
    for i in range(1+level):
        d=(i-level*.5)*.153
        orb((0,0,d),(.179,.179,.19),dye,3)
        band(.188,d,.04,.022,trim)
    # Short lofts follow the helix. A single tall prism with twisted
    # endpoints would slice straight through the centre of the vial.
    count=3+level
    height=.87*h
    for a,_,_ in steps(count):
        for j in range(24):
            bottom=(2*j/24-1)*height
            top=bottom+height/12+.0004
            width=.179+.078*m.sin(m.pi*j/24)
            turned([(.185,bottom),(.243,bottom),(.243,top),(.185,top)],dye if j%6 else strip,
                   start=a,sweep=width,twist=3.27+level*.68,segments=6)
    for sign in (-1,1):
        band(.26,sign*h*.83,.105,.109,metal)
        band(.257,sign*h*.748,.033,.053,strip)
    for i,(a,c,s) in enumerate(steps(fins,.42)):
        layer('外侧护肋 '+str(i+1),(.18*c,.18*s,0))
        width=(.308,.433,.511)[size]
        turned([(.309,-h-.015),(.387,-h-.004),(.41,-h+.068),(.369,-h+.19),
                (.359,h-.18),(.415,h-.06),(.4,h+.002),(.299,h+.006)],
                bone,segments=10,start=a-width/2,sweep=width)
        for sign in (-1,1):
            band(.413,sign*(h-.053),.062,.043,trim,segments=9,start=a-width*.55,sweep=width*1.1)
        rod((.346*c,.346*s,0),.033,2*h-.24,metal,n=12)
        rod((.376*c,.376*s,0),.012,h*1.23,strip,n=10)
        for j in range(level+1):
            band(.386,(j-level*.5)*.077,.035,.034,trim,segments=7,start=a-.14,sweep=.28)
    rot=Matrix.Rotation(-.45,4,'Y')@Matrix.Rotation(.14,4,'X')
    for o in parts:
        o.data.transform(rot@o.matrix_basis)
        o.matrix_basis=Matrix.Identity(4)
    eye=(3.2,-6.,3.67)
    span=aperture(eye)
    export(key,eye,(5.3,-6.5,4.8),base=10000,occlusion=harbor_shadows())
    render(key,eye,span)


if __name__=='__main__':
    for color in bpy.data.materials:
        color.use_fake_user=True
    scene.cycles.samples=28
    subset=sys.argv[sys.argv.index('--')+2:]
    for code in map(int,subset or range(8258,8294)):
        emit(code)
        bpy.data.orphans_purge(do_local_ids=True,do_linked_ids=False,do_recursive=True)
