"""Finish and pack an industrial component in Blender 5.2 LTS.

blender -b --factory-startup --python-exit-code 1 -P tools/ship/ironworks.py -- \
    <crane|forge> <source.glb> <stock.bin> [<assembly.blend>]

The received Tripo GLB is an input to the art process, not a runtime
dependency. Work in metres at a 1000 m datum. Keep its original AIGC
provenance record and the three original PBR images. The game loads the
milled hardware and three progressively simplified skins from one file.
"""
import json
import math
import struct
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

TAU = math.tau
STEEL = 0x858D92
PALE = 0xD2C9B4
INSET = 0x262F38
RUST = 0x944A28
BLACK = 0x151D24
COPPER = 0xAE6E4C
BRASS = 0xCE8430
BLUE = 0x79D0FF
HOT = 0xFF9944
RED = 0xFC3918
IVORY = 0xFFEDC6


def material(tint, lamp):
    tag = ('Task light' if lamp else 'Machined') + ' / %06x' % tint
    mat = bpy.data.materials.get(tag)
    if mat is None:
        mat = bpy.data.materials.new(tag)
        color = tuple(((tint >> i & 255) / 255) ** 2.2 for i in (16, 8, 0)) + (1.,)
        mat.diffuse_color = color
        mat.roughness = .43
        mat.metallic = .57
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        for key, val in [('Base Color', color), ('Roughness', .43), ('Metallic', .57),
                         ('Emission Color', color), ('Emission Strength', 3.4 if lamp else 0.)]:
            bsdf.inputs[key].default_value = val
        mat['ink'] = [tint >> 16, tint >> 8 & 255, tint & 255, 255 if lamp else 1]
    return mat


class Bench:
    def __init__(self, name, lod):
        self.name = name
        self.lod = lod
        self.vertices, self.faces, self.finish = [], [], []

    def extrude(self, left, right, paint, lamp=False):
        n = len(left)
        start = len(self.vertices)
        self.vertices.extend(left)
        self.vertices.extend(right)
        for i in range(n):
            a, b = start + i, start + (i+1) % n
            self.faces.append((a, b, b+n, a+n))
        self.faces.append(tuple(reversed(range(start, start+n))))
        self.faces.append(tuple(range(start+n, start+n*2)))
        self.finish.extend([(paint, lamp)]*(n+2))

    def box(self, p, dims, tint, cut=0., lamp=False, angle=0.):
        w, l, h = (n*.5 for n in dims)
        c = min(w*.8, l*.8, cut)
        path = [(-w+c, -l), (w-c, -l), (w, -l+c), (w, l-c),
                (w-c, l), (-w+c, l), (-w, l-c), (-w, -l+c)]
        if c == 0:
            path = path[::2]
        rot = Matrix.Rotation(angle, 3, 'Z')
        def cap(z):
            return [Vector(p) + rot @ Vector((x, y, z)) for x, y in path]
        self.extrude(cap(-h), cap(h), tint, lamp)

    def pin(self, a, b, r, tint, n=8, lamp=False, end=None):
        u, v = Vector(a), Vector(b)
        q = (v-u).to_track_quat('Z', 'Y')
        def cap(p, radius):
            return [p + q @ Vector((radius*math.cos(i*TAU/n), radius*math.sin(i*TAU/n), 0))
                    for i in range(n)]
        self.extrude(cap(u, r), cap(v, end or r), tint, lamp)

    def line(self, points, r, tint, n=7):
        for a, b in zip(points, points[1:]):
            self.pin(a, b, r, tint, n)

    def mount(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        slots = {}
        for face, paint in zip(mesh.polygons, self.finish):
            if paint not in slots:
                slots[paint] = len(mesh.materials)
                mesh.materials.append(material(*paint))
            face.material_index = slots[paint]
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj['nearest_lod'] = self.lod
        return obj


def capture_arm():
    # The export has +Y from the pivot to the jaws. The 214 m mark is
    # the centre of the bed. Details are mounted on both inspection faces.
    bed = Bench('01 / Shoulder, anchor shoes and bite pads', 2)
    rails = Bench('02 / Service galleries and rams', 1)
    detail = Bench('03 / Handrails, flexible pipes, working lights', 0)
    bed.box((0, 0, 214), (377, 66, 453), INSET, 19)
    for side in [-1, 1]:
        x = lambda q: side*q
        # Replace the soft AI silhouette at the pivot with turned hardware.
        for offset, depth, r, tint in [(118, 34, 83, BLACK), (146, 18, 75, STEEL),
                                       (162, 9, 65, INSET), (169, 8, 40, RUST),
                                       (176, 5, 31, BLACK)]:
            obj = bed if offset < 165 else rails
            obj.pin((x(offset), 229, 237), (x(offset+depth), 229, 237), r, tint, 28)
        for j in range(14):
            a = TAU*j/14
            y, z = 229+70*math.cos(a), 237+70*math.sin(a)
            detail.pin((x(163), y, z), (x(169), y, z), 3.2, PALE, 6)
        for j in range(5):
            z = 34 + j*90
            bed.box((x(162), -3, z), (87, 91, 54), STEEL, 8)
            rails.box((x(206), -5, z), (8, 46, 26), BLACK)
            rails.box((x(211), -5, z), (4, 33, 7), BLUE, lamp=True)
        for i, z in enumerate((96, 248)):
            bed.box((x(44), 911, z), (18, 151, 34), INSET, 5)
            rails.box((x(54), 913, z), (4, 120, 15), BLACK)
            for k in range(6):
                rails.box((x(57), 866+k*19, z), (3, 11, 7), HOT if i else BLUE, lamp=True)
            detail.line([(x(59), 808, z), (x(62), 829, z-6), (x(55), 847, z-6)], 2, COPPER)
        # A narrow pressurised control spine on the side of the boom.
        rails.box((x(60), 516, 228), (26, 275, 44), BLACK, 8)
        bed.box((x(70), 516, 205), (33, 281, 7), STEEL, 6)
        rails.box((x(70), 518, 248), (18, 257, 5), RUST)
        for k in range(22):
            y = 399 + k*11
            rails.box((x(74), y, 238), (3, 7.5, 3.4),
                      (BLACK, BLUE, IVORY, BLACK, BLUE, HOT)[k % 6], lamp=k % 3 != 0)
            detail.pin((x(85), y, 207), (x(85), y, 212), .62, BRASS, 5)
            if k % 3 == 0:
                detail.box((x(74), y, 221), (3, 10, 17), STEEL)
                detail.box((x(76), y, 221), (2, 7, 14), INSET)
        for z in (210, 212):
            detail.pin((x(85), 393, z), (x(85), 636, z), .55, BRASS, 5)
        for j in range(3):
            z = 262+j*8
            detail.line([(x(57), 344, z+35), (x(73), 396, z+30), (x(73), 574, z+16),
                         (x(74), 596, z-5), (x(70), 652, z-5), (x(58), 680, z+4)],
                        3.1, [STEEL, BLACK, COPPER][j])
        for y in (409, 482, 564, 636):
            detail.box((x(73), y, 282-(y-439)*.16), (10, 6, 27), STEEL)
        rails.box((x(62), 743, 181), (16, 53, 175), INSET, 6)
        for k in range(6):
            rails.box((x(71), 743, 106+26*k), (4, 33, 7), HOT if k < 2 else PALE, lamp=k < 2)
        # Retractable outer beacon masts and double-rod buffers.
        rails.pin((x(145), 28, 423), (x(145), 28, 460), 5, STEEL)
        rails.pin((x(145), 28, 460), (x(145), 28, 468), 5.5, RED, lamp=True)
        detail.pin((x(59), 327, 94), (x(59), 652, 52), 5, STEEL)
        detail.pin((x(59), 327, 94), (x(59), 509, 69), 10, INSET)
        for j in range(8):
            y = 345+21*j
            detail.pin((x(59), y, 93-2.7*j), (x(59), y+5, 92-2.7*j), 11, COPPER)
        # Turned flanges. The bearing cover is a pair of concentric
        # seals, four split retainers, lock nuts and inspection stripes.
        def cap(y,z,r,start,length,finish,n=8):
            detail.pin((x(start), y, z), (x(start+length), y, z), r, finish, n)
        def annulus(a, b, inner, outer, start, end, tint, count=48):
            def ring(angle):
                return [Vector((x(step), 229+r*math.cos(angle), 237+r*math.sin(angle)))
                        for step,r in [(start, inner),(end, inner),(end, outer),(start, outer)][::side]]
            for i in range(count):
                q = a+(b-a)*i/count
                l = ring(q)
                r = ring(q+(b-a)/count)
                base = len(detail.vertices)
                detail.vertices.extend(l+r)
                for h in range(4):
                    k = (h+1)%4
                    detail.faces.append((base+h,base+k,base+k+4,base+h+4))
                    detail.finish.append((tint, False))
                for j in (0, 1):
                    if i != j*(count-1) or b-a > TAU-.001:
                        continue
                    detail.faces.append(tuple(range(base+4*j,base+4*j+4))[::j*2-1])
                    detail.finish.append((tint,False))
        annulus(0, TAU, 74, 77, 148, 165, RUST)
        annulus(0, TAU, 62, 65, 164, 174, BLACK)
        annulus(0, TAU, 57, 60, 169, 175, STEEL)
        annulus(0, TAU, 38, 43, 170, 181, STEEL)
        annulus(0, TAU, 22, 25, 179, 184, COPPER)
        cap(229,237,18,179,6,INSET,24)
        cap(229,237,12,184,3,BLACK,20)
        cap(229,237,8,186,5,STEEL,8)
        for j in range(12):
            a=j*TAU/12
            annulus(a+.009, a+TAU/12-.012, 47, 54, 168, 177, INSET if j%4 else BRASS, 5)
            for d in (.092,.432):
                y,z = 229+50.5*math.cos(a+d), 237+50.5*math.sin(a+d)
                cap(y,z,1.5,176,3.3,PALE,6)
            if j%3:
                continue
            for d in range(6):
                a0 = a+.066+d*.073
                annulus(a0, a0+.023, 29, 35, 176, 179, PALE, 1)
        # Ballast, a secondary deck, gasket seams and portholes each
        # smaller than the survey craft. Leave the inboard mouth clear.
        detail.box((x(76), 513, 213), (4, 262, 2.8), STEEL)
        detail.box((x(77), 513, 243), (6, 263, 2), BLACK)
        for a in range(18):
            y=398+13.2*a
            detail.box((x(80), y, 198), (5, 3, 10), STEEL)
            detail.box((x(79), y, 247), (5, 3.3, 6), COPPER)
        for j, z in enumerate((96, 248)):
            for k in range(6):
                y=866+k*19
                for h in (-3., 3.):
                    detail.box((x(59), y+h, z), (1.8, 1.45, 11), STEEL)
                detail.box((x(58), y, z+6), (5, 16, 2.7), RUST)
                detail.box((x(58), y, z-6), (5, 16, 2.7), INSET)
            for i in range(3):
                head=827+i*56
                zh=55 if not j else 285
                detail.box((x(42), head+19, zh), (29, 49, 42), INSET, 4)
                detail.box((x(58), head+19, zh), (5, 38, 36), STEEL)
                detail.box((x(61), head+19, zh), (3, 33, 28), BLACK)
                for a in range(6):
                    detail.box((x(64), head+6+5*a, zh), (4, 2.5, 25), INSET)
        for level in (143, 216):
            for scale in (38, 16):
                rails.pin((x(52),746,level),(x(71),746,level),scale*.41,STEEL if scale==16 else BLACK,12)
            cap(746,level,12,70,4,STEEL,16)
            cap(746,level,9,73,3,INSET)
        detail.line([(x(64), 675, 279), (x(78), 696, 283),
                     (x(77), 797, 286), (x(64), 821, 309)], 4.5, COPPER)
        for y in (691,735,786):
            detail.box((x(70), y, 285), (23, 8, 14), INSET)
    return [b.mount() for b in (bed, rails, detail)]


def reduction_furnace():
    hearth = Bench('01 / Refractory lining and hearth', 2)
    works = Bench('02 / Heat recovery and inspection', 1)
    detail = Bench('03 / Clamps, access and signalling', 0)

    def radial(a, r, h, y=0):
        return (math.cos(a)*r - math.sin(a)*y, math.sin(a)*r + math.cos(a)*y, h)

    def course(stock, z, h, ri, ro, color, lamp=False, steps=40, slope=0.):
        # Extrude an open annulus with the steel return on the inside.
        # The void at the centre remains visible from above the mouth.
        base = len(stock.vertices)
        for i in range(steps):
            a = TAU*i/steps
            for r, level in [(ri, z), (ro, z), (ro+slope, z+h), (ri+slope, z+h)]:
                stock.vertices.append(radial(a, r, level))
        for i in range(steps):
            u = base+i*4
            v = base+(i+1) % steps*4
            for j in range(4):
                k = (j+1) % 4
                stock.faces.append((u+j, v+j, v+k, u+k))
                stock.finish.append((color, lamp))

    hearth.pin((0, 0, 656), (0, 0, 674), 71, 0xFF4911, 32, True)
    hearth.pin((0, 0, 673), (0, 0, 678), 46, 0xFFA14B, 32, True)
    course(hearth, 668, 165, 57, 71, BLACK, steps=32, slope=12)
    course(hearth, 825, 159, 65, 87, INSET, slope=102)
    for i in range(4):
        a = (0, 29, 71, 119)[i]
        r = 61 + a*.644
        course(hearth, 826+a, 11, r, r+11, 0xFD521B if i < 2 else 0xEA3314, True, slope=6.8)
        course(works, 837+a, 5, r+4, r+16, STEEL, slope=4)
    for z, r in [(710, 54), (755, 58), (795, 61)]:
        course(works, z, 7, r, r+10, 0xFF7521, True, 28)
    course(hearth, 980, 13, 161, 192, BLACK, slope=8)
    course(hearth, 991, 7, 166, 189, STEEL, slope=4)
    course(works, 994, 5, 184, 196, COPPER, steps=56)
    for j in range(24):
        a = j * TAU/24
        # Vertical, water-cooled vanes divide the four radial manifolds.
        works.pin(radial(a, 66, 821), radial(a, 166, 983), 6.7, INSET, 5, end=10)
        detail.pin(radial(a, 64, 821), radial(a, 163, 984), 2.3, COPPER, 5, end=4)
        detail.box(radial(a, 190, 995), (44, 12, 10), STEEL, 2., angle=a)
        if j % 2 == 0:
            works.box(radial(a, 226, 966), (43, 27, 35), BLACK, 6., angle=a)
            detail.box(radial(a, 240, 977), (21, 18, 19), BRASS, 3., angle=a)
            for y in [-6., 6.]:
                detail.box(radial(a, 248, 971, y), (7, 3.5, 16), IVORY, lamp=True, angle=a)
        else:
            detail.pin(radial(a, 186, 991), radial(a, 186, 1001), 4, BLACK, 6)
            detail.pin(radial(a, 186, 999), radial(a, 186, 1003), 2.4, STEEL, 6)

    # The primary shell rises from a recessed foundation. A low annular
    # collector under the outlet tanks takes the exhaust condensate.
    course(hearth, 94, 31, 318, 377, INSET, slope=-7)
    course(works, 121, 11, 315, 371, STEEL, steps=56)
    course(hearth, 718, 17, 124, 232, INSET, steps=36)
    course(works, 735, 5, 174, 236, COPPER, steps=36)
    course(works, 733, 2.25, 230, 237, 0xFFAC51, True, 36)
    course(works, 702, 8, 175, 220, STEEL, steps=36)
    course(hearth, 910, 16, 186, 242, INSET, steps=48)
    course(works, 923, 4, 213, 245, STEEL, steps=48)

    # Trussed lifts and exposed insulated returns break the silhouette
    # over the wider bays. Leave the enamel stripes visible between them.
    for j in range(8):
        a = TAU*(j + .41)/8
        for z in [728, 914]:
            detail.box(radial(a, 228, z), (38, 63, 16), INSET, 4., angle=a)
            for y in [-23., -17., -11., -5., 1., 7., 13., 19., 25.]:
                detail.box(radial(a, 247, z+1, y), (1.65, 4.25, 2.37), IVORY if j % 3 else BLUE, lamp=True, angle=a)
            detail.box(radial(a, 243, z+8.), (15, 61, 2.4), STEEL, angle=a)
        works.pin(radial(a, 318, 127), radial(a, 217, 724), 12., INSET, 7)
        detail.pin(radial(a, 330, 127), radial(a, 229, 717), 3.9, COPPER, 7)
        for z in [201, 326, 475, 615]:
            r=318-101*(z-127)/597
            detail.pin(radial(a, r+.9, z-6), radial(a, r-.9, z+6), 18., STEEL, 8)
            detail.box(radial(a, r-35, z), (75, 16, 17), INSET, angle=a)
        if j in (0, 2, 4, 6):
            for y in (-22, 22):
                detail.pin(radial(a, 338, 120, y), radial(a, 227, 725, y), 6, STEEL, 6)
                works.box(radial(a, 327, 145, y), (39, 17, 51), RUST, 4., angle=a)
            for i in range(8):
                z=153+71*i
                r=332-13*i
                y=22 if i % 2 == 0 else -22
                detail.pin(radial(a, r, z, y), radial(a, r-13, z+71, -y), 3, INSET, 5)
            z = 302 + 32*j
            r = 332 - (z-153)*13/71
            works.box(radial(a, r+16, z), (38, 58, 85), BLACK, 6., angle=a)
            works.box(radial(a, r+21, z+8), (38, 65, 47), BRASS, 4., angle=a)
            detail.box(radial(a, r+37, z+12), (10, 60, 8.5), BLACK, angle=a)
            for y in (-24,-18,-12,-6,0,6,12,18,24):
                detail.box(radial(a, r+43, z+12, y), (2, 4., 2.8), BLUE, lamp=True, angle=a)

    # Offset the service floor from the main body. Each of its three
    # projecting control rooms has two rows of individually lit windows.
    for a in (.13, 3.24, 4.772):
        hearth.box(radial(a, 202, 414), (159, 133, 47), INSET, 16., angle=a)
        works.box(radial(a, 274, 426), (48, 137, 41), STEEL, 8., angle=a)
        works.box(radial(a, 291, 420), (19, 126, 26), BLACK, angle=a)
        works.box(radial(a, 278, 449), (57, 158, 6), BRASS, 3., angle=a)
        for s in (-1,1):
            works.pin(radial(a, 272, 406, 43*s), radial(a, 244, 285, 43*s), 9, RUST, 6)
            for i in range(11):
                if i == 4 and s < 0:
                    continue
                detail.box(radial(a, 301, 420+6*s, i*10-50), (1.7, 5.4, 2.36),
                           HOT if (i+s) % 7==1 else IVORY, lamp=True, angle=a)

    # Guard rails, zinc caps and narrow inspection stairs.
    for z, r in [(936, 241), (144, 363)]:
        course(detail, z, 1.4, r-6, r, STEEL, steps=48)
        for i in range(24):
            a = TAU*i/24
            detail.box(radial(a, r-3, z-6), (6, 4, 15), INSET, angle=a)
            if i % 3==2:
                detail.box(radial(a, r-2, z+2), (4, 7, 5), RED, lamp=True, angle=a)
    for j in range(12):
        a = TAU*(j+.5)/12
        detail.box(radial(a, 212, 983), (14, 24, 14), INSET, angle=a)
        for y in (-8,0,8):
            detail.box(radial(a, 211, 991, y), (12, 3, 9), STEEL, angle=a)
    return [hearth.mount(), works.mount(), detail.mount()]



def clean(path, name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.render.engine = 'CYCLES'
    scene.view_settings.view_transform = 'AgX'
    status = bpy.ops.import_scene.gltf(filepath=str(path.resolve()))
    if 'FINISHED' not in status:
        raise ValueError('Failed to read GLB')
    obj, = [o for o in scene.objects if o.type == 'MESH']
    obj.name = '00 / ' + name.title() + ' casting'
    mesh = obj.data
    if not mesh.uv_layers.active:
        raise ValueError('Expected a textured casting')
    # Apply the glTF basis and register the bed face with the fixture.
    origin = (0, 500, 0) if name == 'crane' else (0, 0, 0)
    mesh.transform(Matrix.Translation(origin) @ Matrix.Scale(1000., 4) @ obj.matrix_world)
    obj.parent = None
    obj.matrix_world = Matrix.Identity(4)
    work = bmesh.new()
    work.from_mesh(mesh)
    bmesh.ops.remove_doubles(work, verts=list(work.verts), dist=.022)
    bmesh.ops.dissolve_degenerate(work, edges=list(work.edges), dist=.002)
    if name == 'forge':
        # Open up the shallow original dish, retaining its outer return
        # and UVs behind the new segmented lining. Bury the casting sprue.
        for v in work.verts:
            if v.co.z > 795:
                t = max(0., min(1., (85.-v.co.xy.length)/22.))
                v.co.z -= 192.*t*t*(3.-2.*t)
            elif v.co.z < 85:
                v.co.z = 85. - .05*(85.-v.co.z)
    bmesh.ops.recalc_face_normals(work, faces=list(work.faces))
    for face in work.faces:
        face.smooth = True
    for edge in work.edges:
        edge.smooth = edge.calc_face_angle(0) < .87
    work.to_mesh(mesh)
    work.free()
    mesh.update()
    return obj


def stock(path):
    data = path.read_bytes()
    length = struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:20+length])
    pbr = doc['materials'][0]['pbrMetallicRoughness']
    textures = [pbr['baseColorTexture'], doc['materials'][0]['normalTexture'],
                pbr['metallicRoughnessTexture']]
    for tex in textures:
        image = doc['images'][doc['textures'][tex['index']]['source']]
        assert image['mimeType'] == 'image/jpeg'
        chunk = doc['bufferViews'][image['bufferView']]
        offset = 28+length+chunk.get('byteOffset', 0)
        picture = data[offset:offset+chunk['byteLength']]
        assert picture[:2] == b'\xff\xd8' and picture[-2:] == b'\xff\xd9'
        yield picture
    labels = doc['asset']['extras']['AIGC']
    yield json.dumps(dict(AIGC=labels, process='GPT Image / Tripo AI / Blender'),
                     separators=(',', ':'), ensure_ascii=False).encode('utf-8')


def occlusion(skin, fittings):
    from mathutils.bvhtree import BVHTree
    vertices, faces = [], []
    for mesh in [skin, *(piece.data for piece in fittings)]:
        start = len(vertices)
        vertices.extend(v.co.copy() for v in mesh.vertices)
        mesh.calc_loop_triangles()
        faces.extend(tuple(start+i for i in tri.vertices) for tri in mesh.loop_triangles)
    tree = BVHTree.FromPolygons(vertices, faces, all_triangles=True)
    up = Vector((0, 0, 1))
    rays = []
    for j in range(28):
        r = ((j+.5)/28)**.5
        a = j*math.pi*(3.-math.sqrt(5.))
        rays.append(Vector((r*math.sin(a), r*math.cos(a), (1.-r*r)**.5)))
    cache = {}

    def exposure(p, n):
        key = tuple(round(a*512) for a in (*p, *n))
        if key not in cache:
            origin = p + n*.51
            rot = up.rotation_difference(n)
            lost = 0.
            for ray in rays:
                d = tree.ray_cast(origin, rot @ ray, 212.)[3]
                if d is not None:
                    lost += 1/(1.+d/53.)**1.13
            sky = max(0., 1.-lost/len(rays))
            cache[key] = round(255*(.127+.873*sky**1.97))
        return cache[key]
    return exposure


def bake(mesh, kit, exposure):
    mesh.calc_loop_triangles()
    uv = mesh.uv_layers.active
    corners = mesh.corner_normals
    loops = mesh.loops
    vertices = mesh.vertices
    paint = [[0, 0, 0, 0]]
    if kit:
        paint = [list(m['ink']) for m in mesh.materials]
    cache = {}
    for tri in mesh.loop_triangles:
        tint = paint[tri.material_index]
        for i in tri.loops:
            if i not in cache:
                p = vertices[loops[i].vertex_index].co
                normal = corners[i].vector
                st = (0., 0.) if kit else uv.data[i].uv
                # Ambient openness has a spare channel on either surface.
                # Preserve both the UV pair and the measured material ID.
                ink = tint
                if exposure:
                    light = exposure(p, normal)
                    if kit:
                        st = (light/255., 0.)
                    else:
                        ink = (light, 0, 0, 0)
                assert min(st) > -.01 and max(st) < 1.01
                cache[i] = struct.pack('<6h2H4B', *(round(a*25) for a in p),
                                       *(round(c*32767) for c in normal),
                                       *(min(65535, max(0, round(c*65535))) for c in st),
                                       *ink)
            yield cache[i]


def level(source, fittings, budget, rank):
    obj = source.copy()
    obj.data = source.data.copy()
    bpy.context.scene.collection.objects.link(obj)
    mod = obj.modifiers.new('Retain contours', 'DECIMATE')
    mod.ratio = min(1., budget/len(obj.data.polygons))
    mod.use_collapse_triangulate = True
    graph = bpy.context.evaluated_depsgraph_get()
    part = obj.evaluated_get(graph)
    ids, index = {}, bytearray()
    exposure = occlusion(part.data, fittings) if source.name == '00 / Forge casting' else None
    def pack(mesh, kit):
        for v in bake(mesh, kit, exposure):
            idx = ids.setdefault(v, len(ids))
            index.extend(struct.pack('<H', idx))
    pack(part.data, False)
    for piece in fittings:
        if piece['nearest_lod'] >= rank:
            pack(piece.data, True)
    bpy.data.objects.remove(obj, do_unlink=True)
    print('LOD', rank, 'vertices', len(ids), 'triangles', len(index)//6, flush=True)
    return struct.pack('<II', len(ids), len(index)//2)+b''.join(ids.keys())+index


def run(name, src, out, saved=None):
    path = Path(src)
    obj = clean(path, name)
    if name == 'crane':
        fitting = capture_arm()
        budgets = [37200, 8400, 1840]
    elif name == 'forge':
        fitting = reduction_furnace()
        budgets = [32400, 7800, 1700]
    else:
        raise ValueError(name)
    chunks = [level(obj, fitting, b, n) for n, b in enumerate(budgets)]
    chunks.extend(stock(path))
    obj['attribution'] = chunks[-1].decode()
    head = struct.pack('<4s7I', b'FRY1', *(len(chunk) for chunk in chunks))
    Path(out).write_bytes(head+b''.join(chunks))
    if saved:
        bpy.ops.file.pack_all()
        for area in bpy.context.screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.clip_end = 20000.
                space.region_3d.view_location = (0, 500, 230) if name == 'crane' else (0, 0, 540)
                space.region_3d.view_distance = 1680.
                space.shading.color_type = 'TEXTURE'
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(saved).resolve()), compress=True)


if __name__ == '__main__':
    run(*sys.argv[sys.argv.index('--')+1:])
