"""Original bridge equipment for the capital watch floor.

Run blender -b --factory-startup -P tools/ship/watchfloor.py
An optional -- path.bin writes the same kit to a different directory.
Right-handed, in metres. +Y is up, and the seated operator looks along -Z.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as c
from castings import Matrix, Vector, pipe, plate, rail, signs, web

blue, silk, seal, black = 0x405369, 0x697A86, 0x152131, 0x101821
titanium, bronze, copper = 0xA6AAAE, 0xAE9363, 0xC66933
alloy, zinc, matt, rim = 0x414C59, 0x667886, 0x29323B, 0xA0B6C4
navy, cloth, joint, band = 0x202934, 0x2C3C50, 0x131D2A, 0x947240
milk, ice, lamp, hot = 0xDCF2FF, 0x76DFFF, 0xFFA952, 0xFF4B32


def turned(at, pitch=0, yaw=0):
    return Matrix.Translation(at) @ Matrix.Rotation(yaw, 4, "Y") @ Matrix.Rotation(pitch, 4, "X")


def adjust(first, matrix):
    c.bm.verts.ensure_lookup_table()
    for i in range(first, len(c.bm.verts)):
        v = c.bm.verts[i]
        v.co = matrix @ v.co


def loft(rows, paint, sides=12):
    # Elliptical cross sections of fabric, padding and suit seals.
    pts = []
    for x, y, z, w, d in rows:
        for i in range(sides):
            a = i * math.tau / sides
            pts.append((x + w * math.cos(a), y, z - d * math.sin(a)))
    first = (len(rows) - 1) * sides
    faces = [list(reversed(range(sides))), list(range(first, first + sides))]
    for i in range(len(rows) - 1):
        for j in range(sides):
            a, b = i * sides + j, i * sides + (j + 1) % sides
            faces.append([a, b, b + sides, a + sides])
    c.skin(pts, faces, paint)


def headset():
    loft(
        [(0, -0.056, 0.003, 0.081, 0.074), (0, 0.016, 0, 0.068, 0.069), (0, 0.098, -0.008, 0.079, 0.081)],
        joint,
    )
    loft(
        [
            (0, 0.045, -0.031, 0.064, 0.074),
            (0, 0.082, -0.024, 0.093, 0.108),
            (0, 0.178, 0, 0.114, 0.119),
            (0, 0.24, 0.006, 0.094, 0.098),
            (0, 0.27, 0.008, 0.054, 0.057),
            (0, 0.274, 0.008, 0.036, 0.04),
        ],
        navy,
        16,
    )
    loft(
        [
            (0, 0.15, -0.005, 0.118, 0.129),
            (0, 0.19, -0.002, 0.117, 0.125),
            (0, 0.197, 0.001, 0.113, 0.122),
        ],
        black,
        16,
    )
    plate(0, 0.184, -0.094, 0.183, 0.054, 0.076, seal, 0.014, 0.004)
    plate(0, 0.181, -0.134, 0.146, 0.006, 0.006, ice, mode=2)
    plate(0, 0.11, 0.11, 0.114, 0.041, 0.024, joint, 0.01)
    plate(0, 0.114, 0.124, 0.068, 0.006, 0.005, zinc)
    for s in signs:
        rail((s * 0.084, 0.137, 0.001), (s * 0.129, 0.137, 0.001), 0.113, black, n=12)
        rail((s * 0.123, 0.137, 0.001), (s * 0.136, 0.137, 0.001), 0.086, silk, n=12)
        rail((s * 0.136, 0.137, 0.001), (s * 0.14, 0.137, 0.001), 0.065, alloy, n=10)
        pipe(
            [
                (s * 0.13, 0.139, 0),
                (s * 0.122, 0.22, 0),
                (s * 0.089, 0.269, 0.003),
                (s * 0.048, 0.28, 0),
                (0, 0.28, 0),
            ],
            0.018,
            zinc,
        )
    pipe([(0.13, 0.142, -0.02), (0.124, 0.082, -0.12), (0.04, 0.081, -0.158)], 0.012, black)
    # Armoured comms cups and the rear optical alignment bar.
    for s in signs:
        rail((s * 0.139, 0.137, 0.001), (s * 0.148, 0.137, 0.001), 0.046, black, n=10)
        rail((s * 0.148, 0.137, 0.001), (s * 0.151, 0.137, 0.001), 0.023, ice, mode=2, n=10)
        plate(s * 0.076, 0.144, 0.097, 0.027, 0.047, 0.038, seal, 0.008)
        plate(s * 0.072, 0.145, 0.118, 0.021, 0.009, 0.007, bronze)
        pipe(
            [
                (s * 0.115, 0.118, 0.038),
                (s * 0.107, 0.097, 0.078),
                (s * 0.058, 0.065, 0.086),
                (s * 0.046, 0.002, 0.077),
            ],
            0.01,
            joint,
            n=6,
        )
    for j in range(4):
        plate(0, 0.141 + j * 0.009, 0.125, 0.068, 0.006, 0.009, alloy)
    plate(0, 0.111, 0.126, 0.049, 0.006, 0.006, ice, mode=2)
    c.finish("headset")


def crew(standing):
    y = 1.02 if standing else 0.551
    h = y + 0.527
    loft(
        [
            (0, y - 0.11, 0, 0.143, 0.1),
            (0, y, 0, 0.171, 0.113),
            (0, y + 0.108, -0.012, 0.144, 0.096),
            (0, y + 0.217, -0.023, 0.158, 0.093),
            (0, h - 0.129, -0.046, 0.2, 0.124),
            (0, h - 0.061, -0.046, 0.23, 0.113),
            (0, h - 0.023, -0.055, 0.193, 0.107),
            (0, h + 0.004, -0.06, 0.105, 0.082),
        ],
        cloth,
        16,
    )
    for i in (0, 1):
        z = -0.048
        loft(
            [(0, h - 0.014 + i * 0.041, z, 0.135, 0.125), (0, h + 0.024 + i * 0.024, z, 0.132, 0.117)],
            [joint, silk][i],
        )
    loft([(0, y + 0.064, -0.009, 0.168, 0.114), (0, y + 0.121, -0.01, 0.164, 0.108)], joint)
    for s in signs:
        pipe(
            [
                (s * 0.128, h - 0.021, -0.112),
                (s * 0.125, h - 0.021, 0.036),
                (s * 0.101, h - 0.121, 0.071),
                (s * 0.082, y + 0.1, 0.091),
            ],
            0.038,
            navy,
        )
        plate(s * 0.107, h - 0.077, 0.061, 0.045, 0.029, 0.012, band, 0.003)
        plate(s * 0.163, y + 0.105, 0.02, 0.039, 0.09, 0.081, joint, 0.01)
        a = s * 0.215
        elbow = (s * 0.275, y + 0.218, -0.105)
        wrist = (s * 0.236, y + 0.256 + (s + 1) * 0.016, -0.392)
        rail((a, h - 0.072, -0.042), elbow, 0.131, cloth, n=10)
        loft(
            [
                (a, h - 0.189, -0.06, 0.072, 0.072),
                (a, h - 0.058, -0.049, 0.076, 0.084),
                (s * 0.201, h - 0.033, -0.04, 0.063, 0.062),
            ],
            navy,
        )
        rail((s * 0.227, h - 0.115, -0.06), (s * 0.231, h - 0.139, -0.063), 0.163, band, n=10)
        rail(elbow, wrist, 0.107, cloth, n=10)
        rail(wrist, (s * 0.232, wrist[1], -0.349), 0.11, black, n=10)
        plate(s * 0.226, wrist[1], -0.446, 0.103, 0.065, 0.152, navy, 0.025, 0.011)
        plate(s * 0.252, y + 0.226, -0.09, 0.117, 0.109, 0.108, joint, 0.034, 0.009)
        knee = (s * 0.132, 0.51 if standing else 0.45, -0.027 if standing else -0.374)
        rail((s * 0.092, y - 0.008, 0), knee, 0.161, navy, n=10)
        plate(*knee, 0.163, 0.134, 0.149, joint, 0.045, 0.011)
        z = s * 0.106 if standing else -0.47
        rail(knee, (s * 0.124, 0.092, z), 0.128, cloth, n=10)
        plate(s * 0.127, 0.071, z - 0.067, 0.137, 0.134, 0.273, black, 0.04, 0.009)
        # Joint seals, wrist boxes, glove fingers and boots.
        plate(s * 0.11, y + 0.084, 0.077, 0.038, 0.048, 0.021, zinc, 0.009)
        plate(s * 0.134, y + 0.113, 0.058, 0.045, 0.056, 0.052, matt, 0.01, 0.004)
        plate(s * 0.218, wrist[1] + 0.056, -0.366, 0.073, 0.023, 0.069, alloy, 0.011, 0.004)
        plate(s * 0.218, wrist[1] + 0.07, -0.366, 0.046, 0.006, 0.04, ice, mode=4)
        for j in range(4):
            plate(
                s * (0.182 + 0.024 * j),
                wrist[1] - 0.007,
                -0.518,
                0.024,
                0.038,
                0.069,
                joint,
                0.009,
                0.005,
            )
        for j in range(3 if standing else 1):
            plate(s * 0.215, h - 0.089 - 0.018 * j, 0.029, 0.08, 0.009, 0.014, bronze)
        plate(s * 0.197, h - 0.046, -0.025, 0.107, 0.027, 0.128, alloy, 0.011, 0.004)
        if standing:
            plate(s * 0.127, 0.129, z + 0.01, 0.136, 0.057, 0.132, navy, 0.023)
            plate(s * 0.136, 0.374, z * 0.31, 0.163, 0.056, 0.151, seal, 0.014)
    plate(0, h - 0.222, 0.079, 0.142, 0.268, 0.056, navy, 0.031, 0.009)
    plate(0, h - 0.236, 0.107, 0.109, 0.173, 0.022, seal, 0.01, 0.004)
    plate(0, h - 0.173, 0.12, 0.061, 0.026, 0.009, band)
    for j in range(4):
        plate(0, h - 0.286 + j * 0.022, 0.123, 0.081, 0.009, 0.011, alloy)
    pipe(
        [
            (0.033, h - 0.19, 0.103),
            (0.092, h - 0.136, 0.134),
            (0.141, h - 0.067, 0.096),
            (0.154, h - 0.004, 0.021),
        ],
        0.015,
        joint,
    )
    if standing:
        first = len(c.bm.verts)
        plate(0, 0, -0.023, 0.45, 0.29, 0.046, matt, 0.034, 0.01)
        plate(0, 0, 0.005, 0.416, 0.253, 0.015, black, 0.015)
        plate(0, 0, 0.015, 0.384, 0.219, 0.006, ice, 0.011, mode=4)
        for j in range(5):
            plate(
                -0.164 + j * 0.028,
                -0.12,
                0.015,
                0.018,
                0.006,
                0.005,
                (lamp, zinc, ice, milk, zinc)[j],
                mode=3,
            )
        adjust(first, turned((0, y + 0.33, -0.478), pitch=-0.786))
    c.finish("officer" if standing else "operator")


def seat():
    rail((0, 0.02, 0), (0, 0.048, 0), 0.53, seal, n=14)
    rail((0, 0.04, 0), (0, 0.314, 0), 0.194, zinc, n=12)
    rail((0, 0.195, 0), (0, 0.36, 0), 0.251, matt, n=12)
    plate(0, 0.346, 0, 0.536, 0.09, 0.429, alloy, 0.035, 0.014)
    plate(0, 0.409, -0.03, 0.476, 0.113, 0.441, black, 0.04, 0.012)
    web(
        [(-0.212, 0.394), (-0.206, 0.85), (-0.147, 0.973), (0.147, 0.973), (0.206, 0.85), (0.212, 0.394)],
        0.118,
        0.205,
        matt,
        0.022,
    )
    plate(0, 0.708, 0.129, 0.394, 0.537, 0.134, navy, 0.057, 0.016)
    plate(0, 0.655, 0.211, 0.313, 0.359, 0.029, joint, 0.035, 0.008)
    for j in range(5):
        plate(0, 0.667 + j * 0.034, 0.235, 0.22, 0.013, 0.013, alloy, 0.003)
    for s in signs:
        rail((s * 0.211, 0.415, 0.119), (s * 0.236, 0.704, -0.058), 0.052, zinc, 0.096)
        plate(s * 0.256, 0.673, -0.067, 0.103, 0.074, 0.37, black, 0.018, 0.007)
        plate(s * 0.197, 0.701, 0.19, 0.036, 0.357, 0.065, silk, 0.014, 0.004)
        plate(s * 0.082, 0.877, 0.21, 0.092, 0.018, 0.007, bronze)
    plate(0, 0.54, 0.236, 0.118, 0.013, 0.008, ice, mode=2)
    c.finish("seat")


def monitor(x, y, z, width, height, yaw=0, pitch=-0.12):
    start = len(c.bm.verts)
    plate(0, 0, -0.038, width + 0.055, height + 0.052, 0.078, matt, 0.026, 0.006)
    plate(0, 0, -0.003, width + 0.023, height + 0.028, 0.014, seal, 0.009, 0.003)
    plate(0, 0, 0.006, width, height, 0.008, ice, 0.006, mode=4)
    plate(-width * 0.321, height * 0.5 + 0.012, 0.009, width * 0.26, 0.005, 0.004, lamp, mode=2)
    for i in range(3):
        plate(
            width * 0.3 + i * 0.026,
            -height * 0.5 - 0.015,
            0.009,
            0.012,
            0.006,
            0.004,
            (lamp, milk, ice)[i],
            mode=3,
        )
    adjust(start, turned((x, y, z), pitch, yaw))


def console():
    plate(0, 0.073, -0.847, 1.423, 0.129, 0.516, seal, 0.039, 0.009)
    plate(0, 0.333, -0.853, 1.226, 0.524, 0.333, alloy, 0.065, 0.014)
    plate(0, 0.541, -0.729, 1.332, 0.342, 0.311, matt, 0.018, 0.015)
    plate(0, 0.736, -0.735, 1.52, 0.102, 0.633, rim, 0.035, 0.009)
    plate(0, 0.768, -0.732, 1.49, 0.072, 0.635, black, 0.017, 0.008)
    plate(0, 0.968, -0.957, 1.375, 0.469, 0.138, seal, 0.041, 0.01)
    for s in signs:
        x = s * 0.598
        pipe([(x, 0.094, -0.564), (x, 0.609, -0.556), (x, 0.687, -0.425)], 0.055, zinc)
        plate(s * 0.712, 0.644, -0.537, 0.08, 0.151, 0.273, alloy, 0.025, 0.007)
        plate(s * 0.581, 0.793, -0.667, 0.22, 0.039, 0.261, blue, 0.011)
        plate(s * 0.57, 0.723, -0.417, 0.245, 0.016, 0.014, lamp, mode=2)
        for i in range(6):
            plate(
                x,
                0.819,
                -0.739 + i * 0.025,
                0.153,
                0.011,
                0.012,
                (ice, milk, blue, blue, lamp, black)[i],
                mode=3 if i in (0, 4) else 0,
            )
        monitor(s * 0.515, 1.051, -0.769, 0.339, 0.31, -s * 0.369)
    monitor(0, 1.074, -0.858, 0.593, 0.351)
    monitor(0.012, 0.827, -0.622, 0.392, 0.215, pitch=-1.332)
    for i in range(14):
        for j in range(3):
            plate(
                -0.325 + i * 0.05,
                0.812,
                -0.493 + j * 0.023,
                0.039,
                0.016,
                0.015,
                zinc if j == 0 else blue,
            )
    c.finish("console")


def compartment():
    # Tall interchangeable avionics cupboards lining the flank galleries.
    plate(0, 1.14, -0.238, 1.27, 2.27, 0.461, matt, 0.095, 0.024)
    for s in signs:
        rail((s * 0.586, 0.17, 0.071), (s * 0.586, 2.13, 0.071), 0.05, zinc, n=8)
        plate(s * 0.557, 0.184, 0.011, 0.09, 0.23, 0.162, alloy, 0.027, 0.006)
        plate(s * 0.539, 2.111, 0.011, 0.114, 0.127, 0.161, alloy, 0.019, 0.005)
    for i in range(8):
        y = 0.218 + i * 0.236
        plate(0, y, -0.002, 1.04, 0.223, 0.087, (blue, matt, alloy)[i % 3], 0.011, 0.008)
        plate(0.115, y, 0.051, 0.591, 0.161, 0.036, black, 0.011, 0.004)
        for s in signs:
            rail((s * 0.455, y - 0.073, 0.079), (s * 0.455, y + 0.071, 0.079), 0.027, zinc, n=8)
        for j in range(4):
            plate(0.16, y + 0.049 - 0.033 * j, 0.076, 0.391, 0.016, 0.018, matt)
        if i % 3:
            plate(-0.281, y, 0.053, 0.161, 0.073, 0.018, ice, mode=4)
        else:
            for j in range(4):
                plate(
                    -0.36 + j * 0.052,
                    y + 0.014,
                    0.051,
                    0.031,
                    0.016,
                    0.012,
                    (ice, blue, lamp, milk)[j],
                    mode=3 if j != 1 else 0,
                )
    plate(0, 2.045, 0.033, 0.927, 0.054, 0.092, black)
    plate(0, 2.049, 0.081, 0.764, 0.029, 0.009, milk, mode=2)
    # Slide-out power drawer and two insulated trunks directly above
    # the latches. The feeds bend back into the overhead tray.
    plate(0, 2.513, -0.213, 1.263, 0.626, 0.488, alloy, 0.037, 0.009)
    plate(0, 2.519, 0.033, 1.17, 0.533, 0.077, seal, 0.027, 0.009)
    plate(-0.337, 2.524, 0.069, 0.429, 0.439, 0.042, blue, 0.026, 0.008)
    for i in range(7):
        plate(-0.341, 2.392 + i * 0.049, 0.094, 0.324, 0.039, 0.023, matt, 0.009, 0.004)
        plate(-0.341, 2.382 + i * 0.049, 0.108, 0.289, 0.012, 0.014, black)
    plate(0.252, 2.525, 0.076, 0.524, 0.417, 0.046, zinc, 0.035, 0.006)
    plate(0.241, 2.511, 0.096, 0.479, 0.352, 0.043, matt, 0.021, 0.006)
    plate(0.319, 2.558, 0.121, 0.258, 0.181, 0.014, black)
    plate(0.313, 2.561, 0.131, 0.221, 0.141, 0.008, ice, mode=4)
    for x, color in ((0.083, copper), (0.157, blue), (0.537, alloy)):
        rail((x, 2.477, 0.118), (x, 2.477, 0.162), 0.068, black, n=10)
        pipe(
            [
                (x, 2.477, 0.156),
                (x, 2.47, 0.216),
                (x, 2.405, 0.252),
                (x, 2.303, 0.246),
                (x, 2.254, 0.195),
                (x, 2.239, 0.062),
            ],
            0.027,
            color,
        )
        rail((x, 2.478, 0.151), (x, 2.478, 0.203), 0.052, titanium, n=10)
    for s in signs:
        for j in range(2):
            x = s * (0.508 - 0.203 * j)
            tube = alloy if j == 0 else bronze
            pipe(
                [
                    (x, 2.767, -0.17),
                    (x, 2.84, -0.17),
                    (x, 2.946, -0.073),
                    (x, 3.11, 0.017),
                    (x, 3.48, 0.017),
                    (x, 3.643, -0.16),
                    (x, 4.04, -0.43),
                ],
                0.114,
                tube,
                10,
            )
            for y, z in ((2.814, -0.17), (3.164, 0.017), (3.434, 0.017)):
                rail((x, y - 0.043, z), (x, y + 0.043, z), 0.158, matt, n=10)
                rail((x, y - 0.016, z), (x, y + 0.016, z), 0.162, zinc, n=10)
        plate(s * 0.46, 2.294, 0.097, 0.131, 0.035, 0.025, bronze)
        plate(s * 0.458, 2.297, 0.114, 0.081, 0.008, 0.012, hot, mode=3)
    plate(0, 2.967, -0.072, 0.35, 0.29, 0.253, matt, 0.05, 0.011)
    for i in range(4):
        plate(0, 2.898 + i * 0.049, 0.061, 0.259, 0.029, 0.041, zinc, 0.005)
    c.finish("avionics")


if __name__ == "__main__":
    seat()
    console()
    crew(False)
    crew(True)
    headset()
    compartment()
    out = (
        Path(sys.argv[sys.argv.index("--") + 1])
        if "--" in sys.argv
        else c.root / "web/media/watchfloor.bin"
    )
    c.pack(out, ray_scale=0.012)
