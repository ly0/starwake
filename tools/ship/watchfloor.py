"""Original bridge equipment for the capital watch floor.

Run blender -b --factory-startup -P tools/ship/watchfloor.py
An optional -- path.bin writes the same kit to a different directory.
Right-handed, in metres. +Y is up, and the seated operator looks along -Z.
"""

import math
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as c
from castings import Matrix, Vector, pipe, plate, rail, signs, web
from watchsuit import crew, headset, detail, distant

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


def seat_lock():
    # Riveted seat track, shock absorber and lumbar adjustment.
    for s in signs:
        x = s * 0.168
        plate(x, 0.022, -0.024, 0.041, 0.033, 0.568, seal, 0.007, mode=detail(0, 3, fine=True))
        plate(x, 0.037, -0.024, 0.018, 0.015, 0.54, zinc, mode=detail(0, 3, fine=True))
        pipe(
            [
                (s * 0.128, 0.45, 0.19),
                (s * 0.136, 0.371, 0.215),
                (s * 0.144, 0.281, 0.17),
                (s * 0.139, 0.237, 0.096),
                (s * 0.09, 0.222, 0.071),
            ],
            0.026,
            black,
            mode=detail(fine=True),
        )
        rail(
            (s * 0.166, 0.714, 0.178),
            (s * 0.233, 0.714, 0.188),
            0.112,
            black,
            n=12,
            mode=detail(0, 2, fine=True),
        )
        rail(
            (s * 0.223, 0.714, 0.189),
            (s * 0.24, 0.714, 0.193),
            0.088,
            bronze,
            n=12,
            mode=detail(0, 3, fine=True),
        )
        rail((s * 0.233, 0.714, 0.19), (s * 0.252, 0.714, 0.192), 0.058, seal, n=8, mode=detail(fine=True))
    for i in range(4):
        y = 0.121 + i * 0.024
        rail((0, y, 0), (0, y + 0.013, 0), 0.211, black, n=16, mode=detail(0, 2, fine=True))


def fittings():
    # Hooded key backlights. Keep the key tops and both wrists at
    # actual keyboard height rather than placing a flat decal here.
    for i in range(14):
        x = -0.325 + i * 0.05
        for j in range(3):
            z = -0.493 + j * 0.023
            plate(
                x,
                0.821,
                z,
                0.019 if i % 3 else 0.01,
                0.0019,
                0.0045,
                milk if i < 11 else lamp,
                mode=detail(0, 3, 2, True),
            )
    for s in signs:
        for j in range(3):
            x = s * (0.421 + j * 0.112)
            z = -0.484
            m = detail(0, 3, fine=True)
            rail((x, 0.802, z), (x, 0.815, z), 0.091, alloy, n=16, mode=m)
            rail((x, 0.814, z), (x, 0.846, z), 0.068, seal, n=12, mode=m)
            rail((x, 0.844, z), (x, 0.855, z), 0.065, zinc, n=12, mode=m)
            plate(x, 0.856, z - 0.019, 0.006, 0.004, 0.024, lamp, mode=detail(0, 3, 2, True))
            for k in range(5):
                u = (k - 2) * 0.58 + j * 1.631
                plate(
                    x + 0.041 * math.sin(u),
                    0.816,
                    z + 0.041 * math.cos(u),
                    0.007,
                    0.004,
                    0.007,
                    ice if j else milk,
                    mode=detail(0, 3, 2, True),
                )
        x = s * 0.697
        pipe(
            [
                (x, 0.771, -0.47),
                (x, 0.835, -0.473),
                (x, 0.861, -0.526),
                (x, 0.861, -0.694),
                (x, 0.81, -0.746),
            ],
            0.024,
            zinc,
            n=10,
            mode=detail(0, 3),
        )
        for j in range(3):
            x = s * (0.423 + j * 0.027)
            pipe(
                [
                    (x, 0.461, -0.553),
                    (x, 0.603, -0.509),
                    (x, 0.666, -0.421),
                    (x, 0.612, -0.388),
                    (x, 0.459, -0.45),
                    (x, 0.359, -0.521),
                ],
                0.021,
                copper if j == 1 else black,
                n=8,
                mode=detail(0, 2, fine=True),
            )
        plate(s * 0.389, 0.428, -0.577, 0.391, 0.301, 0.064, seal, 0.021, 0.008, detail(0, 3))
        for j in range(8):
            plate(
                s * 0.389,
                0.321 + 0.031 * j,
                -0.541,
                0.293,
                0.021,
                0.021,
                alloy,
                0.006,
                mode=detail(0, 3, fine=True),
            )
        plate(s * 0.423, 0.165, -0.601, 0.357, 0.032, 0.059, black, mode=detail(0, 3))
        plate(s * 0.423, 0.162, -0.568, 0.27, 0.013, 0.009, lamp, mode=detail(0, 3, 2))
        for j in range(4):
            plate(
                s * 0.691,
                0.686 + j * 0.009,
                -0.413,
                0.047,
                0.004,
                0.004,
                bronze if j == 0 else zinc,
                mode=detail(0, 3, fine=True),
            )
    for i in range(7):
        x = (i - 3) * 0.131
        plate(x, 1.057, -1.037, 0.122, 0.292, 0.031, alloy, 0.009, mode=detail(0, 3, fine=True))
        for j in range(3):
            plate(x, 1.089 + j * 0.042, -1.059, 0.089, 0.024, 0.022, black, mode=detail(fine=True))
        plate(x, 0.951, -1.056, 0.087, 0.008, 0.011, lamp if i % 3 == 0 else ice, mode=detail(0, 3, 3))


def latches():
    for j in range(8):
        y = 0.218 + j * 0.236
        m = detail(0, 3, fine=True)
        for s in signs:
            for h in [-0.064, 0.064]:
                a, b = s * 0.455, y + h
                rail((a, b, 0.031), (a, b, 0.082), 0.042, zinc, n=8, mode=m)
                rail((a, b, 0.08), (a, b, 0.093), 0.027, seal, n=6, mode=m)
        if j % 2:
            plate(0.31, y, 0.094, 0.117, 0.136, 0.021, bronze, 0.006, mode=m)
            for k in range(3):
                plate(0.303, y + 0.033 - k * 0.033, 0.107, 0.081, 0.012, 0.012, seal, mode=m)
        else:
            for i in range(3):
                plate(
                    0.004 + 0.066 * i,
                    y + 0.063,
                    0.089,
                    0.043,
                    0.011,
                    0.004,
                    (lamp, milk, ice)[i],
                    mode=detail(0, 3, 3, True),
                )
        plate(-0.319, y - 0.062, 0.052, 0.122, 0.018, 0.009, bronze if j % 4 else copper, mode=m)
    for s in signs:
        x = s * 0.59
        pipe(
            [
                (x, 2.974, -0.237),
                (x, 2.879, 0.014),
                (x, 2.812, 0.099),
                (x, 2.551, 0.12),
                (x, 2.29, 0.122),
                (x, 2.187, 0.033),
            ],
            0.036,
            copper if s > 0 else zinc,
            n=10,
            mode=detail(0, 2),
        )


def seat():
    seat_lock()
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
        rail((s * 0.211, 0.415, 0.119), (s * 0.236, 0.665, -0.058), 0.052, zinc, 0.096)
        plate(s * 0.256, 0.624, -0.067, 0.103, 0.074, 0.37, black, 0.018, 0.007)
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
    fittings()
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
    latches()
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


def distant_equipment():
    # The silhouettes across the well retain exposed glass and lamp
    # circuits. Hide the blind faces of each cabinet's internal drawers.
    rail((0, 0, 0), (0, 0.39, 0), 0.248, alloy, n=8)
    plate(0, 0.397, -0.03, 0.49, 0.133, 0.437, black, 0.047)
    plate(0, 0.696, 0.144, 0.421, 0.563, 0.184, matt, 0.057)
    plate(0, 0.706, 0.236, 0.291, 0.324, 0.021, black, 0.033)
    plate(0, 0.57, 0.247, 0.148, 0.015, 0.009, ice, mode=2)
    for s in signs:
        plate(s * 0.256, 0.618, -0.061, 0.102, 0.081, 0.384, black, 0.024)
        rail((s * 0.201, 0.403, 0.117), (s * 0.243, 0.631, -0.043), 0.057, zinc, 0.116)
    c.finish("seatFar")

    plate(0, 0.077, -0.85, 1.42, 0.145, 0.49, seal, 0.041)
    plate(0, 0.411, -0.794, 1.296, 0.592, 0.337, alloy, 0.066)
    plate(0, 0.749, -0.731, 1.514, 0.097, 0.64, black, 0.024)
    plate(0, 0.973, -0.958, 1.395, 0.467, 0.129, seal, 0.042)
    plate(0, 0.839, -0.615, 0.39, 0.016, 0.208, ice, mode=4)
    plate(0, 1.075, -0.88, 0.658, 0.39, 0.071, matt, 0.024)
    plate(0, 1.075, -0.844, 0.594, 0.351, 0.007, ice, mode=4)
    for s in signs:
        first = len(c.bm.verts)
        plate(0, 0, -0.039, 0.392, 0.369, 0.083, seal, 0.023)
        plate(0, 0, 0.009, 0.339, 0.31, 0.009, ice, mode=4)
        adjust(first, turned((s * 0.515, 1.051, -0.769), -0.12, -s * 0.369))
        plate(s * 0.543, 0.82, -0.624, 0.19, 0.025, 0.193, blue, 0.009)
        plate(s * 0.552, 0.72, -0.413, 0.214, 0.011, 0.016, lamp, mode=2)
    for i in range(7):
        plate((i - 3) * 0.131, 0.951, -1.037, 0.087, 0.014, 0.032, lamp if i % 3 == 0 else ice, mode=3)
    c.finish("consoleFar")

    plate(0, 1.394, -0.202, 1.271, 2.79, 0.484, matt, 0.081)
    plate(0.065, 0.998, 0.043, 0.819, 1.869, 0.034, seal)
    for i in range(8):
        y = 0.218 + i * 0.236
        plate(0, y, 0.061, 1.016, 0.213, 0.069, (blue, matt, alloy)[i % 3], 0.016)
        plate(0.121, y, 0.096, 0.593, 0.142, 0.039, black)
        plate(-0.281, y, 0.101, 0.173, 0.071, 0.02, lamp if i % 3 == 0 else ice, mode=3 if i % 3 == 0 else 4)
        plate(0.121, y - 0.009, 0.121, 0.51, 0.031, 0.013, matt)
    plate(0, 2.049, 0.078, 0.762, 0.039, 0.017, milk, mode=2)
    plate(0, 2.524, 0.056, 1.094, 0.472, 0.087, seal, 0.043)
    plate(0.313, 2.561, 0.109, 0.221, 0.148, 0.02, ice, mode=4)
    for s in signs:
        rail((s * 0.586, 0.17, 0.071), (s * 0.586, 2.13, 0.071), 0.051, zinc, n=6)
        for k in range(2):
            x = s * (0.508 - 0.203 * k)
            pipe(
                [(x, 2.73, -0.16), (x, 3.037, 0.014), (x, 3.45, 0.014), (x, 4.04, -0.43)],
                0.116,
                alloy if k == 0 else bronze,
                n=6,
            )
            rail((x, 3.15, 0.014), (x, 3.21, 0.014), 0.153, zinc, n=6)
    c.finish("avionicsFar")


if __name__ == "__main__":
    seat()
    console()
    crew(False)
    crew(True)
    headset()
    compartment()
    distant(False)
    distant(True)
    distant_equipment()
    out = (
        Path(sys.argv[sys.argv.index("--") + 1]) if "--" in sys.argv else c.root / "web/media/watchfloor.bin"
    )
    c.pack(out, ray_scale=0.012)
