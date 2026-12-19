"""星潮 / 城塞九型. Blender Z-up in the display frame of a single casting.

Keep the ports on the fixed armature. Their actual mouth planes travel in
the SWD1 header so the approach lights and service lines do not need separate
tables of hand-estimated positions for each hull.
"""

import math as m
from random import Random
from bench_module import layers, mat
from harbor_foundry import Batch, axis, alloy, iron, edge, char, rail, sepia, enamel, oxblood, teal, solar, truss

basalt = mat('Vitreous basalt', (0.017, 0.024, 0.038), 0.51, 0.32)
glaze = mat('Pearl mica', (0.62, 0.66, 0.65), 0.44, 0.29)
tin = mat('Satin shielding', (0.286, 0.324, 0.341), 0.65, 0.36)
bone = mat('Bleached alloy', (0.707, 0.59, 0.405), 0.51, 0.31)
claret = mat('Lacquer', (0.326, 0.047, 0.021), 0.52, 0.29)
lapis = mat('Cobalt blue', (0.013, 0.083, 0.198), 0.53, 0.32)
jade = mat('Petrol green', (0.033, 0.174, 0.131), 0.44, 0.36)
sienna = mat('Weathered brass', (0.382, 0.163, 0.036), 0.61, 0.36)
opal = mat('Bridge glass', (0.018, 0.085, 0.116), 0.4, 0.15)
aqua = mat('Ice lamps', (0.075, 0.569, 0.812), 0.17, 0.24, 1.85)
ion = mat('Blue arc', (0.048, 0.305, 0.822), 0.21, 0.34, 1.3)
lime = mat('Aurora', (0.079, 0.717, 0.483), 0.24, 0.29, 1.7)
violet = mat('Junction', (0.39, 0.225, 0.798), 0.17, 0.26, 1.57)
day = mat('Clear arc', (0.48, 0.805, 1.0), 0.24, 0.33, 3.3)
lamp = mat('Warm gallery', (0.91, 0.516, 0.184), 0.24, 0.32, 1.8)
flare = mat('Air beacon', (0.961, 0.035, 0.011), 0.22, 0.29, 6.8)
ember = mat('Compressor', (0.848, 0.21, 0.036), 0.35, 0.34, 1.62)
tau = m.tau
pi = m.pi


def knots(n, start=0):
    for i in range(n):
        yield i, start + tau * i / n


def corners(w, h, cut):
    x, z = w / 2, h / 2
    e = min(x, z) * cut
    if not e:
        return [(x, -z), (-x, -z), (-x, z), (x, z)]
    return [(x, -z + e), (x - e, -z), (-x + e, -z), (-x, -z + e), (-x, z - e), (-x + e, z), (x - e, z), (x, z - e)]


def rail_arc(g, a, span, r, width, height, material, b=0, z=0, tilt=0, az=0, cut=0.36, n=None, taper=1.0, offset=0):
    """An annular extrusion. The rotation is around the local x diameter."""
    n = n or max(2, int(abs(span) * 13))
    c, s = m.cos(tilt), m.sin(tilt)
    profile = corners(width, height, cut)
    v = []
    size = len(profile)
    f = [tuple(reversed(range(size))), tuple(range(n * size, (n + 1) * size))]
    for i in range(n + 1):
        u = i / n
        t = a + span * u
        k = 1.0 + (taper - 1.0) * u
        for j, (dr, dz) in enumerate(profile):
            d = r + dr * k + u * offset
            x, y, h = m.cos(t) * d, m.sin(t) * d, dz * k + b
            v.append(axis(az, x, z + s * y + c * h, c * y - s * h))
            if i < n:
                q, w = i * size + j, i * size + (j + 1) % size
                f.append((q, w, w + size, q + size))
    g.push(material, v, f)


def dart(g, a, plan, z0, z1, material, crown=0.92, shift=(0, 0)):
    """Convex planform in radial and lateral coordinates."""
    area = sum(x * y1 - x1 * y for (x, y), (x1, y1) in zip(plan, plan[1:] + plan[:1]))
    if area < 0:
        plan = plan[::-1]
    cx = sum(x for x, y in plan) / len(plan)
    cy = sum(y for x, y in plan) / len(plan)
    g.loft(
        material,
        [axis(a, x, z0, y) for x, y in plan],
        [axis(a, cx + (x - cx) * crown + shift[0], z1, cy + (y - cy) * crown + shift[1]) for x, y in plan],
    )


def antenna(g, a, d, y, z, h, color=flare):
    for f, length, width, metal in (
        (0.137, 0.32, 0.131, iron),
        (0.29, 0.052, 0.152, edge),
        (0.48, 0.35, 0.058, tin),
        (0.62, 0.041, 0.097, basalt),
        (0.816, 0.37, 0.018, edge),
        (1, 0.034, 0.031, color),
    ):
        g.pan(a, d, z + f * h, width * abs(h), 0.73 * width * abs(h), length * abs(h), metal, y)


class Works:
    def __init__(self, key):
        self.key = key
        self.roll = Random(key * 121 + 57)
        self.ports = []
        self.lasers = []
        self.suit, self.trim, self.light = {
            5332: (teal, bone, lime),
            5333: (tin, claret, aqua),
            5334: (glaze, sienna, aqua),
            5335: (bone, sepia, ember),
            5336: (claret, tin, lamp),
            5337: (glaze, jade, lime),
            5338: (lapis, glaze, ion),
            5339: (tin, solar, violet),
            5340: (bone, oxblood, lamp),
        }[key]

    def needle(self, a, d, y, z, h, w, name, fins=6, signed=1):
        """Three stepped pressure vessels inside blade-like armour leaves."""
        g = Batch(name, signed * 0.51)

        def level(t):
            return z + signed * h * t

        at = 0.0
        for j, (length, r0, r1, metal) in enumerate(
            (
                (0.071, 0.81, 0.86, alloy),
                (0.046, 0.958, 0.944, self.trim),
                (0.097, 0.79, 0.74, iron),
                (0.024, 0.787, 0.804, tin),
                (0.115, 0.741, 0.663, basalt),
                (0.032, 0.711, 0.729, alloy),
                (0.198, 0.673, 0.471, iron),
                (0.056, 0.497, 0.449, opal),
                (0.026, 0.453, 0.481, self.suit),
                (0.17, 0.435, 0.263, alloy),
                (0.06, 0.288, 0.193, basalt),
                (0.067, 0.145, 0.129, tin),
            )
        ):
            if signed < 0:
                r0, r1 = r1, r0
            g.spine(a, d, y, level(at + length * 0.5), r0 * w, h * length, 12, metal, r1 / r0)
            at += length
        for j, t in enumerate([0.176, 0.194, 0.258, 0.359, 0.378, 0.597, 0.632, 0.696, 0.804, 0.862]):
            radius = [0.8, 0.83, 0.785, 0.716, 0.744, 0.523, 0.495, 0.418, 0.292, 0.239][j] * w
            g.spine(a, d, y, level(t), radius, 0.007 * h, 12, self.light if j in (0, 3, 6, 9) else tin)
        for i, phi in knots(fins):
            p = a + phi
            x, side, _ = axis(-phi, d, 0, y)
            h1 = 0.534 + 0.13 * (i % 2)
            r = w * (0.89 if i % 2 == 0 else 0.781)
            top = 0.41 if signed > 0 else 2.44
            for f, ww, depth, color in (
                (1.0, 0.42, 0.65, iron),
                (1.145, 0.172, 0.546, self.suit),
                (1.231, 0.022, 0.286, self.trim),
                (1.243, 0.019, 0.054, self.light),
            ):
                s = 1 if signed > 0 else 0.41
                g.pan(
                    p,
                    x + f * r,
                    level(0.08 + h1 * 0.5),
                    s * ww * w,
                    s * depth * w,
                    h1 * h,
                    color,
                    side,
                    cut=0.48,
                    lean=-signed * w * 0.45,
                    taper=top,
                )
            for j in range(3):
                g.pan(
                    p,
                    x + 1.12 * r - w * 0.068 * j,
                    level(0.174 + j * 0.081),
                    w * 0.277,
                    w * 0.58,
                    h * 0.013,
                    alloy,
                    side,
                    cut=0.3,
                )
            q = w * (0.364 + 0.104 * (i % 2))
            g.pan(
                p,
                x + q,
                level(0.72),
                w * 0.183,
                w * 0.211,
                h * 0.31,
                edge if i % 2 else self.trim,
                side,
                cut=0.67,
                lean=-signed * w * 0.237,
                taper=0.6,
            )
            g.pan(p, x + q, level(0.66), w * 0.254, w * 0.249, h * 0.034, basalt, side, cut=0.5)
            if i % 2:
                antenna(g, p, x + q - 0.118 * w, side, level(0.862), signed * h * (0.088 + 0.051 * self.roll.random()))
        antenna(g, a, d, y, level(0.864), 0.196 * h * signed)
        g.commit()

    def drum(self, r=0.43, z=0.0, count=8):
        g = Batch('压水舱')
        g.spine(0, 0, 0, z, r * 0.843, 0.685, 24, basalt, 0.86)
        for side in (-1, 1):
            for j, (v, r0, t, c) in enumerate(
                (
                    (0.041, 0.951, 0.082, iron),
                    (0.093, 1.064, 0.023, tin),
                    (0.119, 0.996, 0.029, opal),
                    (0.136, 0.994, 0.007, self.light),
                    (0.168, 1.043, 0.057, alloy),
                    (0.217, 0.97, 0.043, rail),
                    (0.25, 0.94, 0.027, self.trim),
                    (0.291, 0.868, 0.055, iron),
                    (0.328, 0.797, 0.037, edge),
                )
            ):
                g.spine(0, 0, 0, z + side * v, r * r0, t, 36, c)
        for j, a in knots(count * 3):
            g.pan(a, r, z, 0.176 * r, 0.139 * r, 0.352, alloy if j % 3 == 1 else self.suit, cut=0.42, lean=0.033)
            if j % 3 == 1:
                g.pan(a, r * 1.08, z, 0.11 * r, 0.063 * r, 0.409, self.trim, cut=0.63, lean=0.037)
        g.commit()

    def flywheel(self, r, z, key, rpm=0.014, n=18):
        g = Batch(key, z * 0.55, rpm)
        g.band(r, z, 0.116, 0.072, basalt, 72, 0.56)
        g.band(r + 0.057, z + 0.011, 0.003, 0.008, self.light, 72, 0)
        g.band(r - 0.053, z - 0.009, 0.023, 0.029, tin, 72, 0)
        for i, p in knots(n):
            x = tau / n
            g.sweep(p, x * 0.81, r, z + 0.027, 0.132, 0.064, self.trim if i % 3 == 0 else alloy, 4, 0.61)
            g.sweep(p + 0.02 * x, x * 0.712, r, z + 0.057, 0.11, 0.024, self.suit, 4, 0.51)
            g.sweep(p + 0.046 * x, x * 0.18, r, z - 0.041, 0.131, 0.022, tin, 2, 0.48)
            g.pan(p + 0.698 * x, r + 0.035, z - 0.013, 0.071, 0.029, 0.099, alloy, cut=0.45)
            g.pan(p + 0.68 * x, r + 0.064, z - 0.011, 0.017, 0.019, 0.025, lamp)
        g.commit()

    def pier(self, index, a, r, z, s=1.0, span=0.84, side=0, dz=0):
        """Recessed landing throat, paired breakwaters, canopy and landing strip.
        Angles are in radians. r is measured at the mouth, excluding the ramps.
        """
        g = Batch('港口 %02d' % (index + 1), z + (0.133 if index % 2 else -0.12))

        def section(d, y, h, x, w, t, metal, b=0.37, lean=0, taper=1):
            g.pan(a, r + d * s, z + h * s, x * s, w * s, t * s, metal, side + y * s, cut=b, lean=lean * s, taper=taper)

        def line(d1, y1, z1, d2, y2, z2, w, t, c):
            g.beam(
                axis(a, r + d1 * s, z + z1 * s, side + y1 * s),
                axis(a, r + d2 * s, z + z2 * s, side + y2 * s),
                w * s,
                t * s,
                c,
            )

        if span > 0:
            A, B = (r - span, z - dz), (r - 0.21 * s, z - 0.036 * s)
            for v in (-1, 1):
                g.beam(axis(a, *A, side + v * 0.129 * s), axis(a, *B, side + v * 0.13 * s), 0.068 * s, 0.1 * s, iron)
                g.beam(
                    axis(a, A[0], A[1] + 0.065 * s, side + v * 0.115 * s),
                    axis(a, B[0], B[1] + 0.065 * s, side + v * 0.118 * s),
                    0.043 * s,
                    0.047 * s,
                    self.suit,
                )
            g.beam(axis(a, *A, side), axis(a, *B, side), 0.178 * s, 0.065 * s, rail)
            g.beam(
                axis(a, A[0], A[1] + 0.039 * s, side),
                axis(a, B[0], B[1] + 0.039 * s, side),
                0.009 * s,
                0.01 * s,
                self.light,
            )
            for j in range(3):
                k = 0.41 + 0.14 * j
                section(
                    (-span * (1 - k) - 0.21 * s * k) / s,
                    0,
                    (-dz * (1 - k) - 0.036 * s * k) / s,
                    0.019,
                    0.343,
                    0.128,
                    alloy,
                )
        section(-0.24, 0, -0.036, 0.43, 0.521, 0.312, iron, 0.522, 0.061, 0.85)
        section(-0.253, 0, -0.114, 0.374, 0.458, 0.197, alloy, 0.356, 0.08, 1.26)
        section(-0.215, 0, 0.062, 0.456, 0.457, 0.084, self.suit, 0.462, 0.032, 0.893)
        section(-0.22, 0, 0.112, 0.246, 0.351, 0.041, alloy, 0.631)
        section(-0.043, 0, 0.004, 0.079, 0.33, 0.145, char, 0.53)
        section(-0.01, 0, 0, 0.069, 0.31, 0.126, basalt, 0.33)
        section(0.019, 0, 0, 0.017, 0.296, 0.115, opal, 0.15)
        section(0.03, 0, 0, 0.008, 0.259, 0.086, char, 0.17)
        section(0.034, 0, -0.012, 0.007, 0.218, 0.046, ion, 0.13)
        section(0.038, 0, -0.011, 0.003, 0.207, 0.033, aqua, 0.12)
        section(0.04, 0, -0.018, 0.003, 0.171, 0.01, day, 0.12)
        section(0.03, 0, 0.074, 0.128, 0.353, 0.036, tin, 0.663, -0.014, 0.872)
        section(0.011, 0, 0.093, 0.087, 0.271, 0.011, self.trim)
        section(0.115, 0, -0.078, 0.37, 0.312, 0.031, rail, 0.327)
        section(0.122, 0, -0.065, 0.346, 0.176, 0.009, basalt, 0.19)
        section(0.122, 0, -0.059, 0.32, 0.003, 0.003, lamp, 0)
        for u in (-1, 1):
            section(-0.033, u * 0.192, -0.003, 0.278, 0.123, 0.231, iron, 0.67, 0.071, 0.837)
            section(0.031, u * 0.205, 0.006, 0.229, 0.091, 0.215, self.suit, 0.66, 0.064, 0.786)
            section(0.125, u * 0.191, -0.018, 0.042, 0.063, 0.173, self.trim, 0.51, 0.044, 0.82)
            section(0.161, u * 0.191, 0.033, 0.017, 0.053, 0.028, lamp)
            section(0.077, u * 0.157, -0.009, 0.162, 0.023, 0.142, alloy)
            section(0.113, u * 0.139, -0.001, 0.106, 0.007, 0.11, aqua)
            section(0.187, u * 0.156, -0.072, 0.384, 0.043, 0.07, iron, 0.56, -0.031, 0.996)
            section(0.212, u * 0.158, -0.043, 0.306, 0.029, 0.037, tin, 0.44, -0.019, 0.95)
            section(0.284, u * 0.156, -0.021, 0.12, 0.021, 0.012, self.trim, 0.63)
            section(0.259, u * 0.139, -0.06, 0.146, 0.007, 0.009, self.light, 0.0)
            section(0.366, u * 0.158, -0.046, 0.012, 0.022, 0.012, day)
            section(-0.222, u * 0.24, -0.034, 0.213, 0.049, 0.088, self.trim, 0.58)
            line(-0.251, u * 0.242, -0.043, 0.218, u * 0.158, -0.097, 0.036, 0.049, alloy)
            line(-0.16, u * 0.115, -0.157, 0.27, u * 0.112, -0.092, 0.019, 0.024, tin)
            for j in range(7):
                section(0.059 + j * 0.038, u * 0.112, -0.059, 0.015, 0.008, 0.008, lamp if j % 3 else day, 0)
                section(-0.345 + j * 0.029, u * 0.116, 0.134, 0.012, 0.066, 0.01, edge if j % 2 else rail, 0)
            for j in range(4):
                section(-0.291 + 0.079 * j, u * 0.229, -0.044, 0.022, 0.057, 0.132, iron, 0.133, 0.034, 0.666)
            for j in range(3):
                line(0.085 + 0.061 * j, 0.087 * u, -0.058, 0.061 + 0.061 * j, 0.058 * u, -0.058, 0.009, 0.007, enamel)
        section(-0.167, 0, 0.143, 0.117, 0.143, 0.026, iron, 0.43)
        section(-0.199, 0, 0.193, 0.072, 0.094, 0.116, alloy, 0.623, -0.019, 0.71)
        section(-0.182, 0, 0.191, 0.088, 0.116, 0.026, opal, 0.523)
        section(-0.186, 0, 0.21, 0.083, 0.119, 0.018, tin, 0.541)
        section(-0.195, 0, 0.202, 0.067, 0.118, 0.004, lamp, 0.3)
        antenna(g, a, r - 0.208 * s, side, z + 0.236 * s, 0.117 * s)
        # The repair emitter is on the starboard arm, clear of the opening.
        section(0.343, 0.158, 0.003, 0.061, 0.067, 0.108, alloy, 0.694, 0.009, 0.689)
        section(0.357, 0.158, 0.039, 0.054, 0.079, 0.047, tin, 0.518)
        section(0.359, 0.158, 0.064, 0.043, 0.05, 0.03, opal, 0.516)
        section(0.36, 0.158, 0.078, 0.028, 0.039, 0.016, day, 0.419)
        self.lasers.append([round(v, 6) for v in axis(a, r + 0.36 * s, z + 0.086 * s, side + 0.158 * s)])
        g.commit()
        self.ports.append([round(v, 6) for v in (*axis(a, r + 0.367 * s, z - 0.013 * s, side), a, s)])

    def districts(self, label, arcs, z, r, count, floor, height, pitch, sgn=1, seed=0):
        """Long terraces and stepped towers around occupied sections of a rim."""
        roll = self.roll
        for j, (a, b) in enumerate(arcs):
            g = Batch(label + str(j + 1), z * 0.64)
            for i in range(count):
                t = a + b * (i + 0.5) / count
                gap = b * r / count
                heavy = (i + seed) % 5 == 0
                depth = floor if heavy else floor * roll.uniform(0.33, 0.86)
                d = r + (floor - depth) * roll.uniform(-0.52, 0.52)
                w = gap * roll.uniform(0.469, 0.87)
                h = height * roll.uniform(0.183, 0.382) * (2.21 if heavy else 1.0)
                bottom = z + (0 if not pitch else pitch * (m.sin(t) - m.sin(a)))

                def deck(f, x, u, v, metal, sh=0, y=0, c=0.3, taper=1):
                    g.pan(
                        t,
                        d + sh * depth,
                        bottom + sgn * h * f,
                        depth * x,
                        w * u,
                        h * v,
                        metal,
                        y * w,
                        cut=c,
                        taper=taper,
                    )

                deck(0.155, 1.0, 1.0, 0.41, rail, c=0.38)
                deck(0.32, 1.03, 0.989, 0.084, tin if roll.random() < 0.3 else alloy)
                deck(0.421, 0.782, 0.826, 0.432, roll.choice([alloy, iron, tin, self.trim]), taper=0.84)
                deck(0.596, 0.73, 0.732, 0.068, opal)
                deck(0.653, 0.78, 0.762, 0.047, self.suit if heavy else edge)
                deck(0.79, 0.58, 0.57, 0.31, iron, sh=0.021, y=0.053, taper=0.81)
                if i % 4 != 2:
                    deck(0.817, 0.604, 0.555, 0.029, lamp if i % 3 else self.light, c=0.189)
                if heavy or i % 3 == 0:
                    deck(
                        0.98,
                        0.437,
                        0.428,
                        0.42,
                        roll.choice([iron, self.trim, tin]),
                        sh=-0.036,
                        y=0.082,
                        c=0.46,
                        taper=0.626,
                    )
                    deck(1.139, 0.337, 0.302, 0.083, alloy, sh=-0.042, y=0.085)
                    antenna(
                        g, t, d - 0.038 * depth, 0.08 * w, bottom + sgn * h * 1.16, h * roll.uniform(0.49, 1.46) * sgn
                    )
                    deck(0.764, 0.27, 0.173, 0.644, self.suit, sh=0.216, y=-0.197)
                if not heavy and i % 4 == 0:
                    deck(0.52, 0.262, 0.16, 0.564, basalt, sh=-0.29, y=-0.346, c=0.224)
                    deck(0.794, 0.21, 0.144, 0.018, day, sh=-0.29, y=-0.346, c=0)
            g.commit()

    def arcology(self, name, center, span, r, z, w=0.32, h=0.253, tilt=0, az=0, n=15):
        """A cantilever along a tilted great circle. Outer leaves shade the
        interior transit lines. Shear ribs and cover joints alternate in pitch."""
        g = Batch(name, z * 0.4)
        start = center - span * 0.5

        def arc(d, b, width, height, material, a=start, length=span, cut=0.28, **kwargs):
            rail_arc(g, a, length, r + d * w, width * w, height * h, material, b * h, z, tilt, az, cut, **kwargs)

        arc(0, 0, 0.76, 0.78, iron)
        arc(0.361, -0.094, 0.06, 0.271, basalt)
        arc(0.393, -0.134, 0.017, 0.03, self.light, cut=0)
        arc(0.394, -0.048, 0.016, 0.011, lamp, cut=0)
        arc(-0.36, 0.076, 0.118, 0.277, rail)
        arc(-0.421, 0.147, 0.024, 0.048, self.light, cut=0)
        arc(-0.245, -0.397, 0.183, 0.096, tin)
        arc(0.088, 0.399, 0.278, 0.121, basalt)
        arc(0.04, 0.462, 0.036, 0.016, self.trim, cut=0)
        step = span / n
        for j in range(n):
            t = start + step * j
            a = t + step * 0.028
            b = step * 0.937
            main = self.trim if j in (1, n - 2) else self.suit
            arc(0.053, 0.306, 0.918, 0.314, alloy, a, b, 0.51, n=4)
            arc(0.329, 0.246, 0.379, 0.353, main, a + 0.014 * step, b * 0.917, 0.48, n=4)
            arc(0.379, -0.322, 0.206, 0.221, tin if j % 3 else self.trim, a, b, 0.29, n=4)
            arc(-0.246, -0.298, 0.479, 0.313, alloy, a, b, 0.46, n=4)
            arc(-0.316, 0.334, 0.378, 0.286, main, a, b, 0.437, n=4)
            arc(-0.051, -0.445, 0.526, 0.198, iron, a, b * 0.91, 0.62, n=4)
            arc(0.112, -0.516, 0.197, 0.071, self.trim, a, b * 0.7, 0.44, n=4)
            arc(0.423, 0.426, 0.079, 0.061, edge, a, b * 0.739, 0.24, n=3)
            if j % 4 == 2:
                arc(0.0, 0.0, 1.12, 1.07, alloy, t, 0.192 * step, 0.535, n=2)
                arc(0.0, 0.0, 1.139, 1.082, main, t + 0.04 * step, 0.087 * step, 0.535, n=2)
                arc(0.576, 0.033, 0.04, 0.44, self.light, t + 0.069 * step, 0.028 * step, 0, n=2)
            else:
                arc(0.422, -0.049, 0.177, 0.49, alloy, t, 0.069 * step, 0.41, n=2)
                arc(-0.424, 0.084, 0.114, 0.605, iron, t, 0.083 * step, 0.21, n=2)
            for k in range(4):
                p = t + (0.154 + k * 0.158) * step
                arc(0.051, 0.483, 0.288, 0.058, iron if k % 3 else edge, p, 0.052 * step, 0, n=2)
            if j % 2:
                arc(0.493, 0.332, 0.09, 0.107, self.trim, a + 0.177 * step, step * 0.283, 0.326, n=2)
                arc(0.538, 0.314, 0.01, 0.025, lamp, a + 0.182 * step, step * 0.235, 0, n=2)
            else:
                arc(0.142, -0.471, 0.133, 0.193, self.suit, a + 0.472 * step, step * 0.316, 0.429, n=2)
            if j in (0, n - 1):
                end = start if not j else start + span
                for y in (-1, 1):
                    arc(y * 0.269, 0, 0.18, 0.71, tin, end - 0.083 * step, 0.184 * step, 0.22, n=2)
                    begin = end - 0.328 * step if not j else end
                    arc(y * 0.269, 0, 0.116, 0.39, iron, begin, 0.34 * step, 0.21, n=2, taper=0.75)
                    arc(y * 0.269, 0.167, 0.075, 0.079, self.light, begin, 0.339 * step, 0.28, n=2)
        g.commit()

    def brace(self, name, arms, root, tip, w, depth, cap=0):
        """Pairs of tapered load paths with a through-slot for a service tram."""
        g = Batch(name)
        for a in arms:
            d0, z0 = root
            d1, z1 = tip
            for u in (-1, 1):

                def girder(v0, v1, width, height, color, y=0):
                    g.beam(
                        axis(a, d0, z0 + v0 * depth, (w + y) * u),
                        axis(a, d1, z1 + v1 * depth, (w + y) * u),
                        w * width,
                        depth * height,
                        color,
                    )

                girder(0, 0, 0.813, 1.2, iron)
                girder(0.22, 0.254, 0.851, 0.332, self.trim)
                girder(0.466, 0.44, 0.746, 0.44, self.suit)
                girder(-0.438, -0.45, 0.876, 0.323, alloy)
                girder(-0.065, -0.032, 0.04, 0.054, self.light, w * 0.415)
                girder(0.356, 0.355, 0.106, 0.083, tin, -w * 0.426)
                girder(0.0, -0.03, 0.136, 0.44, basalt, -w * 0.46)
            truss(g, a, (d0, z0 - 0.3 * depth), (d1, z1 - 0.3 * depth), w * 0.627, min(w, depth) * 0.164, 13)
            for j in range(8):
                x = 0.11 + j * 0.109
                r, z = d0 + x * (d1 - d0), z0 + x * (z1 - z0)
                g.pan(a, r, z, 0.054, w * 3.027, depth * 1.34, alloy, cut=0.49, lean=-(z1 - z0) * 0.106)
                if j % 4 == 1:
                    g.pan(a, r, z + 0.62 * depth, 0.077, w * 2.382, depth * 0.283, self.trim, cut=0.61)
                if j == 3 and cap:
                    antenna(g, a, r, -w, z + 0.623 * depth, cap)
        g.commit()

    def sunrise(self):
        """循光 — the wide orbital sundial cuts the inhabited equator."""
        self.drum(0.493)
        self.needle(0, 0, 0, 0.27, 1.78, 0.307, '中庭天际线', 8)
        self.needle(0, 0, 0, -0.237, 1.55, 0.341, '低层热井', 8, -1)
        self.flywheel(0.741, 0.373, '顺行交通轨', 0.016)
        self.flywheel(0.569, -0.488, '反转会合轨', -0.023, 12)
        # Two tapered banks of private hangars face out of an inclined ring.
        az, tilt = 0.218, 1.261
        self.arcology('日晷东弧', -0.112, 2.273, 1.787, -0.046, 0.317, 0.232, tilt, az, 18)
        self.arcology('日晷西弧', pi + 0.112, 2.273, 1.787, -0.046, 0.317, 0.232, tilt, az, 18)
        g = Batch('日晷外冠', 0.283)
        for a in [-1.412, pi - 1.187]:
            for d, h, w, v, c in (
                (1.993, 0, 0.043, 0.041, alloy),
                (2.01, 0.009, 0.011, 0.021, self.light),
                (1.543, 0.03, 0.025, 0.059, sienna),
                (1.515, 0.022, 0.009, 0.015, lamp),
            ):
                rail_arc(g, a, 2.61, d, w, v, c, h, -0.046, tilt, az, 0.3)
            for k in range(12):
                t = a + 0.037 + k * 0.228
                rail_arc(g, t, 0.021, 1.753, 0.512, 0.077, alloy, 0, -0.046, tilt, az, 0.51, n=2)
                rail_arc(g, t, 0.072, 2.021, 0.036, 0.063, edge, 0, -0.046, tilt, az, 0.49, n=2)
                rail_arc(g, t, 0.052, 2.042, 0.011, 0.021, day, 0.013, -0.046, tilt, az, 0, n=2)
        rail_arc(g, -1.98, 0.823, 1.676, 0.095, 0.123, iron, 0, -0.046, tilt, az)
        rail_arc(g, -1.98, 0.823, 1.718, 0.015, 0.028, self.light, 0, -0.046, tilt, az)
        g.commit()
        # Four faired roots for the dial, connected to the keel below the city.
        self.brace('日晷主梁', [az, az + pi], (0.302, 0.05), (1.816, -0.046), 0.125, 0.219)
        self.brace('船底抗扭臂', [az + 0.204, az + pi - 0.204], (0.227, -1.16), (1.612, -0.836), 0.047, 0.092)
        self.brace('顶层回廊', [az - 0.204, az + pi + 0.204], (0.191, 1.015), (1.614, 0.636), 0.038, 0.074)
        self.arcology('城下通廊', 0, tau, 1.27, -0.068, 0.424, 0.264, n=27)
        arcs = [(j * pi * 0.5 + 0.361, 1.204) for j in range(4)]
        self.districts('城上层 ', arcs, 0.046, 1.251, 19, 0.24, 0.423, 0)
        self.districts('城下层 ', arcs, -0.172, 1.222, 12, 0.245, 0.343, 0, -1, 2)
        self.districts('内庭 ', [(0, pi), (pi, pi)], 0.287, 0.396, 19, 0.133, 0.872, 0)
        for j, p in knots(4, az + pi * 0.25):
            self.pier(j, p, 1.514, -0.055, 1.012, 1.165, dz=0.077)
        for j, p in knots(2, az + pi * 0.5):
            self.pier(j + 4, p, 1.378, 0.213, 0.771, 1.035, dz=0.198)
        return (3.977, -7.15, 2.64)

    def fan(self, name, a, length, width, z, rise, slant=1, count=6):
        """Raked radiator leaves separated by black glass pipes."""
        g = Batch(name, z * 0.73)
        for i in range(count):
            f = i / (count - 1)
            phi = a + slant * (f - 0.5) * width
            r = length * (0.71 + 0.29 * m.cos((f - 0.58) * 3.16))
            w = r * 0.86 * width / count
            lean = slant * (0.16 + 0.22 * f)
            h = z + rise * (0.7 - 0.22 * m.cos(f * 3.1))

            def p(x, y, t):
                return axis(phi, x * r, z + (h - z) * (x - 0.145) / 0.855 + t, lean * x * x + y * w)

            for y in (-0.434, 0.434):
                g.beam(p(0.14, y, 0), p(0.623, y, 0.01), w * 0.134, 0.073, alloy)
                g.beam(p(0.62, y, 0.01), p(1.0, y, 0), w * 0.145, 0.064, tin)
                g.beam(p(0.617, y, 0.045), p(0.968, y, 0.036), w * 0.021, 0.008, self.light)
            for j in range(5):
                u = 0.185 + 0.16 * j
                v = u + 0.156
                # Successive radiators are narrower toward the hub.
                q0 = 0.247 + u * 0.248
                q1 = 0.247 + v * 0.248
                pts = [(u, -q0), (v, -q1), (v, q1), (u, q0)]
                g.loft(iron, [p(x, y, -0.047) for x, y in pts], [p(x, y, 0.027) for x, y in pts])
                color = self.trim if j % 3 == 1 else self.suit
                g.loft(color, [p(x, y * 0.872, 0.026) for x, y in pts], [p(x, y * 0.866, 0.051) for x, y in pts])
                g.beam(p(u + 0.021, 0.066, 0.053), p(v - 0.013, 0.066, 0.053), w * 0.338, 0.012, opal)
                g.beam(p(u + 0.033, 0.066, 0.062), p(v - 0.019, 0.066, 0.062), w * 0.018, 0.009, lamp)
                g.beam(p(u, -0.37, -0.053), p(v, -0.37, -0.053), w * 0.096, 0.015, edge)
            g.beam(p(0.97, -0.47, 0.015), p(0.97, 0.47, 0.015), 0.073, 0.114, alloy)
            g.beam(p(0.997, -0.41, 0.015), p(0.997, 0.41, 0.015), 0.024, 0.061, self.trim)
            g.beam(p(1.004, -0.193, 0.018), p(1.004, 0.19, 0.018), 0.018, 0.026, day)
            if i % 2 == 0:
                antenna(g, phi, r * 0.83, lean * 0.689, z + (h - z) * 0.802 + 0.036, 0.241)
        g.commit()

    def furnace(self, a, r, z, h, w, name, color, lift=1.0):
        """Axial, open stack with a sequence of stepped inner baffles."""
        g = Batch(name, z + h * 0.47)

        def ring(height, inner, outer, depth, metal):
            n = 28
            rows = []
            for t, d in (
                (height - depth * 0.5, inner),
                (height - depth * 0.5, outer),
                (height + depth * 0.5, outer),
                (height + depth * 0.5, inner),
            ):
                rows.extend(axis(a, r + w * d * m.cos(p), z + h * t, w * d * m.sin(p)) for _, p in knots(n))
            faces = []
            for j in range(4):
                for i in range(n):
                    u, v = j * n, ((j + 1) % 4) * n
                    k = (i + 1) % n
                    faces.append((i + u, i + v, k + v, k + u))
            g.push(metal, rows, faces)

        g.spine(a, r, 0, z + h * 0.183, w, h * 0.456, 16, iron, 0.945)
        g.spine(a, r, 0, z + h * 0.49, w * 0.88, h * 0.337, 16, basalt, 0.87)
        g.spine(a, r, 0, z + h * 0.664, w * 0.597, h * 0.022, 16, color)
        ring(0.376, 0.781, 1.056, 0.136, alloy)
        ring(0.427, 0.858, 1.066, 0.023, tin)
        ring(0.556, 0.611, 0.932, 0.134, self.trim)
        ring(0.658, 0.529, 0.831, 0.095, iron)
        ring(0.718, 0.583, 0.873, 0.041, tin)
        ring(0.746, 0.531, 0.866, 0.021, color)
        ring(0.815, 0.576, 0.861, 0.116, rail)
        ring(0.901, 0.626, 0.938, 0.064, self.suit)
        ring(0.944, 0.661, 0.94, 0.029, edge)
        ring(0.965, 0.827, 0.911, 0.014, self.trim)
        ring(0.965, 0.697, 0.719, 0.011, lamp)
        for j, p in knots(10):
            b = a + p
            x, y, _ = axis(-p, r, 0, 0)
            g.pan(b, x + w * 0.87, z + h * 0.452, w * 0.251, w * 0.321, h * 0.674, iron, y, 0.321, -w * 0.139, 0.82)
            g.pan(
                b, x + w * 0.984, z + h * 0.488, w * 0.143, w * 0.231, h * 0.545, self.suit, y, 0.357, -w * 0.142, 0.89
            )
            g.pan(b, x + w * 1.066, z + h * 0.516, w * 0.029, w * 0.063, h * 0.31, tin, y, 0, -w * 0.082)
            g.pan(b, x + w * 0.946, z + h * 0.873, w * 0.153, w * 0.197, h * 0.246, alloy, y, 0.441, 0.026, 0.66)
            g.pan(b, x + w * 0.993, z + h * 0.933, w * 0.089, w * 0.113, h * 0.121, self.trim, y, 0.341, 0.018)
            if j % 5 == 1:
                antenna(g, b, x + w * 0.918, y, z + h * 0.956, h * 0.39 * lift, flare)
            if j % 2 == 0:
                g.pan(b, x + w * 1.083, z + h * 0.219, w * 0.119, w * 0.396, h * 0.264, self.trim, y, 0.31, -0.024)
                g.pan(b, x + w * 1.119, z + h * 0.246, w * 0.092, w * 0.16, h * 0.036, color, y, 0.0)
        g.commit()

    def garden(self, h, w, n):
        """Terraced greenhouses around an off-centre observation dome."""
        g = Batch('水培内庭', h * 0.624)
        for j, (level, rad, depth, finish) in enumerate(
            (
                (0.077, 0.954, 0.161, alloy),
                (0.155, 0.926, 0.061, iron),
                (0.24, 0.864, 0.18, self.suit),
                (0.311, 0.953, 0.076, edge),
                (0.43, 0.715, 0.236, iron),
                (0.576, 0.794, 0.103, self.trim),
                (0.656, 0.682, 0.087, basalt),
                (0.707, 0.726, 0.015, lime),
                (0.741, 0.759, 0.053, self.suit),
            )
        ):
            g.spine(0, 0, 0, 0.173 + level * h, w * rad, depth * h, 28, finish)
        for j, a in knots(n):
            g.pan(a, w * 0.787, 0.173 + h * 0.497, w * 0.21, w * 0.15, h * 0.346, alloy, cut=0.334, lean=-0.028)
            g.pan(a, w * 0.872, 0.173 + h * 0.508, w * 0.123, w * 0.105, h * 0.337, self.suit, cut=0.362, lean=-0.028)
            g.pan(a, w * 0.855, 0.173 + h * 0.582, w * 0.127, w * 0.126, h * 0.072, self.trim, cut=0.242)
            if j % 4 == 0:
                antenna(g, a, w * 0.828, 0.0, 0.173 + h * 0.655, h * self.roll.uniform(0.24, 0.76))
        base = 0.173 + h * 0.746
        g.spine(0, 0, 0, base + 0.019, w * 0.584, 0.063, 24, iron)
        r = w * 0.526
        # Each meridian carries alternating dark and reflective panels.
        for j, p in knots(18, 0.049):
            for k in range(5):
                u, v = k * pi * 0.094, (k + 1) * pi * 0.094
                lo, hi = p, p + tau / 18

                def point(t, step, radius):
                    return axis(t, radius * m.cos(step), base + 0.037 + radius * m.sin(step))

                g.push(
                    opal if (j + k) % 3 else teal,
                    [point(lo, u, r), point(hi, u, r), point(hi, v, r), point(lo, v, r)],
                    [(0, 1, 2, 3)],
                )
                g.beam(point(lo, u, r), point(lo, v, r), 0.007, 0.008, tin)
                if k in (0, 3):
                    g.beam(point(lo, u, r), point(hi, u, r), 0.011, 0.012, alloy)
        g.spine(0, 0, 0, base + 0.036 + r, r * 0.168, 0.022, 16, tin)
        g.commit()

    def array(self, a, d, z, h, w, name):
        """Paired wedge façades with exposed lateral equipment galleries."""
        g = Batch(name, h * 0.3)
        for s in (-1, 1):

            def wing(plan, u, v, metal, lean=0, shrink=0.87):
                dart(
                    g, a, [(d + x * w, y * w * s) for x, y in plan], z + h * u, z + h * v, metal, shrink, (w * lean, 0)
                )

            wing([(-0.84, 0.026), (0.881, 0.032), (0.602, 0.838), (-0.766, 0.602)], 0, 0.625, iron, -0.253, 0.81)
            wing(
                [(-0.732, 0.036), (0.909, 0.049), (0.839, 0.348), (0.051, 0.879), (-0.616, 0.63)],
                0.137,
                0.728,
                self.suit,
                -0.257,
                0.589,
            )
            wing([(0.438, 0.103), (0.984, 0.059), (0.933, 0.308), (0.574, 0.635)], 0.152, 0.532, self.trim, -0.13, 0.68)
            wing([(-0.77, 0.077), (0.404, 0.069), (0.387, 0.386), (-0.644, 0.391)], 0.591, 0.881, rail, -0.159, 0.763)
            wing([(-0.839, 0.048), (0.283, 0.043), (0.211, 0.516), (-0.734, 0.532)], 0.674, 0.774, edge, -0.091, 0.92)
            for j in range(6):
                g.pan(
                    a,
                    d + w * (0.496 - j * 0.064),
                    z + h * (0.312 + 0.061 * j),
                    0.234 * w,
                    0.69 * w,
                    0.018 * h,
                    alloy if j % 3 else tin,
                    0.503 * w * s,
                    cut=0.423,
                )
            for j in range(5):
                g.pan(
                    a,
                    d - 0.314 * w,
                    z + (0.711 + 0.037 * j) * h,
                    1.264 * w,
                    0.164 * w,
                    0.021 * h,
                    iron,
                    s * w * 0.413,
                    cut=0.39,
                    lean=-0.016,
                )
            g.pan(a, d - 0.234 * w, z + 0.769 * h, w * 1.199, w * 0.832, 0.038 * h, opal, w * 0.468 * s, cut=0.46)
            g.pan(a, d - 0.223 * w, z + 0.776 * h, w * 1.126, w * 0.844, 0.008 * h, self.light, w * 0.471 * s, cut=0.46)
            g.pan(a, d - 0.33 * w, z + 0.811 * h, w * 1.113, w * 0.842, 0.053 * h, tin, w * 0.474 * s, cut=0.53)
            g.pan(
                a,
                d - 0.272 * w,
                z + 0.87 * h,
                w * 0.764,
                w * 0.464,
                0.131 * h,
                alloy,
                w * 0.362 * s,
                cut=0.567,
                taper=0.591,
            )
            antenna(g, a, d - 0.271 * w, s * w * 0.381, z + h * 0.902, h * (0.269 if s == 1 else 0.411))
            antenna(g, a, d - 0.119 * w, s * w * 0.465, z + h * 0.912, h * 0.183, day)
            g.pan(
                a,
                d + 0.435 * w,
                z + 0.44 * h,
                0.168 * w,
                0.083 * w,
                h * 0.49,
                edge,
                s * w * 0.116,
                cut=0.38,
                lean=-0.363 * w,
            )
        g.pan(a, d, z + 0.323 * h, 0.87 * w, 0.45 * w, 0.579 * h, rail, cut=0.384)
        g.pan(a, d + 0.297 * w, z + 0.51 * h, 0.692 * w, 0.102 * w, 0.44 * h, self.light, cut=0.138, lean=-0.394 * w)
        g.commit()

    def basin(self):
        """南泉 — three low scalloped basins below the watchtower."""
        self.drum(0.512)
        self.garden(0.529, 0.543, 12)
        self.needle(0, 0, 0, -0.253, 0.746, 0.351, '蓄水罐', 6, -1)
        self.flywheel(0.614, 0.21, '有轨车站', -0.013)
        angles = [a for i, a in knots(3, -0.29)]
        for j, a in enumerate(angles):
            self.fan('水冷翼' + str(j + 1), a, 1.566, 1.04, 0.056, -0.408, 1, 5)
            self.arcology('扇形居室' + str(j + 1), a + 0.106, 1.192, 1.248, -0.183, 0.345, 0.31, n=9)
            self.pier(j, a + pi / 3, 1.391, -0.025, 0.892, 1.013, dz=-0.063)
        self.districts('亲水层', [(a - 0.393, 1.039) for a in angles], -0.046, 1.237, 14, 0.212, 0.512, 0)
        return (3.13, -6.26, 3.922)

    def sound(self):
        """滨湾 — a tiered wave break with symmetrical ship lifts."""
        self.drum(0.447)
        self.flywheel(0.544, -0.257, '防波轮', 0.017)
        self.array(-0.215, 0, 0.217, 0.882, 0.318, '立港主楼')
        self.needle(0, 0, 0, -0.213, 1.299, 0.311, '二层竖井', 6, -1)
        arms = [a for _, a in knots(4, pi * 0.25)]
        self.brace('顶层四臂', arms, (0.216, 0.482), (1.226, 0.218), 0.146, 0.164, 0.267)
        for j, a in enumerate(arms):
            # Square heads and full-width stacked cantilevers.
            g = Batch('拓展坞 ' + str(j + 1), 0.326)
            for k in (-1, 1):
                d = k * 0.274
                g.pan(a, 1.168, 0.026, 0.436, 0.391, 0.819, iron, d, cut=0.67, lean=0.143, taper=0.84)
                g.pan(a, 1.269, 0.068, 0.369, 0.375, 0.733, tin, d, cut=0.59, lean=0.162, taper=0.732)
                g.pan(a, 1.37, 0.064, 0.243, 0.313, 0.668, self.trim, d, cut=0.74, lean=0.168, taper=0.818)
                g.pan(a, 1.408, 0.076, 0.202, 0.086, 0.582, self.suit, d, cut=0.64, lean=0.173)
                g.pan(a, 1.521, 0.098, 0.021, 0.033, 0.382, self.light, d, cut=0.3, lean=0.105)
                for v in range(4):
                    g.pan(a, 1.166 + 0.033 * v, -0.28 + v * 0.171, 0.554, 0.404, 0.034, alloy, d, cut=0.421)
                antenna(g, a, 1.225, d, 0.427, 0.324)
            for t in (-0.403, 0.412):
                g.pan(a, 1.212, t, 0.494, 1.112, 0.146, alloy, cut=0.483)
                g.pan(a, 1.26, t + 0.06, 0.436, 0.864, 0.052, glaze, cut=0.598)
                g.pan(a, 1.454, t + 0.023, 0.036, 0.687, 0.018, lamp, cut=0.32)
            g.commit()
            self.pier(j, a, 1.424, -0.043, 0.807, 1.21, dz=0.059)
        self.arcology('底层动力路', 0, tau, 0.942, -0.421, 0.217, 0.228, n=25)
        self.districts('脚手区', [(a - 0.293, 0.578) for a in arms], 0.459, 1.212, 9, 0.312, 0.519, 0)
        self.districts('机械廊', [(0, pi), (pi, pi)], -0.514, 0.948, 24, 0.134, 0.546, 0, -1)
        return (3.911, -6.312, 3.945)

    def frost(self):
        """淞原 — a twin spire in a shallow V above a single industrial keel."""
        self.drum(0.417, -0.126)
        self.flywheel(0.563, -0.416, '地热交换', 0.018)
        self.needle(0, 0, 0, -0.324, 1.34, 0.324, '散热锥', 6, -1)
        ends = [0.218, 0.218 + pi]
        self.brace('双塔基座', ends, (0.19, -0.089), (0.78, 0.104), 0.213, 0.412)
        self.brace('高位栈桥', ends, (0.0, 0.626), (0.75, 0.861), 0.064, 0.095)
        for j, a in enumerate(ends):
            self.needle(a, 0.742, 0, 0.134, 1.774 if not j else 1.632, 0.282, '山顶白塔' + str(j + 1), 6)
            self.needle(a, 0.729, 0, -0.116, 0.92, 0.204, '塔下货仓' + str(j + 1), 5, -1)
            self.pier(j, a, 1.23, -0.104, 0.83, 0.632, dz=0.128)
            self.arcology('拱券' + str(j + 1), a, 1.303, 1.183, -0.273, 0.198, 0.186, n=11)
        self.pier(2, 0.218 + pi * 0.5, 0.973, -0.186, 0.615, 0.767, dz=-0.077)
        self.pier(3, 0.218 - pi * 0.5, 0.973, -0.186, 0.615, 0.767, dz=-0.077)
        self.districts('集散梯', [(a - 0.626, 1.245) for a in ends], -0.233, 1.203, 23, 0.122, 0.624, 0)
        self.districts('花园', [(0, pi), (pi, pi)], 0.132, 0.393, 17, 0.113, 0.847, 0)
        return (3.67, -7.825, 1.846)

    def trinity(self):
        """三相 — three furnace housings on the corners of a triangular frame."""
        self.drum(0.344)
        self.furnace(0, 0, 0.207, 0.407, 0.27, '高空中继', lamp)
        self.flywheel(0.47, -0.251, '调节轮', -0.028, 15)
        arms = [a for j, a in knots(3, -0.487)]
        self.brace('炉间主干', arms, (0.231, -0.034), (1.023, 0.012), 0.14, 0.226)
        g = Batch('三路城墙', 0.081)
        for a in arms:
            r = 1.061
            for j, z in enumerate([-0.26, 0.142]):
                for k in (-1, 1):
                    g.beam(axis(a, r + k * 0.098, z), axis(a + tau / 3, r + k * 0.098, z), 0.061, 0.126, alloy)
                    g.beam(
                        axis(a, r + k * 0.108, z + 0.043),
                        axis(a + tau / 3, r + k * 0.108, z + 0.043),
                        0.084,
                        0.046,
                        self.suit,
                    )
                    g.beam(
                        axis(a, r + k * 0.113, z - 0.032),
                        axis(a + tau / 3, r + k * 0.113, z - 0.032),
                        0.063,
                        0.008,
                        self.light,
                    )
                for k in range(13):
                    g.pan(a + pi / 3, 0.534, z, 0.186, 0.042, 0.151, tin, k * 0.132 - 0.792, cut=0.293)
            g.spine(a, r, 0, -0.075, 0.344, 0.638, 12, iron)
            g.spine(a, r, 0, -0.011, 0.384, 0.211, 12, self.trim)
            for v in (-1, 1):
                g.spine(a, r, 0, v * 0.19 - 0.058, 0.361, 0.086, 12, claret)
                g.spine(a, r, 0, v * 0.137 - 0.058, 0.352, 0.012, 12, ember)
        g.commit()
        for j, a in enumerate(arms):
            self.furnace(a, 1.061, 0.16, 0.523, 0.318, '重熔区' + str(j + 1), ember)
            self.needle(a, 1.061, 0, -0.297, 0.959, 0.223, '分离区' + str(j + 1), 6, -1)
            self.pier(j, a + pi / 3, 1.227, -0.048, 0.881, 1.017, dz=0.017)
        self.districts('熔炉上层', [(0, pi), (pi, pi)], 0.223, 0.382, 21, 0.139, 0.438, 0)
        return (1.836, -5.729, 4.673)

    def cloud(self):
        """出云 — broad ceramic heliostats around a seeded core."""
        self.drum(0.537)
        self.garden(0.934, 0.583, 16)
        self.needle(0, 0, 0, -0.241, 1.077, 0.31, '水气循环', 5, -1)
        self.flywheel(0.722, -0.163, '冷凝盘', 0.019, 20)
        arms = [a for _, a in knots(5, -0.413)]
        for j, a in enumerate(arms):
            self.fan('对日翼' + str(j + 1), a, 1.92, 0.812, 0.054, 0.742 + 0.12 * (j % 2), -1, 7)
            self.pier(j, a + pi / 5, 1.182, -0.162, 0.657, 0.746, dz=0.009)
        self.arcology('光合内庭', 0, tau, 0.858, 0.167, 0.194, 0.19, n=26)
        self.districts('植生区', [(0, pi), (pi, pi)], 0.193, 0.834, 29, 0.121, 0.713, 0)
        return (2.903, -5.157, 4.042)

    def song(self):
        """远歌 — long axial spine with a paired deep-space receiver."""
        self.drum(0.379)
        self.array(0.31, 0, 0.143, 1.191, 0.29, '信标阵列')
        self.needle(0, 0, 0, -0.224, 0.894, 0.286, '姿态调节', 5, -1)
        self.flywheel(0.508, 0.175, '方位盘', -0.029, 16)
        arms = [0.162, 0.162 + pi]
        self.brace('桁架长梁', arms, (0.166, 0.125), (1.818, -0.082), 0.173, 0.218, 0.456)
        self.brace('次级挂架', arms, (0.319, -0.456), (1.815, -0.096), 0.041, 0.064)
        for j, a in enumerate(arms):
            self.pier(j, a, 1.867, -0.066, 1.071, 0.584, dz=0.054)
            self.needle(a, 1.526, -0.038, -0.078, 0.673, 0.147, '遥测吊舱' + str(j + 1), 4, -1)
            self.array(a, 1.568, -0.038, 0.719, 0.211, '回传高塔' + str(j + 1))
            self.pier(j + 2, a + pi / 2, 1.14, -0.182, 0.782, 0.881, dz=-0.068)
            self.fan('内侧接收阵' + str(j + 1), a + 0.613, 1.101, 0.712, 0.094, -0.519, -1, 5)
            g = Batch('折叠皮层' + str(j + 1), 0.249)
            for u in (-1, 1):
                dart(
                    g,
                    a,
                    [(0.123, 0.183 * u), (0.734, 0.563 * u), (1.548, 0.173 * u), (0.803, 0.119 * u)],
                    0.059,
                    0.117,
                    lapis,
                    0.927,
                )
                dart(
                    g,
                    a,
                    [(0.186, 0.196 * u), (0.717, 0.529 * u), (1.437, 0.176 * u), (0.798, 0.134 * u)],
                    0.116,
                    0.142,
                    iron,
                    0.927,
                )
                for i in range(11):
                    x = 0.412 + i * 0.076
                    d = 0.413 - min(0.204, 0.56 * abs(x - 0.784))
                    g.pan(a, x, 0.141, 0.041, 0.116, 0.044, glaze if i % 4 == 0 else alloy, u * d, cut=0.37)
                    g.pan(a, x, 0.166, 0.013, 0.069, 0.009, ion, u * d)
                for i in range(4):
                    antenna(g, a, 0.764 + i * 0.116, u * (0.439 - i * 0.053), 0.132, (0.46 - i * 0.101) * 1.224)
            g.commit()
        self.districts('信号庭', [(0, pi), (pi, pi)], 0.317, 0.36, 16, 0.143, 0.471, 0)
        return (4.217, -7.237, 3.196)

    def tide(self):
        """溯流 — a slip-ring stack, interrupted by the vertical freight way."""
        self.drum(0.412)
        self.furnace(0, 0, 0.178, 0.846, 0.322, '轴顶指挥', violet, 1.66)
        self.needle(0, 0, 0, -0.213, 1.521, 0.29, '动力底盘', 6, -1)
        self.flywheel(0.546, 0.248, '同步环', -0.021)
        self.flywheel(0.611, -0.398, '跨层环', 0.024)
        for j, (r, z, a, span, dip) in enumerate(
            ((0.86, 0.644, -1.23, 4.143, 0.21), (1.672, 0.037, -0.92, 4.513, 0.211), (1.182, -0.541, 0.68, 4.814, 0.19))
        ):
            self.arcology('悬浮城' + str(j + 1), a, span, r, z, 0.29, 0.231, dip, 0.269, n=19)
            arms = [0.269 + a - 0.66, 0.269 + a + 0.81]
            self.brace('客运厅' + str(j + 1), arms, (0.164, z * 0.94), (r, z), 0.084, 0.081)
            if j == 1:
                self.pier(2, a + pi + 0.269, 1.397, -0.095, 0.716, 1.093, dz=-0.062)
                self.pier(3, a + 1.253 + 0.269, 1.842, 0.181, 0.721, 1.45, dz=0.069)
            else:
                self.pier(j // 2, a + 0.269, r + 0.103, z + m.sin(dip) * m.sin(a) * r, 0.729, r - 0.12, dz=-0.016)
        self.districts('轮机庭', [(0, pi), (pi, pi)], 0.184, 0.413, 22, 0.198, 0.879, 0)
        return (4.96, -6.023, 2.777)

    def marrow(self):
        """星髓 — empire of the axial city, open vaults and four outboard steles."""
        self.drum(0.512)
        self.needle(0, 0, 0, 0.262, 2.056, 0.342, '观星院', 8)
        self.needle(0, 0, 0, -0.311, 1.975, 0.336, '光井', 8, -1)
        self.flywheel(0.646, 0.583, '空港转换', 0.012, 23)
        self.flywheel(0.756, -0.47, '净化环', -0.018, 18)
        arms = [a for j, a in knots(4, 0.341)]
        self.brace('基座连廊', arms, (0.319, -0.136), (1.457, -0.619), 0.164, 0.181)
        self.brace('上部连廊', arms, (0.381, 0.21), (1.362, 0.655), 0.098, 0.116)
        for j, a in enumerate(arms):
            self.array(a, 1.369, -0.24, 1.487, 0.321, '外塔' + str(j + 1))
            self.needle(a, 1.369, 0, -0.194, 1.213, 0.264, '外塔底舱' + str(j + 1), 5, -1)
            self.pier(j, a, 1.594, -0.189, 0.98, 1.237, dz=-0.092)
            self.pier(j + 4, a + pi * 0.25, 1.264, 0.102, 0.87, 0.882, dz=-0.031)
            g = Batch('冠拱' + str(j + 1), 0.741)
            for u in (-1, 1):
                # Arches stand in the radial plane. Their ends meet tower and core.
                for d, w, h, c in (
                    (1.475, 0.155, 0.126, iron),
                    (1.55, 0.047, 0.12, bone),
                    (1.382, 0.044, 0.088, sienna),
                    (1.354, 0.009, 0.048, lamp),
                ):
                    rail_arc(g, 0.364, 0.964, d, w, h, c, u * 0.084, 0.022, pi / 2, a, 0.413)
                for i in range(8):
                    rail_arc(
                        g, 0.367 + i * 0.129, 0.031, 1.453, 0.233, 0.147, alloy, u * 0.084, 0.022, pi / 2, a, 0.36, n=2
                    )
            truss(g, a, (0.238, -1.553), (1.422, -0.967), 0.089, 0.022, 12)
            g.commit()
        self.arcology('高位船坞', 0, tau, 1.063, 0.091, 0.266, 0.214, n=26)
        self.arcology('城下驳船站', 0, tau, 0.924, -0.534, 0.212, 0.162, n=22)
        self.districts('光塔', [(a + 0.156, 1.156) for a in arms], 0.165, 1.068, 19, 0.214, 0.752, 0)
        self.districts('外环屋面', [(a + 0.133, 1.19) for a in arms], -0.598, 0.918, 11, 0.115, 0.554, 0, -1)
        return (2.965, -6.899, 1.967)


def citadel(key):
    from spindle import Foundry
    w = Foundry(key)
    design = ('basin', 'sound', 'sunrise', 'frost', 'trinity', 'cloud', 'song', 'tide', 'marrow')
    eye = getattr(w, design[key - 5332])()
    # Optional metadata travels with a fixed assembly. Motion and exploded
    # view positions must never move the world-space approach planes.
    layers[0]['ports'] = w.ports
    layers[0]['emitters'] = w.lasers
    return eye
