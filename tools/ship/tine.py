"""Combcrown grazer. Closed hide, velvet rack, mane and cloven feet."""

import sys
from math import cos, pi, sin
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from naturalist import V, X, Y, Z, chain, dye, ease, hue, skin, spline
from pelt import Coated

elk = Coated("tine")
(
    ebony,
    ink,
    navy,
    dusk,
    bark,
    russet,
    ginger,
    bronze,
    gold,
    silk,
    bone,
    ivory,
    teal,
    opal,
) = map(
    hue,
    (
        0x0F0C12,
        0x1C141C,
        0x241B22,
        0x36212A,
        0x5B3023,
        0x984024,
        0xBE693B,
        0xD08B54,
        0xEFAF5F,
        0xF5CC88,
        0xE1C7AC,
        0xFFF4D2,
        0x286870,
        0x97F9E7,
    ),
)

# Positive Z runs towards the rump. The sewn field identifies bands of
# guard hairs along the ribs and neck independently of the pose.
back = elk.bone("haunch", (0, 2.91, 0.398))
neckOrigin = V((0, 3.282, -1.203))
poll = V((0, 4.913, -2.743))


def line(a, b, t):
    return a.lerp(b, t)


def nape(t):
    return line(neckOrigin, poll, t) + V((0, 0.082, -0.117)) * sin(pi * t)


collar = []
for j in range(4):
    collar.append(elk.bone(f"neck.{j}", nape(j / 4), collar[-1] if j else 0))
head = elk.bone("poll", poll, collar[-1])
jaw = elk.bone("jaw", (0, 4.713, -2.915), head)
rack = elk.bone("crown", poll, head)
brush = elk.bone("tail", (0, 3.413, 1.83), back)
chest = [
    (-2.014, 3.172, 0.029, 0.114),
    (-1.801, 3.025, 0.431, 0.665),
    (-1.386, 2.903, 0.667, 1.1),
    (-0.925, 2.929, 0.696, 0.989),
    (-0.42, 2.857, 0.721, 0.887),
    (0.162, 2.849, 0.683, 0.806),
    (0.699, 2.982, 0.592, 0.727),
    (1.237, 3.052, 0.644, 0.77),
    (1.62, 3.081, 0.602, 0.697),
    (1.905, 3.146, 0.413, 0.486),
    (2.08, 3.164, 0.031, 0.071),
]


def barrel(t, a):
    z = -2.014 + 4.094 * t
    h, w, d = spline(chest, z)
    up = sin(a)
    light = ease(0.636, 1.912, z) * ease(0.388, -0.643, up)
    belly = ease(-0.603, -0.958, up)
    base = ginger.lerp(bronze, 0.25 + 0.36 * cos(4.21 * z)).lerp(silk, belly)
    base = base.lerp(bark, 0.52 * ease(0.116, 0.852, up))
    base = base.lerp(navy, ease(-0.481, -1.648, z) * (0.795 + 0.184 * up))
    base = base.lerp(bone, 0.83 * light)
    side = w * cos(a) * (1 + 0.113 * up)
    # Tuck the flank between the thighs and taper the underside
    # towards the tail. Measure from the back, independent of ring size.
    y = h + d * up
    hip = ease(0.356, 1.621, z) * ease(3.562, 2.265, y)
    y += 0.12 * hip * ease(0.535, 0.012, abs(side))
    side *= 1 + 0.093 * hip
    z -= 0.205 * ease(1.331, 2.013, z) * ease(3.373, 2.186, y)
    return (
        V((side, y, z)),
        dye(base, 0.756, 0, 0.086),
        skin(0, back, ease(0.142, 0.963, z)),
        (0.371 + 0.236 * t, 0.5 + 0.49 * up),
    )


elk.loft(64, 36, barrel)
elk.coat()


def neck(t, a):
    u, v = cos(a), sin(a)
    width = 0.588 - 0.277 * ease(0.03, 0.73, t)
    disp = V((1, 0, 0)) * u * width + V((0, 0.687, 0.726)) * v * (
        width + 0.141 - 0.087 * t
    )
    p = nape(t) + disp
    colour = navy.lerp(bark, ease(0.37, 1, t) * 0.836).lerp(
        bone, ease(-0.712, -0.998, v) * 0.281
    )
    return (
        p,
        dye(colour, 0.771, 0, 0.114),
        chain(collar + [head], t),
        (0.13 + 0.173 * t, (v + 1) / 2),
    )


elk.loft(36, 28, neck)
elk.coat()


def tuft(a, b, w, up, shade, weight, curl=0):
    d = (b - a).normalized()
    u = up.cross(d).normalized()
    n = d.cross(u).normalized()

    def cut(t, v):
        k = (
            w
            * (0.109 + 0.891 * (1.0 - t**1.64) ** 0.62)
            * (0.12 + 0.88 * ease(-0.04, 0.269, t))
        )
        p = (
            a.lerp(b, t)
            + n * (curl * sin(t * pi) + 0.544 * k * sin(v))
            + u * (k * cos(v))
        )
        col = shade.lerp(ginger, 0.152 * ease(0.153, 0.91, t))
        return (
            p,
            dye(col, 0.759, 0, 0.034),
            weight(t) if callable(weight) else weight,
            (0.724 + 0.203 * t, (cos(v) + 1) / 2),
        )

    elk.loft(8, 8, cut, max_stride=1.0 if w > 0.02 else None)


elk.filament(
    16,
    16,
    lambda t: (
        V((0, 3.453 - 0.745 * t, 1.762 + 0.514 * t + 0.176 * sin(t * pi))),
        0.063 + 0.134 * sin(t * pi),
        0.052 + 0.112 * sin(t * pi),
    ),
    lambda t, a: dye(ginger.lerp(bone, ease(0.27, 0.818, t))),
    brush,
    up=X,
)

# A tapered nasal bridge and a rounded, damp muzzle over the lip.
skull = [
    (-4.143, 4.289, 0.032, 0.031),
    (-4.082, 4.28, 0.149, 0.138),
    (-3.997, 4.291, 0.184, 0.181),
    (-3.813, 4.359, 0.181, 0.228),
    (-3.526, 4.529, 0.218, 0.283),
    (-3.243, 4.683, 0.319, 0.391),
    (-2.994, 4.785, 0.377, 0.453),
    (-2.756, 4.862, 0.347, 0.402),
    (-2.458, 4.863, 0.145, 0.207),
    (-2.372, 4.88, 0.025, 0.066),
]


def face(t, a):
    z = -4.143 + 1.771 * t
    h, w, d = spline(skull, z)
    s = sin(a)
    upper = ease(-0.726, 0.841, s)
    p = V((cos(a) * w * (0.914 + 0.148 * s), h + s * d, z))
    stain = ease(-3.78, -4.011, z)
    p.x *= 1 - 0.356 * ease(
        1.0, 0.13, ((z + 4.003) / 0.079) ** 2 + ((s - 0.313) / 0.353) ** 2
    )
    tone = bone.lerp(bark, upper).lerp(ginger, upper * 0.356)
    tone = tone.lerp(
        ebony,
        0.876 * ease(0.322, 0.067, ((z + 3.154) ** 2 + (p.y - 4.798) ** 2) ** 0.5),
    )
    tone = tone.lerp(ink, stain)
    tone = tone.lerp(
        ebony, ease(1.0, 0.23, ((z + 4.003) / 0.079) ** 2 + ((s - 0.313) / 0.353) ** 2)
    )
    # Pale crescent around the orbit and a branching dark tear mark
    # on the cheek. Keep these on the skin as the jaw opens.
    u = (z + 3.154) / 0.242
    v = (p.y - 4.798 - 0.116 * u) / 0.138
    mark = (u * u + v * v) ** 0.5
    tone = tone.lerp(silk, ease(1.82, 0.79, mark) * ease(0.53, 0.93, mark) * 0.736)
    tone = tone.lerp(navy, ease(1.11, 0.51, mark))
    tear = (p.y - 4.703 + 0.287 * (z + 3.245) + 0.115 * sin(4.73 * (z + 3.245))) / 0.062
    tone = tone.lerp(
        bark,
        ease(-3.353, -3.135, z) * ease(-2.665, -3.021, z) * ease(1, 0.13, abs(tear)),
    )
    return p, dye(tone, 0.651 - 0.404 * stain, 0, 0.106, 0.824), head, (0, 0)


elk.loft(88, 48, face, max_stride=2)
elk.filament(
    32,
    24,
    lambda t: (
        V(
            (
                0,
                4.715 - 0.599 * t - 0.103 * sin(pi * t) - 0.057 * sin(2 * pi * t),
                -2.873 - 1.197 * t,
            )
        ),
        (0.17 + 0.056 * cos(pi * t))
        * (0.22 + 0.78 * ease(-0.02, 0.179, t))
        * (1 - 0.817 * ease(0.936, 1, t)),
        (0.111 + 0.076 * (1.0 - t))
        * (0.13 + 0.87 * ease(-0.024, 0.191, t))
        * (1 - 0.826 * ease(0.931, 1, t)),
    ),
    lambda t, a: dye(
        bone.lerp(bark, 0.56 * ease(0.42, 0.041, t)).lerp(ink, ease(0.759, 0.986, t))
    ),
    jaw,
)
for s in (-1, 1):
    normal = V((s * 0.937, 0.058, -0.346)).normalized()
    side = V((s * 0.346, 0.186, 0.937)).normalized()
    height = (Y - normal * normal.y - side * side.y).normalized()
    axes = side, height, normal
    pos = V((s * 0.297, 4.786, -3.158))

    # A single continuous surface from the cornea through the two
    # lids and out to the brow. Corners taper towards the tear ducts.
    def orbit(t, a, pos=pos, side=side, height=height, normal=normal):
        r = 0.012 + 1.095 * t
        u, v = r * cos(a), r * sin(a)
        w = 0.198 * u
        h = 0.126 * v * (1.0 - 0.336 * abs(u))
        p = pos + side * w + height * h
        depth = spline(
            [
                (0.0, 0.056),
                (0.316, 0.051),
                (0.54, 0.032),
                (0.643, 0.027),
                (0.72, 0.038),
                (0.803, 0.026),
                (0.916, -0.012),
                (1.14, -0.113),
            ],
            r,
        )[0]
        p += normal * depth
        iris = ((w / 0.071) ** 2 + (h / 0.065) ** 2) ** 0.5
        pupil = ((w / 0.054) ** 2 + (h / 0.026) ** 2) ** 0.5
        grain = 0.5 + 0.5 * cos(a * 23.0 + r * 4.93)
        amber = bark.lerp(gold, 0.43 + 0.26 * grain - 0.196 * sin(a))
        tone = ink.lerp(amber, ease(1.07, 0.792, iris) * ease(0.41, 0.81, pupil))
        tone = tone.lerp(hue(0x0C070D), ease(0.99, 0.891, pupil))
        tone = tone.lerp(ebony, ease(0.481, 0.58, r))
        fold = ease(0.638, 0.828, r)
        tone = tone.lerp(bark.lerp(bronze, max(0, sin(a)) * 0.69), fold)
        light = 0.078 * ease(1.01, 0.511, iris) * ease(0.93, 1.11, pupil)
        return (
            p,
            dye(tone, 0.135 + 0.497 * fold, light, 0.355 - 0.218 * fold, fold),
            head,
            (0, 0),
        )

    elk.loft(24, 40, orbit)
    elk.egg(
        pos + normal * 0.050 + height * 0.036 - 0.018 * side,
        (0.011, 0.008, 0.008),
        dye(ivory, 0.18, 0.714),
        head,
        6,
        8,
        axes,
    )
    # Follow the brow with fine, swept guard hairs and short lashes.
    for j in range(9):
        u = (j - 4) * 0.137
        p = pos + side * (0.163 * u) + height * (0.061 - 0.034 * u * u) + normal * 0.026
        b = (
            p
            + side * (0.025 + 0.025 * u)
            + normal * (0.022 + 0.005 * cos(j))
            + height * (0.042 - 0.022 * u * u)
        )
        tuft(p, b, 0.006, height, ebony, head, -0.009)
    earBase = V((s * 0.237, 5.003, -2.661))
    ear = elk.bone(f"ear{s}", earBase, head)

    def pinna(t, a, s=s, ear=ear, earBase=earBase):
        u, v = cos(a), sin(a)
        width = 0.05 * (1 - t) + 0.009 + 0.16 * sin(pi * t) ** 0.708
        p = earBase + V(
            (
                s * (0.739 * t - 0.49 * width * u),
                0.596 * t + 0.806 * width * u,
                0.394 * t + 0.116 * sin(pi * t) + width * (0.311 * v - 0.674 * u * u),
            )
        )
        rim = ease(0.669, 0.92, abs(u))
        tone = ginger.lerp(ink, ease(0.764, 0.942, t))
        tone = tone.lerp(
            bone.lerp(russet, 0.337), ease(0.188, -0.136, v) * ease(0.027, 0.429, t)
        )
        return p, dye(tone.lerp(bronze, rim * 0.71), 0.648), ear, (0, 0)

    elk.loft(16, 16, pinna, max_stride=2)
    # The main beam sweeps back to balance the muzzle. The forward
    # guard and six swept tines branch from it at different angles.
    beam = [
        (0, 0.229, 5.069, -2.867),
        (0.14, 0.391, 5.63, -2.758),
        (0.36, 0.905, 5.863, -2.546),
        (0.58, 1.347, 5.912, -2.057),
        (0.78, 1.423, 6.224, -1.472),
        (1, 1.266, 6.611, -0.875),
    ]

    def boneCurve(t, beam=beam, s=s):
        x, y, z = spline(beam, t)
        return V((s * x, y, z))

    def horn(t, a):
        grain = 0.617 + 0.278 * cos(a * 7 + t * 4) + 0.093 * cos(a * 13)
        tone = bark.lerp(gold, grain * 0.61 + 0.31 * t).lerp(
            ivory, ease(0.723, 0.976, t)
        )
        # Striated light at the base of each tine. The band follows
        # the grain, flush with the surface even in a grazing pose.
        burnish = (0.5 + 0.5 * cos(a * 4.0 + t * 8.3)) ** 5 * ease(0.62, 0.18, t)
        return dye(
            tone.lerp(silk, 0.57 * burnish),
            0.604 - 0.19 * burnish,
            0.045 + 0.134 * burnish,
            0.382,
        )

    elk.filament(
        48,
        14,
        lambda t, boneCurve=boneCurve: (
            boneCurve(t),
            0.154 - 0.136 * t,
            0.137 - 0.119 * t,
        ),
        horn,
        rack,
        up=Z,
        max_stride=1.79,
    )
    for j, (t, x, y, z) in enumerate(
        [
            (0.171, 0.712, 5.87, -3.766),
            (0.263, 0.865, 6.381, -3.413),
            (0.411, 1.254, 6.822, -2.968),
            (0.517, 1.506, 6.988, -2.457),
            (0.638, 1.484, 6.912, -1.921),
            (0.751, 1.247, 6.924, -1.478),
            (0.863, 1.122, 6.821, -1.075),
        ]
    ):
        a = boneCurve(t)
        b = V((s * x, y, z))
        bias = V((s * 0.072, 0.047, -0.118 + 0.041 * j))

        def thorn(u, a=a, b=b, bias=bias, j=j):
            p = a.lerp(b, u) + bias * sin(pi * u) + Y * 0.047 * sin(pi * u * 2)
            r = (0.084 - 0.006 * j) * (1 - u) ** 0.677 + 0.009
            return p, r, r

        elk.filament(16, 10, thorn, horn, rack, up=X, max_stride=1.0)

# The elbow and stifle face opposite ways. A continuous sleeve crosses
# each rotating joint. Centre-line positions double as the solver's bind
# lengths. The two toes have a flat bearing surface at Y=0.
for i in range(4):
    s = 1 if i % 2 else -1
    front = i < 2
    sign = 1 if front else -1
    x = s * (0.493 if front else 0.447)
    z = -1.34 if front else 1.27
    pivot = V((x, 3.512 if front else 3.44, z))
    elbow = V((x, 2.157, z + sign * (0.384 if front else 0.512)))
    wrist = V((x, 1.14, z - sign * (0.077 if front else 0.311)))
    sole = V((x, 0.245, z))
    stem = f"leg{i}"
    bones = []
    for j, p in enumerate([pivot, elbow, wrist, sole]):
        parent = bones[-1] if bones else (0 if front else back)
        bones.append(elk.bone(stem + f".{j}", p, parent))

    def radius(t, front=front):
        w = [
            (0, 0.018),
            (0.062, 0.181),
            (0.151, 0.292),
            (0.218, 0.263),
            (0.291, 0.22),
            (0.366, 0.181),
            (0.511, 0.108),
            (0.613, 0.103),
            (0.663, 0.114),
            (0.791, 0.069),
            (0.894, 0.07),
            (0.955, 0.113),
            (1, 0.095),
        ]
        return spline(w, t)[0] * (1 if front else 1 + 0.177 * ease(0.552, 0.145, t))

    def shape(
        t, elbow=elbow, pivot=pivot, wrist=wrist, sole=sole, radius=radius, front=front
    ):
        j = min(2, int(t * 3))
        points = [pivot, elbow, wrist, sole]
        ctr = points[j].lerp(points[j + 1], t * 3 - j)
        w = radius(t)
        if not front:
            # Round the back of the thigh above the stifle while
            # keeping the same joint centres and bearing surfaces.
            haunch = ease(0, 0.143, t) * ease(0.356, 0.181, t)
            ctr.z += 0.108 * haunch
            girth = w * (1 + 0.654 * ease(0.427, 0.107, t))
            return ctr, girth, w * (1 - 0.11 * haunch)
        return ctr, w * (1 + 0.512 * ease(0.487, 0.05, t)), w

    # Rings at the bends are bisectors, so the end of one segment
    # never detaches when the hoof tucks under the chest.
    def leg(t, a, bones=bones, shape=shape, front=front):
        p, w, h = shape(t)
        v = shape(min(1, t + 0.0001))[0] - shape(max(0, t - 0.0001))[0]
        flat = X.cross(v).normalized()
        p += X * (h * cos(a)) + flat * (w * sin(a))
        band = ease(0.36, 0.72, t)
        sock = ease(0.682, 0.794, t) * ease(0.958, 0.836, t)
        shade = ginger.lerp(bark, band).lerp(silk, sock * 0.684)
        if front:
            shade = shade.lerp(navy, 0.651 * ease(0.406, 0.136, t))
        else:
            shade = shade.lerp(bronze, 0.31 * ease(0.414, 0.128, t))
        f = t * 3
        k = min(2, int(f))
        return (
            p,
            dye(shade, 0.688),
            skin(0 if front else back, bones[0], ease(0.012, 0.171, t))
            if t < 0.17
            else skin(bones[k], bones[k + 1], ease(0.715, 1, f - k)),
            (0, 0),
        )

    elk.loft(42, 16, leg)
    elk.coat()
    for side in (-1, 1):

        def toe(t, a, side=side, x=x, z=z, bones=bones):
            y = 0.303 * t
            r = 0.9 + 0.1 * sin(t * pi) - 0.68 * t**3
            u = cos(a)
            # Narrow at the heel, rounding out over the toe.
            p = V(
                (
                    x + side * (0.069 + 0.02 * sin(a)) + r * 0.072 * u,
                    y,
                    z - 0.052 + r * 0.197 * sin(a) + 0.075 * t,
                )
            )
            return (
                p,
                dye(ink.lerp(bark, ease(0.18, 0.94, t)), 0.447, 0, 0.194),
                bones[3],
                (0, 0),
            )

        elk.loft(8, 16, toe, max_stride=2)
        elk.egg(
            (x + side * 0.074, 0.313, z + 0.09),
            (0.038, 0.071, 0.059),
            dye(ink, 0.431),
            bones[3],
            6,
            8,
        )

# The mane grows between the upper chest and jaw. Place a second
# hinge below each neck joint in this span so the tips can hang
# down as the parent joints turn through a deep grazing pose.
comb = []
for i, parent in enumerate(collar[1:] + [head], 1):
    k = i / 4
    origin = nape(k) + V((0, -0.687, -0.726)) * ((0.679 - 0.324 * k) * 0.256)
    comb.append(elk.bone(f"mane.{i}", origin, parent))


def mane(a, b, side, width, phase, shade, k):
    axis = (b - a).normalized()
    across = side.cross(axis).normalized()
    out = axis.cross(across)
    for lock in range(4):
        spin = phase + lock * 2.39996
        s, c = sin(spin), cos(spin)
        size = width * (0.562 if not lock else 0.24 * (1 + 0.21 * c))
        fan = (across * c + out * s) * width * (0.16 if not lock else 0.837)
        reach = 0.982 + (0.052 if not lock else 0.124) * sin(1.77 * spin)
        colour = shade.lerp(dusk, 0.204 + 0.146 * c)
        glint = colour.lerp(ginger, 0.224 * (0.67 + 0.42 * s))

        def section(t, angle):
            tip = ease(0.48, 1, t)
            roll = 0.48 * s * t + 0.19 * sin(t * 4 + phase)
            x, y = cos(angle + roll), sin(angle + roll)
            # The curves share a bend near the root but separate as
            # the ends taper, retaining closed tips for the depth pass.
            bow = sin(t * pi)
            r = size * (0.31 + 0.69 * ease(0.03, 0.246, t))
            r *= 0.046 + 0.954 * (1 - t**1.61) ** 0.88
            p = a.lerp(b, reach * t) + fan * (0.41 + 0.779 * t)
            p += out * (0.061 * bow + 0.038 * sin(t * 5 + phase) * bow)
            p += across * (0.023 * sin(phase + 4 * t) * bow)
            p += across * (x * r) + out * (y * 0.57 * r)
            pigment = colour.lerp(glint, (0.72 + 0.23 * c * x) * (0.42 * t + 0.58 * tip))
            spring = 0.88 + 0.12 * ease(0.0, 1.0, t)
            links = chain(collar + [head], k)
            bend = [(j, w * (1 - spring)) for j, w in links]
            bend += [(j, w * spring) for j, w in chain(comb, (4 * k - 1) / 3)]
            return (
                p,
                dye(pigment, 0.729, 0, 0.086),
                bend,
                (0.724 + 0.203 * t, (cos(angle) + 1) / 2),
            )

        # Keep the last bend of each lock through both distance changes.
        # The longest strands protrude beyond their neighbours. Dropping
        # a side there can cut a gap in a moving silhouette.
        rings = 5 if lock else 6
        elk.loft(
            rings,
            rings,
            section,
            max_stride=2.5,
            tip_rings=1,
            keep_section=lock != 0 and reach >= 1,
        )


# Keep both ends clear of the chest and jaw throughout the stride.
for j in range(13):
    k = 0.311 + j * 0.041
    for i in range(-2, 3):
        a = 0.353 * i + 0.126 * sin(4.03 * j + i * 2.01)
        side = V((sin(a), -0.687 * cos(a), -0.726 * cos(a)))
        extent = 0.679 - 0.324 * k
        length = (0.281 + 0.439 * (1.0 - k) + 0.16 * sin(1.415 * j + 1.78 * i)) * (
            1.03 - 0.127 * abs(i)
        )
        p = nape(k) + side * extent * 0.245
        q = (
            nape(k)
            + side * extent * 1.206
            + V((sin(a) * 0.117, -length, 0.178 + 0.08 * cos(4.42 * j - i)))
        )
        mane(
            p,
            q,
            side,
            0.073 + 0.036 * (1 - k),
            0.985 * j + i,
            bark.lerp(navy, 0.61 + 0.268 * cos(3.71 * k + i)),
            k,
        )

first_pelt = elk.fuse()
# Paint along the whole new surface in bind coordinates. Diffusing
# marks per limb would still leave the old section boundaries visible.
for vertex in range(first_pelt, len(elk.points)):
    x, y, z = elk.points[vertex]
    mat, weights, uv = elk.labels[vertex]
    crest = y + 0.168 * abs(x) + 0.057 * sin(3.03 * z + 2.16 * y)
    curve = z - 0.284 * (y - 3.16) + 0.089 * cos(y * 5.61 + x * 3.91)
    top = ease(2.72, 3.914, crest)
    mantle = ease(-0.52, -1.927, curve)
    ruff = ease(3.658, 4.295, y)
    cream = ease(1.17, 1.916, z + 0.097 * cos(4.7 * y)) * ease(3.356, 2.57, crest)
    pale = ease(2.623, 1.986, y) * ease(0.68, 0.21, abs(x))
    base = ginger.lerp(bronze, 0.286 + 0.171 * cos(2.971 * z + 0.371 * y))
    base = base.lerp(silk, 0.55 * pale)
    base = base.lerp(bark, top * 0.798)
    shade = russet.lerp(navy, 0.53 + 0.414 * ruff)
    base = base.lerp(shade, mantle)
    base = base.lerp(bone, 0.668 * cream)
    base = mat[0].lerp(base, ease(1.25, 2.87, y) * ease(4.985, 4.281, y))
    elk.labels[vertex] = (dye(base, 0.738, 0, 0.108), weights, (0.487, uv[1]))
elk.write(Path(sys.argv[sys.argv.index("--") + 1]) / "tine.bin", far=(4.2, 0.126))
