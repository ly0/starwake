"""TT-74 绝对零度. Recessed bow accelerator in a split armoured glacis.

The constant-angle chines carry the armour, the glazed machinery bays
follow the navigation levels. Starboard carries a tall comms mast, port
has two canted arrays with a clear view of the reactor service lane.
"""

from math import pi, sin, cos
from streamform import X, Y, Z, V, loft, halo
from arsenal import Detail
from lantern import mast, array

black = 0x0B1523
sea = 0x1D2B44
titanium = 0x394866
lead = 0x556B87
cerulean = 0x7794B0
white = 0xBCCCE0
salt = 0xD4E3ED
steel = 0x94A8BE
sun = 0xFFC376
blue = 0x85ECFF
rime = 0x4D93F0


def chine(d, stations, c, n=24, axes=(X, Y, Z), origin=(0, 0, 0), out=None, flat=1):
    # Eight longitudinal facets. No normal softening across hard corners.
    def face(t, a):
        return 1 + flat * (1 / cos((a + pi / 8) % (pi / 4) - pi / 8) - 1)

    chart = loft(stations, 1, origin, axes, texture=face)
    return chart.body(out or d.body, c, max(6, round(n * 0.4)) if d.low else n, 8 if d.low else 24)


def tower(d):
    base = chine(
        d,
        [
            (-4.271, -0.108, 0, 0.571, 0.821),
            (-3.879, 0.111, 0, 0.887, 1.135),
            (-3.286, 0.183, 0, 0.97, 1.307),
            (-2.644, 0.342, 0, 1.139, 1.247),
            (-1.871, 0.336, 0, 1.17, 1.013),
            (-0.939, 0.251, 0, 1.039, 0.939),
            (-0.257, 0.113, 0, 0.839, 0.821),
            (0.431, 0.031, 0, 0.713, 0.696),
            (1.191, -0.072, 0, 0.612, 0.643),
            (1.64, -0.101, 0, 0.499, 0.369),
        ],
        titanium,
        34,
    )
    d.leaf(base, lead, 0.064, 0.894, -1.153, 1.153, 1.019, 0.967, 33, 12, skew=0.007, rise=0.028)
    d.leaf(base, sea, 0.091, 0.877, 2.049, 4.233, 1.08, 0.963, 27, 11, 0.012, rise=0.056)
    d.race(base, pi, 0.292, 0.134, 0.838, 31, 1.154)
    d.louvres(base, 0.074, 0.258, -0.476, 0.47, 15, titanium, 1.131, 1.051)
    for h in (-1, 1):

        def side(a, b):
            return sorted((a * h, b * h))

        d.panes(base, h * 1.254, 0.127, 0.119, 0.796, 76, 1.064)
        d.leaf(
            base,
            white,
            0.212,
            0.738,
            *side(0.479, 1.004),
            1.113,
            1.005,
            24,
            8,
            0.013,
            skew=-0.147 * h,
            arch=0.109,
            taper=0.086,
        )
        d.race(base, h * 0.731, 0.141, 0.308, 0.68, 23, 1.152)
        d.seams(base, 0.376, 0.668, *side(2.346, 2.814), 11, 6, 1.143, skew=-h * 0.013, shade=(titanium, lead, lead, sea))
        d.run(base, d.ion, 0.178, 0.763, 2.23 * h, 0.007, 1.132, 27, True)
        d.bell(-4.979, 0.183, h * 0.446, 0.428, 2.791, 12)
        d.bell(-4.871, 0.192, h * 1.608, 0.639, 2.239, 13)
        d.bell(-4.65, -0.762, h * 1.133, 0.451, 2.747, 11)
    # The four inside rails converge on an open induction barrel.
    core = V((1.463, -0.051, 0))
    chine(
        d,
        [
            (-0.343, 0, 0, 0.521, 0.524),
            (-0.068, 0, 0, 0.462, 0.459),
            (0.281, 0, 0, 0.438, 0.407),
            (0.427, 0, 0, 0.349, 0.346),
        ],
        black,
        13,
        origin=core,
        out=d.spine,
    )
    for j in range(5):
        pt = core + X * (0.178 + j * 0.105)
        r = 0.442 - j * 0.024
        halo(d.spine, titanium if j % 2 else lead, pt, (Y, Z), r, (0.058, 0.034), n=12 if d.low else 36, m=4 if d.low else 7)
        if not d.low:
            halo(d.light, d.ion, pt + X * 0.038, (Y, Z), r - 0.019, (0.008, 0.011), n=31, m=5)
    for j in range(10):
        a = j * pi / 5
        halo(d.spine, sea, core + X * 0.674, (Y, Z), 0.296, (0.037, 0.181), a, 0.5, n=2 if d.low else 6, m=4 if d.low else 6)
        halo(d.light, rime, core + X * 0.646, (Y, Z), 0.267, (0.009, 0.113), a + 0.036, 0.047, n=1 if d.low else 3, m=4)
    if not d.low:
        for j in range(7):
            r = 0.05 + j * 0.033
            halo(
                d.light if j == 2 else d.spine,
                blue if j == 2 else titanium,
                core + X * 0.47,
                (Y, Z),
                r,
                (0.011, 0.016),
                n=22,
                m=5,
            )
    # A long split flight deck runs forward of an offset conning tower.
    upper = chine(
        d,
        [
            (-3.704, 0.895, 0.161, 0.141, 0.468),
            (-3.379, 1.175, 0.108, 0.336, 0.664),
            (-2.19, 1.556, 0.12, 0.484, 0.764),
            (-1.12, 1.478, 0.144, 0.63, 0.738),
            (-0.837, 1.233, 0.076, 0.63, 0.561),
            (-0.524, 1.004, 0.026, 0.582, 0.452),
            (0.336, 0.981, 0.011, 0.341, 0.312),
            (1.316, 0.681, 0, 0.291, 0.248),
            (1.902, 0.506, 0, 0.099, 0.227),
        ],
        sea,
        32,
        out=d.bridge,
    )
    d.leaf(upper, cerulean, 0.112, 0.679, -1.112, 1.129, 1.126, 0.971, 22, 10, 0.013, skew=0.023, taper=0.136, rise=0.074)
    d.leaf(upper, lead, 0.539, 0.947, -0.949, 0.917, 1.097, 0.974, 15, 8, 0.02, arch=0.047, rise=0.102)
    d.louvres(upper, 0.125, 0.32, -0.813, 0.774, 15, sea, 1.229, 1.183)
    d.louvres(upper, 0.641, 0.867, -0.158, 0.321, 15, titanium, 1.289, 1.217)
    d.seams(upper, 0.33, 0.51, -0.836, 0.866, 7, 9, 1.192, 0.006, (white, white, cerulean, steel))
    for h in (-1, 1):
        d.panes(upper, 1.364 * h, 0.124, 0.117, 0.914, 92, 1.088)
        d.panes(upper, 1.677 * h, 0.084, 0.149, 0.776, 66, 1.049)
        d.race(upper, h * 1.927, 0.154, 0.19, 0.673, 24, 1.047)
        d.run(upper, sun, 0.147, 0.644, h * 1.56, 0.009, 1.097, 21, True)
    # Observation gantry, offset to avoid an exposed dish below.
    d.command((-1.506, 2.072, 0.222), 0.938, 0.341, False)
    if not d.low:
        at = V((1.91, 0.506, 0))
        for i in range(3):
            d.wire(
                lambda t: at + Z * ((t - 0.5) * 0.337) + Y * ((i - 1) * 0.042), steel if i == 1 else titanium, 0.016, Y, 4, 6
            )
        for h in (-1, 1):
            halo(d.spine, black, at + Z * (0.127 * h) + X * 0.023, (Y, Z), 0.039, (0.017, 0.018), n=12, m=6)
            halo(d.light, sun, at + Z * (0.127 * h) + X * 0.026, (Y, Z), 0.021, (0.009, 0.011), n=12, m=4)
    for h in (-1, 1):
        shard = chine(
            d,
            [
                (-0.229, 0.247, 0.0, 0.414, 0.178),
                (0.214, -0.028, 0.104, 0.486, 0.181),
                (0.733, -0.558, 0.224, 0.192, 0.113),
                (0.996, -0.611, 0.253, 0.144, 0.093),
                (1.123, -0.652, 0.291, 0.079, 0.051),
            ],
            titanium,
            14,
            (Y * (0.928 if h == 1 else 0.536), X, Z * h),
            (-1.581, 1.714, h * 0.521),
            d.bridge,
        )
        d.leaf(shard, cerulean, 0.156, 0.786, 1.279, 2.885, 1.119, 0.973, 11, 6, taper=0.066)
        d.panes(shard, 0.641, 0.224, 0.274, 0.733, 21, 1.123)
        d.run(shard, rime, 0.163, 0.846, 1.187, 0.049, 1.26, 14, True)
        if d.low:
            continue
        p = shard.frame(0.984)[0]
        if h == 1:
            mast(d.f, p, 0.471, 0.51)
            mast(d.f, p - X * 0.119 - Y * 0.122, 0.32, 0.39)
        else:
            array(d.f, p, 0.801, 0.388, -1)
            array(d.f, p + X * 0.446 - Y * 0.234, 0.561, 0.277, -1)


def quarter(d, h):
    axes = (X, Y, Z * h)
    drive = chine(
        d,
        [
            (-4.578, 0.168, 1.571, 0.513, 0.533),
            (-4.112, 0.159, 1.574, 0.763, 0.731),
            (-3.772, 0.216, 1.562, 0.841, 0.771),
            (-2.671, 0.233, 1.617, 0.887, 0.726),
            (-1.623, 0.132, 1.531, 0.737, 0.561),
            (-0.384, -0.077, 1.412, 0.599, 0.581),
            (0.561, -0.127, 1.293, 0.639, 0.589),
            (1.126, -0.173, 1.148, 0.573, 0.524),
            (2.067, -0.359, 1.135, 0.323, 0.409),
        ],
        titanium,
        34,
        axes,
        out=d.motor,
    )
    d.leaf(drive, lead, 0.041, 0.697, -0.943, 1.096, 1.101, 0.964, 31, 12, 0.021, skew=-0.067, arch=0.094, rise=0.068)
    d.leaf(drive, white, 0.136, 0.55, -0.637, 0.673, 1.178, 1.056, 23, 8, 0.008, skew=-0.144, arch=0.103, rise=0.023)
    d.leaf(drive, d.tint, 0.216, 0.298, -0.921, 0.871, 1.202, 1.091, 9, 10, 0.009, skew=-0.144)
    d.leaf(drive, salt, 0.331, 0.352, -0.921, 0.871, 1.211, 1.091, 6, 10, 0.009, skew=-0.144)
    d.seams(drive, 0.401, 0.618, -0.196, 0.64, 9, 5, 1.189, -0.009, shade=(steel, cerulean, steel, white))
    d.louvres(drive, 0.091, 0.172, -0.603, 0.551, 9, titanium, 1.228, 1.137, skew=-0.043)
    d.louvres(drive, 0.07, 0.283, 0.648, 1.044, 20, sea, 1.203, 1.158, skew=-0.087)
    d.panes(drive, 1.231, 0.115, 0.072, 0.813, 87, 1.046)
    d.panes(drive, 1.973, 0.128, 0.147, 0.733, 89, 1.071)
    d.race(drive, 1.577, 0.168, 0.031, 0.163, 8, 1.058)
    d.race(drive, 1.54, 0.231, 0.432, 0.829, 24, 1.094)
    d.run(drive, d.ion, 0.121, 0.761, 1.802, 0.014, 1.108, 32, True, low=True)
    d.locks(drive, 0.174, 0.436, 4, 0.128, 0.105, 0.173, level=1.133)
    d.leaf(drive, lead, 0.061, 0.718, 2.141, 3.145, 1.136, 0.976, 29, 7, 0.017, skew=0.119, arch=0.161, taper=0.236)
    d.race(drive, 2.513, 0.17, 0.103, 0.413, 18, 1.206)
    d.run(drive, blue, 0.138, 0.638, 2.287, 0.019, 1.164, 28, True)
    for j in range(5):
        u = 0.167 + j * 0.0655
        d.leaf(drive, lead, u, u + 0.013, 1.212, 2.162, 1.068, 0.983, 2, 9, 0.027, rise=0.015, out=d.ribs)
    # The aft thruster sits below the armoured shoulder. The chine rolls
    # into the bottom, presenting an inclined skid to the keel.
    race = chine(
        d,
        [
            (-4.287, -0.729, 1.132, 0.402, 0.416, -0.154),
            (-3.602, -0.724, 1.126, 0.563, 0.599, 0.052),
            (-2.826, -0.819, 1.143, 0.649, 0.658, 0.189),
            (-1.613, -0.777, 1.271, 0.548, 0.502, 0.231),
            (-0.793, -0.846, 1.183, 0.563, 0.432, 0.328),
            (0.057, -0.796, 1.072, 0.523, 0.482, 0.326),
            (0.776, -0.634, 1.116, 0.378, 0.383, 0.187),
            (1.403, -0.529, 0.992, 0.253, 0.251, 0.044),
        ],
        sea,
        28,
        axes,
        out=d.motor,
    )
    d.leaf(race, lead, 0.02, 0.898, 1.493, 3.786, 1.134, 0.962, 32, 11, 0.014, skew=-0.033, arch=0.176)
    d.leaf(race, white, 0.171, 0.453, 2.152, 3.011, 1.179, 1.082, 13, 6, skew=-0.231, taper=0.104)
    d.leaf(race, d.tint, 0.46, 0.552, 2.416, 3.41, 1.186, 1.082, 11, 6, skew=-0.231)
    d.panes(race, 1.371, 0.141, 0.168, 0.832, 64, 1.093)
    d.race(race, 1.79, 0.171, 0.15, 0.72, 23, 1.191)
    d.seams(race, 0.532, 0.797, 2.048, 2.514, 11, 5, 1.201, 0.011, shade=(titanium, cerulean, lead, steel))
    d.louvres(race, 0.152, 0.546, 3.109, 3.66, 19, titanium, 1.262, 1.206, skew=-0.095)
    d.run(race, sun, 0.212, 0.709, 2.053, 0.013, 1.215, 24, True)
    # Two canted dorsal vanes terminate in a navigation light. A real
    # structural gap separates the tips when seen across the stern.
    fin = chine(
        d,
        [
            (-0.233, 0, 0, 0.832, 0.276),
            (0.16, -0.07, 0.123, 1.031, 0.317),
            (0.427, -0.258, 0.313, 0.938, 0.245),
            (0.721, -0.759, 0.555, 0.684, 0.151),
            (0.911, -0.884, 0.732, 0.419, 0.103),
            (1.311, -1.443, 0.949, 0.149, 0.059),
            (1.437, -1.63, 1.034, 0.062, 0.031),
        ],
        lead,
        18,
        (Z * h, X, Y),
        (-2.146, 0.731, 1.383 * h),
        d.fin,
    )
    d.leaf(fin, white, 0.199, 0.876, 0.232, 2.236, 1.152, 0.969, 13, 7, 0.019, skew=0.146)
    d.leaf(fin, sea, 0.077, 0.736, -2.873, -0.781, 1.192, 0.963, 12, 6, 0.022, skew=-0.116)
    d.seams(fin, 0.324, 0.647, -1.677, -0.796, 9, 5, 1.223, 0.019, (lead, titanium, lead, sea))
    d.run(fin, blue, 0.462, 0.874, -0.512, 0.028, 1.193, 16, True)
    d.race(fin, 2.678, 0.249, 0.299, 0.891, 11, 1.088)
    d.louvres(fin, 0.243, 0.486, 0.77, 1.744, 11, lead, 1.223, 1.181, skew=0.177)
    d.run(fin, blue, 0.406, 0.908, 0.54, 0.042, 1.196, 13, True)
    if not d.low:
        for i in range(5):
            d.wire(
                lambda t: race.point(0.074 + 0.36 * t, 3.788 + i * 0.133, 1.121 + sin(t * pi) * 0.082),
                steel if i == 1 else titanium,
                0.023,
                Z,
                19,
            )
        for i in range(5):
            u = 0.098 + 0.084 * i
            d.wire(
                lambda t: drive.point(u + 0.061 * t, -0.821 - 0.413 * t, 1.129) + Y * (0.266 * sin(pi * t)),
                white if i == 3 else lead,
                0.036,
                Z,
                11,
                6,
            )


def glacis(d, h):
    axes = (X, Y, Z * h)
    ram = chine(
        d,
        [
            (-1.096, -0.127, 1.331, 0.283, 0.386),
            (-0.38, -0.166, 1.347, 0.73, 0.619),
            (0.463, -0.091, 1.267, 0.973, 0.781),
            (1.109, 0.064, 1.329, 1.167, 0.875),
            (1.831, 0.009, 1.333, 1.18, 0.819),
            (2.172, -0.024, 1.308, 1.071, 0.819),
            (3.568, 0.001, 1.273, 0.95, 0.752),
            (4.417, 0.084, 1.286, 0.819, 0.727),
            (4.832, 0.099, 1.231, 0.631, 0.593),
            (5.036, 0.159, 1.193, 0.467, 0.407),
        ],
        sea,
        42,
        axes,
    )
    # Top armour breaks into three broad planes. An open channel follows
    # the whole upper bevel, with a rake towards the pair of tips.
    d.leaf(
        ram, lead, 0.086, 0.892, -1.231, 1.194, 1.079, 0.97, 39, 14, 0.012, skew=-0.074, arch=0.072, taper=0.027, rise=0.026
    )
    d.leaf(
        ram, white, 0.224, 0.901, -0.977, 0.472, 1.133, 1.046, 31, 9, 0.016, skew=0.007, arch=0.087, taper=0.106, rise=0.014
    )
    d.leaf(ram, cerulean, 0.153, 0.841, 0.926, 1.466, 1.124, 0.984, 28, 4, 0.021, skew=-0.154, taper=0.093)
    d.leaf(
        ram, lead, 0.151, 0.921, 1.868, 3.699, 1.119, 0.964, 35, 10, 0.012, skew=0.111, taper=0.041, arch=-0.07, rise=0.039
    )
    d.race(ram, 0.697, 0.154, 0.273, 0.882, 31, 1.139)
    d.louvres(ram, 0.234, 0.489, -0.491, 0.272, 21, lead, 1.241, 1.155, skew=-0.069)
    d.seams(ram, 0.561, 0.832, -0.448, 0.273, 11, 6, 1.155, -0.007, shade=(white, steel, white, cerulean))
    d.seams(ram, 0.242, 0.489, 2.177, 2.722, 14, 5, 1.184, 0.014, shade=(lead, cerulean, titanium, titanium))
    d.panes(ram, 1.304, 0.117, 0.329, 0.85, 83, 1.156)
    d.panes(ram, 1.476, 0.029, 0.316, 0.781, 59, 1.157)
    d.run(ram, blue, 0.308, 0.852, 1.181, 0.005, 1.16, 33, True)
    d.run(ram, blue, 0.313, 0.797, 1.858, 0.006, 1.158, 33, True)
    d.race(ram, 1.692, 0.148, 0.179, 0.412, 16, 1.069)
    d.locks(ram, 0.459, 0.749, 3, 0.145, 0.103, 0.204, direction=1.637, level=1.171)
    d.leaf(ram, white, 0.629, 0.929, 2.018, 2.819, 1.214, 1.067, 16, 6, 0.017, skew=0.082, arch=0.053)
    d.leaf(ram, d.tint, 0.692, 0.754, 2.031, 2.773, 1.233, 1.071, 6, 6, 0.026, skew=0.082, arch=0.053)
    d.louvres(ram, 0.512, 0.866, 2.913, 3.472, 24, titanium, 1.271, 1.15, skew=-0.024)
    d.louvres(ram, 0.349, 0.721, 1.02, 1.152, 28, steel, 1.179, 1.128, skew=0.029)
    d.seams(ram, 0.507, 0.662, 2.296, 2.714, 6, 5, 1.171, 0.004, (titanium, lead, lead, steel))
    d.panes(ram, 2.971, 0.071, 0.19, 0.508, 34, 1.171)
    d.run(ram, lead, 0.319, 0.856, 2.899, 0.018, 1.188, 33)
    d.seams(ram, 0.139, 0.297, 0.764, 1.175, 9, 5, 1.142, -0.004, (steel, lead, lead, titanium))
    d.panes(ram, -1.302, 0.113, 0.417, 0.891, 72, 1.104)
    d.louvres(ram, 0.475, 0.818, -1.032, -0.557, 23, titanium, 1.246, 1.166, skew=0.047)
    d.race(ram, -0.41, 0.089, 0.516, 0.841, 19, 1.186)
    d.race(ram, -2.776, 0.215, 0.583, 0.872, 17, 1.166)
    d.run(ram, d.ion, 0.507, 0.788, -1.101, 0.011, 1.137, 21, True)
    d.race(ram, -1.896, 0.148, 0.448, 0.934, 22, 1.057)
    # Raised polygonal shoe and two levels of inset forward optics.
    tip = chine(
        d,
        [
            (3.306, 0.202, 1.672, 0.069, 0.081),
            (3.768, 0.201, 1.873, 0.373, 0.196),
            (4.22, 0.156, 1.832, 0.663, 0.316),
            (4.616, 0.126, 1.806, 0.713, 0.33),
            (4.969, 0.187, 1.711, 0.591, 0.316),
            (5.23, 0.214, 1.648, 0.341, 0.237),
            (5.396, 0.238, 1.611, 0.243, 0.088),
        ],
        titanium,
        20,
        axes,
        out=d.plate,
    )
    d.leaf(tip, white, 0.184, 0.892, 0.264, 1.324, 1.112, 0.933, 17, 6, 0.019, skew=0.127, arch=0.053, rise=0.042)
    d.leaf(tip, cerulean, 0.351, 0.877, 1.781, 3.349, 1.106, 0.945, 17, 6, 0.019, skew=-0.12)
    d.race(tip, 1.549, 0.128, 0.286, 0.917, 14, 1.092)
    d.louvres(tip, 0.377, 0.597, 0.557, 1.041, 13, titanium, 1.226, 1.16, skew=-0.091)
    d.run(tip, rime, 0.396, 0.867, 1.739, 0.017, 1.15, 17, True)
    d.panes(tip, 1.993, 0.146, 0.344, 0.831, 38, 1.156)
    d.seams(tip, 0.454, 0.73, 2.276, 2.941, 8, 5, 1.153, -0.004, (cerulean, steel, lead, lead))
    for k in range(2):
        d.leaf(
            tip,
            steel if k else d.tint,
            0.613 + 0.074 * k,
            0.648 + 0.074 * k,
            0.259,
            1.369,
            1.152,
            1.07,
            4,
            8,
            0.024,
            skew=-0.076,
        )
    # Paired open rails either side of an undercut linear launcher.
    for i in (-1, 1):
        conduit = chine(
            d,
            [
                (0.683, 0.064, 0.833, 0.174, 0.261),
                (1.341, 0.136, 0.693, 0.196, 0.262),
                (2.723, 0.207, 0.564, 0.124, 0.228),
                (4.463, 0.31, 0.623, 0.121, 0.192),
                (4.813, 0.282, 0.742, 0.098, 0.137),
                (4.994, 0.269, 0.943, 0.053, 0.083),
            ],
            titanium,
            24,
            (X, Y * i, h * Z),
            (0, i * 0.118, 0),
            d.spine,
        )
        d.leaf(conduit, steel, 0.188, 0.909, -0.848, 1.211, 1.098, 0.924, 19, 7, 0.016, skew=-0.109)
        d.run(conduit, d.ion, 0.156, 0.868, -1.513, 0.113, 1.061, 18, True, low=True)
        if not d.low:
            for j in range(9):
                u = 0.261 + 0.069 * j
                d.leaf(conduit, lead, u, u + 0.022, -2.477, -0.631, 1.156, 0.934, 2, 7, 0.037, skew=0.026, out=d.ribs)
    # Deep orbital baffles and a skewed shutter bank shade the forward
    # tracker. Fine marks around its circumference are actual mesh cuts.
    p = V((5.021, 0.16, 1.193 * h))
    chine(
        d,
        [
            (0, 0, 0, 0.427, 0.383),
            (0.027, 0, 0, 0.432, 0.368),
            (0.084, 0, 0, 0.361, 0.334),
            (0.104, 0, 0, 0.318, 0.319),
            (0.114, 0, 0, 0.213, 0.206),
        ],
        black,
        10,
        axes,
        p,
        d.spine,
    )
    for c, r, w, j in [
        (titanium, 0.353, 0.036, 0.077),
        (cerulean, 0.291, 0.032, 0.115),
        (black, 0.243, 0.031, 0.136),
        (steel, 0.212, 0.033, 0.152),
        (sea, 0.151, 0.053, 0.163),
        (lead, 0.072, 0.04, 0.15),
    ]:
        halo(d.spine, c, p + X * j, (Y, Z), r, (w, 0.032), n=12 if d.low else 32, m=4 if d.low else 7, e=0.64)
    if not d.low:
        for k in range(14):
            a = k * pi / 7
            halo(
                d.spine,
                lead if k % 5 else d.tint,
                p + X * 0.139,
                (Y, Z * h),
                0.328,
                (0.056, 0.029),
                a + 0.03,
                0.344,
                n=4,
                m=6,
                e=0.498,
            )
            halo(
                d.light,
                blue if k % 4 else sun,
                p + X * 0.152,
                (Y, Z * h),
                0.264,
                (0.009, 0.015),
                a + 0.093,
                0.183,
                n=3,
                m=5,
                e=0.658,
            )
        for k in range(5):
            u = (k - 2) * 0.043
            w = 0.139 - k * 0.011
            pos = p + X * 0.197 + Z * h * u
            d.wire(lambda t: pos + Y * ((2 * t - 1) * w), titanium, 0.019, X, 4, 5)
            d.wire(
                lambda t: pos + Y * ((2 * t - 1) * w * 0.86) + X * 0.019, blue if k == 2 else black, 0.007, X, 4, 4, k == 2
            )
    tipshield = chine(
        d,
        [
            (-0.854, -0.21, 0.099, 0.162, 0.103),
            (-0.618, -0.136, 0.176, 0.214, 0.107),
            (-0.224, 0.014, 0.187, 0.189, 0.138),
            (0.106, 0.086, 0.216, 0.145, 0.12),
            (0.439, 0.012, 0.188, 0.142, 0.109),
            (0.716, -0.064, 0.127, 0.092, 0.082),
            (0.906, -0.199, 0.066, 0.062, 0.041),
        ],
        cerulean,
        18,
        (Y, X, Z * h),
        (5.086, 0.136, 1.531 * h),
        d.plate,
    )
    d.leaf(tipshield, white, 0.123, 0.891, -0.863, 1.238, 1.134, 0.964, 12, 6, 0.026, skew=-0.081)
    d.race(tipshield, 0.012, 0.375, 0.207, 0.782, 12, 1.183)
    d.run(tipshield, sun, 0.196, 0.684, -0.723, 0.033, 1.179, 12, True)
    # Long upper, short lower jaw. The cold vent closes the cut end.
    for j in (-1, 1):
        root = V((4.535, 0.196 + 0.584 * j, 1.228 * h))
        jaw = chine(
            d,
            [
                (-0.624, 0, 0.029, 0.282, 0.563),
                (-0.319, 0.092, 0.066, 0.235, 0.567),
                (0.09, 0.117, 0.019, 0.164, 0.539),
                (0.493, 0.048, -0.037, 0.143, 0.455),
                (0.721, -0.067, -0.134, 0.096, 0.336),
                (0.838, -0.161, -0.196, 0.029, 0.241),
            ],
            lead,
            19,
            (X * (1 if j == 1 else 0.817), Y * j, Z * h),
            root,
            d.plate,
        )
        d.leaf(
            jaw, white if j == 1 else steel, 0.093, 0.907, -1.036, 1.231, 1.132, 0.987, 17, 7, 0.016, skew=0.09, arch=0.053
        )
        d.louvres(jaw, 0.364, 0.777, -0.388, 0.491, 13, sea, 1.228, 1.169, skew=0.043)
        d.panes(jaw, -1.54, 0.193, 0.274, 0.886, 29, 1.05)
        d.run(jaw, blue, 0.442, 0.892, -1.132, 0.022, 1.137, 21, True)
    d.race(ram, -0.91, 0.113, 0.814, 0.966, 11, 1.121)

    if d.low:
        return
    for j in range(5):
        prow = V((5.406, 0.238 + 0.073 * (j - 2), 1.611 * h))
        d.wire(lambda t: prow + Z * (h * 0.082 * (t - 0.5)), steel if j == 2 else titanium, 0.022, Y, 3, 5)
        d.wire(
            lambda t: prow + Z * (h * 0.043 * (t - 0.5)) + X * 0.019, blue if j in (1, 3) else black, 0.007, Y, 3, 5, True
        )
    d.seams(ram, 0.893, 0.971, -0.273, 0.541, 5, 5, 1.133, 0.005, (lead, titanium, steel))
    for i in range(4):
        u = 0.426 + i * (0.749 - 0.459) / 3
        d.leaf(
            ram, lead, u, u + 0.019, 1.112, 2.202, 1.19, 0.98, 2, 12, 0.042, skew=-0.034, arch=0.051, rise=0.024, out=d.ribs
        )
    for i in range(2):
        d.wire(
            lambda t: ram.point(0.496 + 0.344 * t, -1.075 + i * 0.134, 1.146) + Y * (0.046 * sin(t * pi)),
            steel if i else titanium,
            0.027,
            Z,
            21,
        )
    for k in range(6):
        c = ram.point(0.131 + k * 0.042, 0.532, 1.09)
        mast(d.f, c, 0.146 + 0.028 * k, 0.346)


def icebreaker(f):
    d = Detail(f, (black, sea, titanium, lead, white, steel, sun, blue))
    tower(d)
    for h in (-1, 1):
        quarter(d, h)
        glacis(d, h)
