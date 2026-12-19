"""The vaulted prow, cathedral keel and torc of 永昼王座.

The long bearing surfaces are lofted from stem to stern. Gallery apertures,
gold races and the leading edges of the two side hulls share those exact
curves. Colours here are sRGB enamels, not lighting intensities.
"""

from math import cos, sin, pi, tau, sqrt
from streamform import X, Y, Z, V, loft, tube, halo, Skin, series
import foundry as F
from lantern import cabins, pressure_race, array, mast, airlock, collectors

pearl = 0xB1A383
white = 0xD8C59F
amber = 0xAC7435
gold = 0xD7AE62
bronze = 0x76502F
umber = 0x44342C
steel = 0x535965
iron = 0x303844
dark = 0x1B202C
glass = 0x112334
cream = 0xFFE4A6
ice = 0x81DFFF


def prepare(f):
    for part in (f.body, f.plate, f.ribs, f.motor, f.bits, f.glow):
        part.faired = True
        part.bevel = 0


def windowband(f, skin, side, start, end, angle, width, num, ledge=1.029, depth=0.018, tint=None):
    a, b = sorted([side * (angle - width), side * (angle + width)])
    n = max(6, round(num / 2))
    skin.patch(f.plate, glass, start, end, a, b, n, 3, ledge, ledge - 0.039, 0.014)
    if f.far:
        return
    for k in (-1, 1):
        da = angle + width * k * 0.98
        skin.patch(
            f.bits,
            gold if k == 1 else steel,
            start,
            end,
            side * da - 0.008,
            side * da + 0.008,
            n,
            1,
            ledge + 0.009,
            ledge - 0.002,
            0,
        )
    cabins(f, skin, start, end, side * angle, width, num, ledge + depth, tint or cream, ice)


def thrust(f, x, y, z, r, depth=2.1):
    """Bell, exhaust plane, toroidal field ring and petal fairing."""
    F.drives.append((x - 0.022 * r, y, z, r))
    samples = 12 if f.far else 28
    origin = (x, y, z)
    bell = loft(
        [
            (u * r, 0, 0, a * r, a * r)
            for u, a in [(0, 0.75), (0.28, 0.85), (0.66, 1.01), (1.03, 1.02), (depth, 0.74)]
        ],
        origin=origin,
        exponent=1,
    )
    bell.body(f.motor, iron, 4 if f.far else 9, samples)
    # Emission is an actual end disk which is bound to the engine controls.
    f.glow.barrel(f.ion, (y, z), x - 0.015 * r, x + 0.04 * r, 0.012 * r, 0.664 * r, n=samples)
    f.glow.barrel(0xE5FAFF, (y, z), x - 0.019 * r, x + 0.008 * r, 0.003 * r, 0.43 * r, n=samples)
    if f.far:
        return
    for q, d, w, col in [
        (0, 0.74, 0.065, steel),
        (0.24, 0.833, 0.049, amber),
        (0.29, 0.86, 0.012, f.ion),
        (0.67, 0.98, 0.078, bronze),
        (1.06, 1.01, 0.064, gold),
    ]:
        halo(
            f.glow if col == f.ion else f.motor,
            col,
            (x + r * q, y, z),
            (Y, Z),
            r * d,
            (w * r, w * r * 1.2),
            n=24,
            m=6,
        )
    for i in range(10):
        a = i * tau / 10
        bell.patch(
            f.motor,
            steel if i % 2 else amber,
            0.11,
            0.46,
            a,
            a + 0.51,
            4,
            2,
            1.069,
            0.969,
            0.044,
            taper=0.042,
        )


def blades(f, side):
    """Swept return arms behind the engines with an open side elevation."""
    frames = [
        (0.54, -1.99, 0.16, 0.91, 0.46, 0.0),
        (0.89, -2.16, 0.28, 1.28, 0.59, 0.08),
        (1.36, -2.89, 0.45, 1.21, 0.46, 0.07),
        (1.82, -3.31, 0.62, 0.94, 0.32, 0.01),
        (2.19, -3.48, 0.91, 0.63, 0.19, -0.24),
        (2.46, -3.57, 1.23, 0.35, 0.083, -0.34),
        (2.6, -3.64, 1.52, 0.029, 0.017, -0.39),
    ]
    wing = loft(frames, 0.85, axes=(side * Z, X, Y), camber=-0.11)
    wing.body(f.body, steel, 11 if f.far else 33, 10 if f.far else 22)
    for j in range(4):
        a = j * pi / 2 - 0.81
        wing.patch(
            f.plate,
            [gold, pearl, bronze, umber][j],
            0.026,
            0.993,
            a,
            a + 1.48,
            12 if f.far else 24,
            3 if f.far else 7,
            1.057,
            0.98,
            0.016,
            skew=0.009,
            taper=0.09,
            rise=0.08,
        )
    if f.far:
        return
    collectors(f, wing, 2.196, side, 0.346, 1.21)
    for j in range(6):
        start = 0.18 + j * 0.112
        wing.patch(
            f.plate,
            white if j != 2 else f.badge,
            start,
            start + 0.099,
            0.36,
            1.53,
            5,
            5,
            1.188,
            1.03,
            0.057,
            skew=-0.084,
            taper=0.13,
        )
    pressure_race(f, wing, 0.13, 0.649, -0.562, 0.097, 1.196, 11)
    for j in range(3):
        shift = -0.463 + j * 0.184
        wing.patch(
            f.glow if j == 1 else f.bits,
            f.ion if j == 1 else gold,
            0.25,
            0.95,
            shift,
            shift + 0.048,
            22,
            1,
            1.157,
            1.074,
            0.003,
        )
    # Negative space between rail and nacelle.
    tube(
        f.ribs,
        gold,
        lambda t: V(
            (-2.22 - 1.37 * t, 0.06 + 1.36 * t * t - 0.12 * sin(t * pi), side * (1.03 + 1.52 * t))
        ),
        0.043,
        18,
        7,
        Z,
    )


def torc(f):
    """A forward-leaning horseshoe, borne on the swept shoulders."""
    for s in [-1, 1]:

        def frame(t):
            a = -0.79 + 2.27 * t
            arc = Y * sin(a) + Z * s * cos(a)
            rise = 0.065 + 0.94 * sin(pi * (0.056 + t * 0.938)) ** 0.79
            center = V(
                (-3.03 + 1.82 * t * t - 0.186 * sin(pi * t), 0.3 + 1.882 * sin(a), s * 1.849 * cos(a))
            )
            return center, arc * rise * (0.206 - 0.104 * t), X * rise * (0.624 - 0.313 * t)

        crown = Skin(frame, 0.78)
        crown.body(f.ribs, umber, 15 if f.far else 46, 9 if f.far else 18)
        for j in range(4):
            a = -0.69 + j * pi / 2
            crown.patch(
                f.plate,
                (amber, pearl, bronze, gold)[j],
                0.012,
                0.995,
                a,
                a + 1.457,
                13 if f.far else 41,
                3 if f.far else 6,
                1.094,
                0.926,
                0.016,
                skew=0.008,
            )
        if f.far:
            continue
        pressure_race(f, crown, 0.081, 0.885, -1.248, 0.377, 1.152, 12)
        for j in range(9):
            t = 0.073 + 0.098 * j
            crown.patch(
                f.plate,
                white if j != 6 else f.badge,
                t,
                t + 0.092,
                -0.385,
                0.542,
                5,
                5,
                1.147,
                1.061,
                0.022,
                skew=-0.014,
            )
            crown.patch(f.glow, cream, t + 0.007, t + 0.077, 2.925, 2.991, 4, 1, 1.15, None, 0.004)
        for angle, col, w in [
            (0.866, ice, 0.018),
            (1.018, gold, 0.045),
            (-0.907, gold, 0.059),
            (2.324, cream, 0.023),
        ]:
            crown.patch(
                f.glow if col in (ice, cream) else f.bits,
                col,
                0.042,
                0.948,
                angle - w,
                angle + w,
                48,
                1,
                1.117,
                1.056,
                0.004,
            )
        for i, delta in enumerate([0.07, 0.17]):
            line = (
                lambda t: frame(t)[0]
                + (Y * sin(-0.79 + 2.27 * t) + Z * s * cos(-0.79 + 2.27 * t))
                * (delta + 0.148 * sin(pi * t))
                - X * (0.27 * t * (1 - t))
            )
            tube(f.ribs, amber if i == 0 else gold, line, 0.023 if i else 0.016, 44, 6, X)


def dawn(f):
    fine = not f.far
    # The keel shoulders flare behind the bridge, then pinch in above the
    # open gallery. The longer amber tip is split from the porcelain crown.
    trunk = loft(
        [
            (-4.63, 0.0, 0, 0.86, 0.82),
            (-4.01, 0.034, 0, 1.074, 1.012),
            (-3.19, 0.168, 0, 1.218, 1.186),
            (-2.28, 0.27, 0, 1.175, 1.09),
            (-0.633, 0.068, 0, 0.846, 0.801),
            (0.92, -0.074, 0, 0.69, 0.61),
            (1.887, 0.058, 0, 0.698, 0.658),
            (3.015, 0.239, 0, 0.669, 0.699),
            (4.077, 0.354, 0, 0.461, 0.433),
            (4.789, 0.476, 0, 0.187, 0.165),
            (5.042, 0.506, 0, 0.032, 0.037),
        ],
        0.884,
        camber=-0.088,
    )
    trunk.body(f.body, iron, 72 if fine else 25, 44 if fine else 16)
    # Long uninterrupted central armour, tapering into a raised leading edge.
    trunk.patch(
        f.plate,
        pearl,
        0.029,
        0.994,
        -0.50,
        0.50,
        58 if fine else 18,
        9 if fine else 4,
        1.092,
        0.967,
        0.012,
        rise=0.045,
        arch=0.012,
        taper=0.31,
    )
    for side in (-1, 1):

        def angles(a, b):
            return sorted((side * a, side * b))

        for k, (lo, hi, a, b, col, sweep, taper) in enumerate(
            [
                (0.009, 0.279, 0.53, 1.96, amber, -0.034, 0.024),
                (0.267, 0.632, 0.478, 1.844, white, -0.061, 0.14),
                (0.60, 0.989, 0.374, 1.79, pearl, -0.028, 0.092),
                (0.028, 0.374, 1.99, 3.121, steel, -0.027, 0.064),
                (0.39, 0.794, 1.86, 3.1, bronze, 0.082, 0.082),
                (0.788, 0.994, 1.83, 3.128, gold, -0.015, 0.212),
            ]
        ):
            trunk.patch(
                f.plate,
                col,
                lo,
                hi,
                *angles(a, b),
                20 if fine else 8,
                9 if fine else 4,
                1.084,
                0.987,
                0.024,
                skew=sweep * side,
                taper=taper,
                rise=0.061
            )
        windowband(f, trunk, side, 0.323, 0.615, 1.279, 0.084, 39, 1.151, 0.011)
        windowband(f, trunk, side, 0.669, 0.898, 1.218, 0.112, 27, 1.166, 0.014)
        if fine:
            pressure_race(f, trunk, 0.57, 0.908, side * 0.789, 0.115, 1.205, 17, side)
            pressure_race(f, trunk, 0.27, 0.612, side * 1.637, 0.104, 1.19, 12, side)
            pressure_race(f, trunk, 0.19, 0.638, side * 2.788, 0.133, 1.164, 18, side)
            for j, theta in enumerate([0.32, 0.49, 1.02, 1.565, 1.785, 2.036, 2.70]):
                a, b = angles(theta - 0.021, theta + 0.021)
                trunk.patch(
                    f.bits,
                    gold if j in (0, 2, 5) else bronze,
                    0.077,
                    0.965,
                    a,
                    b,
                    53,
                    2,
                    1.149,
                    1.041,
                    0.008,
                    rise=0.026,
                )
            for j, (x, y) in enumerate(
                [
                    (0.069, 0.18),
                    (0.189, 0.281),
                    (0.287, 0.384),
                    (0.391, 0.462),
                    (0.47, 0.59),
                    (0.6, 0.74),
                    (0.75, 0.91),
                ]
            ):
                trunk.patch(
                    f.plate,
                    f.badge if j == 4 else pearl,
                    x,
                    y,
                    *angles(0.50, 0.96),
                    9,
                    5,
                    1.173,
                    1.069,
                    0.029,
                    skew=-0.033 * side,
                    arch=0.011,
                    taper=0.13
                )
                if j in (2, 5, 6):
                    trunk.patch(
                        f.glow, cream, x + 0.008, y - 0.008, *angles(0.417, 0.438), 9, 1, 1.171, None, 0
                    )
            for j in range(19):
                u = 0.072 + 0.032 * j
                trunk.patch(
                    f.plate,
                    amber if j % 5 == 0 else steel,
                    u,
                    u + 0.017,
                    *angles(2.16, 2.65),
                    2,
                    5,
                    1.162,
                    1.046,
                    0.071,
                    skew=-side * 0.022,
                    taper=0.18
                )
        # Curved buttresses, below a narrow upper deck. Negative space
        # grows amidships, then closes where the two shoulders join the bow.
        sidebody = loft(
            [
                (-4.18, -0.228, 0.986, 0.312, 0.36),
                (-3.701, -0.209, 1.222, 0.51, 0.474),
                (-2.67, -0.194, 1.448, 0.593, 0.547),
                (-1.034, -0.381, 1.46, 0.511, 0.391),
                (0.583, -0.315, 1.293, 0.341, 0.271),
                (2.076, -0.185, 0.961, 0.248, 0.212),
                (3.487, 0.279, 0.602, 0.187, 0.135),
                (4.41, 0.422, 0.256, 0.029, 0.023),
            ],
            0.811,
            axes=(X, Y, side * Z),
            camber=-0.104,
        )
        sidebody.body(f.body, steel, 49 if fine else 17, 24 if fine else 10)
        for j in range(5):
            a = -0.66 + j * tau / 5
            col = (pearl, white, amber, bronze, steel)[j]
            sidebody.patch(
                f.plate,
                col,
                0.004,
                0.999,
                a,
                a + 1.167,
                44 if fine else 14,
                6 if fine else 2,
                1.088,
                0.95,
                0.011,
                taper=0.081,
                rise=0.051,
            )
        if fine:
            windowband(f, sidebody, 1, 0.15, 0.696, 1.67, 0.108, 51, 1.158, 0.004)
            pressure_race(f, sidebody, 0.217, 0.776, 0.991, 0.199, 1.181, 16)
            pressure_race(f, sidebody, 0.087, 0.611, 2.295, 0.177, 1.161, 17)
            for marker in (0.182, 0.288, 0.619):
                mast(f, sidebody.point(marker, -0.152, 1.072), 0.123)
            for j in range(9):
                a = 0.086 + 0.078 * j
                sidebody.patch(
                    f.plate,
                    f.badge if j == 2 else (gold if j < 2 else white),
                    a,
                    a + 0.07,
                    -0.152,
                    0.54,
                    5,
                    4,
                    1.19,
                    1.01,
                    0.051,
                    skew=-0.042,
                    taper=0.23,
                )
                sidebody.patch(
                    f.glow,
                    ice if j % 3 == 0 else cream,
                    a,
                    a + 0.05,
                    2.0,
                    2.036,
                    5,
                    1,
                    1.172,
                    None,
                    0.021,
                )
        thrust(f, -4.49, -0.221, side * 1.033, 0.363, 2.74)
        blades(f, side)
    # Two crescent spines rise out of the curved deck, without rectangular
    # bridge boxes. A recessed belt of windows indicates the command decks.
    bridge = loft(
        [
            (-3.78, 0.932, 0, 0.186, 0.489),
            (-2.93, 1.29, 0, 0.446, 0.597),
            (-2.14, 1.478, 0, 0.334, 0.427),
            (-1.021, 1.256, 0, 0.194, 0.224),
            (0.39, 0.713, 0, 0.041, 0.065),
        ],
        0.8,
    )
    bridge.body(f.body, amber, 29 if fine else 11, 22 if fine else 10)
    bridge.patch(
        f.plate,
        white,
        0.036,
        0.98,
        -1.027,
        1.027,
        27 if fine else 9,
        11 if fine else 5,
        1.09,
        0.953,
        0.035,
        arch=0.046,
        rise=0.131,
    )
    for s in (-1, 1):
        windowband(f, bridge, s, 0.14, 0.766, 1.29, 0.165, 23)
        if fine:
            pressure_race(f, bridge, 0.201, 0.794, 0.923 * s, 0.16, 1.216, 11, s)
            for i in range(7):
                lo = 0.214 + i * 0.077
                a, b = sorted((s * 0.095, s * 0.742))
                bridge.patch(
                    f.plate,
                    pearl if i not in (1, 4) else amber,
                    lo,
                    lo + 0.069,
                    a,
                    b,
                    4,
                    6,
                    1.249,
                    1.071,
                    0.03,
                    skew=-s * 0.052,
                    rise=0.061,
                )
                bridge.patch(
                    f.bits,
                    bronze,
                    lo + 0.009,
                    lo + 0.016,
                    a,
                    b,
                    2,
                    6,
                    1.268,
                    1.214,
                    0.031,
                    skew=-s * 0.052,
                )
                bridge.patch(
                    f.glow,
                    ice if i % 3 else cream,
                    lo + 0.015,
                    lo + 0.047,
                    s * 0.751 - 0.031,
                    s * 0.751 + 0.031,
                    2,
                    1,
                    1.253,
                    None,
                    0,
                )
    torc(f)
    bastions(f, trunk)
    blade = loft(
        [
            (0.336, -1.187, 0, 1.872, 0.424),
            (0.902, -1.871, 0, 1.61, 0.416),
            (1.481, -2.777, 0, 0.991, 0.244),
            (2.074, -3.393, 0, 0.473, 0.154),
            (2.615, -3.583, 0, 0.139, 0.051),
            (2.746, -3.647, 0, 0.027, 0.014),
        ],
        0.933,
        axes=(-Y, X, Z),
        camber=0.056,
    )
    blade.body(f.body, bronze, 29 if fine else 11, 20 if fine else 10)
    for k in range(4):
        a = k * pi * 0.5 - 0.704
        blade.patch(
            f.plate,
            (gold, pearl, amber, pearl)[k],
            0.034,
            0.985,
            a,
            a + 1.408,
            26 if fine else 9,
            6 if fine else 3,
            1.104,
            0.991,
            0.013,
            skew=0.019,
            taper=0.131,
        )
    if fine:
        for s in [-1, 1]:
            pressure_race(f, blade, 0.103, 0.589, s * 1.424, 0.18, 1.178, 9, s)
            windowband(f, blade, s, 0.22, 0.684, 1.796, 0.117, 36, 1.165)
    for k in range(6):
        a = tau * (k + 0.5) / 6
        thrust(f, -4.983, 0.644 * cos(a), 0.644 * sin(a), 0.284, 2.22)
    thrust(f, -5.096, 0, 0, 0.318, 2.05)


def bastions(f, spine):
    # Docking openings sit between two long swept lips, clear of the
    # main hull. Ship-scale lights help distinguish the bays from windows.
    from streamform import aperture

    for s in (-1, 1):
        rail = loft(
            [
                (-3.53, -0.198, 1.384, 0.067, 0.126),
                (-3.10, -0.205, 1.68, 0.36, 0.282),
                (-2.32, -0.24, 1.794, 0.394, 0.314),
                (-1.47, -0.302, 1.864, 0.317, 0.289),
                (-0.431, -0.394, 1.786, 0.291, 0.252),
                (0.137, -0.395, 1.628, 0.246, 0.19),
                (0.85, -0.362, 1.413, 0.107, 0.093),
                (1.294, -0.3, 1.11, 0.032, 0.049),
            ],
            0.63,
            axes=(X, Y, s * Z),
        )
        rail.body(f.body, dark, 23 if not f.far else 10, 14 if not f.far else 8)
        for j, y in enumerate([0.24, 2.97]):
            rail.patch(
                f.plate,
                pearl if j else gold,
                0.014,
                0.994,
                y - 0.666,
                y + 0.742,
                21 if not f.far else 8,
                5 if not f.far else 2,
                1.126,
                0.98,
                0.034,
                skew=0.008,
                taper=0.36,
                rise=0.131,
            )
        if f.far:
            continue
        windowband(f, rail, 1, 0.103, 0.784, 0.98, 0.11, 47, 1.152, 0.009)
        for i, (x, y, z, r) in enumerate(
            [
                (-2.792, -0.288, 1.956, 0.299),
                (-2.083, -0.35, 2.119, 0.338),
                (-1.388, -0.397, 2.149, 0.326),
                (-0.715, -0.446, 2.083, 0.304),
                (-0.172, -0.46, 1.956, 0.215),
            ]
        ):
            pos = V((x, y, s * z)) + s * Z * 0.095
            u = (X - Y * 0.086 + Z * s * (0.148 - i * 0.062)).normalized()
            aperture(
                f.bits,
                f.glow,
                pos,
                u * (r * 0.81 * s),
                Y * (r * 0.504),
                r * 0.98,
                (glass, iron, steel, amber, dark, ice, cream),
                res=18,
                exp=0.435,
            )
            airlock(f, pos, u * (r * 0.81 * s), Y * (r * 0.504), r * 0.98)
            for k in range(3):
                a = V((x - r * 0.83 + k * 0.065, y + 0.138, s * (z + 0.042)))
                b = a + V((0.064, 0.091, -s * 0.154))
                tube(
                    f.bits,
                    gold if k == 1 else bronze,
                    lambda t: a.lerp(b, t) + Y * (0.024 * sin(pi * t)),
                    0.014,
                    4,
                    5,
                    X,
                )
        for j in range(6):
            start = 0.072 + j * 0.116
            rail.patch(
                f.plate,
                amber if j % 2 else umber,
                start,
                start + 0.107,
                -0.27,
                0.697,
                5,
                4,
                1.29,
                1.012,
                0.047,
                skew=0.039,
                taper=0.25,
            )
        # Torc has its own flying supports. Their feet grow into the deck.
        support = loft(
            [
                (0.481, -2.18, 0.939, 0.472, 0.421),
                (0.921, -2.274, 1.132, 0.414, 0.305),
                (1.338, -2.237, 1.29, 0.279, 0.236),
                (1.792, -2.063, 1.28, 0.252, 0.156),
                (2.13, -1.702, 0.847, 0.219, 0.069),
                (2.314, -1.551, 0.637, 0.043, 0.036),
            ],
            0.812,
            axes=(Y, X, Z * s),
        )
        support.body(f.ribs, steel, 18, 10)
        support.patch(f.plate, gold, 0.098, 0.977, -0.85, 1.177, 14, 6, 1.122, 0.961, 0.056, rise=0.154)
        support.patch(f.plate, amber, 0.142, 0.863, 1.311, 3.567, 14, 7, 1.093, 0.992, 0.026)
        for a in [0.121, 0.445, 2.542]:
            support.patch(
                f.glow if a == 0.445 else f.plate,
                ice if a == 0.445 else pearl,
                0.163,
                0.773,
                a,
                a + 0.061,
                13,
                1,
                1.26,
                1.156,
                0,
            )
        # A line of inward-raked cooling fins protects the lower bearing.
        for j in range(8):
            x = -3.88 + j * 0.298
            a = V((x, -0.508, (1.036 + 0.226 * sin(j * 0.36)) * s))
            b = V((x - 0.47, -1.009 - 0.24 * sin(j * 0.422), s * (1.401 + 0.207 * sin(j * 0.45))))
            foil = Skin(
                lambda t: (
                    a.lerp(b, t) + Y * 0.063 * sin(pi * t),
                    X * (0.186 - 0.124 * t),
                    Z * (0.069 - 0.037 * t),
                ),
                0.71,
            )
            foil.body(f.bits, steel if j % 3 else bronze, 6, 8)
            foil.patch(f.bits, amber, 0.04, 0.926, -0.761, 1.236, 5, 3, 1.184, 0.984, 0.023)
        # Fixed broadside rangefinder with recessed bore.
        lance = loft(
            [
                (0.716, 0.269, 0.69, 0.082, 0.102),
                (1.303, 0.331, 0.756, 0.258, 0.272),
                (2.049, 0.461, 0.806, 0.303, 0.224),
                (2.913, 0.571, 0.71, 0.169, 0.188),
                (3.92, 0.779, 0.485, 0.119, 0.124),
                (4.336, 0.827, 0.449, 0.083, 0.078),
            ],
            0.816,
            axes=(X, Y, s * Z),
        )
        lance.body(f.body, dark, 22, 15)
        for i in range(4):
            a = -0.616 + i * pi / 2
            lance.patch(
                f.plate,
                (pearl, bronze, steel, gold)[i],
                0.008,
                0.967,
                a,
                a + 1.286,
                18,
                5,
                1.129,
                0.967,
                0.023,
                taper=0.16,
                skew=0.014,
            )
        windowband(f, lance, 1, 0.167, 0.561, 1.304, 0.151, 27, 1.166, 0.019)
        pressure_race(f, lance, 0.132, 0.794, 0.554, 0.216, 1.207, 15)
        array(f, (-2.44, 1.566, 0.261 * s), 1.197, 0.288, s)
        array(f, (1.981, 0.71, 0.145 * s), 0.795, 0.238, s)
        mast(f, (-2.31, 1.892, 0.131 * s), 0.353)
        for j in range(4):
            a = 1.344 + j * 0.285
            mast(f, (a, 0.648 + 0.056 * j, 0.126 * s), 0.161 + 0.022 * j)
        aperture(
            f.bits,
            f.glow,
            (4.449, 0.832, 0.447 * s),
            Y * 0.092,
            Z * 0.088,
            0.161,
            (glass, iron, bronze, gold, dark, f.ion, ice),
            res=16,
            exp=0.88,
        )
        # Machined inspection hatches inset into the pressure deck.
        for i in range(9):
            at = 0.27 + 0.039 * i
            a0, a1 = sorted((0.568 * s, 0.931 * s))
            spine.patch(f.bits, iron, at, at + 0.032, a0, a1, 4, 3, 1.198, 1.131, 0.045, skew=-s * 0.013)
            for j in range(3):
                b = at + 0.009 * j + 0.003
                spine.patch(
                    f.bits,
                    steel if j != 2 else amber,
                    b,
                    b + 0.006,
                    a0 + 0.037,
                    a1 - 0.026,
                    2,
                    3,
                    1.21,
                    1.18,
                    0,
                    skew=-s * 0.011,
                )
    if not f.far:
        tower(f, -2.55, 1.727, 0.83, -0.48)
        tower(f, 2.386, 0.961, 0.424, -0.27)
        for j in range(8):
            a = 0.28 + j * 0.039
            spine.patch(
                f.bits,
                amber if j % 4 == 0 else steel,
                a,
                a + 0.032,
                -0.204,
                0.204,
                4,
                4,
                1.151,
                1.041,
                0.018,
                arch=0.009,
            )


def tower(f, x, y, h, sweep):
    # Narrow racing blades above nested, glazed pressure decks.
    shape = loft(
        [
            (0, 0, 0, 0.683, 0.335),
            (0.24, -0.014, 0, 0.598, 0.297),
            (0.39, -0.096, 0, 0.31, 0.244),
            (0.61, -0.138, 0, 0.279, 0.139),
            (0.71, -0.202, 0, 0.203, 0.12),
            (1.0, sweep, 0, 0.018, 0.028),
        ],
        0.658,
        (x, y - 0.159, 0),
        axes=(Y * h, X * h, Z * h),
    )
    shape.body(f.body, iron, 22, 14)
    for j, (low, hi, tone) in enumerate(
        [(0.049, 0.217, bronze), (0.252, 0.363, pearl), (0.425, 0.562, gold), (0.615, 0.979, amber)]
    ):
        shape.patch(
            f.plate, tone, low, hi, -3.098, 3.098, 7, 19, 1.13, 0.986, 0.056, skew=0.028, rise=0.065
        )
        shape.patch(
            f.glow,
            ice if j == 1 else cream,
            hi + 0.008,
            hi + 0.024,
            -3.094,
            3.094,
            1,
            16,
            1.064,
            None,
            0,
            skew=0.028,
        )
    for j in range(5):
        u = 0.088 * j - 0.127
        a = V((x + u * h, y - 0.051, h * 0.066 * ((j % 2) * 2 - 1)))
        b = a + V((sweep * 0.26, h * (0.727 + 0.30 * cos(j * 3.527)), 0))
        tube(f.bits, gold, lambda t: a.lerp(b, t), 0.009 * h, 3, 5, Z)
        tube(f.glow, cream, lambda t: b.lerp(b + Y * (0.019 * h), t), 0.009 * h, 3, 5, Z)
