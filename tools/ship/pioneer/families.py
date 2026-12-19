"""Role-specific pressure vessels. Port and starboard in ±Z, bow in +X.

Frames, apertures, flight decks and engines are constructed together here,
before the yard fits the equipment that is common to a class. Both the dock
mesh and the tactical mesh use the same sections and mounting stations.
"""

from math import sin, cos, pi, tau
from streamform import V, X, Y, Z, loft, Skin, tube, halo, aperture
from lantern import mast, pressure_race
from sections import cluster, glow_arc


def afterbody(f, w, h, stern=-4.12, waist=0.74):
    """Four drive layouts, with their actual emission planes."""
    k = f.school
    f.skin(
        [
            (stern - 0.25, -0.031, 0, 0.624 * h, 0.729 * w),
            (stern + 0.358, 0, 0, h * (0.932, 0.776, 0.897, 0.889)[k], w * (0.89, 1.0, 0.94, 0.942)[k]),
            (-2.679, 0.109 * h, 0, (1.047, 0.819, 0.925, 0.837)[k] * h, 1.074 * w),
            (-1.01, 0.06 * h, 0, 0.773 * h, 0.834 * w),
            (0.126, -0.068, 0, 0.578 * h, 0.646 * w),
            (waist, 0.033, 0, 0.436 * h, 0.44 * w),
        ],
        f.base,
        (1,),
        1.17,
    )
    if k == 0:
        if f.big:
            cluster(f, -4.962, 0.0, 0, 0.69 * w, 5, 0.244 * w)
        else:
            f.thrust(-4.936, 0, 0, 0.62 * w)
        f.deck(-2.316, 0.997 * h, 0, 0.344 + 0.146 * f.big, 4)
    elif k == 1:
        for j in (-1, 1):
            f.thrust(-4.79, 0.307 * h * j, 0, 0.323 * w)
            f.truss((-3.719, 0.504 * h, 0.534 * w * j), (0.128, 0.279 * h, 0.487 * w * j), 0.248 * w, 7)
        f.deck(-2.32, 0.657 * h, 0.056, 0.431, 4)
    elif k == 2:
        f.thrust(-4.976, 0.021, 0, 0.548 * w)
        f.fin((-2.253, 0.671 * h, 0), (-3.988, 1.579 * h, 0), 1.834, 0.198, 0.239, f.trim)
        f.deck(-1.239, 0.711 * h, 0, 0.354, 3)
    else:
        for j in (-1, 1):
            f.thrust(-4.79, 0.214 * h, j * 0.289 * w, 0.265 * w)
        f.thrust(-4.985, -0.319 * h, 0, 0.367 * w)
        f.deck(-2.323, 0.746 * h, -0.291 * w, 0.411, 5)
    for s in (-1, 1):
        y = (0.082, -0.085, 0.096, -0.193)[k] * h
        d = (0.774, 0.945, 0.918, 0.884)[k] * s * w
        x = (-2.878, -3.009, -2.473, -2.755 + 0.298 * s)[k]
        l = (2.641, 2.434, 3.177, 2.775)[k]
        r = (0.309, 0.423, 0.368, 0.345)[k] * w
        f.pod(
            x,
            y,
            d,
            l,
            r * 1.226,
            r * 1.258,
            f.trim if s > 0 or k != 3 else f.alloy,
            k,
            0.681,
            True,
            (0.125, 0.008, -0.276, 0.061)[k],
            0.163 * w * s,
        )
        f.thrust(x - l * 0.5 - 0.326, y, d, r)
        if k == 2:
            f.fin((x, y, d), (x - 1.06, y + 0.726 * h, d + s * 0.903 * w), 1.987, 0.048, 0.173, f.base)
        if k == 3 and s < 0:
            f.fin((x, y, d), (x - 0.216, 1.423 * h, d - 0.184), 2.147, 0.437, 0.229, f.trim)
    if f.big and not f.far:
        mast(f, (-2.514, h * 0.88, 0.033), 0.457)


def cheek(f, skin, paint, span=1, crest=0.03):
    """Armour following one of the secondary flight surfaces."""
    skin.body(f.ribs, f.metal, 8 if f.far else 19, 8 if f.far else 16)
    lanes = 3 if f.far else 5
    inc = tau / lanes
    for j in range(lanes):
        a = (j - 0.42) * inc
        col = paint if j < lanes * 0.52 else (f.alloy if j < lanes - 1 else f.trim)
        skin.patch(
            f.plate,
            col,
            0.027,
            0.975,
            a,
            a + inc * 0.946,
            9 if f.far else 18,
            3 if f.far else 5,
            1.106,
            0.94,
            0 if f.far else 0.023,
            skew=crest * (1 if j % 2 else -1),
            taper=0.069,
            rise=0.043,
        )
    if f.far:
        return
    skin.patch(f.bits, f.edge, 0.053, 0.934, 0.699, 0.754, 21, 1, 1.178, 0.997, 0.01)
    skin.patch(f.glow, f.ion, 0.161, 0.861, 0.811, 0.85, 22, 1, 1.175, None, 0)
    if span >= 2:
        pressure_race(f, skin, 0.149, 0.638, 1.493, 0.225, 1.193, 9)
    else:
        for j in range(6):
            a = 0.298 + 0.066 * j
            skin.patch(
                f.bits,
                f.alloy if j != 1 else f.badge,
                a,
                a + 0.056,
                1.02,
                1.943,
                3,
                4,
                1.166,
                1.04,
                0.065,
                skew=0.053,
            )


def bores(f, p, u, v, depth):
    # Leading magnetic rings are independent of dynamic weapon hardpoints.
    if f.far:
        return
    aperture(
        f.bits,
        f.glow,
        p,
        u,
        v,
        depth,
        (f.dark, f.metal, f.alloy, f.trim, f.dark, f.ion, f.cabin),
        res=20,
        exp=(0.86, 0.574, 0.961, 0.541)[f.school],
    )


def cleft(f, w, h, L, a):
    """Twin cantilevers around a working channel, open from above and below."""
    k = f.school
    sweep = (0.412, -0.32, 0.28, -0.236)[k]
    speed = f.line in ('KR', 'BA')
    width = {'KR': 1.02, 'FB': 1.199, 'ID': 1.013, 'BA': 0.887, 'BL': 1.626, 'XD': 1.827}[f.line]
    afterbody(f, w, h, waist=0.868)
    f.skin(
        [
            (-2.42, -0.081, 0, 0.366 * h, 0.646 * w),
            (-1.36, -0.134, 0, 0.716 * h, 0.839 * w),
            (-0.03, -0.165, 0, 0.531 * h, 0.801 * w),
            (1.77, -0.152, 0, 0.251 * h, 0.329 * w),
            (2.39, -0.054, 0, 0.073, 0.107),
        ],
        f.alloy,
        (2,),
        0.851,
    )
    for s in (-1, 1):
        rise = (0.19 if speed else 0.34) + sweep
        run = L + 0.114 + (0.613 * s if k == 3 else 0.0)
        reach = width * (0.819, 1.0, 1.144, 0.939)[k]
        fork = loft(
            [
                (-1.997, 0.134, 0.622 * w, 0.339 * h, 0.401 * w),
                (-0.958, 0.066, 0.887 * w, 0.417 * h, 0.537 * w),
                (0.793, 0.098, reach, 0.521 * h, 0.572 * w),
                (2.287, 0.201 + rise * 0.31, reach * 1.11, 0.566 * h, 0.447 * w),
                (0.82 * run, 0.184 + rise * 0.62, reach * 0.891, 0.34 * h, 0.302 * w),
                (run - 0.291, 0.22 + rise, reach * 0.743, 0.259 * h, 0.22 * w),
                (run, 0.24 + rise, reach * 0.736, 0.175 * h, 0.159 * w),
            ],
            (0.844, 0.634, 0.95, 0.63)[k],
            axes=(X, Y, s * Z),
            camber=(0.151, 0.022, -0.16, 0.013)[k],
        )
        cheek(f, fork, f.base, 2 if f.big else 1)
        bores(f, fork.frame(1)[0] + X * 0.021, Y * (0.162 * h), Z * (0.146 * w), 0.219)
        if f.line in ('BL', 'XD', 'FB'):
            f.fin(
                (1.772, 0.28, reach * s),
                (2.83, 1.059 + (k == 1) * 0.32, (reach + 0.741) * s),
                2.423,
                0.264,
                0.249,
                f.trim,
            )
        if k == 1 or f.line == 'XD':
            f.truss(
                (0.187, 0.148, reach * s), (run - 0.933, 0.269 + rise * 0.77, reach * 0.992 * s), 0.268, 9
            )
        if f.line == 'KR' and k != 3:
            f.fin((-0.89, 0.198, 0.56 * s), (-2.81, 1.436, 1.279 * s), 1.797, 0.087, 0.149, f.base)
        if f.line == 'ID':
            f.fin((0.197, -0.134, 0.88 * s), (1.158, -1.044, 1.987 * s), 2.998, 0.193, 0.165, f.trim)


def rostrum(f, w, h, L, a):
    """Vertical armoured prow and needle bow counterbalanced by a narrow waist."""
    k = f.school
    height = {'DS': 1.372, 'BC': 1.82, 'BS': 2.447, 'BH': 2.242, 'ND': 2.326, 'DN': 1.824}[f.line]
    afterbody(f, w, h)
    f.skin(
        [
            (-2.36, 0.031, 0, 0.679 * h, 0.629 * w),
            (-0.72, 0.036, 0, 0.834 * h, 0.786 * w),
            (0.463, 0.073, 0, 0.579 * h, 0.563 * w),
            (1.912, -0.084, 0, 1.088 * h, 0.849 * w),
            (3.21, -0.028, 0, 1.131 * h, 0.934 * w),
            (L - 0.442, 0.031, 0, 0.688 * h, 0.653 * w),
            (L, 0.149, 0, 0.217 * h, 0.189 * w),
        ],
        f.base,
        (2, 4),
        1.19,
    )
    # Load-bearing vertical foil. Its cross section is a wedge, not a plate.
    back = (1.683, -0.612, 1.294, -0.13)[k]
    droop = 1.05 if f.line in ('BH', 'BC', 'ND') else 0.71
    peak = height * (1.15, 0.963, 0.91, 1.033)[k]
    root = 2.614 if f.line != 'DN' else 1.913
    vane = loft(
        [
            (-height * droop, root - 1.223, 0.016, 0.074, 0.027),
            (-height * droop * 0.692, root - 0.463, 0.014, 0.583, 0.164),
            (-0.316 * height, root - 0.077, 0, 1.356, 0.543),
            (0.076, root, 0, 1.78, 0.787),
            (0.378 * peak, root - 0.051, 0.051, 1.672, 0.663),
            (0.711 * peak, root - 0.19 * back, 0.193 * (k == 3), 0.876, 0.394),
            (0.937 * peak, root - 0.822 * back, 0.263 * (k == 3), 0.277, 0.122),
            (peak, root - back, 0.279 * (k == 3), 0.063, 0.041),
        ],
        (0.886, 0.676, 0.965, 0.644)[k],
        axes=(Y, X, Z),
        camber=0.214,
    )
    cheek(f, vane, f.trim if k != 2 else f.base, 2 if f.big else 1)
    if not f.far:
        mast(f, (root - 0.118 * back, 0.703 * peak, 0.123 * (k == 3)), 0.251)
        for side in (-1, 1):
            for j in range(4):
                low = 0.601 + 0.052 * j
                at = side * 1.066
                vane.patch(
                    f.bits,
                    f.dark,
                    low,
                    low + 0.034,
                    at - 0.521,
                    at + 0.546,
                    3,
                    5,
                    1.224,
                    1.042,
                    0.031,
                    skew=-side * 0.044,
                )
                vane.patch(
                    f.glow,
                    f.cabin if j else f.ion,
                    low + 0.016,
                    low + 0.024,
                    at - 0.45,
                    at + 0.531,
                    3,
                    6,
                    1.229,
                    None,
                    0,
                    skew=-side * 0.043,
                )
    for s in (-1, 1):
        if k == 0:
            f.fin(
                (-0.73, 0.139, w * 0.56 * s),
                (-2.667, h * 1.893, 1.763 * w * s),
                3.177,
                0.151,
                0.256,
                f.trim,
            )
        if k == 1:
            for j in range(3):
                f.fin(
                    (-0.73 + j * 0.723, -0.314, 0.602 * w * s),
                    (-1.186 + j * 0.866, -1.594, 1.73 * w * s),
                    0.774,
                    0.32,
                    0.189,
                    f.alloy if j == 1 else f.base,
                )
        if k == 2:
            f.fin((1.646, 0.433, w * 0.48 * s), (0.42, 1.388, w * s * 2.18), 3.681, 0.29, 0.317, f.base)
        if k == 3:
            f.pod(
                0.947, -0.26, 0.956 * w * s, 3.72, 0.41, 0.37, f.alloy, 1, 0.823, True, -0.316, 0.279 * s
            )
            if s > 0:
                f.fin((2.048, 0.668, 0.18), (0.494, 1.864, 0.879), 2.819, 0.65, 0.212, f.trim)
        if f.line in ('BC', 'ND', 'BS'):
            f.fin((-1.462, 0.038, 0.719 * w * s), (-2.636, -0.86, 2.07 * s), 2.78, 0.57, 0.29, f.base)
    if f.line == 'BH':
        glow_arc(f, 1.38, 1.67, 0.33, -2.449, 4.898)
    if f.line == 'ND':
        f.deck(2.388, 1.182, 0, 0.536, 4)
        f.deck(-0.991, 0.72, 0, 0.382, 3)


def falcon(f, w, h, L, a):
    """Deep trailing notch, low head and an uninterrupted high shoulder."""
    k = f.school
    afterbody(f, w, h)
    prow = 0.872 if f.line in ('HX', 'BO', 'CC') else 1.167
    f.skin(
        [
            (-3.906, 0.098, 0, 0.731 * h, 0.643 * w),
            (-1.987, 0.345, 0, 0.801 * h, 0.759 * w),
            (-0.365, 0.236, 0, 0.861 * h, 0.931 * w),
            (1.066, 0.425, 0, 0.567 * h, 0.788 * w),
            (2.818, 0.358 - prow * 0.413, 0, 0.476 * h, 0.684 * w),
            (L - 0.364, -prow * 0.639, 0, 0.537 * h, 0.486 * w),
            (L, -prow * 0.876, 0, 0.157, 0.251),
        ],
        f.trim if k in (1, 3) else f.base,
        (3, 5),
        1.12,
    )
    for s in (-1, 1):
        # A canted wing curls back on itself. Its taper and shoulder gap
        # are specific to each yard and readable even in the proxy mesh.
        wing = {'IN': 2.21, 'HX': 2.664, 'BO': 2.798, 'CA': 2.352, 'CC': 2.843, 'NV': 2.898}[f.line]
        span = wing * (1.0, 0.861, 1.087, 0.936)[k]
        backward = (2.621, 1.338, 3.031, 2.163)[k]
        kick = (1.053, 1.451, 0.556, 1.238 * s)[k]
        root = 0.437 if f.line in ('IN', 'CA', 'CC') else 1.377
        limb = loft(
            [
                (0.124, root + 0.189, 0.089, 2.276, 0.446 * h),
                (0.38, root + 0.101, 0.266, 1.763, 0.503 * h),
                (0.561, root - 0.413, 0.33, 1.451, 0.323 * h),
                (0.74, root - 0.437 * backward, 0.352 + 0.268 * kick, 0.877, 0.218 * h),
                (0.923, root - 0.849 * backward, 0.113 + 0.728 * kick, 0.414, 0.096 * h),
                (1.0, root - backward, kick, 0.092, 0.048 * h),
            ],
            (0.887, 0.596, 0.994, 0.693)[k],
            axes=(Z * span * s, X, Y),
            camber=0.191,
        )
        cheek(f, limb, f.base)
        f.pod(2.882, -0.319, 0.519 * s, 3.557, 0.234, 0.218, f.trim, k, 0.69, False, -0.536, -0.286 * s)
        if k in (1, 3) or f.line == 'NV':
            f.fin((0.341, 0.146, 0.722 * s), (-1.71, -1.157, 1.545 * s), 2.003, 0.364, 0.196, f.alloy)
        if f.line == 'BO':
            f.fin((-2.331, 0.349, 0.265 * s), (-3.79, 1.39, 1.561 * s), 2.334, 0.125, 0.177, f.trim)


def observatory(f, w, h, L, a):
    """Off-axis command crescent around a large, visibly open survey well."""
    k = f.school
    afterbody(f, w, h)
    f.pod(3.617, -0.256, 0, 2.828, h * 0.758, w * 0.728, f.base, k, 1.073, True, 0.183)
    f.pod(-0.226, -0.453, 0, 4.661, h * 0.378, w * 0.47, f.alloy, k, 0.79, False, -0.037)
    for s in (-1, 1):
        bias = 0.201 if k != 3 or s > 0 else -0.499
        extent = 1.126 if f.line == 'PF' else 1.43
        c = extent * (0.891, 1.073, 1.164, 0.967)[k]
        f.skin(
            [
                (-3.019, 0.071, 0.533 * w * s, 0.429 * h, 0.41 * w),
                (-1.143, 0.133, 1.024 * w * s, 0.371 * h, 0.443 * w),
                (0.668, 0.127 + bias, c * s, 0.316 * h, 0.291 * w),
                (1.811, 0.22 + bias, c * s, 0.361 * h, 0.237 * w),
                (3.224, 0.104, 0.623 * w * s, 0.463 * h, 0.307 * w),
                (4.247, 0.021, 0.133 * s, 0.197 * h, 0.226 * w),
            ],
            f.trim if s < 0 else f.base,
            (1, 3),
            0.914,
        )
        if f.line == 'RE':
            f.fin((2.651, 0.158, 0.786 * s), (1.073, 2.073, 1.338 * s), 2.125, 0.158, 0.177, f.trim)
        if f.line == 'LL':
            f.fin((-1.22, 0.391, 0.501 * s), (-2.91, 1.612, 1.18 * s), 1.715, 0.146, 0.26, f.trim)
        f.beam((1.736, 0.42 * h, 0.944 * s), (1.651, 1.18 * h, 0.064 * s), 0.113)
        f.beacon((1.519, 0.32 * h, 0.516 * s), (1.631, 0.983 * h, 0.048 * s), 0.021)
    if f.line in ('FA', 'IC'):
        f.torus(-0.968, 0.337, 0, 1.633, 0.337, 2, 28, f.base)
        f.deck(-0.326, 1.303, 0.164, 0.546, 5)


def ramjet(f, w, h, L, a):
    """A shallow, broad, blended delta with flared trailing-edge lobes."""
    k = f.school
    afterbody(f, w, h)
    f.skin(
        [
            (-3.341, 0.047, 0, 0.551 * h, 0.612 * w),
            (-1.786, 0.15, 0, 0.738 * h, 1.148 * w),
            (-0.913, 0.138, 0, 0.613 * h, 1.751 * w),
            (1.571, 0.06, 0, 0.46 * h, 1.234 * w),
            (3.117, -0.174, 0, 0.304 * h, 0.811 * w),
            (L, -0.148, 0, 0.103, 0.121),
        ],
        f.base,
        (1, 3),
        1.029,
    )
    for s in (-1, 1):
        maximum = {'WF': 3.169, 'MR': 2.677, 'LC': 2.354, 'CD': 1.942, 'MX': 2.216, 'BN': 2.741}[f.line]
        span = maximum * (1.0, 0.897, 1.05, 0.913)[k]
        length = (2.157, 1.792, 2.467, 1.74)[k]
        sweep = s * 0.61 if k == 3 else 0.244 * k
        edge = loft(
            [
                (0.08, 0.54, 0.018, 3.844, 0.474),
                (0.363, 0.228, 0.17, 3.23, 0.449),
                (0.576, -0.223, 0.293, 2.493, 0.303),
                (0.783, -1.213, 0.243 + sweep, 0.372 * length, 0.166),
                (0.921, -1.766, 0.149 + sweep, 0.232 * length, 0.083),
                (1.0, -1.901 - 0.469 * length, -0.061 + sweep, 0.091, 0.033),
            ],
            (0.936, 0.574, 0.979, 0.598)[k],
            axes=(Z * span * s, X, Y),
            camber=0.106,
        )
        cheek(f, edge, f.trim if k == 2 else f.base, 1)
        if f.line != 'WF':
            f.fin(
                (-1.07, 0.123, 0.712 * s),
                (-2.367, 1.689 - 0.253 * k, 1.045 * s),
                2.781,
                0.423,
                0.163,
                f.base,
            )
        if k == 1:
            f.pod(
                -1.059, 0.384, 1.168 * s, 4.037, 0.382, 0.311, f.trim, 1, 0.716, False, -0.18, -0.467 * s
            )
            f.thrust(-3.417, 0.401, 1.174 * s, 0.283)
        if f.line == 'LC':
            f.fin((0.369, 0.38, 0.671 * s), (1.63, 1.691, 1.113 * s), 2.883, 0.218, 0.205, f.trim)


def pressure_vessel(f, w, h, L, a):
    # A class selects a construction drawing; the owner's yard then
    # determines the section shapes, drive layout and command position.
    for lines, draw in (
        (('KR', 'FB', 'ID', 'BA', 'BL', 'XD'), cleft),
        (('DS', 'BC', 'BS', 'BH', 'ND', 'DN'), rostrum),
        (('IN', 'HX', 'BO', 'CA', 'CC', 'NV'), falcon),
        (('PF', 'RE', 'LL', 'FA', 'IC'), observatory),
        (('WF', 'MR', 'LC', 'CD', 'MX', 'BN'), ramjet),
    ):
        if f.line in lines:
            draw(f, w, h, L, a)
            return True
    return False
