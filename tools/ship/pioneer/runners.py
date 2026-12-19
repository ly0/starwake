"""Sealed blockade haulers with discrete cargo runs and field vanes."""
from math import cos, sin, pi
from mathutils import Vector as V
from shipworks import AX,AY,AZ
from streamform import loft, halo, tube
from sections import glow_arc, cluster
from sloops import inlet, cabin


def ribbed(f,x0,x1,y,z,wy,wz,n):
    # Exposed portion of a segmented cylindrical hull. Shielded storage
    # never uses the central spine, which is reserved for the drives.
    span=x1-x0
    f.skin([(x0,y,z,wy*.72,wz*.71),(x0+span*.16,y,z,wy*.91,wz*.938),
            (x1-span*.16,y,z,wy*.947,wz*.961),(x1,y,z,wy*.77,wz*.751)],
           f.alloy,(0,),.894)
    for j in range(n+1):
        x=x0+span*j/n
        scale=.86 if j in (0,n) else 1.
        halo(f.ribs, f.trim if j in (1,n-1) else f.metal, (x,y,z), (AY,AZ),
            (scale*wy,scale*wz), (.067,.042), n=14 if f.far else 32,m=6,e=.479)
        if f.far or j==n:continue
        for side in (-1,1):
            f.ribsAlong(x+.076,x+span/n-.076,y,z+side*(wz-.018),.079,.277,7,f.alloy)
            f.beacon((x+.086,y+.174,z+side*wz),(x+span/n-.102,y+.174,z+side*wz),.016,f.ion)


def falcon(f):
    # Gold ceremonial bridge over two independently insulated holds.
    # A broad elliptic veil is split to clear the main engine chamber.
    f.skin([(-4.317,.007,0,.791,.829),(-3.233,.284,0,.943,1.044),(-1.867,.536,0,.751,.911),
        (.546,.904,0,.586,.855),(2.684,1.181,0,.309,.647),(4.223,1.473,0,.139,.264),
        (4.97,1.496,0,.045,.091)],f.base,(1,3),1.31)
    f.thrust(-4.959,.091,0,.822)
    f.pod(-.224,1.234,0,5.983,.594,.575,f.trim,2,1.022,slope=.251)
    cabin(f,[(-1.037,1.766,0,.157,.328),(-.178,1.883,0,.335,.473),
             (.883,1.864,0,.287,.479),(1.882,1.798,0,.075,.24)],0x112334)
    f.pod(-.248,-.894,0,6.318,.536,.521,f.alloy,1,.959,slope=-.109)
    for s in (-1,1):
        ribbed(f,-2.973,2.953,-.352,s*.993,.834,.739,6)
        f.pod(.576,.323,s*1.034,7.006,.514,.646,f.base,0,1.122,slope=-.134,splay=-s*.517)
        f.pod(-2.563,-.079,s*.963,3.291,.811,.823,f.base,2,1.19)
        f.thrust(-4.523,-.197,s*1.029,.511)
        f.fin((1.871,.419,s*.57),(3.456,-.506,s*1.067),3.882,1.018,.323)
        for k in range(3):
            x=k*1.605-1.245
            f.beam((x,.889,.441*s),(x-.552,.28,1.33*s),.174,f.trim)
        for up in (-1,1):
            track=lambda t:V((1.053-2.728*t, .023+up*1.542*sin(pi*t*.78),s*(1.26+1.581*t)))
            tube(f.plate, f.base, track, (.143,.254),13 if f.far else 31,8,AX)
            tube(f.glow,f.ion,lambda t:track(t)+AX*.252,.019,23,5,AX)
            end=track(1)
            f.beam(end,(-2.427,.161,s*1.203),.162,f.trim)
        inlet(f,2.846,-.1,s*1.564,.306,s)
        if not f.far:
            f.ident(-1.557,.798,s*1.116,23,2,.122)
    glow_arc(f,-2.129,1.953,.226,-1.713,3.426)


def needle(f):
    # High axial stack around a modular cargo backbone, with a ventral
    # bridge and a segmented radiator reaching below the keel.
    f.skin([(-4.364,-.083,0,.72,.798),(-3.686,.105,0,.891,.899),
        (-1.327,.091,0,.591,.458),(1.616,.04,0,.608,.515),(3.282,-.106,0,.743,.648),
        (4.65,-.265,0,.488,.527)],f.alloy,(0,3),1.089)
    cluster(f,-4.983,.05,0,.833,4,.298)
    f.pod(.439,1.101,0,7.518,.678,.841,f.base,1,1.06,slope=.207)
    f.pod(-.91,-1.042,0,5.68,.449,.528,f.alloy,1,.832,slope=-.641)
    ribbed(f,-2.531,1.492,1.863,0,.63,.624,6)
    f.pod(-1.743,2.282,0,4.556,.471,.628,f.trim,1,1.012,slope=.349)
    f.fin((-2.334,2.368,.011),(-3.711,3.897,.021),2.419,.681,.24)
    f.pod(2.529,-.991,0,4.47,.618,.632,f.base,0,.976,slope=.121)
    f.deck(2.011,1.918,.019,.687,4)
    for s in (-1,1):
        ribbed(f,-2.611,2.136,.077,s*.983,.531,.478,6)
        f.pod(-2.558,.073,s*1.091,3.653,.67,.593,f.base,0,1.06,splay=s*.343)
        f.thrust(-4.703,.104,s*1.151,.424)
        f.truss((-3.266,-.716,s*.563),(2.755,-.621,s*.753),.282,15)
        f.truss((-2.673,1.836,s*.722),(2.721,1.591,s*.787),.261,14)
        f.fin((.312,-.458,s*.526),(-1.732,-2.186,s*.986),2.871,1.358,.164)
        for k in range(3):
            x=.445+k*.757
            f.fin((x,1.24,s*.634),(x-.45,1.634,s*1.595),.586,.243,.154,f.alloy)
        f.pod(2.663,-.029,s*.853,3.774,.364,.397,f.trim,3,.946,slope=-.461,splay=-.372*s)
        inlet(f,2.987,-.958,s*.585,.345,s)
        f.beacon((-2.266,-2.171,s*.987),(-1.782,-2.171,s*.987),.044)
        if f.far:continue
        f.ident(1.26,-1.059,s*.574,21,2,.106)
        for j in range(6):
            x=-2.46+j*.51
            tube(f.bits,f.trim,lambda t:V((x-.197*t,.78+1.487*t,s*(.736+.163*sin(pi*t)))),.04,9,5)


def bridge(f):
    # Lateral offset double keel. The paired holds slide into the
    # exposed trough. The broad right-hand dock doubles as an EW shield.
    f.skin([(-4.323,.071,-.181,.859,1.043),(-3.047,.294,-.233,1.263,1.321),
        (-1.38,.315,-.451,1.065,1.005),(.343,.479,-.627,.738,.826),
        (2.534,.544,-.821,.425,.432),(4.64,.512,-.918,.263,.381)],
        f.base,(1,3),1.255)
    cluster(f,-4.985,.127,-.245,.933,5,.284)
    f.pod(-.079,.162,1.711,8.914,.768,.547,f.base,1,1.32,slope=.376)
    f.pod(-.013,-.591,1.396,7.861,.557,.594,f.alloy,3,1.2,slope=-.12)
    f.pod(-.584,-.652,-.975,7.026,.804,.712,f.trim,0,1.07,slope=-.029)
    for s in (-1,1):
        f.thrust(-4.917,s*.325+.101,1.691,.433)
        f.pod(-1.566,.757+s*.296,1.788,4.956,.384,.438,f.trim,1,.927,slope=-.294)
    f.thrust(-4.541,-.814,-.95,.493)
    f.pod(-2.791,.672,.638,3.184,.886,1.066,f.alloy,1,.911)
    f.deck(-2.266,1.729,-.252,1.028,5)
    ribbed(f,-1.607,3.696,-.273,.274,.608,.646,7)
    for j in range(4):
        x=-1.052+j*1.413
        f.truss((x,.053,-1.103),(x-.269,-.118,1.769),.254,5)
        f.beam((x,-.783,-1.217),(x-.146,-.851,1.696),.232,f.metal)
    f.fin((-1.516,.804,1.739),(-3.377,2.451,2.365),3.288,.837,.31)
    f.fin((-1.206,.251,-1.149),(-3.983,1.491,-2.369),3.587,.946,.23,f.alloy)
    f.pod(-2.852,.501,-1.765,3.586,.358,.453,f.base,3,.971,slope=.431,splay=.341)
    f.thrust(-4.849,.696,-1.727,.32)
    f.fin((.213,.551,1.619),(-.816,1.254,3.162),4.613,2.044,.241)
    f.pod(.044,1.216,3.16,6.716,.28,.219,f.alloy,1,1.103,slope=.02)
    f.beacon((-3.167,1.237,3.318),(-1.041,1.237,3.318),.044)
    f.beam((2.378,.587,1.82),(2.959,1.24,3.15),.198)
    f.beam((-2.756,.926,1.82),(-2.959,1.24,3.15),.24)
    if f.far:return
    f.ribsAlong(-1.846,2.041,.659,2.171,.102,.268,25)
    f.ident(.698,.377,2.197,21,3,.131)
    inlet(f,-2.463,.382,2.176,.492,1)

