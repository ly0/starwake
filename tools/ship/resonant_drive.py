"""Original low-bay gyro cartridges, their machined sections and bearings.
blender -b -t 4 -P tools/ship/resonant_drive.py -- web/art/mill
"""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_cycles import (bpy, m, parts, scene, render, mat, rod, steps,
                          white, amber, navy, brass, steel, ice, silver, carbon)
from bench_module import layer, export, orb, lead, night
from harbor_foundry import harbor_shadows
from wakecoil import track, copper, verdant, brine
from mathutils import Matrix

oxide = mat('Fired red enamel', (.41, .065, .025), .47, .31)
sage = mat('Petrol shell', (.026, .237, .199), .53, .27)
shell = mat('Vitreous cream', (.87, .746, .55), .28, .19)
lake = mat('Liquid lead', (.024, .074, .12), .71, .17)
mercury = mat('Cold pulse', (.32, .67, .91), .26, .22, 3.3)
sun = mat('Amber dial', (.99, .55, .14), .3, .24, 2.5)
quartz = mat('Violet line', (.33, .29, .9), .3, .22, 3.0)


def turned(profile, color, cuts=72, segments=None, start=0., sweep=m.tau,
           twist=0., flutes=0, depth=0., taper=0.):
    """Turn a closed radius/height section, or wind it across part of a barrel."""
    whole = sweep == m.tau
    n = segments or max(6, round(cuts*sweep/m.tau))
    verts, faces = [], []
    w = len(profile)
    for i in range(n+(0 if whole else 1)):
        t = i/n
        for r, z in profile:
            a = start+sweep*t+z*twist
            d = r - depth*(.5+.5*m.cos(flutes*a))**4 - taper*(2*t-1)**6
            verts.append((d*m.cos(a), d*m.sin(a), z))
    for i in range(n):
        k = (i+1) % (n if whole else n+1)
        for j in range(w):
            q = (j+1)%w
            faces.append((i*w+j, k*w+j, k*w+q, i*w+q))
    if not whole:
        faces += [tuple(range(w)), tuple(n*w+j for j in reversed(range(w)))]
    mesh = bpy.data.meshes.new('Turned sleeve')
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(color)
    mesh.update()
    o = bpy.data.objects.new('Instrument', mesh)
    bpy.context.collection.objects.link(o)
    for face in mesh.polygons[:n*w]:
        face.use_smooth = True
    parts.append(o)


def band(r, z, length, thickness, material, **opts):
    a, b = z-length/2, z+length/2
    d = min(thickness/3, length/3, .014)
    turned([(r-thickness,a),(r-d,a),(r,a+d),(r,b-d),(r-d,b),(r-thickness,b)],material,**opts)


def cartridge(k):
    # A wide reaction wheel, helical cages, paired rotors and two long
    # pendulum assemblies each have a different longitudinal section.
    radius = (.69, .59, .501, .52, .69, .64, .41, .46)[k]
    h = (.42, .59, .495, .624, .214, .44, .69, .57)[k]
    skin = (navy, oxide, sage, steel, brine, white, shell, white)[k]
    rim = (steel, white, brass, copper, silver, navy, brass, lake)[k]
    beam = (ice, sun, verdant, amber, quartz, mercury, sun, ice)[k]
    n = (7, 4, 3, 6, 9, 3, 2, 4)[k]
    top = h+.21
    layer('低槽电源座', (0,0,-.7))
    rod((0,0,-h-.182), radius*.63, .192, carbon, n=18)
    band(radius*.55,-h-.283,.081,.071,brass)
    band(radius*.48,-h-.186,.15,.046,steel)
    for i, (_, c, s) in enumerate(steps(12)):
        rod((radius*.42*c,radius*.42*s,-h-.281),.029,.122,brass if i%3 else silver,n=8)
    turned([(.16,-h-.157),(radius-.1,-h-.153),(radius+.06,-h-.069),
            (radius+.062,-h-.042),(radius+.04,-h-.028),(.16,-h-.031)],lead,96)
    band(radius+.058,-h-.054,.03,.028,beam)
    layer('磁悬轴承', (0,0,-.32))
    rod((0,0,0),.164,2*h+.08,brass,n=32)
    for sign in [-1,1]:
        z=sign*(h-.035)
        rod((0,0,z), radius*.864,.089,carbon,n=24)
        for t,paint in ((.019,rim),(-.019,silver)):
            band(radius+.018,z+t,.025,.11,paint)
        for a,_,_ in steps(n+4):
            band(radius+.039,z,.076,.022,skin,start=a,sweep=m.pi/(n+4))
    layer('相位补偿转子', (.04,-.24,.18),spin=.29)
    for i in range(2 if k in (2,5,7) else 1):
        j = .46 if k in (2,5,7) else 1.
        z = h*(2*i-1)*(.49 if j<1 else 0)
        d = h*j
        turned([(.145,z-d*.97),(radius*.59,z-d*.8),(radius*.7,z-d*.28),
                (radius*.7,z+d*.28),(radius*.59,z+d*.8),(.15,z+d*.96)],lake)
        for row in range(-4,5):
            band(radius*(.718-.002*row**2),z+d*row*.144,d*.102,.08,
                 beam if row in (0,3,-3) else copper,cuts=52)
    layer('校准导轨', (-.49,.13,.08),spin=-.096)
    for i,(a,c,s) in enumerate(steps(n,.203)):
        span = m.tau/n*(.31,.7,.215,.39,.46,.72,.36,.36)[k]
        twist=(0.,.755,-.53,1.24,.235,-1.31,.13,.66)[k]
        r = radius+.074
        if k in (2,6,7):
            # Cryogenic reservoirs with their jackets, caps and ferules.
            # Both collars clamp to the primary bearing. Clear the rotor.
            extension={2: .149, 6: .13, 7: .102}[k]
            rad={2:.215,6:.169,7:.132}[k]
            x,y=c*(r+extension),s*(r+extension)
            body = white if k==2 else shell if k==6 else lake
            orb((x,y,0),(rad,rad,h*1.16),body,4)
            for sign in (-1,1):
                rod((x,y,sign*.695*h),rad*.845,.074,rim,n=20)
                rod((x,y,sign*.51*h),rad*.94,.03,beam,n=20)
                rod((x,y,sign*.96*h),rad*.68,.11,silver,n=20)
                rod((x,y,sign*1.068*h),rad*.53,.041,brass,n=20)
            if k!=7:
                rod((x,y,0),rad+.004,.139,sage if k==2 else copper,n=32)
                rod((x,y,0),rad+.014,.035,beam,n=24)
        turn=dict(start=a-span/2,sweep=span,twist=twist,segments=max(9,round(100/n)))
        profile = [(r-.147,-h),(r-.024,-h+.009),(r,-h*.93),
                   (r+.052,-.48*h),(r+.055,.21*h),(r+.014,.87*h),
                   (r-.034,h),(r-.127,h)]
        turned(profile,skin,**turn)
        band(r+.061,-h*.12,h*.168,.023,rim,**turn)
        band(r+.071,-h*.12,h*.05,.016,beam,**turn)
        for sh in (-1,1):
            band(r+.038,h*sh*.62,.029,.037,steel if k<6 else brass,**turn)
    layer('外差稳向环', (.39,.39,.27))
    if k==2:
        for shift in (-.27,.27):
            # Short emerald rotors in the open spans between three tanks.
            band(.584,shift,.143,.208,sage)
            band(.607,shift,.041,.049,brass)
            band(.617,shift,.017,.033,verdant)
            for angle,_,_ in steps(3,.203):
                band(.873,shift,.041,.373,copper,start=angle-.25,sweep=.5)
        track(.518,.518,.065,.021,verdant)
    elif k==4:
        # Wide, thin ceramic carrier with a recessed violet rim.
        for z in (-.111,.111):
            band(.913,z,.134,.254,brine,cuts=135,flutes=9,depth=.135)
            band(.937,z,.055,.163,silver,cuts=135,flutes=9,depth=.139)
        band(.895,0,.051,.14,beam)
        for angle,_,_ in steps(3,-.5):
            turned([(.535,.12),(.78,.103),(.987,.123),
                    (.95,.184),(.86,.237),(.622,.247)],steel,start=angle,sweep=1.32,taper=.115)
            band(.726,.244,.028,.119,quartz,start=angle+.11,sweep=1.1,taper=.018)
    elif k==6:
        # A pair of pale axial hoops protecting the long bronze rotor.
        for i in range(2):
            a=.203+i*m.pi
            track(.64,.93,.052,.032,brass,tilt=m.pi/2,az=a+.65,
                  start=-1.34,span=2.68)
            track(.639,.934,.017,.04,sun,tilt=m.pi/2,az=a+.65,
                  start=-1.22,span=2.44)
        for z in (-.451,.451):
            band(.688,z,.033,.152,brass)
            band(.679,z,.026,.114,silver)
    elif k==7:
        # Overlapping blue-vitreous stator shells, open along the axis.
        for a,_,_ in steps(2,.438):
            for shift in (-.265,.265):
                band(.742,shift,.173,.245,white,start=a,sweep=2.42,taper=.115,twist=-.848)
                band(.756,shift+.047,.028,.19,brass,start=a,sweep=2.42,taper=.115,twist=-.848)
        for i in range(2):
            track(.819,.975,.041,.036,lake,tilt=1.405,az=i*m.pi/2-.145)
            track(.858,1.016,.014,.026,ice,tilt=1.405,az=i*m.pi/2-.145)
    elif k in (1,3):
        for i in range(2 if k!=3 else 1):
            az=(.2 if i==0 else m.pi/2+.2)
            for r, w, q in ((.185,.033,rim),(.233,.011,beam)):
                track(radius+r,radius+r,w,.043,q,tilt=(.645 if i else -.54),az=az)
    else:
        for j in (-1,1):
            z=(.12,.09,.16,.18,.153,.127,.08,.145)[k]*j
            band(radius+.203,z,.083,.1,rim,flutes=n,depth=.028,cuts=144)
            band(radius+.198,z+.038*j,.022,.047,beam)
            for a,_,_ in steps(n):
                band(radius+.178,z,.065,.138,steel,start=a+.089,sweep=.204,segments=6)
    layer('锁相计量盘', (0,0,.69))
    turned([(.102,h-.035),(radius+.01,h-.046),(radius+.051,h+.012),
            (radius-.034,h+.076),(radius*.68,h+.159),(.12,h+.14)],skin,144,flutes=n*2,depth=.008)
    band(radius+.029,h+.042,.043,.055,silver)
    band(radius*.744,h+.144,.072,.069,rim)
    band(radius*.678,h+.153,.027,.042,beam)
    rod((0,0,h+.158),radius*.628,.067,night,n=48)
    band(radius*.612,h+.193,.039,.042,brass)
    for i,(a,_,_) in enumerate(steps(20)):
        band(radius*.554,h+.201,.016,.07,beam if i%4==0 else silver,start=a,sweep=.11,segments=3)
    band(radius*.4,top-.002,.075,.082,steel)
    orb((0,0,top-.028),(radius*.335,radius*.335,.13),brine,4)
    band(radius*.278,top+.048,.029,.021,beam)
    band(radius*.159,top+.087,.032,.017,copper)
    orb((0,0,top+.104),(.039,.039,.021),beam,2)
    if k in (6,7):
        band(.196,h+.208,.164,.062,rim)
        band(.168,h+.291,.067,.041,beam)
        rod((0,0,h+.342),.151,.049,skin)
        orb((0,0,h+.373),(.097,.097,.037),brine,3)
    return [(3,-5,3.94),(4,-6,2.91),(1,-6,2.4),(4,-6,1.9),
            (3,-6,3.8),(4,-6,3.41),(1,-6,1.81),(3,-7,2.44)][k]


def emit(k):
    eye = cartridge(k)
    # Keep the reader's explosion axes in local space.
    squeeze = Matrix.Diagonal((1.,1.,.722 if k==4 else 1.,1.))
    for part in parts:
        part.data.transform(squeeze @ part.matrix_basis)
        part.matrix_basis = Matrix.Identity(4)
    export(8121+k, eye, (5.4,-6.7,3.89), base=10000, occlusion=harbor_shadows())
    render(8121+k,eye,(2.25,2.275,2.29,2.285,2.31,2.18,2.58,2.49)[k])


if __name__=='__main__':
    scene.cycles.samples = 28
    subset = sys.argv[sys.argv.index('--')+2:]
    for i in map(int,subset or range(8)):
        emit(i)
