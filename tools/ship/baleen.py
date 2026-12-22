"""Tidewall whale. A thirty-six metre armoured filter feeder for the open sea."""

import sys
from math import cos, pi, sin
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from naturalist import Animal, V, X, Y, Z, chain, dye, ease, hue, skin, spline

pod = Animal("baleen")
ink = hue(0x04101E)
blue = hue(0x20375D)
navy = hue(0x102340)
indigo = hue(0x2E3559)
tarnish = hue(0x2B706F)
sage = hue(0x5F9996)
aurora = hue(0x78FFED)
cloud = hue(0xEDF0DA)
ivory = hue(0xD3D3A6)
ochre = hue(0xC8904E)
leaf = hue(0xFFE3A4)
red = hue(0x733F30)
brass = hue(0xAF7240)
obsidian = hue(0x030715)
# The lower rostrum and pleated throat are separate shells. The jaw
# pivot can uncover the curtain of baleen without stretching the upper lip.
sections = [
    (-17.0, 0.098, 0.183, 0.094),
    (-16.8, 0.82, 0.168, 0.322),
    (-16.2, 1.79, 0.142, 0.621),
    (-15.0, 2.55, 0.242, 0.952),
    (-13.0, 3.14, 0.397, 1.441),
    (-11.2, 3.65, 0.483, 2.043),
    (-9.0, 4.09, 0.248, 2.664),
    (-7.4, 4.46, 0.077, 3.032),
    (-5.1, 4.7, -0.056, 3.478),
    (-2.2, 4.41, -0.282, 3.63),
    (0.06, 4.02, -0.31, 3.49),
    (2.86, 3.24, -0.253, 2.976),
    (5.46, 2.34, -0.118, 2.34),
    (7.6, 1.65, 0.084, 1.907),
    (10.5, 0.898, 0.054, 1.364),
    (12.47, 0.76, -0.089, 0.919),
    (13.6, 1.019, -0.144, 0.647),
    (14.71, 0.853, -0.116, 0.294),
    (15.58, 0.321, -0.179, 0.086),
    (15.933, 0.072, -0.187, 0.039),
]
spine = [0]
for j in range(1, 17):
    z = -1.0 + j * 0.91
    spine.append(
        pod.bone(f"vertebra.{j}", V((0, spline(sections, z)[1], z)), spine[-1])
    )
fork = pod.bone("fork", V((0, -0.105, 13.68)), spine[-1])


def dorsal(z):
    if z > 13.56:
        return skin(spine[-1], fork, ease(13.56, 14.79, z))
    return chain(spine, (z + 1.0) / 14.56)


def point(z, a):
    w, y, h = spline(sections, z)
    side, up = cos(a), sin(a)
    chin = ease(-6.7, -12.4, z)
    return V(
        (
            w * side * (1 - 0.059 * up),
            y + h * up * (1.0 - 0.341 * chin * max(-up, 0)),
            z,
        )
    )


def surface(u, a):
    z = -17 + 32.933 * u
    h = sin(a)
    shade = blue.lerp(navy, ease(-0.26, 0.8, h))
    light = ivory.lerp(cloud, ease(3.0, -11.0, z))
    shade = shade.lerp(sage, ease(0.43, -0.49, h) * 0.57)
    shade = shade.lerp(light, ease(-0.338, -0.79, h))
    return (
        point(z, a),
        dye(shade, 0.294, 0.002, 0.32, 0.82),
        dorsal(z),
        (0.077, h * 0.5 + 0.5),
    )


pod.loft(148, 76, surface)
jaw = pod.bone("jaw", V((0, -0.52, -7.36)))
lower = [
    (-16.875, 0.183, -0.19, 0.149),
    (-16.43, 1.442, -0.532, 0.493),
    (-15.38, 2.587, -0.788, 0.726),
    (-13.25, 3.512, -1.042, 0.938),
    (-10.38, 4.175, -1.316, 1.293),
    (-7.4, 4.38, -1.56, 1.696),
    (-4.76, 4.354, -1.73, 2.103),
    (-2.56, 3.964, -1.979, 1.861),
    (-0.112, 2.904, -2.196, 1.405),
    (2.783, 1.613, -1.713, 0.791),
    (4.16, 0.27, -1.11, 0.304),
]


def hinge(z):
    return skin(jaw, 0, ease(-9.02, -3.8, z))


def pouch(z, a):
    w, y, h = spline(lower, z)
    return V((w * cos(a), y + h * sin(a), z))


def chin(u, a):
    z = -16.875 + 21.035 * u
    sh = cloud.lerp(sage, ease(-0.75, 0.211, sin(a)) * 0.87).lerp(
        ink, ease(-0.047, 0.82, sin(a))
    )
    return (
        pouch(z, a),
        dye(sh, 0.352, 0.005, 0.23, 0.719),
        hinge(z),
        (0.148, sin(a) * 0.5 + 0.5),
    )


pod.loft(62, 48, chin)

# Ventral pleats taper towards the centreline and disappear under the
# shoulder. Their roots follow exactly the same jaw weights as the throat.
for j in range(-9, 10):

    def pleat(t, k=j):
        z = -16.281 + 19.34 * t - abs(k) * 0.094 * t * t
        a = -pi * 0.5 + k * (0.139 - 0.023 * sin(t * pi) - 0.053 * t**2)
        p = pouch(z, a)
        width = 0.036 + 0.087 * sin(pi * t) ** 0.87
        return p, width * 0.734, width

    pod.filament(
        31,
        8,
        pleat,
        dye(ivory.lerp(leaf, 0.211), 0.342, 0, 0.436),
        lambda t: hinge(pleat(t)[0].z),
        X,
    )


def lip(side):
    def edge(t):
        z = -16.713 + 9.29 * t
        w, y, h = spline(lower, z)
        return V((side * w * 0.953, y + h * 0.431 + 0.127 + 0.28 * sin(pi * t), z))

    def line(t):
        return edge(t), 0.07 + 0.109 * sin(t * pi), 0.078 + 0.12 * sin(t * pi)

    def cut(t):
        return (
            edge(t) + V((-side * 0.107, 0.162, 0)),
            0.061 + 0.226 * sin(pi * t),
            0.092 + 0.226 * sin(pi * t),
        )

    pod.filament(
        44,
        12,
        line,
        dye(brass.lerp(ivory, 0.448), 0.251, 0.034, 0.51),
        lambda t: hinge(edge(t).z),
    )
    pod.filament(44, 14, cut, dye(ink, 0.425), 0)
    for j in range(39):
        u = 0.073 + j * 0.02237
        p = edge(u)
        depth = 0.132 + 0.421 * sin(u * pi) ** 0.719

        def fringe(u, p=p, j=j, depth=depth):
            blade = p + V(
                (
                    side * (0.048 - 0.102 * u - 0.052 * u * u),
                    0.183 - depth * u,
                    0.06 * u,
                )
            )
            w = 0.069 + 0.013 * cos(j * 0.883)
            return blade, w * (1 - 0.56 * u), w * 1.19 * (1 - 0.269 * u)

        pod.filament(
            7,
            8,
            fringe,
            lambda u, a, j=j: dye(
                ivory.lerp(ochre, 0.364 + 0.079 * sin(j * 2.11)).lerp(ink, 0.61 * u),
                0.451,
            ),
            0,
            Z,
        )


for side in (-1, 1):
    lip(side)


# Overlapping carapace. Each shell wraps around the flank. A raised
# spine and overhanging trailing edge cast shadows onto the next plate.
def carapace(index, z0, length, lift, opening):
    def mantle(t, a):
        s = 2 * t - 1.0
        fall = max(0.001, cos(s * pi * 0.5)) ** 0.64
        u = 0.5 + 0.5 * cos(a)
        z = z0 + length * (u - 0.41) - 0.73 * s * s + 0.39 * cos(2.3 * pi * s) * u
        arc = pi * 0.5 + s * opening * (0.933 - 0.079 * u)
        crest = (
            lift
            * (0.249 + 0.751 * u)
            * (
                0.729
                + 0.524 * abs(cos(2.7 * pi * s)) ** 5
                + 0.448 * ease(0.18, 0.01, abs(s))
            )
        )
        wall = -0.146 + fall * (crest * ease(0.02, 0.76, u) + 0.042)
        h = wall + (0.033 + fall * (0.26 + 0.34 * u) * lift) * sin(a)
        p = point(z, arc) + V((cos(arc), sin(arc), 0)) * h
        trim = ease(0.731, 0.977, u)
        hue = blue.lerp(tarnish, 0.27 + 0.12 * sin(index * 2.88))
        hue = hue.lerp(sage, 0.21 * ease(0.34, 0.82, u)).lerp(
            ink, 0.49 * ease(0.03, -0.52, sin(a))
        )
        hue = hue.lerp(brass, trim).lerp(leaf, ease(0.968, 0.998, u))
        return (
            p,
            dye(hue, 0.318, 0.009 + 0.095 * trim, 0.39 + 0.34 * u, 0.76),
            dorsal(z),
            (0.253 + 0.082 * abs(s), u),
        )

    # Sample the high centre ridge and both lips in the three meshes.
    # Even ring counts keep the peak in the same place at half density.
    pod.loft(56, 28, mantle, max_stride=2)


for i, ps in enumerate(
    [
        (-6.26, 2.47, 0.766, 1.072),
        (-4.14, 2.865, 0.994, 1.256),
        (-1.68, 2.847, 1.117, 1.251),
        (0.66, 2.48, 0.901, 1.21),
        (2.67, 2.176, 0.732, 1.144),
        (4.35, 1.755, 0.524, 1.066),
        (5.61, 1.316, 0.411, 0.937),
    ]
):
    carapace(i, *ps)


# The dorsal fin folds aft into a set of smaller keels.
def comb(j, z0, h, length):
    def plate(u, a):
        x = (0.047 + 0.364 * (1 - u) ** 1.73 * h * 0.46) * cos(a)
        z = (
            z0
            + length
            * (u * (1.15 - 0.25 * sin(u * pi)) + (1 - u) ** 1.76 * 0.517 * sin(a))
            + 0.027 * sin(a)
        )
        y = point(z, pi * 0.5).y - 0.237 + h * u
        color = tarnish.lerp(navy, 0.357 + 0.229 * sin(a)).lerp(
            ochre, ease(0.81, 0.984, u)
        )
        return (
            V((x, y, z)),
            dye(color, 0.332, 0.038, 0.391, 0.44),
            dorsal(z),
            (0.392, u),
        )

    pod.loft(32 if j == 0 else 17, 20, plate)


for i, ps in enumerate(
    [
        (6.816, 2.07, 1.84),
        (8.76, 0.967, 1.184),
        (10.16, 0.609, 0.759),
        (11.15, 0.418, 0.559),
    ]
):
    comb(i, *ps)


# Blowholes, nasal pads, eye orbits, lids and sensory tubercles.
def crown(s):
    anchor = V((0.489 * s, 2.936, -8.616))
    end = V((0.124 * s, 0.115, 0.978)).normalized()
    sweep = Y.cross(end).normalized()
    normal = end.cross(sweep).normalized()
    axes = (sweep, normal, end)
    pod.egg(
        anchor, (0.578, 0.372, 1.267), dye(navy, 0.351, 0.019, 0.31), 0, 15, 26, axes
    )
    pod.egg(
        anchor + normal * 0.264,
        (0.371, 0.151, 0.92),
        dye(tarnish, 0.38, 0.04, 0.39),
        0,
        12,
        21,
        axes,
    )
    pod.egg(
        anchor + normal * 0.357, (0.249, 0.079, 0.691), dye(ink, 0.421), 0, 12, 19, axes
    )
    for k in [-1, 1]:
        pivot = anchor + normal * 0.389 + sweep * (0.221 * k)
        flap = pod.bone(f"valve{s}.{k}", pivot)
        pod.egg(
            pivot,
            (0.138, 0.137, 0.868),
            dye(ochre.lerp(sage, 0.681), 0.248, 0.04, 0.591),
            flap,
            14,
            21,
            axes,
        )
    pod.bone(f"vent{s}", anchor + normal * 0.461)

    # Eye follows the head; the lower lid closes over the iris.
    side = V((s, 0.057, -0.176)).normalized()
    forward = Y.cross(side).normalized()
    sky = side.cross(forward).normalized()
    frame = (forward, sky, side)
    eye = V((s * 4.248, -0.056, -8.334))
    pod.egg(eye, (0.72, 0.508, 0.292), dye(blue, 0.472), 0, 12, 21, frame)
    pod.egg(
        eye + side * 0.144,
        (0.538, 0.381, 0.336),
        dye(ink, 0.207, 0.026, 0.616),
        0,
        13,
        25,
        frame,
    )
    pod.egg(
        eye + side * 0.407,
        (0.32, 0.247, 0.126),
        dye(ochre, 0.194, 0.149, 0.773),
        0,
        12,
        22,
        frame,
    )
    pod.egg(
        eye + side * 0.464,
        (0.262, 0.188, 0.09),
        dye(leaf, 0.142, 0.289, 0.716),
        0,
        12,
        22,
        frame,
    )
    pod.egg(
        eye + side * 0.533,
        (0.214, 0.079, 0.044),
        dye(obsidian, 0.152, 0, 1, 0.1),
        0,
        9,
        22,
        frame,
    )
    pod.egg(
        eye + side * 0.56 + sky * 0.061 + forward * 0.092,
        (0.054, 0.027, 0.025),
        dye(cloud, 0.129, 0.357, 0.831),
        0,
        7,
        12,
        frame,
    )
    for k in [-1, 1]:
        ridge = pod.bone(f"lid{s}.{k}", eye + sky * (0.19 * k))

        def lid(t, k=k):
            a = t * pi
            p = (
                eye
                + forward * (0.691 * cos(a))
                + sky * (0.367 * k * sin(a))
                + side * (0.163 + 0.266 * sin(a))
            )
            r = 0.027 + 0.079 * sin(a) ** 2
            return p, r, r * 0.841

        pod.filament(
            23,
            10,
            lid,
            dye(indigo.lerp(ochre, 0.257), 0.321, 0.028, 0.441),
            ridge,
            side,
        )
    for line in range(2):
        for i in range(10):
            z = -16.07 + i * 0.764 + 0.169 * line
            a = pi * 0.5 - s * (0.741 + 0.469 * line + 0.119 * sin(2.5 * i))
            p = point(z, a)
            r = 0.079 + 0.134 * ease(-17, -10.87, z) + 0.056 * sin(i * 1.834) ** 2
            p -= 0.391 * r * V((cos(a), sin(a), 0))
            col = navy.lerp(tarnish, 0.521 + 0.286 * sin(i))
            pod.egg(
                p,
                (r * 1.214, r * 0.993, r * 1.716),
                dye(col, 0.33, 0.032, 0.57),
                0,
                6,
                10,
            )
            p += r * 0.972 * V((cos(a), sin(a), 0))
            pod.egg(
                p, (0.079, 0.064, 0.111), dye(aurora, 0.301, 0.894, 0.34, 0.15), 0, 5, 8
            )
    # A pale stripe on the cheek is picked up by reflected sunlight.
    for k in [0, 1]:

        def cheek(u, k=k):
            z = -12.5 + u * 15.9
            a = pi * 0.5 - s * (1.213 - 0.172 * k + 0.092 * sin(u * pi * 3))
            r = 0.023 + 0.076 * sin(u * pi) ** 2
            return point(z, a), r * 0.69, r

        pod.filament(
            47,
            9,
            cheek,
            dye(sage.lerp(aurora, 0.357), 0.246, 0.294, 0.476),
            lambda t: dorsal(cheek(t)[0].z),
        )


for s in (-1, 1):
    crown(s)


# Horizontal flukes flex across the span independently of the caudal stock.
def wings(s):
    tips = [fork]
    for j in range(1, 7):
        u = (j - 1) / 6
        tips.append(
            pod.bone(
                f"fluke{s}.{j}",
                V((s * (0.308 + 6.642 * u), -0.143, 13.24 + 4.889 * u**1.86)),
                tips[-1],
            )
        )

    def fluke(u, a):
        f = (1 + sin(a)) * 0.5
        w = (
            0.073
            + 3.91 * (1 - u) ** 0.748
            + 0.784 * sin(u * pi)
            - 0.665 * ease(0.177, 0.0, u)
        )
        r = 0.051 + 0.478 * (1 - u) ** 0.777
        x = 0.046 + 6.87 * u
        y = -0.156 + 0.68 * u * u - 0.241 * sin(pi * u) + r * cos(a)
        z = (
            12.51
            + 6.401 * u**2.2
            + w * f
            - 0.28 * sin(pi * u)
            + 0.122 * f**4 * sin(33 * pi * u) * sin(pi * u)
        )
        tone = navy.lerp(cloud, ease(0.27, -0.71, cos(a)) * 0.892).lerp(
            ochre, ease(0.91, 0.992, f)
        )
        tone = tone.lerp(indigo, 0.247 * ease(0.66, 0.17, f))
        return (
            V((s * x, y, z)),
            dye(tone, 0.253, 0.031, 0.372, 0.47),
            chain(tips, u),
            (0.54 + 0.071 * u, f),
        )

    pod.loft(98, 24, fluke, max_stride=1.97)

    fins = []

    def lead(u):
        return V(
            (
                s * (3.289 + 8.31 * u),
                -0.917 - 0.957 * u - 0.639 * sin(u * pi),
                -6.172 + 1.739 * u + 6.91 * u * u,
            )
        )

    for j in range(7):
        fins.append(pod.bone(f"paddle{s}.{j}", lead(j / 7), fins[-1] if fins else 0))

    def paddle(u, a):
        f = (1 + sin(a)) * 0.5
        p = lead(u)
        r = 0.034 + 0.84 * (1 - u) ** 1.19
        lobe = (
            -0.236
            * (0.5 + 0.5 * sin(16 * pi * u + 1.128 * sin(3 * pi * u) + 0.61)) ** 2
            * sin(pi * u) ** 0.86
        )
        p.z += (
            f * (0.082 + 4.38 * (1 - u) ** 0.73 + 0.792 * sin(pi * u))
            + lobe * (1 - f) ** 2
        )
        p.y += cos(a) * r + 0.335 * f * (1 - u)
        c = sage.lerp(cloud, ease(0.12, -0.45, cos(a))).lerp(
            blue, 0.456 * ease(0.69, 0.16, f)
        )
        c = c.lerp(ochre, ease(0.182, 0.03, f) * 0.79).lerp(
            ivory, ease(0.673, 0.971, u)
        )
        return p, dye(c, 0.298, 0.034, 0.43, 0.61), chain(fins, u), (0.743 + 0.1 * u, f)

    pod.loft(89, 28, paddle, max_stride=1.95)


for s in (-1, 1):
    wings(s)

pod.write(Path(sys.argv[sys.argv.index("--") + 1]) / "baleen.bin", far=(4.12, 0.187))
