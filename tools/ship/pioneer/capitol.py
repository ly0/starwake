"""Armour belts and service decks for kilometre-scale ships."""

from heavy import Slipway
from hullsmith import V, X, Y, Z, loft, sides, span

# A derivative belongs to a yard, but its role also affects the finish.
# Main fabrication metal, shadowed metal, lip, service trench, shoulder, glass.
forges = (
    (0xD4BD97, 0x675035, 0xF1E2C7, 0x242126, 0xB38245, 0x271E27),
    (0x804332, 0x493328, 0xB98562, 0x211F21, 0x973F25, 0x211E23),
    (0x4F6862, 0x263A42, 0x9CAFAA, 0x12232E, 0x235353, 0x0D1721),
    (0x546578, 0x2D3C4E, 0x99AEC1, 0x101D2D, 0x223859, 0x0E1E31),
)
navy = (
    (0x997754, 0x412F2B, 0xE2C9A5, 0x231B22, 0x674638, 0x28202B),
    (0x625140, 0x3B2D26, 0x9D8068, 0x1A181E, 0x723925, 0x241A1B),
    (0x425847, 0x27323A, 0x83998B, 0x0D191E, 0x26514B, 0x111E27),
    (0x425468, 0x23303C, 0x9CAAAA, 0x142130, 0x1B313E, 0x0D1726),
)
renegade = (
    (0x894B47, 0x442435, 0xD1AE8C, 0x221923, 0x752A2F, 0x271620),
    (0xC5B291, 0x483534, 0xE0D6B5, 0x272328, 0x83382E, 0x13202B),
    (0xCFD7CF, 0x37404B, 0xEDEAD8, 0x2C2528, 0xAC4533, 0x201E28),
    (0x4A4659, 0x221E2F, 0x857E96, 0x171223, 0x423955, 0x19162A),
)


def blend(a, b, t):
    return sum(round((1 - t) * ((a >> k) & 255) + t * ((b >> k) & 255)) << k for k in (0, 8, 16))


class Arsenals(Slipway):
    def __init__(self, f):
        super().__init__(f)
        scheme = (navy if f.line == 'NV' else renegade if f.line == 'PX' else forges)[f.school]
        if f.line == 'BO':
            tint = (0x463D39, 0x362F2D, 0x1A3335, 0x1D293D)[f.school]
            scheme = [blend(c, tint, t) for c, t in zip(scheme, (0.672, 0.453, 0.61, 0.173, 0.551, 0.117))]
        self.body, self.lo, self.hi, self.rail, self.clad, self.glass = scheme

    def shell(self, sections, style=0, tone=None, axes=(X, Y, Z), at=(0, 0, 0), shape=None, camber=0.0, visor=None):
        """A full-height pressure vessel. Each bank of the armour has
        its own crown; small ports follow the narrow exposed deck between
        the banks. Six-coordinate stations include local torsion."""
        s = loft(sections, shape or (0.806, 0.556, 0.974, 0.394)[self.yard], at, axes, camber)
        coarse = self.coarse
        n, m = (13, 16) if coarse else (46, 48)
        s.body(self.f.body, self.rail, n, m)
        material = tone or self.body
        if visor:
            self.instruments(s, axes[0], visor)
        parts = 4 if coarse else 11
        rows = 9 if coarse else 38
        seam = (0.438, 0.267, 0.758, 0.173)[style]
        crest = (self.clad, self.lo, self.body, self.rail)[style]
        s.patch(
            self.casing, crest, 0.014, 0.982, -seam, seam, rows, parts, 1.073, 0.946, 0.048, arch=0.017, rise=0.038
        )
        s.patch(self.casing, self.lo, 0.045, 0.961, 2.72, 3.57, rows, parts, 1.052, 0.911, 0.045, arch=-0.041)
        for h in sides:

            def lam(
                c,
                x,
                y,
                u,
                v,
                height,
                fall=0,
                turn=0,
                tip=0,
                bump=0,
                curve=0,
                w=parts,
                l=rows,
                edge=0.049,
                h=h,
                target=None,
            ):
                a, b = sorted((u * h, v * h))
                s.patch(
                    target or self.casing,
                    c,
                    x,
                    y,
                    a,
                    b,
                    l,
                    w,
                    height,
                    0.929,
                    edge,
                    fall * h,
                    tip,
                    curve,
                    bump,
                    turn * h,
                )

            if style == 0:
                # White cheek plates curve down towards a single gold stem.
                lam(material, 0.041, 0.954, 0.402, 1.416, 1.101, 0.061, -0.019, 0.093, 0.053, 0.035)
                lam(self.body, 0.086, 0.936, 1.68, 2.505, 1.088, -0.147, 0.166, 0.034, 0.058, 0.056)
                lam(self.clad, 0.036, 0.961, 2.453, 2.901, 1.064, -0.027, 0.082, -0.281, 0.049)
                if not coarse:
                    lam(self.hi, 0.052, 0.934, 0.419, 0.461, 1.126, 0.063, -0.009, 0.063, 0.031, w=2)
                    lam(self.lo, 0.114, 0.896, 0.802, 0.858, 1.188, -0.086, 0.218, 0.25, 0.027, w=3)
                    lam(self.clad, 0.129, 0.88, 0.821, 0.834, 1.198, -0.083, 0.218, 0.25, 0.028, w=1)
                    lam(self.clad, 0.146, 0.884, 1.282, 1.462, 1.15, 0.182, 0.017, 0.805, 0.025, w=4)
                    lam(self.hi, 0.154, 0.874, 1.297, 1.314, 1.16, 0.118, 0.071, 0.623, 0.024, w=1)
                    for j in range(4):
                        t = 0.265 + j * 0.12
                        lam(self.lo, t, t + 0.104, 2.017, 2.49, 1.165, -0.064, 0.016, 0.239, 0.012, w=7, l=9)
                        lam(material, t + 0.006, t + 0.094, 2.015, 2.454, 1.171, -0.063, 0.018, 0.241, 0.013, w=6, l=9)
            elif style == 1:
                # One uninterrupted, broad shoulder above a glazed lower gallery.
                lam(material, 0.022, 0.96, 0.204, 1.457, 1.112, 0.034, -0.137, -0.241, 0.051, 0.004)
                lam(self.lo, 0.073, 0.895, 1.698, 2.697, 1.074, -0.106, 0.168, -0.207, 0.102)
                lam(self.clad, 0.169, 0.943, 2.073, 2.961, 1.146, 0.095, -0.17, 0.11, 0.049)
                if not coarse:
                    lam(self.lo, 0.117, 0.916, 0.471, 0.711, 1.162, 0.146, -0.061, 0.171, 0.037, w=6)
                    lam(self.hi, 0.164, 0.904, 0.517, 0.579, 1.187, 0.168, -0.047, 0.213, 0.034, w=4)
                    lam(self.rail, 0.171, 0.89, 1.224, 1.382, 1.166, -0.174, 0.017, -0.24, 0.037, w=6)
                    lam(self.clad, 0.174, 0.875, 1.236, 1.271, 1.181, -0.162, 0.062, 0.17, 0.035, w=3)
                    lam(self.hi, 0.081, 0.893, 2.496, 2.527, 1.198, -0.14, 0.029, 0.016, 0.025, w=2)
                    for j in range(9):
                        k = 0.161 + j * 0.022
                        lam(self.lo, k, k + 0.013, 0.825, 1.19 - 0.014 * j, 1.192, 0.027, 0.006, 0.012, w=4, l=2)
            elif style == 2:
                # Wide, replaceable blast baffles. Three staggered bays.
                lam(self.lo, 0.076, 0.935, 0.632, 1.51, 1.049, -0.057, -0.034, 0.146, 0.044)
                lam(material, 0.043, 0.925, 1.723, 2.819, 1.113, 0.072, 0.009, -0.143, 0.061)
                for j in range(3):
                    t = 0.051 + j * 0.292
                    lam(
                        self.body if j == 1 else material,
                        t,
                        t + 0.296,
                        0.692,
                        1.482,
                        1.128,
                        0.058,
                        0.017,
                        0.184,
                        0.077,
                        0.042,
                        l=5 if coarse else 15,
                    )
                    if not coarse:
                        lam(self.clad, t + 0.282, t + 0.296, 0.704, 1.347, 1.159, 0.061, 0.006, 0.149, 0.037, w=8, l=3)
                        lam(self.hi, t + 0.024, t + 0.262, 1.297, 1.327, 1.198, 0.053, -0.076, 0.718, 0.022, w=1, l=17)
                        lam(self.lo, t + 0.057, t + 0.211, 1.986, 2.522, 1.194, 0.046, -0.052, 0.191, 0.021, w=7, l=9)
                        lam(
                            self.body, t + 0.066, t + 0.205, 2.008, 2.496, 1.211, 0.043, -0.052, 0.192, 0.022, w=6, l=9
                        )
            else:
                lam(material, 0.062, 0.917, 0.095, 1.182, 1.073, 0.103, 0.314, 0.027, 0.102)
                lam(self.lo, 0.083, 0.956, 1.71, 2.838, 1.083, -0.068, 0.092, -0.29, 0.028)
                lam(self.clad, 0.132, 0.89, 2.126, 2.857, 1.171, -0.136, 0.151, 0.237, 0.057)
                if not coarse:
                    for j in range(6):
                        t = 0.131 + j * 0.128
                        lam(self.rail, t, t + 0.083, 0.563, 1.305, 1.185, -0.054, 0.026, 0.168, 0.041, l=8)
                        lam(self.body, t + 0.004, t + 0.079, 0.589, 1.275, 1.201, -0.054, 0.026, 0.167, 0.049, l=8)
                    lam(self.hi, 0.063, 0.856, 1.078, 1.118, 1.199, 0.045, 0.25, 0.043, 0.025, w=3)
            if coarse:
                continue
            # Glowing ports are sparse clusters flanked by dark air locks.
            for j in range(2):
                self.ports(s, h, 0.133 + 0.057 * j, 0.866 - 0.041 * j, 1.538 + 0.076 * j, 0.022, 56 - 8 * j, 1.026)
            # Slim inner ridge on the centreline between the upper leaves.
            lam(self.hi, 0.066, 0.847, 0.043, 0.063, 1.135, 0.023, 0.005, 0.036, w=2)
            for j in range(6):
                t = 0.251 + j * 0.039
                lam(
                    self.mark if j == 1 else self.rail,
                    t,
                    t + 0.023,
                    0.077,
                    0.144,
                    1.133,
                    0.008,
                    0.0,
                    0.015,
                    0.019,
                    w=2,
                    l=2,
                )
        return s

    def focus(self, a, b, r, normal=Y, pair=True):
        """A recessed optical head on two continuous rails. Part of
        the ranging equipment, separate from movable turret sockets."""
        p, q = V(a), V(b)
        x, y, z = span(p, q, normal)
        length = q - p

        def casing(span, paint, dy=0, dz=0, e=0.6):
            s = loft([(k, dy, dz, h, w) for k, h, w in span], e, p, (length, y * r, z * r))
            s.body(self.f.body, paint, 10 if self.coarse else 21, 9 if self.coarse else 20)
            return s

        casing(
            [
                (-0.095, 0.74, 0.816),
                (0.288, 0.882, 0.791),
                (0.691, 0.612, 0.649),
                (0.763, 0.584, 0.644),
                (0.946, 0.426, 0.468),
                (1, 0.337, 0.339),
            ],
            self.rail,
        )
        self.face(q, x, r * 0.316, r * 0.333, y, 2)
        casing([(0.77, 0.624, 0.626), (0.806, 0.641, 0.624), (0.84, 0.613, 0.584)], self.clad)
        if not self.coarse:
            for i in range(4):
                a = 0.696 + i * 0.03
                k = 0.682 - i * 0.014
                casing([(a, k, k), (a + 0.011, k + 0.014, k + 0.013), (a + 0.015, k, k)], self.lo if i else self.hi)
        for h in sides:
            rise = 0.57 * h
            if pair or h > 0:
                plate = casing(
                    [
                        (-0.076, 0.23, 0.534),
                        (0.007, 0.414, 0.689),
                        (0.311, 0.423, 0.797),
                        (0.624, 0.298, 0.693),
                        (0.703, 0.102, 0.531),
                    ],
                    self.body,
                    rise,
                    0,
                    0.66,
                )
                if self.yard in (1, 3):
                    self.cut(
                        [
                            (0.033, 1.033, 0.122, 0.047, 0.471),
                            (0.256, 1.079, 0.123, 0.153, 0.73),
                            (0.579, 0.996, 0.13, 0.124, 0.527),
                            (0.677, 0.799, 0.139, 0.118, 0.448),
                            (0.873, 0.59, 0.114, 0.089, 0.31),
                            (0.956, 0.424, 0.213, 0.052, 0.23),
                        ],
                        self.clad if self.yard == 1 else self.body,
                        (length, h * y * r, z * r),
                        p,
                        chamfer=0.416,
                        pattern=0,
                    )
                    if not self.coarse:
                        a = p + length * 0.168 + y * h * r * 1.192
                        k = p + length * 0.548 + y * h * r * 1.115
                        self.bar(a, k, 0.152 * r, self.rail, r * 0.381)
                        for i in range(8):
                            t = a.lerp(k, i / 7) + y * h * r * 0.085
                            self.bar(t - z * 0.213 * r, t + z * 0.277 * r, 0.092 * r, self.hi)
                if not self.coarse:
                    self.ports(plate, h, 0.088, 0.613, 1.657, 0.096, 7, 1.042)
            if self.coarse:
                continue
            self.bar(p + z * r * h * 0.784, p + length * 0.707 + z * r * h * 0.676, r * 0.114, self.hi)
            for j in range(7):
                u = 0.163 + 0.059 * j
                v = p + length * u + z * r * h * (0.827 - 0.142 * u)
                self.bar(v - y * 0.271 * r, v + y * 0.269 * r, r * 0.147, self.lo)
                self.strip(v + z * h * 0.065 * r, v + z * h * 0.072 * r + y * 0.119 * r, r * 0.038, self.ion)
            self.strip(q - length * 0.128 + z * h * r * 0.474, q + z * h * r * 0.327, r * 0.039, self.windows)

    def battery(self, a, b, normal, r, bays=6):
        """Open lower gun deck with sliding armoured ports. The recoil stops
        and power cylinders lie on a common line under the upper shield."""
        p, q = V(a), V(b)
        x, y, z = span(p, q, normal)
        length = (q - p).length
        u = length / bays
        self.cut(
            [
                (-0.062, -0.247, 0, 0.343, 0.458),
                (0.031, -0.132, 0, 0.374, 0.767),
                (0.211, -0.126, 0, 0.441, 0.846),
                (0.734, -0.068, 0, 0.416, 0.777),
                (0.957, -0.183, 0, 0.397, 0.726),
                (1.053, -0.29, 0, 0.242, 0.496),
            ],
            self.rail,
            (q - p, y * r, z * r),
            p,
            chamfer=0.317,
            pattern=0,
        )
        for k in range(bays):
            c = p + x * (k + 0.5) * u
            for h in sides:
                w = z * h * r
                self.cut(
                    [
                        (-0.481, 0.143, 0.665, 0.247, 0.237),
                        (-0.347, 0.213, 0.64, 0.342, 0.325),
                        (0.316, 0.202, 0.628, 0.232, 0.271),
                        (0.49, 0.082, 0.566, 0.128, 0.261),
                    ],
                    self.clad if (k + h) % 4 == 0 else self.body,
                    (x * u, y * r, w),
                    c,
                    pattern=0,
                )
                if self.coarse:
                    continue
                self.bar(
                    c + x * 0.392 * u + w * 0.484 + y * 0.365 * r,
                    c + x * 0.392 * u + w * 0.721 - y * 0.179 * r,
                    r * 0.092,
                    self.hi,
                    r * 0.162,
                )
                t = c + w * 0.609 + y * 0.509 * r
                self.bar(t - x * u * 0.349, t + x * u * 0.153, 0.069 * r, self.lo, 0.217 * r)
                self.strip(t - x * u * 0.318 + y * r * 0.041, t - x * u * 0.131 + y * r * 0.041, r * 0.027)
            if self.coarse:
                continue
            t = c + y * 0.309 * r
            self.bar(t - x * u * 0.433, t + x * u * 0.464, r * 0.186, self.glass, 0.476 * r)
            for j in range(3):
                off = z * (j - 1) * 0.139 * r
                self.bar(t + off - x * 0.31 * u, t + off + y * 0.247 * r - x * 0.349 * u, 0.093 * r, self.hi)
                self.strip(
                    t + off + y * 0.26 * r - x * 0.349 * u,
                    t + off + y * 0.293 * r - x * 0.349 * u,
                    0.054 * r,
                    self.ion,
                )
            self.bar(t + x * 0.281 * u + z * r * 0.497, t + x * 0.281 * u - z * r * 0.497, r * 0.184, self.body)
