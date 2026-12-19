"""Four Inner Meridian dreadnoughts. Faceted ice shields, offset
pilothouses, exposed missile cells and a slotted parabolic resonator.
"""

from math import cos, pi, sin, tau

from citadelworks import sided
from streamform import Skin, V, X, Y, Z


def paraglass(d):
    (snowline, balance, inversion, dish)[d.revision](d)


def cells(d, c, side, lo, hi, a=1.39, b=1.993, count=8, level=1.179):
    """A run of armoured cell lids. Fasteners and heat vents lie
    on the same pressure surface, including on sloped end sections.
    """
    d.leaf(c, d.deep, lo, hi, *sided(side, a, b), level - 0.033, 0.987, 20, 6, skew=-0.021 * side)
    n = 4 if d.low else count
    dt = (hi - lo) / n
    for j in range(n):
        start = lo + dt * (j + 0.086)
        end = lo + dt * (j + 0.914)
        for y in range(1 if d.low else 2):
            u = a + (b - a) * (0.045 + 0.5 * y)
            v = b - 0.045 * (b - a) if d.low else u + (b - a) * 0.41
            d.leaf(
                c,
                d.slate if j % 3 else d.iron,
                start,
                end,
                *sided(side, u, v),
                level + 0.031,
                level - 0.046,
                4,
                4,
                0.089,
                skew=-0.008 * side,
            )
            if d.low:
                continue
            d.leaf(
                c,
                d.iron,
                start + 0.089 * dt,
                end - 0.143 * dt,
                *sided(side, u + 0.031, v - 0.031),
                level + 0.061,
                level + 0.021,
                2,
                2,
                0.072,
                skew=-0.007 * side,
            )
            d.run(
                c,
                d.warm if j % 4 else d.ice,
                start + 0.099 * dt,
                start + 0.309 * dt,
                (v + u) * 0.5 * side,
                0.013,
                level + 0.087,
                2,
                True,
            )


def snowline(d):
    """DN-74 雪线. Offset primary hull with a serrated lateral launch rail."""
    c = d.carapace(
        [
            (-4.317, 0.081, -0.073, 0.569, 0.544),
            (-3.679, 0.109, -0.078, 0.833, 0.727),
            (-2.751, 0.166, -0.093, 0.893, 0.814),
            (-1.468, 0.211, -0.097, 0.694, 0.562),
            (0.476, 0.343, -0.17, 0.698, 0.662),
            (2.016, 0.412, -0.32, 0.923, 0.704),
            (4.229, 0.578, -0.397, 0.81, 0.534),
            (4.904, 0.319, -0.41, 0.426, 0.399),
            (5.16, 0.146, -0.448, 0.127, 0.247),
        ],
        0.437,
        d.base,
        6,
        -0.061,
        split=0.841,
    )
    for h in (-1, 1):
        d.engine(-4.888, 0.116, 0.503 * h, 0.422, 2.19, drift=(0.219, -0.071 * h))
        d.engine(-4.469, -0.544, 0.448 * h, 0.29, 1.983, drift=(0.121, -0.027 * h))
    d.bridgehouse((1.826, 1.248, -0.412), 1.162, 0.616)
    d.locks(c, 0.206, 0.437, 4, 0.139, 0.071, 0.082, -1.467, level=1.113)
    cells(d, c, 1, 0.596, 0.881, 1.107, 1.747, 9)
    cells(d, c, -1, 0.598, 0.818, 1.209, 1.947, 6)
    # A tapering diagonal cross-keel carries the outboard launcher rail.
    d.neck((-2.743, 0.066, 0.341), (-2.103, -0.365, 1.286), 0.346, 0.251, d.iron)
    d.neck((0.812, 0.21, 0.152), (1.491, -0.397, 1.329), 0.235, 0.369, d.slate)
    d.neck((3.234, 0.377, -0.316), (3.124, -0.395, 0.998), 0.183, 0.271, d.pale)
    d.engine(-3.669, -0.349, 1.256, 0.274, 1.819, drift=(-0.152, 0.051))
    other = d.prow(
        [
            (-3.163, -0.376, 1.292, 0.18, 0.26),
            (-2.241, -0.474, 1.419, 0.388, 0.364),
            (0.397, -0.533, 1.398, 0.407, 0.318),
            (2.468, -0.524, 1.175, 0.559, 0.431),
            (3.733, -0.391, 1.144, 0.373, 0.283),
            (4.081, -0.276, 1.065, 0.149, 0.107),
        ],
        0.699,
        0.056,
        edge=d.pale,
        exponent=0.354,
    )
    cells(d, other, 1, 0.261, 0.676, 0.317, 1.63, 12, 1.257)
    d.prow(
        [
            (-2.811, -0.52, -0.398, 0.148, 0.253),
            (-1.624, -0.983, -0.444, 0.355, 0.443),
            (-0.229, -1.086, -0.329, 0.326, 0.362),
            (1.547, -0.919, -0.154, 0.236, 0.351),
            (3.837, -0.129, -0.142, 0.082, 0.111),
        ],
        0.399,
        -0.091,
        edge=d.slate,
        exponent=0.42,
    )
    d.neck((-0.522, -0.112, -0.406), (-0.436, -1.079, -0.448), 0.244)
    d.neck((2.281, 0.225, -0.47), (1.927, -0.856, -0.123), 0.193)
    d.cooling([(48, -2.988, 2.612, 0.366, 68), (126, -2.761, 2.079, 0.389, 75)])


def balance(d):
    """ND-74 天平. A compressed bridge deck spans two high shoulders."""
    low = d.carapace(
        [
            (-4.017, -0.084, 0, 0.656, 0.681),
            (-3.457, -0.183, 0, 0.864, 1.017),
            (-2.343, -0.291, 0, 0.77, 0.972),
            (-1.064, -0.426, 0, 0.693, 0.771),
            (0.526, -0.609, 0, 0.664, 0.698),
            (2.317, -0.724, 0, 0.544, 0.559),
            (3.594, -0.647, 0, 0.237, 0.248),
        ],
        0.526,
        d.iron,
        6,
        0.083,
        split=0.729,
    )
    d.engine(-4.942, 0.093, 0, 0.529, 2.42)
    for h in (-1, 1):
        d.engine(-4.719, -0.511, 0.693 * h, 0.379, 2.169, drift=(0.071, -0.098 * h))
        d.engine(-4.346, 0.337, 0.866 * h, 0.263, 2.024, drift=(-0.051, -0.161 * h))
        d.locks(low, 0.129, 0.352, 3, 0.188, 0.126, 0.084, h * 1.416, level=1.154)
        shoulder = d.prow(
            [
                (-1.396, -0.14, 0.49 * h, 0.463, 0.291),
                (-0.136, 0.113, 0.964 * h, 0.856, 0.433),
                (1.594, 0.297, 1.289 * h, 0.928, 0.663),
                (3.188, 0.372, 1.493 * h, 1.078, 0.664),
                (4.066, 0.226, 1.424 * h, 0.947, 0.529),
                (4.673, -0.111, 1.232 * h, 0.559, 0.322),
                (5.152, -0.466, 1.149 * h, 0.238, 0.186),
            ],
            0.309,
            -0.099,
            edge=d.base,
            exponent=0.416,
        )
        cells(d, shoulder, h, 0.348, 0.677, 1.186, 2.058, 11, 1.227)
        cells(d, shoulder, -h, 0.49, 0.801, 1.037, 2.097, 9, 1.215)
        d.neck((0.113, -0.807, 0.381 * h), (0.626, 0.425, 1.132 * h), 0.291, 0.264, d.slate)
        d.neck((2.322, -1.016, 0.326 * h), (2.825, -0.182, 1.632 * h), 0.304, 0.319, d.iron)
        d.neck((1.103, 0.74, 1.119 * h), (1.194, 1.423, 0.146 * h), 0.202, 0.289, d.pale)
        for j in range(4):
            d.wire(
                lambda t, h=h, j=j: V(
                    (0.91 + 1.521 * t, 0.131 * t - 0.913 - 0.049 * j, h * (0.576 + 0.426 * t + 0.466 * sin(pi * t)))
                ),
                d.lip,
                0.023,
                steps=21,
                sides=7,
                low=j == 1,
            )
    d.induction(1.044, 0.174, 0, 1.164, d.ice, depth=0.21, sections=14)
    d.bridgehouse((1.205, 1.371, 0), 1.348, 0.371)
    d.lens(3.661, -0.579, 0, 0.311, d.ion, 3)
    d.cooling([(35, -3.161, 2.265, 0.359, 71), (91, -3.286, 2.371, 0.387, 78), (144, -2.733, 2.299, 0.363, 60)])


def inversion(d):
    """XD-74 逆温层. Oblique layered hull with a fluted ceramic ice shield."""
    c = d.carapace(
        [
            (-4.261, 0.192, 0.119, 0.471, 0.479),
            (-3.44, 0.031, 0.073, 0.927, 0.886),
            (-2.731, -0.044, 0.062, 0.949, 1.034),
            (-1.762, -0.224, 0, 0.731, 0.933),
            (-0.163, -0.193, 0, 0.467, 0.792),
            (1.447, -0.263, 0, 0.391, 0.738),
            (2.456, -0.109, 0, 0.37, 0.678),
            (4.064, -0.381, 0, 0.313, 0.441),
            (5.056, -0.464, 0, 0.093, 0.214),
        ],
        0.571,
        d.slate,
        7,
        0.041,
        split=1.019,
    )
    d.engine(-4.853, 0.129, 0.261, 0.437, 2.467)
    d.engine(-4.688, 0.172, -0.508, 0.296, 2.298)
    for h in (-1, 1):
        d.engine(-4.339, -0.505, 0.537 * h, 0.322, 1.972, colour=d.slate)
        d.locks(c, 0.149, 0.315, 3, 0.141, 0.117, 0.094, h * pi / 2, level=1.108)
        d.prow(
            [
                (-0.82, -0.273, 0.608 * h, 0.149, 0.144),
                (0.217, -0.479, 1.136 * h, 0.282, 0.397),
                (1.205, -0.378, 1.468 * h, 0.319, 0.471),
                (3.559, -0.241, 1.634 * h, 0.22, 0.397),
                (4.583, -0.408, 1.209 * h, 0.121, 0.133),
                (4.915, -0.382, 0.992 * h, 0.041, 0.07),
            ],
            0.581,
            -0.063,
            edge=d.slate,
            exponent=0.403,
        )
        d.neck((0.818, -0.402, 0.409 * h), (1.703, -0.311, 1.461 * h), 0.194, 0.291)
    # Nest five arcing faces around a skewed spine. A raised head on
    # one end of each strip protects the observation slit below it.
    for j in range(5):
        x = -1.133 + j * 0.778
        offset = -0.73 + j * 0.111
        arch = 0.311 + j * 0.102
        slab = d.form(
            [
                (-1.793, 0.702, 0.761 + arch, 0.136, 0.126),
                (-1.022, 0.489, 0.919 + arch, 0.528, 0.244),
                (-0.151, 0.049, 1.147 + arch, 0.647, 0.331),
                (0.911, -0.319, 0.904 + arch, 0.479, 0.18),
                (1.551, -0.811, 0.066 + arch, 0.249, 0.186),
                (1.899, -1.196, -0.216, 0.081, 0.116),
            ],
            d.slate,
            0.568,
            (Z, X, Y),
            (x, -0.391, offset),
            24,
            22,
            d.shroud,
        )
        d.leaf(slab, d.base if j % 3 else d.pale, 0.039, 0.947, 0.037, 2.965, 1.133, 0.952, 22, 13, arch=0.054)
        d.run(slab, d.lip, 0.111, 0.867, 0.172, 0.067, 1.17, 21)
        d.leaf(slab, d.tint, 0.193, 0.244, 0.177, 2.001, 1.199, 1.07, 8, 9, skew=-0.09)
        d.panes(slab, 3.057, 0.11, 0.274, 0.782, 34, 1.128)
        d.louvres(slab, 0.497, 0.849, 0.224, 1.386, 14, d.iron, 1.268, 1.136, skew=0.057)
        d.neck((x, 0.699, offset), (x - 0.123, -0.117, 0.112), 0.187, ribs=6)
    d.bridgehouse((0.649, 1.186, -0.854), 1.151, 0.392)
    cells(d, c, 1, 0.546, 0.796, 0.927, 2.13, 11)
    d.cooling([(78, -3.216, 1.849, 0.373, 66), (127, -2.881, 2.147, 0.419, 77)])


def dish(d):
    """LC-74 抛物线. A sectional reflector with an emitter at its focus."""
    core = d.carapace(
        [
            (-4.392, 0, 0, 0.627, 0.648),
            (-3.508, 0.026, 0, 0.913, 0.997),
            (-2.385, 0.061, 0, 0.887, 0.986),
            (-1.329, 0.06, 0, 0.65, 0.779),
            (0.367, 0.016, 0, 0.561, 0.629),
            (1.379, 0, 0, 0.518, 0.523),
            (1.835, 0, 0, 0.364, 0.372),
        ],
        0.427,
        plates=7,
        skew=0.072,
    )
    for h in (-1, 1):
        for u in (-1, 1):
            d.engine(-4.945, h * 0.433, u * 0.448, 0.391, 2.234, drift=(0.03, -0.031 * u))
        d.bell(-4.277, 0.008, 1.002 * h, 0.157)
        d.neck((-3.923, 0.002, 1.008 * h), (-3.042, -0.112, 0.817 * h), 0.122)
        d.locks(core, 0.124, 0.382, 4, 0.141, 0.076, 0.12, h * 1.421, level=1.179)
        d.prow(
            [
                (-1.073, -0.236, 0.314 * h, 0.163, 0.287),
                (0.503, -0.602, 0.747 * h, 0.294, 0.221),
                (1.839, -0.84, 1.411 * h, 0.277, 0.203),
                (3.326, -0.839, 1.431 * h, 0.194, 0.23),
                (4.704, -0.632, 0.883 * h, 0.171, 0.124),
                (5.107, -0.528, 0.652 * h, 0.028, 0.039),
            ],
            0.421,
            0.074,
            edge=d.pale,
            exponent=0.416,
        )
        cells(d, core, h, 0.222, 0.552, 0.747, 1.086, 7)
    d.bridgehouse((-2.261, 0.941, 0), 1.119, 0.527)
    # True paraboloid x = vertex + radius²/(4f). The annulus is split
    # into cambered panels. The central hole exposes the gimballed feed.
    focal = 1.469
    vertex = 1.495
    power = 2.039
    for k in range(16):
        a = tau * (k + 0.0625) / 16
        b = tau * (k + 0.9375) / 16
        outer = power * (0.826 if k % 4 in (0, 3) else 1.054)

        def dishpoint(t, outer=outer):
            radius = 0.396 + (outer - 0.396) * t
            return X * (vertex + radius * radius / (4 * focal)), Y * radius, Z * radius

        skin = Skin(dishpoint, 1.0)
        # Increasing angle then radius points toward the main bus.
        # The warm face is the reverse side with a closed dark backing.
        skin.patch(
            d.shroud,
            d.slate if k % 2 else d.pale,
            0,
            1,
            a,
            b,
            4 if d.low else 14,
            3 if d.low else 6,
            1,
            0.947,
            0.026,
            rise=0,
        )
        if not d.low:
            for j in range(5):
                t = 0.193 + j * 0.157
                d.leaf(
                    skin,
                    d.lip if j != 3 else d.tint,
                    t,
                    t + 0.021,
                    a + 0.007,
                    b - 0.007,
                    1.029,
                    1,
                    2,
                    7,
                    rise=0,
                    out=d.grille,
                )
            d.seams(skin, 0.389, 0.861, a + 0.011, b - 0.014, 4, 3, 1.023, 0.006, (d.slate, d.iron, d.base))
        u = Y * cos(a) + Z * sin(a)
        d.wire(
            lambda t, outer=outer, u=u: dishpoint(t)[0] + u * (0.439 + t * (outer - 0.427)),
            d.ice,
            0.016,
            steps=13,
            sides=5,
            axis=Z,
            lit=True,
            low=True,
        )
        d.wire(
            lambda t, outer=outer, u=u: dishpoint(t)[0] + u * (0.399 + t * (outer - 0.4)) - X * 0.059,
            d.slate,
            0.037,
            steps=14,
            sides=6,
            axis=Z,
            low=k % 2 == 1,
        )
        if k % 4 == 1:
            d.neck(X * (vertex - 0.041) + u * 0.47, X * (vertex + 0.512) + u * (outer - 0.179), 0.095, ribs=5)
            d.neck(X * (vertex + 0.512) + u * (outer - 0.179), X * (vertex + focal) + u * 0.284, 0.082, ribs=5)
    d.induction(vertex - 0.282, 0, 0, 1.099, d.warm, depth=0.148, sections=18)
    d.boiler(
        [
            (1.409, 0, 0, 0.371, 0.371),
            (2.109, 0, 0, 0.244, 0.244),
            (2.656, 0, 0, 0.189, 0.189),
            (2.923, 0, 0, 0.271, 0.271),
        ],
        d.iron,
        0.904,
    )
    d.lens(vertex + focal, 0, 0, 0.313, d.ion, 4)
    d.cooling([(53, -3.107, 2.231, 0.361, 72), (104, -2.963, 2.129, 0.383, 82), (149, -2.765, 2.251, 0.328, 61)])
