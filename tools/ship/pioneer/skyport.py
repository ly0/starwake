"""CV-32 天幕 and CC-32 云上都. The first is a shallow catamaran
with a vaulted sun shade. The other is a deep, slab-sided spaceport with
an elevated district and an asymmetric cluster of relay reflectors.
"""

from math import cos, pi, sin, tau

from armada import ash, ferrous
from aviation import Airfield
from caravan import basalt, black, chrome, clay, fire, ice, oxide, sand, wrought
from lantern import array, mast
from streamform import Skin, V, X, Y, Z, halo

linen = 0xCAB699
rust = 0x6C3924
copper = 0xD18448
solar = 0x6B6154


def canopy(d):
    # A louvred roof across the full beam. Every shutter has two pressure
    # skins with a rolled leading edge. The viewer can see through the slots.
    def point(t, q):
        span = 1.838 + 0.16 * sin(pi * t)
        y = 0.511 + (0.649 + 0.653 * sin(pi * t)) * (1 - q * q) + 0.112 * q
        return V((-3.191 + 4.966 * t - 0.357 * q * q, y, q * span))

    for j in range(13):
        t = j / 13

        def roof(z):
            q = 2 * z - 1
            p = point(t + 0.028, q)
            dy = point(t + 0.028, q + 0.001) - p
            u = X.cross(dy).normalized()
            return p, (X - u * 0.197) * (0.169 + 0.021 * cos(t * tau)), -u * 0.052

        s = Skin(roof, 0.471)
        s.body(d.fin, basalt, 10 if d.low else 28, 6 if d.low else 12)
        d.leaf(
            s,
            (oxide if j % 4 else clay) if j not in (3, 4, 11) else sand,
            0.021,
            0.966,
            0.248,
            2.796,
            r=1.181,
            n=20,
            m=6,
            skew=0.039,
            out=d.fin,
        )
        d.leaf(s, solar, 0.067, 0.919, -2.701, -0.179, r=1.154, n=18, m=4, out=d.fin)
        d.run(s, copper, 0.063, 0.943, 2.381, 0.065, 1.24, 25)
        if not d.low:
            for k in range(4):
                x = 0.071 + 0.228 * k
                d.leaf(
                    s,
                    d.tint if k == 1 and j in (3, 4, 11) else rust,
                    x,
                    x + 0.181,
                    0.619,
                    2.196,
                    n=6,
                    m=4,
                    r=1.233,
                    base=1.141,
                    skew=0.039,
                    out=d.fin,
                )
                for n in range(3):
                    w = x + 0.046 * n + 0.032
                    d.leaf(
                        s, ash if n == 0 else clay, w, w + 0.013, 0.421, 2.382, n=1, m=5, r=1.29, base=1.145, skew=0.028
                    )
                    d.run(s, ice if n == 0 else fire, w + 0.02, w + 0.031, 2.276, 0.083, 1.269, 2, True)
                d.run(s, fire, x + 0.017, x + 0.113, -0.213, 0.057, 1.097, 5, True)
    for q in (-1, -0.63, 0, 0.63, 1):

        def track(t):
            return point(t, q) + Y * (0.074 if q == 0 else 0.037)

        d.wire(track, chrome if q else basalt, (0.068, 0.071), axis=Z, steps=25, low=True, out=d.ribs)
        d.wire(lambda t: track(t) + Y * 0.046, ice if not q else fire, 0.016, axis=Z, steps=25, lit=True)
    for k in (0, 4, 8, 12):
        for h in (-1, 1):
            edge = point((k + 0.327) / 13, h)
            d.f.truss(edge, edge + V((0.13, -0.791, -0.66 * h)), 0.157, 5)


def sky(d):
    core = d.form(
        [
            (-4.403, -0.318, 0, 0.371, 0.433),
            (-3.731, -0.299, 0, 0.42, 0.519),
            (-2.996, -0.276, 0, 0.451, 0.433),
            (-1.243, -0.286, 0, 0.374, 0.301),
            (0.673, -0.203, 0, 0.361, 0.407),
            (1.712, -0.059, 0, 0.491, 0.631),
            (2.629, 0.011, 0, 0.617, 0.697),
            (3.377, 0.031, 0, 0.428, 0.633),
            (4.157, 0.086, 0, 0.412, 0.539),
            (4.563, 0.147, 0, 0.271, 0.441),
            (4.901, 0.232, 0, 0.076, 0.283),
        ],
        wrought,
        0.575,
        n=43,
        m=24,
    )
    d.leaf(core, rust, 0.029, 0.728, -0.664, 0.681, n=33, m=8, arch=0.093)
    d.leaf(core, basalt, 0.127, 0.896, 2.069, 4.273, n=32, m=12, arch=0.077)
    d.leaf(core, oxide, 0.719, 0.939, -1.224, 1.187, n=19, m=10, arch=0.081)
    d.leaf(core, d.tint, 0.829, 0.873, -1.124, 1.257, r=1.142, n=6, m=8, arch=0.058)
    d.race(core, pi, 0.248, 0.219, 0.873, 37, 1.103)
    d.race(core, 0, 0.341, 0.093, 0.721, 29, 1.098)
    d.louvres(core, 0.726, 0.892, 2.524, 3.649, 17, ash, 1.18, 1.083)
    d.seams(core, 0.724, 0.941, -0.848, 0.689, 13, 6, 1.119, 0.006, (oxide, basalt, clay, oxide))
    d.bell(-4.969, -0.297, 0, 0.349, 3.21)
    for h in (-1, 1):
        d.panes(core, h * 1.421, 0.154, 0.217, 0.971, 81, 1.084, (ice, fire))
        d.louvres(core, 0.556, 0.688, *sorted((0.611 * h, 1.147 * h)), 13, chrome, 1.143, 1.072)
        barge = d.form(
            [
                (-4.033, 0.017, 1.196, 0.371, 0.34),
                (-3.518, -0.107, 1.259, 0.427, 0.498),
                (-2.898, -0.169, 1.281, 0.443, 0.498),
                (-1.479, -0.123, 1.369, 0.391, 0.436),
                (-0.312, -0.059, 1.401, 0.376, 0.44),
                (0.483, -0.082, 1.314, 0.391, 0.444),
                (1.351, -0.101, 1.224, 0.326, 0.407),
                (2.231, -0.103, 0.994, 0.215, 0.341),
                (3.48, -0.211, 0.562, 0.097, 0.102),
            ],
            basalt,
            0.599,
            (X, Y, Z * h),
            n=36,
            m=20,
        )
        d.leaf(barge, oxide, 0.036, 0.791, 0.084, 1.373, n=26, m=8, skew=0.058)
        d.leaf(barge, ash, 0.188, 0.801, 2.036, 3.516, n=27, m=8, skew=-0.089)
        d.leaf(barge, d.tint, 0.331, 0.422, 0.073, 1.353, n=9, m=8, skew=0.047, r=1.101)
        d.panes(barge, 1.651, 0.108, 0.034, 0.871, 78, 1.086)
        d.panes(barge, -1.272, 0.218, 0.073, 0.691, 55, 1.118)
        d.louvres(barge, 0.039, 0.237, -0.314, 0.774, 18, chrome, 1.162, 1.089)
        d.race(barge, 2.182, 0.227, 0.129, 0.759, 23, 1.109)
        d.race(barge, -0.626, 0.242, 0.207, 0.792, 24, 1.117)
        d.seams(barge, 0.294, 0.692, 0.483, 1.211, 18, 4, 1.119, 0.012, (rust, clay, oxide, oxide))
        d.run(barge, fire, 0.301, 0.687, 1.223, 0.023, 1.191, 24, True)
        for j in (0, 1, 2):
            x = -3.553 + j * 2.286
            d.f.truss((x, -0.274, 0.294 * h), (x + 0.316, -0.184, h * 1.21), 0.317, 6)
        d.gallery(1 + int(h < 0), (1.896, 0.012, h * 2.096), 1.04, 1.37, clay, linen)
        d.gallery(3 + int(h < 0), (-1.831, -0.246, h * 2.358), 1.055, 1.44, oxide, chrome)
        d.louvres(barge, 0.077, 0.292, 1.816, 2.531, 13, rust, 1.179, 1.068, 0.027)
        d.run(barge, copper, 0.193, 0.746, 1.819, 0.029, 1.154, 22)
        d.run(barge, ice, 0.278, 0.704, 1.411, 0.014, 1.143, 22, True)
        d.bell(-4.743, 0.012, h * 1.236, 0.367, 3.18, 9)
    canopy(d)
    d.command((2.409, 0.571, -0.171), 0.874, 0.233)
    if not d.low:
        for i in range(3):
            mast(d.f, (3.301 + i * 0.171, 0.431, -0.172), 0.566 - 0.124 * i)


def dish(d, p, yaw, r):
    # Nest a cut parabolic reflecting surface in a swept pedestal.
    axis = V((cos(yaw), 0.671, sin(yaw))).normalized()
    base = V(p)
    u = axis.cross(Y).normalized()
    v = axis.cross(u)
    d.f.truss(base - Y * 0.341, base, 0.217 * r, 3)

    def reflector(t, a, off):
        return base + axis * ((0.478 * t * t + off) * r) + (u * cos(a) + v * sin(a)) * (r * t)

    # Both faces of each copper sector are physical. The inner surface
    # has inward radial and positive axial normals on the full dish.
    for j in range(8):
        step = tau / 8
        m, n = (2, 3) if d.low else (5, 9)
        pts = []
        faces = []
        for off in [0, -0.042]:
            for i in range(n + 1):
                t = 0.073 + 0.927 * i / n
                for k in range(m + 1):
                    ang = (j + 0.009 + 0.982 * k / m) * step
                    pts.append(reflector(t, ang, off))
        half = (n + 1) * (m + 1)
        for i in range(n):
            for k in range(m):
                f = i * (m + 1) + k
                face = (f, f + m + 1, f + m + 2, f + 1)
                faces.extend([face, tuple(index + half for index in reversed(face))])
        loop = (
            list(range(m + 1))
            + [k * (m + 1) + m for k in range(1, n + 1)]
            + list(range(half - 2, half - m - 2, -1))
            + [k * (m + 1) for k in range(n - 1, 0, -1)]
        )
        for a, b in zip(loop, loop[1:] + loop[:1]):
            faces.append((a, b, b + half, a + half))
        d.bridge.shape(pts, faces, linen if j % 2 else sand)
        if not d.low:
            d.wire(lambda t: reflector(t, step * j, -0.052), ash, r * 0.018, axis=Y, steps=8)
    halo(d.ribs, oxide, base + axis * (0.457 * r), (u, v), r, (0.047 * r, 0.05 * r), n=12 if d.low else 32, m=6)
    if d.low:
        return
    for a in (0, 2.094, 4.189):
        d.wire(
            lambda t: base + axis * (0.49 * r + 0.517 * r * t) + (u * cos(a) + v * sin(a)) * r * (1 - t),
            ash,
            r * 0.035,
            axis=Y,
            steps=3,
        )
    d.wire(lambda t: base + axis * (r * (0.912 + 0.116 * t)), fire, 0.069 * r, axis=Y, steps=3, lit=True)


def port(d):
    city = d.form(
        [
            (-4.284, -0.166, 0, 0.639, 0.58),
            (-3.963, -0.126, 0, 0.852, 0.707),
            (-3.419, -0.098, 0, 1.019, 0.784),
            (-1.891, -0.073, 0, 1.049, 0.864),
            (-0.194, 0.053, 0, 0.876, 0.76),
            (1.417, 0.229, 0, 0.677, 0.667),
            (2.076, 0.293, 0, 0.57, 0.661),
            (3.486, 0.23, 0, 0.443, 0.509),
            (4.392, 0.058, 0, 0.336, 0.377),
            (4.937, 0.079, 0, 0.076, 0.174),
        ],
        ferrous,
        0.574,
        n=53,
        m=24,
    )
    d.leaf(city, oxide, 0.116, 0.914, -1.079, 1.171, n=34, m=11, arch=0.098)
    d.leaf(city, ash, 0.159, 0.893, 2.217, 4.017, n=32, m=10, skew=0.066, arch=0.076)
    d.leaf(city, d.tint, 0.449, 0.517, 2.181, 4.263, n=6, m=10, r=1.132, skew=0.083)
    d.race(city, pi, 0.169, 0.071, 0.831, 35, 1.123)
    d.race(city, 0, 0.296, 0.173, 0.792, 26, 1.091)
    d.seams(city, 0.04, 0.223, -0.711, 0.689, 12, 6, 1.139, 0.012, (rust, oxide, basalt, ash))
    d.louvres(city, 0.703, 0.899, -0.629, 0.811, 23, clay, 1.151, 1.074)
    for i in range(2):
        d.bell(-5.002, 0.281 - 0.786 * i, 0, 0.355, 3.612)
    for h in [-1, 1]:
        d.panes(city, h * 1.389, 0.177, 0.077, 0.913, 94, 1.107, (ice, fire))
        d.panes(city, h * 1.689, 0.067, 0.059, 0.862, 76, 1.098)
        d.race(city, h * 1.937, 0.187, 0.061, 0.818, 29, 1.133)
        d.seams(city, 0.471, 0.828, *sorted((2.329 * h, 2.832 * h)), 14, 5, 1.107, -0.012, (ash, oxide, clay, basalt))
        d.arm(
            [
                (0.188, 0.483, -1.342, 0.563, 1.441),
                (0.617, 0.413, -1.738, 0.471, 1.662),
                (1.048, 0.371, -1.946, 0.531, 1.269),
                (1.507, 0.316, -1.871, 0.376, 0.826),
                (1.739, 0.276, -1.879, 0.233, 0.463),
            ],
            h,
            oxide,
            clay,
            12,
            0.586,
        )
        d.arm(
            [
                (0.216, -0.013, 1.961, 0.499, 1.134),
                (0.751, -0.229, 1.914, 0.427, 0.879),
                (1.231, -0.492, 1.86, 0.287, 0.764),
                (1.654, -0.607, 1.906, 0.279, 0.336),
            ],
            h,
            ash,
            chrome,
            13,
            0.603,
        )
        d.gallery(1 + int(h < 0), (2.529, -0.521, h * 2.387), 1.115, 1.453, sand, oxide)
        d.gallery(3 + int(h < 0), (-2.345, 0.252, h * 2.407), 1.146, 1.495, oxide, linen)
        barge = d.form(
            [
                (-3.938, -0.102, 0.911, 0.393, 0.314),
                (-3.263, -0.111, 1.118, 0.391, 0.381),
                (-2.213, -0.193, 1.132, 0.412, 0.297),
                (-1.21, -0.29, 1.289, 0.177, 0.27),
                (-0.317, -0.421, 1.44, 0.167, 0.189),
                (0.871, -0.532, 1.613, 0.117, 0.176),
                (1.835, -0.612, 1.592, 0.149, 0.249),
            ],
            wrought,
            0.563,
            (X, Y, Z * h),
            n=26,
            m=16,
        )
        d.leaf(barge, ash, 0.036, 0.861, 0.381, 2.424, n=19, m=9, skew=0.043)
        d.louvres(barge, 0.024, 0.351, 0.761, 1.887, 19, clay, 1.17, 1.068)
        d.panes(barge, 2.478, 0.252, 0.127, 0.676, 25, 1.109)
        d.run(barge, fire, 0.276, 0.931, 1.231, 0.061, 1.11, 17, True)
        d.race(barge, -0.629, 0.411, 0.049, 0.313, 11, 1.087)
        d.panes(barge, 0.417, 0.183, 0.149, 0.749, 37, 1.109)
        d.bell(-4.659, -0.129, h * 0.944, 0.322, 3.1, 8)
        d.f.truss((-1.189, -0.721, h * 0.493), (1.401, -0.573, h * 1.603), 0.196, 11)
    island = d.form(
        [
            (0.397, -0.483, 0.216, 1.841, 0.462),
            (0.961, -0.768, 0.164, 1.377, 0.479),
            (1.189, -0.887, 0.103, 1.114, 0.436),
            (1.416, -1.138, 0.047, 0.709, 0.359),
            (1.633, -1.502, -0.12, 0.431, 0.249),
        ],
        basalt,
        0.572,
        (Y, X, Z),
        n=19,
        m=20,
        out=d.bridge,
    )
    d.leaf(island, ash, 0.346, 0.637, -3.122, 3.122, n=10, m=24)
    d.panes(island, 1.614, 0.47, 0.429, 0.766, 18, 1.11)
    d.louvres(island, 0.16, 0.571, -2.04, -0.584, 11, oxide, 1.137, 1.062)
    d.louvres(island, 0.171, 0.514, 0.412, 1.398, 12, ash, 1.179, 1.069)
    d.seams(island, 0.64, 0.873, 0.914, 2.714, 5, 7, 1.101, 0.006, (basalt, ash, oxide, rust))
    for h in (-1, 1):
        d.louvres(city, 0.039, 0.161, *sorted((0.734 * h, 1.713 * h)), 11, clay, 1.198, 1.119)
        d.seams(city, 0.062, 0.208, *sorted((1.892 * h, 2.694 * h)), 6, 4, 1.153, 0.008)
        d.run(city, ice, 0.047, 0.22, 1.817 * h, 0.017, 1.197, 9, True)
    d.command((-1.529, 1.594, -0.211), 0.919, 0.224)
    d.command((1.553, 0.881, 0.019), 0.687, 0.016, False)
    dish(d, (-2.719, 1.22, 0.441), 0.7, 0.436)
    dish(d, (-0.591, 1.473, 0.367), 1.354, 0.311)
    dish(d, (0.021, 1.239, 0.218), 1.839, 0.219)
    if not d.low:
        mast(d.f, (-1.708, 1.896, -0.231), 0.831, 0.167)
        array(d.f, (-2.317, 0.718, 0.884), 1.82, 0.48, 1)


def skyport(f):
    d = Airfield(f, (black, wrought, basalt, oxide, chrome, sand, fire, ice))
    if f.line == "CV":
        sky(d)
    else:
        port(d)
