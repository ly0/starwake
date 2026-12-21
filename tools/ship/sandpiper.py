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


def cabin_skin(stations, color, n, power):
    # Recess the top of the pressure shell below the glazing. A separate
    # opaque coaming and nose take up the load around the opening.
    rows = []
    for z, x, y, rx, ry in stations:
        ring = loop((x, y, z), AX * rx, AY * ry, section(n, power))
        if -4.33 < z <= -1.5:
            for p in ring:
                p.y = min(p.y, 0.21 if z < -3.7 else 0.287 if z < -2.4 else 0.512)
        rows.append(ring)
    loft(rows, color)


def visor_rows():
    # A shallow chine, side panes, a chamfer and the crown of the canopy.
    # Each station matches the seals and crown longerons on the flight deck.
    for z, base, width, cap, half in [
        (-4.305, 0.291, 0.816, 0.49, 0.621),
        (-3.569, 0.333, 1.027, 0.902, 0.736),
        (-2.799, 0.386, 1.124, 1.297, 0.789),
        (-2.295, 0.443, 1.101, 1.387, 0.768),
        (-1.819, 0.503, 1.045, 1.352, 0.722),
    ]:
        row = []
        for sign in [-1, 1]:
            d = cap - base
            pts = [
                V((width * sign, base, z)),
                V(((width - 0.081) * sign, base + d * 0.74, z)),
                V((half * sign, cap - d * 0.072, z)),
            ]
            if sign < 0:
                row.extend(pts)
                row.append(V((0, cap, z)))
            else:
                row.extend(reversed(pts))
        yield row


def instrument_bay():
    # Two unoccupied duty stations in this remotely controlled ship.
    hull(
        [
            (-4.96, 0, -0.024, 0.465, 0.128),
            (-4.804, 0, 0.016, 0.541, 0.218),
            (-4.569, 0, 0.067, 0.78, 0.30),
            (-4.303, 0, 0.105, 0.884, 0.368),
        ],
        lambda j, i: (gray, oxide, rescue)[j] if i < 10 else titanium,
        20,
        0.42,
    )
    hull(
        [
            (-4.361, 0, 0.163, 0.881, 0.138),
            (-3.63, 0, 0.162, 1.119, 0.166),
            (-2.17, 0, 0.213, 1.235, 0.206),
            (-1.66, 0, 0.395, 1.138, 0.303),
            (-1.17, 0, 0.471, 1.02, 0.439),
            (-0.77, 0, 0.681, 0.971, 0.469),
        ],
        lambda j, i: (slate if i >= 12 else carbon) if j < 3 else gray,
        24,
        0.46,
    )
    hull(
        [
            (-1.899, 0, 0.843, 1.004, 0.474),
            (-1.682, 0, 0.822, 1.068, 0.51),
            (-0.671, 0, 0.703, 1.04, 0.511),
            (0.22, 0, 0.576, 0.749, 0.451),
        ],
        lambda j, i: (titanium, chalk, slate)[j],
        24,
        0.56,
    )
    # The solid rear bulkhead closes the cabin. Lower consoles follow
    # the front slope so their lights read through the inclined windows.
    solid.block(carbon, (0, 0.744, -1.921), (1.61, 0.69, 0.103))
    solid.block(black, (0, 0.399, -3.749), (1.498, 0.157, 0.723))
    for s in [-1, 1]:
        x = s * 0.435
        trim.block(slate, (x, 0.53, -2.353), (0.416, 0.312, 0.445))
        solid.block(titanium, (x, 0.788, -2.195), (0.427, 0.494, 0.134))
        solid.block(carbon, (x, 0.776, -2.276), (0.364, 0.463, 0.068))
        solid.block(black, (x, 1.064, -2.196), (0.298, 0.19, 0.205))
        trim.block(oxide, (x, 1.093, -2.308), (0.244, 0.074, 0.017))
        for side in [-1, 1]:
            a = x + 0.109 * side
            trim.beam(ochre, (a, 0.991, -2.322), (a, 0.634, -2.37), 0.037, 0.029)
            trim.beam(slate, (x + side * 0.21, 0.757, -2.215), (x + side * 0.21, 0.607, -2.658), 0.044)
        solid.block(carbon, (x, 0.574, -3.273), (0.663, 0.285, 0.385))
        trim.block(slate, (x, 0.704, -3.279), (0.676, 0.051, 0.413))
        trim.block(titanium, (x, 0.742, -3.319), (0.226, 0.037, 0.114))
        lit.block(blue, (x, 0.765, -3.319), (0.161, 0.012, 0.078))
        for k in range(4):
            lit.block(signal, (x + 0.112 * (k - 1.5), 0.623, -3.069), (0.091, 0.114, 0.008))
        rod((x, 0.421, -2.81), (x, 0.693, -2.885), 0.019, titanium)
        trim.block(black, (x, 0.704, -2.878), (0.146, 0.041, 0.052))
        solid.block(slate, (s * 0.767, 0.499, -2.725), (0.23, 0.19, 1.107))
        for k in range(7):
            trim.block(black, (s * 0.755, 0.603, -2.983 + 0.093 * k), (0.132, 0.038, 0.064))
            lit.block(blue if k % 3 else amber, (s * 0.755, 0.625, -2.983 + 0.093 * k), (0.077, 0.009, 0.034))
        # A glass combiner and the side lights under the dashboard.
        trim.block(glass, (x, 0.828, -3.031), (0.289, 0.171, 0.014))
        for d in [-1, 1]:
            lit.beam(
                signal, (x - 0.088, 0.851 + d * 0.017, -3.043), (x - 0.021, 0.851 + d * 0.017, -3.043), 0.007
            )
            lit.beam(
                blue, (x + 0.021, 0.851 + d * 0.017, -3.043), (x + 0.088, 0.851 + d * 0.017, -3.043), 0.007
            )
        lit.beam(signal, (x - 0.217, 0.967, -2.036), (x + 0.217, 0.967, -2.036), 0.021)
    solid.block(carbon, (0, 0.536, -2.748), (0.232, 0.25, 1.573))
    for k in range(9):
        trim.block(gray, (0, 0.664, -3.059 + 0.101 * k), (0.158, 0.039, 0.057))
    rows = list(visor_rows())
    for j, (a, b) in enumerate(zip(rows, rows[1:])):
        for k in range(7):
            if k in (1, 5) and j == 0:
                continue
            edge = k == 0 or k == 6
            width = 0.094 if edge else 0.054 if k == 3 else 0.037
            out = (AX * (k - 3) * 0.324 + AY * 0.62).normalized()
            rod(a[k], b[k], width * 0.57, black, 10)
            trim.beam(
                (pale if edge else titanium) if k != 3 else gray,
                a[k] + out * (0.49 * width),
                b[k] + out * (0.49 * width),
                width * 0.591,
                width * 0.37,
            )
        for k in (0, 6):
            s = -1 if k == 0 else 1
            u = AX * (s * 0.058)
            trim.beam(chalk, a[k] + u - AY * 0.023, b[k] + u - AY * 0.023, 0.074, 0.127)
            if j == 2:
                trim.beam(ochre, a[k] + u * 1.62, b[k] + u * 1.62, 0.042)
    for j, row in enumerate(rows):
        for k, (a, b) in enumerate(zip(row, row[1:])):
            if j == 1 and k in (2, 3):
                continue
            width = 0.029 if j in (0, 2, 4) else 0.012
            rod(a, b, width, black, 8)
            if j in (0, 2, 4):
                p = (AY * 0.79 + AX * ((k - 2.5) * 0.46)).normalized()
                trim.beam(gray if j != 4 else chalk, a + p * width, b + p * width, width, width * 1.35)


def canopy():
    switch("windscreen")
    rows = list(visor_rows())
    for a, b in zip(rows, rows[1:]):
        for k in range(6):
            pts = [a[k], b[k], b[k + 1], a[k + 1]]
            soft.shape(pts, [(0, 1, 2, 3)], glass)


def bow_array():
    # Forward rescue sensors. A recessed, dark line runs under the
    # coaming so the central rangefinder has its own shadow and seal.
    hull(
        [
            (-5.095, 0, -0.147, 0.383, 0.117),
            (-5.051, 0, -0.142, 0.526, 0.161),
            (-4.97, 0, -0.122, 0.712, 0.182),
            (-4.874, 0, -0.111, 0.771, 0.207),
        ],
        lambda j, i: (black, carbon, titanium)[j],
        24,
        0.572,
    )
    # Angled hull plates at the edge of the landing cameras.
    for s in (-1, 1):
        for j, (x, y, r) in enumerate([(0.163, -0.134, 0.083), (0.311, -0.142, 0.043)]):
            c = V((s * x, y, -5.085))
            rod(c + AZ * 0.039, c - AZ * 0.043, r, slate, 20)
            ferrule(c - AZ * 0.038, AZ, r * 1.064, 0.022, 0.014, gray, n=20)
            rod(c - AZ * 0.047, c - AZ * 0.051, r * 0.791, black, 20)
            rod(c - AZ * 0.051, c - AZ * 0.054, r * 0.641, glass, 18)
            ferrule(c - AZ * 0.055, AZ, r * 0.556, 0.006, r * 0.14, blue if not j else amber, lit, 12)
            rod(c - AZ * 0.046, c - AZ * 0.06, r * 0.176, signal, 10, lit)
        trim.beam(titanium, (s * 0.398, 0.036, -5.087), (s * 0.675, 0.099, -4.948), 0.071)
        trim.beam(black, (s * 0.495, -0.128, -5.08), (s * 0.698, -0.133, -4.985), 0.093)
        lit.beam(star, (s * 0.473, -0.112, -5.116), (s * 0.676, -0.116, -5.044), 0.021)
        trim.beam(black, (s * 0.408, -0.292, -5.063), (s * 0.795, -0.306, -4.901), 0.056)
        trim.beam(slate, (s * 0.781, -0.285, -4.872), (s * 0.979, -0.279, -4.496), 0.091)
        # Back-swept fairings below the lower window rail.
        p = V((s * 0.863, 0.259, -4.327))
        b = V((s * 1.148, 0.285, -3.593))
        end = V((s * 1.221, 0.36, -2.674))
        trim.beam(titanium, p, b, 0.107, 0.108)
        trim.beam(pale, b, end, 0.124, 0.161)
        trim.beam(slate, p - AY * 0.054, b - AY * 0.056, 0.076)
        trim.beam(black, b - AY * 0.056, end - AY * 0.063, 0.072)
        rod(b + AX * s * 0.041, end + AX * s * 0.041, 0.022, titanium)
        for j in range(4):
            v = b.lerp(end, (j + 0.5) / 4)
            rod(v + AX * (s * 0.066), v + AX * (s * 0.084), 0.025, black, 8)
        for j in range(7):
            t = 0.129 + 0.104 * j
            a = V((s * (0.493 + 0.074 * t), 0.171 + 0.26 * t, -4.88 + 0.544 * t))
            trim.beam(carbon, a, a + AX * s * 0.116 - AY * 0.02, 0.024, 0.042)
        # Front quarter landing lamps, with a two-piece surround.
        a = V((s * 0.982, -0.155, -4.845))
        n = (s * AX * 0.648 - AZ * 0.763).normalized()
        rod(a - n * 0.171, a + n * 0.035, 0.164, titanium, 20)
        rod(a + n * 0.018, a + n * 0.061, 0.142, black, 20)
        ferrule(a + n * 0.055, n, 0.147, 0.034, 0.029, pale, n=20)
        for j in (-1, 1):
            for k in (-1, 1):
                v = a + AY * j * 0.043 + n.cross(AY) * k * 0.043
                ferrule(v + n * 0.072, n, 0.043, 0.019, 0.01, gray, n=12)
                rod(v + n * 0.062, v + n * 0.079, 0.029, star if k == j else signal, 12, lit)
    # Replaceable access lid at the crown of the nose.
    pitch = V((0, 0.436, 0.9)).normalized()
    up = pitch.cross(AX)
    for width, center, col in [
        (0.826, V((0, 0.333, -4.655)), slate),
        (0.756, V((0, 0.352, -4.662)), chalk),
    ]:
        trim.block(col, center, (width, 0.047, 0.55), (AX, up, pitch))
    for s in (-1, 1):
        for k in range(4):
            v = V((s * 0.327, 0.352, -4.662)) + pitch * (0.129 * (k - 1.5))
            rod(v, v + up * 0.035, 0.013, titanium, 6)


def shell():
    # Raised flight deck over a one-piece belly. The back steps down
    # between the two hot exhausts to clear the cargo ramp.
    switch("pressureHull")
    cabin_skin(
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
            [slate, oxide, chalk, chalk, pale, chalk, chalk, gray, titanium, slate][j]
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
    instrument_bay()
    bow_array()
    hull(
        [
            (-1.871, 0, 1.194, 0.64, 0.163),
            (-1.749, 0, 1.183, 0.765, 0.205),
            (-1.61, 0, 1.148, 0.88, 0.24),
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
        trim.beam(rescue, (s * 0.362, 1.326, -0.81), (s * 0.282, 1.147, 1.9), 0.052)
        rod((s * 0.28, 1.17, 1.68), (s * 0.28, 1.84, 2.02), 0.029, carbon)
        rod((s * 0.28, 1.78, 2), (s * 0.28, 1.86, 2.03), 0.035, amber, 8, lit)
        rod((s * 0.26, 1.18, 1.60), (s * 0.26, 1.48, 1.638), 0.062, titanium)
        # Side cheeks and a flush cabin door between the wing roots.
        hull(
            [
                (-4.91, s * 0.516, -0.15, 0.19, 0.17),
                (-4.57, s * 0.921, -0.168, 0.294, 0.286),
                (-3.2, s * 1.27, -0.08, 0.34, 0.35),
                (-2.37, s * 1.37, -0.05, 0.37, 0.37),
                (-1.46, s * 1.57, 0.012, 0.30, 0.36),
                (1.12, s * 1.57, -0.147, 0.292, 0.256),
            ],
            lambda j, i: rescue if j == 3 else (pale if i < 10 else slate),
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
    # Replaceable intake lip, erosion strips, cooling slots and tie plates.
    bell(
        [(-1.031, 0.716), (-1.035, 0.785), (-0.969, 0.89), (-0.943, 0.897), (-0.969, 0.842)],
        [gray, pale, titanium, slate, carbon],
        48,
    )
    ferrule(at(-0.743), AZ, 0.637 * r, 0.073 * r, 0.016 * r, carbon, n=40)
    ferrule(at(-0.715), AZ, 0.63 * r, 0.026 * r, 0.024 * r, brass, n=40)
    ferrule(at(-0.587), AZ, 1.048 * r, 0.035 * r, 0.033 * r, slate, n=48)
    ferrule(at(0.057), AZ, 1.049 * r, 0.049 * r, 0.039 * r, carbon, n=48)
    for k in range(12):
        a = 2 * pi * k / 12
        u = AX * cos(a) + AY * sin(a)
        v = -AX * sin(a) + AY * cos(a)
        # The port and starboard trunnions must stay clear.
        if k % 6:
            base = at(-0.212) + u * (r * 1.057)
            trim.block(slate, base, (r * 0.033, r * 0.056, r * 0.454), (u, v, AZ))
            for dz in (-0.171, 0.151):
                p = base + AZ * (dz * r)
                rod(p, p + u * (r * 0.031), 0.024 * r, pale, 6)
            if k % 3 == 1:
                for j in range(4):
                    w = (j - 1.5) * 0.072
                    p = at(-0.255 + w) + (u * 1.02 + v * 0.226) * r
                    soft.block(
                        carbon,
                        p,
                        (r * 0.039, r * 0.207, r * 0.049),
                        ((u + v * 0.211).normalized(), (v - u * 0.211).normalized(), AZ),
                    )
            if k % 3 == 2:
                v0 = base + v * r * 0.165 - u * r * 0.025
                trim.block(oxide, v0, (r * 0.047, r * 0.137, r * 0.116), (u, v, AZ))
        t = a + 0.218
        w = AX * cos(t) + AY * sin(t)
        rod(at(-1.03) + w * (r * 0.753), at(-1.042) + w * (r * 0.753), 0.02 * r, carbon, 6)
    # Curved, swept fan blades. The tip clears the inner liner at
    # every intermediate tilt, and the root crosses the spinner hub.
    switch(name + "Disk", c, "rotor")
    bell(
        [(-1.056, 0.067), (-1.044, 0.116), (-0.912, 0.158), (-0.801, 0.166), (-0.777, 0.084)],
        [black, titanium, gray, slate, black],
        24,
    )
    rod(at(-1.052), at(-1.066), 0.065 * r, pale, 16)
    ferrule(at(-0.979), AZ, 0.151 * r, 0.036 * r, 0.027 * r, ochre, n=24)
    ferrule(at(-0.872), AZ, 0.169 * r, 0.051 * r, 0.023 * r, carbon, n=24)
    trim.beam(carbon, at(-1.067) + AX * 0.042 * r, at(-1.067) - AX * 0.042 * r, 0.014 * r)
    for j in range(17):
        phi = 2 * pi * j / 17
        u = AX * cos(phi) + AY * sin(phi)
        v = (-AX * sin(phi) + AY * cos(phi)) * s
        contour = [(-1, 0), (-0.605, 0.802), (0.382, 0.92), (1, 0), (0.655, -0.39), (-0.63, -0.645)]
        rings = []
        for span, bend, alt, chord, tone in [
            (0.134, 0.0, -0.85, 0.057, 0.77),
            (0.287, -0.046, -0.854, 0.083, 0.53),
            (0.466, -0.03, -0.838, 0.102, 0.334),
            (0.578, 0.033, -0.817, 0.095, 0.221),
            (0.592, 0.047, -0.813, 0.092, 0.208),
        ]:
            p = at(alt) + (u * span + v * bend) * r
            wide = (v * cos(tone) + AZ * sin(tone)) * (chord * r)
            thin = (AZ * cos(tone) - v * sin(tone)) * (0.019 * r)
            rings.append(loop(p, wide, thin, contour))
        loft(
            rings,
            lambda k, i: (
                (ochre if j % 4 == 1 else pale)
                if k == 3
                else gray
                if i in [0, 1]
                else titanium
                if i < 4
                else slate
            ),
        )


def diffuser(s):
    # The expansion nozzle has a central plug, a perforated pilot ring,
    # a set of heat shield vanes and a double row of fasteners.
    c = V((1.37 * s, 0.375, 4.0))
    ferrule(c + AZ * 0.401, AZ, 0.419, 0.057, 0.031, titanium, n=40)
    ferrule(c + AZ * 0.476, AZ, 0.501, 0.023, 0.026, slate, n=40)
    ferrule(c + AZ * 0.372, AZ, 0.295, 0.037, 0.026, brass, n=36)
    ferrule(c + AZ * 0.373, AZ, 0.184, 0.024, 0.016, titanium, n=28)
    revolve(
        c,
        AZ,
        [(0.363, 0.134), (0.38, 0.117), (0.473, 0.083), (0.51, 0.048), (0.501, 0.031)],
        [slate, titanium, gray, carbon, black],
        24,
    )
    for j in range(24):
        t = 2 * pi * j / 24
        u = AX * cos(t) + AY * sin(t)
        v = -AX * sin(t) + AY * cos(t)
        a = c + u * 0.288 + AZ * 0.378
        b = c + u * 0.396 + v * 0.053 + AZ * 0.414
        soft.beam(gray if j % 3 == 0 else slate, a, b, 0.027, 0.016)
        a = c + u * 0.133 + AZ * 0.367
        soft.beam(brass if j % 4 == 0 else titanium, a, c + u * 0.185 + v * 0.015 + AZ * 0.376, 0.013, 0.012)
    for j in range(18):
        a = 2 * pi * j / 18
        u = AX * cos(a) + AY * sin(a)
        v = -AX * sin(a) + AY * cos(a)
        cup = c + u * 0.773 + AZ * 0.424
        soft.block(carbon, cup, (0.019, 0.058, 0.195), (u, v, AZ))
        soft.block(gray, cup + u * 0.014 - AZ * 0.03, (0.014, 0.029, 0.124), (u, v, AZ))
        t = a + 0.167
        u = AX * cos(t) + AY * sin(t)
        for j2 in (0.634, 0.705):
            p = c + u * j2 + AZ * 0.585
            rod(p, p + AZ * 0.019, 0.015, carbon, 6)
        ferrule(
            c + AZ * 0.554,
            AZ,
            0.554,
            0.164,
            0.036,
            slate if j % 3 else titanium,
            n=3,
            arc=(a + 0.031, a + 0.335),
        )
        ferrule(
            c + AZ * 0.526, AZ, 0.514, 0.032, 0.027, brass if j % 2 else gray, n=2, arc=(a + 0.051, a + 0.29)
        )
    # Chords in relief around the engine cooling jacket.
    for i in range(6):
        theta = 0.213 + i * 0.468
        u = AX * (s * cos(theta)) + AY * sin(theta)
        p = c + u * 0.805
        for j in range(4):
            dz = -0.594 + 0.064 * j
            a = p + AZ * dz + u * 0.021
            rod(a - u * 0.05, a, 0.013, carbon, 6)


def tail_rack():
    # Recessed pressure latches, sliding rails and utility conduits.
    for s in [-1, 1]:
        p = V((s * 0.541, -0.259, 4.509))
        rod(p - AY * 0.377, p + AY * 0.337, 0.018, black, 10)
        for j in [-0.296, 0.21]:
            trim.block(titanium, p + AY * j, (0.139, 0.104, 0.081))
            trim.block(ochre, p + AY * j + AZ * 0.047, (0.073, 0.064, 0.018))
            for d in [-1, 1]:
                a = p + AY * j + AX * (d * 0.056)
                rod(a + AZ * 0.034, a + AZ * 0.056, 0.013, carbon, 6)
        a = V((s * 0.792, -0.557, 4.289))
        rod(a, a + AZ * 0.171, 0.092, slate, 16)
        rod(a + AZ * 0.144, a + AZ * 0.201, 0.051, carbon, 16)
        ferrule(a + AZ * 0.199, AZ, 0.073, 0.026, 0.031, gray, n=16)
        for up in (0, 0.16):
            a = V((s * 0.41, 0.329 + up, 3.88))
            b = V((s * 0.494, 0.218 + up, 4.145))
            rod(a, b, 0.021, gray, 8)
            rod(b.lerp(a, 0.18), b.lerp(a, 0.39), 0.036, brass, 8)
        for k in range(6):
            a = V((s * 0.314, -0.561 + k * 0.112, 4.506))
            soft.block(slate, a, (0.13, 0.019, 0.011))
            if k < 3:
                soft.block(black, a + AY * 0.031, (0.194, 0.01, 0.013))
        for j in range(2):
            a = V((s * (0.37 + 0.077 * j), 0.237, 4.252))
            rod(a, a + AZ * 0.111, 0.042, carbon, 12)
            rod(a + AZ * 0.111, a + AZ * 0.118, 0.029, 0x66E6C7 if s > 0 else 0xED4724, 12, lit)


def skid_layout(s, front):
    x, y, z = (1.226, -0.761, -2.39) if front else (1.432, -0.827, 2.24)
    return V((s * x, y, z)), V((s * (x + 0.143), -1.85, z)), 1 if front else -1


def trunnion(s, p, width, r):
    axis = AX * s
    rod(p - axis * width, p + axis * width, r, titanium, 12)
    rod(p + axis * width, p + axis * (width + 0.021), r * 0.75, carbon, 12)
    rod(p + axis * (width + 0.021), p + axis * (width + 0.028), r * 0.42, pale, 6)
    rod(p - axis * width, p - axis * (width + 0.012), r * 0.7, brass, 8)


def keel_shoes(s, front):
    p, heel, fore = skid_layout(s, front)
    # A longitudinal sponson houses both hinge pins and the folded leg.
    hull(
        [
            (p.z + fore * dz, p.x + s * dx, p.y + dy, w, t)
            for dz, dx, dy, w, t in [
                (-0.783, -0.047, 0.257, 0.14, 0.141),
                (-0.631, -0.021, 0.133, 0.257, 0.171),
                (-0.509, 0.012, 0.115, 0.287, 0.15),
                (0.825, 0.082, 0.151, 0.298, 0.16),
                (1.332, 0.108, 0.127, 0.277, 0.146),
                (1.693, 0.101, 0.191, 0.218, 0.118),
                (1.887, 0.038, 0.28, 0.126, 0.078),
            ]
        ],
        lambda j, i: [gray, oxide, titanium, slate, titanium, slate][j] if i < 12 else carbon,
        16,
        0.56,
    )
    for k in [-1, 1]:
        at = p + AZ * (k * 0.216)
        solid.block(slate, at + AY * 0.062, (0.364, 0.105, 0.245))
        trunnion(s, at, 0.188, 0.091)
    for k in [-1, 1]:
        offset = AX * (s * k * 0.233)
        trim.beam(
            titanium,
            p + offset - AZ * (fore * 0.38),
            p + offset + AZ * (fore * 1.49) + AX * s * 0.113,
            0.061,
            0.044,
        )
    for j in range(5):
        v = p + AX * (s * (0.304 + 0.008 * j)) + AZ * (fore * (0.284 + 0.192 * j))
        trim.beam(black, v + AY * 0.058, v + AY * 0.215 - AZ * (fore * 0.057), 0.047)
    jack = p + AX * (s * 0.365) - AZ * (fore * 0.631)
    trunnion(s, jack - AX * (s * 0.092), 0.144, 0.053)
    solid.block(slate, jack + AY * 0.108 - AX * (s * 0.079), (0.151, 0.247, 0.149))


def skids(s, front):
    # Parallelogram linkage. Each arm has an independent fixed bearing.
    # The landing shoe translates without pitching. The polished ram
    # slides through the stationary end of the hydraulic jack.
    p, heel, fore = skid_layout(s, front)
    tag = "nose" if front else "main"
    side = "L" if s < 0 else "R"
    swing = -fore * 1.437
    arm = heel - p
    for k, key in [(-1, "Leg"), (1, "Brace")]:
        # Stagger the two barrels laterally so they nest side by side
        # when the shoe lies against the keel.
        a = p + AZ * (k * fore * 0.216) - AX * (s * k * 0.121)
        b = a + arm
        switch(tag + key + side, a, "link")
        rig[tag + key + side].update(swing=swing, arm=list(arm))
        # Both feet share the hinge spacing. Leave the sockets visible.
        rod(a, b, 0.057, pale, 16)
        rod(a.lerp(b, 0.03), a.lerp(b, 0.39), 0.096, slate, 16)
        for begin, end, r, color in [
            (0.089, 0.128, 0.101, gray),
            (0.312, 0.339, 0.101, carbon),
            (0.339, 0.383, 0.103, ochre),
            (0.386, 0.409, 0.09, titanium),
            (0.483, 0.674, 0.066, titanium),
            (0.666, 0.851, 0.079, slate),
            (0.741, 0.769, 0.082, oxide),
            (0.847, 0.883, 0.068, brass),
        ]:
            rod(a.lerp(b, begin), a.lerp(b, end), r, color, 12)
        t = s * AX * 0.09
        rod(a.lerp(b, 0.181) + t, a.lerp(b, 0.707) + t, 0.012, carbon, 7)
        for f in (0.184, 0.706):
            rod(a.lerp(b, f), a.lerp(b, f) + t, 0.018, gray, 6)
        if k < 0:
            # Outboard lugs avoid the pair of moving struts.
            low = a + arm * 0.576
            piston = low + AX * (s * (0.365 - 0.121 - 0.143 * 0.576))
            trunnion(s, low + AX * (s * 0.082), 0.123, 0.064)
    jack = p + AX * (s * 0.365) - AZ * (fore * 0.631)
    line = (piston - jack).normalized()
    key = tag + "Sleeve" + side
    switch(key, jack, "sleeve")
    rig[key].update(swing=swing, axle=list(p - AZ * (fore * 0.216) + AX * (s * 0.121)), tip=list(piston))
    rod(jack, jack + line * 0.581, 0.055, titanium, 14)
    for start, end, r, tint in [
        (0.078, 0.117, 0.064, gray),
        (0.149, 0.476, 0.057, ochre),
        (0.447, 0.511, 0.061, black),
        (0.544, 0.597, 0.064, slate),
        (0.598, 0.607, 0.047, brass),
    ]:
        rod(jack + line * start, jack + line * end, r, tint, 12)
    key = tag + "Ram" + side
    switch(key, piston, "ram")
    rig[key].update(mate=tag + "Sleeve" + side)
    rod(piston, piston - line * 0.513, 0.036, pale, 14)
    rod(piston, piston - line * 0.077, 0.051, slate, 12)
    key = tag + "Shoe" + side
    switch(key, heel, "shoe")
    rig[key].update(swing=swing, arm=list(arm))
    for k in [-1, 1]:
        trunnion(s, heel + AZ * (k * 0.216), 0.174, 0.079)
        v = heel + AX * (s * k * 0.114)
        trim.block(titanium, v - AY * 0.012, (0.048, 0.142, 0.626))
        for h in [-1, 1]:
            a = heel + AZ * (0.414 * h) + AX * (k * 0.193)
            trim.beam(gray, a - AY * 0.108, a + AZ * (h * 0.187) + AY * 0.023, 0.043, 0.067)
    solid.block(titanium, heel - AY * 0.098, (0.542, 0.079, 0.865))
    trim.block(oxide, heel - AY * 0.141, (0.463, 0.038, 0.824))
    for k in range(6):
        v = heel - AY * 0.188 + AZ * (k * 0.142 - 0.355)
        trim.block(carbon, v, (0.494, 0.066, 0.132))
        for d in [-1, 1]:
            trim.block(gray, v + AX * (d * 0.244) + AY * 0.011, (0.017, 0.047, 0.067))
    for k in [-1, 1]:
        a = heel + AZ * (k * 0.349) + AX * (s * 0.272)
        trim.block(black, a - AY * 0.09, (0.023, 0.068, 0.107))
        lit.block(amber, a - AY * 0.086 + AX * (s * 0.014), (0.012, 0.029, 0.074))


def silhouette():
    # For a ship covering just a few dozen pixels, keep the planform,
    # major colour breaks, tilting lift fans and folding feet. Bake this
    # pass separately so the solid cockpit cannot shade the near cabin.
    switch("fuselage")
    hull(
        [
            (-5.08, 0, -0.112, 0.554, 0.203),
            (-4.77, 0, -0.117, 0.998, 0.371),
            (-3.26, 0, -0.041, 1.462, 0.663),
            (-1.52, 0, 0.023, 1.666, 0.911),
            (0.35, 0, -0.057, 1.726, 1.033),
            (2.91, 0, -0.18, 1.533, 0.871),
            (4.48, 0, -0.245, 0.757, 0.533),
        ],
        lambda j, i: [slate, rescue, pale, chalk, slate, titanium][j] if i < 6 else carbon,
        12,
        0.61,
    )
    hull(
        [
            (-4.83, 0, 0.066, 0.534, 0.168),
            (-4.253, 0, 0.177, 0.831, 0.274),
            (-2.712, 0, 0.819, 1.081, 0.503),
            (-1.79, 0, 0.791, 0.976, 0.572),
            (-0.74, 0, 0.863, 0.873, 0.493),
            (1.98, 0, 0.69, 0.5, 0.447),
            (4.066, 0, 0.33, 0.341, 0.145),
        ],
        lambda j, i: [oxide, glass, glass, gray, pale, slate][j],
        10,
        0.536,
    )
    soft.block(carbon, (0, 1.241, 0.464), (0.55, 0.195, 2.249))
    soft.block(oxide, (0, -0.262, 4.48), (0.331, 0.68, 0.07))
    lit.block(star, (0, 0.114, 4.48), (0.932, 0.061, 0.03))
    for s in [-1, 1]:
        wing(
            s,
            [
                (1.06, 0.135, -2.41, 1.017, 0.42),
                (1.576, 0.245, -2.329, 0.939, 0.321),
                (2.267, 0.28, -2.302, 0.422, 0.113),
            ],
            lambda j, i: chalk if not j else rescue,
        )
        wing(
            s,
            [
                (1.2, 0.216, 0.814, 2.11, 0.466),
                (2.31, 0.315, 1.21, 1.783, 0.314),
                (2.82, 0.524, 1.924, 1.409, 0.114),
            ],
            lambda j, i: pale if j == 0 else gray,
        )
        wing(
            s,
            [
                (1.977, 0.296, 3.017, 0.708, 0.157),
                (3.59, 0.541, 3.506, 0.511, 0.12),
                (4.247, 0.593, 3.619, 0.566, 0.102),
                (4.857, 0.662, 3.74, 0.448, 0.093),
                (5.345, 1.127, 4.257, 0.326, 0.065),
            ],
            lambda j, i: [chalk, carbon, rescue, gray][j],
        )
        rows = [
            loop((s * x, y, z), AZ * d, AX * t, section(6, 0.5))
            for x, y, z, d, t in [
                (1.548, 1.046, 1.883, 1.39, 0.096),
                (2.169, 2.305, 3.996, 0.657, 0.067),
                (2.218, 2.463, 4.168, 0.436, 0.053),
            ]
        ]
        loft(rows, lambda j, i: chalk if j == 0 else rescue)
        x = s * 1.37
        hull(
            [
                (-1.2, x, 0.518, 0.215, 0.323),
                (0.48, x, 0.511, 0.589, 0.686),
                (1.72, x, 0.469, 0.852, 0.787),
                (2.031, x, 0.45, 0.862, 0.798),
                (3.125, x, 0.374, 0.834, 0.778),
                (4.49, x, 0.375, 0.748, 0.738),
            ],
            lambda j, i: [gray, chalk, rescue, pale, slate][j] if i < 6 else titanium,
            12,
            0.793,
        )
        p = V((x, 0.375, 4.398))
        rod(p, p + AZ * 0.158, 0.677, black, 12)
        ferrule(p + AZ * 0.18, AZ, 0.737, 0.102, 0.153, gray, n=12)
        ferrule(p + AZ * 0.184, AZ, 0.471, 0.041, 0.168, signal, lit, n=12)
        lit.block(blue, (s * 0.832, -0.144, -4.997), (0.148, 0.071, 0.036))

    for s in [-1, 1]:
        for front in [True, False]:
            x, y, z, r = pod(s, front)
            c = V((x, y, z))
            tag = ("lead" if front else "tail") + ("L" if s < 0 else "R")
            switch(tag, c, "tilt")
            revolve(
                c,
                AZ,
                [
                    (u * r, v * r)
                    for u, v in [
                        (-1.032, 0.7),
                        (-0.963, 0.88),
                        (-0.687, 1.018),
                        (-0.325, 1.052),
                        (0.144, 1.01),
                        (0.407, 0.97),
                        (0.86, 0.928),
                        (0.957, 0.746),
                        (0.835, 0.623),
                        (-0.754, 0.614),
                    ]
                ],
                [gray, rescue, chalk, gray, slate, rescue if front else chalk, gray, titanium, carbon, slate],
                12,
            )
            rod(c - AZ * 0.916 * r, c - AZ * 0.749 * r, 0.637 * r, carbon, 12)
            rod(c - AZ * 1.026 * r, c - AZ * 0.901 * r, 0.154 * r, gray, 8)
            rod(c + AZ * 0.691 * r, c + AZ * 0.832 * r, 0.577 * r, signal, 12, lit)
            p, heel, fore = skid_layout(s, front)
            for k, key in [(-1, "Leg"), (1, "Brace")]:
                a = p + AZ * (k * fore * 0.216) - AX * (s * k * 0.121)
                switch(tag + key, a, "link")
                soft.beam(titanium, a, a + (heel - p), 0.139)
            switch(tag + "Shoe", heel, "shoe")
            rig[tag + "Shoe"].update(drop=heel.y - p.y)
            soft.block(slate, heel - AY * 0.099, (0.484, 0.244, 0.908))


def bake(path):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    shell()
    tail_rack()
    for s in [-1, 1]:
        arms(s)
        flight_motors(s)
        diffuser(s)
        for front in (True, False):
            keel_shoes(s, front)
    for s in [-1, 1]:
        for h in [True, False]:
            turbines(s, h)
            skids(s, h)
    canopy()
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
    data["groups"] = dict(rig)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    batches.clear()
    rig.clear()
    groups.clear()
    silhouette()
    for b in batches:
        if not b.faces:
            del groups[b.name]
            continue
        b.create()
        mesh = b.obj.data
        edit = bmesh.new()
        edit.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(edit, faces=edit.faces[:])
        edit.to_mesh(mesh)
        edit.free()
        mesh.update()
    bpy.context.view_layer.update()
    distant = export(scene, path / "sandpiper-flight.bin", rescue, True, groups)
    data["flight"] = {"triangles": distant, "groups": rig, "parts": list(groups.values())}
    print("Traffic assembly", distant, "triangles")
    (path / "sandpiper.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print("Landing assembly", triangles, "triangles,", len(data["groups"]), "assemblies")


if __name__ == "__main__":
    bake(Path(sys.argv[sys.argv.index("--") + 1]))
