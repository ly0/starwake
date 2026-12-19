"""CV-11 浮空庭 and CC-11 烛海. A cutaway, two-storey bow and a
manta-shaped relay hull share the same gilt and white shipyard finish.
"""

from math import pi

from aviation import Airfield
from coronet import milk, slate
from lantern import mast
from processional import (
    amber,
    bronze,
    cream,
    dark,
    gold,
    ice,
    iron,
    pearl,
    steel,
    white,
)
from streamform import V, X, Y, Z, halo

wine = 0x763629
silk = 0xFAE6CA
shade = 0x3E2419


def pinnacle(d, p, s):
    spire = d.form(
        [
            (-0.189, 0, 0, 0.349, 0.206),
            (0.073, 0.012, 0, 0.382, 0.229),
            (0.319, 0.076, 0, 0.263, 0.176),
            (0.533, 0.105, 0, 0.153, 0.131),
            (0.617, 0.117, 0, 0.204, 0.127),
            (0.721, 0.103, 0, 0.13, 0.096),
            (0.811, 0.021, 0, 0.051, 0.04),
        ],
        bronze,
        0.767,
        (Y * s, X * s, Z * s),
        p,
        n=19,
        m=16,
        out=d.bridge,
    )
    d.leaf(spire, pearl, 0.172, 0.524, -3.126, 3.126, n=9, m=20, arch=0.064)
    d.leaf(spire, gold, 0.566, 0.671, -3.126, 3.126, n=6, m=20)
    d.leaf(spire, white, 0.834, 0.959, -3.126, 3.126, n=4, m=16)
    if d.low:
        return
    for j in range(3):
        d.leaf(
            spire,
            cream if j % 2 else ice,
            0.725 + 0.039 * j,
            0.738 + 0.039 * j,
            -3.014,
            3.014,
            r=1.036,
            base=None,
            n=1,
            m=16,
            out=d.light,
        )
    mast(d.f, V(p) + Y * (s * 0.774), s * 0.47, 0.031)


def court(d):
    # The pressure body bifurcates at the forward launchers. Open space
    # reaches all the way to the inner wall under the gilded bow.
    trunk = d.form(
        [
            (-4.448, -0.021, 0, 0.42, 0.658),
            (-4.197, -0.122, 0, 0.541, 0.916),
            (-3.431, -0.113, 0, 0.642, 1.123),
            (-2.517, -0.133, 0, 0.739, 1.076),
            (-1.435, -0.188, 0, 0.674, 0.973),
            (-0.516, -0.047, 0, 0.591, 0.791),
            (0.629, 0.041, 0, 0.581, 0.716),
            (1.587, 0.013, 0, 0.487, 0.641),
            (2.12, -0.017, 0, 0.163, 0.324),
        ],
        iron,
        0.672,
        n=42,
        m=24,
    )
    d.leaf(trunk, bronze, 0.072, 0.941, -1.697, 1.697, n=29, m=15, arch=0.087)
    d.leaf(trunk, white, 0.247, 0.607, -1.17, 1.17, r=1.159, n=18, m=11, arch=0.061)
    d.leaf(trunk, amber, 0.056, 0.833, 2.421, 3.943, n=31, m=9, skew=0.091)
    d.race(trunk, pi, 0.137, 0.142, 0.746, 24, 1.108)
    d.louvres(trunk, 0.067, 0.273, -0.83, 0.83, 17, amber, 1.137, 1.067)
    d.seams(trunk, 0.339, 0.596, -0.917, 0.847, 12, 7, 1.198, shade=(white, pearl, white, silk))
    d.louvres(trunk, 0.089, 0.259, -2.378, -1.279, 13, amber, 1.136, 1.049)
    d.louvres(trunk, 0.089, 0.259, 1.278, 2.379, 13, amber, 1.136, 1.049)
    for h in (-1, 1):
        d.seams(trunk, 0.036, 0.178, *sorted((h * 0.744, h * 1.218)), 9, 5, 1.106, 0.007, (slate, bronze, amber, pearl))
        d.panes(trunk, h * 1.203, 0.137, 0.057, 0.271, 18, 1.156)
    d.bell(-5.046, -0.021, 0, 0.38, 2.98)
    for h in [-1, 1]:
        d.panes(trunk, 1.622 * h, 0.159, 0.149, 0.816, 69, 1.133)
        d.panes(trunk, 2.046 * h, 0.171, 0.099, 0.746, 62, 1.093, (cream, ice))
        d.race(trunk, 2.327 * h, 0.116, 0.115, 0.747, 26, 1.107)
        d.run(trunk, milk, 0.137, 0.842, 1.392 * h, 0.018, 1.135, 27, True)
        d.bell(-4.929, -0.209, 0.658 * h, 0.274, 3.176, 8)
        # A cutwater rises into a single head over the sunken keel.
        side = d.form(
            [
                (-0.911, 0.217, 0.496, 0.238, 0.339),
                (-0.076, 0.264, 0.47, 0.337, 0.419),
                (1.019, 0.347, 0.46, 0.378, 0.476),
                (1.883, 0.387, 0.439, 0.273, 0.412),
                (2.858, 0.456, 0.411, 0.237, 0.342),
                (3.831, 0.477, 0.298, 0.226, 0.297),
                (4.554, 0.374, 0.138, 0.144, 0.157),
                (5.026, 0.19, 0.031, 0.039, 0.04),
            ],
            bronze,
            0.822,
            (X, Y, Z * h),
            n=34,
            m=20,
        )
        d.leaf(side, white, 0.029, 0.843, -0.719, 1.447, n=28, m=9, skew=-0.079, arch=0.096, taper=0.284)
        d.leaf(side, gold, 0.094, 0.949, 1.682, 2.616, n=29, m=6, skew=0.066, taper=0.213)
        d.leaf(side, d.tint, 0.532, 0.617, -0.653, 1.218, r=1.126, n=7, m=8, skew=-0.111)
        d.seams(side, 0.289, 0.53, -0.229, 1.157, 11, 5, 1.108, -0.01, (white, pearl, silk, white))
        d.panes(side, 1.429, 0.146, 0.149, 0.882, 64, 1.117)
        d.run(side, cream, 0.346, 0.858, 1.246, 0.022, 1.152, 24, True)
        d.louvres(side, 0.169, 0.336, -0.331, 0.672, 17, bronze, 1.171, 1.101, -0.036)
        d.arm(
            [
                (0.381, 0.002, 1.436, 0.349, 0.668),
                (0.886, 0.097, 1.606, 0.391, 0.721),
                (1.196, 0.106, 1.622, 0.268, 0.632),
                (1.637, 0.149, 1.427, 0.209, 0.293),
            ],
            h,
            pearl,
            amber,
            11,
        )
        d.arm(
            [
                (0.362, -0.064, -1.673, 0.517, 0.731),
                (0.912, -0.163, -1.597, 0.521, 0.806),
                (1.375, -0.314, -1.536, 0.296, 0.619),
                (1.774, -0.323, -1.432, 0.207, 0.257),
            ],
            h,
            white,
            gold,
            13,
        )
        d.gallery(1 + int(h < 0), (1.923, 0.165, h * 2.116), 1.012, 1.316, white, gold)
        d.gallery(3 + int(h < 0), (-1.867, -0.447, h * 2.317), 1.041, 1.371, amber, pearl)
        wing = d.form(
            [
                (0.611, -2.871, 0.106, 1.237, 0.241),
                (0.992, -3.017, 0.279, 0.914, 0.211),
                (1.297, -3.194, 0.523, 0.517, 0.144),
                (1.548, -3.416, 0.803, 0.356, 0.077),
                (1.739, -3.584, 1.297, 0.221, 0.053),
                (1.884, -3.663, 1.737, 0.033, 0.016),
            ],
            bronze,
            0.842,
            (Z * h, X, Y),
            n=19,
            m=16,
            out=d.fin,
        )
        d.leaf(wing, pearl, 0.093, 0.914, 0.339, 2.813, n=16, m=9, arch=0.071, taper=0.079)
        d.leaf(wing, gold, 0.216, 0.842, -2.074, -0.411, n=24, m=9, r=1.107, skew=0.079)
        d.seams(wing, 0.206, 0.503, -1.837, -0.698, 5, 4, 1.151, 0.011, (amber, gold, pearl, gold))
        d.panes(wing, -2.151, 0.183, 0.327, 0.768, 21, 1.117)
        d.run(wing, milk, 0.156, 0.789, -0.613, 0.036, 1.167, 12, True)
        d.louvres(wing, 0.207, 0.602, 2.071, 3.038, 14, amber, 1.174, 1.073, 0.066)
        d.panes(wing, -0.107, 0.272, 0.149, 0.817, 25, 1.114)
        d.run(wing, cream, 0.305, 0.723, 1.306, 0.041, 1.121, 15, True)
    keel = d.form(
        [
            (0.088, -0.279, 0, 0.239, 0.479),
            (0.894, -0.431, 0, 0.271, 0.621),
            (1.926, -0.478, 0, 0.311, 0.533),
            (2.818, -0.531, 0, 0.211, 0.416),
            (3.267, -0.474, 0, 0.109, 0.297),
            (4.142, -0.323, 0, 0.041, 0.049),
        ],
        shade,
        0.811,
        n=24,
        m=20,
    )
    d.leaf(keel, gold, 0.109, 0.807, 1.944, 4.424, n=19, m=11, arch=0.14, taper=0.331)
    d.race(keel, 0, 0.429, 0.268, 0.836, 21, 1.141)
    d.seams(keel, 0.227, 0.599, 2.494, 3.679, 11, 5, 1.126, shade=(gold, bronze, slate, pearl))
    for h in (-1, 1):
        d.panes(keel, h * 1.431, 0.183, 0.154, 0.831, 47, 1.063)
        d.run(keel, ice, 0.159, 0.881, h * 1.719, 0.027, 1.097, 17, True)
    d.command((-2.161, 0.704, -0.026), 0.924, 0.374)
    pinnacle(d, (-1.34, 0.579, 0.276), 0.674)


def seaoflight(d):
    spine = d.form(
        [
            (-4.276, 0.009, 0, 0.481, 0.633),
            (-3.671, 0.044, 0, 0.764, 0.866),
            (-2.096, 0.066, 0, 0.813, 0.758),
            (-1.017, 0.074, 0, 0.759, 0.671),
            (0.287, 0.056, 0, 0.622, 0.563),
            (1.368, -0.013, 0, 0.536, 0.579),
            (2.786, -0.177, 0, 0.342, 0.404),
            (3.979, -0.376, 0, 0.193, 0.196),
            (4.997, -0.766, 0, 0.028, 0.071),
        ],
        bronze,
        0.902,
        n=51,
        m=24,
    )
    d.leaf(spine, white, 0.013, 0.784, -0.963, 0.971, n=38, m=9, arch=0.117, taper=0.126)
    d.leaf(spine, steel, 0.064, 0.647, 1.566, 4.783, n=26, m=14, arch=0.083)
    d.leaf(spine, gold, 0.239, 0.887, 2.701, 3.58, n=32, m=8, arch=0.074)
    d.leaf(spine, d.tint, 0.627, 0.671, -0.838, 0.864, r=1.125, n=6, m=8, arch=0.103)
    d.louvres(spine, 0.033, 0.21, -0.714, 0.714, 17, bronze, 1.154, 1.066)
    d.panes(spine, pi, 0.157, 0.326, 0.825, 69, 1.097)
    d.race(spine, 0, 0.193, 0.167, 0.819, 38, 1.097)
    d.louvres(spine, 0.051, 0.173, 1.424, 2.58, 12, amber, 1.171, 1.089)
    d.louvres(spine, 0.051, 0.173, -2.58, -1.424, 12, amber, 1.171, 1.089)
    d.seams(spine, 0.741, 0.916, -0.633, 0.641, 11, 5, 1.103, 0.007, (bronze, amber, gold, amber))
    d.bell(-5.024, -0.058, 0, 0.479, 3.059)
    # The upper concourse joins the two flight decks. An interior gap
    # at its hinge exposes the promenade on the central pressure vessel.
    for h in [-1, 1]:
        sail = d.form(
            [
                (0.179, 0.076, -0.373, 0.537, 2.573),
                (0.597, 0.118, -0.427, 0.574, 2.969),
                (1.117, 0.169, -0.516, 0.421, 2.681),
                (1.582, 0.108, -0.622, 0.286, 2.253),
                (1.997, 0.129, -0.817, 0.212, 1.716),
                (2.401, 0.259, -0.968, 0.151, 1.071),
                (2.663, 0.444, -1.332, 0.119, 0.41),
                (2.913, 0.881, -1.883, 0.041, 0.103),
            ],
            amber,
            0.816,
            (Z * h, Y, X),
            n=31,
            m=28,
            out=d.fin,
        )
        d.leaf(sail, white, 0.044, 0.871, -1.664, 1.623, n=24, m=14, skew=0.086, taper=0.332, arch=0.117)
        d.leaf(sail, pearl, 0.106, 0.886, 2.047, 4.255, n=23, m=11, skew=-0.081, taper=0.161)
        d.leaf(sail, gold, 0.172, 0.932, -0.863, -0.436, r=1.137, n=19, m=5, curl=0.119)
        d.leaf(sail, wine, 0.527, 0.614, -1.467, 1.319, r=1.127, n=7, m=11, skew=0.087, arch=0.078)
        d.seams(sail, 0.247, 0.49, 0.176, 1.328, 9, 6, 1.106, 0.009, (pearl, white, white, silk))
        d.seams(sail, 0.241, 0.61, 2.418, 3.782, 11, 6, 1.107, 0.009, (bronze, steel, pearl, amber))
        d.louvres(sail, 0.309, 0.643, -1.259, -0.874, 17, amber, 1.176, 1.097, -0.037)
        d.race(sail, -0.161, 0.141, 0.13, 0.783, 22, 1.091)
        d.panes(sail, 1.703, 0.174, 0.157, 0.886, 43, 1.089)
        d.run(sail, cream, 0.212, 0.927, 0.691, 0.013, 1.177, 21, True)
        d.run(sail, ice, 0.104, 0.83, 2.669, 0.018, 1.162, 19, True)
        d.panes(spine, h * 1.23, 0.186, 0.144, 0.866, 84, 1.134)
        d.race(spine, h * 2.041, 0.223, 0.113, 0.819, 28, 1.084)
        d.run(spine, silk, 0.352, 0.834, h * 1.461, 0.026, 1.111, 19)
        d.gallery(1 + int(h < 0), (1.786, -0.145, h * 2.419), 1.06, 1.628, gold, white)
        d.gallery(3 + int(h < 0), (-2.973, -0.241, h * 2.778), 1.016, 1.508, white, gold)
        # Each secondary thruster is seated in a dedicated hollow boom.
        boom = d.form(
            [
                (-4.023, 0.019, 0.843, 0.179, 0.252),
                (-3.651, 0.017, 0.982, 0.259, 0.436),
                (-3.387, -0.012, 1.216, 0.283, 0.496),
                (-2.984, -0.059, 1.293, 0.256, 0.464),
                (-2.161, -0.067, 1.219, 0.21, 0.351),
                (-1.051, -0.088, 1.183, 0.091, 0.135),
            ],
            bronze,
            0.743,
            (X, Y, Z * h),
            n=18,
            m=16,
            out=d.ribs,
        )
        d.leaf(boom, white, 0.106, 0.714, 0.113, 1.838, n=11, m=7, skew=-0.077)
        d.panes(boom, 1.951, 0.285, 0.157, 0.823, 22, 1.088)
        d.louvres(boom, 0.232, 0.567, 2.499, 3.486, 14, gold, 1.109, 1.038)
        d.seams(sail, 0.316, 0.647, -0.884, -0.247, 9, 4, 1.187, 0.012, (pearl, white, silk, pearl))
        d.panes(sail, -0.467, 0.143, 0.549, 0.839, 18, 1.199)
        d.run(sail, bronze, 0.427, 0.729, 0.298, 0.037, 1.157, 18)
        d.bell(-4.53, 0.021, h * 0.847, 0.252, 3.318, 9)
        d.bell(-3.832, -0.061, h * 1.414, 0.196, 3.88, 9)
        # High-gain communications panels on swept, unequal-height spires.
        for k in range(3):
            point = V((-1.997 + k * 0.713, 0.583, 0.917 * h))
            height = (1.139, 0.823, 0.517)[k] * (1.191 if h == 1 else 0.94)
            pinnacle(d, point, height)
            if d.low:
                continue
            for j in range(3):
                p = point + Y * (0.221 + 0.096 * j) * height
                halo(d.ribs, amber, p, (X, Z), (0.376 * height, 0.279 * height), (0.032, 0.012), n=18, m=6, e=0.671)
                for k2 in (-1, 1):
                    d.wire(lambda t: p + X * (t * 0.411 * k2 * height), gold, 0.016, steps=3)
    d.command((-2.901, 0.737, 0), 0.821, 0.216)
    pinnacle(d, (0.651, 0.693, 0.034), 0.714)


def candle(f):
    d = Airfield(f, (dark, iron, slate, bronze, white, gold, cream, ice))
    if f.line == "CV":
        court(d)
    else:
        seaoflight(d)
