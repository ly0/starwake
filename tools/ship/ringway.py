"""Annular transfer deck and electric shuttle, dimensions in metres.

blender -b --factory-startup -P tools/ship/ringway.py -- web/media/ringway.bin [review.blend]
lightwell web/media/ringway.bin concourse web/media/platform.bin 192

The mounting planes sit on the 252 m apothem of the lift shaft. A coach
uses its own centreline at 258 m. Positive X is along the track, local
Y points up, Z faces out to sea. Each rail is an arc of the same circle.
"""
import math
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as mill
from castings import (
    aluminium,
    amber,
    basalt,
    brass,
    edge,
    finish,
    hose,
    iron,
    oxide,
    pipe,
    plate,
    rail,
    shadow,
    signs,
    skin,
    steel,
)

R = 252
pitch = math.pi / 12
ochre, brick, zinc = 0xBA893F, 0x8E3B28, 0xA19886
slate, blue, glass = 0x303A47, 0x486070, 0x45647A
porcelain, daylight, tungsten = 0xC2C2AE, 0xCAE4F4, 0xFFE0A4


def arc(r, y, w, h, paint, n=6, mode=0, start=-0.5, end=0.5):
    # Longitudinal edges are concentric. Share end planes across all
    # sectors so a carriage can straddle a joint without hovering.
    verts, faces = [], []
    for j in range(n + 1):
        theta = pitch * (start + j / n * (end - start))
        for side, up in ((-1, -1), (-1, 1), (1, 1), (1, -1)):
            q = r + side * w * 0.5
            verts.append((q * math.sin(theta), y + h * 0.5 * up, q * math.cos(theta) - R))
        if j:
            a = 4 * (j - 1)
            for k in range(4):
                u, v = a + k, a + (k + 1) % 4
                faces.append((u, u + 4, v + 4, v))
    faces.extend([(0, 1, 2, 3), tuple(range(4 * n + 3, 4 * n - 1, -1))])
    skin(verts, [face[::-1] for face in faces], paint, mode=mode)


def bolt(x, y, z, size=0.21, paint=zinc):
    rail((x, y, z - size * 0.53), (x, y, z + size * 0.37), size, paint, n=6)


def lamp_box(x, y, z, w, h, tint, far=False):
    if not far:
        plate(x, y, z - 0.23, w + 0.41, h + 0.34, 0.74, basalt, 0.18)
    plate(x, y, z + 0.183, w, h, 0.173, tint, mode=3 if tint == amber else 2)


def facade(far):
    # Two rows of projecting control booths. Several sets of laminated
    # glass sit in a common reveal. The lintels shade the outer glass.
    plate(0, 8.94, -2.1, 63.6, 18.2, 7, slate)
    for s in signs:
        plate(s * 30.04, 8.73, 4.47, 4.77, 18.4, 9.1, iron)
    for y in (6.62, 12.44):
        plate(0, y, 2.35, 55.5, 5.38, 3.74, basalt)
        for i in range(6):
            x = (i - 2.5) * 9.16
            plate(x, y, 4.298, 8.41, 3.619, 0.173, glass, 0 if far else 0.242, mode=1)
            plate(x, y, 5.01, 0.219, 3.936, 1.3, steel)
            if far:
                continue
            for s in signs:
                u = x + s * 3.98
                plate(u, y, 4.91, 0.262, 4.082, 1.51, zinc)
                plate(x + s * 2.37, y, 4.64, 0.087, 3.81, 0.37, raw_steel)
                plate(x, y + s * 1.909, 4.95, 8.64, 0.24, 1.56, raw_steel)
            plate(x, y + 0.983, 4.69, 8.38, 0.078, 0.5, iron)
            plate(x, y - 2.267, 5.49, 8.81, 0.49, 3.49, slate, 0.223)
            plate(x, y - 2.159, 7.23, 8.62, 0.157, 0.24, zinc)
            for u in (-3.41, 3.41):
                plate(x + u, y + 2.02, 5.62, 0.42, 0.29, 2.93, aluminium)
        plate(0, y + 2.51, 4.53, 56.2, 1.14, 6.34, steel)
        if not far:
            plate(0, y + 2.32, 7.7, 55, 0.27, 0.349, zinc)
            plate(0, y + 2.87, 7.93, 56.3, 0.28, 0.286, iron)
    for i in range(-3, 4):
        x = i * 9.16
        plate(x, 9.66, 5.38, 0.861, 13.55, 4.36, aluminium)
        if not far:
            plate(x, 9.66, 7.61, 0.479, 13.75, 0.321, slate)
            for y in (4.6, 9.92, 14.5):
                plate(x, y, 7.92, 1.16, 0.92, 0.71, iron, 0.109)
                bolt(x, y, 8.32, 0.38)
    # Deck above the track. Lights are under the overhang, facing down.
    plate(0, 1.68, 3.79, 63, 3.58, 12.23, basalt)
    plate(0, 3.41, 6.84, 56.91, 0.89, 6.41, steel)
    arc(258.6, 0.458, 16.7, 1.37, iron, 5 if far else 12)
    arc(266.5, 1.15, 0.71, 1.34, raw_steel)
    arc(267.05, 0.81, 0.15, 0.27, zinc)
    if not far:
        for i in range(9):
            x = (i - 4) * 6.62
            z = math.sqrt(266.2**2 - x**2) - R
            plate(x, 1.38, z, 4.84, 0.98, 1.27, iron)
            plate(x + 0.77, 1.44, z + 0.64, 2.66, 0.23, 0.16, ochre)
    for i in (-3, -2, -1, 0, 1, 2, 3):
        x = i * 8.83
        plate(x, -0.38, 6.52, 7.67, 0.32, 1.52, basalt)
        plate(x, -0.583, 6.52, 7.07, 0.14, 1.17, daylight, mode=2)


raw_steel = 0x72736F


def signal(x, z):
    # A removable amber lens inside a curved reflector. The screws
    # retain the casting. The hoops are proud of the glass.
    y = -4.41
    plate(x, y, z-0.21, 0.649, 1.69, 0.423, iron, 0.132, 0.032)
    plate(x, y, z-0.113, 0.497, 1.503, 0.463, shadow, 0.1, 0.022)
    rail((x, y-0.541, z+0.146), (x, y+0.541, z+0.146), 0.238, amber, mode=3, n=12)
    for s in signs:
        u = x + s * 0.194
        plate(u, y, z+0.097, 0.084, 1.271, 0.189, brass, 0.032)
        plate(x, y+s*0.547, z+0.094, 0.424, 0.157, 0.547, zinc, 0.05)
        for v in signs:
            bolt(x+v*0.187, y+s*0.698, z+0.079, 0.077, steel)
    for j in range(-2, 3):
        v = y + j*0.173
        pipe([(x-0.241, v, z), (x-0.153, v, z+0.314),
              (x+0.153, v, z+0.314), (x+0.241, v, z)], 0.031, iron, n=4)
    for s in signs:
        pipe([(x+s*0.132, y+0.61, z+0.221), (x+s*0.132, y+0.409, z+0.329),
              (x+s*0.132, y-0.411, z+0.329), (x+s*0.132, y-0.59, z+0.221)],
             0.028, raw_steel, n=5)


def platform(far):
    # Keep the annulus used by the train clear between the overhead
    # lamps and the conductor rail.
    plate(0, -5.24, -3.16, 63, 10.38, 6.15, shadow)
    for i in range(-3, 4):
        x = i * 8.91
        plate(x, -5.391, 0.41, 7.99, 7.15, 0.947, blue)
        lamp_box(x, -2.62, 1.19, 4.27, 0.47, tungsten, far)
        if far:
            continue
        for s in signs:
            u = x + s * 1.38
            plate(u, -6.158, 1.169, 2.68, 5.23, 0.418, iron, 0.164)
            plate(u, -5.356, 1.49, 2.22, 1.84, 0.229, glass, 0.23, mode=1)
            plate(u, -7.617, 1.41, 2.347, 0.46, 0.26, oxide)
        plate(x, -3.5, 1.28, 6.28, 0.39, 0.849, zinc)
    for r in (256.85, 259.15):
        arc(r, -8.41, 0.481, 0.347, steel, 9 if far else 24)
        if not far:
            arc(r, -8.191, 0.24, 0.119, edge, 24)
    arc(257.89, -9.47, 16.51, 1.606, iron)
    arc(265.97, -9.38, 1.38, 2.56, slate)
    arc(266.81, -9.439, 0.81, 0.38, oxide)
    if far:
        for i in range(-2, 3):
            x = i * 13.1
            z = math.sqrt(264.08**2 - x**2) - R
            plate(x, -4.29, z, 1.51, 8.6, 1.92, steel)
        return
    # Track-side guard rail. The posts key into the lower ledge.
    for r, y, w, paint in [(265.71, -6.96, 0.116, brass), (265.74, -7.519, 0.079, steel),
                           (265.3, -8.19, 0.465, zinc), (266.88, -10.48, 0.388, iron)]:
        arc(r, y, w, w, paint, 10)
    for i in range(-12, 13):
        a = i * pitch / 26
        x, z = math.sin(a) * 265.53, math.cos(a) * 265.53 - R
        plate(x, -7.65, z, 0.112, 1.5, 0.416, zinc)
        if i % 3 == 0:
            plate(x, -7.959, z+0.101, 0.244, 0.488, 0.444, iron, 0.081)
            bolt(x, -7.946, z+0.343, 0.108)
    for i in range(-2, 3):
        x = i * 13.1
        z = math.sqrt(264.08**2 - x**2) - R
        plate(x, -4.29, z, 1.267, 8.6, 1.912, iron, 0.13, 0.089)
        plate(x, -4.28, z + 1, 0.76, 8.56, 0.23, zinc, bevel=0.067)
        for y in (-7.82, -1.01):
            plate(x, y, z, 1.91, 1.14, 2.41, steel, 0.26)
            bolt(x, y, z + 1.25, 0.48)
        for s in signs:
            rail((x + s * 0.408, -3.57, z), (x + s * 2.53, -0.437, z), 0.56, iron, 1.016)
        signal(x, z + 1.284)
        for s in signs:
            u = x + s * 0.453
            plate(u, -4.337, z+1.109, 0.107, 5.923, 0.18, slate)
            pipe([(u, -7.53, z+1.06), (u, -7.206, z+1.247),
                  (u, -1.843, z+1.247), (u, -1.59, z+0.907)], 0.081, raw_steel, n=6)
            for j in (-2, 0, 2):
                plate(u, -4.441+j, z+1.216, 0.145, 0.098, 0.225, iron)
        for j in range(3):
            plate(x, -6.492+j*0.217, z+1.132, 0.604, 0.111, 0.042, ochre if j else zinc)
    for x in (-19.66, -6.54, 6.54, 19.66):
        z = math.sqrt(265.61**2 - x**2) - R
        lamp_box(x, -9.38, z + 1.37, 3.75, 0.531, tungsten)
        for k in range(-3, 4):
            plate(x+k*0.529, -9.38, z+1.668, 0.071, 0.642, 0.091, iron)
        plate(x, -8.49, z + 0.41, 6.78, 0.23, 1.44, zinc)


def tie_beams(far):
    # The upper gallery is carried on two deep box girders. A socket
    # for the level and sector number faces the flight path.
    arc(255.06, 16.79, 19.2, 3.81, iron)
    arc(264.21, 17.41, 0.99, 1.38, steel)
    arc(255.55, -14.99, 17.1, 8.649, basalt)
    arc(263.17, -18.74, 4.71, 1.07, iron)
    if not far:
        arc(265.67, 17.91, 0.72, 0.37, zinc)
        arc(265.13, -17.93, 0.678, 0.47, zinc)
    for s in signs:
        x = s * 29.97
        plate(x, 8.54, 6.62, 4.807, 16.18, 9.35, slate, 1.127)
        plate(x, 9.73, 11.461, 4.326, 12.61, 1.1, oxide)
        plate(x, 10.89, 12.22, 3.784, 5.181, 0.612, basalt)
        lamp_box(x, 6.85, 12.43, 1.95, 0.521, tungsten, far)
        if not far:
            for v in signs:
                plate(x + v * 1.88, 10.72, 12.461, 0.193, 6.929, 0.641, zinc)
                bolt(x + v * 1.193, 14.5, 12.138, 0.395)
                plate(x + v * 0.799, 3.91, 12.217, 0.894, 2.618, 0.34, iron)
            for y in (2.11, 15.19):
                plate(x, y, 11.88, 5.12, 0.782, 1.65, raw_steel, 0.29)
        x = s * 6.61
        plate(x, -14.426, 11.834, 11.45, 6.01, 1.672, slate, 0.62)
        for k in range(3 if far else 7):
            plate(x, -16.862 + k * (2.4 if far else 0.8), 13.023, 10.924,
                  1.21 if far else 0.48, 1.06, raw_steel)
        for j in range(2):
            u = s * (18.32 + j * 9.82)
            plate(u, -14.66, 11.82 - j * 0.89, 9.14, 6.65, 2.94, blue, 0.82)
            lamp_box(u, -13.98, 13.19 - j * 0.89, 5.41, 1.34, daylight, far)
            if not far:
                plate(u, -14.31, 13.41 - j * 0.89, 7.9, 0.121, 0.521, iron)
                for k in range(-2, 3):
                    plate(u + k * 1.27, -13.91, 13.51 - j * 0.89, 0.141, 1.78, 0.45, steel)
                plate(u, -16.61, 13.32 - j * 0.89, 6.283, 0.468, 0.579, iron)
    if far:
        return
    for i in range(-3, 4):
        x = i * 8.86
        z = math.sqrt(265.51**2 - x**2) - R
        plate(x, 16.72, z - 0.962, 7.61, 2.842, 2.01, raw_steel, 0.48)
        plate(x, 16.65, z + 0.17, 6.396, 1.892, 0.71, slate, 0.289)
        for k in range(5):
            plate(x + (k - 2) * 1.223, 16.629, z + 0.656, 0.836, 1.61, 0.62,
                  zinc if i % 3 else oxide)
    # Cleats and conduit loops on the service ledge.
    for s in signs:
        for i in range(2):
            y = -17.46 + 0.531 * i
            pipe([(s * 12.6, -18, 10.62), (s * 12.6, y, 13.84),
                  (s * 13.8, y + 0.41, 14.321), (s * 20, y + 0.41, 14.021),
                  (s * 23.1, y, 13.356), (s * 25.44, y, 12.91),
                  (s * 25.83, y, 9.231)], 0.389, brass if i else steel, 6)
        for u in (14.246, 19.1, 24.572):
            plate(s * u, -16.789, 13.613 if u < 20 else 12.892, 0.61, 2.437,
                  1.79, iron, 0.16)
    # Safety line and return ladder between the pilasters.
    for y in (4.09, 4.726):
        plate(0, y, 9.642, 55.379, 0.089, 0.147, brass if y > 4.4 else iron)
    for i in range(-12, 13):
        plate(i * 2.289, 4.167, 9.636, 0.088, 1.242, 0.132, raw_steel)
    for s in signs:
        x = s * 25.86
        for v in signs:
            plate(x + v * 0.353, 10.19, 8.807, 0.119, 13.34, 0.127, aluminium)
            for y in (5.29, 9.61, 14.71):
                plate(x + v * 0.353, y, 7.228, 0.16, 0.207, 3.158, iron)
        for i in range(37):
            plate(x, 4.166 + i * 0.337, 8.806, 0.626, 0.071, 0.113, zinc)


def annex(far):
    # Two floors are sealed behind armoured blast shutters. Their
    # gallery follows the same corbels but has no train.
    for i in range(-2, 3):
        u = i * 13.1
        for s in signs:
            x = u + s * 3.26
            z = math.sqrt(263.12**2 - x**2) - R
            plate(x, -4.348, z - 2.01, 4.98, 7.4, 4.116, blue, 0.46)
            plate(x, -4.48, z + 0.061, 3.865, 5.887, 0.317, iron)
            for j in range(3 if far else 6):
                plate(x, -6.738 + j * (2.341 if far else 0.916), z + 0.326,
                      3.31, 1.12 if far else 0.568, 0.491, raw_steel)
            lamp_box(x, -1.91, z + 0.572, 2.091, 0.29, amber, far)


# Inside the moving cars the first pane fills the entire line of
# seats. Model the inside in depth, including the end walls. The
# shader projects the reflected light back onto the window surface.
def cabin(x, y, z, w, h, d, paint, cut=0):
    plate(x, y, z, w, h, d, paint, cut, mode=1)


def watchman(x, z, coat, lean):
    # Seated work suit, starting at the top of the cushion. No face
    # texture. The visor catches a single strip from the luggage rack.
    boot, trim = 0x231F1D, 0xD9BC86

    def shells(levels, paint):
        verts, faces = [], []
        for h, a, b, t in levels:
            for i in range(8):
                phi = i * math.pi / 4
                verts.append((x + a * math.cos(phi) + lean * h, -6.025 + h,
                              z + t + b * math.sin(phi)))
        for j in range(len(levels)-1):
            for i in range(8):
                u, v = j * 8 + i, j * 8 + (i + 1) % 8
                faces.append((u, u + 8, v + 8, v))
        faces += [tuple(range(8)), tuple(range(len(verts)-1, len(verts)-9, -1))]
        skin(verts, faces, paint, mode=1)

    shells([(-0.017, 0.195, 0.148, 0), (0.295, 0.177, 0.137, -0.031),
            (0.517, 0.254, 0.156, -0.051), (0.609, 0.127, 0.121, -0.054)], coat)
    shells([(0.579, 0.099, 0.095, -0.047), (0.708, 0.121, 0.143, -0.019),
            (0.828, 0.13, 0.131, -0.037)], 0x262D32)
    shells([(0.755, 0.173, 0.177, -0.013), (0.781, 0.158, 0.168, -0.02),
            (0.871, 0.119, 0.134, -0.038), (0.891, 0.064, 0.066, -0.039)], ochre)
    shells([(0.714, 0.135, 0.144, -0.009), (0.732, 0.138, 0.147, -0.012)], 0x778689)
    for s in signs:
        leg = x + s * 0.117

        def limb(a, b, d, paint):
            rail((x+a[0]*s+lean*a[1], a[1]-6.025, z+a[2]),
                 (x+b[0]*s+lean*b[1], b[1]-6.025, z+b[2]), d, paint, n=6, mode=1)

        limb((0.101, 0.088, -0.012), (0.132, 0.074, 0.372), 0.194, slate)
        limb((0.13, 0.093, 0.351), (0.141, -0.392, 0.434), 0.167, slate)
        limb((0.222, 0.531, -0.066), (0.247, 0.209, 0.108), 0.141, coat)
        limb((0.229, 0.422, -0.02), (0.232, 0.374, 0.019), 0.149, trim)
        limb((0.254, 0.211, 0.101), (0.119, 0.176, 0.333), 0.123, coat)
        limb((0.146, 0.182, 0.286), (0.052, 0.183, 0.389), 0.108, boot)
        limb((0.153, 0.53, 0.072), (0.122, 0.181, 0.106), 0.039, trim)
        cabin(leg, -6.423, z+0.496, 0.177, 0.144, 0.282, boot, 0.036)


def saloon():
    shell = 0x948E7B
    cushion, stripe = 0x334C5D, 0xC6934B
    cabin(0, -6.504, -0.015, 15.473, 0.122, 3.768, 0x4D4C44)
    cabin(0, -3.749, -0.043, 15.44, 0.236, 3.642, 0xBDBCAF)
    cabin(0, -5.11, -1.802, 15.43, 2.82, 0.197, shell)
    # Rear sliding doors, emergency case, and the concourse diagram.
    cabin(0, -5.226, -1.65, 2.53, 2.463, 0.146, slate, 0.1)
    cabin(0, -4.018, -1.477, 2.76, 0.347, 0.213, iron)
    cabin(0, -4.01, -1.353, 2.319, 0.031, 0.033, 0xE5A142)
    for i in range(8):
        cabin((i - 3.5) * 0.286, -4.019, -1.337, 0.074, 0.092, 0.04,
              0xFFDA7A if i < 3 else porcelain)
    cabin(-1.652, -5.328, -1.458, 0.508, 0.861, 0.531, brick, 0.068)
    cabin(-1.652, -5.321, -1.172, 0.412, 0.083, 0.064, porcelain)
    for s in signs:
        cabin(s*0.578, -5.27, -1.536, 1.095, 2.341, 0.103, raw_steel, 0.053)
        cabin(s*0.578, -4.988, -1.464, 0.792, 1.172, 0.091, 0x20333A, 0.091)
        cabin(s*4.726, -5.019, -1.6, 5.48, 1.408, 0.258, slate, 0.123)
        cabin(s*4.721, -5.021, -1.443, 5.29, 1.237, 0.101, 0x273C4A)
        cabin(s*4.623, -4.153, -0.977, 5.627, 0.17, 1.43, steel)
        cabin(s*4.67, -4.177, -0.255, 5.46, 0.097, 0.074, zinc)
        cabin(s*4.672, -4.291, -0.851, 5.306, 0.139, 0.399, 0xFFF2CB)
        for i in range(4):
            x = s * (2.359 + i*1.421)
            cabin(x, -4.862, -1.362, 0.088, 1.612, 0.084, zinc)
            cabin(x, -4.024, -0.991, 0.061, 0.42, 1.372, raw_steel)
            cabin(x+0.276, -4.02, -0.696, 0.49, 0.193, 0.557, brick if i == 1 else slate, 0.054)
        # A long handrail and the individual hanging grips. These pass
        # in front of the bench when seen from the ends of the train.
        rail((s*1.481, -4.341, 0.407), (s*7.193, -4.341, 0.407), 0.065, stripe, mode=1, n=6)
        for i in range(7):
            x = s * (2.29 + i*0.763)
            cabin(x, -4.407, 0.411, 0.058, 0.154, 0.08, basalt)
            pipe([(x, -4.461, 0.412), (x-0.097, -4.609, 0.412),
                  (x+0.107, -4.609, 0.412), (x, -4.461, 0.412)], 0.033, stripe, n=4, mode=1)
        for i in range(8):
            x = s * (2.164 + i * 0.638)
            cabin(x, -6.251, -1.083, 0.458, 0.45, 0.452, slate)
            cabin(x, -6.089, -1.043, 0.602, 0.133, 0.658, cushion, 0.051)
            cabin(x, -5.721, -1.279, 0.591, 0.791, 0.172, cushion, 0.064)
            cabin(x, -5.389, -1.172, 0.481, 0.162, 0.157, blue, 0.053)
        for x in (1.587, 4.411, 7.04):
            rail((s*x, -6.488, 0.401), (s*x, -3.831, 0.401), 0.056, stripe, n=6, mode=1)
        # Cab bulkhead, fold-down seat, and a projecting instrument binnacle.
        cabin(s*7.082, -5.167, 0, 0.159, 2.84, 3.773, 0x293638)
        cabin(s*7.402, -5.775, -0.084, 0.721, 0.515, 3.431, slate)
        cabin(s*7.661, -5.479, 0.05, 0.39, 0.153, 1.393, 0x72B5C4)
        cabin(s*7.661, -5.479, 1.229, 0.381, 0.061, 0.582, ochre)
        cabin(s*7.738, -4.242, -0.884, 0.069, 0.211, 0.75, 0xB39050)
        cabin(s*3.895, -3.96, 0.512, 6.058, 0.078, 0.266, 0xFFF9DA)


def coach(far):
    # Recess the windscreens at each end under the second roof. Each
    # section can be driven alone when the gangways are uncoupled.
    cladding = 0x8F8878
    if far:
        plate(0, -5.134, 0, 15.73, 4.195, 3.84, cladding, 0.61)
        plate(0, -5.268, 1.908, 14.798, 2.32, 0.251, slate)
        plate(0, -5.104, 2.023, 13.683, 1.539, 0.112, glass, mode=1)
    else:
        saloon()
        plate(0, -6.537, 0, 15.73, 1.42, 3.84, cladding, 0.46, 0.103)
        plate(0, -3.689, 0, 15.73, 1.347, 3.84, cladding, 0.467, 0.104)
        plate(0, -6.189, 1.908, 14.798, 0.629, 0.251, slate)
        plate(0, -4.153, 1.908, 14.798, 0.381, 0.251, slate)
        plate(0, -5.134, -1.84, 15.73, 4.195, 0.212, iron, 0.61)
        for s in signs:
            plate(s*7.366, -5.189, 1.762, 1.053, 2.066, 0.446, iron, 0.067)
            plate(s*7.736, -5.104, -1.79, 0.421, 2.08, 0.211, slate)
            plate(s*7.849, -4.005, 0, 0.297, 0.194, 3.59, basalt)
    plate(0, -6.923, 0, 15.35, 0.82, 3.95, brick, 0.39)
    plate(0, -3.144, 0, 14.973, 0.745, 3.759, iron, 0.61)
    for i in range(-3, 4):
        x = i * 1.903
        plate(x, -5.056, 2.083, 0.17, 1.91, 0.193, iron)
    for s in signs:
        x = s * 5.248
        plate(x, -7.604, 0, 3.939, 0.676, 2.894, basalt)
        lamp_box(s * 7.149, -6.202, 2.1, 0.476, 0.214, amber, far)
        if far:
            plate(s * 7.823, -4.896, 0, 0.243, 2.422, 3.7, basalt)
            plate(s * 7.966, -4.907, 0, 0.107, 1.738, 3.28, glass, mode=1)
        else:
            plate(s*7.823, -5.919, 0, 0.352, 0.501, 3.706, basalt)
        plate(s * 8.007, -4.907, 0, 0.166, 2.047, 0.17, steel)
        plate(s * 7.736, -6.482, 0, 0.651, 0.826, 3.62, oxide, 0.103)
        plate(s * 7.879, -3.829, 0, 0.397, 0.171, 4.16, iron)
        if far:
            continue
        for v in signs:
            u = x + v * 1.171
            # Two bearing cheeks recessed into the bogie above each
            # of the rails. Narrow rollers sit just inside the rail head.
            for t in signs:
                rail((u, -7.693, t * 0.957), (u, -7.693, t * 1.37), 0.8745, iron, n=20)
            rail((u, -7.693, 1.331), (u, -7.693, 1.617), 0.469, zinc, n=10)
            rail((u, -7.693, 1.588), (u, -7.693, 1.756), 0.299, basalt, n=6)
            plate(s * 7.984, -5.03, v * 1.624, 0.17, 1.874, 0.205, steel)
            plate(s * 8.048, -6.414, v * 1.354, 0.151, 0.631, 0.784, basalt, bevel=0.032)
            plate(s * 8.146, -6.179, v * 1.354, 0.186, 0.095, 0.766, iron)
            for optic in signs:
                z = v * (1.357 + optic * 0.162)
                rail((s*8.106, -6.418, z), (s*8.21, -6.418, z), 0.292, steel, n=12)
                rail((s*8.194, -6.418, z), (s*8.234, -6.418, z), 0.219, daylight, mode=2, n=12)
            # Wiper parked on the lower edge of each pane.
            rail((s * 8.083, -5.82, v * 0.245), (s * 8.101, -5.08, v * 1.27), 0.051, shadow)
            rail((s * 8.126, -5.687, v * 0.92), (s * 8.126, -4.61, v * 1.337), 0.067, raw_steel)
        plate(s * 7.249, -5.04, 2.029, 0.55, 1.43, 0.232, oxide)
        plate(s * 3.93, -6.351, 2.107, 5.317, 0.104, 0.148, ochre)
        plate(s * 0.799, -6.42, 2.061, 1.564, 1.27, 0.216, raw_steel)
        plate(s * 0.799, -4.028, 2.061, 1.564, 0.499, 0.216, raw_steel)
        plate(s * 0.79, -6.511, 2.198, 1.08, 0.386, 0.194, brick)
        for t in signs:
            plate(s * 0.798 + t * 0.639, -5.019, 2.249, 0.137, 1.917, 0.149, basalt)
            plate(s * 0.798, -5.019 + t * 0.85, 2.237, 1.186, 0.151, 0.128, iron)
            plate(s * 3.782, -5.104 + t * 0.81, 2.125, 4.162, 0.123, 0.133, zinc)
        plate(s * 5.71, -6.832, 2.043, 1.954, 0.706, 0.124, shadow)
        for i in range(9):
            plate(s * 5.71 + (i - 4) * 0.193, -6.823, 2.104, 0.105, 0.518, 0.137, aluminium)
        for i in range(2):
            u = s * (2.342 + i * 1.555)
            plate(u, -6.844, 2.018, 1.408, 0.599, 0.153, iron, 0.133)
            bolt(u - 0.462, -6.81, 2.124, 0.11)
            bolt(u + 0.462, -6.81, 2.124, 0.11)
        plate(s * 4.34, -7.37, 1.652, 6.045, 0.24, 0.539, slate)
        for j in (2.82, 4.74, 5.62, 7.053):
            plate(s * j, -7.613, 1.709, 0.224, 0.52, 0.302, iron)
        plate(s * 1.675, -5.37, 2.198, 0.063, 2.81, 0.087, brass)
        plate(s * 1.512, -7.136, 2.209, 0.209, 0.166, 0.366, iron)
        plate(s * 4.761, -3.678, 1.946, 5.504, 0.659, 0.156, blue)
        plate(s * 4.65, -3.651, 2.042, 4.268, 0.124, 0.113, raw_steel)
        plate(x, -2.568, 0, 3.75, 0.527, 2.481, slate, 0.71)
        for i in range(6):
            plate(x + (i - 2.5) * 0.461, -2.268, 0.027, 0.25, 0.16, 1.94, steel)
    if not far:
        plate(0, -3.599, 1.97, 3.23, 0.437, 0.399, basalt)
        plate(0, -3.611, 2.173, 2.733, 0.365, 0.151, tungsten, mode=2)
        plate(0, -7.212, 2.1, 3.315, 0.237, 0.338, zinc)
        plate(0, -7.106, 2.273, 3.343, 0.136, 0.09, ochre)
        plate(0, -7.482, 0, 4.279, 0.593, 3.21, iron, 0.186)


def coupling():
    # Flexible vestibule mounted at the bisector between two carriages.
    plate(0, -5.203, 0.137, 1.336, 3.783, 3.164, hose, 0.314)
    for j in range(-3, 4):
        plate(j * 0.15, -5.232, 0.134, 0.082, 3.987, 3.552, iron)
    plate(0, -7.284, 0.154, 1.876, 0.621, 1.169, basalt)
    for v in signs:
        z = 0.158 + v * 1.245
        pipe([(-1.43, -7.041, z), (-0.389, -7.64, z), (0.353, -7.645, z),
              (1.473, -7.033, z)], 0.145, iron, 6)


def trunk(far):
    # Ductwork between two galleries. The supply and return fold
    # into the wall below the flange of the next deck. Pressure
    # collars, turning chambers and two slimmer pilot lines key the
    # pipe diameters to the windows above.
    n = 10 if far else 20
    plate(0, -1.41, -6.531, 55.62, 70.83, 14.273, basalt, 6.732)
    for s in signs:
        x = s * 9.325
        plate(s*23.62, -1.584, -0.032, 7.61, 70.379, 11.361, iron, 1.33)
        plate(s*24.99, -1.584, 5.492, 2.18, 69.524, 1.211, slate)
        inlet = [(x+s*4.716, -36.19, 2.501),
                 (x+s*4.716, -25.46, 2.501), (x+s*3.77, -22.642, 4.914),
                 (x+s*0.865, -18.58, 7.637), (x, -15.711, 8.263),
                 (x, 15.61, 8.263), (x-s*0.62, 19.39, 7.816),
                 (x-s*1.827, 23.246, 5.113), (x-s*2.941, 24.821, -2.288)]
        pipe(inlet, 10.506, zinc if s > 0 else 0x767776, n)
        for y in (-14.912, 14.62):
            rail((x, y-1.089, 8.263), (x, y+1.089, 8.263), 12.224, steel, n=n)
            rail((x, y-0.434, 8.263), (x, y+0.434, 8.263), 12.538, oxide, n=n)
        plate(s*8.91, 26.98, 0.322, 17.09, 15.373, 11.604, steel, 1.968)
        plate(s*13.489, -34.4, 6.512, 7.004, 4.8, 4.116, slate, 0.62)
        plate(s*8.91, 29.747, 4.937, 14.093, 6.81, 4.927, slate, 1.011)
        # Floodlight boxes on the cooling chamber rake down the
        # return pipes. Keep the aperture in the distant casting.
        lamp_box(s*9.11, 25.55, 7.032, 4.185, 0.521, daylight, far)
        lamp_box(s*13.489, -34.368, 8.631, 3.843, 0.53, amber, far)
        if far:
            continue
        for y in (-9.326, -0.836, 8.771):
            rail((x, y-.27, 8.263), (x, y+.27, 8.263), 11.093, iron, n=n)
            for v in signs:
                q = y + v*.367
                rail((x, q-.095, 8.263), (x, q+.095, 8.263), 10.855, raw_steel, n=n)
        for i in range(7):
            phi = (i-3)*math.pi/8
            for y in (-14.88, 14.71):
                a, b = x+math.sin(phi)*5.863, 8.263+math.cos(phi)*5.863
                rail((a, y-1.34, b), (a, y+1.33, b), 0.316, raw_steel, n=5)
                rail((a, y+1.164, b), (a, y+1.462, b), 0.513, iron, n=6)
        for j in range(3):
            a = s * (16.913+j*1.348)
            pipe([(a, -23.109, -2.34), (a, -22.06, 6.62), (a, -20.412, 9.573),
                  (a, 14.643, 9.573), (a+s*3.471, 19.761, 8.12),
                  (a+s*3.471, 33.921, 8.12)], 0.903, [oxide, iron, brass][j], 8)
        for y in (-17.815, -7.54, 2.216, 12.481):
            plate(s*18.43, y, 5.62, 5.76, 1.147, 10.49, iron, 0.249)
            for v in signs:
                bolt(s*18.43+v*2.042, y, 11.09, 0.651)
        for j in range(4):
            y = -27.517+j*17.112
            plate(s*24.295, y, 3.33, 9.34, 5.378, 9.48, steel, 0.768)
            plate(s*24.295, y, 8.089, 7.26, 3.864, 1.917, slate, 0.46)
            plate(s*24.295, y+0.817, 9.118, 5.41, 0.245, 0.312, zinc)
            lamp_box(s*24.295, y-0.713, 9.34, 2.056, 0.471, amber)
        for j in range(6):
            plate(s*9.17, 27.66+j*0.792, 7.644, 10.98, 0.429, 1.15, steel)
    plate(0, -3.67, 4.781, 2.058, 65.323, 8.543, iron)
    if far:
        return
    for s in signs:
        plate(s*0.478, -1.424, 9.817, 0.107, 65.401, 0.327, zinc)
        plate(s*2.073, -1.69, 5.79, 0.649, 62.49, 0.43, oxide)
    for j in range(193):
        plate(0, -32.71+j*0.334, 9.821, 0.869, 0.058, 0.113, raw_steel)
    for j in range(7):
        y = -29.639 + j*9.658
        plate(0, y, 9.407, 2.41, 0.399, 1.245, steel)
        lamp_box(0, y, 10.257, 0.561, 0.173, daylight)


def gusset(far):
    # Two splayed shores sharing a box foot. Leave a dark, ventilated
    # recess between the webs. A maintenance bridge crosses the intake.
    plate(0, -1.787, -7.09, 56.914, 69.662, 12.144, shadow, 3.42)
    for j in range(9 if far else 24):
        y = -15.327+j*(4.82 if far else 1.862)
        plate(0, y, 0, 38.61, 2.92 if far else 1.159, 3.583, slate)
    for s in signs:
        x = s * 24.799
        plate(x, -1.412, 2.671, 8.44, 70.11, 13.991, iron, 1.48)
        plate(x, -1.412, 9.37, 1.123, 68.834, 2.453, raw_steel)
        lower, upper = (s*6.789, -24.62, 6.79), (s*21.362, 25.761, 6.79)
        rail(lower, upper, 7.094, iron, 10.784)
        a, b = (lower[0], lower[1], 12.12), (upper[0], upper[1], 12.12)
        rail(a, b, 7.516, steel, 1.492)
        plate(s*21.181, 28.016, 4.242, 13.652, 11.716, 17.491, steel, 2.172)
        plate(s*6.438, -29.021, 5.208, 12.196, 15.883, 18.42, steel, 1.719)
        plate(s*6.479, -25.567, 14.046, 10.421, 6.376, 1.872, oxide, 0.881)
        lamp_box(s*6.438, -32.121, 14.703, 7.122, 0.462, daylight, far)
        lamp_box(s*21.061, 24.049, 13.22, 4.286, 0.46, amber, far)
        if far:
            continue
        rail((a[0], a[1], 12.839), (b[0], b[1], 12.839), 4.713, slate, 0.182)
        for v in signs:
            u = v * 2.991
            rail((a[0]+u, a[1], 12.9), (b[0]+u, b[1], 12.9), 0.461, iron, 0.494)
        for j in range(6):
            y = -17.214 + 7.51*j
            u = s * (6.789 + (y+24.62)*0.2893)
            plate(u, y, 12.896, 7.989, 1.81, 1.217, iron, 0.369)
            for v in signs:
                bolt(u+v*2.666, y, 13.618, 0.725)
            plate(u, y, 13.517, 3.769, 0.537, 0.221,
                  oxide if j in (1, 4) else raw_steel)
        for j in range(3):
            plate(s*21.89, 25.676+j*2.022, 13.131, 9.845, 1.237, 0.642, zinc)
            bolt(s*6.43+(j-1)*2.751, -25.572, 15.183, 1.442)
        for i in range(2):
            u = s * (21.931 + i * 1.941)
            pipe([(u, -36.92, 9.83), (u, -25.341, 9.83), (u+s*2.15, -21.58, 11.811),
                  (u+s*2.15, -8.376, 11.811), (u+s*4.51, -4.019, 10.792),
                  (u+s*4.51, 22.81, 10.792)], 1.137, brass if i else slate, 8)
        for j in range(5):
            plate(s*25.498, -21.641+j*10.359, 10.93, 7.291, 1.209, 4.17, iron, 0.219)
    plate(0, 28.071, 1.892, 29.34, 11.056, 6.22, basalt)
    plate(0, -6.408, 4.394, 22.132, 1.944, 9.974, slate)
    plate(0, -6.315, 9.44, 19.581, 0.432, 0.56, zinc)
    if not far:
        for j in range(-3, 4):
            plate(j*4.071, 4.35, 1.996, 0.61, 43.813, 0.913, iron)
            lamp_box(j*1.407, -6.922, 9.532, 0.915, 0.341, tungsten)
        for j in range(-11, 12):
            plate(j*0.922, -4.779, 9.034, 0.128, 1.431, 0.103, zinc)
        plate(0, -4.163, 9.084, 20.894, 0.124, 0.145, brass)


def review():
    # A short assembled run for editing. Linked repeats share their
    # original mesh, including the distant gallery on the right.
    mill.display_parts()
    pieces = {p.name: p for p in mill.parts}
    used = set()

    def place(name, angle, r=R, h=0, offset=0):
        ob = pieces[name]
        if name in used:
            ob = ob.copy()
            mill.scene.collection.objects.link(ob)
        used.add(name)
        sine, cosine = math.sin(angle), math.cos(angle)
        ob.rotation_euler.z = angle
        ob.location = r*sine + offset*cosine, R-r*cosine + offset*sine, h

    for i in range(-1, 3):
        name = "far_concourse" if i == 2 else "concourse"
        place(name, pitch * i)
    place("shutter", -pitch)
    place("far_shutter", 2*pitch)
    place("far_coach", pitch, 258)
    for j in range(3):
        angle = (j-1)*16.92/258
        place("coach", angle, 258)
        if j != 2:
            place("joint", angle+8.46/258, 258)
        place("fitter" if j != 1 else "guard", angle, 258, offset=3.44 if j else -5.354)
    for i, name in enumerate(("trunk", "gusset", "far_gusset", "far_trunk")):
        place(name, (i-1)*pitch, h=-64.698)
    assert set(pieces) == used
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active.region_3d
            view.view_distance = 59
            view.view_location = 0, -6, -4
            view.view_perspective = 'PERSP'


def assembly():
    for far in (False, True):
        prefix = "far_" if far else ""
        facade(far)
        platform(far)
        tie_beams(far)
        finish(prefix + "concourse")
        annex(far)
        finish(prefix + "shutter")
        coach(far)
        finish(prefix + "coach")
    coupling()
    finish("joint")
    watchman(0, -0.926, 0x8A4227, 0.106)
    finish("fitter")
    watchman(0, -0.911, 0x394F5B, -0.081)
    finish("guard")
    for far in (False, True):
        prefix = "far_" if far else ""
        trunk(far)
        finish(prefix + "trunk")
        gusset(far)
        finish(prefix + "gusset")
    output, *display = sys.argv[sys.argv.index("--") + 1:]
    mill.pack(Path(output), ray_scale=0.114)
    if display:
        review()
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(display[0]).resolve()), compress=True)


assembly()
