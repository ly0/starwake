"""Fluid load paths for the nine fortresses. Right-handed Blender Z-up.

Each inhabited ring has a pressure wall, offset cladding and narrow service
rails. A landing mouth and its exterior repair relay are dimensioned from the
same station coordinates that are exported in the first rigid layer.
"""

from math import tau, pi, cos, sin, atan2
from mathutils import Vector as V
from streamform import X, Y, Z, Skin, loft, tube, halo, aperture, smooth_metal
from bench_module import parts, mat
from harbor_foundry import Batch, axis, alloy, iron, edge, char, solar
from crownworks import Works, knots, aqua, lamp, day, flare, sienna, basalt, tin, opal, bone, glaze

alloyLight = mat('Palladium ribs', (0.332, 0.422, 0.481), 0.67, 0.312)
tungsten = mat('Deep titanium', (0.061, 0.089, 0.148), 0.57, 0.44)
ceramic = mat('Zirconia ceramic', (0.477, 0.490, 0.458), 0.39, 0.31)
glass = mat('Admiralty glass', (0.007, 0.029, 0.058), 0.34, 0.215)
gilt = mat('Amber titanium nitride', (0.56, 0.276, 0.085), 0.67, 0.321)
window = mat('Side light', (0.34, 0.818, 0.956), 0.13, 0.42, 2.4)
haze = mat('Cut amber', (0.978, 0.49, 0.183), 0.18, 0.33, 2.05)


class Pour(Batch):
    def commit(self):
        start = len(parts)
        super().commit()
        for part in parts[start:]:
            smooth_metal(part.data, 0.64)


def basis(a):
    return V((cos(a), sin(a), 0)), V((-sin(a), cos(a), 0))


def bridge(g, col, start, end, bend, w, d, lateral=0, up=Z, n=13):
    """Twin surface rib. The arch springs out of broad tapered shoes."""
    p, q = V(start), V(end)
    path = q - p
    if abs(path.normalized().dot(up)) > 0.94:
        up = X
    side = up.cross(path).normalized()
    top = path.cross(side).normalized()

    def frame(u):
        belly = sin(u * pi)
        k = 1.26 - 0.68 * belly
        return (
            p + path * u + top * bend * belly + side * lateral * belly,
            side * k * w,
            top * d * (1.27 - 0.56 * belly),
        )

    return Skin(frame, 0.739).body(g, col, n, 8)


def city(g, a, pos, r, h, metal, bulb, sgn=1, dip=0):
    # Tapered habitation flutes. No instanced rectangular towers.
    unit, side = basis(a)
    stem = loft(
        [
            (0, 0, 0, 1, 1),
            (0.24, 0.017, 0, 1, 0.912),
            (0.64, dip * 0.51, 0, 0.661, 0.549),
            (0.907, dip, 0, 0.417, 0.376),
            (1, dip + 0.21, 0, 0.132, 0.085),
        ],
        0.667,
        pos,
        (Z * h * sgn, unit * r, side * r),
    )
    stem.body(g, metal, 5, 7)
    stem.patch(g, bulb, 0.632, 0.672, -1.345, 1.346, 1, 5, 1.178, None, 0)
    if h > 0.269:
        tube(g, alloyLight, lambda t: stem.frame(0.89)[0] + Z * sgn * t * h * 0.29, r * 0.052, 2, 5, X)
        if h > 0.41:
            tube(
                g,
                flare,
                lambda t: stem.frame(0.89)[0] + Z * sgn * (0.282 + t * 0.027) * h,
                r * 0.077,
                2,
                5,
                X,
            )


def lean_arc(g, tone, base, e0, e1, r, w, h, start, span, samples, sides, drop=0, leaf=0):
    # Broad at the shoulder, fine as a needle at the two ends.
    side = e0.cross(e1).normalized()

    def measure(t):
        angle = start + t * span
        radial = e0 * cos(angle) + e1 * sin(angle)
        k = (0.07 + 0.93 * max(0.0, sin(t * pi)) ** 0.677) if leaf else 1
        return (
            V(base) + radial * (r + leaf * sin(pi * t) ** 2) + side * drop * sin(pi * t * 2),
            radial * (w * k),
            -side * h * k,
        )

    return Skin(measure, 0.758).body(g, tone, samples, sides, closed=abs(span - tau) < 1.0e-5)


def signal_garden(g, point, direction, first, second, span, metal, light, phase):
    """Small radial towers: base follows its plate, tips lean into the void."""
    for k in range(3):
        h = span * (0.351 + 0.642 * cos((phase + 3 * k) * 1.311) ** 2)
        root = V(point) + first * (span * 0.259 * (k - 1)) - direction * span * 0.181
        axis = loft(
            [
                (-0.053, 0, 0, 0.972, 0.861),
                (0.138, 0, 0, 1.0, 0.891),
                (0.489, 0, 0.073, 0.798, 0.659),
                (0.741, 0.137, 0.231, 0.441, 0.471),
                (1.0, 0.239, 0.297, 0.188, 0.221),
            ],
            0.663,
            root,
            (direction * h, first * span * 0.132, second * span * 0.182),
        )
        axis.body(g, metal if k != 1 else alloyLight, 5, 6)
        for j in range(2):
            t = 0.548 + j * 0.181
            axis.patch(
                g, light if (j + k + phase) % 4 else day, t, t + 0.034, -2.93, 2.93, 1, 6, 1.174, None, 0
            )
        if h > span * 0.82:
            tip = axis.frame(0.985)[0]
            tube(g, tungsten, lambda t: tip + direction * span * t * 0.536, span * 0.021, 2, 4, first)
            tube(
                g, flare, lambda t: tip + direction * span * (0.52 + t * 0.037), span * 0.021, 2, 4, first
            )


class Foundry(Works):
    def drum(self, r=0.43, z=0, count=8):
        g = Pour('压水舱')
        volume = loft(
            [
                (-1, 0, 0, 0.54, 0.54),
                (-0.78, 0, 0, 0.87, 0.87),
                (-0.39, 0, 0, 1.02, 1.02),
                (-0.071, 0, 0, 1.13, 1.13),
                (0.23, 0, 0, 1.09, 1.09),
                (0.762, 0, 0, 0.782, 0.782),
                (1.0, 0, 0, 0.49, 0.49),
            ],
            0.987,
            (0, 0, z),
            (Z * 0.48, X * r, Y * r),
            texture=lambda t, a: 1 + 0.038 * cos(count * a) * sin(pi * t),
        )
        volume.body(g, tungsten, 16, 40)
        for j, a in knots(count):
            w = tau / count
            volume.patch(
                g,
                alloyLight if j % 3 else self.trim,
                0.017,
                0.954,
                a + 0.051 * w,
                a + 0.856 * w,
                12,
                4,
                1.066,
                0.994,
                0.043,
                skew=0.043,
                curl=0.14,
            )
            volume.patch(
                g, self.light, 0.291, 0.687, a + 0.935 * w, a + 0.97 * w, 9, 1, 1.093, None, 0, curl=0.046
            )
        for d, c in [(-0.118, sienna), (0.052, alloyLight), (0.203, glass)]:
            halo(g, c, (0, 0, z + d), (X, Y), r * (1.25 - d * 0.7), (0.055, 0.036), n=48, m=7)
        g.commit()

    def needle(self, a, d, y, z, h, w, name, fins=6, signed=1):
        g = Pour(name, 0.58 * signed)
        base = V(axis(a, d, z, y))
        first, second = basis(a)
        b = loft(
            [
                (0, 0, 0, 1.19, 1.19),
                (0.134, 0, 0, 1, 1),
                (0.382, 0, 0, 0.688, 0.688),
                (0.522, 0, 0, 0.656, 0.656),
                (0.677, 0, 0, 0.361, 0.361),
                (0.83, 0, 0, 0.23, 0.23),
                (0.941, 0, 0, 0.053, 0.053),
                (1, 0, 0, 0.009, 0.009),
            ],
            0.989,
            base,
            (Z * h * signed, first * w, second * w),
            texture=lambda u, q: 1 + (0.077 + 0.089 * u) * cos(fins * q - 1.16 * u),
        )
        main = h > 1.72 and self.key == 5334
        b.body(g, glass, 29 if main else 17, fins * 4)
        step = tau / fins
        for j, t in knots(fins):
            end = 0.784 + 0.139 * (j % 2)
            b.patch(
                g,
                self.suit if j % 2 == 0 else tin,
                0.012,
                end,
                t - 0.247 * step,
                t + 0.287 * step,
                19 if main else 12,
                5,
                1.179,
                0.965,
                0.031,
                taper=0.32,
                rise=0.143,
                curl=0.117,
            )
            b.patch(
                g,
                gilt,
                0.08,
                end + 0.026,
                t + 0.257 * step,
                t + 0.319 * step,
                16,
                2,
                1.256,
                1.054,
                0.037,
                curl=0.062,
            )
            b.patch(
                g,
                self.light if j % 2 else lamp,
                0.247,
                0.821,
                t + 0.394 * step,
                t + 0.457 * step,
                13,
                1,
                1.114,
                None,
                0,
                curl=0.112,
            )
            # The buttress peels off the stem, leaving an open path for light.
            radial = cos(t) * first + sin(t) * second
            lateral = Z.cross(radial)

            def frame(u):
                r = 1.91 - 0.99 * u - 0.81 * sin(pi * u * 0.5) + 0.089 * sin(pi * 2 * u)
                k = (0.76 + 0.41 * sin(pi * u)) * (1 - 0.928 * u)
                return (
                    base + radial * w * r + Z * signed * (h * u * end),
                    radial * w * (k * 0.402),
                    lateral * w * (k * 0.236),
                )

            leaf = Skin(frame, 0.871).body(g, tungsten, 20 if main else 10, 8)
            leaf.patch(
                g,
                self.trim if j % 2 else alloyLight,
                0.035,
                0.993,
                -1.127,
                1.294,
                14 if main else 8,
                5,
                1.173,
                0.91,
                0.023,
                skew=0.011,
            )
            leaf.patch(g, day if j % 3 else lamp, 0.128, 0.658, -0.097, 0.074, 11, 1, 1.308, None, 0)
            if main:
                for k in range(7):
                    x = 0.068 + 0.081 * k
                    leaf.patch(g, glass, x, x + 0.019, -1.03, 1.148, 2, 4, 1.243, 1.088, 0.05)
                    leaf.patch(
                        g,
                        window if k % 3 else lamp,
                        x + 0.007,
                        x + 0.012,
                        -0.869,
                        0.813,
                        1,
                        4,
                        1.26,
                        None,
                        0,
                    )
                # A gallery spire at each buttress foot and an antenna.
                city(
                    g,
                    t,
                    base + radial * w * 1.287,
                    w * 0.116,
                    h * (0.374 + 0.096 * (j % 3)),
                    tin,
                    lamp,
                    signed,
                    -0.43,
                )
        for i, t in enumerate([0.1, 0.161, 0.404, 0.465, 0.701]):
            ctr, U, W = b.frame(t)
            r = U.length * 1.32
            halo(g, alloyLight if i % 2 else gilt, ctr, (X, Y), r, (w * 0.062, w * 0.036), n=32, m=6)
            halo(
                g, self.light, ctr + Z * signed * w * 0.042, (X, Y), r, (w * 0.013, w * 0.008), n=32, m=5
            )
        g.commit()

    def brace(self, name, arms, root, tip, w, depth, cap=0):
        g = Pour(name, 0.212)
        for a in arms:
            p, q = V(axis(a, *root)), V(axis(a, *tip))
            tall = 1 if p.z >= 0 else -1
            side = basis(a)[1]
            mask = bridge(g, tungsten, p, q, tall * (0.071 + cap * 0.42), w * 0.636, depth * 0.51)
            mask.patch(g, self.suit, 0.029, 0.972, 0.234, 2.794, 12, 6, 1.118, 0.931, 0.043, rise=0.071)
            mask.patch(g, gilt, 0.031, 0.96, -2.846, -0.35, 12, 6, 1.101, 0.938, 0.051)
            for s in (-1, 1):
                b = bridge(
                    g,
                    alloyLight,
                    p + s * side * w * 0.593,
                    q + s * side * w * 0.586,
                    -tall * (0.057 + 0.522 * cap),
                    w * 0.078,
                    depth * 0.149,
                    s * w * 0.393,
                )
                b.patch(g, self.light, 0.064, 0.935, -0.214, 0.053, 12, 2, 1.23, None, 0)
        g.commit()

    def flywheel(self, r, z, key, rpm=0.014, n=18):
        g = Pour(key, z * 0.55, rpm)
        n = max(9, min(n, 17))
        band = halo(g, glass, (0, 0, z), (X, Y), r, (0.067, 0.044), n=80, m=10, e=0.791)
        for i in range(n):
            lo, hi = i / n, (i + 0.939) / n
            band.patch(
                g,
                self.suit if i % 4 else self.trim,
                lo,
                hi,
                0.09,
                5.71,
                5,
                9,
                1.12,
                0.92,
                0.036,
                skew=0.137 / n,
            )
            band.patch(g, day if i % 3 == 0 else self.light, lo, hi, -0.117, 0.077, 6, 1, 1.089, None, 0)
        halo(g, gilt, (0, 0, z - 0.046), (X, Y), r - 0.02, (0.023, 0.015), n=64, m=6)
        g.commit()

    def pier(self, index, a, r, z, s=1.0, span=0.84, side=0, dz=0):
        g = Pour('港口 %02d' % (index + 1), z + (0.133 if index % 2 else -0.12))
        forward, lateral = basis(a)
        center = V(axis(a, r, z, side))
        face = center + forward * 0.367 * s - Z * 0.013 * s
        relay = center + forward * 0.36 * s + lateral * 0.158 * s + Z * 0.086 * s
        self.lasers.append([round(v, 6) for v in axis(a, r + 0.36 * s, z + 0.086 * s, side + 0.158 * s)])
        self.ports.append([round(v, 6) for v in (*axis(a, r + 0.367 * s, z - 0.013 * s, side), a, s)])
        # Ring coupler and a flared cradle spring from the central truss.
        root = center - forward * max(0.139 * s, span) - Z * dz
        k = bridge(g, tungsten, root, center + forward * 0.216 * s, 0.082 * s, 0.171 * s, 0.131 * s)
        k.patch(g, self.suit, 0.034, 0.962, 0.376, 2.628, 13, 6, 1.139, 0.982, 0.037, skew=-0.056)
        for sign in (-1, 1):
            at = center + lateral * 0.172 * s * sign
            out = loft(
                [
                    (-0.362, 0.0, -0.064, 0.07, 0.06),
                    (-0.13, 0.032, -0.047, 0.129, 0.098),
                    (0.071, 0.013, 0.011, 0.137, 0.079),
                    (0.295, -0.03, 0.005, 0.106, 0.053),
                    (0.409, -0.044, 0.023, 0.065, 0.042),
                    (0.547, -0.037, 0.046, 0.006, 0.01),
                ],
                0.708,
                at,
                (forward * s, Z * s, lateral * s * sign),
            )
            out.body(g, alloyLight, 13, 10)
            out.patch(g, self.trim, 0.034, 0.94, -0.544, 1.312, 10, 4, 1.164, 0.958, 0.029, skew=0.039)
            out.patch(g, self.light, 0.227, 0.861, -0.21, -0.091, 11, 1, 1.204, None, 0)
            out.patch(g, self.suit, 0.221, 0.968, 1.47, 3.327, 10, 5, 1.139, 0.95, 0.029)
            for i in range(3):
                p = out.frame(0.579 + 0.089 * i)[0] + Z * 0.082 * s
                tube(g, lamp, lambda t: p + forward * (t * 0.039 * s), 0.0039 * s, 2, 5, Z)
        aperture(
            g,
            g,
            face,
            lateral * 0.142 * s,
            Z * 0.066 * s,
            0.227 * s,
            (glass, iron, alloyLight, self.trim, basalt, self.light, lamp),
            res=21,
            exp=0.423,
        )
        # The sides carry two illuminated, raked approach rails. Keep the
        # centerline open from the beacon to the pressure shutter.
        for sign in (-1, 1):

            def track(t):
                return (
                    face
                    + forward * s * (0.174 * t - 0.065)
                    + lateral * (sign * s * (0.109 + 0.031 * t))
                    - Z * (0.046 * s + s * 0.013 * t * t)
                )

            tube(g, tungsten, track, 0.0095 * s, 8, 6, Z)
            tube(g, tin, lambda t: track(t) + Z * 0.006 * s, 0.0051 * s, 8, 5, Z)
            for i in range(7):
                tube(
                    g,
                    day if i >= 5 else window,
                    lambda t: track((i + 0.316 + t * 0.386) / 7) + Z * 0.011 * s,
                    0.0021 * s,
                    2,
                    4,
                    Z,
                )
        # Recesses with a row of approach dots end at the actual opening.
        for j in (-1, 1):
            p = face + Z * 0.081 * s * j
            for i in range(6):
                at = p + lateral * (i - 2.5) * 0.049 * s
                tube(
                    g,
                    day if i % 3 else lamp,
                    lambda t: at + lateral * (t - 0.5) * 0.021 * s,
                    0.0038 * s,
                    2,
                    5,
                    Z,
                )
        tube(g, sienna, lambda t: relay - Z * (0.099 * s * (1 - t)), 0.022 * s, 4, 8, X)
        halo(g, self.light, relay - Z * 0.008 * s, (X, Y), 0.019 * s, (0.005 * s, 0.005 * s), n=12, m=5)
        tube(g, day, lambda t: relay + Z * (t - 0.58) * 0.009 * s, 0.011 * s, 3, 7, Y)
        g.commit()

    def districts(self, label, arcs, z, r, count, floor, height, pitch, sgn=1, seed=0):
        g = Pour(label, sgn * 0.286)
        rng = self.roll
        # Sparse high-rise clusters follow the host torus. Gaps let the
        # silhouette read in front of the brighter limb of a planet.
        for center, span in arcs:
            n = max(4, round(count * 0.67))
            for j in range(n):
                a = center + span * (j + rng.uniform(0.2, 0.79)) / n
                dist = r + rng.uniform(-0.058, 0.058)
                t = rng.random()
                high = height * (0.203 + 0.663 * t**2)
                u = axis(a, dist, z + pitch * dist * sin(a))
                city(
                    g,
                    a,
                    u,
                    min(0.074, dist * span / n * 0.321),
                    high,
                    [tin, alloyLight, tungsten, self.trim][j % 4],
                    self.light if j % 3 else lamp,
                    sgn,
                    rng.uniform(-0.47, 0.12),
                )
        g.commit()

    def arcology(self, name, center, span, r, z, w=0.32, h=0.253, tilt=0, az=0, n=15):
        # The lit inner skin, external armour and movement joints follow the
        # same inclined ellipse, including on open crescent-shaped habitats.
        g = Pour(name, z + 0.141)
        u, v = basis(az)
        v = v * cos(tilt) + Z * sin(tilt)
        closed = abs(span - tau) < 0.0001
        origin = Z * z
        t0 = center - span / 2
        segments = max(9, int(span * r * 10.9))
        major = self.key == 5334 and abs(tilt) > 1
        skin = lean_arc(
            g,
            glass,
            origin,
            u,
            v,
            r,
            w * 0.53,
            h * 0.51,
            t0,
            span,
            segments,
            14,
            0.021 if not closed else 0,
            0 if closed else 0.074,
        )
        n = max(4, round(n * 0.73))
        for i in range(n):
            left, right = (i + 0.04) / n, (i + 0.968) / n
            twist = (0.33 if i % 2 else -0.059) / n
            for k in range(3):
                ang = -0.829 + k * tau / 3
                tone = (
                    self.suit if i % 3 else tin,
                    alloyLight if i % 4 else self.trim,
                    tungsten if i % 3 else self.trim,
                )[k]
                skin.patch(
                    g,
                    tone,
                    left,
                    right,
                    ang,
                    ang + 1.906,
                    5 if major else 3,
                    6 if major else 4,
                    1.118,
                    0.937,
                    0.021,
                    skew=twist,
                    taper=0.136,
                    rise=0.139,
                )
            skin.patch(
                g, lamp if i % 3 else self.light, left, right, -1.039, -0.938, 6, 1, 1.093, None, 0.006
            )
            skin.patch(g, self.light if i % 4 else day, left, right, 1.18, 1.261, 6, 1, 1.18, None, 0)
            if major:
                for a in (0.51, 2.74):
                    skin.patch(
                        g,
                        glass,
                        left + 0.089 / n,
                        right - 0.121 / n,
                        a,
                        a + 0.345,
                        5,
                        2,
                        1.301,
                        1.101,
                        0.022,
                        skew=0.161 / n,
                    )
                    skin.patch(
                        g,
                        haze if a > 1 else window,
                        left + 0.13 / n,
                        right - 0.17 / n,
                        a + 0.071,
                        a + 0.122,
                        6,
                        1,
                        1.326,
                        None,
                        0.021,
                        skew=0.161 / n,
                    )
        for a, tone, ww in [(-1.196, gilt, 0.052), (1.482, alloyLight, 0.074), (3.33, solar, 0.064)]:
            skin.patch(g, tone, 0.004, 0.996, a - ww, a + ww, segments, 2, 1.269, 1.091, 0.004)
        if major:
            # Inhabited spurs and lit observation galleries interrupt the
            # smooth inner edge. The support saddles retain a clear span.
            for i in range(16):
                t = 0.063 + 0.058 * i
                a = t0 + t * span
                norm = u * cos(a) + v * sin(a)
                along = v * cos(a) - u * sin(a)
                high = 0.156 - 0.055 * sin(3.741 * i)
                signal_garden(
                    g,
                    skin.point(t, 2.721, 1.126),
                    -norm,
                    along,
                    u.cross(v),
                    high,
                    tin if i % 3 else sienna,
                    self.light,
                    i,
                )
            for a, tone, rr in [
                (-2.45, self.light, 1.61),
                (1.833, tin, 1.645),
                (1.857, self.light, 1.729),
            ]:
                tube(
                    g,
                    tone,
                    lambda t: skin.point(t, a, rr),
                    0.006 if rr != 1.645 else 0.023,
                    segments,
                    6,
                    u.cross(v),
                )
        g.commit()

    def sunrise(self):
        """The long axis points into a split gnomon. The two crescents carry
        dozens of glazed observation galleries on a slanted plane."""
        self.drum(0.493)
        self.needle(0, 0, 0, 0.151, 2.055, 0.372, '中庭天际线', 8)
        self.needle(0, 0, 0, -0.187, 1.573, 0.363, '低层热井', 7, -1)
        self.flywheel(0.833, 0.421, '顺行交通轨', 0.016, 14)
        self.flywheel(0.691, -0.523, '反转会合轨', -0.023, 12)
        az, tilt = 0.218, 1.261
        arcs = [-0.043, pi + 0.043]
        self.arcology('日晷东弧', arcs[0], 2.421, 1.754, -0.046, 0.432, 0.293, tilt, az, 18)
        self.arcology('日晷西弧', arcs[1], 2.421, 1.754, -0.046, 0.432, 0.293, tilt, az, 18)
        u, v = basis(az)
        v = v * cos(tilt) + Z * sin(tilt)
        p = Z * -0.046
        # Swept blades above and below the habitat frame. The tips reach
        # beyond either end, leaving an aperture against the central spine.
        for j, angle in enumerate(arcs):
            g = Pour('外弦 %02d' % (j + 1), 0.247)
            crest = lean_arc(
                g, tungsten, p, u, v, 2.013, 0.079, 0.182, angle - 1.369, 2.738, 61, 12, 0.087, 0.151
            )
            crest.patch(
                g, ceramic, 0.013, 0.992, -0.728, 1.81, 52, 6, 1.146, 0.929, 0.012, skew=-0.012, rise=0.21
            )
            crest.patch(
                g,
                self.trim,
                0.047,
                0.974,
                2.525,
                4.819,
                51,
                7,
                1.119,
                0.962,
                0.013,
                skew=0.027,
                rise=0.119,
            )
            crest.patch(g, window, 0.129, 0.861, 1.415, 1.513, 62, 1, 1.386, None, 0)
            for k in range(7):
                x = 0.124 + 0.114 * k
                crest.patch(
                    g,
                    gilt if k == 3 else alloyLight,
                    x,
                    x + 0.106,
                    -0.567,
                    0.811,
                    7,
                    4,
                    1.478,
                    1.051,
                    0.037,
                    skew=0.037,
                    taper=0.367,
                )
                crest.patch(
                    g, day if k % 3 else lamp, x, x + 0.092, 0.45, 0.562, 7, 1, 1.53, None, 0, skew=0.037
                )
            for i in range(11):
                t = 0.101 + i * 0.079
                a = angle - 1.369 + t * 2.738
                path = u * cos(a) + v * sin(a)
                start = p + 1.809 * path
                end = crest.frame(t)[0]
                bridge(
                    g,
                    self.trim if i % 3 == 0 else tungsten,
                    start,
                    end,
                    0.028,
                    0.043,
                    0.047,
                    up=u.cross(v),
                    n=6,
                )
            # The companion rail is continuous with the spine at the roots.
            for rad, c, w in [(1.46, sienna, 0.029), (1.439, lamp, 0.0063)]:
                lean_arc(g, c, p, u, v, rad, w, w * 1.406, angle - 1.302, 2.604, 53, 6, 0.021, 0.043)
            # Real saddles carry the inner tram line into the crescent.
            for i in range(10):
                q = angle + (i - 4.5) * 0.246
                ray = u * cos(q) + v * sin(q)
                side = u.cross(v)
                start = p + ray * (1.46 + 0.043 * cos(q - angle) ** 2)
                end = p + ray * (1.754 + 0.064 * cos(q - angle) ** 2)
                for delta in (-1, 1):
                    a = start + side * (0.018 * delta)
                    b = end + side * (0.081 * delta)
                    bridge(g, tin if delta < 0 else sienna, a, b, 0.016, 0.021, 0.013, 0.014, side, 5)
                tube(
                    g,
                    self.light if i % 3 else lamp,
                    lambda t: start.lerp(end, t * 0.492),
                    0.004,
                    4,
                    4,
                    side,
                )
            # Thin, co-moving maintenance galleries run parallel to the long
            # plates, with cabling railings and rows of small lamps.
            for i in range(18):
                x = 0.061 + 0.0487 * i
                crest.patch(
                    g, tungsten, x, x + 0.042, -1.37, -0.521, 4, 4, 1.162, 0.991, 0.027, skew=0.012
                )
                for j in range(2):
                    h = -1.18 + 0.298 * j
                    crest.patch(
                        g,
                        window if (i + j) % 3 else haze,
                        x + 0.008,
                        x + 0.033,
                        h,
                        h + 0.031,
                        3,
                        1,
                        1.199,
                        None,
                        0,
                    )
            g.commit()
        g = Pour('同心居住区', 0.322)
        for i, a in knots(33, 0.447):
            u, v = basis(a)
            span = 0.121 + 0.132 * cos(i * 4.951) ** 4
            signal_garden(
                g,
                axis(a, 1.158, 0.112),
                Z,
                v,
                u,
                span,
                self.suit if i % 4 else tungsten,
                window if i % 5 else lamp,
                i,
            )
            if i % 3 == 1:
                signal_garden(
                    g,
                    axis(a, 0.931, -0.183),
                    -Z,
                    v,
                    u,
                    span * 1.37,
                    self.trim,
                    day if i % 2 else lamp,
                    3 * i,
                )
        g.commit()
        self.brace('日晷主梁', [az, az + pi], (0.302, 0.05), (1.836, -0.046), 0.162, 0.191, 0.116)
        self.brace(
            '船底抗扭臂',
            [az + 0.204, az + pi - 0.204],
            (0.216, -1.169),
            (1.623, -0.839),
            0.066,
            0.099,
            0.28,
        )
        self.brace(
            '顶层回廊', [az - 0.204, az + pi + 0.204], (0.19, 1.091), (1.639, 0.662), 0.079, 0.088, 0.339
        )
        self.arcology('城下通廊', 0, tau, 1.214, -0.079, 0.419, 0.286, n=25)
        arcs = [(j * pi * 0.5 + 0.361, 1.201) for j in range(4)]
        self.districts('城上层', arcs, 0.021, 1.193, 16, 0.24, 0.431, 0)
        self.districts('城下层', arcs, -0.176, 1.189, 11, 0.23, 0.347, 0, -1, 2)
        self.districts('内庭', [(0, pi), (pi, pi)], 0.199, 0.513, 19, 0.133, 0.582, 0)
        for j, a in knots(4, az + pi * 0.25):
            self.pier(j, a, 1.514, -0.055, 1.012, 1.165, dz=0.077)
        for j, a in knots(2, az + pi * 0.5):
            self.pier(j + 4, a, 1.378, 0.213, 0.771, 1.035, dz=0.198)
        return (3.977, -7.15, 2.64)

    def sound(self):
        """Four rising breakwaters, open at the top of the harbour."""
        self.drum(0.447)
        self.flywheel(0.544, -0.257, '防波轮', 0.017)
        self.array(-0.215, 0, 0.217, 0.882, 0.318, '立港主楼')
        self.needle(0, 0, 0, -0.213, 1.299, 0.311, '二层竖井', 6, -1)
        arms = [a for _, a in knots(4, pi * 0.25)]
        self.brace('顶层四臂', arms, (0.216, 0.482), (1.226, 0.218), 0.146, 0.164, 0.267)
        for j, a in enumerate(arms):
            g = Pour('拓展坞 %02d' % j, 0.326)
            u, v = basis(a)
            for side in [-1, 1]:
                wing = loft(
                    [
                        (-0.532, 0.902, 0.137, 0.069, 0.027),
                        (-0.381, 1.122, 0.231, 0.213, 0.112),
                        (-0.173, 1.25, 0.291, 0.315, 0.127),
                        (0.086, 1.222, 0.337, 0.361, 0.164),
                        (0.319, 1.108, 0.373, 0.326, 0.119),
                        (0.516, 1.255, 0.319, 0.219, 0.072),
                        (0.718, 1.44, 0.234, 0.106, 0.032),
                        (0.854, 1.528, 0.136, 0.011, 0.012),
                    ],
                    0.721,
                    axes=(Z, u, v * side),
                )
                wing.body(g, tungsten, 19, 14)
                for k in range(4):
                    q = -0.579 + k * pi * 0.5
                    wing.patch(
                        g,
                        (ceramic, tin, self.trim, alloyLight)[k],
                        0.024,
                        0.982,
                        q,
                        q + 1.315,
                        15,
                        5,
                        1.141,
                        0.97,
                        0.039,
                        rise=0.172,
                        skew=0.029,
                        curl=-0.176,
                    )
                for k in range(5):
                    lo = 0.139 + k * 0.136
                    wing.patch(
                        g, glass, lo, lo + 0.055, -0.51, 2.1, 4, 8, 1.339, 1.117, 0.071, skew=-0.061
                    )
                    wing.patch(
                        g,
                        lamp if k % 3 else day,
                        lo + 0.019,
                        lo + 0.036,
                        -0.49,
                        1.78,
                        2,
                        8,
                        1.36,
                        None,
                        0,
                        skew=-0.056,
                    )
                wing.patch(g, self.light, 0.201, 0.848, -1.023, -0.922, 17, 2, 1.32, None, 0)
                p = u * 0.971 + v * 0.207 * side - Z * 0.418
                q = u * 1.38 + v * 0.287 * side + Z * 0.603
                bridge(g, gilt, p, q, 0.138, 0.033, 0.022, -0.115 * side, u, 16)
                # Light signals and antennae sit on the sea-facing cap.
                city(g, a, u * 1.206 + v * 0.372 * side + Z * 0.358, 0.031, 0.277, alloyLight, lamp)
            g.commit()
            self.pier(j, a, 1.424, -0.043, 0.807, 1.21, dz=0.059)
        self.arcology('底层动力路', 0, tau, 0.942, -0.421, 0.217, 0.228, n=25)
        self.districts('脚手区', [(a - 0.293, 0.578) for a in arms], 0.333, 1.212, 10, 0.312, 0.362, 0)
        self.districts('机械廊', [(0, pi), (pi, pi)], -0.514, 0.948, 24, 0.134, 0.546, 0, -1)
        return (3.911, -6.312, 3.945)

    def fan(self, name, a, length, width, z, rise, slant=1, count=6):
        """Tapered solar vanes. The pressure manifold follows the concave edge."""
        g = Pour(name, z * 0.73)
        count = max(4, count - 1)
        for j in range(count):
            f = (j + 0.5) / count
            scale = 0.621 + 0.424 * sin(pi * (0.746 * f + 0.134))
            angle = a + slant * (f - 0.5) * width

            def frame(t):
                u, v = basis(angle + slant * (0.173 * t * t - 0.129 * sin(pi * t)))
                k = (1.0 - t**4) * (0.28 + 0.76 * sin(pi * 0.736 * t)) + 0.011
                r = length * (0.164 + 0.917 * t * scale)
                h = (
                    z
                    + rise * (0.52 + 0.449 * f) * (t + t * t * 0.31)
                    + (0.113 if rise > 0 else -0.123) * sin(pi * t)
                )
                return u * r + Z * h, v * (k * length * 0.524 * width / count), Z * (0.082 * k + 0.005)

            blade = Skin(frame, 0.817, 0.26)
            blade.body(g, glass, 13, 8)
            for k in range(2):
                q = -0.593 + k * pi
                blade.patch(
                    g,
                    alloyLight if k else self.suit,
                    0.064,
                    0.993,
                    q,
                    q + 2.723,
                    12,
                    5,
                    1.096,
                    0.93,
                    0.031,
                    rise=0.11,
                    skew=-0.011 * slant,
                )
            blade.patch(g, self.light, 0.317, 0.947, -1.031, -0.891, 12, 1, 1.122, None, 0)
            blade.patch(g, gilt, 0.051, 0.976, 2.42, 2.911, 12, 3, 1.214, 1.013, 0.029)
            for i in range(5):
                p = 0.31 + i * 0.117
                blade.patch(
                    g,
                    tungsten if i != 1 else self.trim,
                    p,
                    p + 0.102,
                    0.293,
                    2.041,
                    3,
                    4,
                    1.39,
                    0.995,
                    0.047,
                    skew=0.041 * slant,
                    taper=0.21,
                    rise=0.041,
                )
                blade.patch(
                    g,
                    lamp if i % 3 else self.light,
                    p + 0.027,
                    p + 0.081,
                    1.937,
                    1.989,
                    2,
                    1,
                    1.407,
                    None,
                    0,
                )
        g.commit()

    def array(self, a, d, z, h, w, name):
        """Raked, split communications ears and a shaded central gallery."""
        g = Pour(name, 0.47 * h)
        u, v = basis(a)
        base = u * d + Z * z
        shape = loft(
            [
                (-0.088, 0, 0, 0.678, 0.836),
                (0.13, 0, 0, 0.967, 0.871),
                (0.312, 0.112, 0, 0.825, 0.567),
                (0.582, -0.146, 0, 0.469, 0.447),
                (0.763, -0.214, 0, 0.229, 0.274),
                (1, -0.423, 0, 0.026, 0.022),
            ],
            0.823,
            base,
            (Z * h, u * w, v * w),
        )
        shape.body(g, tungsten, 19, 16)
        for j, t in knots(5):
            shape.patch(
                g,
                self.trim if j % 2 else self.suit,
                0.033,
                0.971,
                t - 0.54,
                t + 0.514,
                16,
                4,
                1.187,
                0.984,
                0.043,
                rise=0.148,
                curl=0.348,
            )
            shape.patch(
                g,
                day if j % 2 else lamp,
                0.254,
                0.731,
                t + 0.483,
                t + 0.513,
                11,
                1,
                1.275,
                None,
                0,
                curl=0.166,
            )
        for k in [-1, 1]:
            leaf = loft(
                [
                    (0.0, 0, 0.462, 0.66, 0.43),
                    (0.31, 0.02, 0.924, 0.49, 0.275),
                    (0.625, -0.328, 0.816, 0.413, 0.17),
                    (0.92, -0.96, 0.517, 0.251, 0.102),
                    (1.0, -1.236, 0.4, 0.03, 0.033),
                ],
                0.72,
                base,
                (Z * h * 0.856, u * w, v * w * k),
            )
            leaf.body(g, tin, 13, 10)
            leaf.patch(g, self.trim, 0.034, 0.968, -0.646, 1.574, 12, 5, 1.173, 0.984, 0.019, skew=0.034)
            for j in range(4):
                t = 0.19 + j * 0.139
                leaf.patch(g, glass, t, t + 0.073, -0.719, 2.738, 3, 6, 1.21, 1.083, 0.047, skew=0.053)
                leaf.patch(
                    g,
                    self.light if j % 2 else lamp,
                    t + 0.026,
                    t + 0.046,
                    -0.542,
                    2.662,
                    2,
                    6,
                    1.248,
                    None,
                    0,
                    skew=0.053,
                )
            p = base + u * w * 0.169 + v * w * k * 0.548 + Z * h * 0.24
            q = p + Z * h * (0.621 if k < 0 else 0.907)
            tube(g, gilt, lambda t: p.lerp(q, t), 0.031 * w, 3, 6, X)
            tube(g, flare, lambda t: q + Z * t * w * 0.066, 0.038 * w, 3, 5, X)
        g.commit()

    def furnace(self, a, r, z, h, w, name, color, lift=1.0):
        """Cooling stack open toward the sky with canted heat exchangers."""
        g = Pour(name, z + 0.471 * h)
        origin = V(axis(a, r, z))
        u, v = basis(a)
        depth = lift * h
        bowl = loft(
            [
                (-0.183, 0.0, 0.0, 0.778, 0.778),
                (0.119, 0, 0, 0.97, 0.97),
                (0.289, 0, 0, 0.812, 0.812),
                (0.417, 0, 0, 0.72, 0.72),
                (0.588, 0, 0, 0.781, 0.781),
            ],
            0.921,
            origin,
            (Z * depth, u * w, v * w),
        )
        bowl.body(g, glass, 13, 22)
        aperture(
            g,
            g,
            origin + Z * 0.792 * depth,
            u * w * 0.673,
            v * w * 0.673,
            depth * 0.317,
            (glass, tungsten, tin, gilt, basalt, color, haze),
            res=28,
            exp=1.0,
        )
        for j, t in knots(8, a):
            radial, across = basis(t)
            leaf = loft(
                [
                    (-0.223, 0.619, 0, 0.216, 0.288),
                    (0.218, 1.021, 0, 0.242, 0.352),
                    (0.527, 0.973, -0.039, 0.172, 0.251),
                    (0.811, 0.853, -0.129, 0.11, 0.194),
                    (1.0, 0.94, -0.197, 0.019, 0.061),
                ],
                0.763,
                origin,
                (Z * depth, radial * w, across * w),
            )
            leaf.body(g, tungsten, 11, 9)
            leaf.patch(
                g,
                self.suit if j % 2 else self.trim,
                0.031,
                0.956,
                -1.37,
                1.374,
                11,
                6,
                1.133,
                0.978,
                0.027,
                rise=0.121,
            )
            leaf.patch(g, color, 0.231, 0.793, 1.381, 1.597, 9, 1, 1.096, None, 0)
        halo(g, solar, origin + Z * 0.598 * depth, (X, Y), 1.094 * w, (w * 0.054, w * 0.042), n=34, m=6)
        halo(g, color, origin + Z * 0.612 * depth, (X, Y), 1.156 * w, (w * 0.011, w * 0.013), n=34, m=5)
        g.commit()
