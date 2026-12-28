"""Fittings for the survey hangar. Dimensions in metres, +Y up, -X out.

blender --background --factory-startup --python tools/ship/freightbay.py
Append -- FILE.blend to inspect the installed stationary and moving pieces.
"""

import math
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as c
from castings import X, Y, Z, Vector, bpy, plate, rail, pipe, signs

ink, rubber, gun, grey = 0x141A20, 0x222830, 0x374552, 0x657178
alloy, nickel, chalk = 0x9CA59E, 0xD1CBC0, 0xE8DDC4
wire, zinc, safety, paint = 0x9D673C, 0x736454, 0xE29F39, 0xBE5428
signal, ember, cool = 0xB83923, 0xFFA73C, 0x99DDF1
blue, red = 0x344F59, 0x7B3730


def face(x, y, z, depth, h, w, color, nick=0, mode=0):
    """Octagonal outline on the cargo-facing end of a part."""
    if not nick:
        return plate(x, y, z, depth, h, w, color, mode=mode)
    a, b = w / 2, h / 2
    m = min(nick, a * 0.88, b * 0.88)
    shape = [
        (-a + m, -b),
        (a - m, -b),
        (a, -b + m),
        (a, b - m),
        (a - m, b),
        (-a + m, b),
        (-a, b - m),
        (-a, -b + m),
    ]
    points = [(u, y + j, z + i) for u in (x - depth / 2, x + depth / 2) for i, j in shape]
    walls = [[i + 8, (i + 1) % 8 + 8, (i + 1) % 8, i] for i in range(8)]
    c.skin(points, [list(range(8)), list(range(15, 7, -1)), *walls], color, mode=mode)


def stripes(x, y, z, h, pitch, count, lean, color=safety):
    """Paint on the outward side only."""
    for j in range(count):
        a = z + (j - 0.5 * (count - 1)) * pitch
        points = [
            (x, y + v * h, a + pitch * (u + v * lean))
            for u, v in ((-0.24, -0.5), (0.24, -0.5), (0.24, 0.5), (-0.24, 0.5))
        ]
        c.skin(points, [[0, 1, 2, 3]], color)


def stencil(label, x, y, z, size, color):
    # Single-sided stencils on flat stock. One quad per printed stroke.
    strokes = {
        "0": "abcedf",
        "1": "bc",
        "2": "abged",
        "3": "abcgd",
        "4": "fgbc",
        "5": "afgcd",
        "6": "afgecd",
        "7": "abc",
        "8": "abcdefg",
        "9": "abfgcd",
        "A": "abcefg",
        "C": "afed",
        "E": "afged",
        "F": "afge",
        "H": "bcefg",
        "-": "g",
    }
    paths = {
        "a": (0, 0.458, 0.44, 0.084),
        "b": (0.219, 0.235, 0.086, 0.393),
        "c": (0.219, -0.235, 0.086, 0.393),
        "d": (0, -0.458, 0.44, 0.084),
        "e": (-0.219, -0.235, 0.086, 0.393),
        "f": (-0.219, 0.235, 0.086, 0.393),
        "g": (0, 0, 0.415, 0.083),
    }
    for n, ch in enumerate(label):
        center = (n - (len(label) - 1) / 2) * 0.685 * size
        for k in strokes[ch]:
            u, v, w, h = paths[k]
            points = [
                (x, y + size * (v + h * sy * 0.5), z + center + size * (u + w * sx * 0.5))
                for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))
            ]
            c.skin(points, [[0, 1, 2, 3]], color)


def fastener(x, y, z, r=0.028, col=alloy):
    rail((x, y, z), (x - 0.025, y, z), r * 2, col, n=6)


def lockset():
    """One end frame. The carrier supplies its enamel and serial."""
    # 2.24 by 2.15 m box end at x=0. Corners and twist locks protrude
    # 8.1 cm beyond the blue load wall. Retain the original sill and posts.
    face(-0.046, 1.115, 0, 0.046, 2.07, 1.98, ink, 0.075)
    for s in signs:
        z = s * 0.489
        face(-0.073, 1.116, z, 0.058, 1.97, 0.946, grey, 0.056)
        face(-0.105, 1.118, z, 0.039, 1.898, 0.872, blue, 0.062, 1)
        # Recessed pressing and the seal between the two doors.
        for y, h in ((0.617, 0.697), (1.431, 0.695)):
            face(-0.128, y, z, 0.018, h, 0.742, ink, 0.075)
            face(-0.141, y - 0.014, z, 0.021, h - 0.062, 0.681, gun, 0.058, 1)
        face(-0.151, 1.119, 0.049 * s, 0.039, 1.91, 0.031, nickel)
        # Zinc lock rod, bearing straps, rotating handle and fastener.
        a = z - s * 0.17
        rail((-0.182, 0.115, a), (-0.182, 2.095, a), 0.055, alloy, n=8)
        for y in (0.185, 0.925, 1.832, 2.046):
            face(-0.167, y, a, 0.076, 0.092, 0.231, gun, 0.02)
            face(-0.204, y, a, 0.043, 0.127, 0.087, nickel)
        for y in (0.26, 1.115, 1.955):
            face(-0.107, y, s * 0.901, 0.117, 0.136, 0.346, gun, 0.034)
            face(-0.167, y, s * 0.892, 0.022, 0.082, 0.269, alloy, 0.017)
            plate(-0.156, y, s * 1.012, 0.102, 0.191, 0.089, grey)
        face(-0.204, 0.796, a, 0.084, 0.098, 0.091, wire)
        rail((-0.23, 0.804, a), (-0.248, 0.674, a + s * 0.349), 0.051, nickel, 0.031)
        face(-0.248, 0.683, a + s * 0.323, 0.052, 0.131, 0.09, grey, 0.012)
        face(-0.274, 0.665, a + s * 0.327, 0.031, 0.074, 0.055, paint)
        for y in (0.183, 1.974):
            face(-0.094, y, s * 1.079, 0.071, 0.193, 0.186, alloy, 0.025)
            face(-0.138, y, s * 1.079, 0.019, 0.068, 0.102, ink, 0.025)
        # Feet bridge the small gap to the floor and stacked units.
        face(0.063, 0.018, s * 0.857, 0.395, 0.105, 0.256, gun, 0.021)
        face(-0.114, 0.079, s * 0.496, 0.118, 0.088, 0.736, gun)
    # Waybill wallet on the right, handling symbol on the left.
    face(-0.162, 1.431, 0.584, 0.032, 0.34, 0.337, ink, 0.022)
    face(-0.186, 1.431, 0.584, 0.018, 0.298, 0.296, chalk)
    for j, w in enumerate((0.224, 0.167, 0.106, 0.177, 0.224)):
        face(-0.198, 1.513 - j * 0.033, 0.476 + w / 2, 0.006, 0.011, w, grey)
    face(-0.201, 1.341, 0.569, 0.007, 0.034, 0.18, red)
    for z in (-0.659, -0.536):
        face(-0.173, 1.411, z, 0.025, 0.185, 0.039, alloy)
        rail((-0.18, 1.45, z - 0.043), (-0.18, 1.507, z), 0.033, nickel)
        rail((-0.18, 1.45, z + 0.043), (-0.18, 1.507, z), 0.033, nickel)
    face(-0.173, 1.318, -0.597, 0.028, 0.029, 0.227, nickel)
    c.finish("lockset")


def tyre(x, z, side):
    # Keep the existing coarse tyre for the long shot. Fit a real shoulder
    # around it. Its crown clears all twelve lugs and sinks into the apron.
    shape = (
        (0.577, 1.097),
        (0.604, 1.128),
        (0.605, 1.604),
        (0.593, 1.638),
        (0.542, 1.685),
        (0.457, 1.698),
        (0.371, 1.674),
        (0.311, 1.697),
        (0.282, 1.632),
        (0.371, 1.47),
    )
    verts, faces = [], []
    n = 32
    for j in range(n):
        a = (j + 0.5) * math.tau / n
        for r, t in shape:
            verts.append((x + r * math.cos(a), 0.92 + r * math.sin(a), z + side * t))
    for j in range(n):
        a, b = j * len(shape), ((j + 1) % n) * len(shape)
        for k in range(len(shape)):
            m = (k + 1) % len(shape)
            v = [a + k, b + k, b + m, a + m]
            faces.append(v if side > 0 else v[::-1])
    c.skin(verts, faces, 0x292D30)
    # Alternating blocks instead of one long radial extrusion.
    for j in range(24):
        a = j * math.tau / 24
        u, v = math.cos(a), math.sin(a)
        s = -1 if j % 2 else 1
        p = (x + 0.61 * u + 0.022 * v * s, 0.92 + 0.61 * v - 0.022 * u * s, z + side * 1.162)
        q = (x + 0.61 * u - 0.022 * v * s, 0.92 + 0.61 * v + 0.022 * u * s, z + side * 1.613)
        # Quadrilateral ribs with a sloping departure over the shoulder.
        verts = []
        for A, B, C in (p, q):
            for i, k in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                verts.append((A + 0.022 * i * u - 0.055 * k * v, B + 0.022 * i * v + 0.055 * k * u, C))
        faces = [[3, 2, 1, 0], [4, 5, 6, 7]]
        # The inner face is buried below the tyre crown.
        for i in range(3):
            m = i + 1
            faces.append([i, m, m + 4, i + 4])
        c.skin(verts, faces if side > 0 else [f[::-1] for f in faces], 0x303336)
    c.rim(x, 0.92, z + side * 1.705, 0.475, 0.024, 0.016, ink, n=28)
    c.rim(x, 0.92, z + side * 1.722, 0.343, 0.049, 0.035, grey, n=24)
    rail((x, 0.92, z + side * 1.725), (x, 0.92, z + side * 1.772), 0.291, wire, n=18)
    rail((x, 0.92, z + side * 1.772), (x, 0.92, z + side * 1.79), 0.167, gun, n=14)
    rail((x, 0.92, z + side * 1.79), (x, 0.92, z + side * 1.827), 0.104, alloy, n=6)


def flanks(z, s):
    # Cab door, access steps, handrail, mirror arm and end marker.
    q = z - 0.25
    mirror = q + s * 1.301
    face(-6.039, 2.386, mirror, 0.076, 0.307, 0.198, gun, 0.028)
    face(-6.085, 2.391, mirror, 0.032, 0.249, 0.136, grey, 0.018)
    face(-6.108, 2.367, mirror, 0.018, 0.06, 0.113, safety)
    pipe(
        [(-5.88, 2.125, q + s * 1.011), (-6.003, 2.146, mirror), (-6.01, 2.325, mirror)], 0.041, grey, 6
    )
    plate(-5.095, 2.169, q + s * 0.995, 1.322, 0.158, 0.073, gun, cut=0.027)
    plate(-4.374, 2.389, q + s * 0.97, 0.088, 0.558, 0.091, gun)
    plate(-4.613, 2.128, q + s * 1.048, 0.249, 0.048, 0.055, nickel)
    plate(-5.08, 2.694, q + s * 1.027, 1.626, 0.084, 0.134, rubber)
    for x in (-5.688, -4.437):
        plate(x, 2.163, q + s * 1.031, 0.058, 0.082, 0.029, alloy, cut=0.017)
    plate(-4.361, 1.367, z + s * 1.474, 0.946, 0.107, 0.367, gun, cut=0.024)
    for y in (1.433, 0.932):
        for i in range(7):
            plate(-4.345 + 0.13 * (i - 3), y, z + s * 1.49, 0.074, 0.047, 0.33, grey)
    for x in (-5.63, -3.06):
        plate(x, 1.531, z + s * 1.854, 1.192, 0.064, 0.025, grey)
        for j in signs:
            plate(
                x + 0.459 * j,
                1.534,
                z + s * 1.871,
                0.155,
                0.051,
                0.033,
                ember if j < 0 else red,
                cut=0.009,
                mode=2 if j < 0 else 0,
            )

    # Rubber edge and corner return below the mirror.
    plate(-5.463, 1.873, z + s * 1.242, 1.096, 0.117, 0.041, wire, cut=0.03)
    for k in range(6):
        plate(-5.861 + 0.152 * k, 1.874, z + s * 1.275, 0.091, 0.078, 0.033, gun, cut=0.014)


def tractor():
    # Recess the tow eye and the lower step between two sacrificial skids.
    z = -1.98
    face(-6.616, 0.718, z, 0.271, 0.423, 2.72, gun, 0.103)
    face(-6.767, 0.711, z, 0.053, 0.297, 2.553, ink, 0.053)
    face(-6.819, 0.707, z, 0.105, 0.231, 0.597, grey, 0.05)
    face(-6.892, 0.702, z, 0.133, 0.138, 0.291, ink, 0.034)
    rail((-6.929, 0.557, z), (-6.929, 0.864, z), 0.085, wire, n=8)
    # Recessed front grille, vertical ribs and an oil cooler below the hood.
    face(-6.602, 1.105, z, 0.11, 0.57, 1.417, ink, 0.072)
    for i in range(7):
        face(-6.663, 0.884 + 0.072 * i, z, 0.049, 0.025, 1.189, grey)
    for s in signs:
        face(-6.697, 1.109, z + s * 0.425, 0.047, 0.524, 0.029, alloy)
        for y in (0.921, 1.279):
            fastener(-6.663, y, z + 0.646 * s, 0.026)
        face(-6.815, 0.699, z + 0.882 * s, 0.071, 0.241, 0.989, rubber, 0.04)
        stripes(-6.86, 0.7, z + 0.872 * s, 0.191, 0.194, 4, -s * 0.5)
        for k in (-1, 1):
            face(-6.606, 1.099, z + 0.957 * s + 0.229 * k, 0.089, 0.462, 0.052, gun)
            face(-6.618, 1.104 + k * 0.196, z + 0.957 * s, 0.084, 0.065, 0.438, gun)
        # Headlamp guards.
        for i in (-1, 1):
            face(-6.641, 1.102, z + 0.956 * s + i * 0.091, 0.018, 0.3, 0.018, grey)
        face(-6.606, 1.322, z + 0.957 * s, 0.116, 0.043, 0.287, safety)
        # Fender tops and tie-down hoops clear both wheel pairs.
        for x in (-5.63, -3.06):
            tyre(x, z, s)
            side = z + 1.496 * s
            plate(x, 1.583, side, 1.59, 0.104, 0.687, paint, cut=0.043)
            plate(x, 1.645, side, 1.252, 0.048, 0.643, gun)
            plate(x, 1.543, z + s * 1.816, 1.364, 0.124, 0.063, ink)
            for i in signs:
                rail((x + 0.66 * i, 1.6, side), (x + 0.865 * i, 1.31, side), 0.083, paint, 0.63)
            for j in range(8):
                a = math.tau * j / 8
                u = x + 0.217 * math.cos(a)
                v = 0.92 + 0.217 * math.sin(a)
                rail((u, v, z + s * 1.69), (u, v, z + s * 1.778), 0.051, alloy, n=6)
            c.rim(x, 0.92, z + s * 1.736, 0.32, 0.059, 0.055, gun, n=16)
            # Flexible mudflaps at the rear.
            plate(x + 0.726, 0.828, side, 0.067, 0.799, 0.651, rubber)
            plate(x + 0.704, 0.53, side, 0.063, 0.058, 0.646, grey)
        flanks(z, s)
        for j in range(4):
            plate(-4.99 + 0.262 * j, 1.11, z + 1.38 * s, 0.171, 0.294, 0.065, ink)
        pipe(
            [
                (-4.836, 1.58, z + s * 1.469),
                (-4.836, 1.82, z + s * 1.469),
                (-4.709, 1.884, z + s * 1.469),
                (-4.04, 1.884, z + s * 1.469),
                (-3.919, 1.785, z + s * 1.469),
                (-3.919, 1.523, z + s * 1.469),
            ],
            0.045,
            alloy,
            6,
        )
        face(-6.269, 1.741, z + s * 0.93, 0.067, 0.394, 0.427, paint, 0.065)
        for j in range(4):
            face(-6.316, 1.612 + 0.082 * j, z + s * 0.932, 0.034, 0.037, 0.313, ink)
    # The cab is offset to the driver's side. The existing glass stays
    # exposed between windscreen seals, wipers and a sun visor.
    for s in signs:
        fastener(-6.307, 1.705, z + s * 0.542)
    face(-5.995, 2.108, -2.23, 0.135, 0.144, 2.174, ink, 0.032)
    face(-6.134, 2.68, -2.23, 0.271, 0.126, 2.278, gun, 0.04)
    face(-6.086, 2.848, -2.23, 0.141, 0.143, 2.149, grey, 0.028)
    face(-6.176, 2.849, -2.23, 0.064, 0.095, 1.911, rubber)
    for i in range(-6, 7):
        face(-6.215, 2.842, -2.23 + 0.133 * i, 0.026, 0.052, 0.073, alloy)
    for s in signs:
        u = -2.227 + 0.465 * s
        for p in (-1, 1):
            rail((-5.924, 2.106, u + p * 0.459), (-5.896, 2.711, u + p * 0.459), 0.086, gun, 0.074)
        rail((-5.99, 2.148, u + 0.26), (-5.99, 2.458, u - 0.062), 0.018, ink)
        rail((-6.009, 2.363, u - 0.342), (-6.009, 2.532, u + 0.173), 0.020, ink)
        face(-6.027, 2.139, u + 0.257, 0.078, 0.069, 0.161, grey)
        face(-6.127, 2.967, -2.23 + s * 0.966, 0.139, 0.087, 0.243, paint, 0.031)
        face(-6.205, 2.97, -2.23 + s * 0.966, 0.034, 0.044, 0.153, ember, mode=2)
        plate(-5, 3.072, -2.23 + s * 0.919, 1.867, 0.117, 0.122, gun)
    for x in (-3.39, -2.66):
        plate(x, 1.979, z, 0.648, 0.159, 2.042, gun, cut=0.049)
        for i in range(9):
            plate(x, 2.078, z + (i - 4) * 0.205, 0.557, 0.051, 0.083, grey)
    # Windshield reveal, dashboard and seats behind the original glazing.
    face(-5.966, 2.151, -2.23, 0.302, 0.132, 1.866, rubber)
    face(-5.628, 2.133, -2.23, 0.327, 0.201, 1.736, gun, 0.044)
    face(-5.616, 2.207, -2.23, 0.324, 0.073, 1.731, ink, 0.03)
    face(-4.217, 2.332, -2.23, 0.075, 0.603, 1.629, rubber)
    face(-4.271, 2.51, -2.23, 0.084, 0.189, 1.528, blue, 0.039)
    face(-4.987, 2.657, -2.23, 1.611, 0.058, 1.737, grey)
    face(-4.864, 2.628, -2.23, 0.336, 0.045, 1.201, gun)
    for s in signs:
        a = -2.226 + s * 0.422
        face(-4.686, 2.298, a, 0.225, 0.566, 0.565, rubber, 0.081)
        face(-4.809, 2.328, a, 0.103, 0.361, 0.473, grey, 0.039)
        for m in signs:
            face(-4.85, 2.267, a + m * 0.264, 0.203, 0.405, 0.093, zinc, 0.026)
        face(-4.731, 2.521, a, 0.149, 0.155, 0.353, wire, 0.038)
        face(-4.61, 2.61, a, 0.327, 0.04, 0.397, wire, 0.017)
        face(-4.648, 2.573, a, 0.152, 0.024, 0.268, ember, mode=2)
        face(-5.318, 2.146, -2.23 + s * 0.828, 0.829, 0.237, 0.059, grey)
        face(-5.503, 2.257, a, 0.125, 0.126, 0.371, rubber, 0.028)
        for i in range(7):
            face(
                -5.573,
                2.264,
                a + (i - 3) * 0.043,
                0.018,
                0.018,
                0.024,
                (cool if s > 0 else ember) if i != 1 else paint,
                mode=2,
            )
        face(-5.593, 2.307, a, 0.023, 0.016, 0.341, alloy)
        face(-4.323, 2.422, a + 0.322, 0.091, 0.182, 0.027, grey)
    for j in range(14):

        def rim_point(k):
            angle = math.tau * k / 14
            return (
                -5.292 - 0.074 * math.sin(angle),
                2.286 + 0.117 * math.sin(angle),
                -2.646 + 0.171 * math.cos(angle),
            )

        rail(rim_point(j), rim_point(j + 1), 0.024, ink)
    rail((-5.319, 2.297, -2.798), (-5.319, 2.297, -2.503), 0.029, alloy)
    rail((-5.312, 2.302, -2.651), (-5.271, 2.172, -2.651), 0.044, grey)
    rail((-5.314, 2.292, -2.651), (-5.608, 2.183, -2.651), 0.061, rubber, n=8)
    face(-4.618, 2.319, -2.215, 0.223, 0.536, 0.132, gun, 0.027)
    face(-4.752, 2.359, -2.215, 0.089, 0.192, 0.082, ink, 0.022)
    for i in range(4):
        face(-4.807, 2.321 + i * 0.029, -2.215, 0.025, 0.009, 0.051, ember, mode=2)
    # Rolled strips lead into the fenders. Separate the amber hood
    # from the grille with a narrow dark reveal.
    face(-6.127, 1.483, -1.983, 0.472, 0.084, 2.351, gun, 0.036)
    face(-6.223, 1.91, -1.981, 0.218, 0.108, 2.232, wire, 0.049)
    face(-6.198, 1.702, -1.981, 0.219, 0.407, 1.422, gun, 0.039)
    face(-6.22, 1.705, -1.981, 0.162, 0.369, 1.333, paint, 0.043)
    stencil("A-17", -6.315, 1.722, -1.981, 0.219, chalk)
    for s in signs:
        for x in (-5.63, -3.06):
            z = -1.98 + 1.496 * s
            plate(x, 1.68, z, 1.238, 0.082, 0.662, grey, cut=0.032)
            for j in range(6):
                plate(x + (j - 2.5) * 0.163, 1.731, z, 0.093, 0.024, 0.499, gun)
    c.finish("tractor")


def winch():
    # Underslung worm gear, drum, travelling girders and reeving above
    # the existing 0.82 m lifting eye. All coordinates follow the hoist.
    a = 0.41
    for s in signs:
        z = a + s * 1.177
        face(-1.014, 11.657, z, 0.125, 1.289, 0.641, gun, 0.127)
        for j in range(6):
            face(-1.098, 11.317 + j * 0.132, z, 0.098, 0.052, 0.431, grey)
        face(-1.091, 11.115, z, 0.089, 0.121, 0.391, ink)
        face(-1.156, 11.114, z, 0.056, 0.054, 0.276, ember, mode=2)
        for y in (11.091, 12.207):
            face(-0.72, y, s * 5.07, 0.698, 0.116, 8.26, paint)
        for j in range(9):
            face(-0.961, 11.646, s * (1.951 + j * 0.841), 0.113, 1.039, 0.084, wire)
        face(-1.038, 11.663, 4.07 * s, 0.057, 0.524, 2.865, ink, 0.064)
        if s < 0:
            stencil("C-05", -1.079, 11.666, 4.07 * s, 0.368, chalk)
        else:
            stripes(-1.078, 11.668, 4.07 * s, 0.422, 0.4, 6, -0.496)
        pipe(
            [
                (-0.98, 12.168, 8.212 * s),
                (-1.068, 12.307, 8.012 * s),
                (-1.068, 12.307, 1.438 * s),
                (-1.133, 12.015, 1.197 * s),
            ],
            0.082,
            rubber,
        )
        plate(-0.117, 10.969, z, 0.943, 0.311, 0.212, gun, cut=0.061)
        face(-0.3, 10.826, z, 0.456, 0.523, 0.229, safety, 0.063)
        face(-0.301, 10.141, a + s * 0.363, 0.288, 0.221, 0.689, gun, 0.042)
        rail((-0.299, 10.087, a + s * 0.444), (-0.141, 8.565, a + s * 0.183), 0.044, alloy, n=6)
        rail((0.217, 10.087, a + s * 0.444), (0.117, 8.565, a + s * 0.183), 0.044, grey, n=6)
    rail((0, 10.68, a - 1.057), (0, 10.68, a + 1.057), 0.676, ink, n=18)
    for j in range(-10, 11):
        band = wire if abs(j) < 9 else paint
        c.rim(0, 10.68, a + j * 0.098, 0.391 if abs(j) < 10 else 0.498, 0.076, 0.106, band, n=16)
    face(-1.021, 11.743, a, 0.147, 1.032, 1.579, rubber, 0.116)
    face(-1.116, 11.707, a, 0.073, 0.942, 1.446, grey, 0.085)
    face(-1.166, 11.707, a, 0.044, 0.788, 1.253, gun, 0.08)
    for s in signs:
        for k in signs:
            fastener(-1.187, 11.71 + s * 0.237, a + k * 0.49, 0.048)
    stencil("05", -1.202, 11.716, a, 0.471, alloy)
    face(-0.055, 8.519, a, 0.971, 0.504, 0.753, gun, 0.147)
    face(-0.571, 8.509, a, 0.142, 0.41, 0.591, safety, 0.081)
    stripes(-0.651, 8.51, a, 0.249, 0.153, 3, -0.58, ink)
    rail((-0.101, 8.185, a), (0, 8.472, a), 0.261, wire, n=8)
    c.finish("winch")


# Same case layout as rangeport.py. The lighter service case has a
# different door scale and the top unit rests on the rear orange box.
ends = (
    (6.2, -6.08),
    (0.82, -6.18),
    (-4.08, -6.33),
    (-6.74, 6.1),
    (4.26, 6.26),
    (6.2, -6.08),
    (1.34, 2.32),
)


def layout(i, x, z):
    return (
        Vector((x - (1.4 if i == 6 else 1.975), 2.695 if i == 5 else 0.41 if i == 6 else 0.43, z)),
        1.53 / 2.24 if i == 6 else 1,
        1.78 / 2.15 if i == 6 else 1,
    )


def mezzanine():
    for i, (x, z) in enumerate(ends):
        p, sy, sz = layout(i, x, z)
        label = f"C-{i+1:02d}"
        face(p.x - 0.165, p.y + 0.468 * sy, z - 0.573 * sz, 0.035, 0.211 * sy, 0.415 * sz, ink, 0.022)
        stencil(
            label,
            p.x - 0.196,
            p.y + 0.468 * sy,
            z - 0.573 * sz,
            0.119 * sy,
            safety if i % 3 == 0 else chalk,
        )
        # Manifold cover on the roof. Chamfer the corner guards.
        if i == 0:
            continue
        for k in range(5):
            plate(
                x + (k - 2) * 0.654 * sy,
                p.y + 2.245 * sy,
                z,
                0.119 * sy,
                0.048,
                1.916 * sz,
                grey,
                cut=0.02,
            )
        for a in signs:
            for b in signs:
                u = x + a * (1.798 if i != 6 else 1.284)
                v = z + b * (0.952 if i != 6 else 0.786)
                plate(u, p.y + 2.241 * sy, v, 0.324 * sy, 0.075, 0.221, gun, cut=0.035)
                plate(u, p.y + 2.267 * sy, v, 0.209 * sy, 0.052, 0.117, alloy, cut=0.021)
    # Continue the two side walks to a service bridge at the rear of
    # the bay. Wheel travel ends a metre short of the new handrail.
    plate(8.13, 6.157, 0, 2.11, 0.237, 15.902, grey)
    face(7.125, 6.102, 0, 0.17, 0.335, 15.991, gun)
    for y in (6.202, 5.963):
        face(7.028, y, 0, 0.106, 0.069, 15.912, alloy)
    for k in range(-10, 11):
        z = 0.763 * k
        face(7.186, 6.749, z, 0.056, 1.113, 0.054, alloy)
        face(7.161, 6.365, z, 0.092, 0.257, 0.126, gun)
    for y in (6.723, 7.29):
        rail((7.18, y, -7.967), (7.18, y, 7.967), 0.058, nickel, n=6)
    # Stairs are on the exterior. Route services behind this walk and
    # keep the inner fire door clear between the yellow jambs.
    for i, z in enumerate((-7.4, -4.234, -0.863, 1.823, 5.164, 7.521)):
        top = 10.269 if i in (0, 5) else 12.286
        face(9.157, top / 2, z, 0.284, top, 0.31, gun)
        face(8.97, top / 2, z, 0.142, top, 0.454, grey)
        face(8.874, 0.982, z, 0.31, 1.198, 0.62, ink, 0.053)
        stripes(8.699, 1.003, z, 0.82, 0.155, 3, 0.548)
        rail((8.904, 4.826, z), (7.325, 6.06, z), 0.198, grey, 0.254)
        face(8.851, 4.735, z, 0.184, 0.716, 0.443, gun, 0.075)
        if i in (2, 3):
            face(8.583, 1.903, z, 0.269, 3.332, 0.217, paint)
            for y in (0.742, 2.399, 3.432):
                face(8.587, y, z, 0.333, 0.122, 0.263, grey)
    for i in range(3):
        y = 5.157 + 0.301 * i
        pipe(
            [
                (8.862, 0.5, 6.222 + i * 0.331),
                (8.862, y - 0.431, 6.222 + i * 0.331),
                (8.862, y, 5.846 + i * 0.331),
                (8.862, y, -2.845 - i * 0.334),
                (8.862, y - 0.308, -3.152 - i * 0.334),
                (8.862, 1.148, -3.152 - i * 0.334),
            ],
            0.212,
            (wire, grey, blue)[i],
            9,
        )
        for z in (-2.0, 1.22, 4.356):
            rail((8.862, y, z - 0.071), (8.862, y, z + 0.071), 0.281, alloy, n=8)
    # Recessed fan banks and a locker with a lit service strip.
    for z in (-6.092, -2.535, 3.51, 6.437):
        face(9.459, 9.49, z, 0.978, 3.591, 2.415, gun, 0.176)
        face(8.914, 9.467, z, 0.197, 3.316, 2.151, grey, 0.11)
        face(8.794, 9.431, z, 0.079, 3.037, 1.971, ink, 0.067)
        for j in range(12):
            face(8.727, 8.191 + j * 0.229, z, 0.155, 0.109, 1.751, gun)
        face(8.665, 9.471, z, 0.119, 2.91, 0.078, grey)
    face(9.225, 9.541, 0.462, 1.438, 3.871, 2.486, grey, 0.155)
    face(8.418, 9.441, 0.462, 0.175, 3.548, 2.331, ink, 0.123)
    face(8.292, 9.55, 0.462, 0.172, 2.997, 2.177, paint, 0.056)
    stencil("01", 8.193, 9.624, 0.456, 1.326, chalk)
    stripes(8.195, 8.422, 0.455, 0.257, 0.268, 7, 0.408, ink)
    for s in signs:
        for z in (s * 5.966, s * 2.054):
            face(7.247, 5.79, z, 0.417, 0.193, 2.741, ink)
            face(7.018, 5.788, z, 0.083, 0.073, 2.245, cool, mode=2)
            face(7.176, 5.696, z, 0.326, 0.048, 2.181, cool, mode=2)
        for j in range(5):
            z = s * (2.346 + j * 1.103)
            face(8.52, 7.869, z, 1.077, 0.219, 0.23, paint)
        pipe(
            [
                (8.22, 7.612, s * 7.592),
                (8.22, 7.935, s * 7.381),
                (8.22, 7.935, s * 1.833),
                (8.22, 8.345, s * 1.493),
                (8.22, 11.401, s * 1.493),
            ],
            0.119,
            wire,
        )
    for z in (-2.116, 0.477):
        face(9.1, 1.763, z, 0.483, 2.669, 1.684, blue, 0.118)
        for dz in (-0.396, 0.396):
            face(8.791, 1.762, z + dz, 0.136, 2.531, 0.727, grey, 0.069)
            for i in range(5):
                face(8.708, 2.692 - i * 0.106, z + dz, 0.043, 0.057, 0.531, ink)
            face(8.702, 1.551, z + dz, 0.042, 0.201, 0.107, rubber)
        face(8.677, 3.127, z, 0.248, 0.104, 1.61, ink)
        face(8.532, 3.143, z, 0.066, 0.051, 1.277, ember, mode=2)
    # The two wheel lanes stop outside the fire door. Use short strips
    # so the bare concrete is visible through the worn paint.
    for s in signs:
        for j in range(12):
            plate(-11.831 + j * 1.555, 0.394, s * 3.886, 1.061, 0.012, 0.067, zinc)
        for j in range(11):
            z = s * 4.544
            plate(-11.193 + j * 1.845, 0.394, z, 1.81, 0.015, 0.271, ink)
            for k in range(11):
                plate(-12.031 + j * 1.845 + k * 0.165, 0.406, z, 0.047, 0.016, 0.225, grey)
        plate(-11.361, 0.397, s * 6.469, 0.178, 0.018, 3.767, safety)
    c.finish("mezzanine")


def assemble_hall():
    # Use the same survey building as the flight client, with the apron
    # bearing undone. These original parts belong in the editable scene
    # only. The runtime already has them in rangeport.bin.
    import rangeport

    rangeport.hangar()
    c0, s0 = math.cos(0.2234766), math.sin(0.2234766)
    crane = bpy.data.objects.new("Bridge travel", None)
    c.scene.collection.objects.link(crane)
    crane.empty_display_size = 0.55
    limit = crane.constraints.new(type="LIMIT_LOCATION")
    limit.use_min_x = limit.use_max_x = limit.use_min_y = limit.use_max_y = True
    limit.use_min_z = limit.use_max_z = True
    limit.min_x, limit.max_x = -4.61, 4.61
    for part in c.parts:
        if part.name == "winch":
            part.parent = crane

    def position(v):
        x, y, z = v - Vector((74, 0, -42))
        return Vector((c0 * x - s0 * z, y, s0 * x + c0 * z))

    for batch in rangeport.batches:
        if not batch.faces:
            continue
        batch.verts = [position(v) for v in batch.verts]
        batch.create()
        if batch.name.endswith("hoist"):
            batch.obj.parent = crane
    for (_, mode), mat in c.palette.items():
        if bpy.app.version < (5, 0, 0):
            mat.use_nodes = True
        shader = mat.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Base Color"].default_value = mat.diffuse_color
        shader.inputs["Metallic"].default_value = mat.metallic
        shader.inputs["Roughness"].default_value = mat.roughness
        if mode == 2:
            shader.inputs["Emission Color"].default_value = mat.diffuse_color
            shader.inputs["Emission Strength"].default_value = 2.4
    for mat in bpy.data.materials:
        if mat.name.endswith("193B4F"):
            mat.diffuse_color = (0.14, 0.24, 0.27, 0.37)
            sheet = mat.node_tree.nodes.get("Principled BSDF")
            sheet.inputs["Alpha"].default_value = 0.32
            sheet.inputs["Roughness"].default_value = 0.18

    # Light the model for inspection. All interactive illumination and
    # weather response are implemented separately in the flight shader.
    def flood(name, point, target, size, watts, color):
        light = bpy.data.lights.new(name, "AREA")
        light.size = size
        light.energy = watts
        light.color = color
        ob = bpy.data.objects.new(name, light)
        c.scene.collection.objects.link(ob)
        ob.location = point
        ob.rotation_euler = (Vector(target) - ob.location).to_track_quat("-Z", "Y").to_euler()

    flood("Overcast", (-23, -6, 13), (-6, 0, 2), 13, 10300, (0.87, 0.92, 1))
    for side in signs:
        for i in range(5):
            x = -8.6 + i * 3.79
            flood(
                "Work light", (x, side * 8.251, 9.63), (x, side * 0.48, 2), 2.66, 239, (1, 0.77, 0.59)
            )
            flood("Gantry", (x, side * 7.72, 5.96), (x, side * 4.44, 0.76), 1.9, 94, (0.324, 0.71, 1))
        flood(
            "Workshop", (6.83, side * 3.4, 5.58), (5.96, side * 3.4, 2.11), 3.38, 128, (0.44, 0.67, 1)
        )
        flood("Span", (-0.28, side * 5.13, 9.86), (7.0, side * 3.28, 9.91), 3.2, 412, (1, 0.72, 0.55))
    data = bpy.data.cameras.new("Loading floor")
    data.lens = 34
    cam = bpy.data.objects.new("Loading floor", data)
    c.scene.collection.objects.link(cam)
    cam.location = (-25.39, -2.661, 3.46)
    cam.rotation_euler = (Vector((0, 0, 5.65)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    c.scene.camera = cam


def build_guide(path):
    """Lay out the same fittings in an editable assembly."""
    door = c.parts[0]
    for p in c.parts:
        p.location = (0, 0, 0)
    for j, (x, z) in enumerate(ends):
        ob = door.copy() if j else door
        if j:
            c.scene.collection.objects.link(ob)
        p, sy, sz = layout(j, x, z)
        ob.scale = (1, sy, sz)
        ob.location = (p.x, -p.z, p.y)
    assemble_hall()
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            window = area.spaces.active
            window.shading.color_type = "MATERIAL"
            window.shading.show_cavity = True
            window.overlay.show_overlays = False
            view = window.region_3d
            view.view_location = (0, 0, 5.1)
            view.view_distance = 24.08
            view.view_rotation = Vector((0.976, 0.149, -0.093)).to_track_quat("-Z", "Y")
            view.view_perspective = "PERSP"
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(path).resolve()))


if __name__ == "__main__":
    lockset()
    tractor()
    winch()
    mezzanine()
    c.pack(c.root / "web/media/descent/freightbay.bin")
    if "--" in sys.argv:
        build_guide(sys.argv[sys.argv.index("--") + 1])
