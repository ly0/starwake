"""XT-11 落日方尖碑. Three long scimitars carry a broken eclipsing rim.
The counterweights rotate about the fore-aft axis in two independent
channels. All fixed ties pass aft of the rotor plane.
"""

from math import pi, tau, sin, cos
from streamform import X, Y, Z, V, halo
from lantern import mast
from arsenal import Detail

shade = 0x160E1B
tempered = 0x302436
rust = 0x5D3233
wine = 0x6E2D2A
ember = 0x983330
alloy = 0x754B43
brass = 0xAE763D
gilt = 0xE3B25B
ivory = 0xDEC099
burn = 0xFF6034
rose = 0xFFAD84
saffron = 0xFFDE85
ice = 0x9FF3FF
centre = V((-1.53, 0.066, 0))


def flare(d):
    fine = not d.low

    def belt(out, color, r, size, dx=0, a=0, span=tau, n=90, e=0.661, profile=None):
        return halo(
            out,
            color,
            centre + X * dx,
            (Y, Z),
            r,
            size,
            a,
            span,
            n if fine else max(2, n // 3),
            8 if fine else 5,
            e,
            profile,
        )

    # Three aft buttresses curve over the moving parts. The shadowed
    # break between sectors is visible through both sides of the ship.
    for j in range(3):
        a = tau * j / 3
        u = Y * cos(a) + Z * sin(a)
        v = Z * cos(a) - Y * sin(a)

        def profile(t):
            f = 0.16 + 0.84 * sin(pi * t) ** 0.646
            return f, f, 0.074 * cos(t * tau), -0.151 * cos(t * tau)

        arc = belt(d.spine, tempered, 2.664, (0.186, 0.316), 0, a - 0.911, 1.822, 35, 0.61, profile)
        for hand in (-1, 1):

            def edges(q, w):
                return sorted((q * hand, w * hand))

            d.leaf(
                arc,
                brass,
                0.057,
                0.929,
                *edges(0.179, 1.217),
                1.166,
                0.981,
                26,
                6,
                0.017,
                skew=0.022 * hand,
                arch=0.067,
                taper=0.173,
            )
            d.run(arc, saffron, 0.109, 0.913, 1.311 * hand, 0.037, 1.073, 26, True, low=True)
            d.panes(arc, 1.599 * hand, 0.125, 0.169, 0.818, 44, 1.095, (burn, ice))
            if fine:
                for k in range(7):
                    z = 0.182 + 0.104 * k
                    d.leaf(
                        arc,
                        gilt if k % 3 else wine,
                        z,
                        z + 0.029,
                        *edges(0.283, 1.744),
                        1.237,
                        0.926,
                        2,
                        9,
                        0.046,
                        skew=hand * 0.02,
                        out=d.ribs,
                    )
                d.louvres(arc, 0.298, 0.723, *edges(1.932, 2.709), 15, alloy, 1.145, 1.054, 0.013 * hand)
        d.race(arc, 0, 0.193, 0.091, 0.892, 21, 1.132)
        # A raised, two-ended stern drive at the root of every crescent.
        shoe = d.form(
            [
                (-3.31, 2.715, 0.012, 0.143, 0.176),
                (-3.104, 2.769, 0.064, 0.253, 0.284),
                (-2.697, 2.829, 0.059, 0.297, 0.396),
                (-2.243, 2.772, 0.033, 0.249, 0.338),
                (-1.914, 2.719, 0, 0.147, 0.284),
                (-1.463, 2.699, 0, 0.161, 0.267),
                (-1.017, 2.646, -0.025, 0.123, 0.221),
                (-0.518, 2.537, -0.057, 0.048, 0.091),
                (-0.317, 2.519, -0.076, 0.017, 0.043),
            ],
            wine,
            0.737,
            axes=(X, u, v),
            origin=Y * centre.y,
            n=25,
            m=16,
            out=d.fin,
        )
        d.leaf(shoe, brass, 0.124, 0.855, -1.114, 1.131, 1.132, 0.945, 19, 7, 0.025, arch=0.109, rise=0.086)
        d.louvres(shoe, 0.164, 0.451, -0.694, 0.769, 11, tempered, 1.273, 1.194, skew=0.03)
        for h in (-1, 1):
            d.panes(shoe, h * 1.511, 0.152, 0.18, 0.728, 31, 1.046)
            d.run(shoe, rose, 0.236, 0.813, h * 1.062, 0.022, 1.126, 17, True)
        pos = u * 2.744 + v * 0.036 + Y * centre.y
        d.bell(-3.556, pos.y, pos.z, 0.191, 2.801, 9)
        bow = d.form(
            [
                (0.777, -2.134, 0, 0.92, 0.317),
                (0.973, -2.498, 0.02, 1.128, 0.329),
                (1.33, -2.856, 0.07, 1.139, 0.251),
                (1.711, -2.962, 0.13, 0.954, 0.199),
                (2.112, -2.847, 0.118, 0.736, 0.179),
                (2.493, -2.678, 0.066, 0.512, 0.222),
                (2.818, -2.472, 0.056, 0.427, 0.187),
                (3.082, -2.293, 0.022, 0.147, 0.107),
                (3.252, -2.014, 0, 0.049, 0.043),
            ],
            rust,
            0.764,
            axes=(u, X, v),
            origin=Y * centre.y,
            n=24,
            m=18,
            out=d.ribs,
        )
        d.leaf(
            bow,
            brass,
            0.056,
            0.911,
            -1.21,
            1.258,
            1.141,
            0.988,
            25,
            9,
            0.017,
            arch=0.087,
            skew=-0.036,
            rise=0.078,
            taper=0.17,
        )
        d.leaf(bow, wine, 0.072, 0.855, 2.213, 4.119, 1.122, 0.963, 21, 6, 0.017, taper=0.171, arch=0.066)
        d.louvres(bow, 0.337, 0.588, 2.488, 3.794, 11, tempered, 1.2, 1.133)
        for h in (-1, 1):
            d.race(bow, h * 1.664, 0.206, 0.24, 0.829, 17, 1.088)
            d.run(bow, gilt, 0.146, 0.778, h * 0.821, 0.039, 1.237, 21)
            d.run(bow, burn, 0.321, 0.831, h * 1.391, 0.011, 1.104, 21, True)
    # Two thin bands. The rear bands are studded counterweights. The
    # bright forward band has terminal arcs curved into the same race.
    with d.rotor("Day ring", centre, X, -147):
        belt(d.spine, brass, 2.263, (0.047, 0.043))
        for j in range(18):
            a = tau * j / 18
            belt(d.spine, alloy if j % 3 else gilt, 2.269, (0.073, 0.093), 0, a, 0.194, 6)
            belt(d.light, saffron, 2.261, (0.018, 0.059), 0, a + 0.226, 0.076, 4)
            if fine:
                belt(d.spine, tempered, 2.273, (0.029, 0.104), 0, a + 0.019, 0.143, 6)
                belt(d.light, burn, 2.273, (0.013, 0.113), 0, a + 0.046, 0.078, 6)
    with d.rotor("Night ring", centre, X, 103):
        belt(d.spine, rust, 2.051, (0.061, 0.079), 0.083)
        belt(d.light, burn, 1.974, (0.018, 0.038), 0.084)
        for j in range(9):
            a = tau * j / 9
            belt(d.spine, gilt if j % 3 else d.tint, 2.056, (0.083, 0.127), 0.105, a, 0.269, 8)
            belt(d.light, saffron, 2.053, (0.032, 0.138), 0.105, a + 0.091, 0.093, 4)


def shank(d):
    hull = d.form(
        [
            (-4.682, 0.065, 0, 0.676, 0.673),
            (-4.373, 0.066, 0, 0.859, 0.878),
            (-3.716, 0.066, 0, 1.031, 1.014),
            (-3.141, 0.116, 0, 1.145, 1.129),
            (-2.214, 0.134, 0, 1.063, 1.116),
            (-1.488, 0.14, 0, 0.987, 1.066),
            (-0.882, 0.165, 0, 1.091, 1.086),
            (-0.141, 0.193, 0, 1.228, 1.227),
            (0.632, 0.201, 0, 1.181, 1.134),
            (1.426, 0.16, 0, 0.854, 0.871),
            (2.849, 0.132, 0, 0.531, 0.468),
            (4.069, 0.13, 0, 0.243, 0.216),
            (5.316, 0.125, 0, 0.028, 0.027),
        ],
        tempered,
        0.937,
        n=58,
        m=36,
    )
    for j in range(7):
        a = tau * j / 7
        d.bell(-4.93, 0.066 + 0.623 * cos(a), 0.623 * sin(a), 0.269, 2.634, 9)
        start = tau * (j + 0.5) / 7
        d.leaf(
            hull,
            alloy if j % 2 else rust,
            0.014,
            0.206,
            start - 0.291,
            start + 0.278,
            1.156,
            0.938,
            16,
            5,
            0.014,
            arch=0.047,
            taper=0.21,
            rise=0.065,
        )
        d.run(hull, saffron, 0.056, 0.188, start, 0.007, 1.227, 21, True)
        d.louvres(hull, 0.049, 0.097, start - 0.207, start + 0.204, 7, tempered, 1.285, 1.21, skew=0.012)
    d.bell(-5.102, 0.066, 0, 0.349, 2.913, 12)
    for j in range(3):
        a = j * tau / 3
        u = Y * cos(a) + Z * sin(a)
        v = Z * cos(a) - Y * sin(a)
        d.leaf(hull, rust, 0.088, 0.92, a - 0.799, a + 0.799, 1.091, 0.959, 46, 12, 0.014, arch=0.125, taper=0.111)
        d.race(hull, a + pi / 3, 0.169, 0.078, 0.815, 37, 1.09)
        d.leaf(
            hull, alloy, 0.142, 0.418, a - 0.503, a + 0.458, 1.171, 0.983, 21, 6, 0.017, skew=-0.032, arch=0.061, rise=0.047
        )
        d.louvres(hull, 0.19, 0.344, a - 0.263, a + 0.279, 18, tempered, 1.264, 1.226, skew=0.019)
        d.panes(hull, a + 0.718, 0.085, 0.125, 0.768, 93, 1.131, (ice, saffron))
        d.panes(hull, a - 0.68, 0.137, 0.168, 0.728, 88, 1.141, (saffron, burn))
        d.run(hull, gilt, 0.223, 0.788, a - 0.513, 0.023, 1.155, 41)
        d.run(hull, burn, 0.106, 0.948, a + 0.866, 0.009, 1.089, 41, True, low=True)
        # Gilded edge of a long, hollow blade. Its tip is rooted in the
        # shank while the arch leaves a clear view out to the eclipse.
        arch = d.form(
            [
                (-1.266, 0.821, 0, 0.213, 0.426),
                (-0.619, 1.08, 0, 0.371, 0.461),
                (0.386, 1.295, 0, 0.419, 0.527),
                (0.922, 1.39, 0, 0.306, 0.436),
                (1.869, 1.369, 0, 0.223, 0.313),
                (2.613, 1.12, 0, 0.157, 0.246),
                (3.488, 0.813, 0, 0.114, 0.194),
                (4.168, 0.406, 0, 0.092, 0.101),
                (4.716, 0.161, 0, 0.067, 0.084),
                (5.127, 0.028, 0, 0.027, 0.024),
            ],
            rust,
            0.679,
            axes=(X, u, v),
            origin=Y * 0.134,
            n=37,
            m=20,
            out=d.fin,
        )
        d.leaf(arch, brass, 0.063, 0.879, -1.211, 1.211, 1.121, 0.928, 32, 11, 0.022, arch=0.141, rise=0.087, taper=0.119)
        d.leaf(arch, wine, 0.063, 0.816, 2.084, 4.199, 1.096, 0.951, 27, 7, 0.012, arch=0.123, taper=0.132)
        d.leaf(arch, ember, 0.111, 0.787, -0.609, 0.502, 1.233, 1.012, 29, 6, 0.014, arch=0.061, rise=0.051, taper=0.167)
        d.louvres(arch, 0.13, 0.321, -0.378, 0.3, 16, tempered, 1.344, 1.269, skew=0.063)
        d.race(arch, pi, 0.245, 0.303, 0.756, 21, 1.204)
        d.seams(arch, 0.353, 0.592, -0.291, 0.311, 12, 4, 1.293, -0.007, shade=(ember, ember, wine, brass))
        d.run(arch, brass, 0.377, 0.762, 0.077, 0.039, 1.298, 22)
        for k in range(5):
            step = 0.329 + 0.055 * k
            d.leaf(
                arch,
                brass if k == 1 else alloy,
                step,
                step + 0.009,
                -0.673,
                0.696,
                1.328,
                0.971,
                2,
                7,
                0.037,
                skew=0.017,
                arch=0.066,
                taper=0.112,
                out=d.ribs,
            )
        for h in (-1, 1):
            d.run(arch, gilt, 0.189, 0.864, h * 0.768, 0.056, 1.251, 33)
            d.panes(arch, 1.507 * h, 0.172, 0.107, 0.698, 74, 1.106)
            d.run(arch, burn, 0.268, 0.89, 1.824 * h, 0.023, 1.104, 31, True, low=True)
            d.seams(
                arch,
                0.326,
                0.669,
                *sorted((h * 0.806, h * 1.147)),
                14,
                3,
                1.199,
                -h * 0.009,
                shade=(alloy, brass, brass, gilt),
            )
        # Narrow steps of the gold blade continue right to the tip.
        d.leaf(
            hull, brass, 0.556, 0.979, a - 0.633, a + 0.57, 1.249, 0.991, 28, 8, 0.011, arch=0.03, taper=0.174, rise=0.037
        )
        d.seams(hull, 0.604, 0.817, a - 0.537, a + 0.559, 14, 6, 1.304, 0.004, (wine, alloy, rust, ember))
        d.louvres(hull, 0.82, 0.924, a - 0.377, a + 0.398, 11, tempered, 1.369, 1.302)
        for h in (-1, 1):
            d.run(hull, saffron, 0.613, 0.907, a + h * 0.517, 0.008, 1.291, 34, True)
        for j in range(3):
            x = 1.541 + 0.637 * j
            inner = Y * 0.13 + X * (x - 0.483) + u * (1.07 - 0.184 * j)
            outer = arch.point((x + 1.266) / 6.393, pi, 0.96)
            d.wire(lambda t: inner.lerp(outer, t), brass, 0.042, v, 7, 7, low=True)
            d.wire(lambda t: inner.lerp(outer, t) + v * 0.053, wine, 0.021, v, 7, 5)
    for x, r, col, w in [
        (-4.293, 1.139, alloy, 0.087),
        (-4.146, 1.164, gilt, 0.03),
        (-3.918, 1.177, wine, 0.068),
        (-0.952, 1.308, brass, 0.059),
        (-0.784, 1.325, rust, 0.077),
    ]:
        halo(d.spine, col, (x, 0.138, 0), (Y, Z), r, (w, w * 0.837), n=24 if d.low else 64, m=5 if d.low else 8)


def passage(d):
    for hand in (-1, 1):
        # These bells vector the lower gondolas independently. Hangar
        # openings on the outside face are below the stationary tie beams.
        d.bell(-4.576, -0.107, 1.187 * hand, 0.289, 2.52, 10)
        flank = d.form(
            [
                (-4.277, -0.103, 1.201, 0.269, 0.33),
                (-3.747, -0.124, 1.226, 0.353, 0.413),
                (-2.668, -0.154, 1.209, 0.427, 0.438),
                (-1.914, -0.126, 1.181, 0.474, 0.386),
                (-0.961, -0.141, 1.317, 0.434, 0.387),
                (0.103, -0.167, 1.409, 0.391, 0.394),
                (0.769, -0.111, 1.286, 0.338, 0.38),
                (1.646, -0.177, 0.998, 0.225, 0.221),
                (2.674, -0.107, 0.569, 0.084, 0.172),
                (3.115, -0.029, 0.36, 0.072, 0.063),
            ],
            shade,
            0.719,
            axes=(X, Y, Z * hand),
            n=41,
            m=18,
            out=d.bays,
        )
        d.leaf(flank, brass, 0.042, 0.847, -0.76, 1.101, 1.111, 0.948, 34, 8, 0.041, skew=0.093, arch=0.046, taper=0.126)
        d.leaf(flank, alloy, 0.101, 0.865, 2.199, 3.668, 1.164, 0.949, 34, 7, 0.021, skew=-0.128, taper=0.231)
        d.leaf(flank, d.tint, 0.586, 0.659, -0.87, 1.132, 1.211, 1.039, 7, 8, 0.019, skew=0.12, arch=0.084, taper=0.113)
        d.run(flank, gilt, 0.093, 0.767, 0.631, 0.049, 1.162, 34)
        d.panes(flank, 1.129, 0.103, 0.152, 0.821, 71, 1.137)
        d.panes(flank, 1.952, 0.129, 0.11, 0.726, 78, 1.123)
        if not d.low:
            for k in range(5):
                x = 0.068 + 0.05475 * k
                d.leaf(flank, alloy if k % 2 else rust, x, x + 0.009, 1.251, 1.903, 1.095, 0.979, 2, 7, 0.046, out=d.ribs)
                d.run(flank, rose, x + 0.002, x + 0.005, 1.461, 0.039, 1.119, 2, True)
        d.locks(flank, 0.073, 0.292, 4, 0.114, 0.077, 0.123, level=1.128)
        d.locks(flank, 0.48, 0.628, 3, 0.091, 0.064, 0.093, level=1.144)
        d.race(flank, 1.541, 0.174, 0.303, 0.468, 10, 1.067)
        d.race(flank, 0.128, 0.193, 0.131, 0.558, 17, 1.139)
        d.louvres(flank, 0.231, 0.427, 2.276, 2.981, 15, rust, 1.253, 1.207, 0.063)
        d.run(flank, burn, 0.177, 0.714, 2.181, 0.021, 1.186, 22, True, low=True)
        rise = d.form(
            [
                (-0.993, 0.312, 1.083, 0.086, 0.113),
                (-0.662, 0.551, 1.182, 0.261, 0.248),
                (-0.16, 0.682, 1.183, 0.411, 0.346),
                (0.41, 0.626, 1.192, 0.386, 0.318),
                (1.197, 0.509, 0.897, 0.251, 0.224),
                (1.818, 0.477, 0.633, 0.122, 0.134),
                (2.482, 0.257, 0.513, 0.057, 0.083),
            ],
            wine,
            0.846,
            axes=(X, Y, Z * hand),
            n=21,
            m=18,
            out=d.plate,
        )
        d.leaf(rise, ember, 0.133, 0.791, -0.764, 1.249, 1.138, 0.929, 21, 8, 0.021, arch=0.131)
        d.run(rise, gilt, 0.304, 0.829, 1.047, 0.039, 1.182, 21)
        d.run(rise, saffron, 0.231, 0.738, 1.864, 0.015, 1.082, 21, True)
        d.seams(rise, 0.276, 0.613, -0.331, 0.619, 11, 4, 1.173, 0.009, (rust, wine, ember, wine))
        d.louvres(rise, 0.361, 0.738, 1.23, 1.693, 13, rust, 1.173, 1.128, -0.102)
        # Inboard stays join the lower blade sleeves to the shank.
        for j in range(4):
            a = rise.point(0.432 + j * 0.097, 2.061, 0.934)
            b = flank.point(0.646 + j * 0.057, 0.119, 0.94)
            d.wire(lambda t: a.lerp(b, t) + Z * (hand * 0.121 * sin(t * pi)), brass, 0.033, Y, 11)
    d.command((0.263, 1.849, 0), 0.772, 0.492)
    if not d.low:
        for h in (-1, 1):
            for j in range(4):
                mast(d.f, V((-0.47 + j * 0.169, 1.502 + 0.066 * j, 0.31 * h)), 0.291 + 0.146 * sin(0.4 * j), 0.416)


def obelisk(f):
    d = Detail(f, (shade, tempered, rust, wine, ivory, gilt, rose, ice))
    flare(d)
    shank(d)
    passage(d)
