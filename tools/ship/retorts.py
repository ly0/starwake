"""Bench models of assay blanks, sealed phials and optical recipe wheels.
Blender --background --factory-startup -P tools/ship/retorts.py -- web/art/mill
"""

import json
import sys
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_cycles import box, mat, render, rim, rod, scene, steps
from bench_module import export, layer, lead, night, orb, pipe
from breakwater import (
    align,
    aperture,
    band,
    bpy,
    copper,
    gilt,
    harbor_shadows,
    indigo,
    navy,
    porcelain,
    silver,
    steel,
    turned,
)
from dewglass import dusk, light, skins

works = json.loads(
    (Path(__file__).parents[2] / "internal/sim/territory.json").read_bytes()
)["articles"]
brass = mat("Assay brass", (0.61, 0.414, 0.208), 0.832, 0.218)
glaze = mat("Kiln glaze", (0.911, 0.889, 0.795), 0.083, 0.351)
ore = mat("Basalt", (0.065, 0.071, 0.097), 0.231, 0.645)
salt = mat("Calcite", (0.663, 0.718, 0.692), 0.058, 0.431)
glass = mat("Smoked glass", (0.023, 0.05, 0.093), 0.44, 0.091)
steelblue = mat("Mill silver", (0.473, 0.591, 0.628), 0.786, 0.241)


def breakrock(k, tint, weight):
    # Fracture each exposed face independently while keeping the mesh closed.
    rng = Random(k)
    for j in range(14):
        a = tau * j / 14 + rng.random() * 0.17
        r = 0.203 + 0.285 * rng.random() if j >= 2 else 0.137
        size = 0.126 + (0.204 if j < 2 else 0.136) * rng.random()
        outline = (size, size * 0.772, size * (1.28 if weight else 1.82))
        p = (r * cos(a), r * sin(a), -0.18 + rng.random() * 0.176)
        rock = orb(
            p,
            outline,
            rng.choice((weight, tint, ore, weight))
            if weight
            else rng.choice((salt, tint, tint)),
            2,
        )
        if not rock:
            rock = bpy.context.object
        for v in rock.data.vertices:
            v.co *= 0.761 + 0.398 * rng.random()
        for face in rock.data.polygons:
            face.use_smooth = False
        rock.rotation_euler = (rng.random() * 0.6 - 0.3, rng.random() * 0.6 - 0.3, a)


def ingot(n, tint, glow, rough=False):
    metal = brass if rough else steelblue
    layer("封样托盘", (0, 0, -0.315))
    turned(
        [
            (0.01, -0.515),
            (0.593, -0.515),
            (0.708, -0.39),
            (0.719, -0.34),
            (0.698, -0.319),
            (0.561, -0.352),
            (0.01, -0.35),
        ],
        lead,
        flutes=16,
        depth=0.011,
    )
    band(0.698, -0.409, 0.072, 0.051, metal)
    rod((0, 0, -0.302), 0.644, 0.087, night)
    layer("熔析炉坯" if rough else "析出晶相", (0, 0, 0.316))
    if rough or n % 4 == 0:
        breakrock(n + 255, tint, dusk if rough else None)
    elif n % 4 == 1:
        for a, x, y in steps(6):
            with align((0.365 * x, 0.365 * y, -0.041)):
                rod((0, 0, 0), 0.199, 0.496, tint, n=6)
                rod((0, 0, 0.209), 0.159, 0.042, metal, n=6)
                rod((0, 0, 0.231), 0.113, 0.025, glow, n=6)
        rod((0, 0, 0.009), 0.226, 0.561, steelblue, n=6)
    elif n % 4 == 2:
        for i in range(7):
            rod(
                (0, 0, -0.212 + 0.084 * i),
                0.512 - 0.042 * cos(i * 0.54),
                0.084,
                tint if i % 2 == 0 else metal,
                (0, 0, i * 0.165),
                n=7,
            )
        band(0.248, 0.305, 0.053, 0.045, metal)
    else:
        orb((0, 0, 0.05), (0.523, 0.523, 0.307), tint, 4)
        for i in range(3):
            rim(
                (0, 0, 0.057),
                0.542 - 0.016 * i,
                0.017,
                metal,
                (i * 0.481, 0.164, i * 0.2),
            )
    layer("样签和钳环", (0.18, -0.19, 0.215))
    band(0.692, -0.267, 0.121, 0.077, metal, flutes=12, depth=0.012)
    band(0.704, -0.312, 0.035, 0.05, tint)
    for a, x, y in steps(3 + n % 3):
        box(
            (0.651 * x, 0.651 * y, -0.201),
            (0.134, 0.169, 0.158),
            porcelain if not rough else navy,
            (0, 0, a),
        )
        box((0.713 * x, 0.713 * y, -0.193), (0.024, 0.117, 0.045), glow, (0, 0, a))
    for i in range((n % 8) + 1):
        box(((i - n % 8 * 0.5) * 0.059, -0.704, -0.305), (0.031, 0.037, 0.122), gilt)
    return (2.55, -6.01, 4.725)


def tincture(n, tint, glow, grade):
    metal = (silver, brass, copper, gilt)[grade]
    layer("保温肘座", (0, -0.139, -0.284))
    r = 0.29 + 0.015 * grade
    rod((0, 0, -0.58), r + 0.06, 0.186, lead, n=12)
    band(r + 0.044, -0.504, 0.132, 0.088, metal, flutes=12, depth=0.014)
    band(r + 0.052, -0.523, 0.019, 0.034, glow)
    for a, x, y in steps(3, -0.6):
        pipe(
            [
                ((r + 0.018) * x, (r + 0.018) * y, -0.54),
                ((r + 0.07) * x, (r + 0.07) * y, -0.29),
                ((r + 0.07) * x, (r + 0.07) * y, 0.129),
                (0.207 * x, 0.207 * y, 0.43),
            ],
            0.021,
            metal,
        )
    layer("定量安瓿", (0, 0, 0.07))
    turned(
        [
            (0.009, -0.462),
            (r - 0.02, -0.462),
            (r, -0.427),
            (r, 0.11),
            (r - 0.013, 0.213),
            (0.214, 0.325),
            (0.153, 0.407),
            (0.151, 0.5),
            (0.009, 0.5),
        ],
        tint,
    )
    for j in range(grade + 1):
        band(r + 0.006, -0.358 + 0.053 * j, 0.017, 0.02, glow)
    band(r + 0.007, 0.046, 0.089, 0.025, glass)
    for a, x, y in steps(n % 8 + 3):
        box(
            ((r + 0.013) * x, (r + 0.013) * y, 0.051),
            (0.014, 0.04, 0.062),
            steelblue,
            (0, 0, a),
        )
    layer("剂量封帽", (0, 0.179, 0.27))
    rod((0, 0, 0.52), 0.205, 0.235, steel, n=12)
    band(0.257, 0.491, 0.125, 0.13, metal, flutes=18, depth=0.025)
    band(0.222, 0.587, 0.088, 0.11, glaze)
    rod((0, 0, 0.636), 0.161, 0.021, tint)
    band(0.114, 0.649, 0.026, 0.017, glow)
    return (4.651, -6.21, 3.11)


def wheel(k, t):
    # Rim color denotes service. The engraving inside denotes input streams
    # and individual batch level, the little brass pins are a serial pattern.
    item = works[t - 5000]
    sheet = item["fabrication"]
    n = len(sheet["inputs"])
    grade = sheet["skills"][0][1]
    idx = ["alloy", "polymer", "serum"].index(sheet["service"])
    metal = (brass, silver, copper)[idx]
    glaze0 = (dusk, porcelain, indigo)[idx]
    hue = (0, 8, 9)[idx]
    tint, glow = skins[hue], light[hue]
    layer("压印轮座", (0, -0.136, -0.32))
    rod((0, 0, -0.122), 0.695, 0.169, lead, n=48)
    band(0.769, -0.083, 0.153, 0.106, glaze0, flutes=36, depth=0.014)
    band(0.745, -0.156, 0.036, 0.045, metal)
    band(0.75, -0.034, 0.026, 0.074, metal)
    for a, x, y in steps(4, pi / 4):
        box((0.71 * x, 0.71 * y, -0.055), (0.132, 0.282, 0.181), metal, (0, 0, a))
        box((0.715 * x, 0.715 * y, 0.041), (0.069, 0.194, 0.021), night, (0, 0, a))
        box((0.715 * x, 0.715 * y, 0.053), (0.038, 0.139, 0.016), glow, (0, 0, a))
    layer("光刻料路", (0, 0, 0.052))
    rod((0, 0, -0.008), 0.662, 0.052, glass)
    for radius in (0.294, 0.561, 0.618):
        band(radius, 0.029, 0.013, 0.012, metal)
    for a, x, y in steps(n, 0.57 + k % 4 * pi / 12):
        end = 0.426
        box((0.29 * x, 0.29 * y, 0.041), (0.332, 0.035, 0.022), glow, (0, 0, a))
        rod((end * x, end * y, 0.062), 0.131, 0.073, metal, n=32)
        rod((end * x, end * y, 0.102), 0.1, 0.021, lead)
        rod((end * x, end * y, 0.122), 0.066, 0.023, skins[(k + grade) % 17], n=8)
    for i, (a, x, y) in enumerate(steps(14)):
        if (k - 8603) & (1 << (i % 7)):
            box(
                (0.589 * x, 0.589 * y, 0.037),
                (0.039, 0.089, 0.018),
                light[(k + grade) % 17],
                (0, 0, a),
            )
    layer("配方封印", (0, 0.19, 0.313))
    rod((0, 0, 0.079), 0.221, 0.128, glaze0, n=9)
    band(0.201, 0.137, 0.045, 0.071, metal)
    rod((0, 0, 0.161), 0.146, 0.042, tint, n=5 + grade)
    for a, x, y in steps(grade):
        rod((0.084 * x, 0.084 * y, 0.185), 0.024, 0.018, glow, n=9)
    return (2.429, -4.081, 5.479)


def isosphere(j):
    # Three independent cage axes interlock around a nested octahedron.
    color, glow = skins[13 + j], light[13 + j]
    layer("等相内核", (0, 0, 0.34))
    orb((0, 0, 0), (0.235,) * 3, glow, 3)
    for a, x, y in steps(3 + j):
        pipe([(0, 0, -0.45), (0.411 * x, 0.411 * y, 0), (0, 0, 0.45)], 0.028, color)
    layer("沉积网", (0.301, -0.288, 0))
    for a, x, y in steps(6 + j):
        p = [
            (0.518 * sin(b) * x, 0.518 * sin(b) * y, 0.518 * cos(b))
            for b in (pi * i / 20 for i in range(21))
        ]
        pipe(p, 0.018, silver)
        orb(p[10], (0.094,) * 3, color, 2)
    layer("约束环", (-0.3, 0.23, 0.24))
    for m in range(3):
        rim(
            (0, 0, 0),
            0.596 + m * 0.085,
            0.043,
            (steelblue, brass, dusk)[m],
            (0.422 + m * 0.922, pi * j / 4, 0.53 * m),
        )
        rim(
            (0, 0, 0),
            0.596 + m * 0.085,
            0.014,
            glow,
            (0.521 + m * 0.922, pi * j / 4, 0.53 * m),
        )
    return (3.598, -5.947, 4.581)


def condenser(j):
    grade = (1, 3, 4, 6, 7, 2)[j]
    n = 4 + j
    color, glow = skins[grade], light[grade]
    layer("沉积台", (0, 0, -0.316))
    turned(
        [
            (0.064, -0.574),
            (0.493, -0.574),
            (0.626, -0.407),
            (0.621, -0.318),
            (0.279, -0.291),
            (0.094, -0.333),
        ],
        lead,
        flutes=18,
        depth=0.032,
    )
    band(0.612, -0.387, 0.065, 0.052, brass)
    band(0.462, -0.302, 0.118, 0.181, steelblue)
    layer("分子交换腔", (0, 0, 0.104))
    rod((0, 0, 0.037), 0.302, 0.741, glass, n=16)
    for i in range(7):
        rim((0, 0, 0.083 * i - 0.205), 0.311, 0.023, glow)
    band(0.36, 0.332, 0.101, 0.081, night)
    band(0.413, 0.393, 0.053, 0.152, brass)
    for a, x, y in steps(n):
        pipe(
            [
                (0.503 * x, 0.503 * y, -0.329),
                (0.536 * x, 0.536 * y, -0.125),
                (0.443 * x, 0.443 * y, 0.345),
                (0.236 * x, 0.236 * y, 0.516),
            ],
            0.046,
            steelblue,
        )
        orb((0.51 * x, 0.51 * y, -0.173), (0.092, 0.092, 0.138), color)
    layer("精馏阀罩", (0, 0.15, 0.32))
    band(0.309, 0.49, 0.133, 0.153, color, flutes=n, depth=0.03)
    rod((0, 0, 0.563), 0.244, 0.065, lead, n=10)
    rim((0, 0, 0.598), 0.168, 0.021, glow)
    return (4.48, -6.914, 4.11)


def cast(k):
    assert 8519 <= k <= 8714
    n = k - 8519
    if k >= 8604:
        eye = wheel(k, works[k - 5000]["stats"]["reaction"])
    elif 8601 <= k < 8604:
        eye = isosphere(k - 8601)
    elif 8522 <= k < 8528:
        eye = condenser(k - 8522)
    elif 8569 <= k < 8601 or k <= 8521:
        j, grade = divmod(k - 8569, 4) if k >= 8569 else (n + 10, 0)
        with align((0, 0, 0), -0.576):
            eye = tincture(j, skins[j], light[j], grade)
    else:
        eye = ingot(n, skins[n % 17], light[n % 17], 8552 <= k < 8569)
    export(k, eye, (4.41, -6.57, 4.073), base=10000, occlusion=harbor_shadows())
    render(k, eye, aperture(eye))


if __name__ == "__main__":
    for p in bpy.data.materials:
        p.use_fake_user = True
    scene.cycles.samples = 35
    for idx in map(int, sys.argv[sys.argv.index("--") + 2 :] or range(8519, 8715)):
        cast(idx)
        bpy.data.orphans_purge(
            do_local_ids=True, do_linked_ids=False, do_recursive=True
        )
