"""Composed plates and deck fittings for the four civilian yards.

All plans live in the same bow / dorsal / starboard space. A plan specifies
hard points, not a choice of attachments for a single prefabricated hull.
The far casting uses the same spans, voids, stations and engine throats.
"""

from itertools import pairwise
from math import cos, pi, sin, tau

from streamform import V, X, Y, Z, halo, loft

from processional import thrust

blank = 0x101722
graphite = 0x242A31
iron = 0x454B52
flint = 0x777873
silver = 0xB8B7AA
gold = 0xD19D55
russet = 0x704331
cerulean = 0x91DFFC
ruby = 0xFF4919
ember = 0xFFB644
ivory = 0xFFF7BD
glass = 0x0A202E
sides = (-1, 1)

# Principal metal, shadow, leading edges, machine race, enamel, glazing.
palettes = (
    (0xCBB48C, 0x6E4C31, 0xEADCB6, 0x342B29, 0xA3763E, 0x36263B),
    (0x784033, 0x423735, 0xA77654, 0x272324, 0xA83E21, 0x1C2934),
    (0x728E83, 0x324752, 0xC3D0BE, 0x162631, 0x31716B, 0x102939),
    (0x697782, 0x354355, 0xB6C1BF, 0x172331, 0x2B4670, 0x142435),
)


def span(p, q, normal=Y):
    """Orthonormal construction frame along a spar."""
    x = (V(q) - V(p)).normalized()
    z = x.cross(normal)
    if z.length < 0.025:
        z = x.cross(Z)
    z.normalize()
    return x, z.cross(x), z


def loft_axis(d, normal=Y):
    return span(V(), d, normal)


def octagon(width, height, notch=0.31):
    w, h = width, height
    return [
        (w, -h * (1 - notch)),
        (w, h * (1 - notch)),
        (w * (1 - notch), h),
        (-w * (1 - notch), h),
        (-w, h * (1 - notch)),
        (-w, -h * (1 - notch)),
        (-w * (1 - notch), -h),
        (w * (1 - notch), -h),
    ]


class Stocks:
    def __init__(self, f):
        self.f = f
        self.coarse = f.far
        self.yard = f.school
        self.body, self.lo, self.hi, self.rail, self.clad, self.glass = palettes[f.school]
        self.mark, self.ion, self.windows = f.badge, f.ion, f.cabin
        self.tiny = f.size < 138
        self.light = f.glow
        self.casing = f.plate
        self.slab = f.bits
        self.lines = f.ribs

    def bar(self, a, b, w, c=None, h=None):
        self.lines.beam(c or self.lo, V(a), V(b), w, h)

    def strip(self, a, b, w, c=None):
        self.light.beam(c or self.windows, V(a), V(b), w, w * 0.82)

    def plate(self, c, outline, depth, normal=Z, bevel=0.07, out=None):
        """Bevel a planar card about its centroid. Either winding is valid."""
        pts = list(map(V, outline))
        count = len(pts)
        center = sum(pts, V()) / count
        if sum((u - center).cross(v - center).dot(normal) for u, v in zip(pts, pts[1:] + pts[:1])) < 0:
            pts.reverse()
        v = normal.normalized() * depth * 0.5
        vertices = []
        faces = []
        levels = ((-1, 0), (1, 0)) if self.coarse or not bevel else ((-1, bevel), (-0.71, 0), (0.71, 0), (1, bevel))
        for j, (z, r) in enumerate(levels):
            vertices.extend(p.lerp(center, r) + v * z for p in pts)
            if not j:
                continue
            for k in range(count):
                a = (j - 1) * count + k
                b = (j - 1) * count + (k + 1) % count
                faces.append((a, b, b + count, a + count))
        faces.extend([tuple(reversed(range(count))), tuple(range(len(vertices) - count, len(vertices)))])
        (out or self.casing).shape(vertices, faces, c)

    def cut(self, sections, c=None, axes=(X, Y, Z), at=(0, 0, 0), chamfer=0.32, pattern=1):
        """Eight planar chines. Offsets and taper are independent at each station.

        Layout is (distance, vertical offset, lateral offset, half heights,
        half beams). Each armour island follows its own bilinear face.
        """
        u, v, w = axes
        root = V(at)
        rings = []
        for x, y, z, h, b in sections:
            mid = root + u * x + v * y + w * z
            rings.append([mid + v * dy + w * dz for dy, dz in octagon(h, b, chamfer)])
        reverse = u.cross(v).dot(w) < 0
        hard = c or self.body

        def emit(out, points, polys, col):
            if reverse:
                polys = [p[::-1] for p in polys]
            out.shape(points, polys, col)

        finish = [hard] * 8 if not pattern else [hard, self.hi, hard, self.rail, self.lo, self.rail, hard, self.hi]
        if self.coarse:
            # At distance the individual removable plates disappear. Retain
            # the material breaks and replace the exposed sharp joints with
            # small rolled shoulders on one continuous pressure vessel.
            verts, faces, colours = [], [], []
            for i, cross in enumerate(rings):
                for j, p in enumerate(cross):
                    verts.extend((p.lerp(cross[j - 1], 0.061), p.lerp(cross[(j + 1) % 8], 0.061)))
                if not i:
                    continue
                a = (i - 1) * 16
                for j in range(16):
                    b = a + (j + 1) % 16
                    faces.append((a + j, b, b + 16, a + j + 16))
                    colours.append(finish[j // 2])
            faces.extend([tuple(reversed(range(16))), tuple(range(len(verts) - 16, len(verts)))])
            colours.extend((self.rail if pattern else hard, self.lo if pattern else hard))
            body = self.f.body
            emit(body, verts, faces, hard)
            body.mats[-len(faces) :] = colours
            return rings
        for i, (p, q) in enumerate(pairwise(rings)):
            for j in range(8):
                k = (j + 1) % 8
                quad = (p[j], p[k], q[k], q[j])
                color = finish[j]
                emit(self.f.body, quad, [(0, 1, 2, 3)], color)
                if not pattern:
                    continue
                length = (q[j] - p[j]).length
                width = (p[k] - p[j]).length
                if length < 0.19 or width < 0.077:
                    continue
                a, b, d, e = quad
                norm = (b - a).cross(e - a).normalized() * (-1 if reverse else 1)
                h = min(0.024, width * 0.088)

                def panel(t0, t1, b0, b1, level, col, out=None, skew=0, *, surf=quad, norm=norm, h=h):
                    a, b, d, e = surf

                    patch = [
                        a.lerp(b, row).lerp(e.lerp(d, row), col_t + skew * (row - 0.5)) + norm * (level * h)
                        for col_t, row in ((t0, b0), (t0, b1), (t1, b1), (t1, b0))
                    ]
                    if level > 1.25:
                        self.plate(col, patch, level * h * 1.24, norm, 0.047, out)
                    else:
                        emit(out or self.slab, patch, [(0, 1, 2, 3)], col)

                if j in (0, 2, 4, 6):
                    # A stepped butt strap, the dark service race and a clipped
                    # bearer don't share a coplanar face with the backing.
                    panel(0.009, 0.989, 0.012, 0.989, 0.32, self.rail)
                    count = min(6, max(1, round(length / (0.87 if pattern == 1 else 0.49))))
                    gap = min(0.035, 0.013 / length)
                    shift = min(0.118, 0.077 / length)
                    for r in range(count):
                        a0 = r / count + gap
                        a1 = (r + 1) / count - gap
                        start = a0 + shift * 0.52
                        end = a1 - shift * 0.52
                        panel(start, end, 0.051, 0.72, 1.69, hard if (r + i) % 4 else color, skew=shift)
                        panel(start, end, 0.75, 0.96, 1.44, self.clad if i % 3 == 0 else self.lo, skew=shift)
                        if width > 0.19:
                            panel(
                                start + 0.09 * (end - start), start + 0.16 * (end - start), 0.075, 0.35, 3.15, self.hi
                            )
                            panel(
                                start + 0.21 * (end - start),
                                start + 0.235 * (end - start),
                                0.075,
                                0.35,
                                3.21,
                                self.mark if r == 0 and j != 4 else self.lo,
                            )
                    if length > 0.66 and width > 0.37:
                        # Pipes at the sill, staggered hatches and inset vents.
                        window = (i + 2 * j) % 3
                        panel(0.09, 0.71, 0.108, 0.169, 3.13, self.rail)
                        panel(0.1, 0.693, 0.117, 0.126, 3.24, flint)
                        if window == 0:
                            for k in range(9):
                                t = 0.16 + k * 0.039
                                panel(t, t + 0.017, 0.216, 0.591, 3.041, self.lo, skew=0.059)
                                panel(t + 0.019, t + 0.025, 0.258, 0.608, 3.138, self.hi, skew=0.059)
                        elif window == 1:
                            panel(0.558, 0.811, 0.209, 0.619, 3.12, self.lo, skew=0.063)
                            panel(0.594, 0.801, 0.213, 0.262, 3.338, self.hi, skew=0.064)
                            for k in range(4):
                                t = 0.611 + 0.041 * k
                                panel(t, t + 0.02, 0.352, 0.543, 3.31, self.rail, skew=-0.026)
                        else:
                            for k in range(3):
                                t = 0.201 + 0.091 * k
                                panel(t, t + 0.042, 0.463, 0.693, 3.022, self.hi if k == 0 else self.clad, skew=0.081)
                    if length > 0.65 and width > 0.18:
                        n = min(24, round(length * (7 if self.f.size < 160 else 11)))
                        for s in range(n):
                            if (s + i) % 5 == 0 or self.tiny and (j == 0 or (s + i + j) % 11 > 2):
                                continue
                            x = 0.094 + 0.81 * s / n
                            panel(
                                x,
                                x + 0.19 / n,
                                0.811,
                                0.843,
                                3.02,
                                self.windows if i % 2 == 0 else self.ion,
                                self.light,
                            )
                else:
                    panel(0.058, 0.942, 0.24, 0.69, 1.35, self.lo if j in (3, 5) else hard)
                    if i > 0 and width > 0.12 and length > 0.46:
                        panel(0.28, 0.31, 0.11, 0.78, 2.3, self.mark)
                        panel(0.34, 0.353, 0.11, 0.78, 2.4, self.rail)
        ids = tuple(range(8))
        emit(self.f.body, rings[0], [ids[::-1]], self.rail if pattern else hard)
        emit(self.f.body, rings[-1], [ids], self.lo if pattern else hard)
        if pattern:
            for face, normal in [(rings[0], -u), (rings[-1], u)]:
                center = sum(face, V()) / 8
                for j, (r, d, col) in enumerate(
                    ((0.91, 0.012, hard), (0.79, 0.023, self.rail), (0.64, 0.033, self.lo))
                ):
                    self.plate(col, [a.lerp(center, 1 - r) + normal * d for a in face], 0.019, normal, 0.058)
        return rings

    def forged(self, a, b, h, w, c=None, normal=Y, tip=0.78, pattern=1):
        """Segmented hard-surface spar with a clipped shoulder and heel."""
        l = (V(b) - V(a)).length
        return self.cut(
            [
                (0, 0, 0, 0.72 * h, 0.84 * w),
                (0.12 * l, 0, 0, h, w),
                (0.74 * l, 0, 0, h * 0.96, w),
                (l, 0, 0, h * tip, w * tip),
            ],
            c,
            span(a, b, normal),
            a,
            pattern=pattern,
        )

    def cove(self, sections, c=None, axes=(X, Y, Z), at=(0, 0, 0), exponent=None, tier=1, belly=0, visor=None):
        """Double-curved pressure cell and conforming split skin.

        A long chapel roof, a spiral port bulge and a swept bearing arm
        can all use this method. The cross sections belong to the plan.
        """
        top = c or self.body
        e = exponent or (0.85, 0.54, 0.98, 0.40)[self.yard]
        s = loft(sections, e, at, axes, camber=belly)
        light = tier == 0
        s.body(
            self.f.body,
            top if light or self.coarse else self.rail,
            10 if self.coarse else 16 if light else 32,
            10 if self.coarse else 16 if light else 28,
        )
        if visor:
            self.instruments(s, axes[0], visor)
        if light:
            return s
        if tier < 0:
            return self.strakes(s, top, -tier)
        detail = tier > 1
        blue = self.yard == 2
        goldleaf = self.yard == 0
        if blue:
            return self.gills(s, top, detail)
        cap = (1.06, 0.81, 1.29, 0.88)[self.yard]
        for side in sides:

            def leaf(out, col, x0, x1, a, b, n, m, r=1.065, side=side, **kw):
                a, b = sorted((side * a, side * b))
                s.patch(out, col, x0, x1, a, b, n, m, r, **kw)

            leaf(
                self.casing,
                top,
                0.032,
                0.975,
                -0.018,
                cap,
                9 if self.coarse else 23,
                4 if self.coarse else 10,
                skew=side * (0.051 if blue else -0.039),
                arch=0.027,
                rise=0.061,
                taper=0.32 if blue else 0.117,
                curl=side * 0.068,
            )
            leaf(
                self.casing,
                self.lo if not blue else self.clad,
                0.054,
                0.963,
                1.88,
                pi + 0.007,
                8 if self.coarse else 22,
                4 if self.coarse else 9,
                1.076,
                skew=side * 0.063,
                rise=0.065,
                taper=0.16,
                curl=side * 0.13,
            )
            if self.coarse:
                continue
            # Long blade of polished coping, actual undercut, and an inlay.
            leaf(
                self.casing,
                self.hi,
                0.069,
                0.918,
                0.139,
                cap * 0.91,
                21,
                8,
                1.121,
                skew=side * 0.116,
                rise=0.042,
                back=1.021,
                taper=0.56,
                curl=side * 0.136,
            )
            leaf(
                self.casing,
                gold if goldleaf else self.clad,
                0.107,
                0.875,
                cap * 0.817,
                cap * 0.928,
                22,
                3,
                1.171,
                skew=-side * 0.077,
                back=1.049,
                taper=0.24,
                curl=-side * 0.137,
            )
            leaf(
                self.casing,
                self.rail,
                0.21,
                0.825,
                0.49 * cap,
                0.55 * cap,
                19,
                3,
                1.176,
                back=1.106,
                taper=0.63,
                curl=side * 0.17,
            )
            leaf(
                self.casing,
                top,
                0.14,
                0.935,
                1.62,
                2.226,
                25,
                7,
                1.147,
                skew=-side * 0.119,
                back=1.015,
                arch=0.102,
                curl=side * 0.138,
                taper=0.48,
            )
            leaf(
                self.casing,
                self.hi,
                0.179,
                0.78,
                1.691,
                1.784,
                19,
                3,
                1.161,
                skew=-side * 0.059,
                back=1.099,
                curl=side * 0.079,
            )
            leaf(
                self.casing,
                self.clad,
                0.32,
                0.909,
                2.252,
                2.875,
                18,
                5,
                1.151,
                skew=side * 0.093,
                rise=0.028,
                curl=side * 0.127,
            )
            # Staggered vent stack, with a dark interval between the shoulder
            # and the engine bearing, and side windows inside a setback.
            m = 8 if detail else 5
            for k in range(m):
                u = 0.115 + k * 0.203 / m
                leaf(
                    self.lines,
                    self.hi if k == 0 else self.lo,
                    u,
                    u + 0.141 / m,
                    1.03 if not blue else 1.139,
                    1.717,
                    3,
                    6,
                    1.186,
                    skew=side * 0.065,
                    back=1.0,
                )
                if detail:
                    leaf(self.slab, flint, u, u + 0.066 / m, 1.12, 1.588, 2, 4, 1.194, skew=side * 0.042, back=1.162)
            self.ports(s, side, 0.354, 0.823, 1.42, 0.097, 26 if detail else 13, 1.051)
            if detail:
                leaf(self.casing, self.mark, 0.102, 0.159, 0.14, 1.14, 5, 9, 1.19, skew=side * 0.068, back=1.021)
                leaf(self.casing, self.mark, 0.081, 0.093, 0.206, 1.018, 3, 8, 1.176, skew=side * 0.047, back=1.036)
                # Fine lap joints break specular reflections along the spine.
                for j in range(7):
                    a = 0.16 + 0.099 * j
                    leaf(self.slab, self.lo, a, a + 0.0037, 0.087, 0.374, 1, 4, 1.18, skew=side * 0.051, back=1.07)
                for j in range(3):
                    leaf(
                        self.casing,
                        self.hi,
                        0.388 + 0.122 * j,
                        0.496 + 0.122 * j,
                        2.48,
                        2.785,
                        5,
                        4,
                        1.198,
                        skew=side * 0.079,
                        back=1.126,
                        curl=-side * 0.051,
                    )
                self.ports(s, side, 0.272, 0.784, 3.00, 0.074, 19, 1.123)
        return s

    def gills(self, s, top, detail):
        """Cast shell with a matte belly. Ribs curl diagonally up one shoulder.
        The two sides differ, including the position of their running lights.
        """
        for side in sides:
            north = side == 1
            x = 0.58 if north else 0.42

            def p(col, u, v, a, b, level, d, side=side, **opts):
                a, b = sorted((a * side, b * side))
                n = max(3, round(d * (v - u)))
                m = max(2, round(d * 0.22 * (b - a)))
                s.patch(self.casing, col, u, v, a, b, n, m, level, **opts)

            p(
                top,
                0.019,
                0.987,
                -0.028,
                1.34 if north else 1.55,
                1.088,
                13 if self.coarse else 31,
                rise=0.083,
                skew=side * 0.026,
                curl=side * 0.267,
            )
            p(
                self.lo,
                0.039,
                0.942,
                1.834,
                pi + 0.026,
                1.07,
                11 if self.coarse else 26,
                rise=0.075,
                skew=-side * 0.038,
                curl=-side * 0.071,
            )
            if self.coarse:
                continue
            p(
                self.clad,
                0.061,
                0.921,
                0.427,
                1.648,
                1.094,
                28,
                skew=side * 0.061,
                curl=-0.382 * side,
                arch=0.061,
                rise=0.141,
                taper=0.571,
            )
            p(
                self.hi if north else top,
                0.042,
                0.851,
                0.172,
                0.894,
                1.148,
                25,
                skew=side * 0.064,
                curl=-0.181 * side,
                arch=0.086,
                rise=0.072,
                taper=0.691,
            )
            p(
                iron,
                0.131,
                0.879,
                1.037,
                1.24,
                1.216,
                27,
                skew=side * 0.144,
                back=1.042,
                curl=-side * 0.622,
                taper=0.571,
            )
            p(
                self.lo,
                0.049,
                x,
                1.374,
                2.726,
                1.168,
                26,
                skew=side * 0.079,
                rise=0.063,
                arch=0.117,
                curl=-side * 0.415,
                taper=0.732,
            )
            for j in range(5 if north else 3):
                u = 0.071 + j * 0.061
                p(
                    self.hi if not j else top,
                    u,
                    u + 0.049,
                    1.257 - j * 0.036,
                    2.22 - j * 0.081,
                    1.233,
                    35,
                    skew=side * 0.119,
                    arch=0.051,
                    curl=-side * 0.099,
                    rise=0.052,
                    taper=0.277,
                )
            p(
                top,
                0.308,
                0.954,
                2.079,
                3.114,
                1.109,
                26,
                skew=-side * 0.061,
                arch=0.057,
                curl=side * 0.166,
                rise=0.071,
                taper=0.419,
            )
            if detail:
                p(
                    self.hi,
                    0.332,
                    0.826,
                    2.049,
                    2.208,
                    1.175,
                    24,
                    skew=side * 0.134,
                    arch=0.138,
                    taper=0.615,
                    curl=side * 0.219,
                )
                p(self.rail, 0.224, 0.633, 0.215, 0.464, 1.205, 27, skew=side * 0.169, curl=side * 0.114)
                for j in range(8):
                    v = 0.31 + j * 0.033
                    p(flint, v, v + 0.013, 0.243, 0.464, 1.227, 22, skew=side * 0.062, back=1.143)
                p(self.mark, 0.482, 0.552, 1.086, 1.341, 1.163, 27, skew=side * 0.107, arch=0.063)
            self.ports(s, side, x + 0.013, 0.883, 1.684, 0.064, 19, 1.129)
        return s

    def ports(self, s, side, x0, x1, angle, width, n, r):
        if self.coarse:
            return
        a, b = sorted((side * (angle - width), side * (angle + width)))
        s.patch(self.casing, self.glass, x0, x1, a, b, 17, 4, r, r - 0.063)
        for j in range(n):
            if j % 7 == 5 or self.tiny and (j + int(x0 * 73)) % 9 > 3:
                continue
            x = x0 + (x1 - x0) * j / n
            y = x + (x1 - x0) / n * (0.72 if j % 4 == 0 else 0.53)
            s.patch(
                self.light,
                self.windows if j % 6 else self.ion,
                x,
                y,
                a + 0.528 * width,
                b - 1.017 * width,
                2,
                1,
                r + 0.012,
                r - 0.047,
                edge=0,
            )
            if self.f.size > 160 and j % 3 == 0:
                s.patch(
                    self.light, self.ion, x, y, a + 1.42 * width, b - 0.189 * width, 2, 1, r + 0.013, r - 0.047, edge=0
                )

    def drive(self, x, y, z, r, sleeve=True, depth=2.19):
        thrust(self.f, x, y, z, r, depth)
        if not sleeve:
            return
        # The controlled luminous planes are circular. The surrounding
        # cowling, afterburner blocks and exhaust shutters vary by yard.
        angular = self.yard in (1, 3)
        if angular:
            for h in sides:
                self.cut(
                    [
                        (x + 0.133 * r, y + h * r * 0.91, z, 0.15 * r, 0.74 * r),
                        (x + 0.88 * r, y + h * r, z, 0.36 * r, 0.96 * r),
                        (x + 1.77 * r, y + h * 0.89 * r, z, 0.27 * r, 0.97 * r),
                        (x + 2.87 * r, y + h * 0.76 * r, z, 0.119 * r, 0.74 * r),
                    ],
                    self.body if h > 0 else self.lo,
                    pattern=0,
                )
                if self.coarse:
                    continue
                for j in range(-2, 3):
                    p = V((x, y + h * 1.019 * r, z + j * r * 0.256))
                    self.bar(
                        p, p + X * 0.78 * r + Y * h * 0.269 * r, r * 0.153, self.clad if j else self.mark, 0.184 * r
                    )
                    self.strip(p + X * 0.09 * r, p + X * 0.18 * r + Y * h * 0.072 * r, r * 0.055, self.ion)
        if self.coarse:
            return
        for k in range(12):
            a = k * tau / 12
            if angular and abs(sin(a + 0.207)) < 0.66:
                continue
            self.casing.barrel(
                self.hi if k % 3 == 0 else self.clad,
                (y, z),
                x + 0.571 * r,
                x + 1.412 * r,
                0.903 * r,
                1.072 * r,
                a,
                a + 0.459,
                n=4,
            )
            self.slab.barrel(
                iron, (y, z), x + 0.411 * r, x + 1.889 * r, 0.809 * r, 1.084 * r, a + 0.086, a + 0.143, n=2
            )
            self.light.barrel(self.ion, (y, z), x + 0.751 * r, x + 0.793 * r, r, 1.076 * r, a + 0.168, a + 0.374, n=3)

    def spar(self, a, b, w=0.29, n=5, normal=Y):
        a, b = V(a), V(b)
        _, u, v = span(a, b, normal)
        for side in sides:
            for h in sides:
                off = (v * side + u * h) * w * 0.5
                # Continuous tubular chords carry tension across every bay.
                # The diagonal braces stay square so the web reads in profile.
                spine = loft([(0, 0, 0, 1, 1), (1, 0, 0, 1, 1)], 1, a + off, (b - a, u * w * 0.106, v * w * 0.106))
                spine.body(self.lines, self.hi if h == 1 else self.lo, 1, 12 if self.coarse else 16)
                for j in range(n):
                    delta = v * side * w if h > 0 else u * h * w
                    self.bar(a.lerp(b, j / n) + off, b.lerp(a, (n - 1 - j) / n) + off - delta, w * 0.098, self.clad)
        if self.coarse:
            return
        for j in range(n + 1):
            p = a.lerp(b, j / n)
            for h in sides:
                self.bar(p + (v * h - u) * w * 0.5, p + (v * h + u) * w * 0.5, w * 0.107, self.body)
                self.bar(p + (u * h - v) * w * 0.5, p + (u * h + v) * w * 0.5, w * 0.107, self.rail)
        self.bar(a, b, w * 0.19, iron)

    def bridge(self, x, y, z, r=1, axis=(X, Y, Z)):
        """Recessed watch with wrap-around panes and a keel under the chin."""
        u, v, w = axis
        root = V((x, y, z))
        if self.yard in (1, 3):
            self.cut(
                [
                    (-0.735, 0.057, 0, 0.079, 0.143),
                    (-0.381, 0.149, 0, 0.193, 0.292),
                    (0.182, 0.158, 0, 0.179, 0.302),
                    (0.576, 0.044, 0, 0.156, 0.247),
                    (0.703, 0.013, 0, 0.091, 0.124),
                ],
                self.glass,
                (u * r, v * r, w * r),
                root,
                pattern=0,
            )
            self.cut(
                [
                    (-0.817, 0.126, 0, 0.097, 0.256),
                    (-0.246, 0.324, 0, 0.105, 0.364),
                    (0.22, 0.349, 0, 0.093, 0.286),
                    (0.493, 0.228, 0, 0.037, 0.197),
                ],
                self.lo,
                (u * r, v * r, w * r),
                root,
                pattern=0,
            )
            for side in sides:
                pt = root + w * 0.304 * r * side
                self.bar(pt - u * 0.55 * r, pt + u * 0.412 * r, 0.096 * r, self.hi)
                if self.coarse:
                    continue
                for i in range(4):
                    p = pt + v * 0.173 * r + u * r * (-0.161 + i * 0.086)
                    self.strip(p, p + u * 0.056 * r, 0.041 * r)
                    self.bar(p + u * 0.069 * r - v * 0.118 * r, p + u * 0.087 * r + v * 0.139 * r, 0.027 * r, self.lo)
            return
        q = loft(
            [
                (-0.81, 0, 0, 0.047, 0.159),
                (-0.394, 0.112, 0, 0.241, 0.367),
                (0.083, 0.104, 0, 0.286, 0.333),
                (0.634, 0.027, 0, 0.19, 0.206),
                (0.75, 0, 0, 0.08, 0.114),
            ],
            0.74 if self.yard in (0, 2) else 0.43,
            root,
            (u * r, v * r, w * r),
        )
        q.body(self.f.body, self.glass, 8 if self.coarse else 22, 10 if self.coarse else 20)
        q.patch(self.casing, self.hi, 0.019, 0.56, -1.08, 1.08, 8, 6, 1.169, arch=0.071)
        q.patch(self.casing, self.lo, 0.096, 0.969, 1.842, 4.46, 11, 9, 1.173)
        if self.coarse:
            return
        q.patch(self.casing, self.clad, 0.23, 0.41, -1.16, 1.16, 6, 6, 1.19, arch=0.041, back=1.043)
        for h in sides:
            self.ports(q, h, 0.28, 0.94, 1.409, 0.273, 11, 1.061)
            a, b = sorted((h * 0.119, h * 1.344))
            for i in range(4):
                q.patch(self.slab, iron, 0.568 + i * 0.099, 0.577 + i * 0.099, a, b, 1, 6, 1.067, skew=h * 0.03)
            q.patch(self.light, self.windows, 0.928, 0.948, a, b, 3, 8, 1.04, 0.992, 0.0)
            start = root + r * (w * h * 0.267 + v * 0.19 - u * 0.22)
            self.bar(start, start - u * 0.377 * r, 0.033 * r, self.hi)
            self.strip(start - u * 0.377 * r, start - u * 0.406 * r, 0.029 * r, ruby if h < 0 else self.ion)

    def lance(self, a, b, r=0.15, hot=True):
        """Telescoping probe; short forks are machined into the forward housing."""
        p, q = V(a), V(b)
        _, y, z = span(a, b)
        u = q - p
        if self.coarse:
            self.bar(p, p + u * 0.48, 1.47 * r, self.lo)
            self.bar(p + u * 0.43, q, r * 0.63, self.hi)
            return
        for j, (l, h, w, col) in enumerate(
            ((0, 0.38, 1, self.lo), (0.34, 0.58, 0.73, self.body), (0.52, 0.81, 0.49, iron), (0.76, 1, 0.24, self.hi))
        ):
            self.bar(p + l * u, p + h * u, r * w * 1.72, col, r * w * 1.47)
            self.bar(p + (h - 0.068) * u, p + (h - 0.019) * u, r * w * 1.944, self.clad if j % 2 else self.hi)
        for side in sides:
            start = p + (0.77 * y + z * side * 0.52) * r
            self.bar(start, start + u * 0.457, r * 0.36, self.rail)
            self.bar(start + u * 0.43, start + u * 0.603, r * 0.179, self.hi)
        if hot:
            self.strip(q - u * 0.037, q, r * 0.406, ember)

    def sail(self, a, b, chord, tip, n=6, rake=X, split=False):
        """Raked cooling panels with a gap between each pair of vanes."""
        p, q = V(a), V(b)
        u = (q - p).normalized()
        normal = u.cross(rake).normalized()
        self.bar(p, q, 0.095, self.hi)
        self.bar(p + rake * chord * 0.41, q + rake * tip * 0.41, 0.046, self.rail)
        for j in range(n):

            def row(i, r):
                return p.lerp(q, i) + rake * ((chord * (1 - i) + tip * i) * r)

            lo = (j + 0.042) / n
            hi = (j + (0.83 if split else 0.969)) / n
            panel = [row(lo, -0.482), row(lo, 0.452), row(hi, 0.471), row(hi, -0.482)]
            self.plate(self.clad if j % 4 == 0 else self.body, panel, 0.068, normal)
            if self.coarse:
                continue
            for sign in sides:
                off = sign * normal * 0.039
                self.plate(
                    self.rail,
                    [
                        row(lo + 0.023 / n, -0.39) + off,
                        row(lo + 0.044 / n, 0.284) + off,
                        row(hi - 0.132 / n, 0.318) + off,
                        row(hi - 0.112 / n, -0.411) + off,
                    ],
                    0.022,
                    normal,
                )
                for k in range(7):
                    t = -0.369 + k * 0.107
                    self.bar(row(lo, t) + off * 1.47, row(hi, t) + off * 1.47, 0.023, self.lo if k % 3 else flint)
            self.bar(panel[0], panel[1], 0.081, self.hi if j == 0 else self.lo)
            self.bar(panel[1], panel[2], 0.075, self.mark if j == n - 1 else self.hi)
        self.strip(q, q + u * 0.069, 0.052, ruby)

    def fan(self, a, b, chord, tip, width=0.22, c=None, normal=Y, lift=0):
        """Draped blade over two different chord lengths, with leading-edge brass."""
        p, q = V(a), V(b)
        length = (q - p).length
        u = (q - p).normalized()
        v = normal.cross(u).normalized()
        if v.x < 0:
            v = -v
        w = u.cross(v)
        if w.dot(normal) < 0:
            w = -w
        shape = loft(
            [
                (0, 0, 0, chord * 0.5, width),
                (0.28, -chord * 0.022, lift * 0.21, chord * 0.44 + tip * 0.11, width * 0.962),
                (0.77, 0.047 * tip, lift * 0.55, chord * 0.142 + tip * 0.384, width * 0.52),
                (1, 0.0, 0, 0.5 * tip, 0.114 * width),
            ],
            0.81,
            p,
            (u * length, v, w),
            camber=-0.131,
        )
        shape.body(self.f.body, c or self.body, 7 if self.coarse else 22, 8 if self.coarse else 14)
        if self.coarse:
            return
        for side in sides:
            for j, (s, t, label, k) in enumerate(
                ((0.046, 0.69, self.hi, 1.109), (0.714, 2.08, c or self.body, 1.073), (2.14, 3.08, self.clad, 1.158))
            ):
                low, high = sorted((side * s, side * t))
                shape.patch(
                    self.casing, label, 0.062, 0.937, low, high, 17, 5, k, skew=0.071 * side, arch=0.035, rise=0.069
                )
            low, high = sorted((side * 0.27, side * 2.91))
            shape.patch(self.casing, self.mark, 0.616, 0.702, low, high, 4, 9, 1.205, skew=-side * 0.117)
            shape.patch(self.casing, self.hi, 0.721, 0.744, low, high, 3, 9, 1.196, skew=-side * 0.117)
            self.ports(shape, side, 0.189, 0.567, 1.11, 0.084, 12, 1.152)
        self.strip(q, q + 0.077 * u, 0.049, self.ion)

    def instruments(self, s, facing, kind):
        """Forward pressure door, optical windows or an armoured heat intake."""
        center, u, v = s.frame(1)
        normal = V(facing).normalized()
        step = min(u.length, v.length, 0.21)
        n = 10 if self.coarse else 24
        edge = [s.point(1, k * tau / n) - center for k in range(n)]

        def flange(mat, radius, front, back):
            p = center + (front + back) * 0.5 * step * normal
            self.plate(mat, [p + r * radius for r in edge], (front - back) * step, normal, 0.077)

        flange(self.clad, 1.017, 0.151, -0.29)
        if self.coarse:
            return
        flange(self.hi, 0.926, 0.183, 0.106)
        flange(blank, 0.85, 0.202, 0.139)
        face = center + normal * (0.206 * step)
        if kind in ('duplex', 'scope'):
            for sign in sides if kind == 'duplex' else (0,):
                size = min(0.744 * u.length, (0.366 if sign else 0.693) * v.length)
                q = face + v * (0.424 * sign)
                self.journal(q, normal, size, lit=sign <= 0)
            if kind == 'scope' and v.length > u.length * 1.37:
                for i in sides:
                    a = face + v * (i * 0.662)
                    self.strip(a - u * 0.161, a + u * 0.161, step * 0.109)
        elif kind == 'vanes':
            for i in range(-2, 3):
                p = face + u * (i * 0.282)
                reach = (0.746 - 0.061 * abs(i) ** 2) * v
                self.bar(p - reach, p + reach, step * 0.124, self.lo)
                self.bar(
                    p - reach + normal * (step * 0.056), p + reach + normal * (step * 0.056), step * 0.047, self.hi
                )
            self.strip(face + u * 0.719 - v * 0.244, face + u * 0.719 + v * 0.244, step * 0.057)
        elif kind == 'slit':
            for sign in sides:
                pts = [
                    (x, y * sign)
                    for x, y in ((-0.481, 0.08), (0.37, 0.08), (0.661, 0.27), (-0.374, 0.569), (-0.712, 0.423))
                ]
                self.plate(self.lo, [face + v * x + u * y for x, y in pts], step * 0.097, normal)
                self.strip(
                    face - v * 0.42 + u * (0.219 * sign), face + v * 0.303 + u * (0.219 * sign), step * 0.095, self.ion
                )
        else:
            raise ValueError(kind)

    def journal(self, center, normal, r, depth=0.28, lit=True):
        """An instrument seat, recessed optical shutter and six retaining shoes."""
        p = V(center)
        t, x, y = loft_axis(normal)
        for i, (d, size, c) in enumerate(
            ((0, 0.91, self.lo), (0.057, 0.995, self.body), (0.11, 0.822, iron), (0.178, 0.714, blank))
        ):
            if self.coarse and i % 2 == 1:
                continue
            a, b = d - depth, d + 0.038
            shape = loft(
                [(a, 0, 0, size, size), (b, 0, 0, size * 0.944, size * 0.944)], 0.842, p, (t * r, x * r, y * r)
            )
            shape.body(self.f.body, c, 1, 10 if self.coarse else 24)
        if self.coarse:
            return
        for j, (d, s, w, c) in enumerate(
            (
                (0.071, 0.951, 0.077, self.hi),
                (0.138, 0.841, 0.063, self.clad),
                (0.196, 0.679, 0.028, silver),
                (0.218, 0.491, 0.111, self.lo),
                (0.219, 0.318, 0.034, self.ion if lit else self.hi),
            )
        ):
            halo(
                self.light if c == self.ion else self.casing,
                c,
                p + t * r * d,
                (x, y),
                r * s,
                (r * w, r * w * 0.9),
                n=24,
                m=7,
            )
        for i in range(6):
            a = i * pi / 3
            u = x * cos(a) + y * sin(a)
            q = p + u * r * 0.797
            self.bar(q, q + t * r * 0.263, r * 0.141, self.hi)
            self.bar(q + t * r * 0.264, q - u * r * 0.236 + t * r * 0.243, r * 0.118, self.lo)
            if lit:
                self.strip(q + t * r * 0.278, q - u * r * 0.087 + t * r * 0.278, r * 0.059, self.windows)

    def receiver(self, center, direction, r, hood=False):
        """Segmented reflecting surface, isolated feed and anti-glare rim."""
        p = V(center)
        normal, u, v = loft_axis(direction)

        def point(t, a):
            return p + r * (normal * (0.267 * t * t) + (u * cos(a) + v * sin(a)) * t)

        n = 10 if self.coarse else 24
        for j in range(n):
            a = tau * j / n
            b = tau * (j + 0.979) / n
            for i in range(2 if self.coarse else 5):
                seg = 2 if self.coarse else 5
                t = 0.069 + 0.926 * i / seg
                h = t + 0.916 / seg
                path = [point(t, a), point(h, a), point(h, b), point(t, b)]
                self.plate(
                    self.lo if (j + i) % 6 == 0 else self.body if not hood else self.rail,
                    path,
                    r * 0.054,
                    normal,
                    0.03,
                )
            self.bar(point(0.991, a), point(0.991, tau * (j + 1) / n), r * 0.078, self.hi)
            if j % (n // 4) == 0:
                self.bar(point(0.886, a), p + normal * 0.586 * r, 0.047 * r, self.clad)
            if self.coarse:
                continue
            self.bar(point(0.21, a) - normal * 0.074 * r, point(0.93, a) - normal * 0.047 * r, 0.063 * r, self.rail)
            self.strip(point(0.948, a) + normal * 0.058 * r, point(0.948, b) + normal * 0.058 * r, 0.009 * r)
        self.bar(p - normal * 0.325 * r, p + normal * 0.203 * r, 0.271 * r, self.lo)
        self.bar(p + normal * 0.548 * r, p + normal * 0.713 * r, 0.139 * r, self.clad)
        self.strip(p + normal * 0.707 * r, p + normal * 0.754 * r, 0.099 * r, self.ion)

    def strakes(self, s, c, count):
        """Continuous deck laps on high-speed and shielded hulls."""
        if self.coarse:
            s.patch(self.casing, c, 0.057, 0.945, -1.354, 1.354, 11, 7, 1.133)
            return s
        for side in sides:
            for n, paints in enumerate(
                (
                    (self.hi if self.yard == 0 else self.clad, 0.03, 0.707),
                    (c, 0.734, 1.328),
                    (self.lo, 1.478, 1.834),
                    (c, 1.912, 2.651),
                    (self.lo, 2.69, 3.158),
                )
            ):
                col, a, b = paints
                a, b = sorted((a * side, b * side))
                sign = side * (-1 if n % 2 == 0 else 1)
                s.patch(
                    self.casing,
                    col,
                    0.048,
                    0.949,
                    a,
                    b,
                    23,
                    5,
                    1.108,
                    skew=sign * 0.083,
                    arch=0.027,
                    rise=0.033,
                    curl=side * 0.067,
                    taper=0.096,
                )
                if n != 2:
                    continue
                for k in range(15):
                    start = 0.127 + 0.043 * k
                    s.patch(
                        self.slab,
                        self.hi if k % 7 == 0 else iron,
                        start,
                        start + 0.024,
                        a,
                        b,
                        3,
                        4,
                        1.151,
                        1.014,
                        skew=sign * 0.097,
                    )
            for i in range(count):
                u = 0.111 + 0.603 * i / count
                v = u + 0.763 / count
                a, b = sorted((side * 0.163, side * 1.321))
                s.patch(
                    self.casing,
                    c if i % 2 else self.hi,
                    u,
                    v,
                    a,
                    b,
                    14,
                    9,
                    1.198 - 0.017 * i,
                    1.06,
                    skew=-side * 0.177,
                    curl=side * 0.464,
                    rise=0.096,
                    taper=0.669,
                )
                if i == 0:
                    s.patch(
                        self.casing,
                        self.mark,
                        u + 0.044,
                        u + 0.086,
                        a,
                        b,
                        4,
                        9,
                        1.273,
                        1.099,
                        skew=-side * 0.132,
                        curl=side * 0.102,
                        taper=0.214,
                    )
            self.ports(s, side, 0.259, 0.881, 2.17, 0.072, 29, 1.16)
        return s

    def node(self, a, b, r, style=0):
        """Socketed field emitter on an insulating stem. Aiming marks
        are fixed to the cage, never to the moving flight model's target."""
        p, q = V(a), V(b)
        x, y, z = span(p, q)
        self.bar(p, q, r * 0.596, self.rail)
        self.bar(p, p.lerp(q, 0.56), r * 0.746, self.hi)
        self.journal(q, x, r, 0.49)
        for h in sides:
            u = y if not style else z
            v = q + u * h * r * 0.781
            self.bar(v, v + x * r * 0.92, 0.196 * r, self.clad)
            self.bar(v + x * r * 0.763, v + x * r * 1.101 - h * u * r * 0.21, 0.222 * r, self.hi)
            self.strip(
                v + x * r * 0.831 - h * u * 0.073 * r, v + x * r * 1.046 - h * u * 0.216 * r, 0.087 * r, self.ion
            )

    def silo(self, a, b, r, pair=False):
        """A shielded launch tunnel with a closed shutter inside the mouth."""
        p, q = V(a), V(b)
        x, y, z = span(a, b)
        u = q - p
        if self.yard in (1, 3):
            self.forged(p, q, r, r * 1.06, self.clad, tip=0.933)
        else:
            shape = loft(
                [
                    (0, 0.0, 0, 0.458, 0.609),
                    (0.208, 0.08, 0, 0.993, 1.008),
                    (0.699, 0, 0, 1.019, 1.088),
                    (1, 0, 0, 0.811, 0.877),
                ],
                0.779,
                p,
                (u, y * r, z * r),
            )
            shape.body(self.f.body, self.lo, 6 if self.coarse else 23, 10 if self.coarse else 16)
            for h in sides:
                lo, hi = sorted((h * 0.054, h * 2.118))
                shape.patch(
                    self.casing, self.hi, 0.099, 0.948, lo, hi, 5 if self.coarse else 17, 6, 1.073, skew=-h * 0.063
                )
            if not self.coarse:
                shape.patch(self.casing, self.mark, 0.794, 0.844, -1.056, 1.056, 4, 12, 1.117)
        scale = 0.351 if pair else 0.694
        for k in sides if pair else (0,):
            center = q + y * r * k * 0.427
            self.journal(center + x * r * 0.093, x, r * scale, 0.52, False)
            if self.coarse:
                continue
            for h in sides:
                start = center + x * r * 0.263 + h * z * r * scale * 0.42
                self.strip(start - y * r * 0.169, start + y * r * 0.169, r * 0.031, ember)
