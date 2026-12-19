"""Build Starwake's six fictional resonators, thumbnails and linked SWD1 parts.

Run in an isolated background process
blender -b -t 5 -P tools/ship/resonators.py -- web/media/resonance
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_module import *

# 01 / Whorled induction crown. A shallow gimbal, concentric live bands and six saddles.
layer('底座', (0, 0, -.78))
for z, r, d, col in [(-.43, .86, .16, steel), (-.35, 1.1, .12, silver),
                     (-.23, 1.085, .21, carbon), (-.065, 1.16, .13, lead),
                     (.003, 1, .08, brass), (.024, .96, .067, night)]:
    rod((0, 0, z), r, d, col, n=52)
for z, r, hue in [(-.27, 1.077, ice), (-.21, 1.084, cobalt), (-.15, 1.08, brass)]:
    rim((0, 0, z), r, .027, hue)
for a, c, s in steps(24):
    box((1.084*c, 1.084*s, -.27), (.11, .113, .25), silver if a % 1 > .5 else steel, (0, 0, a))
layer('磁环', (0, 0, .095), spin=.42)
for r, z, d, paint in [(.889, .113, .076, steel), (.783, .126, .035, ice),
                        (.663, .138, .061, brass), (.567, .10, .03, cobalt)]:
    rim((0, 0, z), r, d, paint)
for a, c, s in steps(18):
    box((.67*c, .67*s, .16), (.23, .119, .087), cobalt if c < 0 else steel, (0, 0, a))
    box((.69*c, .69*s, .209), (.073, .054, .025), ice, (0, 0, a))
layer('脉环座', (0, 0, .53))
for a, c, s in steps(6):
    box((1.012*c, 1.012*s, .094), (.49, .47, .457), cobalt, (0, 0, a), .079)
    box((1.06*c, 1.06*s, .334), (.375, .405, .096), pearl, (0, 0, a))
    box((.986*c, .986*s, .385), (.196, .154, .026), carbon, (0, 0, a))
    box((.95*c, .95*s, .402), (.04, .098, .021), ice, (0, 0, a))
    for eps in [-1, 1]:
        box((1.2*c-.19*s*eps, 1.2*s+.19*c*eps, .068), (.16, .095, .42), brass, (0, 0, a))
        rod((1.16*c-.121*s*eps, 1.16*s+.121*c*eps, .394), .035, .026, steel, n=6)
layer('流光', (0, 0, 1.21), spin=-.4)
rod((0, 0, .161), .43, .29, lead)
rim((0, 0, .29), .435, .062, silver)
rim((0, 0, .337), .364, .032, ice)
orb((0, 0, .314), (.317, .317, .305), ice)
rim((0, 0, .32), .323, .021, brass, (.86, .42, 0))
finish(0, (2.81, -4.55, 4.93), 2.97, (3.8, -5.5, 1.78))

# 02 / A suspended magenta crystal held between three eccentric arms.
layer('棱柱座', (-.77, 0, 0))
for x, r, dep, col in [(-1.17, .356, .254, brass), (-1, .547, .087, silver),
                       (-.839, .59, .265, plum), (-.64, .622, .139, lead),
                       (-.542, .521, .083, blush), (-.45, .438, .126, night)]:
    rod((x, 0, 0), r, dep, col, X, 24)
for x, r in [(-.959, .58), (-.674, .618), (-.59, .6), (-.387, .4)]:
    rim((x, 0, 0), r, .021, opal, X)
for a, c, s in steps(18):
    box((-.85, .588*c, .588*s), (.18, .077, .076), steel, (a, 0, 0))
layer('棱心', (.10, 0, 0), axis=fwd, spin=.36)
rod((0, 0, 0), .207, 1.06, opal, X, 7)
for x, sign in [(.51, 1), (-.53, -1)]:
    bpy.ops.mesh.primitive_cone_add(vertices=7, radius1=.206, radius2=.019, depth=.64,
             location=(x+.31*sign, 0, 0), rotation=(0, sign*m.pi/2, 0))
    build(opal)
for a, c, s in steps(7):
    strip((-.39, .222*c, .222*s), (.38, .222*c, .222*s), .062, plum)
layer('分光环', (.75, 0, 0), axis=fwd, spin=-.58)
for i, r in enumerate([.365, .451, .367]):
    x = -.227 + i*.375
    rim((x, 0, 0), r, .047, blush, X)
    rim((x+.045, 0, 0), r, .022, opal, X)
    for a, c, s in steps(6, i*m.pi/6):
        box((x, r*c, r*s), (.17, .19, .123), silver, (a, 0, 0))
layer('三瓣托架', (1.26, 0, 0))
for a, c, s in steps(3, .39):
    strip((-1, .52*c, .52*s), (-.28, .866*c, .866*s), .22, brass)
    strip((-.31, .856*c, .856*s), (1, .584*c, .584*s), .184, plum)
    for i in range(5):
        x = -.288 + i*.305
        r = .944-i*.061
        box((x, r*c, r*s), (.283, .128, .298-i*.019), pearl if i!=3 else plum, (a, 0, 0))
        box((x, (r+.074)*c, (r+.074)*s), (.174, .032, .04), blush if i!=3 else opal, (a, 0, 0))
    pipe([(-.54, .545*c, .545*s), (-.21, .64*c, .64*s), (.91, .483*c, .483*s)], .031, opal)
    rod((1.034, .60*c, .60*s), .143, .34, steel, X, 6)
    rod((1.212, .60*c, .60*s), .099, .034, opal, X, 6)
finish(1, (2.41, -4.66, 2.76), 3.26)

# 03 / An arctic starlet suspended inside a split set of orbital cages.
layer('琥珀核心', (0, 0, .94))
orb(Z, (.54, .54, .54), amber)
for z in (-.38, .38):
    rod((0, 0, z), .36, .312, brass, n=12)
    rod((0, 0, z*1.47), .21, .065, carbon, n=12)
    rim((0, 0, z*1.53), .162, .027, amber)
for a, c, s in steps(12):
    pipe([(.28*c, .28*s, -.458), (.531*c, .531*s, 0), (.28*c, .28*s, .458)], .04, steel)
layer('内轨', (0, 0, .32), spin=.265)
for i, rot in enumerate([(.95, -.42, 0), (-.82, -.46, 0), (0, 0, 0)]):
    rim(Z, .657+.113*i, .054, [silver, brass, lead][i], rot)
    rim(Z, .718+.113*i, .018, amber, rot)
layer('平衡栖架', (0, 0, -.25), spin=-.18)
for a, c, s in steps(3, .41):
    for sign in [-1, 1]:
        pipe([(.47*c, .47*s, sign*.61), (.89*c, .89*s, sign*.49),
              (1.03*c, 1.03*s, sign*.25)], .092, brass)
    box((1.052*c, 1.052*s, 0), (.236, .46, .723), steel, (0, 0, a), .08)
    box((1.195*c, 1.195*s, 0), (.104, .407, .608), orange, (0, 0, a))
    for dz in [-.215, -.13, .13, .215]:
        box((1.258*c, 1.258*s, dz), (.028, .256, .04), night, (0, 0, a))
    box((1.255*c, 1.255*s, 0), (.022, .36, .102), amber, (0, 0, a))
layer('极圈', (0, 0, -1.04))
for sign in (1,-1):
    for r, z, w, paint in [(.43, .63, .065, steel), (.51, .64, .036, amber),
                            (.598, .623, .077, silver), (.704, .546, .039, brass)]:
        rim((0, 0, sign*z), r, w, paint)
    rivets(12, .595, sign*.702, .034)
finish(2, (3.8, -4.8, 3.19), 2.99)


def fragment(x, y, a, ht, w, skew, phase):
    # Uneven terminations on a five-facet crystal. An alternating clear face
    # and dark polished side catch the spin of each individual shard.
    c, s = m.cos(a), m.sin(a)
    corners = []
    for h, rad, off in [(.036, .58, 0), (.53, 1., .36), (.78, .82, .8)]:
        for j in range(5):
            phi = phase + j*m.tau/5
            k = h*ht + (.093*m.sin(phi) if h > .6 else 0)
            r = rad*w
            corners.append((x+r*m.cos(phi)+off*skew*c, y+r*m.sin(phi)+off*skew*s, k))
    corners.append((x+skew*c*1.19, y+skew*s*1.19, ht))
    facets = [[4,3,2,1,0]]
    for i in range(2):
        for j in range(5):
            p, q = 5*i+j, 5*i+(j+1)%5
            facets.append((p,q,q+5,p+5))
    facets.extend((10+j,10+(j+1)%5,15) for j in range(5))
    mesh = bpy.data.meshes.new('Rose spinel')
    mesh.from_pydata(corners, [], facets)
    mesh.update()
    obj = bpy.data.objects.new('Rose spinel',mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    paint = [garnet, ember, blush, amber]
    build(garnet, .004)
    for mat3 in paint[1:]:
        mesh.materials.append(mat3)
    for j, poly in enumerate(mesh.polygons):
        poly.material_index = [0,1,0,2,1,0,1,2,0,1,0,3,1,0,2,1][j]


# 04 / A three-leaf garnet cluster seated in split ceramic sockets.
layer('晶座', (0, 0, -.86))
rod((0, 0, -.53), .93, .31, lead, n=12)
for z, r, w, hue in [(-.49, .938, .036, ember), (-.381, .93, .066, silver),
                     (-.31, .72, .061, brass)]:
    rim((0, 0, z), r, w, hue)
for a, c, s in steps(12):
    box((.958*c, .958*s, -.546), (.182, .236, .316), garnet, (0, 0, a))
    box((1.06*c, 1.06*s, -.497), (.026, .14, .08), steel, (0, 0, a))
    rod((.972*c, .972*s, -.38), .04, .038, silver, n=6)
layer('分相器', (0, 0, -.25))
rod((0, 0, -.16), .182, .556, brass)
orb((0, 0, .11), (.146, .146, .146), ember)
for a, c, s in steps(3, .712):
    x, y = .54*c, .54*s
    rod((x, y, -.226), .417, .363, steel, n=12)
    rod((x, y, -.02), .327, .12, garnet, n=12)
    rim((x, y, .01), .33, .037, blush)
    rim((x, y, .07), .318, .021, ember)
    for v, q, r in steps(8):
        box((x+.402*q, y+.402*r, -.139), (.108, .146, .27), silver, (0, 0, v))
for i, (a, c, s) in enumerate(steps(3, .712)):
    x, y = .54*c, .54*s
    layer(['初霞', '余晖', '晨露'][i], (x*.8, y*.8, .85), (x,y,0), spin=(-1)**i*.212)
    fragment(x, y, a, [.97,1.23,1.06][i], .228, .163, a)
    for j, (v, q, r) in enumerate(steps(3, a+.483)):
        fragment(x+.187*q, y+.187*r, v, .583+.057*j, .117, .18, a+.15)
    for v, q, r in steps(6):
        box((x+.286*q, y+.286*r, .147), (.091, .117, .219), brass, (0, 0, v))
    rim((x,y,.152),.307,.03,carbon)
    rim((x,y,.181),.31,.011,silver)
finish(3, (2.8, -5, 3.8), 2.78, (5.3, -4.2, 1.95))

# 05 / Mirror Finch. This split crescent airframe is also flown as a live contact.
layer('镜雀机身', (0, 0, -.12))
plate(Z, [(-.71,-.16), (.19,-.286), (.874,-.12), (.94,0), (.874,.12), (.19,.286), (-.71,.16)],
      .294, lead)
plate((0,0,.151), [(-.32,-.13), (.18,-.22), (.782,-.077), (.85,0), (.782,.077), (.18,.22), (-.32,.13)],
      .135, pearl)
box((.12,0,.23), (.636,.117,.06), jade)
orb((.762,0,.122), (.17,.147,.108), carbon)
orb((.867,0,.14), (.08,.104,.092), mint)
for x, r, dep, paint in [(-.325,.244,.264,jade),(-.539,.21,.31,steel),(-.69,.236,.16,brass),
                         (-.822,.203,.142,night),(-.872,.183,.071,silver),(-.915,.121,.05,mint)]:
    rod((x,0,0),r,dep,paint,X,12)
for x in [-.61,-.532,-.45]:
    rim((x,0,0),.216,.029,jade,X)
rim((-.761,0,0),.24,.027,mint,X)
layer('复眼', (0, 0, .638))
rod((-.121,0,.216),.217,.122,steel,n=12)
rim((-.121,0,.292),.197,.026,brass)
orb((-.121,0,.291),(.174,.174,.105),mint)
for side in [1,-1]:
    layer('左舷翼' if side > 0 else '右舷翼', (0, side*.65, .19), (0, .27*side, 0), axis=fwd, motion=side*.104)
    def vane(seq, z, h, color):
        plate((0,0,z), [(x,y*side) for x,y in seq], h, color)
    vane([(-.817,1.24),(-.655,.86),(-.276,.211),(.644,.127),(.523,.47),(.19,.789),(-.67,1.284)],
         0,.14,jade)
    vane([(-.536,1.107),(-.12,.454),(.561,.248),(.414,.491),(.11,.736)],
         .08,.089,pearl)
    vane([(-.99,1.346),(-.77,1.083),(.069,.711),(.145,.81),(-.774,1.367)],
         .013,.173,brass)
    vane([(-.983,1.329),(-.812,1.139),(-.21,.903),(-.54,1.169),(-.81,1.32)],
         .111,.036,jade)
    strip((.346,.331*side,.128),(-.461,1.042*side,.128),.063,steel)
    strip((.195,.445*side,.168),(-.347,.92*side,.168),.029,mint)
    for x, mat1, dep in [(-.36,steel,.292),(-.519,jade,.088),(-.607,brass,.09),(-.662,mint,.04)]:
        rod((x,.502*side,0),.123,dep,mat1,X,n=10)
    for x in [-.097,.203]:
        rod((x,.284*side,.076),.081,.174,steel,n=8)
        rod((x,.284*side,.174),.038,.039,silver,n=6)
    vane([(-.451,.311),(-.283,.272),(-.19,.334),(-.352,.42),(-.566,.482)],z=.131,h=.1,color=carbon)
finish(4, (4.8,-2.52,6.6), 3.17, (2.2,-3.4,4.1))

# 06 / Nested interferometer loops. Counter-rotation creates a slowly changing silhouette.
layer('谐振座', (0,0,-.81))
for z, r, d, paint in [(-.683,.63,.213,carbon),(-.58,.745,.102,silver),(-.472,.734,.112,cobalt),
                        (-.354,.58,.119,steel),(-.29,.44,.065,night)]:
    rod((0,0,z),r,d,paint,n=28)
for z,r in [(-.621,.724), (-.434,.72), (-.28,.446)]:
    rim((0,0,z),r,.024,violetblue)
for a,c,s in steps(16):
    box((.73*c,.73*s,-.536),(.10,.105,.224), steel, (0,0,a))
layer('回声弦', (0,0,.58), spin=.158)
for z in [.627,.203,-.179]:
    rod((0,0,z),.083,.41,brass)
    rim((0,0,z),.182,.064,silver)
    orb((0,0,z),(.14,.14,.182),violetblue)
for a,c,s in steps(3):
    pipe([(.235*c, .235*s, -.32), (.41*c, .41*s, .21), (.234*c,.234*s,.72)], .025, cobalt)
orb((0,0,.857),(.073,.073,.073),violetblue)
for k, r in enumerate([.64,.839,1.065]):
    layer(['波纹环','相位环','外缘环'][k], (0,0,.29-k*.37), (0,0,.13), spin=[-.52,.265,-.21][k])
    theta = [1.184,-.61,.314][k]
    roll = [0,.169,-.337][k]
    u = Vector((m.cos(roll), m.sin(roll), 0))
    v = Vector((-m.sin(roll)*m.cos(theta),m.cos(roll)*m.cos(theta),m.sin(theta)))
    zed = u.cross(v)
    for rr, w, mat2 in [(r-.045,.033,violetblue),(r,.048,[brass,silver,cobalt][k]),(r+.055,.018,silver)]:
        rim((0,0,.13),rr,w,mat2,(theta,0,roll))
    for a,c,s in steps(6 if k!=2 else 12):
        arm = c*u+s*v
        center = arm*r + Vector((0,0,.13))
        rod(center,.101,.146,steel,zed.to_track_quat('Z','Y').to_euler(),8)
        rod(center+zed*.086,.068,.03,violetblue if k==2 else brass,zed.to_track_quat('Z','Y').to_euler(),8)
finish(5,(3.76,-5,3.34),2.99)

