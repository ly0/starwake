"""Four original orbital shuttles. The pressure cabin, outlets and
airfoil spars are part of both meshes. X is forward, Y is up.
"""
from math import sin, cos, pi, tau
from mathutils import Vector as V
from shipworks import AX, AY, AZ
from streamform import halo, tube, loft
from sections import glow_arc
from processional import windowband

DARK = 0x0c2433
ICE = 0x63d3ec


def cabin(f, stations, tint=DARK, main=True):
    c = loft(stations, .85)
    c.body(f.body,tint,14 if f.far else 35,16 if f.far else 32)
    for side in (-1, 1):
        windowband(f,c,side,.21,.818,.628,.094,9)
    for u in (.205,.292,.642,.769,.92):
        if not main and u not in (.292,.769):continue
        c.patch(f.plate,f.trim if u==.205 else f.alloy,u-.011,u+.011,-2.326,2.326,2,10 if f.far else 24,1.056)
    for side in (-1,1):
        angle=side*.927
        c.patch(f.plate,f.alloy,.1,.95,angle-.022,angle+.022,12,2,1.043)
    if f.far:return
    c.patch(f.glow,f.ion,.28,.79,-.048,.048,23,3,1.025)


def inlet(f,x,y,z,r,side,lit=True):
    """Lenticular docking collars and small oblique maneuvering ports."""
    axes=(AX,AY*side)
    halo(f.ribs,f.alloy,(x,y,z),axes,(r,r*.84),(.161*r,.234*r),n=18 if f.far else 34,m=6,e=.61)
    if f.far:return
    halo(f.plate,f.trim,(x,y,z+side*.17*r),axes,(r*.858,r*.699),(.128*r,.12*r),n=36,m=8,e=.62)
    halo(f.bits,f.dark,(x,y,z+side*.19*r),axes,(r*.42,r*.351),(.39*r,.072*r),n=32,m=8,e=.47)
    if lit:
        halo(f.glow,ICE,(x,y,z+side*.275*r),axes,(r*.569,r*.473),(.029*r,.024*r),
             a=.18*pi,span=.98*pi,n=20,m=4)
    for a in range(4):
        q=a*pi/2
        f.bits.block(f.edge,(x+r*cos(q),y+r*.84*sin(q),z+side*.18*r),(.13*r,.14*r,.2*r))


def shuttle_sun(f):
    # A top-entry nacelle suspended between the two horns of a bright,
    # slung lower arc. Viewed aft it leaves a broad crescent of open sky.
    f.skin([(-4.2,.24,0,.636,.693),(-3.28,.364,0,1.023,1.066),(-1.566,.411,0,1.281,1.242),
            (1.321,.192,0,.817,.941),(3.624,-.511,0,.402,.506),(4.92,-1.014,0,.083,.126)],
           f.base,(1,3),1.212)
    f.thrust(-4.97,.374,0,.67)
    cabin(f,[(-2.211,1.046,0,.19,.51),(-1.547,1.32,0,.603,.80),(-.38,1.436,0,.753,.867),
             (.775,1.201,0,.697,.756),(2.314,.634,0,.426,.501),(3.247,.054,0,.097,.192)])
    # The bow descends under the crew capsule, like a ship's ram.
    f.pod(.356,-.674,0,7.696,.481,.61,f.trim,2,1.06,slope=-.703)
    glow_arc(f,-1.819,2.469,.475,1.104,tau-2.208)
    for s in (-1,1):
        f.fin((-1.832,-.397,s*.532),(-2.097,-1.72,s*1.684),2.959,1.235,.256,f.alloy)
        f.fin((-2.123,-1.57,s*1.569),(.713,-1.431,s*1.728),1.483,.539,.189)
        f.pod(-.351,-1.66,s*1.719,5.013,.377,.362,f.base,3,.82,slope=.835,splay=-s*.913)
        f.thrust(-3.074,-1.68,s*1.718,.309,.884)
        inlet(f,-1.282,.425,s*1.206,.516,s)
        # Smooth strips along the lower access ramp.
        tube(f.ribs,f.alloy,lambda u: V((-2.36+5.132*u,-.162-.586*u,s*(1.043-.553*u))),
             (.107,.074),10,6)
        f.beacon((-1.991,1.205,2.191*s),(-1.615,1.205,2.191*s),.068)
    if f.far:return
    for j in range(4):
        f.beam((-3.65+j*.206,1.366,-.27),(-3.65+j*.206,1.366,.27),.056,f.alloy,.087)


def shuttle_iron(f):
    # Rugged, short-coupled tug with a passenger car set between two
    # narrow open trusses. Motors sit well behind the boarding ramp.
    f.skin([(-2.998,-.31,0,.293,.466),(-1.922,-.18,0,.836,1.105),(-.685,.019,0,1.291,1.16),
        (1.695,.144,0,1.189,1.132),(3.47,.012,0,.977,.843),(4.13,-.368,0,.49,.662)],
        f.base,(0,2),1.15)
    cabin(f,[(.694,.864,0,.406,.845),(1.635,1.107,0,.783,1.083),(2.649,.964,0,.867,1.104),
        (3.528,.694,0,.712,.939),(4.076,.238,0,.462,.678),(4.25,-.193,0,.096,.311)])
    for s in (-1,1):
        # Paired drive spindles well outside the passenger compartment.
        f.pod(-1.939,.066,s*2.243,4.879,.71,.664,f.base,1,1.2,slope=-.249,splay=s*.234)
        f.thrust(-4.964,.032,s*2.274,.615)
        f.disk(-3.092,.076,s*2.235,.788,.183,f.trim,False,24,.868)
        f.disk(-3.286,.076,s*2.235,.735,.094,f.badge,False,28,.881)
        f.pod(-.639,-.616,s*2.326,4.627,.393,.419,f.alloy,0,.84,slope=-.211)
        f.fin((-1.578,.45,s*2.179),(-3.278,2.818,s*2.515),2.485,1.266,.182)
        f.beacon((-3.669,2.755,s*2.515),(-2.999,2.755,s*2.515),.054)
        for off in [-.363,.393]:
            f.truss((1.043,.031+off,s*.717),(-2.128,.066+off,s*2.225),.243,7)
            f.beam((-.84,off,s*.81),(-2.968,off,s*2),.173,f.trim)
        f.pod(1.797,-.83,s*1.038,4.897,.236,.211,f.trim,0,.951,splay=-.492*s)
        f.truss((-1.613,-.531,s*.873),(2.69,-.603,s*1.093),.245,8)
        inlet(f,-.398,.155,s*1.116,.576,s)
        inlet(f,-1.583,.056,s*2.874,.418,s,False)
        if not f.far:
            f.ribsAlong(-2.692,-1.039,.391,s*2.816,.128,.244,9)
            f.ident(-.956,.903,s*.962,9,1,.171)
            for j in range(3):
                tube(f.bits,f.trim if j==0 else f.metal,
                 lambda t: V((-.71-t*1.889,.191+.322*sin(t*pi)+.065*j,s*(.922+t*1.152))),.048,11,7)
    f.thrust(-3.328,-.217,0,.472)
    f.pod(-1.536,.706,0,2.55,.351,.377,f.trim,1,1.1,slope=.336)
    f.fin((1.076,-.73,0),(-.189,-1.921,0),2.95,.935,.18,f.alloy)


def shuttle_jade(f):
    # One continuous crescent, with a bulbous dark observation cabin
    # interrupting the bow and four flush exhausts on the leading spars.
    f.skin([(-3.91,-.159,0,.353,.705),(-2.05,.032,0,.756,1.313),(-.229,.162,0,1.026,1.693),
        (1.645,.224,0,.839,1.298),(3.725,.08,0,.45,.714),(4.483,-.086,0,.211,.333)],
        f.base,(1,2),1.302)
    cabin(f,[(-1.583,.744,0,.111,.291),(-.84,.98,0,.539,.796),(.954,1.123,0,.771,.917),
        (2.542,.986,0,.624,.741),(3.426,.586,0,.407,.529),(4.046,.22,0,.087,.193)])
    for s in (-1,1):
        # Swept, curved leading edges and separated vertical return tips.
        fin=loft([(0,0,0,.643,3.312),(.989,.038,.19,.555,3.16),(2.149,.014,.675,.404,2.623),
         (3.429,.215,1.914,.297,1.477),(4.438,.883,2.793,.238,.559),(4.776,1.682,3.142,.134,.219)],
         .96,origin=(.544,0,.77*s),axes=(AZ*s,AY,-AX))
        fin.body(f.body,f.base,18 if f.far else 50,13 if f.far else 32)
        for j in range(1 if f.far else 7):
            u=j/7+.017
            fin.patch(f.plate,f.trim if j in (2,5) else f.base,u,min(.992,u+.135),-.889,.165,8,8,1.042)
            fin.patch(f.plate,f.alloy,u,min(.992,u+.133),.184,1.421,7,7,1.04)
        fin.patch(f.glow,f.ion,.154,.972,-1.459,-1.177,29,4,1.044)
        f.pod(-1.808,.12,s*2.418,5.875,.394,.414,f.alloy,2,.852,slope=.165,splay=-.852*s)
        f.thrust(-4.81,.16,s*2.429,.342)
        f.pod(-2.238,.105,s*.794,4.946,.496,.541,f.trim,2,.937,slope=.01)
        f.thrust(-4.968,.013,s*.815,.384)
        f.beacon((-2.694,1.658,s*5.519),(-2.374,1.682,s*5.512),.061)
        f.fin((-1.46,-.245,s*.73),(-2.796,-1.288,s*1.054),2.954,.24,.11)
        inlet(f,1.39,.288,s*1.313,.319,s)
        if not f.far:
            f.ribsAlong(-3.557,-1.351,.473,s*2.274,.173,.12,12,f.trim)
            f.ident(-.418,.804,s*1.202,11,1,.129)


def shuttle_blue(f):
    # The cockpit sits under one side of the tall dorsal sail. Offset
    # engines balance the lateral mass of a single folded boarding bridge.
    f.skin([(-4.193,.16,-.311,.529,.848),(-3.196,.34,-.238,.982,.945),
        (-.653,.493,-.18,1.317,.861),(1.31,.422,-.066,1.122,.713),
        (3.51,.26,.086,.733,.504),(4.677,.117,.094,.323,.382)],f.alloy,(1,3),1.196)
    f.thrust(-4.936,.213,-.267,.622)
    f.fin((-.906,1.054,-.358),(-3.075,4.112,-.514),4.39,1.468,.264)
    f.fin((-2.416,1.072,-.296),(-3.989,2.325,-.362),2.3,.944,.15,f.trim)
    f.pod(-.287,1.247,-.223,5.866,.555,.425,f.base,0,.97,slope=-.645)
    f.pod(.147,-.527,.792,6.361,.634,.764,f.base,1,1.17,slope=.209)
    f.thrust(-3.602,-.477,.96,.463)
    cabin(f,[(-.798,-.014,.945,.223,.579),(.456,.247,1.126,.641,.841),
        (1.782,.432,1.117,.817,.79),(2.725,.297,1.062,.614,.687),
        (3.38,-.11,.937,.271,.52),(3.537,-.29,.879,.075,.249)])
    f.pod(-.618,-.579,-1.021,6.472,.658,.436,f.base,1,1.08,slope=.22)
    f.thrust(-4.272,-.538,-1.084,.452)
    f.fin((-.389,-.328,-.717),(-2.225,-1.273,-2.326),3.349,1.593,.316)
    f.pod(-1.611,-1.104,-2.341,4.603,.364,.359,f.trim,0,.837,slope=.128)
    f.thrust(-4.183,-1.109,-2.335,.309)
    f.fin((.562,-.677,.625),(-1.226,-2.374,.545),2.995,.483,.272,f.alloy)
    for side in (-1,1):
        f.beam((-2.186,.188,-.566),(-2.088,-.641,1.16*side),.178,f.trim)
    f.pod(2.029,-.33,-.446,5.648,.224,.222,f.trim,1,.81,slope=.158)
    inlet(f,-1.623,-.382,1.497,.417,1)
    if f.far:return
    f.ribsAlong(-1.229,.754,1.687,-.198,.244,.277,12)
    f.ident(-1.218,-.503,1.515,7,2,.17)
    f.beacon((-3.461,4.081,-.523),(-2.808,4.081,-.523),.053)
    for off in (-.04,.04):
        tube(f.glow,f.ion,lambda t:V((-2.701+3.773*t,1.174+t*.171,-.018+off)),.027,12,6)


def build_shuttle(f):
    (shuttle_sun,shuttle_iron,shuttle_jade,shuttle_blue)[f.school](f)

