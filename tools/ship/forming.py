"""Production hull forming dies for the four yards and their auxiliaries.

Stations and the directions of each plane retain the original naval plan.
Continuous sections are derived in hull space. Secondary plating follows the
parent surface even through the double curvature of the bow or a swept fin.
"""

from math import sin, cos, pi, tau
from streamform import X, Y, Z, V, Skin, loft, tube, halo, aperture
from random import Random
from lantern import pressure_race, collectors, cabins, airlock


def pressed(f, stations, col, bands, detail=1, fill=True):
    shape = f.school
    e = (0.878, 0.681, 0.943, 0.591)[shape]
    span = stations[-1][0] - stations[0][0]
    width = max(max(q[3], q[4]) for q in stations)
    assert span > 0.001, stations
    key = round(319 * stations[0][0] + 122 * stations[1][1] + 217 * stations[0][2])
    rnd = Random(3921 * f.model + key)
    big = span >= 5.8 and width > 0.39
    medium = span >= 2.5 and width > 0.19
    if not medium and not big:
        e += 0.043
    camber = (-0.101, -0.02, 0.135, 0.055)[shape]

    def flute(t, a):
        return 1 + (0.025, 0.039, 0.017, 0.014)[shape] * cos(a * (6 if shape == 0 else 4)) * (
            1.0 - 0.261 * sin(t * pi)
        )

    skin = loft(stations, e, camber=camber, texture=flute)
    n = 34 if big else 18 if medium else 11
    m = 28 if big else 18 if medium else 12
    if f.far:
        n = 11 if big else 7 if medium else 5
        m = 12 if big else 8
    seal = None
    if not f.far and medium and getattr(f, "pressure_doors", False):
        from pressure_doors import form_seal
        seal = form_seal(f, col)
    skin.body(f.body, f.metal if not f.far else col, n, m, seal=seal)
    # Avoid a second rectangular silhouette on small power pods.
    if f.far and not big:
        if bands and medium:
            skin.patch(f.plate, f.badge, 0.28, 0.343, -2.01, 2.01, 1, 7, 1.084, 0.984, 0, skew=-0.04)
        return skin
    if not medium:
        for i in range(3):
            a = -1.007 + i * tau / 3
            skin.patch(
                f.plate,
                col if i != 2 else f.alloy,
                0.012,
                0.993,
                a,
                a + 1.968,
                9,
                5,
                1.068,
                0.967,
                0.023,
                taper=0.088,
            )
        if bands:
            skin.patch(f.plate, f.badge, 0.33, 0.397, -1.761, 1.761, 2, 7, 1.12, 1.025, 0.04, skew=0.036)
        return skin
    # Stern, shoulder, ridge and ram occupy distinct curved panels. Adjacent
    # seams share their shear, while a groove exposes the pressure wall.
    steps = [(pt[0] - stations[0][0]) / span for pt in stations]
    if f.far:
        bounds = (0.0, 0.47, 1.0)
    elif big:
        bounds = steps
    else:
        bounds = (0.0, 0.25, 0.72, 1.0)
    for j, (lo, hi) in enumerate(zip(bounds, bounds[1:])):
        if hi - lo < 0.002:
            continue
        gap = min(0.0055 / span, (hi - lo) * 0.075)
        shear = min(0.028, (hi - lo) * 0.203)
        reach = max(2, int((hi - lo) * (n + 3)) + 1)
        if f.far:
            reach = 4
            planks = 4
        else:
            planks = 8 if big else 5
        w = tau / planks
        for k in range(planks):
            start = w * (k - 0.493)
            bearing = cos(k * w)
            shade = col
            if bearing < -0.39:
                shade = f.alloy if shape in (0, 2) else f.metal
            elif bearing < 0.11:
                shade = f.dark if big and shape != 2 else f.alloy
            elif bearing < 0.94 and shape == 3:
                shade = f.trim if j % 4 == 1 else col
            if j in bands and bearing > 0.15 and (j % 2 == 0 or k != 0):
                shade = f.badge
            if j in bands and f.far:
                shade = f.badge
            if not f.far and bearing > 0.79 and j > 0 and rnd.random() < 0.131:
                shade = f.trim
            climb = (1 if k < planks * 0.5 else -1) * shear
            if abs(bearing) > 0.9:
                climb = 0.0
            # Clip the camera-facing tips, leaving a narrow extrusion seam.
            inset = abs(climb) * 0.508 if j == 0 else gap
            stop = abs(climb) * 0.508 if j == len(bounds) - 2 else gap
            skin.patch(
                f.plate,
                shade,
                lo + inset,
                hi - stop,
                start,
                start + w * 0.974,
                reach,
                3 if f.far else (5 if big else 4),
                1.069,
                0.992,
                0.027 if not f.far else 0,
                skew=climb,
                rise=0.041 if shape == 2 else 0.021,
            )
    if f.far:
        return skin
    # Continuous crown rails, glazed flanks and small-scale louvres
    # break up otherwise uninterrupted panels at useful viewing distances.
    use = big or fill
    trim = f.badge if shape in (1, 3) else f.trim
    for s in (-1, 1):
        a = (0.339, 0.498, 0.757, 0.453)[shape]
        for j in range(2 if big else 1):
            angle = s * (a + j * 0.107)
            skin.patch(
                f.bits,
                trim if j == 0 else f.alloy,
                0.051,
                0.958,
                angle - 0.039,
                angle + 0.039,
                n,
                2,
                1.109,
                1.027,
                0.012,
                curl=s * (0.104 if shape == 2 else -0.069),
            )
        if not use:
            continue
        # Segmented ribbon submerged in the flanking chines.
        count = 2 if big else 1
        for group in range(count):
            lo, hi = ((0.143, 0.47), (0.551, 0.866))[group] if big else (0.246, 0.749)
            at = s * (1.347 if group == 0 else 1.819)
            seg = 18 if big else 12
            skin.patch(
                f.plate, f.dark, lo, hi, at - 0.147, at + 0.147, seg, 5, 1.128, 1.055, 0.039, arch=0.014
            )
            skin.patch(f.bits, f.edge, lo, hi, at - 0.19, at - 0.153, seg, 2, 1.146, 1.038, 0.018)
            skin.patch(f.bits, f.alloy, lo, hi, at + 0.145, at + 0.197, seg, 2, 1.143, 1.033, 0.018)
            apertures = round((hi - lo) * span * (10.92 if f.big else 5.91) * min(detail, 1.24)) + 4
            if f.size >= 2100:
                cabins(f, skin, lo, hi, at, 0.142, apertures, 1.15, f.cabin, f.ion)
                continue
            delta = (hi - lo) / apertures
            b = 0.0091 if f.big else 0.0187
            for k in range(apertures - 1):
                begin = lo + delta * (k + 0.527)
                for level in ([-0.071, 0.041] if f.big and big else [0.0]):
                    if rnd.random() < 0.181:
                        continue
                    hue = f.cabin if rnd.random() < 0.77 else f.ion
                    z = at + level
                    skin.patch(
                        f.glow,
                        hue,
                        begin,
                        begin + delta * rnd.uniform(0.196, 0.597),
                        z - b,
                        z + b,
                        1,
                        1,
                        1.145,
                        None,
                        0,
                    )
        # Two apertures on either side of the upper glacis. A thin service
        # race forks towards the prow and runs below the forward shoulder.
        if not big:
            continue
        start = 0.591 + 0.018 * f.school
        for i in range(3):
            p = start + i * 0.064
            a = (0.594 if f.school != 2 else 0.411) * s
            skin.patch(
                f.bits,
                f.dark,
                p,
                p + 0.056,
                a - 0.125,
                a + 0.154,
                5,
                3,
                1.12,
                1.046,
                0.049,
                skew=0.019 * s,
            )
            for j in range(3):
                t = p + 0.016 * j
                skin.patch(
                    f.bits,
                    f.edge if j == 2 else f.alloy,
                    t + 0.006,
                    t + 0.017,
                    a - 0.102,
                    a + 0.101,
                    2,
                    3,
                    1.137,
                    1.092,
                    0.03,
                    skew=0.017 * s,
                    rise=0.026,
                )
            skin.patch(f.glow, f.ion, p + 0.009, p + 0.036, a + 0.102, a + 0.121, 3, 1, 1.166, None, 0)
        for j in range(2):
            a = (2.006 + 0.092 * j) * s
            skin.patch(
                f.bits,
                f.alloy if j else f.edge,
                0.117,
                0.937,
                a - 0.026,
                a + 0.026,
                26,
                1,
                1.115,
                1.049,
                0,
                curl=0.218 * s,
            )
        for j in range(6 if f.size < 830 else 11):
            cut = 0.174 + 0.025 * j
            angle = s * 1.004
            skin.patch(
                f.bits,
                f.alloy,
                cut,
                cut + 0.016,
                angle - 0.227,
                angle + 0.138,
                2,
                4,
                1.138,
                1.043,
                0.079,
                skew=-0.027 * s,
                rise=0.099,
            )
        for j in range(5 if f.size < 830 else 9):
            x = 0.569 + 0.031 * j
            angle = s * 2.198
            skin.patch(
                f.bits,
                f.trim if j % 3 == 0 else f.metal,
                x,
                x + 0.022,
                angle - 0.331,
                angle + 0.304,
                2,
                5,
                1.127,
                1.035,
                0.042,
                skew=-0.018 * s,
                taper=0.16,
            )
        if shape == 0:
            skin.patch(
                f.plate,
                f.trim,
                0.466,
                0.982,
                s * 1.09 - 0.134,
                s * 1.09 + 0.142,
                22,
                4,
                1.183,
                0.973,
                0.035,
                skew=-0.024 * s,
                taper=0.812,
                rise=0.073,
                curl=-0.371 * s,
            )
        if shape == 2:
            for j in range(2):
                at = s * (0.913 + j * 0.17)
                skin.patch(
                    f.plate,
                    f.trim if j == 0 else f.badge,
                    0.417,
                    0.904,
                    at - 0.091,
                    at + 0.054,
                    21,
                    4,
                    1.147,
                    1.036,
                    0.016,
                    taper=0.618,
                    rise=0.096,
                    curl=0.284 * s,
                )
    if big and f.cap:
        for j in range(14):
            x = 0.201 + 0.038 * j
            skin.patch(
                f.plate,
                f.alloy if j % 3 else f.edge,
                x,
                x + 0.032,
                -0.162,
                0.162,
                3,
                4,
                1.117,
                1.033,
                0.056,
                arch=0.014,
            )
    if f.size >= 2600 and width >= 0.34 and span > 2.2 and detail > 0.72:
        # One side of each offset hull is buried inside the centre ship.
        # Spend the detail budget only on the exposed flank.
        for s in [-1, 1]:
            if s * stations[len(stations) // 2][2] < -0.11:
                continue
            b = s * (0.877 if f.school != 2 else 1.056)
            pressure_race(f, skin, 0.148, 0.783, b, 0.142, 1.167, round(4 + span * 1.38), s)
            if f.size > 7200 and width > 0.51:
                pressure_race(f, skin, 0.209, 0.819, s * 2.222, 0.182, 1.146, round(4 + span * 1.68), s)
    return skin


def foil(f, p, q, chord, tip, w, col, trail=None):
    a, b = V(p), V(q)
    span = b - a
    if span.length < 0.0001:
        return
    axis = X.cross(span).normalized()
    if axis.length < 0.5:
        axis = Y
    width = max(0.009, w)

    def frame(t):
        k = 1 - t
        rake = (-0.059, 0.039, 0.128, -0.073)[f.school]
        c = a.lerp(b, t) + X * (chord * rake * sin(pi * t)) + axis * (0.12 * width * sin(t * pi))
        length = (chord * k + tip * t) * (1 + 0.102 * sin(pi * t))
        return c, X * length * 0.571, axis * width * (0.56 - 0.314 * t)

    large = chord > 1.49 or span.length > 1.44
    longside = 13 if large else 7
    skin = Skin(frame, (0.869, 0.651, 0.946, 0.686)[f.school], 0.165)
    skin.body(f.plate, col if f.far else f.alloy, 4 if f.far else longside, 6 if f.far else 12)
    if f.far:
        return
    for i in range(4 if large else 2):
        inc = tau / (4 if large else 2)
        a0 = i * inc - 0.71
        skin.patch(
            f.plate,
            col if i in (0, 1, 3) else (trail or f.metal),
            0.013,
            0.983,
            a0,
            a0 + inc * 0.955,
            longside,
            6 if large else 5,
            1.132,
            0.93,
            0.044,
            skew=0.016,
            rise=0.113,
        )
    if not large:
        return
    skin.patch(f.plate, f.badge, 0.644, 0.765, -2.87, 2.75, 4, 13, 1.219, 1.128, 0.041, skew=0.09)
    skin.patch(f.glow, f.ion, 0.267, 0.819, -0.175, -0.086, 10, 2, 1.187, None, 0.011)
    for s in [-1, 1]:
        a0 = s * 1.759
        skin.patch(
            f.bits,
            trail or f.trim,
            0.123,
            0.956,
            a0 - 0.156,
            a0 + 0.133,
            11,
            3,
            1.276,
            1.096,
            0.021,
            taper=0.269,
        )
    if f.size > 7200 and span.length > 1.32 and chord > 1.21:
        for sign in (-1, 1):
            collectors(f, skin, sign * 1.238, sign, 0.296, 1.353)
    if f.cap:
        for k in range(6):
            a0 = 0.154 + k * 0.046
            skin.patch(
                f.bits,
                f.metal,
                a0,
                a0 + 0.036,
                -1.435,
                -0.573,
                2,
                4,
                1.281,
                1.135,
                0.061,
                skew=-0.019,
                rise=0.143,
            )


def conning(f, x, y, z, scale, count, trim=None):
    """Swept superstructure with a cutwater base and narrow window decks."""
    trim = trim or f.trim
    arm = (0.38, 0.51, 0.24, 0.16)[f.school]
    h = max(0.36, 0.141 * count) * scale
    footprint = (X * scale, Z * scale)
    volume = loft(
        [
            (-0.51, 0.017, 0, 0.865, 0.473),
            (0.052, 0, 0, 0.938, 0.412),
            (0.271, -arm * 0.13, 0, 0.695, 0.39),
            (0.51, -arm * 0.64, 0, 0.529, 0.279),
            (0.664, -arm * 0.72, 0, 0.568, 0.303),
            (0.872, -arm * 0.893, 0, 0.461, 0.227),
            (1.0, -arm, 0, 0.186, 0.097),
        ],
        (0.719, 0.53, 0.898, 0.445)[f.school],
        (x, y, z),
        (Y * h, *footprint),
    )
    volume.body(f.body, trim if f.far else f.dark, 6 if f.far else 16, 9 if f.far else 20)
    if f.far:
        return
    boundary = 0.34 + (count - 2) * 0.036
    for j, (a, b, c) in enumerate(
        [
            (0.006, 0.28, f.alloy),
            (0.296, boundary + 0.029, f.base),
            (boundary + 0.071, 0.712, trim),
            (0.771, 0.878, f.base),
            (0.926, 0.997, trim),
        ]
    ):
        if b - a <= 0.003:
            continue
        volume.patch(f.plate, c, a, b, -3.096, 3.095, 4, 15, 1.103, 0.954, 0.04, skew=0.009, rise=0.064)
    for k in range(max(count, 3)):
        a = 0.423 + k * 0.463 / max(1, count)
        volume.patch(
            f.glow, f.ion if k == 1 else f.cabin, a, a + 0.019, -1.893, 1.903, 1, 12, 1.127, None, 0
        )
    for s in [-1, 1]:

        def center(t):
            return V(
                (
                    x + scale * (0.254 - 0.543 * t),
                    y + h * (-0.16 + 1.18 * t),
                    z + s * scale * (0.338 - 0.279 * t),
                )
            )

        tone = f.badge if f.school == 1 else f.alloy
        tube(f.bits, tone, center, (0.069 * scale, 0.083 * scale), 10, 6, Z, e=0.611)
        tip = V((x - arm * scale, y + 0.895 * h, z + s * 0.094 * scale))
        end = tip + V((-0.17 * scale, 0.389 * scale, 0))
        tube(f.bits, f.edge, lambda t: tip.lerp(end, t), 0.016 * scale, 3, 5, Z)
        tube(f.glow, f.cabin, lambda t: end + Y * t * 0.029 * scale, 0.022 * scale, 2, 5, Z)


def slip(f, x, y, z, l, w, h):
    side = 1 if z >= 0 else -1
    root = V((x, y, z))
    case = loft(
        [
            (-0.51, 0, 0, 0.314, 0.4),
            (-0.388, 0, 0, 0.548, 0.524),
            (0.356, 0, 0, 0.577, 0.521),
            (0.531, 0.036, 0, 0.409, 0.4),
        ],
        0.574,
        root,
        (X * l, Y * h, Z * w),
    )
    case.body(f.body, f.metal, 4 if f.far else 9, 8 if f.far else 12)
    if f.far:
        return
    aperture(
        f.plate,
        f.glow,
        root + Z * side * w * 0.716,
        X * l * 0.409 * side,
        Y * h * 0.382,
        w * 0.523,
        (f.dark, f.metal, f.alloy, f.trim, f.dark, f.ion, f.cabin),
        res=16,
        exp=0.489,
    )
    if f.size > 2600:
        airlock(f, root + Z * side * w * 0.716, X * l * 0.409 * side, Y * h * 0.382, w * 0.523)
    for a in (0.0, pi):
        case.patch(
            f.ribs,
            f.base,
            0.04,
            0.966,
            a - 0.936,
            a + 0.956,
            6,
            6,
            1.18,
            0.91,
            0.034,
            taper=0.028,
            arch=0.026,
        )


def square_to_chine(batch, col, center, size, axis):
    """Cut broad utility castings on two axes, leaving small rivets alone."""
    rank = sorted(range(3), key=lambda k: abs(size[k]), reverse=True)
    k, j, i = rank
    if abs(size[k]) < 0.345 or abs(size[j]) < 0.134 or abs(size[i]) < 0.045:
        return False
    p = V(center)
    a, b, c = [axis[t] * (abs(size[t]) * 0.5) for t in (k, j, i)]
    # Chamfer depths are in section units, independent on both shoulders.
    corners = [
        (-1, -0.46),
        (-0.714, -1),
        (0.54, -1),
        (0.962, -0.616),
        (1.0, 0.134),
        (0.646, 0.889),
        (-0.419, 1),
        (-0.876, 0.719),
    ]
    pts = []
    for u, r in ((-1, 0.715), (-0.83, 1.0), (0.696, 0.987), (1, 0.582)):
        pts.extend(p + a * u + (b * x + c * y) * r for x, y in corners)
    quads = [
        (i + l, i + (l + 1) % 8, i + 8 + (l + 1) % 8, i + 8 + l)
        for i in range(0, 24, 8)
        for l in range(8)
    ]
    faces = [tuple(range(7, -1, -1)), tuple(range(24, 32)), *quads]
    if b.cross(c).dot(a) < 0:
        faces = [face[::-1] for face in faces]
    batch.shape(pts, faces, col)
    return True
