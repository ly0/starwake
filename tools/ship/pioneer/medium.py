"""Multi-deck pressure hulls. Local +X is forward, +Y dorsal, +Z starboard."""

from math import cos, pi, sin, tau

from hullsmith import Stocks, V, X, Y, Z, graphite, loft, octagon, sides, silver, span

# Large masses carry the yard's base metal. Painted identification panels
# and the optical, maintenance and engine lights keep the ship's own livery.
hues = (
    (0xD8C8A7, 0x644027, 0xF4E8CD, 0x2A2427, 0xAE7433, 0x302534),
    (0x753C2B, 0x48342A, 0xAE7755, 0x211F20, 0x913923, 0x28252C),
    (0x68827F, 0x30404C, 0xADC1BD, 0x172630, 0x326560, 0x121D24),
    (0x627486, 0x344153, 0xA6B7B9, 0x162331, 0x2D405A, 0x11212E),
)


class Docks(Stocks):
    def __init__(self, f):
        super().__init__(f)
        self.body, self.lo, self.hi, self.rail, self.clad, self.glass = hues[self.yard]
        self.warship = f.size >= 570

    def arc(
        self, sections, c=None, style=0, detail=2, axes=(X, Y, Z), at=(0, 0, 0), camber=0.0, shape=None, visor=None
    ):
        """Continuous backing and curved ceramic, titanium or ceramic-metal plates.

        A fairing can carry an exposed cathedral spine, interleaved cheek
        shields, or horizontal armoured belts above a service gallery.
        """
        tone = c or self.body
        e = shape or (0.789, 0.628, 0.968, 0.391)[self.yard]
        s = loft(sections, e, at, axes, camber=camber)
        far = self.coarse
        m = (12 if far else 30) if detail > 1 else 10 if far else 18
        s.body(self.f.body, self.rail if detail else tone, m, m)
        if visor:
            self.instruments(s, axes[0], visor)
        if not detail:
            return s
        full = detail > 1
        n = 7 if far else 24 if full else 15
        b = 3 if far else 11 if full else 6
        # Central shielding and the flexible gasket under its rolled edge.
        dome = self.clad if self.yard == 0 else self.lo
        center = (0.485, 0.231, 0.726, 0.378)[style]
        s.patch(self.casing, dome, 0.055, 0.95, -center, center, n, b, 1.054, 0.936, rise=0.056, taper=0.394)
        for side in sides:

            def panel(c, start, end, lo, hi, r=1.077, bend=0.0, skew=0.0, reduce=0.0, p=n, q=b, raise_=0.0, side=side):
                a, z = sorted((lo * side, hi * side))
                s.patch(
                    self.casing,
                    c,
                    start,
                    end,
                    a,
                    z,
                    p,
                    q,
                    r,
                    0.943,
                    0.037,
                    skew * side,
                    bend,
                    0,
                    raise_,
                    reduce * side,
                )

            if style == 0:
                panel(tone, 0.087, 0.936, 0.437, 1.488, 1.079, 0.281, -0.103, 0.072, raise_=0.086)
                panel(self.lo, 0.066, 0.944, 1.452, 2.31, 1.043, 0.17, 0.115, -0.237)
                panel(self.hi, 0.116, 0.929, 2.118, 3.154, 1.102, 0.017, 0.125, -0.143, raise_=0.059)
                if not far:
                    panel(self.clad, 0.106, 0.918, 0.473, 0.567, 1.153, 0.281, -0.088, 0.126, q=2, raise_=0.062)
                    panel(self.lo, 0.176, 0.885, 0.613, 0.658, 1.163, 0.281, -0.109, 0.133, q=2, raise_=0.049)
                    panel(self.clad, 0.141, 0.929, 2.19, 2.297, 1.193, 0.114, 0.112, -0.083, q=3)
                    panel(self.mark, 0.749, 0.778, 0.787, 1.29, 1.187, 0, -0.078, q=4, p=3)
                    panel(self.hi, 0.781, 0.791, 0.776, 1.3, 1.185, 0, -0.073, q=4, p=2)
                    self.ports(s, side, 0.097, 0.882, 1.759, 0.068, 32 if full else 15, 1.104)
                    self.ports(s, side, 0.282, 0.757, 1.974, 0.032, 19, 1.104)
            elif style == 1:
                panel(self.clad, 0.071, 0.933, 0.17, 0.982, 1.093, 0.497, -0.077, 0.19, raise_=0.111)
                panel(tone, 0.133, 0.867, 0.941, 2.053, 1.098, 0.327, -0.213, -0.274, raise_=0.123)
                panel(tone, 0.254, 0.945, 1.98, 3.213, 1.072, 0.12, 0.073, -0.29, raise_=0.094)
                if not far:
                    panel(self.hi, 0.184, 0.917, 0.824, 0.931, 1.151, 0.688, -0.081, 0.086, q=2, raise_=0.071)
                    panel(self.clad, 0.183, 0.953, 2.171, 2.331, 1.158, 0.092, 0.078, -0.27, q=3, raise_=0.077)
                    panel(self.hi, 0.248, 0.779, 2.682, 2.725, 1.199, 0.003, 0.118, -0.347, q=2)
                    self.ports(s, side, 0.167, 0.864, 1.655, 0.045, 31 if full else 17, 1.198)
                    for i in range(5 if full else 3):
                        t = 0.198 + 0.078 * i
                        panel(self.lo, t, t + 0.058, 0.992, 1.431, 1.219, 0.138, 0.128, -0.11, p=5, q=4)
                        panel(self.hi, t + 0.057, t + 0.068, 0.985, 1.429, 1.24, 0.133, 0.127, -0.11, p=2, q=4)
            else:
                panel(tone, 0.051, 0.927, 0.644, 1.406, 1.088, 0.219, -0.084, -0.053, raise_=0.073)
                panel(self.clad, 0.139, 0.879, 1.784, 2.345, 1.122, 0.043, 0.199, -0.033)
                panel(tone, 0.097, 0.933, 2.292, 3.13, 1.05, 0.034, 0.102, 0.034, raise_=0.098)
                if not far:
                    panel(self.hi, 0.091, 0.864, 1.294, 1.355, 1.141, 0.202, -0.077, -0.085, q=2, raise_=0.068)
                    panel(self.lo, 0.06, 0.947, 2.429, 2.512, 1.149, 0.112, 0.091, -0.126, q=2)
                    if not full:
                        # Run recessed tracks over the crown of a narrow arm.
                        panel(self.rail, 0.188, 0.824, 0.311, 0.441, 1.132, 0.312, -0.048, -0.069, p=17, q=3)
                        panel(self.hi, 0.209, 0.804, 0.328, 0.368, 1.152, 0.316, -0.052, -0.064, p=17, q=2)
                        panel(self.lo, 0.293, 0.775, 0.089, 0.127, 1.12, 0.21, 0.033, -0.023, p=14, q=2)
                        for i in range(3):
                            j = 0.351 + 0.048 * i
                            panel(self.lo, j, j + 0.033, 0.115, 0.367, 1.154, 0.13, -0.041, -0.016, p=3, q=3)
                            panel(self.body, j + 0.006, j + 0.02, 0.124, 0.339, 1.173, 0.11, -0.036, -0.01, p=2, q=3)
                    self.ports(s, side, 0.167, 0.807, 1.442, 0.042, 35 if full else 22, 1.144)
                    self.ports(s, side, 0.151, 0.821, 1.615, 0.058, 28 if full else 19, 1.071)
                    for j in range(6 if full else 3):
                        q = 0.238 + 0.077 * j
                        panel(self.lo, q, q + 0.071, 1.892, 2.26, 1.174, 0.201, 0.067, -0.223, p=3, q=4)
                        panel(self.hi, q, q + 0.045, 1.914, 2.19, 1.195, 0.236, 0.067, -0.214, p=3, q=4)
            if full and not far:
                self.wafer(s, side, style, tone)
        if full and not far:
            line = self.f.line
            if line in ('RE', 'BO', 'MX', 'BA'):
                # Continuous optical bench on long range and low profile craft.
                for i in sides:
                    a, b = sorted((i * 0.113, i * 0.219))
                    s.patch(
                        self.casing,
                        self.rail,
                        0.122,
                        0.854,
                        a,
                        b,
                        26,
                        5,
                        1.092,
                        0.952,
                        taper=0.536,
                        rise=0.051,
                        curl=-i * 0.044,
                    )
                    s.patch(
                        self.casing,
                        self.hi,
                        0.133,
                        0.827,
                        a + 0.033,
                        b - 0.034,
                        26,
                        3,
                        1.102,
                        0.939,
                        taper=0.465,
                        rise=0.056,
                        curl=-i * 0.03,
                    )
                    self.ports(s, i, 0.159, 0.626, 0.171, 0.047, 16, 1.173)
                s.patch(self.casing, self.clad, 0.254, 0.713, -0.081, 0.081, 19, 4, 1.13, 0.947, arch=0.093)
            elif line in ('LL', 'IC', 'CO', 'MR', 'PX'):
                for i in sides:
                    a, b = sorted((i * 0.034, i * 0.263))
                    for j in range(3):
                        t = 0.133 + 0.226 * j
                        s.patch(self.casing, self.lo, t, t + 0.219, a, b, 9, 4, 1.121, 0.934, skew=-i * 0.049)
                        s.patch(
                            self.casing,
                            tone,
                            t + 0.007,
                            t + 0.189,
                            a + 0.011,
                            b - 0.011,
                            9,
                            4,
                            1.134,
                            0.934,
                            skew=-i * 0.049,
                            rise=0.027,
                        )
                    s.patch(self.casing, self.mark, 0.76, 0.887, a + 0.074, b - 0.074, 7, 3, 1.153, 0.933, arch=0.029)
            else:
                n = 9 if self.warship else 6
                for j in range(n):
                    x = 0.169 + 0.456 * j / n
                    w = 0.344 / n
                    s.patch(self.casing, self.rail, x, x + w, -0.18, 0.18, 5, 5, 1.117, 0.971, arch=-0.036)
                    s.patch(
                        self.casing,
                        self.hi if line != 'HX' else self.body,
                        x,
                        x + 0.551 * w,
                        -0.145,
                        0.145,
                        3,
                        5,
                        1.134,
                        1.007,
                        arch=-0.036,
                    )
                s.patch(self.casing, self.mark, 0.822, 0.852, -0.276, 0.276, 4, 7, 1.118, 0.916, arch=0.061)
        return s

    def conning(self, x, y, z, r=1.0, normal=Y, fore=X, tilt=0):
        """Overhanging command deck with a narrow shaded strip of glazing."""
        normal = V(normal).normalized()
        lateral = V(fore).cross(normal).normalized()
        forward = normal.cross(lateral)
        axes = (forward * r, normal * r, lateral * r)
        p = V((x, y, z))
        self.cut(
            [
                (-0.617, -0.111, 0, 0.154, 0.137),
                (-0.439, 0.008, 0, 0.298, 0.218),
                (0.151, 0.044, 0, 0.213, 0.164),
                (0.534, -0.078, 0, 0.134, 0.073),
            ],
            self.lo,
            axes,
            p,
            pattern=0,
        )
        if self.yard in (0, 2):
            dome = loft(
                [
                    (-0.554, 0.191, 0, 0.06, 0.08),
                    (-0.219, 0.249, tilt, 0.164, 0.384),
                    (0.147, 0.231, tilt, 0.159, 0.336),
                    (0.469, 0.204, 0, 0.082, 0.164),
                    (0.587, 0.162, 0, 0.033, 0.066),
                ],
                0.738,
                p,
                axes,
            )
            dome.body(self.f.body, self.glass, 7 if self.coarse else 17, 12 if self.coarse else 20)
            dome.patch(self.casing, self.hi, 0.047, 0.873, -1.242, 1.242, 11, 10, 1.14, taper=0.147, arch=0.091)
            for h in sides:
                self.ports(dome, h, 0.142, 0.921, 1.649, 0.14, 23, 1.08)
        else:
            self.cut(
                [
                    (-0.446, 0.184, tilt, 0.107, 0.251),
                    (-0.279, 0.237, tilt, 0.121, 0.456),
                    (0.191, 0.211, tilt, 0.116, 0.499),
                    (0.359, 0.171, tilt, 0.073, 0.276),
                ],
                self.glass,
                axes,
                p,
                pattern=0,
            )
            self.cut(
                [
                    (-0.559, 0.291, tilt, 0.051, 0.303),
                    (-0.211, 0.379, tilt, 0.066, 0.483),
                    (0.35, 0.299, tilt, 0.043, 0.544),
                    (0.424, 0.231, tilt, 0.019, 0.354),
                ],
                self.body,
                axes,
                p,
                pattern=0,
            )
            for h in sides:
                a = p + lateral * (h * 0.357 + tilt) * r + normal * 0.174 * r + forward * 0.389 * r
                self.bar(a, a + normal * 0.097 * r, 0.061 * r, self.hi)
                if self.coarse:
                    continue
                for j in range(8):
                    t = (
                        p
                        + lateral * (tilt + h * (0.467 + 0.005 * j)) * r
                        + normal * (0.244 - j * 0.003) * r
                        + forward * (-0.223 + 0.051 * j) * r
                    )
                    self.bar(t, t - lateral * h * 0.126 * r, 0.036 * r, self.glass)
                    self.strip(t, t + forward * 0.034 * r, 0.022 * r)
        if self.coarse:
            return
        for j in range(3):
            a = p + forward * (-0.33 + 0.12 * j) * r + normal * 0.299 * r + lateral * tilt * r
            t = a + normal * r * (0.127 if j != 1 else 0.314) - forward * 0.036 * r
            self.bar(a, t, 0.055 * r, self.rail)
            self.bar(t, t + normal * 0.092 * r, 0.028 * r, self.hi)
            self.strip(t + normal * 0.092 * r, t + normal * 0.112 * r, 0.026 * r, self.ion)

    def heat(self, a, b, normal, r, stacks=6, slant=0.17):
        """A sunken louvre bank set proud of a deck or gantry."""
        p, q = V(a), V(b)
        x, y, z = span(p, q, normal)
        length = (q - p).length
        at = (x * length, y * r, z * r)
        self.cut(
            [(0, 0, 0, 0.27, 0.927), (0.088, 0, 0, 0.397, 1), (0.937, 0, 0, 0.395, 1), (1.0, 0, 0, 0.281, 0.797)],
            graphite,
            at,
            p,
            pattern=0,
        )
        for sign in sides:
            off = z * r * sign * 0.948
            self.bar(p + off, q + off, 0.169 * r, self.hi)
        if self.coarse:
            return
        pitch = length / (stacks + 1)
        for j in range(stacks):
            t = p + x * pitch * (0.74 + j)
            self.cut(
                [
                    (-0.894, 0.41, 0, 0.219, 0.38),
                    (-0.761, 0.45, 0, 0.237, 0.47),
                    (0.71, 0.45, 0, 0.237, 0.47),
                    (0.911, 0.406, 0, 0.127, 0.421),
                ],
                self.lo if j % 4 else self.body,
                (z * r, y * r + x * slant * pitch, -x * pitch * 0.67),
                t,
                pattern=0,
            )
            a = t + y * 0.655 * r + x * slant * pitch * 0.707
            self.bar(
                a - z * 0.779 * r,
                a + z * 0.779 * r,
                min(0.12 * r, 0.129 * pitch),
                self.clad if self.yard != 3 else silver,
            )
            self.strip(
                t + y * 0.412 * r + x * 0.447 * pitch - z * 0.418 * r,
                t + y * 0.412 * r + x * 0.447 * pitch + z * 0.418 * r,
                0.061 * r,
                self.ion,
            )

    def buttress(self, a, b, r, normal=Y, c=None, neck=0.41, spine=0.0):
        """A tapered strut with a visible interruption and an edge light."""
        p, q = V(a), V(b)
        x, y, z = span(p, q, normal)
        reach = (q - p).length
        self.cut(
            [
                (0, 0, 0, 0.688, 0.369),
                (0.139, 0.046, 0.006, 1, 0.507),
                (0.539, spine, 0, 0.47, 0.337),
                (0.829, 0.035, 0, neck, 0.327),
                (1, 0, 0, 0.134, 0.289),
            ],
            c or self.body,
            (x * reach, y * r, z * r),
            p,
            pattern=1,
        )
        if not self.coarse:
            self.strip(q - x * 0.179 * r, q + x * 0.038 * r, 0.078 * r, self.ion)

    def wafer(self, s, side, style, tone):
        """A field-replaceable cover and its access walkway follow the
        actual camber of the largest cheek plate on either side of the ship.
        """
        start, end, a, b, level, taper, skew, curl, rise = (
            (0.087, 0.936, 0.437, 1.488, 1.079, 0.281, -0.103, 0.072, 0.086),
            (0.133, 0.867, 0.941, 2.053, 1.098, 0.327, -0.213, -0.274, 0.123),
            (0.051, 0.927, 0.644, 1.406, 1.088, 0.219, -0.084, -0.053, 0.073),
        )[style]

        def point(u, v, h):
            t = start + (end - start) * u + skew * (v - 0.5)
            ang = side * ((a + b) * 0.5 + curl * u + (b - a) * (v - 0.5) * (1 - taper * u))
            r = level + rise * sin(pi * u) * sin(pi * v)
            p = s.point(t, ang, r)
            return p + (p - s.frame(t)[0]).normalized() * h

        def tile(c, u, v, w, h, l=0.028, sk=0, cut=0.007, paint=None):
            edge = [
                (u, v + cut),
                (u + sk, v + h - cut),
                (u + sk + cut, v + h),
                (u + w + sk - cut, v + h),
                (u + w + sk, v + h - cut),
                (u + w, v + cut),
                (u + w - cut, v),
                (u + cut, v),
            ]
            if not cut:
                edge = edge[::2]
            vertices = [point(x, y, l * 0.39) for x, y in edge]
            n = (vertices[1] - vertices[0]).cross(vertices[-1] - vertices[0]).normalized()
            self.plate(c, vertices, l * 1.63, n, 0.047, paint)

        y = 0.647 if style == 0 else 0.714 if style == 1 else 0.31
        shifts = (0, 0.039, -0.027)[style]
        count = 11 if self.warship else 8
        for j in range(count):
            u = 0.073 + 0.821 * j / count
            w = 0.821 / count - 0.005
            tile(self.lo, u, y, w, 0.207, 0.039, shifts)
            tile(self.rail, u + 0.006, y + 0.024, w - 0.012, 0.153, 0.068, shifts, 0)
            tile(tone if j % 4 else self.hi, u + 0.008, y + 0.08, w - 0.02, 0.088, 0.073, shifts * 0.3, 0.004)
            for k in range(4):
                if (j + 3 * k) % 7 == 4:
                    continue
                x = u + 0.007 + (w - 0.02) * k / 4
                self.strip(point(x, y + 0.052, 0.065), point(x + w * 0.09, y + 0.052, 0.064), 0.009)
            if j == count - 2 or (style == 1 and j < count * 0.6):
                continue
            height = 0.264 if j % 4 else 0.382
            v = y - height - 0.044
            tile(self.clad if j % 3 == 0 else tone, u, v, w, height, 0.024, shifts * 0.15, 0.011)
            tile(self.lo, u + 0.013, v + 0.017, 0.005, height * 0.69, 0.031, 0, 0)
            tile(self.hi, u + 0.021, v + 0.037, 0.003, height * 0.658, 0.033, 0, 0)
            if j % 4 == 1:
                for k in range(5):
                    tile(self.rail, u + 0.036, v + 0.048 + k * 0.032, w * 0.344, 0.018, 0.049, 0, 0)
        for j in range(3):
            x = 0.707 + j * 0.052
            tile(self.glass, x, 0.188, 0.05, 0.101, 0.031, -0.016)
            tile(self.hi, x + 0.012, 0.213, 0.027, 0.057, 0.041, -0.008, 0)
        tile(self.mark, 0.095, 0.18, 0.077, 0.037, 0.039, -0.003, 0)

    def face(self, p, normal, height, width, up=Y, style=0):
        """Paired rollers and a louvered calorimeter in a clipped frame."""
        x, y, z = span(V(), V(normal), up)
        p = V(p)
        r = min(height, width)
        if self.coarse:
            return
        for j, (front, c, scale) in enumerate(
            ((0.066, self.clad, 0.981), (0.106, self.hi, 0.932), (0.153, self.rail, 0.861))
        ):
            points = [
                p + x * r * front + y * height * v * scale + z * width * w * scale
                for v, w in octagon(0.95, 0.95, 0.338)
            ]
            self.plate(c, points, r * 0.139, x)
        if style == 0:
            for i in range(-4, 5):
                q = p + 0.174 * x * r + y * height * 0.149 * i
                d = z * width * (0.724 if abs(i) < 4 else 0.603)
                self.bar(q - d, q + d, 0.069 * r, self.lo)
                self.bar(q - d + x * r * 0.069, q + d + x * r * 0.069, 0.028 * r, self.hi)
        else:
            for h in sides:
                self.journal(p + x * 0.177 * r + z * width * h * 0.376, x, r * 0.336)
                off = p + 0.214 * x * r + y * height * 0.529 * h
                self.strip(off - z * 0.473 * width, off + z * 0.473 * width, 0.081 * r, self.ion)
        for h in sides:
            end = p + x * r * 0.2 + z * width * 0.806 * h
            self.bar(end - y * height * 0.669, end + y * height * 0.669, 0.127 * r, self.clad)
            self.strip(
                end - y * height * 0.389 + x * 0.061 * r,
                end - y * height * 0.246 + x * 0.061 * r,
                0.059 * r,
                self.windows,
            )

    def infirmary(self, a, b, r, sun=Y, reverse=False):
        """Repair channel, protective lips and the doors to four small drone lockers."""
        p, q = V(a), V(b)
        _, y, z = span(p, q, sun)
        u = q - p
        self.cut(
            [
                (0, 0, 0, 0.34, 0.558),
                (0.079, 0, 0, 0.476, 1),
                (0.811, 0, 0, 0.508, 0.946),
                (0.944, 0.042, 0, 0.308, 0.947),
                (1, 0.062, 0, 0.197, 0.739),
            ],
            self.rail,
            (u, y * r, z * r),
            p,
            pattern=0,
        )
        self.bar(p + 0.069 * u + 0.44 * r * y, p + 0.876 * u + 0.473 * r * y, 0.215 * r, self.glass)
        self.strip(p + 0.137 * u + 0.592 * r * y, p + 0.827 * u + 0.623 * r * y, 0.077 * r, self.ion)
        for h in sides:
            d = z * h * r
            self.cut(
                [
                    (0.012, 0.124, 0.521, 0.312, 0.221),
                    (0.144, 0.311, 0.827, 0.42, 0.201),
                    (0.786, 0.34, 0.776, 0.406, 0.226),
                    (0.898, 0.448, 0.722, 0.333, 0.211),
                    (0.992, 0.614, 0.64, 0.131, 0.124),
                ],
                self.clad if reverse else self.hi,
                (u, y * r, d),
                p,
                pattern=0,
            )
            if self.coarse:
                continue
            for i in range(4):
                start = p + (0.161 + 0.158 * i) * u + d * (0.681 - 0.012 * i)
                stop = start + 0.112 * u
                self.bar(start + 0.288 * y * r, stop + 0.288 * y * r, 0.29 * r, self.lo)
                self.bar(start + 0.541 * y * r, stop + 0.541 * y * r, 0.168 * r, self.clad)
                self.bar(start + 0.527 * y * r - d * 0.074, stop + 0.513 * y * r - d * 0.137, 0.116 * r, self.body)
                self.bar(start + 0.302 * y * r - d * 0.095, start + 0.571 * y * r - d * 0.093, 0.097 * r, self.lo)
                self.strip(
                    start + 0.596 * y * r - d * 0.089, start + 0.596 * y * r - d * 0.234, 0.058 * r, self.windows
                )
                # An inset shutter faces inboard in the shadow of each lip.
                self.bar(start + 0.463 * y * r - d * 0.29, stop + 0.489 * y * r - d * 0.29, 0.092 * r, self.glass)
                self.strip(start + 0.511 * y * r - d * 0.312, stop + 0.511 * y * r - d * 0.312, 0.043 * r, self.ion)
        self.bar(q - u * 0.133 + y * 0.21 * r, q + y * 0.288 * r, 0.281 * r, self.lo)
        self.strip(q - y * 0.044 * r - z * 0.384 * r, q - y * 0.044 * r + z * 0.384 * r, 0.102 * r, self.ion)

    def drive(self, x, y, z, r, sleeve=True, depth=2.19):
        """The driven aperture has the same radius and centre as the wake.
        Fairings clear its throat even in the distant mesh.
        """
        super().drive(x, y, z, r, False, depth)
        if not sleeve:
            return
        p = V((x, y, z))
        aft = X * r
        fine = not self.coarse
        secondary = r < 0.503
        if self.yard in (0, 2):
            fluted = self.yard == 0
            petals = (4 if secondary else 6) if fluted else 3
            turn = 0 if fluted else 0.637
            s = loft(
                [
                    (-0.176, 0, 0, 0.919, 0.918),
                    (0.093, 0, 0, 1, 1),
                    (0.686, 0, 0, 1.094, 1.086),
                    (1.459, 0, 0, 1.171, 1.149),
                    (2.681, 0, 0, 0.911, 0.894),
                ],
                0.776 if fluted else 1.016,
                p,
                (aft, Y * r, Z * r),
            )
            for i in range(petals):
                a = tau * i / petals + turn
                w = tau / petals
                c = (self.clad if i % 2 else self.body) if fluted else self.lo
                s.patch(
                    self.casing,
                    c,
                    0.007,
                    0.991,
                    a + 0.023 * w,
                    a + 0.983 * w,
                    5 if not fine else 12,
                    3 if not fine else 8,
                    1.081,
                    0.756,
                    0.048,
                    0.124 if fluted else 0.252,
                    0.223,
                    -0.079,
                    0.108,
                    0.221 if fluted else -0.652,
                )
                if not fine:
                    continue
                s.patch(
                    self.casing,
                    self.hi,
                    0.052,
                    0.963,
                    a + 0.123 * w,
                    a + 0.216 * w,
                    12,
                    2,
                    1.159,
                    0.901,
                    0.041,
                    0.017,
                    0.182,
                    -0.066,
                    0.032,
                    0.226 if fluted else -0.599,
                )
                s.patch(
                    self.casing,
                    self.rail,
                    0.294,
                    0.717,
                    a + 0.232 * w,
                    a + 0.718 * w,
                    9,
                    4,
                    1.191,
                    0.924,
                    0.056,
                    0.034,
                    0.214,
                    -0.059,
                    0.097,
                    0.102 if fluted else -0.279,
                )
                s.patch(
                    self.casing,
                    self.clad,
                    0.393,
                    0.678,
                    a + 0.332 * w,
                    a + 0.592 * w,
                    7,
                    3,
                    1.272,
                    0.943,
                    0.035,
                    0.047,
                    0.113,
                    -0.029,
                    0.03,
                    0.074 if fluted else -0.132,
                )
                for j in range(4 if not secondary else 2):
                    ang = a + w * (0.223 + 0.146 * j)
                    s.patch(self.light, self.ion, 0.168, 0.208, ang, ang + w * 0.092, 2, 2, 1.147, 0.947, taper=0.19)
            return
        if self.yard == 1:
            # Two sizes of external coolant manifolds. Inboard a graphite
            # shutter, outboard a narrow exposed hydraulic return.
            count = 6 if secondary else 8
            for i in range(count):
                a = (i + 0.5) * tau / count
                u = (Y * cos(a) + Z * sin(a)) * r
                v = X.cross(u)
                self.cut(
                    [
                        (-0.077, 0.876, 0, 0.115, 0.242),
                        (0.238, 1.018, 0, 0.156, 0.352),
                        (0.792, 1.115, 0, 0.217, 0.326),
                        (1.949, 0.931, 0, 0.157, 0.279),
                        (2.362, 0.734, 0, 0.081, 0.149),
                    ],
                    self.lo if i % 2 else self.body,
                    (aft, u, v),
                    p,
                    pattern=0,
                )
                if not fine:
                    continue
                q = p + u * 0.954
                self.bar(q + 0.104 * aft, q + 0.845 * aft + u * 0.349, r * 0.161, self.clad)
                self.bar(
                    q + 0.836 * aft + 0.35 * u, q + 1.486 * aft + 0.263 * u, r * 0.172, self.hi if i % 2 else self.rail
                )
                for h in sides:
                    m = q + v * h * 0.214
                    self.bar(m, m + 1.061 * aft + u * 0.291, r * 0.086, self.hi)
                self.strip(q - 0.074 * aft - v * 0.146, q - 0.074 * aft + v * 0.146, 0.051 * r, self.windows)
            return
        # A prismatic blast hood deep on the sides and shallow on top.
        for h in sides:
            across = Z * h * r
            self.cut(
                [
                    (-0.168, 0.87, 0, 0.166, 0.521),
                    (0.27, 1.045, 0, 0.248, 0.997),
                    (0.909, 1.072, 0, 0.296, 0.971),
                    (1.984, 0.986, 0, 0.21, 0.929),
                    (2.573, 0.747, 0, 0.109, 0.753),
                ],
                self.clad,
                (aft, across, Y * r),
                p,
                pattern=0,
            )
            normal = h * Y * r
            self.cut(
                [
                    (0.011, 0.84, 0, 0.183, 0.633),
                    (0.358, 0.94, 0, 0.324, 1.142),
                    (1.245, 0.997, 0, 0.413, 1.218),
                    (1.81, 0.922, 0, 0.278, 1.09),
                    (2.83, 0.826, 0, 0.092, 0.739),
                ],
                self.body if h > 0 else self.lo,
                (aft, normal, Z * r),
                p,
                pattern=0,
            )
            if not fine:
                continue
            self.heat(p + normal * 1.241 + 0.399 * aft, p + normal * 1.24 + 1.82 * aft, h * Y, 0.631 * r, 6)
            self.bar(
                p + across * 0.876 - 0.131 * aft - Y * r * 0.469,
                p + across * 0.876 - 0.131 * aft + Y * r * 0.469,
                0.193 * r,
                self.rail,
            )
            for j in (-1, 0, 1):
                q = p + across * 0.873 - 0.231 * aft + Y * r * 0.309 * j
                self.strip(q - Y * 0.106 * r, q + Y * 0.106 * r, 0.051 * r, self.ion)
            self.bar(p + across * 1.281 + 0.362 * aft, p + across * 1.327 + 1.396 * aft, 0.112 * r, self.hi)

    def interferometer(self, a, b, r, n=7, normal=X):
        """Receiver elements on a segmented graphite rail and its paired feeds."""
        p, q = V(a), V(b)
        x, y, z = span(p, q, normal)
        u = q - p
        w = u.length / n
        self.cut(
            [
                (-0.021, 0, 0, 0.16, 0.309),
                (0.14, 0, 0, 0.29, 0.637),
                (0.727, 0.01, 0, 0.239, 0.621),
                (1.023, 0.079, 0, 0.146, 0.287),
            ],
            self.lo,
            (u, y * r, z * r),
            p,
            pattern=0,
        )
        self.bar(p - y * 0.182 * r, q - y * 0.127 * r, 0.192 * r, self.rail)
        for h in sides:
            self.bar(p + h * z * 0.256 * r, q + h * z * 0.267 * r, 0.149 * r, self.hi)
        if self.coarse:
            return
        for j in range(n):
            t = p + x * (j + 0.5) * w
            self.cut(
                [
                    (-0.994, 0.214, 0, 0.101, 0.261),
                    (-0.719, 0.267, 0, 0.164, 0.411),
                    (0.726, 0.303, 0, 0.136, 0.41),
                    (0.975, 0.236, 0, 0.116, 0.281),
                ],
                self.clad,
                (z * r, y * r, -x * w),
                t,
                pattern=0,
            )
            self.bar(
                t - 0.851 * z * r + 0.416 * r * y, t + 0.839 * z * r + 0.458 * r * y, 0.089 * r, self.rail, 0.571 * w
            )
            for h in sides:
                m = t + z * h * 0.699 * r + y * 0.327 * r
                self.bar(m, m + y * 0.321 * r, r * 0.09, self.hi)
                self.strip(m + y * 0.32 * r, m + y * 0.393 * r, 0.071 * r, self.ion if j % 2 else self.windows)
                self.bar(
                    m + 0.119 * r * y - z * h * 0.447 * r,
                    m + 0.137 * r * y - z * h * 0.17 * r,
                    r * 0.147,
                    self.glass,
                    0.472 * w,
                )
        self.strip(q + 0.043 * r * y, q + 0.159 * r * y, 0.157 * r, self.ion)

    def joint(self, a, b, h, w, up=Y):
        """A watertight, octagonal connection between two hull sections.
        Four locking dogs ride close to the frame. Pipes pass through a
        shadowed waist on the outside of the pressure seal.
        """
        p, q = V(a), V(b)
        _, y, z = span(p, q, up)
        u = q - p
        frame = u, y * h, z * w
        self.cut(
            [
                (-0.05, 0, 0, 0.83, 0.81),
                (0.072, 0, 0, 0.94, 0.93),
                (0.324, 0, 0, 0.74, 0.72),
                (0.632, 0, 0, 0.763, 0.72),
                (0.902, 0, 0, 0.97, 0.93),
                (1.036, 0, 0, 0.81, 0.82),
            ],
            self.rail,
            frame,
            p,
            chamfer=0.477,
            pattern=0,
        )
        unit = min(w, h, u.length)
        for t in (0.093, 0.901):
            self.cut(
                [
                    (t - 0.097, 0, 0, 0.911, 0.922),
                    (t - 0.066, 0, 0, 1.064, 1.046),
                    (t + 0.058, 0, 0, 1.064, 1.046),
                    (t + 0.089, 0, 0, 0.906, 0.919),
                ],
                self.clad if t < 0.5 else self.hi,
                frame,
                p,
                chamfer=0.398,
                pattern=0,
            )
        # Fairings leave an open interval to the forward seal. Keep the
        # docking faces flush and reveal a little of the latch mechanism.
        for i in sides:
            self.cut(
                [
                    (0.084, 1.042 * i, 0, 0.072, 0.336),
                    (0.187, 1.027 * i, 0, 0.124, 0.411),
                    (0.384, 1.001 * i, 0, 0.101, 0.353),
                    (0.547, 0.951 * i, 0, 0.069, 0.257),
                ],
                self.body,
                frame,
                p,
                pattern=0,
            )
            self.bar(p + z * w * i * 1.002 + 0.442 * u, p + z * w * i * 1.024 + 0.912 * u, unit * 0.273, self.clad)
            self.bar(p + z * w * i * 1.117 + 0.501 * u, p + z * w * i * 1.173 + 0.843 * u, unit * 0.072, self.hi)
            for j in sides:
                r = p + y * (h * i * 0.669) + z * (w * j * 0.669)
                self.bar(r, r + u, 0.244 * unit, self.lo)
                if self.coarse:
                    continue
                self.bar(r + u * 0.336, r + u * 0.673, 0.318 * unit, self.body)
                self.strip(
                    r + u * 0.407 + (y * i + z * j) * unit * 0.117,
                    r + u * 0.487 + (y * i + z * j) * unit * 0.117,
                    0.121 * unit,
                    self.windows,
                )
        if self.coarse:
            return
        for v, cross in ((y * h, z * w), (z * w, y * h)):
            for sign in sides:
                r = p + v * 0.862 * sign
                for j in range(-2, 3):
                    start = r + cross * (0.219 * j)
                    self.bar(start + u * 0.108, start + u * 0.896, 0.113 * unit, self.body if j % 2 else self.lo)
                    self.bar(start + u * 0.298, start + u * 0.365, 0.143 * unit, self.hi)
                    self.bar(start + u * 0.731, start + u * 0.792, 0.147 * unit, self.clad)
                for j in sides:
                    m = p + v * 1.029 * sign
                    self.bar(
                        m + u * 0.076 + cross * 0.379 * j, m + u * 0.351 + cross * 0.244 * j, 0.09 * unit, self.hi
                    )
                    self.strip(
                        m + u * 0.087 + cross * 0.132 * j, m + u * 0.087 + cross * 0.442 * j, 0.081 * unit, self.ion
                    )

    def projector(self, a, b, r, n=5, normal=Y):
        """A stepped field yoke. Split stacks of laminated magnetic shoes
        face the sky, leaving the recessed return rail open along one side.
        """
        p, q = V(a), V(b)
        x, y, z = span(p, q, normal)
        w = (q - p).length / n
        self.cut(
            [
                (-0.019, 0, 0, 0.279, 0.428),
                (0.096, 0, 0, 0.481, 0.618),
                (0.933, 0, 0, 0.425, 0.541),
                (1.023, 0, 0, 0.24, 0.473),
            ],
            self.lo,
            (q - p, y * r, z * r),
            p,
            pattern=0,
        )
        self.bar(p + y * r * 0.417, q + y * r * 0.421, 0.291 * r, self.rail)
        self.strip(p + y * r * 0.558, q + y * r * 0.576, 0.093 * r, self.ion)
        for k in range(n):
            t = p + x * w * (k + 0.5)
            for h in sides:
                dz = z * r * h
                u = t + dz * 0.416
                self.cut(
                    [
                        (-0.431, 0, 0.144, 0.341, 0.259),
                        (-0.276, 0.061, 0.091, 0.604, 0.387),
                        (0.297, 0.131, 0.136, 0.615, 0.374),
                        (0.447, 0.083, 0.216, 0.402, 0.224),
                    ],
                    self.body if (k + h) % 4 else self.clad,
                    (x * w, y * r, dz),
                    u,
                    pattern=0,
                )
                if self.coarse:
                    continue
                for j in (-1, 0, 1):
                    v = u + dz * 0.186 + x * w * 0.178 * j
                    self.bar(v + y * 0.681 * r, v + y * 0.816 * r - dz * 0.146, 0.114 * w, self.hi)
                    self.bar(v + y * 0.704 * r, v + dz * 0.286 + y * 0.226 * r, 0.154 * w, self.rail)
                    self.strip(v + dz * 0.059 + y * 0.656 * r, v + dz * 0.227 + y * 0.347 * r, 0.072 * w, self.ion)
                self.bar(
                    u + y * 0.814 * r + dz * 0.029 - x * w * 0.251,
                    u + y * 0.846 * r + dz * 0.039 + x * w * 0.251,
                    0.137 * w,
                    self.clad,
                )
