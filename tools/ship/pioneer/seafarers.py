"""New small craft and two civil heavy transports. Local +X is forward.

The far assembly retains every load-bearing member, engine, window band,
missile cradle and open cargo aperture. Only secondary fittings drop out.
"""
from math import pi, tau, sin, cos
from mathutils import Vector as V
from shipworks import AX, AY, AZ
from streamform import loft, halo, tube
from sections import hangars, boroughs, cluster, glow_arc
from processional import windowband

GLASS=0x072033
LIGHT=0x8af3ff
BLACK=0x142431


def canopy(f,x,y,z,length,width,height):
    c=loft([(x+u*length,y+h*height,z,r*height,w*width) for u,h,r,w in [
        (-.5,-.35,.39,.58),(-.317,0,.96,.99),(-.05,.16,1,1),
        (.26,.05,.754,.68),(.47,-.23,.41,.37),(.5,-.32,.17,.2)]],.76)
    c.body(f.body,GLASS,11 if f.far else 24,14 if f.far else 22)
    for sign in (-1,1):
        windowband(f,c,sign,.22,.842,.8,.149,10)
    if f.far:return
    for j,u in enumerate([.151,.393,.665,.856]):
        c.patch(f.ribs,f.trim if j==1 else f.alloy,u-.014,u+.014,-1.917,1.917,3,16,1.083)
    c.patch(f.plate,f.base,.124,.864,-.083,.083,16,3,1.065)


def small(f):
    a=f.school
    w=[1.024,1.166,1.242,1.193][a]
    h=[.849,.88,1.061,.847][a]
    nose=[4.945,4.503,4.826,4.437][a]
    lift=[-.531,.454,-.144,.158][a]
    # One pressurized cabin follows the asymmetric keel. The auxiliary
    # cutters have an extra lower chamber and two externally served pylons.
    f.skin([(-4.41,0,0,.64*h,.78*w),(-3.442,.12,0,1.071*h,w),
            (-1.194,.02,0,.877*h,1.043*w),(.526,.031,0,.710*h,.819*w),
            (2.21,lift*.26,0,.562*h,.715*w),(nose*.89,lift*.81,0,.38*h,.443*w),
            (nose,lift,0,.095*h,.116*w)],bands=(1,3),detail=1.21)
    canopy(f,.778,.634*h+.06,0,2.23,.631*w,.437*h)
    if a==0:
        f.thrust(-4.96,0,0,.608)
        f.pod(-.216,-.511,0,6.29,.521,.667,f.trim,3,slope=-.386)
        glow_arc(f,-3.08,1.369,.283,-1.467,2.934)
    elif a==1:
        for sign in (-1,1):
            f.thrust(-4.932,.091,sign*.531,.462)
        f.truss((-2.851,-.778,0),(3.424,-.321,0),.343,9)
        f.fin((-2.88,.51,0),(-3.597,2.345,.032),1.836,.72,.157)
    elif a==2:
        f.thrust(-4.927,.171,0,.697)
        f.pod(1.936,-.338,0,5.916,.594,.664,f.alloy,2,slope=.239)
        f.fin((1.919,-.612,0),(.211,-1.913,0),2.633,.873,.311)
    else:
        for sign in (-1,1):
            f.thrust(-4.931,sign*.353,0,.422)
        f.pod(-1.527,.581,.737,4.134,.364,.369,f.alloy,1,splay=.45)
        f.deck(-.69,.81,.869,.374,3)
    for sign in (-1,1):
        tip=[2.123,3.319,2.711,2.003][a]*sign
        reach=[2.54,-2.063,-2.479,1.227][a]
        rise=[.44,-.63,.823,.174][a]
        root=[-.446,-1.34,-.38,-.92][a]
        f.fin((root,-.012,sign*.58*w),(reach,rise,tip),3.981,.628 if a!=3 else 1.732,.201)
        if a==2:
            f.pod(-.75,.163,1.105*sign,5.138,.466,.46,f.base,2,slope=-.59,splay=.909*sign)
        elif a==0:
            f.pod(.968,.18,sign*1.342,5.75,.274,.246,f.base,0,slope=.175,splay=.513*sign)
        else:
            f.pod(reach,rise,tip,2.74 if a==3 else 1.797,.269,.229,f.trim,a)
        rail=sign*(1.081 if a!=2 else 1.442)
        f.pod(1.71,-.43,rail,4.318,.274,.298,f.alloy,1,slope=.15)
        f.disk(3.765,-.28,rail,.192,.193,f.dark)
        f.disk(3.885,-.28,rail,.127,.079,f.trim,False,20,.723)
        f.beacon((.531,-.157,rail),(3.098,-.122,rail),.041,f.badge)
        f.fin((-1.832,-.348,sign*.521),(-1.117,-1.451,sign*1.178),2.211,.701,.211,f.alloy)
        # Visible reaction-control collars, a maintenance step and
        # an exposed field receiver distinguish work craft from shuttles.
        from sloops import inlet
        inlet(f,-2.499,.319,sign*.937*w,.292,sign)
        f.ribsAlong(1.319,2.973,-.168,rail,.233,.138,11,f.trim)
        if a==0:
            f.fin((-.73,.34,sign*.675),(-2.15,1.718,sign*.988),2.24,.382,.179,f.alloy)
        elif a==1:
            f.fin((.124,-.11,sign*.683),(2.063,-.222,2.963*sign),2.813,.474,.127,f.alloy)
        elif a==2:
            f.pod(-2.733,.479,1.39*sign,3.966,.32,.314,f.trim,2,.755,splay=-sign*.48)
            f.thrust(-4.886,.491,1.39*sign,.273)
        else:
            f.fin((-.994,.483,.775*sign),(-3.653,1.179 if sign>0 else -1.501,1.773*sign),2.851,.932,.189)
            f.truss((-3.749,.02,.917*sign),(1.781,.103,1.646*sign),.149,13)
        f.ident(-1.75,.476,sign*.877,8,1,.139)
        f.beacon((reach-.233,rise+.23,tip),(reach+.089,rise+.227,tip),.032)


def runner(f):
    a=f.school
    height=[1.087,.851,.903,.968][a]
    f.skin([(-4.374,-.018,0,.72,1.008),(-3.681,.028,0,height,1.23),
            (-2.301,.159,0,height*.94,1.105),(-.694,.118,0,.822,.784),
            (1.722,.175,0,.642,.739),(3.917,.164,0,.547,.491),
            (4.809,.118,0,.211,.234)],f.alloy,(1,3,4),1.381)
    canopy(f,2.636,.726,0,2.891,.44,.291)
    cluster(f,-4.937,.07,0,.847,4,.285)
    for sign in (-1,1):
        # Shielded pods have no exposed containers. An interference vane
        # sweeps forwards on the first and fourth yards and aft elsewhere.
        side=[1.22,1.388,1.15,1.114][a]*sign
        skew=[-.33,.56,.634,-.265][a]*sign
        rise=[-.483,-.159,.722,-.008][a]
        f.pod(-.258,0,side,7.324,.873,.733,f.base,a,1.16,True,rise,skew)
        f.pod(.35,-.689,sign*.581,6.989,.47,.462,f.trim,3,1.08,True,.123,-.31*sign)
        aft=[-.013,-2.789,-2.33,1.14][a]
        f.fin((.131,.069,side),(aft,1.14+.341*a,side+1.088*sign),3.383,.714,.34)
        f.thrust(-4.359,.077,side,.442)
        f.fin((-2.11,-.142,side),(-2.56,-1.118,side+sign*.846),2.748,.747,.19,f.alloy)
        if not f.far:
            f.ribsAlong(-2.83,.197,-.248,side+.633*sign,.171,.117,17)
            f.ident(-2.04,.416,side+.608*sign,15,2,.089)
    if a==0:
        glow_arc(f,-2.364,2.081,.219,-1.119,2.238)
    elif a==1:
        f.truss((-3.693,.89,0),(2.861,.824,0),.434,14)
        f.deck(-1.52,1.013,0,.496,4)
    elif a==2:
        f.pod(-.954,.723,0,5.519,.551,.648,f.trim,2,slope=.227)
    else:
        f.deck(-1.61,1.109,0,.837,3)


def tender(f,armed):
    f.skin([(-4.518,0,0,.629,.935),(-3.689,.09,0,1.217,1.527),
            (-2.771,.22,0,1.033,1.22),(-1.654,.443,0,.719,.939),
            (1.862,.462,0,.697,.764),(3.013,.205,0,1.172,1.28),
            (4.283,.13,0,.966,.921),(4.879,-.138,0,.353,.452)],bands=(1,4),detail=1.33)
    cluster(f,-4.952,.029,0,1.073,6)
    f.deck(3.279,1.187,0,.869,6)
    f.truss((-3.309,1.101,0),(3.487,1.151,0),.327,16)
    if not armed:
        # Two vaulted repair gantries with a shared moving transfer rail.
        for x in (-2.524,2.219):
            glow_arc(f,x,2.408,.387,-1.372,2.744)
            for s in (-1,1):
                f.beam((x,.487,s*2.328),(x,-.776,1.602*s),.209,f.base)
                f.fin((x,.344,1.282*s),(x,1.872,s*1.671),1.646,.591,.249)
                if not f.far:
                    f.ribsAlong(x-.403,x+.295,1.866,s*1.682,.196,.199,9)
        f.truss((-2.619,2.446,0),(2.473,2.446,0),.286,15)
        f.pod(-.527,2.492,0,1.953,.264,.39,f.trim,1,.831)
        for s in (-1,1):
            f.truss((-2.626,1.897,1.392*s),(2.419,1.897,1.392*s),.207,14)
            for j in range(6):
                x=j*.71-2.094
                f.beam((x,1.914,1.382*s),(x+.361,2.453,.113*s),.049,f.edge)
            f.beacon((-2.538,1.972,1.464*s),(2.328,1.972,1.464*s),.032,f.cabin)
        # A recessed keel well with an independent support at each side.
        f.pod(-.054,-1.318,0,6.965,.177,1.063,f.alloy,3,1,False)
        for i in range(4):
            x=-2.123+1.427*i
            g=f.ribs
            n=14 if f.far else 36
            hoop=halo(g, BLACK, (x,-.313,0),(AY,AZ),(1.101,1.975),(.112,.163),n=n,m=9)
            for j in range(8 if not f.far else 4):
                count=8 if not f.far else 4
                hoop.patch(f.plate,f.trim if j%4==0 else f.base,(j+.01)/count,(j+.947)/count,
                           -1.773,1.873,3 if f.far else 9,4,1.17,skew=.014)
            if not f.far:
                halo(f.glow,LIGHT,(x-.111,-.313,0),(AY,AZ),(1.073,1.94),(.01,.017),n=34,m=5)
    for sign in (-1,1):
        side=1.39*sign
        f.pod(-3.084,.115,side,2.369,.834,.641,f.alloy,1,1.072,True)
        f.thrust(-4.697,0,side,.528)
        f.pod(3.26,.053,side,2.623,.715,.691,f.base,1 if armed else 2,1.036,True,.069,-.347*sign)
        if armed:
            # Three paired magazine rows feed six forward launch tubes.
            for j in range(3):
                y=(j-1)*.598
                berth=(1.427+(.259 if j==1 else 0))*sign
                f.pod(-.1,y,berth,6.579,.332,.519,f.base if j!=1 else f.trim,1,.976,True)
                f.pod(3.863,y,berth-.093*sign,1.648,.268,.288,f.metal,1,.72)
                f.disk(4.712,y,berth-.093*sign,.254,.053,f.dark)
                f.disk(4.743,y,berth-.093*sign,.241,.047,f.edge,False,24,.877)
                if not f.far:
                    f.disk(4.752,y,berth-.093*sign,.206,.039,f.badge,True,27,.91)
                    f.ribsAlong(-2.512,2.423,y,berth+.498*sign,.054,.234,23,f.alloy)
            f.fin((-1.946,.677,side),(-3.532,1.863,side+.318*sign),2.358,.96,.173,f.alloy)
        else:
            f.truss((-3.014,.47,1.722*sign),(2.924,.47,1.722*sign),.249,24)
            hangars(f,-2.881,2.804,-.232,1.566,.281,.717,4,sign)
            f.pod(-.394,-1.075,sign*1.136,6.537,.223,.334,f.base,0,.986)
            f.beacon((-2.783,-1.057,sign*1.439),(2.764,-1.057,sign*1.439),.034,LIGHT)
        boroughs(f,-2.546,2.315,.984,.481,.246,16,sign,.693)
        f.ident(-2.2,.87,1.197*sign,21,2,.152)


def build(f):
    if f.line=='SH':
        from sloops import build_shuttle
        build_shuttle(f)
    elif f.line=='RK':
        small(f)
    elif f.line=='BR':
        from runners import falcon, needle, bridge
        (falcon,needle,runner,bridge)[f.school](f)
    else:
        assert f.line in ('HF','AR')
        tender(f,f.line=='AR')

