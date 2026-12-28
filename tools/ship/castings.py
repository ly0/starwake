"""A-01 port castings, in metres. Rebuild with Blender 5.2 in background.

blender --background --factory-startup --python tools/ship/castings.py
Optionally append -- path/to/assembly.blend to keep the editable scene.
The runtime only reads the compact, indexed meshes, never a .blend file.
"""

import math
import struct
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
# Build in flight space (+Y up, +Z out). Turn the finished part upright
# once for editing in Blender. Export its local, pre-rotation geometry.
X, Y, Z = (Vector(v) for v in Matrix.Identity(3).col)
steel, basalt, iron, shadow = 0x778189, 0x222931, 0x444D54, 0x14191F
enamel, edge, aluminium, ceramic = 0xADB0A9, 0xCCCCBC, 0x868E8D, 0xD7D4C9
orange, oxide, brass, hose = 0xC7692F, 0x8C4B32, 0xCA9547, 0x292B2B
lamp, frost, amber, hot = 0xFCD8A5, 0xA0E1FF, 0xFF923B, 0xFF6623
TAU = math.tau
cos, sin = math.cos, math.sin
parts, palette = [], {}
bm = bmesh.new()
signs = (-1, 1)


def material(rgb, mode):
    key = rgb, mode
    if key not in palette:
        m = bpy.data.materials.new("%06x.%d" % key)
        m.diffuse_color = [((rgb >> n & 255) / 255)**2.2 for n in (16, 8, 0)] + [1]
        m.metallic = .48 if rgb in (aluminium, steel, iron) else .13
        m.roughness = .37 if m.metallic > .3 else .61
        palette[key] = m
    return list(palette).index(key)


def skin(verts, faces, paint, bevel=0, mode=0):
    vs = [bm.verts.new(v) for v in verts]
    slot = material(paint, mode)
    for f in faces:
        bm.faces.new([vs[i] for i in f]).material_index = slot
    if bevel:
        edges = list(dict.fromkeys(e for v in vs for e in v.link_edges))
        # Chamfer only the load-bearing seams, leaving cylindrical sides
        # smooth. A narrow second edge catches the low morning sun.
        for v in vs:
            for f in v.link_faces:
                f.normal_update()
        edges = [e for e in edges if e.calc_face_angle(0) > .65]
        if edges:
            bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=1,
                            affect='EDGES', clamp_overlap=True, material=slot)


def web(profile, z0, z1, paint, bevel=0, mode=0):
    n = len(profile)
    if sum(x * v - u * y for (x, y), (u, v) in zip(profile, profile[1:] + profile[:1])) < 0:
        profile = profile[::-1]
    pts = [(x, y, z) for z in (z0, z1) for x, y in profile]
    faces = [list(reversed(range(n))), list(range(n, n*2))]
    for i in range(n):
        k = (i+1) % n
        faces.append([i, k, k+n, i+n])
    skin(pts, faces, paint, bevel, mode)


def plate(x, y, z, w, h, d, paint, cut=0, bevel=0, mode=0):
    a, b = x-w/2, x+w/2
    u, v = y-h/2, y+h/2
    c = min(cut, w*.47, h*.47)
    points = [(a, u), (b, u), (b, v), (a, v)]
    if c > 0:
        points = [(a+c, u), (b-c, u), (b, u+c), (b, v-c),
                  (b-c, v), (a+c, v), (a, v-c), (a, u+c)]
    web(points, z-d/2, z+d/2, paint, bevel, mode)


def rail(a, b, width, paint, depth=None, mode=0, n=4):
    a, b = Vector(a), Vector(b)
    axis = (b-a).normalized()
    side = Z.cross(axis)
    if side.length < .001:
        side = X.cross(axis)
    side.normalize()
    out = axis.cross(side)
    if n == 4:
        section = [side * (x * width/2) + out * (y*(depth or width)/2)
                   for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    else:
        section = [(side * cos(i*TAU/n)+out * sin(i*TAU/n))*width/2 for i in range(n)]
    pts = [p+v for p in (a, b) for v in section]
    skin(pts, [list(reversed(range(n))), list(range(n, n*2))] +
         [[i, (i+1)%n, (i+1)%n+n, i+n] for i in range(n)], paint, mode=mode)


def pipe(points, diameter, paint, n=8, mode=0):
    # Sweep one continuous conduit. Every bend shares a ring and the
    # transported local frame stays aligned at long vertical runs.
    p = list(map(Vector, points))
    edges = [(b-a).normalized() for a, b in zip(p, p[1:])]
    verts, faces = [], []
    tangent = edges[0]
    side = (Z if abs(tangent.z) < .9 else Y).cross(tangent).normalized()
    for j, pt in enumerate(p):
        axis = (edges[max(0, j-1)]+edges[min(len(edges)-1, j)]).normalized()
        side = tangent.rotation_difference(axis) @ side
        up = axis.cross(side)
        tangent = axis
        for i in range(n):
            a = i*TAU/n
            verts.append(pt+(side*cos(a)+up*sin(a))*(diameter*.5))
            if j:
                k, m = j*n+i, j*n+(i+1)%n
                faces.append([k-n, m-n, m, k])
    faces += [list(reversed(range(n))), list(range(len(verts)-n, len(verts)))]
    skin(verts, faces, paint, mode=mode)


def rim(x, y, z, r, depth, width, paint, n=32, mode=0, start=0, arc=TAU):
    # Annular shell, including the negative space in the bearing.
    solid = arc >= TAU-.001
    verts, faces = [], []
    for j in range(n + (not solid)):
        t = start+arc*j/n
        for radius, h in ((r, -1), (r, 1), (r-width, 1), (r-width, -1)):
            verts.append((x+cos(t)*radius, y+sin(t)*radius, z+h*depth/2))
    for j in range(n):
        k, m = j*4, ((j+1)*4) % len(verts)
        for a in range(4):
            b = (a+1)%4
            faces.append([k+a, m+a, m+b, k+b])
    if not solid:
        faces.extend(([0, 1, 2, 3], [4*n+i for i in (3, 2, 1, 0)]))
    skin(verts, faces, paint, mode=mode)


def gallery(x, y, z, length, pitch=4.6):
    plate(x, y, z-1.6, length, .82, 4.5, steel)
    plate(x, y-.63, z, length, .74, .78, iron)
    for k in (1., 1.82):
        plate(x, y+k, z+.37, length, .13, .14, brass)
    n = math.ceil(length/pitch)
    for i in range(n+1):
        a = x+length*(i/n-.5)
        plate(a, y+1, z+.37, .18, 1.82, .17, iron)
        if i % 4 == 2:
            rail((a, y-4.9, z-4), (a, y, z), .47, iron)
            plate(a, y-.56, z+.38, 2, .31, .23, lamp, mode=2)


def finish(name):
    global bm
    bm.normal_update()
    # Bevel can create coplanar zero-area corner faces. Clean them in
    # Blender, before expanding the per-loop normals for WebGL.
    bmesh.ops.triangulate(bm, faces=list(bm.faces), quad_method='FIXED')
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    bm = bmesh.new()
    for m in palette.values():
        mesh.materials.append(m)
    mesh.validate(verbose=False)
    mesh.update()
    ob = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(ob)
    ob.rotation_euler.x = math.pi/2
    ob.location.x = len(parts)*310
    parts.append(ob)
    print("Fabricated", name, len(mesh.polygons), flush=True)


def knuckle():
    # 180 m thrust clevis, looking down the trunnion. Behind the race,
    # the rams carry the two compression rails over the transverse pin.
    for s in signs:
        web([(s*x, y) for x, y in [(10, 91), (58, 91), (84, 61), (84, -38),
             (58, -65), (19, -85), (12, -54), (51, -25), (51, 33), (10, 58)]],
            -16, 8, iron, 1.15)
        web([(s*x, y) for x, y in [(12, 90), (52, 90), (76, 57), (76, 15),
             (60, 14), (45, 46), (12, 62)]], 8, 15, enamel, .78)
        web([(s*x, y) for x, y in [(17, 86), (49, 86), (64, 67), (46, 67),
             (43, 72), (17, 72)]], 14, 15.7, aluminium, .26)
        plate(s*62, 61, 16, 9, 6.1, 3, orange, 1, .42)
        for k in range(6):
            plate(s*(21+k*5), 78, 16, 2.4, 7, .92, basalt)
        for k in range(2):
            u = s*(81+k*7)
            rail((u, -78, 0), (u, 50, 0), 5.7, steel, n=10)
            rail((u, -17+k*19, 0), (u, 60, 0), 8.2, iron, n=10)
            for j in (-66, -39, 11, 32):
                rail((u, j, 0), (u, j+4, 0), 9, enamel if j > 0 else steel, n=10)
        for k in range(3):
            y = -33-6*k
            pipe([(s*38, -82, -1), (s*38, -60, 7+k*5),
                  (s*47, -48, 10+k*5), (s*63, y, 9+k*5),
                  (s*71, y+6, 9+k*5), (s*71, 25, 9+k*5), (s*66, 33, 6+k*5),
                  (s*66, 42, 1)], 4.3, [aluminium, iron, oxide][k])
        for j in range(3):
            y = j*17-21
            plate(s*71, y, 15, 10.6, 2.3, 19, steel, .75)
            plate(s*70.9, y+.15, 24.4, 7.6, 1.9, .88, brass)
        for k in range(10):
            y = -69+k*14
            plate(s*88, y, 1, 5.4, 1.1, 13, basalt)
        gallery(s*52, -57, 20, 70)
    for r, d, z, w, col in [
        (63, 23, -3, 33, basalt), (58, 11, 11, 8, aluminium),
        (60, 2, 16, 3, edge), (55, 10, 15, 3, steel),
        (48, 23, 6, 11, iron), (46, 3, 18, 6, oxide), (41, 12, 17, 3, steel),
        (37, 6, 20, 8, basalt), (33, 7, 20, 3, aluminium),
        (30, 27, 4, 3, shadow), (27, 22, 2, 11, steel),
        (24, 8, 17, 9, iron), (18, 2.5, 22, 4.6, aluminium),
        (14, 32, 7, 6, basalt), (11, 3, 24, 2.6, steel)]:
        rim(0, 0, z, r, d, w, col, 40)
    rim(0, 0, 20, 44, 1.7, 1.45, amber, 40, 3)
    for k in range(32):
        t = TAU*(k+.5)/32
        c, s = cos(t), sin(t)
        rail((c*53, s*53, 16), (c*53, s*53, 21.4), 3.8, basalt, n=6)
        rail((c*53, s*53, 21), (c*53, s*53, 21.9), 2.9, steel, n=6)
        rail((c*37, s*37, 22), (c*37, s*37, 24.4), 1.9, edge, n=6)
        if not k % 2:
            rim(0, 0, 18, 62, 4, 6, steel if k % 6 else orange,
                3, start=t, arc=.25)
            rail((c*20, s*20, 23), (c*29, s*29, 23), 2, iron, 4)
        if k % 4 == 2:
            rail((c*56, s*56, 23), (c*59, s*59, 23), 2, lamp, mode=2)
    for j in range(3):
        plate(0, -72+j*3.8, 11, 49, 1.9, 8, aluminium, .61)
    gallery(0, -66, 22, 63)
    finish("clevis")


def trestle():
    # One open viaduct bay, 146 m long. Freight moves above the pipes.
    # Two different truss pitches survive foreshortening on approach.
    for s in signs:
        z = 72*s
        for y in (-32, 39):
            plate(0, y, z, 146, 13, 14, iron, 2.6, .66)
            for u in (-6, 6):
                plate(0, y+u, z, 146, 2.2, 17, aluminium, .71, .27)
            for j in range(5):
                x = 29*(j-2)
                plate(x, y, z+s*7, 25.8, 8, 1.8, steel, 2, .31)
                plate(x+3, y+.7, z+s*7.7, 13.7, 4.4, 1.1, iron, .81)
                for k in (-10, 10):
                    plate(x+k, y, z+s*8, 1.2, 6, .83, edge)
        for q in signs:
            a, b = (q*65, -29, z), (0, 42, z)
            rail(a, b, 12, steel, 8)
            for j in (-1, 1):
                rail((q*(65+j*6), -29+j*4, z), (q*j*6, 42+j*4, z), 2, enamel, 13)
            rail((q*52, 37, z-s*5), (q*11, -35, z-s*5), 2.2, iron, 3.2)
            rail((q*34, -31, z-s*4), (q*34, 35, z-s*4), 1.9, aluminium)
            for j in range(3):
                t = j*.33+.15
                x, y = q*65*(1-t), -29+71*t
                rail((x, y, z), (x, y, z+s*6), 3.6, basalt, n=6)
            plate(q*69, 1, z, 7, 72, 13, steel, 1.4, .44)
            plate(q*69, 5, z+s*6.7, 4, 57, .6, oxide)
            plate(q*63, -31, z+s*5, 19, 24, 5, iron, 4, .66)
        plate(0, 36, z+s*6, 28, 24, 6, steel, 6, .61)
        plate(0, 36, z+s*9, 12, 17, 1.5, orange, 3, .23)
        for j in range(3):
            y = -42-j*3.5
            plate(0, y, z-s*3, 146, 1.9, 3.4, [aluminium, oxide, steel][j])
        for j in range(7):
            x = 22*(j-3)
            plate(x, -45, z-s*3, 1.6, 15, 5.4, iron)
            if not j % 3:
                plate(x, -45, z+s*2, 6.2, 2.4, 1.5, frost, mode=2)
        if s > 0:
            gallery(0, -53, 80, 146, 7.7)
        for k in range(3):
            y, u = -39-k*5, s*(16+k*11)
            col = [iron, oxide, aluminium][k]
            rail((-73, y, u), (73, y, u), 9.5, col, n=10)
            for x in (-58, -13, 34, 60):
                rail((x, y, u), (x+3, y, u), 12.1, steel, n=10)
                rail((x, y, u), (x+.75, y, u), 13, basalt, n=10)
        for x in (-57, 12):
            rail((x, -54, s*58), (x+56, -57, -s*57), 2.3, steel, 3.1)
        rail((-66, 41, s*71), (66, 41, -s*71), 2.6, iron, 2.9)
        plate(0, 34, s*35, 146, 5, 47, iron, 1.4)
        for q in (20, 46):
            plate(0, 39, s*q, 146, 7, 4.1, steel)
            plate(0, 43, s*q, 146, .94, 6, enamel)
    for x in (-67, 0, 67):
        plate(x, -53, 0, 11, 9, 154, steel, 2.6)
        plate(x, -58, 0, 14, 2, 148, basalt)
        plate(x, -59.5, 0, 12, 1.7, 140, aluminium)
        for k in range(-3, 4):
            z = k*19
            plate(x, -60.6, z, 6, 1.3, 13.5, shadow)
            for v in signs:
                plate(x+v*1.64, -61.5, z, 1.5, .93, 10.4, lamp if k%2 else frost, mode=2)
    # Travelling hoist with a recessed crew cabin.
    plate(-34, -56, 7, 31, 17, 51, iron, 3.8, .68)
    plate(-34, -63, 8, 25, 11, 49, oxide, 2, .33)
    plate(-34, -68, 5, 21, 8, 32, basalt, 3, .64)
    for j in range(4):
        plate(-41+j*4.8, -71, 5, 2, 2.2, 26, steel)
    for side in signs:
        plate(-34+side*14, -58, 8, 5.6, 9, 44, aluminium, 1.7)
        plate(-34+side*12, -63, 5, 2.3, 3.4, 18, amber, mode=3)
    finish("trestle")


def trunk():
    # Narrow vertical utility shaft. Independent vertical movement joints
    # keep it distinct from the surrounding ankle plate.
    plate(0, 0, -8, 108, 284, 11, basalt, 9, .97)
    for s in signs:
        plate(s*47, 0, -3, 14, 310, 20, iron, 3, .86)
        plate(s*47, 0, 7, 11, 309, 5, aluminium, 1, .45)
        for j in range(-3, 4):
            plate(s*47, j*43, 9, 9.4, 29, 4,
                  enamel if j not in (-2, 1) else oxide, 1.5, .38)
            for v in signs:
                plate(s*47+v*4.4, j*43, 11, .54, 23, .8, steel)
        for k in range(3):
            x = s*(19+8*k)
            u = x-4*s
            pipe([(u, -154, 1), (u, -125, 1), (x, -118, 5), (x, -100, 5),
                  (x, 68+k*11, 5), (x-4*s, 76+k*11, 8), (x-4*s, 115, 8),
                  (u, 131, 1), (u, 154, 1)], 5.8, [steel, oxide, aluminium][k], 10)
            for y in (-76, 3, 55):
                rail((x, y, 5), (x, y+4.3, 5), 7.8, iron, n=10)
                rail((x, y+3.6, 5), (x, y+4.4, 5), 8, steel, n=10)
        for j in range(-3, 4):
            y = 39*j+10
            plate(s*28, y, 6, 38, 3.9, 12, iron, .86)
            rail((s*41, y-19, 11), (s*12, y, 11), 2.1, steel)
            if (j+s)%4 == 0:
                plate(s*32, y-9, 11, 14, 8, 4.6, aluminium, 1.5)
                for i in range(4):
                    plate(s*32, y-6-i*1.7, 13, 11, .8, 1.1, basalt)
            plate(s*35, y-1.3, 12.6, 4.2, .85, 1.6, frost, mode=2)
    for k in range(-3, 4):
        plate(k*2, 0, 1, 1, 310, 2, steel)
    for k in range(5):
        y = -133+k*63
        plate(0, y, 6, 27, 12, 23, iron, 3.3, .8)
        plate(0, y+.8, 16, 23, 9, 5, steel, 1.7, .46)
        plate(0, y+1.1, 18.4, 18.5, 3.9, .81, basalt)
        for j in range(6):
            plate(-7.5+3*j, y+1.4, 18.84, 2.3, 1.3, .19, lamp if j%3 else frost,
                  mode=2 if (k+j)%3 else 0)
        if k in (1, 3):
            gallery(0, y-4.7, 22, 94, 5)
            plate(14, y-2, 18, 4.2, 5.6, 3, enamel, .42)
            plate(14, y-2.7, 19.7, 2.9, 4.27, .45, shadow)
            plate(14, y-.45, 20, 2.6, .46, .28, amber, mode=2)
    finish("riser")


def shoe():
    # Cooling cowl. The aft flanges bolt up to the thrust drums. Two
    # deep slots reveal the manifold inside the joint.
    for s in signs:
        web([(s*x, y) for x, y in [(14, 103), (43, 98), (56, 67), (56, -83),
             (42, -108), (20, -93), (43, -31), (39, 21), (20, 63)]],
            -18, 5, iron, 1.1)
        web([(s*x, y) for x, y in [(15, 96), (42, 92), (53, 66), (53, 32),
             (39, 30), (17, 68)]], 4, 15, ceramic, .86)
        for k in range(4):
            x = s*(13+7.1*k)
            p = s*(11+5.7*k)
            pipe([(p, -93, -21), (p, -84, 3), (p, -72, 11), (x, -58, 12),
                  (x, 13, 12), (x-9*s, 37, 7), (x-9*s, 55, -16)],
                 6.5, [basalt, aluminium, oxide, steel][k], 9)
            rail((x, -13, 12), (x, -9, 12), 8.1, steel, n=8)
            rail((x, -12, 12), (x, -10, 12), 8.9, iron, n=8)
        for y in (-33, 5):
            plate(s*32, y, 14, 49, 6, 7, iron, 1.4, .4)
            plate(s*33, y-.6, 17, 42, 2.3, 2.2, aluminium)
        plate(s*46, -31, 8, 18, 114, 9, enamel, 4, .71)
        plate(s*46, -45, 13, 14, 67, 5, steel, 2.1, .31)
        for k in range(7):
            plate(s*46, -22-k*7.3, 16, 12, 4.5, 3.6, basalt)
            plate(s*46, -21-k*7.3, 18, 11, .93, 1.9, hot, mode=4)
        plate(s*45, 14, 12, 21, 11, 6, oxide, 2.1)
        plate(s*36, -87, 8, 23, 7, 9, orange, 1.4)
    plate(0, 70, -7, 57, 85, 18, basalt, 6, .72)
    for j in range(9):
        plate(0, 60+j*5, 5, 36, 2.8, 11, aluminium, .72)
    for v in signs:
        plate(4*v, -24, 0, 3, 154, 8, steel)
        plate(4*v, -24, 5, 2, 133, 2, hot, mode=4)
    finish("shoe")


def clip(x, maximum):
    return max(-maximum, min(maximum, round(x*maximum)))


def export(out, ob, ray_scale=1.):
    # A workshop tool can be a hundredth the size of a port bearing.
    # Change the ray bias and reach together, never the exported units.
    reach = 28 * ray_scale
    mesh = ob.data
    vertices, indices, index = [], [], {}
    radii = [max(1., *(abs(v.co[i]) for v in mesh.vertices)) for i in range(3)]
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices],
                               [p.vertices[:] for p in mesh.polygons], all_triangles=True)
    # Cosine-weighted hemisphere visibility. Sample in local coordinates
    # before instancing so the same recessed bolt remains correctly shaded
    # on both shadowed and illuminated sides of the tower.
    n = 20
    rays = []
    for k in range(n):
        r = math.sqrt((k+.5)/n)
        a = k*2.399963229728653
        rays.append(Vector((cos(a)*r, sin(a)*r, math.sqrt(1-r*r))))
    slots = list(palette)
    for p in mesh.polygons:
        if p.area < 1e-6 or p.normal.length < .9:
            continue
        rgb, mode = slots[p.material_index]
        normal = tuple(clip(t, 127) for t in p.normal)
        rot = Z.rotation_difference(p.normal)
        tri = []
        for i in p.vertices:
            pos = mesh.vertices[i].co
            point = tuple(clip(u/r, 32760) for u, r in zip(pos, radii))
            key = point, normal, rgb, mode
            if key not in index:
                at = pos+(p.center-pos)*.018 + p.normal*(.045*ray_scale)
                visible = 1.
                for r in rays:
                    distance = tree.ray_cast(at, rot @ r, reach)[3]
                    if distance is not None:
                        visible -= (1-distance/reach)**2/n
                ao = round((.24+.76*max(0, visible))*255)
                index[key] = len(vertices)
                vertices.append(struct.pack('<3h3b5Bxx', *point, *normal,
                    rgb >> 16, (rgb >> 8) & 255, rgb & 255, ao, mode))
            tri.append(index[key])
        if len(set(tri)) == 3:
            indices.extend(tri)
    # Blender can emit bevel strips in a different order across runs.
    # Canonicalise oriented faces and then reindex in triangle order.
    faces = []
    for i in range(0, len(indices), 3):
        tri = tuple(vertices[k] for k in indices[i:i+3])
        faces.append(min(tri, tri[1:]+tri[:1], tri[2:]+tri[:2]))
    indices.clear()
    index.clear()
    for face in sorted(faces, key=lambda f: (struct.unpack_from('<3h', f[0]), f)):
        for row in face:
            indices.append(index.setdefault(row, len(index)))
    vertices = list(index)
    assert 0 < len(vertices) < 65536
    out.write(struct.pack('<16sII3f', ob.name.encode('ascii'), len(vertices), len(indices), *radii))
    out.writelines(vertices)
    out.write(struct.pack('<%dH' % len(indices), *indices))
    print("Mesh", ob.name, len(vertices), len(indices)//3, radii, flush=True)



def tender():
    # K-8 rail survey boat. A deep V lower hull, an offset two-person
    # bridge, a pair of lifting fans and forked recovery fins. Nose -Z.
    # The outboard inspection lamps are not the propulsive jets.
    def loft(rows, paint, bevel=0):
        pts, fs = [], []
        for k, (z, x, y, a, b) in enumerate(rows):
            for i, (u, v) in enumerate(((.67, 1), (-.67, 1), (-1, .25),
                        (-.87, -.65), (-.45, -1), (.45, -1), (.87, -.65), (1, .25))):
                pts.append((x + u*a, y + v*b, z))
                if k:
                    p, q = k*8+i, k*8+(i+1) % 8
                    fs.append([p-8, q-8, q, p])
        fs += [list(reversed(range(8))), list(range(len(pts)-8, len(pts)))]
        skin(pts, fs, paint, bevel=bevel)

    def wing(profile, paint):
        # Each section gives its spar position, height and the absolute
        # leading and trailing edges. X points to starboard.
        pts, fs = [], []
        for k, (x, y, a, b, t) in enumerate(profile):
            for i, (u, v) in enumerate(((0, 0), (.65, .13), (1, .46),
                                         (.22, .94), (-.28, 1), (-1, .4), (-.41, .1))):
                pts.append((x, y + u*t, a + (b-a)*v))
                if k:
                    p, q = k*7+i, k*7+(i+1) % 7
                    fs.append([p-7, q-7, q, p])
        fs += [list(reversed(range(7))), list(range(len(pts)-7, len(pts)))]
        if profile[0][0] > profile[-1][0]:
            fs = [f[::-1] for f in fs]
        skin(pts, fs, paint)

    loft([(-14.6, 0, -.36, .65, .43), (-12.7, 0, -.22, 1.72, 1.04),
          (-8.1, 0, .14, 2.63, 1.86), (-2.3, 0, .13, 3.33, 2.19),
          (5.8, 0, .31, 3.18, 1.88), (10.5, 0, .53, 1.55, 1.21)], enamel, .065)
    loft([(-13.3, 0, -.6, 1.53, .544), (-9, 0, -.77, 2.19, 1.01),
          (4, 0, -.79, 3.11, 1.62), (8.6, 0, -.56, 2.03, 1.39)], basalt)
    loft([(-11.7, -.21, .8, 1.13, .37), (-9.33, -.21, 1.6, 1.64, .91),
          (-5.47, -.21, 1.94, 1.61, .94), (-3.71, -.21, 1.94, 1.24, .82)], 0x183444)
    loft([(-9.5, -.21, 2.38, 1.09, .079), (-6.3, -.21, 2.8, 1.25, .16),
          (-4.48, -.21, 2.79, 1.35, .183), (-.33, -.21, 2.19, 1.76, .18)], steel)
    plate(-.21, 1.88, -5.48, 3.31, 2, .12, steel, .54)
    plate(-.21, 1.88, -3.59, 3.49, 1.96, .68, orange, .33)
    rail((0, .64, -12.13), (0, 2.53, -9.26), .114, aluminium)
    rail((0, -.22, -14.1), (0, -.23, -16.8), .16, steel, n=6)
    for s in signs:
        # Shoulder and swept outboard tip.
        wing([(s*2.1, .32, -6.8, 6.1, .94), (s*6.5, .22, -2.72, 7.4, .74),
              (s*8.5, .12, -2.19, 7.6, .62)], steel)
        wing([(s*8.3, .28, .7, 6.91, .54), (s*14.6, .17, 4.43, 8.92, .29),
              (s*16.1, .28, 5.84, 9.63, .22)], enamel)
        wing([(s*15.9, .26, 5.62, 9.55, .28),
              (s*17.43, 1.39, 7.02, 10.25, .14)], orange)
        rail((s*3, .4, -5.9), (s*6.6, .41, -2.45), .33, orange)
        rail((s*8.7, .41, .74), (s*15.96, .36, 5.93), .21, aluminium)
        nx = s*7.7
        loft([(-5.05, nx, .05, 1.45, 1.18), (-3.94, nx, .05, 1.73, 1.54),
              (2.56, nx, 0, 2.18, 2.08), (7.14, nx, 0, 1.89, 1.74),
              (10, nx, 0, 1.49, 1.31)], basalt)
        loft([(-3.84, nx, .15, 1.85, 1.56), (-1, nx, .18, 2.22, 1.84),
              (2.8, nx, .17, 2.25, 1.93), (5.61, nx, .22, 2.11, 1.73)], orange)
        rim(nx, .05, -5, 1.4, .56, .3, edge, 12)
        rail((nx, .05, -5.3), (nx, .05, -5.42), 2.12, shadow, n=12)
        for k in (-1, 0, 1):
            rail((nx+k*.56, -.8, -5.47), (nx+k*.56, .8, -5.47), .13, steel)
        rim(nx, 0, 9.25, 1.51, .65, .31, iron, 12)
        rim(nx, 0, 10.11, 1.39, 1.56, .32, steel, 12)
        rim(nx, 0, 10.98, 1.17, .17, .16, shadow, 12)
        rail((nx, 0, 10.1), (nx, 0, 10.84), 2.09, frost, n=12, mode=2)
        for i in range(3):
            plate(nx+s*2.045, -.15, i*.61+1.4, .5, 1.79, .34, iron, .2)
        # Twin booms behind the survey sensors and high visibility fins.
        loft([(-8.3, s*3.51, 0, .36, .46), (-2.9, s*3.96, 0, 1.24, 1.42),
              (3.22, s*4.02, .38, 1.13, 1.21), (13.6, s*4.02, .94, .33, .45)], iron)
        wing([(s*3.99, 1.1, 5.1, 13.09, .28),
              (s*5.46, 5.3, 10.02, 14.65, .21)], ceramic)
        wing([(s*5.28, 4.79, 9.23, 14.48, .31),
              (s*5.7, 6.1, 11.05, 14.9, .17)], orange)
        wing([(s*3.93, .83, 8.3, 13.3, .21), (s*9.7, 1.2, 12.36, 14.9, .12)], iron)
        plate(s*17.42, 1.31, 7.74, .34, .29, 1.44, 0xFA401D if s < 0 else 0x6DFFD1, mode=2)
        plate(s*2.24, .21, -9.46, .39, .25, 1.04, lamp, mode=2)
    finish("tender")



def display_parts():
    # The saved project opens in a raking inspection view. Dimensions
    # and transforms stay in metres. Flight loads the local geometry only.
    for ob, x in zip(parts, (0., 212., 379., 532., 651.)):
        ob.location.x = x
    scene.render.engine = 'CYCLES'
    scene.unit_settings.length_unit = 'METERS'
    bpy.context.view_layer.objects.active = parts[0]
    for area in bpy.context.screen.areas:
        if area.type != 'VIEW_3D':
            continue
        space = area.spaces.active
        space.clip_start = .03
        space.clip_end = 10000
        space.overlay.show_overlays = False
        space.shading.light = 'STUDIO'
        space.shading.color_type = 'MATERIAL'
        space.shading.show_cavity = True
        space.shading.cavity_type = 'BOTH'
        space.shading.curvature_ridge_factor = 1.34
        space.shading.curvature_valley_factor = 1.29
        space.shading.background_type = 'VIEWPORT'
        space.shading.background_color = (.059, .071, .096)
        region = space.region_3d
        region.view_rotation = Vector((.21, 1., -.19)).to_track_quat('-Z', 'Y')
        region.view_distance = 622.
        region.view_location = (282., 0., 0.)
        region.view_perspective = 'ORTHO'


def pack(path, ray_scale=1.):
    with path.open('wb') as out:
        out.write(struct.pack('<4sHH', b'SWCP', 1, len(parts)))
        for ob in parts:
            export(out, ob, ray_scale)


if __name__ == '__main__':
    knuckle()
    trestle()
    trunk()
    shoe()
    tender()
    if '--' in sys.argv:
        display_parts()
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index('--')+1]).resolve()))
    pack(root/'web/media/castings.bin')
