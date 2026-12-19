"""Civic fleet built in flight coordinates with the Starwake foundry.
X points forward, Y to zenith, Z to starboard. Real size is in catalog.json.
Only the major shapes, running lights and livery survive the distance cut.
"""
from math import cos, sin, tau
from mathutils import Vector as V

from shipworks import AX, AY, AZ

chalk = 0xE3E7DE
petrol = 0x143B45
ortho = 0x30354F
lacquer = 0x27253B
linen = 0xEADFCA
carbon = 0x161F2C
gunmetal = 0x354759
umber = 0x95533B


def ladder(f, x0, x1, y, z, count, axis=AY):
    """Alternating warm lights and shadowed inspection bays."""
    if f.low:
        return
    u = AX.cross(axis)
    pitch = (x1-x0)/count
    midway = V(((x0+x1)*.5, y, z))
    axes = (AX, axis, u)
    f.detail.block(carbon, midway, (x1-x0, .053, .095), axes)
    for i in range(count):
        p = V((x0+(i+.5)*pitch, y, z))
        if i % 5 == 0:
            f.detail.block(f.silver, p+axis*.03, (.40*pitch,.036,.14), axes)
        elif i % 7 != 1:
            f.light.block(f.arctic if i % 3 == 1 else f.amber, p+axis*.027,
                          (.68*pitch,.011,.026), axes)


def skimmer(f):
    """Twin-hull, open-channel launch with a transverse pilothouse."""
    f.skin([(-3.47, .025, 0,.31,.35),(-2.97,.08,0,.43,.55),
            (-2.26,.14,0,.48,.69),(-1.28,.17,0,.42,.61),
            ( .17,.085,0,.32,.58),(1.19,.09,0,.23,.34),
            (2.33,.05,0,.15,.13)], chalk, style=1, stripes=(2,))
    f.duct(-4.11,.06,0,.377,1.33,tone=petrol)
    f.bridge(-1.32,.53,0,.84,2,f.snow)
    f.mast(-1.88,.8,0,.91,.79)
    f.track(-2.80,-2.13,.61,0,9)
    f.wheel(-.37,.56,0,.26,.063,axis=1,segments=12,tone=f.snow)
    for sign in (-1,1):
        s = sign
        z = s*1.02
        # Two continuous pontoons, flared aft and open at the bow.
        f.skin([(-4.14,-.28,z,.30,.26),(-3.53,-.235,z,.39,.38),
                (-2.91,-.2,z,.45,.45),(-1.47,-.21,z,.41,.41),
                (-.32,-.22,z,.31,.34),(1.52,-.14,z,.28,.26),
                (3.2,-.041,.91*s,.27,.25),(4.21,.16,.82*s,.24,.224),
                (4.93,.48,.69*s,.10,.13)], chalk, stripes=(1,5), style=1, edge=.52)
        f.duct(-4.92,-.25,z,.424,1.68,tone=petrol)
        f.skin([(-3.89,-.27,z,.14,.21),(-3.36,-.61,z,.165,.305),
                (-2.16,-.69,z,.14,.296),(-.27,-.58,z,.123,.243),
                (1.81,-.38,z,.11,.184),(3.39,-.227,.884*s,.079,.165),
                (4.38,.03,.786*s,.077,.086)],petrol,stripes=(3,),style=3,scale=.67)
        f.fin((-1.54,.18,.21*s),(-2.07,.07,1.17*s),2.36,1.5,.36,petrol,chalk)
        f.fin((-2.39,.05,1.28*s),(-3.87,.37,2.04*s),1.88,.55,.195,chalk,petrol)
        f.fin((-.72,-.37,z),(-1.82,-1.05,1.39*s),1.31,.46,.13,petrol,chalk)
        f.rail((-.28,.08,.39*s),(.40,-.14,.97*s),.102,f.pearl)
        f.rail((.61,.11,.24*s),(1.54,-.124,z),.073,petrol,5)
        f.structure.beam(petrol,(1.3,.133,1.04*s),(3.17,.24,.93*s),.073,.178)
        f.light.beam(f.signal,(1.46,.168,1.04*s),(3.16,.268,.936*s),.025,.039)
        f.light.beam(f.arctic,(4.32,.374,.831*s),(4.91,.56,.697*s),.03)
        f.track(-3.47,-2.61,.25,z,8)
        ladder(f, -.32,1.44,.04,1.261*s,15,AZ*s)
        if not f.low:
            for j in range(3):
                f.detail.block(f.mark,(-2.36+j*.14,-.24,1.455*s),(.066,.35,.033))
                f.light.block(f.amber,(-1.85+j*.12,-.151,1.447*s),(.034,.052,.037))
            f.light.block(f.signal,(4.874,.49,.69*s),(.134,.151,.252))


def plover(f):
    """Folding sail telemetry ship. Its twin fins lean toward the bow."""
    f.skin([(-4.18,-.1,0,.34,.51),(-3.66,-.05,0,.59,.64),
            (-2.6,.055,0,.69,.73),(-1.66,.063,0,.67,.76),
            (-.64,.04,0,.54,.655),(.72,.015,0,.408,.552),
            (1.94,.061,0,.336,.419),(2.86,.14,0,.291,.383),
            (4.22,.315,0,.201,.278),(4.95,.54,0,.087,.154)],
           f.snow,style=2,stripes=(2,6),edge=.49)
    f.duct(-4.95,-.11,0,.587,1.66,tone=f.pearl)
    f.skin([(-3.55,-.24,0,.125,.39),(-2.91,-.62,0,.31,.61),
            (-1.72,-.73,0,.304,.45),(-.68,-.58,0,.169,.345),
            (1.02,-.41,0,.121,.295),(2.63,-.19,0,.126,.20),
            (3.94,.173,0,.102,.128)],ortho,style=3,edge=.75,stripes=(1,))
    f.bridge(.206,.432,0,.729,3,chalk)
    f.track(-1.26,-.32,.632,0,9)
    f.light.beam(f.signal,(3.21,.48,0),(4.88,.641,0),.028,.061)
    f.mast(.04,.821,.037,.429,.62)
    f.fin((-2.03,-.64,0),(-3.75,-2.16,0),2.18,.58,.208,ortho,f.pearl)
    f.structure.beam(f.silver,(-4.05,-2.158,0),(-3.51,-2.16,0),.094,.172)
    f.light.block(f.signal,(-3.471,-2.16,0),(.05,.08,.134))
    for s in (-1,1):
        z = s*1.05
        # Deep notch between the long vanes. The leading section bends
        # inward at the elbow, with an exposed bus between the segments.
        foot = (-2.41,.32,.55*s)
        elbow = (-1.17,2.71,1.53*s)
        tip = (.69,3.54,1.15*s)
        f.fin(foot,elbow,2.64,1.25,.333,f.snow,ortho)
        f.fin(elbow,tip,1.25,.205,.23,ortho,f.snow)
        f.rail((-2.55,.46,.572*s),(-1.49,2.67,1.555*s),.108,f.pearl,10)
        f.structure.block(ortho,elbow,(.417,.213,.267))
        f.light.beam(f.signal,(-1.19,2.774,1.637*s),(.653,3.564,1.172*s),.051)
        f.light.beam(f.arctic,(-2.18,.82,.925*s),(-1.57,2.159,1.475*s),.044)
        f.fin((-1.6,-.24,.31*s),(-2.16,-.27,z),2.51,2.18,.353,f.pearl)
        f.skin([(-3.966,-.421,z,.239,.271),(-3.214,-.35,z,.343,.302),
                (-2.07,-.296,z,.331,.341),(-.76,-.175,z,.238,.247),
                (.34,-.145,.931*s,.151,.176),(1.63,-.027,.719*s,.086,.079)],
               ortho,style=3,stripes=(1,),scale=.85)
        f.duct(-4.46,-.403,z,.326,1.53,tone=f.pearl)
        f.fin((-1.19,-.28,1.229*s),(-2.72,-.867,2.53*s),2.23,.247,.14,chalk,ortho)
        f.rail((-.83,-.13,z),(.28,-.156,s*.39),.102,ortho)
        f.wheel(-1.48,-.245,1.392*s,.243,.074,axis=2,segments=9,tone=f.pearl)
        f.track(-3.49,-2.42,-.001,z,11)
        f.light.beam(f.signal,(.35,-.101,1.087*s),(1.521,-.025,.792*s),.026)
        f.skin([(.87,.05,.398*s,.099,.117),(1.76,.094,.486*s,.16,.122),
                (2.99,.301,.391*s,.098,.109),(4.061,.671,.288*s,.038,.063)],
               ortho,scale=.64,style=1,stripes=(0,))
        ladder(f,.65,1.88,.131,.503*s,14,AZ*s)
        if not f.low:
            f.light.block(f.amber,(-1.159,2.72,s*1.665),(.287,.061,.026))
            for j in range(4):
                a = j*.15
                f.detail.block(f.mark,(-2.97+a,-.351,1.38*s),(.043,.324,.039))


def judiciary_arch(f, side):
    """Broad segmented cradle, open above the bridge and beneath the keel."""
    x = -.874
    n = 8 if f.low else 30
    start,stop = ((.31, tau*.5-.505) if side>0 else (tau*.5+.505,tau-.31))
    f.structure.barrel(carbon,(0,0),x-.34,x+.32,2.25,2.64,start,stop,n)
    f.shell.barrel(f.brass,(0,0),x+.28,x+.35,2.231,2.305,start,stop,n)
    f.light.barrel(f.signal,(0,0),x+.336,x+.385,2.335,2.393,start+.025,stop-.025,n)
    f.light.barrel(f.signal,(0,0),x-.38,x-.343,2.251,2.318,start+.018,stop-.018,n)
    for i in range(8):
        step = (stop-start)/8.
        a,b = start+step*i, start+step*(i+1)
        color = (linen, linen, f.mark, f.pearl, f.pearl, f.mark, linen, linen)[i]
        n = 2 if f.low else 6
        f.shell.barrel(color,(0,0),x-.407,x+.46,2.419,2.69,a+.009,b-.009,n)
        v = .5*(a+b)
        r = AY*cos(v)+AZ*sin(v)
        t = AX.cross(r)
        p = AX*x
        if i in (0,7):
            f.structure.block(gunmetal,p+2.69*r,(.58,.14,.38),(AX,r,t))
            f.light.block(f.amber,p+2.773*r,(.14,.036,.25),(AX,r,t))
        if f.low:
            continue
        f.detail.barrel(umber,(0,0),x-.28,x-.216,2.684,2.72,a+.01,b-.01,n)
        f.detail.barrel(carbon,(0,0),x+.21,x+.29,2.687,2.703,a+.02,b-.02,n)
        f.detail.block(gunmetal,p+2.695*r,(.33,.051,.478),(AX,r,t))
        for j in range(5):
            shift = t*(.083*(j-2))
            f.detail.block(f.silver,p+2.721*r+shift,(.26,.047,.039),(AX,r,t))
            f.light.block(f.arctic if j<4 else f.amber,p+.468*AX+2.55*r+shift,
                          (.02,.048,.042),(AX,r,t))


def meridian(f):
    """A long command ship through an interrupted ring of service decks."""
    f.skin([(-4.14,.09,0,.441,.73),(-3.76,.06,0,.696,.92),
            (-2.82,.107,0,.841,1.063),(-1.54,.15,0,.852,1.135),
            (-.464,.083,0,.71,.996),(.48,.025,0,.726,.906),
            (1.29,.016,0,.642,.85),(2.66,-.165,0,.601,.734),
            (3.85,-.206,0,.493,.631),(4.91,-.285,0,.284,.43)],
           gunmetal,style=3,edge=.73,stripes=(1,7))
    f.skin([(-2.55,.6,0,.21,.67),(-2.12,.91,0,.36,.605),
            (-1.17,.96,0,.395,.636),(-.37,.791,0,.309,.545),
            (1.66,.614,0,.157,.292),(3.614,.201,0,.106,.163)],
           linen,style=1,edge=.68,stripes=(2,))
    f.skin([(-3.83,-.31,0,.145,.565),(-2.61,-.712,0,.278,.642),
            (-1.9,-.758,0,.325,.67),(.962,-.867,0,.384,.605),
            (2.851,-.784,0,.332,.464),(4.636,-.542,0,.175,.237)],
           carbon,style=2,stripes=(1,3))
    f.duct(-4.97,.097,0,.645,1.58,tone=f.pearl)
    f.bridge(-1.38,1.302,0,.897,4,linen)
    f.mast(-1.888,1.759,.05,.953,.83)
    f.track(-3.65,-2.56,.956,0,12)
    f.track(.84,2.11,.684,0,12)
    f.wheel(-2.746,1.01,0,.411,.089,axis=1,segments=17,tone=f.snow)
    for s in (-1,1):
        # Rigid truss carries both the ring and the lateral ferry hangars.
        judiciary_arch(f,s)
        f.fin((-1.832,.01,.677*s),(-1.293,.062,2.37*s),3.693,1.42,.59,linen,gunmetal)
        f.rail((-1.82,.773,.811*s),(-.923,1.701,1.707*s),.158,f.silver)
        f.rail((-.09,-.48,.57*s),(-.922,-1.437,1.874*s),.136,gunmetal)
        f.skin([(-3.383,.11,1.33*s,.342,.309),(-2.926,.169,1.347*s,.562,.46),
                (-1.733,.256,1.436*s,.643,.513),(-.626,.241,1.491*s,.579,.453),
                (.384,.204,1.438*s,.468,.431),(1.628,.116,1.32*s,.424,.321),
                (2.63,-.081,1.191*s,.331,.263),(4.386,-.312,.951*s,.139,.187)],
               linen,style=1,stripes=(0,4),edge=.68)
        f.duct(-4.126,.127,1.345*s,.498,1.581,tone=gunmetal)
        f.duct(-4.526,-.446,.713*s,.347,1.311,tone=gunmetal)
        f.skin([(-3.851,-.404,.73*s,.263,.263),(-3.3,-.58,.796*s,.414,.336),
                (-2.625,-.604,1.086*s,.381,.39),(-1.211,-.707,1.154*s,.265,.258),
                (.117,-.491,.879*s,.193,.204)],f.pearl,style=2,stripes=(2,))
        f.fin((1.34,.067,.61*s),(1.86,-.106,1.31*s),2.749,1.633,.35,gunmetal,f.pearl)
        f.fin((-2.777,.41,1.435*s),(-3.687,1.673,1.983*s),1.379,.38,.191,gunmetal,f.snow)
        f.light.beam(f.signal,(.341,-.332,1.462*s),(2.358,-.366,1.21*s),.069,.09)
        f.light.beam(f.signal,(2.639,.012,1.455*s),(4.302,-.275,1.128*s),.044)
        f.light.beam(f.arctic,(2.988,.317,.458*s),(4.922,-.061,.302*s),.035)
        f.track(-2.6,-1.73,.863,1.429*s,9)
        f.track(.54,1.593,.627,1.32*s,11)
        f.mast(-1.965,.802,1.32*s,.559,.69)
        ladder(f,-1.907,-.471,.335,1.947*s,16,AZ*s)
        ladder(f,-2.02,.791,-1.123,.26*s,22,-AY)
        ladder(f,1.11,2.91,.188,.784*s,18,AZ*s)
        if not f.low:
            for j in range(8):
                p = V((-2.38+.328*j,-1.083,.441*s))
                f.detail.block(f.slate,p,(.246,.182,.258))
                f.light.block(f.amber if j==0 else f.signal,p+AZ*.128*s,(.084,.037,.024))
            for j in range(3):
                p = V((4.857,-.28+j*.078,.13*s))
                f.light.block(f.signal,p,(.135,.027,.179))
