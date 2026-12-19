"""XT-32 焚海巨舟. A trimaran under vented ceramic heat sails.

The spars and the windward/deckside skins use a common continuous
profile. Every open slot and the camber between the two caps are modelled
in space. No fabric simulation or alpha cutout is needed.
"""

from math import pi, sin
from streamform import X, Y, Z, V, Skin, series
from arsenal import Detail
from lantern import mast

tar = 0x111D28
slate = 0x273643
steel = 0x435060
ash = 0x736754
oak = 0x926640
brass = 0xB68752
caramel = 0xC0906D
sand = 0xCCB691
linen = 0xDDD3AE
coral = 0xDE5828
teal = 0x076575
blue = 0x6FDCFF
gold = 0xFFBC69


def windcatcher(d, outboard, root, hand, points, bays, id):
    base = V(root)
    read = series(points)
    h = points[-1][0]
    fine = not d.low

    def place(t, q):
        x, z, r, depth = read(t * h)
        shape = sin(pi * t) ** 0.9
        bow = shape * (1 - q * q) * (0.248 if id == 0 else 0.146)
        return base + V((x + r * q, t * h * hand, z + bow))

    # The broad feet give way to paired tapering spars, curved parallel
    # to the slots. The lower sail has a deep weighted trailing edge.
    for side in (-1, 1):

        def spine(t):
            x, z, r, w = read(t * h)
            width = 0.011 + (0.164 if side == 1 else 0.113) * r**0.75
            return place(t, 0.927 * side), X * width, Z * (w * (1.16 if side == 1 else 0.911))

        spar = Skin(spine, 0.659).body(d.fin, slate, 23 if fine else 10, 14 if fine else 6)
        for j in (-1, 1):

            def span(a, b):
                return sorted((a * j, b * j))

            d.leaf(
                spar,
                linen if side == 1 else brass,
                0.065,
                0.911,
                *span(0.334, 1.381),
                1.177,
                0.958,
                22,
                6,
                0.016,
                arch=0.086,
                taper=0.164,
                skew=0.054 * j,
            )
            d.run(spar, gold, 0.169, 0.868, j * 1.474, 0.046, 1.083, 18, True, low=True)
            if id == 0 and fine:
                d.panes(spar, j * 1.852, 0.133, 0.132, 0.804, 37, 1.089)
                d.louvres(spar, 0.223, 0.436, *span(0.735, 1.203), 13, steel, 1.296, 1.219, 0.049 * j)
        if id == 0:
            d.race(spar, 0, 0.249, 0.177, 0.718, 17, 1.107)
    for j in range(2):
        t = 0.079 if j == 0 else 0.982
        d.wire(
            lambda s: place(t, s * 1.9 - 0.95), brass if j else teal, 0.074 if j else 0.114, Y, 12, 7, low=True, out=d.fin
        )
        if j and not d.low:
            d.wire(lambda s: place(t, s * 1.897 - 0.949) + Y * (0.061 * hand), blue, 0.013, Y, 14, 5, True)
    # Horizontal ceramic slats. The optical proxy keeps every opening,
    # using a one-piece section in place of the three applied materials.
    for j in range(bays):
        lo = 0.072 + 0.872 * j / bays
        up = 0.072 + 0.872 * (j + 1) / bays
        span = up - lo

        # Sweep horizontally to actually match the curvature of the
        # centreline at both stanchions, avoiding a flat floating panel.
        def section(t):
            k = 1.89 * t - 0.945
            u = (lo + up) * 0.5 + span * 0.126 * k
            if j in (0, bays - 1):
                u = (lo + up) * 0.5
            x, z, r, w = read(u * h)
            w = (w * 0.524 + 0.016) * (0.83 + 0.17 * sin(pi * t))
            b = span * h * (0.354 + 0.031 * sin(pi * t)) * (0.92 if j % 4 == 3 else 1)
            return place(u, k), Y * (hand * b), Z * w + Y * (hand * b * 0.113)

        coat = linen if id == 0 and j % 5 else sand
        if id == 2:
            coat = caramel
        if j in (bays // 3, bays // 3 + 1):
            coat = d.tint
        slat = Skin(section, 0.663).body(d.fin, coat, 11 if fine else 5, 10 if fine else 5)
        if not fine:
            continue
        for flip in (-1, 1):
            a = pi / 2 * flip
            col = steel if j % 4 == 1 else ash if j % 3 else brass
            d.run(slat, col, 0.007, 0.991, a - 0.411, 0.076, 1.053, 12)
            if j % 3 == 1:
                d.leaf(
                    slat,
                    slate,
                    0.15,
                    0.724,
                    a - 0.32,
                    a + 0.194,
                    1.086,
                    1.01,
                    11,
                    3,
                    0.026,
                    skew=0.037 * flip,
                    arch=0.096,
                    out=d.fin,
                )
                d.run(slat, blue, 0.214, 0.657, a + 0.041, 0.035, 1.113, 11, True)
            if id == 0:
                for k in range(1, 5):
                    x = k * 0.193
                    d.leaf(
                        slat,
                        ash if k % 2 else brass,
                        x,
                        x + 0.008,
                        a - 0.568,
                        a + 0.641,
                        1.086,
                        0.934,
                        1,
                        4,
                        0.022,
                        skew=0.019,
                        arch=0.007,
                        out=d.ribs,
                    )
    if fine:
        for side in (-1, 1):
            for k in (-0.596, 0.666):

                def vein(u):
                    t = 0.052 + 0.925 * u
                    x, z, r, w = read(t * h)
                    return place(t, k + 0.092 * sin(pi * t)) + Z * (side * (w * 0.717 + 0.021))

                d.wire(vein, slate, 0.022, X, 29)
                d.wire(lambda u: vein(u) + Z * (side * 0.018), linen, 0.009, X, 29)
        # Two halyards from the outer engines lead to the main ribs.
        if id in (0, 1):
            for k in (-1, 1):
                a = place(0.746, 0.922 * k)
                for j in (-1, 1):
                    x = -2.282 + k * 0.716 if id == 0 else 0.296 + k * 0.663
                    u = (x + 4.653) / 8.113
                    deck = outboard[j]
                    b = deck.point(u, -0.457, 1.102)
                    c = deck.point(u, 0.15, 1.093)
                    d.wire(lambda t: a.lerp(b, t) + Y * (-0.046 * sin(t * pi)), ash, 0.0165, X, 12)
                    d.wire(lambda t: a.lerp(c, t), steel, 0.012, X, 12)
                    d.leaf(
                        deck,
                        teal,
                        u - 0.017,
                        u + 0.019,
                        -0.537,
                        0.292,
                        1.221,
                        0.958,
                        4,
                        6,
                        0.033,
                        arch=0.031,
                        taper=0.137,
                        out=d.ribs,
                    )


def sails(d, outboard):
    windcatcher(
        d,
        outboard,
        (-1.653, 0.483, 0.0),
        1,
        [
            (0, 0.526, 0.0, 1.321, 0.279),
            (0.427, 0.27, 0.01, 1.637, 0.273),
            (1.022, -0.039, 0.029, 1.491, 0.216),
            (1.736, -0.521, 0.013, 1.22, 0.172),
            (2.42, -1.084, -0.059, 0.983, 0.143),
            (2.974, -1.843, -0.13, 0.552, 0.109),
            (3.253, -2.386, -0.143, 0.228, 0.081),
        ],
        14,
        0,
    )
    windcatcher(
        d,
        outboard,
        (1.312, 0.332, 0.082),
        1,
        [
            (0, 0.421, 0.0, 0.986, 0.186),
            (0.486, 0.108, -0.039, 1.019, 0.159),
            (1.053, -0.243, -0.103, 0.807, 0.143),
            (1.749, -0.748, -0.129, 0.597, 0.133),
            (2.23, -1.347, -0.089, 0.338, 0.093),
            (2.476, -1.728, -0.068, 0.146, 0.062),
        ],
        11,
        1,
    )
    windcatcher(
        d,
        outboard,
        (-0.722, -0.6, 0.113),
        -1,
        [
            (0, 0.42, 0.0, 1.66, 0.297),
            (0.616, 0.301, -0.078, 1.63, 0.241),
            (1.187, -0.171, -0.114, 1.186, 0.202),
            (1.829, -0.667, -0.129, 0.817, 0.139),
            (2.423, -1.082, -0.179, 0.388, 0.119),
            (2.69, -1.562, -0.178, 0.193, 0.062),
        ],
        12,
        2,
    )


def spine(d):
    bridge = d.form(
        [
            (-4.682, -0.144, 0, 0.592, 0.902),
            (-4.113, -0.088, 0, 0.749, 1.069),
            (-3.318, -0.039, 0, 0.887, 1.151),
            (-2.25, 0.003, 0, 0.839, 0.975),
            (-0.671, -0.069, 0, 0.723, 0.791),
            (0.149, -0.064, 0, 0.665, 0.783),
            (1.426, 0.015, 0, 0.712, 0.914),
            (2.436, 0.049, 0, 0.823, 1.015),
            (3.242, 0.123, 0, 0.911, 0.974),
            (4.201, 0.16, 0, 0.731, 0.732),
            (4.897, 0.019, 0, 0.482, 0.504),
            (5.369, -0.196, 0, 0.203, 0.282),
            (5.517, -0.283, 0, 0.047, 0.188),
        ],
        slate,
        0.627,
        n=53,
        m=28,
    )
    d.leaf(bridge, sand, 0.033, 0.904, -0.974, 1.087, 1.12, 0.984, 41, 10, 0.011, skew=0.027, arch=0.079, rise=0.056)
    d.leaf(bridge, steel, 0.027, 0.908, 2.073, 4.211, 1.121, 0.961, 41, 11, 0.011, arch=0.109, taper=0.146)
    d.louvres(bridge, 0.059, 0.193, -0.537, 0.467, 15, teal, 1.207, 1.149)
    d.louvres(bridge, 0.113, 0.298, 2.903, 3.317, 16, slate, 1.261, 1.151)
    d.race(bridge, pi, 0.224, 0.534, 0.861, 19, 1.199)

    for h in (-1, 1):

        def cut(a, b):
            return sorted((h * a, h * b))

        d.panes(bridge, 1.213 * h, 0.147, 0.046, 0.949, 127, 1.092, (blue, gold))
        d.panes(bridge, 1.839 * h, 0.115, 0.044, 0.917, 114, 1.046, (linen, blue))
        d.race(bridge, h * 1.521, 0.171, 0.092, 0.965, 43, 1.087)
        d.run(bridge, blue, 0.263, 0.83, h * 1.721, 0.006, 1.109, 39, True, low=True)
        d.seams(bridge, 0.469, 0.858, *cut(0.346, 0.949), 17, 5, 1.207, 0.009 * h, (brass, sand, ash, sand))
        d.run(bridge, brass, 0.473, 0.929, h * 0.974, 0.017, 1.16, 33)
        d.leaf(bridge, teal, 0.54, 0.913, *cut(2.129, 2.866), 1.196, 0.988, 23, 6, 0.021, skew=0.067 * h, taper=0.111)
        d.run(bridge, gold, 0.618, 0.914, h * 2.271, 0.009, 1.218, 21, True)
        d.bell(-4.987, -0.121, h * 0.549, 0.521, 2.446, 14)
        d.bell(-5.164, 0.207, h * 1.814, 0.562, 2.685, 13)
        d.bell(-4.514, -0.662, h * 1.526, 0.376, 2.339, 10)
        fin = d.form(
            [
                (-0.126, -3.747, 1.817, 0.273, 0.316),
                (0.457, -3.088, 2.116, 0.756, 0.247),
                (0.883, -2.891, 2.383, 0.698, 0.149),
                (1.247, -3.01, 2.615, 0.632, 0.118),
                (1.583, -3.107, 2.947, 0.377, 0.074),
                (1.778, -3.328, 3.137, 0.169, 0.041),
            ],
            teal,
            0.641,
            axes=(-Y, X, Z * h),
            origin=Y * 0.361,
            n=14,
            m=16,
            out=d.fin,
        )
        d.leaf(fin, sand, 0.199, 0.844, 0.631, 2.701, 1.183, 0.978, 13, 8, 0.019, skew=-0.122)
        d.leaf(fin, brass, 0.151, 0.817, -2.266, -0.172, 1.129, 0.946, 13, 7, 0.017, arch=0.061)
        d.louvres(fin, 0.296, 0.591, 1.012, 2.038, 9, steel, 1.277, 1.207, 0.092)
        d.run(fin, gold, 0.244, 0.791, 0.818, 0.036, 1.211, 13, True)
    # Mast footing. The toe of each radiator vanishes into a socket
    # which opens through the top of the central pressure hull.
    for x, y, z, l in [(-1.458, 0.668, 0.016, 1.764), (1.506, 0.555, 0.079, 1.164), (-0.467, -0.637, 0.054, 1.624)]:
        sock = d.form(
            [
                (-1, 0, 0, 0.066, 0.174),
                (-0.767, 0, 0, 0.182, 0.397),
                (0.097, 0, 0, 0.237, 0.408),
                (0.799, 0, 0, 0.169, 0.359),
                (1, 0, 0, 0.086, 0.193),
            ],
            steel,
            0.554,
            axes=(X * l, Y, Z),
            origin=(x, y, z),
            n=12,
            m=14,
            out=d.ribs,
        )
        for side in (-1, 1):
            d.run(sock, blue, 0.131, 0.816, 1.447 * side, 0.042, 1.084, 11, True)
    # The lead end drops away in a beak. A small raised bridge projects
    # above the breakwater so the ceramic foils do not close the sight line.
    keep = d.form(
        [
            (2.289, 0.619, 0, 0.062, 0.191),
            (2.637, 0.825, 0, 0.309, 0.469),
            (3.166, 0.975, 0.043, 0.438, 0.692),
            (3.414, 0.963, 0.048, 0.41, 0.627),
            (3.835, 0.827, 0.024, 0.29, 0.47),
            (4.313, 0.763, 0.0, 0.219, 0.383),
            (4.926, 0.35, 0.0, 0.173, 0.337),
            (5.258, -0.078, 0.0, 0.116, 0.162),
        ],
        steel,
        0.677,
        n=28,
        m=20,
        out=d.bridge,
    )
    d.leaf(keep, linen, 0.069, 0.882, -1.237, 1.108, 1.117, 0.974, 24, 9, 0.017, arch=0.112)
    d.louvres(keep, 0.421, 0.694, -0.596, 0.61, 14, teal, 1.226, 1.182, skew=-0.092)
    for h in (-1, 1):
        d.panes(keep, 1.424 * h, 0.164, 0.116, 0.947, 41, 1.067)
        d.race(keep, 1.967 * h, 0.168, 0.149, 0.797, 17, 1.103)
        d.run(keep, gold, 0.139, 0.654, 1.169 * h, 0.024, 1.126, 18, True)
    d.command((3.21, 1.361, 0.038), 0.646, 0.654, False)
    d.seams(keep, 0.146, 0.403, -0.873, 0.917, 12, 8, 1.176, 0.004, (linen, sand, sand, ash))
    d.seams(bridge, 0.145, 0.368, -0.76, 0.706, 11, 7, 1.211, 0.005, (brass, linen, ash, sand))
    d.louvres(bridge, 0.37, 0.529, -0.782, -0.279, 18, teal, 1.273, 1.198, 0.018)
    d.louvres(bridge, 0.37, 0.529, 0.319, 0.812, 18, teal, 1.273, 1.198, -0.018)
    d.louvres(bridge, 0.931, 0.987, -0.779, 0.844, 9, slate, 1.171, 1.089, -0.017)
    d.race(bridge, pi, 0.18, 0.041, 0.207, 19, 1.187)


def ballast(d, h, keel, fore):
    for j in range(5):
        x = -1.831 + 0.921 * j
        height = 2.159 - j * 0.219
        rib = d.form(
            [
                (-0.18, 0, 0.666, 0.357, 0.18),
                (0.167, -0.162, 0.768, 0.428, 0.202),
                (0.529, -0.432, 0.976, 0.246, 0.112),
                (0.776, -0.854, 1.113, 0.131, 0.068),
                (1.007, -1.127, 1.164, 0.042, 0.043),
            ],
            ash,
            0.662,
            axes=(-Y * height, X, h * Z),
            origin=(x, -0.397, 0),
            n=12,
            m=12,
            out=d.fin,
        )
        d.leaf(rib, teal if j == 1 else sand, 0.128, 0.842, 0.362, 1.898, 1.117, 0.966, 14, 6, 0.036, arch=0.063, skew=0.123)
        d.run(rib, gold, 0.214, 0.781, 2.073, 0.026, 1.093, 12, True)
        d.louvres(rib, 0.217, 0.473, 0.834, 1.454, 6, slate, 1.218, 1.154, skew=0.113)
        if d.low:
            continue
        a = rib.point(0.884, 1.559, 1.044)
        skin = keel if j < 3 else fore
        u = (x + 4.113) / 6.09 if j < 3 else (x - 0.35) / 4.985
        b = skin.point(u, 2.458, 0.951)
        c = skin.point(u + 0.04, 2.37, 0.962)
        d.wire(lambda t: a.lerp(b, t), steel, 0.021, X, 8)
        d.wire(lambda t: a.lerp(c, t), brass, 0.014, X, 7)


def hull(d, h):
    axes = (X, Y, Z * h)
    side = d.form(
        [
            (-4.653, 0.2, 1.785, 0.429, 0.474),
            (-4.167, 0.199, 1.929, 0.633, 0.664),
            (-3.236, 0.252, 2.021, 0.731, 0.616),
            (-2.299, 0.208, 2.066, 0.687, 0.594),
            (-1.511, 0.209, 1.927, 0.534, 0.557),
            (-0.647, 0.186, 1.69, 0.431, 0.387),
            (0.145, 0.098, 1.469, 0.314, 0.263),
            (1.711, 0.047, 1.183, 0.251, 0.211),
            (2.622, 0.096, 0.984, 0.264, 0.239),
            (3.46, 0.211, 0.769, 0.178, 0.187),
        ],
        slate,
        0.529,
        axes=axes,
        n=44,
        m=20,
    )
    d.leaf(side, sand, 0.04, 0.882, -1.139, 1.14, 1.162, 0.971, 39, 10, 0.014, skew=-0.091, arch=0.107, taper=0.147)
    d.leaf(side, teal, 0.076, 0.841, 1.937, 3.512, 1.104, 0.956, 37, 6, 0.026, skew=-0.021, taper=0.12)
    d.leaf(side, d.tint, 0.218, 0.286, -0.863, 1.174, 1.215, 0.983, 7, 8, 0.014, skew=-0.144)
    d.leaf(side, linen, 0.306, 0.589, -0.791, 0.578, 1.204, 0.993, 15, 7, 0.015, skew=-0.151)
    d.race(side, 1.497, 0.201, 0.441, 0.849, 23, 1.086)
    d.race(side, -1.552, 0.214, 0.197, 0.698, 19, 1.054)
    d.locks(side, 0.123, 0.413, 5, 0.134, 0.094, 0.15, level=1.167)
    d.run(side, brass, 0.134, 0.418, 1.319, 0.021, 1.063, 21)
    d.run(side, linen, 0.098, 0.407, 1.802, 0.009, 1.072, 21)
    d.louvres(side, 0.051, 0.111, 0.938, 1.86, 9, steel, 1.134, 1.076, skew=-0.083)
    for k in range(6):
        u = 0.118 + k * 0.058
        d.leaf(side, teal if k % 3 else brass, u, u + 0.009, 1.228, 1.957, 1.127, 0.958, 2, 8, 0.036, out=d.ribs)
        d.run(side, blue, u + 0.002, u + 0.006, 1.555, 0.081, 1.149, 3, True)
    d.panes(side, 1.177, 0.093, 0.112, 0.834, 89, 1.082)
    d.panes(side, 1.911, 0.119, 0.129, 0.713, 82, 1.144)
    d.louvres(side, 0.092, 0.197, -0.662, 0.697, 12, steel, 1.262, 1.191, skew=-0.082)
    d.louvres(side, 0.246, 0.526, 2.176, 3.024, 16, steel, 1.217, 1.124, skew=0.046)
    d.seams(side, 0.379, 0.741, -0.187, 0.598, 16, 5, 1.239, 0.006, (ash, sand, brass, linen))
    d.run(side, blue, 0.111, 0.824, 1.724, 0.013, 1.091, 35, True, low=True)
    d.run(side, brass, 0.16, 0.883, 0.917, 0.029, 1.193, 34)
    keel = d.form(
        [
            (-4.303, -0.624, 1.534, 0.337, 0.331),
            (-3.679, -0.607, 1.644, 0.468, 0.443),
            (-2.485, -0.638, 1.712, 0.513, 0.426),
            (-1.59, -0.693, 1.566, 0.438, 0.438),
            (-0.236, -0.653, 1.27, 0.249, 0.334),
            (0.962, -0.356, 1.176, 0.172, 0.219),
            (1.787, -0.256, 0.819, 0.146, 0.164),
        ],
        steel,
        0.71,
        axes=axes,
        n=29,
        m=18,
    )
    d.leaf(keel, ash, 0.051, 0.717, 0.961, 2.47, 1.128, 0.957, 21, 7, 0.018, skew=0.193, taper=0.26)
    d.louvres(keel, 0.179, 0.483, 1.257, 1.977, 23, slate, 1.249, 1.175, skew=0.016)
    d.race(keel, 2.847, 0.298, 0.183, 0.762, 17, 1.109)
    d.run(keel, blue, 0.231, 0.826, 2.066, 0.026, 1.143, 22, True)
    for k in range(5):
        x = -3.511 + k * 0.896
        root = side.frame((x + 4.653) / 8.113)[0]
        pt = V((x + 0.271, 0.076 if k < 3 else -0.081, 0.616 * h))
        d.wire(lambda u: pt.lerp(root, u) + Y * (0.19 * sin(u * pi)), slate, 0.216, X, 9, 8, low=True)
        d.wire(lambda u: pt.lerp(root, u) + Y * (0.353 * sin(u * pi)), brass, 0.076, X, 9, 6)
        if not d.low:
            a = V((x + 0.416, -0.377, 0.677 * h))
            d.wire(lambda u: a.lerp(root, u), ash, 0.068, Y, 9, 6)
            mast(d.f, side.point(0.137 + 0.083 * k, 0.46, 1.12), 0.274 + 0.082 * k, 0.438)
    fore = d.form(
        [
            (0.482, 0.061, 1.33, 0.104, 0.17),
            (1.437, 0.091, 1.254, 0.326, 0.41),
            (2.334, 0.076, 1.179, 0.621, 0.511),
            (2.917, 0.107, 1.157, 0.669, 0.526),
            (3.638, 0.213, 1.053, 0.578, 0.492),
            (4.477, 0.294, 0.829, 0.442, 0.417),
            (5.162, 0.31, 0.583, 0.206, 0.234),
            (5.467, 0.46, 0.421, 0.081, 0.073),
        ],
        steel,
        0.651,
        axes=axes,
        n=31,
        m=20,
    )
    d.leaf(fore, teal, 0.064, 0.862, -0.916, 0.987, 1.164, 0.926, 33, 7, 0.017, arch=0.131, skew=-0.102, taper=0.093)
    d.leaf(fore, linen, 0.151, 0.925, 2.142, 3.128, 1.126, 0.956, 29, 6, 0.018, skew=0.093)
    d.louvres(fore, 0.383, 0.667, -0.247, 0.747, 17, slate, 1.26, 1.201, skew=-0.132)
    d.panes(fore, 1.312, 0.139, 0.173, 0.864, 67, 1.096)
    d.race(fore, 1.658, 0.214, 0.236, 0.875, 21, 1.049)
    d.run(fore, gold, 0.142, 0.931, 2.036, 0.011, 1.166, 21, True)
    d.leaf(fore, brass, 0.144, 0.9, 0.844, 1.131, 1.193, 0.937, 26, 3, 0.013, skew=-0.069)
    d.louvres(fore, 0.217, 0.511, 2.487, 3.103, 17, ash, 1.238, 1.182, -0.02)
    d.race(fore, -0.661, 0.193, 0.154, 0.941, 26, 1.214)
    d.seams(fore, 0.23, 0.41, -0.312, 0.437, 8, 4, 1.194, 0.006, (teal, teal, steel, slate))
    d.seams(fore, 0.723, 0.851, -0.206, 0.573, 7, 5, 1.218, 0.009, (teal, teal, slate, steel))
    d.louvres(fore, 0.649, 0.813, 2.328, 2.901, 11, teal, 1.216, 1.142, skew=-0.103)
    d.panes(fore, 2.066, 0.133, 0.123, 0.827, 57, 1.108)
    d.panes(keel, 1.078, 0.169, 0.118, 0.781, 71, 1.151)
    d.seams(keel, 0.116, 0.494, 2.137, 2.489, 11, 4, 1.173, -0.008, (ash, oak, brass, steel))
    d.race(keel, 3.63, 0.187, 0.09, 0.478, 15, 1.067)
    d.louvres(keel, 0.059, 0.157, 0.391, 1.416, 9, teal, 1.178, 1.099, 0.039)
    # Knuckled protective collars echo the outriggers, with windows
    # below and a row of collision lamps in the recessed channels.
    for k in range(3):
        u = 0.38 + 0.077 * k
        d.leaf(
            fore,
            ash if k != 1 else teal,
            u,
            u + 0.031,
            0.964,
            2.929,
            1.226,
            0.976,
            4,
            12,
            0.028,
            skew=-0.131,
            arch=0.206,
            taper=0.176,
            out=d.ribs,
        )
        d.run(fore, gold, u + 0.083, u + 0.114, 1.53, 0.021, 1.236, 4, True)
    if not d.low:
        for k in range(3):
            d.wire(
                lambda t: fore.point(0.04 + 0.903 * t, 0.356 + k * 0.154, 1.213) + Y * (0.113 * sin(t * pi)),
                ash if k != 1 else steel,
                0.016,
                Z,
                39,
            )
    return side, keel, fore


def clipper(f):
    d = Detail(f, (tar, slate, steel, ash, linen, brass, gold, blue))
    spine(d)
    outboard = {}
    for h in (-1, 1):
        side, keel, fore = hull(d, h)
        outboard[h] = side
        ballast(d, h, keel, fore)
    sails(d, outboard)
