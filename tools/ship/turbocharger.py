"""A-01 heat recovery wheel, in metres, modelled looking up from the water.

blender --background --factory-startup --python tools/ship/turbocharger.py
Optional -- path/to/wheel.blend saves the fitted assembly for editing.

Model in the plane of the wheel. X is tangential, Y is out along a
radius and +Z faces the lower maintenance aisle. At export recenter
each casting about its seat and convert to the terminal's Y-up frame.
"""

import sys
from functools import partial
from math import cos, sin
from pathlib import Path
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as mill
from castings import (
    TAU,
    aluminium,
    amber,
    basalt,
    brass,
    enamel,
    frost,
    iron,
    lamp,
    oxide,
    plate,
    rail,
    rim,
    signs,
    steel,
    web,
)

graphite = 0x262A2E
titanium = 0x8E969B
brushed = 0xB7BAB5
nickel = 0x716861
gunmetal = 0x525964
clay = 0xAE5631
red = 0x88391D
pale = 0xD4CEC1
copper = 0xB96F40
ash = 0x464140
slag = 0x312C2A
heat = 0xF45015
sun = 0xFFC372

fits = {}

# A turned fitting never inherits a flat inspection cover through its wall.
pipe = partial(mill.pipe, mode=1)


def finish(key, radius, count, offset=0):
    mill.finish(key)
    ob = mill.parts[-1]
    ob.data.transform(Matrix.Rotation(TAU / 4, 4, "X") @ Matrix.Translation((0, -radius, 0)))
    ob.data.update()
    fits[key] = (radius, count, offset)


def band(r0, r1, z0, z1, coat, n, count, mode=0, fraction=1, delta=0):
    # At these angular pitches the change in silhouette is under 0.3 m.
    # Keep segments continuous across the six condenser channels and
    # spend the saved vertices on the trunnions closest to the ship.
    if count in (20, 24) and r1 < 462:
        n = min(4, n)
    if count == 40:
        n = min(3, n)
    arc = TAU * fraction / count
    rim(0, 0, (z0 + z1) * 0.5, r1, z1 - z0, r1 - r0, coat, n, mode, TAU / 4 + delta - arc / 2, arc)


def crown(x, y, z, n, layers, mode=1):
    # Turning on a fixture. Start with the outside shoulder and cut
    # inward to a dark well. The back lies inside the parent casting.
    points = []
    for r, level, material in layers:
        row = [(x + r * cos(i * TAU / n), y + r * sin(i * TAU / n), z + level) for i in range(n)]
        if points:
            faces = []
            for i in range(n):
                j = (i + 1) % n
                faces.append((i, j, j + n, i + n))
            mill.skin(points + row, faces, coat, mode=mode)
        points = row
        coat = material
    mill.skin(points, [(0, j, j + 1) for j in range(1, n - 1)], coat, mode=mode)


def socket(x, y, z, r, paint=brushed):
    crown(
        x,
        y,
        z,
        8,
        [
            (r, -0.52, gunmetal),
            (0.89 * r, 0.23, paint),
            (0.67 * r, 0.26, iron),
            (0.44 * r, 0.05, graphite),
        ],
    )


def trunnion():
    # A visible bearing cap, two hydraulic relief lines and a hinged
    # inspection plate. The eight studs sit between the two oil races.
    crown(
        0,
        124,
        26.14,
        16,
        [
            (3.93, -0.63, graphite),
            (3.81, 0.57, iron),
            (3.53, 0.72, brushed),
            (3.44, 0.91, titanium),
            (2.41, 0.91, gunmetal),
            (2.32, 1.24, copper),
            (2.06, 1.26, iron),
            (1.95, 0.42, graphite),
        ],
        mode=0,
    )
    crown(
        0,
        124,
        26.14,
        12,
        [
            (1.87, 0.41, slag),
            (1.59, 0.81, titanium),
            (1.45, 0.86, nickel),
            (1.25, 0.78, graphite),
        ],
        mode=0,
    )
    for j in range(8):
        a = TAU * (j + 0.5) / 8
        rail(
            (2.96 * cos(a), 124 + 2.96 * sin(a), 26.98),
            (2.96 * cos(a), 124 + 2.96 * sin(a), 27.36),
            0.58,
            iron,
            n=6,
            mode=1,
        )
    plate(0, 124, 27.11, 2.16, 0.43, 0.39, amber, mode=1)
    for s in signs:
        pipe(
            [
                (3.8 * s, 122, 24),
                (4.6 * s, 123.3, 26),
                (4.84 * s, 131.5, 26),
                (4.46 * s, 135, 24.97),
                (3 * s, 137.31, 24.71),
                (3 * s, 137.52, 22),
            ],
            0.69,
            copper,
            6,
            mode=1,
        )
        for y in (125.16, 130.63):
            rail((4.78 * s, y - 0.46, 26), (4.78 * s, y + 0.46, 26), 1.03, steel, n=6, mode=1)
    plate(0, 133.92, 23.4, 6.7, 8.6, 1.7, iron, 1.3, mode=1)
    for j in range(5):
        plate(0, 132.0 + j * 1.03, 24.38, 4.5, 0.493, 0.66, nickel, mode=1)


def plenum():
    # The hot condensers sit one deck above the impeller. The open
    # slots between the moving vanes sweep across six stationary bands.
    k = 20
    band(98, 369, -45.8, -42.6, graphite, 6, k)
    for a, b in [(129, 146), (158, 170), (200, 207), (236, 246), (267, 278), (304, 328)]:
        band(a - 2.1, b + 1, -43, -38.6, iron, 5, k)
        band(a, b, -38.6, -37.9, heat if a < 259 else red, 6, k, 4, 0.972)
        band(a + 0.7, a + 1.45, -37.95, -37.21, sun, 5, k, 4, 0.96)
        band(b - 1.03, b + 0.7, -39.7, -35.02, nickel, 5, k)
    for j in (0, 1):
        a = -0.087 + j * 0.156
        rail(
            (119 * sin(a), 119 * cos(a), -36.6),
            (349 * sin(a), 349 * cos(a), -36.6),
            4.24,
            gunmetal,
            depth=6.8,
        )
    finish("plenum", 229, k)


def hub():
    # Fixed throat. Nested walls open into the shaft; the bright rings
    # are recessed into the cone rather than painted on the face.
    rail((0, 0, -46), (0, 0, -43.61), 151, basalt, n=56)
    for r, depth, h, w, paint in [
        (9, -43.6, 1.6, 8, brass),
        (22, -43.21, 2.31, 13, heat),
        (26, -42, 4.33, 4.6, iron),
        (30, -38, 7.46, 5.0, sun),
        (34, -34, 11.7, 4.9, slag),
        (37, -30, 14.3, 4.0, heat),
        (42, -23, 12.81, 6.71, nickel),
        (45, -17, 18.7, 4.0, basalt),
        (48, -12.5, 15.21, 4.0, sun),
        (51, -4.9, 9.0, 4.11, iron),
        (56, -0.3, 13.5, 6.1, graphite),
        (58, 5, 10.9, 4.8, heat),
        (62, 10, 8.0, 5.63, brushed),
        (68, 12, 14, 6.92, iron),
        (107, -18, 54, 46.0, basalt),
        (105, 8, 13, 8.0, nickel),
        (102, 13, 5.32, 6.0, oxide),
        (105, 17, 3.87, 4.8, copper),
        (106, 20, 2.41, 2.8, brushed),
        (105, 21.9, 1.2, 2.4, amber),
    ]:
        rim(
            0,
            0,
            depth,
            r,
            h,
            w,
            paint,
            n=64 if r > 42 else 40,
            mode=4 if paint in (heat, sun, amber) else 0,
        )
    rail((0, 0, -47.91), (0, 0, -44), 107, iron, n=16)
    finish("hub", 0, 1)
    for a, b, lo, hi, coat in [
        (67, 98, 6, 19, iron),
        (67, 76, 18, 21, oxide),
        (78, 96, 15.5, 22, steel),
        (94, 97, 22, 23.4, aluminium),
    ]:
        band(a, b, lo, hi, coat, 5, 18, fraction=0.974)
    web([(-10, 67), (-8, 61), (8, 61), (11, 70), (5, 82), (-4, 82)], 18.1, 25.41, graphite, 0.7)
    for s in signs:
        plate(s * 10.6, 85.5, 21.61, 5.1, 21.33, 7.5, gunmetal, 1.7, 0.61)
        plate(s * 10.61, 86, 25.72, 4.31, 16.0, 1.14, titanium, 0.93)
        pipe(
            [
                (s * 5, 67, 22),
                (s * 5, 66, 29),
                (s * 7, 69, 31),
                (s * 7, 81.2, 31),
                (s * 6, 85, 26),
                (s * 6, 93, 26),
                (s * 6, 96, 20),
            ],
            2.7,
            copper,
            8,
        )
        for y in (69.0, 84.0, 91.0):
            rail(
                (s * 6.7, y - 1.2, 29 if y < 86 else 26),
                (s * 6.7, y + 1.1, 29 if y < 86 else 26),
                3.9,
                iron,
                n=8,
            )
    plate(0, 81.0, 25.65, 9.3, 25.11, 4.66, ash, 1.72, 0.34)
    for j in range(5):
        plate(0, 76.4 + j * 3.1, 28.42, 7.6, 1.29, 1.5, aluminium)
    plate(0, 71.0, 28.32, 6.72, 1.46, 0.79, sun, mode=4)
    for s in signs:
        socket(10.57 * s, 81, 26.5, 1.61)
        socket(10.57 * s, 90, 26.5, 1.61)
    finish("inlet", 82, 18)


def foil(t, v, p):
    # Bent and swept blades. Spanwise twist changes the chord's angle
    # of attack. The rounded leading edge curls up into the rim.
    r = 124 + 178 * t
    angle = -0.14 + 0.26 * t + 0.043 * sin(TAU * t * 0.5) + v * 0.054
    bank = 15.19 - 6.31 * t
    h = 3.97 + 16.12 * t + bank * v + 4.96 * sin((1.0 - v) * TAU / 4.0) + p
    return r * sin(angle), r * cos(angle), h


def swept_skin(ribs, profile):
    # Across the chord, the local axes are tangential then axial.
    count = len(profile)
    verts = [foil(i / ribs, v, p) for i in range(ribs + 1) for v, p in profile]
    faces = [tuple(range(count)), tuple(reversed(range(ribs * count, (ribs + 1) * count)))]
    for j in range(ribs):
        for i in range(count):
            a = j * count + i
            b = j * count + (i + 1) % count
            faces.append((a, a + count, b + count, b))
    mill.skin(verts, faces, steel, mode=1)


def blade():
    # Closed skins. The radius grows much faster than the chord, leave
    # a clear slot even at the inboard end and through the whole sweep.
    ribs = 12
    profile = [
        (-1.0, -2.61),
        (-0.92, -6.0),
        (-0.29, -10.91),
        (0.52, -6.11),
        (1.0, -2.92),
        (1.0, -0.18),
        (0.61, 1.04),
        (-0.19, 1.75),
        (-0.88, 1.02),
        (-1.0, -0.58),
    ]
    swept_skin(ribs, profile)
    for v, w, depth, coat in [
        (-0.955, 1.83, -0.32, titanium),
        (0.93, 1.86, 0.57, brushed),
        (0.55, 1.08, 1.3, nickel),
    ]:
        pipe([foil(i / ribs, v, depth) for i in range(ribs + 1)], w, coat, 6)
    for j in (1, 5, 9):
        pipe(
            [
                foil(j / ribs, v, p + 1.78)
                for v, p in ((-0.92, 0), (-0.4, 0.27), (0.08, 0.32), (0.54, 0.13), (0.93, -0.24))
            ],
            1.08,
            iron,
            5,
        )
    pipe([foil(i / ribs, -0.79, 1.09) for i in range(1, 11)], 0.71, brass, 5)
    finish("vane", 219, 40)
    # Segmented root collar and insulated stay below the cooling duct.
    for a, b, lo, hi, color in [
        (110, 131, -12, 9, graphite),
        (111, 117, 9, 18, nickel),
        (118, 137, 8.5, 15, iron),
        (126, 139, 14, 18.2, aluminium),
        (113, 117, 18, 19.3, heat),
    ]:
        band(a, b, lo, hi, color, 3, 40, 4 if color == heat else 0, 0.99)
    web(
        [(-7, 122), (-6, 115), (6, 115), (7, 122), (6.4, 136), (0, 146), (-6.5, 136)],
        11.4,
        22.89,
        gunmetal,
        0.89,
    )
    plate(0, 124.16, 23.41, 10.24, 11.16, 2.64, slag, 1, 0.34, mode=1)
    plate(0, 124.3, 25.2, 8.88, 9.74, 2.47, oxide, 1.67, 0.34, mode=1)
    trunnion()
    finish("root", 126, 40, -0.895)
    # One long retainer at every fourth blade.
    pipe([foil(i / ribs, 0.21, 6.3) for i in range(ribs + 1)], 5.61, iron, 8)
    pipe([foil(i / ribs, 0.21, 8.89) for i in range(1, ribs)], 2.24, copper, 7)
    for j in range(2, ribs, 3):
        p = foil(j / ribs, 0.21, 8)
        plate(*p, 8.26, 8.12, 6.37, steel, 2.08, 0.47)
        socket(*foil(j / ribs, 0.21, 11.89), 2.11)
    finish("tie", 220, 10)


def bucket():
    # Rim shoes are separate from the fixed drive. Both have dark
    # throats; a few fine hot edges are visible deep in each opening.
    for a, b, z, h, paint in [
        (296, 348, -7, 24, iron),
        (312, 352, 4, 12, basalt),
        (342, 357, 10, 3.21, brushed),
        (327, 356, 16, 8, ash),
        (307, 311, 24, 2.0, heat),
        (315, 347, 26, 6.21, graphite),
    ]:
        band(a, b, z, z + h, paint, 4, 40, 4 if paint == heat else 0, 0.997)
    plate(0, 316, 22, 40.56, 45.5, 21.49, gunmetal, 4.29, 0.58)
    plate(0, 321, 32.7, 32.32, 42.57, 5.68, iron, 3.36, 0.91)
    web(
        [(-15, 335), (-12, 319), (-5, 303), (5, 303), (12, 319), (15, 335), (12, 342), (-12, 342)],
        34,
        37.74,
        basalt,
        0.65,
    )
    for j in range(5):
        y = 313.54 + j * 5.13
        plate(0, y, 37.86, 12.2 + 2.18 * j, 2.96, 0.71, heat if j < 4 else sun, mode=4)
        plate(0, y + 2.43, 39.07, 14.1 + 2.15 * j, 1.43, 3.0, steel)
    for s in signs:
        x = s * 17.46
        plate(x, 321, 32.17, 5.78, 48.44, 13.66, titanium, 1.97, 0.75)
        plate(x, 320, 39.53, 3.61, 40.81, 1.29, nickel, 0.57, 0.26)
        for r in (305, 335):
            socket(x, r, 40.18, 1.65)
        pipe(
            [(s * 9, 304, 31), (s * 11.0, 308, 37), (s * 13, 322, 38.64), (s * 13, 338, 39)],
            2.18,
            brass,
            6,
        )
    plate(0, 344, 25.06, 41.21, 12.46, 17.41, graphite, 2, 0.71)
    plate(0, 346.2, 33.56, 36.6, 5.21, 2.7, enamel, 0.59)
    plate(0, 345.8, 35.12, 25.97, 1.11, 0.86, lamp, mode=2)
    finish("bucket", 325, 40)


def stator():
    # A sealed outer bearing, a copper duct and the exposed, skewed
    # ribs that lock the stator into the annular ceiling.
    for a, b, lo, hi, coat in [
        (366, 432, -46.56, -27.91, iron),
        (391, 451, -38.1, -9.68, graphite),
        (376, 407, -32.4, -7.31, ash),
        (369, 393, -19.0, -11.0, titanium),
        (365, 394, -11.0, -10.0, copper),
        (367, 387, -10.0, -7.46, basalt),
        (368, 379, -7.5, 1.81, iron),
        (371, 377, 2.1, 3.76, heat),
        (399, 451, -13.82, 1.0, gunmetal),
        (427, 457, -22.1, -14, oxide),
        (435, 455, -12.21, -7.72, steel),
        (451, 461, -7.51, -3.15, nickel),
    ]:
        band(a, b, lo, hi, coat, 6, 24, 4 if coat == heat else 0)
    web(
        [(-16, 366), (11, 366), (38, 411), (40, 441), (31, 453), (-27, 453), (-35, 440), (-32, 388)],
        -18.73,
        15,
        steel,
        1.97,
    )
    web(
        [(-10, 368), (9, 368), (34, 413), (33, 440), (21, 448), (-23, 448), (-24, 398)],
        5,
        23.37,
        ash,
        1.34,
    )
    for s in signs:
        a = s * 30.94
        rail((a, 391, -16), (a * 1.39, 448, 7.6), 7.88, nickel, 8.7)
        pipe(
            [
                (s * 19.61, 371, -31),
                (s * 20.18, 369, 6),
                (s * 21.1, 375, 12),
                (s * 32.83, 404, 16),
                (s * 40.0, 428, 15.69),
                (s * 41.37, 448, -11),
            ],
            4.71,
            copper,
            7,
        )
        rail((s * 43.0, 419, -9), (s * 44.7, 443.0, -10), 14.91, basalt, n=10)
        for j in range(4):
            y = 421.0 + j * 6
            rail((s * 43.48, y - 1.0, -8.5), (s * 43.48, y + 1.0, -8.5), 15.39, steel, n=10)
    plate(0, 429, -46.63, 34, 24, 2.55, iron, 2)
    finish("anchor", 412, 24)

    # Inspection lamps and stepped ceramics on every shoe.
    web(
        [
            (-17, 371),
            (-7, 369),
            (12, 372),
            (27, 399),
            (23, 449),
            (16, 455),
            (-21, 455),
            (-32, 439),
            (-32, 409),
        ],
        17.1,
        26.88,
        iron,
        1.13,
    )
    plate(-3, 425, 28, 51.2, 58.3, 10.24, graphite, 4, 0.82)
    plate(-2, 427, 32.0, 42.21, 49.63, 6.05, steel, 3.06, 0.86)
    plate(-2, 436, 35, 29.61, 24.27, 3.85, basalt, 2.76, 0.37)
    for i in range(6):
        plate(-2, 426.82 + i * 3.23, 37.0, 26.74, 1.26, 1.39, aluminium)
    for s in signs:
        x = s * 20.53 - 2
        plate(x, 422, 37, 6.13, 51.91, 10.3, titanium, 1.61, 0.71)
        plate(x, 420, 42.35, 3.96, 35.03, 1.52, brushed, 0.87)
        for y in (402, 442):
            socket(x, y, 42.67, 2.01)
        pipe(
            [
                (s * 13, 392, 24),
                (s * 14.0, 404, 36),
                (s * 14.0, 411, 37),
                (s * 13, 418, 37),
                (s * 11, 423, 32),
            ],
            1.94,
            copper,
            7,
        )
    plate(-2, 450, 33, 40.2, 4.6, 4.67, slag, 0.53)
    for k in range(4):
        plate(-14 + k * 8, 450, 35.8, 6.36, 1.73, 1.11, frost if k == 0 else lamp, mode=2)
    plate(1, 393, 28.71, 24.12, 20.72, 9.42, nickel, 2, 1.36)
    rim(0, 390, 33, 8.96, 4.71, 3.1, enamel, n=16)
    rim(0, 390, 34.12, 6.57, 1.12, 2.41, oxide, n=16)
    rail((0, 390, 32), (0, 390, 35.28), 9.26, iron, n=9)
    for i in range(6):
        plate(0, 386 + i * 1.31, 35.37, 5.0, 0.61, 0.25, brushed)
    finish("shoe", 414, 24)

    # Paired coolant headers. Leave two blind bays between the sets.
    for s in signs:
        x = s * 7.51 - 2
        rail((x, 397, 39), (x, 439, 39), 10.79, gunmetal, n=12)
        rail((x, 407, 39), (x, 430, 39), 11.19, brass, n=12)
        for k in range(6):
            y = (399, 405, 414, 419, 431, 437)[k]
            rail((x, y - 0.86, 39), (x, y + 0.86, 39), 12.64, ash if k % 2 else brushed, n=12)
        pipe(
            [(x, 422, 42), (x, 434, 45.7), (x - s * 5.0, 440, 44.6), (x - s * 5.0, 444, 40)],
            1.11,
            aluminium,
            7,
        )
    finish("cooler", 414, 8)


def survey():
    # A narrow access walk runs outside the rib ends. All shoes can
    # be reached on foot. Brackets every 20 m catch the deck from above.
    k = 24
    band(460.71, 467.38, 21.6, 22.15, steel, 9, k)
    band(461.32, 463.0, 22.14, 23.24, iron, 8, k)
    band(466.64, 467.43, 21.12, 23.41, graphite, 9, k)
    band(467.44, 467.50, 21.23, 21.74, oxide, 9, k)
    band(467.06, 467.23, 20.41, 20.56, aluminium, 9, k)
    band(467.07, 467.23, 20.93, 21.04, iron, 9, k)
    for j in range(30):
        a = TAU * (j / 30 - 0.5) / k
        x, y = sin(a), cos(a)

        def foot(r, z):
            return x * r, y * r, z

        rail(foot(467.16, 20.33), foot(467.16, 21.63), 0.18, iron)
        if j % 5 != 1:
            continue
        rail(foot(457.3, -6.8), foot(463.1, 22.2), 1.63, ash, depth=2.13)
        rail(foot(456.1, 1.5), foot(464.4, 14), 0.61, titanium)
        rail(foot(457.36, -5.46), foot(457.05, 3.1), 2.87, gunmetal)
        rail(foot(460.4, 23.17), foot(467.21, 23.17), 1.55, iron)
        rail(foot(465.42, 23.98), foot(466.5, 23.98), 1.27, clay)
        if j % 3 == 1:
            # Cool maintenance tubes on the underside.
            rail(foot(465.2, 24.64), foot(466.68, 24.64), 0.48, frost, mode=2)
    finish("walk", 464, 24)

    # Enclosed inspection cab and a soft service light on the return
    # track. Eight bays, centred between radial sets of coolant lines.
    plate(0, 464, 23.93, 13.9, 4.71, 1.23, iron, 0.59)
    for s in signs:
        plate(s * 5.63, 464, 24.81, 2.41, 4.7, 1.06, titanium, 0.53)
        plate(s * 5.63, 464, 25.6, 1.76, 2.29, 1.52, basalt, 0.38)
        for h in (461.3, 466.78):
            rail((s * 5.63, h - 0.36, 24.87), (s * 5.63, h + 0.36, 24.87), 1.46, graphite, n=8)
    plate(0, 463.4, 26.16, 13.55, 5.03, 1.12, iron, 0.89, 0.11)
    plate(0, 463.4, 27.91, 12.97, 5.21, 3.49, brushed, 1.11, 0.22)
    plate(0, 463.4, 27.87, 13.13, 5.47, 1.56, basalt, 1.12, 0.21)
    plate(0, 463.4, 29.54, 13.32, 5.66, 0.68, oxide, 1.04, 0.15)
    for i in range(6):
        x = (i - 2.5) * 1.63
        plate(x, 466.13, 27.84, 1.39, 0.17, 0.98, frost if i != 3 else steel, mode=2 if i != 3 else 0)
        plate(x, 460.66, 27.84, 1.27, 0.15, 0.91, lamp if i < 3 else graphite, mode=2 if i < 3 else 0)
    plate(-1, 463.2, 29.98, 5.62, 3.83, 0.45, iron, 0.51)
    plate(-1, 463.2, 30.31, 3.61, 2.81, 0.33, steel, 0.38)
    for s in signs:
        plate(s * 5.04, 463.4, 30.15, 0.51, 3.67, 0.7, basalt)
        plate(s * 5.04, 463.4, 30.53, 0.36, 3.09, 0.16, frost, mode=2)
    finish("cab", 463, 8, 1 / 6)

    # A ventilated liner protects the fixed cone. The igniters are
    # mounted in the gaps, on eighteen radial carriers.
    rail((-0.1, 18.82, -40.79), (-2.81, 41.74, -16.91), 2.07, iron, depth=2.68)
    rail((-2.81, 41.74, -16.91), (1.25, 53.9, 13.9), 3.35, graphite, depth=3.42)
    rail((-2.26, 43.13, -13.29), (1.43, 53.71, 10.4), 1.13, copper)
    plate(1.21, 54.16, 10.7, 6.3, 5.82, 7.71, steel, 1.15, 0.56)
    plate(1.21, 54.16, 14.55, 4.25, 4.63, 1.34, iron, 0.84)
    socket(1.21, 54.16, 15.28, 1.51)
    finish("liner", 41, 18)


def distant():
    # Keep the hot gaps and the blade pitch all the way out to the
    # opposing shore. Only drop fasteners, short pipes and the relief
    # of the openings. Both models use exactly the same seat and shaft.
    def distant_part(name):
        finish("far_" + name, *fits[name])

    band(98, 369, -45.8, -41, graphite, 4, 20)
    for a, b in [(129, 146), (158, 170), (200, 207), (236, 246), (267, 278), (304, 328)]:
        band(a, b, -39.1, -37.9, heat if a < 259 else red, 3, 20, 4, 0.973)
    distant_part("plenum")

    for r, z, h, w, c in [
        (30, -40, 5, 29, red),
        (39, -31, 17, 11, iron),
        (46, -21, 9, 10, sun),
        (53, -8, 20, 9, graphite),
        (58, 5, 11, 6, heat),
        (107, -18, 54, 50, basalt),
        (105, 13, 14, 11, oxide),
        (105, 21.8, 1.2, 2.5, amber),
    ]:
        rim(0, 0, z, r, h, w, c, 32, mode=4 if c in (red, sun, heat, amber) else 0)
    rail((0, 0, -47.91), (0, 0, -41), 107, iron, n=12)
    distant_part("hub")
    band(66, 98, 6, 22, steel, 3, 18, fraction=0.974)
    plate(0, 80, 24.5, 14, 27, 9, ash)
    for s in signs:
        plate(6 * s, 78, 29, 3, 19, 6, copper)
    plate(0, 71, 29.2, 6.71, 1.4, 0.79, sun, mode=4)
    distant_part("inlet")

    ribs = 6
    profile = [(-1, -3), (-0.245, -10.1), (1, -2), (1, 0), (0.04, 2), (-1, 0)]
    swept_skin(ribs, profile)
    distant_part("vane")
    band(110, 137, -12, 14, iron, 2, 40, fraction=0.99)
    plate(0, 129, 18.5, 13, 32, 10, gunmetal)
    plate(0, 125, 25, 7, 10, 3, brushed)
    distant_part("root")
    pipe([foil(i / 5, 0.21, 6.3) for i in range(6)], 6.2, iron, 4)
    pipe([foil(i / 5, 0.21, 9) for i in range(1, 5)], 2.33, copper, 4)
    distant_part("tie")

    band(296, 357, -7, 24, iron, 2, 40, fraction=0.997)
    band(307, 311, 22, 25, heat, 2, 40, 4, 0.997)
    plate(0, 322, 25, 41, 53, 21, gunmetal)
    plate(0, 344, 25, 41, 12, 17, graphite)
    for s in signs:
        plate(17 * s, 321, 37, 5.6, 47.8, 6, titanium)
    for j in range(5):
        plate(0, 313 + 5.13 * j, 37, 13 + 2 * j, 2, 1, heat if j < 4 else sun, mode=4)
    plate(0, 346, 35.64, 25, 1.16, 0.8, lamp, mode=2)
    distant_part("bucket")

    band(366, 454, -46.55, -6, graphite, 4, 24)
    band(451, 461, -7.51, -3.15, nickel, 4, 24)
    band(371, 377, -6, 3.6, heat, 4, 24, 4)
    web([(-16, 366), (11, 366), (39, 411), (33, 451), (-26, 451), (-31, 388)], -15, 21, steel)
    plate(0, 429, -46.63, 34, 24, 2.55, iron)
    distant_part("anchor")
    web(
        [
            (-17, 371),
            (-7, 369),
            (12, 372),
            (27, 399),
            (23, 449),
            (16, 455),
            (-21, 455),
            (-32, 439),
            (-32, 409),
        ],
        17.1,
        27,
        iron,
    )
    plate(-3, 425, 28, 51, 58.3, 10.24, graphite)
    plate(-2, 428, 31, 43, 49, 10, steel)
    for s in signs:
        plate(-2 + s * 20, 422, 38, 6, 51, 9, titanium)
    for k in range(4):
        plate(-14 + 8 * k, 450, 36.12, 6.27, 1.61, 0.82, frost if k == 0 else lamp, mode=2)
    distant_part("shoe")
    for s in signs:
        rail((-2 + s * 7, 397, 39), (-2 + s * 7, 442, 39), 12.1, gunmetal, n=7)
    distant_part("cooler")
    band(460.9, 467.4, 21.1, 23.4, iron, 6, 24)
    for j in range(1, 30, 5):
        a = TAU * (j / 30 - 0.5) / 24
        rail(
            (457.3 * sin(a), 457.3 * cos(a), -6.8),
            (463.1 * sin(a), 463.1 * cos(a), 22.2),
            1.63,
            ash,
            depth=2.13,
        )
    for a in (-0.1222, 0.0087):
        rail((465 * sin(a), 465 * cos(a), 23.31), (465 * sin(a), 465 * cos(a), 24.61), 1.22, frost, mode=2)
    distant_part("walk")
    plate(0, 463.4, 26.53, 13, 5.9, 6.91, steel, 1.09)
    plate(0, 463.4, 28.1, 11.8, 6, 1.31, frost, mode=2)
    distant_part("cab")
    rail((0, 18.82, -40.79), (0, 54.3, 13.96), 2.87, iron)
    distant_part("liner")


def exhibit():
    # Expose the underside and the canted vanes as assembled in flight.
    bpy.context.view_layer.update()
    for ob in mill.parts:
        r, n, shift = fits[ob.name]
        ob.hide_set(True)
        ob.hide_render = True
        if ob.name.startswith("far_"):
            continue
        for j in range(n):
            piece = ob.copy()
            mill.scene.collection.objects.link(piece)
            piece.hide_set(False)
            piece.hide_render = False
            piece.matrix_world = (
                Matrix.Rotation(TAU / 4, 4, "X")
                @ Matrix.Rotation(TAU * (j + shift) / n, 4, "Y")
                @ Matrix.Translation((0, 0, r))
            )
    for area in bpy.context.screen.areas:
        if area.type != "VIEW_3D":
            continue
        v = area.spaces.active
        v.overlay.show_overlays = False
        v.shading.color_type = "MATERIAL"
        v.shading.show_cavity = True
        v.shading.cavity_type = "BOTH"
        v.shading.light = "STUDIO"
        v.clip_end = 12000
        v.region_3d.view_rotation = Vector((0.21, 0.48, 1)).to_track_quat("-Z", "Y")
        v.region_3d.view_distance = 1410
        v.region_3d.view_location = (0, 0, 0)
        v.region_3d.view_perspective = "ORTHO"


if __name__ == "__main__":
    plenum()
    hub()
    blade()
    bucket()
    stator()
    survey()
    distant()
    if "--" in sys.argv:
        exhibit()
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index("--") + 1]).resolve()))
    mill.pack(mill.root / "web/media/turbocharger.bin")
