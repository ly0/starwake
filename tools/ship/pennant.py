"""Copper pennant. Bake at life size with Blender -- web/media/descent."""

import sys
from math import cos, pi, sin, sqrt
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from naturalist import Animal, V, X, Y, chain, dye, ease, hue, skin, spline, unit

fish = Animal("pennant")
obsidian = hue(0x04121F)
abyss = hue(0x082635)
tide = hue(0x065163)
turquoise = hue(0x2497A1)
milk = hue(0xDFE3C8)
pearl = hue(0x8DC9BE)
blue = hue(0x134E80)
clay = hue(0x822D16)
rouge = hue(0xBE3B18)
copper = hue(0xEB682A)
sun = hue(0xFFAD48)
amber = hue(0xFFCA65)
lime = hue(0xC0FFEB)
ice = hue(0x63EAD7)

# Lateral half-width, centre and half-height in successive cross sections.
profile = [
    (-4.7, 0.055, 0.014, 0.052),
    (-4.12, 0.199, 0.039, 0.14),
    (-3.79, 0.314, 0.11, 0.277),
    (-3.52, 0.389, 0.154, 0.374),
    (-3.15, 0.492, 0.153, 0.496),
    (-2.72, 0.543, 0.118, 0.643),
    (-2.21, 0.603, 0.073, 0.782),
    (-1.44, 0.646, 0.031, 0.866),
    (-0.65, 0.62, 0.018, 0.83),
    (0.37, 0.536, 0.019, 0.742),
    (1.62, 0.383, 0.032, 0.536),
    (2.78, 0.242, 0.04, 0.33),
    (3.66, 0.143, 0.046, 0.149),
    (4.01, 0.113, 0.063, 0.116),
    (4.25, 0.13, 0.065, 0.16),
    (4.51, 0.094, 0.087, 0.106),
    (4.73, 0.018, 0.092, 0.024),
]


def cross(z):
    return spline(profile, z)


def axis(z):
    return V((0, cross(z)[1], z))


def top(z):
    _, y, h = cross(z)
    return y + h


def flank(z, s, f):
    w, y, h = cross(z)
    return V((s * w * sqrt(max(0.0, 1 - f * f)) * (1 + 0.053 * f), y + h * f, z))


spine = [0]
for k in range(1, 17):
    z = -2.576 + k * 0.432
    spine.append(fish.bone(f"spine.{k}", axis(z), spine[-1]))


def back(z):
    return chain(spine, (z + 2.576) / 6.912)


def body(t, a):
    z = -4.7 + 9.43 * t
    w, y, h = cross(z)
    f = sin(a)
    p = V((cos(a) * w * (1 + 0.053 * f), y + f * h, z))
    # Longitudinal keel and a compressed, nearly flat belly.
    p.y += h * (0.016 * max(0.0, f) ** 16 + 0.038 * max(0.0, -f) ** 8)
    color = milk.lerp(pearl, ease(-1, -0.27, f))
    color = color.lerp(turquoise, ease(-0.27, 0.095, f))
    color = color.lerp(tide, ease(0.04, 0.37, f))
    color = color.lerp(abyss, ease(0.38, 0.74, f))
    color = color.lerp(obsidian, ease(0.701, 1, f))
    color = color.lerp(blue, 0.46 * ease(2.51, 4.221, z))
    return p, dye(color, 0.323, 0.017, 0.75, 0.81), back(z), (0.08, 0.5 + 0.499 * f)


fish.loft(112, 64, body)


# The bill has a soft dorsal break and a separate jaw with an inset dark gap.
def bill(t):
    r = 0.059 + 0.039 * t + 0.135 * t**4
    return (
        V((0, 0.049 - 0.037 * sin(t * pi), -6 + 2.129 * t)),
        r,
        r * (0.71 - 0.232 * t),
    )


fish.filament(
    36,
    20,
    bill,
    lambda t, a: dye(
        abyss.lerp(sun, 0.63 * ease(0.36, 0.011, t)).lerp(
            pearl, 0.56 * ease(0.22, -0.82, sin(a))
        ),
        0.272,
        0,
        0.49,
        0.35,
    ),
    0,
    max_stride=1.83,
)
jaw = fish.bone("jaw", V((0, -0.065, -3.10)))


def snout(t, a):
    z = -4.571 + t * 1.531
    w, _, _ = cross(z)
    s = 0.012 + 0.831 * ease(0.04, 0.52, t) * (1 - 0.37 * ease(0.79, 1, t))
    y = -0.064 - 0.094 * t - 0.033 * sin(t * pi)
    return (
        V((0.98 * s * w * cos(a), y + (0.015 + 0.073 * s) * sin(a), z)),
        dye(
            milk.lerp(pearl, 0.47 * ease(-0.81, 0.13, sin(a))), 0.328, 0.008, 0.61, 0.12
        ),
        jaw,
        (0.03, 0.62),
    )


fish.loft(32, 24, snout)


def seam(t):
    z = -4.6 + 1.64 * t
    w, _, _ = cross(z)
    return (
        V((0, -0.044 - 0.069 * t, z)),
        w * (0.28 + 0.78 * ease(0.04, 0.59, t)),
        0.015 + 0.01 * sin(pi * t),
    )


fish.filament(27, 16, seam, dye(obsidian, 0.42), 0)

# Tapered dorsal membrane. Each rib folds at its own insertion on the spine.
# A slightly swept upper edge remains visible when the pennant is furled.
crest = [
    (0, 0.075, 0.036),
    (0.051, 0.696, 0.187),
    (0.119, 1.869, 0.612),
    (0.182, 2.271, 0.894),
    (0.232, 2.211, 1.091),
    (0.319, 2.066, 1.247),
    (0.468, 1.793, 1.279),
    (0.616, 1.705, 1.252),
    (0.79, 1.315, 1.156),
    (0.911, 0.827, 0.891),
    (0.989, 0.12, 0.28),
    (1, 0.036, 0.19),
]


def dorsalStart(t):
    return -2.844 + 4.768 * t


ribs = []
for j in range(18):
    z = dorsalStart(j / 17)
    parent = spine[round(unit((z + 2.576) / 6.912) * 16)]
    ribs.append(fish.bone(f"rib.{j}", V((0, top(z) - 0.04, z)), parent))


def flag(t, h):
    z = dorsalStart(t)
    lift, sweep = spline(crest, t)
    scale = sin(pi * unit(t)) ** 0.4
    lift *= 1.0 - 0.048 * sin(pi * 17 * t) ** 2 * scale
    y = top(z) - 0.096 + 0.061 * t
    return V((0, y + h * (lift + 0.082), z + h * (sweep + 0.171 * scale * (1 - h))))


def sheet(t, a):
    h = 0.5 + 0.5 * sin(a)
    p = flag(t, h)
    groove = cos(34 * pi * t)
    p.x = (
        cos(a) * (0.016 + 0.036 * (1 - h) + 0.027 * groove**6)
        + 0.025 * sin(34 * pi * t) * h
    )
    shadow = 1 - ease(0.024, 0.53, h)
    color = clay.lerp(rouge, ease(0, 0.24, h))
    color = color.lerp(copper, ease(0.23, 0.83, h)).lerp(
        amber, 0.82 * ease(0.915, 1, h)
    )
    color = color.lerp(abyss, 0.84 * shadow)
    return (
        p,
        dye(color, 0.412, 0.049 + 0.131 * h, 0.48, 0.58),
        chain(ribs, t),
        (0.314 + 0.276 * t, h),
    )


fish.loft(136, 22, sheet)
for j in range(18):
    t = j / 17

    def rod(v, t=t):
        r = 0.026 + 0.025 * (1 - v) + 0.016 * (1.0 - ease(0.03, 0.23, t))
        return flag(t, v), r, 0.029 * (1 - v) + 0.019

    fish.filament(
        18,
        9,
        rod,
        lambda t, a: dye(
            clay.lerp(sun, 0.86 * ease(0.076, 0.876, t)),
            0.29,
            0.08 + 0.066 * t,
            0.68,
            0.31,
        ),
        ribs[j],
        X,
    )


def edge(t):
    return flag(t, 1), 0.023, 0.028


fish.filament(
    136,
    8,
    edge,
    lambda t, a: dye(amber, 0.242, 0.272, 0.62, 0.36),
    lambda t: chain(ribs, t),
)

# Crescent tail. The leading edge is continuous across the peduncle;
# two separate webs open and close on the outstroke.
fork = fish.bone("fork", V((0, 0.067, 4.016)), spine[-1])
lobes = []
for s in (-1, 1):
    root = fish.bone(f"tip{s}", V((0, 0.076, 4.26)), fork)
    lobes.append(root)

    def lobe(t, a, s=s, root=root):
        length = 1.931 if s > 0 else 1.762
        leading = 4.065 + 1.852 * t**1.517
        chord = 0.029 + 0.703 * (1 - t) ** 0.756 + 0.284 * sin(pi * t) ** 1.59
        x = cos(a) * (0.015 + 0.114 * (1 - t) ** 1.61)
        side = 0.5 + 0.5 * sin(a)
        z = leading + side * chord
        p = V((x, 0.07 + s * (length * t - 0.052 + 0.075 * sin(pi * t) * side), z))
        color = tide.lerp(abyss, ease(0.27, 0.85, side))
        color = color.lerp(copper, ease(0.27, 0.81, t)).lerp(sun, ease(0.86, 1, t))
        return (
            p,
            dye(color, 0.274, 0.068 + 0.153 * t**5, 0.61, 0.35),
            skin(fork, root, ease(0, 0.63, t)),
            (0.68 + 0.21 * t, side),
        )

    fish.loft(38, 24, lobe, max_stride=1.83)
    for i in range(6):

        def fin(t, s=s, i=i):
            z = 1.707 + i * 0.376
            lift = (0.367 if i == 0 else 0.139) * (1 - i * 0.102)
            h = cross(z)[2]
            return (
                V(
                    (
                        0.0,
                        cross(z)[1] + s * (h - 0.062 + t * (lift + 0.061)),
                        z + t * (0.332 if i else 0.638),
                    )
                ),
                0.021 + 0.049 * (1 - t),
                0.019 + 0.136 * (1 - t),
            )

        fish.filament(
            11,
            12,
            fin,
            lambda t, a: dye(
                tide.lerp(sun, ease(0.26, 0.89, t)), 0.306, 0.164 * t, 0.49, 0.27
            ),
            lambda t: back(fin(t)[0].z),
            X,
            max_stride=2.43,
        )

# Paired swept fins and compliant trailing rays.
for s in (-1, 1):
    origin = flank(-1.919, s, -0.21)
    origin.x *= 0.854
    arm = fish.bone(f"blade{s}", origin, spine[1])
    point = fish.bone(f"finger{s}", origin + V((s * 0.937, -0.221, 0.781)), arm)

    def blade(t, a, s=s, base=origin, arm=arm, point=point):
        f = 0.5 + 0.5 * sin(a)
        chord = 0.014 + 0.741 * (1 - t) ** 0.762
        y = (
            -t * (0.411 - 0.232 * t)
            + 0.112 * sin(pi * t) ** 2
            + cos(a) * (0.079 - 0.068 * t)
        )
        p = base + V(
            (
                s * t * (1.52 + 0.28 * sin(t * pi)),
                y,
                0.474 * t + 1.718 * t * t + chord * f,
            )
        )
        color = (
            abyss.lerp(turquoise, ease(0.087, 0.491, f))
            .lerp(copper, ease(0.372, 0.904, t))
            .lerp(sun, ease(0.883, 0.997, t))
        )
        return (
            p,
            dye(color, 0.367, 0.036 + 0.27 * t**7, 0.468, 0.316),
            skin(arm, point, ease(0.23, 0.79, t)),
            (0.68 + 0.21 * t, f),
        )

    fish.loft(36, 22, blade, max_stride=1)

    def pelvic(t, s=s):
        z = -1.81 + 2.24 * t
        v = flank(-1.81, s, -0.881)
        v.x += s * t * 0.275
        v.y -= 0.247 * t + 0.123 * sin(t * pi)
        v.z = z
        return v, 0.019 + 0.036 * (1 - t), 0.021 + 0.101 * (1 - t)

    fish.filament(
        26,
        12,
        pelvic,
        lambda t, a: dye(copper.lerp(sun, t), 0.368, 0.124 + 0.314 * t**6, 0.486, 0.08),
        lambda t, arm=arm: skin(arm, 0, t),
        max_stride=1.83,
    )

    # Three opercular plates. The outer lip is separate from the dark
    # recessed channel. A shallow brow shadows the outer eye orbit.
    gill = fish.bone(f"gill{s}", flank(-2.88, s, 0.41), spine[1])
    for j in range(3):

        def arch(t, a, s=s, j=j, gill=gill):
            f = 0.531 - 1.246 * t
            z = -2.839 + j * 0.161 + 0.361 * sin(0.964 * t * pi) - 0.131 * t
            v = flank(z + sin(a) * 0.126, s, f)
            v.x += (
                s
                * (0.022 + 0.044 * cos(a) + 0.029 * sin(a))
                * (0.31 + 0.69 * sin(t * pi))
            )
            color = turquoise.lerp(pearl, ease(0.38, 0.887, t)).lerp(
                abyss, ease(0.54, 0.937, sin(a))
            )
            return v, dye(color, 0.228, 0, 0.683, 0.71), gill, (0.014, 0.5)

        fish.loft(22, 13, arch)

        def slit(t, s=s, j=j):
            f = 0.483 - 1.169 * t
            z = -2.739 + j * 0.161 + 0.361 * sin(0.964 * t * pi) - 0.131 * t
            p = flank(z, s, f)
            p.x += s * 0.071 * (0.36 + 0.64 * sin(pi * t))
            return p, 0.012, 0.008 + 0.018 * sin(pi * t)

        fish.filament(25, 8, slit, dye(abyss, 0.512, 0.012, 0.126, 0.39), gill, X)
    eye = flank(-3.21, s, 0.157)
    eye.x *= 0.976
    normal = V((s, 0.113, -0.259)).normalized()
    side = Y.cross(normal).normalized()
    frame = side, normal.cross(side), normal
    fish.egg(
        eye,
        (0.3, 0.244, 0.145),
        dye(abyss, 0.298, 0.019, 0.336, 0.71),
        0,
        15,
        27,
        frame,
    )
    fish.egg(
        eye + normal * 0.061,
        (0.222, 0.199, 0.134),
        dye(amber, 0.242, 0.217, 0.712, 0.116),
        0,
        16,
        28,
        frame,
    )
    fish.egg(
        eye + normal * 0.126,
        (0.188, 0.149, 0.082),
        dye(copper, 0.198, 0.11, 0.803, 0.11),
        0,
        15,
        28,
        frame,
    )
    fish.egg(
        eye + normal * 0.171,
        (0.127, 0.112, 0.062),
        dye(obsidian, 0.128, 0.023, 1.0, 0.02),
        0,
        14,
        31,
        frame,
    )
    fish.egg(
        eye + normal * 0.224 + V((0.0, 0.021, -0.041)),
        (0.019, 0.02, 0.012),
        dye(milk, 0.13, 0.35, 0.971, 0.0),
        0,
        6,
        10,
    )
    for j in range(17):
        z = -1.805 + 5.233 * j / 17.0
        mark = flank(z, s, 0.207 + 0.079 * cos(j * 0.31))
        mark.x += s * 0.017
        fish.egg(
            mark, (0.026, 0.028, 0.07), dye(ice, 0.32, 0.59, 0.485, 0.21), back(z), 6, 9
        )

fish.write(Path(sys.argv[sys.argv.index("--") + 1]) / "pennant.bin", far=(3.42, 0.08))
