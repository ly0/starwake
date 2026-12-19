"""Starwake • satellite control towers. All measurements in the Z-up casting frame.

One artist's plan covers three ratings. Size changes the structure of the
outboard hardware, while foundry and serial number remain market attributes.
Keep all bearings clear of the tower proper. Only the last group rotates.
"""

from itertools import pairwise
from math import cos, pi, sin, sqrt, tau

from cityworks import (
    D,
    Q,
    frost,
    gold,
    haze,
    mark,
    night,
    oxide,
    slate,
    steel,
    sulphur,
    vent,
)
from crownworks import (
    aqua,
    basalt,
    bone,
    claret,
    day,
    ember,
    flare,
    glaze,
    ion,
    jade,
    lamp,
    lapis,
    lime,
    opal,
    sienna,
    tin,
    violet,
)
from harbor_foundry import alloy, char, edge, iron, rail, sepia, solar, teal
from instrumentation import (
    Plant,
    around,
    bearing,
    collar,
    comb,
    derrick,
    loom,
    mirror,
    pitch,
    vane,
)


def spine(f, c, levels, faces=(0, 2, 4, 6), step=0.27, welt=slate, trim=None):
    """Z, radial offset, radial depth, transverse width at each deck."""
    f.on(p=Q).skin(
        c, [(z, 0, -r, d, w) for z, r, w, d in levels], panels=faces, step=step, trim=trim or f.g.yard.paint, welt=welt
    )


def strop(f, c, points, width=0.024):
    """Bezier guy with tangent-continuous ends in the local XZ plane."""
    a, b, d, e = points
    x, z = a
    for j in range(1, 14):
        t = j / 13
        nextPoint = [
            u * (1 - t) ** 3 + v * 3 * (1 - t) ** 2 * t + w * 3 * (1 - t) * t * t + y * t**3
            for u, v, w, y in zip(a, b, d, e)
        ]
        nx, nz = nextPoint
        f.tie(c, (x, 0, z), (nx, 0, nz), width)
        x, z = nx, nz


def cabins(f, r, z, count=8, floors=3, glazed=False):
    """Polygonal watch decks with recessed rows of windows."""
    w = f.g.yard
    h = 0.075 * floors
    f.shaft(steel, 0, 0, z, r, h + 0.041, count, 1.033)
    for j, a in enumerate(pitch(count)):
        g = f.on(0, 0, z, a=a + pi / count)
        d = r * sin(pi / count)
        x = r * cos(pi / count)
        g.box(opal if glazed else night, x + 0.017, 0, 0, 0.081, 1.94 * d, h)
        for k in range(floors):
            y = (k + 0.5 - floors / 2) * 0.075
            g.on(x + 0.059, 0, y, a=Q).strip(
                w.light if k == floors - 1 else lamp if (k + j) % 3 else day,
                0,
                0,
                0,
                d * 1.823,
                max(4, int(d * 41)),
                0.014,
                0.64,
            )
        g.box(w.armor, x + 0.04, d, 0, 0.076, 0.028, h + 0.068)
        for sign in D:
            g.box(
                w.paint if j % 3 == 1 else tin, x - 0.012, 0, sign * (h * 0.5 + 0.018), 0.192, 2.07 * d, 0.044, 0.319
            )


def aerial(f, size, *, z=0, c=None, tip=flare):
    """Tapered instrument string. Its host frame can point down."""
    w = f.g.yard
    c = c or w.paint
    r = size * 0.091
    f.shaft(iron, 0, 0, z + 0.22 * size, r, 0.46 * size, 8, 0.68)
    f.shaft(c, 0, 0, z + 0.092 * size, r * 1.136, 0.17 * size, 8, 0.97)
    f.shaft(steel, 0, 0, z + 0.524 * size, r * 0.465, 0.263 * size, 8, 0.76)
    f.mast(0, 0, z + 0.607 * size, 0.393 * size, 0.229 * r, tip)
    for i, t in enumerate((0.161, 0.219, 0.365, 0.41, 0.564)):
        f.shaft(w.light if i == 1 else tin, 0, 0, z + t * size, r * (1.221 - 0.119 * i), 0.022 * size, 8)
    for j in D:
        f.tie(tin, (0, j * r * 1.068, z + size * 0.086), (0, j * r * 0.553, z + 0.54 * size), 0.217 * r)
        f.box(c, 0, r * 0.914 * j, z + size * 0.294, r * 0.835, r * 0.401, 0.083 * size)


def radar(w, pos, r, kind, shift=(0, 0, 1.49)):
    """Bearing stem seats into the last deck. Axis stays vertical in flight."""
    x, y, z = pos
    f = w.part(('双面相控阵', '寻星反射器', '三相测向仪', '跟踪天线')[kind], shift, 0.112 + 0.027 * kind, pos).on(
        x, y, z
    )
    f.shaft(iron, 0, 0, -0.036, 0.37 * r, 0.215, 10)
    bearing(f, r * 0.604, w.armor)
    if kind == 1:
        f.shaft(slate, 0, 0, 0.497 * r, r * 0.156, r * 0.61, 8)
        mirror(f.on(0.054 * r, 0, 0.949 * r, a=-Q, p=-0.982), r, 0.311, w.paint, 9)
    elif kind == 2:
        for a in pitch(3):
            u = f.on(a=a)
            u.tie(steel, (0, 0, 0.132 * r), (0.911 * r, 0, 0.306 * r), 0.058)
            u.box(w.armor, 0.943 * r, 0, 0.35 * r, 0.097, 0.121, 0.131, 0.24)
            u.mast(0.943 * r, 0, 0.38 * r, 1.187 * r, 0.013, w.light)
            u.box(w.paint, 0.943 * r, 0, 0.71 * r, 0.074, 0.081, 0.51 * r, 0.3)
        f.mast(0, 0, 0.12 * r, 1.842 * r, 0.017)
    else:
        f.shaft(tin, 0, 0, 0.649 * r, 0.169 * r, 0.911 * r, 10)
        for j in D:
            u = f.on(y=j * 0.135 * r, z=0.811 * r, a=0 if j == -1 else pi, r=0.098)
            if kind:
                u.truss(w.paint, 0, 0, 0, r * 2.974, r * 0.209, r * 0.373, 6, 0.016)
                for sign in D:
                    u.mast(sign * 1.39 * r, 0, 0, 0.586 * r, 0.011, w.light)
            else:
                u.panel(w.armor, 0, 0, 0, r * 2.169, r * 0.251, r * 0.854)
                u.box(opal, 0, -0.151 * r, 0, r * 1.987, 0.031, r * 0.678, 0.31)
                for k in range(4):
                    u.strip(
                        w.light if k == 1 else steel,
                        0,
                        -0.151 * r - 0.015,
                        (k - 1.5) * 0.152 * r,
                        1.82 * r,
                        11,
                        0.017,
                        0.78,
                    )
        f.mast(0, 0, 0.977 * r, 0.731 * r, 0.013)


def needle(w, s):
    """Two offset banks of polar computers straddle an exposed data spine."""
    f = w.part('极轴 · 计算主井')
    spine(
        f,
        steel,
        [
            (-2.412, 0, 0.153, 0.146),
            (-1.431, 0, 0.346, 0.304),
            (-0.641, 0.06, 0.488, 0.432),
            (-0.222, 0, 0.399, 0.422),
            (0.625, 0, 0.313, 0.344),
            (1.714, 0, 0.156, 0.186),
        ],
        (2, 6),
        trim=frost,
    )
    cabins(f, 0.326, -0.385, 8, 3 + s, True)
    for sign in D:
        f.box(lapis, 0.011, 0.194 * sign, 0.585, 0.23, 0.061, 1.362, 0.339)
        f.box(w.light, 0, 0.228 * sign, 0.696, 0.036, 0.014, 0.771)
    f = w.part('下行定时标', -1.32)
    spine(
        f,
        w.armor,
        [
            (-2.399, 0, 0.161, 0.18),
            (-1.768, 0, 0.622, 0.335),
            (-1.511, 0, 0.656, 0.479),
            (-1.124, 0.023, 0.599, 0.427),
            (-0.713, -0.059, 0.433, 0.39),
        ],
        (0, 2, 6),
        0.184,
        trim=w.paint,
    )
    aerial(f.on(0, 0, -2.32, r=pi), 0.916)
    for k in D:
        g = f.on(0, 0.226 * k, -1.469, r=-k * Q)
        comb(g, slate, 0.395, 0.332, 5)
    count = s + 2
    for sign in D:
        f = w.part('极夜机列' if sign < 0 else '极昼机列', (1.53 * sign, 0, 0.42)).on(a=pi if sign < 0 else 0)
        reach = 0.557 + 0.235 * s + (0.073 if sign < 0 else 0.0)
        top = 2.721 - 0.674 * (sign > 0) + 0.156 * s
        f.skin(
            iron,
            [(0.051, 0, 0.417, 0.423, 0.681), (0.61 * reach, 0, 0.468, 0.364, 0.475), (reach, 0, 0.613, 0.192, 0.227)],
            panels=(0, 4),
        )
        spine(
            f,
            w.armor,
            [
                (0.228, reach * 0.609, 0.293, 0.214),
                (0.532, reach * 0.694, 0.444, 0.387),
                (1.111, reach * 0.849, 0.485, 0.453),
                (top - 0.275, reach, 0.374, 0.241),
                (top, reach - 0.061, 0.261, 0.139),
            ],
            (0, 2, 6),
            0.241,
            slate,
            lapis,
        )
        for h in D:
            f.tie(tin, (reach * 0.64, h * 0.183, 0.512), (0.11, h * 0.136, -0.166), 0.082)
            f.tie(w.light, (reach * 0.86, h * 0.232, 1.117), (reach, h * 0.121, top - 0.259), 0.021)
            f.mast(reach - 0.03 + 0.069 * h, 0, top - 0.05, 0.275 + 0.115 * (h > 0), 0.015)
        for i in range(count):
            t = 0.255 * i
            x = reach + 0.173 + 0.054 * i
            g = f.on(x, 0, 0.98 + t, p=0.141)
            g.box(w.paint, 0.037, 0, 0, 0.253, 0.486, 0.19, 0.162)
            g.box(opal, 0.166, 0, 0.006, 0.046, 0.42, 0.113)
            g.on(0.191, 0, 0.001, a=Q).strip(day, 0, 0, 0, 0.346, 9, 0.013, 0.57)
        if s > 0:
            lateral = 1 if s == 2 else -sign
            g = f.on(reach * 0.623, 0, 0.711, a=Q * lateral, p=-0.194)
            g.truss(steel, 0.43 * s, 0, 0, 0.861 * s, 0.169, 0.189, 5 * s, 0.023)
            g.mast(0.843 * s, 0, 0.061, 0.486, 0.017)
            g.box(lapis, 0.768 * s, 0, 0.0, 0.231, 0.256, 0.282, 0.23)
            g.box(w.light, 0.888 * s, 0, 0, 0.019, 0.226, 0.058)
    if s:
        f = w.part("下层液冷栅" if s == 2 else "电源支板", (0, 0, -1.481))
        for h in D:
            g = f.on(a=pi if h < 0 else 0)
            if s == 2:
                g.skin(
                    slate,
                    [
                        (0.104, 0, -1.403, 0.437, 0.626),
                        (0.45, 0, -1.58, 0.348, 0.506),
                        (0.938, 0, -1.787, 0.215, 0.265),
                    ],
                    panels=(0, 4),
                )
                spine(
                    g,
                    w.armor,
                    [
                        (-2.653, 1.073, 0.11, 0.097),
                        (-1.909, 0.946, 0.376, 0.236),
                        (-1.701, 0.896, 0.359, 0.352),
                        (-0.803, 0.753, 0.172, 0.196),
                    ],
                    trim=lapis,
                )
                g.tie(tin, (0.128, 0, -0.623), (0.752, 0, -0.985), 0.067)
                g.tie(w.light, (0.879, -0.082, -1.133), (1.034, -0.15, -1.75), 0.038)
                g.on(0.908, 0, -1.46, p=-Q + 0.16).box(lapis, 0, 0, 0.074, 0.459, 0.244, 0.096, 0.16)
                g.on(1.051, 0, -2.508, r=pi).mast(0, 0, 0, 0.51, 0.019)
            else:
                g.on(x=0.249, z=-1.401, p=0.243).truss(tin, 0.488, 0, 0, 1.069, 0.265, 0.211, 5, 0.021)
                g.on(x=0.557, z=-1.307, r=Q, p=-0.07).box(lapis, 0.544, 0, 0, 0.945, 0.271, 0.061, 0.34)
                g.mast(1.213, 0, -1.259, 0.63, 0.021)
    radar(w, (0, 0, 1.703), 0.253, 2)
    return (3.83, -7.52, 2.146)


def slag(w, s):
    """Refinery scaffold around two heavy bus lines, with offset expanders."""
    f = w.part('铜砧 · 输电桁架')
    f.on(p=Q).truss(w.paint, 0.04, 0, 0, 4.284, 0.375, 0.329, 16, 0.041)
    for side in D:
        f.shaft(iron, side * 0.098, 0, 0, 0.088, 4.199, 12)
        f.shaft(w.armor, side * 0.098, 0, 0.195, 0.101, 0.399, 10)
    cabins(f, 0.404, 0.197, 6, 3 + s)
    f = w.part('引流桩', -1.431)
    spine(
        f,
        w.armor,
        [(-2.389, 0, 0.147, 0.201), (-2.11, 0, 0.52, 0.499), (-1.836, 0, 0.431, 0.458), (-1.509, 0, 0.33, 0.353)],
        step=0.197,
    )
    aerial(f.on(z=-2.33, r=pi), 0.877)
    for j in D:
        g = f.on(a=pi if j > 0 else 0)
        g.truss(iron, 0.621, 0, -2.08, 0.905, 0.135, 0.169, 5, 0.019)
        g.on(1.01, 0, -1.983, r=pi).mast(0, 0, 0, 0.414, 0.018)
        g.box(w.paint, 1.027, 0, -2.055, 0.113, 0.207, 0.193, 0.231)
        g.tie(tin, (0.146, 0, -1.394), (1.01, 0, -2.039), 0.035)
    f = w.part('吊运机舱', 1.381)
    f.skin(
        slate,
        [
            (-0.66, 0, 2.23, 0.231, 0.275),
            (-0.29, 0, 2.198, 0.612, 0.442),
            (0.279, 0, 2.168, 0.546, 0.561),
            (0.484, 0, 2.03, 0.438, 0.311),
        ],
        panels=(0, 2, 4, 6),
        step=0.163,
        trim=oxide,
    )
    f.on(0, 0, 2.405).box(steel, -0.092, 0, 0.035, 0.407, 0.424, 0.096, 0.13)
    f.mast(0.243, 0.139, 2.383, 0.675, 0.022)
    f.mast(0.31, 0.116, 2.241, 0.621, 0.014, day)
    for idx, j in enumerate(D):
        u = f.on(y=0.276 * j, z=2.12, r=-Q * j)
        u.box(w.armor, 0, 0, 0, 0.49, 0.321, 0.135, 0.13)
        u.strip(day, -0.041, 0, 0.068, 0.338, 8, 0.019)
    for j in D:
        f = w.part('热交换排架' if j < 0 else '偏心输电臂', (j * 1.557, 0.156, 0.17)).on(a=pi if j < 0 else 0)
        L = 0.781 + 0.401 * s + (0.29 if j < 0 else 0)
        z = 0.842 if j < 0 else -0.423
        f.truss(w.armor, L / 2, 0, z, L, 0.337, 0.219, 5 + 2 * s, 0.034)
        f.tie(iron, (0.081, 0, z - 0.691), (L, 0, z - 0.033), 0.054)
        f.tie(steel, (0.081, 0, z + 0.745), (L * 0.91, 0, z + 0.015), 0.029)
        for h in D:
            for b in range(1 + s):
                x = 0.547 + 0.366 * b
                height = 0.687 + 0.214 * (s - b)
                u = f.on(x, h * 0.232, z)
                u.box(steel, 0, 0, 0, 0.315, 0.251, 0.288, 0.35)
                u.shaft(w.armor, 0, 0, 0, 0.13, height, 10)
                for t in D:
                    v = u.on(z=t * height * 0.5, r=pi if t < 0 else 0)
                    v.shaft(iron, 0, 0, 0.017, 0.129, 0.116, 10, 0.661)
                    v.shaft(w.paint, 0, 0, -0.118, 0.14, 0.067, 10)
                    v.shaft(w.light, 0, 0, 0.066, 0.084, 0.042, 10)
                for n in range(3):
                    u.shaft(steel, 0, 0, (n - 1) * 0.108, 0.14, 0.044, 10)
        u = f.on(L, 0, z)
        u.panel(w.paint, 0, 0, 0, 0.28, 0.508, 0.483, 0.319)
        u.mast(0, 0, 0.16, 0.341, 0.022)
        u.on(0.022, 0, -0.128, r=pi).mast(0, 0, 0, 0.541, 0.018)
        if s > 0:
            g = f.on(0.035, 0, z - 0.137, a=-Q, p=-0.268)
            g.truss(tin, 0.398 * s, 0, 0, 0.826 * s, 0.206, 0.178, 5 * s, 0.026)
            comb(g.on(0.738 * s, 0, 0), w.armor, 0.389, 0.363, 5)
        if s == 2:
            g = f.on(0.018, 0, -1.09 if j < 0 else 1.511, p=-0.302 * j)
            g.truss(oxide, 0.553, 0, 0, 1.156, 0.242, 0.161, 6, 0.031)
            g.box(steel, 1.166, 0, 0.034, 0.46, 0.519, 0.318, 0.2)
            g.strip(w.light, 1.11, 0.26, 0.04, 0.274, 6, 0.029)
            g.on(1.357, 0, 0.037, p=-Q).mast(0, 0, 0, 0.518, 0.025)
    radar(w, (-0.137, 0, 2.51), 0.314, 3)
    return (4.398, -7.831, 2.515)


def cascade(w, s):
    """Petalled pressure farm suspended in a wide dish of branches."""
    f = w.part('雨庭 · 压力中室')
    loom(
        f.on(p=Q),
        [
            (-0.899, 0, 0, 0.09, 0.106),
            (-0.599, 0, 0, 0.269, 0.346),
            (0.005, 0, 0, 0.349, 0.411),
            (0.334, 0, 0, 0.363, 0.421),
            (0.733, 0, 0, 0.257, 0.301),
            (1.21, 0, 0, 0.198, 0.214),
        ],
        jade,
        9,
        0.911,
        accent=frost,
    )
    cabins(f, 0.417, 0.438, 12, 2 + s, True)
    f = w.part('回收脊', -1.439)
    loom(
        f.on(p=Q),
        [
            (-2.131, 0, 0, 0.065, 0.065),
            (-1.892, 0, 0, 0.214, 0.161),
            (-1.466, 0, 0, 0.193, 0.166),
            (-0.944, 0, 0, 0.121, 0.097),
            (-0.431, 0, 0, 0.164, 0.171),
        ],
        steel,
        6,
        accent=jade,
    )
    aerial(f.on(z=-2.014, r=pi), 1.24)
    for j in pitch(s + 3):
        g = f.on(a=j)
        g.tie(tin, (0.171, 0, -0.58), (0.294, 0, -1.441), 0.036)
        g.tie(steel, (0.114, 0, -1.914), (0.294, 0, -1.441), 0.059)
        g.mast(0.26, 0, -1.539, 0.407, 0.014, lime)
    f = w.part('冠部传感舱', 1.38)
    loom(
        f.on(p=Q),
        [
            (0.86, 0, 0, 0.191, 0.231),
            (1.354, 0, 0, 0.311, 0.318),
            (1.63, 0, 0, 0.286, 0.311),
            (2.144, 0, -0.043, 0.104, 0.143),
            (2.283, 0, -0.064, 0.078, 0.106),
        ],
        glaze,
        8,
        0.95,
        accent=jade,
    )
    for side in D:
        f.shaft(iron, -0.129, 0.231 * side, 1.756, 0.045, 0.394, 10)
        f.mast(-0.129, 0.231 * side, 1.892, 0.437, 0.012)
    l = 1.142 + 0.432 * s
    n = 3 + s
    f = w.part('枝状输送道', (0, 1.278, 0.38))
    for a in pitch(n, 0.411):
        g = f.on(a=a)
        g.skin(
            w.armor,
            [
                (0.104, 0, 0.991, 0.438, 0.368),
                (0.528, 0, 1.196, 0.443, 0.286),
                (0.781 * l, 0, 1.17, 0.276, 0.214),
                (l, 0, 0.948, 0.212, 0.21),
            ],
            panels=(2, 4, 6),
            trim=jade,
            welt=frost,
        )
        g.tie(steel, (0.216, 0, 0.572), (0.681 * l, 0, 1.143), 0.083)
        for d in D:
            strop(g.on(y=0.066 * d), w.paint, [(0.154, -1.665), (0.847 * l, -1.372), (l, -0.789), (l, 0.915)], 0.045)
        strop(g, w.light, [(0.154, -1.665), (0.847 * l, -1.372), (l, -0.789), (l, 0.915)], 0.018)
    f = w.part('外围水囊', (0, -1.156, 0.596))
    for a in pitch(n, 0.411):
        g = f.on(a=a, x=0)
        depth = 0.476 + s * 0.366
        loom(
            g.on(l, 0, 0.866, p=Q),
            [
                (-depth, 0, 0, 0.054, 0.064),
                (-0.64 * depth, 0, 0.036, 0.134, 0.121),
                (-0.091, 0, -0.04, 0.192, 0.205),
                (0.203, 0, -0.067, 0.177, 0.18),
                (0.377, 0, -0.054, 0.118, 0.116),
                (0.444, 0, 0.006, 0.032, 0.061),
            ],
            jade,
            6,
            0.966,
            n=22,
            accent=tin,
        )
        g.on(l, 0, 1.053).mast(0.077, 0, 0.182, 0.389, 0.017, lamp)
        around(g.on(x=l + 0.048), w.light, 0.195, 0.021, 0.848, 0.031, 20)
    if s:
        f = w.part('分流膜片', (-1.413, 0, -0.24))
        for a in pitch(2 + s, 0.275):
            u = f.on(a=a)
            u.skin(
                jade,
                [
                    (0.201, 0, -0.163, 0.234, 0.136),
                    (0.436, 0, -0.319, 0.362, 0.146),
                    (0.723, 0, -0.592, 0.261, 0.127),
                    (0.862, 0, -0.962, 0.081, 0.064),
                ],
                panels=(0, 4),
                welt=frost,
                trim=glaze,
                step=0.184,
            )
            u.tie(w.light, (0.737, 0, -0.586), (0.863, 0, -0.955), 0.028)
    radar(w, (0.058, 0, 2.292), 0.316, 1)
    return (3.75, -7.518, 2.64)


def abbey(w, s):
    """An unbroken row of vaulted power cells behind a curved heat shield."""
    f = w.part('御阶 · 主变电列')
    spine(
        f,
        iron,
        [(-1.549, 0, 0.217, 0.239), (-0.81, 0, 0.537, 0.377), (0.109, 0, 0.451, 0.427), (1.739, 0, 0.262, 0.282)],
        (2, 6),
        trim=gold,
    )
    for side in D:
        g = f.on(0, 0.187 * side, 0.44, r=-Q * side)
        for i in range(7 + 2 * s):
            x = 0.126
            y = (i - 3 - s) * 0.143
            g.box(gold, x, y, 0, 0.343, 0.093, 0.157, 0.299)
            g.box(w.light, x + 0.041, y, 0.073, 0.163, 0.043, 0.031)
    cabins(f, 0.422, -0.6, 10, 3, True)
    f = w.part('长阶尾锥', -1.497)
    loom(
        f.on(p=Q),
        [
            (-2.584, 0, 0, 0.051, 0.044),
            (-2.285, 0, 0, 0.121, 0.168),
            (-1.651, 0, 0, 0.227, 0.309),
            (-1.068, 0, 0.057, 0.287, 0.383),
            (-0.799, 0, 0.019, 0.265, 0.309),
        ],
        bone,
        7,
        0.922,
        accent=gold,
    )
    aerial(f.on(z=-2.393, r=pi), 0.919, c=gold)
    f = w.part('弧顶导流甲', 1.604)
    loom(
        f.on(p=Q),
        [
            (0.889, 0, 0.139, 0.119, 0.147),
            (1.513, 0, 0.264, 0.283, 0.354),
            (2.039, 0, 0.363, 0.379, 0.451),
            (2.526, 0, 0.359, 0.327, 0.387),
            (2.989, 0, 0.133, 0.161, 0.191),
            (3.277, 0, -0.139, 0.024, 0.031),
        ],
        bone,
        11,
        0.946,
        2.64,
        40,
        accent=gold,
    )
    for j in D:
        g = f.on(y=0.216 * j)
        g.tie(gold, (0.104, 0, 0.959), (-0.169, 0, 1.763), 0.066)
        g.mast(-0.036, 0, 1.059, 0.495, 0.021, day)
    f = w.part('侧壁母线', (1.348, 0, 0.19))
    for j in D:
        g = f.on(a=Q * j)
        g.skin(
            gold,
            [
                (0.151, 0, 0.011, 0.357, 0.219),
                (0.554, 0, 0.007, 0.491, 0.285),
                (0.826, 0, 0.029, 0.271, 0.214),
                (1.338 + 0.244 * s, 0, 0.368, 0.073, 0.059),
            ],
            panels=(0, 2, 4),
            trim=bone,
        )
        g.tie(tin, (0.218, 0, -0.466), (0.786, 0, -0.046), 0.088)
        g.mast(1.29 + 0.244 * s, 0, 0.268, 0.259, 0.012)
    for j in D:
        f = w.part('左列长拱' if j < 0 else '右列长拱', (0, j * 1.396, 0.206)).on(a=Q * j)
        for i in range(s + 1):
            r = 0.491 + i * 0.38
            top = 1.624 + 0.207 * s - 0.537 * i
            low = -1.641 - 0.167 * s + 0.36 * i
            g = f.on(x=r)
            loom(
                g.on(p=Q),
                [
                    (low, 0, 0, 0.052, 0.029),
                    (low * 0.411, 0, -0.082, 0.132, 0.111),
                    (-0.046, 0, -0.048, 0.211, 0.138),
                    (0.294, 0, -0.066, 0.197, 0.128),
                    (top * 0.691, 0, 0.071, 0.143, 0.086),
                    (top, 0, 0.14, 0.054, 0.026),
                ],
                bone if i % 2 == 0 else gold,
                6,
                0.956,
                2.667,
                24,
                accent=sienna,
            )
            g.tie(w.light, (0, 0, low), (0.104, 0, low * 0.411), 0.021)
            g.on(-0.123, 0, top - 0.089).mast(0, 0, 0, 0.324, 0.012)
            g.on(0, 0, low + 0.064, r=pi).mast(0, 0, 0, 0.29, 0.012, lamp)
    if s == 1:
        f = w.part('扇形背鳍', (-1.29, 0, 0.375))
        for j in D:
            g = f.on(a=pi + 0.562 * j)
            g.skin(
                bone,
                [
                    (0.173, 0, 0.232, 0.246, 0.183),
                    (0.672, 0, 0.642, 0.387, 0.427),
                    (1.367, 0, 0.81, 0.344, 0.783),
                    (1.604, 0, 1.034, 0.162, 0.687),
                    (1.687, 0, 1.472, 0.061, 0.146),
                ],
                b=0.66,
                panels=(2, 4, 6),
                step=0.244,
                trim=gold,
            )
            g.tie(gold, (0.24, 0, -0.379), (1.586, 0, 0.82), 0.092)
            g.tie(w.light, (0.423, 0, 0.512), (1.439, 0, 0.954), 0.131)
            g.mast(1.673, 0, 1.423, 0.428, 0.012, lamp)
            g.on(0.998, 0, 0.542, p=0.406).box(gold, 0, 0, 0, 0.815, 0.424, 0.037, 0.227)
    elif s == 2:
        f = w.part('外围支拱', (0.571, 0, -1.544))
        for j in D:
            g = f.on(a=pi if j < 0 else 0)
            loom(
                g.on(p=Q),
                [
                    (-2.161, 0, -0.142, 0.071, 0.058),
                    (-1.789, 0, -0.521, 0.154, 0.149),
                    (-1.456, 0, -1.177, 0.213, 0.125),
                    (-1.006, 0, -1.495, 0.217, 0.13),
                    (0.06, 0, -1.389, 0.275, 0.198),
                    (0.459, 0, -1.167, 0.221, 0.195),
                    (1.428, 0, -0.781, 0.138, 0.103),
                    (2.141, 0, 0, 0.151, 0.137),
                ],
                bone,
                8,
                0.975,
                accent=gold,
            )
            g.skin(
                gold,
                [(0.068, 0, 0.179, 0.418, 0.211), (0.671, 0, 0.44, 0.306, 0.271), (1.328, 0, 0.044, 0.231, 0.168)],
                panels=(0, 4),
                trim=bone,
            )
            strop(g, w.light, [(0.127, -0.153), (0.78, -0.373), (0.947, 0.562), (1.363, 0.15)], 0.031)
            g.on(1.47, 0, -1.043, r=pi).mast(0, 0, 0, 0.842, 0.02)
    g = w.part('下支座', (0.311, 0, -0.756))
    g.skin(
        steel,
        [(0.151, 0, -1.249, 0.283, 0.279), (0.469, 0, -1.36, 0.209, 0.173), (0.799, 0, -1.391, 0.138, 0.163)],
        panels=(0, 4),
    )
    radar(w, (0.749, 0, -1.288), 0.223, 0, (0.714, 0, -1.427))
    return (6.348, -4.413, 1.913)


def mantle(w, s):
    """A deep triangular armature, inset behind sail-like cooler blades."""
    f = w.part('夜幕 · 低温总线')
    top = 2.02 + 0.251 * s
    spine(
        f,
        slate,
        [
            (-1.909, 0, 0.178, 0.147),
            (-1.014, 0, 0.392, 0.376),
            (-0.576, 0, 0.378, 0.364),
            (0.664, 0, 0.177, 0.159),
            (top, 0, 0.286, 0.254),
        ],
        (0, 6),
        0.293,
        welt=tin,
    )
    for t in (-1.173, 0.056, 0.369, 1.631):
        f.shaft(slate, 0, 0, t, 0.238, 0.105, 8)
        f.shaft(w.light, 0, 0, t, 0.244, 0.042, 8)
    f = w.part('底部冷井', -1.456)
    loom(
        f.on(p=Q),
        [
            (-2.611, 0, 0, 0.094, 0.124),
            (-2.332, 0, 0, 0.237, 0.284),
            (-1.629, 0, 0, 0.367, 0.423),
            (-1.468, 0, 0, 0.349, 0.387),
            (-1.013, 0, 0, 0.176, 0.246),
        ],
        lapis,
        8,
        0.912,
        3.467,
        24,
        accent=steel,
    )
    cabins(f, 0.354, -1.489, 8, 3 + s)
    aerial(f.on(z=-2.439, r=pi), 0.981)
    f = w.part('装甲塔楼', 1.584)
    f.skin(
        w.armor,
        [
            (-0.631, 0, top - 0.079, 0.216, 0.136),
            (-0.25, 0, top, 0.471, 0.311),
            (0.068, 0, top, 0.526, 0.423),
            (0.33, 0, top - 0.117, 0.268, 0.411),
        ],
        panels=(0, 2, 4, 6),
        step=0.152,
        trim=slate,
    )
    f.mast(-0.476, 0, top - 0.047, 0.751, 0.023)
    f.mast(-0.368, 0.06, top - 0.031, 0.619, 0.019, lamp)
    for i, a in enumerate(pitch(s + 2, 0.192)):
        f = w.part(('右翼芯板', '尾侧芯板', '左翼芯板', '艏侧芯板')[i], (1.658 * cos(a), 1.658 * sin(a), 0.092)).on(
            a=a
        )
        l = 1.263 + 0.276 * s
        z = -0.784 + 0.342 * s
        f.skin(
            iron,
            [(0.006, 0, -1.013, 0.331, 0.144), (0.54, 0, -0.833, 0.413, 0.211), (l, 0, z - 0.317, 0.226, 0.083)],
            panels=(2, 6),
            trim=lapis,
        )
        f.tie(steel, (0.062, 0, top - 0.093), (l, 0, z - 0.312), 0.104)
        f.tie(day, (0.164, 0, top - 0.664), (l * 0.83, 0, z - 0.383), 0.026)
        for j in range(2 + s):
            r = l * (0.64 + 0.353 * j / (1 + s))
            lo = z - 0.467 + 0.103 * j
            h = top - 0.218 - 0.335 * j
            spine(
                f,
                frost if j % 2 == 0 else lapis,
                [
                    (lo, r, 0.097, 0.123),
                    (lo + 0.412, r + 0.071, 0.219, 0.216),
                    (h - 0.366, r * 0.58, 0.265, 0.155),
                    (h, r * 0.44, 0.138, 0.083),
                ],
                (2, 6),
                0.277,
                tin,
                slate,
            )
            f.tie(w.light, (r + 0.162, -0.104, lo + 0.399), (r * 0.579 + 0.124, -0.076, h - 0.361), 0.022)
            f.tie(frost, (r * 0.435, 0, h - 0.061), (0.132, 0, h - 0.241), 0.051)
        f.mast(l + 0.028, 0, z - 0.111, 0.295, 0.016)
        if s == 2:
            f.tie(slate, (0.217, 0, -1.853), (l * 0.684, 0, -0.535), 0.116)
            g = f.on(x=l * 0.551, z=-0.828, p=0.884)
            comb(g, lapis, 0.696, 0.301, 7)
    radar(w, (0.046, 0, top + 0.218), 0.278, 0)
    return (5.249, -7.65, 1.912)


def crown(w, s):
    """Kiln below a crown of raised heat vanes, open lattice to the rear."""
    f = w.part('赤砧 · 高压竖炉')
    n = 5 + s
    r = 0.37 + 0.047 * s
    f.shaft(char, 0, 0, 0.279, r, 2.583, n * 2)
    for i, a in enumerate(pitch(n)):
        g = f.on(a=a)
        g.box(steel, r, 0, 0.25, 0.136, 0.157, 2.538, 0.414)
        for t in range(6):
            z = (t - 2) * 0.324
            g.box(oxide, r + 0.079, 0, z, 0.166, 0.304, 0.283, 0.289)
            g.box(w.light, r + 0.158, 0, z - 0.023, 0.02, 0.218, 0.042, 0.14)
    for z in (-0.961, -0.684, 0.867, 1.247):
        around(f, w.paint, r + 0.09, 0.202, z, 0.142, 2 * n)
    f = w.part('炉冠散热翼', 1.352)
    for i, a in enumerate(pitch(n)):
        g = f.on(a=a)
        reach = 1.079 + 0.292 * s
        z = 2.13 + 0.273 * (i % 2)
        g.tie(steel, (0.16, 0, 0.335), (r + 0.21, 0, 1.284), 0.123)
        g.skin(
            sienna,
            [
                (r * 0.79, 0, 1.029, 0.357, 0.508),
                (0.93, 0, 1.412, 0.334, 0.624),
                (reach, 0, z, 0.241, 0.756),
                (reach + 0.088, 0, z + 0.438, 0.141, 0.093),
            ],
            panels=(2, 4, 6),
            step=0.202,
            trim=oxide,
        )
        g.truss(tin, 0.5 * reach, 0, 1.373, reach, 0.111, 0.121, 7, 0.018)
        g.tie(w.light, (0.303, 0, 1.39), (reach, 0, z + 0.156), 0.039)
        g.tie(iron, (r, 0, -0.174), (reach, 0, z - 0.145), 0.036)
        g.mast(reach + 0.021, 0, z + 0.189, 0.529, 0.012)
    f = w.part('吊舱及观测层', -1.211)
    f.shaft(steel, 0, 0, -1.223, r * 0.953, 0.697, n * 2, 0.928)
    cabins(f, r + 0.102, -1.22, 10, 2 + s)
    f.on(p=Q).truss(steel, -2.007, 0, 0, 1.327, 0.264, 0.291, 7, 0.03)
    aerial(f.on(z=-2.459, r=pi), 0.832)
    for i in range(2 + s):
        a = i * tau / (2 + s) - 0.621
        g = f.on(a=a)
        g.truss(oxide, 0.441, 0, -2.08, 0.924, 0.256, 0.196, 4, 0.026)
        g.tie(steel, (0.292, 0, -1.394), (0.88, 0, -2.087), 0.046)
        g.box(char, 0.836, 0, -2.084, 0.246, 0.348, 0.375, 0.151)
        g.on(0.892, 0, -2.14, r=pi).mast(0, 0, 0, 0.437, 0.018)
        g.box(w.light, 0.96, 0, -2.097, 0.014, 0.311, 0.044)
    if s:
        f = w.part('抽气泵组', (0, -1.475, 0.177))
        for j in D:
            g = f.on(a=-0.336 + (pi if j < 0 else 0))
            l = 0.646 + s * 0.64
            g.truss(tin, l * 0.5, 0, -0.572, l, 0.272, 0.25, 6 + s * 2, 0.03)
            for t in range(s):
                h = g.on(l - 0.571 * t, 0, -0.558)
                h.shaft(oxide, 0, 0, 0, 0.217, 0.838, 10, 0.915)
                for d in D:
                    h.shaft(slate, 0, 0, 0.419 * d, 0.202, 0.131, 10)
                    h.shaft(sulphur, 0, 0, 0.346 * d, 0.233, 0.067, 10)
                h.box(w.light, 0, -0.209, 0, 0.034, 0.019, 0.457)
            g.tie(tin, (l, 0, -0.479), (0.124, 0, 0.442), 0.032)
    f = w.part('塔冠整流台', (0.37, 0, 1.479))
    f.shaft(w.paint, 0, 0, 1.575, 0.411, 0.338, 8, 0.729)
    f.shaft(tin, 0, 0, 1.872, 0.221, 0.525, 10, 0.683)
    radar(w, (0, 0, 2.098), 0.337, 2)
    return (4.787, -7.534, 2.322)


def petal(w, s):
    """A sealed orbital garden. Pressure leaves follow the curve of its spine."""
    f = w.part('风廊 · 生态管廊')
    f.shaft(iron, 0, 0, -0.24, 0.235, 4.989, 12)
    loom(
        f.on(p=Q),
        [
            (-2.522, 0, 0, 0.128, 0.128),
            (-2.236, 0, 0, 0.236, 0.238),
            (-1.614, 0, 0, 0.337, 0.352),
            (-1.104, 0, -0.032, 0.466, 0.452),
            (-0.734, 0, -0.033, 0.471, 0.498),
            (-0.298, 0, 0, 0.379, 0.402),
            (0.54, 0, 0, 0.297, 0.282),
            (1.396, 0, 0, 0.242, 0.246),
            (1.963, 0, 0, 0.257, 0.25),
            (2.127, 0, 0, 0.113, 0.112),
        ],
        opal,
        ribs=6,
        n=24,
        accent=jade,
    )
    for z, r in (
        (-2.255, 0.261),
        (-2.058, 0.293),
        (-1.825, 0.353),
        (-1.19, 0.484),
        (-1.067, 0.494),
        (0.271, 0.338),
        (0.486, 0.306),
        (0.573, 0.321),
        (1.605, 0.326),
    ):
        around(f, tin if z < 0 else jade, r, 0.061, z, 0.057, 22)
        around(f, w.light, r + 0.029, 0.016, z + 0.031, 0.014, 22)
    f = w.part('接驳露台', -1.36)
    cabins(f, 0.469, -1.531, 10, 3 + s, True)
    loom(
        f.on(p=Q),
        [
            (-3.187, 0, 0.008, 0.048, 0.037),
            (-2.941, 0, 0, 0.229, 0.32),
            (-2.72, 0, 0, 0.29, 0.346),
            (-2.477, 0, 0, 0.236, 0.255),
            (-2.245, 0, 0, 0.158, 0.161),
        ],
        jade,
        ribs=5,
        n=20,
    )
    aerial(f.on(z=-3.08, r=pi), 0.75)
    # Each new rating adds a reinforced greenhouse and a second pressure lock.
    n = (2, 3, 4)[s]
    mid = (0.513, 0.793, 1.059)[s]
    for i, a in enumerate(pitch(n, 0.087)):
        f = w.part(('日照穹室', '遮光穹室', '育苗穹室', '外环穹室')[i], (cos(a) * 1.706, sin(a) * 1.706, 0.279)).on(
            a=a
        )
        width = (0.352, 0.283, 0.238)[s]
        top = 2.22 - 0.13 * (i % 2)
        body = [
            (-1.275, 0.262, 0.146),
            (-0.683, 0.483, 0.591),
            (-0.15, mid - 0.025, 0.813),
            (0.507, mid + 0.053, 1),
            (0.947, mid + 0.049, 0.953),
            (1.43, mid - 0.042, 0.762),
            (1.864, 0.49, 0.583),
            (top, 0.215, 0.204),
        ]
        path = [(z, 0, -x, width * u, 0.321 * u) for z, x, u in body]
        loom(f.on(p=Q), path, jade if i % 2 == 0 else tin, ribs=6, n=24, power=2.47, accent=glaze)
        for sign in D:
            last = None
            for z, x, u in body:
                pt = (x + 0.151 * u, 0.817 * sign * width * u, z)
                if last:
                    f.tie(w.light, last, pt, 0.026)
                last = pt
        for j in range(6):
            z = 0.113 + 0.224 * j
            g = f.on(mid + 0.019, 0, z)
            g.panel(glaze, 0.291, 0.001, 0, 0.076, 0.293, 0.171, 0.317)
            g.box(slate, 0.331, 0, -0.028, 0.035, 0.197, 0.026)
            g.box(lime, 0.35, 0, 0.015, 0.025, 0.157, 0.016)
        for z in (-0.504, 0.507, 1.369):
            f.truss(slate, (mid + 0.17) / 2, 0, z, mid * 0.913, 0.117, 0.114, 5, 0.014)
        if s:
            strop(f, steel, [(0.231, -2.026), (0.591, -1.745), (mid + 0.223, -1.195), (mid + 0.302, 0.344)], 0.038)
    f = w.part('天顶观测室', 1.451)
    cabins(f, 0.378, 2.052, 8, 2 + s, True)
    f.shaft(jade, 0, 0, 2.322, 0.393, 0.199, 12, 0.474)
    f.shaft(glaze, 0, 0, 2.491, 0.152, 0.261, 12, 0.944)
    if s == 1:
        for i in D:
            f.tie(steel, (0, 0, 2.38), (i * 0.544, 0, 2.594), 0.066)
            aerial(f.on(x=0.521 * i, z=2.569), 0.569)
    radar(w, (0, 0, 2.581), 0.276, 3)
    return (5.193, -7.151, 2.389)


def sunrise(w, s):
    """Low orbital sunshade. A broad horizontal layered crown and long, quiet keel."""
    f = w.part('日昼 · 引力主梁')
    f.shaft(steel, 0, 0, 0.371, 0.195, 4.217, 16)
    for j in range(9):
        g = f.on(z=-1.567 + j * 0.353)
        g.shaft(tin, 0, 0, 0.018, 0.25, 0.092, 12, 0.847)
        g.shaft(w.light, 0, 0, 0.067, 0.234, 0.023, 12)
    f = w.part('配重与廊桥', -1.407)
    loom(
        f.on(p=Q),
        [
            (-2.779, 0, 0, 0.069, 0.065),
            (-2.213, 0, 0, 0.16, 0.214),
            (-2.074, 0, 0, 0.285, 0.382),
            (-1.677, 0, 0, 0.317, 0.448),
            (-1.304, 0, 0, 0.209, 0.264),
            (-1.163, 0, 0, 0.188, 0.179),
        ],
        gold,
        ribs=7,
        n=28,
        accent=claret,
    )
    aerial(f.on(z=-2.674, r=pi), 0.931)
    for i in D:
        f.on(x=0.276 * i, z=-2.086, r=pi).mast(0, 0, 0, 0.493, 0.026)
    f = w.part('赤道中庭', 1.373)
    # Twin residential steps with a recessed glazed band.
    f.shaft(char, 0, 0, 0.572, 0.61, 0.761, 16, 0.873)
    cabins(f, 0.693, 0.41, 12, 4, True)
    cabins(f, 0.578, 0.842, 12, 3 + s)
    around(f, claret, 0.681, 0.175, 0.593, 0.102, 28)
    f.shaft(gold, 0, 0, 1.089, 0.583, 0.19, 12, 0.619)
    for i in range(4):
        f.shaft(steel if i % 2 else gold, 0, 0, 1.195 + 0.152 * i, 0.401 - 0.043 * i, 0.144, 12, 0.956)
    cabins(f, 0.291, 1.854, 8, 2)
    f.shaft(tin, 0, 0, 2.116, 0.268, 0.377, 12, 0.49)
    r = (1.093, 1.524, 1.988)[s]
    f = w.part('外沿反射棚', (0, 0, 1.837))
    around(f, steel, r - 0.152, 0.272, 0.666, 0.134, 48)
    around(f, w.light, r - 0.017, 0.041, 0.649, 0.032, 48)
    for j, a in enumerate(pitch(12)):
        g = f.on(a=a)
        g.truss(iron, (r + 0.398) * 0.5, 0, 0.641, r - 0.387, 0.136, 0.119, 6, 0.016)
        g.arc(
            gold if j % 3 else bone,
            [(t, 0.5 * r + 0.269, 0.79, 0.461 * r, 0.137) for t in (-0.251, -0.168, 0, 0.168, 0.251)],
            panels=(0, 2, 6),
            trim=claret,
        )
        g.tie(tin, (0.425, 0, 0.931), (r - 0.086, 0, 0.733), 0.046)
        g.panel(claret, r - 0.066, 0, 0.663, 0.216, 0.18 + 0.022 * s, 0.127)
        g.box(w.light, r + 0.045, 0, 0.657, 0.021, 0.073, 0.022)
        if j % 3 == 1:
            strop(g, rail, [(0.328, -1.785), (0.473, -1.08), (r - 0.217, -0.523), (r - 0.11, 0.59)], 0.037)
            g.shaft(steel, r - 0.11, 0, 0.487, 0.07, 0.312, 8)
    if s:
        f = w.part('昼影散热器', (-1.418, 0, -0.693))
        for j, a in enumerate(pitch(s + 1)):
            g = f.on(a=a + 0.16)
            g.tie(steel, (0.122, 0, -0.434), (0.69, 0, -0.991), 0.093)
            loom(
                g.on(p=Q),
                [
                    (-1.608, 0, -0.59, 0.028, 0.049),
                    (-1.288, 0, -0.724, 0.149, 0.144),
                    (-0.976, 0, -0.757, 0.173, 0.196),
                    (-0.546, 0, -0.814, 0.139, 0.122),
                    (-0.264, 0, -0.836, 0.041, 0.065),
                ],
                claret,
                ribs=5,
                n=20,
            )
            g.tie(gold, (0.715, 0, -1.267), (0.199, 0, -1.872), 0.06)
    if s == 2:
        f = w.part('光帆背板', (1.437, 0, 0.613))
        around(f, claret, 1.275, 0.256, 1.19, 0.131, 40)
        around(f, w.light, 1.378, 0.023, 1.225, 0.031, 40)
        for a in pitch(8):
            g = f.on(a=a)
            g.tie(gold, (1.276, 0, 1.196), (1.53, 0, 0.775), 0.08)
            g.panel(gold, 1.282, 0, 1.248, 0.284, 0.372, 0.11)
    radar(w, (0, 0, 2.268), 0.334, 2)
    return (4.247, -8.035, 2.501)


def scythe(w, s):
    """Interferometer carried on an offset, plated bearing race."""
    f = w.part('定弦 · 压力舱')
    # Long-running service spine leaves the interferometer clear.
    f.shaft(slate, 0, 0, 0.153, 0.178, 4.094, 12)
    f.shaft(steel, 0, 0, 0.04, 0.143, 4.99, 12)
    for i in range(11):
        a = f.on(z=0.24 * (i - 5))
        a.shaft(w.paint if i in (1, 9) else iron, 0, 0, 0, 0.237, 0.161, 12, 0.923)
        a.shaft(violet, 0, 0, 0.082, 0.21, 0.024, 12)
    for angle in pitch(3, 0.5):
        g = f.on(a=angle)
        spine(
            g,
            slate,
            [
                (-1.725, 0.128, 0.152, 0.143),
                (-0.96, 0.227, 0.199, 0.119),
                (0.445, 0.225, 0.192, 0.134),
                (1.64, 0.171, 0.138, 0.118),
            ],
        )
        g.tie(tin, (0.239, 0, -1.02), (0.271, 0, 0.802), 0.032)
    f = w.part('下端电缆井', -1.631)
    loom(
        f.on(p=Q),
        [
            (-2.532, 0, 0, 0.063, 0.072),
            (-2.344, 0, 0, 0.304, 0.391),
            (-2.227, 0, 0, 0.344, 0.421),
            (-1.932, 0, 0, 0.33, 0.378),
            (-1.654, 0, 0, 0.237, 0.247),
            (-1.378, 0, 0, 0.17, 0.184),
        ],
        slate,
        ribs=7,
        n=28,
        power=2.753,
        accent=gold,
    )
    cabins(f, 0.357, -2.21, 10, 2 + s)
    aerial(f.on(z=-2.418, r=pi), 0.905, tip=violet)
    f = w.part('测角管理室', 1.431)
    cabins(f, 0.364, 1.973, 10, 3 + s, True)
    f.shaft(slate, 0, 0, 2.272, 0.347, 0.297, 12, 0.677)
    around(f, gold, 0.265, 0.087, 2.431, 0.048, 24)
    f.shaft(basalt, 0, 0, 2.525, 0.243, 0.186, 12, 0.583)
    for a in pitch(5):
        g = f.on(a=a)
        g.tie(tin, (0.194, 0, 1.298), (0.366, 0, 1.902), 0.046)
    # The aperture extends along Z. Its two differently weighted side
    # rails carry insulated inner sensors and deep external envelope seams.
    for i, j in enumerate(D):
        g = w.part(('外弧接收面', '内弧校准面')[i], (j * 1.667, 0.201 * j, 0)).on(a=pi if j == 1 else 0)
        span = (0.606, 0.877, 1.168)[s] * (0.628 if i == 0 else 1.252)
        height = (1.537, 1.736, 1.908)[s]
        coords = []
        for k in range(15):
            t = pi * k / 14
            x = 0.074 + span * sin(t)
            z = height * cos(t)
            coords.append((z, x, 0.093 + 0.179 * sin(t), 0.124 + (0.389 if i == 1 else 0.131) * sin(t)))
        spine(g, slate if i == 1 else tin, coords[::-1], faces=(0, 1, 2, 4, 6), step=0.186, welt=basalt, trim=gold)
        for a, b in pairwise(coords):
            for side in D:

                def corner(d, side=side):
                    return (d[1] - 0.401 * d[3], d[2] * side * 0.349, d[0])

                g.tie(violet if side == 1 else rail, corner(a), corner(b), 0.025)
        for index in range(3, 12):
            z, x, u, d = coords[index]
            g.panel(iron, x + d * 0.427, 0.013, z, 0.133, u * 1.26, 0.126)
            g.box(gold, x + d * 0.467, 0.042, z, 0.125, u * 0.91, 0.04)
            g.box(violet, x + d * 0.467, -0.096, z, 0.114, 0.033, 0.098)
        for sig in D:
            g.tie(tin, (0.114, 0, sig * height), (0.169, 0, sig * height * 0.767), 0.091)
        if s == 2:
            g.on(0.346, 0, 0.513).truss(steel, 0.188, 0, 0, span * 0.96, 0.081, 0.092, 7, 0.014)
            strop(g, gold, [(0.2, -1.096), (0.814, -0.983), (span, -0.286), (span + 0.036, -0.122)], 0.033)
    if s != 1:
        f = w.part('视差标尺', (0, 1.296, 0))
        f.truss(slate, 0, 0.094, -1.503, 0.546, 0.113, 0.147, 5, 0.022)
        f.on(a=Q).truss(gold, 0.368, 0, -1.451, 0.619, 0.142, 0.156, 7, 0.017)
        f.shaft(steel, 0, 0.654, -1.347, 0.123, 0.448, 10)
        bearing(f.on(0, 0.654, -1.124), 0.133)
    radar(w, (0, 0, 2.568), 0.276, 0)
    return (3.172, -8.497, 1.565)


def signal(w, s):
    """Layered relay tower with two offset, enclosed phased arrays."""
    f = w.part('潮尺 · 传输塔')
    g = f.on(p=Q)
    g.truss(iron, 0.183, 0, 0, 5.078, 0.374, 0.341, 21, 0.044)
    g.shaft(rail, 0, 0, 0, 0.275, 0.958, 10)
    for i in range(10):
        z = -2.089 + i * 0.497
        top = f.on(z=z)
        top.shaft(slate, 0, 0, 0, 0.31, 0.127, 10)
        top.shaft(w.light, 0, 0, 0.072, 0.291, 0.018, 10)
        if i % 2 == 0:
            for j in D:
                top.on(a=Q if j > 0 else -Q).panel(frost, 0.276, 0, 0.238, 0.12, 0.278, 0.31)
    f = w.part('有线信号电梯', -1.319)
    spine(
        f,
        frost,
        [
            (-2.892, 0.046, 0.164, 0.173),
            (-2.401, 0.144, 0.522, 0.491),
            (-1.83, 0.214, 0.524, 0.423),
            (-1.656, 0.156, 0.489, 0.356),
            (-1.376, 0.128, 0.29, 0.244),
        ],
    )
    cabins(f, 0.423, -1.837, 8, 3 + s)
    aerial(f.on(z=-2.774, r=pi), 0.783)
    for j in D:
        g = f.on(y=j * 0.207, z=-2.153)
        g.box(slate, 0.374, 0, 0, 0.142, 0.174, 0.491, 0.26)
        g.box(day, 0.449, 0, 0.069, 0.019, 0.04, 0.257)
    f = w.part('值班调度层', 1.463)
    cabins(f, 0.44, 1.753, 8, 3, True)
    cabins(f, 0.336, 2.356, 8, 2, True)
    for j in D:
        f.truss(steel, 0, 0, j * 0.394 + 1.936, 1.01, 0.264, 0.116, 8, 0.018)
        f.shaft(frost, 0.414 * j, 0, 2.079, 0.144, 0.534, 8, 0.726)
    f.shaft(tin, 0, 0, 2.493, 0.304, 0.151, 10, 0.717)
    counts = (1, 2, 3)[s]
    for i in range(counts):
        angle = (0, -2.69, 1.79)[i] + (0.096 if s == 1 else 0)
        if s == 2:
            angle = (0.098, 2.39, 4.473)[i]
        z = (1.021, 0.008, -0.927)[i] if s < 2 else (0.516, -0.038, -0.412)[i]
        reach = (0.97, 1.371, 1.691)[s] * (1 - 0.109 * i)
        g = w.part(('主阵列', '补偿阵列', '校验阵列')[i], (cos(angle) * 1.714, sin(angle) * 1.714, 0.201)).on(
            z=z, a=angle
        )
        h = (1.192, 1.56, 2.301)[s] * (-1 if s == 2 and i == 1 else 1)
        g.truss(steel, 0.43, 0, 0, 0.72, 0.166, 0.167, 6, 0.022)
        g.tie(iron, (0, 0, -0.39), (0.547, 0, -0.114), 0.079)
        # Curved ceramic radome and a deep, inset glass signal path.
        path = [
            (0.15, 0, -0.076 * h, 0.127, 0.192),
            (0.472, 0, -0.061 * h, 0.229, 0.207),
            (0.686, 0, 0.049 * h, 0.298, 0.249),
            (reach - 0.095, 0, 0.191 * h, 0.256, 0.209),
            (reach, 0, 0.335 * h, 0.185, 0.16),
            (reach - 0.013, 0, 0.395 * h, 0.138, 0.116),
            (reach - 0.063, 0, 0.443 * h, 0.097, 0.063),
            (reach - 0.131, 0, 0.457 * h, 0.053, 0.049),
        ]
        loom(g, path, frost, ribs=7, n=28, power=2.02, accent=slate)
        for sign in D:
            for a, b in pairwise(path):
                x, _, za, ra, _ = a
                y, _, zb, rb, _ = b
                g.tie(glaze, (x, sign * ra, za), (y, sign * rb, zb), 0.069)
                g.tie(day, (x, sign * (ra + 0.033), za), (y, sign * (rb + 0.033), zb), 0.017)
        g.on(x=reach, z=h * 0.294).shaft(iron, 0, 0, 0.003, 0.142, 0.49, 12, 0.607)
        # Close each wing back onto a higher deck. No unsupported sensor tips.
        loom(
            g,
            [
                (0.093, 0, h * 0.568, 0.074, 0.051),
                (0.37, 0, h * 0.565, 0.128, 0.081),
                (reach * 0.597, 0, h * 0.524, 0.087, 0.066),
                (reach - 0.114, 0, h * 0.448, 0.076, 0.048),
            ],
            slate,
            ribs=4,
            n=16,
            accent=tin,
        )
        g.tie(day, (0.245, 0, h * 0.592), (reach - 0.062, 0, h * 0.435), 0.022)
        g.tie(steel, (0.252, 0, 0.202), (0.592, 0, 0.104), 0.065)
        strop(g, steel, [(0.196, -0.917), (0.549, -0.826), (reach, -0.259), (reach - 0.021, h * 0.298)], 0.035)
        if s == 2:
            strop(
                g,
                w.paint,
                [(reach - 0.09, h * 0.274), (reach * 0.736, h * 0.395), (0.486, h * 0.346), (0.19, h * 0.756)],
                0.052,
            )
    f = w.part('背面继电站', (-1.514, 0, 0))
    g = f.on(a=2.788)
    loom(
        g.on(p=Q),
        [
            (-0.41, 0, -0.341, 0.063, 0.061),
            (0.095, 0, -0.455, 0.178, 0.169),
            (0.873, 0, -0.411, 0.231, 0.294),
            (1.092, 0, -0.371, 0.222, 0.265),
            (1.414, 0, -0.261, 0.072, 0.076),
        ],
        slate,
        ribs=4,
        n=20,
        power=2.8,
        accent=frost,
    )
    g.truss(iron, 0.318, 0, 0.724, 0.431, 0.227, 0.157, 6, 0.018)
    cabins(g.on(x=0.411), 0.279, 0.876, 8, 2)
    g.on(x=0.37, z=-0.012, r=pi).mast(0, 0, 0, 0.651, 0.027)
    radar(w, (0, 0, 2.551), 0.346, 3)
    return (4.056, -8.524, 2.658)


def yard(w, s):
    """Sealed orbital hoist. Lift rails suspend a central transfer car."""
    f = w.part('绛浦 · 双车起重井')
    # Crosshead and two inward-curving, tapering lift rails.
    span = (0.533, 0.797, 1.131)[s]
    for j in D:
        g = f.on(a=0 if j == 1 else pi)
        spine(
            g,
            oxide,
            [
                (-2.417, 0.105, 0.193, 0.195),
                (-2.036, span * 0.81, 0.226, 0.244),
                (-1.703, span, 0.274, 0.28),
                (-0.625, span, 0.31, 0.283),
                (0.976, span, 0.311, 0.337),
                (1.513, span * 0.915, 0.318, 0.294),
                (2.162, span * 0.61, 0.283, 0.206),
                (2.323, 0.071, 0.34, 0.221),
            ],
            faces=(0, 2, 4, 6),
            trim=bone,
            step=0.188,
        )
        for sign in D:
            g.tie(iron, (span - 0.19, sign * 0.129, -1.774), (span - 0.19, sign * 0.129, 1.427), 0.081)
            g.tie(w.light, (span - 0.151, sign * 0.161, -1.604), (span - 0.151, sign * 0.161, 1.404), 0.024)
            g.tie(tin, (span - 0.113, sign * 0.151, 1.479), (0.12, sign * 0.151, 2.372), 0.034)
        g.on(x=span + 0.164, p=Q).truss(rail, -0.213, 0, 0, 2.779, 0.169, 0.13, 14, 0.021)
        for z in (-1.66, -0.641, 0.653, 1.268):
            g.panel(bone, span + 0.088, 0, z, 0.384, 0.377, 0.141)
            g.box(ember, span + 0.278, 0.015, z, 0.027, 0.15, 0.028)
    f = w.part('升降井配重', -1.377)
    f.truss(steel, 0, 0, -1.682, span * 2, 0.38, 0.221, 10, 0.043)
    f.shaft(iron, 0, 0, -2.25, 0.288, 0.366, 10, 0.89)
    f.shaft(oxide, 0, 0, -2.491, 0.347, 0.269, 10, 0.773)
    cabins(f, 0.397, -2.462, 8, 2)
    f.shaft(basalt, 0, 0, -2.698, 0.216, 0.212, 8, 0.921)
    aerial(f.on(z=-2.747, r=pi), 0.674)
    f = w.part('上弦装运台', 1.321)
    f.truss(steel, 0, 0, 1.327, span * 2, 0.21, 0.216, 9, 0.028)
    f.shaft(steel, 0, 0, 1.858, 0.162, 1.11, 10)
    cabins(f, 0.382, 2.209, 8, 3, True)
    f.shaft(bone, 0, 0, 2.441, 0.414, 0.178, 10, 0.627)
    # The central car changes placement, engine count and armature by rating.
    f = w.part('运载滑车', (0, -1.533, 0))
    for i in D:
        f.tie(tin, (i * 0.105, 0, -2.033), (i * 0.105, 0, 1.454), 0.032)
    f = f.on(z=(-0.027, 0.489, -0.344)[s])
    f.truss(iron, 0, 0, 0, span * 2, 0.303, 0.254, 11, 0.021)
    f.shaft(iron, 0, 0, 0, 0.321, 1.061, 10, 1.061)
    cabins(f, 0.324, 0.227, 8, 3)
    if s == 2:
        cabins(f, 0.339, -0.285, 8, 2, True)
        f.shaft(oxide, 0, 0, 0.728, 0.211, 0.448, 12, 0.882)
        f.shaft(oxide, 0, 0, -0.728, 0.213, 0.448, 12, 1.108)
    for i in range(s + 1):
        g = f.on(x=(i - s / 2) * 0.342)
        for sign in D:
            wheel = g.on(y=sign * 0.353, z=-0.245)
            wheel.shaft(steel, 0, 0, 0, 0.161, 0.724, 12)
            wheel.shaft(oxide, 0, 0, 0.02, 0.173, 0.523, 12)
            for t in D:
                wheel.shaft(gold, 0, 0, 0.227 * t, 0.186, 0.046, 12)
    radar(w, (0, 0, 2.497), 0.382, 0)
    return (3.756, -8.274, 2.654)


def kelp(w, s):
    """Three interleaved, conformal fairings around a dense tidal core."""
    f = w.part('碧穹 · 潮流交换井')
    f.shaft(iron, 0, 0, 0, 0.217, 4.473, 16, 1.16)
    loom(
        f.on(p=Q),
        [
            (-2.314, 0, 0, 0.175, 0.179),
            (-1.581, 0, 0, 0.271, 0.291),
            (-1.015, 0, 0, 0.32, 0.38),
            (0.416, 0, 0, 0.489, 0.476),
            (1.246, 0, 0, 0.312, 0.314),
            (2.14, 0, 0, 0.248, 0.231),
        ],
        glaze,
        n=28,
        ribs=7,
        accent=tin,
    )
    for i in range(12):
        z = 0.279 * (i - 5)
        r = 0.315 + 0.154 * sin((i + 0.12) * pi / 12)
        around(f, tin if i % 5 == 0 else basalt, r, 0.107, z, 0.134, 20)
        around(f, w.light, r + 0.049, 0.04, z + 0.047, 0.029, 20)
    f = w.part('潮头增压层', 1.331)
    cabins(f, 0.383, 1.779, 10, 3, True)
    f.shaft(jade, 0, 0, 2.121, 0.321, 0.396, 14, 0.51)
    f.shaft(steel, 0, 0, 2.326, 0.166, 0.116, 14, 0.926)
    f = w.part('深层冷凝室', -1.229)
    cabins(f, 0.341, -2.094, 8, 2 + s)
    loom(
        f.on(p=Q),
        [
            (-2.858, 0, 0, 0.049, 0.058),
            (-2.477, 0, 0, 0.197, 0.174),
            (-2.184, 0, 0, 0.26, 0.289),
            (-1.773, 0, 0, 0.246, 0.235),
        ],
        jade,
        n=20,
        ribs=5,
        accent=glaze,
    )
    aerial(f.on(z=-2.669, r=pi), 0.731, tip=aqua)
    count = (2, 3, 4)[s]
    for i, a in enumerate(pitch(count, 0.144)):
        reach = (0.793, 0.964, 1.292)[s]
        z = (1 if i % 2 else -1) * 0.333
        f = w.part(('内侧整流片', '外侧整流片', '相位整流片', '配重整流片')[i], (1.31 * cos(a), 1.31 * sin(a), z)).on(
            a=a
        )
        # A smooth helical section with a luminous seam along one edge.
        path = []
        last = None
        for k in range(16):
            t = k / 15
            u = sin(pi * t)
            b = 2.376 * t - 1.049
            r = 0.139 + reach * u
            x = r * cos(b)
            y = r * sin(b)
            level = -2.018 + 3.926 * t + z * u
            path.append((level, y, -x, 0.069 + 0.262 * u, 0.06 + 0.134 * u))
            tip = (x + 0.172 * u, y + 0.213 * u, level)
            if last:
                f.tie(aqua, last, tip, 0.032)
            last = tip
            if k in (4, 7, 11):
                f.tie(iron, (x * 0.124, y * 0.124, level - 0.288), (x, y, level), 0.111)
                f.tie(tin, (x * 0.287, y * 0.287, level + 0.245), (x, y, level), 0.064)
        loom(f.on(p=Q), path, jade if i % 2 else tin, ribs=5, n=20, power=2.36, accent=glaze)
    if s == 1:
        g = w.part('平衡室', (0, -1.34, 0.152))
        around(g, iron, 0.955, 0.124, 0.071, 0.17, 36)
        around(g, aqua, 1.016, 0.032, 0.064, 0.029, 36)
        for a in pitch(6):
            g.on(a=a).panel(jade, 0.941, 0, 0.172, 0.219, 0.341, 0.173)
    radar(w, (0, 0, 2.338), 0.354, 1)
    return (4.65, -7.073, 2.041)


def chalice(w, s):
    """Ceramic control decks resting in a deep elliptical thermal shield."""
    f = w.part('象牙台 · 连通柱')
    f.shaft(steel, 0, 0, -0.038, 0.21, 4.314, 14)
    for i in range(8):
        z = -1.877 + i * 0.483
        f.shaft(gold, 0, 0, z, 0.237, 0.139, 12, 0.916)
        around(f, claret, 0.221, 0.09, z - 0.037, 0.043, 20)
    f = w.part('分压观测井', 1.332)
    for j in range(4 + s):
        t = j / (3 + s)
        r = 0.433 - t * 0.19
        z = 0.872 + t * 1.331
        cabins(f, r, z, 8, 2, j % 2 == 0)
        f.shaft(steel, 0, 0, z - 0.147, 0.944 * r, 0.163, 10)
    f.shaft(gold, 0, 0, 2.391, 0.256, 0.213, 10, 0.771)
    f = w.part('宽频接收池', -1.408)
    r = (0.715, 1.033, 1.365)[s]
    n = (6, 8, 10)[s]
    for i, a in enumerate(pitch(n)):
        g = f.on(a=a)
        d = 2 * sin(pi / n)
        # The stepped profile follows a parabolic shell. Each outer panel
        # has its own material key and a service walkway along the rim.
        profile = [
            (-1.501, 0.217, 0.178),
            (-1.006, 0.269, 0.168),
            (-0.681, 0.332, 0.171),
            (-0.29, r * 0.703, 0.182),
            (0.118, r * 0.927, 0.219),
            (0.46, r, 0.169),
            (0.592, r + 0.024, 0.108),
        ]
        spine(
            g,
            claret if i % 4 == 0 else bone,
            [(z, x, x * d * 0.974 + 0.047, y) for z, x, y in profile],
            faces=(2, 3, 4, 5, 6),
            welt=slate,
            trim=gold,
            step=0.219,
        )
        for a1, b1 in pairwise(profile):
            g.tie(gold, (a1[1] + 0.075, 0, a1[0]), (b1[1] + 0.075, 0, b1[0]), 0.058)
        g.box(iron, r + 0.096, 0, 0.377, 0.069, 0.313, 0.193, 0.234)
        g.on(x=r + 0.133, z=0.377, a=Q).strip(lamp, 0, 0, 0, 0.254, 7, 0.018, 0.712)
        g.tie(steel, (0.24, 0, -0.017), (r - 0.072, 0, 0.338), 0.059)
    around(f, steel, r - 0.036, 0.123, 0.527, 0.118, 40)
    around(f, w.light, r + 0.023, 0.036, 0.537, 0.019, 40)
    cabins(f, 0.526, 0.604, 10, 3 + s, True)
    if s:
        f = w.part('避光连廊', (0, -1.45, -0.44))
        outer = r * 0.741
        around(f, claret, outer, 0.19, -0.942, 0.158, 32)
        around(f, lamp, outer + 0.091, 0.023, -0.915, 0.023, 32)
        for j, a in enumerate(pitch(n)):
            g = f.on(a=a)
            g.tie(gold, (0.189, 0, -1.686), (outer, 0, -0.919), 0.063)
            g.panel(bone, outer, 0, -0.91, 0.236, 0.245, 0.191, 0.357)
    f = w.part('冷阱配重', -1.791)
    loom(
        f.on(p=Q),
        [
            (-2.686, 0, 0, 0.121, 0.109),
            (-2.522, 0, 0, 0.287, 0.267),
            (-2.299, 0, 0, 0.378, 0.334),
            (-1.979, 0, 0, 0.324, 0.329),
            (-1.653, 0, 0, 0.18, 0.18),
            (-1.36, 0, 0, 0.154, 0.155),
        ],
        bone,
        ribs=7,
        n=28,
        accent=gold,
    )
    around(f, claret, 0.326, 0.098, -2.328, 0.091, 20)
    if s == 2:
        for a in pitch(3, 0.5):
            g = f.on(a=a)
            strop(g, steel, [(0.306, -2.274), (0.934, -1.591), (1.041, -0.833), (1.407, 0.175)], 0.049)
            g.tie(lamp, (0.336, 0, -2.268), (0.794, 0, -1.396), 0.019)
    aerial(f.on(z=-2.564, r=pi), 0.874)
    radar(w, (0, 0, 2.479), 0.256, 1)
    return (3.191, -7.439, 2.39)


def quill(w, s):
    """A quiet high-aspect vertical skyline with a glazed north face."""
    f = w.part('长墨 · 通信主井')
    g = f.on(p=Q)
    g.truss(steel, 0.016, 0, 0, 4.672, 0.248, 0.224, 22, 0.026)
    f.shaft(night, 0, 0, 0.011, 0.138, 5.309, 12, 0.883)
    loom(
        g,
        [
            (-2.364, 0, 0, 0.076, 0.065),
            (-1.879, 0, 0, 0.158, 0.191),
            (-1.386, 0, 0.137, 0.229, 0.247),
            (-0.896, 0, 0.209, 0.213, 0.146),
            (0.952, 0, 0.191, 0.19, 0.148),
            (1.489, 0, 0.164, 0.177, 0.164),
            (2.706, 0, 0.109, 0.041, 0.063),
        ],
        basalt,
        n=24,
        ribs=6,
        power=3.145,
        accent=sienna,
    )
    for i in range(13):
        z = i * 0.256 - 1.473
        f.shaft(sienna if i % 4 else tin, 0, 0, z, 0.227, 0.097, 10, 0.829)
        f.shaft(violet, 0, 0, z + 0.059, 0.193, 0.021, 10)
    f = w.part('高空监察区', 1.447)
    cabins(f, 0.278, 1.866, 8, 3, True)
    f.shaft(steel, 0, 0, 2.257, 0.184, 0.669, 10, 0.83)
    around(f, sienna, 0.231, 0.079, 2.114, 0.083, 16)
    f.shaft(tin, 0, 0, 2.684, 0.196, 0.274, 10, 0.685)
    f = w.part('仪表与通行舱', -1.341)
    cabins(f, 0.301, -1.481, 8, 3 + s)
    loom(
        f.on(p=Q),
        [
            (-2.855, 0, 0, 0.053, 0.05),
            (-2.493, 0, 0, 0.172, 0.162),
            (-2.319, 0, 0, 0.207, 0.194),
            (-1.946, 0, 0, 0.228, 0.208),
            (-1.582, 0, 0, 0.117, 0.121),
        ],
        sienna,
        ribs=6,
        n=24,
        accent=tin,
    )
    aerial(f.on(z=-2.732, r=pi), 0.811)
    for j in range((2, 3, 4)[s]):
        a = [0, pi, -Q, Q][j]
        x = (0.304, 0.497, 0.681)[s] * (1 - 0.093 * j)
        bottom = (-1.826, -1.22, -1.059, -0.803)[j]
        top = (2.496, 1.161, 1.576, 0.779)[j] - 0.214 * s * (j % 2)
        g = w.part(('近侧机房', '背侧机房', '供能塔楼', '储备塔楼')[j], (cos(a) * 1.35, sin(a) * 1.35, 0.213)).on(a=a)
        zc = (bottom + top) * 0.5
        length = top - bottom
        # Swept-back upper service spine, high belt of light, continuous
        # opaque flanks and a lower covered access link.
        spine(
            g,
            sienna if j in (0, 3) else slate,
            [
                (bottom, 0.164, 0.102, 0.123),
                (bottom + 0.338, x, 0.328, 0.273),
                (zc, x + 0.036, 0.36, 0.291),
                (top - 0.387, x, 0.296, 0.245),
                (top, x - 0.045, 0.119, 0.086),
            ],
            trim=tin,
            welt=basalt,
            step=0.169,
        )
        for t in (0.157, 0.471, 0.754):
            z = bottom + length * t
            g.truss(steel, x * 0.531, 0, z, x, 0.14, 0.149, 5, 0.019)
            g.panel(iron, x, 0, z, 0.311, 0.376, 0.173, 0.351)
            g.box(violet, x + 0.164, 0.027, z, 0.023, 0.221, 0.021)
        for sign in D:
            g.on(x=x + 0.027, y=0.168 * sign, z=zc, p=Q).strip(day, 0, 0, 0, length * 0.732, 24, 0.021, 0.743)
            g.tie(steel, (0.152, 0.098 * sign, bottom + 0.169), (x, 0.101 * sign, bottom + 0.729), 0.039)
        if s == 2 and j == 1:
            g.shaft(tin, x, 0, top + 0.091, 0.094, 0.276, 8, 0.519)
            aerial(g.on(x=x, z=top + 0.209), 0.411)
    radar(w, (0, 0, 2.794), 0.256, 0)
    return (4.191, -7.515, 1.594)


# Each row holds the small, medium and large serials for one plan.
DRAWINGS = (
    ((5290, 5294, 5298), needle, frost, lapis, aqua),
    ((5291, 5295, 5299), slag, oxide, sulphur, ember),
    ((5292, 5296, 5300), cascade, tin, jade, lime),
    ((5293, 5297, 5301), abbey, bone, gold, lamp),
    ((5302, 5312, 5322), mantle, frost, lapis, ion),
    ((5303, 5313, 5323), crown, sienna, claret, ember),
    ((5304, 5314, 5324), petal, jade, glaze, lime),
    ((5305, 5315, 5325), sunrise, gold, claret, lamp),
    ((5306, 5316, 5326), scythe, slate, gold, violet),
    ((5307, 5317, 5327), signal, frost, slate, day),
    ((5308, 5318, 5328), yard, oxide, bone, ember),
    ((5309, 5319, 5329), kelp, glaze, jade, aqua),
    ((5310, 5320, 5330), chalice, bone, claret, ember),
    ((5311, 5321, 5331), quill, basalt, sienna, violet),
)


def tower(k, stats):
    s = stats['size'] - 1
    for ids, draw, armor, paint, light in DRAWINGS:
        if ids[s] == k:
            w = Plant(k, armor, paint, light)
            return w.finish(draw(w, s))
    raise KeyError(k)
