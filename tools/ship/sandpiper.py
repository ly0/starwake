"""Articulated coastal lander. Blender 5 in background mode.
blender -b --factory-startup -P tools/ship/sandpiper.py -- web/media/descent
Units are 3.2 metres, with +Y up, +Z aft. Moving subassemblies have named
index ranges and pivots in the same space as static hull geometry.
"""

import json
import sys
from math import cos, sin, pi, copysign
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector as V

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from shipworks import Batch, AX, AY, AZ
from shipyard import export

chalk = 0xE9E1CD
pale = 0xB0B7B0
gray = 0x829498
titanium = 0x505F68
slate = 0x374753
carbon = 0x192433
black = 0x0D1520
oxide = 0xA13D19
rescue = 0xED6924
ochre = 0xFFA63E
brass = 0xA67D54
glass = 0x123348
signal = 0x76ECFF
blue = 0x159FDB
amber = 0xFF9336
star = 0xDCFAFF
groups = {}
rig = {}


def switch(name, pivot=(0, 0, 0), motion="fixed"):
    global solid, trim, soft, lit
    rig[name] = dict(pivot=list(pivot), motion=motion)
    solid = Batch("01 " + name, 0.018)
    trim = Batch("02 " + name, 0.006)
    soft = Batch("03 " + name)
    lit = Batch("10 " + name, 0, True)
    for b in (solid, trim, soft, lit):
        groups[b.name] = dict(group=name)


def signpow(x, n):
    return copysign(abs(x) ** n, x)


def loop(p, a, b, profile, angle=0):
    return [
        V(p) + a * (x * cos(angle) - y * sin(angle)) + b * (x * sin(angle) + y * cos(angle))
        for x, y in profile
    ]


def section(n, f=1, phase=0):
    return [
        (signpow(cos(2 * pi * i / n + phase), f), signpow(sin(2 * pi * i / n + phase), f)) for i in range(n)
    ]


def loft(rows, colors, layer=None, cap=True):
    layer = soft if layer is None else layer
    n = len(rows[0])
    faces = []
    cols = []
    for j in range(1, len(rows)):
        for i in range(n):
            t = j * n + i
            v = j * n + (i + 1) % n
            faces.append((t - n, v - n, v, t))
            cols.append(colors(j - 1, i) if callable(colors) else colors)
    if cap:
        faces.extend([tuple(reversed(range(n))), tuple(range((len(rows) - 1) * n, len(rows) * n))])
        cols.extend([cols[0], cols[-1]])
    layer.shape([p for row in rows for p in row], faces, 0)
    layer.mats[-len(cols) :] = cols


def hull(stations, color, n=32, power=0.66, layer=None):
    profile = section(n, power)
    loft([loop((x, y, z), AX * rx, AY * ry, profile) for z, x, y, rx, ry in stations], color, layer)


def wing(s, stations, color):
    # Chord stations and a cambered, finite-thickness trailing edge.
    contour = [
        (-1, 0),
        (-0.96, 0.36),
        (-0.74, 0.87),
        (-0.25, 1),
        (0.16, 0.91),
        (0.84, 0.32),
        (1, 0.09),
        (0.99, -0.31),
        (0.19, -0.8),
        (-0.55, -0.81),
        (-0.91, -0.58),
    ]
    loft([loop((s * x, y, z), AZ * d, AY * t, contour) for x, y, z, d, t in stations], color)


def revolve(p, axis, shape, col, n=32, layer=None, arc=(0, 2 * pi)):
    # Each section of a surface of revolution has its own paint.
    layer = soft if layer is None else layer
    a = axis.normalized()
    b = AX if abs(a.x) < 0.95 else AY
    u = a.cross(b).normalized()
    v = a.cross(u)
    center = V(p)
    start, end = arc
    rows = []
    for j in range(n + 1):
        theta = start + (end - start) * j / n
        side = u * cos(theta) + v * sin(theta)
        rows.append([center + a * h + side * r for h, r in shape])
    colors = col if isinstance(col, int) else lambda step, i: col[i % len(col)]
    loft(rows, colors, layer, cap=end - start < 2 * pi - 0.0001)


def ferrule(p, a, r, d, t, col, layer=None, n=32, arc=(0, 2 * pi)):
    revolve(p, a, [(-0.5 * d, r - t), (-0.5 * d, r), (0.5 * d, r), (0.5 * d, r - t)], col, n, layer, arc)


def rod(p, q, r, col, n=10, layer=None):
    p, q = V(p), V(q)
    a = (q - p).normalized()
    u = a.cross(AY if abs(a.y) < 0.9 else AZ).normalized() * r
    v = a.cross(u)
    circle = section(n)
    loft([loop(c, u, v, circle) for c in [p, q]], col, layer)


def shell():
    # Raised flight deck over a one-piece belly. The back steps down
    # between the two hot exhausts to clear the cargo ramp.
    switch("pressureHull")
    hull(
        [
            (-5.06, 0, -0.15, 0.43, 0.175),
            (-4.89, 0, -0.12, 0.74, 0.34),
            (-4.12, 0, -0.075, 1.10, 0.53),
            (-3.24, 0, 0.0, 1.34, 0.74),
            (-1.52, 0, 0.045, 1.56, 0.96),
            (0.15, 0, 0.025, 1.68, 0.99),
            (1.69, 0, -0.065, 1.63, 0.91),
            (3.11, 0, -0.21, 1.46, 0.81),
            (3.74, 0, -0.24, 1.16, 0.74),
            (4.17, 0, -0.24, 0.90, 0.57),
            (4.34, 0, -0.285, 0.77, 0.49),
        ],
        lambda j, i: (
            [oxide, rescue, chalk, chalk, pale, chalk, chalk, gray, titanium, slate][j]
            if i < 16
            else carbon
            if 18 <= i <= 29
            else titanium
        ),
        32,
        0.61,
    )
    hull(
        [
            (-4.88, 0, -0.23, 0.65, 0.21),
            (-4.54, 0, -0.33, 0.89, 0.20),
            (-2.79, 0, -0.48, 1.30, 0.33),
            (-0.6, 0, -0.6, 1.5, 0.41),
            (2.0, 0, -0.60, 1.42, 0.47),
            (4.03, 0, -0.52, 0.99, 0.39),
            (4.33, 0, -0.45, 0.78, 0.325),
        ],
        lambda j, i: slate if j % 2 else titanium,
        28,
        0.6,
    )
    hull(
        [
            (-4.69, 0, 0.10, 0.65, 0.23),
            (-3.78, 0, 0.27, 1.1, 0.43),
            (-2.90, 0, 0.40, 1.125, 0.755),
            (-2.27, 0, 0.57, 1.08, 0.788),
            (-1.40, 0, 0.65, 0.94, 0.74),
            (-0.77, 0, 0.71, 0.89, 0.58),
            (0.19, 0, 0.686, 0.67, 0.43),
        ],
        lambda j, i: black if j == 1 else glass if j in (0, 2, 3) else slate,
        24,
        0.59,
    )
    hull(
        [
            (-2.47, 0, 1.16, 0.29, 0.153),
            (-2.11, 0, 1.236, 0.72, 0.183),
            (-1.64, 0, 1.14, 0.88, 0.29),
            (-1.28, 0, 1.055, 0.94, 0.345),
            (-0.27, 0, 0.84, 0.92, 0.39),
            (1.9, 0, 0.68, 0.63, 0.328),
            (2.54, 0, 0.62, 0.39, 0.238),
        ],
        lambda j, i: rescue if j in (0, 4) else chalk if i < 14 else gray,
        28,
        0.74,
    )
    hull(
        [
            (-0.9, 0, 0.84, 0.46, 0.46),
            (0.24, 0, 1, 0.46, 0.27),
            (0.78, 0, 1, 0.45, 0.265),
            (2.1, 0, 0.91, 0.335, 0.23),
            (2.85, 0, 0.75, 0.29, 0.189),
            (4.2, 0, 0.32, 0.24, 0.114),
        ],
        titanium,
        20,
        0.47,
    )
    # Top instrument bay with vents, raised cable spine and optical mast.
    for k in range(15):
        z = -0.72 + k * 0.18
        h = 1.33 - 0.073 * (z + 0.72)
        trim.block(black, (0, h, z), (0.59 - 0.012 * k, 0.083, 0.125))
        trim.block(gray, (0, h + 0.045, z + 0.044), (0.55 - 0.012 * k, 0.058, 0.027))
    for s in [-1, 1]:
        trim.beam(pale, (s * 0.089, 0.257, -4.81), (s * 0.069, 1.34, -2.4), 0.082, 0.071)
        trim.beam(gray, (s * 0.53, 0.291, -4.49), (s * 0.784, 1.285, -2.285), 0.076, 0.078)
        trim.beam(slate, (s * 1.105, 0.27, -3.65), (s * 0.86, 1.21, -1.89), 0.096)
        trim.beam(titanium, (s * 0.855, 1.233, -1.92), (s * 1.06, 0.60, -1.13), 0.116)
        trim.beam(black, (s * 1.03, 0.367, -3.92), (s * 1.16, 0.65, -2.22), 0.122)
        trim.beam(chalk, (s * 1.066, 0.305, -3.92), (s * 1.19, 0.581, -2.24), 0.079)
        trim.beam(rescue, (s * 0.362, 1.326, -0.81), (s * 0.282, 1.147, 1.9), 0.052)
        rod((s * 0.28, 1.17, 1.68), (s * 0.28, 1.84, 2.02), 0.029, carbon)
        rod((s * 0.28, 1.78, 2), (s * 0.28, 1.86, 2.03), 0.035, amber, 8, lit)
        rod((s * 0.26, 1.18, 1.60), (s * 0.26, 1.48, 1.638), 0.062, titanium)
        # Side cheeks and a flush cabin door between the wing roots.
        hull(
            [
                (-4.96, s * 0.516, -0.15, 0.19, 0.205),
                (-4.57, s * 0.921, -0.168, 0.294, 0.286),
                (-3.2, s * 1.27, -0.08, 0.34, 0.35),
                (-2.37, s * 1.37, -0.05, 0.37, 0.37),
                (-1.46, s * 1.57, 0.012, 0.30, 0.36),
                (1.12, s * 1.57, -0.147, 0.292, 0.256),
            ],
            lambda j, i: rescue if j in [0, 3] else (pale if i < 10 else slate),
            20,
            0.55,
        )
        hull(
            [
                (-4.0, s * 1.1, -0.09, 0.08, 0.13),
                (-3.93, s * 1.39, -0.067, 0.121, 0.168),
                (-2.51, s * 1.8, 0.0, 0.14, 0.27),
                (-2.26, s * 1.71, 0.03, 0.15, 0.273),
            ],
            slate,
            16,
            0.53,
        )
        lit.beam(star, (s * 1.408, 0.006, -3.94), (s * 1.42, 0.059, -3.918), 0.16, 0.116)
        for k in range(8):
            z = -3.66 + k * 0.129
            trim.beam(
                black,
                (s * (1.536 + k * 0.031), 0.116, z),
                (s * (1.521 + k * 0.031), -0.158, z - 0.05),
                0.035,
                0.064,
            )
        for k in range(4):
            solid.block(black, (s * 1.577, 0.426, -0.57 + 0.361 * k), (0.12, 0.258, 0.327))
            trim.block(glass, (s * 1.644, 0.423, -0.57 + 0.361 * k), (0.026, 0.187, 0.294))
            lit.block(signal, (s * 1.659, 0.375, -0.57 + 0.361 * k), (0.019, 0.014, 0.174))
        trim.block(black, (s * 1.797, -0.111, -0.087), (0.098, 0.64, 1.44))
        solid.block(ochre, (s * 1.833, -0.105, -0.086), (0.082, 0.606, 1.387))
        for k in [-1, 1]:
            trim.block(oxide, (s * 1.866, -0.105, -0.086 + k * 0.32), (0.04, 0.34, 0.563))
            trim.block(pale, (s * 1.892, -0.115, -0.08 + k * 0.32), (0.03, 0.117, 0.38))
        trim.beam(titanium, (s * 1.58, -0.597, -0.86), (s * 1.58, -0.58, 0.83), 0.113)
    # Stern cargo door and removable pressure seal.
    for x in [-0.713, 0.713]:
        trim.block(titanium, (x, -0.274, 4.359), (0.095, 0.88, 0.128))
        lit.block(amber, (x, 0.098, 4.431), (0.071, 0.126, 0.025))
        lit.block(star, (x, -0.588, 4.431), (0.058, 0.077, 0.025))
    trim.block(black, (0, -0.311, 4.367), (1.357, 0.835, 0.119))
    trim.block(slate, (0, -0.305, 4.416), (1.215, 0.756, 0.113))
    for k in range(7):
        y = -0.603 + 0.094 * k
        trim.block(gray if k % 3 else pale, (0, y, 4.475), (1.192, 0.071, 0.044))
    trim.block(oxide, (0, -0.288, 4.489), (0.337, 0.662, 0.054))
    trim.block(chalk, (0, -0.354, 4.52), (0.292, 0.241, 0.013))
    trim.block(black, (0, 0.156, 4.312), (1.35, 0.131, 0.16))
    lit.block(star, (0, 0.152, 4.399), (0.942, 0.044, 0.018))
    for s in [-1, 1]:
        for j in range(6):
            trim.beam(
                ochre,
                (s * (0.605 - 0.026 * j), 0.024, 4.514),
                (s * (0.583 - 0.026 * j), -0.042, 4.521),
                0.018,
            )
        for j in range(5):
            y = -0.643 + j * 0.157
            trim.block(slate, (s * 0.608, y, 4.518), (0.108, 0.031, 0.049))
        trim.block(titanium, (s * 0.737, -0.114, 4.425), (0.069, 0.28, 0.062))
        lit.block(amber, (s * 0.739, -0.108, 4.462), (0.026, 0.15, 0.06))
        trim.beam(slate, (s * 0.067, -0.244, 4.544), (s * 0.133, -0.435, 4.543), 0.024)
    trim.block(titanium, (0, -0.514, 4.547), (0.227, 0.054, 0.034))


def flight_motors(s):
    x = s * 1.37
    # Two aft expansion bells in layered fairings. Exhaust louvers,
    # insulators, actuators and erosion shields stay distinct at close range.
    y = 0.375
    hull(
        [
            (-1.55, x, 0.47, 0.14, 0.15),
            (-0.61, x, 0.49, 0.427, 0.519),
            (0.37, x, 0.513, 0.607, 0.65),
            (1.26, x, 0.477, 0.838, 0.788),
            (1.84, x, 0.451, 0.865, 0.795),
            (2.03, x, 0.45, 0.869, 0.805),
            (3.05, x, 0.39, 0.829, 0.796),
            (3.52, x, y, 0.794, 0.728),
            (4.26, x, y, 0.714, 0.714),
        ],
        lambda j, i: rescue if j == 4 else (chalk if i < 15 else titanium) if j in (1, 2, 3, 5) else slate,
        32,
        0.77,
    )
    for k in range(3):
        c = (x, 0.37, 2.13 + 0.36 * k)
        ferrule(c, AZ, 0.813, 0.053, 0.065, slate, n=28)
    for k in range(4):
        z = 0.06 + k * 0.223
        trim.beam(slate, (x - 0.28, 1.126 + k * 0.036, z), (x + 0.28, 1.126 + k * 0.036, z), 0.039, 0.088)
    c = V((x, y, 4.0))
    revolve(
        c,
        AZ,
        [
            (-0.54, 0.55),
            (-0.51, 0.766),
            (-0.42, 0.814),
            (-0.31, 0.818),
            (-0.28, 0.747),
            (-0.04, 0.736),
            (0.0, 0.79),
            (0.113, 0.794),
            (0.164, 0.708),
            (0.284, 0.691),
            (0.42, 0.704),
            (0.517, 0.691),
            (0.524, 0.56),
            (0.368, 0.493),
            (0.305, 0.432),
            (0.205, 0.421),
            (0.106, 0.277),
            (0.067, 0.162),
        ],
        [
            titanium,
            pale,
            gray,
            slate,
            black,
            titanium,
            brass,
            carbon,
            slate,
            black,
            titanium,
            gray,
            carbon,
            blue,
            carbon,
            blue,
            slate,
            black,
        ],
        40,
    )
    for j in range(18):
        theta = 2 * pi * j / 18
        arc = (theta + 0.017, theta + 0.32)
        revolve(
            c,
            AZ,
            [(0.249, 0.658), (0.255, 0.736), (0.54, 0.776), (0.595, 0.751), (0.60, 0.589), (0.511, 0.571)],
            [oxide, titanium if j % 3 else gray, pale, titanium, carbon, slate],
            3,
            arc=arc,
        )
        ferrule(c + AZ * 0.133, AZ, 0.747, 0.161, 0.061, brass if j % 3 else chalk, n=3, arc=arc)
        direction = AX * cos(theta) + AY * sin(theta)
        rod(c + direction * 0.746 + AZ * 0.214, c + direction * 0.754 + AZ * 0.399, 0.024, carbon, 7)
        if j % 3 != 2:
            ferrule(c + AZ * 0.265, AZ, 0.438, 0.072, 0.075, signal, lit, 3, arc)
    ferrule(c + AZ * 0.318, AZ, 0.48, 0.055, 0.092, blue, lit)
    ferrule(c + AZ * 0.291, AZ, 0.285, 0.103, 0.25, star, lit)
    rod(c + AZ * 0.128, c + AZ * 0.359, 0.107, signal, 24, lit)
    for j in range(3):
        arc = (0.26 + j * 2.094, 1.61 + j * 2.094)
        ferrule(c + AZ * 0.012, AZ, 0.805, 0.058, 0.049, signal, lit, 11, arc)
    for j in range(12):
        theta = -0.02 + j * 0.278
        direction = AX * cos(theta) + AY * sin(theta)
        rod(c + direction * 0.775 - AZ * 0.721, c + direction * 0.816 - AZ * 0.016, 0.029, slate)
    # Landing lights high above the door.
    for j in range(3):
        trim.block(slate, (s * 0.573, 0.582 + 0.114 * j, 3.768 - j * 0.25), (0.332, 0.131, 0.266))
        lit.block(
            amber if j == 0 else signal, (s * 0.573, 0.593 + 0.114 * j, 3.922 - j * 0.25), (0.16, 0.04, 0.013)
        )
    # Folded dorsal cowling and a pair of tail stabilisers.
    for k in range(7):
        t = 1.226 + 0.299 * k
        trim.block(titanium, (x, 1.254 - 0.027 * k, t), (0.641, 0.078, 0.282))
        trim.block(gray, (x, 1.302 - 0.027 * k, t - 0.064), (0.612, 0.037, 0.08))
    tail = [
        (1.485, 1.01, 1.83, 1.36, 0.097),
        (1.845, 1.351, 2.83, 1.43, 0.084),
        (2.168, 2.32, 4.011, 0.606, 0.066),
        (2.216, 2.458, 4.15, 0.435, 0.044),
    ]
    rows = [loop((s * a, y, z), AZ * d, AX * t, section(10, 0.43)) for a, y, z, d, t in tail]
    loft(rows, lambda j, i: [slate, chalk, rescue][j])
    trim.beam(oxide, (s * 1.937, 1.591, 3.36), (s * 2.163, 2.296, 4.374), 0.041, 0.22)
    trim.beam(carbon, (s * 1.959, 1.587, 2.133), (s * 2.196, 2.368, 3.671), 0.071)
    lit.beam(amber, (s * 2.204, 2.451, 4.01), (s * 2.224, 2.471, 4.384), 0.049)

    # Die-cut identification and high-visibility rescue stripe on both
    # faces of each stabiliser. The stencil follows the canted rudder.
    for face in [-1, 1]:

        def foil(u, v):
            return V(
                (
                    s * (1.845 + 0.323 * v + 0.081 * face),
                    1.351 + 0.969 * v,
                    2.83 + 1.181 * v + u * (1.43 - 0.824 * v),
                )
            )

        def dash(u, v, k, h, w, col):
            trim.beam(col, foil(u, v), foil(k, h), w, 0.012 if u == k else w)

        dash(-0.805, 0.08, -0.78, 0.91, 0.052, oxide)
        dash(-0.76, 0.08, -0.737, 0.91, 0.028, rescue)
        dash(0.626, 0.026, 0.645, 0.977, 0.022, slate)
        dash(0.695, 0.25, 0.716, 0.83, 0.049, titanium)
        dash(-0.41, 0.851, 0.44, 0.851, 0.034, slate)
        for j, mask in enumerate([0b1011011, 0b1111101]):
            for bit, (x0, y0, x1, y1) in enumerate(
                [
                    (0, 2, 1, 2),
                    (1, 2, 1, 1),
                    (1, 1, 1, 0),
                    (1, 0, 0, 0),
                    (0, 0, 0, 1),
                    (0, 1, 0, 2),
                    (0, 1, 1, 1),
                ]
            ):
                if mask & (1 << bit):
                    a = -0.37 + j * 0.382
                    trim.beam(
                        carbon,
                        foil(-s * face * (a + x0 * 0.267), 0.264 + y0 * 0.232),
                        foil(-s * face * (a + x1 * 0.267), 0.264 + y1 * 0.232),
                        0.047,
                    )
        for j in range(4):
            dash(-0.565 + 0.12 * j, 0.14, -0.535 + 0.12 * j, 0.184, 0.025, titanium)
    for j in range(4):
        rod(
            (s * 0.693, 0.233 + j * 0.019, 3.697 - j * 0.19),
            (s * 0.908, 0.279 + j * 0.079, 4.179 - j * 0.063),
            0.031,
            brass,
        )
    # Exhaust control rods over the after flight deck.
    for j in range(3):
        u = V((s * 0.348, 0.009, 0)).normalized() * ((j - 1) * 0.116)
        a = V((s * 0.602, 0.828, 2.273)) + u
        b = V((s * 0.557, 0.602, 3.349)) + u
        rod(a, b, 0.042, carbon if j == 1 else gray)
        rod(b, b.lerp(a, 0.263), 0.051, brass)


def arms(s):
    # Four independent tilt nacelles. The front plane ends before the
    # bearing, the rear plane wraps round the swept volume of its motor.
    wing(
        s,
        [
            (1.04, 0.09, -2.45, 1.02, 0.42),
            (1.52, 0.25, -2.32, 0.99, 0.346),
            (1.875, 0.31, -2.251, 0.684, 0.21),
            (2.158, 0.296, -2.275, 0.497, 0.135),
        ],
        lambda j, i: [rescue, chalk, pale][j] if i < 6 else slate,
    )
    wing(s, [(1.18, -0.107, -1.89, 1.19, 0.231), (2.094, 0.139, -2.223, 0.385, 0.097)], slate)
    wing(
        s,
        [
            (1.2, 0.213, 0.812, 2.12, 0.499),
            (1.855, 0.228, 0.968, 2.026, 0.387),
            (2.319, 0.315, 1.20, 1.798, 0.313),
            (2.594, 0.467, 1.667, 1.506, 0.236),
            (2.773, 0.532, 1.934, 1.423, 0.116),
        ],
        lambda j, i: [slate, titanium, chalk, gray][j] if i < 6 else slate if i < 9 else carbon,
    )
    wing(s, [(1.47, -0.28, 1.037, 1.54, 0.257), (2.717, 0.14, 1.93, 1.006, 0.096)], titanium)
    wing(
        s,
        [
            (1.989, 0.303, 3.04, 0.718, 0.17),
            (2.52, 0.37, 3.209, 0.598, 0.141),
            (2.945, 0.456, 3.40, 0.449, 0.123),
            (3.56, 0.552, 3.508, 0.498, 0.119),
            (4.195, 0.56, 3.612, 0.536, 0.109),
            (4.32, 0.598, 3.626, 0.551, 0.084),
            (4.89, 0.692, 3.725, 0.477, 0.08),
            (5.18, 0.972, 3.99, 0.38, 0.062),
            (5.355, 1.139, 4.248, 0.311, 0.056),
        ],
        lambda j, i: [pale, chalk, chalk, slate, oxide, rescue, chalk, titanium][j] if i < 6 else slate,
    )
    wing(
        s,
        [
            (2.8, 0.397, 3.916, 0.111, 0.056),
            (3.923, 0.47, 4.013, 0.223, 0.046),
            (4.71, 0.547, 4.064, 0.203, 0.022),
        ],
        carbon,
    )
    for k in range(4):
        trim.beam(
            carbon,
            (s * (2.24 + 0.097 * k), 0.602 + 0.014 * k, 0.174 + 0.12 * k),
            (s * (2.29 + 0.097 * k), 0.644 + 0.019 * k, 1.211 + 0.116 * k),
            0.029,
            0.064,
        )
    for k in range(4):
        trim.beam(
            slate,
            (s * (2.215 + 0.393 * k), 0.34 + 0.051 * k, 2.99 + 0.098 * k),
            (s * (2.289 + 0.398 * k), 0.381 + 0.051 * k, 3.826 + 0.075 * k),
            0.073,
        )
    rod((s * 5.323, 1.11, 3.868), (s * 5.323, 1.11, 4.687), 0.066, slate)
    lit.beam(0xFF322B if s < 0 else 0x58FFA2, (s * 5.346, 1.13, 4.044), (s * 5.342, 1.13, 4.487), 0.059)
    # Outboard stabiliser has a torque strut to the outer race.
    anchor = V((s * 4.677, 0.533, 1.654))
    rod(anchor, (s * 4.804, 0.656, 3.785), 0.099, carbon, 18)
    rod(anchor, (s * 4.295, 0.528, 1.654), 0.16, titanium, 18)
    ferrule(anchor, AX, 0.226, 0.085, 0.083, gray, n=18)
    for j in range(6):
        rod(
            (s * (4.677 + j * 0.019), 0.541 + j * 0.017, 1.815 + j * 0.24),
            (s * (4.69 + j * 0.019), 0.558 + j * 0.017, 1.924 + j * 0.24),
            0.114,
            gray if j != 4 else rescue,
            14,
        )
    lit.block(star, (s * 4.682, 0.563, 1.527), (0.117, 0.06, 0.048))
    for front in [True, False]:
        x, y, z, r = pod(s, front)
        ct = V((x, y, z))
        rod(ct - s * AX * 1.176, ct, 0.234, carbon)
        ferrule(ct - s * AX * r, AX, 0.338, 0.216, 0.098, brass, trim, 20)
        for ahead in [-1, 1]:
            rod(
                ct - s * AX * 1.01 + AZ * (ahead * 0.422),
                ct - s * AX * r + AZ * (ahead * 0.306),
                0.083,
                titanium,
            )
        trim.beam(oxide, ct - s * AX * (r + 0.354), ct - s * AX * (r + 0.029), 0.19)
        trim.beam(rescue, ct - s * AX * (r + 0.31) - AZ * 0.119, ct - s * AX * r - AZ * 0.119, 0.066)


def pod(s, front):
    return (s * 2.856, 0.277, -2.364, 0.606) if front else (s * 3.722, 0.527, 1.654, 0.825)


def turbines(s, front):
    x, y, z, r = pod(s, front)
    c = V((x, y, z))
    name = ("lead" if front else "tail") + ("L" if s < 0 else "R")
    switch(name, c, "tilt")

    def at(t):
        return c + AZ * (t * r)

    def bell(profile, palette, n=36, layer=None, arc=(0, 2 * pi)):
        revolve(c, AZ, [(h * r, r * k) for h, k in profile], palette, n, layer, arc)

    bell(
        [
            (-1.014, 0.761),
            (-0.953, 0.89),
            (-0.741, 0.982),
            (-0.346, 1.016),
            (0.291, 0.997),
            (0.64, 0.889),
            (0.788, 0.873),
            (0.879, 0.819),
            (0.893, 0.69),
            (0.771, 0.635),
            (0.617, 0.61),
            (0.434, 0.513),
            (-0.269, 0.52),
            (-0.58, 0.616),
            (-0.892, 0.64),
            (-1.017, 0.712),
        ],
        [
            slate,
            rescue,
            chalk,
            gray,
            chalk,
            slate,
            carbon,
            pale,
            slate,
            black,
            titanium,
            black,
            slate,
            black,
            titanium,
            gray,
        ],
    )
    for j in range(12):
        phi = j * 2 * pi / 12
        arc = (phi + 0.011, phi + 0.511)
        bell(
            [(-0.748, 0.976), (-0.675, 1.026), (-0.29, 1.055), (0.11, 1.034), (0.24, 0.987)],
            [gray, chalk if j not in (0, 1, 5, 10, 11) else rescue, titanium, slate, black],
            4,
            arc=arc,
        )
        bell(
            [(0.378, 0.923), (0.41, 0.973), (0.661, 0.952), (0.882, 0.929), (0.96, 0.85), (0.947, 0.738)],
            [slate, rescue if (j // 2) % 2 else chalk, pale, gray, carbon, black],
            4,
            arc=arc,
        )
        bell(
            [(0.475, 0.966), (0.49, 0.985), (0.819, 0.954), (0.836, 0.935)],
            slate,
            2,
            arc=(phi + 0.175, phi + 0.324),
        )
        bell(
            [(0.78, 0.613), (0.784, 0.646), (0.814, 0.66), (0.818, 0.621)],
            signal,
            2,
            lit,
            (phi + 0.015, phi + 0.47),
        )
    bell([(0.639, 0.521), (0.701, 0.561), (0.743, 0.523), (0.741, 0.488)], blue, 32, lit)
    rod(at(0.212), at(0.50), 0.488 * r, signal, 32, lit)
    rod(at(0.46), at(0.566), 0.354 * r, star, 28, lit)
    for side in (-1, 1):
        sidec = c + AX * side * r
        rod(sidec - AX * side * 0.11, sidec + AX * side * 0.087, r * 0.337, slate, 20)
        ferrule(sidec + AX * side * 0.081, AX, 0.279 * r, 0.074, r * 0.081, pale, n=20)
        rod(sidec, sidec + AX * side * 0.13, r * 0.119, amber, 13, lit)
    switch(name + "Disk", c, "rotor")
    rod(at(-1.047), at(-0.65), 0.158 * r, gray, 20)
    rod(at(-1.091), at(-1.03), 0.111 * r, black, 20)
    for j in range(13):
        phi = j * 2 * pi / 13
        u = AX * cos(phi) + AY * sin(phi)
        v = AX * sin(phi) - AY * cos(phi)
        loft(
            [
                loop(at(-0.883) + u * (0.119 * r), v * (r * 0.041), AZ * (r * 0.022), section(6, 0.63)),
                loop(
                    at(-0.771) + u * (0.576 * r) + v * (0.149 * r),
                    v * (r * 0.13),
                    AZ * (r * 0.028),
                    section(6, 0.63),
                ),
            ],
            titanium if j % 2 else gray,
        )


def skids(s, front):
    x, y, z = (1.064, -0.537, -2.354) if front else (1.467, -0.542, 2.106)
    pivot = V((s * x, y, z))
    cx = s * (x + 0.348)
    heel = V((cx, -1.84, z))
    # Each oleo slides into a reinforced sleeve attached to the keel.
    switch(("noseLeg" if front else "mainLeg") + ("L" if s < 0 else "R"), pivot, "gear")
    for j in [-1, 1]:
        a = pivot + AZ * (j * 0.32)
        b = heel + AZ * (j * 0.18)
        mid = a.lerp(b, 0.57)
        rod(a, b, 0.068, pale, 12)
        rod(a, mid, 0.121, slate, 16)
        rod(mid, mid.lerp(a, 0.26), 0.138, ochre, 16)
        rod(mid.lerp(a, 0.5), mid.lerp(a, 0.67), 0.142, titanium, 16)
        rod(b, b.lerp(a, 0.15), 0.098, slate, 16)
        trim.beam(gray, a - s * 0.15 * AX, b + AX * s * 0.025, 0.049)
    trim.beam(titanium, pivot + AZ * 0.37, heel - AZ * 0.193, 0.069)
    for k in range(4):
        a = heel + AZ * (0.16 * k - 0.24)
        trim.block(titanium, (cx, -1.955, a.z), (0.49, 0.1, 0.161))
    solid.block(carbon, (cx, -2.016, z), (0.548, 0.11, 0.867))
    solid.block(gray, (cx, -1.867, z), (0.547, 0.103, 0.884))
    trim.block(oxide, (cx, -1.783, z), (0.385, 0.103, 0.663))
    for j in [-1, 1]:
        trim.beam(titanium, heel + AZ * (0.4 * j), heel + AZ * (0.636 * j) + AY * 0.103, 0.071, 0.372)
        lit.block(amber, (cx + s * 0.276, -1.91, z + 0.31 * j), (0.012, 0.056, 0.104))
    rod(heel - AX * 0.337, heel + AX * 0.337, 0.108, carbon, 14)
    rod(heel + AX * (s * 0.326), heel + AX * (s * 0.351), 0.074, pale, 16)


def bake(path):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    shell()
    for s in [-1, 1]:
        arms(s)
        flight_motors(s)
    for s in [-1, 1]:
        for h in [True, False]:
            turbines(s, h)
            skids(s, h)
    from shipworks import batches

    for b in batches:
        if not b.faces:
            del groups[b.name]
            continue
        b.create()
        mesh = b.obj.data
        edit = bmesh.new()
        edit.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(edit, faces=edit.faces[:])
        if b.name.startswith("03"):
            for f in edit.faces:
                f.smooth = True
            for e in edit.edges:
                e.smooth = e.is_manifold and e.calc_face_angle() < 0.54
        edit.to_mesh(mesh)
        edit.free()
        mesh.update()
    bpy.context.view_layer.update()
    path.mkdir(exist_ok=True, parents=True)
    triangles = export(scene, path / "sandpiper.bin", rescue, False, groups)
    data = {
        "length": 32,
        "scale": 3.2,
        "foot": 2.071,
        "triangles": triangles,
        "groups": rig,
        "parts": list(groups.values()),
    }
    (path / "sandpiper.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print("Landing assembly", triangles, "triangles,", len(rig), "assemblies")


if __name__ == "__main__":
    bake(Path(sys.argv[sys.argv.index("--") + 1]))
