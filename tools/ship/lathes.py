"""Motive, sensor and fire-control components. Blender -b --factory-startup
-P tools/ship/lathes.py -- web/art/mill [stock numbers...]
"""

import sys
from math import cos, pi, sin
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_cycles import box, ice, parts, render, rod, scene, steps, strip
from bench_module import (
    export,
    layer,
    lead,
    mint,
    night,
    orb,
    pipe,
    plate,
    violetblue,
)
from breakwater import (
    align,
    aperture,
    band,
    bpy,
    carbon,
    cobalt,
    copper,
    gilt,
    harbor_shadows,
    indigo,
    navy,
    porcelain,
    sage,
    silver,
    steel,
    sun,
    turned,
)
from mathutils import Matrix
from reclaimer import shoe


def radial(p, t, z=0):
    return (p * cos(t), p * sin(t), z)


def spin(member, theta):
    matrix = Matrix.Rotation(theta, 3, "Z")
    for part in parts[member:]:
        part.location = matrix @ part.location
        part.rotation_euler = (matrix @ part.rotation_euler.to_matrix()).to_euler()


def drop(k, pos, rad, metal, paint, glow):
    with align(pos):
        rod((0, 0, 0), rad, 0.068, metal, n=28)
        band(rad * 0.92, 0.039, 0.038, 0.23 * rad, paint, cuts=20)
        rod((0, 0, 0.039), rad * 0.56, 0.036, glow, n=k)


def impeller(j, skin, trim, glow):
    n = (7, 9, 6, 5)[j]
    with align((0, 0, 0), 0.83):
        layer("输流匣", (0, 0.25, -0.31))
        turned(
            [
                (0.13, -0.703),
                (0.32, -0.703),
                (0.373, -0.56),
                (0.317, -0.41),
                (0.273, -0.252),
                (0.107, -0.26),
            ],
            lead,
            flutes=n,
            depth=0.046,
            twist=0.53,
        )
        for z, r in [(-0.64, 0.387), (-0.556, 0.411), (-0.44, 0.38)]:
            band(r, z, 0.045, 0.063, trim, cuts=n * 3)
        layer("冷却轮毂", (0.15, 0.111, -0.115))
        turned(
            [
                (0.111, -0.31),
                (0.29, -0.303),
                (0.34, -0.086),
                (0.38, 0.076),
                (0.26, 0.133),
                (0.117, 0.11),
            ],
            skin,
            flutes=n,
            depth=0.029,
        )
        band(0.322, -0.082, 0.091, 0.033, glow)
        for t, x, y in steps(n):
            turned(
                [
                    (0.335, -0.423),
                    (0.428, -0.311),
                    (0.358, -0.047),
                    (0.378, 0.083),
                    (0.323, 0.098),
                    (0.302, -0.26),
                ],
                skin,
                start=t,
                sweep=3.7 / n,
                twist=0.43,
            )
            strip(
                (x * 0.45, y * 0.45, -0.462),
                (x * 0.392, y * 0.392, -0.243),
                0.037,
                trim,
            )
        layer("扩张喷管", (0, -0.145, 0.112))
        radius = (0.479, 0.414, 0.538, 0.563)[j]
        turned(
            [
                (0.158, 0.022),
                (0.296, 0.021),
                (0.336, 0.239),
                (radius, 0.528),
                (radius, 0.648),
                (radius - 0.031, 0.662),
                (0.131, 0.185),
            ],
            steel,
            cuts=88,
        )
        band(radius + 0.006, 0.61, 0.083, 0.052, trim)
        band(0.305, 0.211, 0.073, 0.045, glow)
        rod((0, 0, 0.136), 0.136, 0.075, glow)
        layer("矢量叶片", (0.026, -0.24, 0.333))
        for t, x, y in steps(n):
            turned(
                [
                    (0.33, 0.129),
                    (0.374, 0.227),
                    (radius + 0.047, 0.577),
                    (radius + 0.035, 0.688),
                    (radius + 0.008, 0.701),
                    (0.287, 0.21),
                ],
                skin,
                start=t,
                sweep=4.52 / n,
                segments=7,
                twist=0.38 + (0.34 if j == 3 else 0),
            )
            turned(
                [
                    (0.396, 0.545),
                    (radius - 0.051, 0.695),
                    (radius - 0.089, 0.669),
                    (0.267, 0.43),
                ],
                trim,
                start=t + 0.067,
                sweep=0.147,
                segments=5,
            )
    return (4.759, -7.1, 3.91)


def sensor(j, skin, trim, glow):
    n = (3, 4, 5, 6)[j]
    layer("基线陀螺", (0, 0, -0.352))
    rod((0, 0, -0.385), 0.369, 0.18, lead, n=n * 3)
    band(0.395, -0.337, 0.051, 0.057, trim)
    for a, x, y in steps(n):
        strip(radial(0.32, a, -0.38), radial(0.513, a, -0.112), 0.104, steel)
        drop(8, radial(0.541, a, -0.115), 0.096, trim, skin, glow)
    layer("相控反射面", (0, 0, -0.146))
    for a, x, y in steps(2 * n):
        turned(
            [
                (0.116, -0.22),
                (0.32, -0.21),
                (0.559, -0.11),
                (0.713, 0.086),
                (0.694, 0.121),
                (0.481, 0.004),
                (0.114, -0.13),
            ],
            skin,
            start=a,
            sweep=2.95 / n,
            segments=9,
            twist=0.184,
        )
        turned(
            [
                (0.156, -0.15),
                (0.469, -0.028),
                (0.58, 0.071),
                (0.514, 0.058),
                (0.197, -0.078),
            ],
            trim,
            start=a + 0.023,
            sweep=1.1 / n,
            segments=7,
            twist=0.184,
        )
    band(0.713, 0.077, 0.026, 0.027, trim)
    layer("中心馈源", (-0.091, 0, 0.2))
    rod((0, 0, 0.069), 0.082, 0.501, lead, n=18)
    for i in range(n):
        band(0.166 - i * 0.016, -0.044 + i * 0.056, 0.041, 0.039, trim)
    orb((0, 0, 0.29), (0.141, 0.141, 0.184), glow)
    layer("分集阵元", (0.133, 0, 0.33))
    for a, x, y in steps(n):
        strip(radial(0.49, a, 0.012), radial(0.318, a, 0.354), 0.049, silver)
        drop(n + 4, radial(0.326, a, 0.36), 0.087, trim, skin, glow)
        pipe(
            [radial(0.2, a, 0.264), radial(0.32, a, 0.287), radial(0.433, a, 0.006)],
            0.016,
            copper,
        )
    return (3.873, -5.55, 3.837)


def die(j, skin, trim, glow):
    w, l = (0.493, 0.698) if j in (0, 3) else (0.612, 0.505)
    layer("封装基座", (-0.02, -0.125, -0.275))
    for i in range(3):
        plate(
            (0, 0, -0.146 + 0.052 * i),
            shoe(w - 0.015 * i, l, 0.061 + j * 0.039),
            0.062,
            [lead, silver, skin][i],
            0.009,
        )
    for side in [-1, 1]:
        for i in range(11):
            y = l * (i - 5) * 0.14
            box((side * (w - 0.025), y, -0.093), (0.102, 0.039, 0.05), gilt, edge=0.005)
    layer("总线焊盘", (0.15, 0.02, -0.085))
    for side in [-1, 1]:
        for i in range(7):
            x = 0.069 * (i - 3)
            y = l * side
            box((x, 0.892 * y, 0.007), (0.043, 0.112, 0.032), trim, edge=0.009)
            strip((x, 0.822 * y, 0.017), (x * 0.842, 0.4 * y, 0.017), 0.012, copper)
    for i, a in enumerate((-0.4, 0.4)):
        for y in (-0.21, -0.07, 0.07, 0.21):
            box((a, y, 0.051), (0.094, 0.116, 0.116), night, edge=0.019)
            box(
                (a, y, 0.108),
                (0.024, 0.091, 0.017),
                glow if (y > 0) == bool(i) else trim,
            )
    layer("运算基片", (-0.13, 0.02, 0.131))
    plate((0, 0, 0.063), shoe(0.331, 0.319, 0.049), 0.097, trim, 0.015)
    m = (2, 1, 3, 4)[j]
    for q in range(m):
        x = (q - (m - 1) / 2) * 0.53 / m
        box((x, 0, 0.151), (0.49 / m, 0.48, 0.122), night)
        for i in range(5):
            box(
                (x, (i - 2) * 0.071, 0.218),
                (0.374 / m, 0.038, 0.014),
                glow if (q + i) % 4 == 0 else skin,
                edge=0.003,
            )
    layer("导热冠", (0.11, 0.08, 0.315))
    for side in [-1, 1]:
        box((0, 0.318 * side, 0.197), (0.622, 0.061, 0.216), silver)
        box((0, 0.331 * side, 0.276), (0.543, 0.032, 0.094), trim)
    for u in range(3 + j):
        x = 0.46 * (u / (2 + j) - 0.5)
        box(
            (x, 0, 0.337 if j == 2 else 0.306),
            (0.054, 0.742, 0.055),
            skin if u % 2 else steel,
        )
    return (-3.25, -5.21, 5.56)


def skinplate(j, skin, trim, glow):
    # Alternating scarf joints, studs, and a folded edge protect the laminates.
    n = 3 + j
    for k in range(3):
        layer(
            ("耗能蒙皮", "夹层蜂巢", "迎击外板")[k],
            (0.056 * k, 0.077 * k, 0.248 * (k - 1)),
        )
        z = (k - 1) * 0.18
        plate((0, 0, z), shoe(0.588, 0.635, 0.15), 0.117, [steel, trim, lead][k], 0.019)
        for side in (-1, 1):
            for i in range(n):
                y = 0.833 * ((i + 0.5) / n - 0.5)
                box(
                    (0.582 * side, y, z + 0.003),
                    (0.075, 0.64 / n, 0.072),
                    skin if k != 1 else steel,
                    edge=0.013,
                )
        if k != 2:
            continue
        for side in [-1, 1]:
            for i in range(n):
                y = (i - (n - 1) * 0.5) * 0.95 / n
                box(
                    (0.263 * side, y, 0.266),
                    (0.52, 0.871 / n, 0.124),
                    skin,
                    (0, -0.081 * side, 0.09 * side * (-1) ** j),
                    edge=0.027,
                )
            for y in (-0.487, 0.487):
                drop(6, (0.453 * side, y, 0.261), 0.075, silver, lead, trim)
        box((0, 0.015, 0.269), (0.045, 1.186, 0.133), trim)
        for i in range(n):
            box((0, 0.78 * (i / (n - 1) - 0.5), 0.338), (0.043, 0.064, 0.012), glow)
    return (4.27, -6.58, 3.96)


def core(j, skin, trim, glow):
    n = 5 + j
    layer("约束底盘", (0, 0, -0.302))
    rod((0, 0, -0.418), 0.502, 0.152, lead, n=n * 2)
    for r, z, c in [
        (0.475, -0.347, trim),
        (0.413, -0.286, skin),
        (0.338, -0.226, glow),
    ]:
        band(r, z, 0.081, 0.084, c)
    layer("反应腔", (0, 0, 0.092))
    orb((0, 0, 0.057), (0.31, 0.31, 0.421), glow, resolution=4)
    for a, x, y in steps(n):
        turned(
            [
                (0.28, -0.3),
                (0.452, -0.209),
                (0.586, 0.018),
                (0.571, 0.209),
                (0.28, 0.466),
                (0.215, 0.363),
                (0.394, 0.146),
                (0.422, 0.063),
            ],
            skin,
            start=a,
            sweep=3.82 / n,
            twist=j * 0.316,
            segments=8,
        )
        turned(
            [
                (0.452, -0.197),
                (0.598, 0.021),
                (0.581, 0.215),
                (0.278, 0.481),
                (0.379, 0.26),
            ],
            trim,
            start=a + 0.127,
            sweep=0.083,
            twist=j * 0.316,
            segments=4,
        )
    layer("冷却管汇", (-0.271, 0.014, 0.044))
    for a, x, y in steps(n, 2.56 / n):
        pipe(
            [
                radial(0.47, a, -0.317),
                radial(0.574, a, -0.093),
                radial(0.559, a + 0.046, 0.258),
                radial(0.31, a, 0.425),
            ],
            0.027,
            copper,
        )
        rod((x * 0.512, y * 0.512, -0.28), 0.049, 0.176, silver, n=10)
    layer("点火顶盖", (0, 0, 0.35))
    for r, z, c in [
        (0.291, 0.431, lead),
        (0.319, 0.459, trim),
        (0.253, 0.49, skin),
        (0.184, 0.508, steel),
    ]:
        band(r, z, 0.092, 0.081, c, cuts=n * 2)
    rod((0, 0, 0.458), 0.116, 0.159, glow, n=n)
    return (-3.42, -6.42, 3.075)


def bank(j, skin, trim, glow):
    n = (3, 6, 4, 8)[j]
    layer("高压母排", (0, -0.066, -0.318))
    rod((0, 0, -0.45), 0.572, 0.134, lead, n=2 * n)
    band(0.575, -0.439, 0.047, 0.018, trim, cuts=2 * n)
    rod((0, 0, 0.01), 0.161, 0.862, steel, n=24)
    for k in range(10):
        band(0.188, 0.063 * k - 0.335, 0.039, 0.052, skin)
    layer("储能单元", (-0.067, 0.069, -0.119))
    for a, x, y in steps(n):
        r = 0.257 if n < 5 else 0.126
        d = 0.381 if n < 5 else 0.413
        with align((d * x, d * y, 0)):
            rod((0, 0, -0.004), r, 0.753, skin, n=28)
            for z in (-0.337, -0.262, 0.251, 0.338):
                band(r + 0.019, z, 0.047, 0.042, trim)
            band(r + 0.004, 0.107, 0.051, 0.029, glow)
            rod((0, 0, 0.408), r * 0.75, 0.089, lead, n=12)
            rod((0, 0, 0.467), r * 0.384, 0.071, trim, n=8)
    layer("跨接片", (0.141, 0.016, 0.179))
    for a, x, y in steps(n):
        strip(
            (0.122 * x, 0.122 * y, 0.478), (0.402 * x, 0.402 * y, 0.478), 0.039, copper
        )
    drop(6, (0, 0, 0.512), 0.2, skin, trim, glow)
    return (4.56, -7.04, 4.353)


def screen(j, skin, trim, glow):
    n = (3, 4, 5, 6)[j]
    layer("阵面承架", (0, 0, -0.32))
    rod((0, 0, -0.386), 0.31, 0.191, steel, n=12)
    for z in (-0.31, -0.17, -0.098):
        band(0.336, z, 0.058, 0.06, trim)
    rod((0, 0, -0.144), 0.271, 0.301, lead)
    layer("极化球", (0, 0, 0.167))
    orb((0, 0, 0.091), (0.284, 0.284, 0.324), glow, 4)
    band(0.294, 0.044, 0.037, 0.055, copper)
    layer("聚束花瓣", (0.097, 0, 0.048))
    for a, x, y in steps(n):
        strip(radial(0.258, a, -0.271), radial(0.479, a, -0.159), 0.071, lead)
        turned(
            [
                (0.212, -0.204),
                (0.431, -0.211),
                (0.592, -0.102),
                (0.687, 0.109),
                (0.478, 0.478),
                (0.473, 0.368),
                (0.541, 0.079),
                (0.279, -0.067),
            ],
            skin,
            start=a - 1.83 / n,
            sweep=3.66 / n,
            twist=0.221 * j,
        )
        turned(
            [
                (0.431, -0.171),
                (0.593, -0.118),
                (0.7, 0.113),
                (0.472, 0.485),
                (0.536, 0.226),
            ],
            trim,
            start=a - 0.027,
            sweep=0.087,
            twist=0.221 * j,
            segments=5,
        )
    layer("外部屏障", (-0.114, -0.023, 0.313))
    for a, x, y in steps(n):
        band(0.566, 0.342, 0.091, 0.052, steel, start=a - 1.789 / n, sweep=3.646 / n)
        band(0.579, 0.331, 0.016, 0.042, glow, start=a - 1.441 / n, sweep=2.88 / n)
    return (4.04, -6.252, 3.758)


def barrel(j, skin, trim, glow):
    with align((0, 0, 0), 0.959):
        layer("固定鞍座", (0, 0.168, -0.252))
        rod((0, 0, -0.503), 0.315, 0.302, lead, n=12)
        band(0.337, -0.606, 0.066, 0.071, trim, cuts=12)
        for i in range(6):
            band(0.349 + 0.012 * (i % 2), -0.435 + 0.063 * i, 0.046, 0.079, steel)
        layer("击发单元", (-0.078, 0, 0.025))
        rod((0, 0, 0.05), 0.174, 0.777, night, n=28)
        for k in range(10):
            band(0.197, 0.076 * k - 0.242, 0.056, 0.046, trim if k % 4 else glow)
        if j == 1:
            orb((0, 0, 0.617), (0.294, 0.294, 0.192), glow, 4)
        else:
            rod((0, 0, 0.469), 0.101, 0.496, glow, n=20)
        layer("外置回路", (0.17, -0.131, 0.042))
        n = (4, 7, 2, 3)[j]
        for a, x, y in steps(n):
            sweep = (4.006 if n != 2 else 2.497) / n
            turned(
                [
                    (0.234, -0.32),
                    (0.396, -0.223),
                    (0.42, 0.207),
                    (0.372, 0.57),
                    (0.342, 0.691),
                    (0.249, 0.661),
                    (0.242, 0.303),
                ],
                skin,
                start=a - sweep / 2,
                sweep=sweep,
                segments=7,
                twist=0.53 if not j else 0,
            )
            if j == 0:
                pipe(
                    [
                        radial(0.361, a - 0.156, -0.231),
                        radial(0.445, a, 0.062),
                        radial(0.392, a + 0.269, 0.578),
                    ],
                    0.018,
                    copper,
                )
            else:
                strip(radial(0.413, a, -0.165), radial(0.433, a, 0.187), 0.057, trim)
                strip(radial(0.433, a, 0.183), radial(0.344, a, 0.608), 0.043, silver)
            if j == 2:
                box((x * 0.297, y * 0.297, 0.354), (0.148, 0.169, 1.177), lead)
                box((x * 0.297, y * 0.297, 0.873), (0.18, 0.194, 0.082), trim)
        layer("限位圈", (0, -0.288, 0.267))
        if j == 2:
            for s in (-1, 1):
                box((0.317 * s, 0, 0.724), (0.072, 0.267, 0.226), trim)
                box((0.343 * s, 0, 0.728), (0.041, 0.091, 0.207), glow)
        else:
            band(0.37, 0.599, 0.061, 0.076, trim, cuts=n * 4)
            band(0.312, 0.723, 0.036, 0.032, trim if j == 1 else glow)
            if j == 3:
                band(0.281, 0.677, 0.175, 0.06, carbon, cuts=6)
    return (4.42, -6.742, 3.534)


def oscillator(j, skin, trim, glow):
    n = (4, 3, 5, 7)[j]
    layer("壳架", (0, 0.028, -0.264))
    for d in (-1, 1):
        rod((0.399 * d, 0, 0), 0.367, 0.157, skin, (0, pi / 2, 0), n=24)
        rod((0.473 * d, 0, 0), 0.285, 0.136, trim, (0, pi / 2, 0), n=n * 2)
        rod((0.523 * d, 0, 0), 0.247, 0.091, lead, (0, pi / 2, 0), n=40)
        rod((0.568 * d, 0, 0), 0.177, 0.066, glow, (0, pi / 2, 0), n=16)
    strip((-0.465, 0, -0.299), (0.465, 0, -0.299), 0.226, steel)
    layer("振荡电极", (-0.103, 0.031, 0.11))
    rod((0, 0, 0), 0.172, 0.954, glow, (0, pi / 2, 0), n=48)
    for a, c, s in steps(n):
        x, y = 0.311 * c, 0.311 * s
        rod((0, x, y), 0.046, 0.704, copper, (0, pi / 2, 0))
        for k in [-0.161, 0.161]:
            rod((k, x, y), 0.077, 0.113, skin, (0, pi / 2, 0))
    layer("偏转环", (0.096, -0.025, 0.338))
    for a in range(n):
        base = len(parts)
        with align((0, 0, 0), pi / 2):
            x = 0.514 * (a / (n - 1) - 0.5)
            r = 0.462 + 0.079 * cos(2 * pi * a / n)
            band(r, x, 0.067, 0.097, trim if a % 2 else skin, cuts=(16, 40, 20, 24)[j])
            band(r + 0.012, x, 0.021, 0.028, glow)
        spin(base, pi / 2)
    return (6.24, -4.97, 3.872)


def rescue(j, k):
    paint = (porcelain, cobalt, sage)[j]
    lamp = (sun, ice, mint)[j]
    layer("分选座", (-0.116, -0.07, -0.311))
    plate((0, 0, -0.262), shoe(0.511, 0.628, 0.124), 0.147, lead, 0.029)
    for x in (-0.402, 0.402):
        box((x, 0, -0.147), (0.16, 1.151, 0.216), paint)
        for y in (-0.421, 0.421):
            drop(6, (x, y, -0.021), 0.072, copper, steel, night)
    layer("拆卸件", (-0.071, 0.055, 0.125))
    if k == 0:
        mbr = len(parts)
        with align((0, 0, 0.028), 0.216):
            plate((0, 0, 0), shoe(0.317, 0.461, 0.079), 0.093, carbon)
            for a in range(1 + j):
                box((0, 0.375 * (a - j * 0.5), 0.087), (0.352, 0.257, 0.101), paint)
                for s in (-1, 1):
                    for t in range(4):
                        box(
                            (
                                s * 0.244,
                                0.375 * (a - j * 0.5) + 0.064 * (t - 1.5),
                                0.079,
                            ),
                            (0.144, 0.03, 0.072),
                            gilt,
                        )
        spin(mbr, 0.176)
    elif k == 1:
        for a in range(4 + j):
            mbr = len(parts)
            plate(
                (0, 0, a * 0.059 - 0.087),
                shoe(0.307, 0.512, 0.075),
                0.059,
                steel if a % 2 else paint,
                0.011,
            )
            spin(mbr, 0.051 * (a - 1))
        for i in range(3):
            strip(
                (-0.271, -0.19 + i * 0.17, 0.25),
                (0.207, -0.108 + i * 0.17, 0.25),
                0.039,
                copper,
            )
    else:
        for i in range(j + 3):
            x = 0.128 * (i - 1 - j / 2)
            pipe(
                [
                    (x, -0.541, -0.137),
                    (x, -0.5, 0.032),
                    (x, 0.111, 0.268),
                    (x, 0.462, 0.124),
                    (x + 0.027, 0.592, 0.221),
                ],
                0.051,
                paint if i % 2 else copper,
            )
            rod((x, -0.524, 0.02), 0.068, 0.13, gilt, (pi / 2 + 0.23, 0, 0), n=12)
    layer("检验带", (0.117, -0.067, 0.304))
    for x in (-0.333, 0.333):
        strip((x, 0.217, -0.049), (x, 0.223, 0.294), 0.072, silver)
    box((0, 0.2, 0.317), (0.809, 0.16, 0.102), silver)
    for i in range(6):
        box(
            (0.094 * (i - 2.5), 0.201, 0.376),
            (0.048, 0.111, 0.023),
            lamp if i <= j else lead,
            edge=0.005,
        )
    return (3.823, -6.15, 4.863)


def folio():
    layer("签约机", (0.036, -0.041, -0.225))
    plate((0, 0, -0.163), shoe(0.482, 0.697, 0.089), 0.176, navy)
    plate((0, 0, -0.071), shoe(0.45, 0.654, 0.111), 0.042, gilt)
    layer("电子书册", (-0.061, 0.08, 0.084))
    plate((0, 0, -0.007), shoe(0.443, 0.63, 0.087), 0.077, porcelain)
    plate((0, 0.074, 0.06), shoe(0.394, 0.498, 0.063), 0.069, night)
    for i in range(8):
        box(
            (-0.084 + 0.032 * (i % 3), -0.342 + i * 0.036, 0.109),
            (0.406 + 0.066 * (i % 3), 0.009, 0.015),
            ice if i in (2, 3, 7) else steel,
            edge=0.002,
        )
    for i in range(7):
        u = i * 0.751
        for side in (-1, 1):
            orb(
                (
                    side * 0.143 * sin(u),
                    0.015 + 0.079 * i,
                    0.194 + side * 0.07 * cos(u),
                ),
                (0.043, 0.043, 0.043),
                ice if side == 1 else sun,
                2,
            )
        strip(
            (-0.143 * sin(u), 0.015 + 0.079 * i, 0.194 - 0.07 * cos(u)),
            (0.143 * sin(u), 0.015 + 0.079 * i, 0.194 + 0.07 * cos(u)),
            0.017,
            silver,
        )
    layer("认证笔", (0.197, -0.159, 0.262))
    rod((0, -0.534, 0.129), 0.057, 0.764, gilt, (0, pi / 2, 0), n=20)
    rod((0.256, -0.534, 0.129), 0.07, 0.14, indigo, (0, pi / 2, 0), n=28)
    return (3.44, -5.12, 5.21)


def cast(idx):
    assert 8419 <= idx <= 8464
    n = idx - 8419
    j = n % 4
    if n < 36:
        fn = (impeller, sensor, die, skinplate, core, bank, screen, barrel, oscillator)[
            n // 4
        ]
        eye = fn(
            j,
            (sage, porcelain, indigo, cobalt)[j],
            (copper, gilt, silver, gilt)[j],
            (mint, ice, violetblue, sun)[j],
        )
    elif n < 45:
        k = n - 36
        eye = rescue(k // 3, k % 3)
    else:
        eye = folio()
    export(idx, eye, (4.53, -6.57, 4.48), base=10000, occlusion=harbor_shadows())
    render(idx, eye, aperture(eye))


if __name__ == "__main__":
    for p in bpy.data.materials:
        p.use_fake_user = True
    scene.cycles.samples = 40
    for idx in map(int, sys.argv[sys.argv.index("--") + 2 :] or range(8419, 8465)):
        cast(idx)
        bpy.data.orphans_purge(
            do_local_ids=True, do_linked_ids=False, do_recursive=True
        )
