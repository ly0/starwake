"""The valley ambush hunter. Build the coat and limbs as one skin,
then layer mobile spines, a banded tail, fangs, vibrissae and the eyes.
"""

import sys
from math import cos, pi, sin
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from naturalist import V, X, Y, chain, dye, ease, hue, skin, spline
from pelt import Coated

cat = Coated("bristle")
noir, shale, storm, ash, cloud, sand, rust, bronze, ochre, bone, glow, opal, mouth = (
    map(
        hue,
        (
            0x0C0C14,
            0x171929,
            0x33364B,
            0x535978,
            0x8293A6,
            0xD6BD99,
            0x8D442B,
            0xB86237,
            0xE39945,
            0xF2E3C2,
            0xF2CA4C,
            0xA7FEE1,
            0x431A2A,
        ),
    )
)

rump = cat.bone("haunch", (0, 2.25, 0.29))
mane = cat.bone("withers", (0, 2.49, -1.45))
poll = cat.bone("mask", (0, 2.592, -2.093), mane)
jaw = cat.bone("jaw", (0, 2.321, -2.371), poll)
# The skull, neck and abdominal wall form a continuous loft. Deep rib
# cage, narrow waist, well-developed hindquarters and high shoulders.
profile = [
    (-3.314, 2.342, 0.067, 0.052),
    (-3.278, 2.336, 0.228, 0.153),
    (-3.104, 2.386, 0.334, 0.234),
    (-2.913, 2.491, 0.349, 0.311),
    (-2.696, 2.599, 0.482, 0.451),
    (-2.439, 2.663, 0.563, 0.557),
    (-2.214, 2.669, 0.531, 0.531),
    (-2.026, 2.625, 0.423, 0.478),
    (-1.731, 2.49, 0.511, 0.636),
    (-1.322, 2.276, 0.637, 0.929),
    (-0.963, 2.208, 0.654, 0.893),
    (-0.562, 2.22, 0.602, 0.742),
    (-0.038, 2.252, 0.546, 0.579),
    (0.487, 2.258, 0.49, 0.547),
    (0.882, 2.209, 0.523, 0.682),
    (1.241, 2.196, 0.634, 0.796),
    (1.73, 2.166, 0.566, 0.637),
    (1.993, 2.204, 0.377, 0.418),
    (2.142, 2.237, 0.082, 0.14),
]


def spine(z):
    if z < -1.789:
        return skin(mane, poll, ease(-1.89, -2.351, z))
    if z < -0.9:
        return skin(0, mane, ease(-1.124, -1.889, z))
    return skin(0, rump, ease(-0.147, 1.129, z))


def barrel(t, a):
    z = -3.314 + 5.456 * t
    y, w, d = spline(profile, z)
    v, u = sin(a), cos(a)
    width = w * (1.0 + 0.105 * v - 0.136 * ease(-2.749, -3.223, z) * v)
    return (
        V((width * u, y + d * v, z)),
        dye(storm, 0.759),
        spine(z),
        (0.4, 0.5 + 0.5 * v),
    )


cat.loft(110, 40, barrel)
cat.coat()

for i in range(4):
    side = 1 if i % 2 else -1
    front = i < 2
    x = side * (0.493 if front else 0.447)
    z = -1.34 if front else 1.27
    shoulder = V((x, 2.887 if front else 2.783, z))
    joint = V((x, 1.718 if front else 1.658, z + (0.466 if front else -0.576)))
    wrist = V((x, 0.882, z + (-0.124 if front else 0.316)))
    paw = V((x, 0.245, z))
    skeleton = [shoulder, joint, wrist, paw]
    anchor = 0 if front else rump
    leg = []
    for j, k in enumerate(skeleton):
        leg.append(cat.bone(f"leg{i}.{j}", k, leg[-1] if leg else anchor))

    def limb(t, a, leg=leg, anchor=anchor, front=front, skeleton=skeleton, side=side):
        j = min(2, int(t * 3))
        u = t * 3 - j
        p = skeleton[j].lerp(skeleton[j + 1], u)
        p.x += side * 0.071 * sin(pi * t) ** 2
        radius = spline(
            [
                (0, 0.168),
                (0.081, 0.269),
                (0.169, 0.284),
                (0.261, 0.226),
                (0.334, 0.197),
                (0.408, 0.199),
                (0.521, 0.159),
                (0.618, 0.126),
                (0.674, 0.152),
                (0.79, 0.117),
                (0.926, 0.126),
                (1.0, 0.169),
            ],
            t,
        )[0]
        if not front:
            radius *= 1.0 + 0.132 * ease(0.631, 0.112, t)
        p += V(
            (radius * cos(a), 0, radius * sin(a) * (1 + 0.701 * ease(0.571, 0.1, t)))
        )
        f = (
            skin(anchor, leg[0], ease(0.0, 0.211, t))
            if t < 0.21
            else skin(leg[j], leg[j + 1], ease(0.753, 1.0, u))
        )
        return p, dye(shale, 0.741), f, (0.42, 0.5)

    cat.loft(42, 20, limb)
    cat.coat()

    # Four padded toes splay around a broad weight-bearing palm.
    heel = leg[3]
    cat.egg(
        (x, 0.167, z + 0.033), (0.201, 0.163, 0.196), dye(storm, 0.76), heel, 12, 20
    )
    for j in range(4):
        k = (j - 1.5) / 1.5
        toe = V((x + 0.165 * k, 0.094, z - 0.236 + 0.073 * k * k))
        cat.egg(
            toe,
            (0.074, 0.094, 0.141),
            dye(shale.lerp(storm, 1.0 - k * k), 0.699),
            heel,
            8,
            16,
        )
        for direction in (-1, 1):
            arc = V((0.073 * direction, 0.0, 0.035))
            cat.egg(toe + arc, (0.005, 0.009, 0.022), dye(ash, 0.61), heel, 6, 8)

        def claw(u, toe=toe, k=k):
            p = toe + V(
                (
                    k * 0.018 * u,
                    0.015 + 0.021 * sin(pi * u) - 0.044 * u,
                    -0.096 - u * 0.082,
                )
            )
            r = 0.022 * (1.0 - 0.93 * u)
            return p, r, 0.847 * r

        cat.filament(8, 8, claw, dye(bone, 0.415, 0, 0.26), heel, max_stride=2)


# Lower jaw, gum line and the lip. The two upper canines remain
# attached to the mask when the lower teeth and chin sag apart.
def mandible(t, a):
    z = -2.236 - 0.981 * t
    y, w, d = spline(
        [
            (0.0, 2.362, 0.182, 0.083),
            (0.158, 2.242, 0.315, 0.171),
            (0.337, 2.142, 0.328, 0.144),
            (0.621, 2.118, 0.237, 0.119),
            (0.841, 2.126, 0.224, 0.105),
            (0.966, 2.129, 0.151, 0.077),
            (1.0, 2.144, 0.021, 0.019),
        ],
        t,
    )
    p = V((w * cos(a), y + d * sin(a), z))
    # The outer face of the lower lip is almost black. A minimum
    # of bare gum shows above it, even with the mouth wide open.
    v = sin(a)
    color = sand.lerp(storm, ease(0.43, 0.239, t))
    color = color.lerp(shale, 0.721 * ease(-0.531, 0.183, v))
    color = color.lerp(noir, ease(0.163, 0.392, v))
    color = color.lerp(mouth, 0.48 * ease(0.81, 0.963, v))
    return p, dye(color, 0.61), jaw, (0.142, 0.492)


cat.loft(32, 28, mandible, max_stride=2.0)


def throat(t, a):
    # Soft tissue stretches between the two jaw bones. It is set
    # behind the fangs, away from the upper lip.
    w = spline(
        [(0, 0.142), (0.29, 0.298), (0.582, 0.236), (0.891, 0.153), (1.0, 0.027)], t
    )[0]
    p = V((w * cos(a), 2.228 + 0.108 * sin(a), -2.399 - 0.67 * t))
    return (
        p,
        dye(0x190F19, 0.766),
        skin(jaw, poll, ease(-0.518, 0.52, sin(a))),
        (0.11, 0.16),
    )


cat.loft(18, 16, throat)


def palate(t, a):
    w = 0.047 + 0.257 * sin(t * pi) ** 0.492
    p = V((w * cos(a), 2.229 + 0.06 * sin(a), -2.681 - 0.588 * t))
    return p, dye(0x150E16, 0.673), poll, (0.129, 0.237)


cat.loft(16, 20, palate)


# Tapered single nose leather and philtrum.
def leather(t, a):
    y = 2.346 + t * 0.164
    w = spline(
        [(0, 0.043), (0.154, 0.086), (0.753, 0.193), (0.939, 0.153), (1.0, 0.037)], t
    )[0]
    d = 0.026 + 0.058 * sin(pi * t) ** 0.653
    p = V((w * cos(a), y, -3.282 - 0.013 * t + d * sin(a)))
    return (
        p,
        dye(noir.lerp(storm, 0.318 * ease(0.573, 0.953, t)), 0.426, 0, 0.136),
        poll,
        (0.16, 0.36),
    )


cat.loft(18, 28, leather)
cat.egg((0.0, 2.343, -3.314), (0.007, 0.038, 0.013), dye(noir, 0.523), poll, 8, 10)
for s in (-1, 1):

    def nostril(t, s=s):
        p = V(
            (
                s * (0.044 + 0.126 * t),
                2.394 + 0.064 * t + 0.019 * sin(t * pi),
                -3.363 + 0.058 * t * t,
            )
        )
        r = 0.008 + 0.014 * sin(pi * t)
        return p, r * 0.49, r

    cat.filament(12, 8, nostril, dye(0x03040A, 0.832), poll)
    for i in range(9):
        x, y = i % 3 - 1, i // 3 - 1
        cat.egg(
            (
                s * (0.208 + 0.054 * x - 0.018 * y),
                2.332 + 0.032 * y - 0.007 * x,
                -3.318 + 0.021 * x + 0.009 * y * y,
            ),
            (0.011, 0.009, 0.013),
            dye(shale, 0.751),
            poll,
            6,
            8,
        )
    for j in range(5):
        p = V((s * (0.264 + 0.049 * sin(pi * j / 5)), 2.251, -3.086 + 0.099 * j))
        length = [0.202, 0.092, 0.086, 0.078, 0.071][j]

        def fang(u, p=p, j=j, length=length, s=s):
            ctr = p + V((s * 0.012 * sin(pi * u), -u * length, 0.052 * u * u))
            w = (0.046 if j == 0 else 0.025) * (1 - u * 0.934)
            return ctr, w, w * 0.84

        cat.filament(12, 10, fang, dye(bone, 0.37, 0, 0.27), poll, up=X, max_stride=1.5)
    cat.egg(
        (s * 0.159, 2.333, -3.128),
        (0.215, 0.148, 0.201),
        dye(sand, 0.722),
        poll,
        14,
        24,
    )

    def lip(t, s=s):
        point = V(
            (
                s * (0.015 + 0.302 * t),
                2.207 - 0.029 * sin(pi * t),
                -3.224 + 0.113 * t * t,
            )
        )
        width = 0.021 + 0.008 * sin(pi * t)
        return point, width, 0.95 * width

    cat.filament(12, 8, lip, dye(noir, 0.528), poll, max_stride=2)
    for j in range(7):
        origin = V(
            (
                s * (0.246 + 0.036 * cos(j * 2.431)),
                2.305 + 0.056 * sin(j * 2.321),
                -3.219 + 0.019 * j,
            )
        )

        def vibrissa(u, s=s, j=j, origin=origin):
            point = origin + V(
                (
                    s * (0.324 + 0.14 * cos(j * 1.337)) * u,
                    0.047 * sin(j * 2.159) * u - 0.101 * u * u,
                    0.423 * u * u - 0.126 * u,
                )
            )
            radius = 0.009 * (1 - u * 0.822)
            return point, radius, radius

        cat.filament(
            12, 6, vibrissa, dye(ash.lerp(bone, 0.294), 0.671), poll, max_stride=1
        )

    # Sweeping lids wrap around the lens. Each eyelid is an independent
    # closed shell, revolving about the transverse axis of its own socket.
    eye = V((s * 0.271, 2.697, -2.79))
    axis = V((s * 0.597, 0, -0.802)).normalized()
    tangent = V((s * 0.802, 0, 0.597)).normalized()

    def eye_section(t, a, eye=eye, axis=axis, tangent=tangent):
        u = 0.012 + 1.571 * t
        x, y = sin(u) * cos(a), sin(u) * sin(a)
        p = eye + 0.147 * x * tangent + 0.115 * y * Y + 0.115 * cos(u) * axis
        iris = (((x - 0.019) / 0.493) ** 2 + (y / 0.617) ** 2) ** 0.5
        pupil = (((x - 0.019) / 0.157) ** 2 + (y / 0.547) ** 2) ** 0.5
        signal = ease(1, 0.891, iris) * ease(0.874, 1.23, pupil)
        shade = ochre.lerp(glow, 0.439 + 0.295 * sin(14.4 * a + 3.917 * u) - 0.306 * y)
        shade = noir.lerp(shade, signal)
        return p, dye(shade, 0.148, 0.173 * signal, 0.463, 0), poll, (0.11, 0.493)

    cat.loft(28, 48, eye_section)
    cat.egg(
        eye + axis * 0.108 + 0.033 * Y - 0.022 * tangent,
        (0.011, 0.009, 0.009),
        dye(opal, 0.195, 0.628),
        poll,
        6,
        10,
    )
    for side in (-1, 1):
        upper = side > 0
        lid = cat.bone(("upper" if upper else "lower") + str(s), eye, poll)

        def eyelid(
            t, a, eye=eye, axis=axis, tangent=tangent, side=side, upper=upper, lid=lid
        ):
            u = 1.96 * t - 0.98
            q = 0.5 + 0.495 * cos(a)
            # Lower eyelid follows a shorter arc. Give the upper
            # lid enough overlap to cover the lower lid when shut.
            sweep = (0.524 if upper else 0.391) + side * 0.18 * u
            angle = side * (sweep + q * 1.972)
            r = ((0.133 if upper else 0.123) + 0.0044 * sin(a)) * (1 - u * u) ** 0.5
            p = eye + tangent * (0.161 * u) + r * (axis * cos(angle) + Y * sin(angle))
            pigment = shale.lerp(ash, 0.334 + 0.238 * u).lerp(
                rust, 0.384 if upper else 0.117
            )
            pigment = noir.lerp(pigment, ease(0.025, 0.144, q))
            return p, dye(pigment, 0.723), lid, (0.113, 0.5)

        cat.loft(22, 30, eyelid, max_stride=2.0)

    # Sculpted superciliary ridge. Close the recess behind the iris,
    # then sweep a brow over the upper lid and taper to the cheek.
    def orbit(t, a, eye=eye, axis=axis, tangent=tangent):
        u, v = cos(a), sin(a)
        w, h, d = spline(
            [
                (0, 0.044, 0.038, -0.048),
                (0.176, 0.105, 0.064, 0.036),
                (0.332, 0.109, 0.059, 0.108),
                (0.401, 0.128, 0.073, 0.116),
                (0.537, 0.163, 0.109, 0.115),
                (0.693, 0.205, 0.156, 0.072),
                (0.841, 0.242, 0.187, -0.037),
                (1, 0.25, 0.227, -0.103),
            ],
            t,
        )
        ridge = ease(0.327, 0.567, t) * ease(0.872, 0.633, t)
        rise = ease(-0.32, 0.91, v)
        sunken = (
            d
            + rise * ridge * 0.02
            - 0.047 * u * u
            - 0.038 * ease(0.442, 0.628, t) * (1.0 - rise)
        )
        col = shale.lerp(rust, 0.578 * rise)
        col = col.lerp(ochre, 0.476 * rise * ridge)
        col = col.lerp(ash, 0.572 * (1.0 - rise) * ridge)
        col = noir.lerp(col, ease(0.372, 0.536, t))
        p = (
            eye
            + tangent * (u * w)
            + Y * (v * h * (1.0 - 0.213 * u * u) + 0.174 * u * w)
            + axis * sunken
        )
        return p, dye(col, 0.752), poll, (0.147, 0.5)

    cat.loft(22, 40, orbit, max_stride=2.0)
    earbase = V((s * 0.354, 2.968, -2.328))
    ear = cat.bone(f"ear{s}", earbase, poll)

    def conch(t, a, s=s, ear=ear, earbase=earbase):
        width = 0.162 * (1.0 - t) + 0.022 + 0.159 * sin(pi * t) ** 0.71
        u, v = cos(a), sin(a)
        p = earbase + V(
            (
                s * (0.333 * t + width * u),
                0.396 * t - 0.082 * u * (1.0 - t) + 0.055 * sin(pi * t),
                0.226 * t * t
                + 0.072 * sin(pi * t)
                + width * (0.391 * v - 0.477 * u * u),
            )
        )
        rim = ease(0.57, 0.913, abs(u))
        shade = shale.lerp(noir, 0.91 * ease(0.657, 0.903, t))
        inner = rust.lerp(sand, 0.732 * rim)
        shade = shade.lerp(inner, ease(0.21, -0.17, v) * ease(0.912, 0.705, t))
        return p, dye(shade, 0.774), ear, (0.114, 0.5)

    cat.loft(22, 24, conch, max_stride=2.02)
    for j in range(4):

        def fringe(u, j=j, earbase=earbase, s=s):
            p = earbase + V(
                (
                    s * (0.292 + 0.016 * j + 0.107 * u),
                    0.347 + 0.012 * j + (0.143 - 0.027 * j) * u,
                    0.198 + 0.183 * u * u,
                )
            )
            r = (0.031 + 0.008 * cos(1.421 * j)) * (1.0 - 0.894 * u)
            return p, r, r * 0.574

        cat.filament(10, 8, fringe, dye(shale, 0.769), ear, up=X, max_stride=1.0)

    # Jaw ruff. The rows overlap like hooked down and stay anchored
    # to the cheek when the animal flattens its ears.
    for j in range(9):
        side = 0.436 + 0.033 * cos(j * 1.982)
        start = V((s * side, 2.666 - 0.041 * j, -2.662 + 0.046 * j))

        def tuft(t, a, s=s, j=j, start=start):
            r = (1.0 - 0.974 * t) * (0.077 + 0.036 * sin(t * pi))
            p = start + V(
                (
                    s * (0.148 + 0.074 * sin(j * 1.247)) * t,
                    -(0.183 + 0.021 * j) * t * t,
                    0.449 * t,
                )
            )
            p += V((s * 0.71 * r * cos(a), r * sin(a), 0.39 * r * sin(a)))
            shade = storm.lerp(sand, 0.813 * ease(1.0, 0.11, t) * ease(0, 6, j))
            return p, dye(shade, 0.769), poll, (0.131, 0.5)

        cat.loft(8, 8, tuft, max_stride=1.0)

# Broad tapered rudder. The last three vertebrae can curl back up
# above the grass while the base balances the shoulders.
tail = []


def rudder(t):
    return V(
        (0.0, 2.38 - 0.719 * sin(2.793 * t) + 0.082 * cos(6.193 * t), 1.741 + 3.009 * t)
    )


for j in range(6):
    tail.append(cat.bone(f"tail.{j}", rudder(j / 6), tail[-1] if j else rump))


def balance(t):
    width = spline(
        [
            (0, 0.194),
            (0.131, 0.163),
            (0.456, 0.119),
            (0.728, 0.126),
            (0.887, 0.157),
            (0.96, 0.113),
            (1.0, 0.011),
        ],
        t,
    )[0]
    return rudder(t), width, width * 1.108


def stripes(t, a):
    bar = 0.5 + 0.5 * cos(53 * t + 0.418 * cos(a) + 0.136 * sin(3 * a))
    shine = ease(0.802, 0.954, t) * ease(0.665, 0.87, bar)
    color = shale.lerp(ash, ease(0.691, 0.941, bar))
    color = color.lerp(ochre, ease(0.369, 0.741, t) * ease(0.522, 0.851, bar))
    color = color.lerp(sand, shine)
    return dye(color, 0.693, 0.051 * shine, 0.142)


cat.filament(
    104,
    18,
    balance,
    stripes,
    lambda t: chain([rump] + tail, min(1, t + 0.108)),
    max_stride=2,
)

# A three-row mane of swept blades pivots down as the animal
# accelerates. The shaft sits in a wider, dark keratin sheath.
for j in range(16):
    z = -1.93 + j * 0.205
    y, w, d = spline(profile, z)
    support = spine(z)
    parent = max(support, key=lambda k: k[1])[0]
    joint = cat.bone(f"ridge.{j}", (0, y + d - 0.091, z), parent)
    for s in (-1, 0, 1):
        root = V(
            (s * w * 0.398, y + d * (1 - 0.115 * abs(s)) - 0.12, z + 0.045 * abs(s))
        )
        span = (0.39 + 0.614 * ease(1.372, -0.953, z) + 0.074 * sin(2.417 * j)) * (
            1.0 - 0.224 * abs(s)
        )

        def quill(t, a, s=s, j=j, root=root, span=span, joint=joint, parent=parent):
            rise = 0.62 + 0.078 * sin(1.953 * j) - 0.107 * abs(s)
            length = (0.789 * t + 0.202 * t * t) * span
            p = root + V(
                (
                    s * (0.289 * t + 0.101 * t * t) * span,
                    span * rise * t * (1.254 - 0.371 * t),
                    length,
                )
            )
            taper = (1.0 - 0.961 * t) * (0.682 + 0.584 * sin(t * pi))
            barb = 0.09 * taper * (0.61 + 0.361 * span)
            ridge = 0.034 * taper * (1.0 + 0.598 * abs(cos(a)) ** 8)
            p += V((ridge * cos(a), barb * sin(a), -0.615 * barb * sin(a)))
            edge = ease(0.538, 0.923, abs(sin(a)))
            metal = rust.lerp(ochre, 0.318 + 0.682 * edge)
            sheath = shale.lerp(storm, edge)
            glow = ease(0.716, 0.917, t)
            col = sheath.lerp(metal, ease(0.26, 0.904, t) * (0.38 + 0.622 * edge))
            col = col.lerp(sand, 0.689 * glow)
            return (
                p,
                dye(col, 0.351, 0.127 * glow, 0.412, 0.358),
                skin(parent, joint, ease(0.018, 0.293, t)),
                (0.162, 0.5),
            )

        cat.loft(14, 10, quill, max_stride=1.8, keep_section=True, tip_rings=4)

pelt = cat.fuse(step=0.025, target=57200, sizes=(10780, 3920))
for k in range(pelt, len(cat.points)):
    x, y, z = cat.points[k]
    paint, weights, uv = cat.labels[k]
    height = y + 0.174 * abs(x) + 0.071 * cos(4.6 * z + 2.34 * y)
    ashore = ease(1.919, 2.584, height)
    underside = ease(2.219, 1.659, y) * ease(0.783, 0.419, abs(x))
    saddle = ease(2.387, 2.998, height)
    nape = ease(-0.284, -1.512, z) * ease(-2.731, -2.156, z)
    body = ash.lerp(storm, ashore).lerp(noir, 0.626 * saddle)
    body = body.lerp(rust, 0.284 * nape).lerp(sand, 0.745 * underside)
    leg = shale.lerp(storm, ease(0.41, 0.932, y))
    leg = leg.lerp(rust, 0.672 * ease(0.369, 0.575, y) * ease(1.19, 0.782, y))
    body = leg.lerp(body, ease(0.934, 1.863, height))
    # Pale brow and chin, a high black tear stripe from the inner
    # canthus and a copper blaze over each eye.
    bridge = abs(x) - 0.171 * (y - 2.516)
    cheek = storm.lerp(ash, 0.97 * ease(0.32, 0.571, abs(x)))
    cheek = cheek.lerp(rust, 0.79 * ease(2.612, 2.942, y))
    cheek = cheek.lerp(sand, 0.873 * ease(2.523, 2.302, height))
    stripe = ease(0.111, 0.027, abs(bridge - 0.247))
    cheek = cheek.lerp(noir, stripe * ease(2.843, 2.667, y))
    brow = ease(0.093, 0.024, abs(height - 2.946 + 0.16 * (z + 2.738)))
    cheek = cheek.lerp(ochre, brow * ease(0.144, 0.326, abs(x)))
    body = body.lerp(cheek, ease(-2.086, -2.485, z))
    cat.labels[k] = (dye(body, 0.744, 0, 0.093), weights, (0.46, uv[1]))
cat.write(Path(sys.argv[sys.argv.index("--") + 1]) / "bristle.bin", far=(4.2, 0.077))
