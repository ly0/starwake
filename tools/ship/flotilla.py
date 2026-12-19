"""Original non-player ships for the Starwake Blender foundry.

All distances are expressed in the same local space as foundry.py.
The real scale is stored with the profile in the game catalog.
"""
from math import sin, cos, tau, pi
from mathutils import Vector as V
from shipworks import AX, AY, AZ

navy = 0x123351
ceramic = 0xDDD8C7
teal = 0x187774
ash = 0x261F23
rust = 0x98331C
auburn = 0x693124
obsidian = 0x151925
titan = 0x5C5262
electrum = 0xCAA466


def osprey(f):
    """A low centreline, stand-off twin nacelles and patrol pennants."""
    f.skin([(-4.28,-.06,0,.34,.58),(-3.57,.02,0,.58,.79),
            (-2.21,.05,0,.68,.76),(-1.48,.07,0,.71,.91),
            (-.73,.02,0,.61,.87),(.75,-.05,0,.48,.79),
            (2.24,-.06,0,.40,.57),(3.37,-.09,0,.32,.42),
            (4.14,-.14,0,.26,.44),(4.90,-.07,0,.11,.20)],
           f.pearl,style=1,stripes=(2,6))
    f.skin([(-3.86,-.46,0,.13,.36),(-2.8,-.67,0,.21,.56),
            (-.2,-.64,0,.16,.49),(2.84,-.43,0,.12,.29),
            (4.44,-.22,0,.04,.13)],navy,style=3)
    f.bridge(-1.33,.636,0,.87,3,f.snow)
    f.duct(-4.94,-.03,0,.551,1.53,tone=navy)
    f.mast(-1.72,.92,-.05,1.09)
    for s in (-1,1):
        z=s*1.37
        f.skin([(-3.69,.015,z,.38,.33),(-2.96,.03,z,.49,.43),
                (-2.22,.06,z,.51,.45),(-1.2,.06,z,.46,.42),
                (.04,-.03,z,.32,.35),(1.24,-.08,1.19*s,.26,.28),
                (2.06,-.09,1.07*s,.17,.16)],f.snow,stripes=(1,4),style=2)
        f.duct(-4.31,0,z,.445,1.52,tone=f.silver)
        f.fin((-1.05,.1,1.18*s),(-3.55,1.54,2.34*s),2.85,.68,.21,ceramic,navy)
        f.fin((-.55,-.14,1.13*s),(-2.62,-.69,2.55*s),2.38,.63,.19,navy,f.snow)
        f.fin((.19,.04,.37*s),(-.48,.12,1.43*s),2.69,1.76,.34,f.pearl)
        f.rail((-3.08,.03,.62*s),(-2.36,.18,z),.165,f.silver)
        f.rail((-.94,.16,z),(1.27,.1,.45*s),.087,f.pearl)
        f.track(-3.03,-1.72,.546,z,8)
        f.track(-2.73,-2.02,.779,.26*s,7)
        f.mast(-.55,.79,s*.27,.49,.66)
        f.skin([(.84,-.13,.56*s,.13,.18),(2.72,-.065,.565*s,.19,.205),
                (3.97,.05,.51*s,.145,.132),(4.78,.19,.405*s,.069,.08)],
               navy,style=3,stripes=(1,),scale=.73)
        f.light.beam(f.cerulean,(3.08,.123,.644*s),(4.55,.253,.477*s),.035)
        f.light.beam(f.arctic,(-1.39,.522,1.56*s),(-1.11,.491,1.55*s),.028)
        if not f.low:
            for j in range(4):
                f.detail.block(f.snow,(-2.6+.086*j,.13,s*1.838),(.046,.197,.027))
            f.light.block(f.signal,(-.86,.985,.23*s),(.055,.05,.12))
    f.wheel(-2.9,.723,0,.36,.084,axis=1,segments=12,tone=f.snow)


def tank(f,x,y,z,r,tint,panel):
    """A pressure sphere made from welded gores with latitudinal rings."""
    center=V((x,y,z))
    count=10 if f.low else 24
    parallels=6 if f.low else 14
    def at(a,b,rho):
        return center+rho*V((sin(b),cos(a)*cos(b),sin(a)*cos(b)))
    for j in range(count):
        ang=j*tau/count
        a0=ang+.0025
        a1=ang+tau/count-.0025
        for i in range(parallels):
            b0=-pi/2+.006+i*pi/parallels
            b1=-pi/2-.006+(i+1)*pi/parallels
            c=panel if j%6==2 or i in (2,parallels-3) else tint
            pts=(at(a0,b0,r),at(a1,b0,r),at(a1,b1,r),at(a0,b1,r))
            f.shell.shape(list(pts),[(0,1,2,3)],c)
        if f.low:continue
        for i in range(10):
            p0=(i/10-.5)*2.8
            p1=((i+1)/10-.5)*2.8
            f.detail.beam(f.iron,at(ang,p0,r*1.003),at(ang,p1,r*1.003),r*.026)
    for offset in (-.81,-.53,0,.53,.81):
        if f.low and offset:continue
        a=x+r*offset
        radius=r*(1-offset*offset)**.5
        f.structure.barrel(f.iron,(y,z),a-.048,a+.048,radius*.91,radius+.047,n=count)
        if f.low:continue
        f.detail.barrel(f.brass,(y,z),a-.014,a+.014,radius+.042,radius+.055,n=36)
    f.light.block(f.signal,(x,y+r+.047,z),(.037,.026,.17))


def amphora(f):
    """Three slung pressure tanks, tall bow castle and exposed backbone."""
    f.skin([(-4.47,.06,0,.74,1.24),(-3.97,.09,0,1.02,1.41),
            (-3.48,.22,0,.9,1.17),(-2.89,.41,0,.65,.82),
            (-2.63,.67,0,.31,.54)],auburn,style=2,stripes=(2,))
    f.skin([(-3.43,.77,0,.28,.59),(-2.62,.96,0,.29,.49),
            (2.64,.96,0,.29,.49),(3.48,.85,0,.41,.67)],ceramic,style=3)
    f.skin([(2.81,.21,0,.98,.83),(3.15,.18,0,1.22,1.14),
            (3.99,.01,0,1.18,1.19),(4.77,-.17,0,.77,.91),
            (4.96,-.21,0,.35,.67)],f.bone,style=2,stripes=(0,3))
    f.bridge(3.37,1.19,0,.92,4,f.bone)
    f.mast(3.13,1.57,0,.68,.74)
    f.mast(3.59,1.23,-.8,.66,.68)
    f.wheel(3.71,-1.157,0,.57,.16,axis=1,tone=f.brass)
    for s in (-1,1):
        for y in (-.452,.46):
            f.duct(-5.14,y,s*.681,.49,1.31,tone=f.slate)
        f.duct(-4.88,.17,s*1.188,.24,.94,tone=f.iron,far=True)
        f.rail((-3.85,-1.08,s*.69),(3.67,-1.08,s*.69),.103,f.brass,24)
        f.rail((-3.57,.53,s*1.04),(3.53,.53,s*1.04),.12,f.copper,20)
        for i in range(4):
            x=-2.83+1.89*i
            f.rail((x,.95,s*.38),(x,.47,s*1.04),.11,f.pearl,6)
            f.rail((x,.47,s*1.04),(x,-1.08,s*.69),.139,f.copper,8)
            f.light.block(f.amber,(x,.48,s*1.24),(.08,.04,.06))
        for i in range(3):
            f.freight(-1.9+1.89*i,.78,s*.738,0,(1.45,.38,.53),[f.mark,teal,ceramic][(i+s)%3])
        f.track(3.11,3.98,1.371,s*.76,7)
    for i,x in enumerate((-1.88,0,1.88)):
        tank(f,x,-.264,0,.914,[ceramic,0xDB9250,0xB1CCBD][i],f.copper)
    for i in range(8):
        f.structure.block(f.iron if i%3 else f.mark,(-2.4+.66*i,1.26,0),(.36,.131,.72))
    f.rail((-3.76,1.2,0),(-1.83,1.78,0),.074,f.brass)
    f.rail((-1.83,1.78,0),(-1.36,1.32,0),.054,f.silver,5)
    f.mast(-3.82,1.063,0,1.061,.71)



def caracal(f):
    """Cut-away centre and two swept shoulders ending far ahead of the bow."""
    f.skin([(-4.29,-.04,0,.37,.56),(-3.31,0,0,.49,.76),
            (-1.95,.04,0,.64,1.04),(-1.01,.14,0,.70,.96),
            (.16,.1,0,.44,.66),(.77,.12,0,.29,.55),
            (1.66,.055,0,.14,.27),(2.12,.063,0,.081,.12)],
           ash,edge=.45,style=2,stripes=(1,5))
    f.skin([(-3.28,.23,0,.265,.41),(-1.77,.491,0,.32,.64),
            (-.47,.697,0,.21,.33),(.86,.409,0,.11,.15)],
           rust,edge=.25,style=3,stripes=(2,))
    f.bridge(-.54,.64,0,.746,2,ash)
    f.duct(-4.93,-.04,0,.54,1.95,tone=f.iron)
    f.fin((-2.13,.37,.09),(-3.98,1.31,.35),1.95,.27,.21,rust,ash)
    for s in (-1,1):
        # Draw a crescent along a separate moving centreline for each tine.
        f.fin((-1.81,.022,.58*s),(-.48,-.05,2.69*s),3.31,.76,.51,ash,rust)
        f.fin((-2.23,.032,1.65*s),(.27,-.27,3.07*s),1.96,.88,.32,rust,ash)
        f.fin((-.19,-.16,.73*s),(1.17,-.82,1.81*s),1.78,.17,.22,f.slate,rust)
        f.rail((-1.11,-.33,.58*s),(-.74,-.31,2.4*s),.184,f.silver,5)
        f.skin([(-2.93,.16,1.34*s,.251,.21),(-1.64,.08,1.72*s,.437,.61),
                (-.62,-.06,2.26*s,.578,.77),(.27,-.17,2.68*s,.53,.63),
                (1.37,-.12,2.86*s,.419,.41),(2.48,.073,2.86*s,.31,.29),
                (3.42,.337,2.71*s,.23,.266),(4.42,.59,2.37*s,.14,.19),
                (5.09,.84,2.02*s,.034,.047)],
               ash,edge=.27,style=2,stripes=(1,3,6),scale=.82)
        f.duct(-2.658,.039,s*1.82,.407,1.68,tone=auburn)
        f.fin((.34,-.23,2.81*s),(2.89,-.076,3.75*s),2.46,.339,.24,ash,rust)
        f.skin([(-.81,.311,2.08*s,.24,.32),(.24,.407,2.54*s,.15,.32),
                (1.06,.284,2.64*s,.114,.201),(2.21,.33,2.66*s,.064,.15)],
               rust,style=3,scale=.76)
        f.light.beam(f.ruby,(1.27,.237,2.59*s),(3.9,.562,2.41*s),.041)
        f.light.beam(f.signal,(-.85,.37,2.68*s),(.03,.35,2.94*s),.042)
        f.coupler(-.82,-.42,2.18*s,.31,rust)
        if not f.low:
            for k in range(7):
                x=-3.39+.162*k
                f.detail.beam(f.silver,(x,.10,.655*s),(x+.075,.56,.46*s),.048)
                f.light.block(f.ruby,(x,.22,.706*s),(.053,.079,.071))
    if not f.low:
        f.track(-2.75,-.95,.736,-.24,13)
        f.mast(-1.57,.818,-.24,.54,.84)


def harrier(f):
    """Salvaged keel, offset tower and rings on two unequal salvage booms."""
    f.skin([(-4.44,.06,0,.81,1.13),(-3.77,.14,0,1.04,1.3),
            (-3.21,.13,-.12,1.11,1.49),(-1.79,.1,-.16,1.03,1.38),
            (-.86,-.06,0,.85,1.59),(.17,-.04,.13,.68,1.51),
            (1.67,-.21,.26,.43,.84),(2.36,-.13,.63,.25,.34)],
           ash,style=2,stripes=(0,4))
    f.skin([(-4.27,.61,.19,.61,.54),(-3.19,.91,.36,.53,.73),
            (-2.23,.99,.39,.58,.79),(-1.09,1.02,.38,.436,.78),
            (-.33,.85,.38,.36,.69),(1.03,.39,.43,.161,.41)],
           0xBEA888,style=1,stripes=(1,4))
    f.rail((-4.08,-.97,-.71),(.03,-.97,-.71),.16,f.copper,14)
    f.rail((-3.64,-1.02,.48),(1.51,-.78,.82),.14,f.iron,12)
    f.bridge(-1.143,1.387,.38,1.15,4,f.bone)
    f.mast(-1.53,1.98,.62,.79,.68)
    for i in range(4):
        x=-3.85+i*.316
        f.fin((x,1.32,.43),(x-.51,1.95,.41),.276,.226,.91,ash,auburn)
    for s in (-1,1):
        z=(1.63 if s>0 else 1.93)*s
        long=s<0
        tip=5.13 if long else 3.62
        mid=.141 if long else -.426
        f.duct(-5.117,.059,.689*s,.672,1.54,tone=f.iron)
        f.duct(-4.852,-.719,1.091*s,.254,1.44,tone=f.copper)
        f.fin((-2.07,.034,1.04*s),(-2.62,.013,z),2.22,1.38,.71,ash,rust)
        f.rail((-1.56,.411,.62*s),(-.76,.19,z),.248,f.brass)
        f.skin([(-2.87,mid,z,.43,.48),(-1.72,mid+.071,z,.849,.514),
                (-.55,mid+.03,z,.702,.612),(.63,mid,z,.611,.529),
                (1.08,mid-.03,z,.43,.41),(tip-.893,mid+.06,z,.38,.317),
                (tip-.493,mid+.14,z-.10*s,.43,.411),
                (tip,mid+.32,z-.23*s,.24,.212)],
               auburn if long else f.basalt,style=2,stripes=(2,5))
        f.duct(-3.49,mid,z,.468,1.85,tone=auburn)
        f.wheel(-1.16,mid,z+.55*s,.83,.156,2,21,f.copper)
        f.coupler(-1.16,mid,z+.57*s,.42,ceramic,wing=True)
        f.wheel(.98,mid,z,.676,.194,0,12,ceramic)
        f.fin((tip-.57,mid+.18,z),(tip+.081,mid+1.11,z-.32*s),
              1.11,.23,.31,ceramic,ash)
        f.rail((.789,mid-.43,z+.191*s),(tip-.36,mid-.31,z+.191*s),.096,f.silver,8)
        f.rail((-1.83,mid+.81,z),(.892,mid+.68,z),.133,f.silver,12)
        for j in range(3):
            x=1.34+j*.353
            f.structure.block(ash if j==0 else ceramic,(x,mid+.451,z),(.256,.211,.682))
            f.light.block(f.signal,(x,mid+.29,z+.429*s),(.212,.066,.07))
        f.light.beam(f.ruby,(1.82,mid+.16,z-.433*s),(tip-.5,mid+.18,z-.422*s),.048)
        f.mast(-3.172,.83,.94*s,.92,.69)
    f.skin([(-1.8,-.7,0,.39,.67),(-.52,-.85,0,.38,.71),
            (.68,-.94,.23,.38,.59),(1.64,-1.23,.61,.21,.41)],
           f.basalt,stripes=(1,))
    f.mast(-.53,-1.16,.12,.921,.91,direc=-1)



def facet(f,angle,rows,tint,rim,markings=()):
    """Jointed, tapering chord. Pivot is the X axis of a cathedral hull.
    Each row gives station, radius, lateral shear, thickness and half chord.
    A smaller triangular bevel is nested inside each stepped seam.
    """
    up=AY*cos(angle)+AZ*sin(angle)
    side=AX.cross(up)
    section=[(1,-.61),(1,.36),(.48,1),(-.39,.97),(-1,.47),(-1,-.38),(-.54,-1),(.63,-.88)]
    def pos(row):
        x,d,k,r,b=row
        p=AX*x+up*d+side*k
        return [p+up*r*u+side*b*v for u,v in section]
    for j,(row,nxt) in enumerate(zip(rows,rows[1:])):
        a,b=pos(row),pos(nxt)
        c=rim if j in markings else tint
        faces=[tuple(range(7,-1,-1)),tuple(range(8,16))]
        for h in range(8):
            i=(h+1)%8
            faces.append((h,i,i+8,h+8))
        f.shell.shape(a+b,faces,c)
        # Reveal through little gaps with tilted plates on three of eight facets.
        for i in (2,5):
            p=.3 if i==2 else .63
            v=a[i].lerp(a[i+1],p)
            w=b[i].lerp(b[i+1],p)
            r=min(.06,.17*row[3])
            f.light.beam(f.signal,v.lerp(w,.09),v.lerp(w,.91),r)
        if f.low:continue
        for i in (0,1,2,4,6,7):
            k=(i+1)%8
            x=(b[i]-a[i]).length
            n=max(1,int(x/.74))
            for m in range(n):
                p=a[i].lerp(b[i],(m+.033)/n)
                q=a[k].lerp(b[k],(m+.033)/n)
                r=a[k].lerp(b[k],(m+.96)/n)
                t=a[i].lerp(b[i],(m+.96)/n)
                value=c if (m+j+i)%3 else (rim if j in markings else f.iron)
                f.plate(value,p.lerp(q,.09),p.lerp(q,.91),r.lerp(t,.09),r.lerp(t,.91),
                        min(.067,row[3]*.24))
                if i not in (0,4) or j==len(rows)-2:continue
                lug=p.lerp(t,.41)
                f.detail.beam(f.brass,p,t,.027)
                f.light.beam(f.signal,p.lerp(t,.21),lug,.041)
                for offset in (.17,.38,.54):
                    u=p.lerp(t,offset)
                    v=q.lerp(r,offset)
                    f.detail.beam(electrum,u.lerp(v,.76),u.lerp(v,.91),.024)
        for h in (1,3,6):
            f.detail.beam(rim,a[h],b[h],.019)


def lens(f,x,y,z,r,n=16):
    """Nested emissive prisms separated by dark floating ribs."""
    for i in range(-4,5):
        u=i*.238
        radius=r*(1-abs(u)**1.73)**.614
        center=x+u*r
        f.light.barrel(f.signal if abs(i)<4 else f.arctic,(y,z),
                       center-r*.147,center+r*.147,0,radius,n=n)
        f.structure.barrel(obsidian,(y,z),center-r*.043,center+r*.043,
                           radius*.82,radius+r*.08,n=n)
        if f.low:continue
        for j in range(0,n,3):
            start=j*tau/n+i*.24
            f.detail.barrel(electrum,(y,z),center-r*.018,center+r*.021,
                            radius+r*.07,radius+r*.12,start,start+1.4*tau/n,n=3)


def briar(f):
    """Rotating thorn cluster of three outward-growing crystal blades."""
    f.skin([(-3.97,0,0,.161,.176),(-2.71,0,0,.364,.32),
            (-1.63,0,0,.597,.49),(-.73,0,0,.63,.78),(.03,0,0,.41,.439),
            (.67,0,0,.199,.21)],obsidian,stripes=(1,3),style=3)
    f.duct(-4.61,0,0,.28,1.35,tone=f.iron)
    lens(f,.88,0,0,.561,9)
    for x,r in [(-.53,.871),(-.08,1.137),(.29,1.22)]:
        f.wheel(x,0,0,r,.14,0,12,electrum)
    for i in range(3):
        a=.29+i*tau/3
        d=AY*cos(a)+AZ*sin(a)
        z=AX.cross(d)
        facet(f,a,[(-3.49,.74,-.69,.086,.046),(-2.31,.84,-.36,.26,.39),
                   (-1.09,.95,-.16,.39,.61),(.09,1.52,0,.48,.78),
                   (.71,1.86,.14,.403,.66),(2.39,2.06,.28,.371,.34),
                   (3.66,1.89,.41,.215,.19),(5.03,1.22,.86,.024,.052)],
              obsidian,electrum,(1,4))
        facet(f,a+.32,[(-4.941,1.67,0,.052,.038),(-1.89,.97,-.33,.28,.232),
                       (-.521,.912,-.50,.15,.346),(.24,1.52,-.14,.063,.117)],
              titan,f.copper,(2,))
        f.rail(d*.571-AX*2.06,d*1.47-AX*.1,.117,f.copper)
        f.light.beam(f.ruby,d*1.56+AX*.83,d*1.63+AX*2.36,.084)
        f.light.beam(f.signal,d*1.63+AX*2.36,d*1.63+AX*3.27+z*.47,.043)
        if f.low:continue
        for k in range(5):
            x=1.25+k*.368
            h=2.22+.24*sin(k*.72)
            p=d*h+AX*x+z*(.231+.069*k)
            q=p+AX*.588+d*(.347-.027*k)
            f.detail.beam(titan,p,q,.13,.09)
            f.light.block(f.signal,q,(.071,.061,.053))
            f.detail.block(f.brass,p,(.12,.13,.27),(AX,d,z))



def monolith(f):
    """Counter-rotating, stepped equatorial arcs in a dark vertical fork."""
    f.skin([(-4.11,.06,0,.63,.721),(-3.18,0,0,1.064,1.075),
            (-2.46,.12,0,1.12,1.62),(-1.67,.17,0,.87,1.68),
            (-.74,.13,0,.576,.941),(.236,.04,0,.23,.42)],
           obsidian,style=3,stripes=(2,))
    f.duct(-4.933,.03,0,.72,1.43,tone=f.iron)
    lens(f,.992,0,0,.659,8)
    for r,w,x in [(2.66,.32,-.817),(2.10,.214,-.37),(2.34,.38,.13),(1.84,.17,.739),(1.29,.232,1.39)]:
        f.wheel(x,0,0,r,w,0,16,electrum if x<0 else f.iron)
    for s in (-1,1):
        a=pi if s<0 else 0
        # The dihedral changes at each terrace to keep a light gap.
        facet(f,a,[(-3.933,.84,0,.38,.77),(-2.827,1.85,0,.69,1.38),
                   (-1.641,3.16,0,.691,1.91),(-.317,3.59,0,.84,1.79),
                   (.61,3.85,0,.96,1.48),(1.34,4.03,0,.86,1.06),
                   (2.541,4.24,0,.638,.842),(4.22,4.68,0,.28,.55),
                   (4.732,4.85,0,.11,.18)],
              obsidian,electrum,(1,5))
        facet(f,a,[(-1.73,3.22,0,.517,1.763),(0,3.061,0,.37,1.699),
                   (1.14,2.91,0,.25,1.431),(2.71,2.78,0,.24,.69),
                   (3.14,2.47,0,.12,.31)],
              titan,f.copper,(1,))
        f.duct(-3.71,1.631*s,0,.464,1.116,tone=f.iron)
        f.rail((-3.01,.917*s,0),(.117,3.549*s,0),.18,f.copper,13)
        for side in (-1,1):
            facet(f,a,[(-3.64,.61,1.092*side,.23,.224),
                       (-2.649,1.41,1.62*side,.48,.421),
                       (-1.581,1.973,2.17*side,.521,.48),
                       (-.23,2.51,2.411*side,.486,.46),
                       (.531,2.728,2.622*side,.414,.37),
                       (2.11,3.547,2.387*side,.141,.163)],
                  obsidian,electrum,(2,))
            f.rail((-1.578,2.057*s,2.24*side),(-.585,3.317*s,1.66*side),.16,f.brass)
            for i in range(4 if not f.low else 1):
                x=1.35+.37*i
                p=(x,(4.84-.047*i)*s,.541*side)
                q=(x-.86,(5.43-.04*i)*s,.64*side)
                f.detail.beam(f.iron,p,q,.15,.16)
                f.light.block(f.signal,q,(.17,.056,.082))
        for i in range(4 if not f.low else 1):
            x=.14+.394*i
            f.light.beam(f.ruby,(x,3.32*s,1.292),(x+.312,3.454*s,1.174),.079)
        f.light.beam(f.signal,(.943,2.63*s,0),(2.873,2.42*s,0),.16)
        f.wheel(.94,0,0,2.021,.151,1,12,titan) if s>0 else None


def vesper(f):
    """Six inward curled petals. The centre has no visible drive train."""
    f.skin([(-3.67,0,0,.61,.58),(-3.02,0,0,.855,.881),
            (-2.36,.04,0,.963,.95),(-1.34,0,0,.479,.53),
            (-.93,0,0,.18,.19)],titan,style=2,stripes=(0,2))
    f.duct(-4.21,0,0,.53,1.08,tone=electrum)
    lens(f,.516,0,0,1.11,12)
    for x,r,w in ((-2.14,1.35,.188),(-.89,1.92,.21),(-.42,1.71,.126),
                  (.72,1.729,.204),(1.13,1.57,.135),(1.61,1.34,.19),(2.17,.95,.142)):
        f.wheel(x,0,0,r,w,0,12,electrum)
    for i in range(6):
        a=tau*i/6+.471
        d=AY*cos(a)+AZ*sin(a)
        v=AX.cross(d)
        facet(f,a,[(-3.87,.884,-.44,.117,.23),(-3.07,1.07,-.24,.31,.417),
                   (-2.294,1.84,-.16,.43,.641),(-1.36,2.53,0,.42,.857),
                   (-.18,2.91,.23,.339,.95),(1.34,2.95,.57,.317,.73),
                   (2.86,2.513,.77,.218,.55),(4.327,1.61,.977,.11,.313),
                   (5.023,.81,.894,.041,.053)],
              electrum,0x7F5537,(1,4))
        facet(f,a+.18,[(-4.81,1.89,-.361,.061,.071),(-2.361,2.63,0,.32,.41),
                         (-.73,3.28,.39,.147,.612),(.44,3.43,.749,.046,.186)],
              f.iron,f.brass,(1,))
        f.rail(d*.78-AX*2.85,d*1.82-AX*2.026,.116,electrum,8)
        f.rail(d*1.761-AX*.92,d*2.77-AX*.14,.097,teal)
        f.light.beam(f.signal,d*2.51+v*.24,d*2.55+v*.48+AX*1.47,.126)
        if f.low:continue
        for j in range(10):
            center=d*(2.61+sin(j*.313)*.19)+v*(.18+.074*j)+AX*(j*.23+.144)
            f.detail.block(f.iron,center,(.122,.16,.66),(AX,d,v))
            f.light.block(f.signal,center-d*.087,(.084,.065,.51),(AX,d,v))
        for j in range(4):
            p=d*(2.072-j*.17)+v*(.17+.183*j)+AX*(1.6+j*.38)
            f.detail.beam(teal,p,p+AX*.41+d*.48,.086)
            f.light.block(f.signal,p,(.136,.129,.16))
    lens(f,3.24,0,0,.318,9)



def dredger(f):
    """Reef whale. Port-side pilothouse, twin orbital sieves and eight skips."""
    coal, paint, zinc = 0x303338, f.mark, 0xA6ACAD
    dark, glaze = 0x1B262A, 0x83E0E9
    warning = 0xFF7129
    # The upper deck is open above an ore conveyor. The engine room straddles
    # the aft end of the channel and the forward machinery clears the bow.
    f.skin([(-4.44,.08,0,.64,1.13),(-4.01,.095,0,.91,1.45),
            (-3.21,.12,0,1.07,1.54),(-2.62,.07,0,.79,1.35),
            (-2.18,.06,0,.58,1.03),(.81,-.05,0,.53,.99),
            (1.44,-.12,0,.43,.75),(1.97,-.21,0,.24,.59)],
           coal,edge=.72,style=3,stripes=(1,4))
    f.skin([(-2.94,-.81,0,.21,.68),(-2.26,-.87,0,.29,1.06),
            (.58,-.88,0,.28,1.06),(1.61,-.56,0,.19,.65)],f.basalt,
           edge=.67,stripes=(1,))
    f.structure.block(f.iron,(-.49,.39,0),(4.88,.46,1.31))
    for j in range(18 if not f.low else 9):
        w=4.41/(18 if not f.low else 9)
        x=-2.82+w*(j+.5)
        f.structure.block(zinc if j%4 else paint,(x,.65,0),(w*.73,.14,.85))
        if not f.low:
            f.detail.block(f.ink,(x,.725,0),(w*.23,.02,.56))
            f.detail.block(f.copper,(x,.742,.09),(w*.28,.019,.12))
    # Above the line, a gantry tops the sorting chamber.
    f.structure.block(dark,(-1.74,1.26,0),(.78,.39,2.37))
    f.structure.block(paint,(-1.74,1.49,0),(.84,.18,2.46))
    f.track(-2.09,-1.39,1.58,.56,7)
    f.light.block(f.arctic,(-1.326,1.196,0),(.044,.067,.92))
    f.skin([(-3.68,.95,-.85,.29,.36),(-3.13,1.27,-.86,.61,.5),
            (-2.47,1.33,-.86,.65,.48),(-2.23,1.76,-.86,.18,.41)],
           ceramic,style=1,stripes=(2,))
    f.bridge(-2.76,1.88,-.86,.99,3,ceramic)
    f.mast(-2.94,2.26,-.88,.68,.68)
    f.mast(-3.2,1.17,.93,.89,.6)
    f.rail((-3.24,1.35,.77),(-1.64,1.62,.77),.046,f.brass,9)
    for j in range(3):
        f.light.block(f.amber,(-2.75+j*.13,2.418,-1.08),(.059,.11,.081))
    f.duct(-4.85,-.37,0,.391,1.28,tone=paint)
    f.duct(-4.76,.48,0,.30,1.32,tone=f.silver)
    for s in (-1,1):
        f.duct(-5.07,.17,s*.93,.552,1.44,tone=zinc)
        f.duct(-4.62,-.55,s*1.21,.26,1.09,tone=f.iron,far=True)
        f.rail((-3.37,.647,s*1.25),(1.68,.665,s*1.23),.128,paint,21)
        f.rail((-3.4,-.87,s*1.09),(.68,-1.04,s*1.13),.093,zinc,21)
        f.rail((-2.55,.77,s*.54),(1.72,.77,s*.54),.094,f.brass,17)
        f.rail((-1.74,.49,s*1.12),(-1.74,1.49,s*1.12),.17,zinc)
        # Self-contained removable ore skips. Each holds three survey units.
        for j in range(4):
            x=-2.03+j*.83
            f.freight(x,-.16,1.22*s,0,(.743,1.11,.61),paint if j in (0,3) else f.slate)
            f.structure.block(f.iron,(x,-.77,s*1.22),(.56,.16,.49))
            if not f.low:
                f.detail.beam(f.brass,(x-.3,.39,s*1.52),(x+.3,.39,s*1.52),.064)
                for k in (-1,1):
                    f.detail.beam(dark,(x+.304*k,.39,s*1.52),(x+.25*k,-.83,s*1.42),.064)
                    f.light.block(warning,(x+.19*k,-.64,s*1.58),(.093,.033,.015))
        # Splayed articulated truss and the hydraulic feed into the sieve.
        f.skin([(-.16,.14,s*1.02,.36,.33),(.49,.33,s*1.19,.46,.41),
                (1.38,.4,s*1.58,.39,.46),(1.88,.39,s*1.74,.285,.29)],
               paint,style=3,stripes=(0,2))
        f.structure.beam(coal,(.23,-.63,s*1.22),(2.72,-.52,s*1.72),.274,.38)
        f.rail((.79,.59,s*1.61),(3.27,.37,s*1.75),.126,zinc,13)
        f.rail((1.19,-.29,s*1.14),(3.76,-.42,s*1.69),.238,f.brass,17)
        f.rail((1.4,.32,s*1.88),(3.03,.27,s*2.14),.131,paint,12)
        f.wheel(1.29,.029,s*1.854,.463,.174,axis=2,segments=14,tone=ceramic)
        for k in range(5):
            x=1.33+.31*k
            f.structure.beam(paint if k%2 else f.slate,
                             (x,.36,s*1.75),(x+.21,-.5,s*1.74),.085,.115)
        # Hollow electrostatic sieve. Large open bore distinguishes the
        # collectors from the light sources on the aft thruster bells.
        y,z=-.12,1.677*s
        x=3.84
        f.wheel(x,y,z,1.032,.39,axis=0,segments=20,tone=ceramic)
        f.wheel(x+.577,y,z,.846,.257,axis=0,segments=20,tone=paint)
        f.structure.barrel(coal,(y,z),x-.52,x-.16,.76,.92,n=24)
        f.structure.barrel(f.brass,(y,z),x-.57,x-.46,.75,.93,n=24)
        f.light.barrel(glaze,(y,z),x-.11,x+.58,.742,.754,n=24)
        for k in range(10):
            a=tau*k/10
            u=AY*cos(a)+AZ*sin(a)
            v=AX.cross(u)
            p=V((x,y,z))
            f.structure.beam(paint if k%2 else f.silver,p-AX*.53+u*.83,p+AX*.06+u*.97,.142)
            f.structure.beam(f.iron,p+AX*.11+u*.973,p+AX*.6+u*.806,.14)
            f.structure.block(paint if k%2 else coal,p+AX*.758+u*.77,(.38,.145,.23),(AX,u,v))
            f.light.block(f.signal,p+AX*.956+u*.764,(.018,.081,.128),(AX,u,v))
            if f.low:continue
            f.detail.beam(zinc,p+AX*.41+u*.824,p+AX*.85+u*.696,.037)
            for j in range(3):
                f.detail.block(dark,p+AX*(.679+j*.109)+u*.856,(.047,.044,.199),(AX,u,v))
            f.light.block(f.amber,p+AX*.18+u*1.022,(.071,.029,.055),(AX,u,v))
        f.mast(3.15,.45,s*1.63,.94,.49)
        if f.low: continue
        for i in range(9):
            angle=.7+i*.164
            off=AY*sin(angle)+AZ*(s*cos(angle))
            at=V((-3.55,.144,1.04*s))+off*.67
            f.detail.beam(f.basalt,at-AX*.32,at+AX*.45,.096)
            f.light.block(f.signal,at+off*.056,(.293,.036,.039))



def lantern(f):
    """LN-07. Raised glass conning bridge, split hull and bent lead-in arms.

    The outer fairing carries nine recessed LED blocks on each side. Their
    centreline is shared by the animated light strips in lamps.js.
    """
    blue = 0x183141
    umber = 0xB45C19
    white = 0xEDDFBF
    brass = 0xD8AA54
    cyan = 0x9EECFE
    yellow = 0xFFBD49
    # Narrow centre spine spans the gap between the two pressure hulls.
    f.skin([(-4.19, .10, 0, .31, .41), (-3.61, .10, 0, .49, .54),
            (-2.88, .14, 0, .55, .62), (-1.52, .24, 0, .46, .76),
            (-.58, .27, 0, .43, .67), (.36, .30, 0, .40, .45),
            (1.32, .32, 0, .33, .38), (2.06, .24, 0, .13, .31),
            (2.92, .09, 0, .055, .15)], white, style=2, stripes=(2, 6))
    f.skin([(-3.81, -.21, 0, .19, .41), (-2.69, -.49, 0, .21, .53),
            (-1.49, -.46, 0, .25, .43), (.03, -.27, 0, .14, .38),
            (.75, -.17, 0, .11, .21)], blue, style=3)
    f.duct(-4.9, .06, 0, .47, 1.36, tone=f.pearl)
    f.bridge(-1.21, .71, 0, .83, 2, f.mark)
    f.track(-2.89, -2.22, .717, 0, 8)
    f.mast(-2.60, .62, 0, 1.48, .72)
    # The broad arc across the top is a range panel with louvred shutters.
    f.wheel(-3.13, .65, 0, .405, .087, 1, 12, brass)
    f.structure.block(blue, (-.29, .67, 0), (.86, .15, .456))
    f.light.block(cyan, (-.26, .75, 0), (.69, .021, .193))
    for side in [-1, 1]:
        # Two long tapered bows; the underside flange is a replaceable skid.
        rz = side * .976
        f.skin([(-3.79, -.11, rz, .39, .40), (-2.8, -.06, rz, .53, .49),
                (-1.77, -.08, side * 1.02, .57, .53),
                (-.55, -.10, side * 1.08, .45, .52),
                (.61, -.16, side * 1.08, .39, .47),
                (1.70, -.24, side * 1.02, .41, .37),
                (2.52, -.23, side * .91, .36, .31),
                (3.17, -.16, side * .74, .28, .29),
                (4.18, -.11, side * .56, .21, .23),
                (4.96, -.02, side * .46, .072, .16)],
               f.mark, style=1, stripes=(0, 4, 7), scale=.92)
        f.skin([(-3.29, -.42, rz, .22, .31), (-2.21, -.64, rz, .18, .43),
                (-1.09, -.62, rz, .13, .38), (1.75, -.60, rz, .129, .34),
                (2.96, -.41, side * .827, .085, .221),
                (4.11, -.27, side * .568, .051, .159)], blue, style=3)
        f.duct(-4.37, -.09, rz, .523, 1.56, tone=blue)
        f.rail((-2.91, .02, side*.33), (-2.31, -.16, rz), .186, f.pearl, 5)
        f.rail((1.14, .24, side*.25), (1.82, -.24, rz), .13, f.silver, 4)
        f.fin((-2.53,.22,rz),(-4.31,1.39,side*1.45),1.84,.58,.176,blue,f.mark)
        f.fin((-.94,.51,side*.49), (-.38,.24,side*1.242), 1.25, .76, .2, white, blue)
        f.light.beam(cyan,(2.91,.086,side*.765),(4.12,.082,side*.552),.043)
        f.light.block(yellow, (4.98,-.02,side*.46), (.062,.061,.197))

        # Articulated outriggers. The two parts meet at a circular hinge.
        elbow = V((-.05, -.20, side * 2.61))
        tip = V((-1.91, 1.37, side * 4.07))
        axis = (tip-elbow).normalized()
        normal = AX.cross(axis).normalized() * -side
        f.fin((.46, -.01, side * 1.09), elbow, 2.19, 1.54, .41, white, blue)
        f.fin(elbow, tip, 1.63, .75, .282, blue, f.mark)
        f.rail((-2.19, -.01, side * 1.34), (-.72, -.08, side*2.7), .101, umber, 7)
        f.rail((1.56, -.33, side * 1.14), (.51, -.28, side*2.54), .077, f.silver, 6)
        f.skin([(-1.87,-.16,side*2.61,.10,.12),(-.79,-.17,side*2.61,.26,.30),
                (-.13,-.21,side*2.61,.33,.27),(.42,-.20,side*2.61,.29,.247),
                (1.16,-.23,side*2.59,.092,.153)],f.mark,style=2,stripes=(1,))
        f.duct(-2.01,-.167,side*2.61,.218,.78,tone=umber,far=True)
        f.wheel(-.29,.066,side*2.61,.283,.052,1,10,f.pearl)
        f.structure.beam(f.mark,tip+AX*.023,tip-AX*.56,.215)
        f.structure.beam(blue,tip-AX*.4,tip-AX*.96,.094)
        f.light.block(yellow,tip-AX*.942,(.137,.12,.145))
        f.mast(-1.96,1.37,side*4.07,.38,.42)

        # Gold bars are faceted and visible both fore and aft. Keep the
        # pulsed white strip on their inner face clear of the wing plates.
        for j in range(9):
            t=.085+.108*j
            unit=elbow.lerp(tip,t)
            chord=1.63*(1-t)+.75*t
            pos=unit+AX*(.51*chord)+normal*(.077-.03*t)
            tangent=(AY*axis.y+AZ*axis.z).normalized()
            basis=(AX,tangent,normal * -side)
            f.structure.block(f.iron,pos,(.196,.221,.179),basis)
            f.light.block(yellow,pos+AX*.102,(.034,.167,.124),basis)
            f.light.block(yellow,pos+normal*.095,(.15,.167,.028),basis)
            f.light.block(yellow,pos-normal*.095,(.15,.167,.028),basis)
            if not f.low:
                f.detail.block(brass,pos-AX*.126,(.047,.195,.17),basis)
                f.detail.block(f.silver,pos+AX*.045+normal*.098,(.018,.20,.029),basis)
        if f.low:
            continue
        for j in range(6):
            x = -2.3+.232*j
            f.detail.block(blue,(x,.488,side*1.03),(.138,.065,.493))
            f.light.block(f.arctic,(x,.526,side*1.09),(.081,.011,.282))
        for j in range(3):
            f.detail.beam(white,(-.83+.23*j,.159,1.52*side),(-1.01+.23*j,-.26,1.57*side),.081)
            f.light.beam(yellow,(.24+.22*j,.514,.427*side),(.31+.22*j,.573,.402*side),.035)
        f.track(.81,1.72,.264,side*1.03,9)
        f.rail((-.46,-.63,side*.94),(1.72,-.66,side*.94),.035,brass,7)
        f.detail.beam(brass,(2.47,-.212,side*1.25),(4.18,-.08,side*.802),.048)
        f.light.beam(cyan,(-1.68,.99,side*.53),(-.68,.98,side*.51),.054)
        f.light.block(f.ruby if side>0 else cyan,tip+AX*.059,(.08,.11,.109))



def whalelight(f):
    """TT-41, an orbital tide telescope with a segmented petal receiver.

    A cryostat passes through the open aperture. One bank is partly
    furled. Gaps between petals reveal the brass truss behind the mirror.
    """
    glass, green, warm, pearl = 0x163747, 0x086D70, 0xF2C46B, 0xE1E5DA
    rim, icy, deep = 0x74B7AE, 0x85FFF0, 0x192934
    # Forward bridge and a narrow lattice forward of the pressure deck.
    f.skin([(-4.02, -.14, 0, .44, .63), (-3.28, -.10, 0, .63, .75),
            (-2.52, -.04, 0, .65, .76), (-1.72, .04, 0, .47, .56),
            (-.48, .04, 0, .35, .4), (.67, .06, 0, .33, .4),
            (1.42, .12, 0, .55, .57), (2.07, .12, 0, .64, .72),
            (2.64, .14, 0, .72, .84), (3.05, .08, 0, .66, .7),
            (3.55, -.02, 0, .5, .61), (4.09, -.12, 0, .17, .29)],
           pearl, style=2, stripes=(0, 3, 7, 10), scale=.85)
    f.skin([(-3.95, -.46, 0, .25, .33), (-3.31, -.53, 0, .32, .48),
            (-2.44, -.59, 0, .25, .49), (-1.1, -.39, 0, .16, .26),
            (1.89, -.44, 0, .18, .28), (2.83, -.47, 0, .32, .39),
            (3.76, -.39, 0, .13, .29), (4.46, -.27, 0, .08, .07)],
           green, style=1, stripes=(1, 4, 6))
    f.duct(-4.92, -.22, 0, .47, 1.57, tone=green)
    f.bridge(2.77, .69, 0, .92, 3, pearl)
    f.mast(2.22, .62, 0, .99, .79)
    f.rail((3.31, .18, 0), (4.93, .18, 0), .072, f.gold)
    f.structure.block(rim, (4.78, .18, 0), (.26, .23, .22))
    f.light.block(icy, (4.94, .18, 0), (.088, .148, .14))
    f.wheel(4.31, .18, 0, .279, .092, 0, 10, warm)
    for side in (-1, 1):
        f.skin([(-4.11, .15, .81 * side, .32, .29), (-3.61, .22, .86 * side, .44, .39),
                (-3, .24, .8 * side, .49, .47), (-2.24, .24, .75 * side, .32, .36),
                (-1.44, .17, .58 * side, .212, .23), (-1.03, .07, .47 * side, .14, .13)],
               green, style=2, stripes=(1, 3), scale=.73)
        f.duct(-4.68, .12, .81 * side, .34, 1.27, tone=pearl)
        f.fin((-3.59, .32, .86 * side), (-4.31, 1.04, 2.36 * side),
              1.69, .46, .18, pearl, trail=green)
        f.rail((-2.97, -.41, .59 * side), (-1.12, -.12, .62 * side), .065, f.silver)
        f.rail((.51, -.07, .48 * side), (2.61, .04, .74 * side), .069, f.brass)
        f.rail((3.17, .24, .46 * side), (4.31, .18, .21 * side), .034, f.iron)
        f.light.beam(icy, (3.29, .28, .58 * side), (3.94, .12, .35 * side), .027)
        # External gangway. Three portals have unique lights that can be
        # counted along both sides without depending on the camera roll.
        for bank, x in enumerate((-2.05, .02, 2.05)):
            z = (.69 if bank != 1 else .475) * side
            y = .17 if bank != 1 else -.28
            f.structure.block(f.iron, (x, y, z), (.51, .38, .146))
            f.structure.block(warm, (x, y, z+side*.072), (.339, .243, .1))
            f.structure.block(glass, (x, y, z+side*.125), (.257, .202, .038))
            for j in range(bank+1):
                f.light.block(f.amber, (x+.07*(j-bank*.5), y, z+side*.15),
                              (.034, .106, .013))
            if not f.low:
                for d in (-1, 1):
                    f.detail.block(pearl, (x+.213*d, y, z+side*.12), (.024, .3, .073))
                    f.detail.block(f.silver, (x, y+.148*d, z+side*.098), (.4, .032, .074))
    # Aperture and fold bearings. Preserve negative space around the spine.
    f.wheel(-.48, .05, 0, 1.64, .214, 0, 24, pearl)
    f.wheel(-.79, .05, 0, 1.34, .128, 0, 18, green)
    f.wheel(.48, .05, 0, .84, .153, 0, 18, warm)
    origin = V((-.51, .05, 0))
    for j in range(14):
        theta = (j+.5)*tau/14
        u = AY*cos(theta)+AZ*sin(theta)
        v = AX.cross(u)
        base = origin + u*1.54
        f.structure.beam(f.basalt, base, base-AX*.262-u*.26, .089)
        if j%2:
            f.structure.beam(green, base-AX*.26-u*.27, origin-AX*.9+u*.49, .096)
            f.structure.beam(f.brass, base, origin+AX+u*.76, .058)
        # Concave surface with offset knuckles. Each broad sail has
        # replaceable tiles, warm bus bars and a pale protective edge.
        folded = j in (1, 2, 3)
        arm = 1.39 if folded else 2.12
        def pt(t, s, thickness=0):
            x = ((-.49*t) if folded else (.13*t+.95*t*t))
            return (base + u*(arm*t) + AX*(x+thickness) +
                    v*(.19*t*t + s*(.28+.386*t-.136*t**7)))
        for k in (-1, 1):
            f.structure.beam(f.brass, pt(0, k), pt(.58, k), .058)
            f.structure.beam(pearl, pt(.58, k), pt(1, k), .049)
            f.light.beam(icy, pt(.88, k, .01), pt(.99, k, .01), .029)
        n = 3 if f.low else 8
        for k in range(n):
            a,b = (k+.03)/n, (k+.956)/n
            col = (glass, green, 0x155467, 0x227F84)[(k+3*j)%4]
            if k == n-1: col = f.mark if j%3 else warm
            for left,right in ((-.965, .965),) if f.low else ((-.965,-.023),(.022,.965)):
                f.plate(col, pt(a,left), pt(b,left), pt(b,right), pt(a,right), .049)
            if not f.low:
                f.detail.beam(warm if k%3==0 else f.iron, pt(a,-.94,.052), pt(a,.94,.052), .016)
                f.detail.beam(rim, pt(a,0,.05), pt(b,0,.05), .022)
                for s in (-.84, .84):
                    f.detail.beam(f.copper, pt(a,s,-.022), pt(b,s,-.022), .029)
                    f.light.beam(icy, pt(b-.055,s,.059), pt(b,s,.059), .014)
        f.structure.beam(pearl, pt(1,-1), pt(1,1), .071)
        f.light.beam(f.amber if folded else icy, pt(1,-.24,.044), pt(1,.24,.044), .028)
        f.structure.block(green, base, (.21, .196, .37), (AX,u,v))
        f.light.block(f.amber, base+AX*.122, (.04, .085, .16), (AX,u,v))

