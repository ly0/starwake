"""Starwake's working fleet. X points forward, Y is dorsal, Z is starboard.
All hull lines, lamps and machining are authored at ship scale in Blender.
"""

from math import sin, cos, pi, tau

from citadelworks import Foundry, sided
from collectors import canopy, centrifuge
from streamform import X, Y, Z, V, loft, halo, tube, aperture

FINISH = [
    (0x101624, 0x332B2D, 0x705F51, 0xA74D2B, 0xE5C388, 0xE59548, 0xFFBA63, 0x94F6FC),
    (0x0F1726, 0x182744, 0x436077, 0x5384B0, 0xD7F2FB, 0x54BDC6, 0xFFC078, 0xA4FAFF),
    (0x180F1A, 0x302428, 0x6B5449, 0xC8A268, 0xFFF3C8, 0xE19336, 0xFFD184, 0x6AEBFF),
    (0x130F1B, 0x2B2124, 0x5F514B, 0x9F4836, 0xD5A26D, 0xEB6B36, 0xFFB855, 0x7BE6FF),
    (0x0C1622, 0x16333A, 0x315E60, 0x589082, 0xDBDEAE, 0xC6975F, 0xFFD675, 0x58FFCA),
    (0x0A1124, 0x1E2D49, 0x4D667B, 0x647D9F, 0xDBE5E7, 0x578CC0, 0xFFAC47, 0x6CD6FF),
]


class Mill(Foundry):
    """Tessellate by visible size. Keep the section datum and nozzle mouths
    identical in both meshes, and simplify areas hidden by the rotor shoes."""

    def leaf(self, s, mat, start, end, a, b, r=1.058, base=0.99, n=10, m=4, edge=0.026, **opts):
        if not self.low:
            n = max(1, round(n * 0.74))
            m = max(1, round(m * 0.72))
        return super().leaf(s, mat, start, end, a, b, r, base, n, m, edge, **opts)

    def engine(self, x, y, z, r, reach=2.8, cone=1.0, drift=(0, 0), colour=None):
        if not self.low and r >= 0.27:
            return super().engine(x, y, z, r, reach, cone, drift, colour)
        if self.low:
            import foundry

            foundry.drives.append((x - 0.015 * r, y, z, r))
            self.light.barrel(self.ion, (y, z), x + 0.04 * r, x + 0.152 * r, r * 0.016, r * 0.65, n=8)
            self.motor.barrel(self.iron, (y, z), x, x + 0.252 * r, r * 0.641, r * 0.831, n=8)
        else:
            self.bell(x, y, z, r, petals=9)
        cone = self.form(
            [
                (x + r * 0.11, y, z, r * 0.8, r * 0.8),
                (x + r * 1.05, y, z, r * 1.04, r),
                (x + reach * 0.72, y + drift[0] * 0.79, z + drift[1] * 0.794, r * 1.153, r),
                (x + reach, y + drift[0], z + drift[1], r * 0.63 * cone, r * 0.64 * cone),
            ],
            self.slate if self.low else self.iron,
            0.848,
            n=14,
            m=17,
        )
        if not self.low:
            for i in range(4):
                self.leaf(
                    cone,
                    colour or self.base,
                    0.361,
                    0.927,
                    i * pi / 2 + 0.04,
                    (i + 1) * pi / 2 - 0.12,
                    1.073,
                    0.984,
                    11,
                    6,
                    skew=-0.042,
                )
        return cone


def annulus(d, p, u, v, r, w, depth, count, tint, phase=0):
    """Fixed outer ring of a vacuum vessel, including radial compression shoes."""
    p = V(p)
    wv = u.cross(v)
    axes = (u, v)
    halo(d.frames, d.deep, p, axes, r, (w, depth), n=35 if d.low else 110, m=6 if d.low else 12, e=0.5)
    if not d.low:
        for sign in (-1, 1):
            for j in (0, 1, 2):
                halo(
                    d.grille,
                    (d.base, d.slate, d.lip)[j],
                    p + wv * depth * sign * 0.944,
                    axes,
                    r + w * (-0.64 + j * 0.476),
                    (0.115 * w, 0.194 * depth),
                    n=87,
                    m=5,
                    e=0.689,
                )
            halo(
                d.light,
                tint,
                p + wv * depth * sign * 1.09,
                axes,
                r - 0.642 * w,
                (0.039 * w, 0.068 * depth),
                n=86,
                m=4,
                e=0.581,
            )
    step = tau / count
    for j in range(count):
        a = phase + j * step
        hue = d.pale if j % 4 == 0 else d.slate if j % 4 == 1 else d.base
        halo(
            d.shroud,
            hue,
            p,
            axes,
            r + w * 0.31,
            (w * 0.941, depth * 1.207),
            a,
            step * 0.641,
            n=2 if d.low else 6,
            m=4 if d.low else 8,
            e=0.502,
        )
        if d.low:
            continue
        halo(
            d.frames, d.lip, p, axes, r, (w * 1.017, depth * 1.317), a + 0.103 * step, step * 0.085, n=2, m=6, e=0.613
        )
        for sign in (-1, 1):
            halo(
                d.light,
                d.ice if j % 3 else d.warm,
                p + wv * depth * sign * 1.21,
                axes,
                r + w * 0.092,
                (w * 0.131, depth * 0.049),
                a + 0.289 * step,
                step * 0.203,
                n=3,
                m=4,
            )
            for k in range(4):
                phi = a + step * (0.698 + 0.08 * k)
                t = u * cos(phi) + v * sin(phi)
                d.frames.beam(
                    d.lip if k == 1 else d.slate,
                    p + t * (r - 0.58 * w) + wv * sign * depth * 1.066,
                    p + t * (r + 1.383 * w) + wv * sign * depth * 0.582,
                    w * 0.115,
                )


def radiant(d, p, r, axes, tint, brightness):
    """An exposed incandescent pellet under a set of poloidal windings."""
    u, v = axes
    w = u.cross(v)
    coords = [(sin(a) * r, 0, 0, cos(a) * r, cos(a) * r) for a in ((i - 9) * 1.725 / 10 for i in range(19))]
    orb = d.form(coords, tint, 1.0, (w, u, v), p, 30, 41, d.light)
    for j in range(9 if not d.low else 4):
        a = j * tau / (9 if not d.low else 4)
        t = u * cos(a) + v * sin(a)
        halo(
            d.frames,
            d.iron,
            p,
            (t, w),
            r * 1.078,
            (0.061 * r, 0.094 * r),
            -1.12,
            2.24,
            n=6 if d.low else 23,
            m=4 if d.low else 8,
        )
        if d.low:
            continue
        phi = j * tau / 9

        def field(t):
            a = phi + 0.781 * sin(3 * t) + 0.71 * t
            return orb.point(0.016 + 0.97 * t, a, 1.006)

        tube(d.light, brightness, field, 0.017 * r, 31, 5, u)
        for side in (-1, 1):
            halo(
                d.light,
                d.warm,
                p + w * r * side * 0.932,
                (u, v),
                0.424 * r,
                (0.039 * r, 0.081 * r),
                phi,
                0.482,
                n=5,
                m=6,
            )
            halo(
                d.plate,
                d.lip,
                p + w * r * side * 0.863,
                (u, v),
                0.551 * r,
                (0.107 * r, 0.101 * r),
                phi,
                0.52,
                n=5,
                m=6,
                e=0.69,
            )
    for side in (-1, 1):
        halo(
            d.light,
            brightness,
            p + w * r * side * 0.987,
            (u, v),
            0.166 * r,
            (0.162 * r, 0.049 * r),
            n=10 if d.low else 32,
            m=6,
        )


def cathedral(d):
    """CI-11 太阳熔炉. Two vaulted spines span a side-on magnetic crucible."""
    sun = V((-0.612, 0, 0))
    radiant(d, sun, 0.536, (X, Y), 0xFF761B, 0xFFF4B5)
    orbit = centrifuge(d, sun, (X, Y * cos(0.683) + Z * sin(0.683)), 0.812, -8, 0xFF9521, "Ecliptic", 9, 0.075)
    orbit["reactor"] = 0.536
    centrifuge(d, sun, (X, Y * cos(0.227) - Z * sin(0.227)), 1.087, 16, 0xFFC15A, "Equator", 13, 0.079, 0.122)
    annulus(d, sun, X, Y, 1.386, 0.127, 0.194, 16, 0xFF9F31, 0.081)
    # Narrow throats stay clear of both moving field rings.
    fuselage = d.carapace(
        [
            (-4.439, 0.063, 0, 0.491, 0.611),
            (-4.074, 0.097, 0, 0.737, 0.948),
            (-3.715, 0.061, 0, 1.119, 1.077),
            (-3.016, -0.116, 0, 1.356, 1.026),
            (-2.584, -0.134, 0, 1.292, 0.899),
            (-2.186, -0.057, 0, 0.941, 0.721),
            (-1.947, -0.033, 0, 0.422, 0.522),
        ],
        e=0.82,
        plates=6,
        split=0.938,
        skew=-0.072,
    )
    for side in (-1, 1):
        d.locks(fuselage, 0.251, 0.725, 3, 0.123, 0.144, 0.248, side * 1.56, level=1.16)
        for height in (-1, 1):
            d.engine(-4.793, height * 0.516, side * 0.606, 0.417, 2.311, drift=(0.093 * height, -0.126 * side))
        d.engine(-4.998, side * 0.786, 0, 0.314, 2.043, drift=(side * 0.224, 0), colour=d.lip)
        d.prow(
            [
                (-4.419, 0.041, side * 1.138, 0.298, 0.063),
                (-3.863, 0.085, side * 1.184, 0.551, 0.225),
                (-3.263, 0.246, side * 1.184, 0.414, 0.268),
                (-2.702, 0.473, side * 1.047, 0.331, 0.164),
                (-1.916, 0.823, side * 0.644, 0.037, 0.048),
            ],
            edge=d.pale,
            twist=0.262,
            width=0.413,
        )
        d.neck((-3.131, 0.337, side * 1.153), (-1.163, 1.443, side * 0.272), 0.087, 0.133, cross=Z, ribs=13)
        d.neck((-3.151, -0.751, side * 0.741), (-1.071, -1.526, side * 0.277), 0.091, 0.141, cross=Z, ribs=16)
        shell = d.form(
            [
                (-3.312, 0.851 * side, 0, 0.38, 0.774),
                (-2.611, 1.211 * side, 0, 0.413, 0.652),
                (-1.684, 1.529 * side, 0, 0.348, 0.644),
                (-0.485, 1.712 * side, 0, 0.204, 0.513),
                (0.515, 1.418 * side, 0, 0.27, 0.474),
                (1.234, 0.826 * side, 0, 0.371, 0.413),
                (1.637, 0.43 * side, 0, 0.145, 0.264),
            ],
            d.iron,
            0.699,
            n=47,
            m=22,
        )
        for s in (-1, 1):
            for j in range(6):
                lo = 0.071 + 0.138 * j
                a = (0.031, 1.411) if side > 0 else (1.756, 3.116)
                d.leaf(
                    shell,
                    d.pale if j in (1, 2, 4) else d.base,
                    lo,
                    lo + 0.14,
                    *sided(s, *a),
                    1.11,
                    0.993,
                    n=9,
                    m=8,
                    skew=-0.039 * s,
                    arch=0.062
                )
                if d.low:
                    continue
                d.leaf(
                    shell,
                    d.lip,
                    lo + 0.021,
                    lo + 0.04,
                    *sided(s, *a),
                    1.163,
                    1.054,
                    n=4,
                    m=7,
                    skew=-0.038 * s,
                    arch=0.062
                )
            d.panes(shell, s * pi * 0.5, 0.083, 0.112, 0.932, 86, 1.116)
            for k in range(3):
                angle = s * (0.72 if side > 0 else 2.433) + s * 0.228 * k
                d.wire(lambda t: shell.point(0.027 + t * 0.939, angle, 1.125), d.lip, 0.014, steps=36)
            d.wire(lambda t: shell.point(0.1 + t * 0.86, s * 1.832, 1.13), d.ice, 0.009, steps=34, lit=True)
        d.engine(-4.298, -0.326, side * 1.143, 0.225, 1.672, drift=(-0.29, -0.29 * side))
    d.bridgehouse((-2.291, 1.459, 0), 0.844, 0.64)
    d.bridgehouse((-2.807, 1.361, 0), 0.569, 0.34)
    d.carapace(
        [
            (0.68, 0, 0, 0.552, 0.332),
            (0.907, 0, 0, 0.856, 0.631),
            (1.461, 0, 0, 0.992, 0.954),
            (1.884, 0.008, 0, 0.939, 0.993),
            (2.307, 0.031, 0, 0.846, 0.853),
            (3.138, 0.098, 0, 0.842, 0.742),
            (4.119, 0.118, 0, 0.489, 0.438),
            (4.843, 0.137, 0, 0.171, 0.186),
            (5.007, 0.08, 0, 0.047, 0.054),
        ],
        e=0.977,
        plates=6,
        split=0.742,
        skew=0.044,
        twist=0.115,
    )
    annulus(d, V((1.683, 0, 0)), Y, Z, 1.037, 0.139, 0.152, 18, d.ice)
    d.induction(2.726, 0.038, 0, 0.839, sections=12, depth=0.121)
    for side in (-1, 1):
        d.prow(
            [
                (2.824, -0.322 * side, 0.0, 0.215, 0.217),
                (3.472, -0.433 * side, 0, 0.278, 0.307),
                (4.108, -0.346 * side, 0, 0.266, 0.311),
                (4.746, -0.217 * side, 0, 0.052, 0.051),
            ],
            edge=d.pale,
            sweep=0.069,
        )
    canopy(d, 6, 1.994, 1.509, (2.621, 2.347), 0.556, 0.273, (73, 64), "sol", 0xFF922A, phase=0.09)


def spine(d, center, r, depth, tint, sections=12, rails=9, axes=(Y, Z)):
    """Cooled longitudinal trunk, fixed and recessed inside both flywheels."""
    u, v = axes
    t = u.cross(v).normalized()
    p = V(center)
    half = depth * 0.5
    skin = d.form(
        [
            (l * half, 0, 0, m * r, m * r)
            for l, m in ((-1, 0.861), (-0.7, 0.976), (-0.337, 0.839), (0.209, 0.831), (0.57, 0.975), (1, 0.916))
        ],
        d.deep,
        0.951,
        (t, u, v),
        p,
        23,
        26,
        d.bus,
    )
    for j in range(rails):
        a = tau * j / rails
        direction = u * cos(a) + v * sin(a)
        d.leaf(
            skin,
            d.lip if j % 4 == 0 else d.slate,
            0.031,
            0.964,
            a - 0.20,
            a + 0.20,
            1.105,
            0.969,
            n=22,
            m=5,
            out=d.bus,
        )
        d.wire(
            lambda x: p + direction * (r * 0.992) + t * (x * depth - half), tint, r * 0.029, axis=v, lit=True, low=True
        )
        if not d.low:
            for k in range(sections):
                lo = 0.094 + 0.79 * k / sections
                d.leaf(
                    skin,
                    d.base if k % 5 == 0 else d.iron,
                    lo,
                    lo + 0.55 / sections,
                    a - 0.174,
                    a + 0.174,
                    1.168,
                    1.091,
                    n=2,
                    m=3,
                    out=d.bus,
                )


def silos(d, p, along, up, count, step, length, radius, tint=None):
    """Pressure pods with rounded end domes and external umbilicals."""
    q = V(p)
    side = along.cross(up)
    for i in range(count):
        start = q + step * i
        c = d.form(
            [
                (x * length, 0, 0, r * radius, r * radius)
                for x, r in (
                    (0, 0.184),
                    (0.032, 0.681),
                    (0.091, 0.891),
                    (0.204, 1.0),
                    (0.809, 1.0),
                    (0.94, 0.846),
                    (0.989, 0.576),
                    (1.0, 0.147),
                )
            ],
            d.slate,
            0.887,
            (along, up, side),
            start,
            18,
            15,
            d.shroud,
        )
        for end in (0, 1):
            lo = 0.081 + 0.419 * end
            d.leaf(
                c,
                d.base if (i + end) % 3 else d.pale,
                lo,
                lo + 0.381,
                -1.944,
                1.94,
                1.049,
                0.99,
                n=11,
                m=14,
                out=d.shroud,
            )
            if not d.low:
                for k in (0, 1):
                    halo(
                        d.frames,
                        d.lip if k else d.deep,
                        start + along * length * (lo + 0.082 + 0.241 * k),
                        (up, side),
                        radius * 1.061,
                        (radius * 0.047, length * 0.017),
                        n=14,
                        m=5,
                        e=0.61,
                    )
                d.run(c, tint or d.warm, lo + 0.143, lo + 0.266, 1.068, 0.064, 1.074, 5, True)
        if d.low:
            continue
        for s in (-1, 1):
            d.wire(lambda x: c.point(0.069 + 0.873 * x, s * 1.78, 1.111), d.iron, 0.012, axis=side, steps=13)


def miner(d):
    """IT-31 矿潮. Cargo gondolas below a compact saddleback, blunt radial jaws."""
    d.carapace(
        [
            (-4.41, 0.086, 0, 0.39, 0.659),
            (-3.988, 0.204, 0, 0.62, 0.884),
            (-3.52, 0.154, 0, 0.824, 0.938),
            (-2.627, -0.023, 0, 0.893, 0.823),
            (-2.18, 0.043, 0, 0.766, 0.798),
            (-1.43, 0.123, 0, 0.659, 0.624),
        ],
        colour=d.base,
        e=0.554,
        plates=4,
    )
    d.engine(-5.041, 0.23, 0, 0.472, 2.656, drift=(-0.144, 0))
    for s in (-1, 1):
        d.engine(-4.728, 0.193, 0.823 * s, 0.404, 2.923, drift=(-0.038, -s * 0.106))
        d.engine(-4.526, -0.47, 0.536 * s, 0.305, 2.711, drift=(-0.179, 0.017 * s))
        d.prow(
            [
                (-4.21, 0.594, s * 0.876, 0.063, 0.181),
                (-3.69, 0.724, s * 0.898, 0.204, 0.286),
                (-2.831, 0.779, s * 0.833, 0.226, 0.327),
                (-2.166, 0.828, s * 0.716, 0.155, 0.318),
                (-1.45, 0.526, s * 0.544, 0.093, 0.088),
            ],
            width=0.644,
            sweep=0.104,
        )
        silos(d, (-3.822, -0.19, s * 0.789), -Y, Z * s, 4, X * 0.562, 1.324, 0.261)
        d.neck((-4.033, -1.243, s * 0.68), (-1.665, -1.01, s * 0.729), 0.071, 0.086, cross=Y, ribs=10)
        d.neck((-1.787, -1.026, s * 0.712), (-1.671, 0.019, s * 0.726), 0.095, 0.094, cross=X, ribs=6)
    d.bridgehouse((-3.057, 1.068, 0), 1.094, 0.205)
    spine(d, (-0.688, 0, 0), 0.602, 2.109, 0x69E6FF)
    annulus(d, (-1.526, 0, 0), Y, Z, 1.122, 0.236, 0.143, 10, d.ice)
    annulus(d, (0.131, 0, 0), Y, Z, 1.04, 0.209, 0.097, 10, d.ice, phase=0.222)
    centrifuge(d, (-1.002, 0, 0), (Y, Z), 1.31, 8, 0xFF7618, "Crusher", 12, 0.203)
    centrifuge(d, (-0.39, 0, 0), (Y, Z), 1.107, -8, 0xA1F8FF, "Separator", 10, 0.164)
    c = d.carapace(
        [
            (0.039, 0.01, 0, 0.738, 0.779),
            (0.338, 0.056, 0, 0.862, 0.93),
            (1.16, 0.064, 0, 0.876, 0.997),
            (1.712, 0.026, 0, 0.934, 0.867),
            (2.21, 0.046, 0, 0.907, 0.832),
            (3.24, 0.139, 0, 0.681, 0.687),
            (3.832, 0.192, 0, 0.564, 0.697),
            (4.493, 0.168, 0, 0.458, 0.394),
            (4.79, 0.126, 0, 0.224, 0.191),
        ],
        e=0.539,
        plates=7,
        split=0.926,
        skew=0.093,
    )
    for s in (-1, 1):
        d.locks(c, 0.064, 0.312, 2, 0.181, 0.147, 0.253, s * 1.429, level=1.097)
        d.prow(
            [
                (3.162, -0.173, s * 0.455, 0.28, 0.14),
                (3.693, -0.196, s * 0.531, 0.425, 0.236),
                (4.431, -0.252, s * 0.579, 0.447, 0.198),
                (4.897, -0.323, s * 0.532, 0.384, 0.248),
                (5.06, -0.461, s * 0.442, 0.22, 0.217),
            ],
            width=0.573,
            edge=d.base,
        )
        d.neck((2.786, -0.48, s * 0.377), (4.65, -0.697, s * 0.528), 0.082, 0.119, cross=Y, ribs=6)
    d.induction(1.419, 0, 0, 1.035, sections=8, depth=0.101)
    canopy(d, 4, 1.854, 1.609, 2.739, 0.772, 0.322, 77, "tide", 0xFFA332, phase=pi * 0.25)


def poise(d):
    """IT-72 司衡. Horizontal gimbal suspended between two swept runners."""
    p = V((0.056, 0, 0))
    spine(d, p, 0.501, 1.86, d.ice, axes=(Z, X))
    for side in (-1, 1):
        centrifuge(
            d,
            p + Y * (side * 0.279),
            (Z, X),
            1.109 + side * 0.096,
            side * 8,
            d.ice,
            "Polar drum" if side == 1 else "Ventral drum",
            12,
            0.131,
            0.266 * side,
        )
        annulus(d, p + Y * (side * 0.761), Z, X, 0.764, 0.132, 0.122, 9, d.ice)
        tail = d.carapace(
            [
                (-4.288, 0.13, side * 1.219, 0.431, 0.377),
                (-3.323, 0.165, side * 1.26, 0.628, 0.513),
                (-2.639, 0.182, side * 1.433, 0.438, 0.427),
                (-1.503, 0.099, side * 1.684, 0.356, 0.308),
                (-0.097, 0.063, side * 1.884, 0.283, 0.312),
                (1.386, 0.126, side * 1.562, 0.301, 0.305),
                (2.789, 0.14, side * 1.041, 0.331, 0.44),
                (3.688, 0.117, side * 0.744, 0.311, 0.284),
                (4.131, 0.041, side * 0.651, 0.074, 0.159),
            ],
            e=0.721,
            skew=0.078,
            plates=7,
            split=1.0,
        )
        d.engine(-4.998, 0.074, 1.176 * side, 0.466, 2.473, drift=(0.134, 0.215 * side))
        d.engine(-4.276, 0.076, 1.966 * side, 0.199, 1.699, drift=(0, -0.471 * side))
        d.prow(
            [
                (-4.059, 0.115, side * 1.938, 0.138, 0.13),
                (-3.535, 0.142, side * 1.936, 0.386, 0.218),
                (-2.435, 0.185, side * 1.874, 0.289, 0.182),
                (-1.399, 0.144, side * 1.841, 0.096, 0.114),
            ],
            twist=0.121,
            edge=d.pale,
        )
        d.locks(tail, 0.102, 0.279, 2, 0.166, 0.086, 0.221, side * 1.323, level=1.126)
        d.neck((-2.486, 0.366, side * 1.548), (-0.265, 0.931, side * 0.411), 0.131, 0.092, cross=Z)
        d.neck((-0.078, -0.867, side * 0.446), (1.842, -0.273, side * 1.394), 0.091, 0.096, cross=Z)
        d.neck((-2.411, 0, side * 1.371), (-2.972, 0.186, 0), 0.119, 0.293, cross=Y)
        d.wire(
            lambda t: tail.point(0.193 + 0.686 * t, side * 1.349, 1.092), d.ice, 0.017, steps=38, lit=True, low=True
        )
    d.prow(
        [
            (-3.879, 0.216, 0, 0.133, 0.561),
            (-2.863, 0.37, 0, 0.44, 0.894),
            (-1.544, 0.946, 0, 0.259, 0.681),
            (-0.414, 1.088, 0, 0.166, 0.207),
            (0.173, 0.893, 0, 0.118, 0.104),
        ],
        edge=d.pale,
        twist=0.195,
    )
    d.bridgehouse((-2.692, 0.873, 0), 0.779, 0.715)
    d.engine(-4.413, 0.252, 0, 0.34, 2.574, drift=(0.296, 0))
    d.carapace(
        [
            (1.518, 0.166, 0, 0.163, 0.471),
            (1.88, 0.1, 0, 0.299, 0.947),
            (2.285, 0.027, 0, 0.624, 1.196),
            (2.769, -0.034, 0, 0.631, 1.045),
            (3.648, 0.02, 0, 0.476, 0.772),
            (4.142, 0.077, 0, 0.251, 0.427),
            (4.999, 0.158, 0, 0.071, 0.095),
        ],
        e=0.849,
        colour=d.pale,
        plates=5,
    )
    annulus(d, (2.323, 0, 0), Y, Z, 0.865, 0.181, 0.123, 10, d.ice)
    canopy(d, 4, 2.685, 1.483, (2.043, 1.971), 0.498, 0.259, 66, "needle", 0x76FBFF, phase=pi / 4)


def anchorage(d):
    """CI-32 千帆锚地. A split tower with two decks of rotating transfer machinery."""
    center = V((-0.241, 0, 0))
    spine(d, center, 0.711, 3.677, d.warm, sections=13, rails=13, axes=(Z, X))
    deck = [
        (-3.361, 0.92, 0, 0.374, 0.826),
        (-2.623, 1.164, 0, 0.517, 0.951),
        (-1.432, 1.581, 0, 0.314, 0.822),
        (-0.346, 1.543, 0, 0.381, 0.981),
        (0.521, 1.453, 0, 0.335, 0.849),
        (1.352, 0.978, 0, 0.266, 0.721),
        (1.843, 0.494, 0, 0.262, 0.365),
    ]
    for s in (-1, 1):
        centrifuge(
            d,
            center + Y * (s * 0.596),
            (Z, X),
            1.041 if s > 0 else 1.096,
            8 if s > 0 else -16,
            d.ice if s > 0 else 0xFF7926,
            "Upper winch" if s > 0 else "Lower winch",
            14,
            0.135,
            0.093,
        )
        d.prow([(x, y * s, z, h, w) for x, y, z, h, w in deck], width=0.359, sweep=0.14, twist=-0.093)
        annulus(d, center + Y * (s * 1.133), Z, X, 1.017, 0.196, 0.148, 13, d.ice)
        d.engine(-4.742, s * 0.581, 0.623, 0.434, 2.454, drift=(s * 0.191, 0.113))
        d.engine(-4.742, s * 0.581, -0.623, 0.434, 2.454, drift=(s * 0.191, -0.113))
        d.engine(-4.961, s * 1.163, 0, 0.308, 2.166, drift=(-s * 0.062, 0.0))
        for k in (-1, 1):
            d.neck((-2.472, s * 1.266, k * 0.76), (-0.018, s * 1.681, k * 1.101), 0.079, 0.105, cross=Y, ribs=14)
            d.neck((-0.041, s * 1.678, k * 1.124), (1.501, s * 0.884, k * 0.705), 0.086, 0.136, cross=Y, ribs=10)
            # Paired flying stays with their own sidelights.
            d.wire(
                lambda t: V(
                    (-2.276 + 3.665 * t, s * (1.317 + 1.524 * t - 1.955 * t * t), k * (0.69 + 0.577 * sin(t * pi)))
                ),
                d.lip,
                0.028,
                steps=25,
                low=True,
            )
    annulus(d, center, Z, X, 1.402, 0.152, 0.161, 19, 0xFFB653, 0.245)
    stern = d.carapace(
        [
            (-4.163, -0.061, 0, 0.732, 0.641),
            (-3.763, 0.003, 0, 1.148, 1.106),
            (-3.022, -0.134, 0, 1.412, 1.181),
            (-2.487, -0.182, 0, 1.228, 1.014),
            (-2.231, -0.021, 0, 0.926, 0.699),
        ],
        e=0.601,
        plates=4,
        split=0.793,
        skew=-0.049,
    )
    d.bridgehouse((-2.651, 1.795, 0), 0.906, 0.585)
    d.engine(-5.054, 0, 0, 0.326, 2.722, colour=d.slate)
    for s in (-1, 1):
        silos(d, (-3.716, 0.735, s * 1.062), -Y, Z * s, 3, X * 0.497, 1.727, 0.236)
        d.locks(stern, 0.321, 0.825, 2, 0.179, 0.179, 0.268, 1.508 * s, level=1.331)
        d.neck((-3.837, -1.074, s * 1.091), (-2.214, -1.074, s * 1.135), 0.109, 0.117, cross=Y)
        d.neck((-2.151, -0.921, s * 0.508), (-1.251, -1.344, s * 0.642), 0.135, 0.191, cross=Y)
        d.neck((-0.66, 0.026, s * 1.448), (-2.314, -0.014, s * 1.072), 0.094, 0.122, cross=Y, ribs=16)
        d.neck((-0.261, -0.011, s * 1.523), (1.937, 0.018, s * 0.827), 0.093, 0.147, cross=Y, ribs=16)
    belly = d.carapace(
        [
            (1.407, 0.046, 0, 0.758, 0.681),
            (1.735, 0.096, 0, 1.096, 0.826),
            (2.271, 0.022, 0, 1.056, 0.893),
            (3.132, -0.078, 0, 0.927, 0.774),
            (3.943, -0.153, 0, 0.593, 0.641),
            (4.329, -0.086, 0, 0.497, 0.543),
            (4.596, -0.067, 0, 0.227, 0.272),
        ],
        e=0.733,
        plates=6,
    )
    for s in (-1, 1):
        d.locks(belly, 0.274, 0.628, 3, 0.147, 0.119, 0.218, s * 1.532, level=1.124)
        d.prow(
            [
                (3.322, 0.144, 0.518 * s, 0.181, 0.261),
                (3.803, 0.158, 0.653 * s, 0.389, 0.207),
                (4.21, 0.039, 0.681 * s, 0.47, 0.26),
                (4.838, -0.294, 0.573 * s, 0.273, 0.222),
                (5.066, -0.433, 0.582 * s, 0.137, 0.096),
            ],
            sweep=0.113,
            edge=d.slate,
        )
    d.induction(1.839, 0, 0, 1.148, depth=0.153, sections=12)
    canopy(d, 6, 2.149, 1.669, (2.454, 2.281), 0.574, 0.294, (83, 65), "sail", 0xFFB144, phase=0.299, offset=0.058)


def garden(d):
    """CI-53 移动森林. Aft-opening leaves around a nacelle cluster, suspended gardens."""
    p = V((0.276, 0, 0))
    radiant(d, p, 0.48, (Z, X), 0x177A70, 0x9FFFA9)
    ring = centrifuge(d, p, (Z, X), 0.952, -8, d.ice, "Propagation", 9, 0.118, 0.031)
    ring["reactor"] = 0.48
    a = 0.773
    centrifuge(d, p, (Z * cos(a) - Y * sin(a), X), 1.372, 16, 0xA5FF74, "Hydroponics", 17, 0.123, 0.282)
    annulus(d, p, Z, X, 1.771, 0.175, 0.118, 19, d.ice)
    d.carapace(
        [
            (-4.462, 0, 0, 0.437, 0.586),
            (-3.762, -0.032, 0, 0.767, 0.782),
            (-3.224, 0.022, 0, 0.786, 0.792),
            (-2.566, 0.039, 0, 0.851, 0.871),
            (-2.024, 0.011, 0, 1.054, 1.065),
            (-1.643, 0.0, 0, 0.902, 1.114),
            (-1.391, 0.0, 0, 0.446, 0.582),
        ],
        colour=d.base,
        e=0.956,
        skew=0.058,
        plates=5,
    )
    d.engine(-5.076, 0, 0, 0.484, 2.933, colour=d.slate)
    for j in range(6):
        phi = tau * (j + 0.5) / 6
        y, z = cos(phi) * 0.745, sin(phi) * 0.745
        d.engine(-4.764, y, z, 0.274, 2.418, drift=(-y * 0.293, -z * 0.282), colour=d.lip)
    # From the prow a pair of groves diverge to enclose the magnetic garden.
    fore = d.carapace(
        [
            (1.979, 0.178, 0, 0.225, 0.337),
            (2.253, 0.314, 0, 0.671, 0.826),
            (2.778, 0.226, 0, 0.957, 1.176),
            (3.464, 0.017, 0, 1.162, 1.225),
            (4.066, -0.115, 0, 1.114, 0.961),
            (4.694, -0.364, 0, 0.674, 0.749),
            (5.009, -0.356, 0, 0.229, 0.432),
        ],
        e=0.954,
        plates=4,
        skew=0.092,
        split=1.027,
    )
    d.bridgehouse((3.005, 1.194, 0), 0.857, 0.52)
    for s in (-1, 1):
        d.locks(fore, 0.214, 0.681, 3, 0.148, 0.16, 0.317, s * 1.634, level=1.13)
        d.prow(
            [
                (-1.812, 0.039, 1.092 * s, 0.139, 0.114),
                (-1.393, 0.254, 1.507 * s, 0.216, 0.231),
                (-0.496, 0.448, 1.883 * s, 0.248, 0.21),
                (0.681, 0.746, 1.874 * s, 0.169, 0.213),
                (1.615, 0.896, 1.486 * s, 0.194, 0.298),
                (2.744, 0.859, 0.757 * s, 0.218, 0.246),
                (3.622, 0.989, 0.302 * s, 0.116, 0.084),
            ],
            width=0.373,
            twist=0.531,
            sweep=0.096,
            edge=d.pale,
        )
        d.prow(
            [
                (-1.533, -0.057, 1.024 * s, 0.096, 0.137),
                (-1.012, -0.154, 1.694 * s, 0.165, 0.194),
                (0.127, -0.391, 1.953 * s, 0.202, 0.257),
                (1.439, -0.704, 1.713 * s, 0.356, 0.279),
                (2.566, -0.999, 1.422 * s, 0.358, 0.421),
                (3.541, -1.133, 0.983 * s, 0.412, 0.361),
                (4.913, -0.993, 0.574 * s, 0.041, 0.096),
            ],
            width=0.693,
            sweep=-0.092,
        )
        d.neck((2.682, -0.688, 1.348 * s), (3.527, 0.169, 0.779 * s), 0.144, 0.126, cross=Z)
        d.neck((-1.728, 0.054, 1.049 * s), (-0.291, 0.123, 1.728 * s), 0.108, 0.118, cross=Y)
        for j in range(4):
            x = 1.501 + j * 0.477
            z = s * (1.68 - 0.246 * j)
            pod = d.form(
                [
                    (0, 0, 0, 0.064, 0.066),
                    (0.261, 0.0, 0.0, 0.236, 0.183),
                    (0.586, -0.046, 0.0, 0.198, 0.166),
                    (0.984, -0.204, 0.018, 0.037, 0.033),
                ],
                d.iron,
                0.962,
                (Y, X, -Z),
                (x, -0.983, z),
                17,
                17,
                d.bus,
            )
            d.leaf(pod, d.pale if j % 2 else d.base, 0.08, 0.912, -0.929, 0.912, 1.104, 0.99, n=12, m=9, out=d.shroud)
            for k in (-1, 1):
                d.run(pod, d.ice, 0.132, 0.884, k * 1.011, 0.059, 1.114, 13, True)
            if not d.low:
                d.panes(pod, s * 1.493, 0.133, 0.137, 0.769, 17, 1.055)
    annulus(d, (-1.667, 0, 0), Y, Z, 1.089, 0.212, 0.136, 12, d.ice)
    canopy(d, 6, -1.999, 1.623, (2.553, 2.301), 0.628, 0.298, (76, 63), "bud", 0x66FFCB, phase=0.119, reverse=True)


def drydock(d):
    """CI-74 远洋工场. Stacked centrifuges on an open-girder orbital slip."""
    aft = d.carapace(
        [
            (-4.188, -0.113, 0, 0.888, 0.861),
            (-3.694, -0.026, 0, 1.328, 1.106),
            (-3.117, 0.123, 0, 1.462, 1.083),
            (-2.327, 0.114, 0, 1.22, 1.021),
            (-1.629, 0.008, 0, 0.991, 0.802),
            (-1.147, 0, 0, 0.624, 0.521),
        ],
        e=0.49,
        plates=6,
        skew=0.084,
        split=0.788,
    )
    d.engine(-5.062, 0, 0, 0.458, 2.522, colour=d.base)
    d.bridgehouse((-2.814, 1.729, 0.081), 0.928, 0.343)
    # Central bearing stilts, radial lamp slots and two working wheels,
    # intentionally one above the other when viewed broadside.
    for sign in (-1, 1):
        pt = V((-0.087, sign * 0.897, 0))
        spine(d, pt, 0.399, 1.784, d.ice, sections=7, rails=7, axes=(X, Y))
        centrifuge(
            d,
            pt,
            (X, Y),
            0.694,
            sign * 8,
            d.ice if sign > 0 else 0xF69429,
            "Dry line" if sign == 1 else "Wet line",
            13,
            0.112,
            0.073,
        )
        for s in (-1, 1):
            station = pt + Z * (s * 0.745)
            annulus(d, station, X, Y, 0.509, 0.127, 0.084, 8, d.warm)
            # Exposed geared end caps and independent sensor lenses.
            halo(d.frames, d.lip, station + Z * (s * 0.138), (X, Y), 0.298, (0.046, 0.034), n=14 if d.low else 42, m=6)
            halo(d.light, d.ice, station + Z * (s * 0.152), (X, Y), 0.241, (0.021, 0.022), n=14 if d.low else 42, m=5)
            if not d.low:
                q = station + Z * (s * 0.153)
                halo(d.frames, d.slate, q, (X, Y), 0.133, (0.096, 0.088), n=34, m=8, e=0.592)
                halo(d.light, d.warm, q + Z * (s * 0.057), (X, Y), 0.068, (0.038, 0.049), n=25, m=6)
                for k in range(12):
                    a = k * tau / 12
                    halo(
                        d.grille,
                        d.pale if k % 3 == 0 else d.iron,
                        q,
                        (X, Y),
                        0.319,
                        (0.082, 0.042),
                        a,
                        0.352,
                        n=4,
                        m=6,
                    )
            d.neck(station + Y * (0.481 * sign), (0.308, sign * 1.916, s * 0.774), 0.094, 0.092, cross=X, ribs=6)
            d.neck(station - X * 0.477, (-1.544, 0.987 * sign, s * 0.693), 0.087, 0.134, cross=Y, ribs=7)
            d.neck(station + X * 0.447, (1.377, 0.731 * sign, s * 0.718), 0.091, 0.113, cross=Y, ribs=8)
            d.engine(-4.807, sign * 0.829, s * 0.698, 0.477, 2.231, drift=(sign * 0.104, s * 0.103), colour=d.pale)
            d.engine(-4.314, sign * 0.316, s * 1.309, 0.246, 2.467, drift=(0.20 * sign, -s * 0.446))
        shell = d.form(
            [
                (-3.459, 0.981 * sign, 0, 0.286, 0.691),
                (-2.978, 1.361 * sign, 0, 0.264, 0.777),
                (-2.114, 1.606 * sign, 0, 0.178, 0.782),
                (-1.201, 1.859 * sign, 0, 0.142, 0.861),
                (0.183, 1.907 * sign, 0, 0.146, 0.881),
                (0.919, 1.852 * sign, 0, 0.164, 0.77),
                (1.393, 1.431 * sign, 0, 0.216, 0.728),
                (1.791, 0.672 * sign, 0, 0.276, 0.554),
            ],
            d.iron,
            0.487,
            n=44,
            m=21,
        )
        for side in (-1, 1):
            a = (0.017, 1.44) if sign > 0 else (1.713, 3.117)
            for j in range(7):
                start = 0.047 + 0.127 * j
                d.leaf(
                    shell,
                    d.pale if j % 3 == 1 else d.base,
                    start,
                    start + 0.119,
                    *sided(side, *a),
                    1.159,
                    0.963,
                    n=8,
                    m=9,
                    skew=0.031 * side
                )
            d.panes(shell, side * 1.581, 0.168, 0.077, 0.956, 101, 1.124)
            d.wire(lambda t: shell.point(0.078 + t * 0.81, side * 1.23, 1.151), d.lip, 0.019, steps=35)
    for s in (-1, 1):
        d.locks(aft, 0.189, 0.723, 3, 0.164, 0.181, 0.246, s * 1.646, level=1.112)
        d.prow(
            [
                (-3.913, 0.721, s * 1.131, 0.166, 0.141),
                (-3.547, 0.914, s * 1.217, 0.239, 0.211),
                (-2.497, 1.196, s * 1.073, 0.257, 0.299),
                (-1.214, 1.042, s * 0.752, 0.085, 0.096),
            ],
            edge=d.pale,
            width=0.29,
            twist=-0.12,
        )
        silos(d, (-3.34, -0.619, s * 1.055), -Y, s * Z, 3, X * 0.463, 0.961, 0.223, d.ice)
        d.neck((-2.336, -0.131, s * 0.861), (0.784, 0.017, s * 0.821), 0.097, 0.1, cross=Y, ribs=15)
    d.carapace(
        [
            (0.889, -0.009, 0, 0.516, 0.437),
            (1.374, 0, 0, 1.049, 0.844),
            (1.876, 0.061, 0, 1.107, 1.006),
            (2.586, 0.018, 0, 0.941, 0.923),
            (3.221, 0.018, 0, 0.702, 0.683),
            (4.246, 0.024, 0, 0.661, 0.563),
            (4.673, 0.072, 0, 0.348, 0.422),
        ],
        colour=d.slate,
        e=0.499,
        plates=5,
        skew=-0.078,
        split=1.073,
    )
    d.induction(1.744, 0, 0, 1.208, depth=0.116, sections=9)
    for s in (-1, 1):
        d.prow(
            [
                (2.661, 0.409 * s, 0, 0.183, 0.727),
                (3.241, 0.63 * s, 0, 0.223, 0.718),
                (4.477, 0.682 * s, 0, 0.262, 0.628),
                (4.791, 0.629 * s, 0, 0.196, 0.476),
                (5.061, 0.477 * s, 0, 0.116, 0.287),
            ],
            edge=d.pale,
            sweep=0.141,
        )
    if not d.low:
        aperture(
            d.bays,
            d.light,
            (4.731, 0, 0),
            Z * -0.347,
            Y * 0.279,
            0.168,
            (d.slate, d.deep, d.base, d.lip, d.deep, d.warm, d.ice),
            res=26,
        )
    canopy(d, 4, 2.237, 1.713, 2.284, 0.757, 0.362, 78, "derrick", 0x78D6FF, phase=pi * 0.25)


def industrial(f):
    d = Mill(f, FINISH[f.k - 150])
    d.revision = f.k - 150
    (miner, poise, cathedral, anchorage, garden, drydock)[d.revision](d)
