"""Six original animal rigs for the planetary survey.
blender -b --factory-startup -P tools/ship/tidekin.py -- web/media/descent

Rest poses face -Z, +Y up. Each connected tissue has a parent joint
and a transition length; the browser binds a smooth skin at these joints.
"""

import json
import sys
from math import pi, tau, sin, cos, sqrt
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector as V

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import sandpiper as craft
from shipworks import Batch, AX, AY, AZ, batches
from shipyard import export

animals = []
parts = {}
soot = 0x16151B
indigo = 0x1A2432
teal = 0x155761
deep = 0x192E40
pearl = 0xDBC9A0
milk = 0xEAE3D5
sand = 0xB6864A
bark = 0x744830
coal = 0x35292A
amber = 0xDA7637
tangerine = 0xE19A46
salmon = 0xDF805A
aqua = 0x75CEC5
eye = 0x39C4CF
ivory = 0xE0D1AF
wine = 0x70383F
russet = 0x864C37
mist = 0x88A7A5
dove = 0xA6B4B6


def species(metres):
    global bones, kind
    kind = len(animals)
    bones = {}
    animals.append(dict(metres=metres, joints=bones))
    joint("trunk", (0, 0, 0), None, 0)


def joint(name, p, parent="trunk", feather=0.1):
    global skin, dots
    bones[name] = dict(p=list(p), parent=parent, soft=feather)
    n = str(kind) + " " + name
    skin = Batch("03 " + n)
    dots = Batch("10 " + n, 0, True)
    for b in (skin, dots):
        parts[b.name] = {"kind": kind, "joint": name}


def egg(p, sz, tone, n=12, angle=0, layer=None):
    a, b, c = sz
    shape = craft.section(n)
    rows = []
    for j in range(n // 2 + 1):
        q = -pi * 0.498 + pi * 0.996 * j / (n // 2)
        step = V(p) + (AY * cos(angle) + AZ * sin(angle)) * sin(q) * b
        rows.append(
            craft.loop(step, AX * a * cos(q), (AY * sin(angle) - AZ * cos(angle)) * c * cos(q), shape)
        )
    craft.loft(rows, tone, layer or skin)


def smooth(values, steps):
    if steps == 1:
        return values
    v = [values[0]] + values + [values[-1]]
    result = []
    for i in range(1, len(v) - 2):
        for k in range(steps):
            t = k / steps
            row = [
                0.5
                * (
                    2 * b
                    + (c - a) * t
                    + (2 * a - 5 * b + 4 * c - d) * t * t
                    + (3 * b - a - 3 * c + d) * t * t * t
                )
                for a, b, c, d in zip(*v[i - 1 : i + 3])
            ]
            result.append(row)
    return result + [values[-1]]


def organic(rows, tone, n=14, steps=2):
    # Arc-parallel cross sections with an explicitly transported axis
    # for the tapered nose, shell, fingers, tendons and quills.
    values = [list(row) + [row[3]] if len(row) == 4 else list(row) for row in rows]
    path = smooth(values, steps)
    loops = []
    tangent = V(path[1][:3]) - V(path[0][:3])
    x = AX.copy() if abs(tangent.normalized().x) < 0.75 else AZ.copy()
    circle = craft.section(n)
    for j, v in enumerate(path):
        direction = (V(path[min(len(path) - 1, j + 1)][:3]) - V(path[max(0, j - 1)][:3])).normalized()
        x = (x - direction * x.dot(direction)).normalized()
        y = direction.cross(x).normalized()
        loops.append(craft.loop(V(v[:3]), x * max(v[3], 0.003), y * max(v[4], 0.003), circle))
    craft.loft(loops, tone, skin)


def body(path, tone, n=22, steps=2):
    circle = craft.section(n)
    rows = [
        craft.loop((0, y, z), AX * max(x, 0.002), AY * max(h, 0.002), circle)
        for z, y, x, h in smooth(path, steps)
    ]
    craft.loft(rows, tone, skin)


def tendon(a, b, r, t, tone, n=9):
    organic([(*a, r), (*b, t)], tone, n, 1)


def coat(upper, flank, bottom, n=22):
    def color(i, j):
        y = sin(tau * (j + 0.5) / n)
        return upper if y > 0.21 + 0.13 * sin(i * 0.66) else bottom if y < -0.49 else flank

    return color


def iris(p, s, r):
    p = V(p)
    egg(p, (r, r * 0.98, r * 1.3), soot, 12)
    egg(
        p + AX * r * 0.76 * s, (r * 0.48, r * 0.58, r * 0.82), tangerine if kind == 3 else eye, 10, layer=dots
    )
    egg(p + AX * r * 1.11 * s, (r * 0.29, r * 0.49, r * 0.229), soot, 8)


def airfoil(rows, tone, curve=0.17, n=12):
    edge = []
    for j in range(n):
        a = tau * j / n
        edge.append((cos(a), sin(a) * (1 - 0.43 * cos(a)) - 0.24 * cos(a) ** 2))
    result = []
    for x, y, z, width, h in smooth(rows, 2):
        result.append(craft.loop((x, y, z), AZ * max(0.006, width), AY * max(h, 0.008), edge, curve))
    craft.loft(result, tone, skin)


def tailFin(sea):
    joint("tail", (0, 0, 1.36), "trunk", 0.68)
    organic(
        [
            (0, 0.11, 1.25, 0.293, 0.291),
            (0, 0.1, 1.67, 0.222, 0.23),
            (0, 0.19, 2.51, 0.132, 0.131),
            (0, 0.032, 3.14, 0.11, 0.12),
            (0, 0.15, 3.47, 0.069, 0.04),
        ],
        coat(deep, teal, pearl, 14),
    )
    joint("fluke", (0, 0.08, 3.12), "tail", 0.37)
    for s in (-1, 1):
        reach = 1.92 if sea else 1.21
        airfoil(
            [
                (0, 0.126, 3.34, 0.16, 0.069),
                (s * 0.47, 0.213, 3.46, 0.37, 0.096),
                (s * 0.77 * reach, 0.35, 3.79, 0.26, 0.041),
                (s * reach, 0.49, 4.18, 0.012, 0.026),
            ],
            lambda i, j: milk if i >= 5 or j >= 6 else teal if i >= 3 else deep,
        )


def ray():
    species(2.8)
    body(
        [
            (-2.01, 0.21, 0.05, 0.058),
            (-1.93, 0.19, 0.27, 0.091),
            (-1.66, 0.142, 0.52, 0.232),
            (-0.96, 0.053, 0.71, 0.446),
            (-0.32, 0.031, 0.83, 0.533),
            (0.41, 0.08, 0.61, 0.442),
            (1.2, 0.115, 0.33, 0.29),
            (1.58, 0.09, 0.175, 0.142),
        ],
        coat(deep, 0x23767A, pearl),
    )
    for s in (-1, 1):
        iris((s * 0.448, 0.246, -1.58), s, 0.075)
        organic(
            [
                (s * 0.314, 0.17, -1.71, 0.112),
                (s * 0.5, 0.21, -1.91, 0.117),
                (s * 0.61, 0.43, -2.05, 0.066),
                (s * 0.65, 0.571, -2.28, 0.014),
            ],
            tangerine,
            8,
        )
        for j in range(6):
            z = -1.31 + j * 0.19
            organic(
                [
                    (s * 0.47, 0.3, z, 0.03),
                    (s * (0.689 + j * 0.017), 0.08, z + 0.036, 0.025),
                    (s * 0.51, -0.25, z + 0.113, 0.012),
                ],
                milk,
                6,
            )
        for j in range(9):
            x = (0.17 + j * 0.043) * s
            egg((x, 0.525 - 0.004 * j * j, -0.37 + j * 0.097), (0.057, 0.031, 0.098), aqua, 8, layer=dots)
    organic(
        [(0, 0.316, 0.06, 0.256, 0.31), (0, 0.916, 0.53, 0.101, 0.237), (0, 1.03, 0.973, 0.012, 0.023)],
        teal,
    )
    for s in [-1, 1]:
        side = "p" if s < 0 else "s"
        joint(side + "Shoulder", (s * 0.549, 0.108, -0.38), feather=0.152)

        def mar(i, j):
            if j >= 6:
                return milk if i % 4 else dove
            if j == 0:
                return pearl
            return 0x247B7B if i > 3 else deep

        airfoil(
            [
                (s * 0.44, 0.081, -0.32, 1.07, 0.291),
                (s * 0.88, 0.116, -0.399, 1.04, 0.19),
                (s * 1.66, 0.264, -0.04, 0.784, 0.13),
                (s * 2.28, 0.53, 0.14, 0.586, 0.084),
            ],
            mar,
            0.054,
        )
        for k in range(6):
            x = 0.98 + 0.217 * k
            egg(
                (s * x, 0.32 + 0.036 * k, 0.11 + sin(k * 0.44) * 0.16),
                (0.073, 0.023, 0.113),
                aqua,
                8,
                layer=dots,
            )
        joint(side + "Tip", (s * 2.17, 0.516, 0.165), side + "Shoulder", 0.167)
        airfoil(
            [
                (s * 2.05, 0.426, 0.09, 0.619, 0.096),
                (s * 2.5, 0.551, 0.31, 0.516, 0.082),
                (s * 3.415, 0.57, 0.814, 0.321, 0.056),
                (s * 4.023, 0.266, 1.29, 0.116, 0.03),
                (s * 4.16, 0.044, 1.61, 0.009, 0.012),
            ],
            lambda i, j: amber if i >= 6 else milk if j >= 6 else mist if i % 4 == 1 else teal,
            0.081,
        )
        for j in range(4):
            x = 2.4 + 0.263 * j
            organic(
                [
                    (s * x, 0.502, 0.62 + j * 0.159, 0.055),
                    (s * (x + 0.082), 0.481, 1.2 + 0.12 * j, 0.048),
                    (s * (x + 0.207), 0.42, 1.59 + 0.087 * j, 0.008),
                ],
                sand,
                6,
            )
    tailFin(False)


def scythe():
    species(1.71)
    # Long-billed schooling swimmer, copper lateral line, two sails
    # on an elongated fusiform body and a crescent-shaped caudal fin.
    body(
        [
            (-3.41, 0.057, 0.016, 0.018),
            (-2.42, 0.026, 0.087, 0.068),
            (-1.86, 0.037, 0.246, 0.223),
            (-1.19, 0.077, 0.47, 0.597),
            (-0.44, 0.017, 0.577, 0.769),
            (0.186, 0, 0.564, 0.63),
            (1.019, 0.091, 0.364, 0.404),
            (1.51, 0.101, 0.184, 0.236),
        ],
        coat(0x153E62, 0x3086A2, ivory),
    )
    for s in [-1, 1]:
        iris((s * 0.304, 0.153, -1.75), s, 0.077)
        for i in range(7):
            z = -1.31 + i * 0.32
            x = (0.424 + 0.139 * sin(0.01 + i * 0.552)) * s
            organic(
                [
                    (x * 0.61, 0.472, z, 0.033),
                    (x, 0.113, z + 0.066, 0.061),
                    (x * 0.933, -0.159, z + 0.229, 0.012),
                ],
                tangerine,
                6,
            )
            egg((x * 0.941, -0.18, z + 0.11), (0.039, 0.042, 0.066), aqua, 8, layer=dots)
        for j in range(3):
            organic(
                [
                    (s * 0.349, 0.221, -1.53 + j * 0.084, 0.017),
                    (s * 0.444, -0.06, -1.41 + j * 0.084, 0.025),
                    (s * 0.351, -0.303, -1.321 + j * 0.084, 0.013),
                ],
                deep,
                6,
            )
    for i in range(10):
        z = -0.94 + i * 0.194
        y = 1.42 - 0.073 * i + 0.49 * sin(i * 0.47)
        organic(
            [
                (0, 0.356, z, 0.063, 0.163),
                (0, y * 0.8, z + 0.342, 0.058, 0.17),
                (0, y, z + 0.604, 0.014, 0.056),
            ],
            lambda k, j: amber if k >= 3 else teal if i % 2 else deep,
            8,
        )
    for s in (-1, 1):
        name = "p" if s < 0 else "s"
        joint(name + "Shoulder", (s * 0.398, -0.117, -0.71), feather=0.3)
        airfoil(
            [
                (s * 0.31, -0.111, -0.69, 0.256, 0.123),
                (s * 0.759, -0.109, -0.49, 0.351, 0.071),
                (s * 1.268, -0.171, -0.121, 0.307, 0.06),
                (s * 1.647, -0.251, 0.44, 0.123, 0.046),
                (s * 1.796, -0.19, 0.913, 0.009, 0.009),
            ],
            lambda k, j: amber if k >= 6 else deep,
            -0.078,
        )
    joint("tail", (0, 0.073, 0.984), feather=0.43)
    organic(
        [
            (0, 0.079, 0.78, 0.407, 0.437),
            (0, 0.078, 1.46, 0.216, 0.284),
            (0, 0.064, 2.11, 0.151, 0.107),
            (0, 0.046, 2.363, 0.161, 0.127),
        ],
        coat(0x164665, teal, pearl, 14),
    )
    joint("fluke", (0, 0.067, 2.094), "tail", 0.26)
    for d in (-1, 1):
        organic(
            [
                (0, 0.046, 2.11, 0.207, 0.256),
                (0, d * 0.4, 2.398, 0.123, 0.229),
                (0, d * 0.941, 2.852, 0.079, 0.142),
                (0, d * 1.104, 3.123, 0.041, 0.064),
                (0, d * 1.421, 3.462, 0.011, 0.011),
            ],
            lambda i, j: tangerine if i > 5 else 0x17384A,
            10,
        )


def leviathan():
    species(4.77)
    body(
        [
            (-3.32, -0.064, 0.16, 0.064),
            (-3.28, -0.113, 0.51, 0.19),
            (-3.04, -0.03, 0.88, 0.486),
            (-2.47, 0.13, 1.05, 0.83),
            (-1.26, 0.097, 1.23, 1.012),
            (-0.26, 0.024, 1.14, 0.983),
            (0.734, 0.03, 0.812, 0.713),
            (1.32, 0.09, 0.55, 0.49),
            (1.71, 0.11, 0.287, 0.285),
        ],
        coat(indigo, teal, dove, 32),
        32,
    )
    organic(
        [
            (0, -0.25, -3.15, 0.56, 0.14),
            (0, -0.462, -2.85, 0.82, 0.227),
            (0, -0.582, -2.08, 0.88, 0.323),
            (0, -0.7, -1.25, 0.54, 0.136),
        ],
        ivory,
        17,
    )
    for s in (-1, 1):
        iris((s * 0.879, 0.077, -2.889), s, 0.085)
        for i in range(7):
            p = V((s * (0.86 + 0.054 * i), 0.23, -2.67 + 0.332 * i))
            organic(
                [
                    (*p, 0.043),
                    (*(p + V((s * 0.23, 0.166, 0.233))), 0.071),
                    (*(p + V((s * 0.131, 0.35, 0.446))), 0.014),
                ],
                aqua if i % 3 else pearl,
                8,
            )
        for i in range(4):
            tendon(
                (s * (0.22 + i * 0.103), -0.311, -3.16),
                (s * (0.36 + i * 0.126), -0.832, -1.71),
                0.026,
                0.031,
                deep,
                6,
            )
    for j in range(7):
        y = 0.836 - 0.042 * (j - 3) ** 2
        z = -2.43 + j * 0.626
        organic(
            [
                (0, y, z, 0.24, 0.3),
                (0, y + 0.54, z + 0.11, 0.214, 0.239),
                (0, y + 0.746 - 0.071 * abs(j - 4), z + 0.457, 0.078, 0.186),
                (0, y + 0.8, z + 0.79, 0.021, 0.024),
            ],
            mist if j % 2 else teal,
            10,
        )
    for s in (-1, 1):
        side = "p" if s < 0 else "s"
        joint(side + "Shoulder", (s * 0.91, -0.222, -0.71), feather=0.56)
        airfoil(
            [
                (s * 0.76, -0.24, -0.71, 0.625, 0.233),
                (s * 1.73, -0.477, -0.35, 0.652, 0.161),
                (s * 2.207, -0.677, 0.353, 0.39, 0.138),
                (s * 2.49, -0.741, 0.91, 0.032, 0.047),
            ],
            lambda i, j: pearl if i > 4 or j >= 6 else deep,
        )
    tailFin(True)


def browser(cat):
    species(1.26 if cat else 1.765)
    stripe = 0xC59058 if cat else 0x876140
    top = 0x622C27 if cat else 0x403230
    # The withers, abdomen, brisket and hip have separate cross sections.
    body(
        [
            (-1.29, 1.76, 0.186, 0.196),
            (-1.081, 1.745, 0.521, 0.561),
            (-0.754, 1.821, 0.706, 0.742),
            (-0.165, 1.843, 0.637, 0.68),
            (0.586, 1.76, 0.561, 0.53),
            (1.04, 1.81, 0.584, 0.61),
            (1.28, 1.827, 0.457, 0.494),
            (1.53, 1.876, 0.171, 0.24),
        ],
        coat(top, stripe, 0xBB9767),
    )
    for s in [-1, 1]:
        for i in range(13):
            z = -0.97 + i * 0.16
            x = (0.635 + 0.079 * cos(i * 0.421)) * s
            hair = amber if i % 4 == 0 else soot if cat else sand
            organic(
                [
                    (0, 2.41 - 0.083 * sin(i * 0.51), z, 0.052),
                    (x * 0.69, 2.31 - 0.046 * cos(i), z + 0.038, 0.069),
                    (x * 0.91, 1.893 + 0.2 * sin(i * 0.87), z + 0.103, 0.017),
                ],
                hair,
                6,
            )
        for i in range(14):
            z = -1.08 + 0.154 * i
            y = 1.378 + 0.071 * cos(i)
            x = (0.52 - 0.009 * i) * s
            organic(
                [
                    (x, y + 0.033, z, 0.09),
                    (x * 0.99, y - 0.142, z + 0.1, 0.061),
                    (x * 0.95, y - 0.24 - 0.111 * sin(i * 0.73), z + 0.135, 0.008),
                ],
                top,
                7,
            )
    # Dense crest along the spinal ridge.
    for j in range(14):
        h = 2.52 + 0.16 * cos(j * 0.31)
        z = -1.19 + 0.133 * j
        organic(
            [
                (0, h - 0.19, z, 0.14),
                (0, h + 0.094, z + 0.061, 0.151),
                (0, h + 0.21, z + 0.211, 0.068),
                (0, h + 0.25, z + 0.383, 0.01),
            ],
            sand if j % 4 == 0 else top,
            8,
        )
    joint("neck", (0, 1.978, -0.724), feather=0.53)
    y = 2.443 if cat else 3.038
    organic(
        [
            (0, 1.826, -0.86, 0.55, 0.516),
            (0, 2.23, -1.169, 0.48, 0.499),
            (0, y - 0.056, -1.524, 0.35, 0.376),
            (0, y, -1.744, 0.344, 0.312),
        ],
        top,
        17,
    )
    if not cat:
        for k in range(7):
            z = -1.204 - 0.077 * k
            organic(
                [
                    (0, 2.14 + 0.1 * k, z, 0.23),
                    (0, 1.76 + 0.083 * k, z - 0.361, 0.18),
                    (0, 1.32 + 0.079 * k, z - 0.57, 0.023),
                ],
                stripe,
                8,
            )
    joint("head", (0, y, -1.571), "neck", 0.288)
    egg((0, y, -1.86), (0.46, 0.436, 0.562), stripe, 18, 0.14)
    organic(
        [
            (0, y - 0.09, -1.81, 0.354, 0.28),
            (0, y - 0.172, -2.15, 0.356, 0.258),
            (0, y - 0.24, -2.442, 0.278, 0.165),
            (0, y - 0.25, -2.54, 0.159, 0.13),
        ],
        sand if not cat else amber,
        14,
    )
    egg((0, y - 0.231, -2.487), (0.226, 0.159, 0.163), coal, 14)
    for s in (-1, 1):
        iris((s * 0.376, y + 0.078, -2.067), s, 0.081)
        organic(
            [
                (s * 0.118, y + 0.11, -2.18, 0.077),
                (s * 0.34, y + 0.183, -2.117, 0.117),
                (s * 0.45, y + 0.156, -1.87, 0.045),
            ],
            top,
            9,
        )
        organic(
            [
                (s * 0.324, y + 0.21, -1.749, 0.126),
                (s * 0.602, y + 0.356, -1.66, 0.101, 0.153),
                (s * 0.85, y + 0.52, -1.513, 0.02),
            ],
            wine if cat else sand,
            10,
        )
        if cat:
            organic(
                [
                    (s * 0.292, y - 0.205, -2.261, 0.079),
                    (s * 0.264, y - 0.471, -2.29, 0.044),
                    (s * 0.261, y - 0.635, -2.315, 0.007),
                ],
                ivory,
                9,
            )
            for j in range(5):
                organic(
                    [
                        (s * 0.312, y - 0.127, -1.87 + j * 0.07, 0.087),
                        (s * 0.553, y - 0.312, -1.61 + j * 0.05, 0.107),
                        (s * 0.785, y - 0.541, -1.429 + j * 0.026, 0.014),
                    ],
                    top,
                    7,
                )
        else:
            organic(
                [
                    (s * 0.271, y + 0.25, -1.86, 0.133),
                    (s * 0.548, y + 0.551, -1.524, 0.152),
                    (s * 0.904, y + 0.825, -1.19, 0.117),
                    (s * 1.156, y + 1.132, -0.876, 0.096),
                    (s * 1.317, y + 1.423, -0.494, 0.058),
                    (s * 1.294, y + 1.66, -0.249, 0.01),
                ],
                lambda i, j: top if i < 3 else ivory,
                12,
            )
            for k in range(3):
                x = 0.53 + 0.319 * k
                z = -1.562 + 0.334 * k
                organic(
                    [
                        (s * x, y + 0.535 + 0.276 * k, z, 0.111),
                        (s * (x + 0.107), y + 0.893 + 0.212 * k, z - 0.173, 0.069),
                        (s * (x + 0.069), y + 1.142 + 0.217 * k, z - 0.584, 0.011),
                    ],
                    ivory,
                    10,
                )
    joint("tail", (0, 1.906, 1.258), feather=0.197)
    if cat:
        organic(
            [
                (0, 1.932, 1.21, 0.156),
                (0, 2.074, 1.778, 0.128),
                (0, 2.247, 2.468, 0.089),
                (0, 2.174, 3.092, 0.073),
                (0, 1.892, 3.688, 0.048),
            ],
            top,
            10,
        )
        egg((0, 1.911, 3.646), (0.128, 0.139, 0.232), amber)
    else:
        organic(
            [
                (0, 1.933, 1.17, 0.134),
                (0, 2.089, 1.626, 0.164),
                (0, 1.784, 2.134, 0.099),
                (0, 1.481, 2.306, 0.041),
            ],
            top,
            9,
        )
        egg((0, 1.54, 2.211), (0.143, 0.238, 0.169), coal)
    for side in (-1, 1):
        for aft in (False, True):
            x = side * (0.394 if aft else 0.421)
            tag = ("p" if side < 0 else "s") + ("Hind" if aft else "Fore")
            hip = (x, 1.87, 0.988 if aft else -0.824)
            knee = (x * 1.224, 0.989, 0.668 if aft else -0.649)
            heel = (x * 1.24, 0.466, 1.123 if aft else -0.856)
            foot = (x * 1.29, 0.108, 0.979 if aft else -0.959)
            joint(tag, hip, feather=0.38)
            organic(
                [hip + (0.29,), (x * 1.186, 1.523, 0.899 if aft else -0.86, 0.331, 0.343), knee + (0.156,)],
                stripe,
                12,
            )
            joint(tag + "Knee", knee, tag, 0.162)
            egg(knee, (0.164, 0.188, 0.201), top, 10)
            tendon(knee, heel, 0.152, 0.087, top)
            joint(tag + "Heel", heel, tag + "Knee", 0.093)
            tendon(heel, foot, 0.091, 0.142, coal)
            egg((foot[0], 0.137, foot[2] - 0.066), (0.168, 0.142, 0.233), soot, 10)
            if cat:
                for dx in [-0.092, 0, 0.092]:
                    tendon(
                        (foot[0] + dx, 0.138, foot[2] - 0.17),
                        (foot[0] + dx, 0.027, foot[2] - 0.342),
                        0.057,
                        0.006,
                        ivory,
                        6,
                    )


def bird():
    species(1.77)
    body(
        [
            (-1.831, 0.174, 0.034, 0.047),
            (-1.59, 0.196, 0.193, 0.186),
            (-1.372, 0.192, 0.281, 0.263),
            (-0.787, 0.108, 0.205, 0.2),
            (-0.246, 0.044, 0.462, 0.366),
            (0.654, 0.033, 0.354, 0.335),
            (1.496, 0.142, 0.096, 0.061),
        ],
        coat(deep, bark, ivory),
    )
    for s in [-1, 1]:
        iris((s * 0.231, 0.218, -1.471), s, 0.059)
        for i in range(4):
            tendon(
                (s * 0.12, 0.418, -1.348),
                (s * (0.117 + 0.05 * i), 0.736 + 0.025 * i, -0.77 - 0.103 * i),
                0.046,
                0.013,
                tangerine,
            )
    organic(
        [
            (0, 0.21, -1.71, 0.134),
            (0, 0.187, -1.94, 0.126, 0.073),
            (0, 0.114, -2.24, 0.054, 0.046),
            (0, 0.043, -2.29, 0.006),
        ],
        amber,
        10,
    )
    for s in [-1, 1]:
        tag = "p" if s < 0 else "s"
        joint(tag + "Shoulder", (s * 0.218, 0.123, -0.245), feather=0.195)
        airfoil(
            [
                (s * 0.207, 0.09, -0.168, 0.616, 0.172),
                (s * 0.66, 0.305, -0.301, 0.763, 0.187),
                (s * 1.396, 0.364, -0.484, 0.637, 0.141),
                (s * 2.141, 0.361, -0.477, 0.477, 0.109),
            ],
            lambda i, j: deep if j < 6 else ivory,
        )
        for i in range(7):
            x = 0.38 + i * 0.216
            airfoil(
                [
                    (s * x, 0.232, -0.092, 0.162, 0.081),
                    (s * (x + 0.16), 0.223, 0.452, 0.18, 0.061),
                    (s * (x + 0.616), 0.092, 1.47 - i * 0.081, 0.024, 0.019),
                ],
                sand if i % 4 else amber,
                -0.047,
                8,
            )
        joint(tag + "Tip", (s * 1.931, 0.345, -0.53), tag + "Shoulder", 0.346)
        airfoil(
            [
                (s * 1.857, 0.317, -0.501, 0.53, 0.101),
                (s * 2.511, 0.219, -0.488, 0.56, 0.109),
                (s * 3.055, 0.332, -0.092, 0.384, 0.087),
                (s * 3.316, 0.459, 0.174, 0.033, 0.046),
            ],
            teal,
            0.041,
        )
        for i in range(10):
            x = 1.859 + i * 0.119
            airfoil(
                [
                    (s * x, 0.286, -0.536, 0.179, 0.072),
                    (s * (x + 0.51), 0.244, 0.223, 0.214, 0.065),
                    (s * (x + 1.39), 0.111 + i * 0.061, 1.689 - i * 0.171, 0.037, 0.034),
                ],
                soot if i % 4 else amber,
                0.033,
                8,
            )
    joint("tail", (0, 0.1, 0.996), feather=0.277)
    for i in range(-3, 4):
        airfoil(
            [
                (i * 0.044, 0.148, 1.037, 0.216, 0.061),
                (i * 0.193, 0.156, 1.734, 0.358, 0.045),
                (i * 0.293, 0.241, 2.53 - 0.11 * abs(i), 0.058, 0.015),
            ],
            ivory if abs(i) == 2 else deep,
            0,
            8,
        )


def bake(path):
    scene = bpy.context.scene
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    ray()
    scythe()
    leviathan()
    browser(False)
    browser(True)
    bird()
    for b in batches:
        if not b.faces:
            del parts[b.name]
            continue
        b.create()
        mesh = b.obj.data
        edit = bmesh.new()
        edit.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(edit, faces=edit.faces[:])
        for f in edit.faces:
            f.smooth = True
        edit.to_mesh(mesh)
        edit.free()
        mesh.update()
    bpy.context.view_layer.update()
    path.mkdir(exist_ok=True, parents=True)
    count = export(scene, path / "tidekin.bin", 0, True, parts)
    data = {"triangles": count, "animals": animals, "parts": list(parts.values())}
    (path / "tidekin.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print("Jointed wildlife", count, "triangles", len(parts), "layers")


if __name__ == "__main__":
    bake(Path(sys.argv[sys.argv.index("--") + 1]))
