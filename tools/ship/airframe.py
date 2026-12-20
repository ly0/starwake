"""Tern programme. Twenty original airframes for the patrol and fleet squadrons.

X points along the flight path. The sockets of the two variable thrusters
match the formation renderer. The longitudinal rolled skins, airfoil spars
and fairing seams are physical assemblies in the market inspector too.
"""

import math as m
from bench_module import (
    silver,
    layer,
    mat,
    carbon,
    steel,
    amber,
    brass,
    ice,
    mint,
    navy,
    garnet,
    lead,
    pearl,
    orange,
    jade,
)
from harbor_foundry import Batch

graphite = mat("Engine tar", (0.013, 0.019, 0.028), 0.47, 0.35)
ivory = mat("Bone glaze", (0.55, 0.492, 0.39), 0.38, 0.3)
rain = mat("Atlantic satin", (0.036, 0.135, 0.184), 0.58, 0.27)
reed = mat("Reed metal", (0.27, 0.324, 0.263), 0.62, 0.31)
blue = mat("Ocean white", (0.348, 0.423, 0.549), 0.53, 0.227)
red = mat("Heat shield", (0.278, 0.05, 0.021), 0.66, 0.325)
canopy = mat("Smoked quartz", (0.014, 0.064, 0.11), 0.82, 0.114)
gold = mat("Polariser", (0.45, 0.199, 0.038), 0.77, 0.109)
night = mat("Abyss", (0.005, 0.01, 0.023), 0.36, 0.194)
beacon = mat("Port", (0.964, 0.044, 0.021), 0.17, 0.16, 3.3)
bloom = mat("Pilot blue", (0.33, 0.703, 1), 0.15, 0.211, 4.1)
lilac = mat("Signal", (0.46, 0.149, 0.985), 0.13, 0.128, 3.0)

# Plan, nose, half-beam, half-height, paint, stripe, light, canopy station.
# A plane in the same mission family may have a different centrebody,
# cranked wing and payload. Keep aft fittings interchangeable for service.
plans = {
    6713: ("crane", 1.55, 0.502, 0.282, ivory, navy, ice, 0.52),
    6714: ("bat", 1.12, 0.568, 0.291, red, ivory, amber, 0.22),
    6715: ("gull", 1.68, 0.411, 0.252, blue, garnet, bloom, 0.66),
    6716: ("kite", 1.27, 0.503, 0.253, reed, orange, mint, 0.32),
    6721: ("swift", 1.69, 0.485, 0.265, blue, orange, bloom, 0.42),
    6722: ("mantle", 1.312, 0.61, 0.32, ivory, red, amber, 0.51),
    6723: ("heron", 1.802, 0.412, 0.227, rain, pearl, mint, 0.63),
    6724: ("harrier", 1.415, 0.50, 0.316, carbon, brass, lilac, 0.48),
    6747: ("leaf", 1.416, 0.348, 0.213, reed, pearl, mint, 0.39),
    6748: ("lance", 1.804, 0.306, 0.185, ivory, brass, ice, 0.74),
    6749: ("foil", 1.422, 0.348, 0.213, navy, orange, bloom, 0.57),
    6750: ("ray", 1.262, 0.415, 0.197, red, blue, amber, 0.25),
    6751: ("gale", 1.672, 0.319, 0.174, pearl, rain, ice, 0.55),
    6755: ("spur", 1.698, 0.325, 0.205, navy, ivory, lilac, 0.61),
    6756: ("scout", 1.51, 0.308, 0.198, blue, red, ice, 0.66),
    6757: ("raptor", 1.13, 0.46, 0.211, reed, orange, amber, 0.32),
    6758: ("sail", 1.45, 0.336, 0.209, ivory, jade, mint, 0.59),
    6759: ("finch", 1.61, 0.31, 0.19, garnet, pearl, bloom, 0.47),
    6787: ("tide", 1.177, 0.52, 0.295, rain, ivory, mint, 0.22),
    6791: ("halo", 1.334, 0.577, 0.30, blue, brass, ice, 0.62),
}
# Span along the right semi-wing, leading and trailing edge, rise.
# Mirror the working surfaces, not the ports or formation lamps.
outlines = {
    "crane": [
        (0.29, 0.76, -0.99, 0),
        (0.83, 0.59, -0.59, 0.07),
        (1.65, -0.47, -0.89, 0.02),
    ],
    "bat": [
        (0.28, 0.81, -1.0, 0),
        (0.81, 0.46, -1.02, -0.04),
        (1.36, -0.18, -0.435, 0.04),
        (1.49, -0.263, -0.373, 0.098),
    ],
    "gull": [
        (0.24, 0.53, -0.77, 0),
        (0.71, 0.488, -0.427, 0.14),
        (1.68, 0.115, -0.114, -0.112),
    ],
    "kite": [
        (0.26, 0.854, -1.0, 0),
        (0.91, 0.181, -0.57, 0.02),
        (1.38, -0.56, -0.985, 0.134),
    ],
    "swift": [
        (0.30, 1.097, -1.04, 0.02),
        (0.853, 0.384, -0.78, 0.064),
        (1.456, -0.19, -0.68, -0.048),
        (1.576, -0.56, -0.83, -0.06),
    ],
    "mantle": [
        (0.246, 0.902, -1.02, 0),
        (0.938, 0.63, -0.779, -0.01),
        (1.216, 0.184, -0.511, -0.079),
        (1.28, -0.047, -0.362, -0.153),
    ],
    "heron": [
        (0.31, 0.47, -0.98, 0),
        (0.913, 0.045, -0.735, -0.059),
        (1.52, 0.314, 0.015, -0.033),
        (1.745, 0.44, 0.26, 0.035),
    ],
    "harrier": [
        (0.25, 0.821, -0.97, 0),
        (0.72, 0.62, -0.324, 0.05),
        (1.226, 0.294, -0.51, 0.09),
        (1.39, 0.012, -0.625, 0.088),
    ],
    "leaf": [
        (0.23, 0.802, -0.83, 0),
        (0.831, 0.134, -0.397, 0.018),
        (1.245, -0.06, -0.39, 0.156),
    ],
    "lance": [
        (0.221, 0.469, -0.952, 0),
        (0.76, -0.186, -0.82, -0.04),
        (1.18, -0.54, -1.27, -0.113),
    ],
    "foil": [
        (0.235, 0.52, -0.755, 0),
        (0.818, 0.263, -0.355, 0.1),
        (1.453, 0.394, 0.187, 0.003),
    ],
    "ray": [
        (0.248, 0.861, -1.0, 0),
        (0.88, 0.416, -0.413, -0.099),
        (1.244, -0.01, -0.39, -0.099),
        (1.336, -0.32, -0.485, -0.053),
    ],
    "gale": [
        (0.219, 0.865, -0.979, 0),
        (0.662, 0.179, -0.772, 0),
        (1.19, -0.454, -0.934, 0.088),
        (1.38, -0.927, -1.12, 0.187),
    ],
    "spur": [
        (0.245, 0.54, -0.67, 0),
        (0.79, 0.126, -0.201, -0.022),
        (1.1, 0.63, 0.34, -0.084),
    ],
    "scout": [
        (0.21, 0.58, -1.0, 0),
        (0.75, -0.138, -0.66, 0.106),
        (1.312, -0.183, -0.41, 0.155),
    ],
    "raptor": [
        (0.262, 0.61, -1.135, 0),
        (0.958, 0.21, -0.86, -0.039),
        (1.238, 0.03, -0.309, -0.149),
    ],
    "sail": [
        (0.236, 0.871, -1.0, 0),
        (0.774, 0.371, -0.431, -0.066),
        (1.47, -0.255, -0.533, -0.045),
    ],
    "finch": [
        (0.207, 0.663, -0.961, 0),
        (0.843, -0.134, -0.48, 0.105),
        (1.13, 0.136, -0.141, 0.16),
    ],
    "tide": [
        (0.334, 0.574, -0.853, 0.033),
        (0.93, 0.051, -0.86, 0.27),
        (1.287, -0.12, -0.694, 0.293),
    ],
    "halo": [
        (0.261, 0.966, -1.156, -0.032),
        (0.814, 0.63, -0.775, 0.041),
        (1.28, 0.264, -0.519, 0.003),
        (1.559, -0.111, -0.381, -0.008),
    ],
}


def rings(c, count):
    return [
        (1 if m.cos(t) >= 0 else -1) * abs(m.cos(t)) ** c
        for t in (2 * m.pi * i / count for i in range(count))
    ]


class Cluster(Batch):
    def __init__(self, title, pull):
        self.buffers = {}
        self.title = title
        layer(title, pull)

    def surface(self, paint, loops):
        k = len(loops[0])
        v = [p for row in loops for p in row]
        strips = []
        for j in range(len(loops) - 1):
            for i in range(k):
                a = j * k + i
                b = j * k + (i + 1) % k
                strips.append((a, b, b + k, a + k))
        strips.extend((tuple(reversed(range(k))), tuple(range(len(v) - k, len(v)))))
        self.push(paint, v, strips)

    def skin(self, paint, stations, y=0, c=0.74, n=12):
        # Closed cross sections perpendicular to the fuselage, including inlets.
        s = rings(c, n)
        self.surface(
            paint,
            [
                [(x, y + w * s[i], z + h * s[(i - n // 4) % n]) for i in range(n)]
                for x, w, h, z in stations
            ],
        )

    def tube(self, x, length, y, z, r, paint, n=12, tip=1.0):
        self.skin(paint, [(x, r, r, z), (x + length, r * tip, r * tip, z)], y, 1.0, n)

    def blister(self, x, y, z, sx, sy, sz, paint):
        self.skin(
            paint,
            [
                (x + sx * t, sy * w, sz * w, z + sz * b)
                for t, w, b in [
                    (-1, 0.29, -0.18),
                    (-0.74, 0.884, 0.04),
                    (-0.19, 1.0, 0),
                    (0.161, 0.928, -0.056),
                    (0.754, 0.576, -0.148),
                    (1, 0.18, -0.143),
                ]
            ],
            y,
            0.84,
        )

    def foil(self, paint, row0, row1, side, start, end, low, high, shape=0.035, bank=0):
        # A rounded leading bevel and a sharp trailing bevel meet the underside.
        # The two airfoil profiles share the same chord fractions. Linear panel
        # edges cut the actual cambered surface, so seams close at grazing angles.
        loops = []
        for t in [start, end]:
            y, x0, x1, z = [a + (b - a) * t for a, b in zip(row0, row1)]
            size = x0 - x1
            h = shape * (0.56 + 0.44 * min(1, size))
            contour = []
            for u, j in [
                (0, 0.3),
                (0.032, 0.86),
                (0.213, 1),
                (0.81, 0.74),
                (0.982, 0.467),
                (1, -0.089),
                (0.833, -0.36),
                (0.18, -0.55),
                (0.042, -0.42),
            ]:
                f = low + (high - low) * u
                x = x0 - f * size
                alt = z + h * (j + 0.77 * (1.0 - (2 * f - 1) ** 2))
                contour.append(
                    (
                        x,
                        side * (y * m.cos(bank) - alt * m.sin(bank)),
                        alt * m.cos(bank) + y * m.sin(bank),
                    )
                )
            loops.append(contour if side < 0 else list(reversed(contour)))
        self.surface(paint, loops)

    def tail(self, side, y, line, paint, slope=0.35):
        loops = []
        for x, aft, z, t in line:
            v = (y + z * slope) * side
            loops.append(
                [
                    (aft, v - t, z),
                    (x - 0.046, v - t * 0.73, z),
                    (x, v, z),
                    (x - 0.046, v + t * 0.73, z),
                    (aft, v + t, z),
                    (aft - 0.025, v, z),
                ]
            )
        self.surface(paint, loops)


def wing(g, side, kind, base, stripe, light, heavy):
    line = outlines[kind]
    thick = 0.058 if heavy else 0.038
    for j, (a, b) in enumerate(zip(line, line[1:])):
        span = b[0] - a[0]
        g.foil(carbon, a, b, side, 0, 1, 0, 1, thick)
        g.foil(steel, a, b, side, 0.005, 0.995, -0.018, 0.036, thick * 1.25)
        g.foil(base, a, b, side, 0.006, 0.994, 0.037, 0.673, thick * 1.196)
        g.foil(lead, a, b, side, 0.03, 0.965, 0.686, 0.938, thick * 1.16)
        g.foil(
            blue if base != blue else steel,
            a,
            b,
            side,
            0.061,
            0.714,
            0.719,
            0.905,
            thick * 1.29,
        )
        if span > 0.325:
            g.foil(stripe, a, b, side, 0.737, 0.861, 0.035, 0.677, thick * 1.28)
            g.foil(stripe, a, b, side, 0.886, 0.921, 0.035, 0.68, thick * 1.325)
            for t in [0.12, 0.37, 0.58, 0.696]:
                g.foil(steel, a, b, side, t, t + 0.015, 0.7, 0.96, thick * 1.42)
            for d in range(5):
                g.foil(
                    graphite,
                    a,
                    b,
                    side,
                    0.193 + d * 0.056,
                    0.227 + d * 0.056,
                    0.375,
                    0.623,
                    thick * 1.332,
                )
            g.foil(pearl, a, b, side, 0.63, 0.707, 0.138, 0.258, thick * 1.353)
        if j == len(line) - 2:
            g.foil(stripe, a, b, side, 0.946, 1.01, 0.018, 0.962, thick * 1.328)
            g.foil(
                beacon if side > 0 else mint,
                a,
                b,
                side,
                0.97,
                1.02,
                0.051,
                0.171,
                thick * 1.535,
            )
    y, x, aft, z = line[-1]
    mid = (x + aft) * 0.5
    if kind in {
        "crane",
        "scout",
        "lance",
        "gale",
        "kite",
        "ray",
        "finch",
        "leaf",
        "heron",
        "sail",
    }:
        # A tip stores a countermeasure pack in some airframes.
        g.skin(
            steel,
            [
                (mid - 0.285, 0.022, 0.026, z),
                (mid - 0.16, 0.045, 0.054, z),
                (mid + 0.16, 0.048, 0.046, z),
                (mid + 0.27, 0.016, 0.021, z),
            ],
            y * side,
            0.71,
            8,
        )
        g.tube(mid + 0.244, 0.034, side * y, z, 0.02, light, 8)
        if kind in {"kite", "gale", "finch", "sail"}:
            g.tail(
                side,
                y,
                [
                    (mid + 0.127, mid - 0.157, z, 0.025),
                    (mid - 0.064, mid - 0.234, z + 0.187, 0.011),
                ],
                base,
                0.225,
            )


def propulsion(side):
    y = side * 0.179
    g = Cluster(
        ("左" if side == 1 else "右") + "舷 · 双级加力室", (-0.912, 0.218 * side, -0.14)
    )
    for x, length, r, c, tip in [
        (-1.194, 0.668, 0.162, carbon, 0.96),
        (-1.272, 0.153, 0.134, lead, 1.14),
        (-1.34, 0.15, 0.122, steel, 0.93),
        (-1.35, 0.023, 0.118, blue, 1.034),
        (-1.351, 0.006, 0.105, graphite, 1.0),
        (-1.352, 0.005, 0.087, ice, 1.0),
        (-1.353, 0.002, 0.064, bloom, 1.0),
    ]:
        g.tube(x, length, y, 0, r, c, 16, tip)
    for i in range(12):
        cos, sin = m.cos(i * m.tau / 12), m.sin(i * m.tau / 12)
        g.beam(
            (-1.338, y + 0.125 * cos, 0.125 * sin),
            (-1.222, y + 0.138 * cos, 0.138 * sin),
            0.02,
            0.012,
            graphite,
        )
    for i in range(4):
        g.tube(
            -1.112 + i * 0.069,
            0.036,
            y,
            0,
            0.174,
            steel if i != 1 else brass,
            16,
            0.939,
        )
    g.commit()


def centerbody(kind, nose, width, h, base, stripe, light, cp, heavy):
    g = Cluster("中央承力体", (0, 0, -0.26))
    tip = 0.124 if kind in {"mantle", "raptor", "tide", "crane", "halo"} else 0.047
    g.skin(
        carbon,
        [
            (-1.136, 0.299, 0.107, 0),
            (-0.973, 0.377, h * 0.716, 0.005),
            (-0.74, width * 0.97, h * 0.824, 0.005),
            (-0.296, width, h, 0),
            (0.144, width * 0.949, h * 0.919, 0.0),
            (0.659 * nose, width * 0.513, h * 0.611, -0.034),
            (nose - 0.14, tip + 0.037, 0.084, -0.075),
            (nose, tip, 0.043, -0.075),
        ],
        c=0.625,
    )
    for s in (1, -1):
        near = width * 0.726
        g.skin(
            lead,
            [
                (-1.087, 0.038, 0.042, -0.048),
                (-0.81, 0.116, 0.138, -0.004),
                (-0.352, 0.128, 0.145, 0.012),
                (0.14, 0.103, 0.111, 0.009),
                (0.312, 0.018, 0.064, -0.035),
            ],
            near * s,
            c=0.556,
            n=8,
        )
        # Service gills and fuel line.
        g.beam(
            (-0.998, s * (near + 0.094), -0.071),
            (0.061, s * (near + 0.108), -0.094),
            0.022,
            0.027,
            brass,
        )
        for j in range(7):
            x = -0.691 + j * 0.061
            g.beam(
                (x, s * (near + 0.09), -0.116),
                (x + 0.034, s * (near + 0.128), -0.028),
                0.023,
                0.021,
                steel,
            )
        g.tube(
            0.852 * nose, 0.163 * nose, s * tip * 0.52, -0.072, 0.019, graphite, 8, 0.95
        )
        g.tube(1.006 * nose, 0.018, s * tip * 0.52, -0.072, 0.015, light, 8)
    g.commit()
    g = Cluster("隔热背壳", (-0.12, 0, 0.546))
    g.skin(
        base,
        [
            (-1.131, 0.249, 0.047, 0.122),
            (-0.848, 0.303, h * 0.267, h * 0.69),
            (-0.451, width * 0.85, h * 0.352, h * 0.74),
            (-0.158, width * 0.817, h * 0.318, h * 0.824),
            (0.239, width * 0.66, h * 0.381, h * 0.681),
            (0.698 * nose, width * 0.414, h * 0.313, h * 0.351),
            (nose - 0.02, tip, 0.048, -0.048),
        ],
        c=0.644,
    )
    for s in (1, -1):
        g.skin(
            stripe,
            [
                (-1.096, 0.027, 0.022, 0.141),
                (-0.818, 0.056, 0.043, h * 0.808),
                (-0.448, 0.044, 0.038, h),
                (-0.163, 0.027, 0.026, h * 1.048),
            ],
            s * 0.174,
            0.822,
            8,
        )
        g.skin(
            lead,
            [
                (-1.128, 0.088, 0.046, 0.1),
                (-0.731, 0.139, 0.097, h * 0.65),
                (-0.413, 0.08, 0.049, h * 0.846),
                (-0.287, 0.024, 0.028, h * 0.784),
            ],
            s * 0.236,
            0.683,
            8,
        )
        for j in range(5):
            x = -0.829 + 0.059 * j
            g.beam(
                (x, s * 0.19, h * 0.623 + 0.09),
                (x + 0.037, s * 0.301, h * 0.639 + 0.077),
                0.024,
                0.026,
                graphite,
            )
        g.tube(-1.139, 0.092, s * 0.221, 0.092, 0.049, light, 8, 0.81)
    g.skin(
        graphite,
        [
            (-0.844, 0.149, 0.028, 0.203),
            (-0.648, 0.164, 0.056, h * 0.86),
            (-0.151, 0.092, 0.037, h * 1.075),
        ],
        0,
        0.554,
        8,
    )
    for i in range(9):
        x = -0.723 + i * 0.046
        g.beam(
            (x, -0.087, h * 0.946 + i * 0.006),
            (x, 0.087, h * 0.946 + i * 0.006),
            0.025,
            0.031,
            steel,
        )
    for side in (-1, 1):
        etch = Engrave(g, side)
        etch.hatch(-0.347, width * 0.482, 0.258, 0.126)
        etch.ink((-0.087, 0.104), (-0.116, 0.51), 0.013)
        etch.ink((-0.876, 0.095), (-0.216, 0.122), 0.018)
        etch.ink((-0.976, 0.063), (-0.939, 0.33), 0.014)
    g.commit()

    g = Cluster("前缘 · 座舱与光电头", (0.631, 0, 0.227))
    if kind in probes:
        guidance(g, kind, nose, width, h, base, stripe, light, cp)
        g.commit()
        return
    deck = 0.824 * h
    wide = 0.176 if heavy else 0.132
    g.blister(cp, 0, deck, 0.559, wide + 0.078, 0.149, graphite)
    g.blister(
        cp + 0.035,
        0,
        deck + 0.039,
        0.509,
        wide + 0.051,
        0.153,
        blue if base != blue else base,
    )
    g.blister(cp + 0.046, 0, deck + 0.093, 0.363, wide, 0.164, canopy)
    for k in (-0.04, 0.116):
        x = cp + k
        g.beam(
            (x - 0.069, -wide * 0.96, deck + 0.145),
            (x - 0.036, -wide * 0.67, deck + 0.211),
            0.017,
            0.016,
            steel,
        )
        g.beam(
            (x - 0.036, -wide * 0.67, deck + 0.211),
            (x, -0.045, deck + 0.26),
            0.017,
            0.013,
            lead,
        )
        g.beam((x, -0.045, deck + 0.26), (x, 0.045, deck + 0.26), 0.016, 0.011, lead)
        g.beam(
            (x, 0.045, deck + 0.26),
            (x - 0.036, wide * 0.67, deck + 0.211),
            0.017,
            0.013,
            lead,
        )
        g.beam(
            (x - 0.036, wide * 0.67, deck + 0.211),
            (x - 0.069, wide * 0.96, deck + 0.145),
            0.017,
            0.016,
            steel,
        )
    g.blister(cp - 0.35, 0, deck + 0.066, 0.222, wide * 0.924, 0.097, base)
    for s in (-1, 1):
        g.beam(
            (cp + 0.142, s * (wide + 0.029), deck + 0.091),
            (cp + 0.346, s * (wide - 0.016), deck + 0.064),
            0.024,
            0.018,
            stripe,
        )
        g.beam(
            (cp - 0.319, s * (wide + 0.024), deck + 0.117),
            (cp - 0.203, s * (wide + 0.033), deck + 0.126),
            0.011,
            0.013,
            light,
        )
    g.skin(
        base,
        [
            (0.50 * nose, 0.23, 0.052, h * 0.413),
            (0.77 * nose, 0.191, 0.063, 0.056),
            (nose - 0.06, tip + 0.023, 0.046, -0.033),
        ],
        0,
        0.582,
        8,
    )
    g.skin(
        stripe,
        [
            (0.662 * nose, 0.034, 0.019, h * 0.514),
            (0.816 * nose, 0.071, 0.019, 0.084),
            (nose - 0.081, 0.03, 0.014, 0.001),
        ],
        0,
        0.585,
        8,
    )
    g.tube(nose - 0.149, 0.145, 0, -0.087, tip * 0.82, lead, 12, 0.612)
    g.tube(nose - 0.012, 0.024, 0, -0.087, tip * 0.624, gold, 12, 0.797)
    for s in (1, -1):
        etch = Engrave(g, s)
        etch.ink((nose * 0.726, 0.082), (nose * 0.879, 0.049), 0.011)
        etch.ink((nose * 0.786, 0.009), (nose * 0.79, 0.129), 0.013, steel)
        etch.ink((nose * 0.898, 0.005), (nose * 0.878, 0.13), 0.011)
    g.commit()


def stores(g, side, line, kind, heavy, base, stripe, light):
    s = side
    k = line[1]
    y = 0.782 * k[0] * s
    x = k[1] * 0.76
    z = k[3] * 0.79
    if heavy:
        # Split launch bay with a gun jacket. The nose and the nozzle are open
        # concentric recesses, not discs glued to a fuselage.
        x += 0.14
        wide = kind in {"swift", "harrier", "crane"}
        n = 0.697 if wide else 0.442
        g.skin(
            graphite,
            [
                (x - 1.115, 0.095, 0.116, z - 0.044),
                (x - 0.846, 0.192, 0.196, z + 0.01),
                (x + 0.016, 0.148, 0.177, z + 0.039),
                (x + n, 0.114, 0.119, z + 0.017),
            ],
            y,
            0.678,
        )
        g.skin(
            base,
            [
                (x - 1.015, 0.129, 0.144, z - 0.045),
                (x - 0.73, 0.203, 0.174, z + 0.051),
                (x - 0.256, 0.192, 0.155, z + 0.096),
                (x + 0.048, 0.139, 0.14, z + 0.076),
                (x + n - 0.036, 0.121, 0.106, z + 0.069),
            ],
            y,
            0.56,
        )
        g.skin(
            stripe,
            [
                (x - 0.163, 0.041, 0.024, z + 0.235),
                (x + 0.019, 0.032, 0.021, z + 0.205),
                (x + n - 0.082, 0.028, 0.018, z + 0.16),
            ],
            y - 0.032 * s,
            0.62,
            8,
        )
        for i in range(4):
            u = x - 0.81 + 0.058 * i
            g.beam((u, y - 0.12, z + 0.16), (u, y + 0.12, z + 0.16), 0.03, 0.023, lead)
        g.tube(x - 1.161, 0.197, y, z - 0.016, 0.122, steel, 12, 1.166)
        g.tube(x - 1.167, 0.024, y, z - 0.016, 0.09, night, 12)
        g.tube(x - 1.171, 0.018, y, z - 0.016, 0.053, amber, 12)
        g.tube(x + n - 0.062, 0.087, y, z + 0.024, 0.116, steel, 12)
        g.tube(x + n + 0.021, 0.015, y, z + 0.024, 0.097, night, 12)
        for j in [-1, 0, 1]:
            dy = 0.051 * m.cos((j + 0.21) * m.tau / 3)
            dz = 0.051 * m.sin((j + 0.21) * m.tau / 3)
            g.tube(x + n + 0.026, 0.022, y + dy, z + 0.024 + dz, 0.036, lead, 10)
            g.tube(x + n + 0.047, 0.006, y + dy, z + 0.024 + dz, 0.024, graphite, 10)
            g.tube(x + n + 0.052, 0.006, y + dy, z + 0.024 + dz, 0.013, light, 10)
        g.beam(
            (x - 0.424, y + s * 0.159, z - 0.046),
            (x + 0.208, y + s * 0.131, z - 0.096),
            0.064,
            0.075,
            lead,
        )
        g.tube(x + 0.126, 0.325, y + s * 0.13, z - 0.094, 0.032, steel, 8)
        g.tube(x + 0.436, 0.066, y + s * 0.13, z - 0.094, 0.039, graphite, 8)
    else:
        # Conformal sensor blister and an underslung rail.
        y *= 0.81
        g.skin(
            base,
            [
                (x - 0.773, 0.04, 0.062, z - 0.068),
                (x - 0.402, 0.112, 0.102, z - 0.016),
                (x - 0.131, 0.115, 0.131, z - 0.025),
                (x + 0.293, 0.041, 0.045, z - 0.007),
            ],
            y,
            0.617,
            8,
        )
        g.tube(x - 0.819, 0.087, y, z - 0.053, 0.044, lead, 10, 1.34)
        g.tube(x - 0.823, 0.031, y, z - 0.053, 0.031, light)
        g.tube(x - 0.296, 0.663, y, z - 0.105, 0.05, steel, 10, 0.665)
        g.tube(x + 0.352, 0.046, y, z - 0.105, 0.044, lead, 10)
        g.tube(x + 0.396, 0.011, y, z - 0.105, 0.025, night, 10)
        g.beam((x - 0.372, y, z + 0.071), (x + 0.089, y, z + 0.06), 0.026, 0.03, stripe)
        for i in range(6):
            a = x - 0.45 + 0.051 * i
            g.beam(
                (a + 0.036, y - 0.085, z - 0.012),
                (a, y - 0.069, z + 0.074),
                0.027,
                0.029,
                carbon,
            )


def arrays(g, kind, base, stripe, light):
    # Multi-lobed, forward-looking arrays with a ceramic guard lip.
    for s in (-1, 1):
        y = (0.934 if kind == "tide" else 1.039) * s
        z = 0.261 if kind == "tide" else 0.036
        g.skin(
            base,
            [
                (-0.935, 0.057, 0.062, z),
                (-0.772, 0.209, 0.174, z),
                (-0.196, 0.279, 0.211, z + 0.056),
                (0.177, 0.211, 0.139, z + 0.044),
                (0.346, 0.161, 0.144, z + 0.052),
            ],
            y,
            0.72,
        )
        for j in range(6):
            g.tube(-0.651 + 0.06 * j, 0.025, y, z, 0.188, lead, 16, 1.05)
        g.tube(0.213, 0.155, y, z + 0.042, 0.185, graphite, 20, 1.28)
        g.tube(0.35, 0.052, y, z + 0.042, 0.232, steel, 20, 0.983)
        g.tube(0.395, 0.021, y, z + 0.042, 0.19, light, 20)
        g.tube(0.41, 0.042, y, z + 0.042, 0.166, navy, 20, 0.831)
        g.tube(0.445, 0.063, y, z + 0.042, 0.129, gold, 20, 0.743)
        for i in range(8):
            a = m.pi * i / 4
            g.beam(
                (0.222, y + 0.136 * m.cos(a), z + 0.042 + 0.136 * m.sin(a)),
                (0.409, y + 0.227 * m.cos(a), z + 0.042 + 0.227 * m.sin(a)),
                0.032,
                0.034,
                stripe,
            )
    x = -0.463 if kind == "halo" else -0.728
    g.spine(0, x, 0, 0.296, 0.136, 0.154, 14, steel)
    h = 0.422 if kind == "halo" else 0.461
    w = 0.57 if kind == "halo" else 0.33
    g.spine(0, x, 0, h, w * 0.48, 0.108, 28, lead, 2.0)
    g.spine(0, x, 0, h + 0.062, w, 0.027, 28, light)
    g.spine(0, x, 0, h + 0.108, w * 1.018, 0.081, 28, base, 0.81)
    g.spine(0, x, 0, h + 0.157, w * 0.721, 0.044, 28, stripe, 0.764)
    g.spine(0, x, 0, h + 0.188, w * 0.47, 0.043, 28, canopy, 0.5)
    for i in range(12):
        a = m.pi * i / 6
        g.pan(a, w * 0.805, h + 0.155, 0.043, 0.019, 0.028, blue, cut=0.26)


def forge(k):
    kind, nose, width, h, base, stripe, light, cp = plans[k]
    heavy = k < 6747
    support = k >= 6787
    centerbody(kind, nose, width, h, base, stripe, light, cp, heavy)
    ventral(kind, base, stripe, light, nose, width, h)
    for side in [-1, 1]:
        propulsion(side)
        g = Cluster(
            ("左" if side > 0 else "右") + "舷 · 承力翼", (-0.025, side * 0.83, 0.014)
        )
        wing(g, side, kind, base, stripe, light, heavy)
        etch = Engrave(g, side)
        for a, b in zip(outlines[kind], outlines[kind][1:]):
            etch.spar(a, b)
        if kind not in {
            "crane",
            "lance",
            "leaf",
            "halo",
            "tide",
            "gale",
            "mantle",
            "sail",
            "harrier",
            "bat",
            "kite",
        }:
            y = width * 0.854
            slope = (
                0.674 if kind in {"finch", "scout", "swift", "foil", "lance"} else 0.323
            )
            g.tail(
                side,
                y,
                [
                    (-0.225, -0.947, 0.079, 0.059),
                    (-0.738, -1.032, 0.398, 0.029),
                    (-0.995, -1.177, 0.547, 0.013),
                ],
                base,
                slope,
            )
            g.tail(
                side,
                y,
                [(-0.784, -1.12, 0.441, 0.034), (-0.856, -1.137, 0.492, 0.023)],
                stripe,
                slope,
            )
        g.commit()
        if kind in {"leaf", "mantle"}:
            scallops(kind, side, base, stripe, light)
        if kind in {"crane", "lance", "sail"}:
            add_keels(kind, side, base, stripe, light)
    if kind in {"tide", "halo"}:
        g = Cluster("阵列 · 延迟线与接收锥", (0.064, 0, 0.982))
        arrays(g, kind, base, stripe, light)
        for s in (-1, 1):
            etch = Engrave(g, s)
            etch.manifold(-0.351, 1.039, 0.197)
            etch.hatch(-0.09, 0.975, 0.19, 0.154)
            etch.ink((0.102, 0.735), (0.131, 1.408))
            etch.ink((0.062, 0.73), (0.038, 1.311), 0.019, steel)
        g.commit()
    else:
        for s in (-1, 1):
            g = Cluster(
                ("左" if s > 0 else "右")
                + "舷"
                + (" · 重型载荷舱" if heavy else " · 近距拦截导轨"),
                (0.254, s * 0.383, -0.693),
            )
            stores(g, s, outlines[kind], kind, heavy, base, stripe, light)
            a = outlines[kind][1]
            x = a[1] * 0.76 + 0.14
            y = a[0] * 0.782
            etch = Engrave(g, s)
            if heavy:
                etch.manifold(x - 0.517, y, 0.176)
                etch.hatch(x - 0.191, y + 0.04, 0.225, 0.143)
                etch.ink((x - 0.311, y - 0.195), (x - 0.278, y + 0.212))
                etch.ink((x + 0.26, y - 0.142), (x + 0.265, y + 0.177))
                etch.ink((x + 0.314, y - 0.142), (x + 0.315, y + 0.176), 0.034, lead)
                etch.ink((x - 0.61, y + 0.14), (x + 0.171, y + 0.088))
            else:
                etch.ink(
                    (x - 0.211, y * 0.81 - 0.144), (x - 0.264, y * 0.81 + 0.165), 0.019
                )
                etch.hatch(x - 0.563, y * 0.81, 0.144, 0.104)
            g.commit()
        if kind in {"mantle", "sail", "harrier", "bat"}:
            g = Cluster("背鳍 · 辐射冷却器", (-0.453, 0, 0.654))
            g.tail(
                1,
                0,
                [
                    (-0.302, -1.167, 0.178, 0.08),
                    (-0.699, -1.27, 0.419, 0.055),
                    (-1.12, -1.298, 0.609, 0.014),
                ],
                base,
                0.0,
            )
            g.tail(
                1,
                0,
                [(-0.774, -1.279, 0.467, 0.049), (-0.885, -1.312, 0.527, 0.049)],
                stripe,
                0.0,
            )
            g.commit()
    return (5.631, -6.02, 4.84 if support else 4.132)


class Engrave:
    """Seat the inspection seals directly on this assembly. Avoid fins,
    steep overhangs or glazed surfaces. Use the bake for occlusion too.
    """

    def __init__(self, g, side=1):
        from mathutils.bvhtree import BVHTree

        self.g, self.side = g, side
        verts = []
        faces = []
        self.material = []
        for paint, (vs, fs) in g.buffers.items():
            start = len(verts)
            verts.extend(vs)
            faces.extend([tuple(start + i for i in face) for face in fs])
            self.material.extend([paint] * len(fs))
        self.tree = BVHTree.FromPolygons(verts, faces)

    def ink(self, a, b, w=0.011, color=graphite):
        x, y = a
        dx, dy = b[0] - x, b[1] - y
        length = max(0.001, m.hypot(dx, dy))
        n = max(1, m.ceil(length / 0.051))
        last = None
        for i in range(n + 1):
            row = []
            for s in (-w * 0.5, w * 0.5):
                u = x + dx * i / n - dy * s / length
                v = self.side * (y + dy * i / n + dx * s / length)
                p, no, j, d = self.tree.ray_cast((u, v, 2.0), (0, 0, -1))
                if (
                    p is None
                    or no.z < 0.46
                    or self.material[j] in (night, canopy, graphite, ice, bloom)
                ):
                    break
                row.append((p.x, p.y, p.z + 0.0028))
            if len(row) != 2:
                last = None
                continue
            if last is not None:
                delta = max(abs(b[2] - a[2]) for a, b in zip(last, row))
                if delta < length / n * 1.35:
                    faces = [(0, 2, 3, 1) if self.side > 0 else (1, 3, 2, 0)]
                    self.g.push(color, last + row, faces)
            last = row

    def hatch(self, x, y, w, h):
        corners = [
            (-0.5, -0.5),
            (0.32, -0.5),
            (0.5, -0.27),
            (0.5, 0.5),
            (-0.3, 0.5),
            (-0.5, 0.3),
        ]
        for i, v in enumerate(corners):
            b = corners[i - 1]
            self.ink((x + w * b[0], y + h * b[1]), (x + w * v[0], y + h * v[1]), 0.009)
        self.ink(
            (x - 0.17 * w, y + 0.316 * h), (x + 0.134 * w, y + 0.316 * h), 0.014, steel
        )
        self.ink(
            (x - 0.28 * w, y - 0.31 * h), (x - 0.031 * w, y - 0.31 * h), 0.021, brass
        )

    def manifold(self, x, y, w):
        self.ink((x - w * 0.55, y), (x + w * 0.55, y), 0.094, lead)
        for j in range(7):
            a = x + w * (j / 7 - 0.422)
            self.ink((a - 0.014, y - 0.041), (a + 0.014, y + 0.04), 0.014, graphite)
        for t in (-1, 1):
            self.ink(
                (x - w * 0.566, y + t * 0.056),
                (x + w * 0.56, y + t * 0.056),
                0.01,
                silver,
            )

    def spar(self, a, b):
        def pt(t, u):
            y, x, f, z = [h + (k - h) * t for h, k in zip(a, b)]
            return (x + (f - x) * u, y)

        for t in (0.168, 0.692, 0.874):
            self.ink(pt(t, 0.053), pt(t, 0.651), 0.012)
        for u in (0.162, 0.681):
            self.ink(pt(0.063, u), pt(0.976, u), 0.012)
        self.ink(pt(0.689, 0.573), pt(0.91, 0.482), 0.021, pearl)
        if b[0] - a[0] > 0.306:
            self.ink(pt(0.173, 0.323), pt(0.615, 0.333), 0.012, lead)
            self.ink(pt(0.565, 0.624), pt(0.565, 0.339), 0.018, lead)
            for i in range(5):
                self.ink(
                    pt(0.592, 0.598 - i * 0.055),
                    pt(0.632, 0.596 - i * 0.055),
                    0.011,
                    steel,
                )
            for c in (0.36, 0.405, 0.5):
                self.ink(pt(c, 0.231), pt(c + 0.018, 0.236), 0.013, ivory)


# The pickets and the old fleet surveyors are uncrewed. They retain the
# ejection rail and engine faces, but carry a compact optics blister where
# the pressure canopy would sit.
probes = {
    "kite",
    "mantle",
    "harrier",
    "sail",
    "leaf",
    "tide",
    "lance",
    "finch",
    "crane",
}


def guidance(g, kind, nose, w, h, base, stripe, light, cp):
    if kind in {"kite", "harrier", "sail", "crane"}:
        g.skin(
            lead,
            [
                (-0.481, 0.285, 0.16, 0.093),
                (0.044, w * 0.754, 0.177, 0.163),
                (0.465, 0.269, 0.123, 0.158),
                (0.632, 0.154, 0.088, 0.14),
            ],
            0,
            0.495,
        )
        for s in (-1, 1):
            y = s * 0.142
            g.skin(
                base,
                [
                    (-0.811, 0.054, 0.046, 0.151),
                    (-0.457, 0.173, 0.127, 0.256),
                    (0.043, 0.184, 0.142, 0.262),
                    (0.577, 0.09, 0.084, 0.209),
                    (0.721, 0.051, 0.04, 0.188),
                ],
                y,
                0.637,
            )
            g.skin(
                stripe,
                [
                    (-0.538, 0.051, 0.027, 0.352),
                    (-0.213, 0.049, 0.02, 0.392),
                    (0.348, 0.024, 0.03, 0.325),
                ],
                y,
                0.68,
                8,
            )
        g.tube(0.429, 0.26, 0, 0.115, 0.164, graphite, 16, 0.906)
        g.tube(0.678, 0.052, 0, 0.115, 0.146, steel, 16, 0.867)
        g.tube(0.727, 0.024, 0, 0.115, 0.114, night, 16)
        g.tube(0.746, 0.027, 0, 0.115, 0.081, light, 16, 0.63)
    else:
        g.blister(cp - 0.043, 0, 0.766 * h, 0.535, w * 0.84, 0.139, base)
        g.blister(cp - 0.038, 0, 0.894 * h, 0.396, w * 0.811, 0.127, stripe)
        for i in range(7):
            x = cp - 0.22 + 0.065 * i
            g.beam(
                (x - 0.016, -w * 0.42, 1.031 * h + 0.067),
                (x + 0.014, w * 0.42, 1.031 * h + 0.067),
                0.045,
                0.052,
                lead,
            )
        g.skin(
            base,
            [
                (cp - 0.096, 0.104, 0.085, 0.221),
                (cp + 0.458, 0.15, 0.115, 0.174),
                (0.926 * nose, 0.082, 0.05, 0.031),
            ],
            0,
            0.65,
            12,
        )
    if kind in {"tide", "finch", "leaf", "mantle"}:
        x = 0.715 * nose
        for s in [-1, 1]:
            y = s * w * 0.413
            g.blister(x, y, 0.018, 0.309, 0.143, 0.139, graphite)
            g.tube(x + 0.163, 0.119, y, 0.054, 0.093, base, 16, 0.76)
            g.tube(x + 0.271, 0.028, y, 0.054, 0.076, steel, 12)
            g.tube(x + 0.297, 0.027, y, 0.054, 0.061, canopy, 16, 0.758)
            g.tube(x + 0.32, 0.011, y, 0.054, 0.034, light, 12, 0.74)
    for i in range(6):
        u = 0.114 + 0.034 * i
        g.beam(
            (-0.05, -u, h * 0.91 + 0.086),
            (0.13, -u + 0.068, h * 0.91 + 0.089),
            0.015,
            0.016,
            ivory if i % 2 else graphite,
        )
    for s in (-1, 1):
        pen = Engrave(g, s)
        pen.ink((-0.112, 0.016), (-0.112, 0.347), 0.014)
        pen.hatch(0.226, 0.147, 0.213, 0.152)


def scallops(kind, side, base, stripe, light):
    # Inboard tanks and the aerodynamic surface share a pressure saddle.
    # Two longitudinal guides bracket each vertical vector fan.
    s = side
    g = Cluster(
        ("左" if s > 0 else "右") + "舷 · 矢量风扇", (-0.418, s * 0.514, -0.271)
    )
    y = 0.994 * s
    x = -0.21 if kind == "leaf" else -0.016
    z = 0.084 if kind == "leaf" else 0.018
    r = 0.279 if kind == "leaf" else 0.34
    g.spine(0, x, y, z - 0.064, r * 0.792, 0.173, 20, graphite, 1.21)
    g.spine(0, x, y, z + 0.073, r, 0.117, 24, base, 0.945)
    g.spine(0, x, y, z + 0.127, r * 0.808, 0.04, 24, stripe)
    g.spine(0, x, y, z + 0.149, r * 0.742, 0.018, 24, night)
    for i in range(18):
        a = m.tau * i / 18
        c, t = m.cos(a), m.sin(a)
        g.beam(
            (x + c * r * 0.253, y + t * r * 0.253, z + 0.156),
            (
                x + c * r * 0.69 + t * r * 0.183,
                y + t * r * 0.69 - c * r * 0.183,
                z + 0.159,
            ),
            0.039,
            0.024,
            steel,
        )
    g.spine(0, x, y, z + 0.169, r * 0.345, 0.052, 20, lead, 0.763)
    g.spine(0, x, y, z + 0.194, r * 0.204, 0.016, 16, light)
    for j in (-1, 1):
        g.skin(
            stripe,
            [
                (x - r * 1.43, 0.021, 0.031, z),
                (x - r * 0.48, 0.073, 0.101, z + 0.011),
                (x + r * 0.47, 0.062, 0.087, z + 0.008),
                (x + r * 1.207, 0.033, 0.032, z),
            ],
            y + j * r * 0.902,
            0.61,
            8,
        )
    g.commit()


def add_keels(kind, side, base, stripe, light):
    s = side
    # Folded endplates protect the payload sockets during a side approach.
    g = Cluster(
        ("左" if s > 0 else "右") + "舷 · 端板与热管", (-0.118, s * 0.818, 0.295)
    )
    x = outlines[kind][1][1] - 0.061
    y = outlines[kind][1][0]
    if kind == "crane":
        y += 0.36
    if kind == "lance":
        y -= 0.24
    z = outlines[kind][1][3]
    tail = 0.93 if kind in {"crane", "lance"} else 0.313
    g.tail(
        side,
        y,
        [
            (x + 0.071, x - 0.751, z - 0.047, 0.067),
            (x - 0.098, x - 0.675, z + 0.381, 0.052),
            (x - 0.221, x - 0.632, z + 0.532, 0.037),
        ],
        base,
        0.061,
    )
    g.tail(
        side,
        y,
        [
            (x + 0.133, x - 0.674, z - 0.493, 0.015),
            (x + 0.122, x - 0.746, z - 0.245, 0.033),
            (x + 0.046, x - 0.784, z + 0.028, 0.053),
        ],
        lead,
        -0.047,
    )
    for j in range(6):
        g.beam(
            (x - 0.616, y * s + s * 0.057, z + 0.116 + j * 0.049),
            (x - 0.161 - j * 0.016, y * s + s * 0.066, z + 0.156 + j * 0.049),
            0.017,
            0.033,
            stripe if j < 2 else steel,
        )
    for t in (-1, 1):
        a = z + (0.529 if t > 0 else -0.454)
        g.skin(
            base,
            [
                (x - 0.85, 0.019, 0.042, a),
                (x - 0.371, 0.116, 0.083, a + 0.017),
                (x + 0.14, 0.077, 0.072, a + 0.02),
                (x + tail, 0.041, 0.058, a),
            ],
            (y + 0.029) * s,
            0.738,
            8,
        )
        g.tube(x + tail - 0.147, 0.153, s * (y + 0.029), a, 0.056, stripe, 12)
        g.tube(x + tail, 0.026, s * (y + 0.029), a, 0.033, light, 8)
    g.commit()


def ventral(kind, base, stripe, light, nose, width, h):
    g = Cluster("腹舱 · 起落架与姿态喷口", (0, 0, -0.812))
    g.skin(
        lead,
        [
            (-1.043, 0.116, 0.064, -0.082),
            (-0.773, 0.289, 0.121, -h * 0.649),
            (-0.194, 0.283, 0.124, -h * 0.76),
            (0.194, 0.287, 0.12, -h * 0.773),
            (0.761 * nose, 0.151, 0.054, -0.124),
        ],
        0,
        0.612,
    )
    g.skin(
        base,
        [
            (-0.943, 0.118, 0.071, -0.14),
            (-0.66, 0.265, 0.103, -h * 0.921),
            (0.021, 0.286, 0.094, -h * 0.915),
            (0.342, 0.253, 0.107, -h * 0.878),
            (0.726 * nose, 0.106, 0.076, -0.143),
        ],
        0,
        0.584,
    )
    for s in (-1, 1):
        y = 0.158 * s
        for i in range(3):
            x = i * 0.33 - 0.61
            g.pan(
                0, x, -h - 0.064, 0.311, 0.139, 0.056, steel, y=y, cut=0.411, taper=1.02
            )
            g.pan(0, x, -h - 0.095, 0.258, 0.105, 0.027, graphite, y=y, cut=0.458)
            g.pan(0, x, -h - 0.107, 0.238, 0.093, 0.017, base, y=y, cut=0.366)
            g.pan(0, x + 0.061, -h - 0.119, 0.032, 0.067, 0.016, lead, y=y, cut=0.483)
            g.pan(0, x - 0.109, -h - 0.114, 0.029, 0.086, 0.014, stripe, y=y, cut=0.485)
        for x in (-0.794, 0.321):
            z = -h - 0.057
            g.spine(0, x, y, z, 0.113, 0.085, 16, lead, 1.12)
            g.spine(0, x, y, z - 0.059, 0.105, 0.061, 16, steel, 0.934)
            g.spine(0, x, y, z - 0.093, 0.079, 0.031, 16, graphite)
            g.spine(0, x, y, z - 0.106, 0.063, 0.015, 16, brass)
            g.spine(0, x, y, z - 0.114, 0.047, 0.013, 16, night)
            g.spine(0, x, y, z - 0.123, 0.022, 0.009, 12, light)
        # Side-folding hinges for the retracted gear and a forward radome.
        line = width * 0.739 * s
        g.skin(
            lead,
            [
                (-0.766, 0.057, 0.066, -0.09),
                (-0.421, 0.099, 0.095, -0.129),
                (0.27, 0.065, 0.085, -0.12),
                (0.576, 0.048, 0.063, -0.097),
            ],
            line,
            0.616,
        )
        for j in range(5):
            x = j * 0.105 - 0.682
            g.beam(
                (x, line, -0.17),
                (x + 0.04, line + s * 0.026, -0.114),
                0.027,
                0.063,
                steel,
            )
        g.tube(0.33, 0.227, line, -0.118, 0.064, carbon, 12, 0.766)
        g.tube(0.555, 0.062, line, -0.118, 0.052, steel, 12)
        g.tube(0.61, 0.022, line, -0.118, 0.031, gold, 12)
    g.blister(0.469 * nose, 0, -0.147, 0.275, 0.14, 0.12, lead)
    g.blister(0.489 * nose, 0, -0.19, 0.174, 0.109, 0.081, canopy)
    g.commit()
