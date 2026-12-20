"""Serial photonic foils for the medical finishing desk.
Blender --background --factory-startup -P tools/ship/formulary.py -- web/art/formulary
"""

import sys
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))

from bench_cycles import box, mat, parts, render, rim, rod, scene, steps, strip
from bench_module import lead, night, pearl
from breakwater import bpy, gilt, silver, steel
from dewglass import light, skins

quartz = mat("Sapphire carrier", (0.015, 0.061, 0.116), 0.64, 0.111)
ceramic = mat("Dental ceramic", (0.856, 0.89, 0.958), 0.292, 0.278)
ink = mat("Optical silver", (0.414, 0.739, 0.947), 0.62, 0.12, 0.54)
edge = mat("Irradiated edge", (0.101, 0.619, 1), 0.163, 0.194, 3.1)
copper = mat("Sealing gold", (0.884, 0.459, 0.154), 0.847, 0.202)


def trace(path, w, pigment):
    curve = bpy.data.curves.new("Engraved signal", type="CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = w
    curve.bevel_resolution = 2
    line = curve.splines.new("POLY")
    line.points.add(len(path) - 1)
    for p, v in zip(line.points, path):
        p.co = (*v, 1)
    obj = bpy.data.objects.new("Flat fibre", curve)
    bpy.context.collection.objects.link(obj)
    curve.materials.append(pigment)
    parts.append(obj)


def label(x, y, z, size, text, material):
    face = bpy.data.curves.new("Chip mark", type="FONT")
    face.body = text
    face.align_x = "CENTER"
    face.align_y = "CENTER"
    face.size = size
    face.space_character = 1.15
    face.extrude = 0.0006
    obj = bpy.data.objects.new("Stencil", face)
    obj.location = (x, y, z)
    face.materials.append(material)
    bpy.context.collection.objects.link(obj)
    parts.append(obj)


def carrier(z, w, h, depth, colour):
    # The sloping shoulders are die cut through the stack.
    verts = []
    w, h = w / 2, h / 2
    for v in [z - depth / 2, z + depth / 2]:
        verts.extend(
            [
                (x, y, v)
                for x, y in [
                    (-w + 0.123, -h),
                    (w - 0.087, -h),
                    (w, -h + 0.086),
                    (w, h - 0.2),
                    (w - 0.197, h),
                    (-w + 0.061, h),
                    (-w, h - 0.06),
                    (-w, -h + 0.12),
                ]
            ]
        )
    mesh = bpy.data.meshes.new("Milled laminate")
    mesh.from_pydata(
        verts,
        [],
        [tuple(reversed(range(8))), tuple(range(8, 16))]
        + [(k, (k + 1) % 8, 8 + (k + 1) % 8, 8 + k) for k in range(8)],
    )
    obj = bpy.data.objects.new("Film", mesh)
    bpy.context.collection.objects.link(obj)
    mesh.materials.append(colour)
    bevel = obj.modifiers.new("Glint", "BEVEL")
    bevel.width = min(depth * 0.33, 0.014)
    bevel.segments = 4
    bevel.harden_normals = True
    obj.modifiers.new("Faces", "WEIGHTED_NORMAL")
    parts.append(obj)


def portrait(k):
    n, g = divmod(k - 8569, 4)
    assert 0 <= n < 8
    tone, glow = skins[n], light[n]
    rng = Random(k)
    metal = (silver, steel, copper, gilt)[g]
    carrier(-0.082, 1.962, 1.287, 0.062, lead)
    carrier(-0.044, 1.98, 1.291, 0.016, edge)
    carrier(-0.017, 1.994, 1.305, 0.04, metal)
    carrier(0.023, 1.955, 1.269, 0.048, night)
    carrier(0.054, 1.834, 1.177, 0.031, quartz)
    for i in range(16):
        x = -0.657 + 0.088 * i
        box((x, -0.611, 0.043), (0.065, 0.092, 0.035), copper)
        if i % 3 != 0:
            trace(
                [(x, -0.573, 0.073), (x, -0.535, 0.073), (x - 0.032, -0.498, 0.073)],
                0.0038,
                ink,
            )
    for s in (-1, 1):
        for j in range(4):
            x = s * 0.931
            y = (j - 1.5) * 0.212
            box(
                (x, y, 0.066),
                (0.101, 0.199, 0.059),
                ceramic if j == 2 or s == 1 else tone,
            )
            box((x, y - 0.021, 0.098), (0.019, 0.122, 0.008), steel)
            box((x, y + 0.055, 0.098), (0.041, 0.009, 0.012), glow)
        for side in (-1, 1):
            x = (0.774 if side == s == 1 else 0.818) * s
            y = 0.496 * side
            rod((x, y, 0.068), 0.045, 0.078, metal, n=8)
            rod((x, y, 0.108), 0.028, 0.006, night, n=16)
            box((x, y, 0.113), (0.009, 0.039, 0.004), silver, (0, 0, 0.61))
    # Sintered read head, central calibration scale and spectral fingerprints.
    cx = -0.26
    for radius, z, tint in [
        (0.483, 0.083, lead),
        (0.462, 0.094, metal),
        (0.444, 0.101, quartz),
        (0.31, 0.114, night),
    ]:
        rod((cx, 0, z), radius, 0.022, tint, n=128)
    rim((cx, 0, 0.122), 0.391, 0.008, glow)
    rim((cx, 0, 0.126), 0.302, 0.0054, ink)
    for j, (a, x, y) in enumerate(steps(60)):
        box(
            (cx + x * 0.419, y * 0.419, 0.118),
            (0.03 if j % 5 == 0 else 0.014, 0.006, 0.008),
            ink if j % 5 else pearl,
            (0, 0, a),
        )
    for j in range(4):
        a = pi * 0.5 * j + 0.05
        trace(
            [
                (cx + 0.344 * cos(a + i * 0.02), 0.344 * sin(a + i * 0.02), 0.129)
                for i in range(73)
            ],
            0.019,
            glow if j <= g else steel,
        )
    for j in range(4):
        curve = []
        for i in range(351):
            a = tau * i / 350
            f = (n % 4) + 3
            r = (
                0.169
                + sin(f * a + 0.088 * j) * (0.048 + j * 0.011)
                + 0.024 * cos((4 + n) * a + g)
            )
            curve.append((cx + cos(a) * r, sin(a) * r, 0.136))
        trace(curve, 0.0032, edge if j == 0 else glow)
    rod((cx, 0, 0.14), 0.054, 0.048, copper, n=8)
    rod((cx, 0, 0.169), 0.043, 0.012, tone, n=32)
    rim((cx, 0, 0.18), 0.029, 0.005, glow)
    for i in range(14):
        y = -0.333 + i * 0.061
        x = 0.313 if i % 3 else 0.359
        trace(
            [
                (x - 0.116, y * 0.9, 0.076),
                (x, y * 0.9, 0.076),
                (0.419, y, 0.076),
                (0.776, y, 0.076),
            ],
            0.0028,
            ink if i % 3 else tone,
        )
    box((0.527, 0.022, 0.102), (0.501, 0.836, 0.061), lead)
    box((0.527, 0.031, 0.144), (0.476, 0.784, 0.037), ceramic)
    label(0.53, 0.324, 0.167, 0.056, "S W    /    R X", night)
    label(0.53, 0.204, 0.167, 0.123, f"{k}", night)
    box((0.527, 0.064, 0.166), (0.456, 0.112, 0.012), tone)
    label(
        0.53,
        0.064,
        0.175,
        0.058,
        ("I", "II", "III", "IV")[g] + "   /   " + f"{n + 1:02d}",
        pearl,
    )
    for i in range(38):
        x = 0.33 + i * 0.0106
        hi = rng.uniform(0.043, 0.123)
        box(
            (x, -0.176 + hi / 2, 0.167),
            (0.004 if rng.random() < 0.6 else 0.009, hi, 0.009),
            night,
        )
    for i in range(4):
        box(
            (0.367 + 0.107 * i, -0.264, 0.165),
            (0.091, 0.054, 0.019),
            glow if i <= g else steel,
        )
    for s in (-1, 1):
        for j in range(4):
            x = -0.549 + j * 0.291
            strip(
                (x, s * 0.54, 0.092),
                (x + 0.237, s * 0.54, 0.092),
                0.012,
                glow if n % 4 == j else silver,
            )
    render(k, (2.61, -5.883, 8.418), 2.507)


if __name__ == "__main__":
    scene.render.resolution_x = 760
    scene.render.resolution_y = 668
    scene.cycles.samples = 38
    for p in bpy.data.materials:
        p.use_fake_user = True
    for idx in map(int, sys.argv[sys.argv.index("--") + 2 :] or range(8569, 8601)):
        portrait(idx)
        bpy.data.orphans_purge(
            do_local_ids=True, do_linked_ids=False, do_recursive=True
        )
