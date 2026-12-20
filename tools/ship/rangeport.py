"""Survey port facilities, metres, +Y up, +Z south.
blender -b --factory-startup -P tools/ship/rangeport.py -- web/media/descent

The five footprints are the same coordinates and clearance cylinders
used in touchdown.go. The deck surface datum is 4.4 m above the shore.
"""

import json
import sys
from math import cos, sin, pi, tau, sqrt
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector as V

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import sandpiper as craft
from shipworks import AX, AY, AZ, Batch, batches
from shipyard import export

scale = 22
carbon = 0x141D24
night = 0x223039
ash = 0x36414B
plate = 0x4D5963
fog = 0x79848A
pearl = 0xCCCCBE
porcelain = 0xE5E3DB
salt = 0xA4AEAA
orange = 0xC7612D
bronze = 0x826547
blue = 0x226576
window = 0x193B4F
iris = 0x6BCFE7
neon = 0xBCFBFF
light = 0xFFEFBF
amber = 0xFFC36F
red = 0xFF532C
groups = {}
pivots = {}


def unit(name, p):
    global metal, trim, cast, lit, center
    center = V(p)
    pivots[name] = list(p)
    metal = Batch("01 " + name, 0.084)
    trim = Batch("02 " + name, 0.029)
    cast = Batch("03 " + name)
    lit = Batch("10 " + name, 0, True)
    for obj in (metal, trim, cast, lit):
        groups[obj.name] = {"group": name}


def ring(y, r, col, d=0.14, w=0.23, n=48, layer=None, x=0, z=0):
    craft.ferrule(center + V((x, y, z)), AY, r, d, w, col, layer or cast, n)


def spool(p, profile, colors, n=32, layer=None):
    craft.revolve(center + V(p), AY, profile, colors, n, layer or cast)


def box(col, p, size, layer=None, axis=(AX, AY, AZ)):
    (layer or metal).block(col, center + V(p), size, axis)


def pipe(a, b, r, col, layer=None, n=8):
    craft.rod(center + V(a), center + V(b), r, col, n, layer or cast)


def beam(a, b, w, col, d=None, layer=None):
    (layer or trim).beam(col, center + V(a), center + V(b), w, d)


def radial(a, r, y, t=0):
    u = AX * cos(a) + AZ * sin(a)
    v = AZ * cos(a) - AX * sin(a)
    return r * u + t * v + AY * y, (u, AY, v)


def rim(a, r, h, x, y, z, c, layer=None, t=0):
    p, axis = radial(a, r, h, t)
    box(c, p, (x, y, z), layer or cast, axis)


def taper(stations, cols, n=12, width=0.68, layer=None):
    contour = craft.section(n, width, pi / n)
    rows = [craft.loop(center + V((x, y, z)), AX * w, -AZ * d, contour) for x, y, z, w, d in stations]
    craft.loft(rows, cols if isinstance(cols, int) else lambda k, j: cols[k % len(cols)], layer or cast)


def deck():
    unit("deck", (0, 0, 0))
    # A load-bearing steel ring, suspended joints and an inset carbon
    # landing disk. All warning beacons stay within the shoulder.
    spool(
        (0, 0, 0),
        [
            (-1, 0.01),
            (-1, 30),
            (1, 30),
            (1.5, 35.4),
            (3.1, 36.6),
            (4.08, 36.55),
            (4.30, 36.2),
            (4.37, 35.8),
            (4.37, 0.01),
        ],
        [night, carbon, ash, night, plate, ash, night, ash],
        80,
    )
    for i in range(36):
        a = i * tau / 36
        u, axis = radial(a, 1, 0)
        box(ash, 33.62 * u + AY * 0.93, (4.7, 2.86, 3.75), metal, axis)
        rim(a, 36.12, 1.26, 0.39, 1.96, 3.42, night)
        rim(a, 36.34, 1.27, 0.22, 0.41, 2.67, orange if i % 3 == 0 else fog)
        for j in (-1, 1):
            v = axis[2] * j
            beam(u * 33 + v * 1.74 + AY * 2.4, u * 29 + v * 2.75 + AY * 0.29, 0.42, plate, 0.35, cast)
            rim(a, 36.62, 3.26, 0.25, 0.22, 1.31, amber if i % 3 == 0 else iris, lit, 1.29 * j)
            rim(a, 35.66, 4.38, 0.31, 0.027, 0.46, neon if i % 3 == 0 else amber, lit, 1.8 * j)
        rim(a, 35.52, 4.273, 2.34, 0.24, 2.51, plate if i % 3 else orange, trim)
        if i % 2 == 0:
            for j in range(4):
                rim(a, 36.51, 3.7, 0.22, 0.36, 0.28, night, cast, j * 0.66 - 0.95)
    ring(4.382, 34.09, carbon, 0.015, 0.71, 96)
    ring(4.385, 33.24, bronze, 0.012, 0.22, 96)
    ring(4.383, 29.73, night, 0.016, 0.46, 96)


def tower():
    unit("tower", (-76, 0, -38))
    taper(
        [
            (0, -2, 0, 14, 11),
            (0, 1.3, 0, 14, 11),
            (0, 2.2, 0, 12.3, 10.8),
            (0.06, 6.2, 0, 11.8, 9.9),
            (0, 7.4, 0, 9.2, 9.3),
        ],
        [ash, salt, plate, fog],
    )
    taper(
        [
            (-2, 6, 0, 6, 6.5),
            (-2, 12, 0, 5, 5.9),
            (1, 23, 0, 4.63, 5.41),
            (1, 25, 0, 5.3, 5.5),
            (1, 28, 0, 5.68, 6.5),
        ],
        [night, plate, salt, orange],
        12,
        0.58,
    )
    for sign in (-1, 1):
        for j in range(3):
            beam(
                (-7.3, 4, sign * (3.1 + j * 0.78)),
                (-2.11, 29, sign * (3.1 + j * 0.78)),
                0.64,
                pearl if j == 0 else ash,
                0.61,
            )
        beam((-6.8, 5, sign * 5.39), (-2.11, 26, sign * 5.26), 0.12, iris, 0.211, lit)
        beam((5.46, 6, sign * 4.35), (4.15, 25.6, sign * 4.76), 1.26, pearl, 1.04)
        for i in range(7):
            box(carbon, (5.7 - i * 0.18, 8 + 2.21 * i, sign * 2.12), (0.29, 1.63, 3.1), trim)
            box(amber, (5.86 - i * 0.18, 8.4 + 2.21 * i, sign * 2.12), (0.1, 0.13, 2.38), lit)
        box(orange, (-4.3, 3.8, sign * 9.66), (5.5, 4.9, 1.2))
        for j in range(7):
            box(carbon, (-3.3 + j * 0.67, 3.15, sign * 10.37), (0.21, 2.51, 0.34), cast)
    # Cantilevered control room and canted strips of blue glass.
    profile = [
        (26, 6.3),
        (27.2, 8.72),
        (27.69, 10.4),
        (28.9, 10.4),
        (29.3, 10.79),
        (30.21, 10.84),
        (31.1, 11.25),
        (33.5, 12.08),
        (34.1, 12.79),
        (34.86, 12.9),
        (35.23, 11.11),
        (35.52, 8.76),
        (35.52, 0.001),
    ]
    spool(
        (1, 0, 0),
        profile,
        [ash, plate, pearl, orange, carbon, plate, window, night, pearl, fog, ash, carbon],
        20,
    )
    for k in range(20):
        a = pi / 10 * k
        v, axis = radial(a, 1, 0)
        beam(AX + v * 10.97 + AY * 30.36, AX + v * 12.43 + AY * 34.06, 0.27, ash, 0.32, cast)
        box(amber if k % 5 else neon, AX + v * 12.965 + AY * 34.31, (0.26, 0.171, 1.77), lit, axis)
        for j in range(3):
            ang = a + 0.06 + j * 0.094
            z = 30.7 + 0.14 * ((k + j) % 3)
            p, axis = radial(ang, 11.33, z)
            box(iris if k % 4 else light, AX + p, (0.14, 0.28, 0.83), lit, axis)
        if k % 2 == 0:
            p, axis = radial(a, 8.74, 36.17)
            box(fog, p + AX, (2.4, 1.77, 1.76), metal, axis)
    ring(28.34, 10.47, iris, 0.135, 0.11, 40, lit, x=1)
    ring(35.74, 6.72, night, 0.64, 1.94, 36, x=1)
    spool(
        (-2, 0, 0),
        [(35.41, 4.1), (38.6, 3.5), (39.2, 3.3), (40.9, 2.75), (41.1, 0.01)],
        [fog, orange, plate, ash],
    )
    for x, z, m in [(-3.5, -1, 55), (1, 2, 46), (4, -3, 48), (-4.1, 3, 44)]:
        pipe((x, 34, z), (x, m, z), 0.116, carbon)
        pipe((x, 36, z), (x, m - 3, z), 0.32, plate)
        pipe((x, m - 1, z), (x, m, z), 0.182, orange)
        pipe((x, m - 0.28, z), (x, m + 0.06, z), 0.249, red, lit)
        if m > 50:
            for j in range(3):
                box(fog, (x, 43 + j * 1.68, z), (0.62, 0.49, 3.16 - j * 0.66), trim)
    unit("radar", (-78, 41.7, -38))
    pipe((0, -0.84, 0), (0, 2, 0), 0.41, ash)
    for j in (-1, 1):
        box(window, (j * 3.3, 2, 0.45 * j), (6.48, 1.78, 0.53))
        for i in range(7):
            box(iris, (j * (0.88 + i * 0.81), 2.56, j * 0.81), (0.63, 0.072, 0.077), lit)
        box(pearl, (j * 6.62, 2, 0.48 * j), (0.25, 1.9, 0.87))
        box(red, (j * 6.76, 2.2, 0.48 * j), (0.221, 0.34, 0.61), lit)


def hangar():
    unit("hangar", (74, 0, -42))
    loft = []
    for x, r in [(-11, 9.35), (-9.8, 10.24), (-8, 10.47), (9.1, 10.58), (10.6, 10.24), (11, 9.6)]:
        row = []
        for j in range(15):
            a = pi * j / 14
            row.append(center + V((x, 7.1 + sin(a) * r * 0.91, cos(a) * r)))
        row.extend([center + V((x, -0.7, -r)), center + V((x, -0.7, r))])
        loft.append(row)
    craft.loft(loft, lambda i, k: [pearl, orange, fog, salt, pearl][i], cast)
    for j in range(9):
        x = -9.52 + 2.38 * j
        craft.ferrule(
            center + V((x, 7.1, 0)),
            AX,
            10.59,
            0.39,
            0.47,
            ash if j % 3 else salt,
            cast,
            18,
            (-pi * 0.499, pi * 0.499),
        )
        for sign in (-1, 1):
            box(plate, (x, 3.39, 10.38 * sign), (0.55, 7.76, 0.67))
            box(iris, (x, 6.81, 10.83 * sign), (0.44, 0.21, 0.31), lit)
    box(carbon, (-11.15, 5.12, 0), (0.65, 10.76, 16.87))
    for j in range(14):
        box(plate if j != 9 else orange, (-11.58, 0.35 + j * 0.703, 0), (0.21, 0.613, 15.74), cast)
    for s in [-1, 1]:
        box(salt, (-11.8, 4.93, 8.47 * s), (1.26, 10.47, 0.85))
        box(amber, (-12.49, 4.76, s * 8.25), (0.15, 7.29, 0.151), lit)
    box(ash, (-12.21, 10.96, 0), (3.41, 0.61, 17.4))
    box(light, (-13.98, 10.83, 0), (0.14, 0.13, 13.5), lit)
    box(ash, (0, 17, 0), (14.7, 1.54, 4.84))
    for j in range(4):
        box(plate, (j * 3.21 - 4.85, 18, 0), (2.93, 1.16, 4.11))
        for k in range(5):
            box(night, (j * 3.21 - 4.85, 18.59, k * 0.69 - 1.52), (2.24, 0.16, 0.36), cast)
    for j in range(3):
        x = 6.1
        z = -3 + j * 3
        pipe((x, 16, z), (x, 23 + j * 1.46, z), 0.58, ash)
        pipe((x, 19, z), (x, 21, z), 0.69, orange)
        pipe((x, 22.5 + j * 1.46, z), (x, 23 + j * 1.46, z), 0.66, red, lit)


def cylinders():
    unit("fuel", (83, 0, 29))
    for j in range(3):
        x = -7 if j == 0 else 4
        z = 0 if j == 0 else 6 * (2 * j - 3)
        h = 17 if j == 0 else 13
        r = 6.18 if j == 0 else 4.81
        spool(
            (x, 0, z),
            [
                (-0.85, 0.98 * r),
                (2.6, r),
                (3, 0.86 * r),
                (h - 4, 0.86 * r),
                (h - 3, r),
                (h - 2, r),
                (h - 1, 0.76 * r),
                (h - 0.5, 0.46 * r),
                (h, 0.01),
            ],
            [plate, orange, pearl, plate, salt, pearl, salt, ash],
            24,
        )
        for k in [4.3, h - 4.2, h - 7]:
            ring(k, r * 0.899, orange if k > 9 else ash, 0.43, 0.28, 24, x=x, z=z)
        for n in range(8):
            a = n * pi / 4
            p, q = cos(a) * r, sin(a) * r
            pipe((x + p, 1, z + q), (x + p, h - 2, z + q), 0.155, fog)
        for s in [-1, 1]:
            pipe((x + r * 0.86, 2, z + s * 0.42), (x + r * 0.86, h + 0.3, z + s * 0.42), 0.092, night)
        for i in range(2 * h):
            beam(
                (x + r * 0.86, i * 0.5, z - 0.456),
                (x + r * 0.86, i * 0.5, z + 0.456),
                0.076,
                salt,
                layer=cast,
            )
    for i in range(3):
        z = -1.1 + i * 0.78
        pipe((-4, 4, z), (11, 4, z), 0.26, bronze)
        pipe((11, 4, z), (11, 0.21, z), 0.26, bronze)
    box(plate, (0, 1.36, -11), (16, 3.16, 3.47))
    for i in range(6):
        box(amber, (-6 + i * 2.4, 2.24, -12.91), (1.47, 0.16, 0.37), lit)


def reef():
    unit("reef", (-68, 0, 47))
    for x in [-6.4, 0, 6.4]:
        taper(
            [
                (x, -0.86, 0, 3.27, 11.2),
                (x, 1.27, 0, 3.37, 11.76),
                (x, 6.2, 0, 3.28, 11.5),
                (x, 8, 0, 2.11, 9.51),
                (x, 8.2, 0, 0.1, 9.1),
            ],
            [night, salt, pearl, fog],
            12,
            0.5,
        )
        for j in range(6):
            box(blue, (x, 8, -7.75 + 3.04 * j), (4.9, 0.59, 2.81), trim)
            box(iris, (x - 0.77, 8.36, -7.74 + 3.04 * j), (0.14, 0.051, 2.23), lit)
        box(window, (x, 4, -11.7), (4.7, 2, 0.56))
        for n in range(4):
            box(light if n == 3 else iris, (x - 1.8 + n * 1.2, 4.79, -12.04), (0.76, 0.206, 0.15), lit)
    box(ash, (11.44, 3.7, 0), (4, 8.3, 10.7))
    for i in range(6):
        box(fog, (13.66, 5.1, -4.12 + i * 1.61), (0.56, 5.6, 0.57))
    for z in [-4, 2, 4]:
        pipe((11.8, 5, z), (11.8, 13.9, z), 0.14, carbon)
        pipe((11.8, 13.5, z), (11.8, 14.0, z), 0.18, red, lit)


def array():
    unit("array", (0, 0, -91))
    taper(
        [
            (0, -1.23, 0, 13.64, 11.7),
            (0, 2.6, 0, 13.64, 11.7),
            (0, 6.44, 0, 12.3, 10.42),
            (0, 7.7, 0, 9.3, 8.4),
        ],
        [night, salt, ash],
        12,
        0.42,
    )
    for s in [-1, 1]:
        for i in range(5):
            box(ash, (13.6 * s, 3.5, -6 + i * 3.06), (0.9, 6.86, 0.81))
        box(orange, (s * 9.84, 3.2, 10.51), (3.47, 5.77, 1.12))
        for j in range(6):
            box(window, (s * (j * 1.5 + 0.85), 4.11, 11.14), (1.16, 3.1, 0.7), cast)
            box(neon, (s * (j * 1.5 + 0.85), 5.21, 11.55), (0.96, 0.14, 0.06), lit)
    spool(
        (0, 0, 0),
        [(7.12, 7.98), (8.61, 7.98), (9.29, 5.64), (12, 4.91), (12.1, 0.01)],
        [plate, pearl, night, fog],
    )
    for x in [-3.6, 3.6]:
        beam((x, 9, 0), (x, 18.1, -1), 2.91, ash, 2.63)
        beam((x, 9, 4), (x, 18.42, -0.62), 1.11, salt, 2.2)
        pipe((x - 1.77, 16.21, 0), (x + 1.77, 16.21, 0), 1.61, orange, layer=cast, n=18)
    axle = V((0, 0.72, 0.694)).normalized()
    o = center + V((0, 16.115, 0))
    craft.revolve(
        o,
        axle,
        [
            (0, 0.01),
            (0.15, 3.0),
            (1.3, 6.72),
            (3.42, 11.28),
            (4.0, 11.56),
            (4.0, 10.91),
            (1.76, 6.72),
            (0.7, 3.0),
            (0.7, 0.01),
        ],
        [plate, ash, fog, salt, pearl, porcelain, salt, pearl, plate],
        40,
        cast,
    )
    b = axle.cross(AX)
    for i in range(16):
        n = AX * cos(i * pi / 8) + b * sin(i * pi / 8)
        craft.rod(o + 0.39 * axle + 1 * n, o + 3.47 * axle + 11.31 * n, 0.104, ash, 6, cast)
        if i % 4 == 0:
            craft.rod(o + 3.92 * axle + 11.3 * n, o + 12.1 * axle, 0.13, ash, 8, cast)
    craft.rod(o + axle * 10.81, o + axle * 13.92, 0.735, orange, 20, cast)
    craft.rod(o + axle * 13.92, o + axle * 14.34, 0.37, red, 16, lit)


def bake(path):
    scene = bpy.context.scene
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    deck()
    tower()
    hangar()
    cylinders()
    reef()
    array()
    for b in batches:
        if not b.faces:
            del groups[b.name]
            continue
        b.verts = [V(v) / scale for v in b.verts]
        b.bevel /= scale
        b.create()
        mesh = b.obj.data
        edit = bmesh.new()
        edit.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(edit, faces=edit.faces[:])
        if b.name.startswith("03"):
            for f in edit.faces:
                f.smooth = True
            for e in edit.edges:
                e.smooth = e.is_manifold and e.calc_face_angle() < 0.53
        edit.to_mesh(mesh)
        edit.free()
        mesh.update()
    bpy.context.view_layer.update()
    path.mkdir(exist_ok=True, parents=True)
    n = export(scene, path / "rangeport.bin", orange, False, groups)
    meta = dict(triangles=n, scale=scale, units=pivots, parts=list(groups.values()))
    (path / "rangeport.json").write_text(json.dumps(meta, separators=(",", ":")) + "\n")
    print("Survey port", n, "triangles")


if __name__ == "__main__":
    bake(Path(sys.argv[sys.argv.index("--") + 1]))
