"""Glass waiting pavilion in local metres, at the shuttle door facing +X.

blender -b -t 1 --factory-startup -P tools/ship/wayside.py -- web/media/descent

The four copies share a single SWF1. Z points back towards an approaching
shuttle. Work at half scale on export to keep all XYZ in signed 16 bits.
"""

import sys
from math import cos, pi, sin
from pathlib import Path

from mathutils import Vector as V

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))

import rangeport as yard
from airside import black, cook, frost, honey, indigo, pale, plate, signal, stone, teal
from atrium import (
    brass,
    cedar,
    chrome,
    glow,
    linen,
    rubber,
    sand,
    seam,
    slab,
    slate,
    tube,
    warm,
)
from rangeport import beam, pipe, window
from sandpiper import loft, loop, section
from shipworks import AX, AY, AZ, batches


# At radius 49.048 m the kerb clears both leaves of the outward
# opening doors. Model the arc rather than a long rectangular island.
def kerb(radius, z):
    return (radius**2 - z**2) ** 0.5 - 47.55


def rise(z):
    return 0.246 - max(0.0, -4.93 - z, z - 2.56) * 0.077


def curb_strip(radius, width, start, end, thick, offset, col, layer=None):
    n = max(1, int((end - start) / 0.39))
    rows = []
    for i in range(n + 1):
        z = start + (end - start) * i / n
        x = kerb(radius, z)
        y = rise(z) + offset
        rows.append(
            [
                V((x, y - thick, z)),
                V((x + width, y - thick, z)),
                V((x + width, y, z)),
                V((x, y, z)),
            ]
        )
    loft(rows, col, layer or yard.cast)


def platform():
    # Taper both ends below the surrounding grass; the forward end
    # connects to the branch road. Slight inset joints between slabs.
    for z1, z2, w1, w2 in [
        (-8.12, -6.14, 5.62, 6.97),
        (-6.14, -4.93, 6.97, 7.23),
        (-4.93, -1.16, 7.23, 7.23),
        (-1.16, 0.65, 7.23, 7.23),
        (0.65, 2.56, 7.23, 5.6),
        (2.56, 5.36, 5.6, 4.05),
    ]:
        rows = []
        for k in range(8):
            u = k / 7
            z = z1 + 0.005 + (z2 - z1 - 0.01) * u
            left = kerb(49.048, z)
            right = w1 + (w2 - w1) * u
            y = rise(z)
            rows.append(
                [
                    V((left, -0.118, z)),
                    V((right, -0.118, z)),
                    V((right, y - 0.045, z)),
                    V((right - 0.031, y, z)),
                    V((left + 0.023, y, z)),
                    V((left, y - 0.023, z)),
                ]
            )
        loft(rows, lambda i, j: stone if j == 3 else slate, yard.cast)
    curb_strip(49.078, 0.125, -7.71, 5.32, 0.012, 0.009, linen)
    curb_strip(49.383, 0.30, -6.59, 4.58, 0.019, 0.014, brass)
    for j in range(55):
        z = -6.44 + j * 0.2
        curb_strip(49.401, 0.261, z, z + 0.058, 0.016, 0.024, honey)
    for j in [-6.2, -3.92, -1.7, 1.66, 3.95]:
        curb_strip(49.036, 0.172, j - 0.24, j + 0.24, 0.097, 0.017, black)
        curb_strip(49.028, 0.148, j - 0.17, j + 0.17, 0.043, 0.023, frost, yard.lit)


def awning(x):
    u = (x - 2.31) / 4.77
    return 3.234 - 0.57 * u + 0.39 * u * u


def roof():
    # A rolled leading lip and concave soffit. The eaves drain to
    # the rear uprights rather than onto the waiting area.
    for z in (-5.75, -1.82):
        seam(black, (6.53, 0.335, z), (0.59, 0.217, 0.424))
        seam(plate, (6.53, 0.475, z), (0.374, 0.096, 0.313))
        beam((6.53, 0.43, z), (6.016, 2.96, z), 0.207, slate, 0.181)
        beam((6.365, 1.214, z), (5.24, 2.901, z), 0.124, chrome, 0.135)
        beam((5.998, 2.842, z), (6.841, 2.978, z), 0.099, slate, 0.122)
        tube(
            [
                (6.68, 0.373, z),
                (6.262, 2.487, z),
                (6.112, 2.80, z),
                (5.864, 2.872, z),
                (4.376, 2.902, z),
                (2.412, 3.021, z),
            ],
            0.059,
            brass,
        )
        for x in [6.53, 6.27]:
            pipe((x, 0.445, z), (x, 0.518, z), 0.027, chrome)
    shape = section(24, 0.347)
    rows = []
    for k in range(19):
        x = 2.31 + k * 0.265
        y = awning(x)
        rows.append(
            loop(
                (x, y, -3.791),
                AY * (0.083 + 0.031 * sin(pi * k / 18)),
                AZ * (2.542 - 0.177 * cos(pi * k / 9)),
                shape,
            )
        )
    loft(rows, lambda j, i: linen if i < 7 or i > 17 else indigo, yard.cast)
    for x in (2.36, 7.041):
        y = awning(x)
        pipe((x, y, -6.137), (x, y, -1.445), 0.083, chrome, n=12)
    for z in (-6.308, -1.274):
        for i in range(9):
            x = 2.485 + i * 0.497
            beam(
                (x, awning(x), z),
                (x + 0.5, awning(x + 0.5), z),
                0.069,
                brass,
                0.052,
                yard.cast,
            )
    # Individual timber laths and inset strips below the cantilever.
    for j in range(21):
        x = 2.533 + 0.213 * j
        y = awning(x) - 0.099
        if j in (1, 11):
            slab(black, (x, y, -3.78), (0.184, 0.064, 4.582))
            glow(warm, (x, y - 0.039, -3.78), (0.115, 0.022, 4.506))
        else:
            slab(cedar if j % 4 else sand, (x, y, -3.78), (0.181, 0.056, 4.572))
    for z in (-5.791, -4.824, -3.857, -2.89, -1.923):
        for j in range(4):
            x = 2.622 + j * 1.056
            y = awning(x) + 0.141
            dx = V((1, (awning(x + 0.52) - awning(x - 0.52)) / 1.04, 0)).normalized()
            up = AZ.cross(dx)
            slab(plate, (x + 0.424, y, z), (1.041, 0.052, 0.911), (dx, up, AZ))
            slab(indigo, (x + 0.424, y + 0.028, z), (0.998, 0.022, 0.869), (dx, up, AZ))
            for i in (-1, 0, 1):
                c = V((x + 0.424, y + 0.04, z)) + dx * (i * 0.25)
                slab(slate, c, (0.008, 0.004, 0.862), (dx, up, AZ))


def seating():
    # A curved seat and back on one rail, divided by individual arms.
    for z in (-5.322, -2.307):
        seam(plate, (5.44, 0.298, z), (0.547, 0.13, 0.226))
        beam((5.41, 0.341, z), (5.56, 0.628, z), 0.112, indigo, 0.127)
    beam((5.53, 0.627, -5.493), (5.53, 0.627, -2.132), 0.118, black, 0.125)
    for i in range(5):
        z = -5.221 + 0.702 * i
        points = [
            (5.207, 0.726),
            (5.378, 0.712),
            (5.632, 0.71),
            (5.74, 0.732),
            (5.82, 0.804),
            (5.853, 0.936),
            (5.9, 1.224),
        ]
        rows = []
        for j, (x, y) in enumerate(points):
            a, b = points[max(0, j - 1)], points[min(len(points) - 1, j + 1)]
            v = V((a[1] - b[1], b[0] - a[0], 0)).normalized()
            rows.append(loop((x, y, z), v * 0.041, AZ * 0.288, section(12, 0.316)))
        loft(rows, lambda j, k: teal if j < 5 else indigo, yard.cast)
        tube([(5.66, 0.652, z), (5.948, 0.821, z), (5.975, 1.192, z)], 0.03, plate)
        if i != 0:
            tube(
                [
                    (5.854, 0.852, z - 0.351),
                    (5.794, 1.011, z - 0.351),
                    (5.634, 1.047, z - 0.351),
                    (5.344, 1.042, z - 0.351),
                    (5.29, 1.017, z - 0.351),
                    (5.298, 0.778, z - 0.351),
                    (5.42, 0.673, z - 0.351),
                ],
                0.022,
                chrome,
            )
    # A shallow glazed wind screen with ceramic frit and gaskets.
    for i in range(3):
        z = -5.102 + 1.318 * i
        slab(window, (6.737, 1.582, z), (0.046, 2.412, 1.28))
        for y in (1.47, 1.541, 1.577):
            slab(linen, (6.737, y, z), (0.049, 0.018, 1.253))
    for i in range(4):
        seam(plate, (6.737, 1.608, -5.763 + 1.318 * i), (0.103, 2.709, 0.051))
    for y in (0.381, 2.843):
        seam(plate, (6.737, y, -3.786), (0.133, 0.082, 4.019))


def sign():
    # A double-sided departure blade angled toward approaching traffic.
    u = AX * cos(0.37) - AZ * sin(0.37)
    normal = AX * sin(0.37) + AZ * cos(0.37)
    basis = (u, AY, normal)
    p = V((5.224, 1.639, -1.073))
    seam(indigo, p, (1.462, 2.202, 0.156), basis)
    slab(slate, p - AY * 1.184, (1.12, 0.424, 0.195), basis)
    seam(black, p - AY * 1.34, (1.389, 0.098, 0.341), basis)
    for side in (-1, 1):
        seam(chrome, p + u * (side * 0.721), (0.052, 2.199, 0.214), basis)
        glow(signal, p + u * (side * 0.746), (0.014, 1.939, 0.114), basis)
        slab(black, p + normal * (side * 0.077), (1.391, 2.09, 0.019), basis)
        for j in range(5):
            slab(
                black,
                p + normal * (side * 0.099) - AY * (1.154 + j * 0.023),
                (0.698, 0.013, 0.014),
                basis,
            )
    glow(pale, p + AY * 1.099, (1.361, 0.032, 0.154), basis)
    # Low rail on the outside shoulder, clear of the door path.
    for z in (-0.357, 1.693, 2.62):
        x = 6.95 - 0.92 * max(0, z - 0.36)
        pipe((x, 0.236, z), (x, 1.063, z), 0.041, chrome)
        pipe((x, 0.206, z), (x, 0.296, z), 0.091, rubber)
        pipe((x, 0.98, z), (x, 1.089, z), 0.047, warm, yard.lit)
    for h in (0.562, 1.013):
        tube(
            [(6.95, h, -0.357), (6.942, h, 0.359), (5.724, h, 1.693), (4.87, h, 2.62)],
            0.034,
            plate,
        )


def build():
    platform()
    roof()
    seating()
    sign()
    for b in batches:
        b.verts = [V(v) * 0.5 for v in b.verts]
        b.bevel *= 0.5


if __name__ == "__main__":
    target = Path(sys.argv[sys.argv.index("--") + 1])
    target.mkdir(parents=True, exist_ok=True)
    cook("wayside", build, target)
