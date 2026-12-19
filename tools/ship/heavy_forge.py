"""Machined turret rings, recoil carriages and serviceable ordnance.
The inspector and stock portraits use the same signed-distance-free meshes.
"""
from bench_module import *

TAU=m.tau
BARRELS={'lasPulse':2,'lasBeam':2,'lasQuad':4,'gunAuto':6,'gunArty':4,
         'gunQuad':4,'ionClose':1,'ionRail':2,'ionTri':3,'tideGun':1,
         'torpXL':4,'cruiseXL':6,'torpRapid':9}
BAYS={'torpXL','cruiseXL','torpRapid'}
LENGTH={'lasPulse':1.97,'lasBeam':2.53,'lasQuad':1.72,'gunAuto':1.99,
        'gunArty':2.6,'gunQuad':1.68,'ionClose':1.61,'ionRail':2.51,
        'ionTri':1.76,'tideGun':2.15}
def turn(pos,profile,metal,n=32,axis=0,phase=0,flute=0):
    """A closed, profiled casting. Radius changes form the bevels, 
    recesses, drilled bore and return to the first ring."""
    pts=[]; quads=[]
    for j,(d,r) in enumerate(profile):
        for i in range(n):
            theta=TAU*i/n+phase
            a=r*(1.+(flute if i%4<2 else 0))
            x,y=a*m.cos(theta),a*m.sin(theta)
            coords=(d,x,y) if axis==0 else (x,y,d)
            pts.append(tuple(p+q for p,q in zip(pos,coords)))
            a0=j*n+i;a1=j*n+(i+1)%n
            b0=((j+1)%len(profile))*n+i;b1=((j+1)%len(profile))*n+(i+1)%n
            quads.append((a0,a1,b1,b0))
    mesh=bpy.data.meshes.new('精车件')
    mesh.from_pydata(pts,[],quads)
    mesh.update()
    item=bpy.data.objects.new('旋压外壳',mesh)
    bpy.context.collection.objects.link(item)
    bpy.context.view_layer.objects.active=item
    return build(metal)
def ferrule(pos,len_,rad,metal,n=24,axis=0,hole=.7):
    h=len_*.5
    return turn(pos,[(-h,rad*.87),(-h*.72,rad),(h*.72,rad),(h,rad*.87),
                     (h,rad*hole),(-h,rad*hole)],metal,n,axis)
def railpod(origin,length,width,paint,bevel=.03):
    """Tapered, asymmetric armour cheek with a clipped leading edge."""
    x,y,z=origin
    shape=[(-.6,-.29),(-.47,-.46),(.33,-.4),(.61,-.09),
           (.53,.13),(.19,.34),(-.41,.41),(-.59,.23)]
    pts=[]
    for sign in [-1,1]:
        pts.extend([(x+length*a,y+sign*width*(.75-.18*a),z+b*width*2.05) for a,b in shape])
    faces=[tuple(range(8)),tuple(reversed(range(8,16)))]
    for i in range(8):
        j=(i+1)%8
        faces.append((i,i+8,j+8,j))
    mesh=bpy.data.meshes.new('锻造护板')
    mesh.from_pydata(pts,[],faces)
    mesh.update()
    item=bpy.data.objects.new('倾斜装甲',mesh)
    bpy.context.collection.objects.link(item)
    bpy.context.view_layer.objects.active=item
    return build(paint,bevel)
def trunnion(k,paint,edge,hot):
    layer('轴承基座',(0,0,-.85))
    turn((-.39,0,-.46),[(-.34,.72),(-.29,.85),(-.21,.85),(-.16,.755),
        (-.08,.755),(-.04,.87),(.07,.87),(.13,.72),(.13,.5),(-.34,.5)],lead,48,2)
    rim((-.39,0,-.58),.763,.026,brass)
    rod((-.39,0,-.354),.74,.137,carbon,n=32)
    for t,c,s in steps(20+k%3):
        box((-.39+.83*c,.83*s,-.488),(.125,.089,.175),steel,(0,0,t),.013)
    layer('伺服转台',(0,0,-.21),(-.39,0,-.18),up,.07)
    ferrule((-.39,0,-.291),.149,.952,paint,16,2)
    for j in (-1,1):
        railpod((-.381,j*.658,.051),1.37,.377,paint,.066)
        railpod((-.515,j*.927,.073),1.04,.178,edge)
        rod((-.508,j*1.071,.063),.247,.173,steel,Y,20)
        rim((-.508,j*1.168,.063),.187,.031,brass,Y)
        rod((-.508,j*1.168,.063),.13,.027,night,Y,16)
        rod((-.508,j*1.19,.063),.062,.044,hot,Y,12)
        for h in range(4):
            box((-.826+h*.15,j*.845,.345),(.089,.089,.029),hot if h==k%4 else night,(0,.18,0),.007)
        pipe([(-.42,j*.58,-.34),(-1.18,j*.73,-.29),(-1.406,j*.52,.128),(-1.15,j*.466,.401)],.042,blush)
    layer('装填滑架',(-.818,0,.14))
    railpod((-.776,0,.375),1.197,.653,lead,.081)
    railpod((-.925,0,.655),.918,.511,paint,.067)
    for j in range(6):
        box((-1.241+.13*j,0,.998-.015*j),(.068,.614,.068),carbon,(0,.149,0),.008)
    for j in [-1,1]:
        strip((-1.273,j*.46,.757),(-.49,j*.373,.84),.031,edge)
        box((-.74,j*.573,.714),(.434,.078,.06),hot,(0,.133,0),.008)
def cluster(n,missile):
    if n==1:return [(0,0)],.412
    cols=3 if n in (6,9) else 2 if n!=3 else 3
    rows=(n+cols-1)//cols
    r=min(.662/cols,.562/rows)*(.934 if missile else .825)
    if n==3:return [(-.328,-.164),(.328,-.164),(0,.328)],.249
    return [((j%cols-(cols-1)/2)*r*2.144,(j//cols-(rows-1)/2)*r*2.144) for j in range(n)],r
def launcher(k,role,paint,edge,hot,ports,r):
    layer('导弹冷发射舱',(.68,0,.38))
    for j in (-1,1):
        railpod((-.245,j*.59,.539),1.278,.178,edge)
        box((.087,j*.413,1.018),(.901,.31,.081),paint,(0,.093,0),.025)
        for i in range(6):
            box((-.51+.151*i,j*.704,.463),(.067,.041,.351),steel,(0,.33,0),.009)
    for y,z in ports:
        turn((0,y,.651+z),[(-.87,r*.84),(-.73,r),(.67,r),(.75,r*.92),
            (.75,r*.82),(.04,r*.82),(.03,r*.52),(-.87,r*.52)],lead,16,flute=.034)
        ferrule((.667,y,.651+z),.151,r*1.05,edge,16)
        rod((.217,y,z+.651),r*.81,.24,carbon,X,16)
    layer('弹头与热封环',(1.44,0,.48))
    for i,(y,z) in enumerate(ports):
        extension=.337+.129*((k+i)%3)
        tip=extension+.465
        turn((extension,y,z+.651),[(-.27,r*.49),(-.15,r*.68),(.075,r*.71),(.255,r*.54),
             (.397,r*.213),(.42,r*.061),(.419,r*.019),(-.27,r*.019)],paint,24)
        rim((extension+.11,y,.651+z),r*.68,.017,hot,X)
        rod((tip-.059,y,.651+z),r*.12,.047,amber,X,12)
    return (6.94,-4.73,3.03)
def battery(k,role,paint,edge,hot):
    mark=(rust,navy,fawn,chert,brass,scales,orange,blush)[k%8]
    paint={'las':chert,'ion':oxford,'gun':scales,'tid':plum}.get(role[:3],nickel)
    edge=(bare,satin,mark,nickel)[k%4]
    trunnion(k,paint,edge,hot)
    superstructure(k,role,mark,edge,hot)
    n=BARRELS[role]
    ports,r=cluster(n,role in BAYS)
    if role in BAYS:return launcher(k,role,paint,edge,hot,ports,r)
    reach=LENGTH[role]+.019*(k%6)
    paint=mark
    beam=role.startswith('las')
    rail=role.startswith('ion')
    tide=role=='tideGun'
    layer('后坐缓冲组',(-.38,0,.87))
    for y,z in ports:
        ferrule((-.194,y,z+.577),1.037,r*1.046,carbon,20)
        ferrule((.168,y,z+.577),.278,r*1.12,paint,16)
        ferrule((.27,y,z+.577),.079,r*1.171,brass,16)
    layer('线圈与导热环',(.51,0,.872))
    for y,z in ports:
        for j in range(3+(k%2)):
            ferrule((.382+j*.109,y,z+.577),.06,r*(.924-.024*j),hot if j==1 else edge,16)
        if tide:
            for j in range(4):
                rim((.848+j*.26,y,z+.577),r*(1.25+.13*m.sin(j)),.024,hot,X)
    layer('磁轨总成' if rail else '聚束筒' if beam else '导能笼' if tide else '承压身管',(1.123,0,0))
    for j,(y,z)in enumerate(ports):
        z+=.577
        L=reach-.227
        tip=L*(1-.021*(j%3))
        rr=r*(.62 if beam else .666 if rail else .592)
        turn((0,y,z),[(.244,rr*1.12),(.319,rr*1.22),(.981,rr*1.22),
             (1.026,rr),(tip-.125,rr*.91),(tip-.054,rr*1.09),(tip,rr*1.01),
             (tip,rr*.54),(.24,rr*.54)],satin if rail else nickel,28,flute=.028)
        if rail or beam or tide:
            for i in range(4 if tide else 2):
                ang=i*TAU/(4 if tide else 2)+(0 if beam else m.pi/2)
                dy,dz=m.cos(ang),m.sin(ang)
                center=(.534+L)*.5
                box((center,y+.851*r*dy,z+.851*r*dz),(L-.343,.27*r,.673*r),paint,(ang,-.039,0),.017)
                box((center,y+1.006*r*dy,z+1.006*r*dz),(L-.621,.062*r,.132*r),edge if beam else hot,(ang,0,0),.009)
        else:
            ferrule((tip-.312,y,z),.325,rr*1.323,paint,16)
            ferrule((tip-.431,y,z),.044,rr*1.40,edge,16)
    layer('脉冲调制器' if beam or tide else '制退器',(1.812,0,.184))
    for j,(y,z)in enumerate(ports):
        z+=.577; tip=(reach-.227)*(1-.021*(j%3))
        ferrule((tip+.031,y,z),.195,r*.816,lead,20)
        ferrule((tip+.119,y,z),.064,r*.756,brass,20)
        rim((tip+.151,y,z),r*.493,.012,hot if beam or tide else edge,X)
        rod((tip+.079,y,z),r*.483,.05,hot if beam or tide else night,X,20)
    return (4.561,-7.743,3.372)

def ammunition(k,role,flight,paint,edge,hot):
    return lot(k,role,flight,paint,edge,hot)

# Common fittings are built around a human-sized maintenance gantry.
# Long, narrow bevels carry the edge light at market-icon resolution.
oxford=mat("石板蓝",(.043,.081,.148),.59,.421)
chert=mat("岩壳",(.169,.149,.103),.63,.424)
satin=mat("钝钛",(.157,.18,.223),.82,.402)
bare=mat("耐热陶钢",(.316,.368,.397),.79,.314)
nickel=mat("消光镍",(.078,.092,.107),.7,.33)
fawn=mat("沙岩",(.463,.423,.35),.26,.414)
scales=mat("灰绿",(.052,.112,.094),.48,.417)
rust=mat("氧化赤铜",(.271,.069,.035),.4,.39)
flake=mat("武器标识",(.786,.65,.408),.31,.358)
def superstructure(k,role,mark,edge,hot):
    layer('侧弦检修和观测窗',(-.18,-.503,.107))
    for side in [-1,1]:
        # Eight piston caps and two suspended shield guards.
        for t,c,s in steps(8):
            rod((-.508+.232*c,side*1.152,.063+.232*s),.023,.067,bare,Y,8)
        for n in (-1,1):
            x=-.484+.364*n
            for i in range(3):
                rod((x,side*(1.009+.026*i),.062),.047,.153,satin,Y,12)
                box((x-.115+.065*i,side*1.026,.121),(.043,.024,.173),
                    mark if i==1 else bare,(0,-.235,0),.005)
        for j in range(6):
            box((-1.18+.128*j,side*.464,.891-j*.004),(.091,.179,.043),
                mark if j in (0,5) else nickel,(0,.068,0),.008)
        box((-.84,side*.395,1.031),(.771,.158,.075),satin,(0,.046,0),.007)
        for j in range(7):
            box((-1.171+.105*j,side*.395,1.079-j*.007),(.066,.104,.027),
                lead if j!=k%7 else mark,(0,.08,0),.005)
        # Hazard bars mark the manual unlock point. Position is indexed
        # by variant and mirrored so the same gun has two service faces.
        for i in range(4+k%2):
            box((-.253+.044*i,side*.908,.302-i*.006),(.023,.106,.045),
                flake if i%2==0 else mark,(0,.24,.127),.004)
        for i in range(4):
            strip((-1.41+i*.048,side*.188,.932),(-1.40+i*.048,side*.442,.812),.016,lead)
    y=.179 if k%2==0 else -.178
    box((-.752,y,1.074),(.461,.263,.083),carbon,(0,.01,0),.014)
    box((-.738,y,1.117),(.379,.236,.03),edge,(0,.01,0),.006)
    for j in range(3):
        box((-.847+.121*j,y,1.137),(.083,.202,.025),satin,(0,.01,0),.005)
    # Three families of range-finders, radar heads and coolant manifolds.
    layer('光学测距台',(-.426,0,1.273))
    if role in ('ionRail','lasBeam','gunArty','cruiseXL'):
        railpod((-.44,-.075,1.24),1.045,.211,carbon)
        railpod((-.761,-.084,1.311),.573,.214,satin)
        for i in [-1,1]:
            rod((-.019,i*.101-.064,1.246),.084,.351,satin,X,16)
            ferrule((.154,i*.101-.064,1.246),.089,.097,mark,16)
            rod((.192,i*.101-.064,1.246),.055,.011,hot,X,16)
        for j in range(4):
            box((-.943+j*.105,-.061,1.483),(.081,.33,.026),bare,edge=.004)
        strip((-.711,.22,1.116),(-.914,.22,1.774),.021,lead)
        strip((-.575,.22,1.112),(-.71,.22,1.517),.029,bare)
        rod((-.914,.22,1.786),.028,.047,amber,n=8)
    elif role in ('gunAuto','gunQuad','lasQuad','ionTri','torpRapid'):
        for s in [-1,1]:
            railpod((-.334,s*.617,.806),.766,.148,lead)
            for i in range(7):
                box((-.628+.09*i,s*.725,.853),(.047,.062,.171),bare if i<5 else mark,(0,.27,0),.008)
            box((-.331,s*.641,.926),(.687,.119,.052),mark,(0,.074,0),.009)
    else:
        for i in range(3):
            pipe([(-1.332,-.51+.21*i,.524),(-1.51,-.534+.21*i,.916),
                  (-1.235,-.463+.21*i,1.111),(-1.045,-.34+.21*i,1.042)],.033,bare if i!=1 else mark)
        rod((-1.032,.432,1.038),.111,.104,carbon,n=16)
        orb((-1.032,.432,1.115),(.104,.104,.095),nickel,2)
        rim((-1.032,.432,1.13),.102,.009,hot)


# The wide band identifies the primary damage type. Secondary fillets use
# the second type. Serial notches along the headstamp identify a specific
# blend independently of the coatings used by each supplier.
LETTER=(green,rust,cobalt,chert)
LAMP=(mint,ember,ice,amber)
def stamp(k,x,r,width=.018):
    ident=k-7857
    for i in range(8):
        high=bool(ident & (1<<i))
        a=m.pi-.3+i*.087
        box((x+(.022 if high else 0),r*m.cos(a),r*m.sin(a)),
            (.108 if high else .056,.011,width),flake if high else bare,(a,0,0),.002)

def foot(k,x,r,finish):
    layer('弹底与铭带',(-1.063,0,0))
    ferrule((x,0,0),.183,r,finish,40)
    ferrule((x-.041,0,0),.048,r*1.024,nickel,32)
    rod((x-.079,0,0),r*.76,.031,carbon,X,32)
    rim((x-.101,0,0),r*.569,r*.059,brass,X)
    rod((x-.102,0,0),r*.255,.043,bare,X,24)
    stamp(k,x+.029,r+.002)
    for a,c,s in steps(10):
        rod((x-.108,.881*r*c,.881*r*s),r*.038,.025,night,X,10)

def fish(k,group,role,mark,guidance,trim):
    long=role=='cruiseFish'
    large=role!='torpedo'
    compound=group in (657,1677,1678)
    count=4 if large else 3
    r=.354 if long else .523 if large else .462
    L=2.551 if long else 1.88 if large else 1.55
    tail=-L*.794
    neck=L*.339
    shell=oxford if compound else satin
    layer('推进段与油箱',(-.778,0,0))
    turn(Z,[(tail-.033,r*.843),(tail+.042,r*.981),(tail+.354,r*.945),
            (tail+.531,r),(neck-.07,r),(neck+.042,r*.93),(neck+.042,.021),
            (tail+.351,.021),(tail+.311,r*.47),(tail-.033,r*.644)],shell,40)
    for x in (tail+.065,tail+.426,neck-.347,neck-.027):
        ferrule((x,0,0),.061,r*1.061,nickel if x<0 else bare)
    stamp(k,neck-.176,r*1.006,.016)
    ferrule((neck-.511,0,0),.127,r*1.02,mark)
    for a,c,s in steps(count,.366):
        box(((tail+neck)*.5-.102,r*c,r*s),(neck-tail-.392,.068,.105),bare,(a,0,0),.018)
        for j in range(3):
            box((tail+.716+j*.076,r*c,r*s),(.029,.091,.094),trim,(a,0,.023),.007)
    layer('矢量推进喷口',(-1.652,0,0))
    nozzles=3 if large else 1
    for a,c,s in steps(nozzles):
        off=r*(.384 if large else 0)
        w=r*(.391 if large else .583)
        p=(tail-.117,c*off,s*off)
        turn(p,[(-.126,w),(-.08,w),(0,w*.82),(.145,w*.751),(.241,w),
                (.292,.01),(.246,.01),(.071,w*.608),(-.126,w*.841)],lead,24)
        rim((tail-.225,p[1],p[2]),w*.913,.016,bare,X)
        rod((tail-.037,p[1],p[2]),w*.6,.036,amber,X,24)
    layer('可变翼与姿控舵',(0,0,.866))
    h=.356 if long else .272
    for a,c,s in steps(count,.366):
        # Wide chord with canted leading edge and metallic root.
        for t in (0,1):
            x=tail+(.348 if not t else (1.415 if long else .811))
            high=r+(.166 if not t else .072)
            w=.708 if not t else (1.152 if long else .354)
            box((x,high*c,high*s),(w,h if not t else .196,.057),mark if not t else bare,
                (a,-.075*s,.075*c),.015)
            if not t:
                box((x-.137,(high+h*.457)*c,(high+h*.457)*s),(.588,.071,.078),nickel,(a,0,0),.021)
                box((x-.098,(high+h*.467)*c,(high+h*.467)*s),(.112,.081,.086),trim,(a,0,0),.008)
    layer('定向战斗部',(.927,0,0))
    nose=L-neck
    steps_=12 if compound else 28
    turn((neck,0,0),[(0,.04),(0,r*.92),(.062,r*1.001),(nose*.381,r),
            (nose*.714,r*(.777 if long else .858)),(nose*.938,r*.478),
            (nose,r*.287),(nose,.024)],mark,steps_)
    ferrule((neck+.163,0,0),.124,r*1.025,trim,steps_)
    for i in (0,1,2):
        ferrule((neck+.317+.062*i,0,0),.027,r*1.016,carbon,steps_)
    layer('末端导引头',(1.662,0,0))
    ferrule((L-.041,0,0),.075,r*.434,steel,steps_)
    orb((L-.012,0,0),(.082,r*.272,r*.272),night,2)
    rim((L+.042,0,0),r*.201,.013,guidance,X)
    return (4.108,-7.003,3.402)

def sunstone(k,q,mark,hot,trim):
    # Milled cage around a faceted optical element. Refraction is faked
    # with nested, alternating facets so it also works on opaque SWD1.
    length=q.get('weaponRangeMultiplier',1.)
    band=min(range(8),key=lambda i:abs(length-(.5,.625,.75,.875,1.,1.2,1.4,1.6)[i]))
    core=(opal,violetblue,ice,mint,amber,ember,opal,ice)[band]
    stone=(plum,cobalt,navy,jade,brass,garnet,blush,cobalt)[band]
    step=6+band%3
    foot(k,-1.412,.619,satin)
    layer('压电调谐座',(-.592,0,0))
    turn(Z,[(-1.395,.482),(-1.293,.609),(-.992,.617),(-.903,.704),
            (-.633,.706),(-.581,.545),(-.593,.389),(-1.23,.268)],lead,36)
    for i in range(5):
        ferrule((-1.247+.069*i,0,0),.048,.673,bare,24)
    rim((-.818,0,0),.714,.037,core,X)
    ferrule((-.717,0,0),.152,.776,trim,step*2)
    layer('伴随棱镜',(.212,0,.513),Z,fwd,.076)
    for a,c,s in steps(step,.332):
        box((-.397,.668*c,.668*s),(.681,.173,.241),satin,(a,0,0),.049)
        box((-.361,.756*c,.756*s),(.431,.026,.112),stone,(a,0,0),.009)
        box((-.102,.694*c,.694*s),(.19,.18,.192),brass,(a,0,0),.036)
        box((-.102,.788*c,.788*s),(.087,.012,.148),core,(a,0,0),.004)
        rod((-.054,.711*c,.711*s),.056,.142,lead,X,20)
    layer('聚焦晶柱',(1.145,0,-.131))
    size=1.024+length*.218
    turn(Z,[(-.696,.081),(-.572,.555),(-.059,.626),(.379,.579),
            (size*.781,.553),(size,.331),(size,.046)],stone,step*2,phase=.212,flute=.122)
    for a,c,s in steps(step,.212):
        strip((.029,.648*c,.648*s),(size*.739,.586*c,.586*s),.014,core)
    layer('束流透镜',(1.965,0,0))
    ferrule((size*.632,0,0),.138,.651,mark,step*2)
    rim((size*.631,0,0),.652,.019,bare,X)
    turn((size,0,0),[(-.08,.267),(-.042,.335),(.193,.271),(.44,.01),(-.013,.012)],core,step)
    return (5.812,-7.461,4.405)


def slug(k,role,group,mark,hot,trim,reach):
    hybrid=role=='ionRound'
    tide=role=='tidePellet'
    spread=max(.5,min(1.6,reach))
    if tide:
        shade={8038:plum,8039:rust,8040:cobalt,8041:oxford,8042:nickel}[k]
        fire={8038:opal,8039:ember,8040:ice,8041:mint,8042:amber}[k]
    r=.618 if tide else .513 if hybrid else .446
    x=-1.482 if tide else -1.775
    foot(k,x,r*1.124,satin if hybrid or tide else brass)
    layer('导引环与外筒',(-.465,0,0))
    turn(Z,[(x,.022),(x,r*.886),(x+.128,r*.943),(x+.174,r),
            (-.093,r),(.125,r*.851),(.263,r*.851),(.263,.024)],
            nickel if tide else bare if hybrid else brass,40)
    ferrule((x+.264,0,0),.112,r*1.041,mark,32)
    for i in range(3):
        ferrule((-.044-.073*i,0,0),.056,r*1.021,satin,36)
    for a,c,s in steps(12):
        rod((x+.573,r*.976*c,r*.976*s),.025,.431,satin if hybrid else bare,X,12)
    if tide or hybrid:
        layer('磁约束套组',(0,0,.556),Z,fwd,.085)
        wires=round(2+spread*2) if tide else 3
        for i in range(wires):
            pos=x+.403+.849*(i+.5)/wires
            ferrule((pos,0,0),.638/wires,r*1.107,shade if tide else oxford,32)
            rim((pos,0,0),r*1.107,.021,fire if tide else hot,X)
        for a,c,s in steps(5,.264):
            box((x+.793,r*1.121*c,r*1.121*s),(1.047,.105,.13),lead,(a,0,0),.036)
            box((x+.793,r*1.214*c,r*1.214*s),(.668,.022,.068),trim,(a,0,0),.006)
    else:
        layer('抛壳限位件',(0,0,-.662))
        for i in range(3):
            rim((x+.421+.1*i,0,0),r,.038,chert,X)
        ferrule((-.614,0,0),.395,r*1.009,mark,32)
        for a,c,s in steps(7):
            box((-.632,r*c,r*s),(.227,.026,.102),trim,(a,0,0),.006)
    layer('增速被甲',(.844,0,0))
    n=14 if group>86 else 32
    end=1.24 if tide else (1.651 if hybrid else 1.88)+.433*(spread-1.)
    turn(Z,[(.072,.03),(.183,r*.824),(.359,r*.858),(.971,r*.851),
            (end*.866,r*(.575 if not tide else .774)),(end,.115),(end,.026)],shade if tide else mark,n)
    if group>86:
        for a,c,s in steps(7):
            box((.579,r*.854*c,r*.854*s),(.293,.081,.148),satin,(a,0,0),.016)
    ferrule((.336,0,0),.163,r*.942,trim,n)
    ferrule((.771,0,0),.054,r*.862,flake,n)
    layer('弹芯与尖帽',(1.578,0,0))
    if tide:
        offset=spread*.447
        orb((1.081+offset*.47,0,0),(.224+offset*.547,.461,.461),fire,3)
        for i in range(wires):
            rim((1.108+offset*i/wires,0,0),.468,.026,nickel,X)
        for a,c,s in steps(6 if group==1987 else 4,.3):
            box((.934+offset*.515,.451*c,.451*s),(.518+offset,.105,.152),
                bare if group==1987 else mark,(a,0,0),.048)
        rod((1.121+offset,0,0),.372,.141,lead,X,32)
        ferrule((1.176+offset,0,0),.127,.417,shade,16)
    else:
        turn((end,0,0),[(-.251,.018),(-.221,r*.552),(-.139,r*.514),
                         (.051,.117),(.141,.01),(-.183,.01)],bare if hybrid else blush,n)
        rim((end-.122,0,0),r*.47,.023,hot if hybrid else nickel,X)
    return (4.681,-7.287,3.84)

def lot(k,role,flight,paint,edge,hot):
    q=flight['flags']
    power=[q.get(t+'Damage',0) for t in ('em','thermal','kinetic','explosive')]
    i,j=sorted(range(4),key=lambda a:-power[a])[:2]
    mark=LETTER[i]
    trim=LETTER[j] if power[j] else (fawn,flake,bare,orange)[(k//4)%4]
    if role in ('torpedo','torpedoXL','cruiseFish'):
        return fish(k,flight['family'],role,mark,LAMP[i],trim)
    if role=='laserCell':
        return sunstone(k,q,mark,LAMP[i],trim)
    assert role in ('tidePellet','ionRound','gunRound')
    return slug(k,role,flight['family'],mark,LAMP[i],trim,q.get('weaponRangeMultiplier',1.))

