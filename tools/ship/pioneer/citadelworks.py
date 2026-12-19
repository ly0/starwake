"""Construction tooling for Starwake's sixteen dreadnoughts.

The pressure skins are cut into unequal decks. Split noses expose the
longitudinal load paths. Machinery is independently articulated on both
optical levels. All drawings use local +X forward, +Y dorsal and +Z right.
"""

from math import cos, sin, tau

from arsenal import Detail
from heatwings import place
from streamform import V, X, Y, Z, halo, loft

# Recess, backing, steel, shell, highlight, rim, cabin and navigation lamps.
FINISHES = [
    (0x151420, 0x392C32, 0x635149, 0xB09C7B, 0xF0DDB0, 0xBB8340, 0xFFE0A7, 0x7BD0FA),
    (0x11161F, 0x302E32, 0x55474B, 0x984733, 0xD89C74, 0xA78756, 0xFFBC71, 0x88DCFA),
    (0x0B1920, 0x1B3439, 0x3E6369, 0x7DA094, 0xCED7B2, 0x6BA697, 0xFFD695, 0x74FFF6),
    (0x0F1425, 0x1D2A42, 0x40506A, 0x72849A, 0xD4DCE6, 0x426A8B, 0xFFB459, 0x93EAFF),
    (0x16121D, 0x3C2327, 0x60413C, 0x762529, 0xE0C184, 0xD5954B, 0xFFCE72, 0xFFF7CB),
    (0x161B21, 0x302723, 0x61585A, 0x763B2E, 0xCB7955, 0xC59D68, 0xFFBC61, 0xB4DCF0),
    (0x081927, 0x162E38, 0x35565A, 0x2C6E65, 0x84B7AA, 0xA39F78, 0xFFC782, 0x61FFE8),
    (0x0D1525, 0x1B2535, 0x49545C, 0x2E4C78, 0xAABEC8, 0x6D98B5, 0xFFAD45, 0x91DDFF),
    (0x140E18, 0x231620, 0x573341, 0x72283B, 0xD09D82, 0xC0674A, 0xFF8536, 0xFFE6BB),
    (0x10161F, 0x252934, 0x48433A, 0x877759, 0xCFBD91, 0xCE943D, 0xFFBA72, 0x76F4FF),
    (0x0C0F20, 0x203035, 0x3F4850, 0x256450, 0x99AD75, 0xA7A15C, 0xFCDE77, 0x8DFFAF),
    (0x171426, 0x222036, 0x504459, 0x494365, 0xAEACBE, 0xC48367, 0xFF9869, 0xBAABFF),
    (0x151523, 0x322A34, 0x58463B, 0x987248, 0xF0D8B1, 0xDFB25F, 0xFFB83D, 0x81F1FF),
    (0x14151D, 0x342832, 0x583B37, 0x9F3724, 0xCFA583, 0xC58755, 0xFFA134, 0xF4F8E2),
    (0x0D191F, 0x153340, 0x276764, 0x45A590, 0xF2F2BF, 0x91A785, 0xEEFFBD, 0x5FFFCA),
    (0x0C1423, 0x192C43, 0x314564, 0x516385, 0xC9D7ED, 0x6D98B5, 0xFFBD59, 0x70E5FF),
]


def sided(s, a, b):
    return (a, b) if s == 1 else (-b, -a)


class Foundry(Detail):
    def __init__(self, f, paint=None):
        super().__init__(f, paint or FINISHES[f.k - 156])
        self.stock = f.k % 4 if not paint else f.school
        self.revision = (f.k - 156) // 4
        self.chine = (0.846, 0.628, 0.954, 0.418)[self.stock]
        self.bus = self.layer("08A  Main induction channels")
        self.frames = self.layer("08B  Compression frames")
        self.shroud = self.layer("08C  Ceramic shielding")
        self.grille = self.layer("08D  Exposed capillaries")

    def form(
        self,
        stations,
        mat=None,
        e=0.71,
        axes=(X, Y, Z),
        origin=(0, 0, 0),
        n=28,
        m=20,
        out=None,
        camber=0,
        texture=None,
    ):
        if not self.low:
            return super().form(stations, mat, e, axes, origin, n, m, out, camber, texture)
        # Keep the extrema and the complete blade. Save loops on internal
        # pipes, cheek plates and per-nozzle shoulders in the distance mesh.
        steps = max(3, round(n * 0.28))
        around = 10 if m >= 27 else 8 if m >= 15 else 6
        return loft(stations, e, origin, axes, camber, texture).body(
            out or self.body, mat or self.iron, steps, around
        )

    def leaf(
        self,
        s,
        mat,
        start,
        end,
        a,
        b,
        r=1.058,
        base=0.99,
        n=10,
        m=4,
        edge=0.026,
        skew=0,
        taper=0,
        arch=0,
        rise=0.012,
        curl=0,
        out=None,
    ):
        if not self.low:
            return super().leaf(s, mat, start, end, a, b, r, base, n, m, edge, skew, taper, arch, rise, curl, out)
        along = max(1, round(n * 0.259))
        around = max(1, round(m * 0.27), round((b - a) * 1.32))
        return s.patch(
            out or self.plate, mat, start, end, a, b, along, around, r, None, 0, skew, taper, arch, rise, curl
        )

    def carapace(
        self,
        rows,
        e=None,
        colour=None,
        plates=5,
        skew=0.04,
        twist=0,
        split=0.88,
        detailed=True,
        windows=True,
        frame=(X, Y, Z),
        base=(0, 0, 0),
    ):
        """Fit staggered returns and counter-swept feathering to a pressure hull."""
        body = self.form(rows, self.iron, self.chine if e is None else e, frame, base, n=41, m=32)
        for side in (-1, 1):

            def leaf(c, u, v, a, b, r=1.057, under=0.992, n=19, m=8, side=side, **kwargs):
                return self.leaf(
                    body,
                    c,
                    u,
                    v,
                    *sided(side, a, b),
                    r,
                    under,
                    n,
                    m,
                    skew=side * kwargs.pop("shear", 0),
                    curl=twist * side,
                    **kwargs,
                )

            shell = colour or self.base
            leaf(shell, 0.036, 0.941, 0.019, split, 1.036, 0.989, 34, 10, shear=skew, arch=0.055)
            leaf(self.slate, 0.081, 0.951, 2.327, 3.133, 1.043, 0.983, 28, 9, shear=-skew * 0.57)
            leaf(self.slate, 0.033, 0.946, split + 0.021, 1.313, 1.052, 0.971, 34, 8, shear=-skew * 0.47)
            leaf(shell, 0.029, 0.949, 1.791, 2.305, 1.067, 0.971, 28, 8, shear=-skew * 0.57)
            if windows:
                self.panes(body, 1.5 * side, 0.11, 0.093, 0.796, 63 if detailed else 32, 1.057)
            # A seam down the centre breaks above each pressure drop.
            for k in range(plates):
                t = k / plates
                lo = 0.051 + 0.84 * t
                hi = lo + 0.804 / plates
                tint = self.pale if k == plates - 1 or k == 1 and self.stock != 1 else shell
                leaf(tint, lo, hi, 0.088, split - 0.066, 1.088, 1.018, 8, 6, shear=skew, taper=0.19, arch=0.045)
                if self.low:
                    continue
                leaf(
                    self.lip if k % 3 == 0 else self.slate,
                    hi - 0.025,
                    hi - 0.012,
                    0.11,
                    split - 0.077,
                    1.126,
                    1.074,
                    2,
                    6,
                    shear=skew,
                    taper=0.15,
                    arch=0.043,
                )
                self.run(body, self.lip, lo, hi, (split + 0.053) * side, 0.012, 1.087, 11, curl=twist * side)
            leaf(self.tint, 0.731, 0.802, 1.855, 2.271, 1.103, 1.041, 6, 7, shear=-skew * 0.57, edge=0.035)
            for angle in (0.024, 1.689, 2.34):
                self.run(body, self.lip, 0.034, 0.945, angle * side, 0.015, 1.069, 42, curl=twist * side)
            if self.low:
                continue
            for i in range(2):
                self.run(
                    body,
                    self.ice,
                    0.121 + i * 0.348,
                    0.404 + i * 0.348,
                    (1.705 + i * 0.029) * side,
                    0.011,
                    1.052,
                    28,
                    True,
                )
                self.run(
                    body,
                    self.warm,
                    0.81 + i * 0.056,
                    0.844 + i * 0.056,
                    (1.491 + i * 0.069) * side,
                    0.031,
                    1.073,
                    4,
                    True,
                )
            for angle in (1.359, 1.643, 2.285, 2.359):
                self.wire(
                    lambda t, angle=angle, side=side: body.point(0.035 + t * 0.92, side * angle, 1.046),
                    self.lip if angle < 2 else self.iron,
                    0.009,
                    steps=29,
                    sides=5,
                )
            if not detailed:
                continue
            self.race(body, side * 1.952, 0.137, 0.124, 0.648, 23, r=1.092)
            self.seams(
                body,
                0.157,
                0.708,
                *sided(side, 2.409, 3.028),
                15,
                6,
                1.093,
                -skew * side * 0.42,
                (self.iron, self.slate, self.slate, shell),
            )
            self.seams(
                body,
                0.208,
                0.677,
                *sided(side, split + 0.108, 1.27),
                16,
                4,
                1.108,
                -skew * side * 0.35,
                (self.slate, self.base, self.pale, self.iron),
            )
            self.louvres(
                body, 0.071, 0.256, *sided(side, 2.101, 2.291), 15, self.slate, 1.178, 1.089, skew=0.01 * side
            )
            for k in range(9):
                lo = 0.137 + k * 0.065
                leaf(
                    self.lip if k % 3 == 0 else self.slate,
                    lo,
                    lo + 0.012,
                    2.357,
                    2.988,
                    1.131,
                    1.074,
                    1,
                    7,
                    shear=-skew * 0.5,
                    edge=0.023,
                )
            self.panes(body, side * 2.207, 0.053, 0.351, 0.648, 31, 1.097, (self.warm, self.ice))
        return body

    def boiler(self, stations, colour=None, e=None):
        """Drive housing with independent cooling bands and scale cues."""
        skin = self.form(stations, self.deep, e or self.chine, n=18, m=18)
        for side in (-1, 1):
            for t, (a, b, c) in enumerate(
                ((0.052, 0.241, self.slate), (0.263, 0.645, colour or self.base), (0.666, 0.89, self.slate))
            ):
                self.leaf(
                    skin, c, a, b, *sided(side, 0.148, 2.957), 1.111, 0.983, 7, 8, skew=0.056 * side, arch=-0.077
                )
                if not self.low:
                    self.run(skin, self.lip, a, b, 0.12 * side, 0.06, 1.023, 7)
                    self.run(skin, self.ion, a, b, 3.01 * side, 0.044, 1.026, 7, True)
                    self.wire(
                        lambda f, a=a, b=b, side=side: skin.point(a + (b - a) * f, 1.981 * side, 1.15),
                        self.slate,
                        0.011,
                        steps=8,
                    )
            if self.low:
                continue
            self.louvres(skin, 0.344, 0.632, *sided(side, 1.051, 2.647), 12, self.iron, 1.205, 1.119, side * 0.038)
            self.panes(skin, side * 0.676, 0.062, 0.327, 0.764, 22, 1.134)
        return skin

    def engine(self, x, y, z, r, reach=2.8, cone=1.0, drift=(0, 0), colour=None):
        self.bell(x, y, z, r, petals=11 + self.stock)
        return self.boiler(
            [
                (x + r * 1.453, y, z, r * 0.838, r * 0.82),
                (x + r * 2.049, y, z, r * 1.042, r * 1.014),
                (x + reach * 0.661, y + drift[0] * 0.28, z + drift[1] * 0.36, r * 1.219, r * 1.058),
                (x + reach * 0.886, y + drift[0] * 0.77, z + drift[1] * 0.85, r * 1.014, r * 0.883),
                (x + reach, y + drift[0], z + drift[1], r * 0.696 * cone, r * 0.639 * cone),
            ],
            colour,
        )

    def bridgehouse(self, point, k=1, lean=0.42):
        self.command(point, k, lean)
        if self.low:
            return
        x, y, z = point
        for i in (-1, 1):
            a = V((x - 0.58 * k, y, z + i * 0.14 * k))
            b = V((x - 0.99 * k, y + 0.306 * k, z + i * 0.203 * k))
            self.wire(lambda t, a=a, b=b: a.lerp(b, t), self.lip, 0.015 * k, steps=3)
            self.wire(lambda t, b=b: b.lerp(b + X * (0.159 * t * k), t), self.ice, 0.009 * k, steps=4, lit=True)
            for j in range(4):
                self.bits.beam(self.slate, a.lerp(b, 0.11 * j), a.lerp(b, 0.11 * j) + Y * (0.068 * k), 0.017 * k)

    def neck(self, p, q, width=0.183, depth=None, paint=None, cross=Y, ribs=8):
        """Tapered box spar with visible crossing stays through the web."""
        p, q = V(p), V(q)
        u = (q - p).normalized()
        v = u.cross(cross)
        if v.length < 0.05:
            v = u.cross(Z)
        v.normalize()
        w = v.cross(u)
        a = width
        b = depth if depth is not None else 0.72 * a
        self.form(
            [
                (0, 0, 0, a, b),
                (0.062, 0, 0, a * 1.047, b * 1.126),
                (0.81, 0, 0, a * 0.808, b * 0.912),
                (1, 0, 0, a * 0.704, b * 0.636),
            ],
            paint or self.slate,
            0.51,
            (q - p, w, v),
            p,
            7,
            10,
            self.frames,
        )
        if self.low:
            return
        for s in (-1, 1):
            for h in (-1, 1):
                l = p + w * (s * a) + v * (h * b)
                end = q + w * (s * a * 0.769) + v * (h * b * 0.779)
                self.frames.beam(self.lip if h == 1 and s == 1 else self.iron, l, end, a * 0.133)
                for j in range(ribs):
                    origin = l.lerp(end, j / ribs)
                    dest = l.lerp(end, (j + 1) / ribs)
                    self.frames.beam(self.slate if j % 3 else self.base, origin, dest - v * h * b * 1.78, a * 0.097)
                if s == 1:
                    self.wire(
                        lambda t, end=end, l=l: l.lerp(end, t) + w * (a * 0.078),
                        self.ice,
                        0.007,
                        axis=v,
                        steps=3,
                        lit=True,
                    )

    def prow(self, rows, width=0.68, sweep=-0.08, light=True, edge=None, exponent=None, twist=0):
        """Raked, hollow-edged armour blade conforming to a swept spar."""
        c = self.form(rows, self.iron, exponent or self.chine, n=24, m=20)
        for s in (-1, 1):
            for k, (a, b, mat) in enumerate(
                [(0.038, 1.247, edge or self.base), (1.308, 1.923, self.slate), (2.14, 3.055, self.pale)]
            ):
                self.leaf(
                    c,
                    mat,
                    0.049,
                    0.932,
                    *sided(s, a, b),
                    1.117,
                    0.97,
                    20,
                    6,
                    skew=s * sweep,
                    taper=0.285,
                    arch=0.068,
                    curl=twist * s,
                )
            self.leaf(
                c,
                self.tint,
                width - 0.042,
                width + 0.044,
                *sided(s, 0.236, 1.132),
                1.153,
                1.071,
                5,
                5,
                skew=s * sweep * 0.64,
                curl=twist * s,
            )
            if light:
                self.run(c, self.ice, 0.207, 0.757, 2.041 * s, 0.042, 1.048, 21, True, curl=twist * s, low=True)
            if self.low:
                continue
            self.panes(c, 1.428 * s, 0.091, 0.254, 0.664, 38, 1.156)
            self.run(c, self.lip, 0.148, 0.879, 0.073 * s, 0.028, 1.142, 22, curl=twist * s)
            self.seams(
                c,
                0.179,
                0.61,
                *sided(s, 0.28, 1.13),
                8,
                4,
                1.152,
                s * sweep,
                (self.slate, self.base, edge or self.base, self.pale),
            )
            self.louvres(c, 0.232, 0.574, *sided(s, 2.297, 2.867), 17, self.slate, 1.261, 1.137, s * sweep * 0.47)
        return c

    def induction(self, x, y, z, r, tint=None, axis=(Y, Z), depth=0.154, sections=12, sweep=0, span=tau):
        """Segmented counterweighted coils. Radial gaps expose the inner race."""
        p = V((x, y, z))
        u, v = axis
        along = u.cross(v).normalized()
        n = 12 if self.low else 64
        halo(
            self.bus, self.iron, p, axis, r, (0.147 * r, depth), sweep, span, n=n, m=6 if self.low else 12, e=0.511
        )
        halo(
            self.light,
            tint or self.ion,
            p + along * (depth * 0.782),
            axis,
            0.873 * r,
            (0.024 * r, depth * 0.18),
            sweep,
            span,
            n=n,
            m=4,
            e=0.5,
        )
        if self.low:
            return
        for i in range(sections):
            a = sweep + span * (i + 0.061) / sections
            w = span * 0.874 / sections
            shade = self.slate if i % 3 == 1 else self.base
            halo(self.shroud, shade, p, axis, 1.045 * r, (0.138 * r, depth * 1.18), a, w, n=7, m=10, e=0.663)
            halo(
                self.frames,
                self.lip,
                p + along * depth * 1.14,
                axis,
                r * 1.062,
                (0.087 * r, depth * 0.111),
                a + w * 0.152,
                w * 0.71,
                n=6,
                m=6,
                e=0.54,
            )
            halo(
                self.light,
                self.warm,
                p + along * depth * 1.249,
                axis,
                0.995 * r,
                (0.019 * r, depth * 0.072),
                a + w * 0.381,
                w * 0.426,
                n=4,
                m=4,
            )
            for j in range(3):
                t = a + 0.17 * w + j * 0.31 * w
                d = (u * cos(t) + v * sin(t)) * r
                self.frames.beam(
                    self.iron, p + d * 1.103 + along * depth * 1.27, p + d * 1.25 - along * depth * 1.25, r * 0.029
                )
        for side in (-1, 1):
            halo(
                self.grille,
                self.lip,
                p + along * (depth * 0.86 * side),
                axis,
                r * 0.866,
                (0.012 * r, depth * 0.111),
                sweep,
                span,
                n=n,
                m=6,
            )

    def lens(self, x, y, z, r, colour=None, layers=4):
        """A recessed, closed end with a central emitter and concentric contacts."""
        p = V((x, y, z))
        self.induction(x, y, z, r, colour, depth=0.153 * r, sections=12)
        self.bus.barrel(
            self.deep, (y, z), x - r * 0.693, x - r * 0.083, r * 0.04, r * 0.998, n=16 if self.low else 48
        )
        for j in range(1 if self.low else layers):
            q = 1 - j / layers
            section = r * q
            offset = (0.117 + 0.366 * (1 - q)) * r
            halo(
                self.light,
                colour or self.ice,
                p - X * offset,
                (Y, Z),
                section * 0.816,
                (0.017 * r, 0.008 * r),
                n=10 if self.low else 42,
                m=4,
            )
            if self.low:
                continue
            halo(
                self.bus,
                self.slate if j % 2 else self.lip,
                p - X * (offset + r * 0.023),
                (Y, Z),
                section * 0.892,
                (0.054 * r, 0.066 * r),
                n=31,
                m=6,
                e=0.709,
            )
        self.light.barrel(
            self.warm, (y, z), x - r * 0.41, x - r * 0.33, r * 0.008, r * 0.112, n=12 if self.low else 36
        )

    def cooling(self, banks):
        place(self, banks)


def dreadnought(f):
    if f.school == 0:
        from vigil import vigil as draw
    elif f.school == 1:
        from hammerfall import hammerfall as draw
    elif f.school == 2:
        from seafoam import seafoam as draw
    else:
        from paraglass import paraglass as draw
    draw(Foundry(f))
