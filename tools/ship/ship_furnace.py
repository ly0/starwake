"""Articulated ship systems. All lengths here are local manufacturing units.
Each assembly is created in its installed position. The inspection viewport
separates the pieces along their joint axes without changing the meshes.
"""
from bench_module import *

T = 2*m.pi
view = (4.7,-6.3,4.1)
high = (3.7,-6.2,5.8)
xz = (0,m.pi/2,0)
yz = (m.pi/2,0,0)

def flanges(n, phase=0):
    for i in range(n):
        a = i*T/n+phase
        yield i, m.cos(a), m.sin(a), (0,0,a)

def lug(z, radius, n, coat, edge, hot):
    rod((0,0,z-.05),radius,.18,carbon,n=2*n)
    rod((0,0,z+.036),radius+.04,.082,edge,n=2*n)
    rod((0,0,z+.104),radius-.045,.076,coat,n=2*n)
    rim((0,0,z+.149),.69*radius,.016,hot)
    rivets(n,.85*radius,z+.149,.028)

def core(k, role, paint, edge, hot):
    n=8+(k%4)*2
    if role=='core': n=8+2*((k-7623)//2)+2*(k%2)
    aperture={'fortify':.28,'triage':.335,'core':.43,'integrated':.20,'networked':.245,'shelter':.47}[role]
    layer('干线插座',(0,0,-1.12))
    lug(-.89,.748,n,paint,edge,hot)
    rod((0,0,-.69),.59,.19,lead,n=n)
    for i,c,s,a in flanges(n//2):
        rod((.488*c,.488*s,-1.08),.085,.212,brass,n=12)
        box((.673*c,.673*s,-.634),(.184,.122,.32),steel,a)
    layer('反应室',(0,0,-.39))
    rod((0,0,-.02),.39,1.27,lead,n=n)
    for i in range(7):
        z=-.56+i*.18
        rod((0,0,z),.426,.046,hot,n=32)
        rim((0,0,z+.069),.436,.038,brass)
    rod((0,0,.705),.393,.253,paint,n=n)
    orb((0,0,.824),(aperture,aperture,.254),hot)
    layer('分流散热翼',(.91,0,.16))
    for i,c,s,a in flanges(n//2,.17):
        width=.61 if n<12 else .43
        box((.666*c,.666*s,-.095),(.325,width,1.0),paint,a,.073)
        box((.816*c,.816*s,-.051),(.066,width*.79,.765),lead,a)
        for j in range(6):
            box((.849*c,.849*s,.245-.121*j),(.065,width*.76,.061),edge if j!=1 else hot,a,.013)
        strip((.512*c,.512*s,.63),(.77*c,.77*s,.313),.077,silver)
    layer('锁相转轮',(0,0,1.08),spin=.053 if k%2 else -.075)
    lug(.60,.713,n,paint,edge,hot)
    rod((0,0,.769),aperture+.052,.095,lead,n=n)
    rim((0,0,.878),aperture+.023,.036,edge)
    for i,c,s,a in flanges(n//2):
        box((.56*c,.56*s,.836),(.21,.119,.22+(k%2)*.107),paint,a)
    return high

def gun(k,role,paint,edge,hot):
    # Channels and support trusses share a longitudinal bore.
    n={'pike':3,'sunbeam':4,'sweep':6,'cone':8,'daystar':5,'towLine':4}[role]
    radius=.26+.027*n
    extension=.11*(k%4)
    layer('俯仰耳轴',(-.27,0,-.92))
    rod((-.63,0,-.508),.571,.358,paint,n=12)
    rod((-.63,0,-.72),.647,.127,lead,n=24)
    rim((-.63,0,-.694),.652,.023,edge)
    for side in (-1,1):
        box((-.69,side*.431,-.131),(.68,.206,.608),steel,(0,.19,0),.063)
        rod((-.718,side*.544,.014),.257,.141,brass,yz,12)
        rod((-.718,side*.627,.014),.153,.044,lead,yz,18)
        rim((-.718,side*.656,.014),.116,.024,hot,yz)
    layer('蓄能腔',(-1.32,0,0))
    rod((-.971,0,.098),.474,.911,lead,xz,12)
    for j in range(4):
        x=-1.389+j*.144
        rod((x,0,.098),.522,.067,paint,xz,12)
        rim((x+.062,0,.098),.471,.02,hot if j%2 else brass,xz)
    rod((-1.508,0,.098),.315,.173,edge,xz,12)
    layer('磁轨线圈',(.49,0,0),axis=fwd,pivot=(0,0,.098),spin=.035)
    rod((.421,0,.098),.196,2.063+extension,lead,xz,32)
    rod((1.471+extension*.5,0,.098),.127,.065,hot,xz,32)
    for j in range(8):
        x=-.443+.225*j
        rim((x,0,.098),radius*.652,.06,steel if j%2 else edge,xz)
        rim((x+.092,0,.098),radius*.589,.024,hot,xz)
    layer('校准导轨',(1.25,0,.38))
    for i,c,s,a in flanges(n,(k%4)*.271):
        b=(a[2],0,0)
        box((-.139,radius*c,.098+radius*s),(.989,.206,.252),paint,b,.052)
        box((.363,radius*c,.098+radius*s),(.982+extension,.133,.154),steel,b)
        box((1.06+extension*.53,radius*c,.098+radius*s),(.628+extension,.181,.216),edge,b)
        box((1.268+extension*.53,(radius+.099)*c,.098+(radius+.099)*s),(.149,.03,.092),hot,b)
    if role in ('cone','sweep','towLine'):
        rim((1.496+extension*.48,0,.098),radius+.02,.041,brass,xz)
    return (4.29,-7,3.47)

def bridge(k,role,paint,edge,hot):
    n=7+(k%6)
    layer('冷端汇流排',(0,0,-1.22))
    lug(-.77,.799,10,paint,edge,hot)
    for side in (-1,1):
        strip((side*.339,0,-.693),(side*1.016,0,-.278),.185,lead)
        rod((side*.996,0,-.04),.24,.19,paint,xz,12)
        rod((side*1.102,0,-.04),.137,.098,edge,xz,16)
    layer('环形电枢',(0,-.93,.28))
    rim((0,0,.177),.954,.122,lead,yz)
    for side in (-1,1):
        rim((0,side*.14,.177),.946,.047,edge,yz)
        rim((0,side*.112,.177),.836,.028,hot,yz)
    for i,c,s,a in flanges(n):
        box((.984*c,0,.177+.984*s),(.223,.472,.275),paint,(0,-a[2],0),.05)
        box((.984*c,-.237,.177+.984*s),(.108,.037,.197),silver,(0,-a[2],0))
    layer('差相环',(0,.99,.441),axis=(0,1,0),pivot=(0,0,.177),spin=.08)
    rim((0,0,.177),.689,.034,steel,yz)
    rim((0,0,.177),.554,.017,hot,yz)
    for i,c,s,a in flanges(3+k%4):
        box((.64*c,0,.177+.64*s),(.262,.137,.102),edge,(0,-a[2],0))
        orb((.48*c,0,.177+.48*s),(.062,)*3,hot,2)
    if role in ('leapDrive','leapField','weather'):
        layer('偏转中子源',(0,0,1.31),pivot=(0,0,.177),spin=-.128)
        orb((0,0,.177),(.231,.231,.231),hot)
        rim((0,0,.177),.318,.042,brass,(.36,.25,0))
        rim((0,0,.177),.381,.024,paint,(.73,-.38,0))
    return (3.146,-7.73,2.66)

def projector(k,branch,role,paint,edge,hot):
    n=(4 if branch=='capitalRepair' else 6)+(k%3)
    layer('万向底座',(0,0,-1))
    lug(-.729,.619,8,paint,edge,hot)
    rod((0,0,-.44),.357,.368,steel,n=24)
    for i,c,s,a in flanges(4):
        box((.469*c,.469*s,-.473),(.22,.204,.343),lead,a)
    layer('脉冲馈线',(0,0,-.284))
    rod((0,0,-.026),.203,.846,brass,n=20)
    for j in range(4):
        rim((0,0,-.217+j*.133),.226,.046,lead)
        rim((0,0,-.157+j*.133),.202,.023,hot)
    layer('折叠阵面',(.97,0,.455),spin=-.044)
    rim((0,0,.277),.53,.067,steel)
    rim((0,0,.367),.621,.031,edge)
    for i,c,s,a in flanges(n,.098):
        strip((.216*c,.216*s,.061),(.91*c,.91*s,.611),.091,silver)
        strip((.478*c,.478*s,.268),(.88*c,.88*s,.295),.076,brass)
        box((.729*c,.729*s,.481),(.532,2.02/n,.132),paint,(0,-.625,a[2]),.052)
        box((.66*c,.66*s,.513),(.283,1.31/n,.064),edge,(0,-.625,a[2]))
        box((.868*c,.868*s,.679),(.129,1.71/n,.062),hot,(0,-.625,a[2]))
    layer('信号焦点',(0,0,1.15))
    if branch=='remotePulse':
        orb((0,0,.618),(.293,.293,.29),hot)
        # A different scan plane for each spatial pattern.
        for j in range(2+(k-7665)//3):
            rim((0,0,.583),.372+j*.059,.026,edge,(.135*(k-7664),.388-j*.73,.15))
    elif role=='cloneLine':
        orb((0,0,.608),(.345,.345,.587),white)
        for j in (-1,0,1):
            rim((0,0,.637+j*.112),.348,.027,hot)
    else:
        rod((0,0,.548),.184,.361,edge,n=12)
        rod((0,0,.75),.136,.145,hot,n=24)
        if branch=='commandHead':
            for i in range(2+k-7672):
                rim((0,0,.853+i*.11),.189+i*.102,.027,steel if i%2 else hot)
        else:
            rim((0,0,.747),.226,.024,paint)
    return high

def press(k,role,paint,edge,hot):
    n=3+(k-7677)%3
    layer('主压台',(0,0,-.97))
    lug(-.733,.791,12,paint,edge,hot)
    rod((0,0,-.467),.5,.202,lead,n=24)
    rim((0,0,-.368),.45,.031,hot)
    layer('液压连杆',(-.888,0,.067))
    for i,c,s,a in flanges(n,.351):
        rod((.689*c,.689*s,-.062),.109,1.155,steel,n=20)
        rod((.689*c,.689*s,-.328),.156,.628,paint,n=8)
        for j in (0,1):
            rod((.689*c,.689*s,.32+j*.102),.139,.064,edge,n=16)
        box((.69*c,.69*s,-.148),(.362,.06,.041),hot,a)
    layer('矿样与热熔口',(.867,-.214,0))
    if role=='bulkPlate':
        for j in range(4):
            rod((0,0,-.284+j*.183),.473,.143,paint if j%2 else edge,n=6)
    elif role=='bulkShield':
        orb((0,0,.01),(.391,.391,.421),hot)
        rim((0,0,.021),.424,.043,silver,yz)
    else:
        mineral={'pressRock':brass,'pressGas':violet,'pressIce':ice,'pressLunar':white,'pressRare':mint}.get(role,edge)
        if role=='pressGas':
            orb((0,0,-.047),(.36,.36,.336),mineral)
            for j in (-1,1): rim((0,0,j*.116),.38,.018,edge)
        elif role=='pressRare':
            for j in range(7):
                a=T*j/7
                rod((.216*m.cos(a),.216*m.sin(a),-.03),.107,.47+.241*m.cos(2*a),mineral,n=6)
            rim((0,0,.061),.333,.018,brass)
        elif role=='pressIce':
            rod((0,0,-.024),.346,.58,ice,n=6)
        elif role=='pressLunar':
            orb((0,0,.03),(.298,.354,.303),mineral,2)
            rod((0,0,-.204),.376,.067,paint,n=10)
        else:
            orb((0,0,-.047),(.341,.319,.304),mineral,1)
        for i,c,s,a in flanges(4):
            orb((.301*c,.301*s,.109*(i-2)),(.158,.17,.146),mineral,1)
    layer('滑枕与轴封',(0,0,1.13))
    rod((0,0,.517),.501,.251,carbon,n=16)
    rod((0,0,.675),.823,.192,paint,n=2*n)
    rod((0,0,.789),.528,.152,edge,n=12)
    rim((0,0,.894),.328,.053,lead)
    rim((0,0,.884),.209,.028,hot)
    rivets(2*n,.643,.791,.044)
    return view

def dose(k,role,paint,edge,hot):
    # Separate refill materials by number of cells, cap construction
    # and a raised radial code that can be seen without reading colour.
    n=3+k%4
    phase=.081*(k%5)
    layer('密封托架',(0,0,-1.04))
    lug(-.638,.757,n*2,paint,edge,hot)
    rod((0,0,-.357),.19,.501,lead,n=12)
    layer('独立储罐',(.911,0,.066))
    for i,c,s,a in flanges(n,phase):
        z=.156 if i%2 else .064
        x,y=.488*c,.488*s
        rod((x,y,z),.201,1.103,paint,n=12)
        for j in (-1,1):
            rod((x,y,z+j*.415),.216,.106,lead,n=20)
            rim((x,y,z+j*.332),.197,.022,edge)
        box((x+.194*c,y+.194*s,z),(.053,.075,.491),hot,a)
        rod((x,y,z+.57),.137,.104,edge,n=16)
        rod((x,y,z+.64),.082,.061,hot,n=8)
    layer('分配器',(0,0,1.195))
    rod((0,0,.373),.178,.887,steel,n=12)
    rod((0,0,.813),.231,.221,edge,n=n*2)
    rim((0,0,.915),.189,.035,lead)
    for i,c,s,a in flanges(1+k%5):
        box((.097*c,.097*s,.934),(.081,.039,.056),hot,a)
    return high

def instrument(k,branch,role,q,paint,edge,hot):
    if branch=='reservoir' or branch=='orderAmmo': return dose(k,role,paint,edge,hot)
    if branch in ('solar','pike') or role=='towLine': return gun(k,role,paint,edge,hot)
    if role in ('integrated','networked'):return sensor(k,role,paint,edge,hot)
    if role=='cloneLine':return projector(k,branch,role,paint,edge,hot)
    if branch in ('realmField','foldKit'):return bridge(k,role,paint,edge,hot)
    if role=='shelter':return bridge(k,'weather',paint,edge,hot)
    if branch=='furnace':return core(k,role,paint,edge,hot)
    if branch=='millHead' or role in ('bulkPlate','bulkShield'):return press(k,role,paint,edge,hot)
    return projector(k,branch,role,paint,edge,hot)


def sensor(k,role,paint,edge,hot):
    layer('稳定支座',(0,0,-.966))
    lug(-.747,.671,8,paint,edge,hot)
    rod((0,0,-.52),.352,.203,steel,n=16)
    layer('方位轴台',(-.872,0,.08))
    for side in (-1,1):
        strip((.252*side,0,-.431),(.597*side,0,.061),.143,lead)
        rod((.598*side,0,.061),.22,.22,paint,xz,12)
        rod((.719*side,0,.061),.11,.035,hot,xz,16)
    layer('相控矩阵',(0,.681,.79),pivot=(0,0,.061),axis=fwd,motion=1)
    rows=4 if role=='integrated' else 6
    for j in range(rows):
        z=.061+.231*(j-(rows-1)/2)
        rot=(.32,0,0)
        y=-(z-.061)*.337
        width=2.16-.19*abs(j-(rows-1)/2)
        box((0,y,z),(width,.132,.223),paint,rot,.03)
        for i in range(-4,5):
            box((width*.101*i,y-.083,z),(.133,.053,.128),steel if (i+j)%3 else brass,rot)
            if j%3==0 or (i*j)%5==0:
                box((width*.101*i,y-.116,z),(.087,.019,.034),hot,rot)
    layer('基准天线',(0,-1.211,.217))
    for side in (-1,1):
        strip((.718*side,-.03,.333),(.093*side,-.763,.183),.041,edge)
    rod((0,-.767,.186),.134,.306,lead,yz,12)
    rim((0,-.904,.186),.12,.031,hot,yz)
    return (3.34,-6.9,3.7)


def prism(k,q,paint,edge,hot):
    # Indexed double-cone crystals seat in an independent focusing bezel.
    # The cut changes the profile. Two metal belts identify the second grade.
    band=q['glassBand']
    form=q['glassForm']
    n=5+form*2+(band%2)
    grade=1+(k-7716)%2
    finish=(cobalt,blush,navy,pearl,jade,plum,orange,garnet)[band]
    flare=(ice,amber,violetblue,mint,mint,opal,ember,ice)[band]
    phase=.137*band
    layer('锁紧托盘',(0,0,-.961))
    lug(-.658,.73,n+2,finish,edge,hot)
    rod((0,0,-.486),.61,.188,steel,n=24)
    rim((0,0,-.38),.562,.037,flare)
    rod((0,0,-.366),.502,.09,lead,n=24)
    for i,c,s,a in flanges(n,phase):
        rod((.623*c,.623*s,-.482),.086,.291,brass,n=12)
        rod((.623*c,.623*s,-.31),.052,.071,edge,n=8)
    layer('切面晶核',(0,0,.64))
    radius=.475-.03*form
    shoulder=.45-.145*form+.021*band
    for lo,hi,z,t,coat in ((.258,radius,-.394,shoulder,finish),
                           (radius,radius,shoulder,shoulder+.043,flare),
                           (radius,.022+.03*form,shoulder+.043,1.143+.014*band,finish)):
        bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=lo,radius2=hi,depth=t-z,location=(0,0,(z+t)/2),rotation=(0,0,phase))
        build(coat,.009,False)
    for i,c,s,a in flanges(n,phase):
        hi=1.143+.014*band
        strip((.26*c,.26*s,-.326),(radius*c,radius*s,shoulder),.012,flare)
        strip((radius*c,radius*s,shoulder+.028),(.042*c,.042*s,hi-.02),.016,edge)
    layer('调焦棱环',(0,0,-.16),pivot=(0,0,0),axis=up,motion=1)
    for tier in range(grade):
        h=-.161+tier*.14
        rim((0,0,h),.613,.055,edge if tier else lead)
        rim((0,0,h+.047),.607,.014,hot)
    for i,c,s,a in flanges(3+form,phase):
        box((.581*c,.581*s,-.177),(.158,.228,.394+.107*grade),paint,a)
        box((.667*c,.667*s,-.102),(.029,.096,.174),flare,a)
    layer('分束弦架',(0,.891,.18))
    for i,c,s,a in flanges(3+form,phase+1.051):
        h=.328+.136*form
        strip((.606*c,.606*s,-.105),(.699*c,.699*s,h),.069,steel)
        box((.7*c,.7*s,h),(.138,.12,.173),edge,a,.018)
        box((.703*c,.703*s,h+.095),(.098,.081,.043),flare,a)
    return view
