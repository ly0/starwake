"""SC-32 万帆行省. Two weathered, separately driven pontoons brace a
lattice keel. The eight canted radiator booms are topped with narrow
folded pennants. The command gondola is sheltered beneath the port pair.
"""

from math import pi, sin

from aviation import Airfield
from caravan import basalt, chrome, clay, fire, ice, oxide, pale, sand, wrought
from lantern import mast
from streamform import X, Y, Z

ferrous = 0x302421
ash = 0x8D7D6C
blood = 0x772A24
coal = 0x10161F


def vane(d, h, j):
    # Flexible plait anchored to an offset nose. Let light through the
    # gaps instead of drawing a continuous slab above the ship.
    x = [-2.994, -1.937, -0.9, 0.003][j]
    height = [1.849, 2.827, 2.387, 1.39][j] * (1 if h == 1 else 0.806)
    radius = [1.262, 1.074, 0.931, 0.863][j]
    chord = [0.462, 0.589, 0.514, 0.397][j]
    angle = [0.586, 0.414, 0.218, 0.121][j] * h
    z = Z * h
    side = (Y + Z * angle * 0.177).normalized()
    a = d.form(
        [
            (0.0, 0, 0, chord * 0.92, 0.147),
            (0.213, -0.047, 0.048, chord * 1.02, 0.119),
            (0.351, -0.134, 0.177, chord * 0.903, 0.078),
            (0.639, -0.443, 0.291, chord * 0.638, 0.044),
            (0.84, -0.78, 0.401, chord * 0.343, 0.029),
            (0.952, -0.982, 0.43, chord * 0.246, 0.024),
            (1.0, -1.175, 0.432, 0.022, 0.012),
        ],
        ferrous,
        0.708,
        (side * height, X, z),
        (x, 0.223, h * radius),
        n=23,
        m=16,
        out=d.fin,
    )
    col = clay if (j + h) % 3 == 1 else oxide
    d.leaf(a, col, 0.107, 0.912, 0.179, 2.758, n=17, m=9, skew=0.037, arch=0.079, curl=0.04, taper=0.118)
    d.leaf(a, basalt, 0.204, 0.944, -2.98, -0.313, n=17, m=9, skew=-0.081, taper=0.061)
    d.leaf(a, sand, 0.141, 0.948, -0.57, 0.752, r=1.196, n=21, m=5, skew=0.058)
    d.leaf(a, wrought, 0.236, 0.933, 2.736, 3.639, r=1.143, n=18, m=5, skew=-0.056)
    d.leaf(a, d.tint, 0.626, 0.717, 0.36, 2.748, r=1.18, n=6, m=9, skew=-0.049)
    d.panes(a, 0.713, 0.127, 0.204, 0.836, 23, 1.177, (fire, ice))
    d.louvres(a, 0.181, 0.483, 0.858, 2.477, 12, ash, r=1.213, base=1.089, skew=0.024)
    d.run(a, fire, 0.211, 0.946, 0.175, 0.046, 1.268, 18, True)
    d.run(a, chrome, 0.127, 0.929, 1.176, 0.026, 1.147, 18)
    if d.low:
        return
    d.seams(a, 0.407, 0.616, -2.268, -0.896, 6, 4, 1.123, -0.004, (basalt, ash, oxide, wrought))
    for k in range(5):
        t = 0.371 + k * 0.107
        d.leaf(a, sand if k == 3 else basalt, t, t + 0.016, -2.589, -0.533, 1.193, 1.011, n=2, m=8, skew=-0.043)
    # Two attached spars and a tapered stay in the gap behind the sail.
    for i in range(2):
        route = lambda t: a.point(0.133 + t * 0.808, 3.32 + i * 0.217, 1.139 + 0.784 * sin(pi * t))
        d.wire(route, ash if i == 1 else chrome, 0.012, axis=X, steps=15)
        d.wire(lambda t: route(0.527 + 0.136 * t), fire, 0.016, axis=X, steps=4, lit=True)
    d.wire(lambda t: a.point(0.905 + 0.041 * t, 1.081, 1.048), ice, 0.017, axis=X, lit=True, steps=3)


def pontoon(d, h):
    num = int(h < 0)
    # A working forge: two galleries flank the deep red, segmented
    # generator. Between its armour plates the bronze ribs are exposed.
    drum = d.form(
        [
            (-4.224, 0.052, 1.079, 0.488, 0.487),
            (-3.89, 0.027, 1.101, 0.649, 0.648),
            (-3.121, 0.016, 1.092, 0.591, 0.693),
            (-2.067, -0.021, 1.071, 0.546, 0.603),
            (-0.526, 0.042, 0.904, 0.434, 0.472),
            (0.436, 0.201, 0.777, 0.459, 0.371),
            (1.174, 0.377, 0.695, 0.371, 0.417),
            (2.335, 0.426, 0.704, 0.252, 0.273),
            (3.909, 0.471, 0.461, 0.048, 0.069),
        ],
        wrought,
        0.747,
        (X, Y, Z * h),
        n=41,
        m=24,
    )
    d.leaf(drum, basalt, 0.077, 0.382, -0.34, 1.887, r=1.127, n=16, m=10, skew=-0.067)
    d.leaf(drum, oxide, 0.411, 0.846, -0.844, 1.344, n=22, m=9, skew=0.067, taper=0.146)
    d.leaf(drum, blood, 0.103, 0.651, 2.267, 3.886, n=21, m=7, skew=0.095, taper=0.237)
    d.leaf(drum, ash, 0.608, 0.901, 1.763, 3.048, n=18, m=7, skew=0.038)
    d.leaf(drum, d.tint, 0.099, 0.164, 0.147, 1.895, 1.184, 1.092, 6, 8, skew=-0.044)
    d.louvres(drum, 0.149, 0.308, 0.697, 1.371, 21, clay, 1.242, 1.151, skew=-0.032)
    d.panes(drum, 1.593, 0.183, 0.17, 0.704, 64, 1.186, (fire, ice))
    d.panes(drum, -1.426, 0.311, 0.046, 0.671, 57, 1.089)
    d.race(drum, 1.991, 0.208, 0.141, 0.803, 29, 1.169)
    d.seams(drum, 0.414, 0.696, 0.691, 1.223, 13, 5, 1.105, -0.009, (clay, oxide, oxide, blood))
    d.seams(drum, 0.28, 0.532, 2.582, 3.54, 11, 4, 1.108, 0.006)
    d.run(drum, ice, 0.226, 0.471, 1.386, 0.014, 1.231, 25, True)
    d.run(drum, chrome, 0.317, 0.786, 0.297, 0.069, 1.097, 22)
    for k in range(4):
        x = 0.303 + 0.024 * k
        d.leaf(drum, sand if not k else ash, x, x + 0.013, 0.221, 2.627, r=1.239, base=1.038, n=2, m=13, skew=-0.024)
    d.seams(drum, 0.043, 0.171, -0.637, 0.661, 9, 7, 1.134, 0.021, (oxide, wrought, basalt, ash))
    d.louvres(drum, 0.046, 0.162, 1.786, 2.799, 14, basalt, 1.212, 1.118, -0.019)
    d.panes(drum, 0.669, 0.117, 0.046, 0.28, 28, 1.199)
    d.panes(drum, -0.656, 0.181, 0.113, 0.471, 34, 1.153)
    d.race(drum, -0.976, 0.134, 0.139, 0.497, 17, 1.083)
    d.run(drum, fire, 0.049, 0.219, 1.591, 0.018, 1.136, 13, True)
    d.bell(-5.019, 0.057, 1.104 * h, 0.51, 3.058, 13)
    if not d.low:
        for i in range(3):
            a = 0.654 + i * 0.298
            d.wire(
                lambda t: drum.point(0.339 + t * 0.449, a, 1.119 + 0.268 * sin(t * pi)),
                (sand, basalt, ash)[i],
                0.029,
                steps=19,
            )
    # Both forward and aft passages are visibly inclined. The outer
    # gallery is very low and the two forward locks clear the dock roof.
    d.arm(
        [
            (0.301, -0.136, -1.368, 0.348, 0.574),
            (1.176, -0.238, -1.536, 0.384, 0.837),
            (1.631, -0.459, -1.787, 0.273, 0.676),
            (2.102, -0.616, -1.896, 0.297, 0.532),
            (2.283, -0.669, -1.947, 0.17, 0.368),
        ],
        h,
        oxide,
        chrome,
        13,
        0.631,
    )
    d.arm(
        [
            (0.167, 0.374, 1.797, 0.406, 0.798),
            (0.902, 0.547, 1.888, 0.434, 0.74),
            (1.296, 0.593, 1.988, 0.292, 0.601),
            (1.499, 0.62, 2.062, 0.204, 0.431),
        ],
        h,
        clay,
        basalt,
        10,
        0.561,
    )
    d.gallery(1 + num, (2.554, 0.667, h * 2.189), 0.983, 1.592, oxide, sand)
    d.gallery(3 + num, (-2.311, -0.779, h * 3.065), 1.07, 1.62, ash, clay)
    # Independent drive strut with a trussed upper bridge.
    engine = d.form(
        [
            (-3.981, -0.713, 1.839, 0.147, 0.203),
            (-3.746, -0.628, 1.952, 0.311, 0.261),
            (-3.293, -0.562, 2.122, 0.302, 0.292),
            (-2.819, -0.549, 2.184, 0.206, 0.21),
            (-1.832, -0.52, 2.313, 0.16, 0.183),
            (-0.491, -0.247, 2.509, 0.086, 0.099),
            (0.535, 0.142, 2.468, 0.036, 0.049),
        ],
        oxide,
        0.612,
        (X, Y, Z * h),
        n=25,
        m=16,
        out=d.ribs,
    )
    d.leaf(engine, ash, 0.061, 0.538, 0.413, 1.993, n=14, m=7, skew=-0.031)
    d.leaf(engine, basalt, 0.216, 0.909, -1.415, 0.312, n=15, m=6, taper=0.138)
    d.panes(engine, 2.16, 0.201, 0.094, 0.763, 37, 1.146)
    d.louvres(engine, 0.127, 0.47, -0.624, 0.151, 12, chrome, 1.181, 1.065)
    d.race(engine, 2.613, 0.301, 0.152, 0.641, 17, 1.132)
    d.bell(-4.361, -0.704, h * 1.854, 0.214, 3.18, 8)
    d.f.truss((-3.785, -0.081, h * 1.341), (-3.316, -0.412, h * 2.186), 0.246, 6)
    d.f.truss((-1.173, 0.043, h * 1.184), (-0.723, -0.225, h * 2.481), 0.209, 9)
    d.f.truss((0.021, 0.269, h * 0.88), (0.542, 0.139, h * 2.467), 0.143, 8)
    for j in range(4):
        vane(d, h, j)


def armada(f):
    d = Airfield(f, (coal, wrought, basalt, oxide, chrome, sand, fire, ice))
    s = d.form(
        [
            (-4.672, -0.207, 0, 0.31, 0.33),
            (-4.137, -0.198, 0, 0.531, 0.582),
            (-2.597, -0.235, 0, 0.67, 0.767),
            (-1.074, -0.299, 0, 0.812, 0.723),
            (0.516, -0.318, 0, 0.852, 0.641),
            (1.507, -0.296, 0, 0.783, 0.601),
            (2.197, -0.391, 0, 0.668, 0.596),
            (3.491, -0.213, 0, 0.711, 0.651),
            (3.806, -0.203, 0, 0.579, 0.563),
            (4.074, -0.163, 0, 0.228, 0.361),
        ],
        ferrous,
        0.569,
        n=46,
        m=24,
    )
    d.leaf(s, oxide, 0.214, 0.446, -1.426, 1.894, n=18, m=11, skew=0.101)
    d.leaf(s, basalt, 0.464, 0.817, -1.817, 1.687, r=1.117, n=23, m=14, taper=0.14, skew=0.079)
    d.leaf(s, clay, 0.817, 0.949, -1.407, 1.421, n=11, m=13, arch=0.034)
    d.leaf(s, ash, 0.192, 0.889, 2.531, 3.757, n=32, m=9, skew=0.093)
    d.leaf(s, d.tint, 0.714, 0.81, 2.648, 3.871, r=1.098, n=9, m=9, skew=0.079)
    d.louvres(s, 0.319, 0.669, 2.906, 3.377, 31, basalt, 1.138, 1.073)
    d.race(s, 0, 0.332, 0.457, 0.773, 18, 1.139)
    d.race(s, 0.035, 0.246, 0.049, 0.424, 22, 1.109)
    d.louvres(s, 0.169, 0.416, -0.63, -0.27, 17, ash, 1.153, 1.078, -0.031)
    d.seams(s, 0.115, 0.411, 0.392, 1.183, 13, 6, 1.128, 0.012, (ash, oxide, clay, oxide))
    d.seams(s, 0.788, 0.93, -0.667, 0.692, 9, 6, 1.161, 0.006, (oxide, sand, clay, clay))
    d.louvres(s, 0.797, 0.884, -0.377, 0.47, 9, basalt, 1.233, 1.194, 0.011)
    d.panes(s, -0.702, 0.128, 0.127, 0.361, 24, 1.135)
    d.bell(-5.226, -0.103, 0, 0.368, 2.99)
    d.bell(-4.821, -0.539, 0, 0.174, 3.1, 8)
    for h in (-1, 1):
        d.race(s, h * 2.477, 0.19, 0.319, 0.871, 26, 1.116)
        d.panes(s, h * 1.749, 0.177, 0.216, 0.936, 94, 1.171, (ice, fire))
        d.panes(s, h * 2.121, 0.123, 0.181, 0.817, 64, 1.136, (fire, ice))
        d.seams(s, 0.631, 0.866, *sorted((h * 0.416, h * 1.191)), 14, 6, 1.149, h * 0.008, (basalt, ash, oxide, basalt))
        d.leaf(s, pale, 0.817, 0.909, *sorted((h * 1.617, h * 2.559)), 1.143, 0.968, 8, 8, skew=0.043 * h)
        pontoon(d, h)
    for j in range(5):
        d.leaf(
            s,
            ash if j % 2 else wrought,
            0.46 + 0.061 * j,
            0.48 + 0.061 * j,
            -2.293,
            2.307,
            1.209,
            0.984,
            3,
            17,
            skew=0.04,
            taper=0.12,
            out=d.ribs,
        )
    d.gallery(5, (4.719, -0.171, 0), 1.097, 1.52, clay, ash)
    d.command((1.521, 0.718, -0.541), 0.766, 0.17, False)
    d.command((-3.227, 0.714, 1.053), 0.526, 0.473, False)
    if not d.low:
        mast(d.f, (1.389, 1.023, -0.543), 0.637, 0.392)
        mast(d.f, (1.117, 0.891, -0.467), 0.541, 0.377)
        for h in (-1, 1):
            for i in range(6):
                d.run(s, ice, 0.784 + i * 0.017, 0.795 + i * 0.017, 1.56 * h, 0.008, 1.176, 3, True)
