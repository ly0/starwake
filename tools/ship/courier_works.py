"""Detachable fairings for the survey cutter. Kept separate from the pressure hull.

All sections are in flight axes. The inner nacelle and its radiators, red fit
bands, nav lamps, sensor stems and drive registers belong to the JS underframe.
No second, out of sync set of exhaust anchors is hidden in this layer.
"""

from math import pi
from streamform import loft, tube, X, Y, Z

slate, gunmetal, blue, anodized = 0x1D2B39, 0x344652, 0x17435F, 0x6B8695
linen, ceramic, chalk, honey = 0xC2CFD2, 0xE3E4DD, 0xF7F2DD, 0xCF944E
lamp, glass, heat, orange = 0xB6F4FF, 0x0B1F31, 0xFFA233, 0xF25E17


def swifts(plates, lights):
    plates.faired = True
    for s in (-1, 1):

        def long(points, e=0.89, camber=0):
            return loft(points, e, axes=(X, Y, Z * s), camber=camber)

        # A scarf joint runs from the shoulder over the engine. The hollow in
        # the cowl leaves the ribbed radiator and register lights exposed.
        fair = long(
            [
                (-4.45, 0.14, 1.34, 0.43, 0.36),
                (-4.05, 0.13, 1.34, 0.585, 0.55),
                (-3.39, 0.12, 1.37, 0.675, 0.69),
                (-2.44, 0.17, 1.37, 0.66, 0.735),
                (-1.27, 0.19, 1.32, 0.559, 0.72),
                (-0.32, 0.18, 1.20, 0.45, 0.626),
                (0.59, 0.114, 0.986, 0.41, 0.468),
                (1.52, 0.071, 0.812, 0.289, 0.311),
                (2.53, 0.038, 0.649, 0.073, 0.084),
            ],
            0.82,
        )
        fair.patch(plates, slate, 0.007, 0.989, -0.46, 1.655, 44, 14, 0.989, 0.69, edge=0.009)
        for lo, hi, col in [
            (0.02, 0.14, linen),
            (0.146, 0.203, gunmetal),
            (0.21, 0.375, ceramic),
            (0.38, 0.554, linen),
            (0.559, 0.694, ceramic),
            (0.699, 0.953, linen),
        ]:
            fair.patch(plates, col, lo, hi, -0.444, 0.72, 9, 9, 1.024, 0.976, edge=0.01, skew=0.036)
            fair.patch(plates, anodized, lo, hi, 0.731, 0.802, 9, 2, 1.026, 0.975, skew=0.036)
        for lo, hi, col in [
            (0.03, 0.145, gunmetal),
            (0.149, 0.21, chalk),
            (0.214, 0.289, slate),
            (0.295, 0.465, ceramic),
            (0.469, 0.602, linen),
            (0.606, 0.924, chalk),
        ]:
            fair.patch(
                plates,
                col,
                lo,
                hi,
                0.855,
                1.434,
                10,
                6,
                1.055,
                0.961,
                skew=-0.053,
                edge=0.022,
                taper=0.21,
                rise=0.041,
            )
        for i in range(6):
            t = 0.222 + i * 0.011
            fair.patch(plates, anodized, t, t + 0.006, 0.89, 1.325, 2, 4, 1.06, 0.964, skew=-0.053)
        fair.patch(plates, glass, 0.258, 0.86, 1.482, 1.66, 25, 3, 1.013, 0.962)
        for i in range(22):
            if i in (4, 10, 13, 18):
                continue
            t = 0.287 + i * 0.025
            fair.patch(
                lights,
                heat if i in (3, 11) else lamp,
                t,
                t + 0.013,
                1.529,
                1.566,
                2,
                2,
                1.018,
                None,
                edge=0,
            )
        # A swept ram vane with negative space under its tip, bonded into the
        # shoulder rather than intersecting the two small steering vanes.
        vane = loft(
            [
                (1.54, -1.17, 0.193, 1.734, 0.41),
                (1.87, -1.652, 0.181, 1.409, 0.306),
                (2.15, -2.02, 0.137, 1.059, 0.192),
                (2.427, -2.557, 0.079, 0.79, 0.124),
                (2.712, -3.241, 0.078, 0.501, 0.084),
                (2.948, -3.983, 0.211, 0.233, 0.045),
                (3.019, -4.402, 0.274, 0.041, 0.014),
            ],
            0.83,
            axes=(Z * s, X, Y),
            camber=0.08,
        )
        vane.body(plates, slate, 36, 24)
        for k, (lo, hi, paint) in enumerate(
            [
                (0.186, 0.482, linen),
                (0.49, 0.721, ceramic),
                (0.728, 0.819, orange),
                (0.828, 0.976, anodized),
            ]
        ):
            for j in (-1, 1):
                a, b = (-2.709, 0.054) if j < 0 else (0.086, 2.711)
                vane.patch(
                    plates,
                    paint,
                    lo,
                    hi,
                    a,
                    b,
                    10,
                    14,
                    1.071,
                    0.96,
                    skew=j * 0.042,
                    edge=0.012,
                    arch=0.018,
                    rise=0.041,
                )
        tube(plates, honey, lambda t: vane.point(0.279 + t * 0.616, 0.074, 1.09), 0.012, 25, 7)
        tube(
            lights,
            heat if s > 0 else lamp,
            lambda t: vane.point(0.951 + 0.038 * t, 0.12, 1.09),
            0.013,
            9,
            6,
        )
        # The upper split nose is held by two spars that leave a real slot
        # for the forward telescope. Their backs continue into the conning deck.
        nose = long(
            [
                (-1.48, 0.542, 0.389, 0.206, 0.219),
                (-0.57, 0.497, 0.469, 0.378, 0.412),
                (0.631, 0.397, 0.545, 0.428, 0.427),
                (1.48, 0.334, 0.531, 0.406, 0.396),
                (2.47, 0.244, 0.463, 0.298, 0.31),
                (3.62, 0.156, 0.394, 0.231, 0.27),
                (4.201, 0.137, 0.387, 0.207, 0.233),
                (4.81, 0.083, 0.36, 0.172, 0.145),
                (5.13, -0.014, 0.281, 0.061, 0.065),
                (5.169, -0.028, 0.263, 0.012, 0.037),
            ],
            0.84,
        )
        nose.patch(plates, gunmetal, 0.015, 0.996, -0.924, 1.719, 44, 16, 1.015, 0.699, edge=0.006)
        for j, (lo, hi, color) in enumerate(
            [
                (0.04, 0.228, linen),
                (0.235, 0.471, ceramic),
                (0.476, 0.612, linen),
                (0.668, 0.835, chalk),
                (0.843, 0.978, ceramic),
            ]
        ):
            nose.patch(
                plates,
                color,
                lo,
                hi,
                -0.831,
                0.859,
                11,
                10,
                1.061,
                0.975,
                skew=0.038,
                edge=0.017,
                rise=0.029,
            )
            nose.patch(
                plates, anodized, lo + 0.028, hi, 0.901, 1.49, 9, 5, 1.068, 0.969, skew=-0.02, edge=0.02
            )
        nose.patch(plates, blue, 0.36, 0.974, 1.516, 1.69, 30, 3, 1.026, 0.981)
        for i in range(12):
            t = 0.509 + i * 0.033
            nose.patch(
                lights, lamp if i != 5 else heat, t, t + 0.019, 1.561, 1.612, 3, 1, 1.036, None, edge=0
            )
        # Counterweight and narrow white lower edge form a shallow S in profile.
        keel = long(
            [
                (-2.249, -0.219, 0.719, 0.208, 0.318),
                (-1.693, -0.492, 0.89, 0.323, 0.41),
                (-0.613, -0.539, 0.919, 0.309, 0.466),
                (0.312, -0.405, 0.84, 0.263, 0.384),
                (1.254, -0.279, 0.68, 0.18, 0.301),
                (2.49, -0.224, 0.551, 0.183, 0.194),
                (3.951, -0.199, 0.407, 0.126, 0.139),
                (4.964, -0.129, 0.313, 0.027, 0.061),
            ],
            0.87,
        )
        keel.body(plates, gunmetal, 36, 16)
        for lo, hi, col in [
            (0.102, 0.225, anodized),
            (0.23, 0.452, linen),
            (0.46, 0.765, ceramic),
            (0.772, 0.95, linen),
        ]:
            keel.patch(
                plates, col, lo, hi, 1.571, 3.86, 12, 10, 1.069, 0.977, edge=0.02, skew=0.071, rise=0.074
            )
            keel.patch(plates, honey, lo, hi, 1.436, 1.547, 10, 2, 1.043, 0.967, edge=0.017)
