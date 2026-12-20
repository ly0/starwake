"""Workshop castings for the four families of radial generators.
Blender background job. Pass the destination after --, then optional product IDs.
"""
import sys
import json
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from mathutils import Matrix
from bench_cycles import (bpy, cam, m, scene, mat, parts, render, face, steps,
                          white, navy, carbon, silver, brass, steel, rod)
from bench_module import layer, export, orb, lead, night
from harbor_foundry import harbor_shadows
from wakecoil import track, copper, verdant, brine
from resonant_drive import turned, band, lake, shell, quartz, mercury, sun, sage, oxide
from sphere_carousel import port, pewter, gilt, orange

ruby=mat('Red pulse',(.94,.065,.012),.16,.28,3.4)
cobalt=mat('Induction blue',(.022,.111,.34),.4,.23)
lilac=mat('Manganese',(.196,.086,.237),.6,.236)
porcelain=mat('Pearlescent shield',(.804,.85,.814),.39,.194)
indigo=mat('Indigo',(.042,.055,.129),.527,.225)
bronze=mat('Cast bronze',(.478,.181,.068),.73,.259)
PRODUCTS=json.loads((Path(__file__).resolve().parents[2]/'internal/sim/territory.json').read_bytes())['articles']

def aperture(eye):
    cam.location=eye
    face(cam)
    bpy.context.view_layer.update()
    inv=cam.matrix_world.inverted()
    ext=.1
    for o in parts:
        basis=inv@o.matrix_world
        for v in o.data.vertices:
            pos=basis@v.co
            ext=max(ext,abs(pos.x),abs(pos.y))
    return ext*2.15


def faceplate(r,z,n,rim,beam,gap=.033):
    band(r,z,.031,.056,lead)
    for i,(a,_,_) in enumerate(steps(n)):
        band(r+.016,z+.011,.041,.041,rim if i%4 else beam,segments=4,start=a,sweep=m.tau/n-gap)


class Projector:
    def __init__(self,key):
        self.key=key
        a=PRODUCTS[key-5000]
        self.sz=a['stats']['pulseSize']-1
        self.grade=a['stats']['pulseClass']-1
        self.mark=a['stats']['pulseGrade']
        self.model=sum((i+2)*ord(c) for i,c in enumerate(a['maker']))
        flags=a['flight']['flags']
        self.mode=4 if all(flags[t+'Damage']>0 for t in ['em','thermal','kinetic','explosive']) else next(
            i for i,k in enumerate(['em','thermal','kinetic','explosive']) if flags[k+'Damage']>0)
        self.beam=[mercury,ruby,verdant,sun,quartz][self.mode]
        family=[(navy,silver),(sage,white),(brine,gilt),(oxide,shell),(porcelain,bronze),
                (lilac,gilt),(cobalt,porcelain),(orange,navy),(pewter,copper),(lake,white),(indigo,brass)]
        shade=self.model%len(family) if self.grade>3 else (self.grade*3+self.mode)%len(family)
        self.skin,self.trim=family[shade]
        self.blades=(4,6,3,5,8)[self.mode]
        self.depth=(.22,.32,.47,.621)[self.sz]
        self.slope=((self.model%7)-3)*.118
        self.keyway=3+((self.model+self.mark)%5)

    def mount(self):
        h=self.depth
        layer('馈线与承力底座',(0,0,-.614))
        rod((0,0,-h-.18),.381,.161,steel,n=self.keyway*2)
        band(.365,-h-.244,.083,.081,brass)
        band(.358,-h-.276,.03,.056,self.beam)
        turned([(.097,-h-.161),(.371,-h-.173),(.514,-h-.053),(.462,-h+.043),(.129,-h+.022)],
               self.skin,108,flutes=self.keyway,depth=.029)
        for a,_,_ in steps(self.keyway):
            band(.553,-h-.039,.097,.12,self.trim,start=a,sweep=m.pi/self.keyway)
        layer('绝缘磁屏',(0,0,-.34))
        rod((0,0,-h*.122),.401,1.65*h,carbon,n=36)
        for i in range(3+self.sz):
            z=-h+.114+i*.102
            band(.477,z,.078,.097,pewter)
            band(.461,z+.035,.036,.064,copper)
            if i%2==0:
                band(.483,z-.019,.024,.02,self.beam)
        # The external calipers change section as the class grows.
        layer('散热滑套',(.49,0,-.122))
        for i,(a,_,_) in enumerate(steps(self.keyway)):
            sweep=m.tau*.528/self.keyway
            turned([(.378,-h),(.514,-h-.071),(.577,-h+.033),(.553,h*.311),(.431,h*.512)],
                   self.skin if i%2 else self.trim,110,start=a,sweep=sweep,twist=self.slope,taper=.033)
            band(.563,-h*.272,.552*h,.05,lead,start=a+.036,sweep=sweep*.711,twist=self.slope)
            band(.568,-h*.225,.381*h,.049,self.beam,start=a+.103,sweep=sweep*.161,twist=self.slope)
        if self.sz>=2:
            track(.56,.56,.025,.036,copper,z=-h*.74)
            track(.53,.53,.038,.027,steel,z=-h*.62)
        band(.562,h*.236,.047,.17,lead)

    def coil(self):
        h=self.depth
        a,b=(.79,.75) if self.mode==0 else (.692,.617)
        # Suspended ellipse with discontinuous stator cheeks.
        for i in range(3+self.sz):
            track(a,b,.053,.028,copper if i%2 else brass,z=.084+(i-1)*.063)
        for i in range(2):
            track(a+.079,b+.079,.021,.014,self.beam,z=.106+i*.097,sway=.025)
        for phi,_,_ in steps(self.blades):
            band(a+.102,.144,.311,.153,self.skin,segments=14,start=phi,sweep=.69,twist=self.slope,taper=.038)
            band(a+.11,.148,.142,.071,self.trim,segments=10,start=phi+.143,sweep=.306,taper=.028)
        band(.584,h*.55,.095,.131,lead,flutes=12,depth=.016,cuts=120)

    def shell(self):
        h=self.depth
        # Annular combustion skirt with visible copper lamination.
        for i in range(3+self.sz):
            band(.698-i*.021,h*.077+i*.054,.031,.204,copper if i%2 else steel)
        for j,(a,_,_) in enumerate(steps(self.blades)):
            turned([(.421,-.023),(.631,-.053),(.834,-.016),(.719,h*.88),(.538,h+.088),(.413,h+.013)],
                self.skin if j%2==0 else self.trim,start=a,sweep=.827,segments=21,twist=.622+self.slope,taper=.063)
            turned([(.566,.027),(.877,.025),(.855,.077),(.585,h+.049),(.481,h+.038)],lead,
                start=a+.119,sweep=.309,segments=9,twist=.642+self.slope,taper=.032)
        track(.728,.728,.019,.036,self.beam,z=-.045)

    def cage(self):
        h=self.depth
        # Three oblique resonators seat into a triangular foundation.
        for i,(a,_,_) in enumerate(steps(3)):
            track(.818,.56,.061,.081,self.trim,z=.16,az=a,tilt=.28+.071*self.sz)
            track(.876,.592,.019,.027,self.beam,z=.151,az=a,tilt=.28+.071*self.sz)
            band(.862,.201,.281,.246,self.skin,start=a-.271,sweep=.542,segments=14,taper=.056)
            band(.817,.272,.107,.284,steel,start=a-.381,sweep=.762,segments=12,taper=.056)
        band(.546,h*.58,.132,.156,brass,flutes=6,cuts=96,depth=.064)

    def chambers(self):
        h=self.depth
        # Individual shock cells, recessed protective caps and raceway.
        for a,x,y in steps(self.blades):
            cx,cy=.589*x,.589*y
            rod((cx,cy,.066),.214,.333,self.skin,n=22)
            rod((cx,cy,.067),.219,.166,brass,n=18)
            rod((cx,cy,.111),.226,.041,self.beam,n=16)
            orb((cx,cy,.211),(.206,.206,.207+h*.217),self.trim,2)
            rod((cx,cy,.33),.19,.114,pewter,n=22)
            rod((cx,cy,.392),.143,.04,lead,n=16)
            rod((cx,cy,.411),.069,.03,self.beam,n=14)
        track(.782,.782,.033,.05,lead,z=.073)
        band(.781,-.056,.066,.057,self.trim)

    def focus(self):
        h=self.depth
        layer('储能环列',(-.49,0,0),spin=.117)
        [self.coil,self.shell,self.cage,self.chambers,self.coil][self.mode]()
        layer('相位配平器',(0,0,.335),spin=-.22)
        height=h+.153
        count=3+(self.model+self.grade+self.mode)%6
        radius=[.301,.38,.336,.32,.417][self.mode]
        turned([(.114,.068),(.483,.066),(.512,.203),(.401,height-.077),(.347,height+.061),(.13,height)],
               brine,96,flutes=count,depth=.019)
        for i in range(2+self.sz):
            band(.503-i*.021,.171+i*.084,.058,.082,pewter)
        band(.429,height-.121,.082,.15,self.trim)
        faceplate(.426,height-.065,4*count,brass,self.beam)
        for i,(a,_,_) in enumerate(steps(count)):
            r=.594+(.047 if self.grade>2 else 0)
            turned([(.322,.134),(r,.158),(r-.069,height-.065),(.441,height+.079),(.363,height+.068)],
                   self.skin if i%2 else self.trim,segments=13,start=a,sweep=m.tau*.581/count,
                   taper=.018,twist=-self.slope)
            if self.grade>=2:
                band(.471,height+.014,.056,.101,silver,start=a+.033,sweep=m.pi*.857/count,twist=-self.slope)
        layer('脉冲口径盘',(0,0,.663))
        band(.38,height+.039,.121,.177,steel)
        port(radius,height+.082,self.trim,self.beam)
        if self.grade>=3:
            track(.364,.364,.011,.016,brass,z=height+.126)
            for a,_,_ in steps(self.keyway):
                band(.384,height+.127,.069,.072,self.skin,segments=7,start=a,sweep=.241)
        if self.mode==4:
            for i,(a,_,_) in enumerate(steps(4)):
                band(.442,height+.064,.088,.075,[mercury,ruby,verdant,sun][i],
                     start=a,sweep=1.019,segments=22,taper=.014)

    def build(self):
        self.mount()
        self.focus()
        # Each production line has its own die. Transform once before
        # visibility baking so the inspection model and shop plate agree.
        squeeze=Matrix.Diagonal((.865+.0165*(self.model%10),1.,(.71,.881,1.011,1.143)[self.sz],1.))
        for p in parts:
            p.data.transform(squeeze@p.matrix_basis)
            p.matrix_basis=Matrix.Identity(4)
        eye=(3.2,-6.,[5.62,4.39,3.655,3.244][self.sz])
        span=aperture(eye)
        export(self.key, eye,(5.3,-6.5,4.8),base=10000,occlusion=harbor_shadows())
        render(self.key,eye,span)


def emit(key):
    Projector(key).build()


if __name__=='__main__':
    # Persistent paint library shared by every casting.
    for paint in bpy.data.materials:
        paint.use_fake_user=True
    scene.cycles.samples=26
    subset=sys.argv[sys.argv.index('--')+2:]
    for code in map(int,subset or range(8133,8258)):
        emit(code)
        bpy.data.orphans_purge(do_local_ids=True,do_linked_ids=False,do_recursive=True)
