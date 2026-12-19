"""SC-11 不落之城. Two counter-rotating city belts surround a tall
conning spire. The first four approach lanes pass beneath the cloisters.
The last one runs up from the bow between two long gilded conductors.
"""

from math import pi, sin, tau

from aviation import Airfield
from lantern import mast
from processional import (
    amber,
    bronze,
    cream,
    dark,
    glass,
    gold,
    ice,
    iron,
    pearl,
    steel,
    white,
)
from streamform import V, X, Y, Z, halo

milk = 0xFFE6AC
slate = 0x5F5554
umbra = 0x382A27


def diadem(d):
    # Each ring is a whole assembly with its own rigid lighting. Under the
    # hood, curtains, habitation tiers and end caps share one draw range.
    for j, (height, radius, period, count) in enumerate(((1.232, 1.419, -126, 12), (1.514, 1.062, 77, 9))):
        p = V((-1.345, height, 0))
        with d.rotor(("Trade arcades", "Observatories")[j], p, Y, period):

            def arch(col, dr, dy, thick, deep, lit=False):
                halo(
                    d.light if lit else d.spine,
                    col,
                    p + Y * dy,
                    (X, Z),
                    radius + dr,
                    (thick, deep),
                    n=37 if d.low else 96,
                    m=5 if d.low else 8,
                    e=0.651,
                )

            arch(bronze, -0.124, 0, 0.052, 0.06)
            arch(ice, -0.153, -0.013, 0.031, 0.006, True)
            if not d.low:
                arch(milk, -0.121, 0.044, 0.033, 0.022)
                arch(gold, 0.009, -0.059, 0.038, 0.019)
                arch(cream, 0.041, -0.065, 0.012, 0.006, True)
            step = tau / count
            for k in range(count):
                a = (k + j * 0.437) * step
                c = halo(
                    d.spine,
                    umbra,
                    p,
                    (X, Z),
                    radius,
                    (0.132, 0.077),
                    a + 0.02 * step,
                    0.912 * step,
                    n=5 if d.low else 11,
                    m=6 if d.low else 12,
                    e=0.646,
                    profile=lambda t: (
                        0.81 + 0.187 * sin(t * pi),
                        0.78 + 0.217 * sin(t * pi),
                        0.013 * sin(t * tau),
                        0.0,
                    ),
                )
                d.leaf(
                    c,
                    white if k % 3 else gold,
                    0.056,
                    0.949,
                    0.379,
                    2.684,
                    r=1.204,
                    n=7,
                    m=5,
                    skew=0.072,
                    arch=0.056,
                    taper=0.187,
                    out=d.spine,
                )
                d.leaf(
                    c,
                    gold if k % 3 else bronze,
                    0.116,
                    0.913,
                    -2.114,
                    -0.612,
                    r=1.109,
                    n=7,
                    m=4,
                    skew=-0.133,
                    out=d.spine,
                )
                d.run(c, ice if k % 3 else milk, 0.139, 0.776, 0, 0.061, 1.034, 9, True, low=True)
                if d.low:
                    continue
                d.leaf(c, amber, 0.171, 0.248, -2.367, 2.775, 1.233, 0.973, 2, 17, skew=0.099, out=d.spine)
                for n in range(9):
                    x = 0.104 + n * 0.092
                    for z in [-0.213, 0.219]:
                        d.run(c, ice if (k + n) % 5 == 1 else cream, x, x + 0.052, z, 0.052, 1.043, 2, True)
                for n in range(4):
                    x = 0.307 + n * 0.142
                    d.leaf(
                        c,
                        pearl if (k + n) % 3 else bronze,
                        x,
                        x + 0.117,
                        0.704,
                        1.938,
                        r=1.273,
                        base=1.165,
                        n=2,
                        m=4,
                        skew=-0.029,
                        out=d.spine,
                    )
    # Fixed city. Large and small tapering spires continue below the
    # light wells on the inner ring, leaving its bearings unobstructed.
    core = d.form(
        [
            (0.159, -1.418, 0, 1.238, 0.838),
            (0.619, -1.38, 0, 1.095, 0.706),
            (0.896, -1.347, 0, 0.812, 0.593),
            (1.236, -1.329, 0, 0.478, 0.441),
            (1.419, -1.347, 0, 0.404, 0.41),
            (1.635, -1.357, 0, 0.482, 0.472),
            (1.819, -1.346, 0, 0.331, 0.326),
            (2.107, -1.418, 0, 0.179, 0.146),
            (2.274, -1.511, 0, 0.043, 0.038),
        ],
        umbra,
        0.839,
        axes=(Y, X, Z),
        n=36,
        m=32,
        out=d.bridge,
    )
    for start, end, col in (
        (0.197, 0.324, pearl),
        (0.379, 0.436, gold),
        (0.596, 0.666, amber),
        (0.719, 0.778, white),
        (0.797, 0.811, milk),
        (0.849, 0.99, gold),
    ):
        d.leaf(core, col, start, end, -3.134, 3.134, r=1.064, n=6, m=32, out=d.bridge)
    for k in range(16):
        a = k * tau / 16
        d.leaf(
            core,
            white if k % 2 else gold,
            0.277,
            0.694,
            a - 0.097,
            a + 0.096,
            1.123,
            0.989,
            n=17,
            m=4,
            arch=0.047,
            skew=0.032,
            taper=0.423,
            out=d.bridge,
        )
        d.run(core, cream, 0.339, 0.626, a + 0.143, 0.014, 1.109, 11, True)
        if not d.low:
            for r in range(3):
                d.leaf(
                    core,
                    ice if r == 0 else cream,
                    0.673 + 0.014 * r,
                    0.679 + 0.014 * r,
                    a + 0.018,
                    a + 0.351,
                    1.078,
                    None,
                    1,
                    5,
                    0,
                    out=d.light,
                )
    d.seams(core, 0.153, 0.319, -3.093, 3.095, 4, 22, 1.102, 0.006, (bronze, steel, pearl, slate))
    if not d.low:
        for h in (-1, 1):
            mast(d.f, (-1.365, 1.859, 0.189 * h), 0.448, 0.116)
        mast(d.f, (-1.505, 2.232, 0.0), 0.318, 0.143)


def arcade(d, h):
    side = 0 if h == 1 else 1
    # Long golden barge, mounted on the outer side of the arched promenade.
    s = d.form(
        [
            (-4.079, -0.001, 1.218, 0.107, 0.128),
            (-3.573, -0.023, 1.359, 0.253, 0.249),
            (-2.723, -0.171, 1.662, 0.385, 0.367),
            (-1.855, -0.247, 1.836, 0.441, 0.407),
            (-0.788, -0.271, 1.91, 0.358, 0.324),
            (0.19, -0.223, 1.965, 0.294, 0.205),
            (1.151, -0.024, 1.875, 0.342, 0.284),
            (1.914, 0.064, 1.666, 0.391, 0.298),
            (2.739, 0.181, 1.366, 0.276, 0.191),
            (3.789, 0.143, 0.852, 0.095, 0.109),
            (4.079, 0.142, 0.692, 0.027, 0.038),
        ],
        bronze,
        0.78,
        (X, Y, Z * h),
        n=41,
        m=24,
    )
    d.leaf(s, white, 0.101, 0.467, -1.171, 0.951, n=21, m=9, skew=0.093, taper=0.237)
    d.leaf(s, pearl, 0.44, 0.851, -1.091, 0.731, n=23, m=8, skew=0.122, taper=0.073, curl=0.129)
    d.leaf(s, gold, 0.68, 0.946, -0.303, 1.189, r=1.129, n=15, m=8, skew=0.088, taper=0.319)
    d.leaf(s, slate, 0.101, 0.822, 2.101, 4.331, n=37, m=9, skew=-0.121, arch=0.137)
    d.leaf(s, d.tint, 0.193, 0.24, -0.959, 0.913, r=1.126, n=5, m=7, skew=0.087)
    d.panes(s, 1.57, 0.212, 0.233, 0.834, 78, 1.089, (cream, ice))
    d.panes(s, 1.106, 0.117, 0.356, 0.738, 53, 1.093)
    d.seams(s, 0.21, 0.492, -0.731, 0.381, 12, 5, 1.109, 0.008, (bronze, pearl, white, pearl))
    d.seams(s, 0.511, 0.714, 2.714, 3.916, 9, 5, 1.092, 0.008, (iron, slate, slate, amber))
    d.race(s, 1.971, 0.203, 0.225, 0.71, 26, 1.12)
    d.louvres(s, 0.409, 0.569, -0.214, 0.477, 23, bronze, 1.182, 1.065, 0.044)
    d.run(s, cream, 0.207, 0.859, 1.314, 0.017, 1.091, 32, True)
    d.run(s, milk, 0.576, 0.906, 0.812, 0.041, 1.156, 15)
    d.race(s, 2.623, 0.283, 0.054, 0.218, 13, 1.102)
    d.louvres(s, 0.056, 0.239, 0.416, 1.684, 17, amber, 1.222, 1.084, 0.021)
    d.run(s, milk, 0.041, 0.275, -0.758, 0.077, 1.125, 19, True)
    d.bell(-4.49, 0.004, h * 1.221, 0.188, 3.419, 8)
    # Paired crossed vaults allow daylight through the middle of the hull.
    d.arm(
        [
            (0.174, -0.018, -1.929, 0.484, 1.017),
            (0.728, 0.039, -2.051, 0.462, 0.934),
            (1.181, 0.108, -2.131, 0.264, 0.706),
            (1.514, -0.073, -2.063, 0.239, 0.618),
            (1.923, -0.327, -1.753, 0.176, 0.317),
        ],
        h,
        pearl,
        gold,
        11,
        0.835,
    )
    d.arm(
        [
            (0.211, 0.211, 1.574, 0.371, 0.894),
            (0.756, 0.244, 1.413, 0.442, 0.872),
            (1.191, 0.239, 1.369, 0.295, 0.622),
            (1.636, 0.131, 1.51, 0.227, 0.569),
            (1.955, -0.089, 1.668, 0.174, 0.327),
        ],
        h,
        white,
        amber,
        14,
        0.731,
    )
    d.gallery(1 + side, (1.907, -0.062, h * 2.746), 1.062, 1.468, white, gold)
    d.gallery(3 + side, (-1.978, -0.438, h * 2.912), 1.017, 1.55, pearl, gold)
    # Scrolled outer tips, each ending in a long beacon.
    sweep = d.form(
        [
            (0.82, -3.181, 0.019, 0.836, 0.277),
            (1.29, -3.249, 0.062, 0.716, 0.233),
            (1.689, -3.179, 0.126, 0.54, 0.144),
            (1.937, -2.781, 0.281, 0.492, 0.139),
            (2.173, -1.959, 0.491, 0.531, 0.117),
            (2.361, -1.024, 0.658, 0.349, 0.092),
            (2.419, -0.514, 0.777, 0.093, 0.042),
            (2.443, -0.18, 0.834, 0.017, 0.016),
        ],
        amber,
        0.817,
        (Z * h, X, Y),
        n=28,
        m=20,
        out=d.fin,
    )
    d.leaf(sweep, white, 0.092, 0.934, 0.423, 2.507, n=21, m=9, skew=-0.041, arch=0.092, taper=0.199)
    d.leaf(sweep, bronze, 0.214, 0.83, -2.529, -0.539, n=17, m=7, skew=0.091)
    d.leaf(sweep, gold, 0.413, 0.974, -0.329, 0.588, n=17, m=6, skew=0.022)
    d.run(sweep, milk, 0.263, 0.884, 0.763, 0.039, 1.123, 22, True)
    d.panes(sweep, 2.953, 0.252, 0.119, 0.719, 28, 1.101, (cream, ice))
    d.louvres(sweep, 0.427, 0.737, 1.113, 2.212, 12, pearl, 1.139, 1.063, 0.081)
    d.seams(sweep, 0.195, 0.476, 0.629, 1.891, 7, 4, 1.094, 0.007, (white, pearl, slate, pearl))


def coronet(f):
    d = Airfield(f, (glass, iron, slate, bronze, white, gold, cream, ice))
    hull = d.form(
        [
            (-4.307, -0.158, 0, 0.446, 0.683),
            (-3.956, -0.154, 0, 0.666, 0.775),
            (-3.056, -0.166, 0, 0.817, 0.961),
            (-2.01, -0.068, 0, 0.951, 1.093),
            (-0.768, -0.082, 0, 0.881, 0.908),
            (0.261, -0.191, 0, 0.671, 0.754),
            (1.653, -0.083, 0, 0.517, 0.741),
            (2.743, 0.024, 0, 0.528, 0.653),
            (3.439, 0.147, 0, 0.366, 0.433),
            (3.801, 0.137, 0, 0.132, 0.213),
        ],
        dark,
        0.827,
        n=57,
        m=32,
    )
    d.leaf(hull, bronze, 0.028, 0.913, -1.478, 1.482, n=48, m=19, taper=0.437)
    d.leaf(hull, white, 0.118, 0.889, -0.77, 0.77, r=1.126, n=44, m=11, arch=0.128)
    d.leaf(hull, amber, 0.031, 0.241, -0.827, 0.82, r=1.174, n=12, m=9, arch=0.014, taper=0.318)
    d.leaf(hull, steel, 0.092, 0.82, 2.03, 4.194, n=39, m=14, arch=0.183)
    d.leaf(hull, pearl, 0.072, 0.798, 2.873, 3.431, r=1.103, n=38, m=6, arch=0.139)
    d.race(hull, 0, 0.196, 0.527, 0.895, 24, 1.137)
    d.louvres(hull, 0.077, 0.263, -0.482, 0.487, 22, bronze, 1.238, 1.177)
    d.panes(hull, pi, 0.106, 0.136, 0.806, 78, 1.121)
    d.bell(-5.012, -0.114, 0, 0.446, 3.34, 13)
    for h in [-1, 1]:
        d.bell(-4.908, -0.211, h * 0.748, 0.269, 3.147, 9)
        d.bell(-4.637, 0.342, h * 0.443, 0.203, 3.1, 8)
        d.panes(hull, h * 1.218, 0.211, 0.164, 0.901, 111, 1.118, (cream, ice))
        d.panes(hull, h * 1.889, 0.097, 0.086, 0.737, 88, 1.076)
        d.race(hull, h * 1.563, 0.136, 0.067, 0.774, 39, 1.049)
        a, b = sorted((h * 2.278, h * 2.713))
        d.seams(hull, 0.273, 0.741, a, b, 18, 4, 1.094, 0.011 * h, (slate, iron, slate, bronze))
        a, b = sorted((h * 0.263, h * 0.557))
        d.seams(hull, 0.622, 0.85, a, b, 12, 4, 1.159, 0.006 * h, (white, gold, pearl, white))
        d.run(hull, milk, 0.579, 0.864, h * 0.611, 0.035, 1.146, 21)
        d.run(hull, gold, 0.08, 0.277, h * 1.757, 0.04, 1.069, 21)
        # The underslung radiators counterbalance the high bridge.
        s = d.form(
            [
                (0.427, -1.406, 0.386, 0.711, 0.293),
                (0.733, -1.462, 0.422, 0.884, 0.261),
                (1.014, -1.279, 0.471, 0.737, 0.196),
                (1.284, -0.762, 0.56, 0.596, 0.154),
                (1.467, -0.08, 0.614, 0.37, 0.086),
                (1.573, 0.649, 0.673, 0.092, 0.023),
            ],
            bronze,
            0.772,
            (-Y, X, Z * h),
            n=18,
            m=16,
            out=d.fin,
        )
        d.leaf(s, pearl, 0.076, 0.908, 0.277, 2.692, n=13, m=8, skew=-0.081, taper=0.218)
        d.leaf(s, amber, 0.154, 0.916, -2.714, -0.182, n=12, m=9, skew=0.067)
        d.louvres(s, 0.251, 0.827, 0.897, 2.372, 19, gold, 1.196, 1.063, skew=-0.081)
        d.race(s, 0.256, 0.182, 0.209, 0.737, 8, 1.113)
        d.panes(s, 2.787, 0.182, 0.197, 0.725, 22, 1.149)
        arcade(d, h)
        a, b = sorted((0.544 * h, 1.088 * h))
        d.seams(hull, 0.037, 0.141, a, b, 8, 4, 1.194, h * 0.008, (amber, bronze, gold, amber))
        d.panes(hull, h * 1.043, 0.098, 0.081, 0.243, 26, 1.149)
        d.run(hull, cream, 0.067, 0.223, h * 0.497, 0.011, 1.242, 17, True)
        lance = d.form(
            [
                (1.518, 0.174, 0.581, 0.177, 0.156),
                (1.885, 0.211, 0.747, 0.198, 0.191),
                (2.573, 0.258, 0.943, 0.172, 0.129),
                (3.007, 0.304, 1.005, 0.139, 0.097),
                (3.777, 0.449, 0.985, 0.088, 0.075),
                (4.749, 0.506, 0.856, 0.029, 0.036),
                (4.934, 0.509, 0.824, 0.006, 0.01),
            ],
            bronze,
            0.65,
            (X, Y, Z * h),
            n=21,
            m=16,
            out=d.fin,
        )
        d.leaf(lance, gold, 0.063, 0.891, -0.548, 1.298, n=17, m=7, arch=0.077, taper=0.266)
        d.leaf(lance, amber, 0.115, 0.862, 1.879, 3.481, n=19, m=7, skew=-0.109)
        d.race(lance, -1.241, 0.482, 0.249, 0.76, 11, 1.126)
        d.panes(lance, 1.561, 0.22, 0.228, 0.71, 37, 1.09)
        d.run(lance, milk, 0.233, 0.941, 0.813, 0.059, 1.133, 22, True)
    d.gallery(5, (4.299, 0.418, 0), 1.176, 1.539, white, amber)
    diadem(d)
