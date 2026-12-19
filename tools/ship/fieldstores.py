"""Pressurised stores, evidence lockers and loose containers."""

from cityworks import D, Q, frost, gold, mark, oxide, slate, steel, sulphur
from crownworks import (
    aqua,
    basalt,
    claret,
    day,
    ember,
    ion,
    jade,
    lamp,
    lapis,
    lime,
    opal,
    sienna,
    tin,
)
from harbor_foundry import alloy, iron, rail
from instrumentation import (
    Plant,
    around,
    bearing,
    collar,
    comb,
    loom,
    pitch,
)


def freight_pair(k):
    """One wide rigid pannier, or two pressure vessels on a carrier bed."""
    paired = k == 5004
    n = 2 if paired else 1
    base = tin if paired else slate
    accent = oxide if paired else sulphur
    w = Plant(k, base, accent, lamp)
    f = w.part("嵌接滑橇", (0.046, 0.017, -0.83))
    wide = 2.458 if paired else 1.758
    f.panel(steel, 0, 0, -0.561, 2.764, wide, 0.255, 0.392)
    for h in D:
        u = f.on(-0.03, 0.365 * h * wide, -0.711)
        u.box(iron, 0, 0, 0, 2.351, 0.216, 0.224, 0.431)
        u.box(accent, 0, 0, -0.061, 2.478, 0.144, 0.143, 0.198)
        for j in D:
            u.box(tin, j * 1.168, 0, -0.068, 0.373, 0.241, 0.219, 0.381)
    for j in range(n):
        y = (j - 0.5) * 1.086 if paired else 0
        u = w.part("悬置货柜 · " + str(j + 1), (0.054, y * 1.582, 0.462)).on(y=y)
        if paired:
            loom(
                u,
                [
                    (-1.464, 0, 0.028, 0.323, 0.302),
                    (-1.123, 0, 0.039, 0.497, 0.509),
                    (0.911, 0, 0.048, 0.491, 0.511),
                    (1.181, 0, 0.043, 0.427, 0.447),
                    (1.396, 0, 0.041, 0.305, 0.338),
                ],
                tin,
                8,
                power=2.447,
                accent=oxide,
            )
            for x in (-0.977, 0.794):
                u.shaft_x(iron, x, 0, 0.057, 0.541, 0.147, 12)
                u.shaft_x(oxide, x, 0, 0.057, 0.566, 0.089, 12)
            u.shaft_x(steel, 1.423, 0, 0.064, 0.316, 0.091, 10, 0.821)
            u.shaft_x(ember, 1.474, 0, 0.064, 0.187, 0.028, 10)
            u.shaft_x(iron, 1.498, 0, 0.064, 0.142, 0.055, 10)
            u.shaft_x(sienna, -1.477, 0, 0.029, 0.259, 0.138)
        else:
            u.skin(
                slate,
                [
                    (-1.37, 0, 0.033, 1.207, 0.723),
                    (-1.039, 0, 0.084, 1.774, 1.248),
                    (0.977, 0, 0.076, 1.774, 1.237),
                    (1.333, 0, 0.014, 1.349, 0.997),
                ],
                0.481,
                (0, 2, 4, 6),
                0.278,
                accent,
                tin,
            )
            u.hatch(tin, 1.344, 0, 0.021, 1.257, 0.978, 0.08, 0.19, 10)
            u.panel(accent, -0.094, 0, 0.682, 1.706, 1.334, 0.221, 0.344)
            u.box(iron, -0.161, 0.012, 0.788, 1.238, 0.891, 0.076, 0.316)
            for q in D:
                u.box(tin, -0.031, q * 0.873, 0.181, 1.809, 0.099, 0.667, 0.231)
                u.box(sulphur, -0.058, q * 0.919, 0.239, 1.478, 0.077, 0.279, 0.284)
                for x in D:
                    u.box(iron, 0.719 * x, q * 0.955, 0.106, 0.186, 0.147, 0.664, 0.461)
                    u.box(mark, 0.719 * x, q * 1.036, 0.144, 0.049, 0.032, 0.212)
    f = w.part("对接锁臂", (0.132, 0, 0.953))
    z = 0.601 if paired else 0.779
    for h in D:
        u = f.on(0.813 * h, 0, z)
        u.box(steel, 0, 0, 0, 0.177, wide, 0.204, 0.281)
        for side in D:
            u.tie(iron, (0, wide * 0.461 * side, 0), (0, wide * 0.485 * side, -z - 0.518), 0.118, 0.161)
            u.box(accent, 0, wide * 0.421 * side, 0.04, 0.269, 0.314, 0.234, 0.271)
    f.box(iron, 0, 0, z + 0.045, 1.971, 0.266, 0.166, 0.281)
    f.box(accent, 0, 0, z + 0.063, 0.996, 0.317, 0.219, 0.317)
    f.strip(mark, 0.162, -0.17, z + 0.103, 0.447, 6, 0.012)
    return w.finish((5.324, -5.811, 3.861))


def registry(k):
    """Station storage in crane-liftable wings. Central certification
    tower with a raised glazed service room and two projecting key slots."""
    columns, decks, accent = {5024: (1, 1, jade), 5027: (2, 1, oxide), 5025: (3, 2, gold)}[k]
    w = Plant(k, steel, accent, ion)
    f = w.part("档案中枢", (-0.541, 0, 0.561))
    f.on(p=Q).skin(
        slate,
        [
            (-1.434, 0, 0, 0.551, 0.914),
            (-0.978, 0, 0, 1.249, 1.696),
            (0.837, 0, 0, 1.337, 1.771),
            (1.26, 0, 0.136, 0.891, 1.477),
            (1.53, 0, 0.197, 0.779, 1.161),
        ],
        0.441,
        (0, 2, 4, 6),
        0.23,
        accent,
        tin,
    )
    f.panel(accent, 0.089, 0, 0.814, 1.804, 1.38, 0.511, 0.331)
    f.panel(tin, -0.17, 0, 1.37, 1.571, 1.052, 0.29, 0.333)
    comb(f.on(-0.171, 0, 1.56), rail, 0.94, 0.62, 9)
    f.hatch(steel, 0.911, 0, -0.021, 1.156, 1.691, 0.132, 0.153, 12)
    f.on(a=2 * Q).hatch(accent, 0.937, 0, -0.127, 1.121, 1.613, n=12)
    f = w.part("双签控制台", (0.981, 0, 0.314))
    f.box(tin, 1.021, 0, 0.553, 0.413, 1.256, 0.481, 0.371)
    f.box(opal, 1.226, 0, 0.569, 0.107, 1.036, 0.261, 0.339)
    for h in D:
        f.box(ion, 1.288, 0.227 * h, 0.588, 0.041, 0.337, 0.041)
        f.box(steel, 1.058, h * 0.323, -0.174, 0.241, 0.432, 0.773, 0.284)
        f.box(iron, 1.183, h * 0.323, -0.073, 0.162, 0.214, 0.328, 0.292)
        f.box(lime, 1.269, h * 0.323, -0.027, 0.021, 0.041, 0.213)
    bearing(f.on(1.111, 0, -0.766, p=-Q), 0.177, tin, lime)
    for h, side in zip(D, ("左", "右")):
        for n in range(columns):
            y = h * (0.961 + n * 0.834)
            u = w.part(side + "翼 · 存证框 " + str(n + 1), (-0.114, y * 0.574, 0.137)).on(y=y)
            for j in range(decks):
                z = (j - 0.5 * (decks - 1)) * 1.204 - 0.016
                v = u.on(z=z)
                v.skin(
                    tin,
                    [
                        (-1.056, 0, 0, 0.494, 0.883),
                        (-0.861, 0, 0, 0.802, 1.166),
                        (0.424, 0, 0, 0.804, 1.169),
                        (0.783, 0, -0.046, 0.613, 0.827),
                    ],
                    0.446,
                    (0, 2, 4, 6) if n == columns - 1 else (0, 4),
                    0.311,
                    iron,
                    steel,
                )
                v.panel(accent, -0.096, 0, 0.584, 1.439, 0.689, 0.151, 0.321)
                v.box(rail, 0.773, 0, 0, 0.122, 0.55, 0.744, 0.22)
                for c in range(4):
                    v.box(steel, 0.846, 0, 0.143 * c - 0.244, 0.109, 0.487, 0.113, 0.117)
                    v.box(lamp, 0.907, 0.14, 0.143 * c - 0.243, 0.022, 0.099, 0.036)
                v.box(iron, -0.191, 0.391 * h, 0, 1.279, 0.107, 0.81, 0.337)
                v.box(accent, -0.104, 0.448 * h, 0.031, 1.027, 0.069, 0.582, 0.217)
                v.box(steel, -0.174, 0.514 * h, 0.012, 0.123, 0.128, 0.69, 0.268)
        u = w.part(side + "翼 · 转运槽", (0, h * 0.789, -0.679))
        for j in D:
            z = j * (0.748 + 0.594 * (decks - 1))
            u.box(iron, -0.107, h * (0.498 + 0.456 * columns), z, 1.806, 0.831 * columns + 0.064, 0.163, 0.37)
            u.on(0.253, h * (0.494 + 0.412 * columns), z, a=Q).truss(
                steel, 0, 0, j * 0.139, columns * 0.842, 0.404, 0.214, 4 * columns, 0.029
            )
        for x in D:
            u.box(
                steel,
                0.734 * x - 0.148,
                h * (0.628 + 0.837 * columns),
                0,
                0.167,
                0.182,
                1.526 + (decks - 1) * 1.202,
                0.311,
            )
    return w.finish((6.781, -4.52, 3.239))


def pod(k):
    """Light pod. The short hexagonal carrier body is isolated
    from the load by a pair of triangular protective shoulders."""
    if k != 5002:
        return freight_pair(k)
    w = Plant(k, tin, jade, aqua)
    f = w.part("六角薄壁舱", (-0.338, 0.026, 0))
    f.shaft_x(iron, 0, 0, 0, 0.944, 2.439, 6)
    for a in pitch(6, 0.5):
        u = f.on(r=a)
        u.panel(steel, 0.023, 0.846, 0, 1.973, 0.189, 0.873, 0.232)
        for i in range(8):
            x = (i - 3.5) * 0.229
            u.box(tin if i not in (0, 7) else jade, x, 0.918, 0, 0.183, 0.112, 0.821, 0.197)
            u.box(alloy, x, 0.965, -0.261, 0.114, 0.063, 0.156, 0.141)
        u.box(rail, 0.041, 0.981, 0.246, 1.834, 0.036, 0.104, 0.183)
        u.box(mark, -0.471, 0.996, 0.246, 0.536, 0.018, 0.041)
    for h, t in zip(D, ("底板", "轻型密封口")):
        f = w.part(t, (h * 1.117, 0, 0)).on(a=Q * (1 - h))
        f.shaft_x(steel, 1.093, 0, 0, 1.041, 0.428, 6)
        f.shaft_x(jade, 1.177, 0, 0, 1.079, 0.187, 6)
        f.shaft_x(frost, 1.373, 0, 0, 0.989, 0.176, 6, 0.902)
        f.shaft_x(rail, 1.461, 0, 0, 0.574, 0.036, 12)
        if h > 0:
            f.hatch(sienna, 1.482, 0, 0, 1.199, 0.978, 0.072, 0.356, 8)
            bearing(f.on(1.543, 0, 0, p=-Q), 0.246, tin, day)
        else:
            f.shaft_x(jade, 1.502, 0, 0, 0.461, 0.058, 6, 0.844)
            f.strip(rail, 1.483, 0, 0, 0.047, 2, 0.029)
        for a in pitch(3, 0.5):
            u = f.on(r=a)
            u.tie(steel, (0.679, 0.867, 0), (0.92, 1.103, 0), 0.127, 0.174)
            u.box(steel, 1.076, 1.037, 0, 0.344, 0.153, 0.174, 0.461)
            u.box(frost, 0.963, 1.114, 0, 0.204, 0.057, 0.112, 0.349)
    f = w.part("提梁", (0.042, 0.217, 0.944))
    for h in D:
        t = f.on(r=h * 0.495)
        t.tie(tin, (-0.691, 0, 0.902), (-0.513, 0, 1.262), 0.101, 0.141)
        t.tie(tin, (0.712, 0, 0.891), (0.526, 0, 1.272), 0.097, 0.146)
        t.box(iron, 0.011, 0, 1.279, 1.083, 0.167, 0.144, 0.377)
        t.box(jade, 0, 0, 1.282, 0.736, 0.204, 0.189, 0.236)
    return w.finish((5.986, -5.117, 3.938))


def hold(k):
    """Stackable cells. Packing volume changes the number of bays,
    the number of decks and the working side of the permanent truss."""
    # Gross volume determines the pattern. The packed dimensions and
    # container capacity remain authoritative in the supply registry.
    bays, lanes, tiers, paint = {
        5014: (1, 1, 1, steel),
        5018: (2, 1, 1, jade),
        5015: (3, 1, 1, oxide),
        5019: (3, 1, 2, lapis),
        5016: (4, 2, 1, sienna),
        5017: (4, 2, 2, claret),
    }[k]
    w = Plant(k, iron, paint, ember)
    length = 1.598 * bays
    rows = [(n - (lanes - 1) / 2) * 1.697 for n in range(lanes)]
    levels = [(n - (tiers - 1) / 2) * 1.831 for n in range(tiers)]
    f = w.part("吊装主桁", (0.012, 0.124, -1.171))
    for h in D:
        for s in D:
            u = f.on(0, h * (0.674 + rows[-1]), s * (0.751 + levels[-1]))
            u.box(steel, 0, 0, 0, length + 0.342, 0.196, 0.183, 0.227)
            u.box(paint, 0.019, h * 0.062, s * 0.049, length + 0.162, 0.16, 0.14, 0.416)
            u.strip(frost, 0.072, h * 0.13, s * 0.069, length, 8 * bays, 0.019)
            for n in range(bays + 1):
                x = (n - 0.5 * bays) * 1.598
                u.box(iron, x, 0, 0, 0.265, 0.273, 0.283, 0.413)
                u.box(sulphur, x, h * 0.073, s * 0.073, 0.227, 0.214, 0.227, 0.417)
        f.truss(steel, 0, h * (rows[-1] + 0.712), -0.627 - levels[-1], length - 0.282, 0.097, 0.308, 4 * bays, 0.028)
        if tiers > 1:
            f.truss(slate, 0, h * 0.74, 0, length, 0.167, 0.229, 6 * bays, 0.038)
            for n in range(bays + 1):
                f.box(iron, (n - 0.5 * bays) * 1.598, h * (rows[-1] + 0.744), 0, 0.177, 0.142, 3.214, 0.188)
                f.box(frost, (n - 0.5 * bays) * 1.598, h * (rows[-1] + 0.814), 0.114, 0.113, 0.081, 0.399, 0.245)
    if lanes > 1:
        for n in range(bays + 1):
            x = (n - 0.5 * bays) * 1.598
            u = f.on(x, 0, levels[-1] + 0.837, a=Q)
            u.box(steel, 0, 0, 0, 3.267, 0.164, 0.132, 0.214)
            u.box(tin, 0, 0, 0.086, 1.199, 0.147, 0.089, 0.214)
        for h in D:
            f.box(rail, h * length * 0.5, 0, 0, 0.249, 0.201, 1.692 * tiers, 0.277)
    for i, y in enumerate(rows):
        for j, z in enumerate(levels):
            for n in range(bays):
                x = (n - (bays - 1) / 2) * 1.598
                t = i * tiers * bays + j * bays + n + 1
                u = w.part("独立舱段 · " + str(t), (0.339 * x, 0.539 * y, 0.749 * z + (0.83 if not z else 0.057))).on(
                    x, y, z
                )
                u.skin(
                    paint,
                    [
                        (-0.793, 0, 0, 1.142, 1.298),
                        (-0.634, 0, 0, 1.421, 1.58),
                        (0.634, 0, 0, 1.421, 1.58),
                        (0.793, 0, 0, 1.141, 1.293),
                    ],
                    0.371,
                    (0, 2, 4, 6) if bays <= 2 else (),
                    0.331,
                    iron,
                    steel,
                )
                for h in D:
                    if h * y < 0:
                        continue
                    u.box(rail, 0, h * 0.712, 0.086, 1.279, 0.068, 1.076, 0.218)
                    u.box(paint, 0, h * 0.755, 0.162, 1.033, 0.073, 0.852, 0.328)
                    for r in range(5):
                        s = u.on((r - 2) * 0.221, h * 0.799, 0.159, p=0.141)
                        s.box(steel, 0, 0, 0, 0.059, 0.065, 0.732)
                        s.box(tin, 0, h * 0.033, 0.249, 0.037, 0.026, 0.129)
                    u.box(steel, 0, h * 0.797, -0.317, 1.239, 0.109, 0.109)
                    u.strip(mark, -0.236, h * 0.798, 0.471, 0.387, 6, 0.018)
                    u.box(tin, -0.636, h * 0.714, 0.031, 0.133, 0.176, 1.432, 0.323)
                if z >= 0:
                    u.panel(tin, 0, 0, 0.796, 1.003, 0.904, 0.086, 0.311)
                    u.box(iron, 0, 0, 0.857, 0.711, 0.457, 0.042, 0.31)
                    u.box(paint, 0, 0, 0.887, 0.509, 0.382, 0.031, 0.28)
    for h, t in zip(D, ("尾", "首")):
        f = w.part(t + "端 · 堆叠闸", (0.993 * h, 0, 0.228)).on(a=Q * (1 - h))
        for y in rows:
            for z in levels:
                u = f.on(length * 0.5, y, z)
                u.hatch(steel, 0.032, 0, 0, 1.33, 1.482, 0.129, 0.261, 10)
                for s in D:
                    u.box(tin, 0.173, s * 0.264, 0, 0.099, 0.071, 1.191, 0.264)
                    for h1 in D:
                        u.box(iron, 0.202, s * 0.263, h1 * 0.416, 0.071, 0.133, 0.094, 0.328)
                u.box(ember, 0.186, 0, 0.116, 0.038, 0.191, 0.077)
    if k == 5018:
        # The two-cell caddy can be lifted out by a single overhead bail.
        f = w.part("双舱共用吊耳", (0.136, 0, 0.989))
        for h in D:
            u = f.on(0, h * 0.476, 0.812)
            for d in D:
                u.tie(steel, (d * 1.302, 0, -0.096), (d * 0.657, 0, 0.673), 0.156, 0.173)
                u.tie(jade, (d * 1.302, 0, -0.011), (d * 0.247, 0, 0.367), 0.127, 0.152)
                u.shaft_x(iron, 1.286 * d, 0, 0.073, 0.171, 0.396, 12)
            u.box(jade, 0, 0, 0.581, 1.451, 0.216, 0.236, 0.483)
        f.on(a=Q).shaft_x(tin, 0, 0, 1.407, 0.187, 1.343, 12)
        f.on(a=Q).shaft_x(oxide, 0, 0, 1.407, 0.218, 0.476, 12)
    return w.finish((4.633, -6.299, 3.322))


def ledger(k):
    """A separate sealed receipt drawer is carried above each chute.
    Two custody tags enter the recessed bridge from opposite sides."""
    if k in (5024, 5025, 5027):
        return registry(k)
    w = Plant(k, tin, lapis, ion)
    f = w.part("交割总闸", (-0.608, 0.02, -0.71))
    f.skin(
        steel,
        [
            (-0.871, 0, -0.109, 2.081, 2.327),
            (-0.651, 0, -0.081, 2.353, 2.68),
            (-0.251, 0, -0.116, 2.219, 2.031),
            (0.277, 0, -0.241, 1.724, 1.462),
            (0.716, 0, -0.197, 0.492, 1.687),
        ],
        0.413,
        (0, 2, 4, 6),
        0.297,
        lapis,
        tin,
    )
    f.panel(rail, 0.057, 0, -1.227, 1.506, 2.273, 0.436, 0.339, 0.849)
    f.panel(frost, 0.094, 0, -1.396, 1.64, 2.587, 0.242, 0.348, 0.937)
    f.on(a=Q * 2).hatch(lapis, 0.897, 0, -0.146, 1.847, 1.627, 0.066, 0.211, 12)
    for h, t in zip(D, ("入库", "出库")):
        u = w.part(t + "凭证柜", (0.132, h * 1.193, 0.189)).on(-0.042, h * 0.702, 0.127)
        u.on(p=Q).skin(
            tin,
            [
                (-1.224, 0, 0, 0.697, 1.064),
                (-0.881, 0, -0.034, 0.996, 1.376),
                (0.374, 0, -0.059, 1.034, 1.484),
                (1.093, 0, 0.014, 0.959, 1.307),
                (1.32, 0, 0.119, 0.729, 0.927),
            ],
            0.481,
            (0, 2, 4, 6),
            0.296,
            lapis,
            steel,
        )
        u.hatch(steel, 0.734, 0, -0.357, 0.885, 0.934, 0.056, 0.174, 7)
        u.box(lapis, 0.694, 0.478 * h, 0.019, 0.283, 0.107, 1.814, 0.332)
        u.box(tin, 0.824, 0.49 * h, 0.286, 0.114, 0.121, 0.676, 0.264)
        u.strip(ion, 0.066, h * 0.53, 0.514, 0.791, 6, 0.014)
        for q in D:
            u.box(steel, 0.751, 0.358 * q, 0.123, 0.161, 0.082, 0.922, 0.348)
            u.box(sienna, 0.794, 0.364 * q, 0.161, 0.107, 0.113, 0.337, 0.318)
        u.box(iron, -0.039, 0.414 * h, 0.041, 0.974, 0.184, 1.644, 0.234)
        for j in range(5):
            u.box(lapis, -0.138, 0.516 * h, (j - 2) * 0.284, 0.786, 0.116, 0.244, 0.279)
            u.box(tin, -0.251, 0.59 * h, (j - 2) * 0.284, 0.174, 0.038, 0.177, 0.33)
        u.panel(lapis, -0.073, 0, 1.187, 1.197, 1.081, 0.337, 0.347)
        u.panel(iron, -0.168, 0, 1.351, 0.631, 0.793, 0.119, 0.264)
        u.box(frost, -0.163, 0, 1.418, 0.481, 0.587, 0.068, 0.291)
    f = w.part("审计器", (0.933, 0, 0.943))
    f.panel(tin, 0.459, 0, 0.761, 1.008, 1.853, 0.993, 0.428, 0.727, -0.134)
    f.hatch(lapis, 1.003, 0, 0.654, 1.425, 0.659, 0.111, 0.211, 8)
    for h in D:
        f.box(rail, 0.634, 0.89 * h, 0.468, 0.504, 0.231, 0.571, 0.333)
        f.strip(mark, 0.499, 0.956 * h, 0.433, 0.316, 4, 0.017)
        f.box(aqua, 1.118, h * 0.418, 0.597, 0.024, 0.41, 0.052)
    bearing(f.on(1.073, 0, 0.656, p=-Q), 0.228, sienna, day)
    f.box(iron, 0.189, 0, 1.294, 0.893, 0.463, 0.172, 0.339)
    f.box(ion, 0.264, 0, 1.391, 0.472, 0.17, 0.021, 0.194)
    if k == 5026:
        f = w.part("侧托 · 装卸缓冲器", (0, 0, -1.014))
        for h in D:
            f.on(y=h * 1.139).skin(
                iron,
                [
                    (-0.849, 0, 0.773, 0.209, 0.255),
                    (-0.538, 0.207 * h, 0.652, 0.39, 0.367),
                    (0.311, 0.439 * h, -0.914, 0.448, 0.404),
                    (0.921, 0.519 * h, -1.116, 0.212, 0.201),
                ],
                0.5,
                (0, 2, 4, 6),
                0.327,
                gold,
                tin,
            )
            f.box(tin, 0.109, 1.456 * h, -1.24, 1.668, 0.392, 0.339, 0.394)
            f.box(sienna, 0.054, h * 1.437, -1.421, 1.879, 0.537, 0.164, 0.441)
        f.box(iron, -0.114, 0, -1.321, 0.441, 2.893, 0.347, 0.119)
    elif k == 5028:
        f = w.part("双层凭证 · 索引抽屉", (0, 0, -1.119))
        f.panel(slate, 0, 0, -1.884, 1.623, 2.421, 1.061, 0.377)
        f.panel(tin, 0, 0, -2.393, 1.81, 2.557, 0.213, 0.423)
        for h in D:
            f.box(iron, 0.833, h * 0.527, -1.914, 0.271, 0.993, 0.746, 0.385)
            f.box(oxide, 0.917, h * 0.527, -1.936, 0.214, 0.827, 0.594, 0.328)
            f.box(tin, 1.071, h * 0.527, -1.811, 0.122, 0.469, 0.102)
            f.box(gold, 0.064, 0.978 * h, -1.904, 1.521, 0.319, 0.419, 0.377)
    return w.finish((6.417, -4.782, 3.383))


def safe(k):
    """An armoured strongbox on a pair of suspension skids.
    The nose is a circular vault door surrounded by sliding dogs."""
    w = Plant(k, steel, sienna, lamp)
    f = w.part("弧面外壳", (-0.886, 0, 0.212))
    loom(
        f,
        [
            (-1.346, 0, -0.043, 0.741, 0.707),
            (-1.116, 0, 0.003, 1.12, 1.132),
            (-0.545, 0, 0.019, 1.176, 1.179),
            (0.541, 0, 0.009, 1.227, 1.196),
            (0.854, 0, 0, 1.102, 1.053),
            (0.983, 0, 0, 1.032, 1.037),
        ],
        steel,
        12,
        power=3.313,
        accent=tin,
    )
    f.on(a=2 * Q).hatch(sienna, 1.388, 0, -0.063, 1.617, 1.621, 0.049, 0.389, 9)
    for h in D:
        u = f.on(0, h * 0.662, -1.121)
        u.panel(iron, -0.017, 0, 0, 2.351, 0.463, 0.473, 0.394, 0.761)
        u.box(tin, 0.013, 0, -0.298, 2.609, 0.536, 0.166, 0.409)
        u.truss(alloy, -0.096, 0, -0.118, 1.992, 0.563, 0.274, 7, 0.044)
        f.box(gold, -0.137, h * 0.682, -1.464, 1.812, 0.413, 0.028, 0.261)
    for h, side in zip(D, ("内", "外")):
        u = w.part(side + "层 · 复合重甲", (0, h * 1.132, 0.494)).on(r=-Q * h)
        u.skin(
            slate,
            [
                (-1.147, 0, 0.891, 1.397, 0.219),
                (-0.868, 0, 1.071, 1.841, 0.427),
                (0.266, 0, 1.103, 1.82, 0.431),
                (0.872, 0, 0.938, 1.473, 0.317),
            ],
            0.512,
            (0, 2, 4, 6),
            0.26,
            sienna,
            steel,
        )
        u.panel(sienna, -0.179, 0, 1.243, 1.411, 1.472, 0.342, 0.483)
        u.panel(iron, -0.077, 0, 1.431, 1.144, 1.031, 0.107, 0.283)
        for j in range(5):
            u.box(tin, (j - 2) * 0.217 - 0.024, 0, 1.502, 0.177, 0.716, 0.117, 0.463)
        u.box(lamp, -0.253, 0.437, 1.5, 0.441, 0.052, 0.028)
    f = w.part("多重密封门", (1.261, 0, 0.016)).on(0.984, p=-Q)
    collar(f, 0.956, tin, 0.092, 14)
    f.shaft(basalt, 0, 0, 0.084, 0.821, 0.269, 36)
    f.shaft(sienna, 0, 0, 0.229, 0.749, 0.139, 28, 0.846)
    f.shaft(iron, 0, 0, 0.317, 0.573, 0.177, 18, 0.831)
    bearing(f.on(z=0.392), 0.351, gold, lime)
    for a in pitch(7):
        u = f.on(a=a)
        u.panel(tin, 0.707, 0, 0.374, 0.692, 0.261, 0.156, 0.418, 0.752)
        u.box(alloy, 0.733, 0, 0.469, 0.343, 0.139, 0.041, 0.212)
        u.box(lamp, 0.519, 0, 0.467, 0.061, 0.155, 0.026)
    if k in (5058, 5059):
        n = 2 if k == 5058 else 3
        for i in range(n):
            x = -1.009 - i * 0.804
            u = w.part("延伸仓 · " + str(i + 1), (-0.428 * (i + 1), 0, 0)).on(x)
            u.shaft_x(iron, -0.415, 0, 0, 1.189, 0.827, 12)
            u.shaft_x(tin, -0.411, 0, 0, 1.242, 0.64, 12)
            for a in pitch(8, 0.5):
                t = u.on(r=a)
                t.panel(sienna if k == 5058 else lapis, -0.409, 0, 1.121, 0.548, 0.733, 0.216, 0.34)
                t.box(steel, -0.416, 0, 1.247, 0.127, 0.671, 0.076, 0.329)
                t.box(lamp, -0.353, 0, 1.241, 0.031, 0.461, 0.069)
        f = w.part("背板 · 防撞节", (-1.373, 0, 0.195))
        x = -1.009 - n * 0.804
        f.shaft_x(steel, x, 0, 0, 1.273, 0.319, 12, 1.063)
        f.shaft_x(iron, x - 0.18, 0, 0, 0.878, 0.131, 12, 0.839)
        f.shaft_x(tin, x - 0.248, 0, 0, 0.718, 0.083, 12, 0.639)
        for h in D:
            f.box(iron, (x - 0.134) / 2, h * 0.811, -1.264, -x + 0.381, 0.378, 0.274, 0.39)
            f.box(tin, x + 0.334, h * 0.811, -1.373, 0.879, 0.429, 0.159, 0.34)
            f.box(sienna if k == 5058 else lapis, x + 0.152, h * 1.131, 0.409, 0.439, 0.312, 0.561, 0.212)
        if k == 5059:
            f = w.part("背负锁销", (-1.12, 0.02, 1.047))
            for h in D:
                f.shaft_x(slate, -1.27, h * 0.568, 1.187, 0.236, 3.576, 12)
                for q in range(4):
                    f.shaft_x(lapis, -2.821 + 0.781 * q, h * 0.568, 1.187, 0.287, 0.242, 12)
                f.shaft_x(day, 0.527, h * 0.568, 1.179, 0.142, 0.038)
            f.panel(tin, -1.073, 0, 1.403, 0.782, 1.924, 0.239, 0.393)
    elif k == 5060:
        f = w.part("封装校验块", (0.061, 0.02, 0.984))
        f.panel(steel, -0.136, 0, 1.198, 1.971, 1.518, 0.379, 0.421, 0.819)
        f.panel(jade, 0.177, 0, 1.424, 1.086, 0.988, 0.233, 0.383, 0.779)
        f.panel(iron, 0.132, 0, 1.567, 0.721, 0.684, 0.128, 0.335)
        f.box(lime, 0.113, 0, 1.643, 0.447, 0.071, 0.051, 0.181)
        for h in D:
            f.box(slate, -0.263, h * 0.796, 1.347, 1.486, 0.117, 0.183, 0.253)
            f.tie(iron, (-0.868, h * 0.426, 0.814), (-1.221, h * 0.891, 1.587), 0.134, 0.161)
            f.tie(rail, (-1.22, h * 0.891, 1.572), (0.431, h * 0.996, 1.591), 0.12, 0.143)
            f.tie(tin, (0.43, h * 0.996, 1.576), (0.722, h * 0.678, 0.752), 0.162, 0.145)
    elif k == 5061:
        for h, t in zip(D, ("前", "后")):
            f = w.part(t + "面 · 加固围箍", (0.758 * h, 0, 0.169)).on(0.842 * h, 0, 0.012, p=-Q * h)
            around(f, iron, 1.312, 0.229, 0.197, 0.351, 12)
            around(f, oxide, 1.397, 0.087, 0.21, 0.237, 12)
            for a in pitch(8, 0.5):
                f.on(a=a).panel(tin, 1.288, 0, 0.267, 0.237, 0.394, 0.439, 0.439)
        f = w.part("横拉筋", (0.472, 0.13, 0.341))
        for a in pitch(4, 0.5):
            u = f.on(r=a)
            u.box(steel, 0, 0, 1.348, 2.257, 0.481, 0.229, 0.429)
            u.box(oxide, 0, 0, 1.416, 1.749, 0.421, 0.176, 0.383)
            u.strip(lamp, 0.072, 0.173, 1.501, 1.173, 8, 0.018)
    if k == 5061:
        f = w.part("重型防爆托座", (0, 0, -1.017))
        for h in D:
            s = f.on(x=0.751 * h, a=Q)
            s.skin(
                oxide,
                [
                    (-2.006, 0, -1.672, 0.276, 0.286),
                    (-1.769, 0, -1.509, 0.416, 0.571),
                    (-1.129, 0, -1.047, 0.512, 0.734),
                    (0, 0, -1.208, 0.513, 0.433),
                    (1.124, 0, -1.046, 0.519, 0.742),
                    (1.767, 0, -1.491, 0.431, 0.583),
                    (2.025, 0, -1.671, 0.28, 0.296),
                ],
                0.389,
                (0, 2, 4, 6),
                0.251,
                steel,
                alloy,
            )
            for d in D:
                s.box(iron, d * 1.791, 0, -1.863, 0.656, 0.791, 0.181, 0.524)
                s.tie(tin, (d * 1.748, 0, -1.346), (d * 1.337, 0, -0.256), 0.15, 0.224)
    elif k == 5060:
        f = w.part("翻起式双签柄", (-0.763, 0, 0.937))
        for h in D:
            f.tie(tin, (-0.629, 0.37 * h, 1.279), (-1.69, 0.493 * h, 2.031), 0.23, 0.178)
            f.tie(jade, (-0.967, 0.487 * h, 0.851), (-1.676, 0.491 * h, 2.017), 0.24, 0.212)
        f.on(-1.687, 0, 2.016, a=Q).shaft_x(jade, 0, 0, 0, 0.226, 1.291, 12)
        f.on(-1.687, 0, 2.016, a=Q).shaft_x(steel, 0, 0, 0, 0.261, 0.624, 12)
    elif k == 5058:
        for h in D:
            f = w.part("侧锁托 · " + ("左" if h < 0 else "右"), (-0.398, h * 0.871, 0.117)).on(
                -1.266, 1.426 * h, -0.041
            )
            f.skin(
                steel,
                [
                    (-1.269, 0, -0.111, 0.158, 0.389),
                    (-0.862, 0, 0, 0.71, 0.894),
                    (0.534, 0.097 * h, 0, 0.782, 1.056),
                    (0.817, 0, 0, 0.648, 0.974),
                    (1.197, -0.268 * h, 0.114, 0.37, 0.566),
                ],
                0.54,
                (0, 2, 4, 6),
                0.283,
                sienna,
                tin,
            )
            f.box(sienna, -0.077, 0.436 * h, 0.157, 1.132, 0.183, 0.546, 0.417)
            f.strip(lamp, -0.093, 0.53 * h, 0.157, 0.87, 7, 0.036)
            f.tie(iron, (-0.868, 0.182 * h, 0), (-1.216, -0.467 * h, 0.423), 0.179, 0.184)
    return w.finish((5.924, -5.284, 3.011))
