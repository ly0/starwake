"""Starwake | working orbital bridge. Blender 5.2 LTS.

blender -b --factory-startup -P tools/ship/bridgeinlay.py -- bridge.blend
An optional second path supplies a 1024x384 instrument atlas for editing.

Millimetres, +Y up. The marks on the dial glasses are drawn at runtime.
Lamps use separate materials for steady, engine and reserve circuits.
"""

import math
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as c
from castings import plate, rail, pipe, rim, signs, Vector, Matrix, bpy, web

silica, rubber, blue, soot = 0x14202A, 0x191E24, 0x465968, 0x272A30
slate, coat, enamel, graphite = 0x303C4B, 0x535A63, 0x444C54, 0x33353A
edge, worn, steel, tin = 0x7F8485, 0x918F86, 0x667484, 0xAEB2B3
zinc, brass, dark_gold = 0xA69776, 0xC29657, 0x72563F
safety, vermilion, ivory = 0xC26027, 0x9B372A, 0xD3D1C8
ice, milk, amber, alert = 0x8CD7FC, 0xD5F4FF, 0xFFC078, 0xFF6637
sin, cos = math.sin, math.cos
pitch = -.254


def pose(x, y, z, tilt, yaw):
    return (Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, 'Y') @
            Matrix.Rotation(tilt, 4, 'X'))


def finish(name, x=0, y=0, z=0, tilt=0, yaw=0):
    transform = pose(x, y, z, tilt, yaw)
    for v in c.bm.verts:
        v.co = (transform @ v.co)*.16
    c.finish(name)
    ob = c.parts[-1]
    ob.location.x = 0
    ob.scale = (.00625,)*3


def bolt(x, y, z, r=5):
    # Recess, zinc head and hex socket.
    rail((x, y, z-1), (x, y, z+.25), 2.3*r, silica, n=10)
    rail((x, y, z+.23), (x, y, z+1.8), 1.64*r, worn, n=10, mode=1)
    rail((x, y, z+1.78), (x, y, z+1.98), .88*r, rubber, n=6)


def handle(x, y, z, height, radius):
    # Bent draw handle with stand-offs and retaining washers.
    y0, y1 = y-height/2, y+height/2
    for j in (y0, y1):
        rail((x, j, z-2), (x, j, z+7), radius*4, graphite, n=12)
        rail((x, j, z+6), (x, j, z+12), radius*3.3, zinc, n=8, mode=1)
    pipe([(x, y0, z+7), (x, y0, z+31), (x, y0+4, z+39), (x, y0+10, z+42),
          (x, y1-10, z+42), (x, y1-4, z+39), (x, y1, z+31), (x, y1, z+7)],
         2*radius, worn, 12, 1)
    rail((x, y0+18, z+42), (x, y1-18, z+42), 2.49*radius, graphite, n=12)


def knob(x, y, z, r, turn, scale=True):
    def disc(h, height, diameter, material, n=18):
        rail((x, y, z+h), (x, y, z+h+height), diameter*r, material, n=n, mode=1)
    disc(-1, 5, 2.45, rubber)
    disc(4, 2, 2.24, worn)
    disc(6, 14, 1.99, steel)
    disc(20, 2, 1.8, zinc)
    disc(22, 1.2, 1.47, enamel)
    for i in range(14):
        a = i*math.pi/7
        dx, dy = x+r*.976*sin(a), y+r*.976*cos(a)
        rail((dx, dy, z+8), (dx, dy, z+18.6), 1.72, graphite)
    if scale:
        for i in range(-7, 8):
            a = i*.302
            size = r*1.31+(3 if i % 3 else 6)
            rail((x+r*1.31*sin(a), y+r*1.31*cos(a), z),
                 (x+size*sin(a), y+size*cos(a), z), 1.67, ivory)
    rail((x+sin(turn)*r*.2, y+cos(turn)*r*.2, z+23.5),
         (x+sin(turn)*r*.9, y+cos(turn)*r*.9, z+23.5), 2.4, ivory)


def key(x, y, z, w, h, color=None, mode=2, cap=graphite):
    plate(x, y, z, w+4, h+5, 6, silica, 3)
    plate(x, y, z+5, w, h, 11, cap, 2.38, 1.63)
    if color:
        plate(x, y, z+10.6, w*.68, h*.51, 1, color, 1.4, mode=mode)
        for k in signs:
            plate(x+k*w*.25, y, z+11.15, .91, h*.51, .18, dark_gold)
    else:
        plate(x, y+h*.16, z+10.5, w*.57, 1.32, 1, edge)
        plate(x, y-h*.286, z+10.5, w*.66, 1.4, 1, soot)


def vent(x, y, z, w, n, step=8):
    plate(x, y, z-4, w+7, n*step+10, 14, coat, 4, 1)
    plate(x, y, z+2, w+2, n*step+3, 5, silica)
    for i in range(n):
        at = y+(i-(n-1)*.5)*step
        plate(x, at, z+5, w, step*.46, 6, graphite)
        plate(x, at+1.25, z+7, w-1, 1, 3, steel, mode=1)


def brow(w, h):
    # Faceted shells. The lip steps down above the centre of each screen.
    a, b = w*.5, h*.5
    q = [(-a-21,b-19),(-a-21,b+6),(-a-11,b+22),(-a*.44,b+22),
         (-a*.4,b+15),(a*.4,b+15),(a*.44,b+22),(a+11,b+22),
         (a+21,b+6),(a+21,b-19)]
    web(q+[(a+15,b-17),(a+15,b+5),(a+9,b+16),(a*.47,b+16),
           (a*.42,b+9),(-a*.42,b+9),(-a*.47,b+16),(-a-9,b+16),
           (-a-15,b+5),(-a-15,b-17)], -69, 24, coat, 1.92)
    pipe([(x,y,23) for x,y in q], 2.37, worn, 6, 1)
    for s in signs:
        plate(s*(a+15), b-7, 6, 4, 24, 17, graphite)
        plate(s*(a+14), b-11, 16, 6, 12, 4, dark_gold, 2, .77)


def screen(w, h, casew):
    a, b = w*.5, h*.5
    plate(0, 0, -45, casew+5, h+49, 72, silica, 24, 4)
    plate(0, 0, -10, casew, h+37, 18, enamel, 17, 2)
    plate(0, 0, -2, w+12, h+14, 5, rubber, 5)
    for s in signs:
        plate(s*(a+8), 0, 1.4, 13.4, h+12, 8, slate, 4.5, 1.38)
        plate(0, s*(b+8.4), 1.2, w+23, 13.48, 7.1, slate, 4, 1.36)
        plate(s*(a+2), 0, 3.1, 2.45, h+4.3, 3.8, rubber)
        plate(0, s*(b+2), 2.1, w+3.7, 2.4, 4.1, rubber)
        plate(s*(a+12), 0, 5, 1.63, h-13, 2.9, steel, mode=1)
        for j in signs:
            bolt(s*(a+7.5), j*(b+7.18), 5.55, 4)
    brow(w,h)


# Apply paint as thin, open triangles. No text atlas or private font.
def legend(x,y,z,label,height,color=ivory):
    curve=bpy.data.curves.new('Stamp','FONT')
    curve.body=label
    curve.align_x='CENTER'
    curve.align_y='CENTER'
    curve.size=height
    curve.resolution_u=2
    item=bpy.data.objects.new('Lettering', curve)
    c.scene.collection.objects.link(item)
    bpy.context.view_layer.update()
    mesh=item.to_mesh()
    try:
        vertices=[v.co+Vector((x,y,z)) for v in mesh.vertices]
        faces=[p.vertices[:] for p in mesh.polygons]
        c.skin(vertices,faces,color)
    finally:
        item.to_mesh_clear()
        bpy.data.objects.remove(item,do_unlink=True)
        bpy.data.curves.remove(curve)

def umbilicals():
    # Instrument backplane. Leave the glass and all selector travel clear.
    # Two mounts carry the load, while flexible looms follow the panel lip.
    plate(0,-244,-59,974,123,105,soot,18,4)
    start = len(c.bm.verts)
    plate(0,-208,-7,942,41,26,slate,7,2)
    plate(0,-204,8,352,27,22,graphite,5,1)
    plate(0,-206,19,303,19,5,rubber,4,1)
    for i in range(11):
        x=(i-5)*26
        plate(x,-206,23,19,7,3,steel if i%3 else brass,1,mode=1)
        if i%4==0:
            plate(x,-206,25,13,3,1,milk,mode=2)
    for s in signs:
        # Split yokes, bearing caps and lock nuts.
        x=s*283
        rail((x,-156,-33),(x,-371,-21),61,enamel,74)
        rail((x,-267,-47),(s*398,-198,-54),29,steel,32,1)
        plate(x,-236,12,94,102,28,blue,13,3)
        rail((x,-232,17),(x,-232,34),64,rubber,n=18)
        rail((x,-232,29),(x,-232,38),47,zinc,n=16,mode=1)
        rail((x,-232,36),(x,-232,41),34,graphite,n=12)
        rail((x,-232,36),(x,-232,45),22,steel,n=6,mode=1)
        for k in signs:
            bolt(x+k*34,-207,26,4)
        for i in range(4):
            u=s*(52+44*i)
            v=s*(79+41*i)
            rail((u,-248,-18),(u,-248,13),32,enamel,n=10)
            rail((u,-248,9),(u,-248,24),26,brass if i<2 else steel,n=8,mode=1)
            pipe([(u,-248,22),(u,-248,49),(u,-259,71),(u,-292,105),
                  (v,-318,138),(v,-356,158),(v,-402,162)],
                 15,(rubber,safety,blue,rubber)[i],10)
            rail((u,-248,29),(u,-248,44),21,graphite,n=10)
        plate(s*137,-322,144,182,19,27,steel,4,1.5,1)
        plate(s*137,-323,156,158,13,6,soot,3)
        plate(s*373,-233,4,84,62,29,slate,7,2)
        plate(s*373,-232,21,72,39,7,rubber,4)
        for i in range(3):
            a=s*(351+i*21)
            plate(a,-232,26,15,22,6,steel,2,mode=1)
            plate(a,-229,31,10,6,4,ice if s<0 else amber,mode=2)
        legend(s*393,-203,7,'L   /   BUS' if s<0 else 'R   /   BUS',12)
    # Clear the lower corners of all eight angled instrument glasses.
    c.bm.verts.ensure_lookup_table()
    for i in range(start, len(c.bm.verts)):
        c.bm.verts[i].co.y -= 27


def navigation():
    plate(0, -48, -72, 483, 301, 83, rubber, 21, 4)
    plate(0, -47, -33, 465, 277, 31, graphite, 14, 4)
    for s in signs:
        x = s*214
        for i in range(4):
            plate(x, -49+i*31, -1, 8.8, 21, 8, steel, 2.5, .91, 1)
        vent(s*235, -2, -18, 20, 11)
    screen(385, 141, 439)
    plate(0, -128, -15, 458, 81, 33, rubber, 13, 3)
    plate(0, -128, .5, 449, 72, 11, enamel, 11, 2)
    plate(0, -125, 5, 308, 51.2, 4, soot, 9, .96)
    for i in range(7):
        plate((i-3)*21, -154, 6, 13, 2, 2, edge)
    for j in range(6):
        key((j-2.5)*26, -125, 8, 21, 24, cap=coat)
    for s in signs:
        knob(188*s, -124, 6.2, 16.2, .71*s)
        bolt(210*s, -152, 6, 4.1)
        bolt(210*s, -103, 6, 4.1)
        for j in range(2):
            key(s*(100+j*30), -125, 9, 23, 25, amber if s>0 else ice,
                3 if s>0 else 2, graphite)
    legend(0,-96,6.35,'M O T I O N    /    0 2',11.2)
    for j,mark in enumerate(('1','2','3','4','5','6')):
        legend((j-2.5)*26,-128,19.1,mark,10,ivory)
    umbilicals()
    finish('compass', 0,-302,-1052,pitch)


def wing(s):
    plate(0, -39, -60, 289, 310, 90, soot, 17, 3.5)
    screen(203,164,276)
    for j in signs:
        x = j*126
        plate(x, 0, -.1, 22.7, 160, 5.4, rubber, 4.7, .96)
        for i in range(5):
            key(x, 59-26*i, 3.4, 15.7, 18, amber if j*s>0 and i<2 else None,
                4 if s<0 else 2, coat)
        bolt(x,-67, 2.7, 4.4)
    # Eight independent glass apertures feed the parent instrument on click.
    plate(0, -151, -2, 281, 86, 36, rubber, 8, 3.3)
    plate(0, -151, 13, 272, 77, 16, enamel, 7.5, 2)
    for j in range(4):
        x = s*(j-1.5)*64
        plate(x,-150,21,61,58,6,steel,4,.93,1)
        plate(x,-150,23.58,56.4,54.2,3,rubber)
    for j in signs:
        bolt(126*j, -182.8, 21, 3.8)
        bolt(126*j, -117, 21, 3.8)
    legend(0,-111,21.4,'H U L L    /    0 1' if s<0 else 'R A N G E    /    0 3',10)
    finish('defence' if s<0 else 'scope', s*386,-320,-1016,pitch,-s*.32)


def breaker(x, y, z, flip):
    plate(x,y,z,31,48,8,graphite,3.2,1)
    rail((x,y,z+2),(x,y,z+10),21,zinc,n=6,mode=1)
    rail((x,y,z+10),(x,y,z+13),16,rubber,n=10)
    rail((x,y,z+12),(x,y+flip*13,z+33),8,worn,n=8,mode=1)
    rail((x,y+flip*12,z+31),(x,y+flip*16,z+39),9,tin,n=8,mode=1)
    plate(x, y+18, z+4, 16, 2.25, 1, ivory)


def electric(s):
    # The boards are handed. A guarded jettison switch to port,
    # circuit breakers and independent engine annunciators to starboard.
    plate(0,-23,-55,364,269,112,rubber,23,6)
    plate(0,-20,1,348,241,19,enamel,16,3)
    plate(16*s,-62,11,207,124,12,soot,7,1.6)
    plate(16*s,-62,16,195,114,7,coat,4,.78)
    plate(16*s,44,10,205,66,12,graphite,7,1.1)
    plate(8*s,83,13,284,10,16,steel,2,1.44,1)
    plate(0,86,22,134,15,9,rubber,3,1)
    plate(0,86,27,106,7,2,ice,1,mode=2)
    for j in signs:
        for k in signs:
            bolt(148*j,-20+k*98,11)
            bolt((16+j*91)*s,-62+k*50,20,3.2)
        key((j*24-23)*s,44,17,38,31,amber if j<0 else milk,3 if j<0 else 2,coat)
    knob(65*s, 44, 16.3, 15.7, -1.2*s)
    handle(-133*s,-18,11,132,7.8)
    for i in range(4):
        breaker((i*39-43)*s,-89,21,-1 if i==1 else 1)
    if s<0:
        plate(41,-34,24,61,53,13,rubber,5,1.24)
        plate(41,-34,32,52,48,17,vermilion,6,2.9)
        plate(41,-35,41,49,6,4,ivory)
        for j in signs:
            x = 41+31*j
            pipe([(x,-59,24),(x,-58,51),(x,-51,56),(x,-21,56),(x,-12,28)],4,tin,8,1)
    else:
        for i in range(2):
            key(-54+37*i,-35,21,29,35,ice if i else amber,2 if i else 3)
    for i in range(2):
        knob((33+i*46)*s,-34,20,11,i*.62-.95)
    vent(143*s,-23,12,28,16)
    legend(s*12,-127,11.3,'01     /     AUX  BUS' if s<0 else '03     /     RX - TX',12)
    if s<0:
        legend(41,-23,41.6,'SAFE',10.5)
    finish('power' if s<0 else 'radio',692*s,-365,-936,-.36,-.57*s)


def moulding(a, b, width, depth, paint, bevel, mode=0):
    a, b = Vector(a), Vector(b)
    axis = (b-a).normalized()
    across = c.Z.cross(axis).normalized()
    out = axis.cross(across)
    # Octagonal beam section, with the depth facing the cabin.
    x, y, f = width*.5, depth*.5, bevel
    ring = [(-x,-y+f),(-x+f,-y),(x-f,-y),(x,-y+f),
            (x,y-f),(x-f,y),(-x+f,y),(-x,y-f)]
    verts = [p+across*u+out*v for p in (a,b) for u,v in ring]
    faces = [list(reversed(range(8))),list(range(8,16))]
    for i in range(8):
        j = (i+1)%8
        faces.append((i,j,j+8,i+8))
    c.skin(verts,faces,paint,mode=mode)


def fixture(x, y, z, w, h, color):
    plate(x,y,z,w+44,h+41,43,soot,13,4.2)
    plate(x,y,z+22,w+35,h+32,13,coat,9,2.52,1)
    plate(x,y,z+28,w+22,h+21,11,rubber,7,1.51)
    plate(x,y,z+34,w+8,h+10,5,brass if color==amber else steel,4,1.37,1)
    plate(x,y,z+37,w,h,3,color,4,mode=2)
    plate(x,y,z+39,w*.73,h*.48,2,0xFFE3AB if color==amber else milk,2,mode=2)
    for s in signs:
        bolt(x+s*(w*.5+10),y,z+32,4.7)


def bowframe():
    plate(0,900,-1575,1610,196,150,rubber,46,8)
    plate(0,866,-1480,1640,131,69,slate,37,6)
    plate(0,849,-1436,988,94,50,graphite,19,7)
    plate(0,844,-1410,966,73,10,coat,16,3)
    fixture(0,825,-1398,138,13,ice)
    for s in signs:
        fixture(606*s,834,-1439,121,35,amber)
        for x in (133,452):
            bolt(s*x,841,-1405,9)
        plate(286*s,823,-1404,226,5,5,steel,mode=1)
        pipe([(472*s,835,-1399),(492*s,835,-1399),(505*s,831,-1399),
              (524*s,808,-1399),(538*s,807,-1399)],9,rubber,8)
        for i in range(3):
            p = 152+i*20
            rail((p*s,858,-1404),((p+11)*s,837,-1404),7,dark_gold,2,1)
        plate(752*s,843,-1427,99,109,49,graphite,15,3)
        plate(752*s,833,-1403,84,77,8,steel,9,1,1)
        for j in signs:
            bolt(752*s,833+j*21,-1399,9)
        pts = [(s*500,875,-1416),(s*634,876,-1416),(s*683,871,-1416),
               (s*722,851,-1426),(s*760,833,-1432),(s*846,806,-1449)]
        pipe(pts,22,soot,12)
        rail(pts[1],Vector(pts[1]).lerp(Vector(pts[2]),.5),28,zinc,n=12,mode=1)
        vent(411*s,890,-1427,96,3)
    finish('navlights',0,-73)


def window(s):
    def p(x,y,z):
        return Vector((s*x,y,z))
    crown = p(770,852,-1576)
    shoulder = p(1354,465,-1525)
    base = p(1210,-400,-1430)
    sill = p(825,-568,-1380)
    points = [p(0,860,-1580),crown,shoulder,base,sill,p(0,-604,-1380)]
    hose = []
    for i,(a,b) in enumerate(zip(points,points[1:])):
        thick = 111 if i==2 else 94
        direction = (b-a).normalized()
        outward = s*c.Z.cross(direction).normalized()
        forward = direction.cross(c.Z.cross(direction)).normalized()
        def at(t,v,u):
            return a.lerp(b,t)+outward*v+forward*u
        overlap = direction*21
        for v,u,w,d,color,shave,m in ((0,-13,thick+41,119,rubber,11,0),
                                       (-6,23,thick+18,72,steel,9,1),
                                       (-2,48,thick+4,54,graphite,7,0),
                                       (18,71,thick-47,26,coat,5,0),
                                       (18,84,thick-61,6,slate,1.5,0),
                                       (-thick*.5-18,49,9,23,edge,3,1)):
            moulding(at(0,v,u)-overlap,at(1,v,u)+overlap,w,d,color,shave,m)
        if i in (1,2,3):
            hose.extend([at(t,-36,90) for t in (.044,.95)])
            for j,t in enumerate((.12,.46,.88)):
                b1, b2 = at(t,-36,90)-direction*13,at(t,-36,90)+direction*13
                rail(b1,b2,35,zinc if j!=1 else steel,n=12,mode=1)
                for k in (b1,b2):
                    rail(k-direction*2,k+direction*2,37,dark_gold,n=12,mode=1)
                bolt(*at(t,19,87),r=8.38)
            # Short seam between the independently detachable cover strips.
            for t in (.21,.79):
                rail(at(t,-6,87.5),at(t,43,87.5),4,silica)
        if i==1:
            plate(s*765,815,-1468,167,122,86,soot,21,6)
            plate(s*757,811,-1425,139,81,16,blue,16,3)
            for k in signs:
                bolt(s*(757+k*52),811,-1417,8.25)
    pipe([p(712,824,-1470),*hose,p(744,-505,-1271)],27,graphite,12)
    pipe([p(695,802,-1477),*(pt+p(-12,-9,4) for pt in hose),p(735,-491,-1264)],
         8,steel,8,1)
    # Structural roof ribs run aft. Leave a glazed panel between each pair.
    rack, hoop, foot = p(590,778,620), p(1040,440,620), p(930,-290,620)
    for start,end in [(crown,rack),(shoulder,hoop),(base,foot),(hoop,foot),(hoop,rack)]:
        rail(start,end,89,rubber,94)
        step = p(-25,-26,0)
        rail(start+step,end+step,57,coat,52,mode=1)
        rail(start+step*1.64,end+step*1.64,26,slate,32)
    for t in (.485,.936):
        a,b = shoulder.lerp(hoop,t),base.lerp(foot,t)
        for j,w,m in ((0,92,soot),(33,77,steel),(58,66,slate),(73,37,graphite)):
            rail(a+p(-j,0,0),b+p(-j,0,0),w,m,42)
        rail(a+p(-83,0,-21),b+p(-83,0,-21),21,rubber,n=8)
        for u in (.14,.53,.85):
            q = a.lerp(b,u)+p(-83,0,-21)
            rail(q-c.Y*18,q+c.Y*18,28,zinc,n=8,mode=1)
        r = a.lerp(b,.66)+p(-95,0,0)
        rail(r,r+c.Y*61,8,amber,n=6,mode=2)
        mid = p(0,975,-1576+t*2196)
        top = crown.lerp(rack,t)
        for point in (a,mid):
            rail(point,top,58,rubber,53)
            rail(point-c.Y*16,top-c.Y*16,43,steel,31,mode=1)
            rail(point-c.Y*23,top-c.Y*23,33,slate,25)
    finish('portseal' if s<0 else 'starseal')


def deck():
    plate(0,-981,-231,2700,144,2413,rubber,44,6)
    plate(0,-726,-1186,2300,551,290,graphite,77,10)
    plate(0,-721,-916,2240,392,517,slate,64,8)
    plate(0,-524,-960,2164,35,553,rubber,17,3.5)
    plate(0,-419,-1254,2290,92,242,enamel,24,9)
    plate(0,-372,-1275,2243,15,228,steel,6,2.6,1)
    plate(0,-393,-1134,2216,27,21,graphite,8,2)
    for s in signs:
        x = s*984
        plate(x,-370,-1228,101,54,160,dark_gold,13,5)
        plate(x,-359,-1145,101,56,24,zinc,11,4,1)
        for j in signs:
            bolt(x+30*j,-355,-1133,9)
        for y in (-469,-455):
            rail((x,y,-1123),(s*365,y,-1123),12,rubber,n=8)
        plate(s*535,-642,-659,566,201,19,graphite,29,4)
        plate(s*520,-638,-648,480,153,9,coat,24,3)
        for i in signs:
            for j in signs:
                bolt(s*520+i*206,-638+57*j,-643,8)
        vent(s*356,-612,-645,97,9)
        # Vented mounting shelf. Solid down to the footwells.
        plate(s*971,-675,-345,481,378,1889,soot,42,7)
        plate(s*973,-488,-347,476,28,1894,blue,12,3)
        # Run the coaming down to the side console with no slit to space.
        a,b = Vector((s*1210,-435,-1430)),Vector((s*930,-333,620))
        # Y-up vertical section even where a rib runs nearly along Z.
        def skirting(start,end,width,height,color):
            pts=[v+Vector((j*width/2,k*height/2,0)) for v in (start,end)
                 for j,k in ((-1,-1),(1,-1),(1,1),(-1,1))]
            faces=[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
            c.skin(pts,faces,color)
        skirting(a-c.Y*81,b-c.Y*81,117,240,graphite)
        skirting(a-c.Y*66,b-c.Y*66,124,72,enamel)
        for t in (.278,.702):
            v = a.lerp(b,t)
            u=33*(b-a).normalized()
            skirting(v-u-c.Y*74,v+u-c.Y*74,136,133,steel)
        # A recessed service duct continues from the side console.
        for j in range(3):
            z = 104+j*136
            plate(s*944,-468,z,399,27,104,slate,5,2)
        for i in range(3):
            x = s*(242+i*57)
            rail((x,-904,-899),(x,-904,800),23,enamel,13)
    # Brushed edge strip and retaining bar below the centre screen.
    plate(0,-520,-934,451,127,91,rubber,19,3)
    plate(0,-507,-883,415,91,17,enamel,13,2.3)
    plate(0,-492,-873,279,14,6,steel,4,1.3,1)
    plate(0,-490,-868,233,6,6,graphite,1)
    for s in signs:
        bolt(181*s,-480,-874,6)
        bolt(181*s,-531,-874,6)
        x=s*545
        plate(x,-511,-862,76,89,57,graphite,7,1.6)
        vent(x,-515,-832,46,8)
    plate(0,983,-500,55,57,2267,enamel,10,2)
    finish('footwell')


def consoles(s):
    plate(0,-48,-65,382,1328,124,rubber,27,7)
    plate(0,-50,-7,365,1290,33,graphite,24,4)
    for i in range(3):
        y = 309-i*264
        plate(0,y,8,317,250,23,enamel,20,3.7)
        plate(0,y,21,293,178,9,slate,9,2)
        for j in signs:
            for u in signs:
                bolt(135*j,y+102*u,20,6)
        for j in range(5):
            x = (j-2)*56
            if i==0:
                breaker(x,y+25,27,1 if j!=1 else -1)
            else:
                key(x,y+25,28,36,62,ice if i+j==2 else None,cap=coat)
            key(x,y-43,28,41,32,amber if j==i else None,cap=slate)
    for j in range(2):
        y=161-264*j
        plate(0,y,19,273,28,18,rubber,5,2)
        plate(0,y,31,197,13,6,slate,2)
        for i in range(7):
            x=(i-3)*25
            plate(x,y,35,17,6,4,(amber if s>0 else ice) if i<3 or (i+j)%3 else graphite,
                  1,mode=2 if i<3 or (i+j)%3 else 0)
        for k in signs:
            bolt(k*123,y,28,4)
    for j in signs:
        x = 171*j
        rail((x,-495,15),(x,431,15),14,steel,n=10,mode=1)
        for i in range(5):
            y = i*218-455
            rail((x,y,15),(x,y+22,15),20,zinc,n=10,mode=1)
    vent(0,-455,19,239,13)
    handle(-111*s,-589,17,81,9)
    legend(0,413,20.2,'D C      /      I S O L A T O R S',14)
    legend(0,-102,20.2,'B U S      /      R E S E T',15)
    finish('portbus' if s<0 else 'starbus',s*826,-460,-226,-1.354,-s*.26)


def repeaters():
    # Redundant power and comms strips on the wide command podium.
    # Aim each bank at the pilot, leaving the centre quadrant unobstructed.
    for s in signs:
        x = s*451
        lamp = ice if s<0 else amber
        plate(x,0,-68,428,382,142,soot,25,6)
        plate(x,0,-3,405,353,34,slate,19,4)
        plate(x,0,17,381,333,18,graphite,13,3)
        plate(x,21,27,364,192,12,coat,10,2)
        plate(x,64,32,268,64,8,rubber,7,1.3)
        plate(x,64,36,256,48,7,silica,5)
        for i in range(18):
            u=x+s*(i-8.5)*13
            lit = i<9 or (s>0 and i<13)
            plate(u,64,40,8,24,3,lamp if lit else slate,1,mode=2 if lit else 0)
            plate(u,88,37,7,3,2,zinc,mode=1)
        for k in signs:
            u=x+k*158
            bolt(u,88,33)
            bolt(u,-43,33)
            rail((u,-136,22),(u,-73,23),16,zinc,n=10,mode=1)
            bolt(x+k*175,143,26,6)
            bolt(x+k*175,-143,26,6)
        for i in range(6):
            u=x+(i-2.5)*43
            key(u,-29,35,31,39,lamp if i in (0,3) else None,
                3 if i==3 else 2,graphite if i%2 else slate)
        plate(x,-115,27,268,71,16,soot,8,1.9)
        for i in range(3):
            plate(x,-136+i*18,38,244,10,7,steel,4,1,1)
            plate(x,-134+i*18,42,217,4,4,graphite)
        legend(x,142,26.4,'C O M M   /   R X' if s<0 else 'A U X   /   P W R',17)
        for j in signs:
            u=x+j*204
            pipe([(u,-126,-11),(u,-131,34),(u,-118,53),(u,-71,53),
                  (u,-59,42),(u,-59,-11)],12,steel,n=10,mode=1)
            rail((u,-111,53),(u,-76,53),16,rubber,n=10)
        rail((x,169,-11),(x,266,-116),126,graphite,89)
    finish('repeaters',0,-653,-831,-1.169)


def propulsion():
    # Split power quadrant, mechanical stops and twin guarded slots.
    plate(0,-66,-107,420,747,221,soot,35,7)
    plate(0,-36,-8,397,657,34,enamel,21,5)
    plate(0,0,6,369,549,23,graphite,15,3)
    plate(0,0,17,98,321,8,slate,7,1.8)
    for i in range(5):
        key(0,-90+i*45,22,52,32,amber if i==2 else None,3,coat)
    for s in signs:
        x = s*114
        plate(x,-12,21,99,329,23,slate,14,2.3)
        plate(x,-12,32,92,317,9,steel,11,2,1)
        plate(x,-12,37,48,298,9,soot,16,2)
        plate(x,-12,42,26,269,3,silica,5)
        for i in range(15):
            y = -138+i*18
            plate(x-s*33,y,37.5,14 if i%2==0 else 9,2.5,2,ivory)
        for j in signs:
            bolt(x+s*33,-12+138*j,37,5)
        for i in range(3):
            key(s*(39+54*i),212,24,39,65,amber if i==2 else None,3,coat)
        knob(s*104,-228,18,21.5,.51*s)
        for j in signs:
            bolt(s*179,j*285,10,6)
        legend(x,-175,17.8,'DRIVE    '+('L' if s<0 else 'R'),12)
    legend(0,-228,18.3,'T H R',14)
    finish('quadrant',0,-635,-542,-1.027)


def travel():
    # The two mechanical selectors travel together, along local +Y.
    # Keep this last so both use a single dynamic GPU buffer range.
    for s in signs:
        x = s*114
        rail((x,24,37),(x,60,162),19,steel,26,1)
        plate(x,61,159,119,57,44,rubber,14,4)
        plate(x,63,178,129,53,29,graphite,12,4)
        for j in signs:
            plate(x+j*56,63,190,9,49,13,zinc,4,1.4,1)
        for i in range(4):
            plate(x,45+i*11,193,90,4,3,safety if i==3 else enamel,1)
        # The moving grip is sleeved, with fixed metal end caps and
        # a recessed index matching the flight marks on the guide.
        rail((x-59,63,191),(x+59,63,191),35,rubber,n=16)
        for i in range(15):
            u=x-46+6.57*i
            rail((u-1.83,63,191),(u+1.83,63,191),38,graphite,n=12)
        for j in signs:
            for a,b,r,paint in [(52,58,41,zinc),(58,63,35,rubber),(63,68,28,enamel),(68,70,15,brass)]:
                rail((x+j*a,63,191),(x+j*b,63,191),r,paint,n=14,mode=1)
        plate(x,79,203,87,5,7,safety,2)
        plate(x,75,211,19,5,4,zinc,1,mode=1)
        for j in signs:
            bolt(x+j*39,45,193,4)
        rail((x,18,46),(x,26,75),32,rubber,n=12)
        rail((x,32,65),(x,47,124),23,enamel,n=12,mode=1)
        for i in range(4):
            y=34+i*3.6
            z=73+i*12
            rail((x,y,z),(x,y+1.8,z+5),28,zinc if i==3 else graphite,n=12,mode=1)
    finish('selectors',0,-635,-542,-1.027)


def bulkhead():
    # Looking over a shoulder should end at a pressure door, not open
    # sky below the aft hoop. Aft assemblies face the seat.
    plate(0,10,-858,2230,1834,204,slate,143,26)
    plate(0,37,-746,1127,1727,93,rubber,151,29)
    plate(0,37,-696,1012,1632,102,steel,93,21,1)
    plate(0,37,-651,924,1540,56,graphite,97,11)
    plate(0,35,-622,22,1510,12,soot)
    plate(0,881,-607,1510,157,408,coat,58,17)
    for s in signs:
        plate(s*238,210,-615,293,374,18,slate,51,6)
        plate(s*238,210,-603,260,334,12,rubber,43,3)
        for y in (68,340):
            plate(s*238,y,-593,220,19,13,steel,4,1,1)
        x=s*744
        plate(x,12,-675,381,1612,176,graphite,58,13)
        plate(x,12,-589,334,1381,85,enamel,47,12)
        for j in signs:
            pipe([(x+136*j,y,-515) for y in (-656,-420,28,210,593)],
                 32,rubber,12)
            for y in (-505,-193,193,511):
                rail((x+136*j,y-23,-515),(x+136*j,y+23,-515),48,zinc,n=12,mode=1)
                plate(x+136*j,y,-544,69,56,39,steel,12,3,1)
        for i in range(2):
            y = 185+i*189
            vent(x,y,-544,161,12,11)
        plate(x,-163,-511,191,394,87,blue,25,3)
        for i in range(4):
            y = -314+i*98
            plate(x,y,-470,181,86,20,steel,12,1)
            plate(x,y,-454,152,51,22,slate,5,1)
            plate(x+50,y,-443,22,8,3,amber if i else ice,mode=2)
            bolt(x-56,y,-443,6)
        plate(s*996,34,-654,202,1682,303,slate,32,8)
        plate(s*963,37,-495,137,1293,98,graphite,24,3)
        for i in range(5):
            y = -363+i*161
            x2 = s*963
            plate(x2,y,-446,119,103,33,enamel,9,3)
            for j in signs:
                bolt(x2+j*38,y,-429,7)
        fixture(s*323,769,-667,155,24,milk)
    finish('airlock',yaw=math.pi)


def runners():
    for s in signs:
        # Pedal guards, anti-slip pads and ribbed heel plates.
        x=s*379
        plate(x,-409,-17,275,248,46,graphite,26,6)
        plate(x,-409,5,232,194,30,steel,24,4,1)
        plate(x,-406,22,204,166,17,rubber,22,4)
        for i in range(8):
            plate(x,-466+i*17,31,176,9,5,enamel,3)
        for i in signs:
            for j in signs:
                bolt(x+i*109,-409+j*87,19,6)
        plate(s*651,-315,-22,120,386,57,graphite,21,4)
        for k in range(3):
            p = x+s*(219+37*k)
            pipe([(p,-71,23),(p,-332,29),(p,-370,45),(p,-430,181),
                  (p,-620,297),(p,-758,335)],24,coat if k else rubber,8)
            for y in (-142,-274):
                rail((p,y,26),(p,y+28,26),33,zinc if k else steel,n=10,mode=1)
        for j in signs:
            f = x+j*137
            pipe([(f,-147,7),(f,-357,9),(f,-404,22),(f,-558,162)],
                 27,steel,8,1)
    finish('pedals',0,-517,-566,-.774)


def floor():
    for s in signs:
        x=s*424
        plate(x,46,-28,521,1493,71,slate,19,5)
        for k in range(5):
            y = -533+k*279
            plate(x,y,11,502,263,19,rubber,22,3)
            plate(x,y,21,480,244,16,graphite,17,1.7)
            for i in range(7):
                plate(x,y+(i-3)*30,30,361,11,4,coat,3)
            for i in signs:
                for j in signs:
                    bolt(x+i*209,y+j*96,29,7)
        plate(s*672,41,29,19,1317,26,zinc,5,1.3,1)
        for k in range(6):
            y = -542+k*209
            plate(s*746,y,21,131,184,192,slate,29,6)
    finish('treads',0,-906,-162,-math.pi/2)

navigation()
bowframe()
for side in signs:
    wing(side)
    electric(side)
    window(side)
    consoles(side)
deck()
repeaters()
propulsion()
bulkhead()
runners()
floor()
travel()
c.pack(c.root / 'web/media/bridgeinlay.bin')

def ambient(path, podium=False, size=4096, samples=24):
    # All rotations and zooms keep one eye point. Trace short-range
    # diffuse visibility into an angular map from that point. It stores
    # no colour, exterior, lighting direction or screen content.
    import numpy
    import tempfile
    import struct
    import zlib

    # Omit the moving handles so they leave no fixed shadow behind.
    levers = bpy.data.objects['selectors']
    levers.hide_render = True
    bpy.data.objects["repeaters"].hide_render = not podium
    frame = ["navlights", "portseal", "starseal", "footwell", "airlock"]
    for name in frame:
        bpy.data.objects[name].hide_render = podium
    scene = c.scene
    data = bpy.data
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 0
    scene.cycles.seed = 154
    scene.render.resolution_percentage = 100
    scene.render.resolution_x = size
    scene.render.resolution_y = size//2
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_depth = '8'
    scene.render.image_settings.color_mode = 'BW'
    scene.view_settings.view_transform = 'Raw'
    scene.render.dither_intensity = 0
    world = data.worlds.new('White')
    world.color = (1,1,1)
    scene.world = world
    camera = data.cameras.new('Seat')
    camera.type = 'PANO'
    camera.panorama_type = 'EQUIRECTANGULAR'
    camera.clip_start = .02
    eye = data.objects.new('Seat',camera)
    eye.rotation_euler.x = math.pi/2
    if podium:
        # Raised, offset eye used by bridgeGlass on multi-crew hulls.
        eye.location = (0, -.141, .201)
    scene.collection.objects.link(eye)
    scene.camera = eye
    mat = data.materials.new('Cabin visibility')
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()
    ao = tree.nodes.new('ShaderNodeAmbientOcclusion')
    ao.samples = 8
    ao.inputs['Distance'].default_value = .147
    source = tree.nodes.new('ShaderNodeEmission')
    end = tree.nodes.new('ShaderNodeOutputMaterial')
    tree.links.new(ao.outputs['AO'],source.inputs['Color'])
    tree.links.new(source.outputs['Emission'],end.inputs['Surface'])
    bpy.context.view_layer.material_override = mat
    with tempfile.TemporaryDirectory() as root:
        png = str(Path(root)/'visibility.png')
        scene.render.filepath = png
        bpy.ops.render.render(write_still=True)
        image = data.images.load(png,check_existing=False)
        image.colorspace_settings.name = 'Non-Color'
        pixels = numpy.empty(len(image.pixels), dtype=numpy.float32)
        image.pixels.foreach_get(pixels)
        # Quantise to reduce MC noise. WebGL expands these texels as
        # linear intensity, with latitude increasing towards the canopy.
        values = pixels[::4]
        raw = (numpy.rint(numpy.clip(values,0,1)*63)*4).astype('uint8')
        print("Ambient",raw.min(),raw.max(),raw.mean(),len(raw),flush=True)
        assert raw.min()<40 and raw.max()==252 and len(raw)==size**2//2
        path.write_bytes(struct.pack('<4sHH',b'SWAO',size,size//2)+
                         zlib.compress(raw.tobytes(),9))
        data.images.remove(image)
    bpy.context.view_layer.material_override = None
    data.materials.remove(mat)
    data.objects.remove(eye,do_unlink=True)
    data.cameras.remove(camera)
    levers.hide_render = False
    bpy.data.objects["repeaters"].hide_render = True
    for name in frame:
        bpy.data.objects[name].hide_render = False
    scene.render.filepath = '//'


ambient(c.root / 'web/media/bridgeambient.bin')
ambient(c.root / 'web/media/bridgepodium.bin', podium=True)

def workshop(out, artwork=None):
    """Editable assembly with optional snapshot of the live instrument atlas."""
    scene = c.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples=24
    scene.cycles.use_adaptive_sampling=True
    scene.cycles.max_bounces=3
    scene.cycles.use_denoising=True
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.render.resolution_percentage=100
    scene.render.resolution_x,scene.render.resolution_y=1920,1200
    scene.render.image_settings.file_format='JPEG'
    scene.render.image_settings.quality=95
    scene.render.image_settings.color_mode='RGB'
    if not scene.world:
        scene.world=bpy.data.worlds.new('Night')
    scene.world.color=(.034,.052,.088)
    scene.render.dither_intensity=1.
    for (rgb,mode),m in c.palette.items():
        m.use_nodes=True
        mat=m.node_tree.nodes.get('Principled BSDF')
        mat.inputs['Base Color'].default_value=m.diffuse_color[:]
        mat.inputs['Metallic'].default_value=.68 if mode==1 else .27
        mat.inputs['Roughness'].default_value=.32 if mode==1 else .51
        if mode>=2:
            mat.inputs['Emission Color'].default_value=m.diffuse_color[:]
            mat.inputs['Emission Strength'].default_value=5 if mode==2 else .48
        else:
            tree=m.node_tree
            noise=tree.nodes.new('ShaderNodeTexNoise')
            noise.location=(-630,190)
            noise.inputs['Scale'].default_value=141
            noise.inputs['Detail'].default_value=2
            bump=tree.nodes.new('ShaderNodeBump')
            bump.location=(-347,55)
            bump.inputs['Strength'].default_value=.08
            bump.inputs['Distance'].default_value=.00081
            tree.links.new(noise.outputs['Fac'],bump.inputs['Height'])
            tree.links.new(bump.outputs['Normal'],mat.inputs['Normal'])
    panel=bpy.data.materials.new('Instrument glass')
    panel.use_nodes=True
    board=panel.node_tree.nodes.get('Principled BSDF')
    board.inputs['Base Color'].default_value=(.004,.013,.021,1)
    board.inputs['Roughness'].default_value=.21
    if artwork:
        node=panel.node_tree.nodes.new('ShaderNodeTexImage')
        node.location=(-464,20)
        img=node.image=bpy.data.images.load(str(artwork))
        assert tuple(img.size)==(1024,384)
        img.pack()
        img.filepath='//readouts.png'
        panel.node_tree.links.new(node.outputs['Color'],board.inputs['Emission Color'])
        board.inputs['Emission Strength'].default_value=2.2
    def display(name,frame,x,y,z,w,h,u,v,du,dv):
        corners=[(0,0),(1,0),(1,1),(0,1)]
        to_world=Matrix.Rotation(math.pi/2,4,'X') @ frame
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata([to_world @ Vector((x+(a-.5)*w,y+(b-.5)*h,z))
                          for a,b in corners],[],[(0,1,2,3)])
        uv=mesh.uv_layers.new()
        for i,(a,b) in enumerate(corners):
            uv.data[i].uv=((u+a*du)/1024,1-(v+(1-b)*dv)/384)
        mesh.materials.append(panel)
        glass=bpy.data.objects.new(name,mesh)
        glass.scale=(.001,)*3
        scene.collection.objects.link(glass)
    display('Heading',pose(0,-302,-1052,pitch,0),0,0,2,385,141,260,0,504,252)
    for s in signs:
        m=pose(s*386,-320,-1016,pitch,-s*.32)
        display('Hull' if s<0 else 'Radar',m,0,0,2,203,164,2 if s<0 else 780,0,242,256)
        for i in range(4):
            j=3-i if s<0 else 4+i
            display('Aux %d'%j,m,s*(i-1.5)*64,-150,26,52,49,128*j,264,128,116)
    def aim(item,pos,target):
        scene.collection.objects.link(item)
        item.location=pos
        item.rotation_euler=(Vector(target)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    def fixture(name,pos,focus,color,power,size):
        data=bpy.data.lights.new(name,'AREA')
        data.color=color
        data.energy=power
        data.size=size
        aim(bpy.data.objects.new(name,data),pos,focus)
    fixture('Rim',(2,1.47,1.063),(0,.94,-.28),(1,.69,.39),144,.55)
    fixture('Sky',(-1.62,.14,1.52),(.24,.67,-.23),(.62,.78,1),99,1.48)
    fixture('Aft',(-.54,-.17,.35),(.28,1.06,-.4),(.78,.92,1),14,.77)
    for side in signs:
        fixture('Reading light',(.606*side,1.354,.73),(.548*side,.817,-.384),(1,.66,.39),6,.29)
        fixture('Step',(.54*side,.13,-.28),(.543*side,.3,-.86),(.54,.78,1),3,.31)
    views=[('Approach',1,(0,0,0),(0,1,0),19.41),
           ('Navigation',91,(0,0,0),(0,1.052,-.333),62),
           ('Power bus',181,(-.16,.284,-.04),(-.531,.94,-.305),50),
           ('Throttles',271,(.064,-.098,.102),(0,.558,-.599),43)]
    for name,frame,at,target,lens in views:
        view=bpy.data.cameras.new(name)
        view.clip_start=.02
        view.lens=lens
        camera=bpy.data.objects.new(name,view)
        aim(camera,at,target)
        scene.timeline_markers.new(name,frame=frame).camera=camera
        if frame==1:
            scene.camera=camera
    scene.frame_end=360
    scene.frame_set(1)
    scene.render.filepath='//'
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(out))


if '--' in sys.argv:
    args = sys.argv[sys.argv.index('--')+1:]
    if args:
        workshop(Path(args[0]), Path(args[1]) if len(args)>1 else None)
