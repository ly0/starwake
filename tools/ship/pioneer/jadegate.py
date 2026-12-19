"""XC-52 翡翠之环. A starboard and a port nave moor to the rim of a
circular arboretum. Twin crown races turn inside it. The centre is open
from the bridge to the drive columns; no central axle blocks the aperture.
"""

from math import pi, sin, tau

from aviation import Airfield
from grove import (
    dawn,
    dew,
    fern,
    fire,
    lichen,
    oak,
    peat,
    peel,
    pit,
    reed,
    soil,
    stem,
    willow,
)
from lantern import mast
from streamform import V, X, Y, Z, halo

vitreous = 0x138D71
spore = 0x5DCD70
cyan = 0x87FFFC
moon = 0xDEF3B6
moss = 0x243F33
cradle = V((-0.09, 0.076, 0))


def gate(d):
    # Three nested circular tracks. The innermost pair carry vanes with
    # different periodicities, also visible when viewed from astern.
    base = halo(
        d.ribs, soil, cradle, (Y, Z), 2.093, (0.273, 0.392), n=44 if d.low else 102, m=8 if d.low else 24, e=0.73
    )
    for j in range(12):
        lo, hi = (j + 0.061) / 12, (j + 0.946) / 12
        d.leaf(base, fern if j % 3 else willow, lo, hi, -0.889, 0.742, r=1.178, n=12, m=8, skew=0.009, arch=0.008)
        d.leaf(base, stem, lo, hi, 1.19, 2.492, n=10, m=6, skew=0.012)
        d.leaf(base, peat, lo, hi, -2.366, -1.097, n=9, m=6, skew=-0.024)
        d.leaf(
            base, reed if j % 2 else lichen, lo, lo + 0.023, -2.482, 2.14, r=1.24, n=4, m=18, skew=0.012, arch=-0.007
        )
        d.run(base, peel, lo, hi, 0.868, 0.046, 1.131, 12, True, low=True)
        d.panes(base, -0.951, 0.137, lo, hi, 19, 1.174, (fire, dew))
        d.panes(base, 2.76, 0.114, lo, hi, 12, 1.09, (peel, cyan))
        d.louvres(base, lo + 0.028, hi - 0.004, -0.29, 0.54, 7, stem, 1.264, 1.212, 0.004)
        if not d.low:
            d.seams(base, lo + 0.021, hi, 1.37, 2.286, 5, 4, 1.106, 0.003, (reed, peat, fern, stem))
    for j, (r, count, period) in enumerate(((1.455, 9, 83), (0.986, 6, -59))):
        with d.rotor(("Iris", "Sepals")[j], cradle, X, period):
            n, m = (38, 6) if d.low else (86, 10)
            halo(d.spine, oak, cradle, (Y, Z), r, (0.092, 0.17), n=n, m=m, e=0.817)
            halo(d.light, d.ion if j else dew, cradle, (Y, Z), r - 0.079, (0.019, 0.154), n=n, m=m)
            if not d.low:
                for h in (-1, 1):
                    halo(d.spine, stem, cradle + X * (0.157 * h), (Y, Z), r, (0.069, 0.032), n=n, m=m)
                    halo(
                        d.light,
                        cyan if j else peel,
                        cradle + X * (0.185 * h),
                        (Y, Z),
                        r - 0.022,
                        (0.009, 0.018),
                        n=n,
                        m=6,
                    )
            for k in range(count):
                a = (k + 0.041) * tau / count

                # The domes sweep towards the direction of rotation.
                def bow(t):
                    z = sin(t * pi) ** 0.68
                    return 0.5 + 0.47 * z, 0.46 + 0.55 * z, 0.027 + 0.059 * z, (1 - 2 * j) * 0.28 * (t - 0.5)

                c = halo(
                    d.spine,
                    reed if j else peat,
                    cradle,
                    (Y, Z),
                    r,
                    (0.158, 0.279),
                    a,
                    0.847 * tau / count,
                    n=6 if d.low else 17,
                    m=6 if d.low else 14,
                    e=0.753,
                    profile=bow,
                )
                d.leaf(
                    c,
                    willow if k % 3 else dawn,
                    0.097,
                    0.836,
                    -1.386,
                    1.259,
                    n=11,
                    m=9,
                    r=1.216,
                    skew=-0.17,
                    taper=0.222,
                    out=d.spine,
                )
                d.run(c, peel if j else dew, 0.238, 0.818, -1.481, 0.058, 1.071, 13, True, low=True)
                d.run(c, cyan, 0.231, 0.877, 1.583, 0.063, 1.08, 12, True)
                if not d.low:
                    for t in range(6):
                        p = 0.194 + t * 0.104
                        d.leaf(
                            c,
                            stem if t else vitreous,
                            p,
                            p + 0.052,
                            -0.978,
                            0.847,
                            r=1.261,
                            base=1.172,
                            n=2,
                            m=6,
                            skew=-0.106,
                            out=d.spine,
                        )
                        d.run(c, fire, p, p + 0.042, 1.347, 0.06, 1.158, 2, True)


def carapace(d, h):
    # Mirrored compound curve. Only the outer tangent touches the central
    # ring, and the two long wings do not share an end plate.
    n = int(h < 0)
    s = d.form(
        [
            (-4.458, 0.144, 0.856, 0.311, 0.406),
            (-4.139, 0.197, 0.99, 0.473, 0.61),
            (-3.668, 0.146, 1.137, 0.506, 0.617),
            (-3.119, 0.045, 1.379, 0.491, 0.479),
            (-2.094, -0.153, 1.797, 0.562, 0.43),
            (-1.39, -0.322, 2.117, 0.463, 0.439),
            (-0.128, -0.219, 2.334, 0.277, 0.372),
            (0.871, 0.177, 2.217, 0.261, 0.332),
            (1.961, 0.353, 1.837, 0.397, 0.518),
            (2.971, 0.588, 1.407, 0.336, 0.398),
            (3.938, 0.744, 0.716, 0.196, 0.19),
            (4.347, 0.709, 0.461, 0.036, 0.06),
        ],
        stem,
        0.716,
        (X, Y, Z * h),
        n=56,
        m=24,
    )
    d.leaf(s, fern, 0.018, 0.428, -0.881, 1.169, r=1.136, n=21, m=8, skew=0.028, taper=0.277)
    d.leaf(s, reed, 0.106, 0.387, 1.283, 3.134, n=21, m=8, skew=0.114, arch=0.043)
    d.leaf(s, lichen, 0.574, 0.897, -1.319, 1.113, n=21, m=9, skew=0.084, arch=0.042, taper=0.231)
    d.leaf(s, stem, 0.681, 0.949, 0.988, 2.671, n=16, m=7, skew=0.061)
    d.leaf(s, d.tint, 0.237, 0.289, -1.261, 1.204, r=1.177, n=6, m=8, skew=-0.061)
    d.leaf(s, d.tint, 0.747, 0.813, -1.041, 1.481, r=1.174, n=6, m=8, skew=0.088)
    d.panes(s, 1.101, 0.147, 0.109, 0.446, 43, 1.192)
    d.panes(s, -1.173, 0.233, 0.083, 0.395, 59, 1.147, (peel, fire))
    d.panes(s, 1.77, 0.302, 0.446, 0.919, 78, 1.111)
    d.run(s, dew, 0.579, 0.881, 1.104, 0.031, 1.114, 23, True)
    d.run(s, peel, 0.094, 0.388, -0.876, 0.021, 1.204, 21, True)
    d.louvres(s, 0.084, 0.233, 0.21, 0.931, 16, willow, 1.213, 1.146, -0.067)
    d.louvres(s, 0.696, 0.876, -1.143, -0.407, 27, reed, 1.161, 1.072, 0.081)
    d.race(s, -2.382, 0.211, 0.071, 0.36, 19, 1.127)
    d.race(s, 2.789, 0.176, 0.316, 0.744, 24, 1.116)
    d.seams(s, 0.063, 0.361, -0.778, 0.029, 14, 6, 1.186, 0.011, (stem, fern, fern, peat))
    d.seams(s, 0.612, 0.779, 0.342, 0.915, 11, 5, 1.137, 0.008, (lichen, reed, willow, lichen))
    d.race(s, 1.102, 0.207, 0.013, 0.13, 11, 1.167)
    d.panes(s, -0.396, 0.187, 0.023, 0.137, 24, 1.199, (peel, dew))
    d.louvres(s, 0.017, 0.092, -1.684, -0.713, 11, reed, 1.214, 1.129)
    d.seams(s, 0.626, 0.859, -1.191, -0.135, 12, 5, 1.143, 0.011, (lichen, reed, willow, fern))
    d.panes(s, -0.149, 0.073, 0.671, 0.837, 29, 1.169, (fire, dew))
    d.run(s, dew, 0.633, 0.875, 0.167, 0.022, 1.146, 14, True)
    d.bell(-5.061, 0.176, h * 0.881, 0.387, 3.47)
    d.bell(-4.817, 0.267, h * 1.541, 0.198, 3.176, 9)
    d.gallery(1 + n, (2.574, 0.239, h * 2.872), 1.056, 1.589, lichen, willow)
    d.gallery(3 + n, (-2.244, -0.291, h * 2.877), 1.023, 1.576, stem, fern)
    # Sheets of antennae overhang the stern in the form of a climbing vine.
    for k in range(2):
        z = 1 if k == 0 else -1
        b = d.form(
            [
                (-3.969, 0.087, 0.989, 0.249, 0.294),
                (-3.674, 0.364, 1.121, 0.391, 0.368),
                (-3.084, 0.737, 1.347, 0.286, 0.303),
                (-2.426, 1.113, 1.589, 0.167, 0.227),
                (-1.856, 1.193, 1.719, 0.121, 0.14),
                (-1.141, 1.368, 1.718, 0.098, 0.11),
                (-0.634, 1.369, 1.629, 0.133, 0.146),
                (-0.122, 1.398, 1.641, 0.153, 0.149),
            ],
            peat,
            0.763,
            (X, Y * z, Z * h),
            n=32,
            m=16,
            out=d.fin,
        )
        d.leaf(b, fern if k else reed, 0.084, 0.831, -1.148, 0.911, n=22, m=9, skew=0.114, arch=0.067)
        d.leaf(b, lichen, 0.138, 0.786, 1.579, 2.711, n=19, m=7, skew=-0.114)
        d.seams(b, 0.049, 0.256, -0.841, 0.471, 7, 5, 1.11, 0.009, (fern, willow, stem, peat))
        d.race(b, 2.778, 0.376, 0.109, 0.452, 14, 1.094)
        d.panes(b, 1.061, 0.169, 0.218, 0.738, 35, 1.137, (peel, fire))
        d.panes(b, -1.241, 0.147, 0.233, 0.619, 29, 1.119, (dew, peel))
        d.run(b, spore, 0.243, 0.816, 0.349, 0.082, 1.099, 17)
        d.louvres(b, 0.174, 0.493, 1.567, 2.773, 16, soil, 1.162, 1.061, -0.057)
        if not d.low:
            for j in range(3):
                d.wire(
                    lambda t: b.point(0.106 + 0.662 * t, 0.614 - j * 0.31, 1 + sin(pi * t) * (0.61 + j * 0.41)),
                    fern if j else lichen,
                    0.018,
                    steps=19,
                    axis=Z,
                )
                d.wire(
                    lambda t: b.point(0.171 + 0.279 * t, 1.401 + j * 0.271, 1.14),
                    dew,
                    0.007,
                    steps=13,
                    axis=Z,
                    lit=True,
                )
    # Arch over the forward bay, visible between the rim and the axial lock.
    brow = d.form(
        [
            (0.163, 1.921, 1.099, 0.168, 0.196),
            (0.731, 1.715, 1.116, 0.239, 0.202),
            (1.36, 1.492, 1.189, 0.209, 0.151),
            (2.05, 1.126, 1.067, 0.144, 0.119),
            (2.669, 0.733, 0.837, 0.218, 0.243),
            (3.388, 0.452, 0.526, 0.338, 0.401),
            (3.86, 0.387, 0.373, 0.292, 0.192),
            (4.212, 0.338, 0.337, 0.149, 0.112),
        ],
        moss,
        0.744,
        (X, Y, Z * h),
        n=25,
        m=20,
    )
    d.leaf(brow, willow, 0.171, 0.942, -1.583, 0.547, n=22, m=7, skew=0.078, arch=-0.043)
    d.leaf(brow, vitreous, 0.091, 0.719, 1.346, 3.618, n=15, m=9, skew=-0.121)
    d.run(brow, moon, 0.21, 0.789, -0.932, 0.041, 1.117, 19, True)
    d.panes(brow, 0.979, 0.291, 0.138, 0.829, 42, 1.082, (cyan, peel))
    d.race(brow, 0.323, 0.226, 0.512, 0.947, 17, 1.136)
    d.seams(brow, 0.279, 0.703, -0.89, 0.16, 10, 5, 1.087, 0.008, (willow, lichen, stem, lichen))


def jadegate(f):
    d = Airfield(f, (pit, soil, peat, stem, fern, dawn, fire, dew))
    gate(d)
    for h in [-1, 1]:
        carapace(d, h)
    d.gallery(5, (4.624, 0.487, 0), 1.123, 1.673, willow, fern)
    d.command((-0.026, 2.257, 0), 1.037, 0.193)
    if not d.low:
        mast(d.f, (-0.491, 2.471, 0.043), 0.491, 0.21)
        mast(d.f, (-0.294, 2.762, 0.06), 0.431, 0.219)
