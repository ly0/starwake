"""Starwake / Far Harbours. Procedural miniatures & orbital linked primitives.
Blender --background --factory-startup -t 6 --python-exit-code 2 \
    -P tools/ship/harbor_yard.py -- web/art/mill [first-id [last-id]]
The same part meshes drive in-world vessels, catalogue plates and inspection.
"""
from pathlib import Path
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_module import *
from ship_furnace import instrument as shipboard
from harbor_foundry import harbor_city, harbor_shadows
from relay_forge import instruments as spectrum

scene.render.resolution_x = scene.render.resolution_y = 424
scene.cycles.samples = 18
scene.render.image_settings.quality = 94
scene.cycles.max_bounces = 4

sun = mat('Solar alloy', (.94, .52, .084), .82, .26)
leaf = mat('Edaphic', (.28, .48, .027), .57)
blue = mat('Nacre', (.028, .32, .68), .61)
aubergine = mat('Crystal iris', (.35, .057, .42), .66)
brine = mat('Oil bath', (.01, .23, .225), .71)
lemon = mat('Electrum', (.98, .78, .092), .21, .27, 4)
coral = mat('Blossom', (.94, .096, .42), .18, .16, 4)
carmine = mat('Signal lacquer', (.68, .015, .028), .44)
hazel = mat('Ivory glaze', (.81, .68, .41), .55)
glaze = mat('Ultramarine', (.011, .034, .127), .6, .14)
colors = [(cobalt, white, ice), (orange, silver, ice), (pearl, brass, mint),
          (jade, pearl, lemon), (plum, white, opal), (brine, sun, mint),
          (garnet, white, amber), (white, cobalt, violetblue), (blue, white, ice),
          (hazel, plum, opal), (brass, pearl, amber), (carmine, steel, ice)]
eye = (4.9, -6, 3.7)
low = (4.3, -6, 2.35)
high = (4.4, -5.3, 5.9)
close = (5, -6.9, 5)
front = (6, -3.4, 3.2)

def bound(look):
    cam.location = look
    face(cam)
    bpy.context.view_layer.update()
    inv = cam.matrix_world.inverted()
    ext = 0
    for obj in parts:
        matview = inv @ obj.matrix_world
        for v in obj.data.vertices:
            a = matview @ v.co
            ext = max(ext, abs(a.x), abs(a.y))
    return ext * 2.2

def casting(x):
    catalog, branch, role = x['group'], x['branch'], x['role']
    k, q = x['id'], x.get('stats', {})
    paint, vein, glow = colors[(k * 5 + k // 7) % len(colors)]
    draw = {'base': facility, 'module': industry, 'rig': boards,
            'planet': facility, 'drone': glider, 'neural': cortex,
            'supply': crate, 'study': manuscript, 'rift': keyline, 'electronic': spectrum, 'capital': shipboard}
    if 8519<=k<=8714:
        from retorts import cast
        cast(k)
        return
    if branch=='cloudGas':
        from dewglass import cast
        cast(k)
        return
    if branch=='partsShop':
        from lathes import cast
        cast(k)
        return
    if branch=='districtParts':
        from deckworks import cast
        cast(k)
        return
    if branch=='salvageParts':
        from reclaimer import cast
        cast(k)
        return
    if x.get('applies'):
        from workcell import kit
        kit(k)
        return
    if 5370 <= k <= 5373 or k in (5383,5384) or 5387 <= k <= 5392:
        from firing_room import emit
        emit(k)
        return
    if 5374 <= k <= 5382 or k in (5385,5386,8332):
        from guard_ring import emit
        emit(k)
        return
    if branch == 'siegeStock' or 5393 <= k <= 5398:
        from breakwater import emit
        emit(k)
        return
    if branch in ('bombBay','bombRound'):
        from drop_tube import emit
        emit(k)
        return
    if branch in ('limiter','focusScript','massCoil'):
        from collar_field import emit
        emit(k)
        return
    if branch == 'refraction':
        from prism_ampoule import emit
        emit(k)
        return
    if branch == 'radialPulse':
        from ring_projector import emit
        emit(k)
        return
    if branch in ('sphereBay', 'sphereRound'):
        from sphere_carousel import emit
        emit(k-8129)
        return
    if branch == 'stabilizer':
        from resonant_drive import emit
        emit(k-8121)
        return
    if branch == 'nullifier':
        from wakecoil import emit
        emit(k-8117)
        return
    if branch == 'mandate':
        from mandate import emit
        emit(k-8111)
        return
    if branch == 'fighter':
        from airframe import forge
        look = forge(k)
    elif branch in ('xlGun','xlRack','xlStock'):
        from heavy_forge import battery, ammunition
        if branch=='xlStock':look=ammunition(k,role,x['flight'],paint,vein,glow)
        else:look=battery(k,role,paint,vein,glow)
    else:look = draw[catalog](k, branch, role, q, paint, vein, glow)
    width = bound(look)
    field = branch == 'mobile'
    dock = branch in ('haven','works','foundry')
    grid = branch in ('relay', 'orbit', 'center') or role in ('claim', 'hub', 'tower')
    bake = harbor_shadows() if field or dock or grid or branch == 'fighter' or layers[0]['role'] in ('贯通主轴', '潮环立柱') else None
    if (field or dock or grid or branch == 'fighter') and os.getenv('SW_BLENDER_SOURCES'):
        folder = Path(os.environ['SW_BLENDER_SOURCES']).resolve()
        folder.mkdir(parents=True, exist_ok=True)
        # Keep the actual view, layers and materials editable outside the game.
        cam.location = look
        face(cam)
        cam.data.ortho_scale = width
        bpy.context.preferences.filepaths.save_version=0
        stem = 'Fighter' if branch == 'fighter' else 'Citadel' if dock else 'Tower' if role == 'tower' else 'Infrastructure' if grid else 'Deployable'
        bpy.ops.wm.save_as_mainfile(filepath=str(folder / f'{stem}-{k}.blend'), compress=True, copy=True)
    export(k, look, high, base=10000, occlusion=bake)
    render(k, look, width)
    for mesh in list(bpy.data.meshes):
        if not mesh.users:
            bpy.data.meshes.remove(mesh)

def disk(z, r, h, p, n=16):
    return rod((0,0,z), r,h,p,n=n)

def sector(radius, width, start, length, z, thick, metal):
    """A curved, separate, bevelled tramdeck. Continuous hulls are darker."""
    n = max(3, int(length * 11))
    pts = [(m.cos(start + length*i/n), m.sin(start + length*i/n)) for i in range(n+1)]
    outer = [((radius+width/2)*c,(radius+width/2)*s) for c,s in pts]
    inner = [((radius-width/2)*c,(radius-width/2)*s) for c,s in reversed(pts)]
    # Quads on each side of the arc avoid a long concave cap.
    mesh = bpy.data.meshes.new('Concourse')
    pos = []
    faces = []
    for i, (o, j) in enumerate(zip(outer,reversed(inner))):
        pos.extend([(*o,z-thick/2),(*o,z+thick/2),(*j,z+thick/2),(*j,z-thick/2)])
        if i == n: break
        u = 4*i
        for w in range(4):
            q = (w+1)%4
            faces.append((u+w,u+4+w,u+4+q,u+q))
    faces.extend([(0,1,2,3),(4*n+3,4*n+2,4*n+1,4*n)])
    mesh.from_pydata(pos, [], faces)
    mesh.update()
    obj = bpy.data.objects.new('Tramdeck', mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj
    build(metal, min(.016,thick*.19))

def facility(k, b, r, q, paint, vein, glow):
    if b == 'mobile':
        from outframes import deployable
        return deployable(k, r)
    if b == 'haven':
        from ramparts import RAMPARTS
        return RAMPARTS[k]()
    if b in ('works','foundry'):
        from ironworks import INDUSTRIES
        return INDUSTRIES[k]()
    if b in ('relay', 'orbit') or r in ('claim','hub'):
        from backbone import NETWORK
        return NETWORK[k]()
    if b == 'center':
        from colonies import CENTERS
        return CENTERS[k]()
    if r == 'tower':
        from watchtowers import tower
        return tower(k, q)
    if r in ('bastion','civic'):
        return harbor_city(k, b, r, q, paint, vein, glow)
    frame = (k//3)%3
    n = 3 + k%4
    layer('骨架', (0,0,-.65))
    disk(-.14, .52, 1.32, carbon, n*2)
    disk(-.07, .61, .23, steel, n*2)
    disk(-.68, .64, .15, vein, n*2)
    disk(-.84, .34, .29, lead)
    rim((0,0,-.88),.32,.045,glow)
    if frame==1:
        disk(-.32, .89, .14, steel)
        rim((0,0,-.25), .79, .042, glow)
    layer('承运架', (0,0,-.3))
    for a,c,s in steps(n,.3):
        rot=(0,0,a)
        box((.76*c,.76*s,-.04),(1,.19,.17),steel,rot)
        box((1.1*c,1.1*s,-.03),(.37,.35,.6),carbon,rot)
        if frame==0:
            rod((1.12*c,1.12*s,.26), .17, 1.35, lead, n=12)
            rod((1.12*c,1.12*s,.96), .091, .12, glow,n=12)
        elif frame==1:
            strip((1.08*c,1.08*s,-.13),(1.46*c,1.46*s,-.99),.13,vein)
            box((1.42*c,1.42*s,-.96),(.17,.26,.49),steel,rot)
        else:
            box((1.07*c,1.07*s,.1),(.69,.24,.42),vein,rot)
            box((1.43*c,1.43*s,.1),(.08,.19,.28),glow,rot)
    layer('隔离舱', (0,0,.44))
    for a,c,s in steps(n,.3):
        a+=m.pi/n
        c,s=m.cos(a),m.sin(a)
        box((.59*c,.59*s,.03),(.26,.32,.78),paint,(0,0,a),.06)
        box((.73*c,.73*s,.18),(.045,.23,.054),glow,(0,0,a))
        box((1.10*m.cos(a-m.pi/n),1.10*m.sin(a-m.pi/n),-.09),(.41,.37,.32),paint,(0,0,a-m.pi/n))
    layer('信标', (0,0,1.06), spin=.052)
    disk(.52,.54,.18,vein,n*2)
    disk(.63,.44,.13,steel)
    if r in ('lens','ear','radio','observer','pin','labs','assay','weather','lookout','static','guide','flare','quiet','light','finder'):
        rod((0,0,.92),.083,.69,silver)
        for sz,height in [(.48,1.05),(.32,1.28)]:
            rim((0,0,height),sz,.064,paint,(0,.37,0))
            for a,c,s in steps(3):
                strip((0,0,height),(sz*c*.93,sz*s,height-sz*c*.36),.049,vein)
        orb((0,0,1.32),(.14,)*3,glow)
    else:
        disk(.78,.31,.23,paint,n*2)
        disk(.91,.24,.069,glow)
        disk(.943,.155,.07,lead)
    return eye

def hull(pos, sections, paint, edge=.03):
    """Keel with six-point frames along the local forward (+X) axis."""
    mesh=bpy.data.meshes.new('Longitudinal seam')
    pts,faces=[],[]
    for i,(x,w,h,z) in enumerate(sections):
        ring=[(w,0),(.71*w,h),(-.71*w,h),(-w,0),(-w*.68,-h),(w*.68,-h)]
        pts += [(x,y,z+t) for y,t in ring]
        if i == 0: continue
        for j in range(6):
            p=6*(i-1)+j
            q=6*(i-1)+(j+1)%6
            faces.append((p,q,q+6,p+6))
    faces.extend([tuple(reversed(range(6))),tuple(range(len(pts)-6,len(pts)))])
    mesh.from_pydata(pts,[],faces)
    mesh.update()
    obj=bpy.data.objects.new('Longitudinal seam',mesh)
    bpy.context.collection.objects.link(obj)
    obj.location=pos
    bpy.context.view_layer.objects.active=obj
    build(paint,edge)

def glider(k,b,r,q,paint,vein,glow):
    long = r in ('heavy','sentry','mine','support')
    reach = .44+(k%5)*.13
    sign = 1 if k%3!=2 else -1
    wide = .49
    wing = .77+.12*(k%4)
    flavor=next((j for j,tag in enumerate(['arc','heat','impact','pulse']) if q.get(tag)),k%4)
    if b in ('harvest','scrap'): paint,vein,glow=orange,pearl,ice
    if b in ('tender','tug'): paint,vein,glow=white,jade,mint
    if b == 'patrol': paint,vein,glow=colors[[7,1,10,8][flavor]]
    layer('龙骨', (0,0,-.44))
    hull(Z,[(-1.18,.23,.16,.05),(-.94,wide,.21,0),(.08,wide+.04,.28,.028),(.79,.28,.17,-.02),(1.16,.096,.062,-.11)],carbon)
    hull((-.08,0,.26),[(-.88,.15,.039,-.04),(-.3,.31,.13,.06),(.22,.27,.168,.04),(.63,.23,.06,-.05)],glaze,.016)
    box((.83,0,.147),(.081,.23,.034),glow,(0,.31,0))
    for j in [-1,1]:
        for d,x,c in [(.178,-1.147,steel),(.151,-1.27,lead),(.113,-1.294,glow)]:
            rod((x,j*.179,.00),d,.122,c,X,16)
    layer('背甲',(0,0,.91))
    for j in [-1,1]:
        hull((-.02,j*wide*.73,.18),[(-1.04,.08,.084,.02),(-.68,.17,.12,.05),(-.23,.131,.16,.05),(.31,.1,.11,.025),(.56,.067,.074,-.03)],paint)
        strip((-.63,wide*.73*j,.35),(-.19,wide*.73*j,.375),.036,vein)
        box((-.3,wide*.99*j,.249),(.217,.039,.045),glow)
    hull((.04,0,.09),[(.3,.31,.057,.095),(.46,.33,.075,.059),(.74,.294,.079,-.025),(1.19,.103,.065,-.14)],vein)
    for j in [-1,1]:
        layer('左舷' if j==1 else '右舷',(0,j*.72,.12))
        for n,(x,d,z,col) in enumerate([(-.29,.41,.03,steel),(-.24,.37,.112,paint)]):
            x0=x-sign*reach
            blade=[(x-d,j*.2),(x+d*.75,j*.2),(x0+.24,j*wing),(x0-.16,j*wing)]
            plate((0,0,z),blade,.111 if not n else .075,col,.022)
        strip((.14,j*.23,.103),(.26-sign*reach,j*wing*.933,.107),.051,vein)
        x0=-.15-sign*reach*.61
        if long:
            hull((x0,wing*j,.078),[(-.74,.107,.085,.01),(-.11,.17,.16,.018),(.39,.145,.126,0),(.78,.05,.063,-.057)],paint)
            strip((x0-.47,j*wing,.18),(x0-.25,j*(wing+.15),.45+.24*(k%2)),.107,vein)
            rod((x0-.78,wing*j,.081),.098,.085,glow,X,16)
        else:
            orb((x0,wing*j,0),(.32,.19,.18),paint)
            rim((x0+.08,wing*j,0),.182,.024,silver,X)
            orb((x0+.31,wing*j,0),(.052,.103,.103),glow)
        for z in [-1,1] if r in ('jam','paint','dim','snare','drain','mute','sentry') else [-1]:
            strip((x0,j*wing,0),(x0-.18,j*(wing+.14),z*.33),.064,steel)
            box((x0,j*(wing+.14),z*.36),(.65,.095,.19),vein,(0,-z*.09,0))
            box((x0+.315,j*(wing+.14),z*.38),(.09,.074,.131),glow)
    layer('任务舱架',(.93,0,-.26))
    if b in ('harvest','scrap'):
        for j in [-1,1]:
            strip((-.183,.294*j,-.09),(.69,.622*j,-.33),.135,lead)
            hull((1.07,j*.61,-.32),[(-.61,.115,.084,0),(-.03,.18,.164,0),(.29,.112,.086,.01)],paint)
            box((1.23,.512*j,-.32),(.21,.07,.081),glow)
            rod((1.39,.61*j,-.32),.084,.12,steel,X,12)
    elif b in ('tender','spectrum','mixed'):
        for i in [0,1]:
            rim((-.32+i*.2,0,0),.57+.07*i,.039,glow if i else vein,X)
        orb((.23,0,-.31),(.28,.24,.19),steel)
        rim((.23,0,-.39),.224,.033,glow)
    else:
        for j in [-1,1]:
            x0=.43+reach*.17
            hull((x0,j*.38,-.126),[(-.48,.123,.07,0),(-.25,.15,.13,0),(.19,.124,.11,0),(.61,.061,.059,.033)],steel)
            box((x0+.18,j*.38,-.09),(.29,.176,.17),paint)
            box((x0+.34,j*.38,-.089),(.045,.161,.145),glow)
    return close

def manuscript(k,b,r,q,paint,vein,glow):
    layer('护封',(0,0,-.3))
    box(Z,(2.05,1.54,.18),carbon,edge=.094)
    box((-.97,0,.049),(.26,1.55,.271),paint,edge=.057)
    box((.108,0,.107),(1.68,1.47,.12),steel,edge=.087)
    layer('感应页',(0,0,.35))
    box((.108,0,.17),(1.59,1.39,.083),glaze)
    for n in range(7):
        box((-.523+.031*(n%3),.507-.14*n,.218),(.424+.061*(n%3),.039,.025),ice if n==0 else steel)
    for n in range(4):
        box((.183+.178*n,-.47,.218),(.14,.071,.023),paint if n else glow)
    layer('学科标记',(0,0,.74))
    for a,c,s in steps(3+k%4):
        box((.382+c*.329,.118+s*.329,.236),(.21,.088,.048),vein,(0,0,a+.452))
    rod((.38,.121,.248),.209,.081,paint,n=6)
    rim((.38,.121,.294),.14,.031,glow)
    return high

def boards(k,b,r,q,paint,vein,glow):
    layer('承载盘',(0,0,-.74))
    disk(-.246,1.19,.19,lead,8)
    disk(-.147,1.04,.171,steel,8)
    for a,c,s in steps(8,.395):
        box((1.03*c,1.03*s,-.162),(.222,.429,.24),silver,(0,0,a))
    layer('电路',(0,0,.12))
    disk(-.046,.95,.119,brine if b!='shield' else cobalt,16)
    for a,c,s in steps(12):
        box((.612*c,.612*s,.021),(.54,.053,.049),sun,(0,0,a+.244))
        box((.772*c,.772*s,.079),(.233,.142,.11),carbon,(0,0,a))
    layer('导流片',(0,0,.42),spin=.078)
    n=q.get('size',2)+3
    rim((0,0,.097),.539,.037,glow)
    for a,c,s in steps(n):
        sector(.895,.245,a,.772*m.tau/n,.18,.141,paint)
        sector(.895,.113,a+.16,.33*m.tau/n,.238,.071,vein)
    layer('扭矩匣',(0,0,.82))
    disk(.086,.376,.276,steel,n)
    disk(.248,.301,.088,vein,n)
    disk(.294,.207,.111,carbon,n)
    disk(.355,.156,.04,glow,n)
    return high

def industry(k,b,r,q,paint,vein,glow):
    if b=='heart':
        layer('核心', (0,0,0),axis=(0,1,0),spin=.14)
        orb(Z,(.64,.64,.64),glow,2)
        rim(Z,.731,.053,vein,Y)
        for a,c,s in steps(3):
            rim(Z,.661,.037,carbon,(0,m.pi/2,a))
        for j in [-1,1]:
            layer('上盖' if j==1 else '下盖',(0,0,j*.59),spin=j*.092)
            rim((0,0,j*.59),.821,.113,paint)
            for a,c,s in steps(3+k%4,.16):
                strip((.82*c,.82*s,.58*j),(.266*c,.266*s,1.013*j),.149,steel)
                box((.825*c,.825*s,.56*j),(.269,.241,.375),vein,(0,0,a))
            disk(1.013*j,.345,.14,lead,6)
            disk(1.095*j,.233,.079,glow,6)
        return eye
    layer('端口',(0,0,-.63))
    box((0,0,-.431),(2.03,1.56,.247),lead,edge=.064)
    for j in [-1,1]:
        box((0,j*.71,-.37),(2.12,.144,.375),silver)
        for n in range(5):
            box((.88-n*.44,j*.806,-.37),(.22,.079,.22),carbon)
    layer('继电器', (0,0,.28))
    box((-.016,0,-.116),(1.78,1.23,.461),steel)
    for n in range(7):
        x=-.777+n*.251
        box((x,-.552,-.014),(.175,.174,.529),vein if n%4==0 else paint)
        box((x,-.657,.092),(.095,.033,.071),glow if (k+n)%3 else lead)
    layer('堆芯',(0,0,.93))
    if b=='control' or b=='sensors' or r in ('beacon','library','exchange','barrier','passage'):
        for x in [-.55,0,.55]:
            rod((x,.067,.306),.247,.46,lead,n=16)
            rim((x,.067,.507),.241,.037,paint)
            orb((x,.067,.59),(.193,.193,.14+(x==0)*.18),glow if x==0 else vein)
    elif b=='power' or r in ('alloy','serum','polymer','clones'):
        for j in [-1,1]:
            rod((0,.258*j+.047,.379),.249,1.59,paint,X,16)
            for n in [-.67,-.38,.38,.67]:
                rim((n,.258*j+.047,.38),.247,.032,vein,X)
            rod((.8,.258*j+.047,.38),.194,.098,glow,X,16)
    else:
        for j in [-1,1]:
            box((j*.444,0,.284),(.754,1.12,.46),paint,edge=.087)
            for n in range(4):
                box((j*.444,.412-n*.25,.527),(.625,.16,.081),vein if not n else carbon)
        box((0,0,.332),(.123,1.17,.144),glow)
    return eye

def cortex(k,b,r,q,paint,vein,glow):
    if b!='implant':
        if b=='accelerator': paint,vein,glow=sun,pearl,lemon
        layer('套筒',(0,0,-.63))
        disk(-.887,.47,.189,steel)
        disk(-.731,.515,.142,paint)
        disk(-.51,.481,.245,vein,12)
        disk(-.31,.281,.19,carbon)
        layer('活性腔',(0,0,.0))
        rod((0,0,.139),.346,.827,glow)
        rim((0,0,-.136),.375,.051,steel)
        for a,c,s in steps(3+k%4):
            box((.39*c,.39*s,.096),(.118,.143,.945),paint,(0,0,a))
        for i in range(k%5+1):
            rim((0,0,.395-i*.108),.336,.022,vein)
        layer('压盖',(0,0,.85))
        disk(.558,.493,.196,carbon,12)
        disk(.671,.501,.13,vein,12)
        disk(.804,.418,.163,paint)
        disk(.919,.354,.073,steel)
        disk(.967,.176,.061,glow)
        return eye
    n=4+k%5
    layer('微触点',(0,0,-.571))
    disk(-.168,.698,.233,lead,n*2)
    disk(-.322,.492,.17,steel,n*2)
    for a,c,s in steps(n):
        rod((.42*c,.42*s,-.437),.033,.225,sun,n=8)
    layer('纤维束',(0,0,-.22))
    for ix,(a,c,s) in enumerate(steps(n,.34)):
        reach=.9+.069*(ix%3)
        path=[(.544*c,.544*s,-.143),(.84*c,.84*s,-.007), (reach*c-.143*s,reach*s+.143*c,.128),
              ((reach+.115)*c-.33*s,(reach+.115)*s+.33*c,.063), (1.062*c-.57*s,1.062*s+.57*c,-.133)]
        pipe(path,.037,sun if ix%2 else vein)
        orb(path[-1],(.07,)*3,glow if ix%3 else steel,2)
        box((.678*c,.678*s,-.102),(.297,.141,.203),vein,(0,0,a))
    layer('基座',(0,0,.35))
    disk(-.014,.675,.195,paint,n*2)
    rim((0,0,.089),.53,.049,glow)
    for a,c,s in steps(n):
        box((.539*c,.539*s,.164),(.17,.143,.083),silver,(0,0,a+.37))
    layer('神经栅',(0,0,.84),spin=.067)
    disk(.123,.39,.194,carbon,n)
    if k%3==0:
        orb((0,0,.255),(.255,.255,.25),glow)
        for i in range(3):
            rim((0,0,.259),.287,.029,vein,(0,1.45,i*m.pi/3))
    elif k%3==1:
        for a,c,s in steps(4):
            box((.187*c,.187*s,.288),(.194,.183,.226),vein,(0,0,a))
        disk(.284,.072,.302,glow)
    else:
        disk(.235,.308,.082,steel,n*2)
        disk(.297,.231,.085,paint,n)
        rim((0,0,.351),.167,.031,glow)
    return high

def prism(seed,base,tone,vein,length,width,tilt):
    n=5+seed%4
    pos=[]
    faces=[]
    for j,(z,w) in enumerate(((0,.78),(.15,1),(.72,.91),(.88,.52))):
        for i in range(n):
            a=m.tau*i/n+.11*j+seed
            size=width*w*(.84+.16*m.cos(seed+2*i))
            pos.append((base[0]+tilt[0]*z+size*m.cos(a),base[1]+tilt[1]*z+size*m.sin(a),base[2]+length*z))
            if j==0:continue
            e=(j-1)*n+i
            u=(j-1)*n+(i+1)%n
            faces.extend(((e,u,e+n),(e+n,u,u+n)))
    pos.append((base[0]+tilt[0],base[1]+tilt[1],base[2]+length))
    for i in range(n):faces.append((3*n+i,3*n+(i+1)%n,4*n))
    faces.append(tuple(reversed(range(n))))
    mesh=bpy.data.meshes.new('Lattice')
    mesh.from_pydata(pos,[],faces)
    mesh.update()
    obj=bpy.data.objects.new('Prism',mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj
    build(tone,.004)
    for j in (0,3):
        p=pos[n+(j+seed)%n]
        q=pos[2*n+(j+seed)%n]
        strip(p,q,.018,vein)

def shipyard_stock(k,b,r,q,paint,vein,glow):
    # Hinged projectors, raw mill stock and pressure housings. Off-centre
    # openings and separated inner winding make the cutaway informative.
    if r=='keel':
        layer('船台图匣',(0,0,-.35))
        box(Z,(2.44,1.63,.138),steel,edge=.105)
        box((0,0,.074),(2.25,1.54,.088),glaze,edge=.084)
        for sign in [-1,1]:
            box((sign*1.126,0,.098),(.076,1.267,.147),paint)
            for j in range(4):
                box((sign*1.183,.28-.165*j,.081),(.112,.091,.08),vein)
        layer('绘图网格',(0,0,.145))
        for j in range(15):
            box((.135*(j-7),0,.12),(.006,1.233,.007),brine)
        for j in range(9):box((0,.146*(j-4),.12),(2.1,.006,.007),blue)
        for j in [-1,1]:
            for i in [-1,1]:rod((j*1.1,i*.71,.17),.047,.075,glow,n=8)
        layer('光刻脊线',(0,0,.485))
        for j in range(2):
            sign=2*j-1
            pts=[(-.909,.213),(-.67,.201),(-.51,.335),(-.11,.35),(.18,.195),(.39,.152),(.62,.165),(.935,.041)]
            pipe([(x,y*sign*(1+.09*(k%4)),.164) for x,y in pts],.018,ice)
            pipe([(-.94,sign*.08,.191),(.53,sign*.083,.191),(.91,sign*.023,.192)],.012,glow)
            for n in range(4):
                box((-.471+.123*n,.198*sign,.175),(.095,.145,.022),blue)
        for n in range(3):box((-.874+n*.189,-.518,.152),(.145,.053,.02),sun if n else glow)
        return (1.34,-4.37,8)
    if r=='matrixStock':
        layer('保温底座',(0,0,-.41))
        n=5+k%4
        disk(-.61,.86,.18,carbon,n*2)
        rim((0,0,-.5),.837,.039,paint)
        layer('真空烧结棒',(0,0,0))
        for j,(a,c,s)in enumerate(steps(n)):
            h=.9+.28*m.sin(j*1.1+k)
            rod((.51*c,.51*s,h*.5-.48),.152,h,vein,n=6)
            rod((.51*c,.51*s,h-.478),.137,.04,glow,n=6)
            strip((.8*c,.8*s,-.56),(.8*c,.8*s,.28),.069,steel)
        disk(.03,.275,1.189,paint,9)
        layer('抑振环',(0,0,.645))
        for z in [.04,.23]:rim((0,0,z),.82,.037,brass)
        for a,c,s in steps(3):sector(.823,.13,a,.978,.135,.133,paint)
        return close
    layer('绝热机座',(0,0,-.59))
    n = 5 + k%4
    disk(-.518,.716,.231,lead,12)
    disk(-.39,.913,.106,steel,n*2)
    for a,c,s in steps(n):
        box((.828*c,.828*s,-.383),(.253,.194,.18),paint,(0,0,a))
        rod((.911*c,.911*s,-.268),.041,.094,brass,n=8)
    layer('散热回路',(0,0,-.12))
    if r in ('coupler','lattice'):
        for i in range(4):
            disk(-.242+i*.134,.73-.04*i,.067,glaze if i%2 else brine,8)
            for a,c,s in steps(n):
                box((.672*c,.672*s,-.188+i*.134),(.117,.144,.069),sun,(0,0,a))
        for a,c,s in steps(n):
            pipe([(.79*c,.79*s,-.29),(.934*c,.934*s,-.123),(.93*c,.93*s,.21),(.591*c,.591*s,.32)],.03,vein)
    else:
        disk(-.092,.552,.424,carbon,n*2)
        for i in range(5):rim((0,0,-.255+.072*i),.583,.023,brass)
        for a,c,s in steps(n):
            for d in [-.115,0,.115]:
                box((.764*c-d*s,.764*s+d*c,-.068),(.183,.042,.471),paint,(0,0,a))
    layer('主机网格',(0,0,.369),spin=.074 if r=='coupler' else 0)
    for j,(a,c,s)in enumerate(steps(n)):
        sector(.56,.291,a+.047,m.tau/n-.094,.335,.196,paint if j%2 else vein)
        box((.559*c,.559*s,.444),(.171,.039,.059),glow,(0,0,a))
    if r=='regulator':
        orb((0,0,.38),(.32,.32,.369),glow)
        for i in range(4):rim((0,0,.37+.069*i),.365-.027*i,.015,brass)
    else:
        disk(.451,.386,.239,steel,12)
        rim((0,0,.59),.331,.027,glow)
        disk(.563,.261,.071,glaze,n)
    layer('外层框架',(0,0,.716))
    for a,c,s in steps(n):
        if r=='framework':
            strip((.845*c,.845*s,-.356),(.659*c,.659*s,.603),.051,silver)
            sector(.678,.153,a-.183,.366,.59,.075,paint)
        else:sector(.411,.128,a+.07,m.tau/n-.14,.545,.087,brass if r=='lattice' else silver)
    return high


def crate(k,b,r,q,paint,vein,glow):
    if b=='drillGlass':
        from ship_furnace import prism
        return prism(k,q,paint,vein,glow)
    if r=='denseGoods':
        n=k-7708
        layer('位相封底',(0,0,-.7))
        disk(-.622,1.02,.132,paint,12)
        disk(-.718,.858,.077,carbon,12)
        rim((0,0,-.545),.904,.043,glow)
        layer('多相凝块',(0,0,-.43))
        for i in range(16+n):
            angle=i*2.39996+n
            radius=.738*m.sqrt(i/(16+n))
            x,y=radius*m.cos(angle),radius*m.sin(angle)
            if n==4:
                orb((x,y,.13+.21*m.sin(angle*1.43)),(.18,.18,.402),vein if i%4 else brine)
            else:
                prism(i+k,(x,y,-.53),vein if n!=2 else brine,brass if n==0 else silver,
                      1.067+.609*(1-radius)+.132*m.sin(angle),.199+.035*(i%3),(x*.046,y*.046))
        layer('货环',(0,0,.43),spin=.076)
        for a,c,s in steps(6+n):
            sector(1.005,.116,a+.035,m.tau/(6+n)-.101,.327,.36,paint)
            sector(1.09,.047,a+.061,m.tau/(6+n)-.176,.379,.053,glow)
            box((c*.972,s*.972,-.132),(.096,.151,.794),carbon,(0,0,a))
            for j in range(3):
                box((c*1.065,s*1.065,.274-j*.058),(.083,.211,.027),silver,(0,0,a))
        return (4.1,-5.6,3.83)

    if b in ('keelMaterials','keelPieces','keelPatterns'):
        return shipyard_stock(k,b,r,q,paint,vein,glow)
    if r=='annals':
        layer('考古封层',(0,0,-.511))
        disk(-.53,.538,.09,carbon,8)
        for a,c,s in steps(8):
            box((.453*c,.453*s,-.019),(.146,.279,.951),glaze,(0,.184,a))
        layer('历法晶柱',(0,0,0),spin=.091)
        disk(.513,.361,1.429,brine,5)
        for i in range(8):
            rim((0,0,i*.131+.247),.372,.017,brass)
            for j in range(1+i%4):
                a=j*m.tau/4+i*1.348
                box((.369*m.cos(a),.369*m.sin(a),i*.131+.299),(.052,.16,.038),mint,(0,0,a))
        layer('刻印弧迹',(0,0,.092),axis=(0,1,0),spin=-.1)
        for a,c,s in steps(7):
            sector(1.099,.11,a+.078,.722,0,.054,sun)
            sector(1.181,.023,a+.078,.551,.005,.021,mint)
            orb((.922*c,.922*s,.042),(.081,)*3,hazel)
        return eye
    grade=(k-7138)%8
    if r=='lunarOre':
        f=q['composition']//3
        paint,vein,glow=colors[[6,2,7,5,1,0,8,9,3,11,4,10,8,3,5,1,7,4,10,6][f]]
        petals=4+f%5
        if b=='lunarPress':
            layer('月岩束圈',(0,0,-.62))
            disk(-.56,1.09,.235,steel,petals+3)
            disk(-.416,.886,.178,night,petals+3)
            layer('高压锭')
            for j,(a,c,s) in enumerate(steps(petals,f)):
                sector(.611,.544,a,m.tau/petals-.071,0,.937,vein)
                sector(.626,.513,a,m.tau/petals-.074,.485,.086,paint)
                sector(.756,.08,a+.026,m.tau/petals-.122,.552,.027,glow)
                box((.958*c,.958*s,.012),(.16,.18,1.26),brass,(0,0,a))
                box((1.04*c,1.04*s,.217),(.032,.11,.423),glow,(0,0,a))
            disk(.051,.258,1.21,paint,9)
            layer('压封识别码',(0,0,.6),spin=.095)
            disk(.69,.38,.115,steel,12)
            rim((0,0,.751),.284,.036,glow)
            for a,c,s in steps(4):
                sector(.933,.29,a+.032,1.489,.646,.146,paint)
            return high
        layer('冷凝外壳',(0,0,-.496))
        for j,(a,c,s) in enumerate(steps(7+f%4,f)):
            orb((.523*c,.522*s,-.342+.09*m.sin(j+f)),(.57,.52,.43),[lead,night,steel][j%3],1)
        layer('月面析晶',(0,0,.09))
        for j,(a,c,s) in enumerate(steps(petals,f*.17)):
            size=.29+.04*((f+j)%4)
            prism(f+j,(.474*c,.474*s,-.457),paint,glow,1.14+.27*s,size,(.47*c,.53*s))
            prism(f*9+j,(.707*c,.684*s,-.498),vein,glow,.611+.15*c,.183,(.31*c,.31*s))
        layer('主脉',(0,0,.624))
        prism(f,(0,0,-.45),vein if f%2 else paint,glow,1.624+.136*m.cos(f),.485,(.11,.214))
        prism(f+7,(-.134,-.268,-.415),paint,glow,1.38,.277,(-.159,-.188))
        return eye
    if r=='lunarSalt':
        layer('试样托盘',(0,0,-.688))
        disk(-.658,1.09,.197,steel,8)
        disk(-.507,1.017,.127,brass,8)
        layer('盐晶')
        n=3+int(m.log2(q['rarity']))//2
        for j,(a,c,s) in enumerate(steps(n)):
            orb((.49*c,.49*s,.024),(.426,.426,.555),paint,2)
            prism(k+j,(.43*c,.43*s,-.228),vein,glow,.953,.272,(.059*c,.059*s))
        layer('样本封装',(0,0,.6))
        rim((0,0,.15),.934,.031,glow)
        for a,c,s in steps(4):
            box((.965*c,.965*s,-.154),(.114,.226,.916),steel,(0,0,a))
        return high
    if r=='brace':
        return industry(k,'power',r,q,paint,vein,glow)
    if r=='archiveKey':
        layer('热封存储架',(0,0,-.52))
        disk(-.621,.97,.16,steel,8)
        disk(-.49,.86,.16,lead,8)
        for a,c,s in steps(8):
            box((.79*c,.79*s,-.048),(.17,.23,.851),carbon,(0,0,a))
            box((.79*c,.79*s,.391),(.15,.14,.073),brass,(0,0,a))
        layer('密封晶格',(0,0,.0),spin=-.07)
        for level in range(11):
            h=-.398+.072*level
            disk(h,.482,.045,vein if level%2 else glow,7)
            rim((0,0,h),.559,.017,steel)
        orb((0,0,.414),(.235,.235,.33),glow,3)
        layer('核验栅',(0,0,.595),spin=.08)
        for n,(a,c,s) in enumerate(steps(12)):
            sector(.645,.173,a,.432,.557,.15,steel if n%3 else brass)
            box((.643*c,.643*s,.648),(.084,.077,.022),glow,(0,0,a))
        rim((0,0,.555),.426,.027,glow)
        return high
    if b in ('crystal','partial','recipe'):
        paint,vein,glow=colors[(2,6,0,9,10,8,3,4)[grade]]
    if b=='recipe':
        return manuscript(k,b,r,q,paint,vein,glow)
    if r in ('phaseStone','matrix'):
        amount=6 if r=='phaseStone' else 4+grade%4
        layer('岩壳',(0,0,-.39))
        for j,(a,c,s) in enumerate(steps(amount,k)):
            orb((.49*c,.49*s,-.427),(.54,.47,.287+.087*s),night if s>.32 else lead,1)
        layer('析出晶簇')
        for j,(a,c,s) in enumerate(steps(amount,k)):
            tint,edge,light=(paint,vein,glow) if r=='matrix' else colors[(3,4,8,10,6,2)[j]]
            prism(k+j,(.49*c,.49*s,-.42),tint,light,.69+.22*s+.18*c,.311,(.48*c,.48*s))
            prism(k+2*j,(.623*c,.623*s,-.481),edge,light,.46+.21*s,.142,(.43*c,-.12*s))
        layer('主晶核',(0,0,.68))
        prism(k,(0,0,-.46),paint if r=='matrix' else aubergine,glow if r=='matrix' else mint,1.77,.506,(.14,.18))
        prism(k+2,(-.19,-.27,-.426),vein if r=='matrix' else blue,glow,1.32,.23,(-.12,-.18))
        return eye
    if r=='phaseCake':
        layer('承压格',(0,0,-.47))
        disk(-.66,1.022,.21,steel,6)
        disk(-.46,1.074,.24,plum,6)
        layer('密相核心')
        for j,(a,c,s) in enumerate(steps(6)):
            prism(k+j,(.56*c,.56*s,-.35),[jade,blue,plum][j%3],mint,1.062,.411,(0,0))
            box((.86*c,.86*s,.143),(.122,.148,1.17),brass,(0,0,a))
        layer('锁环',(0,0,.67))
        disk(.691,1.07,.207,lead,6)
        disk(.811,.836,.08,plum,6)
        rim((0,0,.827),.641,.028,opal)
        disk(.844,.36,.1,pearl,6)
        return eye
    if r=='crystal':
        layer('束筒',(0,0,-.62))
        disk(-.61,1.024,.218,steel,8)
        disk(-.51,.991,.09,paint,8)
        layer('成品矿条')
        for a,c,s in steps(6):
            rod((.603*c,.603*s,.135),.307,1.35,vein,n=6)
            rod((.603*c,.603*s,.324),.32,.71,paint,n=6)
            rod((.603*c,.603*s,.822),.234,.049,paint,n=6)
            rod((.603*c,.603*s,.856),.094,.044,glow,n=4+grade)
        layer('约束器',(0,0,.552))
        for z in (-.246,.379):
            rim((0,0,z),.913,.072,lead)
            rim((0,0,z+.068),.918,.019,glow)
        disk(.193,.288,1.514,brass,6)
        return high
    if b=='isotopes' or r=='airFeed':
        if r=='airFeed':k=7114
        paint,vein,glow=colors[[6,10,3,8][k-7112]]
        layer('保冷底架',(0,0,-.76))
        disk(-.83,.95,.14,lead,10)
        disk(-.725,.868,.06,paint,10)
        rim((0,0,-.759),.87,.019,glow)
        layer('双壁存储芯')
        n=k-7112+3
        for a,c,s in steps(n):
            x,y=.57*c,.57*s
            orb((x,y,-.022),(.257,.257,.78),glow,2)
            for j in (-1,1):
                box((x,y,.50*j),(.479,.482,.338),vein,(0,0,a),edge=.121)
            for j in (-1,0,1):
                rim((x,y,j*.258),.26,.023,steel)
        layer('减振环',(0,0,.34))
        for a,c,s in steps(10):
            sector(.885,.144,a,.56,0,.165,paint)
            box((.901*c,.901*s,.011),(.099,.094,1.46),lead,(0,0,a))
            box((.962*c,.962*s,.015),(.047,.133,.185),vein,(0,0,a))
        layer('旋启阀',(0,0,.93),spin=.074)
        disk(.74,.953,.151,paint,10)
        disk(.852,.657,.134,steel,8)
        rim((0,0,.912),.532,.028,glow)
        disk(.966,.42,.118,vein,n)
        disk(1.03,.176,.07,night,8)
        return eye
    if b=='raw' or r in ('moon','stabiliser','gel','foam','seed') or b=='prize' and r in ('dust','rune','blue','glass','shell'):
        layer('物相',(0,0,.0))
        for a,c,s in steps(5,k):
            z=.67+.16*c
            obj=orb((.584*c,.584*s,-.14),(.386,.366,z),paint if s>0 else vein,1+(k%2))
            obj.rotation_euler=(.42*s,.42*c,a)
        layer('伴生物',(0,0,.449))
        for a,c,s in steps(7):
            orb((.724*c,.724*s,.039),(.225,.206,.177+abs(s)*.16),sun if k%3==0 else steel,1)
        layer('内核',(0,0,.929))
        orb((0,0,.422),(.421,.41,.7),glow if k%3 else jade,2)
        return eye
    if b=='primary' or r in ('fuel','drive','ingot','wire','wafer'):
        for seq,z in enumerate([-.385,0,.385]):
            layer(['底层','中层','上层'][seq],(0,0,z*1.7))
            for j in [-1,1]:
                box((0,j*.321,z),(1.727,.57,.332),paint if seq!=1 else vein,edge=.073)
                for t in [-1,1]:
                    box((t*.57,j*.321,z),(.17,.591,.35),carbon)
                    box((t*.57,j*.321,z+.18),(.084,.416,.027),glow if t*j>0 else steel)
        return eye
    layer('箱体',(0,0,-.49))
    box(Z,(1.841,1.37,1.152),lead,edge=.087)
    for j in [-1,1]:
        box((0,j*.661,.014),(1.619,.125,.797),paint)
        box((j*.917,0,0),(.12,1.173,.723),vein)
        for n in range(3):
            box((-.56+n*.56,j*.754,.0),(.404,.047,.561),steel)
            box((-.56+n*.56,j*.788,.177),(.251,.057,.071),glow if not n else lead)
    layer('顶盖',(0,0,.42))
    box((0,0,.608),(1.91,1.39,.21),vein,edge=.076)
    box((0,0,.734),(1.127,.89,.093),paint)
    layer('扣件',(0,0,.88))
    for j in [-1,1]:
        box((j*.639,0,.654),(.21,1.49,.286),carbon)
        box((j*.639,0,.797),(.136,1.119,.034),steel)
    disk(.790,.311,.094,lead,6+k%3)
    disk(.851,.239,.052,glow,6+k%3)
    return eye

def consulate_tool(k,r,q,paint,vein,glow):
    # Cartographer's sextant, a collector, a long baseline interferometer,
    # glass-reader, lunar spool and a centrifugal intake share a frame alloy.
    if r in ('probe','tracker'):
        wings=3 if r=='probe' else 4
        layer('经纬测量筒',(0,0,-.19))
        disk(-.04,.294,1.784,glaze,8)
        for j in range(6):
            disk(j*.153-.803,.322,.046,brass)
        disk(.599,.364,.35,pearl,8)
        disk(.80,.308,.096,steel)
        orb((0,0,.827),(.241,.241,.218),glow,2)
        layer('折展接收片',(0,0,.299),spin=.112)
        for a,c,s in steps(wings):
            strip((.302*c,.302*s,.197),(.968*c,.968*s,.571),.091,brass)
            box((.841*c,.841*s,.604),(.732,.529,.054),steel,(0,-.431,a))
            for j in range(4):
                box(((.548+j*.145)*c,(.548+j*.145)*s,.502+j*.065),(.141,.441,.029),paint,(0,-.433,a))
            rod((1.121*c,1.121*s,.83),.037,.394,silver,n=6)
        layer('授时准星',(0,0,-.604),spin=-.102)
        for a,c,s in steps(wings):
            box((.478*c,.478*s,-.749),(.48,.087,.559),vein,(0,.489,a))
            orb((.674*c,.674*s,-.935),(.058,)*3,glow)
        rim((0,0,-.621),.631,.028,vein)
        if wings==4:
            rim((0,0,-.061),.886,.034,pearl,Y)
            rim((0,0,-.061),.845,.017,glow,Y)
        return eye
    if r=='deep':
        layer('干涉基座',(0,0,-.59))
        disk(-.65,.61,.391,lead,8)
        disk(-.884,.411,.151,brass)
        disk(-.33,.491,.41,glaze,8)
        for a,c,s in steps(8):
            box((.529*c,.529*s,-.511),(.326,.289,.551),pearl,(0,-.375,a))
            box((.56*c,.56*s,-.25),(.158,.13,.111),glow,(0,0,a))
        layer('抛物阵面',(0,0,.16),spin=.088)
        for a,c,s in steps(12):
            for i in range(5):
                radius=.312+i*.208
                sector(radius,.197,a+.022,.474,-.12+radius**2*.336,.085,brass if i==4 else brine if i%2 else glaze)
            strip((0,0,-.13),(1.248*c,1.248*s,.275),.039,steel)
        layer('相干收束器',(0,0,.763))
        for a,c,s in steps(3):
            strip((1.118*c,1.118*s,.374),(0,0,1.08),.043,pearl)
        rim((0,0,1.062),.16,.041,brass)
        orb((0,0,1.04),(.139,)*3,ice,2)
        return high
    if r=='hybrid':
        layer('多路译码板',(0,0,-.392))
        box((0,0,-.274),(1.743,1.841,.385),glaze,edge=.116)
        for j in range(12):
            box((-.692+j*.123,-.97,-.256),(.092,.222,.132),brass)
        for j in (-1,1):
            box((.831*j,0,-.07),(.228,1.789,.341),silver)
        layer('偏振镜片',(0,0,.098),spin=.111)
        disk(.054,.699,.247,steel,12)
        for i in range(4):
            rim((0,0,.16+i*.082),.531-i*.044,.037,vein if i%2 else brass)
        orb((0,0,.26),(.373,.373,.281),mint,2)
        layer('译码星轨',(0,0,.677),axis=(1,0,0),spin=-.071)
        for j in (-1,1):
            rim((j*.158,0,.449),.671,.056,brass,X)
            rim((j*.158,0,.449),.619,.012,glow,X)
        return eye
    if r=='lunarRack':
        layer('反射仪承台',(0,0,-.727))
        disk(-.822,.739,.33,carbon,9)
        disk(-.639,.648,.124,brass)
        for i in range(4):
            disk(-.512+i*.12,.443,.089,pearl,12)
        layer('方位转环',(0,0,-.157),spin=.134)
        rim((0,0,-.104),.967,.061,glaze)
        for a,c,s in steps(3):
            box((.879*c,.879*s,.138),(.228,.222,1.218),white,(0,-.388,a))
            strip((.369*c,.369*s,-.409),(1.04*c,1.04*s,-.097),.099,steel)
            orb((.672*c,.672*s,.734),(.131,)*3,brass)
        layer('月面分光镜',(0,0,.602),axis=(0,1,0),spin=-.164)
        orb((0,0,.562),(.489,)*3,brine,3)
        rim((0,0,.562),.541,.024,mint,Y)
        rim((0,0,.562),.586,.026,sun,X)
        for i in range(7):
            rim((0,0,.262+i*.1),.517,.012,brass)
        return eye
    layer('气液分离框架',(0,0,-.611))
    disk(-.731,.978,.296,glaze,12)
    disk(-.917,.67,.27,lead,8)
    layer('虹吸膜组',(0,0,.068),spin=.058)
    for a,c,s in steps(8):
        rod((.733*c,.733*s,.024),.234,1.171,brine,n=12)
        for i in range(5):
            rod((.733*c,.733*s,.234*i-.433),.259,.068,hazel,n=12)
        orb((.733*c,.733*s,.589),(.225,)*3,silver)
    layer('层析涡轮',(0,0,.791),spin=-.49)
    rim((0,0,.751),.628,.059,brass)
    for a,c,s in steps(12):
        box((.428*c,.428*s,.793),(.473,.129,.181),pearl,(.49,0,a-.379))
    orb((0,0,.818),(.252,)*3,glow,2)
    return high

def salvage_tool(k):
    grade=k-7336
    n=3+grade
    paint,vein,glow=colors[(0,2,5,9)[grade]]
    layer('回流底座',(0,0,-.97))
    disk(-.92,.491,.347,lead,12)
    disk(-.758,.675,.096,brass)
    disk(-.62,.553,.164,carbon,12)
    for j in range(3):
        rim((0,0,-.677+.064*j),.563,.018,vein if j%2 else glow)
    layer('分离转子',(0,0,-.35),spin=.21)
    for j in range(5):
        disk(-.442+.108*j,.317+.034*j,.104,silver if j%2 else glaze,10)
    for a,c,s in steps(n*2):
        box((.43*c,.43*s,-.242),(.213,.136,.464),paint,(0,.21,a),.023)
        box((.55*c,.55*s,-.183),(.048,.061,.196),glow,(0,.21,a),.011)
    layer('收束笼',(0,0,.441),spin=-.12)
    disk(.127,.729,.183,steel,16)
    disk(.237,.581,.096,vein,16)
    for a,c,s in steps(n):
        box((.752*c,.752*s,.34),(.311,.193,.682),paint,(0,.15,a))
        box((.771*c,.771*s,.766),(.226,.143,.423),pearl,(0,-.473,a))
        box((.684*c,.684*s,.957),(.146,.088,.247),vein,(0,-.553,a),.015)
        rod((.817*c,.817*s,.63),.133,.113,brass,n=8)
        box((.654*c,.654*s,1.018),(.094,.114,.105),glow,(0,-.13,a))
    layer('星屑分选器',(0,0,1.006),spin=.079)
    for i in range(4):
        rim((0,0,.271+.089*i),.287-i*.027,.042,glow if i%2 else cobalt)
    orb((0,0,.566),(.101,.101,.294),glow,2)
    return low

def memory_cell(k):
    grade=k-7332
    n=grade+3
    layer('压印基板',(0,0,-.655))
    disk(-.597,.628,.23,glaze,n*2)
    disk(-.713,.498,.097,steel,n*2)
    disk(-.487,.614,.072,brass)
    for a,c,s in steps(n):
        box((.668*c,.668*s,-.492),(.411,.196,.291),silver,(0,.27,a))
        for i in (-1,1):
            rod((.711*c-i*.043*s,.711*s+i*.043*c,-.321),.028,.076,ice,n=6)
    layer('晶格载体',(0,0,-.1),spin=.61)
    for j in range(9):
        disk(-.386+j*.101,.433-.129*abs(m.cos(j*.671)),.076,blue if j%2 else ice,n)
    layer('外层封套',(0,0,.381),spin=-.147)
    pigment=[pearl,cobalt,brass,blue][grade]
    for a,c,s in steps(n):
        for side in (-1,1):
            box((.746*c,.746*s,.192*side),(.257,.231,.69),pigment,(0,-side*.391,a),.047)
            box((.866*c,.866*s,.21*side),(.079,.117,.471),glaze,(0,-side*.391,a))
            box((.936*c,.936*s,.149*side),(.026,.045,.286),ice,(0,-side*.391,a),.012)
        box((.617*c,.617*s,.489),(.278,.204,.118),brass,(0,-.191,a))
    layer('读数窗口',(0,0,.951))
    disk(.54,.697,.174,steel,n*2)
    for j in range(3):
        rim((0,0,.641+.051*j),.52-j*.082,.037,ice if j==1 else pigment)
    disk(.691,.257,.131,glaze,n)
    for a,c,s in steps(n):
        box((.137*c,.137*s,.781),(.126,.04,.039),ice,(0,0,a),.009)
    return eye

def keyline(k,b,r,q,paint,vein,glow):
    if 7332<=k<=7335:return memory_cell(k)
    if 7336<=k<=7339:return salvage_tool(k)
    if 7322<=k<=7327: return consulate_tool(k,r,q,paint,vein,glow)
    if b=='seal':
        n=3+k-7316
        layer('耐压底匣',(0,0,-.51))
        box((0,0,-.327),(1.944,1.441,.442),carbon,edge=.157)
        box((0,0,-.118),(1.818,1.303,.186),steel,edge=.054)
        for j in (-1,1):
            box((0,.693*j,-.28),(1.55,.092,.195),vein)
            for i in range(5):
                box((i*.272-.544,.749*j,-.29),(.13,.048,.063),glow)
        layer('磁锁桁架',(0,0,.196))
        for j in (-1,1):
            box((.878*j,0,.011),(.283,1.467,.651),paint,edge=.108)
            for u in (-1,1):
                rod((.86*j,.532*u,.308),.114,.163,brass,n=8)
                rod((.86*j,.532*u,.40),.073,.022,silver,n=6)
        layer('工程矩阵',(0,0,.32),spin=.124)
        disk(.093,.666,.252,glaze,12)
        rim((0,0,.239),.573,.024,vein)
        disk(.243,.168,.136,glow,n)
        for a,c,s in steps(n):
            sector(.417,.136,a+.083,.69*m.tau/n,.269,.11,vein)
            strip((c*.191,s*.191,.321),(c*.471,s*.471,.321),.032,glow)
        layer('一次性封签',(0,0,.68))
        for i in range(n):
            box((-.294+i*.086,0,.571),(.046,.982,.051),vein if i else glow)
        return high
    if r=='lunarRack':return industry(k,'sensors',r,q,brass,glaze,mint)
    if r=='lunarProbe':
        n=k-7169
        layer('一体化采样舱',(0,0,-.36))
        disk(.02,.422,1.681,steel,12)
        for i in range(4):
            rim((0,0,i*.127-.722),.427,.038,silver)
        disk(-.789,.473,.128,paint,9)
        layer('通信帆板',(0,0,.19),spin=.18)
        for a,c,s in steps(n):
            strip((.221*c,.221*s,.344),(1.1*c,1.1*s,.056),.075,silver)
            box((1.1*c,1.1*s,.056),(.441,.862,.119),glaze,(0,.219,a))
            for e in (-1,0,1):
                box((1.1*c-.25*s*e,1.1*s+.25*c*e,.114),(.468,.011,.033),glow,(0,.219,a))
        layer('复合镜组',(0,0,.85))
        orb((0,0,.812),(.429,.429,.411),vein,3)
        rim((0,0,.838),.443,.036,glow)
        disk(1.19,.237,.094,night)
        disk(1.24,.149,.035,glow)
        return eye
    if r=='shade':
        elite=q['concealed']
        paint,vein,glow=colors[4 if elite else 7]
        layer('衍射阵列',(0,0,-.54),spin=.05)
        disk(-.398,.844,.155,night,12)
        for a,c,s in steps(9):
            sector(.831,.372,a,.636,-.308,.115,paint)
            box((.81*c,.81*s,-.242),(.233,.028,.041),glow,(0,0,a))
        layer('暗场棱镜',(0,0,.207))
        orb(Z,(.561,.561,.561),glaze,3)
        for j in range(1,6):
            rim((0,0,j*.087),.584-j*.025,.013,glow)
        layer('偏振叶片',(0,0,.81),spin=-.118)
        for a,c,s in steps(16 if elite else 8):
            b2=a+.44
            strip((1.024*c,1.024*s,-.26),(.654*m.cos(b2),.654*m.sin(b2),.453),.083,vein)
            box((.967*c,.967*s,.067),(.192,.288,.624),paint,(.292,-.442,a))
            orb((.654*m.cos(b2),.654*m.sin(b2),.453),(.064,)*3,glow)
        rim((0,0,.447),.659,.037,brass)
        return high
    if b=='prize': return crate(k,b,r,q,paint,vein,glow)
    if b=='kit' and r in ('data','scanner','relic','hybrid','deep','gas'):
        return industry(k,'sensors' if r!='gas' else 'power',r,q,paint,vein,glow)
    if b=='filament':
        paint,vein,glow=colors[[0,2,6,4,10][q['weather']]]
    n=k%4+3
    layer('内环',(0,0,0),axis=(0,1,0),spin=.19)
    orb(Z,(.27,.27,.27),glow,2)
    rim(Z,.461,.049,paint,Y)
    layer('透镜',(0,0,-.39),axis=(1,0,0),spin=-.147)
    rim(Z,.647,.055,vein,X)
    if b=='filament':
        for i in range(n):
            pts=[((.423+.036*j)*m.cos(i*m.tau/n+j*.76),(.423+.036*j)*m.sin(i*m.tau/n+j*.76),j*.119-.42) for j in range(8)]
            pipe(pts,.029,glow)
    layer('外环',(0,0,.54),spin=.056)
    rim(Z,.932,.063,steel)
    for a,c,s in steps(n):
        sector(.921,.275,a+.133,.76*m.tau/n,0,.266,paint)
        box((.968*c,.968*s,.012),(.362,.154,.462),vein,(0,0,a))
        if b=='kit':
            strip((.83*c,.83*s,.07),(1.19*c,1.19*s,.814),.097,silver)
            orb((1.19*c,1.19*s,.814),(.094,)*3,glow)
        else:
            box((1.171*c,1.171*s,.018),(.059,.102,.223),glow,(0,0,a))
    return high

if __name__=='__main__':
    args = [int(s) for s in sys.argv[sys.argv.index('--')+2:]]
    lo = args[0] if args else 5000
    hi = args[-1] if args else 99999
    stock = Path(__file__).resolve().parents[2] / 'internal/sim/territory.json'
    products = json.loads(stock.read_bytes())['articles']
    import os
    selected = set(map(int, os.getenv('SW_MILL', '').split()))
    for row in products:
        if row['id'] == row['art'] and lo <= row['id'] <= hi and (not selected or row['id'] in selected):
            casting(row)
