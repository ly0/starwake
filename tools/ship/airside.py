"""Two low-speed electric apron vehicles. Metres, +Y up, forward -Z.

blender -b -t 1 --factory-startup -P tools/ship/airside.py -- web/media/descent

The fixed bodies, sliding doors, wheel and lift have separate pivots.
Each SWF1 part is in the metric coordinates of its vehicle, except the
tyre (centred on the axle). No copy of a vessel or station is needed.
"""

import struct
import sys
from math import cos, pi, sin, sqrt, tau
from pathlib import Path
from tempfile import TemporaryDirectory

import bmesh
import bpy
from mathutils import Vector as V

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import rangeport as yard
from atrium import glow, seam, slab, trim_facets, tube
from rangeport import beam, box, pipe, window
from sandpiper import ferrule, loft, loop, revolve, rod, section
from shipworks import AX, AY, AZ, batches
from shipyard import export

snow = 0xF7F1E2
stone = 0xC3C6C1
brushed = 0x8193A2
plate = 0x34404D
rubber = 0x171921
black = 0x0B1623
gunmetal = 0x495968
glass = 0x124353
jade = 0x12645F
teal = 0x31B4AA
indigo = 0x113351
ochre = 0xC75D1F
yellow = 0xE5A539
pale = 0xE4FBFF
stop = 0xFF3417
warning = 0xFFB43A
honey = 0xF6BC64
belt = 0xC5863D
wood = 0x9A7054
frost = 0xD2FCFF
signal = 0x69F8D1


def profile(steps, tone, n=28, rounding=0.427, cap=True):
    # Plan-view superellipses with independent front and rear overhangs.
    ring = section(n, rounding)
    rows = [
        loop((0, y, (rear + front) / 2), AX * w, AZ * ((rear - front) / 2), ring)
        for y, w, front, rear in steps
    ]
    loft(rows, tone, yard.cast, cap)


def tint(colors):
    return lambda j, _i: colors[j % len(colors)]


def wheel():
    # Sidewalls, rim recess, hub motor, spokes, valve and asymmetric tread.
    outline = [
        (-0.173, 0.246),
        (-0.196, 0.308),
        (-0.189, 0.394),
        (-0.137, 0.439),
        (-0.109, 0.444),
        (0.119, 0.444),
        (0.152, 0.435),
        (0.188, 0.387),
        (0.194, 0.318),
        (0.174, 0.284),
        (0.159, 0.246),
    ]
    revolve((0, 0, 0), AX, outline, rubber, 36, yard.cast)
    for s in (-1, 1):
        ferrule(AX * (s * 0.194), AX, 0.33, 0.011, 0.014, gunmetal, yard.cast, 36)
    for i in range(30):
        t = i * tau / 30
        d = AY * cos(t) + AZ * sin(t)
        u = AX.cross(d)
        for s in (-1, 1):
            a = AX * cos(0.31) + u * sin(0.31) * s
            slab(0x22242A, d * 0.445 + AX * (0.063 * s), (0.105, 0.011, 0.058), (a, d, a.cross(d)))
    revolve(
        (0, 0, 0),
        AX,
        [
            (-0.152, 0.003),
            (-0.153, 0.244),
            (-0.181, 0.266),
            (-0.165, 0.291),
            (0.162, 0.291),
            (0.196, 0.283),
            (0.211, 0.259),
            (0.192, 0.234),
            (0.097, 0.224),
            (0.073, 0.148),
            (0.073, 0.001),
        ],
        tintwheel(),
        36,
        yard.cast,
    )
    for i in range(8):
        a = i * tau / 8
        d = AY * cos(a) + AZ * sin(a)
        r = AX.cross(d)
        seam(stone, AX * 0.154 + d * 0.158 + r * 0.022, (0.069, 0.17, 0.056), (AX, d, r))
        rod(AX * 0.188 + d * 0.126, AX * 0.211 + d * 0.126, 0.016, brushed, 7, yard.cast)
    ferrule(AX * 0.213, AX, 0.258, 0.017, 0.018, brushed, yard.cast, 36)
    revolve(
        (0, 0, 0),
        AX,
        [(0.091, 0.006), (0.121, 0.115), (0.199, 0.112), (0.211, 0.095), (0.214, 0.005)],
        [gunmetal, jade, brushed, indigo],
        20,
        yard.cast,
    )
    for s in (-1, 1):
        slab(snow, AX * 0.216 + AY * (s * 0.024), (0.008, 0.022, 0.108))


def tintwheel():
    return [plate, brushed, plate, rubber, stone, brushed, gunmetal, black, plate, plate]


def fender(x, z, sign, tone):
    # Rolled aluminium arch, inner liner and mud flap.
    for dx, r, h, t, col in (
        (0, 0.532, 0.37, 0.051, black),
        (0.154, 0.557, 0.074, 0.044, tone),
        (0.186, 0.548, 0.018, 0.013, brushed),
    ):
        ferrule((x + sign * dx, 0.452, z), AX, r, h, t, col, yard.cast, 24, (pi, tau))
    for j in (-1, 1):
        seam(tone, (x + sign * 0.138, 0.367, z + j * 0.524), (0.087, 0.195, 0.062))
    slab(rubber, (x, 0.247, z + 0.548), (0.336, 0.289, 0.058))
    pipe((x - sign * 0.42, 0.454, z), (x, 0.454, z), 0.11, gunmetal)


def seat(x, y, z, forward, trim=jade):
    # Two shells bolted to a shared side beam. The headrest has a handgrip.
    s = forward
    box(plate, (x, y + 0.124, z), (0.196, 0.242, 0.21))
    seam(stone, (x, y + 0.275, z), (0.431, 0.079, 0.457))
    box(trim, (x, y + 0.343, z), (0.427, 0.113, 0.425))
    upr = V((0, 0.976, 0.217 * s))
    q = V((x, y + 0.683, z + 0.234 * s))
    seam(stone, q, (0.45, 0.743, 0.101), (AX, upr, AX.cross(upr)))
    seam(trim, q - AZ * 0.054 * s, (0.397, 0.677, 0.107), (AX, upr, AX.cross(upr)))
    tube(
        [
            q + V((i, 0.412 + e, 0.071 * s))
            for i, e in (
                (-0.168, -0.116),
                (-0.168, 0),
                (-0.106, 0.064),
                (0.106, 0.064),
                (0.168, 0),
                (0.168, -0.116),
            )
        ],
        0.019,
        belt,
        6,
    )


def cabin():
    # Passenger car interior, two raised seating bays around the low entrance.
    slab(plate, (0, 0.512, 0), (2.174, 0.116, 3.655))
    for i in range(-5, 6):
        slab(wood, (i * 0.181, 0.575, 0), (0.177, 0.024, 3.597))
    slab(honey, (1.018, 0.562, 0), (0.121, 0.037, 1.427))
    for s in (-1, 1):
        box(plate, (0, 0.887, s * 2.502), (1.977, 0.367, 1.586))
        for j in range(2):
            seam(stone, (0, 0.678 + 0.187 * j, s * (1.391 + 0.225 * j)), (1.776, 0.217, 0.241))
            slab(yellow, (0, 0.787 + 0.187 * j, s * (1.293 + 0.225 * j)), (1.441, 0.018, 0.036))
        for j in (-1, 1):
            seat(j * 0.68, 1.065, s * 2.728, s, jade)
            seat(j * 0.68, 1.065, s * 1.862, -s, indigo)
            tube(
                [
                    (j * 0.84, 0.574, s * 0.917),
                    (j * 0.836, 1.42, s * 0.917),
                    (j * 0.896, 1.82, s * 0.916),
                    (j * 0.846, 2.37, s * 0.916),
                    (j * 0.688, 2.453, s * 0.916),
                ],
                0.028,
                belt,
            )
            beam((j * 0.628, 2.425, s * 0.02), (j * 0.636, 2.425, s * 2.747), 0.057, stone)
            for t in (1.34, 2.19):
                tube(
                    [
                        (j * 0.628, 2.419, s * t - 0.081),
                        (j * 0.628, 2.23, s * t - 0.097),
                        (j * 0.628, 2.23, s * t + 0.097),
                        (j * 0.628, 2.419, s * t + 0.081),
                    ],
                    0.018,
                    yellow,
                )
        for j in (-1, 0, 1):
            glow(pale, (j * 0.566, 2.552, s * 1.491), (0.117, 0.049, 2.863))
    for k in range(3):
        seam(gunmetal, (-0.822, 0.754, (k - 1) * 0.492), (0.405, 0.319, 0.475))
        seam(ochre, (-0.822, 0.935, (k - 1) * 0.492), (0.421, 0.11, 0.448))
        seam(ochre, (-1.003, 1.251, (k - 1) * 0.492), (0.109, 0.561, 0.451))


def door():
    # The second leaf is mirrored about z=0 by the renderer. Both move
    # outboard before sliding across the outside of the car.
    # Mount the pane in an open frame, with no steel behind it.
    for a in (0.04, 0.654):
        seam(indigo, (1.116, 1.497, a), (0.094, 1.987, 0.076))
    seam(jade, (1.119, 0.827, 0.346), (0.088, 0.697, 0.61))
    slab(black, (1.112, 2.426, 0.353), (0.08, 0.151, 0.64))
    slab(window, (1.111, 1.744, 0.342), (0.024, 1.234, 0.617))
    slab(snow, (1.168, 1.052, 0.338), (0.021, 0.077, 0.581))
    slab(black, (1.161, 0.625, 0.344), (0.024, 0.09, 0.591))
    pipe((1.069, 0.861, 0.527), (1.069, 1.59, 0.527), 0.017, honey)
    slab(teal, (1.169, 1.196, 0.047), (0.022, 1.287, 0.022))
    seam(plate, (1.172, 1.225, 0.562), (0.03, 0.245, 0.097))
    glow(signal, (1.193, 1.229, 0.562), (0.012, 0.102, 0.071))


def coach():
    # End structures wrap the glass at either end. The forward end has a
    # deeper screen and a recessed light bar, the rear a louvred trunk.
    profile(
        [(0.226, 0.663, -3.269, 3.134), (0.405, 0.815, -3.418, 3.299), (0.543, 0.814, -3.452, 3.336)],
        tint([black, plate]),
    )
    # The side belt ends at the threshold. Confine the solid raised
    # floor to the wheel housings so it cannot bridge the centre aisle.
    for end in (-1, 1):
        profile(
            [
                (0.929, 0.979, end * 1.718, end * 3.541),
                (1.035, 1.061, end * 1.702, end * 3.662),
                (1.114, 1.038, end * 1.762, end * 3.671),
            ],
            tint([indigo, jade]),
        )
    profile(
        [
            (2.417, 1.065, -3.428, 3.381),
            (2.488, 1.117, -3.465, 3.457),
            (2.549, 1.114, -3.465, 3.46),
            (2.693, 1.056, -3.31, 3.352),
            (2.781, 0.763, -3.04, 3.127),
            (2.794, 0.365, -2.723, 2.635),
        ],
        tint([black, teal, snow, snow, stone]),
        36,
        0.331,
    )
    # A full-width cutout in the sill on the door side.
    for s in (-1, 1):
        fender(0.936, s * 2.429, 1, jade)
        fender(-0.936, s * 2.429, -1, jade)
    for i in (-1, 1):
        for s in (-1, 1):
            seam(jade, (s * 1.015, 0.736, i * 1.295), (0.151, 0.672, 1.119))
            seam(black, (s * 1.057, 0.427, i * 1.296), (0.127, 0.121, 1.134))
            slab(honey, (s * 1.096, 0.939, i * 1.307), (0.019, 0.109, 1.091))
            glow(pale, (s * 1.109, 0.472, i * 1.648), (0.031, 0.019, 0.269))
            # The compound screen has a narrow segmented border.
            p = V((s * 1.08, 1.167, i * 0.731))
            tube([p - AY * 0.474, p, p + AY * 1.116, p + AY * 1.268], 0.047, indigo, 8)
            seam(stone, (s * 1.081, 1.749, i * 1.987), (0.067, 1.386, 0.073))
            for j in range(3):
                seam(plate, (s * 1.102, 0.709 + 0.049 * j, i * 1.286), (0.04, 0.027, 0.612))
        # Front and aft fenders enclose the equipment under each windscreen.
        end = 3.18 if i < 0 else 3.135
        profile(
            [
                (0.371, 0.771, i * (end - 0.183), i * (end + 0.14)),
                (0.477, 0.946, i * (end - 0.171), i * (end + 0.41)),
                (0.717, 1.049, i * (end - 0.181), i * (end + 0.482)),
                (0.982, 1.069, i * (end - 0.352), i * (end + 0.441)),
            ],
            tint([rubber, jade, jade]),
        )
        for s in (-1, 1):
            tube(
                [
                    (s * 0.189, 0.466, i * (end + 0.485)),
                    (s * 0.793, 0.477, i * (end + 0.422)),
                    (s * 0.957, 0.506, i * (end + 0.337)),
                    (s * 1.032, 0.628, i * (end + 0.149)),
                ],
                0.077,
                indigo,
            )

        # Panoramic windscreen with rolled corners. The concave end
        # returns are independent of the sliding leaves at the centre.
        def rim(a, y, i=i):
            u = max(0.0, min(1.0, (y - 1.089) / 1.368))
            corner = max(0, a - 0.725) / 0.275
            x = min(a / 0.725, 1) * 0.798 if a < 0.725 else 0.798 + 0.279 * sin(corner * pi / 2)
            z = 3.658 - 0.28 * u * u - 0.097 * a * a - 0.361 * (1 - cos(corner * pi / 2))
            if i > 0:
                z -= 0.129 * (1 - u)
            return V((x * (1 - 0.019 * u), y, i * z))

        for side in (-1, 1):
            for a, b in ((0.0, 0.727), (0.727, 1.0)):
                rows = []
                for j in range(7):
                    q = a + (b - a) * j / 6
                    pts = [rim(q, y) for y in (1.031, 1.497, 1.96, 2.432)]
                    rows.append(
                        [V((side * p.x, p.y, p.z + i * 0.009)) for p in pts]
                        + [V((side * p.x, p.y, p.z - i * 0.009)) for p in reversed(pts)]
                    )
                loft(rows, window, yard.cast)
            for a in (1.0,):
                pts = [rim(a, 1.055 + j * 0.171) for j in range(9)]
                tube([(side * p.x, p.y, p.z) for p in pts], 0.061, indigo)
            # Glass extends from the end corners to the doorway.
            for z0, z1 in ((0.732, 1.972), (1.975, 3.223)):
                rows = []
                for z in [z0, z1]:
                    p = rim(1, 2.416)
                    hi = 2.437
                    top = i * z if z < 3 else p.z
                    bot = i * z if z < 3 else rim(1, 1.109).z
                    rows.append(
                        [V((side * (1.075 + d), 1.048, bot)) for d in (-0.009, 0.009)]
                        + [V((side * (1.058 + d), hi, top)) for d in (0.009, -0.009)]
                    )
                loft(rows, window, yard.cast)
            slab(black, (side * 1.058, 2.369, i * 1.853), (0.078, 0.116, 2.231))
            slab(snow, (side * 1.061, 1.131, i * 1.905), (0.046, 0.092, 2.326))
            tube(
                [
                    (side * 1.113, 0.831, i * 3.13),
                    (side * 1.097, 0.847, i * 3.317),
                    (side * 0.971, 0.86, i * 3.452),
                    (side * 0.718, 0.86, i * 3.566),
                    (side * 0.346, 0.86, i * (3.678 if i < 0 else 3.631)),
                ],
                0.039,
                pale if i < 0 else stop,
                8,
                yard.lit,
            )
            glow(honey, (side * 1.074, 0.671, i * 3.255), (0.054, 0.083, 0.198))
        box(black, (0, 1.046, i * 3.218), (1.718, 0.264, 0.463))
        seam(plate, (0, 0.636, i * (3.663 if i < 0 else 3.628)), (0.561, 0.182, 0.038))
        for j in range(6):
            slab(stone, ((j - 2.5) * 0.067, 0.64, i * (3.691 if i < 0 else 3.65)), (0.036, 0.09, 0.011))
    # The aisle is open on the right. The opposite side has a fixed bench.
    slab(window, (-1.082, 1.757, 0), (0.032, 1.328, 1.487))
    box(jade, (-1.01, 0.817, 0), (0.177, 0.667, 1.506))
    slab(black, (-1.071, 1.11, 0), (0.059, 0.061, 1.455))
    cabin()
    # Destination brow and sensor cluster, two recessed windscreen wipers.
    seam(indigo, (0, 2.275, -3.267), (1.347, 0.262, 0.268))
    for j in range(8):
        glow(
            honey if j < 2 else pale,
            ((j - 3.5) * 0.131, 2.265, -3.409),
            (0.083, 0.096 if j % 3 else 0.042, 0.019),
        )
    for s in (-1, 1):
        beam((s * 0.19, 1.107, -3.688), (s * 0.627, 1.29, -3.646), 0.021, plate)
        beam((s * 0.343, 1.197, -3.686), (s * 0.775, 1.526, -3.612), 0.026, black)
        seam(plate, (s * 0.57, 1.247, 3.459), (0.323, 0.263, 0.173))
        glow(stop, (s * 0.571, 1.286, 3.553), (0.216, 0.041, 0.019))
        # Rain channels double as lighting strips above the continuous side glass.
        pipe((s * 1.076, 2.56, -2.784), (s * 1.076, 2.56, 2.771), 0.038, brushed)
        pipe((s * 1.097, 2.556, -2.631), (s * 1.097, 2.556, 2.64), 0.027, pale, yard.lit)
        for j in (-1, 1):
            glow(warning, (s * 0.752, 2.63, 3.263 * j), (0.116, 0.051, 0.094))
    # Heat pump, induction receiver and short-range sensor dome.
    for z in (-1.426, 1.484):
        box(stone, (0, 2.825, z), (1.353, 0.18, 1.096))
        for s in (-1, 1):
            p = V((s * 0.304, 2.913, z))
            rod(p, p + AY * 0.04, 0.246, black, 24, yard.cast)
            ferrule(p + AY * 0.044, AY, 0.257, 0.039, 0.039, gunmetal, yard.cast, 24)
            for j in range(7):
                x = (j - 3) * 0.059
                slab(brushed, p + V((x, 0.062, 0)), (0.023, 0.029, sqrt(0.208**2 - x * x) * 2))
    box(plate, (0, 2.827, 0.031), (0.956, 0.166, 1.499))
    for i in (-1, 1):
        for k in range(4):
            slab(indigo, (i * 0.227, 2.929, (k - 1.5) * 0.331), (0.435, 0.038, 0.315))
    sensor = V((0, 2.736, -2.615))
    revolve(
        sensor,
        AY,
        [(0, 0.194), (0.116, 0.174), (0.172, 0.167), (0.241, 0.161), (0.278, 0.066), (0.281, 0.005)],
        [stone, black, glass, stone, stone],
        20,
        yard.cast,
    )
    ferrule(sensor + AY * 0.152, AY, 0.17, 0.021, 0.009, signal, yard.lit, 20)


def freight():
    # A short-wheelbase powered sampler tender. A rounded armoured
    # driver's cab sits ahead of two isolated sample carriers.
    profile(
        [
            (0.257, 0.734, -2.718, 2.69),
            (0.378, 0.781, -2.831, 2.76),
            (0.742, 0.756, -2.881, 2.754),
            (0.869, 0.846, -2.764, 2.671),
        ],
        tint([rubber, plate, black]),
        24,
        0.296,
    )
    profile(
        [(0.897, 0.974, -2.832, 2.639), (0.982, 1.084, -2.981, 2.759), (1.081, 1.061, -2.943, 2.753)],
        tint([ochre, brushed]),
        28,
        0.239,
    )
    slab(gunmetal, (0, 1.064, 1.051), (2.106, 0.085, 3.299))
    for s in (-1, 1):
        # The side battery modules stop short of the wheel wells.
        box(ochre, (s * 0.911, 0.656, 0), (0.327, 0.594, 2.412))
        seam(plate, (s * 1.089, 0.638, 0), (0.051, 0.403, 2.219))
        for j in range(9):
            slab(gunmetal, (s * 1.128, 0.608, (-4 + j) * 0.201), (0.053, 0.241, 0.123))
        pipe((s * 1.101, 0.336, -1.163), (s * 1.101, 0.336, 1.177), 0.048, yellow)
        for j in (-1, 1):
            fender(s * 0.935, j * 1.914, s, yellow)
            slab(plate, (s * 0.832, 0.639, j * 2.579), (0.373, 0.477, 0.216))
            slab(black, (s * 1.033, 0.624, j * 2.583), (0.075, 0.385, 0.236))
            glow(warning, (s * 1.067, 0.638, j * 2.583), (0.04, 0.122, 0.116))
        box(ochre, (s * 0.877, 0.665, -2.679), (0.324, 0.54, 0.471))
        box(yellow, (s * 0.761, 0.673, -2.851), (0.49, 0.494, 0.229))
        for j in (0, 1):
            p = V((s * (0.648 + 0.192 * j), 0.69, -2.945))
            rod(p, p - AZ * 0.064, 0.094, black, 16, yard.cast)
            rod(p - AZ * 0.059, p - AZ * 0.081, 0.062, pale, 14, yard.lit)
        seam(plate, (s * 0.883, 0.621, 2.739), (0.419, 0.526, 0.201))
        seam(black, (s * 0.883, 0.632, 2.828), (0.391, 0.24, 0.096))
        glow(stop, (s * 0.883, 0.687, 2.881), (0.291, 0.083, 0.032))
        glow(honey, (s * 0.883, 0.552, 2.881), (0.168, 0.057, 0.035))
        pipe((s * 0.939, 0.343, 2.626), (s * 0.939, 0.343, 2.861), 0.069, brushed)
        ferrule((s * 0.927, 0.284, 2.865), AX, 0.103, 0.046, 0.036, yellow, yard.cast, 16)
    # Brushed steel tow point and slotted grille.
    box(black, (0, 0.689, -2.913), (1.065, 0.486, 0.167))
    for j in range(-2, 3):
        beam(
            (-0.451, 0.693 + j * 0.069, -3.029), (0.451, 0.693 + j * 0.069, -3.029), 0.033, brushed, 0.061
        )
    box(plate, (0, 0.333, -2.919), (1.561, 0.197, 0.331))
    for j in range(6):
        seam(yellow if j % 2 else black, ((j - 2.5) * 0.19, 0.351, -3.09), (0.171, 0.129, 0.025))

    # Raked, faceted windshield and independent corner guards.
    profile(
        [(1.038, 1.061, -2.957, -0.854), (1.279, 1.093, -2.914, -0.814), (1.45, 1.056, -2.891, -0.836)],
        tint([yellow, ochre]),
        32,
        0.372,
    )
    profile(
        [
            (1.414, 1.039, -2.873, -0.861),
            (1.542, 1.019, -2.842, -0.868),
            (2.227, 0.904, -2.39, -0.956),
            (2.364, 0.874, -2.265, -1.023),
        ],
        window,
        32,
        0.32,
    )
    profile(
        [
            (2.314, 0.934, -2.335, -0.974),
            (2.399, 0.966, -2.427, -0.909),
            (2.504, 0.87, -2.329, -0.951),
            (2.533, 0.519, -2.197, -1.009),
        ],
        tint([black, yellow, ochre]),
        28,
        0.295,
    )
    for s in (-1, 1):
        for i in (-1, 1):
            z = -1.752 + 0.691 * i
            a = V((s * 0.991, 1.331, z))
            b = V((s * 0.877, 2.375, -1.638 + 0.507 * i))
            beam(a, b, 0.121, black, 0.142)
            beam(a + AX * s * 0.079, b + AX * s * 0.079, 0.048, brushed, 0.064)
        tube(
            [
                (s * 1.052, 1.211, -1.241),
                (s * 1.102, 1.213, -1.92),
                (s * 1.11, 1.347, -2.317),
                (s * 1.07, 1.5, -2.614),
                (s * 0.896, 2.348, -2.126),
            ],
            0.05,
            ochre,
        )
        glow(pale, (s * 0.724, 2.412, -2.254), (0.217, 0.069, 0.139))
        glow(honey, (s * 0.909, 2.429, -1.462), (0.088, 0.058, 0.381))
        seam(plate, (s * 0.661, 1.491, -2.527), (0.448, 0.285, 0.304))
        slab(jade, (s * 0.661, 1.627, -2.567), (0.385, 0.046, 0.214))
    seat(-0.39, 1.338, -1.56, 1, plate)
    box(black, (0.453, 1.723, -1.234), (0.516, 0.814, 0.537))
    for j in range(7):
        glow(signal, (0.481, 1.566 + 0.081 * j, -1.513), (0.232, 0.023, 0.024))
    pipe((-0.036, 1.34, -2.836), (-0.036, 2.368, -2.346), 0.029, gunmetal)
    box(black, (0, 2.572, -1.68), (1.124, 0.124, 0.928))
    for j in range(4):
        slab(stone, ((j - 1.5) * 0.24, 2.639, -1.684), (0.164, 0.042, 0.779))
    # Amber beacons and cooling rack.
    for s in (-1, 1):
        p = V((s * 0.677, 2.426, -1.281))
        ferrule(p + AY * 0.089, AY, 0.125, 0.144, 0.064, plate, yard.cast, 16)
        rod(p + AY * 0.131, p + AY * 0.305, 0.098, warning, 16, yard.lit)
        ferrule(p + AY * 0.315, AY, 0.113, 0.062, 0.103, black, yard.cast, 16)
        box(plate, (s * 0.805, 1.678, -0.605), (0.601, 1.257, 0.348))
        for j in range(6):
            slab(stone, (s * 1.104, 1.378 + j * 0.147, -0.614), (0.044, 0.053, 0.264))
        tube(
            [
                (s * 0.932, 1.343, -0.398),
                (s * 0.927, 2.219, -0.398),
                (s * 0.812, 2.444, -0.398),
                (s * 0.549, 2.451, -0.398),
            ],
            0.061,
            yellow,
        )
    # Vacuum jackets with independent supports, reinforced seals,
    # instrument conduits and sampling ports facing the rear lift.
    for s in (-1, 1):
        x = s * 0.479
        for u in (0.021, 1.951):
            box(plate, (x, 1.244, u), (0.872, 0.326, 0.331))
            seam(brushed, (x, 1.311, u), (0.917, 0.174, 0.194))
        y = 1.881
        casing = [
            (-0.354, 0.236),
            (-0.257, 0.371),
            (-0.111, 0.42),
            (0.078, 0.422),
            (0.091, 0.459),
            (0.173, 0.46),
            (0.197, 0.434),
            (1.74, 0.434),
            (1.821, 0.457),
            (1.944, 0.458),
            (2.027, 0.409),
            (2.165, 0.401),
            (2.249, 0.345),
            (2.251, 0.204),
            (2.287, 0.191),
            (2.287, 0.01),
        ]
        revolve(
            (x, y, 0),
            AZ,
            casing,
            [
                gunmetal,
                stone,
                stone,
                jade,
                teal,
                gunmetal,
                snow,
                plate,
                jade,
                stone,
                ochre,
                brushed,
                black,
                stone,
                gunmetal,
            ],
            28,
            yard.cast,
        )
        for t in (0.271, 0.361, 1.37, 1.463):
            ferrule((x, y, t), AZ, 0.441, 0.051, 0.022, brushed, yard.cast, 24)
        for t in (0.49, 1.614):
            ferrule((x, y, t), AZ, 0.453, 0.088, 0.029, ochre, yard.cast, 24)
        ferrule((x, y, 2.302), AZ, 0.178, 0.035, 0.02, signal, yard.lit, 18)
        for j in range(7):
            a = j * tau / 7
            p = V((x + 0.266 * cos(a), y + 0.266 * sin(a), 2.24))
            rod(p, p + AZ * 0.061, 0.032, brushed, 8, yard.cast)
        for level in (1.331, 1.742, 2.18):
            tube(
                [
                    (s * 1.011, level - 0.034, -0.456),
                    (s * 1.046, level + 0.041, -0.179),
                    (s * 1.046, level + 0.041, 1.981),
                    (s * 0.924, level, 2.183),
                ],
                0.038,
                plate,
            )
        beam((s * 1.016, 1.073, 2.163), (s * 1.016, 2.244, 2.163), 0.095, yellow)
        slab(black, (s * 1.079, 1.758, 0.921), (0.066, 0.514, 0.848))
        for j in range(4):
            slab(yellow, (s * 1.123, 1.761, 0.628 + 0.192 * j), (0.037, 0.282, 0.095))
        # Vertical guide rails, ram and mount for the rear loading step.
        box(plate, (s * 0.833, 1.087, 2.414), (0.173, 1.102, 0.18))
        pipe((s * 0.831, 0.356, 2.478), (s * 0.831, 1.522, 2.478), 0.051, brushed)
    box(plate, (0, 0.493, 2.44), (1.068, 0.374, 0.203))
    box(black, (0, 0.675, -0.042), (1.579, 0.296, 2.653))


def tailgate():
    # Pivot is the bottom front edge. Fold out from the parked vertical
    # position before the rear jack lowers the platform.
    seam(gunmetal, (0, 0.512, 0), (1.346, 1.017, 0.146))
    for j in range(7):
        slab(brushed, ((j - 3) * 0.186, 0.512, -0.081), (0.056, 0.924, 0.023))
    for j in range(8):
        slab(ochre if j % 2 == 0 else yellow, ((j - 3.5) * 0.158, 0.877, 0.084), (0.151, 0.18, 0.047))
    for s in (-1, 1):
        pipe((s * 0.619, 0.114, 0.107), (s * 0.619, 0.798, 0.107), 0.038, yellow)
        pipe((s * 0.821, 0, 0), (s * 0.445, 0, 0), 0.061, plate)
        glow(stop, (s * 0.513, 0.966, 0.098), (0.211, 0.068, 0.054))


def axle(axle, track=0.933):
    for s in (-1, 1):
        center = V((s * track, 0.452, axle))
        revolve(
            center,
            AX * s,
            [
                (-0.196, 0.007),
                (-0.196, 0.447),
                (0.178, 0.447),
                (0.18, 0.266),
                (0.207, 0.251),
                (0.212, 0.009),
            ],
            [black, rubber, rubber, brushed, gunmetal],
            10,
            yard.cast,
        )


def farcoach():
    # Retain the swept windscreen and the top stack in silhouette.
    profile(
        [
            (0.355, 0.928, -3.497, 3.42),
            (0.94, 1.088, -3.627, 3.549),
            (1.145, 1.081, -3.68, 3.51),
            (1.56, 1.067, -3.584, 3.485),
            (2.43, 1.053, -3.375, 3.372),
            (2.546, 1.113, -3.438, 3.39),
            (2.77, 0.847, -3.089, 3.127),
        ],
        tint([jade, indigo, glass, glass, indigo, snow]),
        16,
        0.351,
    )
    axle(-2.429)
    axle(2.429)
    for s in (-1, 1):
        slab(stone, (0, 2.823, s * 1.407), (1.353, 0.18, 1.096))
        slab(black, (0, 2.931, s * 1.407), (0.957, 0.039, 0.514))
        slab(snow, (s * 1.086, 1.13, 0), (0.055, 0.105, 5.65))
        glow(pale, (s * 0.611, 0.864, -3.571), (0.487, 0.141, 0.214))
        glow(stop, (s * 0.659, 0.846, 3.468), (0.448, 0.131, 0.213))
        for t in (-1, 1):
            for z in (0.724, 1.966):
                slab(stone, (s * 1.069, 1.738, t * z), (0.07, 1.271, 0.082))
    slab(indigo, (0, 2.829, 0), (1.072, 0.175, 1.508))


def farfreight():
    slab(plate, (0, 0.689, 0.043), (2.079, 0.658, 5.398))
    slab(brushed, (0, 1.031, -0.076), (2.179, 0.123, 5.566))
    profile(
        [
            (0.277, 0.706, -2.851, -0.886),
            (0.972, 0.986, -3.019, -0.828),
            (1.467, 1.066, -2.878, -0.83),
            (2.396, 0.918, -2.32, -0.931),
            (2.526, 0.884, -2.291, -0.971),
        ],
        tint([black, ochre, glass, yellow]),
        12,
        0.30,
    )
    axle(-1.914)
    axle(1.914)
    slab(plate, (0, 2.57, -1.444), (1.053, 0.141, 0.701))
    slab(plate, (0, 1.623, -0.601), (2.088, 1.212, 0.377))
    for s in (-1, 1):
        glow(warning, (s * 0.661, 2.578, -1.274), (0.191, 0.212, 0.176))
        glow(pale, (s * 0.718, 0.692, -3.007), (0.43, 0.184, 0.211))
        glow(stop, (s * 0.781, 0.677, 2.746), (0.316, 0.158, 0.094))
        slab(ochre, (s * 0.997, 0.68, 0), (0.198, 0.519, 2.39))
        slab(black, (s * 0.476, 1.331, 1.033), (0.815, 0.559, 2.092))
        revolve(
            (s * 0.479, 1.881, 0),
            AZ,
            [
                (-0.315, 0.331),
                (0.006, 0.436),
                (0.312, 0.447),
                (0.43, 0.446),
                (1.594, 0.446),
                (1.758, 0.447),
                (2.192, 0.347),
                (2.281, 0.009),
            ],
            [stone, jade, ochre, snow, ochre, stone, plate],
            12,
            yard.cast,
        )
        slab(black, (s * 1.007, 1.672, 0.918), (0.196, 0.528, 0.914))
    slab(gunmetal, (0, 1.573, 2.537), (1.348, 1.015, 0.146))


def cook(name, fn, output):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    batches.clear()
    yard.unit(name, (0, 0, 0))
    yard.metal.bevel = 0.028
    yard.trim.bevel = 0.009
    fn()
    for part in batches:
        if not part.faces:
            continue
        part.create()
        mesh = part.obj.data
        edit = bmesh.new()
        edit.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(edit, faces=edit.faces[:])
        if part.name.startswith("03"):
            for f in edit.faces:
                f.smooth = True
            for e in edit.edges:
                e.smooth = e.is_manifold and e.calc_face_angle() < 0.573
        edit.to_mesh(mesh)
        edit.free()
        mesh.update()
    bpy.context.view_layer.update()
    target = output / (name + ".bin")
    export(bpy.context.scene, target, window)
    count = trim_facets(target)
    data = target.read_bytes()
    print(name, count, "triangles", len(data), "bytes")
    return data


def assemble(destination):
    destination.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as build:
        items = [
            cook(f.__name__, f, Path(build))
            for f in (wheel, coach, door, freight, tailgate, farcoach, farfreight)
        ]
        lengths = struct.pack("<I" + "I" * len(items), len(items), *[len(q) for q in items])
        tmp = destination / "airside.bin.tmp"
        tmp.write_bytes(b"SWROAD01" + lengths + b"".join(items))
        tmp.replace(destination / "airside.bin")


if __name__ == "__main__":
    assemble(Path(sys.argv[sys.argv.index("--") + 1]))
