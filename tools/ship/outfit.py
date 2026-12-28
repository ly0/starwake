"""Close-range outfit for both vehicle bays in linings.py. Dimensions in metres.

blender -b --factory-startup -P tools/ship/outfit.py -- outfit.raw
Append e.g. outfit.blend for the editable assembly with its supporting
gantry. Pass outfit.raw to lightwell.cpp together with linings.bin.
"""

import sys
from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as mill
import linings as dock
from castings import (
    aluminium,
    amber,
    basalt,
    brass,
    ceramic,
    edge,
    enamel,
    frost,
    hose,
    iron,
    lamp,
    orange,
    oxide,
    pipe,
    plate,
    rail,
    shadow,
    signs,
    skin,
    steel,
    web,
)
from linings import fibre, grey, raw, slate, tarnish, vermilion

rubber, zinc, glass, umber, tail = 0x24272A, 0x9DA5A2, 0x253139, 0x704036, 0xF53117


def spun(x, y, z, section, paint, n=32, tank=False):
    """Revolve a closed outline (radius, depth) about the axle or vessel."""
    m = len(section)
    verts, faces = [], []
    for j in range(n):
        for r, h in section:
            a, b = r * cos(tau * j / n), r * sin(tau * j / n)
            verts.append((x + h, y + a, z + b) if tank else (x + a, y + b, z + h))
    for j in range(n):
        for i in range(m):
            a, b = m * j, m * ((j + 1) % n)
            k = (i + 1) % m
            faces.append((a + i, b + i, b + k, a + k))
    skin(verts, faces, paint)


def wheel(x):
    # At -13.20 the tyre just meets the bearing surface. The bead and
    # bright lock ring stand proud of the old low-detail wheel disc.
    y = -12.02
    spun(
        x,
        y,
        54,
        [
            (1.18, -0.85),
            (1.18, 0.15),
            (1.158, 0.25),
            (1.06, 0.33),
            (0.91, 0.34),
            (0.827, 0.295),
            (0.822, 0.198),
            (0.91, 0.117),
        ],
        rubber,
    )
    spun(
        x,
        y,
        54,
        [
            (0.866, 0.222),
            (0.866, 0.337),
            (0.804, 0.365),
            (0.753, 0.335),
            (0.726, 0.245),
            (0.64, 0.241),
            (0.63, 0.199),
        ],
        zinc,
        24,
    )
    spun(
        x,
        y,
        54,
        [(0.526, 0.298), (0.513, 0.361), (0.36, 0.389), (0.326, 0.45), (0.241, 0.45), (0.231, 0.308)],
        iron,
        20,
    )
    rail((x, y, 54.43), (x, y, 54.505), 0.473, raw, n=12)
    rail((x, y, 54.49), (x, y, 54.528), 0.25, basalt, n=8)
    for j in range(8):
        a = tau * j / 8
        u, v = x + cos(a) * 0.422, y + sin(a) * 0.422
        rail((u, v, 54.34), (u, v, 54.438), 0.115, edge, n=6)
    # Split mudguard over the tyre, with return lips and rubber flaps.
    edge_points = []
    for u, v in ((-1.276, 0.17), (-0.99, 0.96), (-0.57, 1.225), (0.57, 1.225), (0.99, 0.96), (1.276, 0.17)):
        edge_points.append((x + u, y + v, 54.445))
    for a, b in zip(edge_points, edge_points[1:]):
        rail(a, b, 0.112, slate, 0.112)
        rail((a[0], a[1], 53.87), (b[0], b[1], 53.87), 0.089, iron, 1.09)
    plate(x - 1.28, y - 0.21, 53.81, 0.067, 0.98, 1.23, rubber)
    plate(x - 1.28, y + 0.05, 54.439, 0.108, 0.327, 0.06, tarnish)


def drives(u):
    for x in (-6, -3, 5):
        wheel(u + x)
    plate(u + 0.97, -11.943, 53.66, 4.83, 1.08, 0.763, fibre, 0.163)
    for i in range(2):
        x = u + 0.1 + 1.738 * i
        plate(x, -11.93, 54.04, 1.59, 0.91, 0.118, slate, 0.089)
        plate(x, -11.731, 54.135, 0.56, 0.132, 0.086, basalt)
        plate(x, -11.716, 54.179, 0.424, 0.064, 0.035, zinc)
        for j in signs:
            plate(x + 0.566 * j, -12.3, 54.137, 0.19, 0.108, 0.112, raw)
    for y in (-11.8, -12.061, -12.29):
        plate(u + 3, -11.96 + (y + 12) * 0.96, 54.062, 0.38, 0.103, 0.076, shadow)
    for j in range(3):
        y = -10.29 - 0.43 * j
        plate(u + 1.12, y, 54.375, 1.51, 0.198, 0.08, iron)
        plate(u + 1.12, y + 0.045, 54.425, 1.334, 0.058, 0.038, edge)
    for side in signs:
        plate(u + 1.12 + 0.715 * side, -10.69, 54.015, 0.095, 1.012, 0.76, slate)
    for j in range(4):
        x = u - 7.38 + j * 2.36
        plate(x, -10.513, 53.749, 0.416, 0.524, 0.15, basalt, 0.067)
        plate(x, -10.497, 53.848, 0.255, 0.291, 0.078, aluminium, 0.034)
        plate(x, -10.483, 53.897, 0.139, 0.139, 0.062, brass)
    # Recessed three-cell tail lamp and paired tow eyes.
    plate(u - 7.76, -11.247, 53.837, 1.1, 0.596, 0.25, basalt, 0.089)
    for i in range(3):
        plate(u - 8.08 + i * 0.319, -11.206, 53.987, 0.253, 0.226, 0.088, amber if i == 2 else tail, mode=2)
    for z in (49.31, 52.84):
        pipe(
            [
                (u - 8, -12.09, z - 0.23),
                (u - 8.42, -12.09, z - 0.23),
                (u - 8.54, -12.09, z - 0.11),
                (u - 8.54, -12.09, z + 0.11),
                (u - 8.42, -12.09, z + 0.23),
                (u - 8, -12.09, z + 0.23),
            ],
            0.125,
            tarnish,
            6,
        )


def cab(u):
    # Laminated side lights. The shader looks through the front face of
    # each piece of glass. Keep the surrounds and both wipers in relief.
    for panel in (
        ((2.119, -9.26), (2.119, -7.434), (4.073, -7.434), (4.073, -9.26)),
        ((4.321, -9.26), (4.321, -7.434), (5.573, -7.434), (6.504, -9.26)),
    ):
        web([(u + x, y) for x, y in panel], 53.441, 53.524, glass, 0.042)
    for a, b in (
        ((2.03, -9.34), (2.03, -7.38)),
        ((1.96, -7.38), (5.65, -7.38)),
        ((5.619, -7.38), (6.645, -9.34)),
        ((1.96, -9.34), (6.67, -9.34)),
    ):
        rail((u + a[0], a[1], 53.488), (u + b[0], b[1], 53.488), 0.135, iron, 0.187)
    for x in (3.9, 5.58):
        rail((u + x, -7.398, 53.607), (u + x - 0.593, -8.274, 53.605), 0.042, raw)
        rail((u + x - 0.568, -7.809, 53.614), (u + x - 0.702, -8.923, 53.614), 0.061, fibre)
        rail((u + x, -7.404, 53.399), (u + x, -7.404, 53.639), 0.166, steel, n=8)
    # Half door with crash bar, forward hinges, key and lower latch.
    plate(u + 3.131, -10.03, 53.552, 2.33, 1.254, 0.157, umber, 0.12)
    plate(u + 3.132, -10.028, 53.636, 2.214, 1.148, 0.08, vermilion, 0.109)
    plate(u + 2.56, -9.731, 53.699, 0.651, 0.255, 0.088, basalt, 0.076)
    plate(u + 2.565, -9.694, 53.767, 0.424, 0.075, 0.107, zinc)
    plate(u + 3.263, -10.398, 53.696, 1.492, 0.083, 0.046, tarnish)
    plate(u + 5.267, -10.03, 53.58, 1.7, 1.108, 0.16, oxide, 0.13)
    for y in (-9.65, -10.352):
        plate(u + 4.271, y, 53.696, 0.316, 0.185, 0.134, iron)
        rail((u + 4.27, y - 0.131, 53.774), (u + 4.27, y + 0.132, 53.774), 0.108, zinc, n=6)
    for x in (1.448, 2.072):
        pipe(
            [
                (u + x, -7.559, 53.303),
                (u + x, -7.559, 53.959),
                (u + x, -7.703, 54.09),
                (u + x, -9.719, 54.09),
                (u + x, -9.835, 53.977),
                (u + x, -9.835, 53.429),
            ],
            0.087,
            tarnish,
            8,
        )
        for y in (-7.873, -9.544):
            plate(u + x, y, 53.972, 0.16, 0.133, 0.344, iron)
    # Raised roof air intake and drip rail. Guard around the signal bar.
    plate(u + 4.346, -6.98, 53.614, 4.47, 0.188, 0.53, iron, 0.064)
    plate(u + 4.357, -6.81, 53.694, 4.48, 0.075, 0.653, zinc)
    plate(u + 4.921, -6.372, 51.39, 1.89, 0.27, 3.51, iron, 0.226)
    for j in range(7):
        plate(u + 4.941, -6.19, 50.041 + j * 0.438, 1.51, 0.138, 0.178, steel)
    for j in range(4):
        plate(u + 2.337 + 0.305 * j, -6.09, 52.497, 0.048, 0.355, 0.133, iron)
    plate(u + 2.789, -5.93, 51.996, 1.041, 0.089, 1.181, slate)
    rail((u + 2.221, -6.342, 53.091), (u + 2.221, -5.611, 53.091), 0.154, fibre, n=8)
    rail((u + 2.221, -5.631, 53.091), (u + 2.343, -4.272, 53.091), 0.051, steel, n=6)
    # Folding mirror is outside the window and well back of the work light.
    pipe(
        [
            (u + 5.625, -7.278, 53.415),
            (u + 5.946, -7.21, 53.971),
            (u + 6.218, -7.227, 54.449),
            (u + 6.282, -7.333, 54.578),
            (u + 6.282, -8.443, 54.578),
        ],
        0.082,
        iron,
        6,
    )
    rail((u + 6.117, -8.628, 53.441), (u + 6.289, -8.45, 54.556), 0.087, raw, n=6)
    plate(u + 6.341, -7.983, 54.634, 0.344, 1.021, 0.541, fibre, 0.129)
    plate(u + 6.341, -7.935, 54.922, 0.265, 0.856, 0.052, slate, 0.12)
    plate(u + 6.171, -7.935, 54.621, 0.073, 0.89, 0.409, zinc)
    # Bumper, steel mesh guard and the two projecting lamp hoods.
    plate(u + 7.561, -11.73, 53.251, 1.243, 1.66, 1.472, iron, 0.228)
    for j in range(4):
        plate(u + 7.779, -11.323 - j * 0.275, 54.011, 0.632, 0.121, 0.111, basalt)
    for y in (-9.653, -10.308):
        plate(u + 7.126, y, 53.929, 1.472, 0.138, 0.318, slate)
    for j in range(2):
        x = u + 6.941 + 0.561 * j
        plate(x, -9.985, 54.041, 0.561, 0.483, 0.168, basalt, 0.052)
        plate(x, -9.985, 54.141, 0.452, 0.291, 0.079, lamp if j else frost, 0.043, mode=2)
    for z in (53.747, 54.2):
        pipe(
            [
                (u + 7.712, -10.701, z),
                (u + 8.195, -10.392, z),
                (u + 8.195, -9.646, z),
                (u + 7.649, -9.393, z),
            ],
            0.096,
            steel,
            6,
        )


def vessel(u):
    # Thin jacket with rolled ends outside the faceted pressure shell.
    def band(a, b, r, colour):
        spun(
            u,
            -9,
            51.1,
            [(r - 0.04, a), (r, a + 0.037), (r, b - 0.037), (r - 0.04, b), (r - 0.105, b), (r - 0.105, a)],
            colour,
            32,
            True,
        )

    band(-7.69, 0.22, 1.351, aluminium)
    for x in (-7.322, -0.172):
        band(x - 0.133, x + 0.133, 1.409, slate)
    for x in (-5.23, -2.75):
        band(x - 0.061, x + 0.061, 1.382, raw)
    rail((u - 7.78, -9, 51.1), (u - 7.6, -9, 51.1), 2.484, zinc, n=32)
    rail((u - 7.81, -9, 51.1), (u - 7.74, -9, 51.1), 1.981, slate, n=24)
    rail((u - 8.006, -9, 51.1), (u - 7.732, -9, 51.1), 1.283, iron, n=16)
    rail((u - 8.115, -9, 51.1), (u - 7.981, -9, 51.1), 0.856, tarnish, n=16)
    for x in (u - 6, u - 2):
        for s in signs:
            plate(x + 0.294 * s, -9.01, 53.041, 0.093, 2.614, 0.272, zinc)
            for y in (-9.91, -8.178):
                rail((x + 0.294 * s, y, 53.137), (x + 0.294 * s, y, 53.234), 0.143, iron, n=6)
        plate(x, -7.773, 53.114, 0.782, 0.327, 0.259, iron, 0.078)
        plate(x, -8.565, 53.004, 0.487, 0.625, 0.094, fibre, 0.057)
        plate(x, -8.544, 53.06, 0.361, 0.402, 0.072, ceramic)
        plate(x, -9.68, 53.064, 0.502, 0.316, 0.151, iron, 0.042)
        plate(x, -9.68, 53.157, 0.261, 0.109, 0.055, amber, mode=2)
        plate(x, -7.317, 51.38, 0.826, 0.329, 1.625, steel, 0.083)
        plate(x, -7.315, 52.487, 0.442, 0.239, 0.98, basalt)
    for x in (u - 6.43, u - 4.982, u - 1.52):
        plate(x, -9.465, 52.739, 0.101, 1.234, 0.73, slate)
    for j in range(2):
        y = -9.858 + j * 0.254
        pipe(
            [
                (u - 7.819, y, 51.59),
                (u - 7.819, y, 52.319),
                (u - 7.39, y, 53.103),
                (u - 7.18, y, 53.29),
                (u - 0.862, y, 53.29),
                (u - 0.477, y, 53.008),
                (u - 0.477, y, 52.226),
            ],
            0.116,
            raw if j else iron,
            8,
        )
        for x in (-7.02, -4.01, -0.995):
            rail((u + x - 0.13, y, 53.289), (u + x + 0.13, y, 53.289), 0.204, zinc, n=8)
    pipe(
        [
            (u - 7.608, -8.77, 51.107),
            (u - 8.504, -8.77, 51.107),
            (u - 8.626, -8.653, 51.107),
            (u - 8.626, -7.954, 51.107),
            (u - 8.226, -7.55, 51.107),
            (u - 0.928, -7.55, 51.107),
            (u - 0.617, -7.861, 51.107),
        ],
        0.187,
        iron,
        8,
    )
    rail((u - 8.615, -8.162, 51.068), (u - 8.615, -8.162, 51.673), 0.297, zinc, n=12)
    mill.rim(u - 8.615, -8.162, 51.676, 0.472, 0.104, 0.104, oxide, n=16)
    for j in range(3):
        a = j * tau / 3
        rail(
            (u - 8.615, -8.162, 51.676),
            (u - 8.615 + 0.39 * cos(a), -8.162 + 0.39 * sin(a), 51.676),
            0.078,
            oxide,
        )
    # Insulation jacket seam and pressure data plate.
    plate(u - 4.039, -8.824, 52.458, 1.716, 0.807, 0.112, basalt, 0.089)
    plate(u - 4.039, -8.825, 52.534, 1.514, 0.62, 0.052, enamel)
    plate(u - 1.036, -8.821, 52.442, 0.712, 0.82, 0.104, orange, 0.14)
    for i in range(3):
        x = u + 0.625 + 0.202 * i
        pipe(
            [
                (x, -9.676, 52.009),
                (x, -8.741, 52.418),
                (x, -8.562, 52.641),
                (x, -8.914, 52.991),
                (x, -10.384, 53.048),
            ],
            0.118,
            brass if i == 1 else hose,
            6,
        )


def cargo(u):
    for j in range(2):
        x = u - 5.34 + 3.91 * j
        for s in signs:
            plate(x + 1.604 * s, -9.224, 53.398, 0.131, 2.076, 0.197, grey)
            plate(x, -9.224 + 0.906 * s, 53.397, 3.264, 0.131, 0.181, raw)
            plate(x + 0.921 * s, -9.626, 53.559, 0.441, 0.298, 0.127, fibre)
            plate(x + 0.921 * s, -9.567, 53.642, 0.344, 0.075, 0.099, zinc)
        plate(x, -9.245, 53.406, 1.272, 0.68, 0.14, edge)
        for i in (-1, 0, 1):
            plate(x + 1.021 * i, -8.166, 51.1, 0.11, 0.113, 4.4, steel)


def crate(x, y):
    # A pair of locking rods with over-centre handles. Each upper cage
    # stands on four bosses rather than hovering over its neighbour.
    for s in signs:
        plate(x + s * 2.366, y, 39.72, 0.198, 3.488, 0.462, iron)
        plate(x, y + s * 1.728, 39.659, 4.799, 0.146, 0.33, raw)
        plate(x + s * 1.89, y - 2.192, 35.029, 0.658, 0.352, 8.212, fibre)
        plate(x + s * 1.925, y - 1.929, 39.528, 0.636, 0.413, 0.914, iron, 0.091)
        plate(x + s * 1.925, y - 1.929, 40.009, 0.346, 0.2, 0.091, shadow)
        a = x + 1.902 * s
        rail((a, y - 1.657, 39.888), (a, y + 1.697, 39.888), 0.132, zinc, n=6)
        for dy in (-1.298, 1.317):
            plate(a, y + dy, 39.873, 0.432, 0.248, 0.419, tarnish)
        plate(a - 0.33 * s, y - 0.583, 39.999, 0.936, 0.137, 0.151, edge)
    plate(x, y - 0.29, 39.784, 0.117, 2.613, 0.139, fibre)
    plate(x + 1.01, y + 0.596, 39.743, 0.874, 0.957, 0.189, oxide, 0.095)


def crane(u, i):
    x = u + 6
    y = -6.1 + i
    plate(x, y, 53.478, 2.428, 1.012, 0.471, iron, 0.176)
    for s in signs:
        a = x + 0.626 * s
        rail((a, y, 53.68), (a, y, 53.89), 0.727, raw, n=10)
        rail((a, y, 53.816), (a, y, 53.925), 0.361, basalt, n=8)
        plate(x + 1.839 * s, -0.226, 54.439, 0.358, 2.482, 0.486, fibre)
        plate(x + 1.839 * s, -0.481, 54.682, 0.223, 0.771, 0.136, amber, mode=2)
    rail((x, y - 0.13, 53), (x, y - 0.876, 53), 0.393, steel, n=8)
    pipe(
        [
            (x, y - 0.631, 53),
            (x, y - 1.053, 53),
            (x - 0.382, y - 1.422, 53),
            (x - 0.227, y - 1.794, 53),
            (x + 0.138, y - 1.808, 53),
            (x + 0.367, y - 1.6, 53),
            (x + 0.367, y - 1.33, 53),
        ],
        0.216,
        tarnish,
        8,
    )
    rail((x, y - 0.878, 53), (x + 0.41, y - 1.536, 53), 0.078, fibre)
    # The underside of each hood is left open to cast on the floor.
    for s in signs:
        plate(u, 2.716, 51 + 2.617 * s, 19.621, 1.132, 0.233, iron)
        plate(u + 9.456 * s, 2.703, 51, 0.287, 1.228, 5.377, iron)
        plate(u, 2.357, 51 + 2.338 * s, 19.211, 0.328, 0.178, steel)
    for j in range(10):
        plate(u - 8.913 + 1.963 * j, 2.34, 51, 0.121, 0.39, 5.01, slate)


def bollards():
    for i in range(1, 25, 4):
        x = 141 + i * 4.56
        rail((x, -13.255, 60), (x, -12.788, 60), 1.295, iron, n=8)
        rail((x, -12.97, 60), (x, -11.721, 60), 0.791, steel, n=8)
        rail((x, -12.891, 60), (x, -12.612, 60), 0.901, tarnish, n=8)
        rail((x, -11.035, 60), (x, -10.918, 60), 0.861, raw, n=4)
        rail((x, -10.924, 60), (x, -10.83, 60), 0.526, amber, n=8, mode=2)


def returns(u):
    # Armoured radiator, bumper brackets and slip-resistant nose step.
    for z in (49.441, 52.778):
        plate(u + 8.105, -11.551, z, 0.386, 1.55, 0.874, fibre, 0.116)
        plate(u + 8.324, -11.792, z, 0.195, 0.252, 0.556, zinc)
    plate(u + 8.129, -11.372, 51.1, 0.259, 1.014, 2.7, basalt)
    for j in range(5):
        plate(u + 8.276, -11.77 + 0.195 * j, 51.1, 0.174, 0.08, 2.57, steel)
    plate(u + 7.873, -10.267, 51.1, 0.31, 1.43, 3.882, slate, 0.158)
    for j in range(9):
        plate(u + 8.041, -10.221, 49.488 + 0.401 * j, 0.138, 0.923, 0.138, iron)
    plate(u + 8.031, -10.898, 51.095, 0.542, 0.145, 3.693, raw)
    # Rear bulkhead outside the pressure seal.
    plate(u + 1.459, -8.263, 51.098, 0.252, 2.052, 3.911, iron, 0.08)
    plate(u + 1.285, -8.191, 51.124, 0.142, 1.567, 3.584, basalt)
    for j in range(6):
        plate(u + 1.205, -8.837 + 0.253 * j, 51.098, 0.113, 0.135, 3.303, slate)
    for j in range(2):
        z = 49.596 + 2.959 * j
        plate(u - 8.094, -11.16, z, 0.344, 0.672, 0.831, basalt, 0.096)
        plate(u - 8.293, -11.133, z, 0.151, 0.424, 0.614, tail, mode=2)
        plate(u - 8.44, -11.979, z, 0.145, 0.212, 0.881, iron)


def tackle(u):
    # Sheave guards and roller beam at the hoist head.
    x = u + 6
    plate(x, 0.005, 55.048, 2.042, 2.683, 0.386, slate, 0.33)
    plate(x, -0.294, 55.275, 1.57, 1.788, 0.167, basalt, 0.155)
    plate(x, -0.162, 55.412, 1.134, 1.278, 0.185, lamp, 0.131, mode=2)
    for j in range(3):
        plate(x, -0.622 + j * 0.474, 55.506, 1.344, 0.067, 0.124, raw)
    for s in signs:
        plate(x + 1.373 * s, -0.368, 54.609, 0.621, 1.896, 0.434, iron, 0.113)
        for y in (-0.938, 0.295):
            rail((x + 1.373 * s, y, 54.786), (x + 1.373 * s, y, 55.047), 0.324, steel, n=8)
        rail((x + 1.845 * s, -0.587, 51.962), (x + 2.369 * s, -0.587, 51.962), 2.335, iron, n=12)
        rail((x + 2.312 * s, -0.587, 51.962), (x + 2.481 * s, -0.587, 51.962), 1.85, zinc, n=12)
        rail((x + 2.46 * s, -0.587, 51.962), (x + 2.651 * s, -0.587, 51.962), 1.072, fibre, n=10)
        plate(x + 1.853 * s, 1.121, 37.741, 0.331, 2.045, 19.491, slate)
        plate(x + 2.031 * s, 1.207, 37.741, 0.134, 0.647, 19.491, basalt)
        plate(x + 2.111 * s, 1.23, 37.741, 0.15, 0.165, 19.76, tarnish)
        pipe(
            [
                (x + 1.681 * s, -0.613, 47.391),
                (x + 1.681 * s, -0.992, 48.783),
                (x + 1.887 * s, -1.344, 49.183),
                (x + 2.133 * s, -1.63, 50.538),
                (x + 2.133 * s, -1.237, 51.311),
            ],
            0.143,
            hose,
            6,
        )
    for j in range(5):
        plate(x, -0.41, 29.691 + 3.582 * j, 3.923, 0.487, 0.481, iron)


def freight_door(x):
    # Replaceable skids across the pressure rollers and spring pack at the sill.
    plate(x, -12.768, 24.29, 35.321, 0.944, 1.821, fibre, 0.146)
    for u in (x - 16, x, x + 16):
        plate(u, -4.549, 26.031, 1.349, 13.845, 0.35, slate, 0.262)
        plate(u, -4.549, 26.22, 0.379, 12.375, 0.226, basalt)
        plate(u, -11.429, 25.76, 2.328, 2.687, 2.336, steel, 0.379)
        for y in (-9.221, -4.227, 0.753):
            plate(u, y, 26.31, 1.81, 0.561, 0.623, raw)
            plate(u, y, 26.653, 1.083, 0.212, 0.184, iron)
    for y in (-11.472, -9.067, -6.669, -4.277, -1.869, 0.529):
        plate(x, y, 23.992, 31.439, 0.261, 0.361, steel)
    for s in signs:
        plate(x + 8.089 * s, -12.076, 24.723, 1.485, 0.339, 0.721, tarnish)
        for j in range(4):
            x1 = x + s * (2.921 + j * 3.428)
            plate(x1, -12.455, 24.959, 0.641, 0.614, 0.761, raw)


def service_lamp(x):
    # Stepped reflector wings keep the amber lamps off the pressure door.
    plate(x, -5.943, 52.868, 2.451, 11.014, 0.457, basalt, 0.324)
    plate(x, -6.0, 53.11, 1.488, 10.089, 0.443, amber, 0.243, mode=2)
    for s in signs:
        plate(x + 1.046 * s, -5.813, 53.208, 0.37, 10.947, 0.856, steel, 0.131)
        plate(x + 1.614 * s, -5.171, 52.059, 0.376, 13.381, 0.429, iron)
        plate(x + 1.644 * s, -5.218, 52.354, 0.177, 12.142, 0.416, tarnish)
        for y in (-11.852, -8.213, -4.534, -0.799):
            plate(x + 1.567 * s, y, 52.583, 0.774, 0.433, 0.518, raw)
    for j in range(7):
        plate(x, -11.07 + 1.692 * j, 53.484, 2.113, 0.13, 0.325, slate)
    plate(x, -12.212, 52.934, 4.115, 2.036, 2.716, iron, 0.422)
    plate(x, -11.782, 54.268, 3.527, 0.50, 0.255, tarnish, 0.176)


def watch(u, i):
    # An occupied console, a fixed stool, a ventilated equipment cabinet.
    plate(u - 2.424, 15.781, 44.195, 3.966, 0.179, 1.762, raw)
    plate(u - 2.447, 16.547, 43.484, 1.881, 1.209, 0.321, fibre, 0.081)
    plate(u - 2.184, 16.59, 43.649, 1.111, 0.824, 0.089, frost if i % 3 else lamp, mode=2)
    plate(u - 2.717, 15.921, 44.336, 1.241, 0.083, 0.573, basalt)
    plate(u - 2.349, 14.548, 45.02, 0.242, 1.214, 0.242, iron)
    plate(u - 2.349, 15.042, 45.02, 0.926, 0.195, 0.912, slate, 0.079)
    plate(u - 2.349, 15.562, 45.439, 0.888, 1.071, 0.148, basalt, 0.138)
    plate(u + 3.31, 16.354, 43.31, 1.274, 3.873, 0.914, iron, 0.091)
    plate(u + 3.291, 16.466, 43.782, 1.02, 3.335, 0.118, slate)
    for j in range(4):
        plate(u + 3.319, 16.828 + 0.217 * j, 43.886, 0.74, 0.118, 0.128, fibre)
    plate(u + 3.31, 16.299, 43.902, 0.392, 0.124, 0.137, amber, mode=2)
    # Floor-to-ceiling glazing frame and the strip illuminating each desk.
    plate(u, 19.497, 47.86, 8.317, 0.428, 1.431, iron)
    if i % 5 != 3:
        plate(u, 19.241, 47.737, 6.474, 0.127, 0.648, lamp if i % 2 else frost, mode=2)
    plate(u, 14.283, 46.731, 9.021, 0.36, 2.114, steel)
    plate(u, 14.047, 48.269, 9.081, 0.399, 1.057, iron)
    plate(u, 18.551, 47.258, 9.062, 0.159, 0.243, grey)
    for s in signs:
        plate(u + 2.287 * s, 16.811, 47.251, 0.217, 5.101, 0.269, iron)
    plate(u - 5.46, 16.531, 55.127, 1.182, 10.746, 0.552, iron)
    plate(u - 5.46, 16.521, 55.456, 0.548, 9.357, 0.264, fibre)
    for y in (12.763, 18.179):
        plate(u - 5.46, y, 55.581, 1.562, 0.429, 0.462, steel)


def inspection(u):
    # The driver can step down to a valve rack. A short return rail runs
    # from the side step to a clamp on the underside of the bed.
    x = u - 4.3
    pipe(
        [
            (x - 0.152, -11.068, 53.686),
            (x - 0.137, -11.172, 54.429),
            (x + 0.295, -11.784, 54.62),
            (x + 0.431, -11.943, 54.615),
            (x + 1.897, -11.943, 54.616),
            (x + 2.162, -11.817, 54.531),
            (x + 2.398, -11.344, 54.105),
        ],
        0.087,
        raw,
        6,
    )
    for i in range(2):
        z = 49.227 + i * 3.64
        plate(x - 7.696, -10.686, z, 0.373, 0.671, 0.432, slate, 0.046)
        plate(x - 7.805, -10.588, z, 0.393, 0.226, 0.688, tarnish, 0.044)
    for y in (-9.593, -10.384):
        for dx in (4.662, 5.932):
            rail((x + dx, y, 53.64), (x + dx, y, 53.701), 0.077, edge, n=6)
    for dx in (-7.41, -4.482, -1.614, 3.697, 6.429):
        plate(x + dx, -11.291, 54.048, 0.391, 0.282, 1.141, iron, 0.054)
        plate(x + dx, -11.257, 54.641, 0.255, 0.096, 0.111, amber, mode=2)


def gallery(u):
    # A personnel door in two bays on the viewing gallery, with a frame,
    # seam, small high light, access handle and keypad on the jamb.
    plate(u, 12.866, 53.251, 2.828, 3.145, 0.447, iron, 0.346)
    plate(u, 12.767, 53.541, 2.431, 2.939, 0.271, slate, 0.315)
    for s in signs:
        plate(u + 0.578 * s, 12.693, 53.692, 1.091, 2.761, 0.154, grey, 0.183)
        plate(u + 0.578 * s, 13.126, 53.786, 0.687, 0.504, 0.131, basalt, 0.097)
        plate(u + 0.578 * s, 13.134, 53.86, 0.535, 0.376, 0.063, brass, 0.073)
        plate(u + 0.201 * s, 12.423, 53.818, 0.084, 0.639, 0.155, iron)
    plate(u + 1.585, 12.675, 53.658, 0.389, 0.549, 0.327, slate, 0.063)
    plate(u + 1.585, 12.789, 53.861, 0.285, 0.147, 0.158, frost, mode=2)
    plate(u, 11.439, 54.119, 3.262, 0.111, 1.68, raw)
    for j in range(4):
        plate(u, 11.514, 53.876 + j * 0.259, 2.732, 0.059, 0.067, fibre)


def frames():
    for i in range(10):
        u = 147 + i * 11
        plate(u, 14.718, 47.395, 9.029, 0.114, 0.294, slate)
        plate(u, 15.336, 47.385, 9.029, 0.079, 0.298, iron)
        for sign in signs:
            plate(u + 4.377 * sign, 16.914, 47.374, 0.226, 5.339, 0.635, grey)
            rail((u + 2.527 * sign, 11.127, 45.597), (u + 4.133 * sign, 13.847, 47.482), 0.432, steel)
        plate(u - 5.467, 11.834, 55.396, 1.928, 0.921, 1.552, iron, 0.151)
    for x in (154, 242):
        gallery(x)
    for i in range(1, 25, 4):
        x = 141 + i * 4.56
        for y in (-11.129, -11.829):
            plate(x, y, 60, 0.783, 0.114, 0.768, raw)
        plate(x, -11.545, 60.346, 0.333, 0.284, 0.061, enamel)
        plate(x, -11.545, 60.381, 0.232, 0.112, 0.047, basalt)


def run():
    for i, u in enumerate((171, 221)):
        inspection(u)
        returns(u - 4.3)
        drives(u - 4.3)
        cab(u - 4.3)
        (vessel if i else cargo)(u - 4.3)
        for j in range(3):
            for k in range(1 + (j + 1) % 2):
                crate(u + 8 + 5.67 * j, -11 + 4.54 * k)
        crane(u, i)
        tackle(u)
        freight_door(u)
    for x in (146, 196, 246):
        service_lamp(x)
    for j in range(10):
        watch(147 + 11 * j, j)
    frames()
    bollards()
    dock.face_out("dockgear")
    output, *display = sys.argv[sys.argv.index("--") + 1 :]
    mill.pack(Path(output), ray_scale=0.061)
    if display:
        dock.bookend()
        dock.workshop()
        mill.display_parts()
        for ob in mill.parts:
            ob.location.x = 0
        for area in bpy.context.screen.areas:
            if area.type == "VIEW_3D":
                region = area.spaces.active.region_3d
                region.view_distance = 16.0
                region.view_location = (51.1, 216.7, -9.38)
                region.view_rotation = Vector((-1.0, 0.34, -0.19)).to_track_quat("-Z", "Y")
                region.view_perspective = "PERSP"
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(display[0]).resolve()))


if __name__ == "__main__":
    run()
