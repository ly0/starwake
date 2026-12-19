"""Blender tooling for instruments in free orbit. Local Z is up.
Frames carry the rotation of the mounting rail, including its service rings.
"""

from itertools import pairwise
from math import cos, sin, tau

from mathutils import Vector

from cityworks import D, Frame, Q, Yard, frost, slate, steel
from crownworks import basalt, day, glaze, opal, tin
from harbor_foundry import alloy, char, edge, iron, rail


class Plant(Yard):
    """No ports here. Pivots, service separations and stroke axes are
    specified in casting space. Each actuator owns an independent submesh."""

    def finish(self, eye):
        self.current.commit()
        return eye

    def hinge(self, name, slide, f, x, y, z, turn, tilt, rate=0, axis=(0, 0, 1)):
        pos = f.at(x, y, z)
        direction = (f.at(*axis) - f.o).normalized()
        shift = f.at(*slide) - f.o
        root = self.part(name, tuple(shift), rate, pos, direction)
        return Frame(root.g, pos, f.x, f.y, f.z).on(a=turn, p=tilt)


def pitch(n, offset=0):
    for j in range(n):
        yield (j + offset) * tau / n


def around(f, c, r, w, z, h, n=36, angle=0, sweep=tau, b=0.35):
    """A continuous hollow channel, or a partial shroud."""
    f.arc(c, [(angle + sweep * i / n, r, z, w, h) for i in range(n + 1)], b=b)


def collar(f, r, c=None, s=0, n=12):
    """A through-bearing with load pads. No central cover on the ring."""
    w = f.g.yard
    c = c or w.armor
    around(f, iron, r, r * 0.281, s, 0.387 * r, 4 * n)
    around(f, steel, r, r * 0.327, s + 0.167 * r, 0.094 * r, 4 * n)
    around(f, w.light, r, r * 0.069, s + 0.208 * r, 0.038 * r, 4 * n)
    around(f, basalt, r * 1.14, r * 0.096, s - 0.076 * r, 0.085 * r, 4 * n)
    for angle in pitch(n):
        u = f.on(z=s, a=angle)
        u.panel(c, r * 1.058, 0, 0.204 * r, 0.273 * r, 0.68 * r / n * 6, 0.119 * r, 0.477)
        u.box(rail, 1.07 * r, 0, 0.259 * r, r * 0.159, r / n * 1.799, 0.046 * r, 0.148)
        u.box(w.light, r * 1.146, 0, -0.063 * r, 0.087 * r, 0.124 * r, 0.049 * r)


def bearing(f, r, c=None, signal=None):
    """Gearbox in the local XY plane with top face at +0.36r."""
    w = f.g.yard
    c = c or w.paint
    f.shaft(iron, 0, 0, 0, r, 0.397 * r, 20)
    f.shaft(c, 0, 0, 0.198 * r, r, 0.19 * r, 20, 0.922)
    f.shaft(char, 0, 0, 0.29 * r, 0.754 * r, 0.031 * r, 20)
    f.shaft(steel, 0, 0, 0.311 * r, 0.565 * r, 0.057 * r, 16, 0.926)
    f.shaft(signal or w.light, 0, 0, 0.341 * r, 0.203 * r, 0.029 * r, 16)
    for a in pitch(6):
        side = f.on(a=a)
        side.box(alloy, r * 0.773, 0, 0.281 * r, 0.235 * r, 0.143 * r, 0.076 * r, 0.363)
        side.shaft(frost, r * 0.799, 0, 0.319 * r, 0.032 * r, 0.019 * r, 6)


def loom(f, knots, c, ribs=9, seam=0.914, power=2.0, n=32, accent=None):
    """Swept, double-skinned pressure casing. Frames contain local
    X, Y and Z and transverse and vertical radii. The longitudinal joins
    and the plated backs are continuous, with angular clearance for seals."""
    w = f.g.yard
    trim = accent or w.paint

    def signed(t):
        return (1 if t > 0 else -1) * abs(t) ** (2 / power)

    def point(k, t, amount):
        x, y, z, a, b = k
        return f.at(x, y + signed(cos(t)) * a * amount, z + signed(sin(t)) * b * amount)

    def panel(mat, sections, lo, hi, m, outer, inner):
        coords = []
        ids = []

        def sample(s):
            return lo + (hi - lo) * s / m

        width = m + 1
        l = len(sections) * width
        for offset, t in ((0, outer), (l, inner)):
            for i, k in enumerate(sections):
                coords.extend(point(k, sample(j), t) for j in range(width))
                if not i:
                    continue
                for j in range(m):
                    a = offset + (i - 1) * width + j
                    face = (a, a + 1, a + 1 + width, a + width)
                    ids.append(face if not offset else face[::-1])
        back = l - width
        for j in range(m):
            ids.extend([(j, l + j, l + j + 1, j + 1), (back + j, back + j + 1, l + back + j + 1, l + back + j)])
        for i in range(len(sections) - 1):
            a = i * width
            b = a + m
            ids.extend([(a, a + width, l + a + width, l + a), (b, l + b, l + b + width, b + width)])
        f.g.push(mat, coords, ids)

    rings = []
    for k in knots:
        rings.append([point(k, a, 0.986) for a in pitch(n)])
    f.g.push(basalt, rings[0], [tuple(reversed(range(n)))])
    f.g.push(basalt, rings[-1], [tuple(range(n))])
    for p, q in pairwise(rings):
        f.g.push(iron, p + q, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)])
    for j in range(ribs):
        phi = j * tau / ribs
        alpha = phi + (1 - seam) * 0.55 * tau / ribs
        beta = phi + seam * tau / ribs
        offset = 1.036 if j % 3 == 0 else 1.021
        panel(c if j % 5 else trim, knots, alpha, beta, 6, offset, 0.964)
        mid = alpha * 0.55 + beta * 0.45
        if len(knots) > 3:
            panel(tin if j % 3 else w.armor, knots[1:-1], alpha, mid, 3, offset + 0.011, 0.991)
            panel(w.light if j % 3 == 1 else rail, knots[1:-1], beta - 0.024, beta + 0.012, 2, offset + 0.015, 0.982)


def vane(f, c, l, d, tiles=7):
    """Thin, double-sided thermal panel about the X axis."""
    f.box(basalt, l * 0.504, 0, 0, l, d, 0.046, 0.481)
    f.box(iron, 0.49 * l, 0, 0, 1.041 * l, d * 0.16, 0.081, 0.371)
    for side in D:
        y = side * d * 0.449
        f.tie(edge, (0.061, y, 0), (0.958 * l, y, 0), 0.032)
        f.box(steel, l * 0.061, 0.203 * d * side, 0, 0.136 * l, 0.447 * d, 0.077, 0.409)
    f.shaft_x(alloy, 0, 0, 0, d * 0.146, 0.264, 12)
    for j in range(tiles):
        u = (0.104 + 0.829 * (j + 0.5) / tiles) * l
        f.panel(c, u, 0, 0.008, 0.791 * l / tiles, 0.835 * d, 0.058, 0.14, 0.963)
        f.box(rail, u, 0, 0.037, 0.032 * l / tiles, 0.763 * d, 0.009)
        f.box(opal, u - 0.33 * l / tiles, 0, 0.037, 0.031 * l / tiles, 0.767 * d, 0.008)
        if j % 3 == 1:
            f.box(f.g.yard.light, u, 0.367 * d, 0.043, 0.264 * l / tiles, 0.019, 0.01)
    for x in (0.091, 0.927):
        f.box(tin, l * x, 0, 0.012, 0.031, d * 0.899, 0.096, 0.286)


def mirror(f, r, depth, c=glaze, spokes=12):
    """Ribbed parabolic reflector about +Z with a real focal point."""
    w = f.g.yard
    f.shaft(basalt, 0, 0, -0.121 * r, 0.236 * r, 0.356 * r, 16, 1.268)
    for a in pitch(spokes):
        pts = []
        faces = []
        for i in range(7):
            t = 0.144 + 0.854 * i / 6
            for j in range(5):
                angle = a + (0.023 + 0.954 * j / 4) * tau / spokes
                pts.append(f.at(r * t * cos(angle), r * t * sin(angle), r * depth * t * t))
                if i and j:
                    k = i * 5 + j
                    faces.append((k - 6, k - 1, k, k - 5))
        rev = [p - f.z * (0.064 * r) for p in pts]
        f.g.push(c, pts, faces)
        f.g.push(slate, rev, [face[::-1] for face in faces])
        edgeIds = [0, 5, 10, 15, 20, 25, 30, 31, 32, 33, 34, 29, 24, 19, 14, 9, 4, 3, 2, 1]
        f.g.push(steel, pts + rev, [(j, i, i + 35, j + 35) for i, j in zip(edgeIds, edgeIds[1:] + [0])])
        arm = f.on(a=a)
        arm.tie(steel, (0.122 * r, 0, -0.106 * r), (0.566 * r, 0, (depth * 0.338 - 0.09) * r), 0.043 * r)
        arm.tie(alloy, (0.535 * r, 0, (depth * 0.299 - 0.085) * r), (0.979 * r, 0, (depth - 0.06) * r), 0.034 * r)
    around(f, iron, 0.994 * r, 0.069 * r, r * (depth - 0.017), r * 0.088, spokes * 4)
    around(f, c, 0.992 * r, 0.072 * r, r * (depth + 0.012), r * 0.047, spokes * 4)
    for a in pitch(3):
        port = f.on(a=a)
        port.tie(frost, (0.873 * r, 0, r * depth * 0.747), (0.039 * r, 0, r * 0.626), r * 0.026)
        port.box(w.light, r, 0, depth * r, r * 0.061, r * 0.147, r * 0.087)
    f.shaft(char, 0, 0, r * 0.661, r * 0.121, r * 0.182, 12)
    f.shaft(w.light, 0, 0, r * 0.762, r * 0.097, r * 0.034, 12)
    f.mast(0, 0, r * 0.72, r * 0.319, 0.014 * r, day)


def comb(f, c, l, d, n=9):
    f.box(char, 0, 0, 0, l, d, 0.062, 0.195)
    for j in range(n):
        x = ((j + 0.5) / n - 0.5) * l
        f.on(x, 0, 0.023, p=0.277).box(c, 0, 0, 0, l * 0.644 / n, d * 0.914, 0.065, 0.177)
    for k in D:
        f.box(rail, 0, d * 0.48 * k, 0, l, d * 0.076, 0.111)
    f.box(f.g.yard.light, l * 0.411, 0, 0.033, 0.013, d * 0.769, 0.062)


def derrick(f, c, start, knee, end, r):
    a, b, d = map(Vector, (start, knee, end))
    for p, q in ((a, b), (b, d)):
        f.tie(iron, p, q, r * 1.57, r * 1.345)
        for h in D:
            off = Vector((0, r * 0.684 * h, 0))
            f.tie(c, p.lerp(q, 0.027) + off, q.lerp(p, 0.04) + off, r * 0.803, r * 0.782)
        f.tie(steel, p.lerp(q, 0.211), p.lerp(q, 0.64), r * 1.82, r * 1.749)
    for p in (a, b, d):
        f.on(*p, r=Q).shaft(rail, 0, 0, 0, 1.342 * r, r * 2.43, 18)
        for h in D:
            bearing(f.on(p.x, p.y + h * 1.219 * r, p.z, r=-Q * h), r * 1.154, c)
