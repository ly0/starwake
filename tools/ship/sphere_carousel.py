"""Induction drum and three self-contained field probes. All geometry is local."""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_cycles import (bpy, m, parts, scene, render, mat, rod, steps,
                          white, amber, navy, brass, steel, ice, silver, carbon)
from bench_module import layer, export, orb, night, lead
from harbor_foundry import harbor_shadows
from wakecoil import track, copper, verdant, brine
from resonant_drive import turned, band, oxide, shell, sage, lake, sun, quartz, mercury
from mathutils import Matrix

gilt = mat('Gold leaf', (.87, .475, .132), .63, .284)
pewter = mat('Etched zirconium', (.318, .372, .435), .815, .218)
orange = mat('Tangerine ceramic', (.81, .18, .014), .43, .34)


def port(r, z, rim, lens):
    """Recessed aperture with an eccentric readout and index marks."""
    rod((0,0,z),r,.085,night,n=40)
    band(r+.012,z+.048,.052,.052,rim)
    for i,(a,_,_) in enumerate(steps(24)):
        band(r-.031,z+.066,.015,r*.124,lens if i%6==0 else silver,segments=3,start=a,sweep=.14)
    band(r*.72,z+.059,.066,.039,pewter)
    orb((0,0,z+.041),(r*.65,r*.65,r*.37),lake,3)
    track(r*.651,r*.651,.009,.012,lens,z=z+.078,arc=64)
    orb((0,0,z+r*.33+.052),(r*.181,r*.181,r*.081),lens,2)


def launcher():
    # Leave the bore open and the five ammunition recesses separately visible.
    layer('冷端锁座', (0,0,-.6))
    rod((0,0,-1.05),.417,.36,steel,n=16)
    band(.36,-1.234,.084,.128,copper)
    band(.415,-1.135,.047,.059,sun)
    for z in (-1.048,-.991,-.934):
        band(.449,z,.036,.044,lead,flutes=12,depth=.019,cuts=144)
    layer('供弹鼓轮', (0,0,-.425), spin=.12)
    turned([(.203,-.944),(.456,-.929),(.592,-.797),(.58,-.269),(.476,-.16),(.203,-.222)],navy,120,flutes=5,depth=.067)
    for z in (-.806,-.247):
        band(.686,z,.071,.152,silver,flutes=5,depth=.075,cuts=120)
        band(.657,z-.046,.039,.143,oxide)
    for a,x,y in steps(5,m.pi/5):
        rod((.501*x,.501*y,-.531),.194,.508,brass,n=24)
        for z in (-.699,-.381):
            rod((.501*x,.501*y,z),.216,.123,carbon,n=20)
            rod((.501*x,.501*y,z+.057),.205,.033,ice,n=20)
        band(.719,-.523,.246,.078,white,start=a-.208,sweep=.416,taper=.036)
        band(.727,-.501,.039,.021,oxide,start=a-.218,sweep=.436)
    layer('弹道套管', (0,0,.081))
    turned([(.21,-.781),(.38,-.43),(.409,-.165),(.381,.391),(.303,.893),(.251,1.23),(.197,1.23)],lead)
    for z in (-.107,.024,.755,.872,1.092,1.174):
        r=.436 if z<.5 else .334
        band(r,z,.076,.095,pewter)
        band(r-.028,z+.043,.018,.076,mercury)
    layer('定向电极', (.5,0,.075))
    for a,_,_ in steps(4):
        turned([(.32,-.144),(.455,-.183),(.539,.025),(.463,.426),(.375,.973),(.272,1.081)],
               steel if a>m.pi else white,128,start=a-.38,sweep=.76,taper=.021)
        band(.507,.201,.281,.14,navy,start=a-.262,sweep=.524,taper=.029)
        band(.519,.194,.244,.085,gilt,start=a-.143,sweep=.286)
        turned([(.367,.425),(.481,.356),(.413,.819),(.328,.887)],navy,
               start=a-.254,sweep=.508)
    layer('环形线圈', (-.46,0,.113))
    for i in range(6):
        radius=.449-i*.01
        track(radius,radius,.032,.026,copper,z=.507+i*.043,arc=72)
    band(.554,.404,.081,.178,lead)
    for a,_,_ in steps(3):
        band(.496,.623,.214,.04,white,start=a+.044,sweep=.788,twist=-.6)
        band(.502,.629,.045,.023,silver,start=a+.052,sweep=.744,twist=-.6)
    layer('发射环', (0,0,.603))
    band(.391,.994,.091,.11,brass)
    band(.389,1.039,.033,.126,amber)
    band(.361,1.205,.145,.131,navy,flutes=12,cuts=144,depth=.017)
    band(.315,1.276,.063,.129,silver)
    band(.223,1.264,.031,.034,ice)
    for a,_,_ in steps(12):
        band(.336,1.263,.039,.07,orange,start=a,sweep=.211)
        band(.223,1.238,.079,.039,brine,start=a,sweep=.328)
    return (3.4,-6.4,3.85)


def broad():
    layer('耐压内胆',(0,0,-.27))
    orb((0,0,0),(.635,.635,.628),lake,4)
    band(.619,-.018,.27,.054,copper)
    for i in range(4):
        band(.639,i*.053-.095,.022,.065,mercury)
    layer('半球护瓦',(0,0,-.573))
    for a,_,_ in steps(6):
        turned([(.12,-.63),(.24,-.651),(.397,-.588),(.54,-.448),(.655,-.253),(.68,-.122),(.547,-.067)],
               navy,start=a,sweep=.97,twist=.47,taper=.008)
    band(.619,-.349,.068,.09,brass)
    layer('赤道调谐轨',(.472,.02,0),spin=.17)
    track(.763,.763,.038,.073,pewter)
    track(.806,.806,.011,.024,ice)
    for a,_,_ in steps(6):
        band(.843,0,.203,.166,white,start=a+.16,sweep=.39,taper=.035)
        band(.861,.007,.089,.057,steel,start=a+.24,sweep=.23,taper=.029)
        band(.826,.084,.024,.033,gilt,start=a+.57,sweep=.52)
    layer('双轴仪',(-.489,0,.045))
    for sign in (-1,1):
        track(.749,.756,.045,.037,brass,az=sign*.6,tilt=sign*.78,sway=.006)
        track(.772,.78,.014,.012,ice,az=sign*.6,tilt=sign*.78,sway=.006)
    layer('上甲壳',(0,0,.323))
    for i,(a,_,_) in enumerate(steps(6)):
        turned([(.223,.523),(.499,.355),(.695,.138),(.645,.327),(.52,.51),(.387,.605),(.236,.648)],
               white if i%3 else brine,120,start=a-.1,sweep=.973,twist=-.47,taper=.016)
    band(.67,.204,.038,.073,lead)
    band(.421,.574,.055,.09,copper)
    layer('相位读头',(0,0,.617))
    port(.327,.592,silver,mercury)
    return (2,-6,3.07)


def pin():
    layer('后端配重',(0,0,-.564))
    turned([(.017,-1.1),(.166,-1.106),(.31,-.977),(.333,-.794),(.141,-.691),(.072,-.694)],lake)
    band(.306,-.933,.084,.159,gilt)
    for i in range(3):
        band(.348,-.825+i*.062,.043,.076,silver)
    layer('准直芯',(0,0,0))
    rod((0,0,.02),.252,1.58,pewter)
    for i in range(12):
        band(.264,-.543+i*.102,.049,.064,quartz if i%2 else copper)
    layer('弧光板',(.391,0,.024))
    for i,(a,_,_) in enumerate(steps(3)):
        turned([(.266,-.759),(.356,-.727),(.491,-.418),(.478,.071),(.402,.517),(.295,.871),(.21,.309)],shell,
               start=a-.617,sweep=1.23,segments=28,twist=.71,taper=.031)
        turned([(.347,-.621),(.493,-.415),(.48,.071),(.404,.519),(.294,.889),(.225,.305)],brass,
               start=a-.595,sweep=.128,segments=6,twist=.71)
    layer('校正螺旋',(-.361,0,.002),spin=.19)
    for a,_,_ in steps(3):
        for sign in (-1,1):
            x=a+.816+sign*.093
            turned([(.315,-.747),(.423,-.657),(.487,-.175),(.463,.325),(.293,.811),(.269,.322)],navy,
                   start=x,sweep=.173,segments=8,twist=.72)
            band(.485,-.239,.531,.036,quartz,start=x+.053,sweep=.073,twist=.72)
    layer('测距环',(0,0,.312))
    for z,r in [(-.646,.472),(.268,.471),(.644,.381)]:
        band(r,z,.092,.092,brass)
        band(r+.02,z+.031,.034,.07,pewter)
        band(r-.012,z-.073,.039,.076,quartz)
    layer('光轴',(0,0,.632))
    turned([(.151,.579),(.347,.729),(.296,.838),(.245,.982),(.16,1.029)],white,120,flutes=6,depth=.015)
    band(.297,.831,.037,.066,brass)
    port(.205,.996,brass,quartz)
    return (3,-7,2.78)


def wave():
    layer('偏振底座',(0,0,-.533))
    turned([(.051,-.525),(.314,-.531),(.603,-.297),(.547,-.169),(.222,-.129)],steel)
    band(.449,-.442,.075,.117,orange)
    layer('脉冲腔',(0,0,-.22))
    orb((0,0,-.031),(.623,.655,.416),brine,4)
    for i in range(5):
        track(.645,.658,.021,.024,ice if i%2 else copper,z=-.178+i*.077)
    layer('储能仓',(.41,.06,.071))
    for a,_,_ in steps(2):
        turned([(.392,-.36),(.66,-.27),(.825,-.132),(.865,.039),(.807,.217),(.643,.295),(.416,.127)],
               orange,start=a-.54,sweep=1.08,segments=30,twist=.21,taper=.094)
        band(.878,.008,.166,.198,carbon,start=a-.38,sweep=.76,taper=.082)
        band(.885,.005,.062,.061,verdant,start=a-.273,sweep=.546,taper=.054)
    layer('能流回路',(-.446,.02,0),spin=-.123)
    for a,_,_ in steps(2,m.pi*.5):
        for j in range(3):
            track(.775,.745,.039,.038,brass,z=-.15+j*.138,span=2.188,start=a-1.094)
        band(.832,-.036,.161,.128,white,start=a-.368,sweep=.736,taper=.037)
        band(.837,-.036,.067,.041,navy,start=a-.321,sweep=.642,taper=.032)
    layer('分束盘',(0,0,.269))
    for i,(a,_,_) in enumerate(steps(8)):
        turned([(.193,.188),(.562,.137),(.694,.19),(.589,.298),(.351,.438),(.188,.45)],
               orange if i%2 else lead,144,start=a,sweep=.735,taper=.031)
    band(.522,.34,.055,.055,gilt)
    track(.428,.428,.021,.021,ice,z=.393)
    layer('引信',(0,0,.615))
    port(.318,.433,orange,sun)
    return (3,-5,4.06)


def emit(k):
    eye = (launcher,broad,pin,wave)[k]()
    for part in parts:
        part.data.transform(part.matrix_basis)
        part.matrix_basis = Matrix.Identity(4)
    export(8129+k,eye,(5.3,-6.4,3.78),base=10000,occlusion=harbor_shadows())
    render(8129+k,eye,(2.92,2.081,2.566,2.051)[k])


if __name__=='__main__':
    scene.cycles.samples=32
    subset=sys.argv[sys.argv.index('--')+2:]
    for i in map(int,subset or range(4)):
        emit(i)
