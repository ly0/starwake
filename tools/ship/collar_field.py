"""Starwake field control gear. Build with Blender, output path after --."""
import sys
from pathlib import Path

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from ring_projector import (PRODUCTS, Matrix, bpy, parts, scene, layer, band, turned, rod,
                            orb, steps, m, export, render, harbor_shadows, aperture,
                            cobalt, ruby, mercury, brass, navy, silver, porcelain, carbon,
                            gilt, steel, verdant, bronze, copper, sun, indigo, sage, lilac,
                            orange, lake, faceplate)
from bench_cycles import box, ice, violet


def resonator(variant):
    outer,links,pilot,num,r=[(steel,silver,ice,4,.7),(indigo,orange,sun,6,.63),
                            (sage,brass,verdant,3,.72),(porcelain,cobalt,ice,5,.68),
                            (cobalt,gilt,mercury,6,.735),(porcelain,bronze,sun,4,.78),
                            (navy,porcelain,ruby,8,.795),(lilac,gilt,violet,5,.842)][variant]
    # A concave, suspended transmission surface. The rim wraps back into the
    # perimeter heat exchangers. Nothing extends beyond the circular fairing.
    layer('整流底座',(0,0,-.34))
    turned([(.128,-.386),(.342,-.386),(.36,-.362),(.361,-.292),(.498,-.222),
            (.523,-.207),(.501,-.16),(.124,-.153)],carbon,flutes=24,depth=.016,cuts=96)
    band(.355,-.319,.071,.081,links)
    band(.392,-.265,.033,.045,pilot)
    for a,_,_ in steps(num):
        band(.426,-.246,.072,.062,outer,start=a,sweep=m.tau/num-.124)
    layer('定子 · 回流槽',(0,0,-.16))
    turned([(.206,-.219),(r-.1,-.22),(r-.024,-.156),(r-.024,-.112),
            (r-.096,-.087),(.206,-.112)],steel)
    for j in range(3):
        band(r-.041+j*.008,-.168+.039*j,.026,.048,links if j!=1 else carbon)
    layer('谐振反射面',(0,0,.075),spin=.14)
    # Extend outside the shielded centre, exposing the illuminated resonant arcs.
    for j in range(5):
        u=.219+(r-.366)*j/5
        v=.219+(r-.366)*(j+1)/5-.007
        z=-.068+.122*(j/5)**2
        top=-.068+.122*((j+1)/5)**2
        turned([(u,-.127),(v,-.127),(v,top),(u,z)],silver if j in (1,4) else outer)
        band(v+.008,top-.011,.023,.008,pilot)
    for i,(a,c,s) in enumerate(steps(num,.081)):
        w=m.tau/num
        layer('束流罩 '+str(i+1),(.24*c,.24*s,0))
        turned([(r-.144,-.135),(r-.029,-.153),(r+.031,-.072),
                (r+.027,.054),(r-.016,.14),(r-.062,.184),(r-.118,.161),
                (r-.15,.126),(r-.15,.017)],outer,segments=19,
               start=a-w*.452,sweep=w*.904,taper=.026)
        for offset in (-.095,-.041):
            band(r+.038,offset+.063,.029,.038,links,segments=12,start=a-w*.337,sweep=w*.674)
        band(r-.055,.178,.017,.032,links,segments=12,start=a-w*.361,sweep=w*.722)
        band(r-.151,.084,.056,.013,pilot,segments=14,start=a-w*.427,sweep=w*.854)
        for delta in (.34,-.34):
            p=a+w*delta
            rod(((r-.097)*m.cos(p),(r-.097)*m.sin(p),.168),.019,.019,silver,n=12)
        if variant>=4:
            for j in range(3):
                d=a+.055*(j-1)
                box(((r+.023)*m.cos(d),(r+.023)*m.sin(d),.071),
                    (.017,.024,.046),pilot,(0,0,d),.003)
    layer('相干透镜',(0,0,.265))
    rod((0,0,.022),.224,.266,carbon,n=16)
    faceplate(.224,.079,12,links,pilot)
    band(.235,.15,.053,.083,outer)
    orb((0,0,.166),(.176,.176,.126),pilot,3)
    band(.189,.215,.037,.028,links)
    layer('相位刻度',(0,0,.4),spin=-.34)
    for a,_,_ in steps(num):
        band(.336,.19,.046,.046,links,segments=12,start=a,sweep=m.tau/num-.145)
        band(.322,.219,.015,.021,pilot,segments=12,start=a,sweep=m.tau/num-.145)
        turned([(.203,.124),(.331,.183),(.292,.199),(.194,.171)],
               outer,segments=4,start=a,sweep=.127)


def program(brake):
    shell,light,trim=(bronze,ruby,gilt) if brake else (porcelain,ice,cobalt)
    layer('导入座',(0,-.23,-.051))
    box((0,0,0),(.93,1.32,.167),carbon,edge=.064)
    for j in range(10):
        x=(j-4.5)*.073
        box((x,-.692,.0),(.062,.273,.083),brass,edge=.011)
    box((0,-.52,.052),(.873,.156,.082),trim,edge=.015)
    layer('双面外壳',(0,.05,.139))
    for side in (-1,1):
        box((side*.421,0,.078),(.108,1.23,.176),shell,edge=.043)
        box((side*.422,-.163,.173),(.051,.599,.016),trim,edge=.008)
    box((0,.245,.091),(.827,.874,.09),shell,edge=.044)
    for j in range(3 if brake else 2):
        box((0,-.258-.075*j,.125),(.641,.036,.049),light,edge=.009)
    layer('光栅存储片',(0,.22,.25))
    for r,z,v,material in [(.359,.147,.101,carbon),(.32,.201,.063,trim),
                          (.303,.236,.036,silver),(.275,.252,.038,carbon)]:
        rod((0,.216,z),r,v,material,n=48)
    for j in (-1,1):
        if brake:
            box((j*.077,.216,.28),(.074,.36,.023),light,edge=.011)
        else:
            box((.0,.216+j*.069,.28),(.349,.066,.023),light,(0,0,-j*.46),.011)
    for a,c,s in steps(22):
        box((.291*c,.216+.291*s,.263),(.025,.014,.021),brass,(0,0,a),.003)


def quench():
    layer('零点腔',(0,0,0),spin=.32)
    orb((0,0,0),(.33,.33,.33),indigo,4)
    for i in range(-3,4):
        band(m.sqrt(.111-(.076*i)**2),i*.076,.026,.03,violet)
    for sign in (-1,1):
        layer('上电极' if sign>0 else '下电极',(0,0,sign*.332))
        rod((0,0,sign*.453),.244,.371,carbon,n=16)
        band(.251,sign*.578,.101,.052,brass)
        band(.273,sign*.476,.05,.094,silver)
        rod((0,0,sign*.651),.181,.06,navy)
        rod((0,0,sign*.678),.098,.033,violet)
    for i,(a,c,s) in enumerate(steps(4)):
        layer('弧形绕组 '+str(i+1),(.21*c,.21*s,0))
        for rr,half,color in ((.57,.48,steel),(.604,.32,copper),(.615,.088,violet)):
            outer=[(rr*m.sin(t),rr*1.12*m.cos(t)) for t in [.413+.145*j for j in range(17)]]
            inner=[(x*.83,z*.82)for x,z in reversed(outer)]
            turned(list(reversed(outer+inner)),color,segments=16,start=a-half,sweep=half*2)


def emit(key):
    role=PRODUCTS[key-5000]['role']
    if role=='movingField':
        resonator(key-8298)
        eye=(3.45,-6.37,6.04)
    elif role in ('focusPoint','focusBrake'):
        program(role=='focusBrake')
        eye=(-3.45,-5.27,8.78)
    else:
        assert role=='massCoil'
        quench()
        eye=(3.2,-6.,3.67)
    span=aperture(eye)
    export(key,eye,(5.3,-6.5,4.8),base=10000,occlusion=harbor_shadows())
    render(key,eye,span)


if __name__=='__main__':
    for color in bpy.data.materials:
        color.use_fake_user=True
    scene.cycles.samples=32
    subset=sys.argv[sys.argv.index('--')+2:]
    for code in map(int,subset or range(8298,8309)):
        emit(code)
        bpy.data.orphans_purge(do_local_ids=True,do_linked_ids=False,do_recursive=True)
