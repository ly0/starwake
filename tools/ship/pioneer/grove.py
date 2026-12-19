"""XT-53 长生之树. Four hollow boughs and a longitudinal double helix.

The trunk bears two suspended coils, turning in opposite directions.
Openings between the deckhouses expose their movement from a broadside.
The split foil tips do not touch one another, even at the leading edge.
"""

from math import pi, sin, cos, tau
from arsenal import Detail
from streamform import X, Y, Z, V, Skin, halo, series

pit = 0x081320
soil = 0x142432
peat = 0x304044
stem = 0x215855
reed = 0x557965
fern = 0x428985
lichen = 0x91AA7D
willow = 0x9DC4A8
oak = 0xA28153
dawn = 0xD4B979
peel = 0xDAFF91
fire = 0xFFCE72
dew = 0x7CFFCA
heart = V((0, 0.04, 0))


def lattice(d):
    # Two closed pole rings at each end of a freely turning lattice.
    # Opposite handedness is visible even on the low resolution mesh.
    fine = not d.low

    def rail(r, x, c, w, y, lit=False):
        halo(
            d.light if lit else d.spine,
            c,
            heart + X * x,
            (Y, Z),
            r,
            (w, y),
            n=44 if fine else 16,
            m=7 if fine else 4,
            e=0.81,
        )

    for i, h in enumerate([1, -1]):
        with d.rotor("Sap" if i == 0 else "Cambium", heart, X, h * (62 if i == 0 else 107)):
            r = [0.673, 0.937][i]
            for tip in [-1, 1]:
                rail(r, tip * 1.127, reed if i else oak, 0.068, 0.037)
                rail(r, tip * 1.086, d.ion, 0.033, 0.012, True)
            for k in range(4):
                phase = tau * (k + 0.187 * i) / 4

                def frame(t):
                    a = phase + h * (3.991 * t + 0.198 * sin(tau * t))
                    radius = r + 0.043 * sin(pi * t)
                    u = Y * cos(a) + Z * sin(a)
                    v = -Y * sin(a) + Z * cos(a)
                    p = heart + X * ((t - 0.5) * 2.236) + u * radius
                    return p, u * 0.048, v * (0.056 + 0.031 * sin(pi * t))

                vein = Skin(frame, 0.621).body(d.spine, stem if i else oak, 34 if fine else 12, 10 if fine else 4)
                d.run(vein, d.ion if k % 2 else dew, 0.012, 0.987, 0, 0.227, 1.061, 42, True, low=True)
                if fine:
                    for j in range(6):
                        t = 0.071 + j * 0.147
                        d.leaf(
                            vein,
                            willow if i else dawn,
                            t,
                            t + 0.041,
                            0.344,
                            2.214,
                            1.214,
                            0.967,
                            4,
                            6,
                            0.032,
                            skew=0.027,
                            out=d.spine,
                        )
    for h in (-1, 1):
        rail(0.69, h * 1.258, soil, 0.209, 0.053)
        rail(0.963, h * 1.338, reed, 0.233, 0.088)
        rail(1.133, h * 1.252, stem, 0.041, 0.081)
        rail(0.871, h * 1.218, d.ion, 0.038, 0.019, True)
        if fine:
            rail(0.534, h * 1.201, oak, 0.029, 0.032)
            rail(0.621, h * 1.198, fire, 0.016, 0.019, True)
            for i in range(17):
                a = tau * i / 17
                halo(
                    d.spine,
                    oak if i % 3 else fern,
                    heart + X * (h * 1.251),
                    (Y, Z),
                    0.978,
                    (0.079, 0.068),
                    a,
                    0.26,
                    n=6,
                    m=6,
                    e=0.66,
                )


def trunk(d):
    core = d.form(
        [
            (-4.571, 0, 0, 0.482, 0.51),
            (-4.029, 0, 0, 0.816, 0.824),
            (-3.173, 0.072, 0, 1.027, 0.971),
            (-2.417, 0.153, 0, 0.903, 0.821),
            (-1.647, 0, 0, 0.674, 0.717),
            (-1.181, 0, 0, 0.472, 0.453),
            (-0.582, 0, 0, 0.318, 0.313),
            (0, 0, 0, 0.276, 0.278),
            (0.637, 0, 0, 0.343, 0.347),
            (1.171, 0, 0, 0.466, 0.449),
            (1.581, 0, 0, 0.721, 0.752),
            (2.732, 0.039, 0, 0.886, 0.896),
            (3.604, 0.113, 0, 0.828, 0.747),
            (4.493, 0.13, 0, 0.583, 0.583),
            (4.991, 0.135, 0, 0.297, 0.283),
            (5.242, 0.103, 0, 0.087, 0.099),
        ],
        soil,
        0.973,
        origin=heart,
        n=66,
        m=26,
    )
    for k in range(5):
        a = tau * k / 5
        u = Y * cos(a) + Z * sin(a)
        v = Z * cos(a) - Y * sin(a)
        d.bell(-4.884, 0.069 + 0.478 * cos(a), 0.472 * sin(a), 0.252, 2.814, 10)
        d.leaf(
            core,
            reed,
            0.026,
            0.26,
            a - 0.506,
            a + 0.569,
            1.116,
            0.948,
            17,
            6,
            0.017,
            arch=0.064,
            skew=-0.062,
            rise=0.08,
            curl=0.103,
        )
        d.leaf(
            core, stem, 0.663, 0.944, a - 0.551, a + 0.573, 1.116, 0.974, 21, 8, 0.02, arch=0.104, skew=-0.046, rise=0.077
        )
        d.run(core, d.ion, 0.344, 0.588, a, 0.029, 1.064, 19, True, low=True)
        d.run(core, dew, 0.704, 0.944, a + 0.531, 0.014, 1.18, 22, True)
        d.louvres(core, 0.161, 0.258, a - 0.276, a + 0.298, 13, peat, 1.267, 1.183, 0.039)
        spire = d.form(
            [
                (1.619, 0.647, 0.089, 0.089, 0.213),
                (2.23, 0.796, 0.076, 0.263, 0.26),
                (3.187, 0.997, 0.012, 0.412, 0.434),
                (3.814, 0.939, -0.043, 0.288, 0.374),
                (4.391, 0.683, -0.036, 0.157, 0.24),
                (4.921, 0.449, 0.071, 0.126, 0.149),
                (5.281, 0.254, 0.028, 0.062, 0.088),
                (5.406, 0.139, 0.032, 0.027, 0.054),
            ],
            stem,
            0.819,
            axes=(X, u, v),
            origin=Y * 0.149,
            n=24,
            m=16,
            out=d.plate,
        )
        d.leaf(
            spire,
            fern,
            0.078,
            0.94,
            -0.862,
            1.144,
            1.131,
            0.961,
            19,
            8,
            0.019,
            taper=0.327,
            arch=0.067,
            rise=0.064,
            curl=-0.247,
        )
        d.leaf(spire, willow, 0.422, 0.864, -0.314, 0.51, 1.209, 1.061, 17, 4, 0.017, taper=0.226, arch=0.091, curl=0.194)
        d.panes(spire, 1.311, 0.156, 0.204, 0.834, 47, 1.109, (dew, fire))
        d.race(spire, -1.408, 0.251, 0.241, 0.69, 11, 1.067)
        d.louvres(spire, 0.222, 0.446, -0.347, 0.599, 13, soil, 1.281, 1.19, skew=-0.079)
        d.run(spire, dawn, 0.249, 0.848, 0.849, 0.031, 1.211, 19)
        d.run(spire, d.ion, 0.356, 0.918, -0.771, 0.015, 1.147, 22, True, low=True)
    d.bell(-5.042, 0.071, 0, 0.203, 3.172, 11)
    for h in (-1, 1):
        d.panes(core, 1.217 * h, 0.138, 0.081, 0.289, 38, 1.162)
        d.race(core, 1.739 * h, 0.244, 0.046, 0.29, 15, 1.197)
        d.panes(core, 1.417 * h, 0.116, 0.644, 0.908, 39, 1.163)
        d.seams(core, 0.716, 0.831, -0.371 + 0.897 * h, 0.37 + 0.897 * h, 9, 5, 1.202, 0.016, (soil, reed, fern, stem))
    for x, y, z, l, rake in [(-2.966, 1.273, 0.021, 0.829, 0.56), (3.094, 1.544, -0.036, 0.536, 0.429)]:
        d.command((x, y, z), l, rake, False)

    tower = d.form(
        [
            (-4.269, 0.496, 0, 0.171, 0.243),
            (-3.816, 0.828, 0, 0.286, 0.361),
            (-3.164, 1.064, 0.059, 0.306, 0.433),
            (-2.583, 1.056, 0.033, 0.315, 0.461),
            (-2.15, 0.919, 0.071, 0.211, 0.359),
            (-1.731, 0.578, 0.019, 0.199, 0.275),
            (-1.423, 0.41, 0, 0.082, 0.187),
        ],
        peat,
        0.692,
        n=23,
        m=18,
        out=d.bridge,
    )
    d.leaf(tower, willow, 0.09, 0.838, -1.109, 1.108, 1.086, 0.964, 21, 8, 0.022, taper=0.133, rise=0.057, arch=0.059)
    d.louvres(tower, 0.112, 0.376, -0.844, 0.701, 15, stem, 1.221, 1.149)
    for h in (-1, 1):
        d.panes(tower, h * 1.44, 0.219, 0.164, 0.931, 54, 1.048)
        d.run(tower, d.ion, 0.134, 0.771, h * 1.795, 0.031, 1.127, 21, True)
        d.bell(-4.941, 0.113, 1.016 * h, 0.326, 2.771, 11)
        d.bell(-4.323, -0.687, 0.899 * h, 0.312, 2.583, 10)


def whorls(d, h):
    axes = (X, Y, h * Z)
    bough = d.form(
        [
            (-4.686, 0.093, 1.011, 0.278, 0.273),
            (-4.071, 0.269, 1.153, 0.436, 0.418),
            (-3.381, 0.414, 1.418, 0.546, 0.54),
            (-2.349, 0.569, 1.682, 0.661, 0.557),
            (-1.413, 0.641, 1.966, 0.534, 0.451),
            (-0.536, 0.639, 2.127, 0.449, 0.381),
            (0.321, 0.757, 2.127, 0.394, 0.387),
            (1.163, 0.771, 2.024, 0.414, 0.341),
            (1.873, 0.714, 1.781, 0.457, 0.368),
            (2.558, 0.608, 1.479, 0.482, 0.381),
            (3.719, 0.319, 1.004, 0.367, 0.293),
            (4.639, 0.11, 0.661, 0.093, 0.113),
        ],
        peat,
        0.694,
        axes=axes,
        n=53,
        m=24,
    )
    d.leaf(
        bough,
        fern,
        0.041,
        0.87,
        -1.051,
        1.106,
        1.171,
        0.983,
        37,
        9,
        0.016,
        skew=0.016,
        taper=0.289,
        arch=0.094,
        rise=0.119,
        curl=-0.172,
    )
    d.leaf(bough, stem, 0.068, 0.879, 1.957, 3.769, 1.109, 0.964, 38, 7, 0.021, skew=-0.069, taper=0.249, arch=0.082)
    d.panes(bough, 1.112, 0.111, 0.061, 0.812, 107, 1.118)
    d.panes(bough, 1.941, 0.127, 0.092, 0.819, 81, 1.13)
    d.panes(bough, -1.51, 0.13, 0.187, 0.843, 81, 1.131, (peel, fire))
    d.run(bough, d.ion, 0.033, 0.856, 1.274, 0.009, 1.117, 38, True)
    d.run(bough, dawn, 0.273, 0.871, 2.172, 0.032, 1.149, 22)
    d.locks(bough, 0.169, 0.366, 4, 0.111, 0.081, 0.127, level=1.172)
    d.louvres(bough, 0.037, 0.139, 0.694, 1.929, 11, stem, 1.236, 1.123, skew=-0.076)
    d.race(bough, -0.027, 0.149, 0.074, 0.194, 9, 1.23)
    d.run(bough, dew, 0.12, 0.36, 1.792, 0.011, 1.083, 21, True)
    for j in range(5):
        u = 0.164 + (0.366 - 0.169) * j / 4
        d.leaf(bough, reed if j % 2 else oak, u, u + 0.009, 1.127, 1.911, 1.126, 0.967, 2, 7, 0.022, skew=0.009, out=d.ribs)
        d.run(bough, peel, u + 0.003, u + 0.006, 1.455, 0.053, 1.139, 3, True)
    d.race(bough, 1.58, 0.221, 0.368, 0.824, 19, 1.099)
    d.louvres(bough, 0.17, 0.424, 2.221, 2.941, 17, peat, 1.157, 1.119, -0.047)
    d.leaf(bough, d.tint, 0.209, 0.29, -0.673, 1.077, 1.317, 0.941, 7, 9, skew=0.061)
    d.leaf(bough, willow, 0.466, 0.804, 0.03, 0.764, 1.311, 1.09, 21, 6, 0.012, skew=0.092, taper=0.166, curl=-0.146)
    d.seams(bough, 0.378, 0.677, -0.683, 0.062, 12, 4, 1.264, 0.005, (reed, fern, stem, fern))
    d.louvres(bough, 0.619, 0.813, 0.063, 0.642, 17, stem, 1.391, 1.331, 0.019)
    root = d.form(
        [
            (-4.072, -0.689, 0.866, 0.281, 0.263),
            (-3.441, -0.733, 1.033, 0.521, 0.411),
            (-2.849, -0.741, 1.246, 0.623, 0.537),
            (-1.64, -0.899, 1.519, 0.446, 0.426),
            (-0.444, -1.009, 1.676, 0.421, 0.376),
            (0.713, -1.012, 1.719, 0.467, 0.391),
            (1.691, -0.938, 1.46, 0.442, 0.327),
            (2.747, -0.681, 1.146, 0.576, 0.52),
            (3.721, -0.39, 0.846, 0.357, 0.393),
            (4.403, -0.131, 0.582, 0.199, 0.196),
            (4.872, 0.076, 0.302, 0.089, 0.091),
        ],
        stem,
        0.678,
        axes=axes,
        n=53,
        m=20,
    )
    d.leaf(root, peat, 0.058, 0.891, -1.003, 1.272, 1.133, 0.928, 38, 8, 0.021, arch=0.091, taper=0.237, rise=0.061)
    d.leaf(root, fern, 0.141, 0.841, 1.972, 3.774, 1.126, 0.961, 38, 9, 0.014, arch=0.123, taper=0.263)
    d.panes(root, 1.281, 0.19, 0.058, 0.783, 93, 1.181, (peel, fire))
    d.race(root, 1.71, 0.173, 0.128, 0.819, 29, 1.102)
    d.louvres(root, 0.126, 0.319, 2.868, 3.416, 19, peat, 1.221, 1.14, 0.068)
    d.seams(root, 0.454, 0.769, 2.081, 2.491, 13, 4, 1.193, -0.007, (reed, stem, reed, lichen))
    d.run(root, d.ion, 0.279, 0.819, 2.557, 0.026, 1.197, 26, True, low=True)
    d.run(root, oak, 0.286, 0.799, 1.006, 0.016, 1.179, 21)
    d.louvres(root, 0.068, 0.197, 0.409, 1.131, 11, soil, 1.238, 1.127, -0.078)
    d.louvres(root, 0.38, 0.62, -0.274, 0.447, 18, stem, 1.284, 1.201, 0.071)
    d.seams(root, 0.096, 0.321, 1.772, 2.444, 11, 5, 1.124, 0.008, (reed, peat, stem, peat))
    d.run(root, peel, 0.064, 0.367, 2.568, 0.012, 1.116, 23, True)
    d.race(root, 0.586, 0.155, 0.252, 0.643, 21, 1.213)
    d.panes(root, 2.183, 0.119, 0.604, 0.889, 44, 1.177)
    d.leaf(root, fern, 0.187, 0.448, 0.931, 1.101, 1.217, 0.96, 11, 3, 0.048, taper=0.21)
    # Paired arches between decks frame the engine opening. The
    # exposed centre keeps the winding mechanism in view from both sides.
    for j, u in enumerate([0.119, 0.216, 0.29, 0.676, 0.756, 0.861]):
        A = bough.point(u, 2.917, 0.734)
        B = root.point(u, 0.306, 0.591)
        L = (B - A).length
        v = (B - A) / L
        w = v.cross(X).normalized() * h
        tie = d.form(
            [
                (-0.06, 0, 0, 0.146, 0.207),
                (0.233, 0.034, 0.094, 0.152, 0.171),
                (0.521, 0.199, 0.127, 0.085, 0.089),
                (0.836, 0.054, 0.089, 0.111, 0.104),
                (1.046, 0.03, 0, 0.143, 0.129),
            ],
            reed,
            0.728,
            axes=(v * L, X, w),
            origin=A,
            n=10,
            m=12,
            out=d.ribs,
        )
        d.leaf(tie, oak if j % 3 else willow, 0.149, 0.811, 0.473, 2.68, 1.157, 0.952, 9, 6, 0.023, arch=0.136)
        d.run(tie, dew, 0.314, 0.722, 1.299, 0.076, 1.223, 11, True)
    # The two axillary decks meet in a fluted bow sleeve. A row of
    # windows follows its advancing edge over the last crossbeam.
    tip = d.form(
        [
            (2.178, 0.383, 1.609, 0.046, 0.089),
            (2.652, 0.354, 1.571, 0.159, 0.213),
            (3.014, 0.318, 1.426, 0.264, 0.283),
            (3.746, 0.179, 1.137, 0.354, 0.327),
            (4.033, 0.161, 1.038, 0.322, 0.258),
            (4.613, 0.121, 0.759, 0.177, 0.191),
            (5.04, 0.105, 0.483, 0.079, 0.087),
            (5.193, 0.121, 0.339, 0.021, 0.031),
        ],
        stem,
        0.849,
        axes=axes,
        n=24,
        m=20,
        out=d.plate,
    )
    d.leaf(tip, fern, 0.125, 0.899, -1.121, 1.198, 1.162, 0.924, 21, 8, 0.028, skew=-0.073, taper=0.221, arch=0.092)
    d.leaf(tip, willow, 0.179, 0.871, 1.916, 2.836, 1.174, 0.954, 19, 5, 0.022, skew=0.106, taper=0.154)
    d.louvres(tip, 0.226, 0.513, 0.213, 1.057, 13, peat, 1.258, 1.233, 0.075)
    d.panes(tip, 1.531, 0.223, 0.16, 0.902, 57, 1.113)
    d.run(tip, d.ion, 0.21, 0.942, 1.844, 0.017, 1.124, 17, True)
    d.run(tip, dawn, 0.189, 0.809, 1.199, 0.033, 1.128, 19)
    for v in [0.324, 0.405, 0.486]:
        d.leaf(
            tip, oak, v, v + 0.026, 0.871, 2.462, 1.237, 0.983, 4, 7, 0.022, arch=0.073, skew=0.126, taper=0.183, out=d.ribs
        )
    return bough, root


def frond(d, h, origin, axes, knots, upper):
    ext = knots[-1][0]
    read = series(knots)

    # A vein and two cupped half-leaves are lofted in the same chart.
    # Their roots fuse around the foil, then fork in opposite directions.
    def frame(t):
        x, z, r, w, turn = read(ext * t)
        u = X * cos(turn) + axes[2] * sin(turn)
        v = axes[2] * cos(turn) - X * sin(turn)
        return origin + axes[0] * (t * ext) + X * x + axes[2] * z, u * r, v * w

    n, m = (10, 7) if d.low else (24, 18)
    leaf = Skin(frame, 0.809, 0.173).body(d.fin, stem if upper else peat, n, m)
    for j in (-1, 1):

        def slit(a, b):
            return sorted((a * j, b * j))

        d.leaf(
            leaf,
            fern if j == 1 else reed,
            0.074,
            0.907,
            *slit(0.264, 1.749),
            1.167,
            0.928,
            22,
            8,
            0.019,
            skew=0.054 * j,
            taper=0.234,
            rise=0.068,
        )
        d.leaf(
            leaf,
            lichen if j == 1 else stem,
            0.128,
            0.836,
            *slit(1.907, 2.863),
            1.136,
            0.959,
            19,
            6,
            0.014,
            skew=-0.184 * j,
            arch=0.036,
            taper=0.063,
        )
        d.run(leaf, dew, 0.182, 0.903, 1.77 * j, 0.017, 1.091, 32, True, low=True)
    d.race(leaf, pi, 0.234, 0.126, 0.813, 14, 1.092)
    d.panes(leaf, 1.419, 0.074, 0.223, 0.845, 39, 1.258, (fire, dew))
    d.louvres(leaf, 0.292, 0.573, -1.328, -0.629, 13, stem, 1.283, 1.213, skew=0.127)
    if not d.low:
        for j in range(4):
            start = 0.176 + 0.127 * j
            d.leaf(
                leaf,
                oak if j == 1 else stem,
                start,
                start + 0.013,
                0.492,
                1.344,
                1.277,
                0.933,
                2,
                7,
                0.041,
                skew=0.117,
                arch=0.072,
                out=d.ribs,
            )
            d.leaf(
                leaf,
                reed,
                start + 0.047,
                start + 0.061,
                -1.869,
                -1.117,
                1.212,
                0.953,
                2,
                7,
                0.028,
                skew=-0.117,
                arch=0.053,
                out=d.ribs,
            )
        for j in range(3):
            d.wire(
                lambda t: leaf.point(0.099 + 0.741 * t, -0.044 - 0.214 * j, 1.187 + 0.117 * sin(t * pi)),
                oak if j == 1 else stem,
                0.018 if j == 1 else 0.023,
                axes[2],
                19,
                5,
            )
    d.leaf(leaf, willow, 0.086, 0.913, -0.217, 0.59, 1.244, 0.966, 18, 6, 0.014, arch=0.122)
    d.run(leaf, oak, 0.124, 0.891, 0.521, 0.036, 1.297, 23)
    d.panes(leaf, -1.824, 0.116, 0.139, 0.787, 38, 1.098, (dew, peel))
    d.seams(leaf, 0.348, 0.756, 0.876, 1.351, 9, 4, 1.233, 0.018, (fern, reed, fern, stem))
    d.louvres(leaf, 0.211, 0.456, 2.112, 2.644, 11, peat, 1.273, 1.144, 0.111)
    d.leaf(leaf, d.tint, 0.249, 0.367, 0.521, 1.843, 1.274, 1.111, 7, 6, 0.02, skew=0.191, arch=0.017)

    # A shadow cut separates the forward vein from the main blade.
    def side(t):
        q = 0.74 + 1.233 * sin(pi * t) ** 1.146
        return leaf.point(t, 2.604, q)

    def vein(t):
        c, x, z = frame(t)
        return side(t), x * (0.089 + 0.061 * sin(t * pi)), z * (0.432 + 0.353 * sin(t * pi))

    twig = Skin(vein, 0.817).body(d.fin, oak, n, m // 2)
    d.leaf(twig, fern, 0.113, 0.801, -0.03, 2.554, 1.134, 0.981, 18, 6, 0.02, arch=0.179, taper=0.38, skew=-0.136)
    d.run(twig, d.ion, 0.251, 0.836, 1.171, 0.032, 1.224, 23, True)
    for k in range(3):
        u = 0.273 + 0.177 * k
        A = leaf.point(u, 2.847, 0.917)
        B = side(u + 0.136)
        d.wire(lambda t: A.lerp(B, t), reed, 0.031, axes[0], 6, 5, low=True)
    A = leaf.point(0.053, 2.682, 0.834)
    B = side(0.036)
    d.wire(lambda t: A.lerp(B, t), oak, 0.071, axes[0], 5, 6, low=True)


def grove(f):
    d = Detail(f, (pit, soil, peat, stem, willow, oak, fire, dew))
    lattice(d)
    trunk(d)
    for h in (-1, 1):
        a, b = whorls(d, h)
        frond(
            d,
            h,
            a.frame(0.361)[0],
            (Y, X, Z * h),
            [
                (0, -0.217, 0.013, 1.013, 0.153, -0.153),
                (0.62, -0.459, 0.251, 1.369, 0.326, -0.019),
                (1.059, -0.742, 0.559, 1.263, 0.237, 0.127),
                (1.459, -1.041, 0.636, 0.958, 0.193, 0.208),
                (1.77, -1.369, 0.821, 0.688, 0.121, 0.229),
                (2.056, -1.912, 0.929, 0.242, 0.077, 0.28),
                (2.229, -2.347, 1.011, 0.041, 0.024, 0.311),
            ],
            True,
        )
        frond(
            d,
            h,
            b.frame(0.619)[0],
            (-Y, X, Z * h),
            [
                (0, -0.101, -0.111, 1.107, 0.237, -0.193),
                (0.462, -0.213, 0.288, 1.171, 0.343, 0.018),
                (0.877, -0.58, 0.773, 1.014, 0.287, 0.206),
                (1.193, -1.112, 0.972, 0.831, 0.186, 0.316),
                (1.441, -1.633, 1.113, 0.461, 0.13, 0.371),
                (1.542, -2.287, 1.336, 0.051, 0.031, 0.398),
            ],
            False,
        )
        # The middle bud is set at a shallower angle to the keel.
        frond(
            d,
            h,
            a.frame(0.638)[0],
            (h * Z, X, Y),
            [
                (0, 0.037, 0.0, 0.843, 0.161, 0.176),
                (0.215, -0.026, 0.056, 0.847, 0.251, 0.183),
                (0.478, -0.381, 0.193, 0.657, 0.208, 0.333),
                (0.737, -0.761, 0.32, 0.49, 0.145, 0.246),
                (0.983, -1.173, 0.419, 0.264, 0.112, 0.18),
                (1.141, -1.829, 0.433, 0.049, 0.048, 0.201),
            ],
            True,
        )
