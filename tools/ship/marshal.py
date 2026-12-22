"""An articulated all-weather ramp suit in metres, +Y up, facing -Z.

blender -b -t 1 --factory-startup -P tools/ship/marshal.py -- web/media/descent

The API for each segment is its joint. Hip, elbow, knee and ankle rings
overlap their seals so that the same rig can walk, signal or sit down.
Right-hand segments are reflected once when the character is assembled.
"""

import struct
import sys
from itertools import pairwise
from math import cos, pi, sin
from pathlib import Path
from tempfile import TemporaryDirectory

from mathutils import Vector as V

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import rangeport as yard
from airside import cook
from atrium import glow, seam, slab, tube
from rangeport import beam, pipe, window
from sandpiper import ferrule, loft, loop, rod, section
from shipworks import AX, AY, AZ, batches

# The orange dye and the smoked optical coating can be changed on the rig.
safety = 0xFC6414
shell = 0xE7E8DF
cream = 0xF8EFDA
liner = 0x4B5961
canvas = 0x77848A
strap = 0x263541
dark = 0x151F29
rubber = 0x141B22
seal = 0x29313A
chrome = 0xB0B7B4
titanium = 0x77808E
teal = 0x207977
brass = 0xBF9552
gold = 0xFFD990
mint = 0x74FFEA
white = 0xE1F8FF
alert = 0xFF3D19


def note():
    return [len(layer.verts) for layer in batches]


def fit(start, anchor, ratio):
    source = V(anchor)
    for index, layer in enumerate(batches):
        for i in range(start[index], len(layer.verts)):
            p = V(layer.verts[i]) - source
            layer.verts[i] = source + V(
                (p.x * ratio[0], p.y * ratio[1], p.z * ratio[2])
            )


def form(levels, color, n=16, roundness=0.71):
    # y, half width, front z, back z, optional lateral offset.
    contour = section(n, roundness)
    rows = []
    for ring in levels:
        y, r, front, back = ring[:4]
        x = ring[4] if len(ring) > 4 else 0
        rows.append(
            loop((x, y, (front + back) / 2), AX * r, AZ * ((back - front) / 2), contour)
        )
    loft(
        rows,
        color if isinstance(color, int) else lambda j, k: color[j % len(color)],
        yard.cast,
    )


def oval(p, r, c, n=16, rings=8):
    v = V(p)
    rows = []
    for j in range(rings + 1):
        a = (j / rings - 0.5) * (pi - 0.047)
        rows.append(
            loop(
                v + AY * r[1] * sin(a),
                AX * r[0] * cos(a),
                AZ * r[2] * cos(a),
                section(n),
            )
        )
    loft(rows, c, yard.cast)


def wheel(p, axis, r, deep, c, n=12, layer=None):
    v = V(p)
    rod(v - 0.5 * deep * axis, v + 0.5 * deep * axis, r, c, n, layer or yard.cast)


def wire(start, end, radius, color):
    pipe(start, end, radius, color, n=6)


def cuff(y, rx, rz, d, material, offset=0):
    form(
        [
            (y - d * 0.5, rx * 0.96, offset - 0.96 * rz, offset + 0.96 * rz),
            (y - d * 0.3, rx, offset - rz, offset + rz),
            (y + d * 0.3, rx, offset - rz, offset + rz),
            (y + d * 0.5, rx * 0.96, offset - 0.96 * rz, offset + 0.96 * rz),
        ],
        material,
        16,
        0.91,
    )


def collar(y, r, d, c):
    ferrule(V((0, y, 0)), AY, r, d, 0.019, c, yard.cast, 26)


def helmet():
    start = note()
    # Pivot at the base of the neck, a clear field of view in front.
    form(
        [
            (-0.035, 0.077, -0.068, 0.075),
            (0.01, 0.112, -0.105, 0.106),
            (0.033, 0.125, -0.131, 0.116),
            (0.069, 0.138, -0.158, 0.133),
            (0.164, 0.148, -0.155, 0.14),
            (0.201, 0.14, -0.131, 0.12),
            (0.244, 0.115, -0.096, 0.104),
            (0.269, 0.068, -0.059, 0.052),
            (0.275, 0.019, -0.026, 0.006),
        ],
        [seal, chrome, cream, strap, shell, shell, shell, canvas],
        24,
        0.926,
    )
    # Compound visor, gasket, chin lock and brow. The visor itself is
    # classified by its optical material at export, independently of dye.
    rows = []
    colors = [
        seal,
        chrome,
        dark,
        window,
        window,
        window,
        window,
        window,
        window,
        dark,
        chrome,
        safety,
    ]
    for y, w, deep, z in [
        (0.023, 0.08, 0.084, -0.068),
        (0.028, 0.094, 0.094, -0.067),
        (0.038, 0.109, 0.122, -0.06),
        (0.047, 0.121, 0.126, -0.059),
        (0.064, 0.134, 0.127, -0.057),
        (0.096, 0.147, 0.14, -0.054),
        (0.128, 0.151, 0.144, -0.051),
        (0.158, 0.15, 0.138, -0.052),
        (0.182, 0.14, 0.133, -0.052),
        (0.19, 0.138, 0.129, -0.055),
        (0.196, 0.139, 0.132, -0.054),
        (0.208, 0.135, 0.132, -0.05),
        (0.217, 0.126, 0.124, -0.045),
    ]:
        rows.append(
            [
                V((w * sin(a), y, z - deep * cos(a)))
                for a in [(j / 20 - 0.5) * pi * 1.042 for j in range(21)]
            ]
        )
    loft(rows, lambda j, k: colors[j] if k < 20 else strap, yard.cast)
    seam(dark, (0, 0.019, -0.146), (0.092, 0.033, 0.058))
    slab(titanium, (0, 0.018, -0.179), (0.067, 0.012, 0.011))
    for i in range(-2, 3):
        slab(dark, (i * 0.012, 0.018, -0.186), (0.005, 0.011, 0.004))
    form(
        [
            (0.19, 0.121, -0.197, 0.054),
            (0.208, 0.132, -0.203, 0.066),
            (0.228, 0.122, -0.16, 0.055),
            (0.246, 0.093, -0.101, 0.027),
        ],
        [rubber, cream, cream],
        20,
        0.73,
    )
    for i in (-1, 1):
        axis = AX * i
        for x, r, depth, c in [
            (0.139, 0.074, 0.042, strap),
            (0.164, 0.061, 0.02, shell),
            (0.176, 0.047, 0.012, titanium),
            (0.185, 0.036, 0.014, teal),
        ]:
            wheel((i * x, 0.122, -0.014), axis, r, depth, c, 16)
        wheel((i * 0.194, 0.122, -0.014), axis, 0.017, 0.005, chrome)
        for j in (-1, 1):
            slab(rubber, (i * 0.185, 0.124 + 0.022 * j, -0.01), (0.018, 0.004, 0.037))
        seam(safety, (i * 0.138, 0.188, -0.093), (0.023, 0.047, 0.073))
        glow(white, (i * 0.14, 0.195, -0.133), (0.017, 0.019, 0.01))
        tube(
            [
                (i * 0.11, 0.076, -0.097),
                (i * 0.124, 0.061, -0.038),
                (i * 0.125, 0.072, 0.019),
                (i * 0.1, 0.111, 0.081),
                (i * 0.068, 0.126, 0.116),
            ],
            0.009,
            chrome,
        )
    # Inspection lamp, over-ear radio and a protected rear coupler.
    seam(strap, (0.023, 0.222, -0.179), (0.089, 0.043, 0.043))
    for k in range(3):
        wheel((-0.002 + k * 0.025, 0.223, -0.206), AZ, 0.01, 0.014, white, 12, yard.lit)
    seam(titanium, (0, 0.134, 0.136), (0.126, 0.098, 0.03))
    for k in range(4):
        slab(seal, (0, 0.106 + 0.016 * k, 0.153), (0.088, 0.007, 0.007))
    glow(alert, (0, 0.171, 0.151), (0.069, 0.009, 0.006))
    wire((-0.157, 0.164, 0.017), (-0.163, 0.267, 0.073), 0.006, dark)
    tube(
        [
            (-0.172, 0.098, -0.026),
            (-0.162, 0.065, -0.057),
            (-0.139, 0.041, -0.135),
            (-0.094, 0.037, -0.182),
            (-0.053, 0.036, -0.191),
        ],
        0.005,
        seal,
    )
    seam(dark, (-0.044, 0.037, -0.188), (0.033, 0.017, 0.016))

    fit(start, (0, 0, 0), (0.939, 1.0, 0.968))


def pelvis():
    form(
        [
            (-0.091, 0.116, -0.068, 0.067),
            (-0.058, 0.171, -0.115, 0.12),
            (0.012, 0.195, -0.133, 0.144),
            (0.083, 0.188, -0.129, 0.144),
            (0.147, 0.169, -0.101, 0.119),
        ],
        [strap, liner, canvas, strap],
        20,
    )
    for s in (-1, 1):
        # Reinforced webbing wraps around the hip and supports the belt.
        seam(strap, (0.144 * s, 0.033, 0.093), (0.066, 0.123, 0.047))
        beam(
            (s * 0.074, 0.124, -0.137), (s * 0.154, -0.019, -0.093), 0.048, strap, 0.019
        )
        seam(titanium, (s * 0.119, 0.055, -0.131), (0.051, 0.038, 0.026))
        slab(dark, (s * 0.119, 0.056, -0.145), (0.033, 0.018, 0.004))
        seam(safety, (s * 0.175, 0.075, 0.086), (0.083, 0.114, 0.088))
        seam(seal, (s * 0.182, 0.103, 0.088), (0.084, 0.039, 0.093))
        slab(cream, (s * 0.225, 0.075, 0.086), (0.005, 0.014, 0.059))
    form([(0.069, 0.198, -0.14, 0.139), (0.114, 0.195, -0.136, 0.142)], dark, 20, 0.618)
    seam(chrome, (0, 0.09, -0.145), (0.094, 0.058, 0.024))
    slab(strap, (0, 0.094, -0.156), (0.082, 0.039, 0.021))
    slab(brass, (0.006, 0.094, -0.167), (0.053, 0.018, 0.008))
    for i in (-1, 1):
        seam(titanium, (0.066 * i, 0.093, -0.138), (0.022, 0.061, 0.018))
    # Carabiner, roll-top pouch and spare gas fittings.
    tube(
        [
            (0.178, 0.105, -0.099),
            (0.183, 0.084, -0.107),
            (0.213, 0.043, -0.113),
            (0.226, 0.047, -0.113),
            (0.228, 0.071, -0.109),
            (0.205, 0.103, -0.102),
            (0.181, 0.106, -0.099),
        ],
        0.005,
        brass,
        6,
    )
    seam(dark, (-0.11, 0.073, 0.138), (0.115, 0.114, 0.058))
    slab(canvas, (-0.11, 0.089, 0.166), (0.096, 0.026, 0.011))


def jacket():
    # Seal bridges the upper pelvis and spine on a bend.
    form(
        [
            (-0.071, 0.123, -0.082, 0.11),
            (-0.029, 0.15, -0.107, 0.124),
            (0.018, 0.171, -0.109, 0.122),
            (0.052, 0.165, -0.113, 0.139),
            (0.139, 0.173, -0.126, 0.151),
            (0.256, 0.214, -0.146, 0.154),
            (0.352, 0.242, -0.127, 0.139),
            (0.394, 0.222, -0.108, 0.129),
            (0.441, 0.14, -0.088, 0.094),
            (0.454, 0.099, -0.083, 0.08),
        ],
        [strap, rubber, seal, liner, safety, safety, cream, shell, strap],
        20,
    )
    for i in range(4):
        y = 0.018 + 0.028 * i
        cuff(y, 0.171 + 0.002 * i, 0.13, 0.017, liner, 0.007)
    collar(0.436, 0.128, 0.027, seal)
    collar(0.452, 0.123, 0.013, chrome)
    collar(0.47, 0.106, 0.021, strap)
    tube(
        [
            (-0.21, 0.367, 0.052),
            (-0.19, 0.4, 0.014),
            (-0.132, 0.42, -0.069),
            (-0.093, 0.411, -0.117),
            (0, 0.377, -0.137),
            (0.097, 0.409, -0.118),
            (0.154, 0.411, -0.066),
            (0.191, 0.397, -0.011),
            (0.21, 0.368, 0.05),
        ],
        0.013,
        chrome,
        8,
    )
    for s in (-1, 1):
        tube(
            [
                (0.184 * s, 0.102, -0.022),
                (0.175 * s, 0.17, -0.094),
                (0.154 * s, 0.251, -0.122),
                (0.167 * s, 0.294, -0.124),
                (0.176 * s, 0.33, -0.112),
            ],
            0.015,
            rubber,
        )
        # Off-white retroreflective strips above the tool harness.
        beam((0.076 * s, 0.396, -0.104), (0.148 * s, 0.33, -0.125), 0.041, shell, 0.013)
        beam((0.148 * s, 0.33, -0.125), (0.204 * s, 0.321, -0.065), 0.038, shell, 0.011)
        beam(
            (0.115 * s, 0.149, -0.102), (0.143 * s, 0.382, -0.119), 0.047, strap, 0.023
        )
        seam(titanium, (s * 0.14, 0.306, -0.138), (0.069, 0.061, 0.021))
        slab(dark, (s * 0.14, 0.307, -0.152), (0.046, 0.04, 0.012))
        slab(cream, (s * 0.14, 0.307, -0.16), (0.031, 0.012, 0.005))
        # Corrugated life line runs from the pack to a keyed quick disconnect.
        hose = [
            (0.083 * s, 0.157, 0.197),
            (0.154 * s, 0.136, 0.129),
            (0.187 * s, 0.116, 0.087),
            (0.206 * s, 0.103, 0.014),
            (0.195 * s, 0.104, -0.067),
            (0.17 * s, 0.146, -0.112),
            (0.124 * s, 0.158, -0.147),
        ]
        tube(hose, 0.021, strap, 10)
        for a, b in pairwise(hose):
            p, d = V(a), V(b) - V(a)
            for t in (0.16, 0.52, 0.851):
                wheel(p + d * t, d.normalized(), 0.0236, 0.011, canvas, 10)
        wheel((0.118 * s, 0.153, -0.144), AZ, 0.037, 0.053, chrome)
        wheel((0.118 * s, 0.153, -0.171), AZ, 0.028, 0.014, teal)
        wheel((0.118 * s, 0.153, -0.183), AZ, 0.016, 0.024, rubber)
    face = note()
    # Harness and torso computer. Leave real clearance for the chin.
    seam(seal, (0, 0.25, -0.142), (0.227, 0.197, 0.049))
    seam(shell, (0, 0.261, -0.173), (0.203, 0.141, 0.036))
    slab(titanium, (0, 0.262, -0.195), (0.167, 0.116, 0.009))
    slab(dark, (-0.018, 0.268, -0.201), (0.112, 0.081, 0.011))
    for i in range(4):
        glow(
            mint,
            (-0.054 + i * 0.023, 0.249 + 0.004 * i, -0.208),
            (0.014, 0.016 + 0.008 * i, 0.006),
        )
    for i in range(3):
        wheel((0.061, 0.228 + i * 0.033, -0.205), AZ, 0.012, 0.017, dark, 10)
        wheel(
            (0.061, 0.228 + i * 0.033, -0.216),
            AZ,
            0.007,
            0.007,
            [gold, rubber, mint][i],
            8,
            yard.lit if i != 1 else yard.cast,
        )
    for side in (-1, 1):
        for v in (-1, 1):
            wheel(
                (side * 0.094, 0.258 + v * 0.054, -0.194), AZ, 0.005, 0.009, titanium, 9
            )
    fit(face, (0, 0.276, -0.149), (0.827, 0.719, 0.684))
    for s in (-1, 1):
        beam(
            (0.057 * s, 0.123, -0.131), (0.081 * s, 0.212, -0.144), 0.024, strap, 0.014
        )
        seam(titanium, (s * 0.07, 0.179, -0.141), (0.029, 0.018, 0.012))
    slab(dark, (0, 0.351, -0.155), (0.093, 0.017, 0.019))
    glow(white, (0, 0.351, -0.166), (0.061, 0.007, 0.007))
    # Life support cassette. Side bottles and the radio project behind the arms.
    seam(dark, (0, 0.251, 0.154), (0.326, 0.378, 0.097))
    seam(titanium, (0, 0.274, 0.207), (0.256, 0.351, 0.11))
    seam(shell, (0, 0.279, 0.259), (0.234, 0.266, 0.046))
    seam(safety, (0, 0.378, 0.283), (0.182, 0.046, 0.017))
    glow(white, (0, 0.383, 0.295), (0.116, 0.009, 0.006))
    for j in range(8):
        slab(strap, (-0.035, 0.219 + j * 0.016, 0.283), (0.112, 0.007, 0.008))
    seam(seal, (0.065, 0.264, 0.288), (0.068, 0.134, 0.024))
    for j in range(3):
        glow(
            [gold, mint, mint][j],
            (0.064, 0.222 + 0.038 * j, 0.301),
            (0.03, 0.016, 0.007),
        )
    for s in (-1, 1):
        base = V((0.159 * s, 0.236, 0.193))
        wheel(base, AY, 0.046, 0.25, titanium, 14)
        for j in (-1, 1):
            oval(base + AY * (0.122 * j), (0.045, 0.037, 0.045), titanium, 12, 6)
            wheel(base + AY * (0.095 * j), AY, 0.049, 0.04, strap, 14)
            wheel(base + AY * (0.063 * j), AY, 0.047, 0.011, shell, 14)
        wheel(base - AY * 0.166, AY, 0.023, 0.046, brass)
    seam(seal, (0.115, 0.412, 0.212), (0.053, 0.064, 0.046))
    wire((0.115, 0.42, 0.212), (0.124, 0.575, 0.228), 0.006, dark)
    wire((0.124, 0.575, 0.228), (0.131, 0.65, 0.237), 0.0037, chrome)


def gusset(top, bottom, a, b, tone, phase, gathers=3, rear=0):
    # Knit bellows with spiralling folds. Offset both the plane of
    # each fold and the depth so the seams do not read as metal rings.
    rows = []
    profile = section(20, 0.84)
    for j in range(gathers * 5 + 1):
        t = j / (gathers * 5)
        y = top + (bottom - top) * t
        width = a[0] + t * (b[0] - a[0])
        depth = a[1] + t * (b[1] - a[1])
        row = []
        for k, (dx, dz) in enumerate(profile):
            angle = k * pi / 10.0
            bias = sin(phase + angle + 0.58 * t) + 0.52 * cos(angle * 2.0 - 3.0 * t)
            shift = (
                t * 2 * pi * gathers + 0.91 * bias + sin(angle - t * 8.0 + phase) * 0.51
            )
            ripple = (0.55 - 0.5 * cos(shift)) * (
                0.83 + 0.34 * sin(angle + phase + 7.8 * t)
            )
            rise = sin(t * pi) * 0.009 * bias
            r = 0.001 + 0.0081 * ripple
            row.append(V((dx * (width + r), y + rise, rear + dz * (depth + r))))
        rows.append(row)
    loft(rows, tone, yard.cast, False)


def upperarm():
    oval((0, -0.014, 0), (0.078, 0.069, 0.076), liner)
    form(
        [
            (-0.316, 0.053, -0.057, 0.058),
            (-0.273, 0.072, -0.079, 0.074),
            (-0.187, 0.078, -0.082, 0.081),
            (-0.096, 0.076, -0.078, 0.074),
            (-0.041, 0.075, -0.073, 0.068),
            (0.011, 0.067, -0.06, 0.063),
        ],
        [strap, liner, safety, safety, shell],
    )
    cup = note()
    # Articulated shoulder cup with an inset number panel and side running light.
    form(
        [
            (-0.126, 0.068, -0.085, 0.086, 0.02),
            (-0.108, 0.087, -0.106, 0.104, 0.022),
            (-0.062, 0.093, -0.113, 0.098, 0.021),
            (0.012, 0.095, -0.101, 0.099, 0.012),
            (0.061, 0.076, -0.083, 0.081, 0.009),
            (0.087, 0.036, -0.061, 0.05, 0.004),
        ],
        [dark, cream, shell, safety, strap],
        16,
        0.834,
    )
    seam(strap, (0.109, -0.043, 0.006), (0.018, 0.073, 0.097))
    slab(teal, (0.119, -0.043, 0.006), (0.008, 0.059, 0.079))
    for k in range(-1, 2):
        beam(
            (0.123, -0.027, k * 0.017 - 0.01),
            (0.123, -0.058, k * 0.017 + 0.005),
            0.005,
            cream,
            0.005,
            yard.cast,
        )
    glow(gold, (0.078, -0.058, -0.088), (0.048, 0.011, 0.013))
    fit(cup, (0, -0.042, 0), (0.866, 0.787, 0.907))
    cuff(-0.182, 0.081, 0.086, 0.024, shell)
    cuff(-0.21, 0.081, 0.085, 0.024, safety)
    gusset(-0.215, -0.289, (0.077, 0.083), (0.071, 0.075), liner, 1.23)
    gusset(-0.098, -0.178, (0.076, 0.079), (0.078, 0.082), safety, 1.46, 2)
    oval((0, -0.304, 0.006), (0.068, 0.068, 0.073), seal, 14, 6)
    wheel((0.064, -0.306, 0), AX, 0.041, 0.023, titanium)


def forearm():
    form(
        [
            (0.025, 0.045, -0.061, 0.051),
            (-0.018, 0.067, -0.076, 0.063),
            (-0.071, 0.08, -0.083, 0.07),
            (-0.147, 0.069, -0.06, 0.063),
            (-0.21, 0.056, -0.049, 0.056),
            (-0.256, 0.046, -0.04, 0.042),
        ],
        [seal, liner, safety, liner, strap],
    )
    oval((0, -0.013, 0.038), (0.059, 0.072, 0.046), strap, 12, 6)
    form(
        [
            (-0.164, 0.056, -0.072, 0.046, 0.016),
            (-0.141, 0.066, -0.079, 0.058, 0.017),
            (-0.088, 0.074, -0.086, 0.069, 0.015),
            (-0.041, 0.064, -0.066, 0.059, 0.008),
        ],
        [dark, safety, shell],
        16,
    )
    seam(strap, (0.085, -0.119, -0.022), (0.021, 0.125, 0.076))
    slab(teal, (0.096, -0.118, -0.023), (0.01, 0.098, 0.063))
    glow(mint, (0.103, -0.114, -0.023), (0.004, 0.067, 0.042))
    for j in range(3):
        slab(dark, (0.106, -0.126 + 0.017 * j, -0.017), (0.003, 0.004, 0.033))
    cuff(-0.184, 0.064, 0.066, 0.027, shell)
    cuff(-0.21, 0.063, 0.059, 0.025, chrome)
    cuff(-0.234, 0.055, 0.053, 0.018, seal)


def glove():
    oval((0, -0.01, 0), (0.045, 0.049, 0.054), rubber, 12, 6)
    form(
        [
            (-0.015, 0.041, -0.052, 0.047),
            (-0.066, 0.037, -0.059, 0.055),
            (-0.103, 0.032, -0.05, 0.048),
            (-0.115, 0.024, -0.043, 0.035),
        ],
        [canvas, strap, seal],
        14,
    )
    seam(safety, (0.031, -0.065, 0.003), (0.024, 0.071, 0.078))
    for i in range(4):
        z = (i - 1.58) * 0.024
        n = 0.069 - 0.006 * abs(i - 1)
        tube(
            [
                (0.012, -0.096, z),
                (0.012, -0.116, z),
                (0.004, -0.096 - n * 0.64, z),
                (-0.011, -0.096 - n * 0.98, z + 0.003),
                (-0.025, -0.097 - n, z + 0.005),
            ],
            0.011,
            liner,
            7,
        )
        wheel((0.017, -0.114, z), AX, 0.01, 0.018, dark, 8)
    tube(
        [
            (-0.018, -0.048, -0.037),
            (-0.042, -0.064, -0.051),
            (-0.056, -0.092, -0.055),
            (-0.054, -0.121, -0.043),
        ],
        0.016,
        strap,
        8,
    )
    cuff(-0.016, 0.047, 0.053, 0.022, titanium)


def thigh():
    oval((0, 0, 0), (0.089, 0.105, 0.089), seal, 14, 6)
    form(
        [
            (0.019, 0.082, -0.099, 0.087),
            (-0.066, 0.093, -0.108, 0.11),
            (-0.166, 0.093, -0.108, 0.097),
            (-0.271, 0.082, -0.081, 0.084),
            (-0.352, 0.071, -0.08, 0.084),
            (-0.413, 0.058, -0.056, 0.06),
        ],
        [strap, liner, canvas, strap, seal],
    )
    cuff(-0.124, 0.097, 0.112, 0.027, strap)
    seam(safety, (0.076, -0.186, -0.028), (0.065, 0.173, 0.117))
    seam(dark, (0.106, -0.153, -0.027), (0.034, 0.049, 0.113))
    seam(shell, (0.117, -0.198, -0.034), (0.017, 0.031, 0.083))
    slab(strap, (0.11, -0.228, -0.03), (0.012, 0.018, 0.073))
    seam(titanium, (0.121, -0.152, -0.032), (0.012, 0.017, 0.046))
    # Outer insert follows the taper, and the webbing passes behind it.
    seam(strap, (0, -0.173, -0.095), (0.118, 0.102, 0.035))
    for i in range(3):
        beam(
            (-0.046, -0.155 - 0.019 * i, -0.117),
            (0.041, -0.155 - 0.019 * i, -0.117),
            0.011,
            canvas,
            0.013,
            yard.cast,
        )
    cuff(-0.289, 0.084, 0.089, 0.028, strap)
    gusset(-0.301, -0.377, (0.079, 0.088), (0.073, 0.075), liner, 0.405)
    gusset(-0.147, -0.279, (0.092, 0.108), (0.082, 0.086), canvas, 0.345, 3)
    oval((0, -0.427, 0.018), (0.069, 0.068, 0.071), seal, 12, 6)


def calf():
    gusset(-0.181, -0.296, (0.079, 0.075), (0.064, 0.062), canvas, 2.972, 3, 0.018)
    # Six-sided patella, exposed pivot caps, split gaiter above the
    # shin guard, and a high-visibility band above the boot.
    form(
        [
            (0.015, 0.062, -0.064, 0.064),
            (-0.042, 0.074, -0.088, 0.064),
            (-0.111, 0.079, -0.072, 0.084),
            (-0.195, 0.081, -0.064, 0.092),
            (-0.281, 0.066, -0.065, 0.082),
            (-0.363, 0.064, -0.055, 0.065),
            (-0.415, 0.054, -0.051, 0.054),
        ],
        [seal, strap, liner, canvas, liner, strap],
    )
    form(
        [
            (0.074, 0.043, -0.103, -0.048),
            (0.048, 0.069, -0.122, -0.028),
            (-0.014, 0.067, -0.119, -0.041),
            (-0.072, 0.052, -0.106, -0.044),
            (-0.094, 0.041, -0.092, -0.051),
        ],
        [seal, titanium, strap, rubber],
        12,
        0.747,
    )
    for i in (-1, 1):
        wheel((i * 0.067, 0, -0.01), AX, 0.047, 0.024, seal)
        wheel((i * 0.08, 0, -0.01), AX, 0.031, 0.016, chrome)
        wheel((i * 0.089, 0, -0.01), AX, 0.017, 0.009, strap)
    cuff(-0.128, 0.083, 0.087, 0.035, safety, 0.006)
    cuff(-0.165, 0.084, 0.089, 0.026, shell, 0.007)
    form(
        [
            (-0.147, 0.062, -0.087, 0.011),
            (-0.171, 0.068, -0.09, 0.02),
            (-0.286, 0.061, -0.073, 0.013),
            (-0.322, 0.052, -0.066, 0.01),
        ],
        [titanium, safety, strap],
        14,
        0.574,
    )
    tube(
        [(0.052, -0.174, -0.054), (0.054, -0.227, -0.045), (0.043, -0.292, -0.038)],
        0.011,
        cream,
        6,
    )
    for i in range(3):
        cuff(-0.331 - i * 0.025, 0.066, 0.069, 0.022, seal, 0.004)


def boot():
    # The sole is modelled to contact at y=-.107, below the ankle pivot.
    form(
        [
            (0.055, 0.06, -0.068, 0.076),
            (0.016, 0.074, -0.084, 0.087),
            (-0.027, 0.08, -0.19, 0.09),
            (-0.046, 0.082, -0.212, 0.092),
            (-0.065, 0.082, -0.218, 0.091),
            (-0.076, 0.081, -0.214, 0.092),
            (-0.095, 0.079, -0.211, 0.087),
        ],
        [liner, strap, titanium, seal, canvas, rubber],
        20,
        0.521,
    )
    for j in range(8):
        z = -0.189 + j * 0.037
        slab(rubber, (0, -0.099, z), (0.131 if j in (0, 7) else 0.148, 0.016, 0.026))
    seam(seal, (0, -0.031, -0.151), (0.13, 0.034, 0.102))
    for j in range(3):
        z = -0.136 + 0.027 * j
        pipe(
            (-0.053, -0.012 + j * 0.014, z),
            (0.057, -0.012 + j * 0.014, z),
            0.006,
            chrome,
            n=6,
        )
    cuff(0.033, 0.068, 0.082, 0.026, seal)
    slab(brass, (0.066, 0.011, 0.029), (0.021, 0.038, 0.042))
    slab(shell, (0, -0.031, 0.09), (0.087, 0.017, 0.009))


def assemble(folder):
    folder.mkdir(parents=True, exist_ok=True)

    def painter(design):
        def build():
            yard.metal.bevel = 0.0031
            yard.trim.bevel = 0.0024
            design()
            # Bake the occlusion within a piece. Keep enough precision
            # for the wrist readout, stitching and rim of the visor.
            for batch in batches:
                batch.verts = [V(v) * 4 for v in batch.verts]
                batch.bevel *= 4

        return build

    with TemporaryDirectory() as tmp:
        pieces = [
            cook(design.__name__, painter(design), Path(tmp))
            for design in (
                pelvis,
                jacket,
                helmet,
                upperarm,
                forearm,
                glove,
                thigh,
                calf,
                boot,
            )
        ]
    head = struct.pack("<I" + "I" * len(pieces), len(pieces), *(len(q) for q in pieces))
    partial = folder / "marshal.bin.tmp"
    partial.write_bytes(b"SWCREW01" + head + b"".join(pieces))
    partial.replace(folder / "marshal.bin")


if __name__ == "__main__":
    assemble(Path(sys.argv[sys.argv.index("--") + 1]))
