"""XC-31 空海游牧. Open counter-rotating flywheels, suspended armoured
lifeboats and a gilded bowsprit. The two carriers' galleries are braced
directly to the fixed axle, outboard of both generator wheels.
"""

from math import cos, pi, sin, tau

from aviation import Airfield
from clipper import ash, blue, brass, gold, linen, oak, sand, slate, steel, teal
from lantern import mast
from streamform import Skin, V, X, Y, Z, halo

ivory = 0xF5EAD6
pewter = 0x968977
night = 0x0A2336
sea = 0x3B8189
milk = 0xFFE2AF
cx = -2.193
cy = 0.412


def wheel(d, h):
    p = V((cx, cy, h * 0.916))
    n, m = (32, 6) if d.low else (84, 10)
    with d.rotor("Sun vanes" if h == 1 else "Wind vanes", p, Z, 71 if h == 1 else -67):

        def belt(r, w, z, col, lit=False, dy=0):
            return halo(d.light if lit else d.spine, col, p + Z * (h * dy), (X, Y), r, (w, z), n=n, m=m, e=0.725)

        belt(0.562, 0.096, 0.148, brass)
        belt(0.626, 0.021, 0.114, d.ice, True)
        belt(1.478, 0.137, 0.122, steel)
        belt(1.354, 0.029, 0.082, teal)
        belt(1.418, 0.016, 0.021, blue, True, 0.124)
        belt(1.532, 0.016, 0.02, gold, True, 0.123)
        if not d.low:
            belt(0.549, 0.067, 0.014, sand, dy=0.153)
            belt(1.61, 0.011, 0.027, brass)
            belt(1.371, 0.009, 0.068, ivory)
        for k in range(15):
            # Change the pitch as well as the section across each spoke.
            a = tau * k / 15

            def frame(t):
                u = a + h * (0.401 * t + 0.126 * sin(pi * t))
                radial = X * cos(u) + Y * sin(u)
                tangent = Y * cos(u) - X * sin(u)
                centre = p + radial * (0.541 + t * 0.93)
                roll = h * (0.177 + 0.291 * sin(pi * t))
                return (
                    centre,
                    (tangent * cos(roll) + Z * sin(roll)) * (0.059 + 0.128 * t),
                    (Z * cos(roll) - tangent * sin(roll)) * (0.103 - 0.041 * t),
                )

            blade = Skin(frame, 0.661)
            blade.body(d.spine, teal if k % 3 == 1 else ash, 5 if d.low else 12, 6 if d.low else 14)
            lo, hi = sorted((0.434 * h, 2.774 * h))
            d.leaf(
                blade,
                linen if k % 3 else brass,
                0.17,
                0.822,
                lo,
                hi,
                1.138,
                0.977,
                8,
                5,
                0.045,
                skew=0.136 * h,
                taper=0.211,
                out=d.spine,
            )
            if not d.low:
                for j in range(4):
                    x = 0.207 + j * 0.141
                    d.leaf(
                        blade,
                        brass if j % 2 else steel,
                        x,
                        x + 0.037,
                        lo,
                        hi,
                        1.182,
                        1.106,
                        n=2,
                        m=5,
                        skew=0.117 * h,
                        out=d.spine,
                    )
                    d.run(blade, milk, x, x + 0.091, h * 2.546, 0.053, 1.219, 3, True)
            d.run(blade, blue if k % 3 else milk, 0.333, 0.863, h * 0.271, 0.082, 1.129, 6, True)
            # Tapered segments on the outer rim produce large angular steps
            # in silhouette without affecting the mechanical swept radius.
            rim = halo(
                d.spine, slate, p, (X, Y), 1.637, (0.133, 0.153), a + 0.027, 0.327, n=5 if d.low else 10, m=m, e=0.552
            )
            d.leaf(rim, sand if k % 3 else sea, 0.067, 0.92, -1.216, 1.233, n=7, m=7, skew=0.087, out=d.spine)
            d.run(rim, gold if k % 3 else blue, 0.122, 0.899, -h * 1.609, 0.119, 1.058, 9, True, low=True)
            if not d.low:
                for j in range(3):
                    d.leaf(
                        rim,
                        pewter if j else linen,
                        0.092 + j * 0.267,
                        0.263 + j * 0.267,
                        -2.324,
                        -0.782,
                        n=2,
                        m=7,
                        r=1.197,
                        skew=0.093,
                        taper=0.163,
                        out=d.spine,
                    )
                    d.run(rim, milk, 0.142 + j * 0.267, 0.271 + j * 0.267, h * 1.746, 0.087, 1.124, 3, True)
    # Fixed axle with a clear radial gap to the moving inner race.
    hub = d.form(
        [
            (0, 0.0, 0, 0.341, 0.343),
            (0.677, 0, 0, 0.369, 0.368),
            (1.147, 0, 0, 0.348, 0.348),
            (1.332, 0.007, 0.011, 0.483, 0.427),
            (1.563, -0.064, 0.027, 0.527, 0.489),
            (1.866, -0.077, 0.049, 0.286, 0.319),
            (1.911, -0.077, 0.042, 0.167, 0.191),
        ],
        slate,
        0.987,
        (Z * h, Y, X),
        (cx, cy, 0),
        n=18,
        m=20,
        out=d.ribs,
    )
    for j, (a, b) in enumerate(((0.308, 0.383), (0.576, 0.612), (0.667, 0.768), (0.79, 0.896))):
        d.leaf(hub, brass if j % 2 else linen, a, b, -3.132, 3.132, n=4, m=22, r=1.116)
    if not d.low:
        d.louvres(hub, 0.218, 0.558, -2.612, -0.252, 16, steel, 1.111, 1.014)
        halo(d.light, blue, V((cx + 0.042, cy - 0.074, h * 1.913)), (X, Y), 0.147, (0.016, 0.013), n=19, m=6)


def capsule(d, h):
    num = int(h < 0)
    # Underslung living decks stay outside the wheel envelope. An upper
    # rescue spine hangs over them, leaving the turning vanes in view.
    s = d.form(
        [
            (-4.172, -0.083, 1.706, 0.334, 0.348),
            (-3.803, -0.071, 1.711, 0.446, 0.439),
            (-3.358, -0.093, 1.716, 0.421, 0.379),
            (-2.313, -0.106, 1.869, 0.466, 0.387),
            (-1.407, -0.227, 1.946, 0.341, 0.34),
            (-0.308, -0.429, 1.743, 0.311, 0.278),
            (0.778, -0.416, 1.524, 0.263, 0.249),
            (1.637, -0.324, 1.408, 0.206, 0.219),
            (2.644, -0.271, 1.077, 0.071, 0.083),
        ],
        steel,
        0.737,
        (X, Y, Z * h),
        n=39,
        m=24,
    )
    d.leaf(s, linen, 0.018, 0.384, -1.314, 1.117, n=21, m=9, skew=0.033, taper=0.116)
    d.leaf(s, sand, 0.379, 0.881, -0.879, 1.284, n=23, m=9, skew=0.067, taper=0.181)
    d.leaf(s, ash, 0.074, 0.729, 2.018, 3.831, n=28, m=9, arch=0.097)
    d.leaf(s, d.tint, 0.323, 0.422, -1.364, 1.311, r=1.129, n=7, m=9, skew=0.053)
    d.leaf(s, d.tint, 0.638, 0.67, 0.117, 2.424, r=1.121, n=5, m=9, skew=-0.088)
    d.louvres(s, 0.063, 0.278, 1.446, 2.379, 21, steel, r=1.167, base=1.061, skew=-0.031)
    d.panes(s, 1.551, 0.197, 0.252, 0.801, 67, 1.174)
    d.panes(s, -1.431, 0.191, 0.147, 0.783, 63, 1.116)
    d.race(s, 2.016, 0.206, 0.197, 0.66, 21, 1.173)
    d.race(s, -0.476, 0.243, 0.079, 0.484, 17, 1.097)
    d.seams(s, 0.068, 0.316, 0.064, 1.329, 12, 5, 1.127, 0.011, (pewter, linen, ivory, sand))
    d.seams(s, 0.337, 0.596, 2.641, 3.682, 14, 5, 1.108, -0.009, (oak, ash, pewter, brass))
    d.run(s, blue, 0.328, 0.787, 1.079, 0.021, 1.114, 23, True)
    d.run(s, gold, 0.079, 0.225, 0.779, 0.026, 1.167, 12, True)
    d.leaf(s, teal, 0.017, 0.077, -1.946, 2.079, n=5, m=13, r=1.159, skew=0.028)
    d.panes(s, 0.079, 0.161, 0.041, 0.284, 33, 1.214)
    d.run(s, blue, 0.074, 0.381, 0.733, 0.014, 1.196, 18, True)
    d.bell(-4.789, -0.064, h * 1.664, 0.336, 3.28, 10)
    d.gallery(3 + num, (-2.463, -0.173, h * 2.931), 1.083, 1.4, sand, ivory)
    d.arm(
        [
            (0.19, 0.239, 1.91, 0.794, 0.919),
            (0.609, 0.377, 1.731, 0.716, 0.821),
            (0.91, 0.473, 1.682, 0.59, 0.827),
            (1.142, 0.543, 1.576, 0.489, 0.694),
            (1.409, 0.604, 1.559, 0.217, 0.333),
        ],
        h,
        linen,
        brass,
        16,
        0.697,
    )
    d.gallery(1 + num, (2.129, 0.715, h * 2.233), 1.041, 1.437, teal, sand)
    cradle = d.form(
        [
            (-2.621, 0.52, 1.564, 0.051, 0.112),
            (-2.339, 0.574, 1.643, 0.161, 0.224),
            (-1.787, 0.593, 1.673, 0.176, 0.191),
            (-1.307, 0.422, 1.766, 0.156, 0.164),
            (-0.867, 0.07, 1.749, 0.121, 0.111),
            (-0.367, -0.201, 1.742, 0.098, 0.09),
            (0.393, -0.199, 1.551, 0.078, 0.117),
            (1.341, 0.183, 1.282, 0.178, 0.21),
            (1.622, 0.508, 1.246, 0.291, 0.314),
        ],
        teal,
        0.713,
        (X, Y, Z * h),
        n=26,
        m=16,
    )
    d.leaf(cradle, sand, 0.037, 0.912, 0.571, 1.917, n=23, m=6, skew=0.041)
    d.panes(cradle, 2.528, 0.271, 0.139, 0.828, 44, 1.119, (gold, blue))
    d.run(cradle, milk, 0.177, 0.664, 0.382, 0.051, 1.088, 16, True)
    d.race(cradle, -0.243, 0.256, 0.313, 0.668, 11, 1.089)
    d.f.truss((-0.046, -0.106, 0.4 * h), (0.268, -0.38, 1.584 * h), 0.318, 8)
    d.f.truss((0.196, -0.053, h * 0.411), (1.647, -0.322, 1.417 * h), 0.279, 10)
    d.f.truss((-4.291, 0.068, h * 0.308), (-3.948, -0.133, 1.593 * h), 0.213, 7)


def nomad(f):
    d = Airfield(f, (night, slate, ash, brass, linen, sand, gold, blue))
    trunk = d.form(
        [
            (-4.623, 0.053, 0, 0.248, 0.243),
            (-4.081, 0.043, 0, 0.502, 0.422),
            (-3.448, -0.016, 0, 0.391, 0.419),
            (-2.147, 0.239, 0, 0.388, 0.331),
            (-1.11, 0.179, 0, 0.389, 0.399),
            (-0.439, 0.074, 0, 0.448, 0.453),
            (0.058, 0.01, 0, 0.671, 0.621),
            (0.983, -0.019, 0, 0.842, 0.754),
            (1.917, 0.203, 0, 0.973, 0.832),
            (2.859, 0.231, 0, 0.757, 0.68),
            (3.719, 0.243, 0, 0.353, 0.328),
        ],
        slate,
        0.673,
        n=51,
        m=24,
    )
    d.leaf(trunk, ash, 0.054, 0.524, -1.483, 1.448, n=23, m=9, skew=0.059)
    d.leaf(trunk, linen, 0.571, 0.824, -1.626, 1.437, n=17, m=11, arch=0.133)
    d.leaf(trunk, pewter, 0.067, 0.861, 2.197, 4.086, n=33, m=9, skew=0.052, arch=0.091)
    d.leaf(trunk, d.tint, 0.684, 0.741, 2.226, 4.011, n=6, m=11, r=1.127, arch=0.082)
    d.race(trunk, 0, 0.409, 0.061, 0.561, 26, 1.116)
    d.race(trunk, pi, 0.318, 0.284, 0.822, 29, 1.134)
    d.louvres(trunk, 0.363, 0.579, 2.981, 3.616, 19, steel, 1.223, 1.141, 0.049)
    d.panes(trunk, 0.603, 0.214, 0.083, 0.454, 51, 1.124)
    d.panes(trunk, -0.627, 0.172, 0.142, 0.374, 42, 1.128)
    d.louvres(trunk, 0.83, 0.929, -0.873, 0.792, 18, pewter, 1.171, 1.081)
    d.seams(trunk, 0.845, 0.948, -1.867, -0.89, 7, 5, 1.147, 0.008)
    d.seams(trunk, 0.827, 0.944, 0.941, 2.086, 7, 5, 1.138, -0.011)
    d.leaf(trunk, teal, 0.198, 0.217, -3.12, 3.12, n=3, m=20, r=1.176)
    d.leaf(trunk, brass, 0.441, 0.476, -3.12, 3.12, n=3, m=20, r=1.176)
    d.bell(-5.119, 0.117, 0, 0.33, 3.281)
    d.bell(-4.706, -0.249, 0, 0.21, 3.312)
    for h in [-1, 1]:
        wheel(d, h)
        capsule(d, h)
        d.panes(trunk, h * 1.596, 0.279, 0.106, 0.856, 119, 1.116)
        d.panes(trunk, h * 1.911, 0.075, 0.343, 0.807, 58, 1.106, (milk, gold))
        d.seams(trunk, 0.561, 0.819, *sorted((0.243 * h, 1.124 * h)), 13, 6, 1.152, 0.013, (teal, sea, linen, sand))
        d.seams(trunk, 0.407, 0.691, *sorted((2.186 * h, 2.747 * h)), 9, 4, 1.124, 0.011)
        d.run(trunk, ivory, 0.254, 0.748, 0.751 * h, 0.053, 1.159, 23)
        # Long keel forward, with an upwards facing double mast.
        crescent = d.form(
            [
                (0.374, -0.253, 0.379, 0.179, 0.127),
                (0.824, -0.53, 0.528, 0.343, 0.213),
                (1.223, -0.946, 0.644, 0.37, 0.243),
                (1.658, -1.073, 0.718, 0.319, 0.193),
                (2.18, -1.14, 0.68, 0.289, 0.198),
                (2.816, -1.13, 0.556, 0.174, 0.094),
                (3.961, -0.898, 0.403, 0.045, 0.042),
                (4.375, -0.763, 0.412, 0.019, 0.011),
            ],
            steel,
            0.717,
            (X, Y, Z * h),
            n=24,
            m=16,
            out=d.fin,
        )
        d.leaf(crescent, linen, 0.131, 0.821, 0.233, 2.741, n=15, m=9, skew=-0.059, taper=0.167)
        d.leaf(crescent, teal, 0.287, 0.869, -2.761, -0.816, n=12, m=6, arch=0.059)
        d.panes(crescent, 1.19, 0.247, 0.274, 0.706, 23, 1.144)
        d.louvres(crescent, 0.149, 0.503, 2.41, 3.669, 17, brass, 1.121, 1.016)
        d.race(crescent, -0.423, 0.331, 0.347, 0.719, 13, 1.069)
        d.run(crescent, gold, 0.237, 0.928, 0.307, 0.039, 1.146, 23, True)
    d.gallery(5, (4.511, 0.31, 0), 1.13, 1.586, steel, sand)
    tower = d.form(
        [
            (0.319, 1.001, -0.223, 0.816, 0.451),
            (0.814, 1.173, -0.253, 0.882, 0.419),
            (1.114, 1.417, -0.268, 0.77, 0.398),
            (1.219, 1.484, -0.284, 0.67, 0.299),
        ],
        steel,
        0.648,
        (Y, X, Z),
        n=16,
        m=16,
        out=d.bridge,
    )
    d.leaf(tower, brass, 0.36, 0.582, -3.137, 3.137, n=6, m=20)
    d.leaf(tower, teal, 0.787, 0.89, -3.137, 3.137, n=4, m=20)
    for h in (-1, 1):
        d.panes(tower, h * 1.629, 0.532, 0.506, 0.821, 19, 1.134)
    d.command((1.724, 1.12, -0.251), 1.334, 0.719)
    if not d.low:
        mast(d.f, (0.974, 1.63, -0.24), 0.777, 0.113)
        mast(d.f, (0.778, 1.75, -0.282), 0.819, 0.127)
