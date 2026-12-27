"""Golden kestrel. Closed flight feathers, split primaries and a hooked bill."""

import sys
from math import cos, pi, sin
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from naturalist import Animal, V, X, Y, Z, dye, ease, hue, skin, spline

bird = Animal("pinion")
jet, onyx, slate, blue, rain, shell, snow = map(
    hue, (0x0D101C, 0x151C29, 0x34374A, 0x31516A, 0x617E8E, 0xEBD5A0, 0xFFF5D7)
)
umber, brass, gold, sun, russet, copper = map(
    hue, (0x673B22, 0xCC8632, 0xFBBF44, 0xFFEA79, 0x93451A, 0xFC7822)
)
head = bird.bone("cowl", V((0, 0.095, -1.19)))
tail = bird.bone("rudder", V((0, -0.019, 1.14)))

# One uninterrupted keel, from the cere to the rump. The throat and
# shoulder are differentiated in the tangential direction at each ring.
body = [
    (-2.422, 0.12, 0.11, 0.021),
    (-2.333, 0.156, 0.29, 0.262),
    (-2.115, 0.189, 0.445, 0.429),
    (-1.868, 0.182, 0.513, 0.489),
    (-1.615, 0.13, 0.478, 0.463),
    (-1.385, 0.059, 0.461, 0.452),
    (-0.956, -0.083, 0.572, 0.643),
    (-0.43, -0.122, 0.662, 0.782),
    (0.163, -0.158, 0.612, 0.743),
    (0.646, -0.131, 0.513, 0.561),
    (1.28, -0.063, 0.336, 0.337),
    (1.77, -0.084, 0.293, 0.213),
    (2.04, -0.054, 0.031, 0.052),
]


def mantle(t, a):
    z = body[0][0] + (body[-1][0] - body[0][0]) * t
    y, w, h = spline(body, z)
    q = sin(a)
    x = w * cos(a) * (1 - 0.083 * q)
    p = V((x, y + q * h, z))
    bib = ease(0.06, -0.324, q) * ease(1.776, 0.633, z)
    shoulder = ease(-1.614, -0.626, z)
    crown = ease(0.279, 0.677, q) * ease(-0.91, -1.547, z)
    tone = onyx.lerp(blue, shoulder * 0.51).lerp(shell, bib).lerp(brass, crown)
    socket = ease(0.276, 0.096, ((y + q * h - 0.247) ** 2 + (z + 2.14) ** 2) ** 0.5)
    p.x *= 1.0 - 0.103 * socket
    tone = tone.lerp(jet, 0.88 * socket)
    return p, dye(tone, 0.59, 0.0, 0.61), skin(head, 0, ease(-1.511, -0.938, z)), (0, 0)


bird.loft(92, 40, mantle, max_stride=2)


# A feather is a thin, arched, two-sided section. Camber coordinates
# measure distance down the rachis and across the vane. Adjacent vanes
# overlap at the base but the primary tips splay and twist separately.
def vane(
    base,
    tip,
    radius,
    rig,
    shades,
    *,
    arch=0,
    sickle=0,
    up=Y,
    roll=0,
    point=0.5,
    lean=0,
    segments=16,
    sides=8,
    stride=None,
    primary=False,
    shine=0,
):
    # One stable value per feather. The fragment shader treats this
    # channel as pore strength only on the skin, beak and eyes.
    variation = ((bird.shells * 137 + 43) % 251) / 250
    a, b = V(base), V(tip)
    d = (b - a).normalized()
    x = up.cross(d).normalized()
    y = d.cross(x).normalized()

    def vertex(t, v):
        f = sin(pi * t)
        rot = roll * t
        u = x * cos(rot) + y * sin(rot)
        n = y * cos(rot) - x * sin(rot)
        r = (
            radius
            * (0.036 + 0.964 * max(0.0, sin(pi * (t**0.844))) ** point)
            * (0.732 + 0.388 * ease(0, 0.521, t))
        )
        # Preserve both faces of a quill end after 16-bit position
        # quantisation over the complete sixteen-metre wingspan.
        r = max(r, 0.0092)
        q = cos(v)
        u1 = q * (1 + lean * q)
        p = a.lerp(b, t) + x * (f * sickle) + y * (arch * f)
        p += u * (r * u1) + n * (r * (0.113 * sin(v) - (0.064 + 0.091 * f) * q * q))
        color = shades(t, q) if callable(shades) else shades
        # Keep the pearl highlight on the shaft. At a grazing angle the
        # thin rolled edges would otherwise read as bright outlines.
        silk = (0.508 if primary else 0.384) - 0.264 * q * q
        return (
            p,
            dye(color, 0.61, shine, silk, variation),
            rig(t) if callable(rig) else rig,
            (0.062 + 0.938 * t, 0.5 + 0.5 * q),
        )

    bird.loft(
        segments,
        sides,
        vertex,
        max_stride=stride,
        tip_rings=5 if primary else 3 if stride else 0,
        keep_section=primary,
    )


# Keep the cutting edge of the upper mandible hooked down over the
# smaller lower one. The nostril and iris are visible in profile.
bill = [
    (0, -2.157, 0.109, 0.273, 0.221),
    (0.34, -2.538, 0.132, 0.225, 0.166),
    (0.63, -2.69, 0.102, 0.125, 0.115),
    (0.86, -2.763, -0.037, 0.071, 0.066),
    (1, -2.75, -0.179, 0.009, 0.011),
]


def beak(t, a):
    z, y, w, h = spline(bill, t)
    bend = ease(0.487, 0.938, t) * 1.51
    p = V((cos(a) * w, y + sin(a) * cos(bend) * h, z - sin(a) * sin(bend) * h))
    base = gold.lerp(umber, ease(0.61, -0.81, sin(a)) * 0.744)
    tint = base.lerp(onyx, ease(0.23, 0.682, t))
    # Paired nasal fossae are depressions in the upper mandible,
    # following the taper of the cere even in an end-on view.
    fossa = ((t - 0.274) / 0.045) ** 2 + (
        (sin(a) - 0.416 - 0.64 * (t - 0.274)) / 0.176
    ) ** 2
    cavity = ease(1.52, 0.16, fossa)
    p.x *= 1.0 - 0.125 * cavity
    p.y -= 0.013 * cavity
    return (
        p,
        dye(
            tint.lerp(jet, cavity),
            0.34 + 0.43 * cavity,
            0.017,
            0.38 * (1 - cavity),
            0.34,
        ),
        head,
        (0, 0),
    )


bird.loft(58, 48, beak, max_stride=2)
bird.filament(
    16,
    16,
    lambda t: (
        V((0, 0.017 - 0.047 * sin(t * 2.31), -2.156 - 0.533 * t)),
        0.25 - 0.182 * t,
        0.077 - 0.061 * t,
    ),
    dye(jet, 0.389, 0, 0.291, 0.193),
    head,
)

for side in (-1, 1):

    def sidepoint(x, y, z, s=side):
        return V((s * x, y, z))

    # Recess the globe under the layered brow feathers.
    N = sidepoint(0.821, 0.026, -0.569).normalized()
    eye = sidepoint(0.379, 0.249, -2.145)
    axes = (Y.cross(N).normalized(), Y, N)
    for h, r, w, paint in [
        (-0.047, 0.174, 0.102, dye(jet, 0.716, 0, 0.16, 0.3)),
        (0.006, 0.123, 0.057, dye(umber, 0.696, 0, 0.16, 0.083)),
        (0.009, 0.110, 0.069, dye(0x11121A, 0.237, 0, 0.186, 0)),
        (0.024, 0.092, 0.058, dye(brass, 0.339, 0.117, 0.161, 0.096)),
        (0.049, 0.081, 0.035, dye(0xF1A21A, 0.288, 0.252, 0.333, 0.132)),
        (0.064, 0.058, 0.024, dye(0x020813, 0.167, 0, 0.26, 0)),
    ]:
        bird.egg(eye + N * h, (r, r * 0.942, w), paint, head, 12, 24, axes)
    bird.egg(
        eye + N * 0.086 + Y * 0.025 - Z * 0.013,
        (0.009, 0.011, 0.008),
        dye(snow, 0.126, 1),
        head,
        6,
        10,
    )
    for k in range(4):
        start = sidepoint(0.153 - 0.017 * k, 0.256 + 0.028 * k, -2.36 + 0.018 * k)
        end = sidepoint(0.556 - 0.019 * k, 0.432 + 0.034 * k, -1.48 - 0.046 * k)
        vane(
            start,
            end,
            0.06 + 0.007 * k,
            head,
            umber.lerp(gold, k * 0.24),
            arch=0.164 - k * 0.015,
            sickle=-side * 0.011,
            point=0.592,
            up=sidepoint(0.934, 0.353, 0),
            segments=22,
            sides=12,
        )

    def lid(t, sign, s=side, eye=eye, N=N):
        p = eye + V((s * 0.569, 0.0, 0.821)) * (0.308 * t - 0.148)
        bulge = sin(pi * t)
        p += N * (0.011 + 0.057 * bulge - 0.027 * (1.0 - t))
        p += Y * ((0.053 + 0.016 * sign) * t - 0.046 + sign * (0.021 + 0.051 * bulge))
        return p, 0.003 + 0.019 * bulge, 0.007 + 0.013 * bulge

    for k in [-1, 1]:
        bird.filament(
            20,
            10,
            lambda t, k=k, lid=lid: lid(t, k),
            dye(0x17101A, 0.555, 0, 0.127, 0.44),
            head,
        )
    # Overlap the brow at its inner end with fine, ochre crown
    # feathers. Their roots are sunk into the continuous skull.
    for j in range(8):
        a = (j + 0.5) * 0.131
        u = sidepoint(sin(a), cos(a), 0)
        vane(
            sidepoint(0.127 * sin(a), 0.153 + 0.123 * cos(a), -2.401 + 0.034 * j),
            sidepoint(
                0.552 * sin(a), 0.19 + 0.529 * cos(a), -1.821 + 0.227 * sin(2.74 * a)
            ),
            0.069,
            head,
            brass.lerp(gold, 0.254 + 0.192 * cos(j * 2.32)),
            up=u,
            arch=0.157,
            point=0.67,
            segments=16,
        )
    # Crown lances and a pale moustache around the dark cheek.
    for j in range(5):
        a = (j + 0.5) * 0.241
        dx, dy = 0.441 * sin(a), 0.462 * cos(a)
        vane(
            sidepoint(dx * 0.733, 0.143 + dy * 0.79, -2.162),
            sidepoint(dx * 1.6, 0.135 + dy * 1.29, -0.882 - 0.132 * j),
            0.123,
            head,
            gold.lerp(umber, j * 0.123),
            up=sidepoint(sin(a), cos(a), 0),
            arch=0.187,
            point=0.644,
        )
    for j in range(4):
        vane(
            sidepoint(0.312, 0.141 - 0.066 * j, -2.184),
            sidepoint(0.506, 0.031 - 0.068 * j, -1.19 - 0.142 * j),
            0.093,
            head,
            shell if j < 2 else snow,
            up=side * X,
            arch=0.07,
            sickle=side * 0.054,
            point=0.695,
        )
    for j in range(4):
        vane(
            sidepoint(0.369, 0.197 - 0.043 * j, -2.084),
            sidepoint(0.54, 0.173 - 0.044 * j, -1.235 - 0.087 * j),
            0.074,
            head,
            slate.lerp(onyx, 0.198 * j),
            up=side * X,
            arch=0.105,
            point=0.713,
        )

# Contour feathers along the back, a paired row of pale chevrons
# below the breast and tucked legs with the talons drawn up in flight.
for s in (-1, 1):
    for i in range(5):
        a = (i + 0.33) * 0.279
        up = V((s * sin(a), cos(a), 0))
        for j in range(4):
            z = -1.413 + j * 0.539 + 0.123 * i
            r = 0.517 + 0.132 * cos(z * 2)
            base = up * (r - 0.243) + Z * z
            point = (
                up * (0.656 + 0.024 * i - 0.151 * (z + 0.526) ** 2)
                + Z * (z + 0.926)
                - Y * 0.141
            )
            vane(
                base,
                point,
                0.167,
                0,
                slate.lerp(blue, i * 0.173).lerp(brass, 0.56 if j == 0 else 0.163),
                up=up,
                arch=0.173,
                segments=10,
            )
    for j in range(9):
        for i in range(6):
            a = (i + 0.44 + 0.081 * sin(j * 3.24)) * 0.213
            up = V((s * sin(a), -cos(a), 0))
            z = -1.406 + j * 0.268 + 0.139 * sin(2.34 * a) - 0.085 * (i % 2)
            y, w, h = spline(body, z)
            r = V((w * up.x * (1.0 - 0.083 * up.y), y + h * up.y, z))
            b = z + 0.441 + 0.083 * cos(4.7 * j + 1.173 * i)
            y, w, h = spline(body, b)
            p = V((w * up.x * (1.0 - 0.083 * up.y), y + h * up.y, b))
            shade = shell.lerp(umber, 0.071 + 0.28 * ease(-1.7, 0.92, z))
            vane(
                r - up * 0.113,
                p + up * 0.041,
                0.11,
                0,
                shade,
                up=up,
                arch=0.081,
                point=0.52,
                segments=8,
            )
    bird.egg((s * 0.276, -0.371, 0.8), (0.224, 0.286, 0.478), dye(slate), 0)
    bird.filament(
        10,
        10,
        lambda t, s=s: (
            V((s * (0.29 - 0.079 * t), -0.541 + 0.168 * t, 0.849 + 0.732 * t)),
            0.105 - 0.033 * t,
            0.119 - 0.047 * t,
        ),
        dye(brass),
        0,
    )
    for j in range(-1, 2):
        bird.filament(
            12,
            8,
            lambda t, s=s, j=j: (
                V(
                    (
                        s * (0.212 + j * 0.082 * t),
                        -0.388 + 0.084 * t - 0.127 * sin(t * pi),
                        1.512 + 0.217 * sin(t * 2.318),
                    )
                ),
                0.052 - 0.048 * t * t,
                0.05 - 0.046 * t * t,
            ),
            lambda t, a: dye(gold.lerp(jet, ease(0.2, 0.44, t)), 0.375),
            0,
        )


def band(t, q):
    shade = blue.lerp(slate, 0.4 + 0.386 * cos(pi * 1.5 * t))
    shade = shade.lerp(onyx, ease(0.38, 0.61, t))
    shade = shade.lerp(gold, ease(0.6, 0.718, t) * ease(0.92, 0.798, t))
    return shade.lerp(shell, ease(0.918, 0.995, t))


# A central pair projects past the rest of the fan.
for i in range(-6, 7):
    s = i / 6
    p = V((s * 0.244, 0.023 - 0.079 * s * s, 1.114))
    end = V((1.337 * s, 0.164 - 0.187 * s * s, 4.152 - 0.911 * abs(s) ** 0.711))
    j = bird.bone(f"steer{i}", p, tail)
    vane(
        p,
        end,
        0.221,
        j,
        band,
        arch=0.128,
        lean=-0.154 * s,
        roll=-0.217 * s,
        segments=24,
        sides=12,
        stride=2,
    )
    vane(
        p + Y * 0.021 - Z * 0.166,
        V((s * 0.821, 0.129 - 0.087 * s * s, 2.471 - 0.248 * s * s)),
        0.184,
        tail,
        brass if abs(i) == 5 else blue,
        arch=0.214,
        point=0.68,
    )

# Leading-edge sections (station, height, fore, aft, thickness).
spar = [
    (0.236, 0.071, -1.084, 1.284, 0.393),
    (0.819, 0.113, -1.084, 1.181, 0.344),
    (1.578, 0.168, -0.857, 1.023, 0.279),
    (2.066, 0.168, -0.752, 0.991, 0.232),
    (2.919, 0.207, -1.028, 0.726, 0.211),
    (3.591, 0.242, -1.218, 0.632, 0.202),
    (4.264, 0.251, -1.182, 0.624, 0.179),
    (5.111, 0.288, -0.906, 0.628, 0.124),
    (5.533, 0.318, -0.721, 0.363, 0.097),
    (5.868, 0.334, -0.333, -0.114, 0.031),
]

# Tips are staggered in all three axes. The dorsal side of each hand
# carries a line of short coverts over the roots of the flight feathers.
tips = [
    (7.131, 0.463, -1.288),
    (7.691, 0.571, -1.056),
    (7.986, 0.681, -0.632),
    (7.937, 0.736, -0.063),
    (7.767, 0.696, 0.518),
    (7.458, 0.597, 1.106),
    (7.011, 0.531, 1.573),
    (6.543, 0.421, 1.87),
    (6.169, 0.368, 2.039),
    (5.788, 0.286, 2.101),
    (5.328, 0.221, 2.201),
]


# Share the cambered cross section between the wing and the coverts.
# Apply the offset before rounding the vertex to a Blender vector.
def wing_skin(s, x, q, w, up=0, aft=0):
    y, lo, hi, h = spline(spar, x)
    return V(
        (
            x * s,
            y + h * (w * (1.19 - 0.678 * q) + 0.291 - 0.549 * q * q) + up,
            lo * (1 - q) + hi * q + aft,
        )
    )


def wing(s):
    pitch = [0.426, 1.964, 3.554, 4.874]
    joints = []
    for i, x in enumerate(pitch):
        y, lo, hi, h = spline(spar, x)
        p = V((x * s, y, lo * 0.658 + hi * 0.342))
        joints.append(bird.bone(f"arm{s}.{i}", p, joints[-1] if i else 0))

    def attach(x):
        if x < 0.603:
            return skin(0, joints[0], ease(0.273, 0.603, x))
        for j in range(1, 4):
            if x < pitch[j] + 0.493:
                return skin(
                    joints[j - 1],
                    joints[j],
                    ease(pitch[j] - 0.601, pitch[j] + 0.493, x),
                )
        return joints[-1]

    def plane(t, a):
        x = 0.236 + 5.632 * t
        q = 0.5 + 0.5 * cos(a)
        w = sin(a)
        p = wing_skin(s, x, q, w)
        cover = ease(0.532, 0.297, q) * ease(0.682, 2.473, x)
        tone = (
            (slate if w > 0 else shell)
            .lerp(brass, cover)
            .lerp(gold, 0.838 * ease(0.176, 0.041, q))
        )
        return p, dye(tone, 0.652, 0.031, 0.713), attach(x), (0, 0)

    bird.loft(56, 24, plane, max_stride=2)

    for i, (ex, ey, ez) in enumerate(tips):
        f = i / 10
        u = 5.174 - 0.713 * f
        base = V((s * u, 0.308 - 0.059 * f, -0.733 + 1.01 * f))
        pivot = base.lerp(V((s * ex, ey, ez)), 0.31)
        joint = bird.bone(f"quill{s}.{i}", pivot, joints[3])

        def rig(t, u=u, joint=joint):
            blend = ease(0.151, 0.657, t)
            return [(b, w * (1 - blend)) for b, w in attach(u)] + [(joint, blend)]

        def paint(t, q, i=i):
            veil = 0.35 + 0.26 * s * q + 0.22 * cos(4 * t)
            color = onyx.lerp(blue, veil)
            arch = cos(1.19 * q) * 0.041
            k = t + arch + 0.016 * i
            shine = ease(0.46, 0.689, k) * ease(0.884, 0.828, k)
            outer = gold.lerp(brass, 0.31 - 0.27 * q * s)
            edge = ease(0.961, 0.989, t)
            return color.lerp(outer, shine).lerp(shell, edge * 0.946)

        vane(
            base,
            (s * ex, ey, ez),
            0.195 + 0.143 * f,
            rig,
            paint,
            sickle=s * (0.235 - 0.17 * f),
            arch=0.124 - 0.259 * f,
            lean=-s * 0.242,
            roll=s * (0.219 - 0.327 * f),
            point=0.737 - 0.326 * f,
            segments=24,
            sides=12,
            stride=2,
            primary=True,
        )
    for i in range(17):
        f = i / 16
        x = 0.542 + 3.781 * f
        y, lo, hi, h = spline(spar, x)
        a = V((s * x, y - 0.035, hi - 0.798))
        b = V(
            (
                s * (0.728 + 4.31 * f),
                0.112 - 0.188 * sin(f * 3.69),
                1.776 + 0.628 * sin(f * 2.519),
            )
        )

        def paint(t, q, i=i):
            k = t - 0.068 * s * q + 0.018 * sin(i * 0.516)
            tone = blue.lerp(onyx, ease(0.36, 0.79, k))
            return tone.lerp(gold, ease(0.546, 0.714, k) * ease(0.861, 0.74, k)).lerp(
                shell, ease(0.914, 1, t)
            )

        vane(
            a,
            b,
            0.247,
            attach(x),
            paint,
            arch=0.121,
            roll=s * 0.204,
            sickle=-s * 0.093,
            lean=0.114 * s,
            point=0.445,
            segments=16,
            sides=8,
            stride=2,
        )

    for j in range(3):
        for i in range(18):
            f = i / 17
            x = 0.649 + 4.42 * f
            y, lo, hi, h = spline(spar, x)
            short = j == 2
            under = j == 0
            z = lo + (0.095 if short else 0.274) * (hi - lo)
            depth = (0.741 if short else 1.223) + 0.587 * sin(f * 2.803)
            rake = 0.106 + 0.74 * f * f
            a = V((s * x, y + (-0.674 if under else 0.678) * h, z))
            b = V(
                (
                    s * (x + rake),
                    y + h * (-0.769 if under else (0.802 if short else 0.264)),
                    z + depth * (0.904 if under else 1),
                )
            )

            def cover(t, q, i=i, f=f, under=under, short=short):
                high = gold.lerp(sun, 0.321).lerp(brass, 0.771 * f)
                dark = slate.lerp(blue, 0.413 + 0.329 * sin((i + 0.66) * 0.276))
                shade = shell if under else high if short else dark
                return shade.lerp(
                    umber if short else shell, ease(0.787, 0.961, t) * 0.651
                )

            vane(
                a,
                b,
                0.226,
                attach(x),
                cover,
                arch=h * (-0.681 if under else 0.816),
                sickle=-s * 0.102,
                roll=s * 0.175,
                point=0.692,
                segments=10,
                sides=8,
            )
    for i in range(4):
        vane(
            (s * (3.17 + 0.134 * i), 0.31, -1.117),
            (s * (4.29 + i * 0.164), 0.51 - 0.019 * i, -1.301 + 0.182 * i),
            0.124,
            joints[2],
            onyx.lerp(gold, i * 0.268),
            arch=0.119,
            roll=s * 0.163,
        )

    return attach


# The marginal coverts continue around the rounded leading edge. Each
# vertex follows the same spar stations and skin weights as the wing
# underneath, including the bend through the wrist. The first ring
# sits inside the wing. A narrow rolled lip stands out on the next.
def marginal(s, attach):
    for under in (False, True):
        for i in range(14):
            f = i / 13
            shaft = 0.601 + f * 4.259 + 0.055 * under
            seed = ((bird.shells * 137 + 43) % 251) / 250
            spread = (0.218 - 0.021 * f * f) * (0.95 + 0.068 * sin(i * 1.76))
            sweep = 0.095 + 0.094 * f * f + 0.056 * sin(i * 1.93 + under)
            reach = (1.393 if under else 1.23) * (
                1.0 + 0.064 * cos(i * 2.3) + 0.027 * sin(i * 1.351)
            )

            def fold(t, angle):
                side = cos(angle)
                width = 0.056 + 0.944 * sin(pi * t) ** 0.629
                x = shaft + sweep * (t**1.254) + spread * side * width
                arc = -0.113 + reach * t - 0.022 * width * side * side
                q = 0.5 - 0.5 * cos(arc)
                sign = -1 if under else 1
                w = sign * sin(arc)
                lift = (
                    0.004
                    + 0.036 * sin(2.342 * t)
                    - (0.033 + 0.042 * (1 - ease(0.65, 1.21, shaft))) * (1 - ease(0, 0.26, t))
                    - 0.018 * width * side * side
                    + (0.004 + 0.008 * width) * sin(angle)
                )
                p = wing_skin(s, x, q, w, up=lift * w, aft=-lift * cos(arc))
                root = brass.lerp(gold, 0.257 + 0.482 * seed)
                tone = root.lerp(shell if under else sun, t * (0.789 if under else 0.537))
                tone = tone.lerp(umber, 0.14 * side**2 + 0.16 * ease(0.75, 1, t))
                if not under:
                    tone = tone.lerp(slate, 0.55 * ease(0.57, 0.96, t) * (0.763 + 0.237 * seed))
                silk = 0.384 - 0.264 * side * side
                return (
                    p,
                    dye(tone, 0.61, 0.018, silk, seed),
                    attach(x),
                    (0.062 + 0.938 * t, 0.5 + 0.5 * side),
                )

            bird.loft(4, 8, fold, max_stride=2)


# Build the original shells first so their per-feather markings stay put.
attachment = [(s, wing(s)) for s in (-1, 1)]
for s, attach in attachment:
    marginal(s, attach)

bird.write(Path(sys.argv[sys.argv.index("--") + 1]) / "pinion.bin", far=(4, 0.144))
