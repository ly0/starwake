"""Offline Starwake courier shipyard. Run with node tools/ship/export.mjs.
The generated .blend contains editable parts, a camera and preview lighting.
All modelling functions below use the game's +X forward, +Y up convention.
"""

import math
import random
import struct
import sys
from pathlib import Path

import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

random.seed(51377)
rand, pick = random.random, random.choice
cos, sin, tau = math.cos, math.sin, math.tau
BASE = Path(__file__).resolve().parent
args = sys.argv[sys.argv.index("--") + 1 :]
if len(args) not in (1, 3):
    raise ValueError("Run this script via node tools/ship/export.mjs")
custom = len(args) == 3
if custom:
    bpy.ops.wm.open_mainfile(filepath=args[1], load_ui=False, use_scripts=False)
    output = Path(args[2])
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    output = BASE.parent.parent / "web/media/keel.bin"
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 16
bpy.context.preferences.filepaths.save_version = 0

carbon, iron, alloy, gray = 0x101720, 0x263344, 0x455161, 0x738290
pearl, bone, white = 0xBAC6CC, 0xE4E0D4, 0xEDF2F0
oxide, bronze, gold = 0x96431B, 0xBF8644, 0xE0B875
ice, cyan, amber, red = 0xD2FFFF, 0x33CBFF, 0xFFB94A, 0xFF3622

sys.path.insert(0, str(BASE))
from shipworks import AX, AY, AZ, Batch, batches, game, bvec, rgb, paint, material


hull = Batch("01  Pressure hull", base=True)
windows = Batch("02  Running lights", lit=True, base=True)
plates = Batch("03  Ceramic skin")
trim = Batch("04  Heat shields", 0.008)
frame = Batch("05  Girders")
motors = Batch("06  Thrust chambers")
tubes = Batch("07  Cooling lines")
cabin = Batch("08  Observatory", 0.006)
accents = Batch("09  Instrument panels")
lights = Batch("10  Lit galleries", lit=True)

# Recover connected submeshes for editing while retaining source triangle order.
with open(args[0], "rb") as f:
    for part in (hull, windows):
        count = struct.unpack("<I", f.read(4))[0]
        source = list(struct.iter_unpack("<fffI", f.read(count * 16)))
        lookup = {}
        for i in range(0, count, 3):
            ids = []
            for v in source[i : i + 3]:
                key = v[:3]
                if key not in lookup:
                    lookup[key] = len(part.verts)
                    part.verts.append(V(key))
                ids.append(lookup[key])
            part.faces.append(tuple(ids))
            part.mats.append(source[i][3])

# The base triangles are paired quads. Follow their true contours, including
# sweeps in both axes, rather than projecting flat decals across curved panels.
outer = BVHTree.FromPolygons(hull.verts, hull.faces, all_triangles=True)


def armour():
    i = 0
    while i + 1 < len(hull.faces):
        a, b, c = hull.faces[i]
        d, e, f = hull.faces[i + 1]
        col = hull.mats[i]
        if (a, c) != (d, e) or col != hull.mats[i + 1]:
            i += 1
            continue
        i += 2
        if col not in (0xE2E3DF, 0xC1CCD3, 0x98A6B1, 0xFF6015):
            continue
        p, q, r, s = [hull.verts[k] for k in (a, b, c, f)]
        normal = (q - p).cross(s - p).normalized()
        u, v = (q - p).length, (s - p).length
        if u * v < 0.076 or min(u, v) < 0.087:
            continue
        # Shuffle the axes so the longest subdivision follows the plating.
        if u < v:
            p, q, r, s = q, r, s, p
            u, v = v, u
        orange = col == 0xFF6015

        def pos(x, y, level, p=p, q=q, r=r, s=s, normal=normal):
            return p.lerp(q, x).lerp(s.lerp(r, x), y) + normal * level

        def sheet(x, y, w, h, level, color, batch=plates, pos=pos):
            points = [pos(x, y, level), pos(x + w, y, level), pos(x + w, y + h, level), pos(x, y + h, level)]
            batch.shape(points, [(0, 1, 2, 3)], color)

        nx = max(1, round(u / (0.3 + rand() * 0.19)))
        ny = max(1, round(v / 0.235))
        for j in range(nx):
            for k in range(ny):
                x, y = (j + 0.5) / nx, (k + 0.5) / ny
                ctr = pos(x, y, 0.003)
                if outer.ray_cast(ctr, normal, 0.16)[0] is not None:
                    continue
                paint = (
                    pick([bone, bone, white, pearl]) if col == 0xE2E3DF else pick([pearl, gray, bone, pearl])
                )
                if col == 0x98A6B1:
                    paint = pick([gray, gray, alloy, pearl])
                x, y = j / nx, k / ny
                w, h = 1 / nx, 1 / ny
                if orange:
                    sheet(x + 0.048 * w, y, 0.033 * w, h, 0.009, oxide)
                    sheet(x + 0.86 * w, y + 0.12 * h, 0.021 * w, 0.76 * h, 0.009, white)
                    for a in range(3):
                        sheet(x + 0.14 * w, y + (0.21 + a * 0.18) * h, 0.16 * w, 0.09 * h, 0.011, iron)
                    continue
                height = 0.011 + rand() * 0.021
                cut = 0.082 + rand() * 0.1
                outline = [
                    (0.043, 0.065),
                    (0.94 - cut, 0.065),
                    (0.967, cut + 0.068),
                    (0.967, 0.921),
                    (0.11, 0.921),
                    (0.043, 0.78),
                ]
                # A sunken carbon liner beneath each individual relief plate.
                sheet(x, y, w, h, 0.004, iron)
                points = [pos(x + w * i, y + h * j, z) for z in (0.003, height) for i, j in outline]
                plates.shape(
                    points,
                    [(6, 7, 8, 9, 10, 11)] + [(t, (t + 1) % 6, 6 + (t + 1) % 6, t + 6) for t in range(6)],
                    paint,
                )
                if rand() < 0.35:
                    sheet(x + 0.11 * w, y + 0.19 * h, 0.31 * w, 0.53 * h, height + 0.003, iron)
                    for a in range(4):
                        sheet(
                            x + (0.138 + 0.069 * a) * w,
                            y + 0.24 * h,
                            0.03 * w,
                            0.42 * h,
                            height + 0.006,
                            gray,
                        )
                else:
                    sheet(
                        x + 0.152 * w,
                        y + 0.752 * h,
                        0.31 * w,
                        0.065 * h,
                        height + 0.005,
                        pick([iron, gray, bronze]),
                    )
                    for a in range(3):
                        sheet(
                            x + (0.61 + a * 0.081) * w,
                            y + 0.21 * h,
                            0.046 * w,
                            0.121 * h,
                            height + 0.005,
                            alloy,
                        )


def engine(s):
    z = s * 1.34
    for x, lenx, ri, ro, col in [
        (-5.107, 0.054, 0.434, 0.552, iron),
        (-5.092, 0.016, 0.407, 0.439, bronze),
        (-5.084, 0.035, 0.545, 0.568, pearl),
        (-5.046, 0.185, 0.516, 0.576, iron),
        (-4.925, 0.039, 0.569, 0.615, alloy),
        (-4.856, 0.017, 0.553, 0.608, bronze),
        (-4.521, 0.046, 0.544, 0.591, gray),
        (-4.444, 0.082, 0.554, 0.625, iron),
        (-4.35, 0.034, 0.589, 0.653, pearl),
        (-4.298, 0.04, 0.585, 0.648, bronze),
        (-4.21, 0.042, 0.591, 0.631, iron),
    ]:
        motors.barrel(col, (0, z), x, x + lenx, ri, ro)
    lights.barrel(cyan, (0, z), -5.108, -5.095, 0.47, 0.48)
    for j in range(24):
        a = j * tau / 24
        n = V((0, cos(a), sin(a)))
        t = AX.cross(n)

        def pad(batch, color, x, r, dx, h, w, n=n, t=t):
            batch.block(color, V((x, 0, z)) + r * n, (dx, h, w), (AX, n, t))

        pad(motors, gray if j % 3 else pearl, -4.988, 0.568, 0.096, 0.05, 0.063)
        pad(motors, alloy, -4.62, 0.572, 0.388, 0.06, 0.062)
        pad(motors, bronze if j % 3 == 1 else gray, -4.734, 0.607, 0.119, 0.022, 0.037)
        pad(lights, cyan if j % 4 else amber, -4.872, 0.612, 0.031, 0.009, 0.087)
        if j % 2 == 0:
            pad(motors, iron, -4.244, 0.636, 0.229, 0.042, 0.053)
            pad(trim, pearl if j % 4 else alloy, -4.445, 0.64, 0.394, 0.058, 0.133)
            pad(motors, iron, -4.556, 0.671, 0.115, 0.008, 0.067)
            pad(lights, white, -4.524, 0.676, 0.028, 0.006, 0.05)
        if j % 3 == 0:
            pad(motors, alloy, -5.103, 0.492, 0.043, 0.082, 0.056)
            pad(lights, ice, -5.126, 0.508, 0.007, 0.032, 0.027)
        for k in range(3):
            angle = a + 0.043 + k * 0.079
            radial = V((0, cos(angle), sin(angle)))
            shift = V((0, 0, z))
            A = V((-4.831, 0, 0)) + shift + radial * 0.565
            B = V((-4.456, 0, 0)) + shift + radial * 0.581
            tubes.beam(bronze if k == 1 else iron, A, B, 0.017)
    # External spine, exposed radiator trench and maintenance catwalk.
    trim.block(iron, (-3.07, -0.089, 2.002 * s), (1.83, 0.225, 0.064))
    trim.block(steel, (-3.01, 0.023, 2.027 * s), (1.82, 0.031, 0.048))
    trim.block(steel, (-3.01, -0.208, 2.027 * s), (1.82, 0.029, 0.048))
    for i in range(13):
        x = -3.872 + i * 0.136
        frame.beam(gray, (x, -0.199, 2.069 * s), (x + 0.103, 0.018, 2.069 * s), 0.022)
        frame.block(iron, (x, 0.008, 2.057 * s), (0.047, 0.055, 0.058))
        lights.block(amber if i % 4 else ice, (x + 0.054, -0.107, 2.041 * s), (0.059, 0.038, 0.013))
        if i % 3 == 0:
            trim.block(pearl, (x, -0.087, 2.092 * s), (0.057, 0.317, 0.05))
    for k in range(3):
        tubes.block(bronze if k == 1 else gray, (-3.01, -0.046 - k * 0.061, 2.045 * s), (1.842, 0.019, 0.019))
    for j in range(6):
        x = -3.92 + j * 0.285
        trim.block(pick([gray, pearl, bone]), (x, -0.303, 1.893 * s), (0.23, 0.113, 0.047))
        accents.block(iron, (x, -0.302, 1.922 * s), (0.14, 0.039, 0.015))
        lights.block(ice, (x + 0.043, -0.302, 1.932 * s), (0.038, 0.021, 0.009))
    # Upper cartridge banks between the dorsal fin and the central shaft.
    trim.block(iron, (-3.196, 0.675, 1.071 * s), (1.46, 0.067, 0.223))
    for i in range(11):
        x = -3.826 + i * 0.123
        trim.block(pick([steel, pearl, alloy]), (x, 0.718, 1.068 * s), (0.082, 0.049, 0.195))
        accents.block(iron, (x, 0.745, 1.062 * s), (0.045, 0.011, 0.113))
    for i in range(3):
        z = (0.779 + i * 0.052) * s
        tubes.beam(bronze if i == 1 else steel, (-3.899, 0.584, z), (-2.518, 0.701, z), 0.031)
        tubes.beam(iron, (-2.52, 0.70, z), (-2.09, 0.478, z), 0.031)
    # Diamond-shaped beacon housings between the engine strakes and the spine.
    for j in range(3):
        y = 0.272 + j * 0.083
        x = -4.115 + j * 0.053
        za = (1.753 - j * 0.063) * s
        trim.block(iron, (x, y, za), (0.208, 0.081, 0.093))
        lights.block(amber if j == 1 else ice, (x - 0.073, y, za + s * 0.047), (0.084, 0.031, 0.016))
    trim.block(carbon, (-3.397, 0.219, 1.956 * s), (0.383, 0.078, 0.045))
    for i in range(3):
        lights.block(amber, (-3.498 + i * 0.105, 0.218, 1.981 * s), (0.071, 0.031, 0.016))
    for i in range(2):
        frame.beam(
            gray, (-3.991, 0.399, (1.79 + i * 0.024) * s), (-3.633, 0.506, (1.843 + i * 0.024) * s), 0.023
        )
    lights.block(cyan, (-2.516, -0.212, 2.058 * s), (0.248, 0.017, 0.033))
    lights.block(cyan, (-3.568, -0.212, 2.058 * s), (0.166, 0.017, 0.033))


steel = 0x8797A6


def bridge():
    cabin.block(iron, (-1.566, 1.095, 0), (0.93, 0.186, 0.763))
    cabin.block(pearl, (-1.56, 1.185, 0), (0.898, 0.06, 0.821))
    cabin.block(iron, (-1.57, 1.248, 0), (0.793, 0.102, 0.698))
    cabin.block(gray, (-1.597, 1.303, 0), (0.804, 0.044, 0.743))
    cabin.block(bone, (-1.639, 1.327, 0), (0.604, 0.031, 0.674))
    # Swept cheeks blend the upper bridge into the flight deck.
    for s in (-1, 1):
        z = 0.344 * s
        cabin.beam(pearl, (-1.319, 1.236, z), (-0.48, 0.722, z * 0.7), 0.167, 0.138)
        cabin.beam(gray, (-1.191, 1.232, z), (-0.449, 0.761, z * 0.68), 0.075, 0.063)
        frame.beam(iron, (-1.11, 1.133, z + s * 0.078), (-0.669, 0.845, z * 0.908), 0.077)
        lights.beam(ice, (-1.092, 1.134, z + s * 0.106), (-0.763, 0.923, z + s * 0.009), 0.017)
        for i in range(3):
            z = (0.158 + i * 0.081) * s
            frame.beam(steel, (-1.142, 1.242, z), (-0.503, 0.77, z * 0.63), 0.045)
        for i in range(4):
            accents.block(alloy, (-2.044 + i * 0.055, 1.17, 0.401 * s), (0.025, 0.102, 0.051))
    for s in (-1, 1):
        for j in range(10):
            x = -1.946 + j * 0.085
            lights.block(amber if j % 4 == 0 else ice, (x, 1.243, s * 0.352), (0.064, 0.031, 0.012))
            accents.block(alloy, (x, 1.183, s * 0.412), (0.05, 0.04, 0.012))
            lights.block(cyan if j % 3 else amber, (x, 1.11, s * 0.384), (0.051, 0.018, 0.014))
        for j in range(6):
            lights.block(
                ice if j % 2 else amber, (-1.967, 1.251, s * (0.026 + j * 0.055)), (0.011, 0.029, 0.036)
            )
        for j in range(7):
            cabin.block(iron, (-1.874 + j * 0.078, 1.354, s * 0.256), (0.046, 0.03, 0.087))
        x = -1.89 if s > 0 else -1.618
        cabin.block(iron, (x, 1.399, s * 0.099), (0.117, 0.167, 0.096))
        for k in (-1, 1):
            frame.beam(pearl, (x + 0.04 * k, 1.451, s * 0.099), (x + 0.019 * k, 1.676, s * 0.099), 0.018)
        for k in range(4):
            y = 1.451 + k * 0.046
            frame.beam(bronze, (x - 0.034, y, s * 0.099), (x + 0.034, y + 0.045, s * 0.099), 0.012)
        cabin.block(alloy, (x, 1.668, s * 0.099), (0.079, 0.026, 0.164))
        h = 1.76 if s > 0 else 1.864
        frame.beam(steel, (x, 1.665, s * 0.099), (x, h, s * 0.099), 0.013)
        lights.block(red if s < 0 else amber, (x, h, s * 0.099), (0.026, 0.024, 0.026))
    # A radial navigation array and inspection balcony on the bridge.
    cabin.block(carbon, (-1.442, 1.389, 0), (0.25, 0.098, 0.255))
    for j in range(6):
        accents.block(bronze if j == 0 else alloy, (-1.551 + j * 0.044, 1.45, 0), (0.026, 0.025, 0.23))
    for j in range(8):
        z = -0.303 + j * 0.087
        frame.beam(gray, (-1.972, 1.09, z), (-2.321, 0.829, z), 0.018)
    lights.block(ice, (-2.032, 1.092, 0), (0.02, 0.027, 0.334))
    for s in (-1, 1):
        frame.beam(iron, (-2.19, 0.963, s * 0.373), (-1.016, 0.963, s * 0.373), 0.036)
        for j in range(8):
            frame.beam(
                steel, (-1.994 + j * 0.122, 0.938, s * 0.379), (-1.925 + j * 0.122, 1.089, s * 0.379), 0.017
            )


def prow(s):
    # Long parallel maintenance galleries break up the white hull silhouette.
    frame.beam(iron, (0.74, 0.017, s * 0.876), (4.38, 0.028, s * 0.507), 0.171, 0.072)
    for j in range(24):
        x = 0.822 + j * 0.149
        z = 0.881 - (x - 0.74) * 0.102
        frame.block(iron, (x, -0.041, s * z), (0.136, 0.176, 0.108))
        frame.block(pick([gray, pearl, alloy]), (x, -0.021, s * (z + 0.05)), (0.028, 0.146, 0.02))
        lights.block(ice if j % 6 else amber, (x + 0.064, 0.006, s * (z + 0.057)), (0.061, 0.028, 0.019))
        if j % 4 == 0:
            trim.block(bone, (x, 0.066, s * (z + 0.055)), (0.128, 0.067, 0.065))
    for y in (-0.141, 0.064):
        tubes.beam(bronze, (0.718, y, s * 0.941), (4.383, y, s * 0.568), 0.022)
    for j in range(12):
        x = 0.826 + j * 0.288
        z = 0.948 - (x - 0.74) * 0.102
        frame.beam(alloy, (x, -0.14, s * z), (x + 0.128, 0.067, s * (z - 0.013)), 0.026)
        frame.beam(steel, (x + 0.128, 0.067, s * (z - 0.013)), (x + 0.249, -0.14, s * (z - 0.025)), 0.021)
        if j % 4 != 2:
            lights.beam(
                ice, (x + 0.062, -0.067, s * (z - 0.012)), (x + 0.121, -0.067, s * (z - 0.019)), 0.026
            )
    for k in range(3):
        z = (0.465 + k * 0.061) * s
        tubes.beam(iron, (0.94, 0.581, z), (2.662, 0.427, z), 0.04)
        tubes.beam(pick([steel, bronze]), (0.94, 0.604, z), (2.662, 0.449, z), 0.024)
    for j in range(10):
        x = 1.02 + j * 0.174
        y = 0.578 - (x - 0.94) * 0.09
        if j % 3 == 0:
            trim.block(iron, (x, y + 0.032, s * 0.54), (0.078, 0.078, 0.271))
        elif j % 3 == 1:
            accents.block(bronze, (x, y + 0.018, s * 0.59), (0.045, 0.041, 0.081))
    for i in range(5):
        x = 2.989 + i * 0.28
        y = 0.366 - (x - 2.989) * 0.055
        trim.block(alloy, (x, y, 0.457 * s), (0.24, 0.066, 0.157))
        accents.block(iron, (x, y + 0.045, 0.469 * s), (0.145, 0.031, 0.115))
        accents.block(steel, (x, y + 0.065, 0.472 * s), (0.101, 0.019, 0.055))
    # Hull service outriggers with two narrow inset navigation lights.
    frame.beam(iron, (4.035, 0.065, 0.491 * s), (4.993, 0.034, 0.416 * s), 0.081)
    frame.beam(gray, (4.441, 0.059, 0.512 * s), (5.149, 0.018, 0.469 * s), 0.042)
    lights.block(cyan, (5.144, 0.018, 0.469 * s), (0.031, 0.031, 0.031))
    # External condenser bank canted along the sloping shoulder.
    p = V((-0.997, 0.434, 1.229 * s))
    q = V((0.964, 0.23, 0.872 * s))
    frame.beam(alloy, p, q, 0.17, 0.149)
    for j in range(12):
        ct = p.lerp(q, j / 12)
        trim.block(pick([gray, iron, alloy, pearl]), ct + V((0, 0.083, 0)), (0.117, 0.092, 0.166))
        accents.block(carbon, ct + V((0, 0.133, 0)), (0.065, 0.017, 0.14))
    for j in range(3):
        offset = V((0, 0.04, s * (0.138 + j * 0.037)))
        tubes.beam(bronze if j % 2 else iron, p + offset, q + offset, 0.028)


# Underside service deck. Use several deep frames so the silhouette also
# carries visible machinery during roll manoeuvres.
def underside(s):
    tubes.beam(iron, (-2.311, -0.77, 0.341 * s), (0.642, -0.556, 0.27 * s), 0.138, 0.108)
    tubes.beam(bronze, (-2.483, -0.794, 0.358 * s), (0.689, -0.597, 0.278 * s), 0.031)
    for j in range(13):
        x = -2.341 + j * 0.227
        y = -0.799 + j * 0.017
        z = (0.351 - j * 0.005) * s
        trim.block(alloy if j % 4 else pearl, (x, y, z), (0.108, 0.162, 0.132))
        accents.block(iron, (x, y - 0.085, z), (0.069, 0.027, 0.102))
        if j % 3 != 1:
            lights.block(amber, (x, y - 0.102, z), (0.03, 0.011, 0.071))
    for j in range(8):
        x = -3.855 + j * 0.244
        trim.block(iron, (x, -0.598, s * 1.36), (0.191, 0.072, 0.39))
        for k in range(3):
            accents.block(gray, (x - 0.056 + k * 0.056, -0.641, s * 1.36), (0.028, 0.026, 0.302))
    frame.beam(iron, (0.843, -0.374, 0.35 * s), (3.976, -0.297, 0.263 * s), 0.112, 0.098)
    for j in range(9):
        x = 1.067 + j * 0.325
        y = -0.368 + 0.008 * j
        z = (0.361 - 0.011 * j) * s
        trim.block(pearl if j % 3 else alloy, (x, y, z), (0.112, 0.193, 0.162))
        lights.block(ice, (x, y - 0.101, z), (0.053, 0.016, 0.058))


def preview():
    target = bvec((-1.02, 0.16, 0))

    def aim(obj, pos):
        obj.location = bvec(pos)
        obj.rotation_euler = (target - obj.location).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(obj)

    cam = bpy.data.cameras.new("Shipyard lens")
    cam.lens = 49
    scene.camera = bpy.data.objects.new("Dry dock camera", cam)
    aim(scene.camera, (-10, 6, 12))
    for name, pos, energy, color, size in [
        ("Stellar rim", (4, 8, -5), 2550, (1, 0.79, 0.53), 6),
        ("Drydock fill", (-6, 3, 5), 485, (0.49, 0.74, 1), 5),
        ("Top softbox", (0, 6, 2), 250, (0.87, 0.93, 1), 4),
    ]:
        lamp = bpy.data.lights.new(name, "AREA")
        lamp.energy = energy
        lamp.color = color
        lamp.size = size
        aim(bpy.data.objects.new(name, lamp), pos)
    world = bpy.data.worlds.new("Local space")
    world.color = (0.009, 0.016, 0.03)
    if world.node_tree:
        world.node_tree.nodes.get("Background").inputs["Color"].default_value = (0.003, 0.008, 0.019, 1)
    scene.world = world
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080
    scene.render.resolution_percentage = 100
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                sp = area.spaces.active
                sp.region_3d.view_distance = 11.6
                sp.region_3d.view_location = target
                sp.region_3d.view_rotation = scene.camera.rotation_euler.to_quaternion()
                sp.overlay.show_overlays = False
                sp.shading.type = "SOLID"
                sp.shading.color_type = "MATERIAL"
                sp.shading.show_cavity = True
                sp.shading.cavity_type = "BOTH"
                sp.shading.background_type = "VIEWPORT"
                sp.shading.background_color = (0.009, 0.016, 0.03)
    bpy.context.view_layer.objects.active = plates.obj


def validate_base(batch):
    # The runtime always supplies these objects from JavaScript. Their vertex
    # order is the index into the occlusion stream, so topology also matters.
    mesh = batch.mesh
    if (
        len(batch.points) != len(batch.verts)
        or any((a - b).length > 1e-6 for a, b in zip(batch.points, batch.verts))
        or [tuple(f.vertices) for f in mesh.polygons] != batch.faces
        or [batch.palette[f.material_index] for f in mesh.polygons] != batch.mats
    ):
        raise ValueError(f"{batch.name} differs from web/ship.js. Restore the original base object.")


if custom:
    batches[:] = [hull, windows]
    for part in batches:
        part.obj = scene.objects.get(part.name)
        if not part.obj or part.obj.type != "MESH":
            raise ValueError(f"Missing required base mesh: {part.name}")
    for obj in sorted(scene.objects, key=lambda o: o.name):
        if obj.type == "MESH" and obj not in (hull.obj, windows.obj):
            part = Batch(obj.name, lit=obj.name.startswith("10 "))
            part.obj = obj
else:
    armour()
    for side in (-1, 1):
        engine(side)
    bridge()
    for side in (-1, 1):
        prow(side)
    for side in (-1, 1):
        underside(side)
    from courier_works import swifts
    swifts(Batch("11  Swift fairings"), lights)
    for batch in batches:
        batch.create()
    preview()
    bpy.ops.wm.save_as_mainfile(filepath=str(BASE / "Courier.blend"), compress=True)

graph = bpy.context.evaluated_depsgraph_get()
points, faces = [], []
for batch in batches:
    obj = batch.obj.evaluated_get(graph)
    batch.mesh = obj.data
    if custom:
        batch.palette = [paint(slot.material, batch.lit) for slot in obj.material_slots] or [
            paint(None, batch.lit)
        ]
        if not obj.matrix_world.is_identity:
            # Transform a copy so the original mesh stays untouched, including
            # linked duplicates. Recompute face normals for nonuniform scales.
            batch.mesh = obj.data.copy()
            batch.mesh.transform(obj.matrix_world)
            if obj.matrix_world.is_negative:
                batch.mesh.flip_normals()
            batch.mesh.update()
    batch.mesh.calc_loop_triangles()
    batch.points = [game(v.co) for v in batch.mesh.vertices]
    if custom and batch.base:
        validate_base(batch)
    if custom and any(abs(c) > 32767 / 5700 for p in batch.points for c in p):
        raise ValueError(f"{batch.name} exceeds the packed coordinate range (±5.748 BU per axis).")
    offset = len(points)
    points.extend(batch.points)
    if not batch.lit:
        faces.extend(tuple(offset + i for i in f.vertices) for f in batch.mesh.loop_triangles)
bvh = BVHTree.FromPolygons(points, faces, all_triangles=True)


def occlusion(p, n):
    # A short ray near each hard edge picks up dark seams and curved recesses.
    u = n.cross(AX if abs(n.z) > 0.87 else AZ).normalized()
    v = n.cross(u)
    origin = p + n * 0.006
    shade = 0
    for i in range(6):
        t = i * tau / 6 + 0.36
        ray = n * 0.57 + u * (0.82 * cos(t)) + v * (0.82 * sin(t))
        d = bvh.ray_cast(origin, ray, 0.43)[3]
        if d is not None:
            shade += 1 - d / 0.43
    return max(0.22, 1.0 - 0.132 * shade)


class Output:
    def __init__(self, lit):
        self.lit = lit
        self.indices = bytearray()
        self.verts = bytearray()
        self.lookup = {}

    def add(self, p, n, col):
        nm = tuple(round(x * 127) for x in n)
        xyz = tuple(round(x * 5700) for x in p)
        k = (*xyz, *nm, col)
        i = self.lookup.get(k)
        if i is None:
            i = self.lookup[k] = len(self.lookup)
            shade = 1.0 if self.lit else occlusion(p, n) ** 0.48
            tint = tuple(round(x * shade) for x in rgb(col))
            self.verts.extend(struct.pack("<hhhbbbBBB", *xyz, *nm, *tint))
        self.indices.extend(struct.pack("<I", i))


out = [Output(False), Output(True)]
for batch in batches:
    if batch.base:
        continue
    corners = batch.mesh.corner_normals
    for f in batch.mesh.loop_triangles:
        col = batch.palette[f.material_index]
        for i, loop in zip(f.vertices, f.loops):
            out[batch.lit].add(batch.points[i], game(corners[loop].vector), col)

base = bytearray()
for a, b, c in hull.faces:
    p, q, r = [hull.verts[i] for i in (a, b, c)]
    n = (q - p).cross(r - p).normalized()
    base.extend(round(occlusion(v, n) * 255) for v in (p, q, r))
records = [len(base)]
for chunk in out:
    records.extend([len(chunk.verts) // 12, len(chunk.indices) // 4])
total = sum(len(o.indices) // 12 for o in out) + len(hull.faces) + len(windows.faces) + 8
print("KEEL: triangles including base:", total, "header fields:", records)
with open(output, "wb") as f:
    f.write(struct.pack("<4s5I", b"SWK1", *records))
    f.write(base + bytes((-len(base)) % 4))
    for chunk in out:
        f.write(chunk.verts)
        f.write(chunk.indices)
