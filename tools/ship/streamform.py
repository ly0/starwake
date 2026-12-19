"""Swept pressure surfaces shared by Starwake spacecraft and orbital works.

Blender evaluates the meshes in metres scaled by the yard. Local coordinates
stay in each builder's own axes. Sections are Hermite interpolated, with a
shape-preserving derivative at extrema. Panel returns, flanges and channel
walls are surfaces in their own right, including on the optical proxy.
"""

from math import sin, cos, pi, tau, copysign
from bisect import bisect_right
from mathutils import Vector as V

X, Y, Z = (V(p) for p in ((1, 0, 0), (0, 1, 0), (0, 0, 1)))


def join(out, mat, verts, faces):
    if hasattr(out, 'shape'):
        out.shape(verts, faces, mat)
    else:
        out.push(mat, verts, faces)


def smooth_metal(mesh, angle=0.63):
    # Keep a hard crease on recessed panel lips and no discontinuity
    # across a broad cambered shell. The exporter uses corner split normals.
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.set_sharp_from_angle(angle=angle)
    mesh.update()


def power(x, e):
    return copysign(abs(x) ** e, x)


def series(knots):
    """Monotone piecewise cubic Hermite spline of several section properties."""
    dx = [b[0] - a[0] for a, b in zip(knots, knots[1:])]
    assert len(dx) > 0 and min(dx) > 0, knots
    s = [[(y - x) / d for x, y in zip(a[1:], b[1:])] for a, b, d in zip(knots, knots[1:], dx)]
    m = [s[0]]
    for j in range(1, len(s)):
        u, v = 2 * dx[j] + dx[j - 1], dx[j] + 2 * dx[j - 1]
        m.append([0.0 if a * b <= 0 else (u + v) / (u / a + v / b) for a, b in zip(s[j - 1], s[j])])
    m.append(s[-1])
    xs = [a[0] for a in knots]

    def read(t):
        j = max(0, min(len(dx) - 1, bisect_right(xs, t) - 1))
        step = dx[j]
        p = min(1.0, max(0.0, (t - xs[j]) / step))
        a = (1 + 2 * p) * (1 - p) ** 2
        b = p * (1 - p) ** 2 * step
        c = (p - 1) * p * p * step
        return tuple(
            a * x + (1 - a) * y + b * g + c * h
            for x, y, g, h in zip(knots[j][1:], knots[j + 1][1:], m[j], m[j + 1])
        )

    return read


class Skin:
    def __init__(self, frame, exponent=0.86, camber=0, texture=None):
        self.frame, self.e, self.camber, self.texture = frame, exponent, camber, texture
        self._at = None

    def point(self, t, theta, r=1.0):
        if self._at != t:
            self._at = t
            self._basis = self.frame(t)
        center, u, v = self._basis
        c, s = cos(theta), sin(theta)
        x, y = power(c, self.e), power(s, self.e)
        if self.texture:
            r *= self.texture(t, theta)
        return center + u * (x * r + self.camber * y * y) + v * (y * r)

    def body(self, out, mat, n=18, m=24, lo=0, hi=1, closed=False, seal=None):
        """Sweep a closed envelope. A custom seal can take either end ring."""
        verts = []
        faces = []
        for i in range(n + 1 - int(closed)):
            t = lo + (hi - lo) * i / n
            verts.extend(self.point(t, j * tau / m) for j in range(m))
        for i in range(n):
            a, b = i * m, (i + 1) * m % len(verts)
            for j in range(m):
                k = (j + 1) % m
                faces.append((a + j, a + k, b + k, b + j))
        if not closed:
            for i, step in ((0, 1), (n, -1)):
                if seal:
                    edge = verts[i * m : (i + 1) * m]
                    j = (i + step) * m
                    if seal(i == n, edge, verts[j : j + m]):
                        continue
                mid = len(verts)
                verts.append(sum(verts[i * m : i * m + m], V()) / m)
                for j in range(m):
                    a, b = i * m + j, i * m + (j + 1) % m
                    faces.append((mid, a, b) if i else (mid, b, a))
        self._orient(verts, faces, lo, m)
        join(out, mat, verts, faces)
        return self

    def _orient(self, verts, faces, lo, m):
        # Some builders supply mirrored port/starboard frames.
        a, b, c = [verts[k] for k in faces[0][:3]]
        if (b - a).cross(c - a).dot(a - self.frame(lo)[0]) < 0:
            faces[:] = [face[::-1] for face in faces]

    def patch(
        self,
        out,
        mat,
        lo,
        hi,
        a,
        b,
        n=8,
        m=4,
        r=1.035,
        back=0.994,
        edge=0.035,
        skew=0.0,
        taper=0.0,
        arch=0.0,
        rise=0.0,
        curl=0.0,
    ):
        """Conformal, swept armour leaf. Ends and sides can taper independently.

        The outside of the leaf follows the parent skin. Four return walls
        fold under the skin. The annular bevel takes the light at a grazing
        angle without painting a highlight onto the plate.
        """
        if hi <= lo or b <= a:
            raise ValueError([lo, hi, a, b])
        lw = hi - lo
        span = b - a

        def probe(i, j, level, gap):
            p = gap + (1.0 - 2 * gap) * i / n
            v = gap + (1.0 - 2 * gap) * j / m
            t = lo + lw * p + skew * (v - 0.5) + arch * (0.5 - abs(v - 0.5))
            ang = (a + b) * 0.5 + span * (v - 0.5) * (1.0 - taper * p) + curl * p
            return self.point(t, ang, level + rise * sin(pi * p) * sin(pi * v))

        w = m + 1
        verts = [probe(i, j, r, edge) for i in range(n + 1) for j in range(w)]
        faces = []
        for i in range(n):
            for j in range(m):
                k = i * w + j
                faces.append((k, k + 1, k + 1 + w, k + w))
        if back is not None:
            ring = (
                [j for j in range(m)]
                + [i * w + m for i in range(n)]
                + [n * w + j for j in range(m, 0, -1)]
                + [i * w for i in range(n, 0, -1)]
            )
            base = ring[:]
            count = len(ring)
            # Shoulder then an undercut into the backing.
            steps = [(r - (r - back) * 0.28, 0.0), (back, 0.0)] if edge else [(back, 0.0)]
            for depth, margin in steps:
                loop = list(range(len(verts), len(verts) + count))
                verts.extend(probe(k // w, k % w, depth, margin) for k in base)
                for j in range(count):
                    a0, b0 = ring[j - 1], ring[j]
                    faces.append((b0, a0, loop[j - 1], loop[j]))
                ring = loop
        p, q, s = [verts[k] for k in faces[0][:3]]
        if (q - p).cross(s - p).dot(
            p - self.frame(lo + lw * edge + skew * (edge - 0.5) + arch * edge)[0]
        ) < 0:
            faces = [face[::-1] for face in faces]
        join(out, mat, verts, faces)
        return self


def loft(knots, exponent=0.84, origin=(0, 0, 0), axes=(X, Y, Z), camber=0, texture=None):
    """Section (station, first offset, second offset, two radii[, roll])."""
    base = V(origin)
    along, u, v = [V(q) for q in axes]
    low = knots[0][0]
    span = knots[-1][0] - low
    read = series(knots)

    def frame(t):
        at = low + span * t
        values = read(at)
        y, z, h, w = values[:4]
        if len(values) > 4:
            c, s = cos(values[4]), sin(values[4])
            return base + along * at + u * y + v * z, (c * u + s * v) * h, (c * v - s * u) * w
        return base + along * at + u * y + v * z, u * h, v * w

    return Skin(frame, exponent, camber, texture)


def tube(out, col, track, radius, steps=12, sides=6, axis=Z, closed=False, e=1):
    """Planar or spatial swept tube, using a reference vector away from the tangent."""

    def frame(t):
        center = track(t)
        d = (track(min(1.0, t + 0.0002)) - track(max(0.0, t - 0.0002))).normalized()
        u = d.cross(axis)
        if u.length < 0.0001:
            u = d.cross(Y if abs(d.y) < 0.93 else X)
        u.normalize()
        sy, sz = (radius, radius) if isinstance(radius, (float, int)) else radius
        return center, u * sy, d.cross(u) * sz

    return Skin(frame, e).body(out, col, steps, sides, closed=closed)


def halo(out, col, center, axes, rad, wh, a=0, span=tau, n=48, m=10, e=0.8, profile=None):
    base = V(center)
    u, v = [V(axis) for axis in axes]
    w = u.cross(v).normalized()
    x, y = (rad, rad) if isinstance(rad, (int, float)) else rad

    def frame(t):
        angle = a + t * span
        c, s = cos(angle), sin(angle)
        k, h, p, q = (1.0, 1.0, 0.0, 0.0) if profile is None else profile(t)
        return (
            base + u * ((x + p) * c) + v * ((y + p) * s) + w * q,
            (u * c + v * s) * (wh[0] * k),
            -w * (wh[1] * h),
        )

    return Skin(frame, e).body(out, col, n, m, closed=abs(span - tau) < 0.00001)


def aperture(out, glow, center, across, up, length, paints, res=32, exp=0.51):
    """Recessed slip. 'center' lies at its outer rim; across x up points out.
    The dark inner wall, the gallery, the glowing jambs and the sill all
    have separate depths. This is open towards the approach direction.
    """
    base, hor, vert = V(center), V(across), V(up)
    front = hor.cross(vert).normalized()
    n = res
    deck, liner, armour, lip, inside, strip, hot = paints

    def at(a, r, d):
        z = power(sin(a), exp)
        return (
            base
            + hor * (r * power(cos(a), exp) * (1 - 0.118 * z))
            + vert * (r * z)
            + front * ((d - 0.077 * (1 - z * z)) * length)
        )

    def rim(r0, r1, d0, d1, col, light=False):
        verts = [at(i * tau / n, r, d) for d, r in ((d0, r0), (d1, r1)) for i in range(n)]
        faces = []
        for i in range(n):
            j = (i + 1) % n
            faces.append((i, j, j + n, i + n))
        join(glow if light else out, col, verts, faces)

    profile = [
        (1.27, -1.27, deck),
        (1.29, -0.72, liner),
        (1.18, -0.22, armour),
        (1.12, -0.04, lip),
        (0.98, 0.0, armour),
        (0.912, -0.041, lip),
        (0.903, -0.08, strip),
        (0.891, -0.117, inside),
        (0.838, -0.146, liner),
        (0.821, -0.318, inside),
        (0.815, -0.366, strip),
        (0.81, -0.406, liner),
        (0.76, -0.642, inside),
        (0.746, -0.678, hot),
        (0.65, -0.87, liner),
    ]
    for a, b in zip(profile, profile[1:]):
        rim(a[0], b[0], a[1], b[1], b[2], b[2] in [strip, hot])
    verts = [at(i * tau / n, 0.65, -0.87) for i in range(n)]
    join(out, deck, verts, [tuple(range(n))])
    for k in range(3):
        a = -0.7 + k * 0.156
        for side in [-1, 1]:

            def v(x, y):
                return base + hor * (x * side) + vert * y + front * (length * a)

            face = (0, 1, 2, 3)
            join(
                glow,
                hot,
                [v(0.51, -0.50), v(0.637, -0.50), v(0.637, -0.411), v(0.51, -0.411)],
                [face if side > 0 else face[::-1]],
            )
