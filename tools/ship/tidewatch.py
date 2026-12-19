"""Build the lost array in a separate Blender process and pack its linked meshes.

Use --background --factory-startup --python-exit-code 1 --python tools/ship/tidewatch.py.
Metres in Blender, one observatory radius in the WebGL file. A linked bay is
one editable source mesh regardless of the number of surviving copies.
"""

from pathlib import Path
import hashlib
import math
import random
import struct
import sys
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / "web/media/tidewatch.bin"
PROJECT = ROOT / "tools/ship/hangar/Tidewatch.blend"
UNIT = 2940.0
if not bpy.app.background:
    raise RuntimeError("Use a separate background session")
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.context.preferences.edit.use_global_undo = False
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.render.engine = "CYCLES"
scene.cycles.samples = 24
scene.world = bpy.data.worlds.new("Twilight")
scene.world.color = (0.083, 0.105, 0.15)
cos, sin, pi = math.cos, math.sin, math.pi
rng = random.Random(58096)
vec = Vector
materials = []
colors = []


def surface(name, hex_value, emitter=0):
    color = bytes.fromhex(hex_value)
    rgb = tuple((x / 255.0) ** 2.2 for x in color)
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1.0)
    if not mat.use_nodes:
        mat.use_nodes = True
    bs = mat.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = (*rgb, 1)
    bs.inputs["Roughness"].default_value = 0.35
    if emitter:
        bs.inputs["Emission Color"].default_value = (*rgb, 1)
        bs.inputs["Emission Strength"].default_value = 5.0
    else:
        bs.inputs["Metallic"].default_value = 0.56
    materials.append(mat)
    colors.append(color + bytes([emitter]))
    return len(materials) - 1


graphite = surface("Ceramic black", "121929")
void = surface("Recess", "090e17")
gunmetal = surface("Blued steel", "35455a")
steel = surface("Rail", "788aa0")
titanium = surface("Bare titanium", "acb9bc")
chalk = surface("Ivory enamel", "d1d0bb")
gold = surface("Brass shielding", "cf904c")
honey = surface("Heat sink", "865133")
ochre = surface("Rescue paint", "cc4a28")
reactor = surface("Guide glass", "b4f3ff", 1)
plasma = surface("Cold cathode", "22c7ff", 2)
cabin = surface("Warm windows", "ffce8f", 3)
copper = surface("Fault signal", "ff6a25", 4)
arc = surface("Interferometer", "faefff", 5)
sapphire = surface("Solar glass", "143665")
cyan = surface("Sensor panel", "327995")
azure = surface("Lattice", "505aff", 6)


class Assembly:
    def __init__(self, name):
        self.name = name
        self.vertices, self.faces, self.paint = [], [], []

    def quad(self, indices, mat):
        self.faces.append(tuple(indices))
        self.paint.append(mat)

    def loft(self, loops, mat, trim=None, lids=None):
        n = len(loops[0])
        base = len(self.vertices)
        for row in loops:
            assert len(row) == n
            self.vertices.extend(row)
        cap = mat if lids is None else lids
        self.quad(range(base + n - 1, base - 1, -1), cap)
        for j in range(len(loops) - 1):
            a = base + j * n
            m = trim if trim is not None and j in (0, len(loops) - 2) else mat
            for k in range(n):
                i, l = a + k, a + (k + 1) % n
                self.quad([i, l, l + n, i + n], m)
        self.quad(range(len(self.vertices) - n, len(self.vertices)), cap)

    def plate(self, p, size, mat, cut=0, bevel=0, trim=None, taper=1, shift=(0, 0), turn=0):
        # Independent corner and end chamfers preserve hard silhouette edges.
        w, d, h = (a * 0.5 for a in size)
        q = min(cut, min(w, d) * 0.88)
        b = min(bevel, h * 0.65, w * 0.35, d * 0.35)

        def layer(z, inset):
            f = 0.5 + z / (2 * h)
            s = 1 - (1 - taper) * f
            l, r = (w - inset) * s, (d - inset) * s
            k = min(q, l * 0.9, r * 0.9)
            xy = (
                [(-l, -r), (l, -r), (l, r), (-l, r)]
                if not cut
                else [
                    (-l + k, -r),
                    (l - k, -r),
                    (l, -r + k),
                    (l, r - k),
                    (l - k, r),
                    (-l + k, r),
                    (-l, r - k),
                    (-l, -r + k),
                ]
            )
            return [
                (
                    p[0] + x * cos(turn) - y * sin(turn) + shift[0] * f,
                    p[1] + y * cos(turn) + x * sin(turn) + shift[1] * f,
                    p[2] + z,
                )
                for x, y in xy
            ]

        levels = [layer(-h, b), layer(h, b)]
        if b:
            levels[1:1] = [layer(-h + b, 0), layer(h - b, 0)]
        self.loft(levels, mat, trim)

    def rod(self, a, b, radius, mat, end=None, sides=5):
        a, b = vec(a), vec(b)
        n = (b - a).normalized()
        u = n.cross(vec((0, 0, 1) if abs(n.z) < 0.91 else (1, 0, 0))).normalized()
        v = n.cross(u)
        ring = [u * cos(2 * pi * i / sides) + v * sin(2 * pi * i / sides) for i in range(sides)]
        self.loft(
            [[a + radius * q for q in ring], [b + (radius if end is None else end) * q for q in ring]], mat
        )

    def done(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        for material in materials:
            mesh.materials.append(material)
        mesh.polygons.foreach_set("material_index", self.paint)
        if mesh.validate():
            raise ValueError("Malformed faces in " + self.name)
        mesh.update()
        source[self.name] = mesh
        instances[self.name] = []
        return self.name


source, instances = {}, {}


def truss():
    m = Assembly("Survey spine")
    p = m.plate
    p((0, 0, 0), (193, 38, 38), graphite, 5, 3, steel)
    for zz in (-1, 1):
        z = zz * 34
        p((0, 0, z), (191, 69, 7), gunmetal, 6)
        p((0, -8, z + 4 * zz), (158, 34, 3.7), steel)
        p((0, -8, z + 6 * zz), (142, 18, 1.5), void)
        p((0, -8, z + 7 * zz), (125, 2, 0.65), plasma)
        for yy in (-1, 1):
            y = yy * 41
            p((0, y, z), (194, 11, 10), titanium, 1.5)
            p((0, y * 1.14, z), (140, 1.5, 3.4), honey)
            p((0, yy * 51, zz * 19), (194, 6, 7), gold)
            for i in range(4):
                x = 47 * i - 94
                base = -1 if i % 2 else 1
                m.rod((x, y, z * base), (x + 47, y, -z * base), 3.5, steel, sides=4)
    for x in [-84, 84]:
        p((x, 0, 0), (17, 102, 88), gunmetal, 4, 3, titanium)
        p((x, 0, 0), (6, 104, 89), honey)
    for sign in [-1, 1]:
        y = sign * 45
        p((0, y, 0), (118, 16, 22), graphite, 7)
        p((0, y * 1.18, 0), (93, 2.2, 14), void)
        for j in range(9):
            p((9.7 * (j - 4), y * 1.22, 2), (7, 1.25, 1.8), cabin if j != 5 else honey)
        p((0, y * 1.22, -4), (93, 1.3, 1.5), reactor)
    return m.done()


def cistern():
    m = Assembly("Interferometer carriage")
    p = m.plate
    p((0, 0, 0), (170, 123, 92), graphite, 17, 6, gunmetal)
    for s in [-1, 1]:
        for i in [-1, 1]:
            p((s * 48, 4, i * 54), (61, 101, 18), chalk, 12, 3.5, titanium)
            p((s * 49, 6, i * 64), (44, 82, 4), steel, 7)
            p((s * 49, 6, i * 66), (32, 62, 2), graphite)
            for y in range(-3, 4):
                p((s * 49, 6 + y * 8, i * 68), (26, 4.5, 2), honey)
        p((0, 0, s * 51), (30, 142, 28), honey, 5, 3, gold)
        p((0, 0, s * 68), (11, 107, 9), gunmetal)
        p((0, -12, s * 73), (3.3, 65, 1.7), copper)
        p((0, s * 66, 0), (140, 18, 56), titanium, 7, 3, steel)
        p((0, s * 76, 0), (138, 3, 25), graphite, 1)
        for x in [-1, 0, 1]:
            p((x * 40, s * 79, 5), (34, 2.2, 2.7), reactor)
            p((x * 40, s * 79, -4), (25, 2.3, 2.7), plasma)
        p((s * 57, s * 78, 0), (16, 12, 70), ochre)
        p((-s * 57, s * 78, 0), (12, 12, 70), gunmetal)
    return m.done()


def spire():
    m = Assembly("Meridian receiver")
    p = m.plate
    p((0, 0, 17), (143, 134, 149), graphite, 28, 9, steel, 0.84)
    p((0, 0, 154), (98, 82, 192), gunmetal, 18, 7, titanium, 0.59, (0, -16))
    p((0, -14, 268), (53, 47, 104), honey, 11, 4, gold, 0.79)
    p((0, -22, 319), (76, 55, 28), gunmetal, 8, 4, titanium)
    p((0, -25, 326), (70, 58, 5), reactor, 7)
    p((0, -25, 352), (37, 32, 44), gunmetal, 8, 3, steel, 0.42)
    m.rod((0, -25, 373), (0, -25, 530), 5, gold, 1.2)
    m.rod((0, -25, 512), (0, -25, 540), 2.3, arc, 1.5)
    for i in range(5):
        p((0, -22, 375 + i * 13), (44 - i * 6, 39 - i * 5, 2.8), titanium, 7)
    for s in [-1, 1]:
        p((s * 60, 0, 160), (38, 72, 287), chalk, 11, 4, steel, 0.47, (-s * 26, -15))
        p((s * 54, 4, 147), (34, 69, 26), ochre, 7)
        p((s * 53, -49, 114), (17, 15, 140), gunmetal, 3)
        p((s * 53, -58, 120), (3.2, 3, 100), plasma)
        p((0, s * 52 - 5, 144), (37, 10, 122), void)
        for i in range(17):
            p(
                (0, s * 52 - 5, 89 + i * 6),
                (24 if i % 4 else 14, 12, 2.1),
                cabin if i not in (2, 6, 10) else gunmetal,
            )
        p((0, s * 52 - 5, 212), (55, 17, 8), titanium, 4)
        m.rod((s * 28, 27, 178), (s * 162, 37, 35), 8, steel, 15)
        m.rod((s * 33, 20, 239), (s * 165, 39, 35), 3, gold)
        m.rod((s * 42, -4, 269), (s * 58, -5, 410), 3.5, steel, 1.3)
        p((s * 58, -5, 407), (5, 6, 9), copper, 1)
        for j in range(3):
            p(
                (s * (73 + j * 17), -11, 68 - j * 12),
                (13, 24, 178 - j * 51),
                titanium if j == 0 else gunmetal,
                4,
                2,
                honey,
                0.52,
                (s * 5, 0),
            )
    for z in [56, 221, 278]:
        p((0, -10, z), (179 - z * 0.4, 161 - z * 0.29, 11), steel, 16, 2, titanium)
        p((0, -10, z + 7), (164 - z * 0.4, 146 - z * 0.29, 4), copper if z == 278 else honey, 15)
    return m.done()


def radiator():
    m = Assembly("Striped collector")
    p = m.plate
    p((0, 98, 1), (16, 252, 16), gunmetal)
    m.rod((-54, 0, 0), (0, 194, 0), 5, gold, 3)
    m.rod((54, 0, 0), (0, 194, 0), 5, gold, 3)
    for x in [-1, 1]:
        p((x * 38, 144, 13), (61, 153, 8), steel, 5)
        p((x * 38, 144, 13), (59, 145, 10), sapphire)
        for j in range(9):
            p((x * 38, 144 + (j - 4) * 16, 13), (57, 1.55, 11), cyan if j % 3 else gold)
        p((x * 38, 144, 13), (1.8, 144, 12), titanium)
        p((x * 69, 148, 9), (3.6, 150, 13), gold)
    p((0, 218, 11), (148, 9, 17), gunmetal)
    p((0, 224, 12), (84, 3, 4), plasma)
    return m.done()


def terminal():
    m = Assembly("Broken induction bell")
    p = m.plate
    p((0, 0, 0), (95, 176, 157), graphite, 24, 9, honey)
    for i in range(12):
        a = 2 * pi * i / 12
        d = cos(a) * 60
        z = sin(a) * 60
        m.rod((-35, d, z), (62, d * 0.81, z * 0.81), 9.5, titanium if i % 3 else ochre, 5, 6)
        m.rod((60, d * 0.81, z * 0.81), (89, d * 0.88, z * 0.88), 3.5, plasma if i % 3 else arc)
    for i in range(4):
        m.rod((i * 13, 0, 0), (i * 13 + 10, 0, 0), 57 - i * 6, gunmetal, sides=12)
        m.rod((i * 13 + 9, 0, 0), (i * 13 + 12, 0, 0), 53 - i * 6, copper, sides=12)
    m.rod((46, 0, 0), (97, 0, 0), 29, reactor, 14, 12)
    m.rod((97, 0, 0), (115, 0, 0), 14, arc, 3, 12)
    for s in [-1, 1]:
        p((-24, s * 80, 0), (100, 54, 80), steel, 12, 6, titanium, 0.85)
        p((-20, s * 107, 0), (70, 8, 52), void)
        for i in range(7):
            p((-42 + 8 * i, s * 112, 0), (5, 9, 42), honey if i % 4 else cabin)
        p((-9, 0, s * 73), (63, 154, 34), gunmetal, 10, 6, gold)
    return m.done()


def mast():
    m = Assembly("Torn accelerometer")
    m.plate((0, 0, 0), (187, 22, 25), gunmetal, 5)
    for i in [-1, 1]:
        m.rod((-97, i * 19, i * 13), (97, i * 19, i * 13), 4.4, titanium)
        for j in range(5):
            a = j * 38 - 95
            m.rod((a, i * 19, i * 13), (a + 38, -i * 19, -i * 13), 3.6, steel, sides=4)
    m.plate((0, 0, 0), (44, 50, 45), honey, 8, 4, gold)
    m.plate((1, 0, 0), (11, 51, 46), plasma)
    return m.done()


def shard():
    m = Assembly("Detached louvers")
    m.plate((0, 0, 0), (36, 15, 3), gunmetal, 2)
    m.plate((0, 1, 2), (32, 10, 2), steel, 2)
    m.plate((-11, 1, 3.5), (6, 11, 2), gold)
    return m.done()


def pin():
    m = Assembly("Beacon")
    m.rod((0, 0, -5), (0, 0, 11), 3.4, arc, 1.9)
    return m.done()


BAY, SHIELD, NEEDLE, FIN, END, ARM, DEBRIS, LAMP = (
    truss(),
    cistern(),
    spire(),
    radiator(),
    terminal(),
    mast(),
    shard(),
    pin(),
)


def deck(label):
    layer = bpy.data.collections.new(label)
    scene.collection.children.link(layer)
    return layer


def linked(layer, name, matrix):
    item = bpy.data.objects.new(name, source[name])
    layer.objects.link(item)
    item.matrix_world = matrix
    instances[name].append(item)


def along(n, theta, radius, height):
    """The tangent, outward radius and local pole form a right-handed frame."""
    n = vec(n).normalized()
    a = vec((n.z, 0, -n.x)).normalized()
    b = n.cross(a)
    tangent = a * cos(theta) - b * sin(theta)
    radial = a * sin(theta) + b * cos(theta)
    basis = Matrix([tangent, radial, n]).transposed().to_4x4()
    basis.translation = radial * radius + n * height
    return basis


def spin(x=0, y=0, z=0):
    return Matrix.Rotation(x, 4, "X") @ Matrix.Rotation(y, 4, "Y") @ Matrix.Rotation(z, 4, "Z")


def size(f):
    return Matrix.Scale(f, 4)


# The meridian rail has asymmetric breaches, two surviving sections on
# its sunward side and one deep fragment hanging outside its former orbit.
pole = (0.32, -0.061, 0.945)
segments = [(-43, -31), (-27, -3), (2, 14), (19, 37), (40, 45)]
for j, (lo, hi) in enumerate(segments):
    layer = deck("I.%d   Meridian rail" % (j + 1))
    for i in range(lo, hi + 1):
        a = i * 2 * pi / 96
        fractured = j in (0, 4)
        lift = 48 * (i - lo) / (hi - lo) if j == 4 else -125 if j == 0 else 0
        frame = along(pole, a, 2980 + 127 * fractured, lift)
        link = frame @ spin(0.071 * (i - lo) if fractured else 0, 0, 0.012 * fractured * i)
        linked(layer, BAY, link @ size(1.023))
        if i in [lo, hi]:
            linked(
                layer,
                END,
                link @ Matrix.Translation(((i == hi) * 172 - 86, 0, 0)) @ spin(0, 0, 0 if i == hi else pi),
            )
        elif i % 3 == 0:
            linked(layer, SHIELD, link)
        if i % 6 == 0 or i in (-4, 4, 11, 21, 35):
            sign = -1 if i in (-18, -4, 6, 21, 30, 42) else 1
            factor = 1.31 if i in (-4, 12, 30) else 0.7 + rng.random() * 0.38
            linked(layer, NEEDLE, link @ spin(pi if sign < 0 else 0) @ size(factor))
            linked(
                layer,
                LAMP,
                link @ Matrix.Translation((0, -25 * factor * sign, 545 * factor * sign)) @ size(1.55),
            )
        if i % 6 not in (0, 1):
            linked(layer, FIN, link @ spin(0.31 + 0.2 * sin(i * 0.6)))
        if i % 9 == 1:
            linked(layer, FIN, link @ spin(-0.41, 0, pi) @ size(0.82))

# A second, broken array tilts across the original instrument.
layer = deck("II   Declination arms")
for j, (lo, hi) in enumerate([(-42, -26), (-22, 1), (5, 19), (32, 47)]):
    for i in range(lo, hi + 1):
        a = i * 2 * pi / 100
        frame = along((-0.61, 0.54, 0.59), a, 2310 + 26 * cos(4 * a), 32 * sin(5 * a))
        linked(layer, ARM, frame @ size(0.785))
        if (i - lo) % 5 == 0:
            linked(layer, SHIELD, frame @ size(0.57))
            linked(layer, FIN, frame @ spin(0.52, 0, pi) @ size(0.84))
        if i == hi:
            linked(layer, END, frame @ size(0.56))
        if (i - lo) % 8 == 0:
            linked(layer, NEEDLE, frame @ spin(0.93) @ size(0.48))

layer = deck("III   Isolated fragments")
for j, (lo, hi) in enumerate([(-22, -8), (-4, 4), (12, 23), (39, 47)]):
    for i in range(lo, hi + 1):
        frame = along((0.85, -0.385, 0.372), i * 2 * pi / 96, 3470 + 33 * cos(0.5 * i), -183 + 32 * i)
        linked(layer, ARM, frame @ spin(0.6 * sin(0.4 * i), -0.15, 0) @ size(1.12))
        if i % 4 == 3:
            linked(layer, FIN, frame @ spin(0.4, 0, pi) @ size(1.2))
        if i == hi:
            linked(layer, NEEDLE, frame @ spin(-1.11) @ size(1.13))

for j in range(395):
    normal = [pole, (-0.61, 0.54, 0.59), (0.85, -0.385, 0.372)][j % 3]
    a = rng.choice([-0.012, 1.041, 2.915, -1.932, 4.735]) + rng.gauss(0, 0.254)
    gap = along(normal, a, rng.uniform(1480, 3750), rng.gauss(0, 300)) @ spin(
        *[rng.random() * pi for _ in range(3)]
    )
    spec = BAY if j % 67 == 0 else FIN if j % 23 == 0 else ARM if j % 14 == 0 else DEBRIS
    linked(layer, spec, gap @ size(0.09 + 1.29 * rng.random() ** 3))


staging = deck("Preview camera  ·  not included in flight mesh")
cam = bpy.data.objects.new("Long exposure", bpy.data.cameras.new("Survey"))
staging.objects.link(cam)
cam.location = (4240, -8730, 3180)
cam.rotation_euler = (vec((0, 0, 0)) - cam.location).to_track_quat("-Z", "Y").to_euler()
cam.data.lens = 43
cam.data.clip_end = 60000
cam.data.clip_start = 1
scene.camera = cam
for i, (w, c, rx, rz) in enumerate(
    [(4.75, (1, 0.731, 0.48), -0.61, -0.49), (3.12, (0.32, 0.67, 1), 2.31, 0.44)]
):
    sun = bpy.data.objects.new("Sun " + str(i + 1), bpy.data.lights.new("Sun", "SUN"))
    staging.objects.link(sun)
    sun.data.energy = w
    sun.data.color = c
    sun.rotation_euler = (rx, 0, rz)
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        space = area.spaces.active
        space.region_3d.view_distance = 9200
        space.clip_end = 1e5
        space.clip_start = 0.2
        space.overlay.show_overlays = False
        space.shading.color_type = "MATERIAL"
        space.region_3d.view_rotation = cam.rotation_euler.to_quaternion()
bpy.context.view_layer.update()


def bake():
    packed = bytearray(16)
    count = total = 0
    axis = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
    for k, (name, mesh) in enumerate(source.items()):
        mesh.calc_loop_triangles()
        points = bytearray()
        paint = bytearray()
        cards = instances[name]
        n = 0
        for face in mesh.loop_triangles:
            normal = face.normal
            if normal.length < 0.9 or face.area < 1.0e-7:
                raise ValueError("Degenerate triangle " + name)
            for vertex in face.vertices:
                points.extend(struct.pack("<6f", *(mesh.vertices[vertex].co / UNIT), *normal))
                paint.extend(colors[face.material_index])
                n += 1
        assert n % 3 == 0 and len(points) == n * 24 and len(paint) == n * 4
        packed.extend(struct.pack("<4I", k, n, len(cards), 0))
        packed.extend(points)
        packed.extend(paint)
        count += len(cards)
        total += n // 3 * len(cards)
        for card in cards:
            m = axis @ card.matrix_world
            m.translation /= UNIT
            assert m.determinant() > 1.0e-6
            packed.extend(struct.pack("<16f", *[a for col in m.transposed() for a in col]))
        print(name, n // 3, "triangles,", len(cards), "links")
    struct.pack_into("<4sIII", packed, 0, b"SWA4", len(source), count, total)
    print(
        "SWA4",
        len(source),
        "assemblies",
        count,
        "links",
        total,
        "triangles",
        len(packed),
        "bytes",
        hashlib.sha256(packed).hexdigest(),
    )
    return packed


packed = bake()
if "--check" in sys.argv:
    if not DEST.is_file() or DEST.read_bytes() != packed:
        raise ValueError("Rebuild " + str(DEST))
    print("PASS linked geometry and materials")
else:
    DEST.write_bytes(packed)
    PROJECT.parent.mkdir(exist_ok=True, parents=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(PROJECT), compress=True)
