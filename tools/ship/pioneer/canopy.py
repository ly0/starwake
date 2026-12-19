"""SC-53 苍翠天庭. A vaulted garden bridges two low keel pontoons.
The leaf-shaped promenade arches around an open well above the launch bed.
A long pair of hollow cutwaters shelter the outer recovery locks.
"""

from math import cos, pi, sin, tau

from aviation import Airfield
from lantern import mast
from roots import bud, honey, jade, kelp, mist, pool, porcelain, reed, spruce, trench
from streamform import Skin, V, X, Y, Z

sprout = 0x598975
flint = 0x324C55
bark = 0x776248
sunlit = 0xBBE6BC
frost = 0xB3FCFE


def terrarium(d):
    # A real opening extends through the full dorsal vault. The outer
    # ledge, orchard walls and footways are free surfaces at every angle.
    def frame(t):
        a = t * tau
        y = 0.739 + 0.338 * cos(a) + 0.103 * cos(2 * a)
        lateral = 1.006 + 0.228 * cos(a)
        p = V((0.174 + 2.33 * cos(a), y, lateral * sin(a)))
        return (
            p,
            V((0.771 * cos(a), -0.214 * sin(2 * a), sin(a))).normalized() * (0.287 + 0.073 * sin(a) ** 2),
            Y * (0.285 + 0.087 * cos(a)),
        )

    garden = Skin(frame, 0.662)
    garden.body(d.bridge, kelp, 38 if d.low else 96, 8 if d.low else 24, closed=True)
    for i in range(8):
        lo, hi = (i + 0.027) / 8, (i + 0.976) / 8
        d.leaf(
            garden, mist if i % 3 else porcelain, lo, hi, 0.618, 2.292, n=13, m=8, skew=0.009, taper=0.074, arch=0.009
        )
        d.leaf(garden, jade, lo, hi, -1.493, -0.403, n=12, m=6, skew=-0.014)
        d.leaf(garden, reed, lo, hi, 2.743, 3.584, n=14, m=6, skew=0.014)
        d.seams(garden, lo + 0.027, hi - 0.027, 0.938, 1.995, 5, 4, 1.097, 0.004, (sprout, mist, mist, porcelain))
        d.louvres(garden, lo + 0.006, lo + 0.026, 0.639, 2.131, 6, reed, 1.144, 1.071)
        d.run(garden, bud, lo, hi, 0.543, 0.04, 1.109, 12, True, low=True)
        d.run(garden, pool, lo, hi, 2.6, 0.018, 1.094, 12, True)
        d.panes(garden, 0.008, 0.248, lo, hi, 25, 1.106, (pool, honey))
        d.panes(garden, 3.824, 0.2, lo, hi, 14, 1.114, (honey, pool))
        if not d.low:
            p = garden.point(lo + 0.036, 1.851, 1.073)
            mast(d.f, p, 0.159 if i % 3 else 0.29, 0.254)
    # Translucency is suggested with alternating recessed and lit veins.
    # Each gondola is attached to the inner face of the vault.
    for h in (-1, 1):
        leaf = d.form(
            [
                (-1.834, 0.492, 0.081, 0.171, 0.168),
                (-1.243, 0.469, 0.181, 0.203, 0.242),
                (-0.527, 0.616, 0.288, 0.201, 0.217),
                (0.148, 0.798, 0.316, 0.211, 0.131),
                (1.276, 0.905, 0.399, 0.143, 0.118),
                (1.876, 1.121, 0.307, 0.199, 0.183),
                (2.474, 1.174, 0.193, 0.202, 0.172),
            ],
            spruce,
            0.863,
            (X, Y, Z * h),
            n=25,
            m=16,
            out=d.bridge,
        )
        d.leaf(leaf, reed, 0.066, 0.953, -0.729, 0.536, n=21, m=6, skew=0.064)
        d.seams(leaf, 0.167, 0.772, -0.511, 0.368, 12, 4, 1.099, 0.012, (mist, reed, sunlit, bark))
        d.run(leaf, pool, 0.209, 0.866, -0.721, 0.059, 1.142, 23, True)
        d.panes(leaf, 1.379, 0.43, 0.137, 0.931, 34, 1.192, (pool, bud))
        d.run(leaf, honey, 0.074, 0.954, 0.639, 0.053, 1.157, 19, True)
        d.louvres(leaf, 0.206, 0.756, -2.719, -1.161, 17, mist, 1.137, 1.033, 0.043)
    # Stacked observation decks rising from the forward end of the arc.
    cabin = d.form(
        [
            (1.028, 2.323, 0, 0.634, 0.537),
            (1.267, 2.338, 0, 0.628, 0.548),
            (1.502, 2.261, 0, 0.588, 0.429),
            (1.647, 2.096, 0, 0.457, 0.372),
            (1.768, 1.912, 0, 0.293, 0.224),
            (1.822, 1.743, 0, 0.101, 0.118),
        ],
        flint,
        0.86,
        (Y, X, Z),
        n=18,
        m=20,
        out=d.bridge,
    )
    d.leaf(cabin, jade, 0.174, 0.479, -3.138, 3.138, n=9, m=24, arch=0.071)
    d.seams(cabin, 0.708, 0.897, -3.092, 3.091, 4, 18, 1.096, 0.009, (mist, porcelain, porcelain, reed))
    d.leaf(cabin, porcelain, 0.616, 0.972, -3.138, 3.138, n=12, m=24, arch=0.041)
    if not d.low:
        for k in range(18):
            a = k * tau / 18
            for j in range(3):
                d.leaf(
                    cabin,
                    honey if j == 0 else frost,
                    0.529 + 0.032 * j,
                    0.542 + 0.032 * j,
                    a,
                    a + 0.307,
                    1.031,
                    None,
                    2,
                    3,
                    0,
                    out=d.light,
                )
        for j in range(3):
            mast(d.f, (2.122 - j * 0.173, 1.736, 0.026), 0.192 + 0.099 * j, 0.164)


def cove(d, h):
    # Bow and stern trusses reach away from the central vaulted well.
    n = int(h < 0)
    axes = (X, Y, Z * h)
    d.arm(
        [
            (0.078, 0.669, 2.221, 0.731, 0.625),
            (0.612, 0.491, 2.219, 0.611, 0.817),
            (1.016, 0.196, 2.109, 0.404, 0.648),
            (1.41, -0.199, 1.901, 0.339, 0.613),
            (1.717, -0.369, 1.773, 0.164, 0.311),
        ],
        h,
        jade,
        reed,
        11,
        0.907,
    )
    d.arm(
        [
            (0.271, 0.077, -2.214, 0.553, 0.827),
            (0.788, 0.106, -2.318, 0.487, 0.968),
            (1.193, 0.259, -2.381, 0.438, 0.782),
            (1.719, 0.362, -2.21, 0.251, 0.559),
            (2.105, 0.311, -2.038, 0.191, 0.368),
        ],
        h,
        sprout,
        mist,
        14,
        0.913,
    )
    d.gallery(1 + n, (2.135, -0.447, h * 2.654), 1.142, 1.435, porcelain, jade)
    d.gallery(3 + n, (-2.694, 0.452, h * 2.849), 1.014, 1.748, jade, reed)
    # The tide sweeps up over both quarter decks before diving beneath
    # the forward bays. Trace its inner edge with many rows of cabins.
    s = d.form(
        [
            (-4.08, -0.313, 0.922, 0.318, 0.344),
            (-3.564, -0.114, 1.199, 0.458, 0.407),
            (-2.718, 0.237, 1.48, 0.427, 0.468),
            (-1.929, 0.437, 1.679, 0.295, 0.363),
            (-1.129, 0.411, 1.939, 0.202, 0.244),
            (-0.342, 0.109, 2.212, 0.159, 0.157),
            (0.331, -0.329, 2.311, 0.141, 0.213),
            (1.122, -0.682, 2.108, 0.179, 0.318),
            (2.174, -0.751, 1.648, 0.198, 0.339),
            (3.266, -0.546, 1.023, 0.162, 0.241),
            (4.039, -0.314, 0.493, 0.059, 0.089),
        ],
        kelp,
        0.864,
        axes,
        n=47,
        m=24,
    )
    d.leaf(s, jade, 0.036, 0.488, -1.688, 0.807, n=22, m=9, skew=0.063, taper=0.217)
    d.leaf(s, mist, 0.384, 0.826, -0.817, 0.914, n=23, m=8, skew=0.074)
    d.leaf(s, reed, 0.129, 0.79, 2.244, 3.103, n=38, m=6, skew=-0.057, taper=0.153)
    d.leaf(s, spruce, 0.573, 0.966, 0.919, 2.301, n=22, m=7, skew=0.049)
    d.leaf(s, d.tint, 0.284, 0.32, -1.289, 0.764, r=1.116, n=5, m=7, skew=0.087)
    d.panes(s, 1.348, 0.163, 0.074, 0.551, 59, 1.096, (pool, bud))
    d.panes(s, 1.917, 0.212, 0.111, 0.793, 74, 1.097, (honey, pool))
    d.run(s, pool, 0.156, 0.631, 1.601, 0.02, 1.107, 32, True)
    d.run(s, reed, 0.114, 0.747, -0.388, 0.061, 1.123, 31)
    d.run(s, frost, 0.427, 0.788, -0.611, 0.022, 1.104, 22, True)
    d.race(s, -1.761, 0.245, 0.159, 0.61, 23, 1.137)
    d.race(s, 3.427, 0.249, 0.143, 0.728, 28, 1.111)
    d.louvres(s, 0.087, 0.228, 0.416, 1.172, 17, reed, 1.148, 1.059, 0.043)
    d.louvres(s, 0.347, 0.512, 2.481, 3.171, 19, flint, 1.217, 1.066)
    d.seams(s, 0.107, 0.351, -0.937, 0.149, 12, 4, 1.098, 0.007, (jade, spruce, jade, mist))
    d.seams(s, 0.527, 0.718, 2.771, 3.415, 8, 4, 1.118, 0.009)
    d.louvres(s, 0.019, 0.117, 1.371, 2.775, 13, sprout, 1.174, 1.023)
    d.panes(s, 0, 0.249, 0.019, 0.203, 27, 1.136, (pool, honey))
    d.panes(s, 3.147, 0.313, 0.027, 0.214, 23, 1.154)
    d.race(s, -0.74, 0.226, 0.028, 0.205, 13, 1.103)
    d.seams(s, 0.033, 0.164, -2.311, -1.369, 8, 4, 1.099, shade=(jade, spruce, sprout, kelp))
    # Elongated gill plates leave a gap behind each engine to carry heat away.
    for j in range(5):
        theta = j * 1.256
        d.leaf(
            s,
            mist if j % 2 else jade,
            0.009,
            0.106,
            theta - 0.175,
            theta + 0.175,
            r=1.221,
            base=0.977,
            n=9,
            m=4,
            skew=0.007,
            curl=0.126,
        )
        d.run(s, pool, 0.053, 0.105, theta + 0.078, 0.019, 1.253, 7, True)
    d.bell(-4.614, -0.348, h * 0.891, 0.351, 2.741, 9)
    # Hollow, knife-edged leaf section. Two needles converge over a channel
    # of projected light, making the ship identifiable in silhouette.
    for k in range(2):
        gap = 0.044 * k
        scale = [1, 0.76][k]
        prong = d.form(
            [
                (-2.117, 0.352, 1.688, 0.211, 0.318),
                (-1.32, 0.349, 2.012, 0.231, 0.279),
                (-0.676, 0.21, 2.296, 0.172, 0.257),
                (-0.108, 0.07 + gap * 3, 2.589, 0.143, 0.196),
                (0.746, 0.021 + gap * 8, 2.852, 0.114, 0.139),
                (1.392, 0.121 + gap * 0.1, 3.084, 0.066, 0.087),
                (1.72, 0.217, 3.183, 0.016, 0.023),
            ],
            spruce,
            0.913,
            (X, Y * scale, Z * h),
            n=24,
            m=16,
            out=d.fin,
        )
        d.leaf(prong, mist if k else jade, 0.069, 0.927, 0.121, 2.121, n=19, m=7, skew=-0.021, taper=0.291)
        d.leaf(prong, reed, 0.173, 0.939, -1.094, 0.077, n=17, m=6, skew=0.043)
        d.leaf(prong, d.tint, 0.243, 0.398, 0.016, 2.051, r=1.126, n=7, m=7, skew=-0.027)
        d.panes(prong, 2.593, 0.233, 0.147, 0.841, 39, 1.139)
        d.run(prong, pool, 0.257, 0.974, 0.138, 0.063, 1.146, 18, True)
        if k == 0:
            d.louvres(prong, 0.362, 0.766, 3.078, 4.292, 16, reed, 1.104)


def canopy(f):
    d = Airfield(f, (trench, kelp, spruce, jade, mist, reed, honey, pool))
    spine = d.form(
        [
            (-4.571, -0.108, 0, 0.219, 0.29),
            (-4.195, -0.133, 0, 0.428, 0.528),
            (-3.261, -0.233, 0, 0.571, 0.727),
            (-2.122, -0.229, 0, 0.594, 0.769),
            (-1.457, -0.14, 0, 0.481, 0.648),
            (-0.491, -0.41, 0, 0.352, 0.443),
            (0.553, -0.591, 0, 0.267, 0.337),
            (1.547, -0.512, 0, 0.318, 0.574),
            (2.243, -0.157, 0, 0.583, 0.761),
            (3.209, 0.113, 0, 0.49, 0.582),
            (3.849, 0.194, 0, 0.169, 0.306),
        ],
        flint,
        0.876,
        n=51,
        m=28,
    )
    d.leaf(spine, spruce, 0.039, 0.942, 2.354, 3.932, n=46, m=9, arch=0.066)
    d.leaf(spine, mist, 0.109, 0.778, -0.976, 0.976, n=28, m=12, arch=0.168)
    d.leaf(spine, jade, 0.117, 0.951, 2.763, 3.531, r=1.141, n=42, m=6, arch=0.082)
    d.race(spine, pi, 0.231, 0.227, 0.869, 33, 1.168)
    d.race(spine, 0, 0.236, 0.176, 0.709, 24, 1.097)
    d.louvres(spine, 0.046, 0.249, -0.724, 0.772, 23, reed, 1.133, 1.071)
    d.bell(-5.163, -0.141, 0, 0.369, 3.262)
    for h in [-1, 1]:
        d.leaf(spine, jade, 0.126, 0.91, *sorted((h * 0.734, h * 2.517)), n=42, m=11, skew=0.072 * h)
        d.panes(spine, h * 1.317, 0.128, 0.18, 0.781, 81, 1.132, (pool, honey))
        d.panes(spine, h * 1.813, 0.097, 0.059, 0.886, 97, 1.131)
        d.seams(spine, 0.131, 0.437, *sorted((2.243 * h, 2.917 * h)), 15, 5, 1.119, 0.011, (mist, spruce, jade, flint))
        d.run(spine, pool, 0.39, 0.804, 2.418 * h, 0.034, 1.128, 25, True)
        pilot = d.form(
            [
                (-4.078, -0.64, 0.458, 0.075, 0.127),
                (-3.789, -0.574, 0.477, 0.154, 0.163),
                (-3.156, -0.599, 0.426, 0.212, 0.194),
                (-2.672, -0.547, 0.375, 0.219, 0.123),
                (-2.201, -0.431, 0.341, 0.117, 0.084),
            ],
            spruce,
            0.813,
            (X, Y, Z * h),
            n=17,
            m=16,
            out=d.motor,
        )
        d.leaf(pilot, reed, 0.148, 0.774, 1.441, 3.831, n=13, m=9, taper=0.237, skew=-0.111)
        d.panes(pilot, 2.327, 0.163, 0.199, 0.658, 25, 1.093, (honey, pool))
        d.bell(-4.257, -0.641, h * 0.46, 0.156, 3.837, 7)
        cove(d, h)
    d.gallery(5, (4.513, 0.213, 0), 1.119, 1.572, mist, reed)
    terrarium(d)
