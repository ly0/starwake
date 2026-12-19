"""Secondary decks, armour and services shared by ships of the line."""

from hullsmith import V, X, Y, Z, graphite, sides, span
from medium import Docks


class Slipway(Docks):
    def conning(self, x, y, z, r=1.0, normal=Y, fore=X, tilt=0):
        """Set the small flying bridge on a separate armoured operations deck."""
        p = V((x, y, z))
        v = V(normal).normalized()
        w = V(fore).cross(v).normalized()
        u = v.cross(w)
        axes = (u * r, v * r, w * r)
        if self.yard in (0, 2):
            deck = [
                (-0.994, -0.111, 0, 0.061, 0.157),
                (-0.621, -0.003, 0, 0.217, 0.344),
                (-0.093, 0.041, tilt, 0.249, 0.468),
                (0.46, 0.016, tilt, 0.188, 0.412),
                (0.916, -0.029, 0, 0.096, 0.231),
                (1.19, -0.076, 0, 0.036, 0.076),
            ]
            self.arc(deck, self.body, 2 if self.yard == 0 else 0, 1, axes, p, shape=0.632)
        else:
            deck = [
                (-0.816, -0.193, 0, 0.087, 0.139),
                (-0.516, -0.056, 0, 0.246, 0.377),
                (0.148, 0.066, tilt, 0.243, 0.421),
                (0.719, 0.107, 0, 0.094, 0.533),
            ]
            self.cut(deck, self.clad, axes, p, chamfer=0.441, pattern=0)
            self.face(p + u * r * 0.719 + v * r * 0.107, u, r * 0.094, r * 0.533, v)
        seat = p + u * r * (-0.271 if self.yard in (0, 1) else 0.104) + v * r * 0.24
        super().conning(*seat, 0.684 * r, v, u, tilt)
        if self.coarse:
            return
        for h in sides:
            beam = p + w * r * (0.356 * h + tilt)
            a = beam - u * 0.33 * r + v * 0.12 * r
            b = beam + u * 0.31 * r + v * 0.117 * r
            self.bar(a, b, 0.061 * r, self.rail)
            for j in range(11):
                k = a.lerp(b, 0.091 * j) + w * h * 0.036 * r
                self.strip(k, k + u * 0.027 * r, 0.017 * r, self.windows)
        if self.yard == 1:
            a = seat - w * r * 0.219 - u * r * 0.189
            self.lance(a, a + v * 0.738 * r - u * 0.128 * r, 0.074 * r)
        elif self.yard == 2:
            self.fan(
                p - v * 0.042 * r - u * 0.271 * r,
                p - v * 0.072 * r - u * 1.236 * r + w * 0.496 * r,
                0.311 * r,
                0.222 * r,
                0.127 * r,
                self.lo,
                v,
            )

    def casemate(self, a, b, r, normal=Z, n=5):
        """Recessed mechanism doors under a continuous recoil shield."""
        p, q = V(a), V(b)
        x, y, z = span(p, q, normal)
        length = (q - p).length
        spanwise = q - p
        self.cut(
            [
                (-0.048, 0, 0, 0.241, 0.349),
                (0.026, 0, 0, 0.429, 0.784),
                (0.864, -0.041, 0, 0.438, 0.807),
                (0.977, -0.081, 0, 0.383, 0.776),
                (1.033, -0.101, 0, 0.149, 0.358),
            ],
            self.rail,
            (spanwise, y * r, z * r),
            p,
            pattern=0,
        )
        for h in sides:
            l = h * z * r
            self.cut(
                [
                    (-0.018, -0.016, 0.494, 0.281, 0.237),
                    (0.048, 0.199, 0.79, 0.452, 0.247),
                    (0.646, 0.18, 0.882, 0.476, 0.198),
                    (0.979, 0.044, 0.713, 0.327, 0.281),
                    (1.027, 0.031, 0.246, 0.131, 0.164),
                ],
                self.lo if h > 0 else self.body,
                (spanwise, y * r, l),
                p,
                pattern=0,
            )
        if self.coarse:
            return
        pitch = 0.903 * length / n
        for j in range(n):
            start = p + x * (0.031 * length + pitch * j)
            self.cut(
                [
                    (0.031, 0.487, 0, 0.097, 0.38),
                    (0.158, 0.46, 0, 0.194, 0.569),
                    (0.799, 0.384, 0, 0.188, 0.563),
                    (0.923, 0.311, 0, 0.087, 0.397),
                ],
                self.clad if j in (0, n - 1) else self.body,
                (x * pitch, y * r, z * r),
                start,
                pattern=0,
            )
            for k in (-1, 1):
                u = start + x * pitch * (0.427 + 0.149 * k)
                self.bar(u + 0.57 * r * y - 0.336 * r * z, u + 0.57 * r * y + 0.331 * r * z, 0.148 * pitch, graphite)
                self.bar(u + 0.586 * r * y - 0.301 * r * z, u + 0.586 * r * y + 0.278 * r * z, 0.094 * pitch, self.lo)
                self.strip(
                    u + 0.641 * r * y - 0.235 * r * z, u + 0.641 * r * y - 0.088 * r * z, 0.041 * r, self.windows
                )
            latch = start + x * pitch * 0.822
            self.bar(latch + 0.483 * r * y - 0.843 * r * z, latch + 0.487 * r * y + 0.82 * r * z, 0.119 * r, self.lo)
            self.bar(latch + 0.557 * r * y - 0.416 * r * z, latch + 0.561 * r * y + 0.417 * r * z, 0.093 * r, self.hi)
            if j % 3 == 1:
                self.strip(
                    latch + 0.614 * r * y - 0.247 * r * z, latch + 0.617 * r * y + 0.184 * r * z, 0.043 * r, self.ion
                )

    def trough(self, a, b, r, normal=Y):
        """A recessed firing channel with twin busbars and a forward shoe.
        Weapon models themselves are supplied by the active fitting.
        """
        p, q = V(a), V(b)
        x, y, z = span(p, q, normal)
        at = q - p
        self.cut(
            [
                (0, 0, 0, 0.47, 0.867),
                (0.189, -0.069, 0, 0.56, 1.136),
                (0.677, -0.066, 0, 0.529, 0.939),
                (0.883, -0.13, 0, 0.471, 0.784),
                (1, -0.188, 0, 0.324, 0.701),
            ],
            self.rail,
            (at, y * r, z * r),
            p,
            pattern=0,
        )
        for h in sides:
            self.cut(
                [
                    (0.032, 0.187, 0.664, 0.416, 0.279),
                    (0.167, 0.339, 0.875, 0.438, 0.274),
                    (0.313, 0.411, 0.779, 0.376, 0.241),
                    (0.701, 0.38, 0.694, 0.227, 0.183),
                    (0.823, 0.219, 0.636, 0.317, 0.157),
                    (0.957, 0.121, 0.537, 0.25, 0.19),
                ],
                self.hi if self.yard in (0, 2) else self.body,
                (at, y * r, z * r * h),
                p,
                pattern=0,
            )
            if self.coarse:
                continue
            for j in range(7):
                t = 0.073 + 0.113 * j
                u = p + at * t + z * r * h * (0.86 - 0.213 * t)
                self.bar(u, u + y * r * (0.926 - 0.324 * t), 0.193 * r, self.lo)
                self.bar(
                    u + y * r * (0.886 - 0.316 * t), u + y * r * (0.914 - 0.324 * t) + at * 0.075, 0.141 * r, self.clad
                )
            self.strip(
                p + at * 0.226 + z * r * h * 0.421 + y * r * 0.55,
                p + at * 0.816 + z * r * h * 0.371 + y * r * 0.426,
                r * 0.046,
                self.ion,
            )
            self.bar(
                p + at * 0.036 + y * r * 0.466 + h * z * r * 0.33,
                q + h * z * r * 0.306 + y * r * 0.203,
                0.11 * r,
                self.clad,
            )
        self.face(q - y * r * 0.187, x, r * 0.307, r * 0.638, y, 1)
