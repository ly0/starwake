"""Reclamation hall | original rebuildable ship components & tooling.
Use blender --background --factory-startup --python reclaimer.py -- DEST [IDs].
"""

import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_cycles import box, ice, m, mat, render, rod, scene, steps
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
    lilac,
    navy,
    porcelain,
    sage,
    silver,
    steel,
    sun,
    turned,
)
from optics import casing, ruby, violet

rust = mat("Etched umber", (0.243, 0.11, 0.054), 0.68, 0.63)
ash = mat("Heat blush", (0.087, 0.049, 0.054), 0.4, 0.7)
chalk = mat("Worn pale metal", (0.31, 0.287, 0.25), 0.5, 0.55)
PCB = mat("Fired silicate", (0.009, 0.088, 0.099), 0.42, 0.36)


def shoe(w, l, cut=0.14):
    return [
        (w - cut, l),
        (-w + cut, l),
        (-w, l - cut),
        (-w, -l + cut),
        (-w + cut, -l),
        (w - cut, -l),
        (w, -l + cut),
        (w, l - cut),
    ]


def wafer(n, worn, skin, trim, glow):
    # Copper traces terminate at individual edge pads. Broken fingers
    # expose a second conductor, rather than just a change in paint.
    w, l = {
        0: (0.47, 0.70),
        9: (0.66, 0.55),
        11: (0.39, 0.64),
        12: (0.55, 0.60),
        13: (0.69, 0.40),
    }[n]
    layer("承力芯板", (0, 0, -0.25))
    for z, c in [(-0.11, carbon), (-0.055, trim), (0, ash if worn else PCB)]:
        plate((0, 0, z), shoe(w, l, 0.19 if n == 9 else 0.095), 0.052, c, 0.008)
    for side in (-1, 1):
        for i in range(3 if n != 12 else 5):
            box(
                (side * (w - 0.062), -0.28 + i * 0.136, 0.057),
                (0.082, 0.078, 0.08),
                skin,
                edge=0.009,
            )
        for y in (-l + 0.116, l - 0.116):
            rod((side * (w - 0.113), y, 0.03), 0.038, 0.025, trim, n=12)
            rod((side * (w - 0.113), y, 0.047), 0.018, 0.013, night, n=6)
    layer("镀层触点", (0, -0.32, 0.018))
    ports = 9 if n == 11 else 13
    for i in range(ports):
        x = (i / (ports - 1) - 0.5) * (2 * w - 0.27)
        length = 0.095 if worn and i in (3, 6, 7, 10) else 0.2
        box(
            (x, -l + 0.08 - length / 2, 0.028),
            ((2 * w - 0.27) / ports * 0.73, length, 0.041),
            copper if worn else gilt,
            edge=0.003,
        )
        origin = x * 0.37
        pipe(
            [
                (x, -l + 0.05, 0.039),
                (x, -l + 0.107, 0.039),
                (origin, -0.175, 0.039),
                (origin, 0.04, 0.039),
            ],
            0.008,
            trim,
        )
    layer("封装与散热桥", (0.022, 0.03, 0.29))
    if n == 13:
        for j in range(3):
            y = -0.073 + 0.142 * j
            casing((0, y, 0.117), 0.153, 1.023, 0.166, skin, yaw=m.pi / 2)
            for i in range(11):
                x = 0.395 - 0.077 * i
                if not worn or (j + i) % 4:
                    rod((x, y, 0.21), 0.018, 0.05, trim, n=8)
    elif n == 9:
        for angle, c, s in steps(6):
            x, y = 0.32 * c, 0.32 * s + 0.04
            rod((x, y, 0.112), 0.143, 0.148, skin, n=6)
            rod((x, y, 0.191), 0.105, 0.018, trim, n=6)
            rod((x, y, 0.204), 0.068, 0.018, glow if not worn else ash, n=6)
        orb((0, 0.06, 0.12), (0.187, 0.187, 0.154), glow)
    else:
        plate((0, 0.094, 0.097), shoe(0.246, 0.252, 0.061), 0.122, trim)
        box((0, 0.094, 0.172), (0.418, 0.41, 0.07), carbon, edge=0.027)
        if n == 0:
            for r, h, p in [
                (0.18, 0.228, skin),
                (0.147, 0.27, trim),
                (0.111, 0.305, lead),
                (0.091, 0.332, glow),
            ]:
                rod((0, 0.08, h), r, 0.041, p)
            orb((0, 0.08, 0.336), (0.081, 0.081, 0.043), ice if not worn else rust)
        elif n == 12:
            for r in range(3):
                for c in range(3):
                    box(
                        (0.126 * (r - 1), 0.094 + 0.126 * (c - 1), 0.232),
                        (0.105, 0.105, 0.073),
                        skin if c != r else glow,
                        edge=0.014,
                    )
        else:
            for i in range(8):
                if worn and i in (2, 5):
                    continue
                box(
                    (i * 0.046 - 0.164, 0.094, 0.253),
                    (0.031, 0.395, 0.115),
                    skin,
                    edge=0.009,
                )
    if n != 13:
        layer("屏蔽背桥", (-0.035, 0.349, 0.135))
        for j in range(2):
            casing(
                (0, l - 0.139 + j * 0.087, 0.092),
                0.084,
                w * 1.46,
                0.107,
                skin if j else trim,
                yaw=m.pi / 2,
            )
    if worn:
        layer("熔损断口", (0.27, -0.16, 0.093))
        for i in range(4):
            x = 0.115 + i * 0.036
            pipe(
                [
                    (x, -l + 0.07, 0.061),
                    (x - 0.02, -l + 0.013, 0.133),
                    (x + 0.02, -l - 0.075 + i * 0.04, 0.173 + i * 0.024),
                ],
                0.012,
                copper if i % 2 else ash,
            )
    return (3.23, -6.58, 6.33)


def receiver(n, worn, skin, trim, glow):
    layer("同步台座", (0, 0, -0.32))
    rod((0, 0, -0.255), 0.294, 0.24, lead, n=12)
    band(0.324, -0.217, 0.121, 0.042, trim, flutes=12, depth=0.026)
    turned(
        [(0.092, -0.31), (0.29, -0.33), (0.234, -0.05), (0.127, 0.152), (0.075, 0.135)],
        skin,
        cuts=42,
    )
    count = {1: 3, 8: 4, 18: 6}[n]
    layer("分瓣相控面", (0.025, 0.043, 0.16))
    for i, (a, c, s) in enumerate(steps(count, 0.16)):
        if worn and i == count - 1:
            continue
        spread = m.tau / count - 0.065
        r = 0.72 if n != 8 else 0.666
        f = {"start": a, "sweep": spread, "segments": 20}
        if n == 8:
            r -= 0.112 * (i % 2)
        turned(
            [
                (0.14, -0.082),
                (0.34, -0.065),
                (r, 0.127),
                (r, 0.23),
                (0.56, 0.162),
                (0.31, 0.025),
                (0.14, 0.01),
            ],
            skin,
            **f,
        )
        band(r + 0.008, 0.21, 0.053, 0.031, trim, **f)
        if n == 18:
            band(r - 0.03, 0.088, 0.088, 0.067, lead, **f)
        for j in range(2):
            band(
                0.421 + 0.116 * j,
                0.088 + 0.062 * j,
                0.018,
                0.016,
                trim if j else glow,
                **f,
            )
        angle = a + spread / 2
        x, y = m.cos(angle), m.sin(angle)
        pipe(
            [
                (0.27 * x, 0.27 * y, -0.077),
                (0.419 * x, 0.419 * y, -0.072),
                ((r - 0.024) * x, (r - 0.024) * y, 0.113),
            ],
            0.025,
            trim,
        )
    layer("馈源与定相栅", (0, 0, 0.313))
    for r, h, z, p in [
        (0.132, 0.36, 0.114, lead),
        (0.1, 0.134, 0.32, trim),
        (0.126, 0.072, 0.376, carbon),
        (0.092, 0.07, 0.42, glow),
    ]:
        rod((0, 0, z), r, h, p, n=24)
    if n == 1:
        for a, c, s in steps(3, 0.374):
            pipe(
                [
                    (0.611 * c, 0.611 * s, 0.204),
                    (0.418 * c, 0.418 * s, 0.346),
                    (0.106 * c, 0.106 * s, 0.375),
                ],
                0.021,
                trim,
            )
    elif n == 8:
        for i, (a, c, s) in enumerate(steps(4, 0.146)):
            rod((0.332 * c, 0.332 * s, 0.271), 0.021, 0.525, trim, n=14)
            rod((0.332 * c, 0.332 * s, 0.51), 0.048, 0.077, glow, n=14)
    else:
        for z in (0.28, 0.35, 0.42):
            band(0.297, z, 0.028, 0.03, trim if z != 0.35 else glow)
    if worn:
        for j in range(3):
            pipe(
                [
                    (0.07, -0.06, -0.024),
                    (0.246, -0.285, 0.026 + j * 0.043),
                    (0.266 + j * 0.052, -0.44, 0.067 + j * 0.092),
                ],
                0.014,
                copper,
            )
    return (3.6, -6.51, 4.571)


def cartridge(n, worn, skin, trim, glow):
    layer("下集管", (0.02, 0.01, -0.358))
    count, r = {2: (3, 0.219), 3: (2, 0.281), 4: (1, 0.427), 15: (5, 0.156)}[n]
    base = 0.565 if count > 1 else 0.481
    rod((0, 0, -0.44), base, 0.171, lead, n=16)
    band(base + 0.023, -0.421, 0.101, 0.052, skin, flutes=12, depth=0.023)
    band(base - 0.047, -0.335, 0.037, 0.018, trim)
    radius = 0 if count == 1 else base - r
    layer("密封芯管与内衬", (-0.244, 0.035, 0.02))
    for i, (a, c, s) in enumerate(steps(count, 0.163)):
        x, y = radius * c, radius * s
        with align((x, y, 0), 0.316 if worn and not i else 0):
            orb((0, 0, 0), (r * 0.93, r * 0.93, 0.437), glow)
            if n == 4:
                rod((0, 0, 0), 0.217, 0.93, steel)
                for z in range(9):
                    band(
                        r,
                        0.068 * z - 0.269,
                        0.04,
                        0.082,
                        trim,
                        flutes=10,
                        depth=0.052,
                        twist=1.72,
                    )
            if n == 15:
                for j in range(7):
                    band(r, j * 0.092 - 0.271, 0.074, 0.037, copper, cuts=24)
            if n == 3:
                for j in range(3):
                    band(
                        r, 0.081 * j - 0.137, 0.024, 0.041, trim, flutes=6, depth=0.023
                    )
            for side in (-1, 1):
                rod((0, 0, side * 0.323), r, 0.162, skin, n=20)
                band(r + 0.014, side * 0.257, 0.036, 0.035, trim, cuts=24)
    layer("支撑拉杆", (0.32, 0.023, 0))
    for i, (a, c, s) in enumerate(steps(4 if n != 15 else 5)):
        if worn and i == 3:
            continue
        box((base * c, base * s, -0.017), (0.073, 0.054, 0.805), trim, (0, 0, a))
        for side in (-1, 1):
            rod((base * c, base * s, 0.315 * side), 0.061, 0.094, steel, n=10)
    layer("封盖与校验触头", (0.024, 0.045, 0.344))
    rod((0, 0, 0.415), base, 0.128, skin, n=24)
    band(base + 0.024, 0.436, 0.059, 0.049, trim)
    rod((0, 0, 0.511), 0.246, 0.108, lead, n=16)
    rod((0, 0, 0.581), 0.153, 0.043, glow, n=16)
    for a, c, s in steps(9):
        rod((0.363 * c, 0.363 * s, 0.499), 0.033, 0.068, trim, n=8)
    return (4.21, -6.771, 3.428)


def press(n, worn, skin, trim, glow):
    # Removable pilot on a cam ring, with replaceable single, twin,
    # five-pin, and conical working ends. Frame is tipped into the camera.
    with align((0, 0, 0), 1.11):
        layer("主轴轴承", (0, 0.29, -0.172))
        rod((0, 0, -0.324), 0.338, 0.481, lead, n=16)
        band(0.344, -0.398, 0.104, 0.046, skin, flutes=10, depth=0.033)
        band(0.377, -0.261, 0.065, 0.073, trim)
        rod((0, 0, -0.611), 0.235, 0.103, trim, n=12)
        for a, c, s in steps(7):
            rod((0.166 * c, 0.166 * s, -0.703), 0.019, 0.183, steel, n=12)
        layer("斜齿卡盘", (0.33, 0.08, 0.024))
        count = {5: 3, 14: 6, 19: 4, 20: 2, 21: 3, 22: 5, 23: 8, 24: 3}[n]
        turned(
            [
                (0.08, -0.171),
                (0.318, -0.173),
                (0.44, -0.056),
                (0.452, 0.069),
                (0.39, 0.172),
                (0.114, 0.174),
            ],
            skin,
            flutes=count,
            depth=0.061,
            twist=1.9,
        )
        band(0.454, 0.007, 0.054, 0.022, glow)
        band(0.386, 0.123, 0.064, 0.028, trim)
        layer("电液夹爪", (-0.28, -0.22, 0.107))
        r = 0.283 if n != 21 else 0.32
        for i, (a, c, s) in enumerate(steps(count, 0.51)):
            if worn and i == 1:
                continue
            rod((r * c, r * s, 0.27), 0.063, 0.28, trim, n=8)
            rod((r * c, r * s, 0.224), 0.082, 0.116, steel, n=12)
            c2, s2 = (
                (0.135 if n in (5, 20, 21) else 0.233) * c,
                (0.135 if n in (5, 20, 21) else 0.233) * s,
            )
            pipe(
                [(r * c, r * s, 0.37), (r * c, r * s, 0.49), (c2, s2, 0.614)],
                0.041,
                skin,
            )
            if n in (19, 24):
                box((c2, s2, 0.66), (0.065, 0.181, 0.128), trim, (0, 0, a))
            if n in (14, 23):
                rod((c2, s2, 0.719), 0.017, 0.257, trim, n=10)
        layer("可换定心头", (0.016, -0.311, 0.239))
        if n in (22, 5):
            rod((0, 0, 0.391), 0.138, 0.462, trim, n=14)
            orb((0, 0, 0.645), (0.106, 0.106, 0.15), glow)
        elif n in (21, 14, 23):
            rod((0, 0, 0.298), 0.151, 0.332, skin, n=18)
            for j in range(4):
                band(0.152, j * 0.062 + 0.212, 0.024, 0.028, glow)
            band(0.137, 0.46, 0.074, 0.062, trim)
        else:
            rod((0, 0, 0.291), 0.088, 0.276, glow, n=18)
            rod((0, 0, 0.459), 0.053, 0.172, steel, n=12)
    return (5.63, -6.735, 3.839)


def tendon(n, worn, skin, trim, glow):
    if n == 16:
        layer("收放枢轴", (0.072, 0.036, -0.296))
        rod((0, 0, -0.04), 0.242, 0.569, lead)
        for i in (-1, 1):
            band(0.576, -0.04 + i * 0.31, 0.056, 0.256, skin, flutes=6, depth=0.043)
            for a, c, s in steps(6):
                box(
                    (c * 0.26, s * 0.26, -0.04 + i * 0.302),
                    (0.246, 0.077, 0.058),
                    trim,
                    (0, 0, a),
                )
        layer("层绕带卷", (0.325, 0, 0.052))
        for i in range(9):
            band(
                0.48 - i * 0.004,
                i * 0.057 - 0.27,
                0.05,
                0.072,
                copper if i % 4 else trim,
            )
        layer("自由引线", (-0.349, -0.251, 0.121))
        for i in range(3):
            pipe(
                [
                    (0.43, -0.06, 0.04),
                    (0.529, -0.35, 0.193),
                    (0.414, -0.518, 0.286),
                    (-0.103, -0.615, 0.355),
                    (-0.37, -0.467, 0.441),
                    (-0.595, -0.159, 0.49 + i * 0.046),
                ],
                0.017 if worn else 0.024,
                trim if i != 1 else glow,
            )
        return (4.46, -6.52, 5.333)
    layer("折返梁", (0.018, 0.05, -0.241))
    for i in (-1, 1):
        x = 0.22 * i
        casing((x, 0, 0), 0.188, 1.33, 0.127, skin, crown=0.064)
        for h in (-0.064, 0.064):
            box((x, 0, h), (0.193, 1.184, 0.027), trim, edge=0.005)
    nbar = 4 if n == 6 else 6
    layer("横向联结片", (-0.268, 0.031, 0.061))
    for j in range(nbar):
        y = (j / (nbar - 1) - 0.5) * 0.98
        if worn and j == 1:
            continue
        if n == 7:
            box(
                (0, y, 0.091), (0.56, 0.064, 0.069), skin, (0, 0.015, (-1) ** j * 0.335)
            )
            for x in (0.24, -0.24):
                rod((x, y, 0.104), 0.043, 0.083, trim, n=8)
        else:
            box((0, y, 0.107), (0.537, 0.109, 0.074), lead)
            for i in range(5):
                rod(((i - 2) * 0.096, y, 0.169), 0.04, 0.11, copper, n=10)
                rod(((i - 2) * 0.096, y, 0.236), 0.025, 0.034, glow, n=8)
    layer("端子与走线", (0.296, 0.041, 0.203))
    for side in (-1, 1):
        for j in range(3):
            x = side * (0.073 + j * 0.06)
            box((x, side * 0.612, 0.151), (0.047, 0.173, 0.062), trim)
            pipe(
                [
                    (x, side * 0.619, 0.147),
                    (side * (0.287 + j * 0.039), side * 0.436, 0.275),
                    (side * (0.335 + j * 0.041), -0.003, 0.214),
                    (0.206 * side, -side * 0.534, 0.133),
                ],
                0.016,
                copper,
            )
    return (6.826, -4.415, 5.889)


def shield(n, worn, skin, trim, glow):
    layer("夹层骨架", (0.015, 0.02, -0.258))
    plate((0, 0, -0.122), shoe(0.575, 0.531, 0.225), 0.117, lead)
    for i in range(5):
        box(
            (-0.351 + i * 0.176, 0, -0.209),
            (0.09, 0.935, 0.093),
            trim,
            (0.011 * i, 0, 0),
        )
    layer("层叠挡片", (0.248, 0.05, 0.041))
    count = 4 if n == 17 else 8
    for j in range(count):
        t = (j / (count - 1) - 0.5) * 1.024
        if worn and j == 1:
            continue
        width = 0.617 - 0.64 * t * t
        casing(
            (0, t, 0.046 - 0.363 * t * t),
            0.362 if n == 17 else 0.167,
            width * 2,
            0.17,
            skin,
            yaw=m.pi / 2,
            lean=-0.137,
            crown=0.05,
        )
        if n == 10:
            for i in (-1, 1):
                rod((0.375 * i, t, 0.143 - 0.36 * t * t), 0.034, 0.077, trim, n=8)
    layer("散热封边", (-0.275, -0.103, 0.212))
    for side in (-1, 1):
        x = side * 0.255
        if n == 17:
            casing((x, -0.122, 0.16), 0.067, 0.517, 0.042, trim, crown=0.008)
            box((x, 0.033, 0.189), (0.041, 0.116, 0.028), glow)
        else:
            pipe([(x, -0.32, 0.12), (x, 0.322, 0.277), (x, 0.53, 0.052)], 0.028, trim)
    return (3.682, -6.76, 5.493)


def cipher():
    layer("校正座", (0.0, 0, -0.337))
    plate((0, 0, -0.171), shoe(0.46, 0.519, 0.164), 0.164, carbon)
    for j in range(3):
        plate(
            (0, 0, -0.15 + j * 0.059),
            shoe(0.41, 0.47, 0.091),
            0.035,
            copper if j == 1 else steel,
        )
    layer("交错钥片", (0.293, -0.014, 0.038))
    for index in range(6):
        a = (index - 2.5) * 0.229
        x = 0.42 * m.sin(a)
        casing((x, 0.024, 0.098), 0.115, 1.096, 0.131, indigo, crown=0.04, yaw=-a)
        for i in range(11):
            y = (i - 5) * 0.081
            box(
                (x + y * m.sin(a), 0.024 + y * m.cos(a), 0.208 - (y * y) * 0.25),
                (0.043, 0.051, 0.032),
                mint if (i % 5 == index % 4) else gilt,
                (0, 0, -a),
            )
    layer("锁环与游标", (-0.129, 0.124, 0.311))
    for a, c, s in steps(3):
        band(0.244, 0.29, 0.089, 0.061, silver, sweep=1.89, start=a)
        band(0.201, 0.29, 0.041, 0.027, violet, sweep=1.75, start=a)
    rod((0, 0, 0.249), 0.118, 0.13, carbon, n=12)
    rod((0, 0, 0.311), 0.094, 0.038, mint, n=6)
    return (3.28, -6.457, 6.382)


def cast(stock):
    article = PRODUCTS[stock - 5000]
    assert article["art"] == stock and article["branch"] == "salvageParts"
    n = stock - 8341
    worn = n < 19
    if n >= 19:
        n -= 19
    skins = [
        cobalt,
        porcelain,
        sage,
        lilac,
        navy,
        indigo,
        steel,
        porcelain,
        navy,
        lilac,
        steel,
        indigo,
        cobalt,
        bronze,
        porcelain,
        navy,
        sage,
        silver,
        indigo,
        bronze,
        sage,
        porcelain,
        indigo,
        cobalt,
        navy,
    ]
    if n == 25:
        eye = cipher()
    else:
        skin, trim, light = (
            (rust if n % 2 else ash, chalk, lead)
            if worn
            else (
                skins[n],
                silver if n % 2 else gilt,
                [mint, ice, sun, violet, ruby][n % 5],
            )
        )
        fn = (
            wafer
            if n in (0, 9, 11, 12, 13)
            else receiver
            if n in (1, 8, 18)
            else cartridge
            if n in (2, 3, 4, 15)
            else press
            if n in (5, 14) or n >= 19
            else tendon
            if n in (6, 7, 16)
            else shield
        )
        eye = fn(n, worn, skin, trim, light)
    span = aperture(eye)
    export(stock, eye, (4.13, -6.57, 4.48), base=10000, occlusion=harbor_shadows())
    render(stock, eye, span)


if __name__ == "__main__":
    for p in bpy.data.materials:
        p.use_fake_user = True
    scene.cycles.samples = 36
    for key in map(int, sys.argv[sys.argv.index("--") + 2 :] or range(8341, 8386)):
        cast(key)
        bpy.data.orphans_purge(
            do_local_ids=True, do_linked_ids=False, do_recursive=True
        )
