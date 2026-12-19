"""Shipyards of the drifting clans. Replaceable drive cassettes,
bridge cranes, open reaction trusses and oxide-coated hammerheads.
"""

from math import cos, pi, sin, tau

from citadelworks import sided
from streamform import V, X, Y, Z, halo


def hammerfall(d):
    (hammer, mountain, blackridge, harpoon)[d.revision](d)


def lattice(d, origin, end, k=0.28, m=8, axis=Y):
    """Lock two sets of curved longerons with triangular bracing."""
    p, q = V(origin), V(end)
    x = (q - p).normalized()
    z = x.cross(axis).normalized()
    y = z.cross(x)
    for i, sgn in enumerate((-1, 1)):
        for j, side in enumerate((-1, 1)):

            def rib(t, sgn=sgn, side=side):
                return p.lerp(q, t) + (y * sgn + z * side) * k * (1 - 0.11 * t + 0.08 * sin(pi * t))

            d.wire(rib, d.base if i == 1 else d.slate, (0.119 * k, 0.156 * k), z, steps=m, sides=8, low=True)
            if not d.low:
                a = 1 if i == j else -1
                d.wire(
                    lambda t, side=side: rib(t) + z * 0.107 * k * side,
                    d.warm if j else d.lip,
                    0.013,
                    z,
                    steps=m,
                    sides=5,
                    lit=j == 1,
                )
            if d.low:
                continue
            for n in range(m):
                turn = y * sgn if (n + i) % 2 == 1 else z * side
                u = (n + 1) / m
                d.frames.beam(
                    d.iron if j else d.lip,
                    rib(n / m),
                    rib(u) - turn * k * 2 * (1 - 0.11 * u + 0.08 * sin(pi * u)),
                    0.126 * k,
                )
                if not d.low:
                    d.frames.beam(d.slate, rib(n / m), rib(n / m) - turn * k * 1.965, 0.093 * k)
    d.wire(lambda t: p.lerp(q, t), d.deep, k * 0.651, axis=axis, steps=3, sides=10, low=True)
    if d.low:
        return
    for j in range(m // 2 + 1):
        a = 2 * j / m
        halo(
            d.frames,
            d.slate,
            p.lerp(q, a),
            (y, z),
            k * 0.846,
            (k * 0.17, 0.045),
            n=9 if d.low else 18,
            m=4,
            e=0.647,
        )


def hammer(d):
    """DN-32 天锤. Low rail, transverse head and a starboard ore-red bridge."""
    deck = d.carapace(
        [
            (-4.115, 0.061, 0, 0.537, 0.613),
            (-3.263, 0.101, 0, 0.899, 0.89),
            (-2.302, 0.042, -0.079, 0.944, 0.94),
            (-1.121, -0.138, -0.029, 0.713, 0.612),
            (0.204, -0.269, 0, 0.389, 0.501),
            (2.276, -0.23, 0, 0.36, 0.321),
            (3.824, -0.165, 0, 0.605, 0.434),
        ],
        0.454,
        plates=6,
        skew=0.031,
        split=0.792,
    )
    for y in (-0.392, 0.372):
        for side in (-1, 1):
            d.engine(-4.874 + y * 0.291, y, 0.43 * side, 0.389, 2.117, drift=(0.082, -0.16 * side))
    for h in (-1, 1):
        d.engine(-4.264, 0.059, 1.101 * h, 0.227, 1.765, drift=(0.118, -0.288 * h), colour=d.iron)
        d.locks(deck, 0.076, 0.267, 3, 0.171, 0.102, 0.121, h * 1.525, level=1.15)
        lattice(d, (-1.29, 0.116, h * 0.456), (3.537, 0.233, h * 1.259), 0.194, 12)
        # Replaceable hammer cheeks flank an inset capacitive face.
        d.prow(
            [
                (2.534, 0.331, h * 1.401, 0.155, 0.396),
                (3.124, 0.194, h * 1.593, 0.632, 0.547),
                (4.122, 0.079, h * 1.734, 0.779, 0.471),
                (4.784, -0.142, h * 1.743, 0.681, 0.316),
                (4.979, -0.414, h * 1.546, 0.225, 0.189),
            ],
            0.434,
            0.104,
            edge=d.base,
            exponent=0.401,
        )
        d.neck((2.925, 0.185, h * 1.294), (4.193, -0.848, h * 0.66), 0.241, paint=d.slate)
        for a in (-0.129, 0.257):
            d.lens(4.773, a, h * 1.17, 0.179, 0xFF8842, 2)
    head = d.form(
        [
            (-1.847, -0.137, 0, 0.468, 0.295),
            (-1.297, 0, 0, 0.838, 0.526),
            (-0.447, -0.013, 0.098, 0.967, 0.739),
            (0.094, 0.038, 0.193, 0.966, 0.69),
            (1.196, -0.009, 0.029, 0.759, 0.596),
            (1.943, -0.227, -0.072, 0.617, 0.323),
        ],
        d.iron,
        0.394,
        (Z, X, Y),
        (3.783, -0.077, 0),
        33,
        24,
    )
    for side in (-1, 1):
        d.leaf(head, d.slate, 0.057, 0.949, *sided(side, 0.194, 1.342), 1.076, 0.978, 29, 9, skew=-0.151 * side)
        d.leaf(head, d.base, 0.064, 0.914, *sided(side, 1.469, 2.839), 1.118, 0.967, 23, 11, skew=0.078 * side)
        d.louvres(head, 0.37, 0.64, *sided(side, 0.469, 1.197), 11, d.lip, 1.191, 1.091)
        d.run(head, d.ice, 0.231, 0.793, side * 1.375, 0.031, 1.077, 22, True, low=True)
    d.panes(head, 1.576, 0.077, 0.149, 0.696, 47, 1.168)
    d.lens(4.997, 0.109, 0, 0.463, d.ice, 3)
    d.bridgehouse((-2.471, 0.798, 0.603), 1.243, 0.734)
    lattice(d, (-2.118, 0.485, -0.129), (-2.762, 2.292, -0.663), 0.131, 6, axis=Z)
    d.neck((-3.42, 0.718, -0.68), (-2.742, 2.082, -0.681), 0.115)
    d.cooling([(54, -2.213, 2.282, 0.334, 72), (119, -2.481, 2.421, 0.388, 80)])


def mountain(d):
    """ND-32 沉山. Armoured upper citadel over a lowered assault deck."""
    main = d.carapace(
        [
            (-4.331, -0.246, 0, 0.594, 0.774),
            (-3.462, -0.392, 0, 0.728, 1.146),
            (-2.05, -0.453, 0, 0.861, 1.163),
            (-0.86, -0.395, 0, 0.645, 0.804),
            (0.82, -0.525, 0, 0.695, 0.694),
            (2.336, -0.81, 0, 0.702, 0.879),
            (4.157, -1.067, 0, 0.459, 0.746),
            (4.889, -1.12, 0, 0.159, 0.174),
        ],
        0.567,
        plates=5,
        skew=-0.048,
        split=1.007,
    )
    for h in (-1, 1):
        d.engine(-4.964, -0.395, 0.57 * h, 0.527, 2.61, drift=(-0.081, -0.096 * h))
        d.engine(-4.438, 0.509, 0.464 * h, 0.308, 2.44, drift=(0.169, -0.119 * h), colour=d.pale)
        d.engine(-4.484, -1.027, 0.308 * h, 0.246, 1.95, drift=(0.211, -0.066 * h))
        d.locks(main, 0.13, 0.31, 3, 0.211, 0.103, 0.183, h * pi / 2, level=1.156)
        lattice(d, (-2.814, 0.289, 0.663 * h), (-0.004, 1.829, 0.252 * h), 0.191, 9)
        lattice(d, (-1.964, 0.195, 0.763 * h), (1.788, 0.833, 0.874 * h), 0.177, 12)
        d.neck((0.551, -0.137, h * 0.337), (1.112, 1.569, h * 0.475), 0.303, ribs=8)
        d.prow(
            [
                (0.413, 0.447, h * 0.654, 0.312, 0.188),
                (1.13, 0.577, h * 0.83, 0.521, 0.333),
                (3.732, 0.443, h * 1.109, 0.545, 0.366),
                (4.246, -0.049, h * 0.913, 0.412, 0.308),
                (4.657, -0.491, h * 0.542, 0.064, 0.097),
            ],
            0.573,
            -0.081,
            edge=d.slate,
            exponent=0.409,
        )
        d.neck((3.54, 0.346, h * 1.057), (4.36, -1.113, h * 0.416), 0.181, ribs=7)
        for i in range(4):
            u = 2.496 - i * 0.261
            d.neck((u, 0.112, 0.776 * h), (u - 0.287, -0.509, 0.839 * h), 0.086, ribs=3)
    d.carapace(
        [
            (-0.621, 1.851, 0, 0.261, 0.218),
            (0.398, 1.663, 0, 0.514, 0.563),
            (1.525, 1.313, 0, 0.779, 0.761),
            (3.251, 0.911, 0, 0.681, 0.815),
            (4.567, 0.376, 0, 0.628, 0.514),
            (5.098, 0.233, 0, 0.309, 0.297),
        ],
        0.541,
        d.base,
        5,
        -0.094,
        detailed=False,
    )
    d.bridgehouse((0.683, 2.052, 0.014), 1.196, 0.593)
    d.lens(5.123, 0.219, 0, 0.277, d.warm)
    d.induction(1.446, 0.13, 0, 1.068, d.warm, depth=0.154, sections=14)
    for i in range(7):
        d.neck(
            (1.86 + 0.268 * i, 1.782 - 0.188 * i, -0.296),
            (2.511 + 0.227 * i, 1.573 - 0.082 * i, 0.196),
            0.072,
            paint=d.iron,
            ribs=3,
        )
    d.cooling([(78, -2.926, 2.563, 0.339, 76), (122, -2.691, 2.197, 0.384, 66)])


def blackridge(d):
    """XD-32 乌金脊. A serrated bow slung below a swept black dorsal spar."""
    s = d.carapace(
        [
            (-4.127, -0.092, 0.062, 0.661, 0.712),
            (-3.516, -0.179, 0, 0.923, 0.793),
            (-2.771, -0.211, 0, 0.946, 0.941),
            (-1.119, -0.325, 0, 0.659, 0.692),
            (0.52, -0.414, 0, 0.424, 0.417),
            (2.749, -0.672, 0, 0.418, 0.484),
            (3.435, -0.915, 0, 0.292, 0.292),
            (4.706, -1.206, 0, 0.034, 0.042),
        ],
        0.597,
        d.slate,
        7,
        -0.07,
    )
    d.engine(-5.118, -0.155, 0, 0.487, 2.547)
    d.engine(-4.694, -0.878, 0, 0.268, 2.139)
    for h in (-1, 1):
        d.engine(-4.609, 0.317, 0.558 * h, 0.363, 2.143, drift=(0.05, -0.141 * h))
        d.engine(-4.413, -0.491, 0.743 * h, 0.276, 1.913, drift=(-0.031, -0.084 * h), colour=d.base)
        d.locks(s, 0.163, 0.318, 2, 0.244, 0.099, 0.106, h * pi / 2, level=1.153)
        lattice(d, (-1.714, 0.122, 0.394 * h), (2.837, 0.598, 0.296 * h), 0.149, 11)
        d.prow(
            [
                (-2.481, 0.326, h * 0.5, 0.169, 0.178),
                (-1.447, 0.919, h * 0.417, 0.328, 0.209),
                (1.262, 1.417, h * 0.29, 0.502, 0.178),
                (2.716, 1.226, h * 0.28, 0.544, 0.191),
                (4.129, 0.759, h * 0.417, 0.179, 0.142),
                (4.618, 0.398, h * 0.491, 0.039, 0.029),
            ],
            0.366,
            -0.09,
            edge=d.base,
            exponent=0.628,
        )
        # Ratcheted opening along the leading edge. Each tooth is a
        # separate tapered load-bearing prism with a warm root contact.
        for k in range(7):
            v = -0.911 + k * 0.574
            yy = 0.919 + 0.391 * sin((v + 0.911) * 0.748)
            d.form(
                [
                    (v - 0.27, yy, h * 0.299, 0.181, 0.149),
                    (v, yy + 0.414, h * 0.434, 0.367, 0.11),
                    (v + 0.294, yy + 0.161, h * 0.501, 0.468, 0.119),
                    (v + 0.521, yy - 0.226, h * 0.771, 0.038, 0.037),
                ],
                d.base if k % 2 else d.slate,
                0.511,
                n=12,
                m=10,
                out=d.fin,
            )
            d.wire(
                lambda t, h=h, v=v, yy=yy: V(
                    (v - 0.132 + 0.469 * t, yy + 0.137 + 0.375 * sin(pi * t), h * (0.451 + 0.158 * t))
                ),
                d.warm,
                0.016,
                steps=12,
                lit=True,
            )
    d.bridgehouse((-0.297, 1.401, 0), 1.258, 0.897)
    d.neck((-1.089, 0.173, 0), (-0.281, 1.469, 0), 0.245, paint=d.slate)
    d.induction(1.067, 0.097, 0, 0.816, 0xF2A44B, depth=0.168, sections=16)
    d.induction(2.781, -0.121, 0, 0.689, 0xFFCA68, depth=0.131, sections=14)
    d.lens(2.902, -0.212, 0, 0.54, 0x7FE1FF)
    d.prow(
        [
            (-0.915, -0.533, 0, 0.118, 0.316),
            (0.568, -0.898, 0, 0.312, 0.536),
            (2.046, -1.144, 0, 0.282, 0.514),
            (3.482, -1.119, 0, 0.16, 0.381),
            (4.956, -0.384, 0, 0.056, 0.059),
        ],
        0.691,
        0.025,
        edge=d.slate,
    )
    d.cooling([(68, -2.538, 2.531, 0.392, 61), (111, -2.43, 2.256, 0.364, 78), (151, -2.203, 1.979, 0.321, 65)])


def harpoon(d):
    """LC-32 长矛. Two independent red service rails surround an open lance."""
    c = d.carapace(
        [
            (-4.477, -0.114, 0, 0.481, 0.389),
            (-3.846, 0.077, 0, 0.892, 0.697),
            (-2.934, 0.019, 0, 0.786, 0.769),
            (-1.885, 0.097, 0, 0.814, 0.626),
            (-0.497, 0.056, 0, 0.453, 0.469),
            (0.26, 0.011, 0, 0.325, 0.342),
        ],
        0.459,
        d.slate,
        6,
        0.026,
        split=0.726,
    )
    for h in (-1, 1):
        d.engine(-4.912, 0.383 * h, 0, 0.331, 2.082)
        d.engine(-4.726, 0.003, 0.809 * h, 0.309, 2.314, drift=(0.089, -0.19 * h))
        d.locks(c, 0.336, 0.615, 2, 0.179, 0.109, 0.12, h * 1.473, level=1.19)
        lattice(d, (-2.145, 0.176, 0.526 * h), (1.686, 0.753, 1.062 * h), 0.213, 10)
        lattice(d, (-1.519, -0.479, 0.231 * h), (2.552, -0.567, 0.713 * h), 0.179, 10)
        d.prow(
            [
                (-0.212, 0.713, h * 0.877, 0.092, 0.213),
                (1.347, 0.763, h * 1.057, 0.307, 0.244),
                (2.194, 0.894, h * 1.108, 0.213, 0.226),
                (3.968, 0.538, h * 0.794, 0.206, 0.131),
                (4.782, 0.124, h * 0.483, 0.059, 0.06),
            ],
            0.333,
            0.053,
            edge=d.base,
            exponent=0.44,
        )
        d.neck((1.418, 0.83, 1.017 * h), (1.944, -0.539, 0.568 * h), 0.142, ribs=8)
        d.neck((2.464, -0.572, 0.667 * h), (4.116, -0.182, 0.324 * h), 0.125, ribs=10)
        d.boiler(
            [
                (-1.511, -0.418, 0.469 * h, 0.113, 0.093),
                (-1.121, -0.755, 0.652 * h, 0.287, 0.312),
                (0.616, -0.827, 0.699 * h, 0.231, 0.237),
                (1.76, -0.698, 0.713 * h, 0.206, 0.137),
                (2.738, -0.559, 0.762 * h, 0.079, 0.068),
            ],
            d.base,
            0.841,
        )
    d.bridgehouse((-2.287, 0.852, -0.161), 1.234, 0.448)
    d.form(
        [
            (-0.301, 0, 0, 0.344, 0.344),
            (1.72, 0, 0, 0.194, 0.194),
            (4.484, 0, 0, 0.226, 0.226),
            (5.162, 0, 0, 0.137, 0.137),
        ],
        d.slate,
        0.815,
        n=34,
        m=20,
    )
    for j in range(9):
        x = 0.183 + 0.516 * j
        radius = 0.306 + 0.236 * (1 - j / 9)
        d.induction(x, 0, 0, radius, d.ice if j % 2 else d.ion, depth=0.055, sections=8)
    for j in range(6):
        a = j * tau / 6
        v = Y * cos(a) + Z * sin(a)
        d.wire(
            lambda t, v=v: v * (0.539 - 0.219 * t) + X * (0.164 + t * 4.392),
            d.lip,
            0.024,
            axis=v,
            steps=14,
            sides=8,
            low=True,
        )
    d.lens(5.179, 0, 0, 0.154, d.warm)
    d.cooling([(52, -3.321, 2.237, 0.298, 73), (131, -2.751, 2.218, 0.347, 82)])
