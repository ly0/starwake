"""SP-01 归鸟 — short-range personal capsule with a six-leaf ceramic fairing.

Blender -b --factory-startup -P tools/ship/pioneer/capsule.py -- <output> <blend folder>
X points down the optical axis to the iris. The outer docking collar and
all nine thruster apertures are concentric with the central pressure vessel.
"""
from pathlib import Path
from math import cos, sin, pi, tau
import sys
import json

sys.path.insert(0, str(Path(__file__).resolve().parent))
from yard import Yard
from processional import prepare, thrust
from streamform import X, Y, Z, V, loft, halo, tube

plan = dict(code='SP-01', name='归鸟', line='SP', yard=4, length=4,
            massGroup='救生设备', family='太空舱', capital=0, grade='标准')
porcelain, pearl, glaze = 0xDCD9C9, 0xAFBFC4, 0xEBECE6
saffron, gold, brass = 0xED6E26, 0xD6A565, 0x865C38
iron, seam, dark = 0x425567, 0x202E3C, 0x0D1720
glass, polar, amber = 0x104358, 0x55E5FF, 0xFFAD4E


class Capsule(Yard):
    def __init__(self, far):
        super().__init__(200, far, plan)
        self.ion = polar
        self.badge = saffron
        self.scene.name = '星潮 SP-01 · 归鸟  /  个人太空舱'

    def build(self):
        prepare(self)
        low = self.far
        # Doubly curved seams follow the same pressure skin on both LODs.
        skin = loft([(x, 0, 0, r, r) for x, r in [
            (-3.72, 1.23), (-3.42, 1.69), (-2.77, 2.04), (-1.54, 2.39),
            (-0.4, 2.48), (0.88, 2.36), (2.27, 1.945), (3.26, 1.34),
            (3.76, 0.82), (3.92, 0.58)]], exponent=1)
        skin.body(self.body, seam, 15 if low else 44, 24 if low else 64)

        def rim(x, r, width, depth, color, begin=0, length=tau):
            part = self.glow if color in (polar, amber) else self.motor
            halo(part, color, (x, 0, 0), (Y, Z), r, (width, depth),
                 begin, length, max(4, round((24 if low else 64)*length/tau)), 5 if low else 8)

        # Central main engine and four pairs of attitude jets. The jets
        # attach to the same drive markers as the nozzle emission shader.
        thrust(self, -4.05, 0, 0, .7)
        for j in range(8):
            a = (j + .5) * tau / 8
            thrust(self, -3.86, 1.003*cos(a), 1.003*sin(a), .183)
        rim(-3.55, 1.316, .105, .17, gold)
        rim(-3.68, 1.263, .036, .034, polar)
        rim(-3.34, 1.695, .112, .145, iron)
        rim(-3.28, 1.773, .038, .035, brass)

        # The front sensor is a convex, deep-blue optical window. A ring
        # of individual amber status lamps surrounds the entrance pupil.
        nose = loft([(x, 0, 0, r, r) for x, r in [
            (3.748, .66), (3.918, .554), (4.035, .348), (4.075, .047)]], exponent=1)
        nose.body(self.bits, glass, 5 if low else 14, 24 if low else 48)
        rim(3.88, .602, .052, .09, gold)
        rim(3.92, .566, .017, .03, polar)
        rim(3.755, .795, .05, .049, iron)
        if not low:
            rim(4.019, .41, .016, .022, seam)
            rim(4.033, .339, .013, .008, polar)
            rim(3.82, .73, .021, .016, brass)
            for i in range(18):
                rim(3.797, .798, .011, .022, amber if i%3==0 else pearl, i*tau/18, .175)

        # Six sprung shields terminate just short of the black docking
        # belt. Their shoulders curl around the nose, exposing the gaskets.
        for i in range(6):
            a = i*tau/6
            w = .437
            top = porcelain if i%3 else pearl
            def plate(t0,t1,start,end,c,r=1.045,d=.985,n=12,m=6,**kw):
                part = self.glow if c in (polar, amber) else self.plate
                skin.patch(part,c,t0,t1,a+start,a+end,4 if low else n,3 if low else m,r,d,
                           .012 if low else .018,**kw)
            plate(.065,.294,-w,w,iron,1.045,arch=.018,skew=.047,curl=.034)
            plate(.078,.258,-w+.055,w-.045,top,1.077,1.038,skew=.046,curl=.027)
            plate(.353,.658,-w+.017,w,top,1.058,arch=.033,skew=.043,rise=.034,curl=.064)
            plate(.677,.971,-w+.076,w+.053,glaze if i%3 else porcelain,1.066,
                  n=19,m=9,arch=.035,skew=.039,rise=.039,taper=.28,curl=-.06)
            plate(.398,.438,-.4,.391,saffron,1.096,1.049,5,7,skew=.043,arch=.03)
            plate(.441,.449,-.38,.386,gold,1.10,1.049,2,7,skew=.043,arch=.03)
            plate(.356,.654,-.49,-.47,polar,1.036,.99,n=14,m=1,curl=.064)
            if low:
                continue
            plate(.856,.944,-.21,.27,pearl,1.108,1.042,n=8,m=6,taper=.67,arch=.035)
            plate(.549,.653,-.266,.367,iron,1.105,1.04,7,7,arch=.032,skew=.048)
            plate(.56,.644,-.224,.326,glass,1.115,1.09,7,8,arch=.032,skew=.046)
            plate(.569,.576,-.19,.256,polar,1.121,1.103,2,9,arch=.031,skew=.046)
            for j in range(5):
                p=.588+j*.0112
                plate(p,p+.004,-.192,.312,iron,1.127,1.108,2,8,arch=.03,skew=.047)
            for j in range(7):
                p=.121+j*.016
                plate(p,p+.009,-.305,.29,seam,1.093,1.063,2,8,skew=.042)
            plate(.343,.363,-.32,.22,brass,1.082,.982,4,8,skew=.02)
            plate(.489,.527,-.283,-.115,saffron,1.096,1.04,3,3,skew=.01)
            plate(.498,.517,-.256,-.14,dark,1.107,1.041,3,3,skew=.01)
            for side in (-1,1):
                edge=side*.465
                tube(self.ribs,gold,lambda t:skin.point(.094+t*.201,a+edge+.026*t,1.022),.026,15,6,X)
                tube(self.ribs,brass,lambda t:skin.point(.696+t*.249,a+side*(.434-.117*t)+.073-.075*t,1.05),.018,16,6,X)
            for j in range(3):
                plate(.725+j*.019,.733+j*.019,-.26,-.085,amber if j==0 else brass,1.109,1.052,3,4,skew=.013)

        # Docking bearing with exposed quarter-turn locks and coolant lines.
        rim(-1.263,2.42,.115,.092,dark)
        rim(-1.305,2.514,.043,.025,brass)
        rim(-1.236,2.53,.036,.042,gold)
        rim(-1.17,2.472,.016,.022,polar)
        if not low:
            for i in range(24):
                a=i*tau/24
                rim(-1.242,2.554,.033,.091,iron if i%3 else gold,a,.113)
                rim(-1.219,2.586,.016,.026,polar if i%3 else amber,a+.035,.048)
            for i in range(6):
                a=i*tau/6
                tube(self.ribs,brass,lambda t:skin.point(.387+t*.224,a+.508+.055*t,1.013),.025,16,6,X)


if __name__=='__main__':
    folder, scenes = [Path(x).resolve() for x in sys.argv[sys.argv.index('--')+1:]]
    for directory in (folder, scenes):
        directory.mkdir(parents=True,exist_ok=True)
    far=Capsule(True).bake(folder)
    near=Capsule(False).bake(folder,scenes)
    near.update(proxy=far['triangles'],proxyRadius=far['radius'],hull=214)
    (folder/'214.json').write_text(json.dumps(near,sort_keys=True))
    print('Capsule', near)

