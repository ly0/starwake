"""CV-53 群鸟, CC-53 鹭群. A forked keel with folded primaries and
a raised command neck. Narrow leaves expose the honeycomb windows and
circulation paths between the two large flight galleries on each side.
"""

from math import pi, sin

from aviation import Airfield
from lantern import mast
from roots import bud, honey, jade, kelp, mist, pool, porcelain, reed, spruce, trench
from streamform import X, Y, Z

navy = 0x2A424D
sage = 0x659678
silk = 0xCCCCA3
teal = 0x20978D
frost = 0xD4FEFF


def feathers(d, h):
    # Three individual heat sinks grow in sequence from the fin socket.
    # Port and starboard diverge at the trailing edge to give the hangar
    # a wide, unobstructed field of view.
    for k in range(3):
        x = -1.461 + k * 0.759
        z = 0.792 + k * 0.216
        root = 0.051 - 0.187 * k
        tip = 1.771 - 0.372 * k
        s = d.form(
            [
                (0.0, 0, 0, 0.68, 0.173),
                (0.209, -0.157, 0.107, 0.73, 0.154),
                (0.427, -0.447, 0.193, 0.539, 0.083),
                (0.734, -1.091, 0.466, 0.431, 0.081),
                (0.871, -1.703, 0.608, 0.278, 0.047),
                (1, -2.419, 0.827, 0.043, 0.016),
            ],
            navy,
            0.817,
            (Y * (tip - root), X, Z * h),
            (x, root, h * z),
            n=21,
            m=16,
            out=d.fin,
        )
        d.leaf(s, jade if k != 1 else mist, 0.051, 0.908, 0.217, 2.739, n=17, m=9, skew=-0.079, taper=0.216)
        d.leaf(s, reed, 0.117, 0.817, -2.473, -0.293, n=14, m=7, skew=0.058, taper=0.173)
        d.leaf(s, d.tint, 0.398, 0.474, 0.119, 2.717, n=5, m=9, skew=-0.072, r=1.121)
        d.panes(s, 0.084, 0.132, 0.271, 0.793, 21, 1.059)
        d.louvres(s, 0.121, 0.416, 0.899, 1.904, 11, spruce, 1.151, 1.066, -0.031)
        d.run(s, pool, 0.18, 0.739, 2.421, 0.038, 1.119, 16, True)
        if not d.low:
            d.wire(
                lambda t: s.point(0.182 + t * 0.773, -2.722, 1.067 + 0.221 * sin(t * pi)), mist, 0.017, axis=Z, steps=17
            )
            d.wire(
                lambda t: s.point(0.133 + t * 0.797, -1.067, 1.079 + 0.221 * sin(t * pi)), teal, 0.014, axis=Z, steps=17
            )


def flock(d):
    core = d.form(
        [
            (-4.371, -0.189, 0, 0.317, 0.436),
            (-3.776, -0.173, 0, 0.466, 0.637),
            (-2.548, -0.096, 0, 0.508, 0.741),
            (-1.193, -0.243, 0, 0.632, 0.62),
            (-0.149, -0.361, 0, 0.378, 0.673),
            (1.357, -0.292, 0, 0.446, 0.657),
            (2.763, -0.077, 0, 0.351, 0.391),
            (3.269, 0.217, 0, 0.19, 0.521),
        ],
        kelp,
        0.836,
        n=44,
        m=24,
    )
    d.leaf(core, sage, 0.038, 0.784, -1.316, 1.179, n=29, m=12, arch=0.181)
    d.leaf(core, spruce, 0.109, 0.929, 1.861, 4.432, n=37, m=12, skew=0.036)
    d.race(core, 0, 0.537, 0.086, 0.801, 32, 1.119)
    d.panes(core, pi, 0.212, 0.1, 0.827, 67, 1.118)
    d.louvres(core, 0.069, 0.316, 2.372, 3.857, 19, jade, 1.161, 1.081)
    d.louvres(core, 0.059, 0.257, -0.661, 0.494, 13, reed, 1.159, 1.098)
    d.bell(-5.014, -0.214, 0, 0.39, 3.072)
    for h in (-1, 1):
        d.panes(core, h * 1.55, 0.181, 0.094, 0.823, 71, 1.09, (pool, honey))
        d.seams(core, 0.108, 0.411, *sorted((0.671 * h, 1.344 * h)), 14, 5, 1.135, 0.007, (jade, reed, spruce, sage))
        s = d.form(
            [
                (-3.553, -0.243, 0.771, 0.191, 0.231),
                (-2.938, -0.192, 0.909, 0.219, 0.388),
                (-1.587, -0.098, 1.171, 0.424, 0.454),
                (-0.936, -0.129, 1.231, 0.377, 0.446),
                (0.318, -0.312, 1.203, 0.306, 0.403),
                (1.388, -0.491, 1.089, 0.344, 0.336),
                (2.183, -0.392, 0.966, 0.344, 0.361),
                (3.314, 0.132, 0.715, 0.479, 0.417),
                (3.877, 0.559, 0.544, 0.267, 0.29),
                (4.864, 0.807, 0.623, 0.056, 0.099),
            ],
            navy,
            0.769,
            (X, Y, Z * h),
            n=42,
            m=24,
        )
        d.leaf(s, jade, 0.136, 0.474, -1.44, 1.097, n=17, m=9, skew=-0.087, arch=0.065)
        d.leaf(s, reed, 0.091, 0.738, 1.874, 3.643, n=31, m=9, skew=0.063)
        d.leaf(s, porcelain, 0.617, 0.959, -1.212, 1.729, n=26, m=11, skew=0.046, taper=0.411)
        d.leaf(s, teal, 0.566, 0.913, 1.387, 2.661, n=19, m=8, skew=-0.031)
        d.leaf(s, d.tint, 0.747, 0.816, -1.289, 1.087, n=6, m=8, skew=0.047, r=1.146)
        d.panes(s, 1.483, 0.224, 0.071, 0.562, 52, 1.11)
        d.panes(s, 1.737, 0.168, 0.609, 0.931, 53, 1.128)
        d.louvres(s, 0.153, 0.316, 0.802, 1.242, 17, kelp, 1.149, 1.076, -0.024)
        d.louvres(s, 0.682, 0.788, 2.024, 2.848, 16, mist, 1.147, 1.071, -0.028)
        d.seams(s, 0.641, 0.814, -0.764, 0.388, 9, 6, 1.122, -0.009, (mist, jade, mist, porcelain))
        d.race(s, -0.489, 0.294, 0.374, 0.719, 21, 1.134)
        d.run(s, pool, 0.578, 0.913, 1.528, 0.023, 1.167, 19, True)
        d.run(s, reed, 0.319, 0.743, 0.907, 0.039, 1.119, 18)
        d.bell(-4.101, -0.219, h * 0.791, 0.223, 3.801, 8)
        # Lower fore deck and a pitch-high aft deck, separated by
        # the three primary feathers on each side.
        d.gallery(1 + int(h < 0), (2.486, -0.461, h * 1.758), 1.034, 1.447, reed, mist)
        d.gallery(3 + int(h < 0), (-1.858, 0.053, h * 2.103), 1.061, 1.47, jade, porcelain)
        feathers(d, h)
        d.arm(
            [
                (0.213, -0.083, -1.403, 0.411, 1.243),
                (0.658, -0.074, -1.217, 0.546, 1.344),
                (0.986, 0.02, -0.969, 0.411, 1.437),
                (1.286, -0.083, -0.823, 0.338, 1.169),
                (1.529, -0.186, -0.667, 0.188, 0.776),
            ],
            h,
            jade,
            reed,
            11,
            0.843,
        )
        d.race(s, 3.339, 0.267, 0.298, 0.761, 19, 1.123)
    d.command((-0.974, 0.374, 0.006), 0.953, 0.596, False)
    d.command((3.011, 0.377, -0.486), 0.58, 0.112, False)


def heron(f):
    d = Airfield(f, (trench, kelp, spruce, jade, mist, reed, honey, pool))
    if f.line == "CV":
        flock(d)
    else:
        rookery(d)


def rookery(d):
    # One continuous swan neck, rising high over two nested rows of
    # lateral flying buttresses. The command cupola is above its brow.
    neck = d.form(
        [
            (-4.355, -0.169, 0, 0.373, 0.648),
            (-3.79, -0.093, 0, 0.621, 0.834),
            (-2.731, -0.104, 0, 0.818, 0.942),
            (-1.643, -0.287, 0, 0.753, 0.741),
            (-0.584, -0.317, 0, 0.441, 0.581),
            (0.276, 0.023, 0, 0.511, 0.567),
            (1.167, 0.611, 0, 0.493, 0.408),
            (1.708, 1.149, 0, 0.361, 0.316),
            (2.106, 1.472, 0, 0.292, 0.381),
            (2.726, 1.616, 0, 0.281, 0.473),
            (3.358, 1.529, 0, 0.174, 0.316),
            (3.993, 1.309, 0, 0.089, 0.19),
            (4.956, 0.889, 0, 0.028, 0.036),
        ],
        spruce,
        0.886,
        n=60,
        m=28,
    )
    d.leaf(neck, jade, 0.019, 0.463, -0.827, 0.876, n=28, m=9, taper=0.193)
    d.leaf(neck, mist, 0.108, 0.789, 2.499, 3.716, n=36, m=9, skew=0.061, arch=0.093)
    d.leaf(neck, silk, 0.423, 0.946, -1.131, 1.279, n=31, m=9, arch=0.069, taper=0.296)
    d.leaf(neck, d.tint, 0.539, 0.584, -1.273, 1.251, r=1.122, n=6, m=9, arch=0.078)
    d.louvres(neck, 0.413, 0.603, 2.634, 3.632, 23, jade, 1.171, 1.093, -0.041)
    d.race(neck, 0, 0.269, 0.033, 0.421, 28, 1.093)
    d.panes(neck, pi, 0.167, 0.609, 0.901, 43, 1.129)
    d.bell(-5.022, -0.083, 0, 0.409, 3.17)
    for h in (-1, 1):
        d.bell(-4.801, -0.184, h * 0.681, 0.241, 3.276, 8)
        d.panes(neck, h * 1.274, 0.181, 0.133, 0.918, 93, 1.119)
        d.panes(neck, h * 1.673, 0.139, 0.119, 0.813, 81, 1.091, (honey, pool))
        d.run(neck, bud, 0.144, 0.838, 1.487 * h, 0.021, 1.123, 32, True)
        d.louvres(neck, 0.061, 0.229, *sorted((0.484 * h, 1.087 * h)), 19, navy, 1.169, 1.092, 0.016 * h)
        d.seams(
            neck, 0.587, 0.82, *sorted((0.068 * h, 1.026 * h)), 11, 6, 1.097, -0.01 * h, (silk, mist, reed, porcelain)
        )
        d.race(neck, 2.031 * h, 0.157, 0.043, 0.591, 22, 1.063)
        # Two parallel keels under the open beak.
        s = d.form(
            [
                (-3.486, -0.351, 0.589, 0.281, 0.254),
                (-3.086, -0.32, 0.889, 0.341, 0.447),
                (-1.716, -0.469, 1.297, 0.351, 0.436),
                (-0.474, -0.711, 1.434, 0.298, 0.329),
                (1.397, -0.627, 1.286, 0.196, 0.216),
                (2.498, -0.376, 0.886, 0.341, 0.306),
                (3.159, -0.071, 0.563, 0.197, 0.173),
                (4.296, 0.266, 0.143, 0.097, 0.097),
                (4.816, 0.511, 0.104, 0.026, 0.021),
            ],
            kelp,
            0.754,
            (X, Y, Z * h),
            n=44,
            m=20,
        )
        d.leaf(s, jade, 0.079, 0.819, -1.147, 1.495, n=32, m=11, skew=0.083, taper=0.517)
        d.leaf(s, reed, 0.112, 0.943, 1.826, 3.571, n=39, m=9, skew=0.061, taper=0.313)
        d.leaf(s, d.tint, 0.221, 0.298, -1.192, 1.327, n=7, m=9, skew=0.076, r=1.103)
        d.race(s, 0.452, 0.247, 0.176, 0.729, 24, 1.116)
        d.panes(s, 1.532, 0.181, 0.062, 0.819, 62, 1.108)
        d.seams(s, 0.088, 0.471, 2.359, 3.251, 16, 5, 1.121, 0.007, (jade, spruce, reed, mist))
        d.run(s, pool, 0.213, 0.914, 1.252, 0.014, 1.126, 26, True)
        d.arm(
            [
                (0.323, -0.471, -1.473, 0.374, 0.915),
                (0.841, -0.437, -1.534, 0.348, 0.937),
                (1.187, -0.423, -1.717, 0.359, 0.858),
                (1.728, -0.349, -1.71, 0.268, 0.569),
            ],
            h,
            mist,
            reed,
            11,
            0.812,
        )
        d.gallery(3 + int(h < 0), (-2.099, -0.465, h * 2.567), 1.066, 1.443, spruce, reed)
        d.gallery(1 + int(h < 0), (2.468, -0.326, h * 2.148), 1.039, 1.762, mist, jade)
        # Lateral vanes slope upwards to sensor windows, then run down
        # toward the forward galleries. No uniform blocks under this curve.
        sail = d.form(
            [
                (-2.723, 0.051, 0.675, 0.186, 0.346),
                (-2.391, 0.432, 1.074, 0.26, 0.339),
                (-1.874, 0.698, 1.535, 0.217, 0.364),
                (-1.246, 0.861, 1.786, 0.177, 0.271),
                (-0.769, 0.902, 1.912, 0.159, 0.19),
                (0.319, 0.661, 1.893, 0.144, 0.136),
                (1.068, 0.363, 1.741, 0.163, 0.143),
                (1.641, 0.004, 1.521, 0.211, 0.216),
                (2.147, -0.296, 1.343, 0.202, 0.219),
            ],
            sage,
            0.741,
            (X, Y, Z * h),
            n=37,
            m=16,
            out=d.fin,
        )
        d.leaf(sail, porcelain, 0.061, 0.846, -1.004, 1.238, r=1.106, n=28, m=11, skew=-0.081, taper=0.224)
        d.leaf(sail, navy, 0.111, 0.863, 1.748, 3.651, n=28, m=9, skew=0.089)
        d.panes(sail, 1.41, 0.199, 0.123, 0.844, 49, 1.097, (honey, bud))
        d.run(sail, frost, 0.147, 0.789, 0.681, 0.038, 1.169, 23, True)
        d.louvres(sail, 0.117, 0.369, 1.989, 3.379, 17, jade, 1.142, 1.067, 0.047)
        d.race(sail, -1.356, 0.218, 0.307, 0.907, 21, 1.117)
        for k in range(3):
            d.wire(
                lambda t: sail.point(0.147 + 0.711 * t, -2.454 + k * 0.378, 0.981 + sin(pi * t) * (1.334 + k * 0.693)),
                reed if not k else jade,
                0.031,
                steps=19,
                axis=Z,
                low=True,
            )
            d.wire(
                lambda t: sail.point(
                    0.387 + 0.174 * t,
                    -2.454 + k * 0.378,
                    0.981 + sin(pi * (0.24 + 0.174 * t) / 0.711) * (1.334 + k * 0.693),
                ),
                pool,
                0.037,
                steps=10,
                axis=Z,
                lit=True,
            )
        # Canted, tapered service capsule leaves the antenna rail visible.
        relay = d.form(
            [
                (-1.991, 0.573, 1.371, 0.086, 0.144),
                (-1.647, 0.897, 1.668, 0.168, 0.213),
                (-0.739, 1.145, 1.831, 0.117, 0.177),
                (-0.239, 1.189, 1.811, 0.077, 0.084),
                (0.393, 1.234, 1.732, 0.016, 0.021),
            ],
            spruce,
            0.862,
            (X, Y, Z * h),
            n=16,
            m=16,
            out=d.bridge,
        )
        d.leaf(relay, reed, 0.159, 0.886, 0.26, 2.456, n=15, m=8, taper=0.387)
        d.panes(relay, -1.591, 0.299, 0.233, 0.79, 18, 1.113)
        if not d.low:
            mast(d.f, (-1.71, 0.979, 1.607 * h), 0.381, 0.149)
    d.command((2.711, 1.881, 0.018), 0.683, 0.328, False)
    d.command((-2.631, 0.689, 0.174), 0.869, 0.407)
