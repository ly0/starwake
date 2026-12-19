"""Starwake's six purpose-built repair ships. Hull IDs are pilot classes.
Each pressure section is lofted in its local axes, with a separate rigid
optical assembly carried at every pivot. X is bow and Y is dorsal.
"""

from math import cos, sin, pi, tau

from citadelworks import Foundry, sided
from refocusing import arrays
from streamform import V, X, Y, Z, halo, aperture

# Deep void, alloy, brushed metal, ceramics, enamel, trim, windows, guides.
PAINT = [
    (0x1A1924,0x392D31,0x675657,0xB5986A,0xF8EBC7,0xDB9846,0xFFCE83,0x88EFEB),
    (0x100F19,0x302B2E,0x6E5C53,0x904737,0xDCB989,0xBB7347,0xFFBE63,0x6FE4FE),
    (0x081326,0x102D35,0x346C6C,0x539A86,0xCDDDC0,0xA2924D,0xFFD798,0x49FFE4),
    (0x0B101F,0x162336,0x304760,0x537394,0xD0E3E5,0x39688E,0xFFC079,0xB7F4FF),
    (0x150F1A,0x311921,0x5F383C,0x792635,0xE7B268,0xD47F4E,0xFFC989,0xFF897B),
    (0x0B1324,0x202939,0x3F5169,0x90A1BC,0xE1EEFA,0x6968A8,0xFFD4B4,0x92DEFF),
]
BEAMS = [0x5DF6ED,0x79F9EF,0x6AF9CA,0x84F8FF,0x80FFD9,0x96FFFF]


def auxiliary(f):
    index=f.k-180
    d=Foundry(f,PAINT[index])
    d.revision=index
    d.relay=d.layer("08E  Surgical conveyors")
    d.cowl=d.layer("08F  Folded field shrouds")
    d.spectrum=BEAMS[index]
    seats=(lantern,splicer,willow,meridian,basilica,calving)[index](d)
    arrays(d,seats,d.spectrum)


def ribbon(d, rows, side=1, tint=None, power=0.72, roll=0, lamps=True, decks=6, axis=(X,Y,Z)):
    """A tapered double skin sheltering one eroded service trench."""
    data=[(x,y,side*z,a,b,roll*side*(i/(len(rows)-1)-0.46)) for i,(x,y,z,a,b) in enumerate(rows)]
    body=d.form(data,d.iron,power,axis,n=26,m=22,out=d.cowl)
    for h in (-1,1):
        lo,hi=sided(h,0.016,1.279)
        d.leaf(body,tint or d.base,0.036,0.947,lo,hi,1.074,0.949,23,9,skew=0.057*h,taper=0.145,arch=0.068)
        d.leaf(body,d.slate,0.019,0.904,*sided(h,1.829,3.101),1.071,0.977,23,7,skew=-0.031*h,taper=0.134)
        d.leaf(body,d.lip,0.082,0.953,*sided(h,1.31,1.42),1.119,0.961,16,3)
        d.leaf(body,d.pale,0.751,0.968,*sided(h,0.09,1.07),1.114,1.033,10,5,skew=-0.031*h)
        if lamps:
            d.panes(body,1.564*h,0.092,0.138,0.722,32,1.061)
        d.run(body,d.spectrum,0.29,0.873,h*1.719,0.037,1.085,20,True,low=True)
        if d.low:
            continue
        for i in range(decks):
            t=0.081+i*0.646/decks
            d.leaf(body,d.pale if i==0 else d.lip if i%3==1 else d.slate,
                   t,t+0.341/decks,*sided(h,2.17,3.018),1.119,1.015,5,4,skew=0.033*h,arch=0.024)
            d.run(body,d.lip,t,t+0.251/decks,0.114*h,0.046,1.122,5)
            d.leaf(body,d.iron,t+0.506/decks,t+0.556/decks,
                   *sided(h,0.121,1.077),1.107,1.012,2,5,skew=0.056*h,arch=0.031)
        d.louvres(body,0.232,0.477,*sided(h,1.885,2.162),9,d.slate,1.125,1.033,skew=0.037*h)
        d.run(body,d.ice,0.692,0.842,0.191*h,0.028,1.129,12,True)
    return body


def oculus(d,point,r,axes=(Y,Z),hue=None,n=8,gap=0.012,wh=0.123):
    # Aperture has a real opening visible to cameras on either side.
    p=V(point)
    u,v=axes
    f=u.cross(v).normalized()
    halo(d.relay,d.iron,p,axes,r,(wh,wh*1.26),n=20 if d.low else 63,m=4 if d.low else 10,e=0.62)
    for sign in (-1,1):
        halo(d.light,hue or d.spectrum,p+f*(sign*wh*0.71),axes,r-wh*0.894,(wh*0.119,wh*0.20),
             n=20 if d.low else 63,m=4 if d.low else 6)
    if d.low:
        return
    for sign in (-1,1):
        halo(d.relay,d.lip,p+f*(sign*wh*1.25),axes,r-wh*0.419,(wh*0.163,wh*0.128),n=64,m=6)
    for i in range(n):
        a=2*pi*i/n
        shape=lambda t:(1+0.21*sin(pi*t),0.83+0.22*sin(pi*t),0.034*sin(pi*t),0.023*cos(t*pi))
        halo(d.cowl,d.pale if i%5==0 else d.base,p,axes,r+wh*0.823,
             (wh*0.662,wh*1.406),a+gap,tau/n-gap*2,8,8,0.57,shape)
        halo(d.relay,d.slate,p,axes,r+wh*1.638,
             (wh*0.144,wh*0.802),a+gap*1.4,tau/n-gap*3,7,5,0.47)
        for j in (-1,1):
            halo(d.light,d.warm if i%3==0 else d.ice,p+f*(j*wh*1.47),axes,r+wh*0.919,
                 (0.009,0.015),a+gap*1.98,tau/(n*2.7),4,4)


def clinic(d,p,xlen,r,tilt=0.04,windows=19):
    """Long ward barrel, with outer thermal shield and docking collar."""
    x,y,z=p
    c=d.form([
        (x,y,z,r*0.79,r*0.813),(x+0.092*xlen,y,z,r*1.072,r),
        (x+0.513*xlen,y+tilt*.36,z,r*1.14,r*1.067),(x+0.866*xlen,y+tilt,z,r,r*0.963),
        (x+xlen,y+tilt,z,r*0.616,r*0.68),
    ],d.slate,0.91,n=21,m=20,out=d.relay)
    for side in (-1,1):
        d.leaf(c,d.base,0.056,0.934,*sided(side,0.079,1.177),1.134,0.97,13,6)
        d.panes(c,side*1.494,.124,.09,.881,windows,1.071)
        d.leaf(c,d.pale,.11,.889,*sided(side,1.879,2.998),1.123,.978,13,6)
        d.run(c,d.spectrum,.113,.873,1.748*side,.052,1.143,12,True,low=True)
    if not d.low:
        for i,x in enumerate((.044,.201,.231,.533,.774,.891)):
            d.leaf(c,d.lip if i%2 else d.iron,x,x+.023,0,tau,1.168,1.075,2,22)
        d.run(c,d.ice,.312,.634,.012,.044,1.153,16,True)
    return c


def lantern(d):
    # The long ivory shell carries a horizontal arc of medical bays.
    # Two slender prongs protect the evacuated space around the forward eye.
    d.carapace([
        (-4.319,0,0,.661,.632),(-3.483,.017,0,.989,1.029),(-2.585,.047,0,1.093,.948),
        (-1.298,.123,0,.946,.837),(-.325,.179,0,.785,.736),(.863,.102,0,.671,.532),
        (1.687,.085,0,.482,.451),(2.763,.167,0,.212,.217),(3.362,.16,0,.12,.116),
    ],.829,plates=6,twist=.09)
    d.engine(-5.121,.18,0,.588,3.231)
    for h in (-1,1):
        d.engine(-4.85,-.406,.578*h,.332,2.41,drift=(.137,-.178*h),colour=d.pale)
        d.engine(-4.363,.359,1.037*h,.284,2.23,drift=(.154,-.439*h))
        ribbon(d,[
            (-3.901,.442,.53,.146,.19),(-2.549,.499,1.075,.444,.35),(-1.031,.511,1.043,.373,.29),
            (.383,.49,.773,.248,.203),(1.951,.348,.631,.191,.196),(3.89,.257,.466,.192,.144),
            (4.749,.21,.225,.118,.107),(5.078,.177,.063,.046,.026)
        ],h,d.pale,.745,.78)
        d.neck((.477,.14,.34*h),(1.729,.296,.679*h),.106,.162,d.lip,ribs=6)
        clinic(d,(-3.437,-.426,1.107*h),2.976,.283,.214,32)
        d.neck((-2.593,-.501,.386*h),(-2.086,-.35,1.126*h),.143)
        d.neck((-1.072,-.343,.573*h),(-.921,-.28,1.085*h),.085)
    ribbon(d,[(-2.9,.691,0,.277,.359),(-2,1.031,0,.31,.329),(-.66,1.135,0,.209,.227),
              (1.51,.741,0,.072,.14),(2.781,.533,0,.021,.052)],1,d.base,.824)
    d.bridgehouse((-.793,1.231,0),.841,.5)
    oculus(d,(3.107,.187,0),.545,(Y,Z),n=9,wh=.084)
    d.lens(3.121,.141,0,.284,d.spectrum,4)
    d.prow([(-3.366,-.637,0,.24,.326),(-2.221,-1.072,0,.414,.38),(-1.028,-1.163,0,.324,.269),
            (1.499,-.649,0,.172,.185),(3.735,-.173,0,.043,.096)],edge=d.pale)
    return [(53,-1.392,2.176,.382,71),(129,-1.253,1.78,.362,67)]


def splicer(d):
    # A broad stern collar with three eccentric engines. The non-centred
    # repair dock sits between a cantilever and the heavy forward keel.
    d.carapace([
        (-4.315,.054,-.056,.792,.827),(-3.565,.112,-.067,1.055,1.184),
        (-2.621,.044,-.103,1.071,1.017),(-1.726,.062,-.192,.881,.883),
        (-.828,.082,-.153,.569,.537),(.164,.021,-.317,.42,.411),
        (1.764,-.113,-.292,.43,.366),(3.073,-.189,-.027,.491,.512),
        (3.594,-.23,.01,.388,.439)
    ],.564,plates=8,skew=.058,split=.712)
    for s in (-1,1):
        d.engine(-5.241,.327,.667*s,.512,3.87,drift=(-.18,-.336*s),colour=d.base)
        d.engine(-4.877,-.567,.837*s,.363,2.159,drift=(.062,-.199*s),colour=d.pale)
        d.engine(-3.877,1.26,.358*s,.244,2.293,drift=(-.411,-.132*s),colour=d.slate)
    d.engine(-5.139,-.819,0,.447,3.141,drift=(.22,.008),colour=d.slate)
    oculus(d,(-2.85,.102,0),1.584,n=20,hue=d.warm,wh=.148)
    d.induction(-2.345,.102,0,1.398,d.spectrum,depth=.089,sections=13)
    # Compressed spine underneath the bay, with two pipes visible through
    # the open truss work. Carry its load to the stern rather than the dish.
    ribbon(d,[
        (-3.798,-.534,0,.484,.586),(-2.393,-.869,0,.419,.716),
        (-1.249,-1.041,0,.257,.524),(1.744,-1.044,0,.178,.397),
        (3.074,-.819,.01,.263,.571),(4.152,-.269,.024,.297,.47),
        (4.643,-.194,.016,.156,.343)
    ],tint=d.base,power=.387,lamps=False,decks=11)
    for s in (-1,1):
        d.neck((-1.754,-.988,.334*s),(2.89,-.927,.313*s),.133,.161,d.slate,ribs=13)
        for i in range(6):
            x=-1.478+.69*i
            d.neck((x,-.952,.293*s),(x+.281,-.252,.381*s),.055,.059,d.lip,ribs=3)
        clinic(d,(-1.711,-.623,.578*s),3.792,.143,.081,24)
    # The port side is occupied by an elongated surgical block. The
    # starboard side has a large open recess and a reach arm.
    ribbon(d,[(-3.112,.284,1.017,.447,.49),(-2.337,.131,1.33,.503,.454),
              (-.833,.121,1.036,.413,.322),(1.792,.212,.952,.394,.363),
              (3.245,.184,.802,.52,.372),(3.993,-.119,.551,.421,.382),
              (4.733,-.137,.449,.131,.242)],-1,d.slate,.464,.12,decks=7)
    clinic(d,(-1.843,.309,-1.352),3.984,.208,.029,42)
    clinic(d,(-1.512,-.197,-1.24),3.368,.163,-.016,29)
    for i in range(3):
        x=-1.728+i*1.72
        d.neck((x,.152,-.043),(x+.263,.208,-1.08),.172,.231,d.base,ribs=6)
    ribbon(d,[(-3.025,.033,.89,.321,.42),(-2.229,.438,1.207,.334,.383),
              (-1.041,.617,1.332,.179,.228),(.782,.701,1.312,.165,.189),
              (2.867,.593,1.078,.189,.257),(3.559,.288,.619,.378,.237),
              (4.681,.222,.348,.083,.106)],1,d.base,.518,-.416,False,10)
    d.neck((-1.18,.819,1.172),(2.898,.661,1.139),.078,.084,d.lip,ribs=17)
    for k in (-1,0,1):
        a=V((-1.969,.326+k*.077,1.272))
        b=V((3.37,.108+k*.071,.74))
        d.wire(lambda t:a.lerp(b,t)-Y*(.115*sin(t*pi))+Z*(.21*sin(t*pi)),
               d.ice if k==0 else d.lip,.024 if k!=0 else .012, Y,38,7,k==0,low=k==0)
    ribbon(d,[(2.284,-.147,.052,.201,.252),(3.476,-.083,.04,.719,.718),
              (4.221,.096,.033,.83,.729),(4.621,.364,.034,.756,.668),
              (4.878,.539,.027,.53,.42)],1,d.base,.493,-.09,decks=4)
    d.bridgehouse((4.049,.799,-.055),.776,.68)
    d.lens(4.838,.548,0,.401,d.ice,4)
    return [(39,-1.172,1.911,.334,58),(138,-.725,1.633,.327,82)]


def willow(d):
    # The ward and fore keel unfurl from a single vertical shoot. Flanking
    # leaves bow away from the centre, opening an hourglass-shaped window.
    hull=d.carapace([
        (-4.347,.025,0,.52,.544),(-3.276,.067,0,.714,.864),
        (-1.967,-.012,0,.829,1.046),(-1.097,.037,0,.652,.927),(-.161,.17,0,.587,.782),
        (.97,.292,0,.774,.622),(2.331,.284,0,.848,.541),(3.331,.368,0,.801,.384),
        (4.011,.648,0,.553,.302),(4.939,1.322,0,.056,.078),
    ],.929,plates=5,skew=.071,twist=.157)
    d.engine(-5.13,.19,0,.564,3.211,drift=(-.141,0),colour=d.pale)
    for h in (-1,1):
        d.engine(-4.561,-.121,.929*h,.405,2.98,drift=(.031,-.42*h),colour=d.base)
        d.engine(-3.742,-.537,1.622*h,.241,1.986,drift=(.145,-.547*h),colour=d.slate)
        d.neck((-2.891,-.441,1.513*h),(-1.548,.016,.326*h),.223,.337,d.base,ribs=7)
        ribbon(d,[
            (-4.073,.066,.77,.194,.321),(-3.434,.343,1.138,.286,.563),
            (-2.532,.546,1.468,.202,.631),(-1.42,.393,1.597,.157,.686),
            (.284,.091,1.456,.134,.381),(2.236,-.217,1.131,.153,.29),
            (3.045,-.061,.609,.212,.237),(3.515,.437,.295,.148,.151),
            (3.905,1.137,.257,.034,.044)
        ],h,d.base,.922,-1.092,decks=9)
        ribbon(d,[
            (-3.052,.048,.521,.19,.377),(-2.224,-.217,.851,.248,.337),
            (-1.101,-.552,1.172,.171,.296),(1.232,-.693,1.053,.134,.28),
            (2.217,-.593,.836,.138,.248),(2.891,-.272,.208,.113,.126)
        ],h,d.pale,.812,.616,False,5)
        d.neck((1.43,-.781,1.018*h),(2.94,-.213,.26*h),.105,.115,d.lip,ribs=7)
        clinic(d,(-2.867,-.493,1.113*h),1.931,.18,-.074,19)
        # Conformal gilt veins terminate in warm service pods.
        for j in range(3):
            angle=.459+.36*j
            d.wire(lambda t:hull.point(.387+.503*t,h*(angle+.301*sin(pi*t)),1.131),
                   d.lip if j!=1 else d.ice,.011 if j==1 else .018,X,35,5,j==1)
    ribbon(d,[(-3.935,.147,0,.283,.439),(-2.461,.922,0,.352,.458),(-1.419,1.181,0,.353,.301),
              (.781,1.09,0,.184,.168),(2.653,1.301,0,.112,.147),(4.182,1.677,0,.024,.043)],
           tint=d.pale,power=.84,roll=.278,decks=8)
    d.bridgehouse((-1.479,1.384,0),.684,.623)
    oculus(d,(1.953,-.201,0),.78,(X,Z),n=10,wh=.119)
    ribbon(d,[(-3.711,-.343,0,.271,.259),(-2.171,-.586,0,.279,.421),(-.541,-.843,0,.283,.27),
              (.828,-1.232,0,.343,.184),(2.112,-1.52,0,.251,.162),(3.374,-1.319,0,.041,.061)],
           tint=d.slate,power=.859,decks=7)
    return [(25,-1.149,1.822,.319,62),(92,-.921,1.467,.326,81),(149,-1.248,1.82,.352,64)]


def meridian(d):
    # Two stepped pressure bodies terminate in unequal chisels. The open
    # forward gap frames a suspended coolant drum and its recovery locks.
    for h in (-1,1):
        tip=5.301 if h<0 else 4.468
        d.carapace([
            (-4.232,.067,.79*h,.586,.484),(-3.444,.164,.92*h,.672,.642),
            (-2.135,.167,1.093*h,.775,.686),(-1.12,.081,1.203*h,.621,.55),
            (.38,.082,1.266*h,.453,.427),(1.764,-.101,1.176*h,.36,.346),
            (3.737,-.039,.903*h,.439,.421),(tip-.146,.178,.758*h,.302,.358),
            (tip,.277,.634*h,.122,.194)
        ],.439,d.base if h<0 else d.slate,plates=5,skew=.039,detailed=False)
        d.engine(-5.148,.013,.904*h,.603,3.41,drift=(.177,.29*h),colour=d.pale)
        d.engine(-4.436,.156,1.693*h,.271,2.171,drift=(.117,-.358*h))
        ribbon(d,[
            (-3.718,.343,1.153,.249,.44),(-2.247,.714,1.097,.317,.653),
            (-.187,.683,1.344,.135,.488),(1.636,.287,1.38,.161,.344),
            (tip-.625,.388,.996,.212,.492),(tip+.123,.377,.658,.066,.294),
        ],h,d.pale,.379,.067,decks=6)
        ribbon(d,[(-2.273,-.338,.952,.344,.384),(-1.872,-.773,1.088,.172,.473),
                  (-.333,-.713,1.113,.208,.363),(1.591,-.539,1.193,.143,.319),
                  (tip-.794,-.294,.74,.103,.17)],h,d.slate,.447,-.061,False,3)
        clinic(d,(-1.539,-.026,1.718*h),2.684,.211,.03,28)
        d.neck((-2.594,.003,.037*h),(-2.124,.099,1.29*h),.372,.593,d.slate,ribs=6)
        d.neck((-2.049,.001,.117*h),(-1.482,.137,1.172*h),.254,.29,d.lip,ribs=5)
        d.neck((.319,-.12,.178*h),(-.136,.159,1.192*h),.186,.239,d.slate,ribs=5)
        for j in range(2):
            a=V((-.369,.062-.12*j,.154*h))
            b=V((1.371,-.086-.12*j,1.037*h))
            d.wire(lambda t:a.lerp(b,t)-Y*(.165*sin(t*pi)),d.ice if j else d.lip,.031 if not j else .012,
                   Y,20,6,j==1,low=True)
    ribbon(d,[(-3.731,.098,0,.512,.747),(-2.87,.174,0,.737,.942),(-1.583,.121,0,.61,.868),
              (-.386,.038,0,.38,.581),(.613,-.214,0,.296,.398),(1.402,-.24,0,.171,.194)],
           tint=d.base,power=.49,decks=4)
    d.engine(-4.474,.264,0,.321,2.109)
    d.bridgehouse((-2.287,.756,0),.961,.322)
    oculus(d,(1.379,-.241,0),.477,n=8,wh=.091)
    d.lens(1.361,-.241,0,.343,d.spectrum,5)
    return [(14,-1.821,1.821,.353,78),(159,-1.46,2.043,.335,73)]


def basilica(d):
    # A rescue beacon with a split, swept keel and vertical resonator.
    # Spires carry a chain of open galleries between their pressure sheaths.
    d.carapace([
        (-4.329,.09,0,.787,.898),(-3.238,.057,0,1.072,.963),
        (-1.916,.024,0,1.182,.889),(-.304,.021,0,1.105,.773),
        (1.227,.044,0,.832,.594),(2.977,.119,0,.514,.455),(4.223,.21,0,.303,.281),
        (5.14,.32,0,.053,.071)
    ],.611,d.base,plates=8,twist=.107,split=.819)
    for v in (-1,1):
        d.engine(-4.99,.571*v,0,.463,2.8,drift=(.191*v,0),colour=d.lip)
        for h in (-1,1):
            d.engine(-4.586,.342*v,.743*h,.318,2.31,drift=(.121*v,-.224*h))
    for v in (-1,1):
        scale=1 if v>0 else .771
        # Sweep the axial sections up the mast, rather than bending a
        # flat panel. Separate inner and outer edges carry machinery.
        u=Y*v
        cross=X*(-v)
        tower=d.carapace([
            (.36,-.248*v,0,1.52,.651),(.886,.039*v,0,1.614,.622),
            (1.716,.03*v,0,1.051,.425),(2.158,.335*v,0,.613,.312),
            (2.963*scale+.393,.831*v,0,.331,.147),
            (3.344*scale+.493,1.617*v,0,.078,.058)
        ],.822,d.base,plates=6,skew=-.051,detailed=False,frame=(u,cross,Z),base=(-1.653,0,0))
        for h in (-1,1):
            d.panes(tower,h*1.165,.069,.281,.775,31,1.104)
            d.run(tower,d.warm,.076,.941,h*2.946,.047,1.124,31,True,low=True)
        ribbon(d,[
            (-3.381,.397*v,0,.414,.337),(-2.764,1.119*v,0,.29,.274),
            (-2.237,2.339*v,0,.308,.232),(-2.183,2.473*v,0,.141,.131)
        ],tint=d.lip,power=.599,lamps=False,decks=5)
        for k in range(2):
            r=.42 if k==0 else .288
            alt=(1.907+.681*k)*v*scale
            oculus(d,(-.873-.119*k,alt,0),r,(X,Z),d.warm,n=7,wh=.072)
            d.neck((-1.937-.21*k,alt,0),(-1.187-.121*k,alt,0),.076,.134,d.lip,ribs=5)
    for h in (-1,1):
        ribbon(d,[
            (-3.618,.467,.341,.273,.291),(-2.534,.87,.89,.451,.344),
            (-.764,.864,.824,.324,.243),(.619,.926,.747,.206,.193),
            (2.451,1.146,.491,.112,.128),(3.243,1.251,.392,.035,.054)
        ],h,d.pale,.727,.413,True,6)
        clinic(d,(-3.498,-.302,.92*h),2.33,.242,.191,24)
        d.neck((-2.301,-.641,.259*h),(-2.402,-.26,.896*h),.146,.226,d.base)
    d.bridgehouse((.891,.694,0),.662,.71)
    d.induction(2.197,.037,0,.892,d.warm,depth=.136,sections=17)
    oculus(d,(2.618,.09,0),.688,hue=d.spectrum,n=9,wh=.093)
    return [(67,-.736,1.956,.387,73),(108,-.541,1.931,.361,71)]


def calving(d):
    # A pale swept delta with a low centre of mass, an exposed layered
    # underworks and a stack of off-axis flight-control decks.
    d.carapace([
        (-4.416,-.127,0,.463,1.196),(-3.351,.026,0,.644,1.554),
        (-2.34,.183,0,.784,1.337),(-1.329,.283,0,.812,.948),
        (.537,.293,0,.646,.749),(1.998,.219,0,.523,.784),
        (3.413,.024,0,.713,.941),(4.463,-.231,0,.571,.706),
        (5.11,-.513,0,.21,.48)
    ],.518,plates=6,skew=-.033,split=.521,twist=.169)
    for h in (-1,1):
        d.engine(-5.166,-.036,.473*h,.384,3.431,drift=(.218,-.14*h),colour=d.slate)
        d.engine(-4.996,-.136,1.348*h,.353,2.674,drift=(.251,-.172*h))
        d.engine(-4.292,-.218,2.107*h,.219,2.537,drift=(.152,-.326*h),colour=d.pale)
        ribbon(d,[
            (-4.447,.07,1.19,.17,.391),(-3.962,.179,1.693,.266,.926),
            (-3.074,.316,1.775,.251,1.361),(-2.736,.342,1.608,.222,1.182),
            (-1.614,.343,1.387,.214,.736),(.167,.412,.868,.154,.652),
            (2.111,.169,.63,.151,.474),(4.076,-.061,.51,.09,.133)
        ],h,d.pale,.497,-.297,True,11)
        ribbon(d,[
            (-4.413,-.184,1.133,.183,.321),(-3.732,-.411,1.716,.261,.99),
            (-3.226,-.458,1.866,.169,1.189),(-2.293,-.444,1.63,.158,.87),
            (-.531,-.473,.876,.139,.412),(1.612,-.459,.524,.089,.143),
        ],h,d.slate,.42,.133,False,8)
        ribbon(d,[
            (-1.877,.194,.621,.354,.473),(-.741,.612,.604,.286,.297),
            (.918,.853,.492,.237,.268),(2.173,.738,.614,.178,.33),
            (3.946,.129,.719,.128,.369),(4.892,-.313,.651,.048,.131),
        ],h,d.pale,.397,.431,False,7)
        for i in range(3):
            z=(.82+.513*i)*h
            clinic(d,(-3.977+i*.22,-.128,z),3.969-i*.673,.17,.124,22)
        d.neck((-3.871,.092,.118*h),(-3.167,.133,2.774*h),.203,.273,d.base,ribs=8)
        d.neck((-2.876,.071,.701*h),(-2.67,-.153,2.321*h),.12,.156,d.slate,ribs=7)
    d.bridgehouse((-1.066,.955,-.202),.97,.684)
    ribbon(d,[(-3.771,.219,.051,.328,.447),(-2.926,.718,.177,.319,.142),
              (-2.121,1.119,.301,.491,.179),(-1.787,1.418,.421,.124,.089),
              (-1.494,1.547,.483,.051,.043)],1,d.pale,.471,.31,decks=6)
    ribbon(d,[(.003,-.067,0,.342,.637),(1.473,-.483,0,.324,.541),
              (2.038,-.845,0,.281,.417),(2.923,-1.232,0,.239,.346),
              (3.94,-1.31,0,.079,.239)],1,d.slate,.48,.039,decks=4)
    return [(36,-.313,1.848,.292,71),(98,-.389,1.679,.309,70),(151,-.606,1.683,.321,62)]
