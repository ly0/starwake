"""Equipment for the trading fleet, with local service and cargo directions.

Work markings follow the face of the compartment. The mouth of a hold is
an actual recessed structure. Its sill, header, shutter and rails step
back in the same order when the ship switches to its distant geometry.
"""

from math import tau

from capitol import Arsenals
from hullsmith import V, Y, Z, halo, loft, sides, span

# Enamel, keels, pale edges, joint strip, roof panels, work lamps.
works = (
    (0xC3A174, 0x624437, 0xEAE1C7, 0x231D23, 0x845C32, 0xFFF2C1),
    (0x945942, 0x493131, 0xCB996D, 0x1E1C23, 0x893224, 0xFFE293),
    (0x70867E, 0x2C4345, 0xABD2BF, 0x18212D, 0x22646D, 0xC2FFDF),
    (0x667D95, 0x303E51, 0xBAC5CA, 0x131F2B, 0x344F7D, 0x99E2FF),
)
oxide = 0xA44933
black = 0x0C111A
amber = 0xF6AF39
lemon = 0xFFE675
graphite = 0x313237
twilight = 0x434752


class Cargo(Arsenals):
    def __init__(self, f):
        super().__init__(f)
        self.body, self.lo, self.hi, self.rail, self.clad, self.work = works[f.school]
        if f.line in ('DT', 'JF', 'BR'):
            self.body, self.hi, self.clad = (
                (0x7E5C4C, 0xD7AA7B, 0x793235),
                (0x795344, 0xCD976A, 0x543231),
                (0x485B56, 0x8BA29C, 0x285157),
                (0x394D61, 0x97ADBA, 0x212B43),
            )[f.school]
        if f.line in ('MB', 'EX'):
            self.body, self.hi, self.clad = (
                ((0xA07A38, 0xD4B77A, 0x614B2E), (0xBC8041, 0xE3BD85, 0x783B2D), (0xA49056, 0xDDD2A6, 0x506A62)),
                ((0x7D5530, 0xC99445, 0x71432F), (0x8E6135, 0xD7B77C, 0x864335), (0x647065, 0xCAC38E, 0x6D653B)),
            )[f.line == 'EX'][f.school]
            self.rail = 0x191D25
            self.lo = 0x3D3E42
            self.work = 0xFFE1A6

    def hatch(self, at, opening, h, w, up=Y, shutter=False, stripe=None):
        """Open apron or shuttered door, built outward from the mounting plane.
        h and w are half-spans. The long rail is parallel to local width."""
        p = V(at)
        z, x, y = span(p, p + opening, up)
        r = min(w, h)
        col = stripe or self.clad

        def vec(a, b, c):
            return p + x * h * a + y * w * b + z * r * c

        def leaf(c, a, b, u, v, d, q, k=0.188, lamp=False):
            e = k * r
            j = e / h
            l = e / w
            outline = [(a + j, u), (b - j, u), (b, u + l), (b, v - l), (b - j, v), (a + j, v), (a, v - l), (a, u + l)]
            self.plate(c, [vec(i, t, d) for i, t in outline], q * r, z, 0.047, self.light if lamp else self.slab)

        leaf(self.rail, -1.04, 1.04, -1.04, 1.04, 0.056, 0.39, 0.271)
        leaf(self.lo, -1, 1, -1, 1, 0.222, 0.138, 0.256)
        leaf(col, -0.923, 0.923, -0.933, 0.933, 0.308, 0.111, 0.218)
        leaf(black, -0.864, 0.864, -0.887, 0.887, 0.354, 0.051, 0.208)
        for v in sides:
            a, b = sorted((v * 0.806, v * 1.06))
            leaf(self.body, a, b, -0.839, 0.839, 0.423, 0.392, 0.096)
            a, b = sorted((v * 0.812, v * 1.07))
            leaf(self.hi, -0.779, 0.779, a, b, 0.373, 0.291, 0.117)
            if self.coarse:
                continue
            a, b = sorted((v * 0.787, v * 0.853))
            leaf(self.lo, a, b, -0.819, 0.819, 0.557, 0.211, 0.021)
            leaf(self.work, a, b, -0.571, 0.093, 0.666, 0.024, 0.014, True)
            for j in range(6):
                u = -0.634 + 0.214 * j
                self.bar(vec(u, v * 0.839, 0.479), vec(u + 0.067, v * 0.966, 0.482), r * 0.057, self.rail)
            for j in range(4):
                u = 0.184 + 0.152 * j
                self.strip(vec(v * 0.821, u, 0.666), vec(v * 0.821, u + 0.068, 0.666), r * 0.038, self.work)
            for sign in sides:
                a, b = sorted((v * 0.73, v * 0.931))
                u, t = sorted((sign * 0.66, sign * 0.799))
                leaf(self.lo, a, b, u, t, 0.517, 0.253, 0.041)
                self.bar(vec(v * 0.82, sign * 0.729, 0.682), vec(v * 0.924, sign * 0.73, 0.684), r * 0.083, col)
        if shutter:
            leaf(graphite, -0.766, 0.766, -0.794, 0.794, 0.39, 0.035, 0.145)
            for k in sides:
                u, t = sorted((k * 0.023, k * 0.723))
                leaf(self.lo, -0.697, 0.697, u, t, 0.412, 0.069, 0.098)
                if self.coarse:
                    continue
                for j in range(5):
                    a = -0.684 + j * 0.276
                    leaf(self.body if j != 1 else col, a, a + 0.231, u + 0.02, t - 0.02, 0.452, 0.051, 0.034)
                    self.bar(vec(a + 0.056, u + 0.036, 0.472), vec(a + 0.055, t - 0.04, 0.471), 0.024 * r, self.rail)
        elif not self.coarse:
            # Guide lights lengthen towards the sill.
            for k in sides:
                for j in range(5):
                    a = 0.34 + 0.084 * j
                    u = k * (0.311 + 0.094 * j)
                    self.strip(vec(-a, u, 0.39), vec(-a - 0.044, u, 0.397), r * (0.016 + 0.006 * j), self.ion)
                self.bar(vec(-0.768, k * 0.69, 0.512), vec(-0.739, k * 0.297, 0.374), 0.047 * r, self.hi)

    def vat(self, a, b, r, c=None, up=Y, pendant=False, marks=4):
        """Insulated process vessel. The bands sit at the pressure
        transitions. A service line takes the load from both bosses."""
        p, q = V(a), V(b)
        u, v, w = span(p, q, up)
        v *= r
        w *= r
        length = q - p
        n, m = (8, 10) if self.coarse else (27, 28)
        paint = c or self.body
        k = 0.926 if pendant else 0.638
        tin = loft(
            [
                (0, 0, 0, 0.309, 0.316),
                (0.066, 0, 0, 0.71, 0.739),
                (0.214, 0, 0, 0.913, 0.946),
                (0.477, 0, 0, 0.951, 1.013),
                (0.798, 0, 0, 0.871, 0.939),
                (0.929, 0, 0, 0.672, 0.682),
                (1, 0, 0, 0.304, 0.344),
            ],
            k,
            p,
            (length, v, w),
        )
        tin.body(self.f.body, self.lo, n, m)
        for j in range(6):
            l = j * tau / 6
            tin.patch(
                self.casing,
                paint if j != 2 else self.clad,
                0.071,
                0.927,
                l + 0.017,
                l + 1.025,
                7 if self.coarse else 18,
                2 if self.coarse else 6,
                1.049,
                0.874,
                0.038,
                skew=0.031,
                arch=0.021,
                rise=0.029,
            )
        for t, rho in ((0.184, 0.962), (0.807, 0.941)):
            center = p + length * t
            halo(
                self.casing,
                self.rail,
                center,
                (v.normalized(), w.normalized()),
                r * rho,
                (0.114 * r, 0.148 * r),
                n=m,
                m=6,
                e=0.493,
            )
            if not self.coarse:
                halo(
                    self.slab,
                    self.hi,
                    center,
                    (v.normalized(), w.normalized()),
                    r * (rho + 0.064),
                    (0.081 * r, 0.103 * r),
                    n=m,
                    m=7,
                    e=0.414,
                )
                halo(
                    self.lines,
                    self.clad,
                    center,
                    (v.normalized(), w.normalized()),
                    r * (rho + 0.125),
                    (0.027 * r, 0.039 * r),
                    n=m,
                    m=6,
                    e=0.6,
                )
        if self.coarse:
            return
        for j in range(marks):
            s = 0.304 + j * 0.367 / marks
            tin.patch(
                self.casing,
                self.hi if j != 0 else self.rail,
                s,
                s + 0.247 / marks,
                0.977,
                1.479,
                3,
                4,
                1.082,
                0.99,
                0.027,
            )
        for t, sign in ((0, -1), (1, 1)):
            mid = p + length * t
            self.journal(mid, u * sign, 0.316 * r, 0.389, False)
            self.strip(mid + u * sign * 0.084 * r, mid + u * sign * 0.096 * r, 0.103 * r, self.work)
        self.bar(p + 0.16 * length + 0.949 * v, q - 0.198 * length + 0.951 * v, 0.137 * r, self.rail)
        for sign in sides:
            a = p + 0.166 * length + 1.034 * v + sign * 0.165 * w
            b = p + 0.772 * length + 1.036 * v + sign * 0.165 * w
            self.bar(a, b, 0.081 * r, self.hi)
            self.bar(a, a - v * 0.333, 0.087 * r, self.clad)
            self.bar(b, b - v * 0.361, 0.088 * r, self.clad)
            self.strip(a + (b - a) * 0.16, a + (b - a) * 0.324, 0.091 * r, self.work)

    def module(self, a, b, h, w, paint=None, up=Y, access=Z, stations=4):
        """Palletised dry hold with recessed ribs, illuminated lock marks
        and a pair of painted runners. The shoulder bears on the keel."""
        p, q = V(a), V(b)
        u, v, z = span(p, q, up)
        r = min(w, h)
        length = (q - p).length
        step = length / stations
        tone = paint or self.body
        direction = 1 if access.dot(z) >= 0 else -1

        def P(t, dy, dz):
            return p + (q - p) * t + v * (dy * h) + z * (dz * w)

        self.cut(
            [
                (0, 0, 0, 0.771, 0.747),
                (0.047, 0, 0, 0.898, 0.938),
                (0.948, 0, 0, 0.896, 0.936),
                (1, 0, 0, 0.79, 0.705),
            ],
            self.rail,
            (q - p, v * h, z * w),
            p,
            chamfer=0.261,
            pattern=0,
        )
        for k in range(stations):
            f = (k + 0.495) / stations
            self.cut(
                [(0.014, 0, 0, 0.944, 0.95), (0.103, 0, 0, 1, 1), (0.854, 0, 0, 1, 1), (0.977, 0, 0, 0.943, 0.937)],
                tone if k != 0 else self.clad,
                (u * step, v * h, z * w),
                P(k / stations, 0, 0),
                chamfer=0.211,
                pattern=0,
            )
            if self.coarse:
                continue
            side = direction
            left = P(f - 0.351 / stations, -0.567, side * 1.006)
            right = P(f + 0.342 / stations, 0.561, side * 1.006)

            def panel(c, x0, x1, y0, y1, depth, zs, f=f, side=side):
                self.plate(
                    c,
                    [P(f + x / stations, y, zs * side) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))],
                    w * depth,
                    z * side,
                    0.089,
                )

            panel(self.rail, -0.349, 0.334, -0.627, 0.609, 0.063, 1.008)
            panel(tone, -0.317, 0.308, -0.566, 0.481, 0.047, 1.048)
            for j in range(4):
                x = -0.243 + j * 0.147
                panel(self.lo, x - 0.029, x + 0.021, -0.523, 0.466, 0.056, 1.057)
                panel(self.hi, x + 0.017, x + 0.058, -0.526, 0.468, 0.034, 1.069)
            for j in sides:
                sidepoint = P(f, 0.717 * j, 1.018 * side)
                self.bar(sidepoint - step * 0.443 * u, sidepoint + step * 0.441 * u, r * 0.088, self.lo)
                self.bar(
                    sidepoint - step * 0.264 * u, sidepoint + step * 0.262 * u, r * 0.113, tone if j < 0 else self.hi
                )
                self.bar(
                    P(f + 0.406 * j / stations, 0.713, 1.013 * side),
                    P(f + 0.406 * j / stations, -0.717, 1.013 * side),
                    r * 0.093,
                    self.lo,
                )
                self.strip(
                    sidepoint + z * side * r * 0.059 - u * 0.073 * step,
                    sidepoint + z * side * r * 0.059 + u * 0.081 * step,
                    0.031 * r,
                    self.work,
                )
            self.bar(left - z * side * 0.14 * r, left + h * v * 0.401, 0.071 * r, self.lo)
            self.bar(right - z * side * 0.12 * r, right - h * v * 0.418, 0.083 * r, self.lo)
            self.plate(
                self.lo,
                [
                    P(f + x / stations, 1.009, zz)
                    for x, zz in ((-0.323, -0.353), (0.321, -0.353), (0.312, 0.341), (-0.311, 0.341))
                ],
                0.053 * r,
                v,
                0.101,
            )
            for j in range(4):
                mid = P(f, 1.051, 0.124 * j - 0.238)
                self.bar(mid - step * 0.234 * u, mid + step * 0.234 * u, r * 0.041, self.hi if j == 0 else tone)
        for side in sides:
            mid = P(0.031, 0.766 * side, 1.013 * direction)
            self.bar(mid, P(0.971, 0.766 * side, 1.013 * direction), r * 0.087, self.hi)
        self.bar(P(0.069, -0.961, 0), P(0.941, -0.961, 0), r * 0.153, self.lo)

    def crane(self, base, hinge, edge, toe, width, side=Z, c=None):
        """A slim jointed cargo davit with return housings and winch."""
        p, q, r, t = map(V, (base, hinge, edge, toe))
        paint = c or self.body
        self.forged(p, q, width * 0.612, width * 0.942, self.lo, side, 0.64)
        self.forged(q, r, width * 0.559, width * 0.603, paint, side, 0.569)
        self.forged(r, t, width * 0.337, width * 0.489, self.clad, side, 0.771, 0)
        self.journal(q, side, width * 0.793, 0.673)
        self.journal(r, side, width * 0.557, 0.65)
        self.bar(
            p.lerp(q, 0.202) + side * 0.637 * width, q.lerp(r, 0.349) + side * 0.298 * width, width * 0.268, self.hi
        )
        if self.coarse:
            return
        for k in sides:
            off = side * k * width * 0.474
            a = q + off
            b = r + off * 0.67
            self.bar(a, b, width * 0.107, self.rail)
            self.bar(a + (r - q) * 0.041, a + (r - q) * 0.482, 0.178 * width, self.hi)
            self.bar(b, b + (t - r) * 0.893, 0.112 * width, self.rail)
            self.strip(b + (t - r) * 0.81, b + (t - r) * 0.923, 0.119 * width, self.work)
        self.journal(t, side, 0.277 * width, 0.789)
        self.bar(t + side * width * 0.53, t - side * width * 0.551, width * 0.277, self.rail)
        self.strip(t + side * width * 0.447, t + side * width * 0.581, width * 0.292, amber)

    def fieldrail(self, a, b, w, normal=Y, n=9):
        """An external conduit with the induction stages of a jump drive."""
        p, q = V(a), V(b)
        u, v, z = span(p, q, normal)
        self.forged(p, q, w * 0.463, w * 0.887, self.rail, v, 0.84)
        for j in sides:
            a = p + z * (w * 0.721 * j)
            b = q + z * (w * 0.721 * j)
            self.bar(a, b, w * 0.342, self.lo)
            self.strip(a + v * (w * 0.171), b + v * (w * 0.171), w * 0.089, self.ion)
        pitch = (q - p).length / n
        for j in range(n):
            r = p + u * pitch * (j + 0.11)
            self.cut(
                [
                    (0.012, 0.433, 0, 0.222, 0.713),
                    (0.091, 0.394, 0, 0.451, 0.946),
                    (0.442, 0.372, 0, 0.431, 1.039),
                    (0.714, 0.419, 0, 0.251, 0.838),
                ],
                self.hi if j in (0, n - 1) else self.body,
                (u * pitch, v * w, z * w),
                r,
                chamfer=0.474,
                pattern=0,
            )
            if self.coarse:
                continue
            s = r + v * w * 0.384 + u * pitch * 0.726
            self.strip(s - z * 0.741 * w, s + z * 0.741 * w, 0.147 * w, self.ion)
            k = r + v * w * 0.831 + u * pitch * 0.276
            self.bar(k - z * 0.563 * w, k + z * 0.563 * w, 0.121 * w, self.lo)
            self.bar(k - z * 0.453 * w, k - z * 0.326 * w, 0.156 * w, self.clad)

    def sluice(self, a, b, r, normal=Y, n=9, reinforced=False):
        """Feed apron and crushers under the rotating collector deck.
        Vector a to b points from the transfer pipe to the outboard lip.
        Only fixed machinery belongs here. The renderer places and aims
        the actual surveying and mining units on the upper plating."""
        p, q = V(a), V(b)
        u, v, z = span(p, q, normal)
        length = (q - p).length

        def pt(x, y, w):
            return p + (q - p) * x + (v * y + z * w) * r

        def casting(sections, paint, sign, root, bevel):
            # The backing plate offsets are absolute, so keep the axis unit length.
            scaled = [(x * length, y, w, h, b) for x, y, w, h, b in sections]
            self.cut(scaled, paint, (u, r * v, r * z * sign), root, bevel)

        def roller(center, along, half, thick, paint, detail=True):
            tube = loft(
                [(0, 0, 0, 0.861, 0.861), (0.076, 0, 0, 1, 1), (0.938, 0, 0, 1, 1), (1, 0, 0, 0.817, 0.817)],
                1,
                center - half * along,
                (2 * half * along, v * thick, along.cross(v) * thick),
            )
            tube.body(self.slab, paint, 3, 8 if self.coarse else 16)
            if self.coarse or not detail:
                return
            for side in sides:
                t = 0.049 if side < 0 else 0.897
                tube.patch(self.slab, self.lo, t, t + 0.061, -0.014, tau + 0.014, 2, 14, 1.071, 0.962)

        casting(
            [
                (-0.036, -0.048, 0, 0.533, 0.574),
                (0.132, -0.161, 0, 0.652, 0.909),
                (0.635, -0.25, 0, 0.53, 1),
                (0.905, -0.247, 0, 0.419, 0.979),
                (1.014, -0.299, 0, 0.289, 0.856),
            ],
            self.rail,
            1,
            p,
            0.43,
        )
        for sign in sides:
            casting(
                [
                    (-0.019, 0.105, 0.473, 0.322, 0.271),
                    (0.241, 0.161, 0.807, 0.376, 0.296),
                    (0.668, 0.127, 0.904, 0.363, 0.253),
                    (0.913, 0.046, 0.976, 0.376, 0.202),
                    (1.037, -0.094, 0.926, 0.179, 0.134),
                ],
                self.body if sign == 1 else self.clad,
                sign,
                p,
                0.573,
            )
            roller(pt(0.572, 0.469, 0.883 * sign), u, 0.269 * length, 0.066 * r, graphite)
            self.strip(pt(0.316, 0.516, 0.914 * sign), pt(0.61, 0.514, 0.939 * sign), 0.037 * r, self.work)
            self.journal(pt(0.863, 0.044, 1.079 * sign), z * sign, 0.242 * r, 0.526, False)
            if self.coarse:
                continue
            for j in range(6):
                f = 0.421 + 0.069 * j
                self.plate(
                    black if j % 2 else lemon,
                    [
                        pt(f + x, 0.529 - 0.261 * (f - 0.426), w * sign)
                        for x, w in ((-0.035, 0.747), (-0.005, 0.747), (0.047, 1.043), (0.011, 1.043))
                    ],
                    r * 0.057,
                    v,
                    0.053,
                )
            for j in range(3):
                f = 0.644 + 0.074 * j
                self.bar(pt(f, 0.343, 0.965 * sign), pt(f, 0.563, 0.965 * sign), r * 0.06, self.rail)
            self.bar(pt(0.619, 0.567, 0.965 * sign), pt(0.821, 0.567, 0.965 * sign), r * 0.049, graphite)
        roller(pt(0.934, 0.079, 0), z, 0.971 * r, 0.226 * r, self.hi)
        roller(pt(0.313, 0.327, 0), z, 0.773 * r, 0.249 * r, self.lo)
        if reinforced:
            casting(
                [
                    (0.082, 0.341, 0, 0.231, 0.767),
                    (0.242, 0.484, 0, 0.311, 0.96),
                    (0.382, 0.516, 0, 0.246, 0.936),
                    (0.547, 0.454, 0, 0.119, 0.724),
                ],
                self.hi,
                1,
                p,
                0.741,
            )
            self.heat(pt(0.246, 0.718, 0), pt(0.433, 0.686, 0), v, 0.339 * r, 5)
        if self.coarse:
            return
        for j in range(n):
            f = 0.383 + 0.482 * j / n
            y = 0.419 - (f - 0.383) * 0.311
            roller(
                pt(f, y, 0), z, 0.756 * r, min(0.177 * length / n, 0.091 * r), self.lo if j % 4 else self.body, False
            )
        for sign in sides:
            for j in range(4):
                m = 0.149 + 0.167 * j
                self.forged(
                    pt(0.958, 0.101, m * sign),
                    pt(1.061, -0.044, m * sign),
                    0.092 * r,
                    0.067 * r,
                    graphite,
                    v,
                    0.338,
                    0,
                )
                self.strip(pt(0.973, 0.137, m * sign), pt(1.026, 0.059, m * sign), 0.034 * r, amber)
