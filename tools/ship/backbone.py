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
    """栖浦. Twin phased apertures set into the two faces of a breakwater.
    Each service bay follows the rising sill. Nothing projects beyond the
    cheek armour or the line of the rolled coping."""
    w = Plant(5346, slate, lapis, violet)
    f = w.part('拱坝承力层')

    # x, distance from the spine to the active face, height of the sill,
    # height of the open aperture. All lengths are casting coordinates.
    def bay(x):
        u = abs(x / 2.86)
        return 0.883 - 0.329 * u * u, -0.378 + 0.229 * u**2, 1.084 - 0.556 * u**1.67

    courses = [(x, *bay(x)) for x in [0.3575 * i for i in range(-8, 9)]]
    f.skin(
        iron,
        [(x, 0, z + h * 0.45, 2 * y - 0.095, h + 0.203) for x, y, z, h in courses],
        b=(0.17, 0.11),
        panels=(0, 4),
        step=0.61,
        trim=steel,
    )
    f.skin(
        slate,
        [
            (-2.94, 0, 0.046, 0.65, 0.187),
            (-2.41, 0, -0.224, 1.46, 0.48),
            (-1.924, 0, -0.39, 1.723, 0.56),
            (-0.815, 0, -0.655, 1.952, 0.79),
            (0.467, 0, -0.656, 1.914, 0.864),
            (1.53, 0, -0.548, 1.78, 0.678),
            (2.356, 0, -0.284, 1.552, 0.393),
            (2.93, 0, 0.095, 0.58, 0.237),
        ],
        panels=(0, 2, 4, 6),
        b=0.612,
        trim=steel,
        step=0.251,
        welt=iron,
    )
    # A recessed, continuous service storey. Two rows of offset lighting
    # alternate with shuttered switch rooms. They stay on during power loss.
    for sign in D:
        a = f.on(a=pi if sign == 1 else 0)
        for i in range(16):
            x = (i - 7.5) * 0.3575
            y, z, h = bay(x)
            v = a.on(x, -y - 0.051, z - 0.146, a=0.658 * x / (2.86**2), p=0.458 * x / (2.86**2))
            v.box(iron, 0, 0, 0, 0.381, 0.201, 0.189)
            v.box(opal, 0, -0.104, 0.019, 0.353, 0.026, 0.112)
            v.strip(lamp if i % 4 else day, 0, -0.122, 0.036, 0.306, 9, 0.011, 0.47)
            v.strip(day if i % 5 else lamp, 0.013, -0.122, -0.013, 0.265, 12, 0.006, 0.56)
            v.box(tin, 0.17, -0.095, 0, 0.022, 0.117, 0.161)
            if i % 4 == 1:
                v.panel(steel, 0, -0.128, -0.015, 0.17, 0.109, 0.137)
                v.box(ember, 0, -0.188, 0.012, 0.057, 0.006, 0.018)
    for sign in D:
        f = w.part('东侧相控窗' if sign == 1 else '西侧相控窗', (0, sign * 0.924, 0.093))
        a = f.on(a=pi if sign == 1 else 0)
        # Thin, slightly faceted brass waveguides are sunk between ceramic
        # blades. Carrier panels share the same four corners across a joint.
        for i in range(16):
            x = (i - 7.5) * 0.3575
            y, z, h = bay(x)
            v = a.on(x, -y, z, a=0.658 * x / (2.86**2))
            if i in (2, 6, 11, 14):
                # The passage at the top meets an armoured vertical bus.
                # It projects toward the inner bay on both faces.
                v = v.on(p=(-0.13 if i < 8 else 0.13))
                v = v.on(z=-0.086, p=Q)
                v.skin(
                    steel,
                    [
                        (0, 0, 0.001, 0.337, 0.46),
                        (0.141, -0.049, 0.001, 0.498, 0.407),
                        (0.33, -0.112, 0.008, 0.425, 0.313),
                        (h - 0.067, -0.133, -0.017, 0.361, 0.294),
                        (h + 0.109, -0.104, -0.088, 0.467, 0.39),
                        (h + 0.329, -0.049, -0.146, 0.381, 0.441),
                    ],
                    panels=(0, 4, 6),
                    b=0.58,
                    trim=tin,
                    step=0.196,
                    tint=gold,
                    welt=slate,
                )
                v.skin(
                    iron,
                    [
                        (0.18, -0.288, 0, 0.082, 0.247),
                        (0.542, -0.307, 0.012, 0.061, 0.197),
                        (h + 0.04, -0.296, -0.07, 0.077, 0.147),
                    ],
                )
                v.tie(gold, (0.233, -0.338, 0.025), (h + 0.017, -0.34, -0.05), 0.024)
                continue
            v.panel(basalt, 0, 0, h * 0.5, 0.368, 0.137, h + 0.027, 0.23)
            v.box(opal, 0, -0.074, h * 0.494, 0.316, 0.044, h - 0.082, 0.014)
            for j in range(7):
                zc = 0.053 + (h - 0.106) * (j + 0.5) / 7
                v.box(lapis if (j + i) % 5 else steel, 0, -0.108, zc, 0.283, 0.044, (h - 0.139) / 9)
                v.box(steel if j % 2 else slate, 0, -0.138, zc - 0.017, 0.28, 0.021, 0.009)
            v.box(sienna, 0.153, -0.113, h * 0.5, 0.014, 0.034, h - 0.031)
            v.box(steel, 0.17, -0.039, h * 0.5, 0.021, 0.244, h + 0.089)
        for lip in (0, 1):
            line = [(x, -y - 0.136, z + lip * h, 0.264, 0.076) for x, y, z, h in courses]
            a.skin(tin if lip else slate, line, b=0.471, panels=(6,), trim=steel, step=0.24)
            a.skin(gold, [(x, y - 0.103, z + 0.028, 0.072, 0.026) for x, y, z, d, b in line])
    f = w.part('连拱隔热顶盖', (0, 0.08, 0.936))
    f.skin(
        steel,
        [(x, 0, z + h + 0.104, y * 2 + 0.612, 0.337) for x, y, z, h in courses],
        panels=(0, 2, 6),
        step=0.296,
        trim=tin,
        welt=iron,
    )
    # Single vault with a dark setback at the parapet and two continuous
    # laminae of differently brushed metal running to the end housings.
    f.skin(
        lapis,
        [(x, 0, z + h + 0.239, 2 * y + 0.479, 0.235) for x, y, z, h in courses],
        b=(0.313, 0.551),
        panels=(1, 4, 7),
        step=0.443,
        trim=slate,
        tint=tin,
    )
    for side in D:
        v = f.on(a=pi if side == 1 else 0)
        v.skin(
            frost,
            [(x, -y - 0.045, z + h + 0.28, 0.381, 0.135) for x, y, z, h in courses],
            b=0.64,
            panels=(4, 6),
            trim=tin,
            step=0.233,
        )
        v.skin(iron, [(x, -y - 0.221, z + h + 0.149, 0.043, 0.063) for x, y, z, h in courses])
        v.skin(gold, [(x, -y - 0.233, z + h + 0.128, 0.023, 0.021) for x, y, z, h in courses])
        v.truss(steel, 0, -0.314, 1.132, 2.224, 0.093, 0.087, 19, 0.026)
    f.skin(
        slate,
        [
            (-2.294, 0, 0.754, 0.09, 0.122),
            (-1.578, 0, 0.94, 0.506, 0.173),
            (-0.823, 0, 1.09, 0.806, 0.186),
            (0.332, 0, 1.14, 0.812, 0.258),
            (0.852, 0, 1.11, 0.647, 0.206),
            (2.188, 0, 0.811, 0.13, 0.1),
        ],
        b=0.65,
        panels=(2, 4, 6),
        step=0.193,
        trim=tin,
        welt=steel,
    )
    f = w.part('调度台与通信背脊', (-0.193, 0.06, 0.759))
    f.skin(
        iron,
        [
            (-1.673, 0, 1.04, 0.397, 0.111),
            (-1.212, 0.076, 1.12, 0.593, 0.172),
            (-0.888, 0.126, 1.221, 0.754, 0.229),
            (-0.597, 0.081, 1.341, 0.682, 0.297),
            (-0.094, 0.047, 1.311, 0.611, 0.328),
            (0.694, 0, 1.203, 0.514, 0.194),
            (1.481, 0, 1.043, 0.215, 0.088),
        ],
        panels=(2, 4, 6),
        step=0.143,
        trim=steel,
        welt=tin,
    )
    f.skin(
        tin,
        [
            (-0.956, 0.131, 1.352, 0.36, 0.084),
            (-0.576, 0.072, 1.501, 0.598, 0.141),
            (-0.211, 0.047, 1.517, 0.606, 0.124),
            (0.042, 0.042, 1.392, 0.487, 0.147),
            (0.638, 0, 1.31, 0.333, 0.087),
        ],
        panels=(2, 4, 6),
        step=0.135,
        trim=frost,
    )
    for s in D:
        f.box(opal, -0.391, 0.063 + 0.316 * s, 1.404, 0.485, 0.077, 0.077, 0.145)
        f.strip(lamp, -0.391, 0.063 + 0.358 * s, 1.409, 0.451, 18, 0.009, 0.642)
    f.panel(slate, -0.402, 0.071, 1.573, 0.36, 0.397, 0.098, 0.611, 0.801)
    f.strip(day, -0.408, -0.114, 1.587, 0.235, 7, 0.012)
    for s, label in zip(D, ('西端变频室', '东端变频室')):
        v = w.part(label, (0.758 * s, 0, -0.166)).on(a=pi if s == -1 else 0)
        v.skin(
            slate,
            [
                (2.319, 0, 0.134, 1.801, 0.227),
                (2.583, 0, 0.134, 1.741, 0.716),
                (2.839, 0, 0.107, 1.687, 1.254),
                (3.106, 0, 0.16, 1.426, 1.093),
                (3.378, 0, 0.268, 1.095, 0.803),
                (3.494, 0, 0.274, 0.654, 0.371),
            ],
            b=0.677,
            panels=(0, 2, 3, 4, 5, 6),
            step=0.218,
            trim=tin,
            tint=gold,
            welt=steel,
        )
        v.skin(
            iron,
            [(2.728, 0, 0.104, 1.693, 1.138), (2.775, 0, 0.121, 1.747, 1.186), (2.819, 0, 0.113, 1.721, 1.222)],
            b=0.57,
        )
        v.skin(gold, [(2.754, 0, 0.114, 1.742, 1.19), (2.781, 0, 0.119, 1.754, 1.21)], b=0.57)
        v.hatch(steel, 3.547, 0, 0.271, 0.49, 0.241, n=5)
        for k in D:
            v.box(opal, 2.932, k * 0.787, 0.118, 0.314, 0.053, 0.182)
            v.strip(day, 2.939, k * 0.819, 0.132, 0.232, 8, 0.012)
            v.box(flare, 3.397, k * 0.472, 0.31, 0.021, 0.042, 0.024)
    f = w.part('基座校准井', (0, 0.109, -0.955))
    f.skin(
        steel,
        [
            (-1.918, 0, -0.513, 0.988, 0.163),
            (-1.38, 0, -0.704, 1.277, 0.452),
            (-0.651, 0, -0.91, 1.319, 0.762),
            (0.35, 0, -0.961, 1.42, 0.719),
            (1.09, 0, -0.858, 1.151, 0.49),
            (1.728, 0, -0.492, 0.964, 0.227),
        ],
        panels=(0, 2, 4, 6),
        trim=slate,
        step=0.253,
        welt=tin,
        b=0.617,
    )
    u = f.on(z=-1.167, r=pi)
    u.shaft(iron, 0, 0, 0, 0.697, 0.33, 32, 0.916)
    collar(u, 0.488, tin, 0.163)
    for s in D:
        u = f.on(a=pi if s == -1 else 0)
        u.truss(steel, 0.08, -0.648, -0.944, 1.918, 0.127, 0.207, 14, 0.033)
        u.box(iron, 0, -0.594, -1.09, 1.522, 0.166, 0.111, 0.328)
        u.strip(lamp, 0.023, -0.687, -1.085, 1.358, 27, 0.012, 0.41)
    v = w.part('相位校准鼓', (0, 0, -1.476), -0.14, (0, 0, -1.362))
    v.shaft(slate, 0, 0, -1.347, 0.385, 0.207, 32)
    for a in pitch(12):
        u = v.on(a=a)
        u.panel(tin, 0.28, 0, -1.438, 0.156, 0.107, 0.039)
        u.box(violet, 0.228, 0, -1.46, 0.052, 0.018, 0.016)
    v.shaft(iron, 0, 0, -1.43, 0.164, 0.101, 16)
    v.shaft(violet, 0, 0, -1.484, 0.103, 0.021, 16)
    # Emitting strips and lenses have their own draw group. During preheat
    # the exciter sweeps the array without affecting inhabited windows.
    f = w.part('扫频波导', (0, -0.122, -0.558))
    for sign in D:
        a = f.on(a=pi if sign == 1 else 0)
        for i in range(16):
            x = (i - 7.5) * 0.3575
            y, z, h = bay(x)
            v = a.on(x, -y, z, a=0.658 * x / (2.86**2))
            if i in (2, 6, 11, 14):
                continue
            if i in (3, 5, 7, 10, 12, 13):
                v.box(violet, -0.137, -0.15, h * 0.501, 0.013, 0.021, h - 0.138)
            for j in range(7):
                z0 = 0.053 + (h - 0.106) * (j + 0.5) / 7
                length = 0.197 + 0.086 * cos(0.42 * x + 0.7 * j)
                v.box(violet, 0, -0.139, z0 + 0.012, length, 0.014, 0.009 if j != 3 else 0.026)
                v.box(day if j == 3 else violet, 0.118, -0.155, z0 + 0.014, 0.021, 0.014, 0.019)
        a.skin(violet, [(x, -y - 0.271, z - 0.003, 0.019, 0.039) for x, y, z, h in courses])
    return w.finish((4.87, -8.314, 2.853))


def starlight():
    """碧海. A meridian observatory over a deep service keel. The optical
    path runs vertically through the aperture. Broad aft and narrow leading
    returns are integral with the arch. The drum spins about the light."""
    w = Plant(5347, glaze, jade, lime)
    f = w.part('子午仪承座')
    # The armature locates the equipment decks, the open bore and the
    # lower collimator. The return side carries most of the mass.
    f.skin(
        jade,
        [
            (-2.041, 0, -0.836, 0.264, 0.282),
            (-1.819, 0, -1.182, 0.813, 0.877),
            (-1.427, 0, -1.353, 1.299, 1.025),
            (-0.824, 0, -1.574, 1.65, 1.462),
            (-0.121, 0, -1.65, 1.799, 1.428),
            (0.697, 0, -1.51, 1.498, 1.254),
            (1.338, 0, -1.254, 1.044, 0.949),
            (1.91, 0, -0.788, 0.509, 0.401),
        ],
        b=0.476,
        panels=(0, 2, 4, 6),
        trim=steel,
        tint=gold,
        step=0.276,
        welt=iron,
    )
    f.skin(
        iron,
        [
            (-1.376, 0.02, -1.713, 0.56, 0.503),
            (-1.108, 0, -1.971, 1.193, 0.723),
            (-0.603, 0, -2.255, 1.27, 1.114),
            (-0.262, 0, -2.263, 1.085, 1.278),
            (0.181, 0, -2.167, 0.966, 0.94),
            (0.738, 0, -1.992, 0.731, 0.407),
            (0.968, 0, -1.737, 0.33, 0.14),
        ],
        b=0.623,
        panels=(2, 4, 6),
        trim=jade,
        welt=tin,
        step=0.189,
    )
    for d in D:
        v = f.on(a=pi if d == 1 else 0)
        v.truss(steel, 0, -0.805, -1.546, 1.957, 0.223, 0.127, 23, 0.019)
        v.box(opal, 0, -0.846, -1.722, 1.434, 0.121, 0.176, 0.133)
        for i in range(3):
            v.strip(
                lamp if i != 1 else day,
                0.046 * i,
                -0.911,
                -1.769 + 0.045 * i,
                1.391 - 0.129 * i,
                37 - 4 * i,
                0.008,
                0.564,
            )
        v.skin(
            tin,
            [
                (-1.486, -0.551, -1.327, 0.126, 0.174),
                (-0.671, -0.812, -1.875, 0.376, 0.198),
                (0.401, -0.794, -1.899, 0.36, 0.321),
                (1.273, -0.633, -1.378, 0.177, 0.24),
            ],
            panels=(0, 6),
            trim=glaze,
            step=0.17,
            welt=gold,
        )
        for j in range(4):
            v.panel(steel, -0.512 + j * 0.354, -0.893, -1.322, 0.306, 0.167, 0.168, 0.42)
            v.strip(lamp, -0.512 + j * 0.354, -0.984, -1.34, 0.276, 6, 0.016)
    # Enclosed impulse banks, a sealing lip and a distinct recessed
    # inspection gallery. The casing tucks back in at its lower bearing.
    v = w.part('潮汐蓄能柱', (-0.328, 0, -0.879)).on(-0.349, 0, -2.219, r=pi)
    v.shaft(basalt, 0, 0, 0.18, 0.614, 0.718, 36, 0.77)
    for j in range(6):
        v.shaft(gold if j == 1 else steel, 0, 0, 0.196 + 0.071 * j, 0.649 - 0.023 * j, 0.044, 36)
    around(v, opal, 0.455, 0.062, 0.572, 0.139)
    for a in pitch(30):
        g = v.on(a=a)
        g.box(lamp, 0.487, 0, 0.574, 0.014, 0.056, 0.032)
    v.shaft(jade, 0, 0, 0.707, 0.537, 0.287, 32, 0.67)
    for a in pitch(8):
        s = v.on(a=a, p=-Q)
        s.skin(
            glaze,
            [
                (-0.85, 0, 0.34, 0.14, 0.087),
                (-0.628, 0, 0.495, 0.245, 0.094),
                (-0.364, 0, 0.592, 0.329, 0.171),
                (-0.196, 0, 0.633, 0.338, 0.192),
                (0.122, 0, 0.595, 0.208, 0.176),
            ],
            panels=(4,),
            step=0.118,
            trim=tin,
            welt=gold,
        )
    v.shaft(iron, 0, 0, 0.888, 0.317, 0.131, 32, 0.806)
    v.shaft(aqua, 0, 0, 0.95, 0.176, 0.043, 24)
    # The keystone is thinner than the returns. Two staggered skins sit
    # astride the optical track. Their contours share an exact inner curve.
    centre = 0.581

    def track(t):
        return 1.352 + 0.141 * sin(t) + 0.094 * cos(t) - 0.078 * cos(2 * t)

    def wall(t):
        return 0.419 - 0.188 * sin(t) - 0.108 * cos(t) + 0.492 * (0.5 - 0.5 * cos(t + 0.874)) ** 4

    def depth(t):
        return 0.737 - 0.267 * sin(t) - 0.153 * cos(t) + 0.241 * (0.5 - 0.5 * cos(t + 0.57)) ** 4

    f = w.part('回光拱架', (0.068, 0.204, 0.764)).on(z=centre, r=Q)
    route = [-Q + i * 2 * pi / 64 for i in range(65)]
    f.arc(
        slate,
        [(t, track(t) + wall(t) * 0.49, 0, wall(t), depth(t)) for t in route],
        panels=(0, 2, 4, 6),
        step=0.334,
        trim=jade,
        tint=gold,
        welt=steel,
    )
    f.arc(gold, [(t, track(t) + 0.031, 0, 0.118, depth(t) + 0.067) for t in route], b=0.63)
    f.arc(iron, [(t, track(t) - 0.032, 0, 0.08, 0.269) for t in route])
    for sign, label in zip(D, ('背弧检修列', '前弧隔光罩')):
        g = w.part(label, (-0.128, -0.66 * sign, 0.402)).on(z=centre, r=Q)
        g.arc(
            glaze,
            [
                (t, track(t) + wall(t) * 0.702, sign * depth(t) * 0.354, wall(t) * 0.772, depth(t) * 0.483)
                for t in route
            ],
            b=(0.25, 0.29),
            panels=(0, 6) if sign < 0 else (4, 6),
            trim=frost,
            tint=bone,
            step=0.285,
            welt=tin,
        )
        g.arc(iron, [(t, track(t) + wall(t) * 0.327, sign * depth(t) * 0.548, wall(t) * 0.211, 0.098) for t in route])
        g.arc(gold, [(t, track(t) + wall(t) * 0.4, sign * depth(t) * 0.568, 0.029, 0.08) for t in route])
        # Localized terraces instead of a string of protruding antennas.
        for a, b, count in ((2.546, 3.73, 16), (4.919, 6.403, 16)):
            grid = [a + i * (b - a) / count for i in range(count + 1)]
            g.arc(
                jade,
                [(t, track(t) + wall(t) * 0.708, sign * depth(t) * 0.589, wall(t) * 0.541, 0.181) for t in grid],
                trim=steel,
                welt=gold,
                panels=(0, 4),
                step=0.17,
            )
            for t in grid[1:-1]:
                h = g.on(a=t)
                h.box(
                    opal,
                    track(t) + 0.649 * wall(t),
                    0,
                    sign * (depth(t) * 0.594 + 0.087),
                    wall(t) * 0.162,
                    0.105,
                    0.032,
                )
                h.strip(
                    day if t < 4 else lamp,
                    track(t) + 0.649 * wall(t),
                    0,
                    sign * (depth(t) * 0.594 + 0.108),
                    wall(t) * 0.122,
                    4,
                    0.012,
                )
    # The port relay case follows the meridian but broadens below the
    # instrument axis. This provides the long bracing for the occupied decks.
    f = w.part('西侧光缆汇流廊', (-0.849, 0, -0.16))
    f.skin(
        steel,
        [
            (-2.263, 0, -0.196, 0.48, 0.553),
            (-2.114, 0, -0.38, 0.946, 1.229),
            (-1.881, 0, -0.577, 1.341, 1.711),
            (-1.491, 0, -0.88, 1.529, 1.279),
            (-1.223, 0, -1.231, 1.551, 0.751),
            (-1.018, 0, -1.443, 1.114, 0.319),
        ],
        b=0.51,
        panels=(0, 2, 4, 6),
        step=0.241,
        trim=tin,
        welt=iron,
    )
    g = f.on(z=centre, r=Q)
    railways = []
    for i in range(21):
        t = 1.866 + 2.147 * i / 20
        u = sin(pi * i / 20) ** 0.9
        d = track(t) + wall(t) * 0.867
        railways.append((t, d + 0.129 + 0.218 * u, 0, 0.117 + 0.593 * u, 0.299 + 0.856 * u))
    g.arc(jade, railways, panels=(0, 4, 6), trim=steel, tint=tin, step=0.306, b=0.476, welt=iron)
    for s in D:
        g.arc(
            frost,
            [(a, r + b * 0.307, s * h * 0.426, b * 0.386, h * 0.374) for a, r, z, b, h in railways],
            b=0.452,
            panels=(0, 4),
            trim=glaze,
            welt=tin,
            step=0.211,
        )
        g.arc(sienna, [(a, r + b * 0.04, s * h * 0.446, b * 0.241, h * 0.326) for a, r, z, b, h in railways])
        g.arc(opal, [(a, r + b * 0.041, s * h * 0.617, b * 0.124, h * 0.078) for a, r, z, b, h in railways])
        for a, r, _, b, h in railways[2:-2]:
            v = g.on(a=a)
            v.strip(lamp, r + 0.058 * b, 0, s * h * 0.661, b * 0.117, 4, 0.016)
    g.arc(gold, [(a, r + 0.49 * b, 0, 0.034, 0.175) for a, r, z, b, h in railways])
    # Balcony steps and pressure locks cover the two lower shoulders.
    v = f.on(x=1.316, z=-1.036, p=0.846)
    v.skin(
        jade,
        [
            (-0.976, 0, 0, 0.418, 0.326),
            (-0.381, 0, 0, 1.684, 0.571),
            (0.056, 0, 0.038, 1.539, 0.737),
            (0.544, 0, 0.084, 1.21, 0.593),
            (0.916, 0, 0.194, 0.813, 0.379),
        ],
        panels=(0, 2, 4, 6),
        trim=steel,
        welt=gold,
        b=0.491,
        step=0.144,
    )
    for s in D:
        v = f.on(a=pi if s == 1 else 0)
        v.skin(
            iron,
            [
                (-1.28, -0.68, -1.361, 0.14, 0.185),
                (-0.972, -0.817, -1.387, 0.249, 0.361),
                (-0.322, -0.787, -1.357, 0.384, 0.463),
                (0.591, -0.772, -1.373, 0.319, 0.411),
                (0.93, -0.747, -1.397, 0.292, 0.371),
                (1.364, -0.659, -1.183, 0.281, 0.424),
            ],
            b=0.368,
            panels=(4, 6),
            trim=steel,
            welt=tin,
            step=0.173,
        )
        v.box(opal, 0.019, -0.932, -1.331, 1.72, 0.113, 0.197, 0.24)
        for i in range(9):
            v.panel(tin, (i - 4) * 0.198, -0.991, -1.263, 0.161, 0.071, 0.078)
            v.strip(lamp, (i - 4) * 0.198, -0.994, -1.355, 0.139, 5, 0.011)
        v.strip(day, 0.049, -0.991, -1.398, 1.502, 40, 0.009)
    f = w.part('收光镜座', (0.09, 0.27, 0.658))
    for s in D:
        v = f.on(z=centre, r=pi if s > 0 else 0)
        v.shaft(steel, 0, 0, -1.557, 0.32, 0.582, 24, 1.19)
        v.shaft(jade, 0, 0, -1.254, 0.407, 0.311, 24, 0.743)
        for j in range(5):
            v.shaft(gold if j == 3 else iron, 0, 0, -1.141 + j * 0.068, 0.337 - 0.022 * j, 0.059, 24, 0.971)
        v.shaft(opal, 0, 0, -0.783, 0.225, 0.298, 20, 0.568)
        v.shaft(tin, 0, 0, -0.648, 0.174, 0.053, 20, 0.855)
        for a in pitch(8):
            m = v.on(a=a)
            m.tie(steel, (0.324, 0, -1.263), (0.205, 0, -0.837), 0.062)
            m.tie(gold, (0.205, 0, -0.837), (0.153, 0, -0.675), 0.029)
    # The lower mirror shaft and the optical mass line up on the same
    # fixed axis. All rotating surfaces clear the stationary return rail.
    f = w.part('透镜转鼓', (0.857, -0.133, 0.18), 0.342, (0, 0, centre)).on(z=centre)
    for z in D:
        g = f.on(r=pi if z == -1 else 0)
        around(g, tin, 0.343, 0.079, 0.278, 0.095, 32)
        around(g, gold, 0.348, 0.082, 0.317, 0.026, 32)
        for t in pitch(6):
            u = g.on(a=t)
            u.tie(iron, (0.353, 0, 0.296), (0.158, 0, 0.681), 0.037)
            u.tie(gold, (0.356, 0, 0.305), (0.423, 0, 0.012), 0.019)
    f = w.part('引导灯核', (0, -1.16, 0.179), pivot=(0, 0, centre)).on(z=centre)
    f.shaft(lime, 0, 0, 0, 0.046, 1.323, 24)
    for s in D:
        g = f.on(r=pi if s == -1 else 0)
        g.shaft(day, 0, 0, 0.637, 0.105, 0.102, 24, 0.798)
        g.shaft(lime, 0, 0, 0.317, 0.089, 0.439, 24, 0.371)
    # A Fresnel assembly is a stack of pressed glass lenses.
    for i in range(-7, 8):
        r = (1 - (i / 7.88) ** 2) ** 0.5 * 0.295
        f.shaft(lime if i % 3 == 0 else day, 0, 0, i * 0.041, r, 0.032, 36)
    g = f.on(r=Q)
    g.arc(aqua, [(t, track(t) - 0.071, 0, 0.021, 0.193) for t in route])
    return w.finish((5.11, -9.317, 2.072))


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
