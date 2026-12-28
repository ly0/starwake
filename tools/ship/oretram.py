"""A-01 twin-track ore haulage and suspended service pods. Metres, Y up.

blender -b --factory-startup --python tools/ship/oretram.py
Append -- path/to/haulage.blend to keep a full and a returning consist.
"""

from math import cos, sin, pi
from pathlib import Path
import sys
from random import Random

import bpy
from mathutils import Vector, Matrix

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as mill
from castings import (
    aluminium,
    amber,
    basalt,
    brass,
    edge,
    enamel,
    finish,
    frost,
    hot,
    iron,
    lamp,
    oxide,
    pipe,
    plate,
    rail,
    rim,
    shadow,
    signs,
    skin,
    steel,
    web,
)

signal, lead, slate, cream = 0xA64E2D, 0x485862, 0x22333E, 0xB9B5A5
tyre, tar, buff, garnet = 0x292728, 0x33373B, 0xE29E45, 0x873C26


def cheek(profile, z, d, paint, bevel=0, mode=0):
    web(profile, z - d / 2, z + d / 2, paint, bevel, mode)


def light(x, y, z, dx, dy, dz, col, cut=0):
    plate(x, y, z, dx, dy, dz, col, cut, mode=2)


def drum(x, y, z, s, r, far=False):
    for d, rad, setback, col, mode in (
        (0.54, 1.0, 0.15, shadow, 0),
        (0.21, 0.89, 0.44, steel, 1),
        (0.25, 0.7, 0.57, basalt, 0),
        (0.31, 0.35, 0.66, aluminium, 1),
    ):
        rail(
            (x, y, z + s * r * (setback - d / 2)),
            (x, y, z + s * r * (setback + d / 2)),
            2 * rad * r,
            col,
            mode=mode,
            n=12,
        )
        if far:
            return
    rim(x, y, z + 0.73 * s * r, 0.521 * r, 0.17 * r, 0.052 * r, brass, 12, 1)
    for i in range(6):
        a = i * pi / 3
        X, Y = x + 0.59 * r * cos(a), y + 0.59 * r * sin(a)
        rail((X, Y, z + 0.68 * s * r), (X, Y, z + 0.775 * s * r), 0.124 * r, edge, n=6, mode=1)


def chassis(far):
    # Running shoes sit on the 7.92 m minimum track. The side gears
    # carry the two tip pivots and the pump loop, not the monorail.
    plate(-0.5, 3.86, 0, 91.1, 3.04, 14.1, tar, 0.78, 0 if far else 0.16)
    plate(-0.5, 5.45, 0, 91.4, 0.53, 16.11, steel, bevel=0 if far else 0.09, mode=1)
    for x in (-36, -13, 11, 35):
        plate(x, 0.68, 0, 14, 1.36, 7.48, tyre, 0.31)
        plate(x, 1.9, 0, 11.5, 1.33, 11, iron, 0.42)
        for s in signs:
            if far:
                continue
            z = s * 3.38
            plate(x, 0.36, z, 13.78, 0.43, 0.8, aluminium, 0.18, mode=1)
            for d in signs:
                X = x + 4.4 * d
                plate(X, 2.23, s * 6.22, 3.81, 2.85, 1.93, basalt, 0.53, 0.093)
                drum(X, 2.13, s * 7.11, s, 1.15)
            plate(x, 2.64, s * 7.29, 5.23, 0.74, 1.33, steel, 0.21, 0.07, 1)
            plate(x, 2.11, s * 7.41, 3.61, 0.31, 0.84, oxide)
    for s in signs:
        plate(-0.6, 4.76, s * 7.88, 89.13, 0.76, 0.56, iron)
        for x in (-37.21, -14.11, 9.31, 33.41):
            plate(x, 4.83, s * 8.13, 10, 0.47, 0.47, signal)
            light(x + 4.02, 4.85, s * 8.36, 1.61, 0.31, 0.17, lamp)
        if far:
            continue
        for k in range(4):
            x = -34.5 + 22.1 * k
            plate(x, 4.03, s * 7.37, 19.83, 0.83, 0.59, basalt, 0.3)
            for j in range(5):
                plate(x + 3.96 * (j - 2), 4.11, s * 7.66, 0.57, 1.94, 0.51, steel, 0.14)
        pipe(
            [(-43, 4.2, 7.94 * s), (-42, 3.39, 7.94 * s), (23, 3.39, 7.94 * s), (24, 4.29, 7.94 * s)],
            0.27,
            oxide,
        )
        for i in range(3):
            x = -28 + 23 * i
            plate(x, 2.64, 0, 8.45, 0.64, 12, iron)
            for j in range(7):
                plate(x + (0.97 * j - 3), 2.26, s * 3.48, 0.54, 0.57, 5.2, steel)
    for s in signs:
        x = s * 45.8
        plate(x, 3.43, 0, 1.71, 3.26, 12.5, iron, 0.37)
        for t in signs:
            plate(x + s * 0.679, 3.35, t * 4.1, 0.67, 2.62, 2.2, tyre)
            light(x + s * 0.86, 4.84, t * 5.15, 0.38, 0.45, 1.36, frost if s > 0 else hot)
            if not far:
                plate(x + s * 0.556, 2.93, t * 1.72, 1.03, 1.76, 1.19, steel, 0.44, 0.1, 1)
    if not far:
        # Buffer beam, twin compressed air loops, release latch and steps.
        for s in signs:
            for end in signs:
                z = 2.911 * s
                plate(end * 46.651, 3.43, z, 0.347, 2.461, 2.126, basalt, 0.128)
                pipe(
                    [
                        (end * 46.433, 4.73, z),
                        (end * 46.827, 4.25, z),
                        (end * 46.826, 2.759, z + 0.43 * s),
                        (end * 46.731, 2.349, z),
                        (end * 46.641, 2.475, z - 0.364 * s),
                        (end * 46.449, 3.808, z - 0.409 * s),
                    ],
                    0.236,
                    oxide,
                )
                plate(end * 46.03, 2.71, s * 5.87, 1.63, 0.471, 1.11, steel, 0.157, 0.057, 1)
                for i in range(4):
                    plate(end * 46.192, 3.23 + 0.319 * i, s * 5.87, 1.301, 0.137, 1.12, aluminium, mode=1)
                if s > 0:
                    rail((end * 46.44, 3.44, 0), (end * 46.938, 3.44, 0), 1.97, tyre, n=8)
                if s > 0:
                    rail((end * 46.57, 3.44, 0), (end * 46.967, 3.44, 0), 1.097, steel, mode=1, n=8)
            for j in range(7):
                X = -35.53 + j * 8.77
                plate(X, 5.767, 7.646 * s, 8.063, 0.136, 1.21, tar, 0.056)
                plate(X, 6.379, 8.531 * s, 0.103, 1.352, 0.137, iron)
                plate(X, 6.379, 8.957 * s, 1.062, 0.43, 0.679, tar, 0.118)
                rail((X, 6.42, 8.36 * s), (X, 6.42, 9.396 * s), 0.361, steel, n=6, mode=1)
            for j in range(2):
                plate(-9.31, 6.08 + j * 0.931, 8.579 * s, 54, 0.094, 0.126, brass, mode=1)
            plate(19.91, 6.39, 8.631 * s, 0.112, 1.351, 0.144, iron)
            plate(-36, 6.39, 8.631 * s, 0.112, 1.351, 0.144, iron)
    finish("far_chassis" if far else "chassis")


def cab(far):
    # Swept windscreen between the sacrificial nose and the overhung
    # ceramic roof. The raised rear compartment is a separate radiator.
    edge_cut = 0 if far else 0.17
    cheek(
        [(22.6, 5.47), (44.92, 5.47), (44.92, 9.11), (41.12, 12.88), (24, 12.88), (22.6, 11.34)],
        0,
        15.58,
        signal,
        edge_cut,
    )
    cheek([(27.17, 12.21), (41.25, 12.21), (37.41, 17.98), (27.17, 17.98)], 0, 13.87, slate, edge_cut)
    cheek(
        [(26, 17.36), (38.08, 17.36), (39.21, 18.06), (37.91, 18.88), (26.62, 18.88)],
        0,
        15.49,
        cream,
        edge_cut,
    )
    plate(24.07, 12.26, 0, 6.59, 12.5, 16.47, iron, 0.98, edge_cut)
    plate(24.07, 18.44, 0, 7.17, 1.13, 16.71, cream, 0.41, edge_cut)
    plate(44.87, 8.1, 0, 1.14, 3.24, 14.99, slate, 0.47, edge_cut)
    plate(42.59, 10.64, 0, 1.44, 1.28, 15.73, cream, 0.17)
    for s in signs:
        brow = [(30.83, 13.47), (40.91, 13.47), (38.33, 17.29), (31.43, 17.29), (30.83, 16.19)]
        cheek(brow, s * 6.94, 0.239, 0x305364, mode=3)
        plate(24.61, 12.57, s * 8.24, 4.39, 8.97, 0.439, shadow, 0.34)
        plate(35.79, 10.36, s * 7.83, 13.26, 1.28, 0.56, cream, 0.42, edge_cut)
        light(45.48, 8.41, s * 5.89, 0.35, 0.671, 2.44, frost)
        light(45.46, 7.62, s * 6.45, 0.323, 0.31, 1.41, lamp)
        light(37.98, 17.94, s * 7.81, 1.533, 0.341, 0.43, lamp)
        rail((40.853, 13.244, 3.31 * s), (38.218, 17.204, 3.31 * s), 0.441, 0x305364, 6.12, mode=3)
        if far:
            continue
        for i in range(4):
            plate(45.666, 8.417, s * (4.914 + i * 0.632), 0.17, 0.82, 0.093, iron)
        for j in range(7):
            plate(43.39, 10.88, s * (0.837 + 0.911 * j), 1.19, 0.84, 0.47, iron, 0.096, mode=1)
        for j in range(3):
            plate(45.465, 7.3 + j * 0.674, s * 2.1, 0.251, 0.25, 3.52, aluminium, mode=1)
        for j in range(2):
            a = 33.27 + j * 3.9
            rail((a + 0.48, 13.2, 7.17 * s), (a, 17.57, 7.17 * s), 0.23, steel, 0.316, 1)
        rail((41.447, 12.87, 6.77 * s), (38.21, 17.72, 6.77 * s), 0.557, cream, 0.85)
        plate(28.9, 13.985, 7 * s, 3.17, 6.32, 0.74, cream, 0.37, 0.084)
        plate(28.9, 13.73, 7.4 * s, 2.41, 5.987, 0.41, basalt, 0.23, 0.08)
        plate(28.89, 13.39, 7.65 * s, 2.11, 5.26, 0.37, steel, 0.16, 0.047)
        plate(28.89, 15.19, 7.88 * s, 1.533, 1.12, 0.16, shadow, 0.14, mode=3)
        plate(28.31, 13.48, 7.89 * s, 0.139, 0.67, 0.27, edge, mode=1)
        plate(28.81, 10.23, s * 8.27, 4.19, 0.38, 2.07, basalt, 0.141)
        for k in range(4):
            plate(28.69, 9.7 - k * 0.77, s * 8.573, 1.82, 0.162, 0.633, aluminium, mode=1)
        for k in signs:
            pipe(
                [
                    (28.64 + k * 1.216, 7, 8.074 * s),
                    (28.64 + k * 1.216, 7.35, 9.02 * s),
                    (28.64 + k * 1.216, 12.49, 9.02 * s),
                    (28.64 + k * 1.216, 12.84, 7.69 * s),
                ],
                0.179,
                brass,
            )
        for k in range(14):
            plate(24.61, 8.85 + k * 0.572, s * 8.53, 3.79, 0.212, 0.651, steel, mode=1)
        pipe(
            [
                (20.72, 9.48, 8.12 * s),
                (21.39, 10.27, 8.63 * s),
                (21.39, 16.08, 8.63 * s),
                (21.81, 16.47, 8.24 * s),
            ],
            0.517,
            oxide,
        )
        plate(34.35, 18.93, s * 4.94, 6.167, 0.171, 1.49, iron)
        for j in range(6):
            plate(32.28 + j * 0.83, 19.07, s * 4.94, 0.391, 0.27, 1.39, steel)
        plate(22.71, 19.16, s * 6.57, 1.39, 0.57, 1.21, slate, 0.18)
        light(22.71, 19.592, s * 6.57, 0.84, 0.43, 0.72, amber, 0.132)
    if not far:
        rail((41.447, 12.87, 0), (38.21, 17.72, 0), 0.391, steel, 0.37)
        plate(32.84, 19.125, 0, 7.6, 0.57, 6.42, aluminium, 0.22, 0.079, 1)
        plate(32.84, 19.43, 0, 6.11, 0.2, 5.21, slate, 0.067)
        for j in range(9):
            plate(30.28 + 0.64 * j, 19.58, 0, 0.27, 0.277, 4.74, steel)
    if not far:
        # Service hatch, guard and windscreen wipers follow the
        # inclination of the nose. The two mirrors are asymmetric.
        for s in signs:
            pipe(
                [
                    (38.19, 13.12, s * 7.02),
                    (40.61, 13.128, s * 8.1),
                    (42.041, 13.128, s * 8.1),
                    (42.991, 12.187, s * 8.1),
                    (44.99, 9.93, s * 7.76),
                    (46.11, 9.537, s * 6.655),
                    (46.11, 6.23, s * 6.655),
                    (44.87, 5.789, s * 6.655),
                ],
                0.223,
                steel,
                mode=1,
            )
            for j in range(2):
                pipe(
                    [
                        (44.14, 5.71, s * 5.43),
                        (45.97, 5.783, s * 5.43),
                        (46.119, 6.23, s * 5.43),
                        (46.119, 6.517 + j * 0.627, s * 5.43),
                        (46.119, 6.624 + j * 0.627, s * 6.67),
                    ],
                    0.154,
                    iron,
                )
                plate(45.53, 6.311 + j * 0.711, s * 2.291, 0.78, 0.238, 3.34, steel, mode=1)
            plate(45.19, 5.971, s * 5.06, 1.244, 0.386, 5.017, basalt, 0.15, 0.058)
            rail((41.242, 13.649, s * 4.37), (40.339, 15.18, s * 3.51), 0.199, tyre, 0.077)
            rail((40.337, 15.18, s * 2.216), (40.337, 15.18, s * 5.59), 0.122, tyre, 0.128)
            rail((41.052, 13.182, s * 3.756), (41.443, 13.654, s * 4.541), 0.218, steel, n=8)
            pipe(
                [
                    (37.643, 16.71, 7.141 * s),
                    (38.271, 16.88, 8.201 * s),
                    (39.661, 16.91, 9.217 * s),
                    (39.661, 15.82, 9.217 * s),
                ],
                0.175,
                iron,
            )
            plate(39.629, 15.318, s * 9.217, 0.548, 1.767, 1.077, slate, 0.186, 0.063)
            plate(39.322, 15.318, s * 9.217, 0.101, 1.491, 0.84, aluminium, mode=1)
            light(39.897, 15.058, s * 9.217, 0.16, 0.221, 0.891, amber, 0.04)
            pipe(
                [
                    (24.537, 19.03, s * 5.43),
                    (24.537, 19.977, s * 5.43),
                    (26.691, 19.977, s * 5.43),
                    (26.691, 18.769, s * 5.43),
                ],
                0.164,
                steel,
            )
            plate(25.388, 19.091, s * 3.59, 2.62, 0.22, 2.51, tar, 0.1)
            rail((25.388, 19.12, s * 3.59), (25.388, 19.45, s * 3.59), 2.11, steel, n=12)
            rail((25.388, 19.31, s * 3.59), (25.388, 19.50, s * 3.59), 1.72, lead, n=12)
            for t in signs:
                plate(25.388 + t * 0.598, 19.59, s * 3.59, 0.189, 0.224, 0.97, aluminium, 0.05, mode=1)
            pipe(
                [
                    (31.554, 9.177, 7.782 * s),
                    (31.554, 9.23, 8.473 * s),
                    (39.81, 9.23, 8.473 * s),
                    (42.839, 8.93, 8.473 * s),
                    (43.221, 8.31, 7.71 * s),
                ],
                0.177,
                steel,
            )
            plate(40.741, 7.493, s * 7.82, 2.237, 1.312, 0.416, tar, 0.339)
            for j in range(3):
                plate(40.741, 7.771 - 0.27 * j, s * 8.027, 1.673, 0.106, 0.221, steel)
        plate(23.133, 19.454, 0, 1.116, 0.927, 3.786, slate, 0.288, 0.09)
        for i in range(6):
            plate(23.111, 20.04, 1.359 - i * 0.546, 1.036, 0.333, 0.171, aluminium, 0.11)
    finish("far_cab" if far else "cab")


def hopper(far):
    # One piece folded into a pan, with an open cavity visible on the
    # downhill train. Trace the section up the outside and down the liner.
    corners = [(-1, -1), (-1, 1), (1, 1), (1, -1)]
    dims = [
        (9.36, 6.13, 5.76),
        (14.71, 16.67, 8.72),
        (14.71, 17.67, 8.72),
        (13.88, 17.67, 7.8),
        (8.55, 7.37, 5.03),
    ]
    pts = [(x * w, y, z * d) for w, y, d in dims for x, z in corners]
    skin(pts[:8], [[3, 2, 1, 0]] + [[i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i] for i in range(4)], signal)
    skin(
        pts[4:16],
        [[i, k + (i + 1 - k) % 4, k + (i + 1 - k) % 4 + 4, i + 4] for k in (0, 4) for i in range(k, k + 4)],
        steel,
        mode=1,
    )
    skin(pts[12:], [[i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i] for i in range(4)] + [[4, 5, 6, 7]], iron)
    plate(0, 5.91, 0, 20.53, 1.02, 13.52, basalt, 0.379)
    plate(0, 8.17, 0, 6.122, 5.11, 14.79, garnet, 0.719)
    for s in signs:
        z = s * 8.73
        plate(0, 17.17, z, 29.969, 1.07, 0.67, aluminium, 0.26, 0 if far else 0.098, 1)
        for k in signs:
            rail((9.48 * k, 6.12, 5.94 * s), (14.66 * k, 17.47, z), 1.14, lead, 1.14)
        if far:
            drum(0, 8.79, 7.11 * s, s, 2.72, True)
            continue
        for i in range(6):
            x = (i - 2.5) * 4.67
            plate(x, 17.07, s * 9.09, 3.61, 0.66, 0.41, steel, 0.191, 0.054, 1)
            plate(x + 0.27, 17.16, s * 9.33, 0.88, 0.823, 0.24, basalt, 0.096)
            if i not in (0, 5):
                rail((x, 6.47, 6.09 * s), (x, 16.82, z), 0.54, garnet, 0.766)
                rail((x, 6.71, 6.53 * s), (x, 16.72, 9.03 * s), 0.74, cream, 0.297, 1)
            if i in (0, 5):
                light(x, 16.91, 9.31 * s, 2.14, 0.23, 0.39, lamp)
        for i in range(9):
            x = 2.7 * (i - 4)
            rail((x, 13.91, 6.71 * s), (x, 17.58, 7.79 * s), 0.553, aluminium, 0.136, 1)
        for k in signs:
            X = k * 8
            plate(X, 6.94, 6.56 * s, 4.17, 2.79, 1.54, iron, 0.61, 0.154)
            rail((X, 7.52, 7.36 * s), (5.56 * k, 11.38, 7.86 * s), 0.818, basalt, n=8)
            rail((X, 7.52, 7.36 * s), (4.401 * k, 13.23, 8.09 * s), 0.381, steel, mode=1, n=8)
            plate(4.41 * k, 13.67, s * 8.08, 2.46, 1.07, 1.41, oxide, 0.226)
            pipe(
                [
                    (9.754 * k, 5.687, 7.156 * s),
                    (9.388 * k, 6.39, 8.41 * s),
                    (5.2 * k, 6.39, 8.41 * s),
                    (4.08 * k, 8.62, 8.41 * s),
                    (2.69 * k, 8.79, 8.41 * s),
                ],
                0.263,
                tyre,
            )
        drum(0, 8.79, 7.09 * s, s, 2.771)
        plate(0, 13.39, 8.16 * s, 4.04, 3.38, 1.41, lead, 0.41, 0.138)
        plate(0, 13.47, 8.89 * s, 3.17, 2.72, 0.39, cream, 0.33, 0.051)
        for k in (-1, 0, 1):
            rail((0.87 * k - 0.21, 12.53, s * 9.07), (0.87 * k + 0.42, 14.39, s * 9.07), 0.321, signal, 0.164)
        plate(14.74 * s, 17.09, 0, 0.77, 1.27, 17.722, iron, 0.189, 0.071)
        for k in signs:
            rail((9.73 * s, 6.11, 3.74 * k), (14.89 * s, 17.32, 3.74 * k), 0.58, lead, 0.74)
    finish("far_pan" if far else "pan")


def ore(far):
    rand = Random(42)
    n = 12 if far else 24
    rings = []
    for layer, (a, b, y) in enumerate([(13.44, 7.518, 16.87), (11.55, 5.61, 17.69), (6.83, 2.065, 19.28)]):
        for i in range(n):
            s, c = sin(i * 2 * pi / n), cos(i * 2 * pi / n)
            r = 1 / max(abs(c), abs(s))
            k = 1 if not layer else rand.uniform(0.89, 1.02)
            rings.append((c * a * r * k, y + rand.random() * 0.45, s * b * r * k))
    skin(
        rings,
        [[(i + 1) % n + k, i + k, i + k + n, (i + 1) % n + k + n] for k in (0, n) for i in range(n)]
        + [list(reversed(range(2 * n, 3 * n)))],
        0x765B44,
        mode=4,
    )
    # Angular chunks emerge through the fines. Keep the perimeter
    # inside the steel lip and flatten the crest under the loading gauge.
    if not far:
        for i in range(268):
            x = rand.uniform(-11.53, 11.53)
            z = rand.uniform(-5.42, 5.42)
            y = 17.53 + 1.85 * min(1, (11.93 - abs(x)) * 0.196, (6 - abs(z)) * 0.26)
            col = rand.choice([0x695949, 0x82583C, 0x493E33, 0x776557, 0x896A4C])
            a = rand.uniform(0.34, 1.37)
            b = rand.uniform(0.419, 1.14)
            ry = rand.uniform(0.39, 0.98)
            angle = rand.random() * pi
            belt = []
            for j in range(5):
                t = angle - 2 * pi * j / 5
                belt.append((x + cos(t) * a, y + rand.uniform(-0.37, 0.31), z + sin(t) * b))
            belt.extend([(x, y - 0.77, z), (x + a * 0.373, y + ry, z - 0.267 * b)])
            skin(
                belt,
                [[j, (j + 1) % 5, 6] for j in range(5)] + [[(j + 1) % 5, j, 5] for j in range(5)],
                col,
                mode=4,
            )
    finish("far_ore" if far else "ore")


# The hanging load runs 14.36 m inboard of the guide. Keep the collar
# in the gap above the lower return line, even at the crossbar stations.
inset = -14.36


def carriage(far):
    plate(0, 3.09, inset, 130.6, 2.07, 11.1, tar, 0.611)
    plate(0, 4.14, inset, 132.9, 0.87, 9.14, steel, 0.31)
    for x in (-43.68, 0, 43.68):
        plate(x, 8.01, 0, 27, 1.39, 8.19, shadow, 0.23)
        plate(x, 6.83, -1.42, 24.5, 1.49, 10.21, iron, 0.47)
        plate(x, 5.56, -8.19, 13.84, 1.53, 21.93, steel, 0.48)
        for s in signs:
            X = x + s * 8.79
            rail((X, 6.27, 1.17), (X, 2.06, -17.63), 1.3, lead, 1.87)
            if far:
                continue
            plate(X, 5.46, -1.12, 4.9, 2.51, 8.69, steel, 0.51, 0.13)
            drum(X, 5.52, 3.21, 1, 1.72)
            rail((X, 5.04, -3.17), (X, -2.28, -8.77), 1.4, iron, 2.24)
            rail((X, 4.91, -3.69), (X, -3.14, -9.06), 0.69, aluminium, 1.17, mode=1)
            rail((X, 5.45, -16.89), (X, 1.018, -20.29), 1.36, iron, 1.12)
            plate(X, 7.38, 0.08, 7.57, 1.67, 8.41, basalt, 0.31)
            plate(X, 7.46, 4.21, 6.84, 0.41, 0.54, signal)
            for k in signs:
                light(X + k * 2.95, 7.46, 4.39, 0.669, 0.367, 0.38, lamp)
        if not far:
            for z in (2.82, 1.06, -0.82, -2.36):
                plate(x, 4.68, z, 15, 1.18, 1.07, lead, 0.43)
            for i in range(6):
                X = x + (i - 2.5) * 1.81
                pipe(
                    [
                        (X, 6.27, -0.349),
                        (X, 3.55, -0.349),
                        (X, 2.4, -2.77),
                        (X, 1.72, -7.63),
                        (X, -0.09, -14.33),
                    ],
                    0.58,
                    oxide if not i % 3 else tyre,
                )
    for s in signs:
        X = s * 65.54
        plate(X, -4.71, inset, 6.76, 20.06, 15.26, slate, 2.36, 0 if far else 0.24)
        plate(X, -6.38, inset, 7.71, 11.4, 15.67, signal if s < 0 else enamel, 2.61, 0 if far else 0.23)
        plate(X + 0.79 * s, -2.92, inset, 6.71, 4.29, 14.89, shadow, 1.31)
        for u in signs:
            z = inset + 4.89 * u
            light(X + 4.17 * s, -2.434, z, 0.32, 0.93, 3.57, frost if s > 0 else hot)
            if far:
                continue
            plate(X, -0.07, inset + 7.43 * u, 3.1, 4.44, 0.711, steel, 0.41, 0.091)
            plate(X, 0.17, inset + 7.8 * u, 2.24, 2.34, 0.334, basalt, 0.43, mode=3)
            light(X + 3.81 * s, -7.74, z, 0.39, 0.441, 1.73, lamp)
            plate(X, -11.16, z, 8.48, 1.17, 2.14, basalt, 0.34)
            for i in range(4):
                plate(X + 4.31 * s, -2.48, z - 1.421 + i * 0.93, 0.114, 1.08, 0.136, steel)
            pipe(
                [
                    (X + 3.27 * s, -1.08, z),
                    (X + 3.76 * s, 0.791, z),
                    (X + 3.76 * s, 4.711, z),
                    (X + 2.01 * s, 5.678, z),
                    (X - 0.98 * s, 5.678, z),
                ],
                0.247,
                brass,
            )
        if not far:
            for i in range(6):
                plate(X + 3.876 * s, -10.33 + i * 0.849, inset, 0.25, 0.372, 6.62, iron)
            rail((X - 0.6 * s, 2.1, inset), (X - 0.6 * s, 6.93, inset), 1.08, slate, n=8)
            light(X - 0.6 * s, 7.036, inset, 1.03, 0.7, 1.13, hot, 0.19)
    if not far:
        for s in signs:
            x = s * 65.54
            for t in signs:
                z = inset + t * 6.73
                plate(x, -6.71, z + t * 0.949, 4.57, 2.973, 1.263, lead, 0.437, 0.137)
                for i in range(4):
                    plate(x, -5.873 - i * 0.51, z + t * 1.67, 3.544, 0.224, 0.64, aluminium, mode=1)
                drum(x, -10.32, z + 1.196 * t, t, 1.349)
                plate(x + 4.031 * s, -8.731, inset + 4.479 * t, 0.742, 3.73, 4.91, tar, 0.136)
                for i in range(4):
                    plate(
                        x + 4.334 * s, -9.96 + i * 0.81, inset + 4.371 * t, 0.241, 0.218, 3.86, steel, mode=1
                    )
                pipe(
                    [
                        (x + 2.71 * s, -12.938, z),
                        (x + 4.16 * s, -12.2, z),
                        (x + 4.16 * s, -5.37, z),
                        (x + 3.96 * s, -4.82, z),
                        (x + 2.49 * s, -4.82, z),
                    ],
                    0.232,
                    aluminium,
                    mode=1,
                )
                rail(
                    (x + 2.86 * s, -6.09, inset + 4.554 * t),
                    (x + 4.39 * s, -6.09, inset + 4.554 * t),
                    1.67,
                    steel,
                    n=12,
                    mode=1,
                )
                rail(
                    (x + 3.91 * s, -6.09, inset + 4.554 * t),
                    (x + 4.425 * s, -6.09, inset + 4.554 * t),
                    1.143,
                    basalt,
                    n=12,
                )
                plate(x + 2.799 * s, 1.821, inset + 2.87 * t, 0.986, 4.441, 4.139, lead, 0.219)
                plate(x + 3.398 * s, 1.72, inset + 2.84 * t, 0.388, 3.563, 3.438, slate, 0.134, mode=3)
                plate(x + 3.513 * s, 3.777, inset + 2.838 * t, 0.851, 0.376, 4.27, iron, 0.163)
                light(x + 3.706 * s, 0.06, inset + 2.716 * t, 0.45, 0.421, 2.81, lamp)
    finish("far_hanger" if far else "hanger")


def tank(far):
    # A ribbed pressure shell suspended from two hoops. Utilities and
    # inspection access run down one side, not around the entire pod.
    z, y = inset, -7.348

    def tube(x, w, r, col, mode=0):
        rail((x - w / 2, y, z), (x + w / 2, y, z), r * 2, col, n=10 if far else 20, mode=mode)

    tube(0, 37.64, 7.8, cream)
    tube(0, 8.21, 7.92, signal)
    plate(0, 1.571, z, 18.81, 3.299, 6.79, steel, 0.33)
    plate(0, -15.27, z, 31.57, 1.94, 8.06, iron, 0.47)
    for s in signs:
        tube(16.21 * s, 2.71, 8.46, lead)
        tube(19.8 * s, 2.19, 6.52, steel, 1)
        tube(21.26 * s, 1.16, 4.51, shadow)
        plate(0, -5.43, z + 7.65 * s, 14.59, 4.29, 1.17, basalt, 0.51)
        light(0, -5.14, z + 8.137 * s, 10.194, 1.051, 0.441, lamp)
        if far:
            continue
        tube(17.84 * s, 0.61, 8.116, aluminium, 1)
        tube(14.768 * s, 0.5, 8.38, steel, 1)
        tube(5.61 * s, 0.79, 8.11, iron)
        tube(3.99 * s, 0.66, 8.11, brass)
        plate(0, -7.02, z + s * 7.81, 11.21, 0.641, 1.451, steel, 0.179)
        plate(0, -5.19, z + s * 8.316, 10.7, 0.191, 0.317, iron)
        for j in range(6):
            plate(-5.09 + j * 2.02, -5.33, z + 8.317 * s, 0.168, 2.77, 0.361, steel)
        plate(0, -5.07, z + 7.911 * s, 7.14, 0.33, 1.13, iron)
        for t in signs:
            x = 16.18 * t
            cheek(
                [(x - 1.34, 2.79), (x + 1.34, 2.79), (x + 1.55, -5.64), (x - 1.55, -5.64)],
                z + s * 6.34,
                1.01,
                lead,
                0.13,
            )
            rail((x, 2.69, z + 4.67 * s), (x, -4.03, z + 8.09 * s), 1.11, steel, 0.82)
            plate(t * 11.44, -2.87, z + s * 6.72, 3.61, 2.42, 1.23, tar, 0.41, 0.07, 3)
            plate(t * 11.44, -3.81, z + s * 7.04, 3.82, 0.29, 1.15, aluminium, mode=1)
        for i in range(2):
            pipe(
                [
                    (-17.29, -8.49 - i * 0.67, z + 7.57 * s),
                    (-13.84, -9.57 - i * 0.67, z + 8.116 * s),
                    (13.84, -9.57 - i * 0.67, z + 8.116 * s),
                    (17.29, -8.49 - i * 0.67, z + 7.57 * s),
                ],
                0.293,
                oxide if i else aluminium,
            )
        for i in range(11):
            plate(-14.44 + 2.877 * i, -16.29, z + s * 2.853, 1.411, 1.23, 2.173, steel, 0.37)
        light(0, -16.47, z + s * 2.19, 5.811, 0.964, 1.273, lamp)
    for t in signs:
        X = t * 12.96
        rail((X, -14.77, z), (X, -18.47, z), 4.89, tar, n=12)
        rail((X, -16.77, z), (X, -17.69, z), 5.71, oxide, n=12)
        rail((X, -17.87, z), (X, -18.79, z), 3.76, steel, n=12, mode=1)
        rail((X, -18.27, z), (X, -19.17, z), 2.31, basalt, n=12)
    finish("far_tank" if far else "tank")


def receiver(far):
    # 142 m enclosed unloading approach. The short spans only have
    # 22.064 m over rail. Keep the cut face over the centre at 21.26.
    plate(71, 21.556, 0, 142, 0.642, 25.43, iron, 0.162)
    plate(141.39, 10.57, 0, 1.22, 21.78, 24.11, shadow)
    for s in signs:
        plate(71, 9.876, 11.689 * s, 142, 23.15, 1.017, slate, 0.46)
        plate(71, 4.27, 12.536 * s, 142, 11.66, 1.09, lead, 0.24)
        plate(71, 18.32, 12.52 * s, 142, 5.82, 1.23, steel, 0.766)
        plate(71, 11.94, 12.32 * s, 142, 3.32, 1.521, tar, 0.317)
        plate(71, 20.18, 12.977 * s, 142, 1.331, 1.221, cream, 0.21)
        plate(71, 1.461, 13.459 * s, 142, 1.176, 1.269, iron, 0.21)
        plate(71, 0.93, 10.921 * s, 142, 2.449, 0.623, basalt, 0.23)
        plate(1.432, 10.42, 12.16 * s, 3.42, 21.84, 3.33, iron, 0.56, 0 if far else 0.11)
        plate(0.017, 10.57, 12.251 * s, 1.043, 21.37, 2.891, steel, 0.47)
        light(-0.614, 9.87, 11.74 * s, 0.31, 9.58, 0.688, lamp)
        if far:
            continue
        plate(1.26, 11.161, 13.862 * s, 3.69, 16.167, 0.87, basalt, 0.591)
        for j in range(2):
            plate(0.573, 4.09 + 11.711 * j, 12.881 * s, 3.517, 4.729, 2.109, lead, 0.687, 0.084)
            for k in range(3):
                plate(
                    -1.177,
                    2.659 + j * 11.711 + 0.734 * k,
                    12.96 * s,
                    0.421,
                    0.387,
                    1.69,
                    brass if not k % 2 else basalt,
                    0.118,
                )
        for i in range(6):
            x = 13.47 + i * 23.41
            plate(x, 10.387, 13.23 * s, 2.219, 21.94, 1.173, iron, 0.516)
            plate(x, 15.17, 13.871 * s, 1.324, 8.651, 0.512, steel, 0.451)
            plate(x, 6.671, 13.83 * s, 1.179, 8.16, 0.745, oxide, 0.32)
            plate(x, 12.57, 10.995 * s, 0.891, 16.82, 0.661, iron, 0.321)
            plate(x, 3.41, 10.891 * s, 0.97, 1.713, 0.779, steel, 0.321)
            for u in signs:
                X = x + 5.86 * u
                plate(X, 11.926, 13.119 * s, 7.236, 2.11, 0.927, shadow, 0.401)
                light(X, 11.974, 13.663 * s, 5.113, 0.81, 0.443, lamp if (i + u) % 4 else frost)
            if i < 3:
                light(x, 20.842, s * 10.727, 8.491, 1.139, 0.744, frost if i == 0 else lamp)
                light(x, 3.626, s * 10.519, 0.469, 0.833, 0.256, amber)
        for i in range(2):
            z = (10.445 - 0.11 * i) * s
            pipe(
                [
                    (3.874, 18.381 - i * 1.362, 11.43 * s),
                    (7.22, 17.362 - i * 1.362, z),
                    (18.79, 17.362 - i * 1.362, z),
                    (23.14, 19.41 - i * 1.362, z),
                    (65.121, 19.41 - i * 1.362, z),
                    (66.478, 19.41 - i * 1.362, 11.38 * s),
                ],
                0.263,
                oxide if i else steel,
            )
        drum(4.571, 9.22, 12.89 * s, s, 1.921)
    if not far:
        for i in range(8):
            x = 6.72 + i * 17.69
            plate(x, 21.89, 0, 1.71, 0.274, 25.963, steel, 0.126)
            plate(x, 21.271, 0, 2.561, 0.457, 21.71, tar, 0.172)
            if i == 0:
                light(x, 20.984, 0, 1.251, 0.152, 9.78, frost)
    finish("far_hood" if far else "hood")


def display():
    mill.display_parts()
    source = {o.name: o for o in mill.parts}
    for ob in mill.parts:
        ob.hide_set(True)
        ob.hide_render = True

    def snap(key, x, z, yaw=0, y=0):
        obj = bpy.data.objects.new("Fit " + key, source[key].data)
        mill.scene.collection.objects.link(obj)
        obj.matrix_world = (
            Matrix.Rotation(pi / 2, 4, "X")
            @ Matrix.Translation((0, y, z))
            @ Matrix.Rotation(yaw, 4, "Y")
            @ Matrix.Translation((x, 0, 0))
        )

    for sign in signs:
        a = 0 if sign == 1 else pi
        z = 23 * sign
        snap("chassis", 0, z, a)
        snap("cab", 0, z, a)
        for x in (-28, 4):
            snap("pan", x, z, a)
            if sign == 1:
                snap("ore", x, z, a)
    snap("hood", 59, 23)
    snap("hood", 59, -23, pi)
    snap("hanger", 0, -48, 0, 24)
    for x in (-43.68, 0, 43.68):
        snap("tank", x, -48, 0, 24)
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active.region_3d
            view.view_rotation = Vector((-0.51, 1, -0.52)).to_track_quat("-Z", "Y")
            view.view_distance = 216
            view.view_location = (0, 11, 14)
            view.view_perspective = "PERSP"


if __name__ == "__main__":
    for far in (False, True):
        for build in (chassis, cab, hopper, ore, carriage, tank, receiver):
            build(far)
    if "--" in sys.argv:
        display()
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index("--") + 1]).resolve()))
    mill.pack(mill.root / "web/media/oretram.bin", ray_scale=0.278)
