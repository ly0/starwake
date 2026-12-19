"""Original workshop series for Starwake. Generate any subset from source.

blender -b --factory-startup -t 5 --python-exit-code 2 \
    -P tools/ship/part_editions.py -- web/media/modules [77 78 ... 124]
Outputs the assembled and cutaway Cycles portraits and an SWD1 turntable.
The profile of each casting comes from its role, revision and manufacturer.
"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from module_yard import *

data = json.loads((Path(__file__).parents[2] / 'internal/sim/catalog.json').read_text())
scene.render.resolution_x = scene.render.resolution_y = 448
scene.cycles.samples = 24

# Primary casing, punched trim, ion colour, dielectric glass. Corporate
# colours are consistent between workshops, not between chassis.
companies = [
    (navy, gold, ice, glass), (orange, pearl, amberglow, brass),
    (plum, pearl, opal, violetglass), (ruby, gold, ember, garnet),
    (blush, navy, amberglow, gold), (pearl, jade, mint, jadeglass)
]
profiles = [8, 6, 10, 12, 9, 7]

def uniform(g, e):
    if g.get('corp'):
        return companies[g['corp']-1]
    return [(steel, sky, ice, glass), (jade, pearl, mint, jadeglass),
            (navy, orange, amberglow, brass), (carbon, gold, violetblue, violetglass)][e]


def bevel_tube(point, axis, a, b, r, end, colour, sides=32, thickness=.05):
    # A hollow, conical turned sleeve. Inner and outer walls have opposing normals.
    ring = [(a,r),(b,end),(b,end-thickness),(a,r-thickness)]
    verts=[]
    for x,rad in ring:
        for angle,c,s in steps(sides):
            p = (x,c*rad,s*rad) if axis=='x' else (c*rad,s*rad,x)
            verts.append(tuple(point[i]+p[i] for i in range(3)))
    quads=[]
    for j in range(4):
        u=j*sides
        v=((j+1)%4)*sides
        for i in range(sides):
            k=(i+1)%sides
            quads.append((u+i,u+k,v+k,v+i))
    mesh=bpy.data.meshes.new('Turned sleeve')
    mesh.from_pydata(verts,[],quads)
    mesh.update()
    obj=bpy.data.objects.new('Turned sleeve',mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj
    build(colour,.012, True)


def burner(e, paint, trim, pulse, glass2):
    n=profiles[e]
    length=[1.36,1.04,1.56,1.42,1.53,1.29][e]
    layer('导流支架',(-1.25,0,-.18))
    for x,ref,r,th in [(-1.24,lead,.515,.18),(-1.08,brass,.675,.13),
                        (-.98,paint,.784,.12),(-.89,silver,.712,.068)]:
        rod((x,0,0),r,th,ref,X,12)
    for k in [-1,1]:
        box((-.42,.392*k,-.646),(1.428,.216,.198),carbon)
        box((-.511,.392*k,-.748),(1.22,.117,.063),trim)
    layer('增压芯筒',(-.38,0,0))
    rod((-.26,0,0),.612,length,carbon,X,24)
    for j in range(5+e%3):
        rod((-.814+j*.146,0,0),.665,.087,trim if j in [1,3] else paint,X,24)
    for a,c,s in steps(n):
        box((-.305,.672*c,.672*s),(length*.85,.178,.21),paint,(a,0,0))
        box((-.332,.768*c,.768*s),(length*.61,.046,.146),lead,(a,0,0))
        box((-.302,.803*c,.803*s),(length*.46,.025,.044),pulse,(a,0,0))
    layer('加力磁环',(.42,0,0),axis=fwd,spin=.18)
    for x,r,d,col in [(.19,.686,.14,lead),(.28,.733,.076,trim),(.34,.697,.074,brass),
                      (.409,.812,.108,paint),(.501,.691,.101,night),(.56,.594,.06,glass2)]:
        rod((x,0,0),r,d,col,X,32)
    for a,c,s in steps(n,m.pi/n):
        box((.382,.716*c,.716*s),(.279,.248,.196),silver,(a,0,0))
        box((.494,.824*c,.824*s),(.174,.062,.126),trim,(a,0,0))
    layer('等离子辉腔',(.99,0,0),axis=fwd,spin=-.29)
    for j in range(3):
        rim((.602+.018*j,0,0),.478-j*.144,.032,pulse if j!=1 else silver,X)
    rod((.607,0,0),.126,.119,pulse,X,12)
    layer('分瓣喷口',(1.72,0,0))
    bevel_tube(Z,'x',.48,length,.657,.875,steel,n*2)
    bevel_tube(Z,'x',length-.121,length+.037,.861,.926,trim,n*2,.083)
    for a,c,s in steps(n):
        box(((length+.48)*.5,.815*c,.815*s),(length-.40,.12,.25),paint,(a,0,0))
        box((length-.116,.899*c,.899*s),(.249,.083,.14),lead,(a,0,0))
    return (7.4,-5.6,3.8), (3.3,-7,4)


def armor(e, paint, trim, pulse, glass2):
    n=[3,2,2,4,3,5][e]
    layer('快拆底座',(0,0,-1.03))
    plate((0,0,-.476),octagon(1.27,.91,.26),.19,carbon)
    for x in [-1.01,1.01]:
        for y in [-.65,.65]:
            rod((x,y,-.57),.132,.16,lead,n=6)
    layer('波纹缓冲层',(0,0,-.464))
    for k in range(n):
        plate((0,0,-.355+.089*k),octagon(1.212,.823,.226),.058,brass if k==0 else steel)
    for y in [-.913,.913]:
        for k in range(7):
            box(((k-3)*.298,y,-.298),(.196,.084,.073),trim if k%2 else silver)
    layer('载荷骨架',(0,0,.09))
    plate((0,0,-.031),octagon(1.241,.883,.23),.201,lead)
    for k in [-1,1]:
        box((k*1.184,0,.031),(.26,1.24,.229),trim)
        for j in range(3):
            rod((k*1.192,(j-1)*.472,.153),.061,.05,night,n=6)
    layer('蜂巢夹层',(0,0,.602))
    for i in range(-2,3):
        for j in range(-1,2):
            x,y=i*.403,j*.47+(.116 if i%2 else -.116)
            rod((x,y,.139),.254,.182,silver,n=6)
            rod((x,y,.23),.212,.06,glass2 if i or j else pulse,n=6)
    layer('分区装甲',(0,0,1.23))
    for side in [-1,1]:
        for j in range(3):
            y=(j-1)*.583
            plate((side*.581,y,.311+.069*(j==1)),octagon(.547 if j==1 else .503,.272,.081),.182,paint)
            box((side*.612,y-.123,.418+.069*(j==1)),(.62,.049,.051),trim)
            for k in [-1,1]:
                rod((side*.571+.349*k,y+.11,.408+.069*(j==1)),.043,.033,steel,n=6)
        box((side*.123,0,.465),(.112,.382,.052),pulse)
    return upper,(4,-6,3.84)

def bank(e, paint, trim, pulse, glass2):
    n=[4,3,4,6,5,6][e]
    bearing(.842,trim)
    layer('充电总线',(0,0,-.1))
    disc(-.069,.94,.212,paint,12)
    disc(.047,.89,.088,steel,24)
    disc(.069,.525,.16,trim,12)
    for a,c,s in steps(n):
        rod((.662*c,.662*s,.116),.245,.116,night,n=12)
    layer('蓄能柱群',(0,0,.513))
    for a,c,s in steps(n):
        x,y=.686*c,.686*s
        for z,r,h,k in [(.14,.239,.09,brass),(.452,.225,.541,glass2),(.762,.252,.132,paint),
                          (.836,.201,.052,trim),(.875,.159,.04,carbon),(.893,.089,.051,pulse)]:
            rod((x,y,z),r,h,k,n=16)
        for j in range(4):
            rod((x,y,.236+.121*j),.236,.027,pulse if j==2 else silver,n=16)
        box((.903*c,.903*s,.461),(.094,.184,.646),paint,(0,0,a))
    layer('震荡器',(0,0,1.19),spin=.32)
    disc(.595,.304,1.03,steel,12)
    for z,r,k in [(.631,.319,trim),(.82,.329,brass),(.91,.396,paint),(1.019,.481,trim),(1.082,.364,lead)]:
        disc(z,r,.092,k,12)
    orb((0,0,1.098),(.276,.276,.213),glass2,2)
    rim((0,0,1.144),.294,.026,pulse)
    layer('弧光导环',(0,0,1.732),spin=-.167)
    rim((0,0,1.087),.903,.043,silver)
    rim((0,0,1.119),.846,.028,pulse)
    for a,c,s in steps(n):
        box((.861*c,.861*s,1.089),(.241,.122,.123),paint,(0,0,a))
    return east,front


def spectrum(e, paint, trim, pulse, glass2):
    n=profiles[e]
    bearing(.722,trim)
    layer('方位盘',(0,0,-.23),spin=.154)
    for z,r,col in [(-.076,.716,night),(.011,.757,trim),(.089,.725,paint),(.161,.59,lead)]:
        disc(z,r,.093,col,24)
    rivets(n,.602,.149,.054)
    layer('折射反射面',(0,0,.41),spin=-.096)
    for k in range(4):
        bevel_tube(Z,'z',.182+k*.072,.26+k*.072,.319+.182*k,.504+.182*k,
                   glass2 if k in [0,2] else silver,n*3,.036)
    rim((0,0,.472),1.046,.054,trim)
    for a,c,s in steps(n):
        box((.773*c,.773*s,.313),(.669,.092,.144),paint,(0,-.393,a))
        box((1.048*c,1.048*s,.484),(.195,.171,.139),lead,(0,0,a))
        box((1.048*c,1.048*s,.565),(.113,.086,.03),pulse,(0,0,a))
    layer('接收天线',(0,0,1.05))
    for k in range(3):
        a=(k/3+e/30)*m.tau
        c,s=m.cos(a),m.sin(a)
        strip((.863*c,.863*s,.441),(.134*c,.134*s,1.061),.055,brass)
    disc(.556,.103,.934,paint,12)
    disc(.511,.147,.175,glass2,12)
    for z in [.345,.602,1.007]:
        disc(z,.182,.051,pulse,12)
    layer('相位测头',(0,0,1.712),spin=.29)
    for z,r,col in [(1.082,.231,carbon),(1.144,.246,paint),(1.218,.202,trim),(1.292,.142,glass2)]:
        disc(z,r,.085,col,n)
    disc(1.351,.076,.046,pulse,8)
    return (4.3,-5.7,5.4),east


def harvester(e, paint, trim, pulse, glass2):
    n=[3,2,4,5,4,3][e]
    layer('采集框架',(-1.21,0,0))
    for x,r,w,col in [(-1.113,.857,.183,lead),(-1.008,.986,.099,trim),(-.917,.931,.121,paint)]:
        rod((x,0,0),r,w,col,X,n*4)
    for k in [-1,1]:
        box((-.217,k*.411,-.803),(1.824,.217,.226),carbon)
        box((-.214,k*.504,-.832),(1.62,.072,.068),silver)
    layer('集流管线',(-.444,0,0))
    rod((-.147,0,0),.354,1.61,lead,X,20)
    for a,c,s in steps(n):
        y,z=.569*c,.569*s
        rod((-.07,y,z),.315,1.57,paint,X,12)
        for i in range(5):
            rod((-.684+i*.236,y,z),.336,.062,brass if i!=3 else trim,X,16)
        box((-.117,.859*c,.859*s),(1.357,.161,.32),lead,(a,0,0))
        box((-.188,.943*c,.943*s),(.981,.036,.12),pulse,(a,0,0))
    layer('聚束前端',(.361,0,0))
    for x,r,col in [(.441,1,paint),(.542,.936,trim),(.609,.89,lead)]:
        rod((x,0,0),r,.115,col,X,4*n)
    layer('晶格拾取器',(1.059,0,0))
    for a,c,s in steps(n):
        y,z=.584*c,.584*s
        for x,r,col in [(.699,.347,carbon),(.791,.338,paint),(.899,.295,trim),(1.01,.283,silver),(1.095,.251,night)]:
            rod((x,y,z),r,.123,col,X,16)
        orb((1.084,y,z),(.193,.21,.21),glass2,2)
        rim((1.183,y,z),.184,.024,pulse,X)
    layer('分选爪',(1.789,0,0),axis=fwd,spin=.204)
    rod((.971,0,0),.211,.724,paint,X,n*3)
    rod((1.368,0,0),.231,.096,trim,X,n*3)
    for a,c,s in steps(n*2):
        box((1.472,.185*c,.185*s),(.219,.073,.099),steel,(a,0,0))
    rod((1.438,0,0),.109,.097,pulse,X,n*3)
    return (7,-4.3,3.4),(3.4,-6.3,4.2)

def gyro(e, paint, trim, pulse, glass2):
    n=profiles[e]
    layer('叉式轴承座',(0,0,-1.03))
    plate((0,0,-.893),octagon(1.02,.612,.192),.196,lead)
    plate((0,0,-.774),octagon(.913,.529,.169),.144,trim)
    for k in [-1,1]:
        box((k*.93,0,-.317),(.209,.491,.918),paint)
        for x,r,color in [(1,.233,brass),(1.102,.178,steel),(1.157,.093,pulse)]:
            rod((k*x,0,.024),r,.096,color,X,n)
    layer('俯仰架',(0,0,-.319),axis=fwd,motion=.11)
    for x in [-.86,.86]:
        rod((x,0,.026),.13,.218,steel,X,16)
    rim(Z,.798,.103,trim,Y)
    rim(Z,.782,.048,silver,(1.383,0,0))
    layer('偏航架',(0,0,.456),axis=up,spin=.165)
    rim(Z,.688,.073,paint,X)
    rim(Z,.661,.028,pulse,(0,1.369,0))
    for a,c,s in steps(4):
        rod((0,.648*c,.648*s),.109,.205,lead,(m.pi/2-a,0,0),n=10)
    layer('惯量飞轮',(0,0,1.203),spin=-.548)
    for z,r,h,k in [(-.12,.421,.119,paint),(0,.558,.138,lead),(.119,.431,.104,trim)]:
        disc(z,r,h,k,2*n)
    for a,c,s in steps(n):
        box((.475*c,.475*s,0),(.214,.119,.228),silver,(0,0,a))
    orb(Z,(.321,.321,.398),glass2,3)
    rim((0,0,.263),.249,.029,pulse)
    return (5,-7,3.7),front


def grid(e, paint, trim, pulse, glass2):
    count=[6,4,8,9,7,6][e]
    bearing(.898,trim)
    layer('导热底板',(0,0,-.231))
    disc(-.087,.985,.154,carbon,12)
    disc(.001,.978,.071,paint,12)
    disc(.068,.831,.109,lead)
    rivets(12,.887,.057)
    layer('磁通绕组',(0,0,.412))
    rim((0,0,.487),.66,.207,brass)
    for a,c,s in steps(count):
        box((.666*c,.666*s,.501),(.522,.29,.561),paint,(0,0,a))
        for j in [-1,1]:
            box((.666*c-j*.121*s,.666*s+j*.121*c,.495),(.539,.061,.602),trim,(0,0,a))
        box((.789*c,.789*s,.791),(.228,.087,.042),pulse,(0,0,a))
        box((.9*c,.9*s,.474),(.187,.223,.391),steel,(0,0,a))
        box((1.002*c,1.002*s,.467),(.047,.117,.24),lead,(0,0,a))
    layer('限流芯',(0,0,1.078),spin=.196)
    disc(.465,.363,.879,lead,18)
    for i in range(6):
        disc(.188+i*.134,.382,.096,glass2 if i%2 else silver,18)
    for z,r,col in [(.841,.439,night),(.93,.476,paint),(.987,.438,trim),(1.058,.391,glass2)]:
        disc(z,r,.087,col,12)
    layer('偏置调节器',(0,0,1.634),spin=-.26)
    rim((0,0,1.105),.321,.032,pulse)
    disc(1.136,.231,.131,steel,6)
    disc(1.189,.129,.068,carbon,6)
    return upper,front


def sextant(e, paint, trim, pulse, glass2):
    n=profiles[e]
    bearing(.751,trim)
    layer('测角台',(0,0,-.334))
    disc(-.083,.757,.174,paint,12)
    disc(.013,.676,.079,steel,24)
    for k in [-1,1]:
        box((-.036,.527*k,.222),(.836,.181,.417),lead)
        box((-.101,.632*k,.239),(.512,.048,.137),trim)
    layer('基准镜组',(-.737,0,.509))
    for z in [.484]:
        for x,r,t,col in [(-.881,.591,.191,trim),(-.695,.521,.217,lead),
                          (-.221,.472,.761,paint),(.245,.538,.173,brass)]:
            rod((x,0,z),r,t,col,X,n*3)
        for k in range(5):
            rod((-.493+k*.119,0,z),.504,.06,trim if k==1 else carbon,X,24)
        for y in [-.62,.62]:
            rod((-.092,y,z),.274,.276,paint,Y,n)
            rod((-.092,y*1.22,z),.15,.061,silver,Y,12)
        box((-.207,0,1.021),(.978,.282,.121),steel)
        for j in range(3):
            box((-.389+.192*j,0,1.097),(.093,.15,.037),pulse)
    layer('星标物镜',(.582,0,.747))
    for x,r,col in [(.395,.604,steel),(.508,.629,paint),(.639,.584,trim),(.713,.515,night)]:
        rod((x,0,.481),r,.116,col,X,n*3)
    orb((.694,0,.481),(.199,.476,.476),glass2,3)
    rim((.81,0,.481),.382,.026,pulse,X)
    layer('环形校准器',(1.672,0,1.14),pivot=(0,0,.481),axis=fwd,spin=.197)
    rim((.978,0,.481),.716,.049,silver,X)
    for j,(a,c,s) in enumerate(steps(n*2)):
        box((.972,.68*c,.481+.68*s),(.193,.223 if j%2==0 else .127,.067),paint if j%2 else trim,(a,0,0))
        if not j%2:
            box((1.077,.601*c,.481+.601*s),(.034,.141,.042),pulse,(a,0,0))
    return (6,-5.3,3.42),(3.61,-6,3.18)


design={32:burner,5:armor,42:bank,30:spectrum,28:harvester,17:gyro,37:grid,39:sextant}
if __name__=='__main__':
    keys=list(map(int,sys.argv[sys.argv.index("--")+2:])) or list(range(77,125))
    for k in keys:
        assert 77<=k<125
        g=data['hardware'][k]
        e=(k-77)%6
        print('Casting',k,g['name'],flush=True)
        eye,spread=design[g['series']](e,*uniform(g,e))
        finish_module(k,eye,spread)
    print('Completed',len(keys),'workshop editions',flush=True)
