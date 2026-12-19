"""Starwake • sovereignty and orbital logistics.

The service side is modelled even on the winding and drive faces. Keep the
open bores empty. Pivots, part separation and strokes use casting space (Z up).
"""

from math import cos, pi, sin

from cityworks import (
    D,
    Q,
    frost,
    gold,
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
from harbor_foundry import char, iron, rail, solar
from instrumentation import (
    Plant,
    around,
    bearing,
    collar,
    loom,
    pitch,
)


def sector(f, c, start, end, r, z, widths, panels=(0, 4, 6), trim=None, step=0.265, n=13):
    """A tapered winding shoe. Heights follow the insulated conductor."""
    a, b, t, w, h = widths
    seq = []
    for j in range(n + 1):
        u = j / n
        d = sin(u * pi) ** 0.63
        seq.append((start + (end - start) * u, r + t * d, z, a + (w - a) * d, b + (h - b) * d))
    f.arc(c, seq, panels=panels, step=step, trim=trim, b=0.48, welt=steel)


def passage():
    """礁塔. Two separated winding banks share a split capacitor gallery.
    The clear radius is maintained right through both entrances."""
    w = Plant(5349, slate, bone, aqua)
    f = w.part('贯穿航道的承力脊')
    # A hard keel carries two arcs. The long side leans into the service platform.
    up = f.on(r=Q)
    for sign in D:
        u = up.on(a=pi if sign < 0 else 0)
        aa, bb = (-1.26, 1.39) if sign > 0 else (-1.48, 1.32)
        sector(u, iron, aa - 0.18, bb + 0.21, 2.12, 0, (0.31, 0.56, -0.02, 0.139, 0.4), panels=(4,), n=32)
        for t in D:
            around(u, tin, 2.047, 0.053, t * 0.184, 0.057, 52, aa, bb - aa)
            around(u, aqua, 2.044, 0.023, t * 0.196, 0.041, 52, aa, bb - aa)
    f.skin(
        slate,
        [
            (-1.48, 0, -1.86, 0.18, 0.09),
            (-1.12, 0, -2.02, 0.67, 0.32),
            (-0.44, 0.06, -2.23, 1.47, 0.83),
            (0.25, 0, -2.23, 1.27, 0.85),
            (1.18, -0.06, -1.97, 0.83, 0.36),
            (1.58, 0, -1.82, 0.21, 0.1),
        ],
        panels=(0, 2, 6),
        trim=tin,
        tint=sienna,
        step=0.198,
    )
    f.skin(
        iron,
        [
            (-0.89, 0, 1.99, 0.63, 0.11),
            (-0.46, 0, 2.127, 1.28, 0.41),
            (0.41, 0, 2.136, 0.87, 0.43),
            (0.88, 0, 1.98, 0.56, 0.104),
        ],
        panels=(0, 2, 4, 6),
    )
    for sign, title in zip(D, ('出航侧相位线圈', '入航侧相位线圈')):
        f = w.part(title, (0, sign * 0.92, 0))
        u = f.on(r=-sign * Q)
        # the armatures are staggered over the depth of the aperture
        for j, aa in enumerate((0.098, 1.96, 3.36, 5.22)):
            bb = (1.224, 2.971, 4.21, 6.104)[j]
            sector(
                u,
                w.paint if j % 3 == 0 else steel,
                aa,
                bb,
                2.19,
                0.29,
                (0.2, 0.18, 0.1, 0.364, 0.35),
                panels=(4, 6),
                n=13,
                trim=frost if j % 3 == 0 else slate,
            )
            for k in range(14):
                z = (k + 0.5) / 14
                a = aa + (bb - aa) * z
                v = u.on(a=a)
                v.box(slate, 1.99, 0, 0.16, 0.203, 0.082, 0.38, 0.194)
                v.box(steel, 1.878, 0, 0.186, 0.072, 0.065, 0.358, 0.212)
                v.box(day if k in (0, 13) else aqua, 1.841, 0, 0.193, 0.022, 0.043, 0.275)
                if k % 3 == 0:
                    v.panel(sienna, 2.046, 0, 0.376, 0.304, 0.084, 0.053)
                    v.box(lamp, 1.942, 0, 0.398, 0.064, 0.037, 0.024)
            around(u, opal, 2.102, 0.038, 0.418, 0.037, 24, aa + 0.16, bb - aa - 0.32)
        for angle in (0, pi):
            v = u.on(a=angle)
            v.truss(tin, 2.38, 0, 0.133, 0.68, 0.19, 0.15, 6, 0.026)
            v.panel(iron, 2.41, 0, 0.192, 0.705, 0.22, 0.184)
            for s in D:
                v.box(w.light, 2.47, s * 0.062, 0.289, 0.433, 0.021, 0.014)
            v.box(steel, 2.774, 0, 0.15, 0.068, 0.34, 0.19, 0.23)
            v.beacon(flare, 2.802, 0, 0.25, 0.026)
    f = w.part('上弦分流舱', (-0.79, 0, 0.93))
    for sign in D:
        u = f.on(a=sign * Q)
        u.skin(
            w.paint,
            [
                (-0.14, -sign * 0.16, 2.319, 1.32, 0.645),
                (0.331, -sign * 0.173, 2.34, 1.26, 0.618),
                (0.874, -sign * 0.234, 2.227, 0.731, 0.421),
                (1.13, -sign * 0.247, 2.148, 0.657, 0.247),
            ],
            panels=(2, 4, 6),
            trim=bone,
            step=0.2,
            tint=sienna,
        )
        u.hatch(steel, 1.24, -sign * 0.247, 2.148, 0.583, 0.227, 0.113, n=11)
        u.strip(lamp, 0.613, -sign * 0.59, 2.27, 0.427, 8)
    for s in D:
        f.skin(
            steel,
            [
                (-1.035, s * 0.154, 1.888, 0.19, 0.075),
                (-0.73, s * 0.26, 2.233, 0.383, 0.43),
                (-0.307, s * 0.339, 2.426, 0.23, 0.392),
            ],
            panels=(0, 2, 4, 6),
        )
    f.skyline(0.24, 0, 2.575, 0.716, 0.42, 0.214, 17, slate)
    for j in range(3):
        f.mast(0.012 - j * 0.17, 0.016, 2.542, 0.743 - 0.139 * j, 0.018)
    f = w.part('下弦轨床', (0, 0.36, -0.58))
    for d in D:
        f.panel(steel, 0, d * 0.21, -1.809, 1.224, 0.134, 0.094)
        f.panel(rail, 0, d * 0.21, -1.76, 1.126, 0.066, 0.029)
        f.box(tin, 0, d * 0.38, -1.831, 1.19, 0.175, 0.113, 0.316)
        f.strip(aqua, 0, d * 0.315, -1.765, 1.087, 16, 0.016)
        for j in range(11):
            f.box(slate, 0.105 * (j - 5), d * 0.391, -1.751, 0.077, 0.114, 0.06, 0.232)
            if j % 2:
                f.box(sienna, 0.105 * (j - 5), d * 0.391, -1.713, 0.077, 0.092, 0.018)
        f.panel(oxide, 0.612 * d, 0, -1.797, 0.077, 0.608, 0.134)
    f = w.part('船流指挥台', (0.64, -0.83, -0.79))
    for sign in D:
        u = f.on(0.07, 0, -2.25, a=Q * sign)
        u.skin(
            steel,
            [
                (0.04, 0, 0, 1.014, 0.57),
                (0.677, 0, -0.04, 1.01, 0.637),
                (0.984, 0, 0.023, 0.86, 0.457),
                (1.683, 0, 0.286, 0.647, 0.274),
                (1.87, 0, 0.297, 0.555, 0.214),
            ],
            panels=(0, 2, 4, 6),
            trim=slate,
            tint=sulphur,
            step=0.172,
        )
        u.panel(w.paint, 1.688, 0, 0.49, 0.446, 0.629, 0.127)
        u.box(opal, 1.725, 0, 0.415, 0.417, 0.588, 0.058, 0.21)
        u.box(aqua, 1.935, 0, 0.422, 0.014, 0.536, 0.017)
        for k in D:
            u.strip(lamp, 1.135, k * 0.372, 0.146, 0.59, 12, 0.011)
            u.tie(tin, (0.081, k * 0.79, 0.136), (1.644, k * 0.3, 0.355), 0.045)
        for j in range(3):
            u.mast(1.59 + j * 0.063, 0, 0.498, 0.229 + 0.071 * j, 0.013)
    f = w.part('储能机列', (-0.43, 0.45, -1.26))
    for s in D:
        u = f.on(y=s * 0.31, z=-2.585)
        for j in range(3):
            v = u.on(x=(j - 1) * 0.259, r=pi)
            bearing(v, 0.126)
            v.shaft(tin, 0, 0, 0.129, 0.099, 0.205)
            v.shaft(sienna, 0, 0, 0.191, 0.119, 0.085, 12, 0.91)
            v.shaft(aqua, 0, 0, 0.243, 0.096, 0.037)
    f = w.carriage('下弦调相滑台', (0, -0.48, 0.72), (0.79, 0, 0), 16)
    f.panel(iron, -0.4, 0, -1.703, 0.373, 0.556, 0.101)
    for j in range(7):
        f.box(frost, -0.52 + 0.04 * j, 0, -1.645, 0.033, 0.435, 0.033, 0.173)
    for s in D:
        f.box(day, -0.4, s * 0.241, -1.648, 0.244, 0.041, 0.031)
    return w.finish((3.85, -8.9, 3.04))


def moonwell():
    """白芒. The split collector faces +X. Its throat and helical cutter
    have independent shafts, with clearance inside the fixed crescent."""
    w = Plant(5348, iron, sulphur, ember)
    # fixed spindle rim through x=.18, r=1.31
    f = w.part('月井主轴承')
    u = f.on(p=-Q)
    u.shaft(char, 0, 0, -0.51, 1.428, 1.16, 52, 0.862)
    for x, r, h, c in (
        (-0.56, 1.429, 0.149, rail),
        (-0.291, 1.376, 0.119, sienna),
        (-0.15, 1.33, 0.094, steel),
        (0.037, 1.28, 0.1, slate),
        (0.107, 1.087, 0.091, sienna),
    ):
        u.shaft(c, 0, 0, x, r, h, 48, 0.989)
    for a in pitch(22):
        v = u.on(a=a)
        v.panel(w.paint if cos(a * 3) > 0.74 else steel, 1.341, 0, -0.34, 0.159, 0.329, 0.955, shift=-0.061)
        v.box(rail, 1.439, 0, -0.38, 0.046, 0.22, 0.367, 0.19)
        v.box(lamp, 1.464, 0, -0.335, 0.014, 0.154, 0.029)
        v.box(ember, 1.123, 0, 0.096, 0.154, 0.106, 0.035)
    # An open guard with a maintenance bay at the bottom and a pipe back
    # to the separator. Angles run from the crown towards positive Y.
    for s, title in zip(D, ('西弦回收管', '东弦回收管')):
        f = w.part(title, (0.282, 0.935 * s, 0.26))
        u = f.on(p=-Q, r=0).on(a=0 if s > 0 else pi)
        a, b = (-0.12, 2.84) if s > 0 else (0.72, 3.22)
        sector(
            u,
            steel,
            a,
            b,
            1.822,
            0.052,
            (0.351, 0.684, 0.153, 0.599, 1.216),
            panels=(0, 2, 4, 6),
            trim=slate,
            n=25,
            step=0.32,
        )
        around(u, iron, 1.654, 0.068, 0.169, 0.487, 36, a, b - a)
        around(u, w.light, 1.618, 0.039, 0.37, 0.058, 36, a, b - a)
        for i in range(12):
            t = (i + 0.5) / 12
            v = u.on(a=a + t * (b - a))
            h = sin(t * pi) ** 0.63
            c = sulphur if i in (1, 2, 9) else sienna if i % 3 else frost
            v.panel(c, 2.04 + 0.276 * h, 0, 0.051, 0.142, 0.246, 0.897 + 0.43 * h, 0.33)
            v.panel(c, 1.87 + 0.156 * h, 0, 0.422 + 0.273 * h, 0.494, 0.295, 0.139, 0.32)
            v.box(iron, 1.902 + 0.156 * h, 0, 0.513 + 0.266 * h, 0.226, 0.157, 0.042)
            v.box(lamp, 1.972 + 0.156 * h, 0, 0.54 + 0.266 * h, 0.04, 0.129, 0.027)
            for sign in D:
                v.tie(iron, (1.99, sign * 0.113, -0.188), (1.26, sign * 0.131, -0.751), 0.106)
                v.tie(tin, (2.06, sign * 0.113, 0.209), (1.295, sign * 0.131, -0.473), 0.064)
    f = w.part('缺口卸料斗', (0.1, 0.045, -1.24))
    f.skin(
        slate,
        [
            (-2.66, 0, -0.92, 0.64, 0.26),
            (-2.26, 0, -1.223, 1.22, 0.68),
            (-1.42, 0, -1.081, 1.77, 1.164),
            (-0.57, 0, -1.741, 1.294, 0.907),
            (0.329, 0, -2.095, 0.835, 0.715),
            (1.117, 0, -2.246, 0.698, 0.427),
        ],
        panels=(0, 2, 4, 6),
        trim=tin,
        tint=sulphur,
        step=0.236,
    )
    for s in D:
        v = f.on(y=s * 0.227, z=-2.311)
        v.box(iron, 0.64, 0, 0, 1.37, 0.17, 0.44, 0.24)
        for k in range(8):
            v.panel(sienna, 0.084 + 0.146 * k, 0, -0.229, 0.126, 0.149, 0.078)
    f.hatch(sulphur, 1.375, 0, -2.265, 0.675, 0.387, 0.156, n=9)
    f = w.part('筛分炉与检修栈台', (-1.15, -0.2, 0.28))
    u = f.on(p=Q)
    u.shaft(iron, 0, 0, 1.35, 1.41, 0.84, 28, 0.763)
    u.shaft(steel, 0, 0, 1.784, 0.947, 0.245, 28, 0.878)
    collar(u, 0.669, sienna, 1.815)
    for j, a in enumerate(pitch(13)):
        v = u.on(a=a)
        v.skin(
            sulphur if j % 4 == 0 else oxide,
            [
                (0.613, 0, 1.42, 0.211, 0.541),
                (0.929, 0, 1.421, 0.417, 0.929),
                (1.336, 0, 1.293, 0.584, 0.763),
                (1.534, 0, 1.37, 0.55, 0.782),
            ],
            panels=(4, 6),
            trim=steel,
            step=0.25,
        )
        v.box(rail, 1.55, 0, 1.389, 0.068, 0.296, 0.465, 0.248)
        for t in range(4):
            v.box(vent, 1.589, 0, 1.2 + t * 0.126, 0.042, 0.213, 0.041)
    for s in D:
        f.truss(slate, -2.343, s * 0.463, 0.146, 1.089, 0.332, 0.382, 7, 0.037)
    f.skin(
        iron,
        [
            (-3.18, 0, 0.322, 0.442, 0.264),
            (-2.861, 0, 0.289, 1.54, 0.644),
            (-2.658, 0, 0.178, 1.651, 0.883),
            (-2.383, 0, 0.088, 1.003, 1.163),
            (-1.719, 0, 0, 0.59, 0.83),
        ],
        panels=(0, 2, 4, 6),
        tint=sienna,
        trim=frost,
    )
    f.skyline(-2.798, 0, 0.589, 0.351, 0.793, 0.317, 16)
    f.mast(-2.679, 0.143, 0.638, 0.676, 0.016)
    f = w.part('逆旋收集盘', (0.97, 0.49, 0), -0.093, (0, 0, 0), (1, 0, 0))
    u = f.on(p=-Q)
    around(u, steel, 1.054, 0.373, 0.392, 0.357, 54)
    for j, a in enumerate(pitch(24)):
        v = u.on(a=a)
        v.panel(tin if j % 4 else sulphur, 1.087, 0, 0.581, 0.294, 0.227, 0.148)
        v.box(rail, 1.111, 0, 0.654, 0.163, 0.098, 0.037)
        v.box(lamp, 1.173, 0, 0.673, 0.061, 0.047, 0.022)
        v.tie(steel, (1.127, -0.081, 0.283), (1.319, 0.077, 0.992), 0.092)
        v.panel(iron, 1.319, 0.077, 1.03, 0.148, 0.214, 0.231)
        v.box(w.paint, 1.319, 0.077, 1.149, 0.109, 0.159, 0.047, 0.21)
    f = w.part('三头螺旋钻芯', (1.537, -0.248, 0.242), 0.163, (0, 0, 0), (1, 0, 0))
    u = f.on(p=-Q)
    u.shaft(iron, 0, 0, 0.98, 0.759, 1.622, 36, 0.687)
    u.shaft(tin, 0, 0, 1.871, 0.517, 0.371, 32, 0.647)
    for a in pitch(3):
        seq = [(a + j * 0.132, 0.681 - j * 0.0037, 0.521 + j * 0.035, 0.184, 0.084) for j in range(41)]
        u.arc(sienna, seq, b=0.31, welt=frost)
        u.arc(vent, [(v, r + 0.089, z, 0.034, 0.061) for v, r, z, q, h in seq])
    collar(u, 0.318, sulphur, 2.053, 9)
    u.shaft(char, 0, 0, 2.09, 0.263, 0.213, 28)
    u.shaft(ember, 0, 0, 2.203, 0.194, 0.022, 24)
    u.shaft(lamp, 0, 0, 2.22, 0.136, 0.02, 24)
    for j, a in enumerate(pitch(6)):
        v = u.on(a=a)
        v.skin(
            tin if j % 2 else sulphur,
            [
                (0.19, 0, 2.352, 0.064, 0.075),
                (0.279, 0, 2.262, 0.144, 0.274),
                (0.412, 0.036, 2.161, 0.174, 0.437),
                (0.511, 0.045, 2.061, 0.175, 0.252),
            ],
            welt=iron,
        )
    return w.finish((8.1, -6.77, 3.54))


def barrier():
    """栖浦. A long suspended antenna line. The top bank is swept backwards,
    the lower one tapers down to a tethered nulling mast."""
    w = Plant(5346, slate, lapis, violet)
    f = w.part('锁相母线')
    f.skin(
        iron,
        [
            (-2.877, 0, 0.864, 0.167, 0.19),
            (-2.519, 0, 0.884, 0.529, 0.31),
            (-1.677, 0, 0.816, 0.544, 0.413),
            (-0.48, 0, 0.74, 0.78, 0.516),
            (0.302, 0, 0.776, 0.87, 0.637),
            (1.683, 0, 0.818, 0.587, 0.407),
            (2.413, 0, 0.856, 0.468, 0.358),
            (2.91, 0, 0.938, 0.18, 0.138),
        ],
        b=0.23,
        panels=(0, 4),
        trim=slate,
        step=0.2,
    )
    for s in D:
        u = f.on(r=-s * Q)
        u.truss(steel, 0, -s * 0.836, 0.264, 5.281, 0.268, 0.1, 27, 0.026)
        u.tie(tin, (-2.72, -s * 0.745, 0.172), (2.72, -s * 0.745, 0.172), 0.043)
        u.box(violet, 0, -s * 0.71, 0.322, 4.83, 0.024, 0.019)
    for i in range(14):
        v = f.on(x=(i - 6.5) * 0.386)
        v.panel(steel if i % 4 else frost, 0, 0, 0.894, 0.319, 0.697, 0.205, cap=0.952)
        for s in D:
            v.box(slate, 0, 0.339 * s, 0.84, 0.21, 0.054, 0.176, 0.211)
            v.box(opal, 0, 0.367 * s, 0.871, 0.174, 0.018, 0.059)
            v.box(lamp if i in (0, 13) else day, 0, 0.374 * s, 0.873, 0.115, 0.01, 0.023)
    for d, name in zip(D, ('下缘相消阵列', '掠角接收列')):
        f = w.part(name, (0.27 * d, -0.19 * d, 0.86 * d))
        for j in range(10):
            x = (j - 4.5) * 0.527
            # Distinct aerofoil nose, active edge and angled buttress for each element.
            length = (1.848 - 0.525 * abs(x)) if d > 0 else (2.352 - 0.597 * abs(x))
            h = 1.372 if j in (1, 8) else 0.98
            z = 0.872 + d * 0.055
            v = f.on(x, 0, z, a=(0.186 if d < 0 else -0.331), p=d * Q)
            lift = 0.182 * d
            sy = (-0.423 if d > 0 else -0.149) * length
            v.skin(
                slate if j in (1, 4, 5, 8) else w.paint,
                [
                    (-0.12, 0, 0, 0.485, 0.238),
                    (0.129, 0, 0, 0.58, 0.354),
                    (min(0.371, 0.31 * length), sy * 0.194, lift * 0.237, 0.518, 0.271),
                    (0.49 * length, sy * 0.36, lift * 0.51, 0.387, 0.169),
                    (0.88 * length, sy * 0.831, lift * 0.773, 0.243, 0.126),
                    (length, sy, lift, 0.147, 0.091),
                ],
                panels=(2, 4, 6),
                trim=steel,
                step=0.249,
                welt=tin,
            )
            v.skin(
                iron,
                [
                    (0.229, 0.247, 0, 0.069, 0.219),
                    (0.54 * length, 0.201 + 0.433 * sy, lift * 0.533, 0.105, 0.197),
                    (length * h, sy + 0.065, lift + 0.025, 0.075, 0.096),
                ],
                welt=frost,
            )
            v.tie(
                w.light,
                (0.491 * length, sy * 0.356 + 0.192, lift * 0.51 + d * 0.071),
                (0.881 * length, sy * 0.831 + 0.121, lift * 0.773 + d * 0.059),
                0.033,
            )
            v.tie(
                tin,
                (length * h - 0.023, sy + 0.065, lift + 0.025),
                (length * h + 0.166, sy + 0.057, lift + 0.039),
                0.027,
            )
            v.box(flare, length * h + 0.17, sy + 0.056, lift + 0.038, 0.019, 0.029, 0.028)
            for i in range(4):
                v.box(tin, 0.092 + 0.052 * i, -0.037, 0.153, 0.024, 0.42, 0.039)
    f = w.part('指令塔与阻尼索', (0.06, 0.71, -0.368))
    v = f.on(p=-Q)
    v.skin(
        steel,
        [
            (-1.19, 0, 0, 0.56, 0.289),
            (-0.96, 0, 0, 0.773, 0.713),
            (-0.655, 0, 0, 0.868, 1.244),
            (-0.487, 0, 0, 0.612, 1.08),
            (0.11, 0, 0, 0.268, 0.412),
            (0.51, 0, 0, 0.157, 0.155),
        ],
        panels=(0, 2, 4, 6),
        trim=tin,
        tint=lapis,
        step=0.154,
    )
    for s in D:
        for y in (-0.096, 0.093):
            f.tie(steel, (2.357 * s, y, 0.661), (0.061 * s, y, -0.38), 0.024)
            f.tie(rail, (1.213 * s, y, 0.741), (0.025 * s, y, -0.291), 0.047)
        f.panel(iron, s * 0.551, 0, 0.69, 0.237, 1.335, 0.387)
        f.strip(violet, s * 0.543, -0.674, 0.649, 0.213, 4, 0.026)
    f.tie(steel, (0, 0, -0.26), (0, 0, -2.13), 0.054)
    for s in D:
        f.tie(rail, (s * 0.056, 0, -0.148), (s * 0.049, 0, -1.981), 0.022)
    f = w.part('悬垂零点校正器', (0, 0, -1.014), 0.087, (0, 0, -2.13))
    u = f.on(p=-Q)
    u.skin(
        lapis,
        [
            (1.767, 0, 0, 0.07, 0.076),
            (2.043, 0, 0, 0.226, 0.232),
            (2.133, 0, 0, 0.419, 0.416),
            (2.367, 0, 0, 0.331, 0.329),
            (2.631, 0, 0, 0.169, 0.179),
            (3.154, 0, 0, 0.038, 0.044),
        ],
        panels=(0, 2, 4, 6),
        trim=tin,
        step=0.149,
    )
    for a in pitch(5):
        u = f.on(a=a).on(p=-Q)
        u.skin(
            steel,
            [
                (1.997, 0, 0.077, 0.081, 0.054),
                (2.181, 0, 0.217, 0.151, 0.144),
                (2.321, 0, 0.247, 0.139, 0.145),
                (2.817, 0, 0.158, 0.031, 0.033),
            ],
            welt=iron,
        )
        u.tie(violet, (2.37, 0, 0.296), (2.671, 0, 0.217), 0.021)
    f.shaft(day, 0, 0, -3.159, 0.022, 0.079)
    return w.finish((3.264, -8.14, 2.417))


def starlight():
    """碧海. An arched return path cradles the light trap. Two unlike
    electrodes face each other, with the hot cage turning in the middle."""
    w = Plant(5347, glaze, jade, lime)
    f = w.part('偏置回流拱')
    for s in D:
        k = [
            (x, y + 0.13 * s, z, 0.117, 0.114)
            for x, y, z in (
                (-2.27, 0, 0),
                (-1.924, 0.36, -0.038),
                (-1.14, 0.796, -0.139),
                (-0.472, 0.946, -0.169),
                (0.636, 0.942, -0.179),
                (1.329, 0.702, -0.144),
                (2.29, 0, 0.024),
            )
        ]
        f.skin(steel, k, welt=tin)
        f.skin(lime, [(x, y, z - 0.058, 0.038, 0.055) for x, y, z, q, h in k])
    f.skin(
        iron,
        [
            (-2.296, 0, 0, 0.5, 0.27),
            (-1.47, 0.653, -0.101, 0.345, 0.175),
            (-0.76, 0.89, -0.153, 0.254, 0.178),
            (0, 0.948, -0.17, 0.345, 0.28),
            (0.78, 0.906, -0.16, 0.273, 0.221),
            (1.576, 0.574, -0.103, 0.314, 0.254),
            (2.367, 0, 0, 0.457, 0.36),
        ],
        panels=(0, 4),
        trim=w.paint,
    )
    # The star is caged. The return arm connects its rear bearing.
    f.on(r=-Q).shaft(iron, 0, 0, 0.567, 0.063, 0.741, 12, 1.914)
    f.panel(tin, 0, 0.89, -0.094, 0.525, 0.417, 0.365)
    for s, title in zip(D, ('北极辉光聚焦器', '南极发射枪')):
        u = w.part(title, (s * 0.848, 0, 0.011)).on(a=0 if s < 0 else pi)
        u.skin(
            jade,
            [
                (-3.598, 0, 0.025, 0.113, 0.13),
                (-3.049, 0, 0, 0.518, 0.63),
                (-2.65, 0, 0, 1.016, 0.854),
                (-2.217, 0, 0, 0.822, 0.839),
                (-1.817, 0, 0, 0.647, 0.683),
                (-1.717, 0, 0, 0.599, 0.424),
            ],
            b=0.49,
            panels=(0, 2, 4, 6),
            trim=steel,
            tint=gold,
            welt=tin,
            step=0.234,
        )
        u.shaft_x(iron, -1.407, 0, 0, 0.262, 0.834, 24, 0.627)
        for i in range(6):
            u.shaft_x(glaze if i % 2 else jade, -1.746 + i * 0.113, 0, 0, 0.345 - i * 0.025, 0.069, 16, 0.89)
        u.shaft_x(w.light, -1.003, 0, 0, 0.146, 0.152, 24, 0.722)
        u.shaft_x(day, -0.782, 0, 0, 0.108, 0.311, 16, 0.4)
        u.shaft_x(lime, -0.561, 0, 0, 0.026, 0.197, 8, 0.19)
        u.shaft_x(steel, -3.392, 0, 0, 0.074, 0.525, 12)
        u.shaft_x(aqua, -3.687, 0, 0, 0.061, 0.072, 12)
        for k in D:
            u.strip(lamp, -2.488, 0.443 * k, 0, 0.434, 18, 0.013)
            for j in range(4):
                u.box(steel, -2.71 + j * 0.086, 0.382 * k, 0.163, 0.071, 0.138, 0.341, 0.294)
        # Petals are individually bolted into the body. Their heights and
        # number distinguish the emitter and the focusing bank from behind.
        u = w.part('聚焦器三片翼' if s < 0 else '发射端五片翼', (0.57 * s, -0.59, 0.65 * s)).on(a=0 if s < 0 else pi)
        for j, a in enumerate(pitch(3 if s < 0 else 5, 0.5 if s < 0 else 0)):
            v = u.on(r=a)
            length = (1.241 if j else 1.409) if s < 0 else (1.038 if j else 1.26)
            v.skin(
                glaze,
                [
                    (-3.264, 0, 0.344 * length, 0.155, 0.126),
                    (-2.917, 0, 0.68 * length, 0.336, 0.194),
                    (-2.246, 0, 0.897 * length, 0.594, 0.264),
                    (-1.947, 0, 0.861 * length, 0.546, 0.264),
                    (-1.257, 0, 0.683 * length, 0.303, 0.138),
                    (-0.99, 0, 0.568 * length, 0.088, 0.061),
                ],
                panels=(0, 4),
                trim=frost,
                tint=gold,
                welt=tin,
                step=0.267,
            )
            v.skin(
                jade,
                [
                    (-2.946, 0, 0.146, 0.151, 0.157),
                    (-2.525, 0, 0.555 * length, 0.374, 0.623 * length),
                    (-2.136, 0, 0.624 * length, 0.432, 0.562 * length),
                    (-1.741, 0, 0.81 * length, 0.318, 0.216),
                ],
                panels=(2, 6),
                trim=steel,
                welt=iron,
                step=0.183,
            )
            v.skin(
                sienna,
                [
                    (-2.303, 0, 0.399 * length, 0.186, 0.151),
                    (-1.779, 0, 0.457 * length, 0.231, 0.159),
                    (-1.265, 0, 0.532 * length, 0.151, 0.144),
                    (-1.119, 0, 0.604 * length, 0.036, 0.054),
                ],
            )
            v.tie(lime, (-2.079, 0, 0.337 * length), (-1.33, 0, 0.462 * length), 0.045)
            v.tie(tin, (-1.99, 0.17, 0.758 * length), (-1.815, 0.09, 0.251), 0.068)
            v.box(day, -1.042, 0, 0.587 * length, 0.094, 0.062, 0.037)
    f = w.part('引导灯核', (0, -0.914, 0), 0.211, (0, 0, 0), (0, 1, 0))
    u = f.on(r=Q)
    collar(u, 0.265, jade, n=9)
    loom(
        u,
        [
            (-0.211, 0, 0, 0.028, 0.028),
            (-0.176, 0, 0, 0.112, 0.112),
            (-0.09, 0, 0, 0.174, 0.174),
            (0, 0, 0, 0.211, 0.215),
            (0.09, 0, 0, 0.174, 0.174),
            (0.176, 0, 0, 0.112, 0.112),
            (0.211, 0, 0, 0.028, 0.028),
        ],
        lamp,
        ribs=8,
        seam=0.9,
        n=32,
        accent=day,
    )
    for a in pitch(7):
        v = u.on(a=a)
        v.tie(tin, (0.183, 0, 0.003), (0.347, 0, 0.063), 0.03)
        v.tie(aqua, (0.316, 0, 0.064), (0.412, 0, 0.077), 0.022)
    return w.finish((3.234, -8.611, 4.043))


def claim():
    """滨湾. A four-sided standard. Its split crown carries a much thinner
    suspended counterpoise below the shoulder."""
    w = Plant(5069, basalt, gold, lamp)
    f = w.part('授印塔身')
    v = f.on(p=Q)
    v.skin(
        iron,
        [
            (-2.54, 0, 0, 0.224, 0.241),
            (-1.838, 0, 0, 0.517, 0.571),
            (-1.291, 0, 0, 0.781, 0.864),
            (-0.512, 0, 0, 1.524, 1.531),
            (0.14, 0, 0, 1.213, 1.269),
            (0.289, 0, 0, 1.148, 1.162),
            (1.224, 0, 0, 1.017, 1.052),
            (2.654, 0, 0, 0.523, 0.549),
            (2.862, 0, 0, 0.176, 0.176),
        ],
        b=(0.192, 0.192),
        panels=(0, 2, 4, 6),
        trim=slate,
        tint=tin,
        step=0.191,
    )
    for i in range(6):
        z = -0.954 + i * 0.112
        y = 1.226 + 0.096 * i
        f.panel(steel if i in (1, 4) else basalt, 0, 0, z, y, y, 0.089, 0.117)
    f.panel(bone, 0, 0, -0.26, 1.732, 1.732, 0.071, 0.137)
    for j in range(6):
        f.shaft(sienna if j % 2 else steel, 0, 0, -1.314 - j * 0.154, 0.478 - j * 0.046, 0.093, 8)
    f = w.part('四色竖标', (0, 0, 1.034))
    for a in pitch(4):
        u = f.on(a=a).on(p=Q)
        for s in D:
            u.skin(
                gold if s > 0 else bone,
                [
                    (-0.206, 0.197 * s, -0.726, 0.545, 0.215),
                    (0.186, 0.212 * s, -0.658, 0.396, 0.196),
                    (1.295, 0.183 * s, -0.54, 0.321, 0.152),
                    (2.592, 0.11 * s, -0.295, 0.167, 0.119),
                    (2.883, 0.059 * s, -0.163, 0.068, 0.069),
                ],
                b=0.452,
                panels=(0,),
                trim=gold if s > 0 else glaze,
                step=0.314,
            )
            u.tie(tin, (0.069, 0.169 * s, -0.734), (2.713, 0.08 * s, -0.314), 0.03)
        u.skin(
            ember,
            [
                (0.238, 0, -0.686, 0.026, 0.027),
                (0.689, 0, -0.675, 0.051, 0.045),
                (2.494, 0, -0.323, 0.052, 0.063),
                (2.832, 0, -0.183, 0.036, 0.043),
            ],
        )
        for length in range(6):
            z = 0.28 + 0.117 * length
            u.box(sienna, z, 0, -0.701 + 0.078 * z, 0.019, 0.135, 0.054)
            u.box(day, z, 0, -0.739 + 0.078 * z, 0.009, 0.029, 0.039)
    for s, role in zip(D, ('西侧悬旗桁', '东侧悬旗桁')):
        f = w.part(role, (s * 0.85, 0.057, -0.149))
        u = f.on(a=pi if s < 0 else 0)
        u.skin(
            sienna,
            [
                (0.457, 0, -0.531, 1.259, 0.815),
                (0.905, 0, -0.533, 0.84, 0.65),
                (1.327, 0, -0.408, 0.617, 0.522),
                (1.77, 0, -0.274, 0.465, 0.321),
                (2.018, 0, -0.108, 0.218, 0.16),
            ],
            panels=(0, 2, 4, 6),
            trim=steel,
            tint=oxide,
            step=0.184,
        )
        u.skin(
            slate,
            [
                (0.692, 0, -0.264, 0.829, 0.296),
                (1.218, 0, -0.139, 0.678, 0.254),
                (1.661, 0, -0.012, 0.411, 0.251),
                (2.054, 0, 0.339, 0.214, 0.136),
                (2.203, 0, 0.629, 0.06, 0.074),
            ],
            panels=(2, 4, 6),
            trim=basalt,
            tint=gold,
        )
        u.mast(1.321, -0.073, -0.156, 0.44, 0.017, lamp)
        u.mast(1.249, -0.073, -0.114, 0.291, 0.015)
        u.skyline(1.113, 0.039, -0.078, 0.424, 0.43, 0.138, 13, sienna)
        for n in range(5):
            v = u.on(1.022 + 0.158 * n, 0, -0.448 + 0.036 * n, p=-Q)
            length = 1.357 - 0.18 * n
            v.skin(
                claret,
                [
                    (0, 0, 0, 0.56, 0.123),
                    (0.296, 0, 0, 0.527, 0.132),
                    (length, 0, 0.149, 0.261, 0.063),
                    (length + 0.164, 0, 0.173, 0.182, 0.044),
                ],
                panels=(0, 4),
                step=0.162,
                trim=oxide,
                welt=gold,
            )
            v.tie(lamp, (0.319, 0, -0.063), (length, 0, 0.109), 0.027)
            v.box(steel, length + 0.173, 0, 0.172, 0.057, 0.202, 0.056)
    f = w.part('冠顶信标', (0, -0.47, 0.6), 0.073, (0, 0, 2.88))
    f.shaft(iron, 0, 0, 2.936, 0.061, 0.539, 12, 0.713)
    for a in pitch(3):
        u = f.on(a=a)
        u.tie(gold, (0.012, 0, 2.876), (0.153, 0, 3.137), 0.048)
        u.tie(bone, (0.153, 0, 3.137), (0.069, 0, 3.466), 0.035)
    f.shaft(day, 0, 0, 3.183, 0.069, 0.136, 12, 0.16)
    f = w.part('塔底铅锤', (0.214, 0, -0.83))
    f.shaft(steel, 0, 0, -2.696, 0.061, 0.527, 8)
    for a in pitch(4):
        u = f.on(a=a).on(p=-Q)
        u.skin(
            gold,
            [
                (1.612, 0, 0.219, 0.24, 0.075),
                (2.139, 0, 0.263, 0.274, 0.199),
                (2.381, 0, 0.249, 0.187, 0.117),
                (2.94, 0, 0.078, 0.071, 0.058),
            ],
            welt=tin,
        )
        u.box(lamp, 2.14, 0, 0.36, 0.069, 0.169, 0.031)
    f.shaft(sienna, 0, 0, -3.011, 0.024, 0.346, 8, 4.7)
    f.shaft(ember, 0, 0, -3.206, 0.023, 0.097)
    return w.finish((4.633, -8.361, 2.592))


def precinct():
    """南泉. A long sealed data court. A sharp offset prow leaves the
    switching hall and its lifts visible behind the folded blast wall."""
    w = Plant(5129, slate, claret, ion)
    f = w.part('辖区母城')
    f.skin(
        steel,
        [
            (-2.958, 0.095, 0.233, 0.468, 1.28),
            (-2.798, 0.057, 0.198, 0.945, 1.872),
            (-1.562, 0.071, 0.178, 1.239, 2.157),
            (0.569, 0.04, 0.035, 1.279, 2.229),
            (1.787, -0.144, -0.112, 1.268, 2.294),
            (2.37, -0.222, -0.21, 0.993, 2.193),
            (2.608, -0.256, -0.421, 0.669, 1.696),
        ],
        panels=(0, 2, 4, 6),
        step=0.361,
        trim=slate,
        tint=tin,
        b=0.139,
    )
    # The service edge on the right contains most of the exposed machinery.
    f.skin(
        iron,
        [
            (2.173, -0.219, -0.27, 1.016, 2.045),
            (2.441, -0.291, -0.249, 1.232, 2.253),
            (2.722, -0.34, -0.373, 1.059, 2.274),
            (2.968, -0.395, -0.57, 0.661, 1.943),
        ],
        panels=(0, 2, 4, 6),
        step=0.227,
        trim=tin,
        tint=sienna,
        b=0.109,
    )
    f.hatch(frost, 3.102, -0.375, -0.801, 0.591, 0.705, 0.132)
    f.skin(
        basalt,
        [(-3.191, 0, 0.137, 0.311, 0.581), (-2.816, 0.026, 0.193, 0.852, 0.814), (-2.661, 0.014, 0.191, 1.374, 0.914)],
        panels=(2, 4, 6),
        trim=steel,
    )
    f = w.part('西段折甲', (-1.191, -0.53, 0.049))
    for j in range(8):
        x = 0.364 - j * 0.434
        h = 1.391 - 0.051 * j
        y = -0.731 - 0.027 * min(j, 3) + 0.018 * max(j - 3, 0)
        z = 0.143 + j * 0.028
        v = f.on(x, y, z, p=Q)
        v.skin(
            slate if j != 6 else iron,
            [
                (-h, 0.046, 0, 0.391, 0.346),
                (-h + 0.261, -0.084, 0.005, 0.48, 0.394),
                (0.26, -0.073, 0.052, 0.451, 0.425),
                (h - 0.142, 0.037, 0.121, 0.39, 0.408),
                (h + 0.028, 0.212, 0.13, 0.311, 0.33),
            ],
            panels=(0, 4, 6),
            step=0.24,
            trim=steel if j in (4, 5) else slate,
            welt=iron,
            b=0.243,
        )
        v.skin(
            steel,
            [
                (-h + 0.06, -0.18, 0.124, 0.144, 0.065),
                (-0.741, -0.312, 0.116, 0.112, 0.068),
                (0.684, -0.258, 0.171, 0.108, 0.074),
                (h - 0.085, -0.107, 0.171, 0.103, 0.079),
            ],
            welt=tin,
        )
        v.tie(ion, (-h + 0.11, -0.179, -0.068), (-0.21, -0.309, 0.049), 0.021)
        v.box(lamp if j in (1, 6) else aqua, 0.126, -0.311, 0.021, 0.083, 0.025, 0.172)
        if j in (0, 7):
            v.box(claret, 0.177, -0.274, 0.002, 0.755, 0.12, 0.351, 0.168)
            v.strip(lamp, 0.186, -0.353, 0.006, 0.496, 11, 0.019)
    f = w.part('上层议事厅', (0.65, -1.087, 0.79))
    f.skin(
        iron,
        [
            (0.532, -0.427, 0.391, 1.011, 1.297),
            (0.937, -0.479, 0.467, 1.349, 1.292),
            (1.421, -0.472, 0.54, 1.461, 1.466),
            (2.264, -0.441, 0.438, 1.366, 1.436),
            (2.757, -0.438, 0.244, 1.112, 1.246),
        ],
        panels=(0, 2, 4, 6),
        trim=slate,
        tint=oxide,
        step=0.317,
        b=0.129,
    )
    for i in range(5):
        z = 0.286 + 0.127 * i
        f.panel(opal, 1.641, -1.162, z, 1.957, 0.392, 0.105, 0.16)
        f.panel(tin if i == 4 else steel, 1.631, -1.19, z + 0.052, 2.001, 0.425, 0.045, 0.15)
        f.strip(day if i == 3 else aqua, 1.624, -1.357, z, 1.712, 41, 0.019, 0.649)
        f.strip(lamp, 1.624, -1.35, z - 0.028, 1.471, 27, 0.015, 0.334)
    f.skyline(1.616, -0.289, 1.119, 1.195, 0.521, 0.264, 35)
    for j in range(4):
        f.mast(1.943 + 0.064 * j, -0.413, 1.187, 0.673 - 0.126 * j, 0.019)
    f = w.part('东段避弹檐', (0.831, -0.531, -0.84))
    f.skin(
        steel,
        [
            (0.419, -0.737, -0.652, 0.639, 1.528),
            (0.991, -0.774, -0.705, 0.973, 1.519),
            (1.883, -0.721, -0.667, 1.072, 1.578),
            (2.371, -0.682, -0.566, 0.919, 1.336),
            (2.788, -0.644, -0.692, 0.793, 1.158),
        ],
        panels=(0, 2, 4, 6),
        trim=slate,
        tint=claret,
        step=0.213,
    )
    for j in range(7):
        x = 0.86 + 0.193 * j
        u = f.on(x, -1.171, -0.47, p=Q)
        u.skin(
            iron,
            [
                (-1.163, 0.053, 0.174, 0.157, 0.158),
                (-0.734, -0.125, 0.114, 0.369, 0.148),
                (0.248, -0.136, 0.008, 0.362, 0.151),
                (0.632, -0.014, -0.072, 0.338, 0.148),
            ],
            panels=(0, 6),
            trim=tin,
            tint=sienna,
            step=0.191,
        )
        u.box(w.paint, -0.321, -0.303, 0.089, 0.743, 0.074, 0.113, 0.19)
        u.strip(lamp, -0.142, -0.361, 0.089, 0.418, 6, 0.041)
    f = w.part('内侧并联堆区', (-0.68, 0.918, -0.257))
    f.truss(tin, -0.026, 0.603, -0.68, 5.167, 0.33, 0.433, 21, 0.042)
    for k in range(5):
        v = f.on(-2.027 + 0.857 * k, 0.637, 0.121, p=Q)
        v.skin(
            iron,
            [
                (-0.697, 0, -0.169, 0.718, 0.697),
                (-0.487, 0.118, -0.096, 0.937, 0.779),
                (0.543, 0.097, 0.078, 0.796, 0.839),
                (0.969, -0.121, 0.215, 0.671, 0.754),
            ],
            panels=(0, 2, 4, 6),
            trim=tin,
            tint=claret,
            step=0.241,
        )
        for j in range(5):
            v.box(slate, j * 0.182 - 0.403, 0.564, 0.002, 0.164, 0.139, 0.575, 0.123)
            v.box(ion, j * 0.182 - 0.403, 0.641, 0.135, 0.045, 0.017, 0.213)
        v.truss(steel, 0.293, 0.349, 0.369, 1.031, 0.29, 0.172, 7, 0.018)
    f = w.carriage('外墙维护升降厅', (-0.273, -0.88, -0.481), (0, 0, 1.427), 26)
    f.panel(tin, -1.587, -1.137, -0.696, 0.586, 0.21, 0.237)
    f.strip(lamp, -1.587, -1.241, -0.646, 0.428, 14, 0.016)
    f.box(claret, -1.587, -1.226, -0.73, 0.475, 0.088, 0.061, 0.16)
    f = w.part('升降导槽', (-0.417, -0.469, 0.298))
    for s in D:
        f.box(iron, -1.587 + s * 0.191, -1.069, 0.018, 0.11, 0.176, 1.939, 0.261)
        f.box(tin, -1.587 + s * 0.191, -1.157, 0.015, 0.047, 0.051, 1.863)
    return w.finish((5.12, -9.333, 3.637))


def anchor():
    """The three vanes bear the stationary service lines. A separate
    transfer car docks with both ends of the exposed descent cable."""
    w = Plant(6833, steel, oxide, aqua)
    f = w.part('赤道交接大厅')
    u = f.on(p=Q)
    u.skin(
        w.armor,
        [
            (-0.243, 0, 0, 0.567, 0.611),
            (0.091, 0, 0, 1.014, 1.036),
            (0.572, 0, 0, 1.448, 1.556),
            (1.037, 0, 0, 1.395, 1.423),
            (1.351, 0, 0, 0.974, 0.953),
            (1.518, 0, 0, 0.644, 0.636),
        ],
        panels=(0, 2, 4, 6),
        trim=iron,
        welt=tin,
        step=0.158,
        b=0.573,
    )
    for x, r, c in (
        (-0.088, 0.476, sienna),
        (0.106, 0.558, steel),
        (0.296, 0.661, iron),
        (0.763, 0.897, oxide),
        (1.269, 0.644, frost),
        (1.366, 0.487, oxide),
    ):
        f.shaft(c, 0, 0, x, r, 0.123, 24, 0.949)
        around(f, lamp, r * 0.974, 0.021, x + 0.052, 0.024)
    for j, a in enumerate(pitch(11)):
        v = f.on(a=a)
        v.panel(iron, 0.63, 0, 0.487, 0.166, 0.271, 0.181)
        v.box(aqua, 0.718, 0, 0.546, 0.034, 0.167, 0.034)
        v.panel(w.paint, 0.51, 0, 1.291, 0.17, 0.204, 0.281, shift=-0.073)
    f = w.part('天顶驳船台', (0, 0.439, 0.938))
    f.skin(
        steel,
        [
            (-0.837, 0, 1.935, 0.317, 0.188),
            (-0.44, 0, 1.728, 0.519, 0.39),
            (-0.17, 0, 1.682, 0.707, 0.454),
            (0.134, 0, 1.662, 0.691, 0.449),
            (0.38, 0, 1.701, 0.54, 0.359),
            (0.92, 0, 1.49, 0.44, 0.25),
        ],
        panels=(0, 2, 4, 6),
        trim=frost,
        tint=oxide,
        step=0.151,
    )
    for d in D:
        u = f.on(a=Q * d)
        u.skin(
            steel,
            [(0.12, 0, 1.681, 0.519, 0.483), (0.491, 0, 1.637, 0.471, 0.363), (0.752, 0, 1.523, 0.559, 0.314)],
            panels=(2, 4, 6),
        )
        u.hatch(oxide, 0.863, 0, 1.529, 0.482, 0.271, 0.105)
        u.strip(lamp, 0.468, 0.214, 1.677, 0.267, 7, 0.013)
    f.skyline(-0.113, 0, 1.828, 0.445, 0.399, 0.286, 17, iron)
    for i in range(4):
        f.mast(-0.308 + 0.06 * i, 0, 2.036, 0.378 + 0.142 * (3 - i), 0.013)
    for j, (a, title) in enumerate(zip(pitch(3, 0.073), ('曙面采光翼', '夜面换热翼', '晨昏线牵引翼'))):
        u = w.part(title, (1.121 * cos(a), 1.121 * sin(a), 0.237)).on(a=a, z=0.844)
        u.truss(iron, 1.865, 0, 0, 2.414, 0.438, 0.269, 14, 0.042)
        u.skin(
            steel,
            [
                (0.411, 0, 0, 0.451, 0.601),
                (0.881, 0, 0, 0.52, 0.385),
                (1.124, 0, 0, 0.449, 0.298),
                (2.772, 0, 0, 0.276, 0.227),
                (3.249, 0, 0, 0.447, 0.306),
            ],
            panels=(2, 4, 6),
            trim=slate,
            tint=oxide,
        )
        for d in D:
            v = u.on(y=d * 0.251, z=0.134, r=0.544 * d)
            v.skin(
                frost if j == 2 else slate,
                [
                    (0.854, 0, 0, 0.071, 0.116),
                    (1.586, d * 0.158, 0, 0.384, 0.149),
                    (2.848, d * 0.362, 0, 0.745, 0.13),
                    (3.279, d * 0.242, 0, 0.481, 0.071),
                ],
                panels=(0, 4),
                step=0.333,
                welt=iron,
            )
            for i in range(9):
                x = (i + 0.5) / 9
                v.panel(
                    solar, 1.277 + 1.773 * x, d * (0.089 + 0.249 * x), 0.086, 0.173, 0.132 + x * 0.511, 0.053, b=0.312
                )
            v.tie(oxide, (0.927, 0.061 * d, 0.067), (3.043, 0.647 * d, 0.076), 0.057)
            v.tie(steel, (1.141, 0.089 * d, 0.078), (3.042, 0.682 * d, 0.077), 0.021)
            u.tie(tin, (3.118, d * 0.227, 0.014), (0.119, d * 0.112, 1.161), 0.027)
            u.tie(gold, (3.118, d * 0.227, 0.054), (0.247, d * 0.049, -0.959), 0.029)
            u.box(oxide, 3.192, d * 0.316, 0, 0.274, 0.238, 0.384, 0.261)
            u.beacon(flare, 3.256, d * 0.321, 0.18, 0.024)
        u.hatch(frost, 3.389, 0, 0, 0.412, 0.255, 0.141, n=11)
        for i in range(7):
            u.box(tin, 1.131 + i * 0.238, 0, 0.159, 0.114, 0.143, 0.084, 0.276)
            u.strip(aqua, 1.131 + i * 0.238, 0, 0.209, 0.108, 3, 0.023)
    f = w.part('悬梯双索', (0, -0.811, -0.1))
    f.shaft(iron, 0, 0, -1.496, 0.052, 2.815, 12)
    for s in D:
        f.shaft(steel, s * 0.138, 0, -1.5, 0.027, 2.955, 8)
        f.shaft(aqua, s * 0.145, 0.016, -1.5, 0.011, 2.919, 8)
    for end in (-0.297, -2.683):
        f.shaft(frost, 0, 0, end, 0.245, 0.157, 12, 0.9)
        f.shaft(sienna, 0, 0, end - 0.065, 0.267, 0.054, 16)
    f = w.part('下层转运座', (0.142, 0, -0.975))
    f.shaft(steel, 0, 0, -2.979, 0.277, 0.535, 16, 1.278)
    for a in pitch(4):
        u = f.on(a=a)
        u.box(iron, 0.27, 0, -3.05, 0.246, 0.279, 0.628, 0.293)
        u.box(lamp, 0.396, 0, -3.051, 0.039, 0.178, 0.054)
        u.panel(oxide, 0.267, 0, -3.281, 0.254, 0.24, 0.238)
    f.shaft(iron, 0, 0, -3.474, 0.043, 0.598, 8, 1.948)
    f.shaft(day, 0, 0, -3.799, 0.026, 0.082)
    f = w.carriage('吊索运货车', (-0.862, 0.32, -0.132), (0, 0, 1.489), 22)
    around(f, iron, 0.222, 0.09, -2.226, 0.545, 24)
    for a in pitch(6):
        u = f.on(a=a)
        u.box(oxide, 0.271, 0, -2.184, 0.182, 0.215, 0.513, 0.38)
        u.box(steel, 0.368, 0, -2.145, 0.048, 0.119, 0.321, 0.123)
        u.box(aqua, 0.389, 0, -2.074, 0.025, 0.093, 0.036)
    return w.finish((4.13, -8.162, 4.376))


def customs():
    """The inspection berth is open through +X. The tax office is installed
    on the exposed truss after conversion. Keep it out of the frame's parts."""
    w = Plant(6834, iron, sulphur, lamp)
    f = w.part('关口拖运座')
    f.skin(
        iron,
        [
            (-3.129, 0, 0, 0.397, 0.633),
            (-2.948, 0, 0.061, 1.131, 1.573),
            (-2.399, 0, 0.096, 1.367, 1.99),
            (-1.88, 0, -0.134, 1.711, 1.884),
            (-1.421, 0, -0.222, 1.352, 1.198),
        ],
        panels=(0, 2, 4, 6),
        welt=steel,
        trim=slate,
        tint=sulphur,
        step=0.211,
    )
    f.hatch(sulphur, -1.294, 0, -0.261, 1.085, 0.769, 0.145)
    for s in D:
        u = f.on(y=0.706 * s, p=Q)
        u.truss(steel, -0.124, 0, 2.222, 1.872, 0.159, 0.35, 9, 0.035)
        u.box(sienna, 0, 0, 2.743, 1.402, 0.212, 0.194, 0.331)
        u.strip(day, 0, 0.141 * s, 2.748, 1.08, 12, 0.033)
        u.panel(sulphur, 0.19, 0.14 * s, 1.927, 0.911, 0.175, 0.185)
    for s, title in zip(D, ('右舷桁架', '左舷桁架')):
        f = w.part(title, (0.057, 0.88 * s, -0.152))
        for d in D:
            v = f.on(y=0.916 * s, z=d * 0.686)
            v.truss(tin, 0.363, 0, 0, 5.106, 0.232, 0.293, 16, 0.046)
            v.box(steel, 0.344, 0.102 * s, 0.167 * d, 5.278, 0.156, 0.113, 0.21)
            v.box(rail, 0.29, -0.107 * s, -0.127 * d, 5.181, 0.102, 0.129, 0.124)
            v.strip(lamp, 0.311, -0.126 * s, -0.22 * d, 5.066, 34, 0.025)
            v.skin(
                w.paint,
                [
                    (-2.542, -0.423 * s, -0.117 * d, 0.289, 0.418),
                    (-2.113, 0, 0, 0.417, 0.519),
                    (-1.933, 0, 0, 0.461, 0.461),
                    (-1.568, 0, 0, 0.29, 0.375),
                ],
                panels=(0, 2, 4, 6),
                trim=steel,
            )
            v.skin(
                steel,
                [
                    (2.164, 0, 0, 0.314, 0.35),
                    (2.686, 0, 0, 0.389, 0.419),
                    (3.061, 0, 0.076 * d, 0.349, 0.321),
                    (3.351, 0.083 * s, 0.197 * d, 0.178, 0.197),
                ],
                panels=(0, 2, 4, 6),
                trim=frost,
                tint=sulphur,
            )
            v.box(aqua, 3.351, 0.086 * s, 0.208 * d, 0.053, 0.125, 0.113)
        for i in range(4):
            u = f.on(-1.613 + 1.459 * i, s * 0.945, 0, p=Q)
            u.skin(
                slate,
                [
                    (-0.926, 0, 0, 0.387, 0.377),
                    (-0.568, 0, 0, 0.408, 0.414),
                    (-0.311, 0, 0.035, 0.301, 0.197),
                    (0.317, 0, 0, 0.319, 0.288),
                    (0.681, 0, 0, 0.439, 0.429),
                    (0.945, 0, 0, 0.383, 0.351),
                ],
                panels=(0, 2, 4, 6),
                trim=steel,
                tint=oxide,
                step=0.151,
            )
            u.box(sulphur, 0.139, s * 0.189, -0.015, 0.433, 0.177, 0.214, 0.28)
            if i < 3:
                for d in D:
                    v = f.on(x=-1.613 + 1.459 * i, y=s * 0.942)
                    v.tie(steel, (0.11, 0, d * 0.599), (0.706, 0, 0), 0.068)
                    v.tie(steel, (0.706, 0, 0), (1.386, 0, d * 0.591), 0.068)
    f = w.part('货舱底导梁', (0.524, 0, -0.857))
    for i in range(4):
        v = f.on(x=-1.616 + i * 1.46, a=Q)
        v.truss(slate, 0, 0, -0.707, 1.877, 0.219, 0.286, 7, 0.042)
        v.truss(tin, 0, 0, 0.711, 1.83, 0.218, 0.257, 7, 0.038)
        v.box(sulphur, 0, 0, 0.866, 1.633, 0.133, 0.056, 0.316)
    f.truss(steel, 0.89, 0, -0.861, 4.536, 0.439, 0.192, 18, 0.04)
    f.box(iron, 0.747, 0.065, -0.632, 4.641, 0.423, 0.098, 0.128)
    for s in D:
        f.box(lamp, 0.683, 0.164 * s, -0.56, 4.538, 0.035, 0.062)
    f = w.carriage('吊装钳口', (0.964, 0.451, 0.382), (2.87, 0, 0), 21)
    for y in D:
        for z in D:
            u = f.on(x=-0.744, y=0.59 * y, z=0.417 * z)
            u.panel(oxide, 0, 0, 0, 0.319, 0.285, 0.171, 0.209)
            u.box(iron, 0, 0.087 * y, -0.097 * z, 0.269, 0.152, 0.281, 0.223)
            u.box(day, 0, -0.112 * y, 0, 0.159, 0.081, 0.14)
            u.box(tin, 0, -0.013 * y, 0.094 * z, 0.135, 0.371, 0.092)
    f = w.part('海关改造 · 报关厅', (-0.917, -0.41, 0.513))
    f.skin(
        frost,
        [
            (-2.996, 0.032, 0.695, 0.638, 0.316),
            (-2.687, 0.114, 0.916, 1.349, 0.771),
            (-2.088, 0.074, 1.14, 1.731, 0.779),
            (-1.411, 0.024, 1.259, 1.812, 0.73),
            (-1.051, 0, 1.117, 1.271, 0.513),
        ],
        panels=(0, 2, 4, 6),
        trim=steel,
        tint=sulphur,
        step=0.222,
    )
    f.skyline(-1.819, 0.079, 1.594, 0.855, 1.131, 0.319, 28)
    for j in range(5):
        f.mast(-2.213 + 0.097 * j, 0, 1.543, 0.817 - 0.111 * j, 0.025)
    for s in D:
        v = f.on(x=-1.761, y=0.89 * s, z=1.114)
        for j in range(3):
            v.panel(iron, 0, 0, 0.104 * j, 0.949, 0.247, 0.103, 0.171)
            v.strip(day, 0, 0.133 * s, 0.099 * j, 0.818, 23, 0.017)
    f = w.part('海关改造 · 保税库', (-0.361, 0.224, -1.076))
    for i in range(3):
        v = f.on(y=(i - 1) * 0.536, z=-1.141)
        v.skin(
            oxide if i == 1 else steel,
            [
                (-2.449, 0, 0.157, 0.297, 0.29),
                (-1.855, 0, -0.067, 0.52, 0.594),
                (-0.531, 0, 0, 0.512, 0.466),
                (-0.268, 0, 0.124, 0.417, 0.326),
            ],
            panels=(0, 2, 6),
            trim=tin,
            tint=oxide,
            step=0.223,
        )
        v.hatch(tin, -0.161, 0, 0.077, 0.31, 0.219, 0.124)
    f = w.part('海关改造 · 查验舷廊', (0.637, 0.567, 0.833))
    for i in range(3):
        v = f.on(x=0.077 + 0.847 * i, y=0.334, z=0.891)
        v.panel(iron, 0, 0, 0, 0.814, 1.322, 0.319)
        v.panel(frost, 0, 0, 0.202, 0.749, 1.19, 0.252)
        for k in range(4):
            v.box(slate, -0.268 + 0.16 * k, 0, 0.306, 0.118, 0.962, 0.111, 0.27)
        v.strip(aqua, 0, -0.624, 0.156, 0.574, 9, 0.024)
    return w.finish((6.702, -8.596, 4.513))


NETWORK = {
    5069: claim,
    5129: precinct,
    5346: barrier,
    5347: starlight,
    5348: moonwell,
    5349: passage,
    6833: anchor,
    6834: customs,
}
