"""XT-74 初始奇点. Two deep load paths carry thrust around the flywheel.

A slit between the bow tines opens on a pair of opposed, inclined races.
The two rotating planes are suggested by sliding pole-shoe segments, with
a common bearing on the transverse axis. The navigation deck is aft.
"""

from math import pi, cos, sin, tau
from streamform import V, X, Y, Z, halo, series
from lantern import mast
from arsenal import Detail

INK = 0x0C0D1B
NAVY = 0x232339
SHALE = 0x45475B
ARMOUR = 0x73778E
PEARL = 0xB4B4C0
BRASS = 0xB18450
WHITE = 0xFFE1A9
ICE = 0xC3D8FF
GOLD = 0xE7BD75
GRAPE = 0x9C79FF
FAINT = 0x674A98
radius = 1.284
axle = V((-0.017, 0.002, 0))


def rotor(d):
    fine = not d.low

    # The central aperture remains dark even when the ship is unpowered.
    def collar(r, thick, deep, col, z=0, out=None, res=80, tangency=0.7, tilt=0):
        return halo(
            out or d.spine,
            col,
            axle + Z * z,
            (X, Y * cos(tilt) + Z * sin(tilt)),
            r,
            (thick, deep),
            n=res if fine else max(16, res // 3),
            m=8 if fine else 5,
            e=tangency,
        )

    collar(radius, 0.226, 0.544, NAVY)
    collar(0.989, 0.095, 0.304, SHALE)
    collar(0.904, 0.019, 0.239, NAVY)
    collar(0.898, 0.012, 0.019, GRAPE, out=d.light, tilt=0.089)
    # Two independent, clearance-separated bearings. The sections reach
    # at most 0.646 and 0.827 in radius, inside the fixed throat at 0.855.
    with d.rotor("Inner bearing", axle, Z, -73):
        collar(0.591, 0.041, 0.052, SHALE, tilt=0.616)
        collar(0.58, 0.015, 0.024, GRAPE, out=d.light, tilt=0.616)
        for i in range(8):
            a = i * tau / 8
            axes = (X, Y * cos(0.616) + Z * sin(0.616))
            halo(d.light, ICE, axle, axes, 0.633, (0.009, 0.029), a + 0.09, 0.395, 5 if fine else 2, 4)
    with d.rotor("Outer bearing", axle, Z, 119):
        collar(0.756, 0.052, 0.069, BRASS, tilt=-0.601)
        axes = (X, Y * cos(-0.601) + Z * sin(-0.601))
        for i in range(12):
            a = i * tau / 12
            if fine:
                halo(d.spine, SHALE, axle, axes, 0.76, (0.061, 0.075), a, 0.153, 5, 8, 0.67)
            halo(
                d.light,
                GRAPE if i % 3 else ICE,
                axle,
                axes,
                0.759,
                (0.057, 0.074),
                a + 0.188,
                0.041,
                3 if fine else 1,
                8 if fine else 5,
                0.744,
            )
    # The core is a closed spindle. Both ends are visible on a broadside.
    d.form(
        [
            (-0.543, 0, 0, 0.07, 0.07),
            (-0.49, 0, 0, 0.211, 0.211),
            (-0.326, 0, 0, 0.393, 0.393),
            (0, 0, 0, 0.481, 0.481),
            (0.326, 0, 0, 0.393, 0.393),
            (0.49, 0, 0, 0.211, 0.211),
            (0.543, 0, 0, 0.07, 0.07),
        ],
        INK,
        0.97,
        axes=(Z, X, Y),
        origin=axle,
        n=30,
        m=40,
        out=d.spine,
    )
    for h in (-1, 1):
        collar(radius, 0.145, 0.067, BRASS, h * 0.559)
        collar(1.101, 0.012, 0.031, d.ion, h * 0.493, d.light)
        collar(0.483, 0.034, 0.057, GOLD, h * 0.148)
        collar(0.328, 0.008, 0.023, d.ion, h * 0.427, d.light, 48)
        if not fine:
            continue
        collar(0.279, 0.025, 0.016, ARMOUR, h * 0.467, res=48)
        collar(0.113, 0.012, 0.028, BRASS, h * 0.521, res=40)
        collar(0.041, 0.012, 0.014, GRAPE, h * 0.547, d.light, 32)
        collar(0.209, 0.014, 0.019, SHALE, h * 0.504, res=40)
        collar(0.238, 0.009, 0.009, FAINT, h * 0.494, d.light, 40)
        for j in range(9):
            slope = (j * 2 * pi / 9) + 0.083
            halo(d.spine, SHALE, axle + Z * h * 0.444, (X, Y), 0.308, (0.032, 0.044), slope, 0.429, 6, 7, 0.492)
            halo(d.spine, NAVY, axle + Z * h * 0.404, (X, Y), 0.381, (0.021, 0.048), slope + 0.13, 0.48, 6, 7, 0.517)
            halo(d.light, d.ion, axle + Z * h * 0.374, (X, Y), 0.407, (0.006, 0.016), slope, 0.213, 6, 4, 0.572)
        collar(0.866, 0.011, 0.021, ICE, h * 0.246, d.light, 72)
        collar(1.467, 0.047, 0.066, SHALE, h * 0.583)
        collar(1.126, 0.027, 0.063, ARMOUR, h * 0.579)
        collar(1.48, 0.013, 0.018, BRASS, h * 0.665)
        collar(1.069, 0.016, 0.026, ARMOUR, h * 0.464)
        collar(1.082, 0.013, 0.034, WHITE, h * 0.461, d.light)
        for j in range(16):
            a = tau * j / 16
            width = (tau / 16) * 0.916
            hot = (j + 1) % 4 == 0
            shell = halo(
                d.spine,
                NAVY if hot else (SHALE if j % 2 else NAVY),
                axle + Z * h * 0.596,
                (X, Y),
                radius,
                (0.163, 0.086),
                a,
                width,
                8,
                14,
                0.416,
                lambda t: (0.919 + 0.082 * sin(t * pi), 0.966 + 0.263 * sin(t * pi), 0.006 * cos(t * pi), 0.024 * t * h),
            )
            face = -h * pi / 2
            d.leaf(
                shell,
                d.tint if hot else ARMOUR,
                0.052,
                0.939,
                face - 0.633,
                face + 0.633,
                1.112,
                0.971,
                5,
                4,
                0.035,
                skew=0.082,
                taper=0.216,
                out=d.spine,
            )
            d.leaf(shell, NAVY, 0.181, 0.836, face - 0.327, face + 0.327, 1.226, 1.049, 5, 4, 0.08, arch=0.051, out=d.spine)
            for k in range(4):
                t = 0.234 + k * 0.137
                d.run(shell, BRASS if not k else SHALE, t, t + 0.091, face, 0.168, 1.246, 2)
            d.run(shell, ICE, 0.126, 0.693, face - 0.421, 0.013, 1.16, 6, True)
            for z in (0.029, 0.693):
                d.leaf(
                    shell,
                    WHITE if hot else d.ion,
                    z,
                    z + 0.041,
                    -h * 0.66 - 0.121,
                    -h * 0.66 + 0.121,
                    1.044,
                    None,
                    2,
                    3,
                    0,
                    rise=0,
                    out=d.light,
                )
            for z in range(3):
                angle = a + width * (z + 1) * 0.21
                u = X * cos(angle) + Y * sin(angle)
                v = Y * cos(angle) - X * sin(angle)
                d.wire(
                    lambda t: axle + u * (0.94 + t * 0.176) + Z * h * (0.301 + 0.103 * t) + v * 0.048 * t,
                    SHALE if z else BRASS,
                    0.016,
                    steps=3,
                )
            if j % 2 == 0:
                halo(d.spine, BRASS, axle + Z * h * 0.237, (X, Y), 0.89, (0.036, 0.08), a + 0.034, width, 7, 6)
    # Fixed forked yokes carry the spindle in front of and behind the
    # rotor sweep. They return to the housing outside both moving bands.
    support = series(
        [
            (0, 0.194, 0.444),
            (0.14, 0.272, 0.577),
            (0.33, 0.41, 0.626),
            (0.78, 0.894, 0.619),
            (0.93, 0.977, 0.516),
            (1, 1.086, 0.344),
        ]
    )
    for h in (-1, 1):
        for i in range(3):
            angle = h * (0.697 + tau * i / 3)
            u = X * cos(angle) + Y * sin(angle)
            v = Y * cos(angle) - X * sin(angle)

            def spoke(t):
                r, z = support(t)
                return axle + u * r + v * sin(t * pi) * 0.075 + Z * (h * z)

            d.wire(spoke, SHALE, (0.052, 0.027), v, 25, 8, low=True, out=d.spine)
            if fine:
                d.wire(lambda t: spoke(t) + Z * (h * 0.044), BRASS, 0.012, v, 25, 6)
                d.wire(lambda t: spoke(0.18 + t * 0.65) + Z * (h * 0.055), ICE, 0.004, v, 20, 4, True)
                d.wire(lambda t: spoke(t) + v * 0.053, NAVY, 0.017, v, 24, 5)


def girders(d):
    # A broad cambered ridge and a slender ventral arch enclose the eye.
    for h in (-1, 1):
        a = h > 0
        curve = d.form(
            [
                (-4.21, 0.57, 0, 0.193, 0.59),
                (-3.507, 0.858, 0, 0.427, 0.822),
                (-2.67, 1.239, 0, 0.482, 0.712),
                (-1.465, 1.391, 0, 0.448, 0.638),
                (-0.284, 1.636, 0, 0.404 if a else 0.286, 0.622),
                (0.681, 1.479, 0, 0.329, 0.521),
                (1.582, 1.024, 0, 0.442, 0.629),
                (2.454, 0.566, 0, 0.337, 0.665),
                (3.726, 0.39, 0, 0.179, 0.341),
                (4.462, 0.204, 0, 0.026, 0.074),
            ],
            NAVY,
            0.662,
            axes=(X, h * Y, Z),
            n=48,
            m=24,
        )
        d.leaf(
            curve,
            ARMOUR if a else SHALE,
            0.037,
            0.91,
            -0.687,
            0.687,
            1.102,
            0.926,
            39,
            8,
            0.012,
            taper=0.55,
            arch=0.074,
            rise=0.08,
        )
        d.leaf(curve, d.tint, 0.064, 0.825, -0.074, 0.074, 1.212, 1.071, 34, 3, 0.012, taper=0.701)
        if not d.low:
            for j in range(8):
                t = 0.609 + j * 0.021
                d.leaf(curve, SHALE, t, t + 0.008, -0.253, 0.253, 1.218, 1.09, 2, 6, 0.06, arch=0.019)
            d.race(curve, 0.0, 0.102, 0.128, 0.579, 29, 1.203)
            d.seams(curve, 0.389, 0.595, 0.122, 0.482, 9, 4, 1.231, skew=0.001, shade=[ARMOUR, SHALE, ARMOUR, PEARL])
        for side in (-1, 1):

            def band(c, lo, hi, x, y, r, k, **kw):
                d.leaf(curve, c, lo, hi, *sorted((x * side, y * side)), r, 0.966, k, 5, **kw)

            band(PEARL if a else BRASS, 0.134, 0.575, 0.535, 1.161, 1.127, 19, skew=-side * 0.072, curl=-0.064 * side)
            band(SHALE, 0.602, 0.953, 0.394, 1.227, 1.077, 22, taper=0.417, skew=-side * 0.059)
            d.panes(curve, 1.552 * side, 0.17, 0.086, 0.91, 71, 1.037)
            d.run(curve, GRAPE, 0.146, 0.845, 1.276 * side, 0.029, 1.06, 43, True, low=True)
            if not d.low:
                d.race(curve, side * 2.031, 0.198, 0.168, 0.807, 19, 1.072)
                d.seams(curve, 0.126, 0.811, *sorted((side * 1.76, side * 1.881)), 23, 2, 1.048)
                d.louvres(
                    curve, 0.235, 0.396, *sorted((side * 0.155, side * 0.442)), 13, NAVY, 1.231, 1.176, skew=-0.013 * side
                )
                for i in range(8):
                    t = 0.399 + i * 0.046
                    band(BRASS if i % 3 == 0 else ARMOUR, t, t + 0.006, 0.531, 1.089, 1.166, 2, skew=0.013 * side)
        if a:
            d.command((-2.48, 1.638, 0), 0.867, 0.61)
            if not d.low:
                for j in range(7):
                    mast(d.f, curve.point(0.402 + j * 0.018, 0.294 * (-1) ** j, 1.127), 0.193 + 0.078 * cos(j * 1.2), 0.431)


def prow(d):
    grip = d.form(
        [
            (0.948, 0, 0, 0.177, 0.201),
            (1.351, 0.03, 0, 0.604, 0.57),
            (1.833, 0.041, 0, 0.819, 0.836),
            (2.532, 0.09, 0, 0.69, 1.113),
            (3.444, 0.09, 0, 0.496, 0.738),
            (4.166, 0.055, 0, 0.269, 0.446),
            (4.91, 0.0, 0, 0.136, 0.168),
            (5.053, 0, 0, 0.037, 0.048),
        ],
        NAVY,
        0.634,
        n=36,
        m=28,
    )
    d.leaf(grip, BRASS, 0.373, 0.988, -0.612, 0.612, 1.14, 0.986, 20, 5, taper=0.523, arch=0.021)
    d.leaf(grip, SHALE, 0.314, 0.924, pi - 0.567, pi + 0.567, 1.157, 0.946, 23, 5)
    for h in (-1, 1):
        d.panes(grip, 1.634 * h, 0.193, 0.205, 0.965, 42, 1.074)
        jaw = d.form(
            [
                (0.434, 0.158, 0.947, 0.097, 0.058),
                (1.088, 0.171, 0.981, 0.308, 0.173),
                (1.675, 0.159, 1.021, 0.432, 0.331),
                (2.341, 0.147, 1.299, 0.549, 0.501),
                (2.719, 0.13, 1.364, 0.429, 0.43),
                (3.437, 0.057, 1.303, 0.328, 0.283),
                (4.379, -0.038, 0.937, 0.198, 0.214),
                (4.874, -0.094, 0.571, 0.031, 0.046),
            ],
            NAVY,
            0.64,
            axes=(X, Y, Z * h),
            n=32,
            m=20,
        )
        d.leaf(
            jaw,
            ARMOUR,
            0.034,
            0.887,
            -0.876,
            1.062,
            1.122,
            0.946,
            25,
            8,
            0.018,
            skew=-0.026,
            arch=0.151,
            taper=0.182,
            curl=0.153,
            rise=0.066,
        )
        d.leaf(
            jaw,
            PEARL,
            0.293,
            0.943,
            -0.171,
            0.522,
            1.201,
            1.081,
            23,
            5,
            0.012,
            skew=0.038,
            taper=0.806,
            curl=-0.128,
            rise=0.019,
        )
        d.leaf(jaw, BRASS, 0.084, 0.889, 2.012, 3.582, 1.108, 0.944, 24, 6, 0.016, skew=-0.07, arch=0.149, rise=0.063)
        d.leaf(jaw, d.tint, 0.322, 0.764, 0.713, 0.938, 1.172, 1.041, 13, 3, taper=0.362)
        d.run(jaw, ICE, 0.228, 0.846, 0.662, 0.014, 1.207, 29, True)
        d.race(jaw, -0.411, 0.077, 0.438, 0.857, 23, 1.171)
        d.seams(jaw, 0.41, 0.676, 0.459, 0.623, 15, 3, 1.23, skew=0.011, shade=[ARMOUR, ARMOUR, SHALE])
        for k in range(2):
            d.run(jaw, NAVY, 0.474, 0.932, 0.063 + k * 0.054, 0.018, 1.231, 17, False, curl=-0.056)
        d.race(jaw, 1.395, 0.176, 0.061, 0.921, 23)
        d.panes(jaw, 1.792, 0.126, 0.073, 0.943, 47, 1.066)
        d.louvres(jaw, 0.166, 0.404, -0.656, -0.218, 13, SHALE, 1.245, 1.17, skew=-0.018)
        d.seams(jaw, 0.235, 0.745, 2.342, 2.93, 13, 4, 1.194, skew=0.013, shade=(BRASS, BRASS, ARMOUR))

        # Bent vanes enter the ring at different latitudes. Their widening
        # roots meet the support beam inside the main pressure shell.
        def strike(t):
            a = 0.478 + t * 1.393
            return V((1.572 * cos(a), 1.574 * sin(a), h * (0.427 + 0.621 * (1 - t))))

        d.wire(strike, BRASS, (0.173, 0.059), Z, 27, 8, low=True)
        d.wire(lambda t: strike(t) + Z * h * 0.061, GOLD, 0.018, Z, 24, 5)
        d.wire(lambda t: strike(t) - Y * 0.073 - Z * h * 0.065, GRAPE, 0.012, Z, 24, 5, True)


def stern(d):
    after = d.form(
        [
            (-4.733, -0.08, 0, 0.691, 0.821),
            (-4.364, -0.057, 0, 1.01, 1.274),
            (-3.31, 0.107, 0, 1.303, 1.467),
            (-2.58, 0.132, 0, 1.231, 1.544),
            (-1.78, 0.026, 0, 0.937, 1.067),
            (-1.128, 0, 0, 0.593, 0.471),
            (-0.89, 0, 0, 0.163, 0.224),
        ],
        NAVY,
        0.736,
        n=36,
        m=32,
    )
    for sign in (-1, 1):
        d.bell(-5.032, 0.364 * sign, 0, 0.356)
        for i in (-1, 1):
            d.bell(-4.938, 0.308 * i, 0.659 * sign, 0.301, 2.45, 9)
        for j in (0, 1):
            a = j * pi
            l, b = sorted([a + 0.357 * sign, a + 1.05 * sign])
            d.leaf(
                after,
                PEARL if not j else ARMOUR,
                0.074,
                0.796,
                l,
                b,
                1.106,
                0.977,
                22,
                7,
                0.013,
                taper=0.187,
                skew=sign * 0.066,
                arch=0.059,
            )
            d.run(after, BRASS, 0.127, 0.739, a + sign * 0.436, 0.051, 1.135, 27, False)
            d.seams(after, 0.112, 0.579, l + 0.18, b - 0.119, 13, 3, 1.149, shade=[SHALE, ARMOUR, ARMOUR, PEARL])
        # The transverse approach locks occupy an uncovered band on the
        # flanks. Their sill projects far enough to read as a deep cut.
        battlement = d.form(
            [
                (-4.31, -0.217, 1.304, 0.179, 0.211),
                (-3.851, -0.114, 1.537, 0.418, 0.348),
                (-2.991, -0.126, 1.662, 0.647, 0.417),
                (-2.427, -0.129, 1.571, 0.586, 0.433),
                (-1.948, -0.187, 1.424, 0.473, 0.379),
                (-1.257, -0.393, 1.056, 0.296, 0.226),
                (-0.647, -0.663, 0.564, 0.081, 0.076),
            ],
            INK,
            0.597,
            axes=(X, Y, Z * sign),
            n=34,
            m=20,
        )
        d.bell(-4.614, -0.211, 1.274 * sign, 0.216, 2.211, 8)
        d.bell(-4.267, 0.236, 1.492 * sign, 0.185, 3.45, 7)
        d.form(
            [
                (-4.125, 0.205, 1.482, 0.148, 0.161),
                (-3.762, 0.227, 1.501, 0.284, 0.238),
                (-3.393, 0.211, 1.482, 0.243, 0.269),
                (-2.768, 0.11, 1.425, 0.049, 0.133),
            ],
            SHALE,
            0.753,
            axes=(X, Y, Z * sign),
            n=13,
            m=12,
            out=d.motor,
        )
        d.leaf(
            battlement, SHALE, 0.045, 0.954, -1.496, 1.038, 1.116, 0.924, 24, 10, 0.012, taper=0.139, skew=-0.066, arch=0.079
        )
        d.leaf(battlement, ARMOUR, 0.142, 0.789, -0.38, 0.736, 1.188, 1.046, 19, 6, taper=0.212, arch=0.153, rise=0.089)
        d.leaf(battlement, BRASS, 0.117, 0.893, 2.023, 3.733, 1.113, 0.963, 21, 8, 0.017, taper=0.476, skew=0.081)
        d.leaf(battlement, d.tint, 0.162, 0.809, 0.619, 0.759, 1.188, 0.994, 16, 3, 0.019, taper=0.732, curl=0.088)
        d.panes(battlement, 1.145, 0.128, 0.129, 0.863, 38, 1.069)
        d.run(battlement, GOLD, 0.134, 0.845, 1.999, 0.021, 1.037, 24, True)
        d.locks(battlement, 0.211, 0.691, 5, 0.12, 0.087, 0.131, level=1.197)
        d.louvres(battlement, 0.233, 0.584, -0.186, 0.33, 16, SHALE, 1.309, 1.268, skew=0.027)
        d.race(battlement, 2.365, 0.136, 0.162, 0.659, 14, 1.166)
        d.race(after, 1.135 * sign, 0.116, 0.148, 0.642, 14, 1.104)
        d.panes(after, 1.962 * sign, 0.123, 0.199, 0.787, 36, 1.096)
        if d.low:
            continue
        for j in range(3):
            low = 0.031 + 0.071 * j
            d.leaf(
                after, BRASS if j == 1 else SHALE, low, low + 0.024, pi - 0.336, pi + 0.336, 1.045, 0.924, 2, 11, skew=-0.014
            )
        # Swept nacelle cheeks and segmented violet light wells.
        for n in range(3):
            a = sign * (0.982 + 0.049 * n)
            d.run(after, WHITE if n == 1 else GRAPE, 0.182, 0.691, a, 0.009, 1.126, 25, True)
        d.wire(lambda t: battlement.point(0.546 + 0.361 * t, 1.854, 1.132), BRASS, 0.014, Z, 18)
        for j in range(6):
            d.wire(lambda t: after.point(0.042 + j * 0.044, 0.449 * sign + t * 0.502 * sign, 1.119), NAVY, 0.014, X, 10)
    for h in (-1, 1):
        d.bell(-4.691, 1.013 * h, 0, 0.241, 3.43, 8)


def singularity(f):
    d = Detail(f, (INK, NAVY, SHALE, ARMOUR, PEARL, BRASS, WHITE, ICE))
    rotor(d)
    girders(d)
    prow(d)
    stern(d)
