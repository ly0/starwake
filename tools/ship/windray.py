"""Cloud ray, 23 m wingspan. Run in Blender with -- web/media/descent."""

import sys
from math import cos, pi, sin, sqrt
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from naturalist import (
    Animal,
    V,
    Y,
    Z,
    chain,
    dye,
    ease,
    hue,
    spline,
    unit,
)

ray = Animal("windray")
ink = hue(0x071D2B)
navy = hue(0x102B43)
lapis = hue(0x126A7A)
jade = hue(0x3D928C)
algae = hue(0x194355)
ivory = hue(0xE7DDC1)
marrow = hue(0x989998)
coral = hue(0xDD7837)
amber = hue(0xF9BD64)
azure = hue(0xB2FFF4)
shell = hue(0x42747D)
bright = dye(azure, 0.31, 0.86, 0.5, 0.08)
rim = dye(amber, 0.38, 0.17, 0.32, 0.34)
obsidian = dye(0x031018, 0.173, 0, 0.95, 0.033)

# Lateral position, fore and aft edges, unloaded rise and radius.
# One continuous skin crosses the wing sockets. The projecting lobes,
# eyes and gills use the same surface and weights for their anchors.
disc = [
    (0, -5.16, 4.62, 0.025, 1.44),
    (0.45, -5.243, 4.55, 0.024, 1.408),
    (1.18, -5.228, 4.209, 0.018, 1.189),
    (1.69, -5.008, 3.824, 0.031, 0.942),
    (1.978, -4.54, 3.474, 0.051, 0.817),
    (2.209, -3.997, 3.104, 0.082, 0.736),
    (2.735, -3.397, 2.718, 0.139, 0.594),
    (3.926, -2.32, 2.115, 0.245, 0.445),
    (5.985, -0.716, 2.133, 0.487, 0.316),
    (7.932, 0.925, 2.685, 0.884, 0.229),
    (9.481, 2.198, 3.508, 1.081, 0.167),
    (10.818, 3.497, 4.316, 1.006, 0.103),
    (11.323, 4.23, 4.596, 0.876, 0.055),
    (11.473, 4.536, 4.635, 0.813, 0.026),
    (11.5, 4.601, 4.631, 0.8, 0.009),
]


def disc_point(x, c, h):
    a = abs(x)
    fore, aft, rise, thickness = spline(disc, a)
    z = fore + (aft - fore) * c
    t = 2 * sqrt(max(0, c * (1 - c)))
    y = rise + thickness * h * t * (1.211 - 0.577 * c)
    y += 0.354 * t * t * (1 - ease(2, 11.5, a)) - 0.167 * c * ease(3, 9, a)
    if h > 0:
        # The nuchal fold and paired shoulders meet at the tail base.
        y += (
            t
            * t
            * (1 - ease(2.42, 3.626, a))
            * (0.072 * cos(a * 6 + 0.38 * z) + 0.05 * cos(a * 3.41))
        )
    return V((x, y, z))


def surface(x, z, h=1):
    f, t, *_ = spline(disc, abs(x))
    return disc_point(x, unit((z - f) / (t - f)), h)


def rig(side):
    main = [0]
    fan = [0]
    for k in range(8):
        x = side * (1.355 + 1.398 * k)
        b = ray.bone(f"wing{side}.{k}", disc_point(x, 0.292, 0), main[-1])
        main.append(b)
        fan.append(ray.bone(f"web{side}.{k}", disc_point(x, 0.568, 0), b))
    return main, fan


ribs = {s: rig(s) for s in (-1, 1)}


def disc_skin(x, c):
    main, fan = ribs[-1 if x < 0 else 1]
    u = unit(abs(x) / 11.174)
    web = ease(0.41, 0.929, c)
    return [
        (i, w * co)
        for strip, co in ((main, 1 - web), (fan, web))
        for i, w in chain(strip, u)
    ]


def disc_paint(x, c, h):
    a = abs(x)
    colour = navy.lerp(algae, ease(1.3, 3.5, a)).lerp(lapis, ease(4.1, 10.3, a))
    # A hooked flash on the shoulder tapers into a scalloped copper edge.
    belt = abs(c - 0.236 - 0.098 * sin(0.811 * a) - 0.168 * ease(3.91, 4.515, a))
    fleck = (
        (1 - ease(0.018, 0.136, belt))
        * ease(1.43, 2.834, a)
        * (1 - ease(6.744, 9.575, a))
    )
    colour = colour.lerp(jade, 0.74 * fleck)
    rib = 0.556 + 0.443 * cos(17.28 * a + 3.3 * c)
    rim = ease(0.762, 0.984, c + 0.044 * rib)
    colour = colour.lerp(ink, ease(0.529, 0.91, c) * 0.731)
    colour = colour.lerp(marrow, 0.615 * rim)
    colour = ivory.lerp(colour, ease(-0.667, 0.051, h))
    colour = colour.lerp(coral, max(ease(9.61, 11.26, a), rim * 0.47))
    colour = colour.lerp(amber, (1 - ease(0.005, 0.039, c)) * ease(4.1, 8.89, a) * 0.91)
    return dye(colour, 0.398, 0.0, 0.142 + 0.439 * rim, 0.782)


def foil(u, t):
    x = 11.5 * sin((u - 0.5) * pi)
    h = sin(t)
    c = 0.5 - 0.5 * cos(t)
    return (
        disc_point(x, c, 1 if h > 0 else -1),
        disc_paint(x, c, h),
        disc_skin(x, c),
        (c, 1),
    )


ray.loft(196, 80, foil)


# The jaw follows an arc in plan view. The darker palate remains set
# inside the two lips, with combs visible only from below.
def mouth(t, h):
    s = 2 * t - 1
    return V(
        (
            s * 1.307,
            0.03 + (h - 0.51) * 0.611 * (1 - 0.589 * s * s),
            -5.158 - 0.24 * (1 - s * s) - 0.123 * abs(s),
        )
    )


ray.filament(
    36,
    16,
    lambda t: (
        mouth(t, 0.475) + Z * 0.116,
        0.168,
        0.345 * sqrt(1.16 - (t * 2 - 1) ** 2),
    ),
    dye(0x091622, 0.451),
    0,
)
for j in (0, 1):

    def lip(t, top=j):
        k = sin(pi * t) ** 0.5
        return (
            mouth(t, top) + Z * (0.158 * (1 - k)),
            0.098 + 0.079 * k,
            0.041 + k * 0.061,
        )

    ray.filament(36, 12, lip, dye(lapis if j else ivory, 0.422), 0)
for i in range(29):
    t = (i + 0.5) / 29
    p = mouth(t, 0.314) - Z * 0.043
    ray.filament(
        4,
        6,
        lambda u, p=p: (p + V((0, 0.113 * u, 0.028 * u)), 0.009, 0.018),
        dye(shell, 0.361),
        0,
    )


def features(s):
    normal = V((0.822 * s, 0.178, -0.534)).normalized()
    axis = Y.cross(normal).normalized()
    top = normal.cross(axis)
    frame = (axis, top, normal)
    eye = V((s * 1.654, 0.454, -4.584))
    ray.egg(eye, (0.49, 0.384, 0.365), dye(navy), 0, 16, 24, frame)
    # The orbit has an outer ridge, a dark sclera, a copper ring and
    # a horizontal pupil. The corneal reflection moves with the sun.
    ray.egg(
        eye + normal * 0.221,
        (0.394, 0.296, 0.236),
        dye(0x061319, 0.188, 0, 0.74, 0.21),
        0,
        14,
        24,
        frame,
    )
    ray.egg(
        eye + normal * 0.385,
        (0.251, 0.215, 0.112),
        dye(coral, 0.276, 0.124, 0.512, 0.041),
        0,
        14,
        28,
        frame,
    )
    ray.egg(
        eye + normal * 0.443,
        (0.177, 0.142, 0.062),
        dye(0xFFE085, 0.245, 0.376, 0.86, 0),
        0,
        12,
        24,
        frame,
    )
    ray.egg(eye + normal * 0.478, (0.163, 0.067, 0.048), obsidian, 0, 11, 28, frame)
    for sign in [-1, 1]:

        def hood(u, d=sign):
            a = pi * u
            p = (
                eye
                + axis * (0.398 * cos(a))
                + top * (d * 0.263 * sin(a))
                + normal * (0.215 + 0.085 * sin(a))
            )
            r = 0.022 + 0.079 * sin(a)
            return p, r, r * 0.92

        ray.filament(19, 9, hood, dye(lapis if sign > 0 else shell, 0.397), 0, normal)

    # Furled cephalic fins, with a darker inner face under the raised lip.
    def horn_at(t, s=s):
        return V(
            (
                s * (1.104 + 0.961 * t + 0.16 * sin(t * pi)),
                0.064 + 0.22 * t + 0.853 * t * t,
                -4.421 - 2.741 * t,
            )
        )

    horn = [0]
    for k in range(4):
        horn.append(ray.bone(f"horn{s}.{k}", horn_at(k * 0.25), horn[-1]))

    def winglet(t, angle):
        arc = sin(t * pi)
        mid = horn_at(t)
        width = 0.521 * (1 - t**1.74) + 0.008
        thick = 0.154 * (1 - 0.83 * t)
        ph = 1.17 * t + 0.261
        r = cos(angle)
        h = sin(angle) * thick + 0.22 * arc * r * r
        p = mid + V(
            (
                s * (width * r * cos(ph) - h * sin(ph)),
                width * r * sin(ph) + h * cos(ph),
                0.147 * r * t,
            )
        )
        pigment = ivory if sin(angle) > 0 else shell
        pigment = pigment.lerp(coral, ease(0.556, 0.954, t)).lerp(
            amber, ease(0.806, 0.999, r)
        )
        return p, dye(pigment, 0.399, 0.063, 0.23, 0.474), chain(horn, t), (0, 0)

    ray.loft(32, 26, winglet)
    # Two damped filaments trail in the slipstream from each side.
    for j in range(2):

        def whisker(t, s=s, j=j):
            return V(
                (
                    s * (1.616 + (2.06 + j * 0.59) * t + 0.386 * sin(pi * t)),
                    -0.26 - (1.3 + j * 0.415) * sin(pi * t * 0.83) + 0.24 * t,
                    -4.123 + 6.616 * t + 0.65 * j * t,
                )
            )

        whisk = [0]
        for k in range(8):
            whisk.append(ray.bone(f"thread{s}.{j}.{k}", whisker(k * 0.125), whisk[-1]))
        ray.filament(
            38,
            9,
            lambda t: (whisker(t), 0.064 - 0.052 * t, 0.081 - 0.063 * t),
            lambda t, a: dye(
                coral.lerp(azure, ease(0.72, 0.946, t)),
                0.343,
                0.052 + 0.72 * t**4,
                0.312,
                0.08,
            ),
            lambda t, w=whisk: chain(w, t),
            max_stride=1,
        )
        ray.egg(
            whisker(1), (0.072, 0.087, 0.181), bright, whisk[-1], 6, 10, max_stride=1
        )
    # Gill arches run up the belly; the rear edge is lifted over a
    # darker inner lamella. Anchor each along the curved section.
    for j in range(5):

        def arch(t, j=j, s=s):
            x = s * (0.455 + 1.473 * t + 0.107 * j)
            z = -3.388 + 0.557 * j + 0.42 * sin(t * pi) + 0.374 * t
            p = surface(x, z, -1)
            return p, x, z

        def fixed(t):
            _, x, z = arch(t)
            a, b, *_ = spline(disc, abs(x))
            return disc_skin(x, unit((z - a) / (b - a)))

        ray.filament(
            22,
            8,
            lambda t: (arch(t)[0] + Z * 0.076, 0.042 + 0.067 * sin(t * pi), 0.035),
            dye(ink),
            fixed,
        )
        ray.filament(
            22,
            9,
            lambda t: (
                arch(t)[0] - Y * 0.019,
                0.01 + 0.074 * sin(t * pi),
                0.02 + 0.071 * sin(t * pi),
            ),
            lambda t, a: dye(ivory.lerp(jade, 0.473 * t), 0.492),
            fixed,
        )

    # Embedded pin lights follow both the camber and the wing skinning.
    for row in range(2):
        for k in range(22):
            x = s * (0.861 + 0.413 * k)
            c = 0.33 + row * 0.102 + 0.073 * sin(k * 0.321 + row * 0.586)
            p = disc_point(x, c, 1)
            up = (
                (disc_point(x, c + 0.005, 1) - p)
                .cross(disc_point(x + 0.02, c, 1) - p)
                .normalized()
            )
            side = up.cross(Z).normalized()
            axes = side, up, side.cross(up)
            r = (0.109 - 0.00226 * k) * (1 - 0.43 * row)
            ray.egg(
                p - up * 0.01,
                (r, 0.039, r * 1.535),
                bright if not row else rim,
                disc_skin(x, c),
                6,
                11,
                axes,
            )
    # Fan of ribs on the trailing margin, folded back into a thin web.
    for k in range(19):
        x = 2.763 + 0.354 * k

        def seam(u, s=s, x=x):
            c = 0.558 + 0.435 * u
            lateral = s * (x + 0.566 * u)
            return lateral, c

        def cord(u):
            x, c = seam(u)
            thick = 0.018 * sin(pi * u) + 0.006
            return disc_point(x, c, 1), thick * 1.76, thick

        ray.filament(
            12,
            7,
            cord,
            dye(jade.lerp(marrow, 0.193), 0.494, 0, 0.22, 0.559),
            lambda u: disc_skin(*seam(u)),
        )


for side in (-1, 1):
    features(side)


def tail(t):
    wy, rz = spline(
        [
            (0, 0.666, 0.593),
            (0.235, 0.379, 0.322),
            (0.56, 0.171, 0.104),
            (0.92, 0.067, 0.06),
            (1, 0.014, 0.006),
        ],
        t,
    )
    return V((0, 0.156 - 0.43 * t + 0.24 * sin(t * pi), 2.456 + 9.373 * t)), wy, rz


tendril = [0]
for j in range(12):
    tendril.append(ray.bone(f"tail.{j}", tail(j / 12)[0], tendril[-1]))
ray.filament(
    58,
    26,
    tail,
    lambda t, a: dye(
        (ink if sin(a) > 0 else ivory).lerp(coral, ease(0.773, 0.963, t)), 0.439
    ),
    lambda u: chain(tendril, u),
    max_stride=1,
)
for s in [-1, 1]:

    def plume(u, a, s=s):
        t = 0.238 + 0.733 * u
        axis = tail(t)[0]
        breadth = 0.102 * sin(pi * u) + 0.446 * sin(pi * u) ** 3 + 0.05
        off = V(
            (
                s * breadth * (0.683 + cos(a)),
                0.013 + 0.046 * sin(a) + 0.29 * (u - 0.216) ** 2 * cos(a),
                0,
            )
        )
        color = lapis.lerp(amber, ease(0.62, 0.956, u) * 0.946)
        return (
            axis + off,
            dye(color, 0.385, 0.14, 0.419, 0.18),
            chain(tendril, t),
            (0, 0),
        )

    ray.loft(26, 13, plume, max_stride=1)


# Short dorsal crest and visible tendons rising from the saddle.
def sail(u, a):
    z = 0.137 + 3.135 * u
    root = surface(0, z)
    lift = 1.184 * sin(pi * u) ** 2 + 0.156 * sin(pi * u) + 0.061
    tip = lift * (0.316 + 0.691 * cos(a))
    return (
        root + V(((0.11 + 0.119 * sin(pi * u)) * sin(a), tip, tip * 0.614)),
        dye(lapis.lerp(coral, ease(0.626, 1, cos(a))), 0.548, 0.04, 0.191, 0.376),
        0,
        (0, 0),
    )


ray.loft(28, 18, sail)
ray.write(Path(sys.argv[sys.argv.index("--") + 1]) / "windray.bin")
