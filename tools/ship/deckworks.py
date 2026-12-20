"""Civic deck models and provisions. Blender --background --factory-startup
--python tools/ship/deckworks.py -- destination [numbers...]
"""

import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from math import pi, tau

from bench_cycles import box, ice, m, mat, render, rod, scene, steps, strip
from bench_module import export, layer, lead, mint, night, orb, pipe, plate
from breakwater import (
    PRODUCTS,
    align,
    aperture,
    band,
    bpy,
    bronze,
    carbon,
    cobalt,
    copper,
    gilt,
    harbor_shadows,
    indigo,
    lake,
    lilac,
    navy,
    porcelain,
    sage,
    silver,
    steel,
    sun,
    turned,
)
from optics import ruby, violet
from reclaimer import shoe

# A common knuckle spacing makes side-by-side decks look like they belong
# to the same dock. The large openings stay clear all the way through.
fore = (0, 0, 0)
main = (4.9, -6.7, 3.68)
side = (3.32, -7.73, 4.37)
top = (3.68, -4.67, 6.21)
P = pi / 2
mica = mat("Frosted silver", (0.25, 0.37, 0.49), 0.62, 0.208)
clay = mat("Launch vermilion", (0.53, 0.073, 0.039), 0.42, 0.274)
pine = mat("Oceanic", (0.025, 0.227, 0.234), 0.46, 0.257)
honey = mat("Golden hour", (0.97, 0.33, 0.064), 0.35, 0.16, 2.7)
cream = mat("Wax", (0.68, 0.42, 0.182), 0.15, 0.48)


def slat(x, y, z, w, l, h, color, notch=None):
    plate(
        (x, y, z),
        shoe(w / 2, l / 2, notch or min(w, l) * 0.23),
        h,
        color,
        min(0.019, h / 6),
    )


def pills(x, y, z, w, num, glow):
    # Harbor edge beacons with open stretches between residential stacks.
    for i in range(num):
        box(
            (x + w * (i - (num - 1) / 2) / num, y, z),
            (0.60 * w / num, 0.014, 0.013),
            glow,
            edge=0,
        )


def spar(x, z, length, w, paint):
    slat(x, 0, z, w, length, 0.106, paint, 0.038)
    slat(x, 0, z + 0.053, w * 0.60, length * 0.84, 0.014, lead)
    for y in (-0.36, 0.36):
        box((x, y * length, z + 0.057), (w + 0.016, 0.056, 0.041), silver, edge=0.007)


def rib(x, y, z, r, height, paint, amount=pi):
    with align((x, y, z), P):
        band(r, 0, height, 0.071, paint, start=(pi - amount) / 2, sweep=amount)


def keel():
    layer("贯通主梁", (0, 0, -0.283))
    for s in (-1, 1):
        for z in (-0.21, 0.185):
            spar(0.225 * s, z, 1.74, 0.121, mica if z > 0 else navy)
    layer("对向拉杆", (-0.275, 0, 0.07))
    for j, y in enumerate((-0.756, -0.378, 0, 0.378, 0.756)):
        for s in (-1, 1):
            box((s * 0.224, y, -0.01), (0.113, 0.092, 0.426), lead)
            if j < 4:
                strip((s * 0.23, y, -0.184), (s * 0.23, y + 0.378, 0.195), 0.054, gilt)
                strip((s * 0.23, y, 0.195), (s * 0.23, y + 0.378, -0.184), 0.044, steel)
        strip((-0.23, y, 0.183), (0.23, y, 0.183), 0.071, lead)
        strip((-0.23, y, -0.18), (0.23, y, -0.18), 0.071, silver)
    layer("热交换芯与端环", (0.31, 0.02, 0.16))
    with align((0, 0, 0), P):
        rod(fore, 0.126, 1.68, bronze, n=16)
        for z in (-0.84, -0.47, 0, 0.47, 0.84):
            band(0.171, z, 0.117, 0.088, silver, flutes=8, depth=0.013)
            band(0.175, z, 0.028, 0.024, ice)
    return main


def hangar(medical=False):
    layer("双向泊位与进港跑道", (0, 0, -0.353))
    slat(0, 0, -0.202, 1.23, 1.43, 0.122, navy, 0.165)
    for s in (-1, 1):
        slat(0.33 * s, -0.121, -0.152, 0.279, 1.41, 0.06, lead)
        slat(0.33 * s, -0.12, -0.115, 0.034, 1.15, 0.012, ice)
        for y in (-0.76, 0.54):
            rod((0.33 * s, y, -0.11), 0.055, 0.013, sun, n=12)
    layer("泊位净空拱", (0.282, -0.17, 0.023))
    for y in (-0.546, -0.018, 0.45):
        for s in (-1, 1):
            rib(s * 0.259, y, -0.082, 0.24, 0.083, steel)
            for dx in (-0.198, 0.198):
                box((s * 0.259 + dx, y, -0.103), (0.038, 0.072, 0.156), lead)
    layer("隔压双翼", (-0.185, 0.165, 0.25))
    for s in (-1, 1):
        with align((s * 0.26, -0.042, -0.075), P):
            color = porcelain if medical else cobalt
            for j in range(2):
                a = (j + 0.069) * P
                band(0.30, 0, 1.029, 0.056, color, start=a, sweep=1.381, taper=0.016)
                for z in (-0.493, 0.493):
                    band(0.31, z, 0.04, 0.036, silver, start=a, sweep=1.396)
                band(0.302, 0.299, 0.045, 0.012, gilt, start=a, sweep=1.390)
        spar(0.539 * s, -0.063, 1.18, 0.061, steel)
        pills(0.52 * s, -0.553, 0.016, 0.086, 2, mint)
    layer("塔台控制室", (0, 0.315, 0.163))
    slat(0, 0.389, 0.206, 0.249, 0.24, 0.178, indigo)
    slat(0, 0.39, 0.333, 0.443, 0.326, 0.105, porcelain if medical else bronze)
    pills(0, 0.218, 0.334, 0.278, 7, ice)
    return (3, -8.21, 2.8)


def lockers():
    layer("纵向承载导轨", (0, -0.143, -0.322))
    for s in (-1, 1):
        spar(s * 0.278, -0.259, 1.34, 0.134, lead)
        spar(s * 0.27, 0.014, 1.27, 0.052, mica)
    layer("下层储罐", (0.346, -0.121, -0.065))
    for i, x in enumerate((-0.36, -0.12, 0.12, 0.36)):
        with align((x, 0, -0.101), P):
            rod(fore, 0.113, 1.165, bronze if i == 1 else silver, n=12)
            for z in (-0.56, 0.56):
                band(0.119, z, 0.07, 0.035, navy, cuts=12)
                rod((0, 0, z * 1.072), 0.059, 0.03, sage, n=10)
    layer("上层低温槽", (-0.33, 0.155, 0.12))
    for x in (-0.269, 0, 0.269):
        with align((x, 0, 0.139), P):
            rod(fore, 0.128, 1.009, pine, n=24)
            for z in (-0.504, 0.504):
                band(0.134, z, 0.075, 0.042, silver)
                orb((0, 0, z), (0.091, 0.091, 0.112), lead, 2)
    layer("管汇与防护框", (0, 0.063, 0.282))
    for y in (-0.44, -0.057, 0.441):
        slat(0, y, 0.278, 0.861, 0.069, 0.064, porcelain)
        for i in (-1, 1):
            strip((i * 0.48, y, -0.176), (i * 0.399, y, 0.272), 0.04, steel)
    for x in (-0.136, 0.136):
        pipe(
            [(x, -0.62, -0.144), (x, -0.60, 0.08), (x, -0.4, 0.17), (x, 0.47, 0.17)],
            0.022,
            copper,
        )
    return main


def lab(clinic=False):
    shade = porcelain if clinic else lilac
    layer("悬浮支座", (0, 0, -0.274))
    slat(0, 0.093, -0.27, 1.1, 0.753, 0.139, lead, 0.168)
    for s in (-1, 1):
        slat(s * 0.435, 0.037, -0.134, 0.174, 0.69, 0.219, shade)
        box((s * 0.435, -0.309, -0.157), (0.08, 0.013, 0.09), ruby if clinic else ice)
    layer("洁净走廊", (0.233, 0, -0.046))
    for s in (-1, 1):
        x = 0.492 * s
        pipe(
            [
                (x, 0.275, -0.141),
                (x, 0.312, 0.023),
                (0.423 * s, 0.255, 0.07),
                (0.343 * s, 0.157, 0.088),
            ],
            0.026,
            bronze,
        )
        for j in (-1, 1):
            slat(x, -0.068 + j * 0.098, -0.013, 0.072, 0.129, 0.022, steel)
    for i in (-1, 0, 1):
        with align((i * 0.276, -0.31, -0.017), P):
            rod(fore, 0.096, 0.607, mica, n=20)
            band(0.121, 0.172, 0.295, 0.037, shade)
            band(0.118, 0.316, 0.027, 0.035, gilt)
            band(0.089, 0.313, 0.036, 0.056, ice if clinic else violet)
    layer("分区研究楼" if not clinic else "隔离病房与急诊灯", (-0.216, 0.133, 0.2))
    count = 4 if clinic else 3
    for i in range(count):
        x = (i - (count - 1) / 2) * (0.242 if clinic else 0.28)
        high = [0.163, 0.397, 0.288, 0.22][i]
        rod((x, 0.172, 0.021), 0.107, 0.396, silver, n=8)
        orb((x, 0.172, high - 0.022), (0.146, 0.223, 0.096), shade)
        with align((x, 0.172, 0), 0):
            band(0.116, high - 0.117, 0.109, 0.042, navy, cuts=12)
            band(0.121, high - 0.092, 0.013, 0.02, mint if clinic else ice, cuts=12)
    layer("无菌外壳" if clinic else "分析场扩展臂", (0, 0.246, 0.289))
    if clinic:
        slat(-0.224, 0.086, 0.525, 0.453, 0.627, 0.083, porcelain)
        box((-0.224, 0.079, 0.571), (0.23, 0.066, 0.013), pine)
        box((-0.224, 0.079, 0.571), (0.067, 0.263, 0.014), pine)
        for x in (-0.36, -0.118):
            rod((x, 0.077, 0.458), 0.016, 0.157, silver, n=8)
    else:
        for j in (-1, 1):
            strip((j * 0.514, 0.183, -0.159), (j * 0.503, 0.43, 0.451), 0.048, gilt)
            strip((j * 0.503, 0.43, 0.45), (j * 0.39, 0.128, 0.486), 0.043, bronze)
        with align((0, 0.126, 0.487), P):
            rod(fore, 0.043, 0.834, steel, (0, P, 0), n=16)
            box((0, 0, 0.031), (0.728, 0.024, 0.018), violet)
    return side


def assembly(repair=False):
    layer("检修槽" if repair else "流水线地台", (0, 0, -0.293))
    for s in (-1, 1):
        spar(s * 0.316, -0.198, 1.5, 0.183, navy)
    for y in (-0.42, 0.48):
        slat(0, y, -0.21, 0.731, 0.2, 0.084, mica)
    slat(0, 0, -0.117, 0.411, 1.248, 0.082, lead)
    for j in range(10):
        y = -0.528 + 0.118 * j
        rod((0, y, -0.063), 0.035, 0.413, silver, (0, P, 0), n=10)
    layer("侧舷工具架", (0.266, 0, 0.024))
    for s in (-1, 1):
        for j in (-1, 1):
            x = 0.317 * s
            y = j * 0.461
            slat(x, y, 0.032, 0.114, 0.212, 0.438, clay if repair else bronze)
            strip((x, y - 0.09, -0.092), (x, y + 0.118, 0.282), 0.032, mica)
        spar(s * 0.316, 0.312, 1.323, 0.128, silver)
        box((s * 0.316, -0.062, 0.371), (0.038, 1.162, 0.018), lead)
    layer("行吊横梁", (-0.234, 0.135, 0.143))
    for y in (-0.032,) if repair else (-0.33, 0.309):
        slat(0, y, 0.387, 0.806, 0.143, 0.077, steel)
        slat(0.03, y, 0.438, 0.532, 0.077, 0.026, gilt)
        for x in (-0.18, 0.18):
            pills(x, y - 0.071, 0.381, 0.165, 3, sun)
        for x in (-0.104, 0.104):
            strip((x, y, 0.37), (x, y, 0.171), 0.019, lead)
    layer("可换维护爪" if repair else "组装臂与定位轮", (0, -0.26, 0.013))
    for y in (-0.032,) if repair else (-0.33, 0.309):
        width = 0.249 if repair else 0.209
        for s in (-1, 1):
            x = 0.128 * s
            rod((x, y, 0.171), 0.054, 0.092, copper, (P, 0, 0), n=12)
            strip((x, y, 0.166), (s * width * 0.39, y, 0.031), 0.028, steel)
            box((s * width * 0.39, y, 0.04), (0.037, 0.068, 0.036), ice)
        slat(0, y, 0.188, 0.236, 0.075, 0.037, clay)
    if repair:
        for s in (-1, 1):
            pipe(
                [
                    (0.321 * s, 0.48, 0.31),
                    (0.446 * s, 0.28, 0.092),
                    (0.444 * s, -0.021, 0.083),
                    (0.353 * s, -0.26, 0.26),
                ],
                0.026,
                copper,
            )
    return main


def smelter():
    layer("矿浆落料台", (0, 0, -0.32))
    slat(0, 0, -0.249, 1.288, 0.69, 0.183, lead, 0.151)
    for s in (-1, 1):
        slat(0.285 * s, -0.311, -0.196, 0.4, 0.37, 0.094, steel)
        for j in range(4):
            box(
                (0.285 * s + 0.076 * (j - 1.5), -0.421, -0.143),
                (0.048, 0.121, 0.015),
                honey,
            )
    layer("双膛电炉", (-0.284, -0.117, 0.019))
    for x in (-0.295, 0.295):
        with align((x, 0.042, 0)):
            turned(
                [
                    (0.118, -0.221),
                    (0.168, -0.21),
                    (0.254, 0.126),
                    (0.234, 0.212),
                    (0.211, 0.231),
                    (0.155, 0.186),
                    (0.112, -0.132),
                ],
                clay,
                flutes=8,
                depth=0.023,
            )
            band(0.246, 0.021, 0.062, 0.047, lead)
            band(0.238, 0.204, 0.047, 0.034, gilt)
            rod((0, 0, 0.096), 0.16, 0.03, honey, n=32)
            band(0.184, -0.133, 0.033, 0.018, silver)
            for a, c, s in steps(8):
                strip(
                    (0.136 * c, 0.136 * s, -0.153),
                    (0.243 * c, 0.243 * s, 0.151),
                    0.02,
                    steel,
                )
    layer("三相回流管", (0.31, 0, 0.093))
    for j in (-1, 1):
        for i in (-1, 1):
            x = 0.294 * j + 0.073 * i
            pipe(
                [
                    (x, 0.175, 0.167),
                    (x, 0.231, 0.295),
                    (x, 0.333, 0.247),
                    (x, 0.339, -0.25),
                ],
                0.023,
                copper,
            )
    layer("预热与烟气净化层", (0, 0.233, 0.26))
    slat(0, 0.284, 0.401, 1.093, 0.178, 0.128, navy)
    for s in (-1, 1):
        x = 0.293 * s
        for j in (-1, 0, 1):
            rod((x + 0.093 * j, 0.262, 0.44), 0.038, 0.238, silver, n=12)
        slat(0.473 * s, 0.28, 0.096, 0.134, 0.176, 0.587, mica)
        pills(x, 0.186, 0.421, 0.223, 5, sun)
    return side


def airlock():
    layer("船闸承梁", (0, 0, -0.309))
    for i in (-1, 1):
        spar(0.426 * i, -0.383, 1.156, 0.112, steel)
    with align((0, -0.015, 0.02), P):
        layer("外港隔离面", (0.25, 0.225, 0.158))
        for a, c, s in steps(10, 0.014):
            opts = {"start": a, "sweep": 0.596, "segments": 12}
            band(0.547, 0, 0.705, 0.094, navy if s < 0 else mica, **opts)
            for z in (-0.34, 0.34):
                band(0.574, z, 0.083, 0.112, gilt if s < -0.93 else silver, **opts)
                band(0.466, z, 0.059, 0.022, ice, **opts)
        layer("深压闭锁机构", (-0.251, -0.193, 0.145))
        for a, c, s in steps(8, pi / 8):
            strip(
                (0.544 * c, 0.544 * s, -0.416),
                (0.544 * c, 0.544 * s, 0.415),
                0.053,
                lead,
            )
            for z in (-0.42, 0.42):
                box(
                    (0.545 * c, 0.545 * s, z),
                    (0.102, 0.127, 0.137),
                    clay if abs(c) > 0.9 else porcelain,
                    (0, 0, a),
                )
                rod((0.545 * c, 0.545 * s, z * 1.175), 0.036, 0.018, carbon, n=8)
        layer("双向引导舱", (0, 0.33, 0.059))
        for i in (-1, 1):
            slat(0.549 * i, 0, 0, 0.161, 0.183, 1.081, navy)
            for z in (-0.453, 0.453):
                box((0.563 * i, 0, z), (0.173, 0.093, 0.103), cobalt)
            rod((0.54 * i, 0, 0.55), 0.038, 0.02, mint, n=12)
        band(0.579, -0.218, 0.083, 0.027, bronze)
    return (3.8, -7.65, 2.83)


def atrium(n):
    shade = (pine, porcelain, navy)[n]
    led = (sun, ice, mint)[n]
    layer("换乘厅" if n == 0 else "裙楼与锚座", (0, 0, -0.348))
    slat(0, 0, -0.312, 1.082, 0.861, 0.116, navy, 0.194)
    slat(0, 0, -0.244, 1.024, 0.812, 0.039, bronze if n == 1 else mica, 0.193)
    for s in (-1, 1):
        slat(0.334 * s, 0.064, -0.183, 0.27, 0.525, 0.113, lead)
        pills(0.331 * s, -0.205, -0.185, 0.202, 6, led)
        if n == 0:
            slat(0.184 * s, -0.31, -0.209, 0.214, 0.434, 0.083, gilt)
        elif n == 1:
            slat(0.067 * s, -0.419, -0.212, 0.077, 0.277, 0.042, steel)
            box((0.067 * s, -0.47, -0.188), (0.017, 0.123, 0.014), ice, edge=0)
        else:
            slat(0.389 * s, -0.28, -0.163, 0.18, 0.345, 0.199, mica)
            slat(0.389 * s, -0.32, -0.053, 0.1, 0.24, 0.04, lead)
            pills(0.389 * s, -0.454, -0.131, 0.115, 4, mint)
    layer(("交易环廊", "行政跨廊", "调度席与观测台")[n], (-0.25, -0.138, 0.041))
    if n == 0:
        for j in range(4):
            r = 0.379 - 0.037 * j
            z = -0.148 + 0.076 * j
            band(r, z, 0.058, 0.134, shade)
            band(r + 0.007, z + 0.021, 0.021, 0.053, silver)
            for a, c, s in steps(8):
                band(
                    r + 0.005,
                    z - 0.017,
                    0.009,
                    0.012,
                    led,
                    start=a,
                    sweep=0.447,
                    segments=7,
                )
    else:
        for i in range(3):
            slat(
                -0.054 * i if n == 1 else 0,
                0,
                -0.17 + 0.076 * i,
                0.636,
                0.551 - 0.04 * i,
                0.054,
                shade,
            )
            pills(
                -0.054 * i if n == 1 else 0,
                -0.278 + 0.02 * i,
                -0.165 + 0.076 * i,
                0.476,
                9,
                led,
            )
    layer(("清算主机", "交错式办公楼", "指挥舰桥")[n], (0.319, 0.111, 0.207))
    if n == 0:
        rod((0, 0, 0.109), 0.105, 0.393, steel, n=8)
        orb((0, 0, 0.317), (0.182, 0.182, 0.197), lake)
        for a, c, s in steps(5):
            strip(
                (0.142 * c, 0.142 * s, -0.071),
                (0.155 * c, 0.155 * s, 0.366),
                0.032,
                gilt,
            )
    elif n == 1:
        for j, (x, z) in enumerate(((-0.239, 0.314), (0, 0.559), (0.235, 0.183))):
            slat(x, 0.054, z / 2 - 0.021, 0.18, 0.325, z + 0.101, lead)
            slat(x + 0.038, 0.084, z / 2 - 0.015, 0.133, 0.39, z + 0.145, porcelain)
            for i in range(1 + int(z * 14)):
                box(
                    (x - 0.045, -0.116, 0.048 * i),
                    (0.099, 0.022, 0.012),
                    ice if (i + j) % 3 else sun,
                    edge=0,
                )
    else:
        slat(0, 0.084, 0.066, 0.29, 0.327, 0.38, mica)
        for i in range(3):
            slat(
                0,
                0.06,
                0.212 + 0.082 * i,
                0.481 + 0.112 * i,
                0.481 + 0.048 * i,
                0.062,
                shade,
            )
            pills(0, -0.183 - 0.024 * i, 0.22 + 0.082 * i, 0.321 + i * 0.113, 8, led)
    layer(("悬浮汇价带", "接驳雨廊", "超短波桅组")[n], (0.079, 0.246, 0.334))
    if n == 0:
        for j in (-1, 1):
            q = {"start": 0.1 + P * (j + 1), "sweep": 2.94, "taper": 0.012}
            band(0.36, 0.316, 0.135, 0.035, indigo, **q)
            band(0.367, 0.351, 0.012, 0.015, led, **q)
            for t in range(12):
                band(
                    0.368,
                    0.296,
                    0.031,
                    0.014,
                    mint if t < 6 else ice,
                    start=0.15 + P * (j + 1) + t * 0.228,
                    sweep=0.143,
                )
    elif n == 1:
        for x in (-0.291, 0.312):
            slat(x, -0.23, 0.115, 0.053, 0.523, 0.057, bronze)
            rod((x, -0.41, -0.056), 0.019, 0.301, steel, n=8)
        slat(0.015, -0.34, 0.125, 0.71, 0.167, 0.056, shade)
    else:
        for x, z in [
            (-0.226, 0.21),
            (-0.13, 0.13),
            (0.073, 0.257),
            (0.181, 0.166),
            (0.297, 0.097),
        ]:
            rod((x, 0.168, 0.389 + z * 0.53), 0.013, z, steel, n=8)
            rod((x, 0.168, 0.389 + z), 0.018, 0.02, honey, n=8)
    return (4.76, -7.4, 4.18) if n == 0 else side


def network(n):
    if n == 0:
        layer("阵面转接框", (0, -0.085, -0.331))
        slat(0, 0.07, -0.281, 1.214, 0.611, 0.124, navy)
        for x in (-0.383, 0, 0.383):
            rod((x, 0.03, -0.14), 0.087, 0.261, steel, n=12)
            pipe(
                [(x, -0.028, -0.034), (x, -0.202, -0.104), (x + 0.083, -0.154, -0.276)],
                0.021,
                copper,
            )
        layer("相控阵列", (-0.224, 0.088, 0.17))
        for x in (-0.383, 0, 0.383):
            with align((x, 0.024, 0.06 + (0.072 if x == 0 else 0)), 0.464):
                scale = 1 if x else 1.245
                turned(
                    [
                        (0.041, -0.127),
                        (0.16, -0.044),
                        (0.218 * scale, 0.094),
                        (0.207 * scale, 0.102),
                        (0.086, 0.022),
                        (0.042, 0.017),
                    ],
                    cobalt,
                )
                band(0.22 * scale, 0.096, 0.032, 0.02, silver)
                for i in range(3):
                    band(0.084 + 0.026 * i, 0.025 + i * 0.023, 0.013, 0.016, mica)
        layer("馈源天线", (0.226, -0.094, 0.22))
        for x in (-0.383, 0, 0.383):
            with align((x, 0.024, 0.06 + (0.072 if x == 0 else 0)), 0.464):
                rod((0, 0, 0.078), 0.027, 0.298, gilt, n=12)
                orb((0, 0, 0.229), (0.044, 0.044, 0.051), ice, 2)
        return (4.68, -6.32, 5.417)
    if n == 2:
        layer("分布式功放支座", (0, 0, -0.31))
        slat(0, 0.022, -0.282, 0.974, 0.545, 0.158, mica)
        for j in (-1, 1):
            spar(0.279 * j, -0.318, 0.87, 0.155, navy)
            strip((j * 0.289, 0.066, -0.22), (j * 0.519, 0.201, 0.411), 0.043, gilt)
        layer("曲面信息墙", (0.083, -0.303, 0.13))
        with align((0, 0.36, 0)):
            # Curved double-sided message wall.
            opts = {"start": -P - 1.055, "sweep": 2.11}
            band(0.69, 0.117, 0.532, 0.077, indigo, **opts)
            for z in (-0.129, 0.374):
                band(0.718, z, 0.052, 0.041, porcelain, **opts)
            for i in range(21):
                a = -P - 1.014 + i * 0.097
                for j in range(1 + (i % 3)):
                    band(
                        0.704,
                        -0.042 + 0.082 * j,
                        0.045,
                        0.026,
                        ice if i > 7 else sun,
                        start=a,
                        sweep=0.057,
                        segments=3,
                    )
        layer("航路指示与照明", (-0.231, 0.185, 0.291))
        for j in (-1, 1):
            rod((j * 0.604, 0.017, 0.132), 0.044, 0.674, steel, n=12)
            orb((j * 0.604, 0.017, 0.487), (0.045, 0.045, 0.051), honey, 2)
        return (3.94, -8.14, 3.43)
    with align(fore, 1.167 if n == 3 else P):
        layer("耦合套管" if n == 3 else "磁轨内衬", (0, 0.228, -0.159))
        k = 5 if n == 3 else 4
        for a, c, s in steps(k):
            strip(
                (0.333 * c, 0.333 * s, -0.577),
                (0.333 * c, 0.333 * s, 0.578),
                0.056,
                mica,
            )
            band(0.339, 0, 1.096, 0.023, indigo, start=a + 0.091, sweep=0.194)
        layer("磁场绕组", (-0.269, -0.043, 0.113))
        for i in range(7 if n == 3 else 4):
            z = -0.419 + i * (0.14 if n == 3 else 0.276)
            r = 0.479 - 0.013 * i if n == 3 else 0.426 + 0.032 * (i == 1)
            band(r, z, 0.072, 0.084, bronze if n == 1 else lilac, flutes=k, depth=0.043)
            band(r - 0.044, z, 0.097, 0.037, ice if n == 1 else violet)
        layer("端环与纵向护轨", (0.331, -0.157, 0.115))
        for s in (-1, 1):
            band(
                0.475,
                s * 0.503,
                0.138,
                0.113,
                steel if n == 3 else porcelain,
                flutes=10,
                depth=0.052,
            )
            band(0.399, s * 0.581, 0.052, 0.053, gilt)
        if n == 3:
            for a, c, s in steps(k):
                band(0.486, 0, 0.883, 0.054, navy, start=a, sweep=0.255, twist=1.39)
                band(
                    0.493, 0, 0.831, 0.011, ice, start=a + 0.09, sweep=0.023, twist=1.39
                )
    return (5, -7.728, 3.61)


def cell(n):
    color = (clay, porcelain, pine, cobalt)[n]
    lamp = (honey, sun, mint, ice)[n]
    cuts = (6, 8, 5, 10)[n]
    # The mixing key is on the shoulder. The core stays visible through
    # the end face so the four grades also read in monochrome.
    with align(fore, 0.73):
        layer("隔热外杯", (0, 0.171, -0.271))
        turned(
            [
                (0.192, -0.479),
                (0.35, -0.479),
                (0.425, -0.414),
                (0.425, 0.043),
                (0.393, 0.072),
                (0.344, 0.049),
                (0.34, -0.336),
                (0.17, -0.348),
            ],
            lead,
            cuts=cuts,
        )
        band(0.424, -0.397, 0.041, 0.077, gilt, cuts=cuts)
        for a, c, s in steps(cuts):
            band(
                0.433,
                -0.17,
                0.348,
                0.058,
                color,
                start=a + 0.029,
                sweep=tau / cuts - 0.058,
                segments=6,
            )
            band(
                0.437,
                -0.325,
                0.043,
                0.019,
                steel,
                start=a + 0.11,
                sweep=tau / cuts * 0.526,
            )
        layer("同位素棒束", (-0.241, -0.124, 0.001))
        rod((0, 0, -0.06), 0.129, 0.919, steel, n=cuts)
        for a, c, s in steps(cuts):
            with align((0.212 * c, 0.212 * s, 0)):
                rod(fore, 0.068, 0.787, bronze, n=16)
                for z in (-0.021, 0.357):
                    band(0.074, z, 0.08, 0.027, silver, cuts=20)
                rod((0, 0, 0.404), 0.044, 0.027, lamp, n=12)
        layer("供给联轴器", (0.209, -0.226, 0.168))
        band(0.37, 0.17, 0.284, 0.059, color, cuts=cuts * 2)
        band(0.38, 0.122, 0.03, 0.03, lamp)
        for z in (0.066, 0.276):
            band(0.419, z, 0.075, 0.071, mica, flutes=cuts, depth=0.029)
        for i in range(n + 1):
            a = -1.265 + i * 0.196
            band(0.378, 0.203, 0.08, 0.015, silver, start=a, sweep=0.102, segments=5)
        layer("封口与识别齿", (-0.04, 0.042, 0.353))
        band(0.337, 0.386, 0.086, 0.033, lead)
        band(0.357, 0.331, 0.044, 0.073, gilt if n < 2 else silver)
        band(0.129, 0.423, 0.046, 0.051, color, cuts=cuts)
        rod((0, 0, 0.43), 0.063, 0.051, lamp, n=cuts)
    return (4.91, -6.948, 4.78)


def document(n):
    # The two service retainers share an envelope, with a different
    # die-cut badge and closure on each face.
    seal = n != 0
    tone = porcelain if n == 6 else navy if seal else pine
    layer("防折内芯", (-0.21, 0, -0.226))
    slat(0, 0, -0.045, 0.803, 1.254, 0.101, lead if seal else bronze)
    for s in (-1, 1):
        slat(0.346 * s, 0, 0, 0.068, 1.22, 0.059, silver)
    layer("签发面板", (0.256, -0.132, 0.074))
    slat(0, 0, 0.033, 0.783, 1.21, 0.075, tone)
    for i in range(6):
        l = [0.55, 0.45, 0.48, 0.31, 0.23, 0.412][i]
        slat(
            -0.264 + 0.5 * l,
            -0.097 - 0.056 * i,
            0.077,
            l,
            0.024,
            0.013,
            bronze if n == 6 else mica,
        )
    for j in range(9):
        box(
            (-0.254 + 0.063 * j, -0.493, 0.078),
            (0.036, 0.104, 0.016),
            gilt if j < 5 else steel,
            edge=0.004,
        )
    layer("港务压印" if seal else "失效认证触点", (0, 0.272, 0.219))
    if seal:
        with align((-0.012, 0.23, 0.09)):
            rod(fore, 0.208, 0.045, bronze if n == 6 else cobalt, n=6 if n == 5 else 24)
            band(0.168, 0.039, 0.04, 0.035, gilt, cuts=6 if n == 5 else 24)
            for i in (-1, 1):
                strip(
                    (0, -0.083, 0.049),
                    (0.092 * i, 0.058, 0.049),
                    0.043,
                    silver if n == 5 else porcelain,
                )
            rod((0, 0.03, 0.067), 0.037, 0.032, ice, n=6)
    else:
        slat(-0.099, 0.194, 0.076, 0.345, 0.336, 0.04, night)
        for j in range(3):
            for i in (-1, 1):
                box(
                    (-0.096 + i * 0.073, 0.096 + 0.092 * j, 0.104),
                    (0.098, 0.064, 0.026),
                    copper if j else bronze,
                )
        slat(0.203, 0.195, 0.089, 0.133, 0.432, 0.026, lead)
        rod((0.204, 0.314, 0.113), 0.053, 0.035, ruby, n=8)
    return (3.377, -4.222, 8.743)


def provisions_case(n):
    skin = clay if n == 1 else sage if n == 7 else cream
    h = 0.13 if n == 1 else 0.25
    layer("堆码底托", (0, 0, -0.298))
    slat(0, 0, -h * 0.884, 1.18, 0.75, 0.135, lead)
    for x in (-0.353, 0.353):
        slat(x, 0, -h, 0.17, 0.802, 0.107, silver)
    layer("隔震内胆", (-0.194, 0.197, 0.041))
    slat(0, 0, 0, 1.062, 0.67, 1.71 * h, skin)
    if n == 1:
        for i in (-1, 1):
            slat(0.329 * i, 0, 0.145, 0.067, 0.715, 0.091, carbon)
        slat(0.004, 0.012, 0.136, 0.337, 0.352, 0.053, lead)
        for x in (-0.069, 0, 0.069):
            rod((x, 0.026, 0.171), 0.024, 0.035, honey if x else ruby, n=8)
    elif n == 2:
        for i in (-1, 1):
            with align((i * 0.234, 0, 0.163)):
                band(0.21, 0.056, 0.107, 0.038, copper)
                rod((0, 0, 0.111), 0.197, 0.052, silver, n=32)
                for s in (-1, 1):
                    strip((0, 0.008, 0.157), (s * 0.106, 0.007, 0.157), 0.026, steel)
        slat(0, -0.329, 0.019, 0.434, 0.056, 0.182, porcelain)
        pills(0, -0.36, 0.052, 0.297, 4, pine)
    else:
        for s in (-1, 1):
            box((s * 0.371, 0, 0.236), (0.176, 0.624, 0.054), silver)
            for j in range(4):
                box((s * 0.37, 0.112 * (j - 1.5), 0.27), (0.189, 0.065, 0.047), lead)
        slat(0, 0, 0.267, 0.297, 0.558, 0.047, navy)
        for j in range(3):
            strip(
                (-0.074, -0.198 + 0.141 * j, 0.296),
                (0.074, -0.13 + 0.141 * j, 0.296),
                0.038,
                honey,
            )
    layer("封签与锁扣", (0.27, -0.137, 0.189))
    for x in [-0.482, 0.482]:
        for y in (-0.21, 0.21):
            slat(x, y, 0.057, 0.133, 0.161, h * 1.835, lead)
            rod((x, y, h + 0.032), 0.043, 0.036, gilt, n=8)
    for j in (-1, 1):
        box((j * 0.337, -0.334, -0.008), (0.098, 0.058, h * 1.724), steel)
        box((j * 0.337, -0.371, 0.037), (0.064, 0.025, 0.049), sun)
    return main


def provision(n):
    if n in (0, 5, 6):
        return document(n)
    if n in (1, 2, 7):
        return provisions_case(n)
    if n == 8:
        layer("惯性轮缘", (0, 0, -0.33))
        band(0.689, 0, 0.227, 0.099, bronze, flutes=16, depth=0.046)
        for s in (-1, 1):
            band(0.619, 0.099 * s, 0.064, 0.079, steel)
        layer("径向叶梁", (0.28, -0.056, 0.079))
        for a, c, s in steps(9):
            strip(
                (0.174 * c, 0.174 * s, 0.033),
                (0.633 * m.cos(a + 0.317), 0.633 * m.sin(a + 0.317), 0),
                0.078,
                gilt,
            )
            strip(
                (0.097 * c, 0.097 * s, -0.025),
                (0.567 * m.cos(a + 0.383), 0.567 * m.sin(a + 0.383), -0.072),
                0.029,
                mica,
            )
        layer("校准机芯", (-0.21, 0.173, 0.179))
        band(0.227, 0, 0.399, 0.114, lead, flutes=9, depth=0.028)
        band(0.186, 0.173, 0.091, 0.048, silver)
        band(0.14, 0.231, 0.04, 0.045, ice)
        return top
    if n == 4:
        layer("带轴背盘", (0, 0, -0.354))
        rod((0, 0, -0.153), 0.617, 0.051, indigo, n=48)
        band(0.621, -0.116, 0.089, 0.042, steel)
        layer("全息膜带", (-0.158, 0.124, 0.047))
        for i in range(11):
            band(
                0.229 + 0.032 * i, 0, 0.225, 0.029, (lilac, violet, cobalt, navy)[i % 4]
            )
        layer("防尘辐条", (0.206, -0.025, 0.27))
        for a, c, s in steps(5):
            strip((0, 0, 0.157), (0.589 * c, 0.589 * s, 0.157), 0.083, mica)
        band(0.61, 0.153, 0.062, 0.037, silver)
        band(0.194, 0.086, 0.276, 0.087, bronze)
        return top
    layer("恒温托架", (0, 0, -0.326))
    radius = 0.36 if n == 3 else 0.261
    band(radius + 0.03, -0.368, 0.219, 0.105, steel)
    rod((0, 0, -0.462), radius, 0.106, lead, n=24)
    layer("酿造内胆" if n == 3 else "催化芯管", (-0.245, 0.181, 0.008))
    turned(
        [
            (0.111, -0.428),
            (radius - 0.045, -0.364),
            (radius, 0.188),
            (radius - 0.044, 0.234),
            (0.109, 0.307),
            (0.097, 0.529),
            (0.044, 0.507),
            (0.039, 0.217),
            (0.111, 0.196),
        ],
        lilac if n == 3 else lake,
        flutes=14,
        depth=0.013,
    )
    band(radius + 0.016, 0.117, 0.058, 0.027, gilt)
    if n == 9:
        for a, c, s in steps(6):
            rod((radius * c, radius * s, -0.095), 0.044, 0.441, mint, n=12)
    layer("防泄压盖", (0.197, -0.087, 0.231))
    band(
        0.145, 0.427, 0.197, 0.054, copper if n == 3 else silver, flutes=8, depth=0.016
    )
    rod((0, 0, 0.534), 0.127, 0.046, lead, n=16)
    for a, c, s in steps(3):
        pipe(
            [
                (0.124 * c, 0.124 * s, 0.412),
                (0.223 * c, 0.223 * s, 0.297),
                (radius * c, radius * s, 0.187),
            ],
            0.021,
            silver,
        )
    return (4.862, -6.792, 2.148)


def cast(stock):
    assert (
        PRODUCTS[stock - 5000]["id"] == stock and PRODUCTS[stock - 5000]["art"] == stock
    )
    plans = [
        keel,
        hangar,
        lockers,
        lab,
        assembly,
        lambda: assembly(True),
        smelter,
        airlock,
        lambda: atrium(0),
        lambda: lab(True),
        lambda: atrium(1),
        lambda: atrium(2),
        lambda: network(0),
        lambda: network(1),
        lambda: network(2),
        lambda: network(3),
    ]
    k = stock - 8388
    if k < len(plans):
        eye = plans[k]()
    elif k < 26:
        eye = provision(k - 16)
    else:
        eye = cell(k - 26)
    export(stock, eye, (4.13, -6.57, 4.48), base=10000, occlusion=harbor_shadows())
    render(stock, eye, aperture(eye))


if __name__ == "__main__":
    for p in bpy.data.materials:
        p.use_fake_user = True
    scene.cycles.samples = 40
    for key in map(int, sys.argv[sys.argv.index("--") + 2 :] or range(8388, 8418)):
        cast(key)
        bpy.data.orphans_purge(
            do_local_ids=True, do_linked_ids=False, do_recursive=True
        )
