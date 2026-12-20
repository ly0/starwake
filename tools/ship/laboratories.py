"""Compact chemical works and coherent archive. Run with Blender in background.
blender -b --factory-startup -P tools/ship/laboratories.py -- web/art/soundings
"""

import sys
from math import sin, cos, pi, tau
from pathlib import Path
from random import Random

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_cycles import scene, render, mat
from bench_module import export
from harbor_foundry import (
    Batch,
    harbor_shadows,
    alloy,
    edge,
    iron,
    char,
    enamel,
    sepia,
    rail,
    lantern,
    frost,
    signal,
    glacier,
)
from ring_projector import aperture

clay = mat("Oxide lacquer", (0.524, 0.125, 0.034), 0.48, 0.34)
white = mat("Zircon", (0.682, 0.751, 0.782), 0.36, 0.3)
brass = mat("Burnished bronze", (0.613, 0.357, 0.134), 0.83, 0.29)
opal = mat("Reflector", (0.053, 0.192, 0.235), 0.43, 0.27)
shale = mat("Graphite tile", (0.244, 0.278, 0.298), 0.55, 0.38)
cerulean = mat("Relay blue", (0.046, 0.084, 0.152), 0.48, 0.28)
blush = mat("Intake stripe", (0.908, 0.312, 0.12), 0.19, 0.24, 1.96)


def hull(g, sections, metal):
    """Chamfered transverse moulds. Positive X carries the service ferries."""
    body = []
    for x, y, z, b, h in sections:
        for u, v in [
            (-0.75, -1),
            (0.75, -1),
            (1, -0.55),
            (1, 0.55),
            (0.75, 1),
            (-0.75, 1),
            (-1, 0.55),
            (-1, -0.55),
        ]:
            body.append((x, y + b * u, z + h * v))
    last = len(body) - 8
    faces = [tuple(reversed(range(8))), tuple(range(last, last + 8))]
    for offset in range(0, last, 8):
        for j in range(8):
            a, b = offset + j, offset + (j + 1) % 8
            faces.append((a, b, b + 8, a + 8))
    g.push(metal, body, faces)


def camber(g, center, span, width, rise, metal, curl=0, thickness=0.058):
    # Modular ceramic shell along a continuous quadratic arcade.
    x, y, z = center
    sections = []
    for j in range(13):
        t = (j - 6) / 6
        sections.append(
            (
                x + t * span * 0.5,
                y + curl * t * t,
                z + rise * (1 - t * t),
                width * (1 - 0.63 * t**4),
                thickness * (1 - 0.47 * t * t),
            )
        )
    hull(g, sections, metal)


def lightline(g, rng, lo, hi, y, z, n, color):
    for j in range(n):
        if rng.random() < 0.24:
            continue
        length = (hi - lo) / n
        x = lo + (j + 0.5) * length
        g.pan(
            0,
            x,
            z,
            length * rng.uniform(0.21, 0.77),
            0.009,
            0.009,
            color if j % 7 else frost,
            y,
        )


def yards():
    # Covered dual freight locks, induction rails and working galleries
    # break the silhouette at the two long ends of the process hall.
    rng = Random(2173)
    for end in (1, -1):
        a = 0 if end == 1 else pi
        g = Batch("东部装运内港" if end == 1 else "西部冷端内港")
        g.rolled = True
        for j in range(4):
            x = 2.103 - 0.034 * j
            z = 0.014 + 0.104 * j
            half = 0.26 - 0.034 * j
            g.pan(
                a, x - 0.037, z, 0.091, half * 2.03, 0.091, iron, cut=0.31, taper=0.88
            )
            g.pan(a, x, z - 0.032, 0.104, half * 1.873, 0.018, shale, cut=0.23)
            for k in range(14):
                y = half * (k - 6.5) / 7.5
                if rng.random() < 0.72:
                    g.pan(
                        a,
                        x + 0.012,
                        z + 0.006,
                        0.015,
                        half * 0.091,
                        0.01,
                        frost if j % 2 else lantern,
                        y,
                    )
        g.pan(a, 2.118, -0.173, 0.166, 0.534, 0.221, char, cut=0.282)
        g.pan(a, 2.151, -0.091, 0.183, 0.603, 0.048, edge, cut=0.3)
        g.pan(a, 2.216, -0.247, 0.266, 0.646, 0.041, shale, cut=0.282, taper=0.934)
        for side in (-1, 1):
            g.pan(
                a,
                2.17,
                -0.142,
                0.183,
                0.069,
                0.207,
                sepia,
                side * 0.276,
                0.28,
                lean=-0.044,
            )
            g.pan(a, 2.257, -0.153, 0.032, 0.032, 0.12, blush, side * 0.276, 0.29)
            for k in range(3):
                g.pan(
                    a,
                    2.266,
                    -0.22,
                    0.108,
                    0.013,
                    0.008,
                    frost,
                    side * (0.089 + 0.056 * k),
                )
            g.pan(a, 2.203, -0.173, 0.022, 0.224, 0.067, opal, side * 0.125, 0.23)
            g.pan(a, 2.214, -0.173, 0.023, 0.164, 0.021, lantern, side * 0.125, 0.2)
            g.pan(
                a,
                1.683,
                0.036,
                0.495,
                0.127,
                0.535,
                iron,
                side * 0.354,
                0.44,
                taper=0.61,
                lean=0.075,
            )
            for j in range(10):
                g.pan(
                    a,
                    1.718 - 0.004 * j,
                    -0.069 + j * 0.031,
                    0.393,
                    0.126,
                    0.022,
                    shale if j % 3 else brass,
                    side * (0.372 - 0.004 * j),
                    0.21,
                )
            g.beam(
                (end * 1.997, 0.258 * side, -0.325),
                (end * 1.294, 0.47 * side, -0.415),
                0.049,
                0.076,
                edge,
            )
            for k in range(4):
                g.pan(
                    a,
                    1.577 + 0.139 * k,
                    -0.325,
                    0.114,
                    0.153,
                    0.112,
                    rail,
                    side * 0.169,
                    0.122,
                )
            for j in range(6):
                g.pan(
                    a,
                    1.443 + 0.109 * j,
                    0.281,
                    0.041,
                    0.224,
                    0.048,
                    cerulean,
                    side * 0.168,
                    0.34,
                )
        g.commit()
    g = Batch("双向运料干线")
    g.rolled = True
    for sign in (1, -1):
        hull(
            g,
            [
                (-1.986, sign * 0.247, -0.213, 0.026, 0.038),
                (-1.308, sign * 0.781, -0.053, 0.083, 0.078),
                (1.308, sign * 0.781, -0.053, 0.083, 0.078),
                (1.986, sign * 0.247, -0.213, 0.026, 0.038),
            ],
            alloy,
        )
        for j in range(17):
            x = (j - 8) * 0.145
            g.pan(0, x, 0.045, 0.135, 0.172, 0.079, char, 0.749 * sign, 0.29)
            g.pan(
                0,
                x,
                0.074,
                0.125,
                0.182,
                0.028,
                enamel if j % 5 == 0 else shale,
                0.749 * sign,
                0.31,
            )
            g.pan(0, x, -0.048, 0.126, 0.023, 0.111, rail, 0.858 * sign, 0.243)
            g.pan(
                0,
                x,
                -0.012,
                0.059,
                0.021,
                0.016,
                lantern if j % 4 else glacier,
                0.875 * sign,
            )
            if j % 2 == 0:
                g.beam(
                    (x, 0.819 * sign, -0.065),
                    (x, 0.474 * sign, -0.31),
                    0.023,
                    0.035,
                    brass,
                )
        for i in range(3):
            x = 0.99 * (i - 1)
            z = 0.35 + 0.09 * (i == 1)
            for side in (-1, 1):
                g.beam(
                    (x + 0.355 * side, 0.567 * sign, 0.213),
                    (x + 0.177 * side, 0.707 * sign, -0.035),
                    0.03,
                    0.048,
                    alloy,
                )
            g.beam(
                (x, 0.366 * sign, z + 0.134), (x, 0.84 * sign, 0.034), 0.034, 0.04, edge
            )
            g.pan(0, x, 0.125, 0.16, 0.172, 0.118, cerulean, sign * 0.766, 0.22)
            g.pan(0, x, 0.164, 0.117, 0.018, 0.018, frost, sign * 0.851)
        for y in [0.073, 0.12, 0.163]:
            g.beam(
                (-1.348, sign * y, -0.521),
                (1.348, sign * y, -0.521),
                0.041,
                0.041,
                sepia,
            )
        g.pan(0, 0.874 * sign, -0.493, 0.983, 0.572, 0.11, iron, cut=0.19)
    g.commit()


def relay_bridges():
    g = Batch("接收廊桥及维护轨")
    g.rolled = True
    for j in range(2):
        g.sweep(
            0.039,
            pi - 0.078,
            1.821 + 0.071 * j,
            -0.096,
            0.071,
            0.108,
            shale if j else opal,
            72,
            0.21,
        )
    for j in range(34):
        a = 0.064 + j * 0.091
        g.sweep(a, 0.061, 1.926, -0.093, 0.097, 0.033, edge, 4, 0.28)
        g.sweep(a, 0.024, 1.976, -0.092, 0.023, 0.009, lantern, 3)
        g.pan(a, 1.695, -0.151, 0.411, 0.092, 0.076, rail, cut=0.38)
        g.pan(a, 1.59, -0.173, 0.242, 0.054, 0.118, cerulean, cut=0.31)
        if j % 2 == 0:
            g.beam(
                (1.46 * cos(a), 1.46 * sin(a), 0.004),
                (1.758 * cos(a), 1.758 * sin(a), 0.179 + 0.171 * sin(a)),
                0.027,
                0.039,
                edge,
            )
    g.commit()
    g = Batch("光路分配廊与散热栅")
    g.rolled = True
    for side in (-1, 1):
        for j in range(7):
            x = side * (0.478 + 0.171 * j)
            y = 0.438 * (x / 1.98) ** 2
            z = 0.435 - 0.45 * (x / 2.021) ** 2
            g.pan(
                0,
                x,
                z - 0.024,
                0.139,
                0.406,
                0.087,
                iron,
                y,
                0.213,
                taper=0.81,
                lean=-0.036 * side,
            )
            g.pan(0, x, z + 0.022, 0.121, 0.177, 0.069, white, y + 0.069, 0.282)
            g.pan(0, x, z + 0.049, 0.044, 0.114, 0.05, opal, y + 0.061)
            g.pan(0, x, z + 0.031, 0.062, 0.025, 0.011, glacier, y - 0.132)
            g.beam(
                (x, 0.326 + y, -0.152),
                (x * 0.93, 0.819 + y * 0.44, -0.24),
                0.031,
                0.044,
                brass,
            )
            g.beam(
                (x * 0.93, 0.819 + y * 0.44, -0.24),
                (x * 0.887, 0.349 + y, 0.02),
                0.039,
                0.041,
                iron,
            )
        for j in range(5):
            x = side * (1.973 - j * 0.173)
            z = -0.154 + 0.087 * j
            for k in range(7):
                t = (k + 0.34) / 7.2
                xx = x * (1 - 0.33 * t)
                y = 0.481 - (1.246 - 0.112 * j) * t
                g.pan(
                    0,
                    xx,
                    z - 0.036 * t + 0.082,
                    0.123,
                    0.059,
                    0.051,
                    cerulean,
                    y,
                    0.278,
                    taper=0.81,
                )
                if k % 2:
                    g.pan(0, xx, z - 0.036 * t + 0.108, 0.097, 0.016, 0.009, frost, y)
        g.beam(
            (side * 1.982, 0.521, -0.156),
            (side * 1.622, 0.394, 0.11),
            0.111,
            0.144,
            iron,
        )
        for j in range(13):
            t = (j + 0.5) / 13
            x = side * (0.943 - 0.506 * t)
            y = -1.096 * t
            g.pan(0, x, 0.109, 0.152, 0.063, 0.048, opal if j % 3 else alloy, y, 0.24)
            g.pan(0, x, 0.143, 0.093, 0.043, 0.031, brass if j % 3 else white, y, 0.274)
    g.commit()


def works():
    g = Batch("连续换热船台")
    g.rolled = True
    hull(
        g,
        [
            (-2.12, 0, -0.15, 0.26, 0.102),
            (-1.8, 0, -0.15, 0.52, 0.205),
            (-0.71, 0, -0.15, 0.53, 0.29),
            (0.86, 0, -0.15, 0.53, 0.29),
            (1.65, 0, -0.15, 0.46, 0.18),
            (2.13, 0, -0.18, 0.244, 0.104),
        ],
        iron,
    )
    for sign in [1, -1]:
        camber(
            g, (0, sign * 0.44, -0.19), 4.26, 0.175, 0.23, alloy, -0.24 * sign, 0.076
        )
        for j in range(11):
            x = 0.323 * (j - 5)
            y = sign * (0.48 - 0.08 * (x / 2) ** 2)
            g.pan(
                0,
                x,
                -0.226,
                0.312,
                0.22,
                0.23,
                sepia if j % 3 else shale,
                y,
                0.41,
                taper=0.83,
            )
            g.pan(0, x, -0.105, 0.287, 0.2, 0.078, edge, y, 0.23)
            g.pan(0, x, -0.187, 0.248, 0.037, 0.018, lantern, y + 0.104 * sign)
        for i in range(7):
            x = 0.43 * (i - 3)
            g.pan(0, x, -0.4, 0.41, 0.25, 0.16, rail, sign * 0.308, 0.32, taper=0.92)
            g.pan(0, x, -0.48, 0.32, 0.18, 0.052, clay, sign * 0.308, 0.26)
    g.commit()
    for j in range(3):
        offset = 0.99 * (j - 1)
        g = Batch(["预热塔组", "分离塔组", "精馏塔组"][j])
        g.rolled = True
        for k in (-1, 1):
            y = 0.208 * k
            height = 0.61 + 0.21 * (j == 1) + 0.054 * k
            for r, z, h, c, tip in [
                (0.222, 0.08, 0.155, iron, 0.83),
                (0.178, height / 2, height, alloy, 1.0),
                (0.19, height, 0.088, edge, 0.91),
                (0.179, height + 0.071, 0.079, clay, 0.7),
                (0.117, height + 0.127, 0.036, rail, 0.85),
            ]:
                g.spine(0, offset, y, z, r, h, 24, c, tip)
            for row in range(4):
                g.spine(
                    0,
                    offset,
                    y,
                    0.14 + (height - 0.14) * row / 4,
                    0.189,
                    0.033,
                    24,
                    brass if row % 2 else enamel,
                )
            for x in [-0.22, 0.22]:
                g.beam(
                    (offset + x, y, 0.066),
                    (offset + x * 0.71, y, height + 0.062),
                    0.038,
                    0.057,
                    shale,
                )
            g.spine(0, offset, y, height + 0.15, 0.063, 0.008, 24, blush)
        for sign in (1, -1):
            for i in range(3):
                # Heat shields wrap the columns and protect the inspection walk.
                camber(
                    g,
                    (offset, sign * (0.464 + 0.069 * i), 0.014 - i * 0.047),
                    0.954,
                    0.063,
                    (0.662 + 0.196 * (j == 1)) * (1 - 0.205 * i),
                    enamel if i < 2 else clay,
                    -0.094 * sign,
                    0.065 - i * 0.01,
                )
            g.pan(0, offset, 0, 0.83, 0.058, 0.022, lantern, sign * 0.651, 0.1)
        g.commit()
    g = Batch("冷端管廊与拖船泊位")
    rng = Random(341)
    for sign in (1, -1):
        for i in range(3):
            y = sign * (0.61 + 0.046 * i)
            camber(
                g,
                (0, y, -0.257 - i * 0.038),
                3.36,
                0.023,
                0.12,
                brass if i != 1 else iron,
                -0.107 * sign,
                0.025,
            )
        for i in range(2):
            lightline(g, rng, -1.3, 1.3, 0.56 * sign, -0.13 - 0.16 * i, 78, lantern)
        x = sign * 1.775
        for k in range(4):
            g.pan(
                0,
                x,
                0.013 + 0.104 * k,
                0.63 - k * 0.074,
                0.682 - 0.082 * k,
                0.089,
                alloy if k % 2 else enamel,
                cut=0.41,
                taper=0.93,
            )
            lightline(
                g,
                rng,
                x - 0.16,
                x + 0.16,
                (-0.343 + 0.041 * k),
                0.003 + 0.104 * k,
                11,
                frost,
            )
        g.pan(0, x, 0.408, 0.263, 0.335, 0.102, clay, cut=0.55)
        g.pan(0, x, 0.47, 0.195, 0.261, 0.024, iron, cut=0.49)
        g.pan(0, x, 0.49, 0.1, 0.132, 0.022, glacier, cut=0.44)
        g.spine(0, x, 0, 0.545, 0.027, 0.124, 12, alloy)
        g.spine(0, x, 0, 0.617, 0.015, 0.019, 8, signal)
    g.commit()
    g = Batch("干燥转盘", rate=-0.051)
    g.band(0.795, -0.54, 0.198, 0.137, iron, 72)
    g.band(0.868, -0.575, 0.081, 0.05, clay, 72)
    for i in range(18):
        g.sweep(
            i * tau / 18, 0.307, 0.799, -0.625, 0.194, 0.05, shale if i % 3 else enamel
        )
        g.sweep(i * tau / 18, 0.172, 0.9, -0.505, 0.032, 0.018, blush)
    g.commit()
    yards()
    return (4.38, -7.74, 3.41)


def mirror():
    # Divided collectors focus on the same optomechanical bench, leaving
    # the service opening clear on the near side of the archive.
    rng = Random(9411)
    g = Batch("镜港 · 冷却机房")
    g.rolled = True
    camber(g, (0, 0, -0.28), 4.24, 0.328, 0.436, cerulean, 0.58, 0.225)
    camber(g, (0, 0, -0.29), 4.01, 0.371, 0.339, alloy, 0.49, 0.106)
    camber(g, (0, 0, -0.15), 4.02, 0.316, 0.441, white, 0.494, 0.113)
    for sign in (-1, 1):
        for j in range(6):
            x = sign * (j * 0.221 + 0.338)
            z = 0.16 - 0.43 * (x / 2.12) ** 2
            y = 0.58 * (x / 2.12) ** 2
            g.pan(
                0,
                x,
                z,
                0.17,
                0.796 - 0.022 * j,
                0.279,
                opal if j % 3 else cerulean,
                y,
                0.21,
                taper=0.91,
            )
            g.pan(0, x, z + 0.147, 0.176, 0.64, 0.089, white, y, 0.28)
            g.pan(
                0,
                x,
                z - 0.031,
                0.123,
                0.052,
                0.081,
                glacier,
                y - 0.38 + 0.011 * j,
                0.12,
            )
    for j in range(8):
        g.sweep(0.116 + j * 0.357, 0.326, 1.624, -0.046, 0.289, 0.127, iron, 10, 0.32)
        g.sweep(0.116 + j * 0.357, 0.332, 1.755, 0.019, 0.122, 0.064, edge, 10, 0.25)
        g.sweep(0.123 + j * 0.357, 0.28, 1.699, -0.117, 0.035, 0.021, frost, 8)
    g.sweep(0.048, pi - 0.096, 1.624, -0.141, 0.292, 0.063, alloy, 68)
    for i in range(11):
        a = 0.12 + i * 0.29
        g.beam(
            (cos(a) * 1.644, sin(a) * 1.644, -0.074),
            (cos(a) * 1.632, 0.408 * cos(a) ** 2, -0.088),
            0.044,
            0.066,
            shale,
        )
    g.commit()
    for side in (1, -1):
        g = Batch("左侧采光阵列" if side < 0 else "右侧采光阵列")
        g.rolled = True
        for j in range(8):
            delta = 0.147 + j * 0.174
            a = pi - delta if side == -1 else delta
            for m in range(3):
                width = 0.153 - m * 0.008
                radius = 1.35 + 0.204 * m
                z = 0.128 + 0.052 * m * m + 0.175 * sin(a)
                g.sweep(
                    a - width / 2,
                    width,
                    radius,
                    z,
                    0.201,
                    0.07,
                    opal if (m + j) % 3 else cerulean,
                    6,
                    0.38,
                )
                g.sweep(
                    a - width / 2,
                    width,
                    radius,
                    z + 0.049,
                    0.177,
                    0.032,
                    edge if m == 0 else white,
                    6,
                    0.22,
                )
                if (m + j) % 2:
                    g.sweep(
                        a - width / 2,
                        width * 0.88,
                        radius,
                        z + 0.067,
                        0.018,
                        0.009,
                        frost,
                        6,
                    )
                for k in (-1, 1):
                    angle = a + k * width / 2
                    g.beam(
                        (cos(angle) * 1.658, sin(angle) * 1.658, -0.01),
                        (cos(angle) * radius, sin(angle) * radius, z),
                        0.036,
                        0.031,
                        shale,
                    )
            g.pan(a, 1.794, 0.061, 0.226, 0.198, 0.148, white, cut=0.35, taper=0.86)
        for j in range(5):
            x = side * (1.973 - j * 0.173)
            y = -0.235 + 0.016 * j
            z = -0.154 + 0.087 * j
            g.beam(
                (x, 0.481, z),
                (x * 0.67, -0.765 + 0.112 * j, z - 0.036),
                0.111,
                0.139,
                alloy,
            )
            g.beam(
                (x * 0.98, 0.433, z + 0.073),
                (x * 0.666, -0.736 + 0.106 * j, z + 0.039),
                0.078,
                0.024,
                white,
            )
            g.pan(
                0,
                x * 0.665,
                z - 0.017,
                0.029,
                0.038,
                0.065,
                frost,
                y - 0.543 + 0.113 * j,
            )
        g.commit()
    g = Batch("中继面阵与信号井", rate=0.032)
    g.rolled = True
    for k in (-1, 1):
        for i in range(4):
            g.band(
                0.459 - 0.043 * i,
                k * (0.303 + 0.083 * i),
                0.164,
                0.082,
                [char, opal, white, cerulean][i],
                56,
            )
        g.band(0.309, 0.598 * k, 0.091, 0.033, frost, 48)
        for j in range(12):
            g.sweep(
                tau * j / 12,
                0.484,
                0.43,
                0.469 * k,
                0.143,
                0.159,
                alloy if j % 3 else white,
                6,
                0.32,
            )
            g.sweep(tau * j / 12, 0.453, 0.491, 0.407 * k, 0.046, 0.044, brass, 6)
    g.spine(0, 0, 0, 0, 0.186, 1.47, 18, iron)
    g.spine(0, 0, 0, 0.748, 0.108, 0.032, 24, frost)
    g.commit()
    g = Batch("复核舱与操作回廊")
    for k in range(6):
        lightline(
            g,
            rng,
            -0.445,
            0.445,
            -1.262 + 0.029 * (k - 3) ** 2,
            -0.115 + 0.041 * k,
            40,
            frost,
        )
        g.pan(
            0,
            0,
            -0.115 + 0.041 * k,
            1.053,
            0.269,
            0.037,
            alloy if k % 3 else white,
            -1.124 + 0.029 * (k - 3) ** 2,
            0.259,
        )
    for side in (1, -1):
        g.beam(
            (side * 0.943, 0, 0.057), (side * 0.437, -1.096, 0.044), 0.145, 0.134, white
        )
        g.beam(
            (side * 0.935, 0, -0.087),
            (side * 0.374, -1.114, -0.053),
            0.171,
            0.12,
            cerulean,
        )
        g.beam(
            (side * 0.79, 0, 0.018), (side * 0.376, -1.089, 0.011), 0.037, 0.047, frost
        )
    g.commit()
    relay_bridges()
    return (3.29, -6.323, 6.17)


def lock(index):
    coats = [clay, white, opal, brass]
    coat = coats[index]
    lamp = [blush, glacier, frost, lantern][index]
    g = Batch("气密转运廊")
    g.rolled = True
    hull(
        g,
        [
            (-1.91, 0, -0.152, 0.381, 0.21),
            (-1.222, 0, -0.094, 0.441, 0.306),
            (-0.8, 0, 0, 0.653, 0.432),
            (0.74, 0, 0.04, 0.659, 0.379),
            (1.533, 0, -0.083, 0.411, 0.287),
            (1.967, 0, -0.066, 0.361, 0.192),
        ],
        iron,
    )
    for side in (-1, 1):
        for end in (-1, 1):
            x = end * 1.31
            camber(
                g,
                (x, side * 0.403, 0.106),
                1.422,
                0.174,
                0.276,
                white if side > 0 else coat,
                -0.147 * side,
                0.108,
            )
            g.pan(0, x, -0.175, 1.061, 0.446, 0.144, alloy, side * 0.387, 0.42)
            g.pan(0, x, -0.113, 0.824, 0.087, 0.059, lamp, side * 0.565, 0.44)
            g.pan(0, x, -0.302, 0.956, 0.305, 0.125, coat, side * 0.372, 0.37)
            g.pan(0, 1.91 * end, -0.091, 0.187, 0.526, 0.214, edge, side * 0.081, 0.305)
            g.pan(0, 2.018 * end, -0.092, 0.04, 0.302, 0.146, lamp, side * 0.116, 0.32)
    g.commit()
    g = Batch("独立计量窗", rate=0.073 * (index + 1))
    g.rolled = True
    n = [6, 8, 12, 5][index]
    for j in range(n):
        a = j * tau / n
        g.sweep(a + 0.042, tau / n - 0.084, 0.519, 0.609, 0.195, 0.384, coat, 9, 0.28)
        g.sweep(a + 0.083, tau / n - 0.154, 0.646, 0.538, 0.066, 0.028, lamp, 9, 0.24)
        g.pan(a, 0.508, 0.819, 0.112, 0.058, 0.061, alloy, cut=0.33)
    g.band(0.456, 0.619, 0.152, 0.336, rail, 40)
    g.band(0.551, 0.37, 0.214, 0.113, edge, 48)
    g.spine(0, 0, 0, 0.759, 0.296, 0.127, 32, lamp)
    g.commit()
    g = Batch(["采样缓冲腔", "色谱对照板", "换热器总管", "发运挂架"][index])
    g.rolled = True
    if index == 0:
        for side in (-1, 1):
            for j in range(3):
                x = (j - 1) * 0.294
                g.spine(0, x, side * 0.71, -0.08, 0.134, 1.479, 20, shale)
                for k in range(3):
                    g.spine(
                        0, x, side * 0.71, -0.636 + 0.566 * k, 0.154, 0.112, 20, coat
                    )
                g.spine(0, x, side * 0.71, 0.617, 0.142, 0.164, 18, white, 0.73)
                g.spine(0, x, side * 0.71, 0.7, 0.067, 0.041, 14, lamp)
    elif index == 1:
        for side in (-1, 1):
            for j in range(3):
                g.sweep(
                    (0 if side > 0 else pi) + 0.608,
                    pi - 1.216,
                    0.875 + j * 0.115,
                    -0.41 + j * 0.362,
                    0.233,
                    0.211,
                    white,
                    28,
                    0.43,
                )
                g.sweep(
                    (0 if side > 0 else pi) + 0.62,
                    pi - 1.24,
                    0.982 + j * 0.115,
                    -0.457 + j * 0.362,
                    0.053,
                    0.064,
                    lamp,
                    28,
                )
                g.pan(0, 0, -0.447 + 0.362 * j, 0.193, 0.684, 0.151, iron, side * 0.802)
    elif index == 2:
        for side in (-1, 1):
            for j in range(5):
                y = side * (0.495 + j * 0.161)
                g.pan(
                    0,
                    0,
                    0.147 - j * 0.1,
                    1.675 - 0.219 * j,
                    0.147,
                    0.69,
                    alloy if j % 2 else coat,
                    y,
                    0.405,
                    taper=0.74,
                )
                g.pan(
                    0,
                    0,
                    0.51 - j * 0.1,
                    1.191 - 0.159 * j,
                    0.123,
                    0.058,
                    white,
                    y,
                    0.45,
                )
                g.pan(
                    0, 0, 0.549 - j * 0.1, 0.831 - 0.117 * j, 0.06, 0.023, lamp, y, 0.33
                )
    else:
        for side in (-1, 1):
            for j in (1, -1):
                g.beam(
                    (j * 1.304, side * 0.41, -0.113),
                    (j * 0.452, side * 0.719, -0.989),
                    0.222,
                    0.176,
                    coat,
                )
                g.pan(
                    0, 0.374 * j, -0.968, 0.584, 0.415, 0.268, iron, side * 0.662, 0.352
                )
                g.pan(0, 0.374 * j, -0.992, 0.254, 0.041, 0.077, lamp, side * 0.884)
            camber(
                g,
                (0, side * 0.83, -0.304),
                2.17,
                0.156,
                0.538,
                edge,
                -0.425 * side,
                0.109,
            )
        g.pan(0, 0, -0.638, 1.381, 1.223, 0.596, coat, cut=0.241, taper=0.883)
    g.commit()
    return (4.94, -7.583, 4.295)


if __name__ == "__main__":
    scene.cycles.samples = 42
    scene.render.resolution_x = scene.render.resolution_y = 560
    for k in map(int, sys.argv[sys.argv.index("--") + 2 :] or range(9410, 9416)):
        eye = works() if k == 9410 else mirror() if k == 9411 else lock(k - 9412)
        scale = aperture(eye)
        export(k, eye, (4.12, -6.5, 5.35), base=10000, occlusion=harbor_shadows())
        render(k, eye, scale)
