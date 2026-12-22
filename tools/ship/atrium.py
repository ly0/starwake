"""Passenger and field science terminals. Local metres, +Y up, entrance at -Z.

blender -t 1 -b --factory-startup -P tools/ship/atrium.py -- web/media/descent

An optional hall name after the output directory rebuilds one model.
The generator only needs Blender's factory scene, with no user assets.
"""

import sys
from itertools import pairwise
from math import copysign, cos, pi, sin, sqrt, tau
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector as V

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import rangeport as yard
from rangeport import (
    amber,
    ash,
    beam,
    blue,
    box,
    bronze,
    carbon,
    fog,
    iris,
    light,
    neon,
    night,
    orange,
    pearl,
    pipe,
    plate,
    porcelain,
    red,
    ring,
    salt,
    spool,
    window,
)
from sandpiper import ferrule, loft, loop, revolve, rod, section
from shipworks import AX, AY, AZ, batches
from shipyard import export

scale = 4
brass = 0xC89857
bronzed = 0x684838
cedar = 0xAC6941
sand = 0xE3C695
linen = 0xF2E8CE
white = 0xF8F8F0
jade = 0x347A70
rust = 0xA15132
slate = 0x536375
graphite = 0x1D2B3B
navy = 0x153F58
chrome = 0x8A959D
rubber = 0x10151C
warm = 0xFFD79B


def slab(color, p, size, axis=(AX, AY, AZ)):
    box(color, p, size, yard.cast, axis)


def seam(color, p, size, axis=(AX, AY, AZ)):
    box(color, p, size, yard.trim, axis)


def glow(color, p, size, axis=(AX, AY, AZ)):
    box(color, p, size, yard.lit, axis)


def tube(path, r, col, n=8, layer=None):
    """A continuous sleeve with no mitre gaps at the turns."""
    pts = list(map(V, path))
    frames = []
    side = None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(0, i - 1)]).normalized()
        if side is None:
            side = AY if abs(t.y) < 0.9 else AX
        side = (side - t * side.dot(t)).normalized()
        frames.append(loop(p, side * r, t.cross(side) * r, section(n)))
    loft(frames, col, layer or yard.cast)


def shutter(p, axis, w, h, n=7):
    _, y, z = axis
    base = V(p)
    seam(carbon, p, (w, 0.1, h), axis)
    for i in range(n):
        slab(
            plate,
            base + y * 0.057 + z * ((i - (n - 1) * 0.5) * h / n),
            (w * 0.93, 0.065, h / n * 0.48),
            axis,
        )


def footing(w=15, d=9, tint=fog):
    # Insulated service plinth, skirting and drainage at the drip line.
    for y, h, inset, col in (
        (0.055, 0.712, 0.47, carbon),
        (0.49, 0.188, 0.28, plate),
        (0.7, 0.34, 0, tint),
        (0.896, 0.071, 0.08, ash),
    ):
        box(col, (0, y, 0), (w * 2 + inset, h, d * 2 + inset))
    for s in (-1, 1):
        for j in range(-2, 3):
            slab(
                plate, (s * (w + 0.115), 0.714, j * d * 0.363), (0.33, 0.309, d * 0.302)
            )
        for i in range(-3, 4):
            x = i * (w / 3.9)
            seam(chrome, (x, 0.79, s * (d + 0.064)), (w * 0.196, 0.098, 0.15))
        for j in (-1, 1):
            p = (s * (w - 1), 0.48, j * (d - 0.7))
            spool(
                p,
                [(-0.78, 0.87), (0.621, 0.87), (0.621, 0.732), (-0.78, 0.732)],
                [plate, tint, carbon],
                16,
            )


def doors(tone=brass, frame=pearl):
    # Six risers, separate accessible side ramp, and a lit ID blade.
    # The game draws the local plate in the reveal, 4.14 m over datum.
    box(ash, (0, 0.298, -10.6), (9.48, 1.21, 4.1))
    for j in range(6):
        y = 0.15 * (6 - j)
        z = -12.965 - 0.438 * j
        slab(plate, (0, (y - 0.19) * 0.5, z), (7.686, y + 0.19, 0.441))
        slab(salt, (0, y + 0.017, z - 0.14), (7.692, 0.034, 0.164))
        for x in (-3.53, 3.53):
            glow(warm, (x, y - 0.052, z - 0.224), (0.405, 0.037, 0.025))
    for s in (-1, 1):
        box(frame, (4.264 * s, 2.468, -10.4), (0.89, 3.644, 4.18))
        seam(tone, (4.264 * s, 2.587, -12.528), (0.714, 3.161, 0.144))
        glow(neon, (4.265 * s, 2.56, -12.621), (0.09, 2.773, 0.044))
        for j in range(4):
            z = -12.569 - 0.867 * j
            beam(
                (3.912 * s, 0.72 - 0.273 * j, z),
                (3.912 * s, 1.948 - 0.285 * j, z),
                0.085,
                plate,
            )
        beam(
            (3.912 * s, 1.973, -12.529), (3.912 * s, 1.055, -15.364), 0.103, tone, 0.122
        )
        for j in range(3):
            x = s * (1.45 + 1.57 * j)
            slab(night, (x, 2.345, -11.304), (0.135, 2.945, 0.214))
        slab(window, (1.99 * s, 2.252, -11.176), (3.835, 2.62, 0.082))
        slab(chrome, (1.89 * s, 1.643, -11.235), (3.84, 0.137, 0.05))
    box(graphite, (0, 4.262, -10.278), (9.69, 1.12, 4.47))
    seam(night, (0, 4.14, -12.523), (7.531, 1.342, 0.059))
    box(tone, (0, 4.982, -10.881), (10.8, 0.286, 5.372))
    glow(warm, (0, 4.852, -13.488), (10.11, 0.072, 0.119))
    for i in range(-3, 4):
        slab(ash, (1.534 * i, 5.122, -11.297), (0.096, 0.134, 4.229))
    # Sloped path to the east and tactile edge.
    run = V((7.49, -0.932, 0)).normalized()
    up = AZ.cross(run)
    box(plate, (8.352, 0.271, -11.196), (7.658, 0.296, 2.227), axis=(run, up, AZ))
    seam(salt, (8.376, 0.426, -12.156), (7.602, 0.046, 0.184), (run, up, AZ))
    for i in range(5):
        h = 0.85 - 0.234 * i
        x = 4.841 + 1.787 * i
        slab(chrome, (x, h + 0.51, -12.227), (0.071, 1.072, 0.071))
    beam((4.741, 1.901, -12.227), (12.087, 0.951, -12.227), 0.082, frame, 0.103)


def rail(a, b, h=0.94, n=6, metal=plate):
    a, b = V(a), V(b)
    for j in range(n + 1):
        p = a.lerp(b, j / n)
        beam(p, p + AY * h, 0.067, metal, layer=yard.cast)
    for dh in (0.48, h):
        beam(a + AY * dh, b + AY * dh, 0.055, metal, layer=yard.cast)


def facade(w, z, base, roof, panes, depth=0.085, accent=chrome, lounge=False):
    """A glazed wall with floor tracks and separate mullions."""
    step = 2 * w / panes
    slab(window, (0, (base + roof) * 0.5, z), (2 * w, roof - base, depth))
    for j in range(panes + 1):
        x = -w + j * step
        if lounge and abs(x) < 4.14:
            continue
        slab(plate, (x, (base + roof) * 0.5, z), (0.11, roof - base, 0.214))
        if j % 3 == 0:
            slab(
                accent,
                (x, (base + roof) * 0.5, z + copysign(0.14, z)),
                (0.134, roof - base, 0.164),
            )
    for y in (base, base + 0.69, roof):
        if lounge and y == roof:
            for s in (-1, 1):
                slab(ash, (s * (w + 4.16) * 0.5, y, z), (w - 4.16 + 0.093, 0.12, 0.21))
        else:
            slab(ash, (0, y, z), (w * 2 + 0.176, 0.12, 0.21))


def atrium(w, d, h, tint=cedar):
    # Passenger gallery, service counter, benches, light wells and a stair.
    slab(rubber, (0, 0.998, 0), (w * 2, 0.24, d * 2))
    slab(plate, (0, h - 0.16, 0), (w * 2, 0.32, d * 2))
    for i in range(-3, 4):
        x = w * i * 0.25
        slab(tint, (x, h - 0.284, 0), (0.22, 0.384, d * 2))
        glow(warm, (x, h - 0.52, 0), (0.12, 0.11, d * 1.66))
    for s in (-1, 1):
        for i in (-1, 1):
            start = V((s * (w - 0.93), 1, i * (d - 1.1)))
            tube(
                [start, start + AY * (h - 1.53), start + AY * (h - 1) - AZ * i],
                0.225,
                chrome,
                10,
            )
        for j in range(3):
            for k in range(4):
                x = s * (w * 0.57 + 0.923 * (k - 1.5))
                z = j * 1.675 - d * 0.463
                slab(blue, (x, 1.69, z), (0.84, 0.247, 0.71))
                slab(navy, (x, 2.085, z + 0.31), (0.84, 0.62, 0.142))
            slab(
                plate,
                (s * w * 0.57, 1.345, j * 1.675 - d * 0.463),
                (3.646, 0.478, 0.289),
            )
        slab(tint, (s * 3.95, 1.81, d * 0.616), (4.64, 1.63, 1.27))
        glow(neon, (s * 3.95, 2.36, d * 0.615 - 0.654), (4.28, 0.098, 0.11))
        slab(ash, (s * 3.95, 3.03, d * 0.65), (3.76, 1.12, 0.32))
        glow(iris, (s * 3.95, 3.03, d * 0.65 - 0.18), (3.42, 0.826, 0.073))


def beacons(x, z, y, h):
    # Antenna cap never leaves its surveyed clearance even after export.
    for a, b, r, col in (
        (0, 0.19, 0.28, plate),
        (0.16, 0.72, 0.134, chrome),
        (0.69, 0.978, 0.081, carbon),
    ):
        pipe((x, y + a * h, z), (x, y + b * h, z), r, col)
    glow(red, (x, y + h - 0.14, z), (0.184, 0.223, 0.184))
    for i in range(2):
        slab(salt, (x, y + h * 0.63 + i * 0.362, z), (0.987 - i * 0.19, 0.086, 0.116))


def vent_group(x, z, y, w, d):
    box(plate, (x, y + 0.38, z), (w, 0.74, d))
    for i in (-1, 1):
        p = V((x + w * i * 0.242, y + 0.804, z))
        r = min(w * 0.179, d * 0.394)
        ferrule(p, AY, r, 0.164, 0.106, chrome, yard.cast, 24)
        rod(p - AY * 0.09, p + AY * 0.028, r - 0.078, rubber, 24, yard.cast)
        for j in range(-4, 5):
            a = j * 0.178
            slab(
                ash,
                p + AY * 0.073 + AZ * (a * r),
                (r * 1.83 * sqrt(1 - a * a), 0.041, 0.046),
            )
        ferrule(p + AY * 0.073, AY, r * 0.38, 0.043, 0.053, chrome, yard.cast, 16)


def arc_panel(xs, front, back, y, depth, colors):
    # A finite-thickness curved panel between variable front/back edges.
    rows = []
    for x in xs:
        a, b = front(x), back(x)
        rows.append(
            [
                V((x, y(x, z) - drop, z))
                for z, drop in ((a, depth), (a, 0), (b, 0), (b, depth))
            ]
        )
    loft(rows, lambda j, i: colors[i], yard.cast)


def span(lo, hi, n):
    return [lo + (hi - lo) * j / n for j in range(n + 1)]


def tidehall():
    """Maritime terminal. Glazed tide gallery under a ribbed ceramic sail."""
    footing(14.91, 9.12, salt)
    doors(brass, porcelain)
    atrium(12.83, 8.86, 6.1)
    facade(12.88, -8.75, 1.12, 6, 12, accent=brass)
    facade(12.88, 8.67, 1.12, 6, 12)
    # A through-height viewing lounge faces the water.
    for s in (-1, 1):
        slab(window, (12.88 * s, 3.61, 0), (0.082, 5.096, 17.57))
        for k in range(-4, 5):
            slab(brass, (13 * s, 3.53, 2.013 * k), (0.214, 5.214, 0.136))
        slab(window, (10.43 * s, 8.027, 0), (0.095, 3.94, 15.446))
        box(porcelain, (10.64 * s, 6.15, 0), (0.713, 0.86, 16.86))
        for j in (-1, 1):
            tube(
                [
                    (s * 14.48, 1.01, j * 7.42),
                    (s * 14.48, 4.1, j * 7.42),
                    (s * 13.21, 7.83, j * 7.42),
                    (s * 10.18, 9.98 + 1.63 * (s > 0), j * 7.42),
                ],
                0.414,
                pearl,
                10,
            )
            tube(
                [
                    (s * 14.05, 0.9, j * 7.09),
                    (s * 14.05, 4.1, j * 7.09),
                    (s * 12.64, 7.54, j * 7.09),
                    (s * 9.94, 10.01 + 1.79 * (s > 0), j * 7.09),
                ],
                0.158,
                brass,
                8,
            )
    for j in (-1, 1):
        facade(10.48, j * 7.751, 6.1, 10, 10, accent=white, lounge=j < 0)

    # Cambered, tapering shell. The span changes shape as it sweeps
    # back, leaving a narrow strip of continuous clerestory glass.
    def roof(x, z):
        t = x / 17.12
        return (
            10.47
            + 5.87 * cos(t * 1.57)
            + 0.315 * x
            - 0.111 * z
            - 0.087 * (z + 1.4) * t * t
            - 2.03 * t
        )

    def tip(x):
        return -11.89 + 4.773 * (x / 17.12) ** 2

    def tail(x):
        return 10.721 - 3.13 * (x / 17.12) ** 2

    xs = span(-17.12, 17.12, 42)
    for i in range(11):

        def a(x, i=i):
            return tip(x) + (tail(x) - tip(x)) * i / 11 + 0.046

        def b(x, i=i):
            return tip(x) + (tail(x) - tip(x)) * (i + 1) / 11 - 0.046

        tone = porcelain if i % 3 else linen
        if i == 5:
            tone = window
        arc_panel(
            xs,
            a,
            b,
            roof,
            0.481,
            (brass if i in (0, 10) else ash, tone, chrome, bronzed),
        )
        if i > 0:
            tube([(x, roof(x, a(x)) - 0.208, a(x)) for x in xs], 0.118, graphite, 6)
    for edge in (tip, tail):
        pts = [(x, roof(x, edge(x)) - 0.226, edge(x)) for x in xs]
        tube(pts, 0.42, brass, 10)
        tube([(x, y - 0.482, z) for x, y, z in pts], 0.133, neon, 6, yard.lit)
    # Swept arches land just outside the window mullions.
    for z in (-8.612, -5.04, 0, 5.04, 7.867):
        pts = []
        for x in span(-14.63, 14.63, 32):
            bend = (0.29 + 0.071 * abs(z)) * x
            y = roof(x, z) - 0.602
            if abs(x) > 11:
                y -= (y - 4.98) * ((abs(x) - 11) / 3.63) ** 2
            pts.append((x, y, z + bend * 0.056))
        tube(pts, 0.298, bronzed, 8)
        tube([(x, y - 0.242, k) for x, y, k in pts], 0.061, warm, 6, yard.lit)
        for s in (-1, 1):
            x, y, k = pts[0 if s < 0 else -1]
            foot = s * 14.85
            tube(
                [(foot, 0.71, k * 0.925), (foot, 3.32, k * 0.94), (x, y, k)],
                0.316,
                pearl,
                9,
            )
            box(plate, (foot, 0.91, k * 0.925), (1.204, 1.766, 1.303))
    # The curtain wall follows the underside of the shell across both
    # gables and over the two returns, including the high side of the sail.
    for s in (-1, 1):
        for left in (True, False):

            def pt(t, left=left, s=s):
                return (t, s * 7.75) if left else (s * 10.43, t)

            ends = span(-10.43, 10.43, 14) if left else span(-7.75, 7.75, 10)
            for a, b in pairwise(ends):
                rows = []
                for t in (a, b):
                    x, z = pt(t)
                    high = roof(x, z) - 0.523
                    low = 9.891
                    rows.append(
                        [
                            V((x, h, z)) + (AZ if left else AX) * d
                            for h, d in (
                                (low, -0.05),
                                (high, -0.05),
                                (high, 0.05),
                                (low, 0.05),
                            )
                        ]
                    )
                loft(rows, window, yard.cast)
                x, z = pt(a)
                high = roof(x, z) - 0.42
                bottom = 12.318 if left and z < 0 and abs(x) < 4.08 else 9.806
                if high > bottom:
                    beam((x, bottom, z), (x, high, z), 0.113, chrome)
            x, z = pt(ends[-1])
            if roof(x, z) > 10.406:
                beam((x, 9.727, z), (x, roof(x, z) - 0.33, z), 0.146, brass)
        # Tubular Y supports continue to the roof. Standing off the
        # glazed returns lets a passenger walk outside along the balcony.
        for j in (-1, 1):
            u = (s * 10.18, 9.98 + 1.63 * (s > 0), j * 7.42)
            for t in (1.1, 4.741):
                q = (s * 8.733, roof(s * 8.733, j * t) - 0.39, j * t)
                tube([u, q], 0.227, pearl, 8)
            x = s * 9.94
            beam(
                (x, 10.01 + 1.79 * (s > 0), j * 7.09),
                (x, roof(x, j * 7.09) - 0.36, j * 7.09),
                0.165,
                brass,
            )
    # Upper gallery railing, rooftop inspection walkway and signal mast.
    rail((-9, 6.036, -8.944), (9, 6.036, -8.944), 1.024, 12, brass)
    rail((-9, 6.036, 8.944), (9, 6.036, 8.944), 1.024, 12, brass)
    slab(sand, (0, 6.157, 0), (20.296, 0.162, 14.735))
    for s in (-1, 1):
        slab(cedar, (0, 6.058, s * 8.577), (25.666, 0.459, 0.552))
        glow(warm, (0, 5.813, s * 8.635), (24.95, 0.037, 0.236))
        palm_box(s * 7.84, 6.214, -5.442, 1.772)
        for j in (-1, 1):
            rail((s * 12.47, 6.08, j * 8.876), (s * 12.47, 6.08, 0), 1.107, 6, brass)
        for j in range(3):
            bench(s * 4.837, 6.198, 3.21 - j * 3.66, jade if j % 2 else blue)
        beam(
            (s * 2.287, 11.435, -7.218),
            (s * 2.287, roof(s * 2.287, -7.218) - 0.438, -7.218),
            0.084,
            brass,
        )
        rail((s * 9, 6.036, -8.944), (s * 12.436, 6.036, -8.944), 1.03, 3, brass)
        slab(plate, (s * 6.243, 0.778, -9.561), (1.918, 0.29, 1.994))
        slab(ash, (s * 6.243, 0.256, -9.561), (1.592, 1.06, 1.611))
        palm_box(s * 6.243, 0.885, -9.784, 0.844)
        for x in (4.41, 7.16, 9.55):
            y = roof(x * s, -4.3) - 2.6
            pipe((x * s, y, -4.3), (x * s, y + 2.27, -4.3), 0.043, bronze)
            ferrule((x * s, y, -4.3), AY, 0.682, 0.117, 0.136, warm, yard.lit, 24)
    slab(brass, (0, 12.31, -7.75), (9.106, 0.191, 0.207))
    display(0, 9.869, -7.218, 8.014)
    # Glazed lift spine with a steel hoist and continuous edge light.
    for s in (-1, 1):
        box(bronze, (1.79 * s, 9.57, 5.52), (0.318, 6.946, 3.544))
        glow(neon, (1.81 * s, 9.57, 3.723), (0.106, 6.882, 0.088))
    slab(window, (0, 9.556, 3.743), (3.463, 6.733, 0.105))
    box(chrome, (0, 7.45, 5.51), (3.411, 2.412, 2.79))
    box(ash, (0, 12.889, 5.499), (3.754, 0.456, 3.915))
    vent_group(0, 5.48, 13.11, 3.732, 2.814)
    x, z = 2.83, 3.52
    y = roof(x, z)
    beacons(x, z, y - 0.44, 19.672 - y + 0.44)


def leafhall():
    """Highland lodge. Three unequal copper folds over a timber gallery."""
    footing(15.84, 9.65, bronzed)
    doors(cedar, salt)
    atrium(14.84, 9.18, 5.836)
    for s in (-1, 1):
        facade(14.88, s * 9.156, 1.1, 5.79, 15, accent=cedar)
        slab(window, (14.94 * s, 3.429, 0), (0.087, 4.94, 18.36))
        for j in range(-4, 5):
            slab(cedar, (15.05 * s, 3.401, 2.191 * j), (0.207, 4.973, 0.207))
        slab(cedar, (15.13 * s, 5.61, 0), (0.414, 0.681, 18.731))
        slab(cedar, (0, 5.714, 9.301 * s), (30.802, 0.564, 0.354))
    # Folded ridges run into the hill. Lamellae inside the folds give
    # depth to the clerestories and cast shadows onto the upper gallery.
    for k, (ctr, w, tip, right, lip) in enumerate(
        (
            (-10.22, 5.36, 13.91, 1.337, 9.352),
            (0.26, 5.693, 18.695, -0.819, 11.495),
            (10.706, 5.14, 11.752, -0.581, 10.221),
        )
    ):
        edge = 6.767

        def height(x, z, ctr=ctr, right=right, w=w, edge=edge, tip=tip, lip=lip):
            dx = x - ctr - right
            share = dx / (w - right if dx >= 0 else w + right)
            return edge + (tip - edge) * max(0, 1 - abs(share)) - 0.061 * (z + lip)

        ridge = ctr + right
        for s in (-1, 1):
            left, r = sorted((ridge, ctr + s * w))

            def a(x, lip=lip, ridge=ridge, w=w):
                return -lip - 0.472 * (1 - abs(x - ridge) / w)

            def b(_x):
                return 9.906

            arc_panel([left, r], a, b, height, 0.382, (brass, 0x2D605C, ash, cedar))
            for x in span(left, r, 8):
                y0, y1 = height(x, a(x)), height(x, b(x))
                beam(
                    (x, y0 + 0.033, a(x)),
                    (x, y1 + 0.033, b(x)),
                    0.098,
                    0x557A6D,
                    0.098,
                    yard.cast,
                )
            # Stepped solar shingles and a slotted smoke vent sit between
            # the standing seams, following both rafter and ridge slopes.
            a = V((left, height(left, 0), 0))
            b = V((r, height(r, 0), 0))
            across = (b - a).normalized()
            rise = V((0, -0.061, 1))
            normal = rise.cross(across).normalized()
            axes = (across, normal, across.cross(normal))
            length = (b - a).length
            for p in (1, 2, 4, 5, 6):
                for j in range(4):
                    z = -6.32 + j * 4.134
                    v = a.lerp(b, (p + 0.5) / 8) + rise * z + normal * 0.106
                    slab(0x122D35, v, (length / 8 - 0.111, 0.121, 3.883), axes)
                    tone = 0x426473 if (p + j) % 2 else 0x324D5A
                    slab(
                        tone,
                        v + normal * 0.067,
                        (length / 8 - 0.164, 0.036, 3.767),
                        axes,
                    )
                    for t in (-1, 0, 1):
                        slab(
                            chrome,
                            v + normal * 0.095 + axes[2] * t * 0.947,
                            (length / 8 - 0.163, 0.013, 0.021),
                            axes,
                        )
            for z in (-3.485, 4.435):
                p = a.lerp(b, 3.51 / 8) + rise * z + normal * 0.134
                shutter(p, axes, length / 8 - 0.11, 4.435, 13)
            for z in (-lip + 0.104, 9.61):
                base = V((ctr + s * w, 5.703, z))
                high = V((ridge, height(ridge, z) - 0.367, z))
                beam(base, high, 0.361, bronzed, 0.38)
                beam(base + AY * 0.12, high + AY * 0.18, 0.092, warm, 0.101, yard.lit)
            # Mullions of each glass gable follow the same rafter angle.
            for z in (-8.771, 8.808):
                pts = span(left, r, 5)
                for xa, xb in pairwise(pts):
                    topA = height(xa, z) - 0.486
                    topB = height(xb, z) - 0.486
                    low = 5.19
                    rows = [
                        [
                            V((x, y, z + delta))
                            for y, delta in (
                                (low, -0.04),
                                (h, -0.04),
                                (h, 0.04),
                                (low, 0.04),
                            )
                        ]
                        for x, h in ((xa, topA), (xb, topB))
                    ]
                    loft(rows, window, yard.cast)
                    # Steel header spans the display. Leave the lower glass uninterrupted.
                    if k == 1 and z < 0 and abs(xa) < 3.623:
                        low = 11.184
                    if topA > low:
                        slab(
                            cedar,
                            (xa, (low + topA) * 0.5, z),
                            (0.129, topA - low, 0.223),
                        )
            for z in range(-8, 9, 4):
                beam(
                    (ctr + s * w, 5.29, z),
                    (ridge, height(ridge, z) - 0.308, z),
                    0.195,
                    cedar,
                    0.25,
                    yard.cast,
                )
        for j in range(3):
            x = ctr + (j - 1) * 1.58
            length = 1.364 + 0.559 * j + 0.32 * k
            y = height(x, -5.113) - 0.428
            pipe((x, y, -5.317), (x, y - length, -5.317), 0.034, brass)
            glow(warm, (x, y - length, -5.317), (0.25, 0.818, 0.266))
        beam(
            (ridge, height(ridge, -lip) - 0.11, -lip - 0.614),
            (ridge, height(ridge, 10.05) - 0.11, 10.05),
            0.271,
            brass,
        )
    # Crossover bridges lead out of the central hall. The copper-roofed
    # sawtooth windows expose the seating, gallery, and lift from outside.
    box(cedar, (0, 5.894, 0), (30.223, 0.356, 18.434))
    box(ash, (0, 7.096, 5.483), (4.992, 2.173, 4.94))
    for s in (-1, 1):
        x = -0.519 + s * 2.694
        box(cedar, (x, 8.393, 3.638), (0.318, 4.86, 3.542))
        tube(
            [(x, 6.04, 1.9), (x, 10.44, 1.9), (-0.519 + s * 1.981, 11.736, 1.9)],
            0.103,
            brass,
        )
        bench(s * 9.876, 6.066, -4.663, 0x497977)
        bench(s * 10.241, 6.066, 0.493, 0x88634A)
        palm_box(s * 4.013, 6.085, -6.612, 1.289)
        palm_box(s * 6.151, 0.88, -9.697)
        slab(sand, (s * 2.69, 7.689, -8.359), (0.146, 3.48, 0.162))
        beam(
            (s * 1.932, 10.567, -8.404),
            (s * 1.932, height(s * 1.932, -8.404) - 0.299, -8.404),
            0.072,
            brass,
        )
        box(chrome, (s * 7.231, 0.795, 10.85), (4.217, 1.817, 1.782))
        vent_group(s * 7.231, 10.85, 1.69, 4.316, 1.952)
        for j in (-1, 1):
            tube(
                [
                    (s * 6.389 + j * 0.183, 1.046, 10.76),
                    (s * 5.665 + j * 0.183, 1.046, 10.76),
                    (s * 5.665 + j * 0.183, 4.673, 10.76),
                    (s * 5.665 + j * 0.183, 4.96, 9.127),
                ],
                0.139,
                brass,
            )
        for i in range(4):
            x = s * (6.441 + 2.496 * i)
            slab(chrome, (x, 5.443, -9.321), (2.321, 0.407, 0.286))
            glow(warm, (x, 5.362, -9.493), (1.99, 0.112, 0.09))
            seam(cedar, (x, 5.777, -9.654), (2.212, 0.221, 1.17))
        for i in (-1, 1):
            rail(
                (s * 7.373, 6.056, 8.321 * i),
                (s * 13.662, 6.056, 8.321 * i),
                1.02,
                5,
                brass,
            )
    slab(cedar, (0, 11.189, -8.761), (7.341, 0.207, 0.326))
    display(0, 9.29, -8.404, 6.82)
    for x in (-15.42, -5.38, 5.4, 15.51):
        for s in (-1, 1):
            z = s * 9.881
            box(ash, (x, 1, z), (1.04, 1.784, 1.021))
            beam((x, 1.488, z), (x, 5.921, z), 0.493, cedar, 0.463)
            for u in (-1, 1):
                if abs(x) > 14 and u * x > 0:
                    continue
                beam((x, 3.16, z), (x + u * 1.26, 6.133, z), 0.246, cedar, 0.22)
            for y in (1.91, 2.95, 5.616):
                slab(bronze, (x, y, z), (0.572, 0.144, 0.58))
            glow(light, (x, 3.652, z + 0.256 * s), (0.155, 0.986, 0.088))


def trim_facets(path):
    """The 0.7 mm packing pitch can collapse Blender bevel slivers.
    Test the integer vertices after packing. Keep only referenced corners,
    preserving the glass material ID and the emissive layer's independent IDs.
    """
    import struct

    raw = path.read_bytes()
    signature, w, v, n, g, m = struct.unpack_from("<4s5I", raw)
    assert signature == b"SWF1" and v == w
    cursor = 24 + (w + 3 & ~3)
    masks = bytearray()
    sizes = []
    packed = bytearray()
    for layer, (count, entries) in enumerate(((v, n), (g, m))):
        start = cursor
        cursor += count * 12
        index = {}
        faces = bytearray()
        for i, j, k in struct.iter_unpack("<3I", raw[cursor : cursor + 4 * entries]):
            a, b, c = [
                struct.unpack_from("<3h", raw, start + p * 12) for p in (i, j, k)
            ]
            x, y, z = [q - p for p, q in zip(a, b)]
            u, t, r = [q - p for p, q in zip(a, c)]
            if y * r == z * t and z * u == x * r and x * t == y * u:
                continue
            for p in (i, j, k):
                if p not in index:
                    index[p] = len(index)
                    packed.extend(raw[start + p * 12 : start + p * 12 + 12])
                    if not layer:
                        masks.append(raw[24 + p])
                faces.extend(struct.pack("<I", index[p]))
        cursor += 4 * entries
        packed.extend(faces)
        sizes.extend((len(index), len(faces) // 4))
    assert cursor == len(raw)
    path.write_bytes(
        struct.pack("<4s5I", signature, len(masks), *sizes)
        + masks
        + bytes(-len(masks) % 4)
        + packed
    )
    return (sizes[1] + sizes[3]) // 3


def display(x, h, z, w):
    # A two-sided strip board with three status rows. The windows and
    # pillars occlude it as the viewpoint changes.
    p = V((x, h, z))
    box(graphite, p, (w, w * 0.422, 0.338))
    for s in (-1, 1):
        for j in range(3):
            q = p + V((0, (0.123 - j * 0.124) * w, s * 0.171))
            slab(navy, q, (w * 0.926, 0.105 * w, 0.033))
            glow(
                [warm, neon, amber][j],
                q + V((-w * 0.373, 0, s * 0.021)),
                (w * 0.103, 0.062 * w, 0.019),
            )
            for k in range(3):
                a = (k * 0.22 - 0.146) * w
                glow(
                    iris if k == 0 else light,
                    q + V((a, 0, s * 0.021)),
                    (w * (0.13 + 0.031 * ((j + k) % 2)), 0.021 * w, 0.041),
                )
        pipe(
            (x + s * w * 0.285, h + w * 0.159, z),
            (x + s * w * 0.285, h + w * 0.319, z),
            0.061,
            brass,
        )


def bench(x, y, z, color=navy):
    for j in range(3):
        a = x + (j - 1) * 0.842
        seam(color, (a, y + 0.431, z), (0.764, 0.209, 0.638))
        seam(color, (a, y + 0.824, z + 0.306), (0.764, 0.69, 0.145))
    for s in (-1, 1):
        slab(plate, (x + s * 0.91, y + 0.176, z), (0.156, 0.361, 0.427))
    beam((x - 1.16, y + 0.256, z), (x + 1.16, y + 0.256, z), 0.129, chrome)


def palm_box(x, y, z, scale=1):
    spool(
        (x, y, z),
        [
            (0, 0.57),
            (0.77, 0.69),
            (0.89, 0.68),
            (0.91, 0.55),
            (0.613, 0.52),
            (0.06, 0.49),
        ],
        [porcelain, brass, brass, ash],
        20,
    )
    rod((x, y + 0.73, z), (x, y + 0.878, z), 0.586, carbon, 16, yard.cast)
    # Curved, folded leaves around an actual root crown.
    for j in range(19):
        a = j * 2.399
        reach = scale * (0.61 + 0.53 * cos(j * 1.941))
        h = scale * (0.93 + 0.518 * sin(j * 3.761))
        base = V((x, y + 0.78, z))
        d = AX * cos(a) + AZ * sin(a)
        v = AX * sin(a) - AZ * cos(a)
        tone = [0x386047, 0x63833B, 0x43703B, 0x7F9C47][j % 4]
        rows = []
        for t in span(0, 1, 6):
            p = base + AY * (h * (1.592 * t - 0.703 * t * t)) + d * reach * t**1.82
            w = (0.012 + 0.12 * sin(t * pi)) * scale
            rows.append([p + v * w, p + AY * w * 0.576, p - v * w, p - AY * 0.021])
        loft(rows, tone, yard.cast)


def pod(stations, paint, power=0.551, subdivisions=24):
    # A rounded pressure vessel running east to west. Each station
    # contains X, centre height, depth, half-height and half-breadth.
    contour = section(subdivisions, power, pi / subdivisions)
    ribs = [loop((x, y, z), AY * ry, AZ * rz, contour) for x, y, z, ry, rz in stations]
    loft(ribs, paint, yard.cast)


def freeze_leg(x, z, s):
    """Leveled snow shoe and paired hydraulic lift."""
    p = V((x, 0.34, z))
    box(plate, p, (4.285, 0.804, 3.47))
    box(salt, p + AY * 0.497, (3.639, 0.214, 3.066))
    box(night, p + AY * 0.704, (2.183, 0.349, 1.915))
    for side in (-1, 1):
        base = p + AX * 0.463 * side + AY * 0.54
        tip = V((base.x, 5.356, z * 0.796))
        stem = (tip - base).normalized()
        pipe(base, tip, 0.229, chrome, n=12)
        pipe(base, base + stem * 2.384, 0.357, orange, n=12)
        for j in (1, 1.718):
            ferrule(base + stem * j, stem, 0.396, 0.149, 0.104, plate, yard.cast, 12)
        tube(
            [
                base + AZ * s * 0.473,
                base + AY * 1.14 + AZ * 0.43 * s,
                tip - AY * 0.585 + AZ * s * 0.57,
                tip,
            ],
            0.066,
            rubber,
        )
    box(carbon, (x, 4.74, z * 0.786), (2.638, 0.812, 1.919))
    beam(p + AY * 0.82, (x - copysign(2.586, x), 5.633, z * 0.677), 0.273, plate, 0.347)
    glow(warm, (x, 4.34, z * 0.812), (0.85, 0.138, 0.611))


def firnhall():
    """Polar field lab carried above drifting ice on hydraulic feet."""
    doors(orange, pearl)
    # Pressure lock with a two-storey core, deck and equipment hatches.
    box(carbon, (0, 2.9, -4.109), (8.81, 6.54, 10.06))
    for s in (-1, 1):
        box(orange, (s * 4.502, 2.981, -4.718), (0.57, 6.112, 9.633))
        for j in range(5):
            box(salt, (s * 4.636, 2.851, -8.497 + j * 1.842), (0.414, 3.67, 1.72))
        freeze_leg(11.836 * s, 7.255, 1)
        freeze_leg(11.836 * s, -7.255, -1)
    for j in range(2):
        z = 4.658 - 9.316 * j
        box(ash, (0, 4.86, z), (28.668, 0.627, 0.929))
        for s in (-1, 1):
            for i in range(3):
                a = V((s * (1.19 + 3.405 * i), 4.61, z))
                b = V((s * (1.19 + 3.405 * (i + 1)), 3.365, z))
                beam(a, b, 0.134, plate)
                beam(a - AY * 1.245, b + AY * 1.245, 0.134, plate)
                beam(a - AY * 1.245, b, 0.177, slate)
            beam((s * 11.481, 3.165, z), (s * 11.481, 4.843, z), 0.25, chrome)
    # A continuous strip of windows separating the pressure shells.
    rustred = 0x8C3027
    paprika = 0xB74926
    pod(
        [
            (-16.631, 7, 0, 0.241, 4.814),
            (-15.884, 6.69, 0, 0.88, 6.246),
            (-14.463, 6.547, 0, 1.24, 7.14),
            (-11, 6.418, 0, 1.552, 7.45),
            (0, 6.388, 0, 1.567, 7.515),
            (11, 6.418, 0, 1.552, 7.45),
            (14.463, 6.547, 0, 1.24, 7.14),
            (15.884, 6.69, 0, 0.88, 6.246),
            (16.631, 7, 0, 0.241, 4.814),
        ],
        lambda j, k: night if 8 < k < 14 else paprika if j in (2, 3, 4, 5) else rustred,
        0.468,
    )
    pod(
        [
            (-17.006, 11.088, 0, 0.341, 4.959),
            (-16.511, 11.357, 0, 0.737, 6.112),
            (-13.544, 11.95, 0, 1.554, 7.623),
            (-9.38, 12.254, 0, 1.965, 7.728),
            (8.42, 12.254, 0, 1.965, 7.728),
            (13.544, 11.95, 0, 1.554, 7.623),
            (16.511, 11.357, 0, 0.737, 6.112),
            (17.006, 11.088, 0, 0.341, 4.959),
        ],
        lambda j, k: (
            pearl
            if k in (6, 7, 14, 15, 16) or k < 3 or k >= 21
            else rustred
            if j in (0, 6)
            else paprika
        ),
        0.493,
    )
    for s in (-1, 1):
        facade(14.93, 6.781 * s, 7.593, 11.106, 16, accent=pearl)
        box(ash, (0, 7.923, s * 6.889), (29.836, 0.31, 0.37))
        box(ash, (0, 10.586, s * 7.078), (30.017, 0.333, 0.601))
        slab(carbon, (0, 10.38, s * 7.26), (27.781, 0.156, 0.189))
        glow(light, (0, 10.382, s * 7.383), (26.107, 0.062, 0.113))
        slab(plate, (15.399 * s, 9.343, 0), (1.007, 4.11, 13.829))
        box(rustred, (15.931 * s, 9.136, 0), (0.496, 3.852, 10.224))
        for j in range(4):
            slab(salt, (s * 16.225, 9.231, (j - 1.5) * 1.987), (0.173, 2.535, 1.687))
            slab(navy, (s * 16.349, 9.231, (j - 1.5) * 1.987), (0.093, 1.625, 1.262))
            glow(warm, (s * 16.401, 9.791, (j - 1.5) * 1.987), (0.088, 0.083, 1.134))
        for x in (-12.111, -6.344, 6.344, 12.111):
            tube(
                [
                    (x, 5.517, s * 5.275),
                    (x, 6.533, s * 7.656),
                    (x, 7.775, s * 7.126),
                    (x, 10.472, s * 7.528),
                    (x, 11.845, s * 7.89),
                    (x, 13.47, s * 6.414),
                ],
                0.164,
                salt,
            )
        for i in range(8):
            slab(night, ((i - 3.5) * 3.632, 6.661, s * 7.466), (3.246, 0.063, 0.127))
        # Elevated catwalk below the airlock.
        for x in (-9.311, -3.192, 3.192, 9.311):
            bench(x, 7.971, 4.213 * s, slate)
            glow(warm, (x, 10.249, 4.014 * s), (4.34, 0.162, 0.319))
    box(night, (0, 10.647, 0), (29.893, 0.471, 13.843))
    for s in (-1, 1):
        vent_group(8.156 * s, 1.28, 13.93, 6.038, 4.521)
        for x in (-12.277, -6.128, 6.349, 11.938):
            tube(
                [(x, 13.214, s * 6.456), (x, 14.295, s * 4.943), (x, 14.348, 0)],
                0.079,
                plate,
            )
        beam((3.199 * s, 14.278, 5.216), (3.199 * s, 14.278, -4.991), 0.176, chrome)
        box(orange, (s * 4.411, 12.444, 7.493), (1.984, 0.973, 0.452))
        glow(light, (s * 4.411, 12.436, 7.748), (1.715, 0.118, 0.142))
    beacons(-2.881, -3.17, 14.129, 3.55)
    # Ice radar and heater umbilicals.
    spool(
        (2.28, 14, 2.41),
        [(0, 1.673), (0.61, 1.672), (0.826, 1.386), (0.944, 0.142)],
        plate,
    )
    spool(
        (2.28, 14.702, 2.41),
        [
            (0, 1.479),
            (0.53, 1.49),
            (1.132, 1.324),
            (1.638, 0.969),
            (1.929, 0.439),
            (1.985, 0.02),
        ],
        porcelain,
    )
    ring(15.156, 1.512, orange, 0.127, 0.183, 32, x=2.28, z=2.41)
    for i in range(4):
        x = (i - 1.5) * 0.833
        tube(
            [
                (x, 0.117, 2.882),
                (x, 0.734, 2.882),
                (x, 1.173, 2.317),
                (x, 1.173, -0.616),
                (x, 4.956, -0.916),
            ],
            0.23,
            bronze,
            10,
        )
    # Snow screen and exposed service route. Insulated cable trays pass
    # under the lab and rise at both of the outer pressure bulkheads.
    box(plate, (0, 6.831, 8.59), (29.51, 0.398, 2.379))
    rail((-14.63, 7.041, 9.708), (14.63, 7.041, 9.708), 1.179, 20, chrome)
    for s in (-1, 1):
        for i in range(4):
            x = s * (2.439 + 3.424 * i)
            beam((x, 5.18, 5.801), (x, 6.743, 9.525), 0.134, chrome)
            slab(chrome, (x, 6.88, 9.836), (3.164, 0.239, 0.165))
            glow(light, (x, 6.912, 9.956), (1.78, 0.096, 0.085))
        rail((s * 14.609, 7.034, 7.31), (s * 14.609, 7.034, 9.709), 1.179, 2, chrome)
        for x in (6.014, 12.173):
            box(ash, (s * x, 11.753, -7.646), (0.607, 1.658, 0.391))
            glow(warm, (s * x, 11.689, -7.865), (0.235, 1.102, 0.082))
            for i in range(6):
                slab(
                    ash,
                    (s * (x + 0.28), 6.771 + 0.08 * i, -7.532),
                    (0.454, 0.037, 0.122),
                )
        for z in (-3.67, 3.67):
            for i in range(2):
                xa = (15.542 + i * 0.45) * s
                tube(
                    [
                        (xa, 6.84, z),
                        (xa, 6.08, z),
                        (xa - 3.916 * s, 4.22 + i * 0.373, z),
                        (xa - 9.411 * s, 4.22 + i * 0.373, z),
                    ],
                    0.148,
                    ash if i else chrome,
                )
        for x in (1.679, 4.134, 8.661, 11.12):
            # Upper white panel with narrow expansion gaps.
            a = s * x
            seam(pearl, (a, 11.836, -7.723), (1.998, 0.928, 0.116))
            slab(slate, (a, 11.576, -7.805), (1.72, 0.078, 0.074))
    display(0, 9.113, -7.642, 5.498)
    slab(chrome, (0, 7.887, -7.505), (6.315, 0.271, 1.497))
    for s in (-1, 1):
        beam((s * 2.262, 7.489, -6.738), (s * 2.262, 7.857, -7.853), 0.148, chrome)
        beam((s * 1.586, 10.623, -7.626), (s * 1.586, 10.623, -7.046), 0.138, chrome)


def iris_dome(origin, radius, rise, tone, n=28):
    """Segmented pressure vault. Curved inner and outer surfaces share
    a closed perimeter, with actual gaps bridged by the frame below."""

    def point(a, b, d=0):
        r = (radius + d) * cos(b)
        return origin + V((sin(a) * r, sin(b) * (rise + d), -cos(a) * r))

    def panel(i, a, b, low, high, col):
        rows = []
        for angle in span(a, b, 3):
            arc = span(low, high, 3)
            rows.append(
                [point(angle, q) for q in arc]
                + [point(angle, q, -0.214) for q in reversed(arc)]
            )
        loft(rows, col, yard.cast)

    courses = [0.012, 0.339, 0.547, 0.828, 1.055, 1.34]
    for j, (low, high) in enumerate(pairwise(courses)):
        for i in range(n):
            a, b = i * tau / n, (i + 1) * tau / n
            color = tone(i, j)
            panel(i, a + 0.003, b - 0.003, low + 0.004, high - 0.004, color)
        tube(
            [point(a, high, -0.05) for a in span(0, tau, n * 3)],
            0.126 if j in (0, 4) else 0.08,
            brass if j == 0 else plate,
        )
    for i in range(n):
        a = i * tau / n
        tube(
            [point(a, b, -0.019) for b in span(0.014, 1.34, 18)],
            0.088 if i % 4 else 0.151,
            ash if i % 4 else salt,
        )
        if i % 4 == 0:
            tube(
                [point(a, b, 0.139) for b in span(0.47, 0.996, 6)],
                0.041,
                warm,
                6,
                yard.lit,
            )


def domehall():
    """Lunar arrival lock. A low regolith shield, screened skylights,
    and a pressure vault bolted to a metal ring."""
    doors(chrome, linen)
    center = V((0, 0, 0.94))
    spool(
        center,
        [
            (-0.447, 13.642),
            (0.542, 13.703),
            (1.535, 13.551),
            (2.089, 13.32),
            (4.428, 12.21),
            (4.656, 12.22),
            (4.656, 0.085),
            (-0.313, 0.085),
        ],
        [night, ash, plate, 0x847D78, chrome, ash],
        64,
    )
    for h, r, d, col in (
        (0.821, 13.968, 0.432, plate),
        (2.21, 13.41, 0.197, brass),
        (4.128, 12.876, 0.396, pearl),
        (4.53, 12.427, 0.323, night),
    ):
        ring(h, r, col, d, 0.732, 64, z=center.z)

    def tile(i, j):
        if j == 0 or (j in (2, 3) and (i % 7 in (1, 2))):
            return window
        if j == 1 and i % 4 == 2:
            return brass
        return (porcelain, salt, pearl, 0xD6D6D2, 0xBEC6C6)[(i * 17 + 13 * j) % 5]

    iris_dome(center + AY * 4.66, 12.116, 10.242, tile)
    spool(
        center + AY * 14.419,
        [(0, 3.039), (0.488, 2.747), (0.688, 2.749), (0.929, 2.267), (0.961, 0.017)],
        [plate, brass, chrome, salt],
        48,
    )
    ring(15.345, 2.341, iris, 0.092, 0.182, 48, yard.lit, z=center.z)
    spool(
        center + AY * 15.365,
        [(0, 1.992), (0.352, 1.375), (0.854, 0.82), (1.081, 0.209), (1.079, 0.017)],
        [graphite, salt, pearl, night],
        32,
    )
    ring(16.391, 0.441, amber, 0.146, 0.314, 18, yard.lit, z=center.z)
    # Front pressure tunnel keyed under the main atrium.
    box(plate, (0, 4.623, -10.284), (9.915, 0.735, 4.21))
    for i in range(18):
        a = tau * i / 18
        if i in (0, 1, 17, 4, 5, 9, 13, 14):
            continue
        u = V((sin(a), 0, -cos(a)))
        v = u.cross(AY)
        p = center + u * 13.57
        slab(chrome, p + AY * 0.439, (2.188, 1.361, 1.849), (v, AY, u))
        # Inclined hinge clamps and exterior tie rods.
        tube(
            [
                p + u * 0.777 + AY * 0.762,
                p + u * 0.717 + AY * 1.477,
                p - u * 0.87 + AY * 4.341,
                p - u * 1.449 + AY * 4.49,
            ],
            0.241,
            pearl,
        )
        for side in (-1, 1):
            start = p + v * (side * 0.672)
            beam(
                start + u * 0.631 + AY * 0.822,
                start - u * 1.164 + AY * 4.629,
                0.133,
                ash,
            )
            glow(
                warm, start + u * 0.988 + AY * 0.817, (0.299, 0.089, 0.071), (v, AY, u)
            )
    # Interior freight decks and rotating machinery enclosure.
    spool(
        center + AY * 4.58,
        [(0, 2.533), (4.1, 2.533), (4.6, 2.167), (9.94, 2.167), (9.973, 0.075)],
        [slate, bronze, chrome, plate],
    )
    for i in range(14):
        a = i * tau / 14
        glow(
            warm,
            center + V((2.62 * sin(a), 7.082, -2.62 * cos(a))),
            (0.247, 4.535, 0.247),
        )
    for s in (-1, 1):
        bench(s * 3.61, 4.691, -7.798, blue)
        bench(s * 5.38, 4.691, -5.887)
        bench(s * 7.595, 4.691, -2.135)
        bench(s * 7.595, 4.691, 3.767)
    # The guidance panel hangs over the entrance and clears the mullions.
    for s in (-1, 1):
        beam((s * 3.167, 5.092, -12.136), (s * 3.167, 8.469, -11.884), 0.192, pearl)
        beam((s * 3.055, 8.24, -12.093), (s * 3.055, 8.267, -9.796), 0.22, brass)
    display(0, 6.887, -12.186, 7.613)
    box(ash, (0, 8.641, -11.448), (8.403, 0.351, 2.543))
    # Shielded transfer collar with a recessed circular pressure hatch.
    hub = V((-13.383, 3.174, 0.948))
    profile = [
        (-1.391, 2.56),
        (0.13, 2.56),
        (0.627, 2.931),
        (1.537, 2.931),
        (1.673, 2.419),
        (3.664, 2.419),
        (4.016, 2.687),
        (4.461, 2.687),
        (4.46, 1.988),
        (3.709, 1.989),
        (3.689, 0.058),
        (-1.391, 0.058),
    ]
    revolve(
        hub,
        -AX,
        profile,
        [
            plate,
            chrome,
            porcelain,
            brass,
            slate,
            plate,
            brass,
            pearl,
            carbon,
            ash,
            night,
        ],
        36,
        yard.cast,
    )
    for d in (1.873, 2.406, 2.939, 3.472):
        ferrule(hub - AX * d, AX, 2.617, 0.168, 0.269, salt, yard.cast, 32)
    ferrule(hub - AX * 4.503, AX, 2.377, 0.141, 0.139, neon, yard.lit, 32)
    ferrule(hub - AX * 3.852, AX, 1.253, 0.242, 0.553, brass, yard.cast, 24)
    rod(hub - AX * 4.072, hub - AX * 3.87, 0.741, window, 24, yard.cast)
    for s in (-1, 1):
        box(plate, (-15.301, 0.389, 1 + s * 1.477), (4.683, 1.321, 0.996))
        tube(
            [
                (-16.798, 1, 1 + s * 1.507),
                (-16.798, 2.946, 1 + s * 2.654),
                (-16.798, 4.12, 1 + s * 2.49),
                (-16.798, 5.681, 1 + s * 0.817),
            ],
            0.128,
            bronze,
        )
    # Heater exchangers, cable trays and a pair of insulated service tanks.
    for i in range(2):
        z = -1.748 + 3.49 * i
        spool(
            (14.707, 0.69, z),
            [
                (-0.91, 1.073),
                (0.337, 1.484),
                (4.866, 1.484),
                (5.566, 1.224),
                (5.914, 0.88),
                (6.114, 0.229),
                (6.126, 0.036),
            ],
            [ash, pearl, brass, plate, salt, graphite],
            22,
        )
        for y in (1.12, 1.72, 4.726, 5.331):
            ring(y, 1.572, chrome, 0.156, 0.196, 22, x=14.707, z=z)
        tube(
            [
                (14.7, 6.281, z),
                (14.7, 7.047, z),
                (14.381, 7.436, z),
                (13.62, 7.436, z),
                (10.88, 6.868, z),
            ],
            0.153,
            brass,
            9,
        )
        box(ash, (14.707, 0.217, z), (3.449, 0.874, 3.299))
    box(ash, (0, 0.986, 15.109), (8.144, 2.669, 3.261))
    for s in (-1, 1):
        vent_group(s * 1.97, 15.097, 2.265, 3.86, 2.853)
        for i in range(3):
            z = 14.119 + i * 0.719
            tube(
                [
                    (s * 3.948, 1.038, z),
                    (s * 4.647, 1.52, z),
                    (s * 5.003, 2.011, z - 0.784),
                    (s * 5.003, 4.967, 11.498),
                ],
                0.19,
                chrome,
            )
            glow(amber, (s * (1.051 + i * 0.916), 1.51, 16.784), (0.574, 0.087, 0.14))


def textile(point, u0, u1, tone, n=16, m=16, depth=0.099):
    """Double roof membrane carried by its four edges, including the
    cut edge around each ventilation slit. Bottom faces have real depth."""
    top = [point(u, v) for u in span(u0, u1, n) for v in span(-1, 1, m)]
    below = len(top)
    verts = top + [p - AY * depth for p in top]
    faces = []
    for i in range(n):
        for j in range(m):
            a = i * (m + 1) + j
            face = (a, a + 1, a + m + 2, a + m + 1)
            faces.extend((face, tuple(v + below for v in reversed(face))))
    rim = list(range(m + 1))
    rim.extend(i * (m + 1) + m for i in range(1, n + 1))
    rim.extend(n * (m + 1) + i for i in range(m - 1, -1, -1))
    rim.extend(i * (m + 1) for i in range(n - 1, 0, -1))
    for a, b in zip(rim, rim[1:] + rim[:1]):
        faces.append((b, a, a + below, b + below))
    yard.cast.shape(verts, faces, tone)


def shadehall():
    """Solar study pavilion. A shaded colonnade and wind scoops
    beneath a saddle roof. Service modules are in the lee at the rear."""
    footing(13.88, 9.217, 0xAC7452)
    doors(blue, sand)
    atrium(12.6, 8.89, 5.887, tint=bronze)
    facade(12.685, -8.695, 1.107, 5.774, 12, accent=brass)
    facade(12.685, 8.695, 1.107, 5.774, 12)
    for x in (-11.793, 11.793):
        box(0xA96745, (x, 3.37, 0), (3.612, 5.883, 16.763))
        for j in range(-5, 6):
            slab(sand, (x, 5.698, j * 1.507), (4.65, 0.584, 0.317))
            box(linen, (x, 4.938, j * 1.507), (3.761, 0.578, 1.327))
    for s in (-1, 1):
        # A screened loading court and exterior duct work on the return.
        for j in (-1, 1):
            x = s * 13.911
            box(0x614438, (x, 2.989, j * 5.17), (0.577, 3.539, 5.594))
            for i in range(7):
                y = 1.722 + 0.408 * i
                slab(
                    brass if i % 3 == 0 else cedar,
                    (x + s * 0.361, y, j * 5.17),
                    (0.451, 0.143, 5.557),
                )
            box(ash, (s * 14.37, 2.936, j * 1.856), (0.65, 3.981, 0.657))
            glow(warm, (s * 14.717, 3.364, j * 1.856), (0.136, 1.647, 0.138))
            tube(
                [
                    (s * 14.053, 1.122, j * 8.61),
                    (s * 14.779, 1.61, j * 7.577),
                    (s * 14.779, 4.466, j * 7.577),
                    (s * 13.544, 5.484, j * 7.577),
                ],
                0.126,
                brass,
            )
        box(blue, (s * 14.103, 2.456, 0), (0.381, 3.42, 3.22))
        slab(chrome, (s * 14.309, 2.595, 0), (0.19, 3.451, 0.121))
        slab(ash, (s * 15.006, 0.331, 0), (2.218, 0.738, 3.933))
        for i in range(3):
            slab(
                plate,
                (s * (16.274 + 0.28 * i), 0.233 - 0.122 * i, 0),
                (0.31, 0.618, 3.91),
            )
        for i in range(5):
            x = (2.13 * i + 1.67) * s
            slab(bronze, (x, 5.513, 9.843), (0.129, 0.569, 1.945))
            glow(warm, (x, 5.463, 10.879), (0.214, 0.158, 0.152))
        box(sand, (0, 5.813, s * 9.131), (27.801, 0.651, 1.594))
        glow(amber, (0, 5.607, 9.941 * s), (25.901, 0.118, 0.071))
        for x in (-13.449, -9.538, -6.152, 6.152, 9.538, 13.449):
            p = V((x, 0.61, s * 9.188))
            box(0xB5815B, p + AY * 2.481, (0.687, 5.094, 0.938))
            tube(
                [
                    p + AY * 3.168,
                    p + AY * 4.873 + AZ * 0.383 * s,
                    p + AY * 5.588 + AZ * 0.38 * s,
                ],
                0.155,
                brass,
            )
            slab(plate, p + AY * 0.142, (1.127, 1.712, 1.29))
            glow(light, p + V((0, 1.511, 0.522 * s)), (0.116, 1.605, 0.091))
        for j in range(9):
            x = s * (6.877 + j * 0.831)
            slab(0xA76B45, (x, 7.148, -7.307), (0.272, 2.28, 1.202))
            slab(sand, (x, 7.148, -7.948), (0.283, 2.264, 0.144))
        box(0x99513B, (s * 9.861, 7.126, 0), (6.51, 2.279, 14.111))
        box(linen, (s * 9.878, 8.504, 0), (7.174, 0.59, 15.724))
        # The turned lips of the wind traps face away from blowing sand.
        for j in range(4):
            z = (j - 1.5) * 3.253
            box(chrome, (s * 10.64, 9.078, z), (3.281, 0.723, 2.923))
            slab(ash, (s * 12.356, 9.131, z), (0.143, 0.482, 2.516))
            for i in (-1, 0, 1):
                slab(brass, (s * 12.477, 9.149 + i * 0.157, z), (0.315, 0.053, 2.572))
        for j in (-1, 1):
            box(0xC48E61, (s * 14.884, 0.952, j * 10.85), (1.773, 2.54, 1.795))
            plate_at = (s * 14.884, 2.216, j * 10.85)
            box(plate, plate_at, (1.566, 0.365, 1.566))
    facade(6.455, -6.757, 5.982, 9.805, 6, accent=brass)
    facade(6.455, 6.757, 5.982, 9.805, 6, accent=brass)
    box(0xAB6241, (0, 9.883, 0), (13.91, 0.74, 14.977))
    for i in range(7):
        beam(
            ((i - 3) * 1.98, 9.422, -7.249),
            ((i - 3) * 1.98, 9.422, 7.249),
            0.242,
            bronze,
        )
        glow(light, ((i - 3) * 1.98, 9.218, 0.87), (0.113, 0.184, 8.472))
    display(0, 7.715, -7.289, 6.55)
    for s in (-1, 1):
        box(plate, (s * 5.514, 0.661, 10.788), (6.163, 1.663, 1.953))
        for j in range(2):
            vent_group(s * (4.061 + 2.89 * j), 10.804, 1.403, 2.702, 1.943)
        bench(s * 4.462, 5.887, -3.638, blue)
        beam((s * 1.875, 8.624, -7.289), (s * 1.875, 9.841, -7.289), 0.142, brass)

    # Opposite corners carry the longest stays; the valley clears the
    # clerestory and vents even along its lowest diagonal.
    def sail(u, v):
        x = 15.966 * u * (0.887 + 0.113 * v * v)
        z = 11.932 * v * (0.8 + 0.2 * u * u)
        y = (
            12.384
            + 2.855 * u * v
            + 1.46 * u * u
            + 0.621 * v * v
            - 0.881 * (1 - u * u) * (1 - v * v)
        )
        return V((x, y, z))

    for i in range(12):
        a, b = i / 6 - 1, (i + 1) / 6 - 1
        tone = 0xF1D7A9 if i % 3 else 0xEDC48D
        if i in (2, 9):
            tone = 0xB27C47
        textile(sail, a + 0.0021, b - 0.0021, tone, 4, 22, 0.143)
        if i:
            pts = [sail(a, t) - AY * 0.124 for t in span(-1, 1, 19)]
            tube(pts, 0.122, bronze)
            if i % 2:
                tube([p - AY * 0.115 for p in pts], 0.057, warm, 5, yard.lit)
    for s in (-1, 1):
        for pts in (
            [sail(s, v) for v in span(-1, 1, 31)],
            [sail(u, s) for u in span(-1, 1, 43)],
        ):
            tube(pts, 0.227, brass, 9)
            tube([p - AY * 0.31 for p in pts], 0.165, ash)
        for j in (-1, 1):
            tip = sail(s, j)
            bottom = V((14.884 * s, 2.106, 10.85 * j))
            top = tip + AY * 0.242
            tube([bottom, top], 0.325, porcelain, 12)
            # Cable anchors lie along a sloping mast. Its length differs on the two diagonals.
            for h in (3.74, 6.48):
                v = bottom.lerp(top, (h - bottom.y) / (top.y - bottom.y))
                ferrule(
                    v,
                    (top - bottom).normalized(),
                    0.427,
                    0.322,
                    0.267,
                    chrome,
                    yard.cast,
                    16,
                )
            tube([bottom + AZ * 0.29 * j, tip + AZ * 0.281 * j], 0.095, bronze)
            for k in (0.41, 0.694, 0.92):
                ferrule(
                    bottom.lerp(top, k),
                    (top - bottom).normalized(),
                    0.414,
                    0.236,
                    0.223,
                    plate,
                    yard.cast,
                    14,
                )
            origin = bottom.lerp(tip, 0.558)
            for top in (sail(0.677 * s, j), sail(s, j * 0.47)):
                tube([origin, origin.lerp(top, 0.64) - AY * 0.428, top], 0.19, 0xAD7D50)
            pipe(tip, tip + AY * 0.526, 0.194, plate)
            glow(red, tip + AY * 0.555, (0.224, 0.18, 0.224))
            beam(bottom + AY * 2.401, (s * 12.731, 5.824, 8.874 * j), 0.273, pearl)


def stack(x, z, h, r):
    """Armoured exhaust stack with a flared ceramic lip and baffles."""
    p = V((x, 0, z))
    dims = [
        (0.18, 1.17),
        (0.4, 1.17),
        (0.416, 1.02),
        (0.54, 1.02),
        (0.81, 0.707),
        (0.904, 0.817),
        (0.942, 0.94),
        (1, 0.94),
        (1, 0.73),
        (0.943, 0.718),
        (0.83, 0.635),
        (0.694, 0.56),
        (0.699, 0.065),
        (0.147, 0.065),
    ]
    revolve(
        p,
        AY,
        [(y * h, w * r) for y, w in dims],
        [
            ash,
            bronze,
            graphite,
            plate,
            0x603B30,
            brass,
            rust,
            chrome,
            bronzed,
            night,
            0x653121,
            carbon,
            plate,
        ],
        32,
        yard.cast,
    )
    for i, (t, diameter) in enumerate(
        ((0.435, 1.054), (0.526, 1.082), (0.634, 0.963), (0.776, 0.83), (0.923, 0.945))
    ):
        ring(
            t * h,
            r * diameter,
            brass if i in (0, 3) else plate,
            0.216,
            r * 0.198,
            32,
            x=x,
            z=z,
        )
    for i in range(16):
        a = tau * i / 16
        v = V((sin(a), 0, cos(a)))
        aa = p + v * r * 1.022 + AY * (h * 0.552)
        b = p + v * r * 0.712 + AY * (h * 0.798)
        beam(aa, b, 0.159, ash, 0.361, yard.cast)
        if i % 2 == 0:
            u = p + v * (r * 0.7)
            tube(
                [
                    u + AY * h * 0.754,
                    u + v * 0.431 + AY * h * 0.791,
                    u + v * 0.611 + AY * h * 0.913,
                ],
                0.098,
                brass,
            )
            glow(amber, p + v * r * 0.967 + AY * (h * 0.952), (0.164, 0.115, 0.144))
    for j in range(-3, 4):
        t = j * 0.139
        d = r * sqrt(0.622**2 - t * t)
        beam(
            p + V((-d, h * 0.901, r * t)),
            p + V((d, h * 0.901, r * t)),
            0.113,
            graphite,
            0.244,
            yard.cast,
        )
    for f in (0.819, 0.869):
        ring(
            h * f,
            r * (0.624 + (f - 0.819) * 0.62),
            0xFF824B,
            0.207,
            0.159,
            32,
            yard.lit,
            x=x,
            z=z,
        )


def kilnhall():
    """High-temperature field terminal with radiators and exhaust stacks."""
    footing(15.583, 10.317, ash)
    doors(rust, slate)
    for s in (-1, 1):
        # Basalt-faced approach piers take the weight of the upper heat shield.
        anchor = V((11.361 * s, 0, -3.251))
        rows = []
        for y, w, d, shift in (
            (0.612, 4.392, 6.812, 0),
            (3.979, 4.307, 6.842, 0),
            (10.737, 3.203, 5.823, 0.751),
            (11.712, 2.928, 5.231, 1.024),
        ):
            rows.append(
                loop(
                    anchor + AY * y + AZ * shift,
                    AX * w,
                    AZ * d,
                    section(12, 0.367, pi / 12),
                )
            )
        loft(
            rows,
            lambda j, i: 0x38363A if j == 0 else 0x545255 if j == 1 else 0x91604C,
            yard.cast,
        )
        for i in range(6):
            x = s * (8.845 + i * 1.029)
            z = -10.051
            tube(
                [(x, 1.16, z), (x, 4.145, z), (x - 0.313 * s, 10.572, z + 1.622)],
                0.178,
                bronzed,
                8,
            )
            beam(
                (x, 5.271, z + 0.116),
                (x - 0.193 * s, 9.739, z + 1.223),
                0.121,
                orange,
                0.184,
            )
        for x in (9.11, 13.55):
            slab(graphite, (x * s, 3.143, -10.31), (0.452, 3.554, 0.357))
            glow(warm, (x * s, 3.183, -10.513), (0.176, 2.673, 0.123))
        for k in range(9):
            # Canted heat fins, with the return line running behind them.
            z = -7.464 + 1.057 * k
            beam(
                (s * 15.442, 3.815, z),
                (s * 14.316, 10.148, z + 1.054),
                0.193,
                chrome,
                0.61,
            )
            beam(
                (s * 15.746, 3.771, z),
                (s * 14.568, 10.142, z + 1.074),
                0.147,
                bronze,
                0.137,
            )
        for j in range(3):
            z = 1.033 * j - 6.271
            slab(ash, (s * 11.381, 11.669, z), (5.331, 0.331, 0.927))
            slab(rust, (s * 11.381, 11.876, z), (4.63, 0.121, 0.315))
    # Observation lounge sheltering behind the heat breaks.
    atrium(7.334, 8.795, 5.368, chrome)
    facade(7.468, -8.744, 1.023, 5.426, 9, accent=bronze)
    box(plate, (0, 5.724, -1.944), (16.051, 0.834, 15.113))
    for s in (-1, 1):
        box(night, (s * 7.344, 7.925, -2.776), (0.678, 4.04, 12.214))
        for j in range(4):
            x = s * (2.58 + j * 1.133)
            slab(brass, (x, 6.183, -9.36), (0.883, 0.457, 0.736))
            glow(warm, (x, 6.224, -9.761), (0.612, 0.115, 0.098))
    facade(7.078, -8.771, 6.317, 10.023, 8, accent=slate)
    box(ash, (0, 10.402, -2.673), (16.515, 0.869, 15.312))
    box(bronzed, (0, 10.867, -2.674), (16.102, 0.284, 15.188))
    for s in (-1, 1):
        beam((s * 2.245, 9.445, -9.331), (s * 2.245, 10.407, -9.331), 0.185, brass)
    display(0, 8.167, -9.338, 7.915)
    for s in (-1, 1):
        vent_group(3.867 * s, -6.555, 11.006, 6.162, 4.376)
        box(plate, (s * 10.183, 5.563, 5.156), (9.914, 10.88, 10.884))
        for x in (6.884, 10.237, 13.691):
            for j in range(2):
                z = 10.937 + 0.407 * j
                tube(
                    [
                        (s * x, 0.556, z),
                        (s * x, 8.713, z),
                        (s * x, 10.476, z - 0.643),
                        (s * x, 11.44, z - 2.31),
                        (s * (x - 1.74), 11.87, z - 4.642),
                    ],
                    0.171,
                    bronze if j else plate,
                )
        for j in range(3):
            y = j * 2.883 + 2.241
            slab(carbon, (s * 15.248, y, 5.153), (0.527, 2.532, 8.165))
            for i in range(7):
                slab(
                    ash, (s * 15.611, y + (i - 3) * 0.299, 5.153), (0.561, 0.164, 8.173)
                )
        for i in range(5):
            y = 3.623 + 1.466 * i
            slab(night, (s * 10.096, y, 10.66), (8.226, 0.554, 0.391))
            glow(0xFE995B, (s * 10.096, y, 10.904), (7.839, 0.069, 0.201))
    stack(-10.309, 4.359, 20.211, 3.802)
    stack(10.356, 4.359, 17.466, 3.696)
    box(carbon, (0, 5.415, 4.464), (14.314, 9.803, 10.793))
    for i in range(-3, 4):
        x = i * 1.181
        tube(
            [
                (x, 0.126, 10.966),
                (x, 9.14, 10.966),
                (x, 11.074, 9.826),
                (x, 11.761, 7.273),
                (x, 11.761, -2.149),
                (x, 10.172, -3.266),
            ],
            0.282,
            bronze if i % 2 else slate,
            10,
        )
    for i in range(3):
        z = i * 3.162 + 1.232
        beam((-6.716, 12.104, z), (6.716, 12.104, z), 0.346, plate)


def build(name, target):
    scene = bpy.context.scene
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    batches.clear()
    yard.unit(name, (0, 0, 0))
    globals()[name]()
    for obj in batches:
        if not obj.faces:
            continue
        obj.verts = [V(v) / scale for v in obj.verts]
        obj.bevel /= scale
        obj.create()
        mesh = obj.obj.data
        edit = bmesh.new()
        edit.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(edit, faces=edit.faces[:])
        if obj.name.startswith("03"):
            for f in edit.faces:
                f.smooth = True
            for e in edit.edges:
                e.smooth = e.is_manifold and e.calc_face_angle() < 0.53
        edit.to_mesh(mesh)
        edit.free()
        mesh.update()
    bpy.context.view_layer.update()
    target.mkdir(exist_ok=True, parents=True)
    total = export(scene, target / (name + ".bin"), window)
    faces = trim_facets(target / (name + ".bin"))
    print(name, faces, "triangles,", total - faces, "collapsed bevels removed")


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :]
    variants = ["tidehall", "leafhall", "kilnhall", "firnhall", "domehall", "shadehall"]
    for name in args[1:] or variants:
        if name not in variants:
            raise ValueError(name)
        build(name, Path(args[0]))
