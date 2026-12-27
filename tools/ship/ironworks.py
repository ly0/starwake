"""Finish and pack an industrial component in Blender 5.2 LTS.

blender -b --factory-startup --python-exit-code 1 -P tools/ship/ironworks.py -- \
    <crane> <source.glb> <stock.bin> [<assembly.blend>]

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


def bake(mesh, kit):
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
                assert min(st) > -.01 and max(st) < 1.01
                cache[i] = struct.pack('<6h2H4B', *(round(a*25) for a in p),
                                       *(round(c*32767) for c in normal),
                                       *(min(65535, max(0, round(c*65535))) for c in st),
                                       *tint)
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
    def pack(mesh, kit):
        for v in bake(mesh, kit):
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
    if name != 'crane':
        raise ValueError(name)
    fitting = capture_arm()
    budgets = [37200, 8400, 1840]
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
                space.region_3d.view_location = (0, 500, 230)
                space.region_3d.view_distance = 1680.
                space.shading.color_type = 'TEXTURE'
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(saved).resolve()), compress=True)


if __name__ == '__main__':
    run(*sys.argv[sys.argv.index('--')+1:])
