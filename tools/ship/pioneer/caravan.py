"""TT-32 迁徙之山. A slow, armoured convoy in one pressure envelope.

Tapering stepped bastions sit on a long inhabited terrace. Slotted
copper oversails break up the stern. The lateral roads arch around the
settlement so that a view from above reveals the narrow service decks.
"""

from math import pi, sin, cos
from arsenal import Detail
from streamform import X, Y, Z, V
from lantern import mast

black = 0x16191E
wrought = 0x373332
basalt = 0x594D46
oxide = 0x95523B
clay = 0xB8754C
chrome = 0xC6AEA0
sand = 0xD5B682
pale = 0xDBD0AF
fire = 0xFF9B55
ice = 0x97E8FA


def terraces(d):
    main = d.form(
        [
            (-4.652, -0.044, 0, 0.663, 1.247),
            (-4.139, 0.021, 0, 0.813, 1.429),
            (-3.571, 0.078, 0, 1.046, 1.377),
            (-2.272, 0.201, 0, 0.911, 1.276),
            (-0.836, 0.183, 0, 0.696, 1.12),
            (0.273, 0.121, 0, 0.604, 1.01),
            (1.507, 0.034, 0, 0.647, 0.942),
            (2.173, 0.023, 0, 0.802, 0.848),
            (3.411, -0.105, 0, 0.649, 0.662),
            (4.528, -0.241, 0, 0.462, 0.547),
            (4.94, -0.286, 0, 0.129, 0.331),
        ],
        wrought,
        0.481,
        n=48,
        m=28,
    )
    for hand in (-1, 1):

        def cut(x, y):
            return sorted((hand * x, hand * y))

        d.leaf(
            main,
            basalt,
            0.033,
            0.872,
            *cut(0.628, 1.059),
            1.077,
            0.946,
            42,
            7,
            0.011,
            taper=0.277,
            curl=0.143 * hand,
            arch=0.07,
        )
        d.panes(main, hand * 1.284, 0.116, 0.052, 0.899, 109, 1.038, (sand, fire))
        d.panes(main, hand * 1.573, 0.108, 0.081, 0.844, 96, 1.049)
        d.race(main, hand * 1.911, 0.192, 0.089, 0.861, 36, 1.056)
        d.leaf(main, oxide, 0.029, 0.964, *cut(2.28, 2.961), 1.121, 0.991, 35, 7, 0.012, arch=0.029, taper=0.067, rise=0.014)
        d.run(main, fire, 0.113, 0.846, hand * 2.214, 0.016, 1.086, 29, True, low=True)
        d.louvres(main, 0.293, 0.728, *cut(2.577, 2.827), 26, basalt, 1.21, 1.151, skew=hand * 0.009)
        d.seams(
            main, 0.091, 0.632, *cut(0.716, 1.023), 26, 4, 1.101, skew=-hand * 0.0036, shade=(wrought, basalt, basalt, oxide)
        )
        for i in range(6):
            start = 0.094 + i * 0.127
            d.leaf(
                main,
                basalt if i % 3 else clay,
                start,
                start + 0.0076,
                *cut(1.037, 2.189),
                1.128,
                0.967,
                1,
                11,
                0.011,
                skew=-hand * 0.024,
                arch=0.012,
                out=d.ribs,
            )
    # Long underslung keel. Its navigational marks are visible from below.
    keel = d.form(
        [
            (-4.51, -0.619, 0, 0.216, 0.591),
            (-3.577, -0.926, 0, 0.294, 0.769),
            (-1.049, -0.617, 0, 0.271, 0.665),
            (0.863, -0.627, 0, 0.216, 0.509),
            (2.077, -0.839, 0, 0.251, 0.408),
            (3.224, -0.913, 0, 0.168, 0.322),
            (4.19, -0.706, 0, 0.096, 0.31),
        ],
        wrought,
        0.521,
        n=34,
        m=18,
    )
    d.leaf(keel, clay, 0.091, 0.835, pi - 0.59, pi + 0.59, 1.145, 0.949, 28, 4, 0.017, taper=0.448)
    d.race(keel, pi, 0.268, 0.186, 0.659, 21, 1.146)
    for h in (-1, 1):
        d.panes(keel, h * 1.784, 0.169, 0.185, 0.894, 40, 1.04)
        d.bell(-4.966, -0.393, 0.462 * h, 0.422, 2.388, 12)
        d.bell(-4.857, 0.441, 0.463 * h, 0.432, 2.172, 12)
        d.bell(-4.999, 0.054, 1.571 * h, 0.49, 2.196, 13)
    return main


def steppe(d):
    # A saddle traverses the upper decks, seen between the two inhabited
    # gunwales. Tiers follow different knots, so the forward step can
    # cantilever over a deep gallery without a staircase of stacked pods.
    hall = d.form(
        [
            (-4.13, 0.864, 0, 0.092, 0.633),
            (-3.54, 1.078, 0, 0.289, 0.869),
            (-2.47, 1.18, 0.039, 0.476, 1.039),
            (-1.29, 1.27, 0.012, 0.718, 1.026),
            (-0.498, 1.258, 0, 0.764, 0.92),
            (0.059, 1.174, 0, 0.673, 0.874),
            (0.816, 1.073, 0, 0.591, 0.821),
            (1.24, 0.762, 0, 0.47, 0.693),
            (2.12, 0.716, 0, 0.373, 0.635),
            (3.242, 0.509, 0, 0.169, 0.457),
            (3.721, 0.417, 0, 0.068, 0.239),
        ],
        black,
        0.474,
        n=46,
        m=28,
        out=d.bridge,
    )
    d.leaf(hall, oxide, 0.03, 0.867, -0.775, 0.775, 1.125, 0.97, 31, 10, 0.012, arch=0.103, taper=0.256)
    d.louvres(hall, 0.105, 0.298, -0.414, 0.325, 17, basalt, 1.224, 1.13, skew=0.018)
    d.seams(hall, 0.31, 0.64, -0.544, 0.577, 13, 7, 1.164, 0.004, shade=(wrought, basalt, oxide, basalt))
    for h in (-1, 1):

        def slit(a, b):
            return sorted((a * h, b * h))

        d.panes(hall, h * 1.228, 0.156, 0.065, 0.897, 91, 1.066)
        d.panes(hall, h * 1.671, 0.166, 0.123, 0.84, 116, 1.055, (ice, pale))
        d.leaf(hall, oxide, 0.241, 0.791, *slit(1.402, 1.48), 1.194, 0.932, 28, 3, 0.013, arch=0.066)
        d.leaf(hall, clay, 0.046, 0.891, *slit(1.917, 2.621), 1.12, 0.97, 38, 6, 0.015)
        d.race(hall, 2.044 * h, 0.068, 0.107, 0.757, 18, 1.131)
        for level in (1.385, 1.9):
            d.run(hall, fire, 0.256, 0.76, level * h, 0.013, 1.095, 33, True, low=True)
        for j in range(9):
            # Deep service buttresses span several decks, painted heads
            # alternate with paired status strips along the main road.
            start = 0.112 + j * 0.078
            for delta in (-0.003, 0.009):
                d.leaf(
                    hall,
                    basalt,
                    start + delta,
                    start + delta + 0.008,
                    *slit(0.716, 2.47),
                    1.16,
                    0.924,
                    1,
                    14,
                    0.052,
                    skew=h * 0.023,
                    out=d.ribs,
                )
            d.leaf(
                hall,
                clay if j % 4 else d.tint,
                start - 0.016,
                start + 0.013,
                *slit(0.951, 1.256),
                1.209,
                1.061,
                3,
                4,
                0.048,
                skew=h * 0.004,
                out=d.ribs,
            )
            if j % 2 == 1:
                continue
            d.run(hall, ice, start + 0.001, start + 0.012, h * 1.127, 0.071, 1.233, 3, True)
        ridge = d.form(
            [
                (-3.921, 1.066, 0.809, 0.104, 0.156),
                (-3.29, 1.303, 0.963, 0.214, 0.243),
                (-2.662, 1.546, 1.019, 0.315, 0.25),
                (-1.376, 1.811, 0.97, 0.252, 0.196),
                (0.062, 1.797, 0.864, 0.173, 0.229),
                (0.639, 1.531, 0.78, 0.131, 0.182),
                (1.17, 1.412, 0.604, 0.066, 0.082),
            ],
            wrought,
            0.456,
            axes=(X, Y, h * Z),
            n=25,
            m=16,
            out=d.bridge,
        )
        d.leaf(ridge, oxide, 0.027, 0.708, 0.182, 2.187, 1.165, 0.956, 17, 8, 0.017, skew=0.083, arch=0.164)
        d.leaf(ridge, sand, 0.134, 0.869, -1.211, 0.282, 1.143, 0.942, 19, 6, 0.016, arch=0.084, taper=0.45)
        d.seams(ridge, 0.442, 0.672, 0.412, 1.209, 11, 6, 1.174, shade=(clay, oxide, basalt, oxide))
        d.louvres(ridge, 0.197, 0.409, 1.26, 1.798, 11, wrought, 1.268, 1.211, skew=-0.029)
        d.run(ridge, ice, 0.204, 0.827, 1.906, 0.021, 1.197, 21, True)
        d.panes(ridge, 1.975, 0.144, 0.415, 0.841, 42, 1.182)
        # Copper runners rising aft of the shield.
        for z in range(4):

            def conduit(t):
                return ridge.point(0.125 + 0.662 * t, 0.08 + z * 0.144, 1.22) + Y * (0.287 * sin(t * pi))

            d.wire(conduit, clay if z == 1 else basalt, 0.023 if z == 2 else 0.017, Z, 21)
    # Asymmetric command head. One deep vent, broad forward glazing,
    # then long waveguides with successively smaller sensor spars.
    crest = d.form(
        [
            (-2.697, 1.627, 0.132, 0.109, 0.273),
            (-1.98, 1.924, 0.071, 0.328, 0.556),
            (-1.5, 2.107, -0.038, 0.458, 0.532),
            (-0.97, 2.119, -0.087, 0.428, 0.418),
            (-0.29, 1.951, -0.069, 0.298, 0.332),
            (0.733, 1.772, 0.027, 0.082, 0.271),
        ],
        wrought,
        0.451,
        n=26,
        m=18,
        out=d.bridge,
    )
    d.leaf(crest, oxide, 0.079, 0.814, -1.03, 0.972, 1.187, 0.984, 24, 7, 0.02, arch=0.23)
    d.louvres(crest, 0.153, 0.492, -0.676, 0.737, 17, wrought, 1.304, 1.205)
    d.command((-1.248, 2.486, -0.056), 0.607, 0.645, False)
    for h in (-1, 1):
        d.panes(crest, 1.278 * h, 0.159, 0.316, 0.892, 33, 1.074)
        d.race(crest, 1.766 * h, 0.167, 0.166, 0.818, 13, 1.074)
        fore = d.form(
            [
                (0.301, 1.105, 0.728, 0.05, 0.071),
                (0.75, 1.317, 0.871, 0.203, 0.21),
                (1.174, 1.12, 0.776, 0.296, 0.262),
                (1.523, 1.142, 0.733, 0.283, 0.245),
                (2.298, 0.979, 0.56, 0.215, 0.293),
                (3.114, 0.404, 0.416, 0.14, 0.129),
                (3.798, 0.154, 0.249, 0.113, 0.076),
            ],
            basalt,
            0.434,
            axes=(X, Y, Z * h),
            n=19,
            m=18,
            out=d.fin,
        )
        d.leaf(fore, clay, 0.061, 0.701, -1.172, 1.283, 1.139, 0.948, 18, 6, 0.018, skew=-0.068, arch=0.184)
        d.leaf(fore, d.tint, 0.218, 0.307, -1.126, 0.87, 1.174, 1.038, 5, 5, 0.019, skew=-0.067)
        d.panes(fore, 1.723, 0.269, 0.127, 0.79, 38, 1.043)
        d.louvres(fore, 0.381, 0.587, 0.412, 1.183, 9, basalt, 1.296, 1.229, 0.021)
        d.run(fore, pale, 0.323, 0.72, 1.242, 0.053, 1.209, 21)
        if not d.low:
            for j in range(10):
                u = 0.197 + j * 0.057
                mast(d.f, hall.point(u, 0.616 * h, 1.078), 0.233 + 0.383 * sin(j * 0.714) ** 2, 0.428)
    for h, x, y, z, v in [
        (1, -2.391, 1.786, 0.763, 0.962),
        (-1, -1.762, 1.918, 0.679, 0.957),
        (-1, 0.237, 1.672, 0.54, 0.791),
        (1, -0.456, 1.896, 0.621, 0.576),
    ]:
        base = V((x, y, h * z))
        crane = d.form(
            [
                (-0.172, 0, 0, 0.19, 0.143),
                (0.075, -0.037, 0.032, 0.206, 0.104),
                (0.683, -0.318, 0.185, 0.139, 0.083),
                (0.95, -0.586, 0.297, 0.068, 0.047),
                (1.184, -0.821, 0.367, 0.023, 0.029),
            ],
            basalt,
            0.524,
            axes=(Y * v, X, h * Z),
            origin=base,
            n=11,
            m=10,
            out=d.fin,
        )
        d.leaf(crane, clay, 0.148, 0.867, 0.946, 2.16, 1.16, 0.932, 11, 5, taper=0.199)
        d.run(crane, fire, 0.237, 0.718, 0.779, 0.06, 1.097, 11, True)
        tip = crane.frame(0.923)[0]
        for flip in (-1, 1):
            stem = base + X * (flip * 0.491) + Z * (h * 0.073)
            d.wire(lambda t: stem.lerp(tip, t), chrome, 0.009, Z, 4)


def wayfinder(d):
    # Forward boat bay and lookout in the gap between the outer sea walls.
    back = d.form(
        [
            (1.881, 0.404, 0, 0.129, 0.528),
            (2.485, 0.684, 0, 0.407, 0.467),
            (2.97, 0.762, 0, 0.263, 0.427),
            (3.965, 0.41, 0, 0.246, 0.356),
            (4.731, 0.029, 0, 0.365, 0.272),
            (5.075, -0.092, 0, 0.214, 0.114),
            (5.328, -0.163, 0, 0.058, 0.042),
        ],
        wrought,
        0.58,
        n=34,
        m=16,
        out=d.bridge,
    )
    d.leaf(back, oxide, 0.034, 0.899, -0.807, 0.758, 1.159, 0.978, 22, 5, taper=0.298, arch=0.061)
    d.race(back, 0, 0.315, 0.184, 0.74, 21, 1.239)
    for h in (-1, 1):
        d.panes(back, 1.422 * h, 0.186, 0.112, 0.914, 48, 1.07)
        d.run(back, fire, 0.126, 0.816, 1.037 * h, 0.039, 1.077, 18, True)
        top = back.point(0.474, 0.211 * h, 1.194)
        if not d.low:
            mast(d.f, top, 0.42 if h == 1 else 0.324, 0.38)
        # Umbilical piping from outer conduits to matching rotor shrouds.
        web = d.form(
            [
                (-4.665, -0.053, 1.027, 0.185, 0.211),
                (-4.343, 0.042, 1.073, 0.396, 0.341),
                (-3.72, 0.344, 1.209, 0.578, 0.417),
                (-3.377, 0.525, 1.363, 0.502, 0.296),
                (-2.76, 0.708, 1.317, 0.397, 0.229),
                (-1.233, 0.396, 1.278, 0.177, 0.173),
            ],
            basalt,
            0.513,
            axes=(X, Y, h * Z),
            n=24,
            m=18,
            out=d.motor,
        )
        d.leaf(web, oxide, 0.063, 0.807, -1.204, 1.352, 1.081, 0.937, 18, 7, skew=-0.102, arch=0.113, rise=0.065)
        d.louvres(web, 0.164, 0.474, -0.838, 0.379, 15, wrought, 1.233, 1.166, -0.048)
        d.race(web, 1.016, 0.214, 0.164, 0.678, 17, 1.176)
        for j in range(4):
            d.wire(
                lambda t: web.point(0.021 + 0.68 * t, -1.218 + 0.154 * j, 1.163) + Y * (0.095 * sin(t * pi)),
                clay if j == 0 else wrought,
                0.026,
                Z,
                21,
            )
        if d.low:
            continue
        for px, py, pz, r in [(-4.604, -0.393, 0.462, 0.425), (-4.601, 0.441, 0.463, 0.431), (-4.623, 0.054, 1.571, 0.49)]:
            shoulder = V((px, py, pz * h))
            for j in range(5):
                t = pi * (0.11 + 0.199 * j)
                v = Y * cos(t) + h * Z * sin(t)
                n = Y * sin(t) - h * Z * cos(t)
                pt = shoulder + v * r
                d.wire(lambda u: pt + X * (u * 0.599) + v * (0.054 + 0.096 * sin(u * pi)), basalt, 0.028, n, 8)
                d.wire(lambda u: pt + X * (u * 0.512) + v * (0.052 + 0.077 * sin(u * pi)) + n * 0.038, chrome, 0.009, n, 8)
    if not d.low:
        for k in range(2):
            a = -0.61 + 0.32 * k
            d.wire(lambda t: back.point(0.453 + 0.418 * t, a, 1.29), clay, 0.016, Z, 16)


def caravan(f):
    d = Detail(f, (black, wrought, basalt, oxide, sand, chrome, fire, ice))
    main = terraces(d)
    steppe(d)
    wayfinder(d)
    for h in (-1, 1):
        road = d.form(
            [
                (-4.552, 0.045, 1.474, 0.451, 0.471),
                (-3.986, 0.068, 1.605, 0.621, 0.563),
                (-3.13, 0.077, 1.633, 0.732, 0.594),
                (-2.583, -0.001, 1.645, 0.684, 0.531),
                (-1.237, -0.163, 1.697, 0.521, 0.434),
                (0.049, -0.218, 1.691, 0.393, 0.286),
                (1.158, -0.155, 1.567, 0.376, 0.271),
                (2.367, -0.068, 1.358, 0.454, 0.346),
                (3.746, -0.245, 0.889, 0.438, 0.278),
                (4.648, -0.293, 0.581, 0.231, 0.172),
                (4.95, -0.301, 0.297, 0.092, 0.06),
            ],
            wrought,
            0.54,
            axes=(X, Y, h * Z),
            n=48,
            m=20,
        )
        d.leaf(
            road,
            oxide,
            0.013,
            0.41,
            -1.116,
            1.048,
            1.081,
            0.982,
            21,
            9,
            0.015,
            skew=-0.016,
            arch=0.153,
            taper=0.298,
            rise=0.114,
        )
        d.leaf(road, pale, 0.072, 0.267, 0.113, 0.566, 1.209, 1.12, 9, 4, 0.016, skew=-0.041, taper=0.3)
        d.leaf(road, d.tint, 0.108, 0.173, -0.858, 0.384, 1.234, 1.113, 5, 5, 0.017, skew=-0.02)
        d.panes(road, 1.091, 0.107, 0.111, 0.811, 72, 1.093)
        d.panes(road, 1.937, 0.097, 0.061, 0.818, 62)
        d.louvres(road, 0.048, 0.289, 2.233, 2.697, 18, wrought, 1.13, 1.052)
        d.seams(road, 0.018, 0.106, 0.874, 1.71, 6, 7, 1.109, 0.0025, (wrought, basalt, wrought, oxide))
        d.locks(road, 0.086, 0.394, 6, 0.147, 0.105, 0.164, level=1.159)
        d.race(road, 1.495, 0.214, 0.427, 0.916, 21, 1.064)
        d.leaf(road, clay, 0.404, 0.921, -0.733, 0.691, 1.11, 0.96, 26, 6, 0.021, arch=0.118)
        d.leaf(road, basalt, 0.342, 0.906, 2.309, 4.195, 1.11, 0.963, 24, 6, 0.018, skew=-0.095, taper=0.041, rise=0.108)
        d.louvres(road, 0.511, 0.71, -0.391, 0.418, 14, wrought, 1.185, 1.146, skew=0.025)
        d.race(road, 2.866, 0.216, 0.147, 0.712, 18, 1.216)
        d.seams(road, 0.225, 0.404, -0.501, 0.613, 10, 6, 1.211, shade=(basalt, oxide, oxide, clay), skew=-0.004)
        for j in range(4):
            x = -2.921 + j * 1.265
            hgt = 0.841 if j < 2 else 0.654
            spar = d.form(
                [
                    (-0.417, 0, 0, 0.41, 0.305),
                    (0.039, -0.039, 0, 0.59, 0.334),
                    (0.516, -0.143, 0, 0.532, 0.153),
                    (0.833, -0.345, 0, 0.466, 0.083),
                    (1.078, -0.672, 0, 0.213, 0.034),
                ],
                oxide,
                0.568,
                axes=(-Y * hgt, X, Z * h),
                origin=(x, -0.461, 1.49 * h),
                n=12,
                m=14,
                out=d.fin,
            )
            d.leaf(spar, sand if j != 1 else d.tint, 0.377, 0.924, 0.736, 2.49, 1.107, 0.974, 7, 4, taper=0.345, skew=-0.166)
            d.louvres(spar, 0.369, 0.793, -2.343, -0.876, 6, chrome, 1.159, 1.09)
            if d.low:
                continue
            for a in (1.201, 1.351):
                d.run(spar, wrought, 0.451, 0.825, a, 0.036, 1.116, 8)
            # A fixed spoke crosses each of the longitudinal service slots.
            d.form(
                [
                    (0.791, 0.052, 0.213, 0.173, 0.334),
                    (1.04, 0.112, 0.184, 0.196, 0.322),
                    (1.411, 0.04, 0.107, 0.182, 0.379),
                    (1.81, -0.024, 0.007, 0.071, 0.171),
                ],
                basalt,
                0.578,
                axes=(Z * h, Y, X),
                origin=(x, -0.174, 0),
                n=7,
                m=8,
                out=d.ribs,
            )
        # Above the injector alleys the decks cantilever over a track of
        # separate approach bays. The walkways stay behind the door sills.
        d.louvres(road, 0.126, 0.387, 1.753, 1.873, 32, basalt, 1.089, 1.044, skew=-0.005)
        d.run(road, fire, 0.069, 0.394, 1.686, 0.0045, 1.063, 29, True)
        d.run(road, sand, 0.083, 0.39, 1.317, 0.014, 1.057, 29)
        d.race(road, 0.966, 0.13, 0.099, 0.356, 15, 1.124)
        if not d.low:
            for j in range(7):
                start = 0.081 + (0.394 - 0.086) * j / 6
                d.leaf(
                    road,
                    basalt,
                    start,
                    start + 0.01,
                    1.203,
                    1.904,
                    1.127,
                    0.993,
                    2,
                    8,
                    0.023,
                    skew=0.0015,
                    rise=0.025,
                    out=d.ribs,
                )
                d.run(road, ice, start + 0.003, start + 0.006, 1.443, 0.082, 1.156, 3, True)
        # A deep breakwater on two thrust bearings, offset cutting edge
        # and three long trim strips above the re-entry windows.
        wall = d.form(
            [
                (1.216, -0.061, 1.539, 0.123, 0.193),
                (1.814, 0.117, 1.546, 0.321, 0.363),
                (2.323, 0.291, 1.438, 0.499, 0.56),
                (2.697, 0.321, 1.358, 0.462, 0.547),
                (3.305, 0.177, 1.129, 0.399, 0.501),
                (4.161, 0.079, 0.882, 0.293, 0.428),
                (4.88, 0.011, 0.555, 0.233, 0.32),
                (5.119, -0.021, 0.416, 0.143, 0.253),
                (5.214, -0.067, 0.367, 0.048, 0.144),
            ],
            black,
            0.492,
            axes=(X, Y, h * Z),
            n=38,
            m=20,
            out=d.plate,
        )
        d.leaf(wall, oxide, 0.027, 0.924, -1.149, 1.162, 1.087, 0.988, 25, 8, 0.019, skew=-0.105, arch=0.115, taper=0.19)
        d.leaf(wall, clay, 0.129, 0.827, 0.295, 0.963, 1.19, 1.017, 25, 4, 0.023, skew=-0.023, arch=0.041, taper=0.079)
        d.leaf(wall, chrome, 0.329, 0.931, 1.124, 1.29, 1.121, 0.978, 19, 3, 0.042, skew=-0.084, arch=0.135, taper=0.18)
        d.seams(wall, 0.276, 0.663, -0.924, 0.128, 11, 6, 1.173, skew=-0.012, shade=(oxide, clay, oxide, basalt))
        d.seams(wall, 0.271, 0.54, 0.512, 0.811, 12, 3, 1.241, skew=-0.006, shade=(oxide, oxide, clay, clay))
        d.race(wall, 1.452, 0.104, 0.167, 0.79, 21, 1.062)
        d.panes(wall, 1.683, 0.146, 0.205, 0.894, 62, 1.073, (fire, pale))
        d.leaf(wall, basalt, 0.112, 0.924, 1.94, 2.994, 1.124, 0.982, 28, 6, 0.015, skew=-0.065, arch=0.186, taper=0.132)
        d.louvres(wall, 0.213, 0.563, 2.076, 2.684, 17, wrought, 1.234, 1.146, skew=-0.044)
        d.run(wall, fire, 0.269, 0.837, 1.828, 0.014, 1.076, 23, True, low=True)
        d.leaf(wall, d.tint, 0.247, 0.366, 0.042, 1.275, 1.243, 0.984, 7, 8, 0.041, skew=-0.07, taper=0.084)
        for i in range(3):
            v = 0.36 + 0.143 * i
            d.leaf(
                wall,
                sand if i == 2 else basalt,
                v,
                v + 0.019,
                0.771,
                1.639,
                1.248,
                0.912,
                2,
                9,
                0.037,
                skew=-0.083,
                taper=0.151,
                rise=0.028,
                out=d.ribs,
            )
            d.run(wall, ice, v - 0.032, v + 0.042, 0.911, 0.013, 1.257, 8, True)
        if d.low:
            continue

        # Crossed supports between the shoulders and the walkable decks.
        def attachment(x):
            return main.point((x + 4.652) / 9.592, h * 1.021, 1.072)

        def bearing(x):
            return road.point((x + 4.552) / 9.502, -0.265, 1.038)

        d.wire(lambda t: attachment(-1.813 + 3.195 * t), basalt, 0.081, Z, 32, 8)
        d.wire(lambda t: bearing(-1.813 + 3.195 * t) + Y * 0.033, wrought, 0.068, Z, 32, 8)
        for j in range(4):
            px = -1.668 + j * 0.756
            for sign in (-1, 1):
                B = attachment(px + (0.549 if sign == 1 else 0))
                A = bearing(px + (0.549 if sign == -1 else 0))
                d.wire(lambda t: B.lerp(A, t), wrought, 0.052, Z, 6, 6)
                d.wire(lambda t: B.lerp(A, t) + Y * 0.04, clay, 0.022, Z, 6, 5)
                if sign == -1:
                    d.wire(lambda t: B.lerp(A, t) + Y * 0.047 + Z * (0.03 * h), chrome, 0.01, Z, 6, 4)
        for j in range(3):
            a = 1.011 + 0.048 * j
            d.wire(
                lambda t: wall.point(0.207 + 0.601 * t, a, 1.115) + Y * (0.122 * sin(t * pi)),
                clay if j == 2 else basalt,
                0.017,
                Z,
                21,
            )
