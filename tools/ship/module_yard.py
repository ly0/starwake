"""Starwake original fitting-room mechanical miniatures.

blender --background --factory-startup -t 5 --python-exit-code 2 \
    -P tools/ship/module_yard.py -- web/media/modules [one or more part IDs]
Rigs have the same blueprint across their three physical scales. The HUD
identifies the actual installed frame size. No third-party meshes are used.
"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_module import *

scene.render.resolution_x = scene.render.resolution_y = 416
scene.cycles.samples = 20
scene.render.image_settings.quality = 94
scene.cycles.max_bounces = 5
glass = mat('Blue glass', (.007, .11, .26), .66, .15)
jadeglass = mat('Tours', (.011, .34, .23), .68, .14)
gold = mat('Gold solder', (.94, .51, .093), .84, .3)
ruby = mat('Brake red', (.57, .018, .035), .45)
sky = mat('Ice enamel', (.07, .38, .8), .54)
amberglow = mat('Amber filament', (1, .44, .023), .2, .17, 4.4)
violetglass = mat('Fumed quartz', (.32, .083, .59), .57, .12)
east = (4.7, -5.8, 3.8)
upper = (3.6, -5.1, 5.7)
front = (4.3, -6, 2.9)

def octagon(w, d, lip=.13):
    return [(w-lip,d),(-w+lip,d),(-w,d-lip),(-w,-d+lip),(-w+lip,-d),(w-lip,-d),(w,-d+lip),(w,d-lip)]


def auto_camera(eye):
    cam.location=eye
    face(cam)
    bpy.context.view_layer.update()
    # Bound the evaluated chamfers, sockets and bent conductors. Leave a
    # small transparent safe area for the condition indicator in the HUD.
    inv=cam.matrix_world.inverted()
    radius=0
    for obj in parts:
        local=inv @ obj.matrix_world
        for v in obj.data.vertices:
            a=local @ v.co
            radius=max(radius,abs(a.x),abs(a.y))
    cam.data.ortho_scale=radius*2.20


def finish_module(i, eye, spread=upper):
    assert len(layers)>=3
    for sign in [1,-1]:
        for idx, block in enumerate(layers):
            end=layers[idx+1]['start'] if idx+1<len(layers) else len(parts)
            for item in parts[block['start']:end]:
                item.location+=Vector(block['pull'])*sign
        auto_camera(spread if sign>0 else eye)
        scene.render.filepath=str(output/(str(i)+('-open' if sign>0 else '')+'.webp'))
        bpy.ops.render.render(write_still=True)
    export(i,eye,spread,base=200)
    for item in parts:
        mesh=item.data
        bpy.data.objects.remove(item,do_unlink=True)
        if not mesh.users:
            bpy.data.meshes.remove(mesh)
    parts.clear()


def disc(z,rad,depth,color,sides=32):
    rod((0,0,z),rad,depth,color,n=sides)


def bearing(r=.78, trim=brass):
    layer('固定座',(0,0,-.76))
    for rad,z,t,col in [(r*.86,-.51,.18,steel),(r,-.4,.094,trim),(r*1.03,-.34,.06,carbon),
                        (r,-.28,.064,silver),(r*.88,-.17,.17,lead)]:
        disc(z,rad,t,col,20)
    rivets(10,r*.93,-.227,.046)
    for a,c,s in steps(10):
        box((r*c,r*s,-.453),(.13,.18,.167),steel,(0,0,a))
    rim((0,0,-.1),r*.75,.039,trim)


def bus(n,r,z,tint,blocks=False):
    for j,(a,c,s) in enumerate(steps(n)):
        box((r*c,r*s,z),(.17,.17 if not blocks else .27,.19),silver if j%2 else brass,(0,0,a))
        box(((r+.09)*c,(r+.09)*s,z),(.028,.104,.049),tint,(0,0,a))


def crate(i):
    paint,tint=(orange,amberglow) if i==1 else (plum,violetblue)
    layer('导轨',(0,0,-.7))
    for k in [-1,1]:
        box((0,k*.58,-.582),(2.5,.16,.23),lead)
        box((0,k*.58,-.464),(2.5,.087,.033),brass)
    for x in [-.9,0,.9]:
        box((x,0,-.61),(.15,1.4,.15),silver)
    layer('气密舱',(0,0,0))
    box((0,0,0),(2.4,1.23,.92),steel,edge=.15)
    for j in range(5):
        x=(j-2)*.468
        plate((x,0,.477),octagon(.212,.649,.076),.183,paint)
        for side in [-1,1]:
            box((x,.629*side,0),(.435,.096,.81),paint)
            for b in [-1,1]:
                box((x+.116*b,.679*side,-.012),(.071,.058,.73),brass if i==1 else cobalt)
        box((x,0,.569),(.318,.64,.047),carbon)
        for k in range(3):
            box((x,(k-1)*.182,.604),(.269,.105,.05),steel if k!=1 else tint)
    layer('闩框',(.88,0,.13))
    for x,r,col in [(1.18,.51,carbon),(1.23,.47,silver),(1.3,.379,paint),(1.35,.255,steel)]:
        rod((x,0,0),r,.11,col,X,8)
    rim((1.404,0,0),.205,.025,tint,X)
    for side in [-1,1]:
        box((1.243,.547*side,0),(.14,.18,1.23),lead)
    layer('横梁',(0,0,.769))
    for j in [-1,0,1]:
        x=j*1.11
        box((x,0,.62),(.101,1.46,.153),silver)
        for side in [-1,1]:
            box((x,.697*side,0),(.112,.1,1.29),lead)
            box((x,.741*side,.24),(.102,.03,.186),tint)
    if i==15:
        for x in [-.566,.566]:
            rim((x,0,0),1,.082,brass,X)
            rim((x,0,0),.903,.033,opal,X)
    return front


def cells(i):
    # Laminated capacitors, hydraulic reservoirs and service canisters.
    paint,tint,count={
      2:(sky,ice,4),9:(navy,ice,3),14:(plum,opal,4),33:(ruby,ember,3),
      34:(sky,ice,2),38:(orange,amberglow,1),42:(cobalt,violetblue,6),46:(green,mint,3)}[i]
    layer('连接排',(0,0,-.8))
    for z,col,w in [(-.617,steel,.17),(-.512,brass,.063),(-.435,carbon,.139)]:
        plate((0,0,z),octagon(1.03,.767,.2),w,col)
    for x in [-.84,-.55,-.26,.26,.55,.84]:
        box((x,-.754,-.423),(.097,.089,.102),tint)
    locs={1:[(0,0)],2:[(-.46,0),(.46,0)],3:[(-.695,0),(0,0),(.695,0)],
          4:[(-.423,-.333),(.423,-.333),(-.423,.333),(.423,.333)],
          6:[(x,y) for x in [-.66,0,.66] for y in [-.34,.34]]}[count]
    r={1:.636,2:.432,3:.324,4:.316,6:.306}[count]
    layer('封装筒',(0,0,.08))
    for x,y in locs:
        rod((x,y,.05),r*.912,.97,paint,n=20)
        for dz in [-.31,-.225,.395,.487]:
            rod((x,y,dz),r,.069,brass if dz<0 else silver,n=20)
        for z in [.36,-.165]:
            rim((x,y,z),r*.915,.019,tint)
        for a,c,s in steps(6):
            box((x+r*.918*c,y+r*.918*s,.071),(.045,r*.556,.393),carbon,(0,0,a))
            box((x+r*.943*c,y+r*.943*s,.071),(.044,r*.237,.256),tint,(0,0,a))
    layer('调节阀',(0,0,.91))
    for x,y in locs:
        rod((x,y,.561),r*.812,.132,lead,n=12)
        rod((x,y,.635),r*.621,.06,gold,n=8)
        orb((x,y,.66),(r*.392,r*.392,.087),tint,2)
    layer('外管路',(0,-.8,.2))
    for sign in [-1,1]:
        for z in ([.264,.13,-.027] if i==46 else [.01]):
            pipe([(x,y*sign,z+dz) for x,y,dz in [(-.96,.572,-.35),(-.823,.89,.07),(0,.91,.09),(.79,.89,0),(.952,.572,-.35)]],.051,blush if sign>0 else brass)
        box((0,sign*.864,-.135),(.18,.15,.598),steel)
    if i==33:
        box((0,-.958,.03),(.454,.075,.164),pearl)
        box((0,-.959,.03),(.158,.074,.451),pearl)
    if i==38:
        for j in range(6):
            rim((0,0,-.25+j*.123),.762,.049,blush)
    return east


def iris(i):
    count,paint,tint,optic={
      4:(6,cobalt,ice,glass),6:(8,garnet,ember,ruby),8:(3,green,mint,jadeglass),
      11:(10,orange,amberglow,blush),12:(6,pearl,violetblue,glass),13:(4,jade,mint,jadeglass),
      16:(8,plum,opal,violetglass),30:(3,gold,ice,glass),39:(4,pearl,amberglow,blush),
      40:(8,sky,ice,glass),44:(5,green,mint,jadeglass)}[i]
    bearing(.853,paint)
    layer('聚光栅',(0,0,.02),spin=.13)
    disc(-.01,.826,.18,carbon)
    for r,z,col in [(.836,.032,brass),(.773,.10,tint),(.711,.129,silver),(.654,.091,paint)]:
        rim((0,0,z),r,.042,col)
    for j,(a,c,s) in enumerate(steps(count,m.pi/count)):
        r=.94
        box((r*c,r*s,.045),(.438,min(.628,3.43/count),.343),paint,(0,0,a),.061)
        box((r*c,r*s,.222),(.305,min(.43,2.72/count),.023),brass if j%2 else silver,(0,0,a))
        box(((r+.035)*c,(r+.035)*s,.236),(.124,.074,.03),tint,(0,0,a))
        box(((r+.25)*c,(r+.25)*s,.018),(.109,.217,.156),steel,(0,0,a))
    layer('透光体',(0,0,.92))
    orb((0,0,.117),(.648,.648,.457 if i not in (8,13,30,44) else .227),optic)
    rim((0,0,.285),.58,.032,gold)
    for r in [.476,.385,.32]:
        rim((0,0,.117+(.457 if i not in (8,13,30,44) else .227)*m.sqrt(1-r*r/.42)),r,.021,tint)
    if i in (8,13,30,44):
        rod((0,0,.684),.144,.832,brass)
        for j in range(4):
            z=.426+.166*j
            rod((0,0,z),.264-.021*j,.101,silver,n=6)
            rim((0,0,z+.057),.185-.02*j,.024,tint)
        orb((0,0,1.087),(.111,.111,.137),tint)
    else:
        orb((0,0,.578),(.17,.17,.077),tint,2)
    layer('分瓣阵列',(0,0,1.57),spin=-.082)
    for j,(a,c,s) in enumerate(steps(count)):
        out=1.23 if i in (8,11,12,13,30,40,44) else 1.009
        z=.99 if i in (8,13,30,44) else .51 if i in (4,11,12) else .264
        start=(.77*c,.77*s,.112)
        stop=(out*c,out*s,z)
        strip(start,stop,.133,lead)
        box(stop,(.251,.183,.165),silver,(0,0,a))
        box((out*c,out*s,z+.116),(.132,.129,.113),tint,(0,0,a))
        if i in (8,11,30):
            length={8:.83,11:.655,30:.477}[i]
            box((out*c,out*s,z+.043),(.152,length,.085),paint,(0,.13,a))
            for side in [-1,1]:
                box((out*c-side*s*length*.5,out*s+side*c*length*.5,z+.036),(.216,.085,.13),brass,(0,0,a))
    if i in (4,12,16,40):
        for k in range(1+(i in [12,40])):
            rim((0,0,.435+k*.17),1.237 if i in [12,40] else .98,.021 if k else .037,tint)
    return upper if i in [6,11,16,39,40] else east

def stack(i):
    # Survey, cooling, rock processors and an engine bell have an axial
    # body and separate rotating collars. The proportions differ by role.
    paint,tint,cap,r,n={
        7:(pearl,ice,glass,.532,1),27:(orange,amberglow,blush,.502,1),
        28:(sky,ice,glass,.363,2),31:(gold,ember,ruby,.326,3),32:(navy,ice,glass,.751,1)}[i]
    axes=[(0.,0.)] if n==1 else [(.456*s,0.) for s in [-1,1]] if n==2 else [(c*.511,s*.511) for a,c,s in steps(3,m.pi/2)]
    layer('支承架',(-.85,0,-.32))
    for x,col,radius in [(-1.018,steel,.74),(-.918,brass,.768),(-.832,lead,.795)]:
        rod((x,0,0),radius,.159,col,X,10)
    for a,c,s in steps(6):
        box((-.803,.691*c,.691*s),(.511,.28,.162),paint,(a,0,0))
    box((-.195,0,-.646),(1.588,1.087,.173),carbon)
    for y in [-.447,.447]:
        box((-.183,y,-.733),(1.615,.133,.16),silver)
    layer('隔热套',(0,0,0))
    for y,z in axes:
        rod((-.105,y,z),r,1.446,paint,X,20)
        for k in range(6):
            x=-.63+.205*k
            rod((x,y,z),1.05*r,.051,brass if k%2 else lead,X,20)
        for a,c,s in steps(6):
            box((-.127,y+.988*r*c,z+.988*r*s),(1.217,.092,.172*r/.49),silver,(a,0,0))
            box((.074,y+1.074*r*c,z+1.074*r*s),(.521,.036,.06),tint,(a,0,0))
    layer('环状导体',(.84,0,.122),axis=fwd,spin=.23)
    for y,z in axes:
        for x,rad,mat2 in [(.57,1.02,carbon),(.657,1.097,brass),(.737,1.03,steel),(.797,.831,cap)]:
            rod((x,y,z),r*rad,.11,mat2,X,24)
        rim((.849,y,z),.7*r,.028,tint,X)
        orb((.84,y,z),(.131,r*.51,r*.51),cap)
        rim((.94,y,z),r*.386,.024,tint,X)
        for a,c,s in steps(8):
            box((.8,y+.91*r*c,z+.91*r*s),(.178,.22*r,.255*r),silver,(a,0,0))
    layer('分段散热片',(1.61,0,.16),axis=fwd,spin=-.15)
    for y,z in axes:
        if i==7:
            for x,rad,paint2 in [(1.02,.613,pearl),(1.13,.726,glass),(1.20,.792,silver)]:
                rim((x,y,z),rad,.049,paint2,X)
            for a,c,s in steps(4):strip((.694,.363*c,.363*s),(1.32,.842*c,.842*s),.065,brass)
        else:
            for j,(a,c,s) in enumerate(steps(12 if n==1 else 6)):
                span=.76 if i==32 else .548 if i!=31 else .36
                box((.943,y+r*.923*c,z+r*.923*s),(span,.213*r,.277*r),paint if j%2 else steel,(a,0,0))
                box((1.06,y+r*1.049*c,z+r*1.049*s),(.172,.046,.088),amber if j%2 else silver,(a,0,0))
            rim((1.053,y,z),r*.697,.031,tint,X)
    return (5.5,-4.8,3.46)


def rotor(i):
    n,paint,tint={10:(12,jade,mint),29:(3,orange,amberglow),37:(6,garnet,ember)}[i]
    bearing(.894,paint)
    layer('转子',(0,0,.11),spin=.48)
    disc(.037,.763,.26,lead,20)
    for j,(a,c,s) in enumerate(steps(n)):
        if i==29:
            for r,z,w,h,rot in [(.765,.235,.852,.28,-.21),(1.041,.576,.598,.213,-1.013),
                                (.996,.862,.402,.146,.64)]:
                box((r*c,r*s,z),(w,.278,h),paint,(0,rot,a),.057)
                box((r*c,r*s,z+.089),(w*.77,.301,.071),silver,(0,rot,a))
            rod((1.079*c,1.079*s,.46),.155,.356,lead,(m.pi/2,0,a),12)
            box((.797*c,.797*s,.986),(.147,.198,.126),gold,(0,0,a))
        else:
            box((.707*c,.707*s,.214),(.692,.223 if i==10 else .397,.323),paint,(.29 if i==10 else 0,0,a+.313),.076)
            box((.71*c,.71*s,.381),(.413,.086,.031),tint,(0,0,a+.313))
        rod((.541*c,.541*s,.417),.055,.067,silver,n=6)
    layer('轴套',(0,0,1.06))
    for z,r,d,col in [(.241,.377,.34,lead),(.416,.38,.093,silver),(.501,.279,.13,brass),(.588,.21,.114,glass)]:
        disc(z,r,d,col,12)
    orb((0,0,.671),(.169,.169,.104),tint)
    layer('回路',(0,0,1.69))
    for r,z,t,col in [(.455,.352,.038,steel),(.483,.405,.024,tint),(.425,.633,.032,brass)]:
        rim((0,0,z),r,t,col)
    for a,c,s in steps(6):
        strip((.447*c,.447*s,.36),(.424*c,.424*s,.648),.049,silver)
    if i==37:
        for tilt in [-.441,.441]:
            rim((0,0,.102),1.184,.069,blush,(tilt,0,.38))
            rim((0,0,.102),1.132,.029,ember,(tilt,0,.38))
    return upper if i!=29 else front


def tiles(i):
    paint,tint={35:(ruby,ember),36:(cobalt,ice),41:(lead,amberglow),43:(orange,amberglow),45:(plum,opal)}[i]
    layer('快拆座',(0,0,-.787))
    for j,col in enumerate([steel,brass,carbon,silver]):
        plate((0,0,-.361+j*.093),octagon(1.017,.862,.193),.105,col)
    for j in range(8):
        for y in [-.873,.873]:
            box(((j-3.5)*.18,y,-.245),(.076,.08,.241),gold)
    layer('连接板',(0,0,.028))
    plate((0,0,-.027),octagon(.974,.82,.092),.139,green if i==36 else paint)
    for dx in [-.88,.88]:
        for dy in [-.728,.728]:
            rod((dx,dy,.07),.071,.114,silver,n=6)
    for j in range(8):
        for x in [-.769,.769]:
            box((x,(j-3.5)*.149,.072),(.379,.08,.046),tint if j%3==0 else brass)
    layer('导热板',(0,0,.72))
    if i in [35,41]:
        for j in range(-1,2):
            for side in [-1,1]:
                p=(j*.664,.335*side,.144+.057*(j==0))
                plate(p,octagon(.309,.319,.095),.234,paint,.073)
                for a in [-1,1]:
                    box((p[0]+a*.135,p[1],p[2]+.14),(.094,.443,.053),steel if i==35 else brass)
    else:
        for j in range(-1,2):
            box((.411*j,0,.122),(.354,1.376,.106),night)
            for k in [-1,0,1]:
                box((.411*j,.428*k,.212),(.318,.364,.118),paint if j%2 else steel)
                for side in [-1,1]:
                    box((.411*j+side*.118,.428*k,.284),(.051,.251,.036),tint if not k else gold)
    layer('罩壳',(0,0,1.37))
    if i==43:
        for j in range(-5,6):
            box((.151*j,0,.456),(.079,1.286,.459),blush if j%2 else gold)
        for k in [-1,1]:
            box((0,k*.609,.558),(1.698,.137,.187),lead)
            box((0,k*.67,.561),(1.38,.036,.043),tint)
    elif i in [35,41]:
        plate((0,0,.391),octagon(.615,.573,.262),.145,brass if i==41 else ruby)
        if i==35:
            for angle in [0,m.pi/2]:
                box((0,0,.485),(.222,.861,.072),pearl,(0,0,angle))
        else:
            for x,col in [(-.228,lead),(0,silver),(.228,lead)]:
                for side in [-1,1]:box((x,.138*side,.493),(.145,.374,.103),col,(0,0,side*.543))
    else:
        disc(.324,.482,.122,lead,8)
        disc(.418,.428,.13,paint,8)
        disc(.511,.282,.098,tint,8)
        disc(.541,.21,.114,night,8)
        disc(.61,.119,.044,tint,8)
        for a,c,s in steps(8,m.pi/8):
            box((.543*c,.543*s,.369),(.18,.179,.151),silver,(0,0,a))
    return upper if i!=43 else front


def rig(i):
    n=i-47
    color=[orange,plum,cobalt,pearl,jade,sky,green,gold,garnet,blush][n]
    signal=[amberglow,opal,ice,amber,mint,ice,mint,amberglow,ember,amberglow][n]
    layer('连接插片',(0,0,-.61))
    for z,thick,c in [(-.292,.12,lead),(-.21,.07,brass),(-.11,.142,carbon)]:
        plate((0,0,z),octagon(.956,.856,.197),thick,c)
    for j in range(10):
        x=(j-4.5)*.153
        box((x,-.903,-.166),(.089,.274,.104),gold)
    for sy in [-1,1]:
        for sx in [-1,1]:
            rod((sx*.832,sy*.691,-.106),.076,.352,silver,n=8)
    layer('线路板',(0,0,.057))
    plate((0,0,-.016),octagon(.885,.78,.147),.133,color)
    for x in [-.736,.736]:
        for j in range(6):
            y=(j-2.5)*.2
            box((x,y,.112),(.192,.125,.11),lead)
            box((x,y,.181),(.096,.092,.052),signal if j%3==1 else silver)
    for i2 in [-1,1]:
        for j in range(5):
            x=(j-2)*.205
            box((x,i2*.529,.085),(.109,.434,.083),brass)
    layer('调制单元',(0,0,.773),spin=-.092 if n%2 else 0)
    sides=[6,8,16,6,4,5,12,8,6,10][n]
    for j,c in enumerate([steel,lead,brass,color]):
        rod((0,0,.161+j*.07),.657-.027*j,.111,c,n=sides)
    rivets(sides,.49,.437,.036)
    disc(.446,.431,.089,carbon,sides)
    layer('嵌件',(0,0,1.346))
    if n in [1,3,4]:
        for j in range(-1,2):
            box((.212*j,0,.529),(.146,.477 if n==4 else .562-.165*abs(j),.157),signal if j==0 or n==1 else silver)
    elif n in [0,5,8,9]:
        for a,c,s in steps([3,3,3,3,3,4,3,3,5,6][n]):
            box((.23*c,.23*s,.549),(.296,.114,.124),signal,(0,0,a+.351))
        rod((0,0,.564),.089,.136,gold,n=8)
    else:
        for j in range(2):
            rim((0,0,.552+j*.069),.326-j*.154,.048,signal if j==0 else gold)
        orb((0,0,.502),(.117,.117,.115),signal)
    return (2.8,-5.3,7.3)

def build_slot(i):
    if i in (1,15): return crate(i)
    if i in (2,9,14,33,34,38,42,46): return cells(i)
    if i in (4,6,8,11,12,13,16,30,39,40,44): return iris(i)
    if i in (7,27,28,31,32): return stack(i)
    if i in (10,29,37): return rotor(i)
    if i in (35,36,41,43,45): return tiles(i)
    return rig(i)


choosable=[k for k in range(1,57) if k not in (3,5) and not 17<=k<=26]
if __name__=="__main__":
    keys=list(map(int,sys.argv[sys.argv.index("--")+2:])) or choosable
    for i in keys:
        assert i in choosable
        print('Outfit assembly',i,flush=True)
        eye=build_slot(i)
        finish_module(i,eye)
    print('Completed',len(keys),'mechanical portraits',flush=True)
