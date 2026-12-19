"""Secondary architecture for large pressure vessels, in flight axes.

The shipyard works in ten-unit hulls. Each light row is cut into the local
panel chart, not a row of billboards. Distinct random streams per fitting
let an artist add a hatch without moving the rest of a ship's construction.
"""

from random import Random
from math import sin, cos, pi, tau
from streamform import loft, tube, X, Y, Z, V, power, join


def cabins(f, skin, start, end, middle, half, nominal, ledge, first, second):
    rng = Random(round((start + end + abs(middle)) * 71281) + f.model * 183)
    tiers = 4 if f.size > 7400 else 3 if f.size > 3200 else 2
    count = round(nominal * (2.61 if f.size > 7400 else 1.69))
    pitch = (end - start) / count
    h = half * 0.162 / tiers
    for deck in range(tiers):
        bearing = middle + half * (1.56 * ((deck + 0.5) / tiers) - 0.78)
        lit = 0.53 if deck == 0 or deck == tiers - 1 else 0.31
        # Leave occasional unlit bays several frames wide.
        active = 0
        for i in range(count):
            if i % 9 == 0:
                active = rng.choice((0.21, 0.68, 0.96, 1.24))
            if rng.random() > active * lit:
                continue
            t = start + (i + 0.23) * pitch
            span = pitch * (0.216 + rng.random() * 0.296)
            tint = first if rng.random() < 0.78 else second
            skin.patch(f.glow, tint, t, t + span, bearing - h, bearing + h, 1, 1, ledge, None, 0)


def pressure_race(f, skin, lo, hi, mid, width, r, segments, hand=1):
    """Recessed maintenance concourse edged by two raised coamings."""
    rng = Random(f.model * 547 + round(3111 * (lo + abs(mid))))
    n = max(14, segments * 2)

    def a(l, u):
        return sorted((mid + width * l * hand, mid + width * u * hand))

    skin.patch(f.bits, f.dark, lo, hi, *a(-1.0, 1.0), n, 5, r, r - 0.059, 0.009)
    for j, at in enumerate([-1.0, 0.98]):
        skin.patch(
            f.bits,
            f.trim if j else f.alloy,
            lo,
            hi,
            *a(at - 0.092, at + 0.059),
            n,
            1,
            r + 0.016,
            r - 0.033,
            0.007
        )
    step = (hi - lo) / segments
    for i in range(segments):
        u = lo + step * (i + 0.02)
        col = f.edge if i % 5 == 1 else f.alloy if i % 3 else f.trim
        if i % 6 == 3:
            skin.patch(
                f.bits,
                f.metal,
                u,
                u + 0.905 * step,
                *a(-0.95, 0.98),
                3,
                4,
                r + 0.018,
                r - 0.006,
                0.066,
                skew=step * hand * 0.137
            )
            for j in range(4):
                t = u + step * (0.121 + j * 0.181)
                skin.patch(
                    f.bits,
                    f.alloy,
                    t,
                    t + step * 0.102,
                    *a(-0.741, 0.672),
                    1,
                    2,
                    r + 0.038,
                    r + 0.007,
                    0.025,
                    skew=step * hand * 0.172
                )
        elif i % 5 == 1:
            # A pair of sloped access covers follows the curvature of the
            # pressure wall with a dark slit through the centre.
            for side in [-1, 1]:
                at = side * 0.504
                skin.patch(
                    f.bits,
                    col,
                    u,
                    u + step * 0.913,
                    *a(at - 0.391, at + 0.391),
                    3,
                    2,
                    r + 0.027,
                    r - 0.006,
                    0.068,
                    skew=-hand * side * 0.154 * step,
                    rise=0.017
                )
                skin.patch(
                    f.bits,
                    f.metal,
                    u + 0.18 * step,
                    u + 0.71 * step,
                    *a(at - 0.074, at + 0.114),
                    2,
                    1,
                    r + 0.046,
                    None,
                    0
                )
        else:
            skin.patch(
                f.bits,
                f.alloy,
                u,
                u + 0.182 * step,
                *a(-0.984, 0.981),
                2,
                4,
                r + 0.046,
                r - 0.023,
                0.11,
                skew=0.151 * hand * step
            )
            for j in range(2):
                offset = -0.447 + j * 0.75
                skin.patch(
                    f.bits,
                    col if not j else f.metal,
                    u + 0.209 * step,
                    u + 0.906 * step,
                    *a(offset - 0.081, offset + 0.082),
                    3,
                    2,
                    r + 0.014,
                    r - 0.009,
                    0.041
                )
                for k in range(5):
                    if rng.random() < 0.51:
                        continue
                    t = u + (0.336 + k * 0.119) * step
                    skin.patch(
                        f.glow,
                        f.ion if k == 0 else f.cabin,
                        t,
                        t + 0.057 * step,
                        *a(offset + 0.216, offset + 0.301),
                        1,
                        1,
                        r + 0.012,
                        None,
                        0
                    )
        if i % 7 == 2:
            skin.patch(
                f.bits,
                f.base,
                u + 0.151 * step,
                u + 0.671 * step,
                *a(1.0, 1.67),
                2,
                3,
                r + 0.011,
                r - 0.065,
                0.041,
                taper=0.453,
                skew=0.173 * hand * step
            )


def mast(f, origin, height, rake=0.19):
    """A stepped optical mast with three insulated antenna tips."""
    p = V(origin)
    h = height
    loft(
        [
            (-0.17, 0, 0, 0.209, 0.179),
            (0.07, 0, 0, 0.181, 0.143),
            (0.211, -0.06, 0, 0.162, 0.123),
            (0.319, -0.11, 0, 0.06, 0.054),
            (0.47, -0.135, 0, 0.043, 0.038),
            (0.77, -rake, 0, 0.027, 0.023),
        ],
        0.633,
        p,
        (Y * h, X * h, Z * h),
    ).body(f.bits, f.alloy, 8, 7)
    for i in range(3):
        y = (0.346, 0.564, 0.742)[i]
        axis = p - Y * 0.015 * h + Y * h * y - X * h * rake * y / 0.79
        tip = axis + V((-0.026, 0.539 - 0.054 * i, (-1 + i) * 0.117)) * h
        start = axis + Z * (i - 1) * 0.117 * h
        tube(f.bits, f.trim, lambda t: axis + Z * (t - 0.5) * h * 0.344, h * 0.027, 2, 5, X)
        tube(f.bits, f.metal, lambda t: start.lerp(tip, t), h * 0.012, 2, 5, X)
        tube(f.glow, f.ion if i == 2 else f.cabin, lambda t: tip + Y * t * 0.026 * h, h * 0.016, 2, 4, Z)


def array(f, origin, span, scale, hand):
    """Successively smaller bridge galleries branching off the spine."""
    p = V(origin)
    for i in range(6):
        use = (0.72, 0.55, 1, 0.85, 0.44, 0.36)[i] * scale
        base = p + X * ((i - 2.5) * span / 6) + Z * hand * (0.11 + 0.056 * sin(i)) * scale
        hub = loft(
            [
                (-0.14, 0, 0, 0.52, 0.53),
                (0.096, 0, 0, 0.523, 0.447),
                (0.584, -0.068, 0, 0.384, 0.372),
                (0.79, -0.136, 0.02, 0.312, 0.31),
                (0.978, -0.281, 0.031, 0.183, 0.176),
                (1.0, -0.303, 0.034, 0.115, 0.109),
            ],
            0.659,
            base,
            (Y * use, X * span / 6, Z * use * 0.689),
        )
        hub.body(f.ribs, f.metal, 7, 8)
        for j, (a, b) in enumerate([(0.04, 0.352), (0.391, 0.598), (0.672, 0.883)]):
            hub.patch(
                f.bits, f.base if j != 1 else f.trim, a, b, -2.994, 3.02, 3, 11, 1.115, 0.948, 0.026
            )
            for k in range(7):
                if (k + i * j) % 4 == 2:
                    continue
                at = k * 0.788 - 2.61
                hub.patch(
                    f.glow,
                    f.cabin if (k + i) % 3 else f.ion,
                    b + 0.008,
                    b + 0.021,
                    at,
                    at + 0.293,
                    1,
                    2,
                    1.058,
                    None,
                    0,
                )
        if i in (2, 3, 5):
            mast(f, base + Y * use * 0.81 - X * 0.032, 0.64 * use)


def collectors(f, skin, mid, side, w=0.391, r=1.31):
    """Fine trailing ribs on a large heat sink. Keep the crest clear for paint."""
    skin.patch(f.bits, f.metal, 0.142, 0.593, mid - w, mid + w, 12, 8, r, r - 0.174, 0.028, taper=0.136)
    for i in range(13):
        at = 0.153 + 0.033 * i
        chord = w * (0.881 - 0.064 * sin(i * 0.37))
        skin.patch(
            f.bits,
            f.trim if i in (2, 9) else f.alloy,
            at,
            at + 0.019,
            mid - chord,
            mid + chord,
            2,
            5,
            r + 0.062,
            r - 0.041,
            0.058,
            skew=0.031 * side,
            taper=0.132,
        )
        skin.patch(
            f.bits,
            f.base,
            at + 0.003,
            at + 0.009,
            mid - chord * 0.532,
            mid + chord * 0.786,
            1,
            4,
            r + 0.083,
            None,
            0,
            skew=0.023 * side,
        )
    for a in [mid - w * 1.12, mid + w * 1.12]:
        skin.patch(
            f.bits,
            f.edge,
            0.078,
            0.899,
            a - 0.021,
            a + 0.034,
            14,
            1,
            r + 0.049,
            1.162,
            0.021,
            skew=0.011 * side,
        )


def airlock(f, center, across, up, depth):
    """Sill rails, landing lights, overhead service gantry on the near rim."""
    p, u, v = V(center), V(across), V(up)
    w = u.cross(v).normalized() * depth

    def at(x, y, z):
        return p + u * x + v * y + w * z

    def panel(x, y, z, width, height, color, light=False):
        join(
            f.glow if light else f.bits,
            color,
            [at(x, y, z), at(x + width, y, z), at(x + width, y + height, z), at(x, y + height, z)],
            [(0, 1, 2, 3)],
        )

    for i in range(3):
        # A recessed, segmented shutter with small black intervals.
        for j in range(6):
            x = -0.703 + j * 0.237
            panel(x, 0.461 + i * 0.069, -0.174 + i * 0.007, 0.221, 0.053, f.metal if j % 3 else f.alloy)
            if (i + j) % 3 == 0:
                panel(x + 0.026, 0.474 + i * 0.069, -0.173 + i * 0.007, 0.081, 0.012, f.cabin, True)
    for s in (-1, 1):
        for k in range(8):
            x = s * (0.67 + 0.023 * k)
            panel(x - 0.014, -0.493 + 0.128 * k, -0.114, 0.028, 0.091, f.ion if k % 4 else f.cabin, True)
        tube(
            f.bits,
            f.alloy,
            lambda t: at(s * (0.878 - 0.37 * t), 0.727 + 0.334 * t, -0.122 + 0.154 * t),
            depth * 0.032,
            3,
            5,
            u.normalized(),
        )
        tube(
            f.bits,
            f.trim,
            lambda t: at(s * (0.094 + 0.631 * t), -0.724, -0.052),
            depth * 0.022,
            4,
            5,
            v.normalized(),
        )
        for k in range(8):
            x = s * (0.11 + 0.071 * k)
            panel(x - 0.017, -0.676, -0.064, 0.034, 0.016, f.cabin, True)
    for j in range(11):
        x = -0.563 + 0.104 * j
        panel(x, 0.906, 0.029, 0.091, 0.061, f.alloy if j % 4 else f.trim)
        panel(x, 0.917, 0.031, 0.042, 0.018, f.cabin if j % 2 else f.ion, True)
