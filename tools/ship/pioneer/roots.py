"""TT-53 群星根系. An open terrarium encircled by living decks.

The rim and spindle stay fixed. The terracing of the northern and
southern crowns is offset. Both turn slowly around the dorsal axis.
The two elevated viaducts carry the thrust around the whole assembly.
"""

from math import pi, sin, cos, tau
from streamform import X, Y, Z, V, halo, Skin
from lantern import mast
from arsenal import Detail

trench = 0x0B1A1C
kelp = 0x1D383B
spruce = 0x345C5D
jade = 0x5D9083
mist = 0xABBC9E
reed = 0xDFCE8D
porcelain = 0xE1DEC3
honey = 0xFFC571
pool = 0x7CFFDE
bud = 0x79D184
heart = V((0.153, -0.049, 0))


def flower(d):
    fine = not d.low

    def circle(c, r, w, h, dy=0, lit=False, sweep=(0, tau), n=84):
        return halo(
            d.light if lit else d.spine,
            c,
            heart + Y * dy,
            (X, Z),
            r,
            (w, h),
            *sweep,
            n if fine else max(2, n // 3),
            8 if fine else 5,
            0.658,
        )

    rim = circle(kelp, 1.397, 0.211, 0.338)
    circle(spruce, 1.218, 0.052, 0.218)
    circle(trench, 1.188, 0.042, 0.179)
    circle(spruce, 0.282, 0.068, 0.351)
    circle(trench, 0.212, 0.029, 0.258)
    circle(jade, 0.31, 0.026, 0.204)
    # Exposed spokes keep the throat open to the sky. The blades sweep
    # above and below these spokes with a separate envelope on each side.
    for i in range(6):
        a = tau * (i + 0.211) / 6
        u = X * cos(a) + Z * sin(a)
        v = X * -sin(a) + Z * cos(a)
        skin = d.form(
            [
                (0.264, 0, 0.012, 0.047, 0.046),
                (0.6, 0, -0.064, 0.036, 0.039),
                (1.013, 0, -0.027, 0.044, 0.063),
                (1.306, 0, 0.096, 0.067, 0.129),
            ],
            spruce,
            0.681,
            axes=(u, Y, v),
            origin=heart,
            n=9,
            m=8,
            out=d.spine,
        )
        d.run(skin, honey, 0.091, 0.871, 0.132, 0.14, 1.116, 8, True)
    for h in (-1, 1):
        circle(reed, 0.278, 0.059, 0.02, 0.354 * h, n=44)
        circle(pool, 0.22, 0.013, 0.018, 0.299 * h, True, n=44)
        circle(jade, 1.316, 0.116, 0.067, 0.331 * h)
        circle(pool, 1.214, 0.008, 0.014, 0.305 * h, True)
        if fine:
            circle(reed, 1.442, 0.023, 0.03, 0.351 * h)
            circle(spruce, 1.296, 0.044, 0.014, 0.392 * h)
            d.panes(rim, 1.228 * h, 0.126, 0.005, 0.995, 82, 1.076, (honey, pool))
            for i in range(30):
                a = i * tau / 30
                circle(mist if i % 5 == 1 else spruce, 1.367, 0.078, 0.029, h * 0.391, False, (a + 0.022, 0.141), 5)
                circle(honey if i % 3 else pool, 1.247, 0.012, 0.021, h * 0.379, True, (a + 0.01, 0.169), 5)
        with d.rotor("Canopy" if h == 1 else "Rootstock", heart, Y, 138 if h == 1 else -91):
            circle(kelp, 0.991, 0.046, 0.047, h * 0.233, n=60)
            circle(reed, 0.438, 0.024, 0.038, h * 0.231, n=48)
            circle(pool, 1.051, 0.014, 0.019, 0.23 * h, True, n=60)
            count = 8 if h == 1 else 5
            for j in range(count):
                a = tau * j / count

                def curve(t):
                    theta = a + h * (0.118 + 1.033 * t - 0.213 * sin(pi * t))
                    u = X * cos(theta) + Z * sin(theta)
                    v = X * -sin(theta) + Z * cos(theta)
                    width = 0.017 + (0.121 if h == 1 else 0.156) * sin(t * pi) ** 0.858
                    at = heart + u * (0.414 + 0.676 * t) + Y * (h * (0.216 + 0.056 * sin(t * pi)))
                    return at, v * width, Y * h * (0.019 + 0.056 * sin(pi * t))

                petal = Skin(curve, 0.73).body(d.spine, jade if j % 3 else mist, 14 if fine else 6, 10 if fine else 5)
                d.leaf(
                    petal,
                    bud if j % 2 else reed,
                    0.12,
                    0.945,
                    0.718,
                    2.406,
                    1.131,
                    0.922,
                    12,
                    4,
                    0.026,
                    taper=0.08,
                    out=d.spine,
                )
                d.run(petal, honey if j % 3 else pool, 0.163, 0.842, 1.683, 0.089, 1.201, 17, True, low=True)
                if fine:
                    for k in range(4):
                        u = 0.127 + k * 0.164
                        d.leaf(
                            petal,
                            spruce if k % 2 else kelp,
                            u,
                            u + 0.039,
                            0.066,
                            1.093,
                            1.189,
                            0.952,
                            3,
                            5,
                            0.026,
                            skew=0.086,
                            out=d.spine,
                        )
                    d.run(petal, pool, 0.37, 0.827, 0.344, 0.127, 1.137, 10, True)


def afterglow(d):
    stern = d.form(
        [
            (-4.646, 0.124, 0, 0.628, 0.617),
            (-4.187, 0.131, 0, 0.921, 0.912),
            (-3.218, 0.233, 0, 1.117, 1.106),
            (-2.536, 0.351, 0, 1.033, 1.186),
            (-1.813, 0.367, 0, 0.694, 0.809),
            (-1.39, 0.218, 0, 0.473, 0.706),
            (-1.133, 0.094, 0, 0.212, 0.414),
        ],
        kelp,
        0.82,
        n=29,
        m=28,
    )
    d.leaf(stern, jade, 0.044, 0.858, -1.284, 1.234, 1.109, 0.965, 21, 10, 0.021, taper=0.413, arch=0.119, rise=0.076)
    d.race(stern, 0, 0.313, 0.091, 0.829, 19, 1.194)
    d.leaf(stern, spruce, 0.065, 0.871, pi - 1.073, pi + 1.073, 1.08, 0.95, 24, 10, taper=0.276)
    d.louvres(stern, 0.108, 0.417, pi - 0.734, pi + 0.734, 15, jade, 1.159, 1.109, skew=-0.013)
    for h in (-1, 1):
        d.panes(stern, h * 1.62, 0.171, 0.127, 0.821, 55, 1.044)
        d.panes(stern, h * 2.317, 0.082, 0.061, 0.795, 44, 1.084)

        def cut(a, b):
            return sorted((a * h, b * h))

        d.leaf(stern, mist, 0.206, 0.776, *cut(0.563, 0.859), 1.191, 1.056, 19, 5, 0.024, skew=-h * 0.143)
        d.seams(stern, 0.215, 0.413, *cut(0.463, 1.121), 9, 6, 1.209, -h * 0.014, shade=(jade, mist, spruce, jade))
        d.run(stern, reed, 0.391, 0.88, h * 0.437, 0.009, 1.189, 17)
        d.run(stern, honey, 0.382, 0.814, h * 0.998, 0.016, 1.182, 17, True)
    for i in range(5):
        a = tau * i / 5
        d.bell(-4.909, 0.126 + 0.623 * cos(a), 0.623 * sin(a), 0.348, 2.584)
    d.bell(-5.024, 0.126, 0, 0.283, 2.44)
    for i in range(5):
        a = tau * (i + 0.5) / 5
        u = Y * cos(a) + Z * sin(a)
        v = Z * cos(a) - Y * sin(a)
        cuticle = d.form(
            [
                (-4.877, 0.619, 0, 0.096, 0.047),
                (-4.656, 0.794, 0, 0.182, 0.139),
                (-4.023, 0.911, 0, 0.226, 0.238),
                (-3.431, 1.021, 0, 0.181, 0.327),
                (-2.055, 1.131, 0, 0.085, 0.099),
            ],
            spruce,
            0.72,
            axes=(X, u, v),
            origin=Y * 0.126,
            n=18,
            m=12,
            out=d.motor,
        )
        d.leaf(cuticle, jade, 0.199, 0.893, -1.121, 1.173, 1.141, 0.95, 14, 6, 0.023, arch=0.063)
        d.louvres(cuticle, 0.253, 0.612, -0.621, 0.764, 10, kelp, 1.242, 1.177, skew=0.021)
        d.run(cuticle, reed, 0.119, 0.75, 1.17, 0.031, 1.194, 11)
    crown = d.form(
        [
            (-3.953, 1.003, 0, 0.125, 0.262),
            (-3.244, 1.328, 0.042, 0.47, 0.58),
            (-2.615, 1.524, 0.109, 0.52, 0.614),
            (-2.337, 1.51, 0.082, 0.44, 0.565),
            (-1.941, 1.347, 0.027, 0.364, 0.481),
            (-1.536, 1.221, 0, 0.163, 0.361),
            (-1.199, 1.1, 0, 0.019, 0.19),
        ],
        spruce,
        0.791,
        n=22,
        m=20,
        out=d.bridge,
    )
    d.leaf(crown, jade, 0.056, 0.849, -1.041, 0.967, 1.123, 0.943, 19, 8, 0.02, arch=0.114)
    d.louvres(crown, 0.103, 0.379, -0.743, 0.827, 13, spruce, 1.23, 1.155)
    for h in (-1, 1):
        d.panes(crown, h * 1.258, 0.136, 0.185, 0.927, 62, 1.074)
        d.panes(crown, h * 1.727, 0.091, 0.24, 0.836, 46, 1.078)
        d.run(crown, pool, 0.493, 0.873, h * 1.45, 0.023, 1.081, 18, True)
    d.louvres(crown, 0.691, 0.913, -0.598, 0.629, 9, kelp, 1.244, 1.128)
    d.command((-2.54, 1.984, 0.105), 0.821, 0.563)


def viaducts(d, h):
    axes = (X, Y, Z * h)
    rail = d.form(
        [
            (-4.143, -0.406, 1.257, 0.311, 0.346),
            (-3.687, -0.242, 1.323, 0.609, 0.589),
            (-2.652, 0.114, 1.389, 0.887, 0.656),
            (-1.983, 0.177, 1.578, 0.803, 0.617),
            (-1.041, 0.239, 1.878, 0.464, 0.435),
            (0.374, 0.105, 1.981, 0.439, 0.48),
            (1.379, -0.017, 1.716, 0.607, 0.492),
            (2.189, -0.079, 1.216, 0.934, 0.649),
            (3.269, -0.134, 0.901, 0.76, 0.563),
            (4.436, -0.147, 0.373, 0.353, 0.281),
            (4.877, -0.314, 0.276, 0.127, 0.104),
        ],
        kelp,
        0.818,
        axes=axes,
        n=54,
        m=24,
    )
    d.bell(-4.414, -0.416, 1.274 * h, 0.43, 2.329)
    d.leaf(
        rail, jade, 0.027, 0.932, -1.156, 1.25, 1.099, 0.981, 42, 9, 0.009, arch=0.051, skew=0.002, rise=0.059, taper=0.152
    )
    d.leaf(rail, jade, 0.026, 0.903, 1.986, 3.888, 1.146, 0.948, 44, 8, 0.014, arch=0.091, taper=0.21)
    d.panes(rail, 1.769, 0.118, 0.071, 0.923, 131, 1.041)
    d.panes(rail, -1.534, 0.165, 0.147, 0.739, 91, 1.043, (reed, pool))
    d.race(rail, 1.404, 0.178, 0.091, 0.683, 33, 1.064)
    d.run(rail, pool, 0.087, 0.779, 1.624, 0.005, 1.106, 42, True, low=True)
    d.run(rail, honey, 0.311, 0.67, 2.15, 0.012, 1.171, 36, True)
    d.run(rail, reed, 0.149, 0.759, 0.881, 0.015, 1.185, 33)
    d.panes(rail, 1.425, 0.151, 0.675, 0.869, 44, 1.073, (reed, pool))
    d.louvres(rail, 0.701, 0.777, 1.117, 1.28, 13, kelp, 1.17, 1.107, 0.036)
    d.louvres(rail, 0.023, 0.088, -1.326, -0.043, 12, spruce, 1.143, 1.08, -0.024)
    d.panes(rail, 2.251, 0.093, 0.187, 0.487, 56, 1.198)
    d.seams(rail, 0.368, 0.621, -0.677, 0.14, 13, 6, 1.199, 0.002, (spruce, jade, spruce, kelp))
    d.louvres(rail, 0.061, 0.222, 2.176, 2.921, 16, kelp, 1.211, 1.159, skew=0.034)
    d.seams(rail, 0.116, 0.407, -0.754, 0.462, 13, 7, 1.184, 0.011, (jade, jade, mist, spruce))
    d.seams(rail, 0.536, 0.793, 2.472, 3.274, 11, 6, 1.16, 0.009, (spruce, kelp, spruce, jade))
    d.leaf(
        rail, mist, 0.257, 0.743, 0.079, 0.674, 1.201, 1.032, 27, 4, 0.012, skew=0.015, arch=0.148, taper=0.543, curl=0.389
    )
    d.leaf(rail, d.tint, 0.282, 0.335, 0.194, 1.118, 1.227, 1.044, 7, 8, 0.024, skew=0.108, taper=0.348)
    d.leaf(rail, spruce, 0.52, 0.659, 2.362, 3.708, 1.21, 1.042, 9, 7, 0.034, skew=0.085, taper=0.348)
    for k in range(8):
        u = 0.306 + 0.047 * k
        d.leaf(
            rail,
            spruce if k % 3 else reed,
            u,
            u + 0.007,
            1.071,
            2.396,
            1.206,
            0.986,
            2,
            10,
            0.036,
            skew=0.031,
            arch=0.03,
            taper=0.089,
            out=d.ribs,
        )
    # A lower porch hangs on each side of the two front galleries.
    deck = d.form(
        [
            (1.102, -0.249, 1.746, 0.061, 0.132),
            (1.644, -0.472, 1.742, 0.161, 0.316),
            (2.067, -0.573, 1.592, 0.38, 0.537),
            (2.615, -0.646, 1.307, 0.367, 0.563),
            (3.156, -0.743, 1.034, 0.337, 0.486),
            (3.874, -0.623, 0.561, 0.202, 0.418),
            (4.187, -0.646, 0.482, 0.093, 0.212),
        ],
        trench,
        0.553,
        axes=axes,
        n=24,
        m=16,
        out=d.bays,
    )
    d.leaf(deck, mist, 0.141, 0.876, -0.698, 1.088, 1.183, 0.968, 21, 6, 0.02, skew=0.083)
    d.leaf(deck, spruce, 0.107, 0.847, 2.089, 3.341, 1.249, 0.97, 21, 6, 0.02, skew=-0.019)
    d.locks(deck, 0.246, 0.652, 3, 0.109, 0.084, 0.166, level=1.184)
    d.louvres(deck, 0.267, 0.609, 0.869, 1.196, 18, spruce, 1.237, 1.189, 0.021)
    d.run(deck, reed, 0.162, 0.68, 1.282, 0.016, 1.067, 21)
    for k in range(4):
        u = 0.246 + 0.406 * k / 3
        d.leaf(deck, kelp, u - 0.014, u + 0.014, 1.157, 2.144, 1.111, 0.94, 2, 8, 0.027, out=d.ribs)
        d.run(deck, pool, u - 0.003, u + 0.003, 1.523, 0.103, 1.132, 3, True)
    d.panes(deck, 1.993, 0.117, 0.19, 0.814, 41, 1.077)
    d.louvres(deck, 0.219, 0.67, 2.712, 3.427, 24, kelp, 1.341, 1.264, skew=-0.019)
    # A swept and twisted vane over each aft shoulder. The small veins
    # follow its roll all the way out to the antenna rail.
    sail = d.form(
        [
            (-0.16, 0.358, 1.347, 0.891, 0.277, -0.214),
            (0.128, 0.071, 1.448, 1.249, 0.399, -0.097),
            (0.579, 0.033, 1.674, 1.363, 0.414, 0.036),
            (0.997, -0.125, 1.938, 1.106, 0.328, 0.158),
            (1.475, -0.512, 2.16, 0.876, 0.191, 0.243),
            (1.728, -0.844, 2.269, 0.647, 0.137, 0.193),
            (2.021, -1.427, 2.326, 0.241, 0.078, 0.171),
            (2.198, -1.867, 2.197, 0.04, 0.032, 0.097),
        ],
        spruce,
        0.789,
        axes=(Y, X, h * Z),
        origin=(-2.512, 0.146, 0),
        n=24,
        m=22,
        out=d.fin,
    )
    d.leaf(
        sail, jade, 0.084, 0.936, 0.078, 2.467, 1.108, 0.947, 22, 10, 0.033, skew=-0.096, taper=0.256, arch=0.131, rise=0.052
    )
    d.leaf(sail, mist, 0.117, 0.897, -1.659, 0.158, 1.144, 0.964, 24, 7, 0.015, skew=0.089, arch=0.066)
    d.leaf(sail, d.tint, 0.503, 0.621, -0.22, 1.49, 1.193, 0.966, 8, 6, 0.027, skew=0.143, arch=0.045)
    d.louvres(sail, 0.247, 0.488, 1.481, 2.077, 11, kelp, 1.229, 1.157, skew=0.133)
    d.race(sail, 2.68, 0.199, 0.213, 0.853, 14, 1.061)
    d.panes(sail, 2.293, 0.103, 0.224, 0.824, 47, 1.171)
    d.run(sail, pool, 0.128, 0.78, 0.301, 0.024, 1.173, 26, True, low=True)
    d.run(sail, reed, 0.291, 0.949, 1.133, 0.017, 1.188, 22)
    d.panes(sail, 1.318, 0.085, 0.366, 0.886, 49, 1.159)
    d.louvres(sail, 0.353, 0.682, -1.481, -0.942, 17, spruce, 1.242, 1.184, skew=0.095)
    d.seams(sail, 0.548, 0.796, 1.584, 2.084, 7, 4, 1.179, 0.029, (jade, mist, spruce, jade))
    d.run(sail, honey, 0.544, 0.894, 2.153, 0.017, 1.186, 22, True)
    d.race(sail, -0.34, 0.148, 0.212, 0.76, 21, 1.174)
    for i in range(4):
        start = 0.399 + i * 0.111
        d.leaf(
            sail,
            reed if i == 1 else spruce,
            start,
            start + 0.017,
            0.23,
            1.132,
            1.229,
            0.971,
            2,
            6,
            0.036,
            skew=0.111,
            arch=0.072,
            taper=0.39,
            out=d.ribs,
        )
        d.leaf(
            sail,
            kelp,
            start - 0.072,
            start - 0.051,
            -1.072,
            -0.487,
            1.207,
            0.956,
            3,
            5,
            0.027,
            skew=-0.166,
            arch=0.031,
            taper=0.161,
            out=d.ribs,
        )
    if not d.low:
        for k in range(3):
            d.wire(
                lambda t: sail.point(0.184 + 0.708 * t, 0.371 + k * 0.162, 1.108) + Z * (h * 0.083 * sin(t * pi)),
                reed if k == 1 else spruce,
                0.018 if k == 2 else 0.012,
                Z,
                24,
            )
        for k in range(5):
            p = sail.point(0.33 + k * 0.068, 3.118, 1.068)
            mast(d.f, p, 0.191 + k * 0.041, 0.332)


def beak(d):
    bow = d.form(
        [
            (1.364, 0.064, 0, 0.403, 0.608),
            (1.99, 0.226, 0, 0.846, 1.031),
            (2.848, 0.241, 0, 1.127, 1.184),
            (3.499, 0.143, 0, 1.178, 1.141),
            (4.188, 0.006, 0, 0.899, 0.992),
            (4.69, -0.097, 0, 0.714, 0.74),
            (5.054, -0.216, 0, 0.451, 0.459),
            (5.269, -0.386, 0, 0.126, 0.217),
        ],
        kelp,
        0.924,
        n=33,
        m=30,
    )
    d.leaf(bow, jade, 0.052, 0.909, -1.022, 1.022, 1.101, 0.932, 33, 12, 0.014, arch=0.173, taper=0.114, rise=0.062)
    d.race(bow, 0, 0.122, 0.118, 0.928, 37, 1.17)
    d.leaf(bow, mist, 0.19, 0.934, 2.491, 3.793, 1.091, 0.984, 24, 7, 0.016, arch=0.127)
    d.louvres(bow, 0.442, 0.753, 2.744, 3.533, 17, kelp, 1.193, 1.114)
    for h in (-1, 1):

        def fold(a, b):
            return sorted((a * h, b * h))

        d.panes(bow, h * 1.349, 0.102, 0.311, 0.924, 71, 1.044, (pool, honey))
        d.louvres(bow, 0.644, 0.861, *fold(0.255, 0.713), 17, spruce, 1.177, 1.124, skew=-h * 0.067)
        d.panes(bow, h * 2.291, 0.119, 0.523, 0.979, 52, 1.161, (pool, reed))
        d.race(bow, h * 1.829, 0.169, 0.172, 0.968, 27, 1.049)
        d.run(bow, pool, 0.163, 0.944, h * 1.526, 0.008, 1.072, 28, True, low=True)
        d.seams(bow, 0.271, 0.67, *fold(0.31, 0.807), 19, 5, 1.19, -0.007 * h, (jade, mist, jade, jade))
        d.leaf(
            bow,
            mist,
            0.119,
            0.828,
            *fold(0.875, 1.283),
            1.181,
            0.937,
            24,
            5,
            0.021,
            skew=-0.107 * h,
            taper=0.208,
            arch=0.055,
        )
        d.leaf(
            bow,
            spruce,
            0.41,
            0.894,
            *fold(2.102, 2.678),
            1.103,
            0.926,
            21,
            5,
            0.021,
            skew=0.114 * h,
            taper=0.188,
            arch=0.043,
        )
        for i in range(7):
            u = 0.327 + 0.049 * i
            d.leaf(
                bow,
                reed if i in (1, 6) else spruce,
                u,
                u + 0.02,
                *fold(0.614, 1.482),
                1.228,
                0.982,
                3,
                9,
                0.04,
                skew=-0.146 * h,
                arch=0.078,
                rise=0.024,
                taper=0.37,
            )
            d.run(bow, honey, u + 0.021, u + 0.031, h * 1.158, 0.012, 1.261, 3, True)
        arm = d.form(
            [
                (-1.982, 0.774, 0.81, 0.098, 0.141),
                (-1.386, 1.124, 1.237, 0.196, 0.234),
                (-0.726, 1.186, 1.514, 0.221, 0.2),
                (0.729, 0.841, 1.662, 0.154, 0.126),
                (1.803, 0.824, 1.209, 0.223, 0.217),
                (2.871, 1.103, 0.722, 0.269, 0.271),
                (3.862, 0.847, 0.562, 0.127, 0.161),
                (4.416, 0.591, 0.469, 0.076, 0.079),
            ],
            spruce,
            0.827,
            axes=(X, Y, h * Z),
            n=38,
            m=16,
            out=d.ribs,
        )
        d.leaf(arm, mist, 0.034, 0.921, -1.181, 1.114, 1.164, 0.911, 32, 7, skew=0.043, arch=0.095, taper=0.14)
        d.run(arm, reed, 0.045, 0.861, 0.581, 0.022, 1.207, 34)
        d.louvres(arm, 0.551, 0.831, -0.116, 1.08, 17, jade, 1.247, 1.184, skew=-0.043)
        d.seams(arm, 0.341, 0.55, -0.761, 0.556, 9, 5, 1.189, 0.005, (mist, jade, mist, mist))
        d.panes(arm, 1.408, 0.142, 0.114, 0.881, 65, 1.077)
        d.run(arm, pool, 0.233, 0.832, 1.927, 0.031, 1.093, 31, True)
        d.louvres(arm, 0.125, 0.289, -0.377, 0.694, 10, spruce, 1.266, 1.19, 0.042)
        if not d.low:
            for j in range(4):
                u = 0.249 + j * 0.093
                pt = arm.point(u, pi, 0.931)
                direction = pt - heart
                ground = heart + V((direction.x, 0, direction.z)).normalized() * 1.493 + Y * 0.174
                d.wire(lambda t: pt.lerp(ground, t) + Z * (0.106 * h * sin(pi * t)), spruce, 0.053, X, 14, 7)
                d.wire(lambda t: pt.lerp(ground, t) + Z * (0.163 * h * sin(pi * t)), reed, 0.012, X, 14, 5)


def roots(f):
    d = Detail(f, (trench, kelp, spruce, jade, mist, reed, honey, pool))
    flower(d)
    afterglow(d)
    for h in (-1, 1):
        viaducts(d, h)
    beak(d)
