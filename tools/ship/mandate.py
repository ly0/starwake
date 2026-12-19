"""Six original high-slot optical transceivers. Render in the common hangar.

blender -b -t 4 -P tools/ship/mandate.py -- web/art/mill
"""
from pathlib import Path
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_cycles import (
    m, box, mat, rim, rod, steps, carbon, white, steel, silver,
    ice, orange, brass, amber, green, navy, violet, render, scene,
)

from bench_module import export, layer
from harbor_foundry import harbor_shadows

russet = mat("Iron oxide", (.32,.045,.018),.56,.25)
opal = mat("Phosphor", (.034,.85,.45),.23,.22,3)
lens = mat("Optical well",(.01,.06,.11),.4,.12)

def arc(r,z,w,height,angle,span,material):
    # Each tile follows the optical assembly, leaving service joints.
    count = max(4, int(span*10))
    for j in range(count):
        a = angle - span*.5 + (j+.5)*span/count
        box((r*m.cos(a),r*m.sin(a),z),
            (w,2*r*m.tan(.5*span/count)*1.015,height),
            material,(0,0,a),.014)

series = [
    (3,steel,ice,silver,1.00), (6,white,violet,brass,1.13),
    (5,carbon,amber,silver,.90), (4,green,ice,white,.85),
    (3,russet,opal,brass,.94), (4,navy,violet,orange,1.06)
]


def instrument(i):
    pairs, finish, element, trim, length = series[i]
    # A recessed aperture and concentric phased arrays on a cryogenic core.
    layer('低温谐振腔', (0,0,-.22))
    rod((0,0,-.16),.69,1.15*length,carbon,n=64)
    rod((0,0,-.7*length),.76,.19,steel,n=12)
    for j in range(4):
        z=-.74*length+j*.12
        rim((0,0,z),.743,.04,trim if j==1 else steel)
    layer('真空隔栅', (0,0,.13))
    rod((0,0,.27),.966,.26,finish,n=64)
    rod((0,0,.39),.887,.115,carbon,n=64)
    rod((0,0,.448),.525,.048,lens,n=60)
    for radius,z,thick,color in [
        (.937,.2,.038,trim),(.927,.367,.024,silver),(.863,.42,.027,element),
        (.552,.463,.065,trim),(.498,.478,.028,steel),(.417,.486,.016,element),
        (.287,.491,.031,silver),(.218,.511,.024,element)]:
        rim((0,0,z),radius,thick,color)
    layer('准直器', (0,0,1.39))
    rod((0,0,.49),.155,.05,lens,n=32)
    rod((0,0,.532),.083,.04,element,n=32)
    layer('陶瓷移相阵列', (0,0,.77), spin=.18)
    for a,c,s in steps(pairs, .18*i):
        arc(.732,.517,.209,.155,a,m.tau/pairs*.742,finish)
        arc(.763,.604,.052,.022,a,m.tau/pairs*.47,trim)
        b=a+m.pi/pairs
        rod((.735*m.cos(b),.735*m.sin(b),.486),.035,.03,carbon,n=8)
        box((.732*m.cos(b),.732*m.sin(b),.519),(.146,.067,.039),element,(0,0,b))
        box((.814*c,.814*s,-.044),(.26,.21,.57),trim,(0,0,a))
        box((.906*c,.906*s,-.055),(.105,.246,.434),finish,(0,0,a))
    layer('脉冲复用器', (.62,.21,.08))
    for j,(a,c,s) in enumerate(steps(18)):
        rod((.357*c,.357*s,.491),.018,.047,trim if j%3 else element,n=10)
        if j%3==0:
            # Connectors running from the backplane into the phase shifter.
            for k in (-.05,.05):
                rod((.727*c-k*s,.727*s+k*c,-.277),.032,.768,brass if i%2 else silver,n=12)
    layer('功率耦合座', (0,0,-.97))
    if i in (1,3,5):
        for z in (-.27,-.176):
            rim((0,0,z),.799,.028,element)
    # Tuned depth and count distinguish each family even without colour.
    for j in range(1+(i+1)%3):
        rod((0,0,-.83*length-.082*j),.63-j*.1,.085,trim if j%2 else carbon,n=16)
    return (3.1, -5.5, 4.92+i*.35), 2.79, (4.4, -5.4, 3.45)


def emit(index):
    eye, size, spread = instrument(index)
    export(8111+index, eye, spread, base=10000, occlusion=harbor_shadows())
    render(8111+index, eye, size)


if __name__ == '__main__':
    scene.cycles.samples = 19
    for i in range(len(series)):
        emit(i)
