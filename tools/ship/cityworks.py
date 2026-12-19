"""Starwake • Yard construction, in the casting's Z-up coordinates.

A plate is fitted to a pair of loft frames. Service sockets sit on the
fixed frame, independent of carriages, wheel and radar bearings.
"""

import math as m
from itertools import pairwise
from random import Random

from bench_module import layers, mat
from crownworks import basalt, day, ember, flare, lamp, opal, tin
from harbor_foundry import Batch, alloy, char, edge, iron, rail, sepia
from mathutils import Vector as V

Q = m.pi / 2
D = (-1, 1)
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
steel = mat("Forged skin", (0.18, 0.213, 0.239), 0.73, 0.36)
slate = mat("Basalt grey", (0.085, 0.105, 0.138), 0.59, 0.36)
frost = mat("Arcology", (0.418, 0.454, 0.463), 0.44, 0.35)
gold = mat("Gilded lamina", (0.633, 0.381, 0.145), 0.66, 0.28)
oxide = mat("Press", (0.427, 0.081, 0.032), 0.48, 0.38)
sulphur = mat("Marking", (0.69, 0.357, 0.038), 0.38, 0.32)
night = mat("Penumbra", (0.003, 0.006, 0.012), 0.21, 0.6)
# A trace of self-illumination masks the exterior window atlas inside a tunnel.
vault = mat("Dock void", (0.001, 0.002, 0.004), 0.08, 0.78, 0.024)
dockside = mat("Dockside", (0.009, 0.023, 0.037), 0.28, 0.41, 0.027)
kerb = mat("Floor grating", (0.036, 0.061, 0.08), 0.36, 0.39, 0.031)
mark = mat("Pylon stencil", (0.814, 0.828, 0.724), 0.15, 0.55, 0.636)
haze = mat("Cool glass", (0.083, 0.284, 0.526), 0.32, 0.21, 0.74)
vent = mat("Thermal shield", (0.561, 0.132, 0.024), 0.35, 0.29, 1.18)


def corners(u, v, w, h, b):
    w, h = w / 2, h / 2
    i, j = (w * b[0], h * b[1]) if isinstance(b, tuple) else (min(w, h) * b,) * 2
    return [
        (u + y, v + z)
        for y, z in (
            (-w + i, -h),
            (w - i, -h),
            (w, -h + j),
            (w, h - j),
            (w - i, h),
            (-w + i, h),
            (-w, h - j),
            (-w, -h + j),
        )
    ]


class Frame:
    """Right-handed placement. Local X runs along a member, Z is the roof."""

    def __init__(self, g, o=(0, 0, 0), x=X, y=Y, z=Z):
        self.g, self.o, self.x, self.y, self.z = g, V(o), x, y, z

    def at(self, x=0, y=0, z=0):
        return self.o + self.x * x + self.y * y + self.z * z

    def on(self, x=0, y=0, z=0, a=0, p=0, r=0):
        u, v, w = self.x, self.y, self.z
        if a:
            u, v = u * m.cos(a) + v * m.sin(a), v * m.cos(a) - u * m.sin(a)
        if p:
            u, w = u * m.cos(p) + w * m.sin(p), w * m.cos(p) - u * m.sin(p)
        if r:
            v, w = v * m.cos(r) + w * m.sin(r), w * m.cos(r) - v * m.sin(r)
        return Frame(self.g, self.at(x, y, z), u, v, w)

    def box(self, c, x, y, z, l, w, h, b=0):
        if b:
            uv = corners(x, y, l, w, b)
        else:
            uv = [(x - l / 2, y - w / 2), (x + l / 2, y - w / 2), (x + l / 2, y + w / 2), (x - l / 2, y + w / 2)]
        self.g.loft(c, [self.at(u, v, z - h / 2) for u, v in uv], [self.at(u, v, z + h / 2) for u, v in uv])

    def panel(self, c, x, y, z, l, w, h, b=0.34, cap=0.9, shift=0):
        self.g.loft(
            c,
            [self.at(u, v, z - h / 2) for u, v in corners(x, y, l, w, b)],
            [self.at(u, v, z + h / 2) for u, v in corners(x + shift, y, l * cap, w * cap, b)],
        )

    def tie(self, c, i, j, w, h=None):
        self.g.beam(self.at(*i), self.at(*j), w, h or w, c)

    def shaft(self, c, x, y, z, r, h, n=12, tip=1):
        xy = [(r * m.cos(m.tau * i / n), r * m.sin(m.tau * i / n)) for i in range(n)]
        self.g.loft(
            c,
            [self.at(x + u, y + v, z - h / 2) for u, v in xy],
            [self.at(x + u * tip, y + v * tip, z + h / 2) for u, v in xy],
        )

    def shaft_x(self, c, x, y, z, r, h, n=12, tip=1):
        self.on(x, y, z, p=-Q).shaft(c, 0, 0, 0, r, h, n, tip)

    def skin(self, c, path, b=0.42, panels=(), step=0.25, trim=None, tint=steel, welt=None):
        """Run through hard chines, plating selected faces in their own plane.

        Frame order around positive X goes floor, starboard, roof, port.
        A turn can move the centre, change the profile and sweep the chine.
        """
        assert all(i[0] < j[0] for i, j in pairwise(path))
        rings = [
            [self.at(x, u, v) for u, v in corners(y, z, w, h, cut[0] if cut else b)] for x, y, z, w, h, *cut in path
        ]
        self.crossings(c, rings, panels, step, trim, tint, welt)

    def arc(self, c, path, b=0.34, panels=(), step=0.241, trim=None, tint=steel, welt=None):
        # Local Y points inward to preserve the section winding.
        rings = []
        for a, r, z, w, h in path:
            f = self.on(a=a)
            rings.append([f.at(r - u, 0, v) for u, v in corners(0, z, w, h, b)])
        assert all(i[0] < j[0] for i, j in pairwise(path))
        self.crossings(c, rings, panels, step, trim, tint, welt)

    def crossings(self, c, rings, panels, step, trim, tint, welt):
        self.g.push(c, rings[0], [tuple(reversed(range(8)))])
        self.g.push(c, rings[-1], [tuple(range(8))])
        for l, r in pairwise(rings):
            for k in range(8):
                j = (k + 1) % 8
                a, d, e, f = l[k], l[j], r[j], r[k]
                self.g.push(welt if welt and k % 2 else c, [a, d, e, f], [(0, 1, 2, 3)])
                if k in panels:
                    self.g.yard.lay(self.g, a, d, e, f, step, trim or c, tint)

    def hatch(self, c, x, y, z, w, h, depth=0.065, rim=0.23, n=8):
        """Recessed split shutters. Viewed looking towards -X."""
        self.skin(basalt, [(x - depth - 0.06, y, z, w, h), (x - depth, y, z, w, h)], rim)
        self.box(night, x - depth + 0.001, y, z, 0.008, w * 0.928, h * 0.88)
        for s in D:
            self.box(c, x - depth * 0.43, y + s * w * 0.476, z, depth * 1.16, w * 0.071, h * 0.851)
            self.box(steel, x - depth * 0.48, y, z + h * 0.48 * s, depth * 1.1, w, h * 0.126)
            self.box(self.g.yard.light, x - depth * 0.15, y, z + h * 0.396 * s, depth * 0.052, w * 0.64, h * 0.034)
        for i in range(n):
            f = (i + 0.5) / n - 0.5
            self.box(char if i % 3 else opal, x - depth + 0.009, y + w * 0.836 * f, z, 0.008, 0.775 * w / n, h * 0.627)
            if i in (0, n - 1):
                self.box(lamp, x - depth + 0.016, y + w * 0.836 * f, z, 0.004, 0.256 * w / n, h * 0.396)

    def truss(self, c, x, y, z, l, w, h, n=8, rail_width=0.018):
        for s in D:
            for k in D:
                self.box(c, x, y + w * s / 2, z + h * k / 2, l, rail_width, rail_width)
            for i in range(n):
                x0 = x + l * (i / n - 0.5)
                dz = (-1) ** i * h / 2
                q = rail_width * 0.68
                self.tie(iron if i % 3 else c, (x0, y + w * s / 2, z + dz), (x0 + l / n, y + w * s / 2, z - dz), q)
                self.tie(c, (x0, y + w * s / 2, z + h * s / 2), (x0 + l / n, y - w * s / 2, z + h * s / 2), q)
        for x0 in (x - l / 2, x + l / 2):
            self.box(c, x0, y, z, rail_width, w + rail_width, h + rail_width)

    def strip(self, c, x, y, z, l, n, r=0.008, d=0.52):
        for i in range(n):
            self.box(c, x + ((i + 0.5) / n - 0.5) * l, y, z, l / n * d, r, r)

    def mast(self, x, y, z, h, w=0.012, bulb=flare):
        self.shaft(iron, x, y, z + 0.21 * h, w * 1.75, h * 0.46, 6, 0.71)
        self.shaft(tin, x, y, z + 0.59 * h, w, 0.783 * h, 5, 0.24)
        for k in (0.433, 0.779):
            self.box(slate, x, y, z + h * k, 3.4 * w, 1.74 * w, 0.034 * h)
        self.box(bulb, x, y, z + h, w * 0.97, w * 0.97, w)

    def skyline(self, x, y, z, w, d, h, count, body=steel, crown=None):
        """Irregular connected city plots. Short buildings share a plinth."""
        rng = self.g.yard.random
        nx = max(1, round(m.sqrt(count * w / d)))
        ny = max(1, round(count / nx))
        dx, dy = w / nx, d / ny
        self.panel(basalt, x, y, z + 0.016, w * 1.02, d * 1.02, 0.063, 0.13, 0.96)
        for i in range(nx):
            for j in range(ny):
                u = (i + 0.5) / nx - 0.5
                v = (j + 0.5) / ny - 0.5
                l = dx * rng.uniform(0.49, 0.982)
                b = dy * rng.uniform(0.39, 0.932)
                level = rng.random()
                if level < 0.11:
                    continue
                t = h * (0.065 + 0.97 * level**2.8) * (1 - 0.818 * max(abs(u), abs(v)))
                px = x + u * w
                py = y + v * d
                mtl = rng.choice((body, slate, alloy, iron, rail, body))
                self.box(mtl, px, py, z + t * 0.5, l, b, t + 0.054)
                if level > 0.63:
                    self.box(char, px, py, z + t - 0.005, l * 1.086, b * 1.074, 0.022)
                    self.panel(
                        body if level > 0.79 else tin, px, py, z + t + 0.035, l * 0.91, b * 0.981, 0.042, 0.26, 0.84
                    )
                    self.box(
                        lamp if level > 0.88 else self.g.yard.light, px, py, z + t + 0.009, l * 0.74, b * 1.024, 0.005
                    )
                    if level > 0.864:
                        self.mast(
                            px,
                            py,
                            z + t + 0.037,
                            h * rng.uniform(0.16, 0.642),
                            min(0.011, l * 0.239, b * 0.23),
                            crown or flare,
                        )

    def beacon(self, c, x, y, z, w=0.012):
        self.shaft(rail, x, y, z, w * 1.8, w * 3.5, 8)
        self.shaft(c, x, y, z + 1.73 * w, w, w, 8)


class Yard:
    def __init__(self, key, armor, paint, light, bright=lamp):
        self.key = key
        self.random = Random(key)
        self.armor, self.paint, self.light, self.bright = armor, paint, light, bright
        self.ports, self.emitters = [], []
        self.current = None

    def part(self, name, offset=0, spin=0, pivot=(0, 0, 0), axis=Z):
        if self.current:
            self.current.commit()
        self.current = g = Batch(name, 0, spin)
        g.yard = self
        g.rolled = True
        layers[-1].update(
            pull=offset if isinstance(offset, tuple) else (0, 0, offset), pivot=tuple(pivot), axis=tuple(axis)
        )
        return Frame(g)

    def carriage(self, name, offset, travel, seconds):
        body = self.part(name, offset)
        layers[-1].update(travel=tuple(travel), strokePeriod=seconds)
        return body

    def finish(self, eye):
        self.current.commit()
        layers[0].update(ports=self.ports, emitters=self.emitters)
        return eye

    def lay(self, g, a, d, e, f, step, trim, tint):
        """Raised blocks, split strakes, vents and glass on sloped walls."""
        rng = self.random
        L = ((f - a).length + (e - d).length) / 2
        W = min((a - d).length, (e - f).length)
        if L < 0.04 or W < 0.027:
            return
        n = max(1, round(L / step))
        rows = max(1, round(W / (step * 0.731)))
        normal = ((d - a) + (e - f)).cross((f - a) + (e - d)).normalized()

        def place(u, v, h):
            return a.lerp(f, u).lerp(d.lerp(e, u), v) + normal * h

        def coat(c, u, v, l, w, z, t=0, b=0.11):
            if t:
                # Keep the foot sunk just inside the parent skin.
                corner = (
                    corners(u, v, l, w, b)
                    if b
                    else [
                        (u - l / 2, v - w / 2),
                        (u - l / 2, v + w / 2),
                        (u + l / 2, v + w / 2),
                        (u + l / 2, v - w / 2),
                    ]
                )
                if b:
                    corner.reverse()
                g.loft(
                    c,
                    [place(x, y, z) for x, y in corner],
                    [place(u + 0.949 * (x - u), v + 0.946 * (y - v), z + t) for x, y in corner],
                )
            else:
                g.push(
                    c,
                    [
                        place(x, y, z)
                        for x, y in (
                            (u - l / 2, v - w / 2),
                            (u - l / 2, v + w / 2),
                            (u + l / 2, v + w / 2),
                            (u + l / 2, v - w / 2),
                        )
                    ],
                    [(0, 1, 2, 3)],
                )

        for j in range(rows):
            k = n if rows < 2 or n < 2 else max(1, n + rng.randint(-2, 1))
            v = (j + 0.5) / rows
            for i in range(k):
                u = (i + 0.5) / k
                l = rng.uniform(0.854, 0.997) / k
                w = rng.uniform(0.82, 0.996) / rows
                t = rng.uniform(0.025, 0.103) * min(step, W)
                tone = rng.random()
                hue = trim if tone > 0.23 else tint if tone > 0.037 else self.paint
                coat(hue, u, v, l, w, -0.002, t + 0.002, b=0.262 if tone > 0.71 else 0)
                if tone > 0.85:
                    coat(slate if tone < 0.94 else self.paint, u + l * 0.064, v, l * 0.715, w * 0.73, t + 0.001)
                    coat(edge, u - l * 0.349, v, l * 0.028, w * 0.69, t + 0.001)
                elif tone > 0.615:
                    coat(char, u, v, l * 0.81, w * 0.4, t + 0.001)
                    for r in range(5):
                        coat(steel if r % 2 else iron, u + l * (r - 2) * 0.153, v, l * 0.081, w * 0.366, t + 0.002)
                elif tone < 0.17:
                    coat(night, u, v, l * 0.772, w * 0.73, t + 0.001)
                    for r in range(6):
                        coat(
                            self.bright if r % 3 else self.light,
                            u + l * (r - 2.5) * 0.114,
                            v - w * 0.187,
                            l * 0.058,
                            w * 0.037,
                            t + 0.002,
                        )
                    coat(iron, u, v + w * 0.105, l * 0.662, w * 0.303, t + 0.002)
                elif tone < 0.45:
                    coat(hue, u, v + w * 0.125, l * 0.764, w * 0.394, t - 0.001, t * 0.79, b=0)
                    coat(steel if tone < 0.29 else char, u + l * 0.16, v - w * 0.213, l * 0.416, w * 0.068, t + 0.001)

    def radar(self, origin, size=0.14, speed=0.113):
        f = self.part('相控阵转台', 0.87, speed, origin).on(*origin)
        r = size
        f.shaft(rail, 0, 0, 0.011, r * 0.24, 0.13, 12)
        for i in D:
            p = f.on(0, 0, r * 0.46, Q if i > 0 else -Q, p=-0.19)
            p.box(iron, r * 0.137, 0, 0, r * 0.216, r * 1.86, r * 0.55, 0.2)
            for j in range(11):
                p.box(self.armor, r * 0.25, r * 0.163 * (j - 5), 0, r * 0.145, r * 0.14, r * 0.48)
            p.box(self.light, r * 0.278, 0, -r * 0.27, r * 0.091, 1.6 * r, 0.007)
            p.beacon(flare, r * 0.17, 0.84 * r, 0.278 * r, 0.006)

    def harbor(self, x, y, z, angle, s=1, depth=0.358):
        """The ship exits at local (0,0,0). The repair head sits on the sill."""
        f = self.part(f'接驳廊 {1 + len(self.ports):02d}', (0.37 * m.cos(angle), 0.37 * m.sin(angle), 0)).on(
            x, y, z, angle
        )
        self.ports.append([round(v, 6) for v in (x, y, z, angle, s)])
        # The berth reads as a recessed volume even from its centreline.
        f.skin(
            iron,
            [
                (-depth - 0.083, 0, 0, 0.379 * s, 0.18 * s),
                (-0.188 * s, 0, 0, 0.467 * s, 0.256 * s),
                (-0.134 * s, 0, 0, 0.443 * s, 0.222 * s),
            ],
            0.48,
            (0, 2, 4, 6),
            0.147,
            self.armor,
        )
        self.throat(f, s, len(self.ports))
        for k in D:
            for j in D:
                f.box(iron, -0.072 * s, 0.186 * s * j, 0.062 * s * k, 0.182 * s, 0.031 * s, 0.049 * s)
            p = f.on(r=0 if k > 0 else 2 * Q)
            p.skin(
                rail,
                [
                    (-0.247 * s, 0, 0.086 * s, 0.453 * s, 0.071 * s),
                    (-0.103 * s, 0, 0.108 * s, 0.49 * s, 0.088 * s),
                    (0.002 * s, 0, 0.083 * s, 0.39 * s, 0.029 * s),
                ],
                0.46,
                (4,),
                0.114,
                self.armor,
            )
            p.box(basalt, -0.086 * s, 0, 0.075 * s, 0.191 * s, 0.367 * s, 0.016 * s)
            p.strip(day, -0.077 * s, 0.14 * s, 0.066 * s, 0.118 * s, 5, 0.007 * s, 0.55)
            p.box(self.light, -0.031 * s, 0, 0.066 * s, 0.008 * s, 0.245 * s, 0.006 * s)
            p.box(self.paint, -0.011 * s, 0, 0.088 * s, 0.026 * s, 0.268 * s, 0.027 * s)
            p.beacon(flare, -0.112 * s, -0.177 * s, 0.148 * s, 0.006 * s)
            f.box(iron, -0.053 * s, k * 0.198 * s, 0, 0.195 * s, 0.046 * s, 0.173 * s, 0.41)
            f.box(tin, -0.014 * s, k * 0.193 * s, 0, 0.035 * s, 0.039 * s, 0.139 * s, 0.22)
            f.box(self.light, 0.008 * s, k * 0.198 * s, 0, 0.012 * s, 0.011 * s, 0.094 * s)
            f.box(day, 0.024 * s, k * 0.168 * s, 0.041 * s, 0.012 * s, 0.02 * s, 0.009 * s)
            f.box(tin, 0.012 * s, k * 0.17 * s, 0.038 * s, 0.026 * s, 0.044 * s, 0.026 * s)
            f.box(rail, 0.003 * s, k * 0.131 * s, -0.071 * s, 0.096 * s, 0.047 * s, 0.027 * s)
            f.strip(day, 0.007 * s, k * 0.13 * s, -0.052 * s, 0.073 * s, 4, 0.01 * s, 0.65)
            f.box(self.light, 0.011 * s, k * 0.056 * s, -0.071 * s, 0.011 * s, 0.071 * s, 0.011 * s)
            for k2 in range(5):
                f.box(lamp, -(0.019 + k2 * 0.023) * s, 0.183 * k * s, -0.029 * s, 0.007 * s, 0.014 * s, 0.012 * s)
        t = (0.003 * s, 0.164 * s, 0.11 * s)
        f.shaft(sepia, t[0] - 0.01 * s, t[1], 0.087 * s, 0.019 * s, 0.049 * s, 8)
        f.shaft(self.light, t[0] - 0.007 * s, t[1], 0.106 * s, 0.014 * s, 0.011 * s, 8)
        f.box(day, *t, 0.017 * s, 0.017 * s, 0.016 * s)
        self.emitters.append([round(v, 6) for v in f.at(*t)])

    def throat(self, f, s, index):
        # Local X points out of the mouth. Taper the opposite way to the
        # outer skin, with inward-facing normals and recessed light strips.
        if self.key in (5334, 5340):
            cut = 0.398
        elif self.key >= 5341:
            cut = 0.139
        else:
            cut = 0.581

        def shape(x, y, z):
            return [f.at(x * s, u * s, v * s) for u, v in corners(0, 0, y, z, cut)]

        back = shape(-0.119, 0.223, 0.073)
        f.g.push(vault, back, [tuple(range(8))])
        for i in range(9):
            t = i / 9
            x = -0.119 + 0.13 * t
            width = 0.223 + 0.137 * t
            height = 0.073 + 0.067 * t
            first = shape(x, width, height)
            last = shape(x + 0.13 / 9, width + 0.137 / 9, height + 0.067 / 9)
            for j in range(8):
                k = (j + 1) % 8
                face = [first[j], last[j], last[k], first[k]]
                f.g.push(kerb if j == 0 or j % 2 and i % 4 == 2 else dockside, face, [(0, 1, 2, 3)])
            for d in D:
                color = self.light if i % 3 else day
                f.box(
                    color, (x + 0.006) * s, d * (width * 0.5 - 0.002) * s, 0.006 * s, 0.011 * s, 0.009 * s, 0.004 * s
                )
                f.box(
                    lamp,
                    (x + 0.006) * s,
                    d * (width * 0.402) * s,
                    (-height * 0.419) * s,
                    0.008 * s,
                    0.006 * s,
                    0.003 * s,
                )
                # Inward distance bars leave the dark fairway unobstructed.
                f.box(
                    color,
                    (x + 0.006) * s,
                    d * width * 0.276 * s,
                    (-height * 0.497) * s,
                    0.009 * s,
                    0.009 * s,
                    0.005 * s,
                )
                # Repeating bays give the gallery scale when viewed down the normal.
                p = f.on((x + 0.006) * s, d * (width * 0.5 - 0.003) * s, -0.009 * s, a=d * 0.485)
                p.box(kerb, 0, 0, 0, 0.014 * s, 0.008 * s, 0.014 * s)
                p.box(vault, 0, -0.005 * s * d, 0, 0.011 * s, 0.005 * s, 0.011 * s)
                for j in range(3):
                    p.box(
                        day if (j + i) % 3 else lamp,
                        (j - 1) * 0.0038 * s,
                        -0.008 * s * d,
                        0.001 * s,
                        0.002 * s,
                        0.0015 * s,
                        0.0026 * s,
                    )
                if i % 2 == 1:
                    f.box(dockside, x * s, 0, 0.493 * height * s, 0.007 * s, width * 0.692 * s, 0.012 * s)
                    f.box(kerb, x * s, d * 0.407 * width * s, 0, 0.006 * s, width * 0.033 * s, 0.701 * height * s)
                    f.box(ember, x * s, d * 0.377 * width * s, -0.016 * s, 0.006 * s, 0.005 * s, 0.011 * s)
                if i % 3 == 0:
                    f.box(
                        mark,
                        (x + 0.006) * s,
                        d * width * 0.349 * s,
                        0.46 * height * s,
                        0.008 * s,
                        0.022 * s,
                        0.004 * s,
                    )
        for d in D:
            p = f.on(r=0 if d > 0 else 2 * Q)
            p.box(dockside, 0.006 * s, 0, 0.076 * s, 0.02 * s, 0.357 * s, 0.027 * s)
            for j in range(6):
                p.box(self.light, 0.017 * s, (j - 2.5) * 0.048 * s, 0.071 * s, 0.004 * s, 0.036 * s, 0.0028 * s)
            p.box(self.armor, 0.008 * s, 0, 0.089 * s, 0.028 * s, 0.344 * s, 0.012 * s)
        for d in D:
            p = f.on(y=0.198 * s * d)
            p.box(iron, 0.023 * s, 0, 0, 0.051 * s, 0.054 * s, 0.177 * s, 0.25)
            p.box(kerb, 0.05 * s, 0, 0, 0.006 * s, 0.046 * s, 0.133 * s)
            p.box(self.paint, 0.052 * s, 0, -0.071 * s, 0.021 * s, 0.049 * s, 0.033 * s)
            for j in range(4):
                p.box(day if j == 2 else lamp, 0.054 * s, 0, (0.044 - j * 0.007) * s, 0.008 * s, 0.033 * s, 0.0025 * s)
            segments = ('abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg')
            for seg in segments[index]:
                y, z, w, h = {
                    "a": (0, 1, 1.65, 0.23),
                    "b": (0.777, 0.5, 0.235, 0.89),
                    "c": (0.777, -0.5, 0.235, 0.89),
                    "d": (0, -1, 1.65, 0.23),
                    "e": (-0.777, -0.5, 0.235, 0.89),
                    "f": (-0.777, 0.5, 0.235, 0.89),
                    "g": (0, 0, 1.65, 0.23),
                }[seg]
                p.box(mark, 0.056 * s, y * 0.014 * s, (z * 0.019 - 0.013) * s, 0.003 * s, w * 0.014 * s, h * 0.019 * s)
            if self.key >= 5341:
                for j in range(4):
                    p.tie(
                        sulphur,
                        (0.065 * s, (-0.022 + j * 0.011) * s, -0.077 * s),
                        (0.065 * s, (-0.011 + j * 0.011) * s, -0.059 * s),
                        0.006 * s,
                    )
                p.box(steel, 0.019 * s, 0.041 * s * d, 0, 0.069 * s, 0.032 * s, 0.117 * s, 0.372)
                p.box(oxide, 0.057 * s, 0.041 * s * d, 0, 0.021 * s, 0.029 * s, 0.074 * s)
            elif self.key in (5334, 5340):
                p.skin(
                    iron,
                    [
                        (-0.194 * s, 0, 0, 0.159 * s, 0.221 * s),
                        (-0.036 * s, 0.069 * d * s, 0, 0.117 * s, 0.193 * s),
                        (0.073 * s, 0.043 * d * s, 0, 0.033 * s, 0.133 * s),
                    ],
                    0.611,
                )
                p.box(self.paint, 0.073 * s, 0.042 * s * d, 0.004 * s, 0.008 * s, 0.024 * s, 0.086 * s)
                p.box(day, 0.078 * s, 0.042 * s * d, 0, 0.008 * s, 0.006 * s, 0.041 * s)
        f.box(kerb, -0.115 * s, 0, 0, 0.003 * s, 0.212 * s, 0.069 * s)
        f.box(vault, -0.112 * s, 0, 0, 0.003 * s, 0.209 * s, 0.065 * s)
        for d in D:
            f.box(self.light, -0.107 * s, 0.101 * s * d, 0.003 * s, 0.003 * s, 0.002 * s, 0.034 * s)
            f.box(kerb, -0.107 * s, 0, 0.029 * s * d, 0.006 * s, 0.167 * s, 0.007 * s)
            for i in range(5):
                f.box(lamp, -0.103 * s, (i - 2) * 0.028 * s, 0.026 * s * d, 0.003 * s, 0.011 * s, 0.0019 * s)
