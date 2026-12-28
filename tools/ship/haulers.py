"""A-01 linear haulers and termination equipment. Metres, +Y along the lift.

blender -b --factory-startup --python tools/ship/haulers.py
Append -- path/to/lift.blend to retain an editable demonstration assembly.
"""

from math import cos, sin
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as shop
from castings import (
    TAU,
    aluminium,
    amber,
    basalt,
    brass,
    ceramic,
    enamel,
    finish,
    frost,
    iron,
    lamp,
    oxide,
    pipe,
    plate,
    rail,
    rim,
    shadow,
    signs,
    steel,
    web,
)

chalk, ash, leather, rust = 0xCECCC3, 0x858A8D, 0x72594A, 0x96482D
orange, smoke, glaze, blue = 0xC0682D, 0x303940, 0x345062, 0x6694A4


def yoke():
    # Two rows of opposing guide wheels. The cabin slides between the
    # running rails without covering the copper bus or the service strip.
    for s in signs:
        plate(s * 9.36, 0, -0.4, 1.94, 20.3, 7.3, iron, 0.71, 0.16)
        plate(s * 9.77, 0, 3.13, 1.02, 17.3, 1.2, basalt, 0.18)
        plate(s * 9.82, 0, 3.86, 0.49, 17.03, 0.49, steel)
        for y in (-7.18, 7.18):
            plate(s * 9.81, y, 1.08, 2.72, 4.81, 3.51, shadow, 0.6, 0.18)
            rim(s * 9.91, y, 2.87, 1.83, 1.87, 0.793, steel, 14)
            rim(s * 9.91, y, 3.39, 1.18, 1.23, 0.64, iron, 14)
            rim(s * 9.91, y, 4.1, 0.67, 0.28, 0.36, brass, 10)
            for d in signs:
                rail(
                    (s * 9.8, y + d * 1.74, -3.2), (s * 10.39, y + d * 1.49, 2.96), 0.48, aluminium, n=6
                )
        rail((s * 8.69, -9, -4.4), (s * 8.69, 9, -4.4), 1.59, aluminium, n=8)
    finish("bogie")


def tractor(direction):
    hot = frost if direction > 0 else amber
    plate(0, -2.0, 0.0, 16.48, 17, 15.65, smoke, 1.3, 0.47)
    plate(0, -3.3, 0.34, 17.74, 10.68, 16.75, iron, 1.2, 0.39)
    # Recess the cap into a windscreen frame. The dark cut-outs are
    # insulated vents, with thin conduits running down either side.
    web(
        [
            (-8.31, 3),
            (-8.31, 5.76),
            (-5.66, 10.7),
            (-3.45, 11.12),
            (4.87, 11.12),
            (8.31, 6.28),
            (8.31, 3),
        ],
        -7.44,
        8.08,
        chalk,
        0.46,
    )
    for s in signs:
        plate(s * 7.4, 0.36, 5.2, 3.14, 12.8, 7.28, rust if direction < 0 else steel, 0.72, 0.32)
        plate(s * 7.73, 0.16, 9.04, 1.7, 10, 1.24, shadow, 0.23)
        plate(s * 7.12, 0.0, 9.73, 0.39, 8.47, 0.29, aluminium)
        for j in range(8):
            plate(s * 7.91, -3.88 + j * 1.08, 9.81, 1.0, 0.31, 0.45, ash)
        plate(s * 6.21, 4.46, 8.68, 0.53, 2.09, 0.69, hot, mode=2)
        for v in (-1, 1):
            pipe(
                [
                    (s * 5.39, v * 1.0, 8.72),
                    (s * 6.41, v * 1.0, 9.38),
                    (s * 6.41, v * 4.0, 9.38),
                    (s * 5.03, v * 5.82, 8.04),
                ],
                0.37,
                brass,
                6,
            )
        plate(s * 4.73, -8.74, 6.1, 6.21, 4.27, 4.83, ash, 0.6, 0.22)
        plate(s * 4.1, -8.25, 8.66, 5.46, 1.31, 0.64, basalt, 0.21)
        plate(s * 3.8, -8.26, 9.04, 3.29, 0.35, 0.22, lamp, mode=2)
    plate(0, 2.55, 7.93, 11.76, 3.91, 2.3, shadow, 0.8, 0.17)
    for i in range(5):
        x = (i - 2) * 2.08
        plate(x, 2.89, 9.09, 1.93, 1.49, 0.26, blue if i != 1 else glaze, 0.26)
        plate(x, 3.63, 9.32, 1.71, 0.14, 0.13, lamp, mode=2)
    plate(0, 4.71, 8.79, 11.92, 0.47, 2.74, ash)
    plate(0, 6.76, 8.21, 9.43, 2.18, 0.88, basalt, 0.49)
    plate(0, 6.76, 8.75, 8.62, 0.86, 0.38, hot, 0.08, mode=2)
    for i in range(-3, 4):
        plate(i * 1.21, 6.76, 8.95, 0.091, 1.04, 0.15, iron)
    plate(0, -2.61, 8.39, 10.83, 6.27, 1.8, enamel, 0.44, 0.19)
    plate(0, -3.0, 9.41, 4.7, 4.35, 0.36, steel, 0.63)
    rim(0, -3, 9.72, 1.89, 0.423, 0.59, iron, n=12)
    rim(0, -3, 9.94, 1.48, 0.25, 0.21, aluminium, n=12)
    for s in signs:
        plate(s * 3.91, -3.0, 9.37, 1.09, 4.74, 0.49, orange if direction < 0 else blue, 0.16)
    plate(0, -10.76, 0, 14.52, 2.48, 12.56, basalt, 0.58)
    finish("ascent" if direction > 0 else "descent")


def cassette():
    # A frame, a pair of stacked freight cassettes and two locking shoes.
    # Painted panels stop short of the corner castings.
    plate(0, 0, 0, 15.79, 24.02, 12.7, smoke, 0.52)
    for s in signs:
        plate(0, s * 5.48, 1.1, 16.99, 10.23, 13.89, steel if s > 0 else leather, 0.46, 0.097)
        plate(0, s * 5.48, 8.03, 16.06, 9.08, 0.58, chalk if s > 0 else ash, 0.32)
        for k in range(2):
            x = k * 7.3 - 3.65
            plate(x, s * 5.48, 8.39, 6.84, 8.39, 0.34, iron, 0.29)
            plate(x, s * 5.48, 8.56, 6.49, 8.09, 0.42, enamel if s > 0 else oxide, 0.21, 0.054)
            for v in range(5):
                plate(x + (v - 2) * 1.04, s * 5.48, 8.77, 0.32, 6.63, 0.34, ash if s > 0 else rust)
            for v in signs:
                plate(x + v * 3.35, s * 5.48, 8.78, 0.31, 8.03, 0.39, steel)
                plate(x + v * 2.72, s * 5.48 - 3.25, 9.04, 1.39, 0.5, 0.33, basalt)
        plate(s * 8.46, 0, 8.7, 1.51, 21.61, 1.8, iron, 0.45, 0.132)
        for v in signs:
            plate(s * 8.48, v * 9.6, 9, 1.89, 2.96, 2.26, orange, 0.21, 0.17)
            plate(s * 8.49, v * 9.7, 10.22, 1.03, 1.29, 0.32, shadow, 0.12)
            plate(v * 6.84, s * 11.21, 7.1, 3.8, 1.25, 3.83, ash, 0.32)
            plate(v * 6.81, s * 11.21, 9.21, 1.67, 0.49, 0.57, lamp, mode=2)
    plate(0, 0, 8.81, 14.69, 1.24, 2.29, basalt)
    plate(0, 0, 10.14, 3.66, 1.93, 0.91, steel, 0.22)
    finish("freight")


def tank():
    plate(0, 0, -2.6, 16.11, 24.02, 9.32, shadow, 0.48)
    for s in signs:
        x = s * 4.33
        rail((x, -10, 3.524), (x, 10, 3.524), 7.46, ceramic, n=14)
        for j, y in enumerate((-10.5, -8.79, -3.72, 3.72, 8.79, 10.5)):
            rail((x, y - 0.55, 3.524), (x, y + 0.55, 3.524), 8.23, iron if j % 2 else orange, n=14)
        pipe(
            [(x, -9, 6.0), (x, -9, 7.8), (x, -7.4, 8.7), (x, 7.4, 8.7), (x, 9, 7.8), (x, 9, 6.0)],
            0.6,
            steel,
            8,
        )
        for y in (-10.61, 10.61):
            plate(x, y, 7.81, 7.13, 1.34, 2.11, smoke, 0.32)
            plate(x, y, 8.99, 3.31, 0.38, 0.41, amber, mode=2)
        plate(s * 8.5, 0, 4.35, 0.92, 22.66, 3.24, iron)
    finish("vessel")


def guide():
    # The central pair of ways stay 24 m apart and are keyed to the
    # clamping frames. Narrow white ceramic insulators carry a bare bus.
    for s in signs:
        plate(s * 13.67, 0, 29, 2.38, 250, 7, basalt)
        plate(s * 12.59, 0, 27, 0.95, 250, 1.75, aluminium)
        plate(s * 13.76, 0, 32.16, 2.39, 250, 1.76, steel)
        plate(s * 13.76, 0, 33.07, 0.68, 250, 0.71, brass)
        plate(s * 12.86, 0, 23.74, 0.61, 250, 6.11, iron)
        plate(s * 14.5, 0, 24.72, 0.93, 250, 2.13, ash)
        for k in range(5):
            y = (k - 2) * 50
            plate(s * 13.83, y - 15, 33.42, 2.31, 19.37, 1.47, enamel if not k % 2 else ash)
            plate(s * 13.78, y + 14, 33.25, 2.68, 20.72, 1.34, ash)
            for d in signs:
                plate(s * 13.49, y + d * 3, 33.25, 2.47, 1.46, 2.24, smoke)
                plate(s * 13.49, y + d * 3, 34.5, 1.89, 0.74, 0.37, brass)
            rail((s * 13.86, y, 27), (s * 21.61, y, 34.41), 3.65, iron, n=6)
            rail((s * 14.38, y, 26.0), (s * 31.11, y + 9, 6.0), 1.31, steel, n=6)
        for j in range(2):
            y = (j - 0.5) * 125
            rail((s * 22, y, 35), (s * 22, y + 7, 35), 14.51, smoke, n=12)
            rail((s * 22, y + 3.91, 35), (s * 22, y + 6, 35), 14.73, ash, n=12)
            plate(s * 13.61, y + 4, 34.36, 0.74, 5.08, 0.54, lamp, mode=2)
    finish("guide")


def exchanger():
    # The high voltage rails are backed by a continuous return truss,
    # coolant pipes and two pump levels between the opposing cars.
    for s in signs:
        plate(s * 17, 0, 0, 4.1, 250, 9.38, iron)
        plate(s * 19.41, 0, 0, 1.33, 250, 13.11, ash)
        rail((s * 20, -125, 7.3), (s * 20, 125, 7.3), 1.44, brass, n=7)
        for k in range(5):
            y = (k - 2) * 50
            if s > 0:
                plate(0, y, 0, 36.11, 3.1, 11.94, smoke, 0.79)
            rail((0, y - 24.05, 0), (s * 17.41, y, 0), 3.1, steel)
            rail((0, y + 24.05, 0), (s * 17.41, y, 0), 3.1, steel)
            rail((s * 17.71, y - 22, -4.8), (s * 17.71, y + 22, -4.8), 2.76, oxide, n=7)
        for j in range(2):
            y = (j - 0.5) * 125
            plate(s * 13.5, y, -4.87, 18.1, 30, 10, smoke, 3, 0.37)
            plate(s * 13.5, y, -9, 16.41, 25, 3.23, ash, 2.89, 0.31)
            plate(s * 12.8, y, -10.8, 14.48, 14.91, 1.64, basalt, 0.85)
            for k in range(6):
                plate(s * 12.8, y + (k - 2.5) * 2, -11.51, 13.12, 0.93, 1.87, iron)
            plate(s * 13.27, y + 9.41, -10.9, 6.02, 0.92, 0.81, lamp, mode=2)
    finish("spine")


def tendon():
    # Eight actual helical strands over the core of one cable. Every
    # 125 m unit turns by exactly 360 degrees, so adjacent pitches meet.
    for k in range(8):
        points, faces = [], []
        # Keep the cross-section at fixed altitude. A transported
        # circular section would stick out past the joint at either end.
        for j in range(25):
            a = TAU * (k / 8 + j / 24)
            for i in range(8):
                b = TAU * i / 8
                points.append(
                    (
                        11.98 * sin(a) + 2.08 * sin(a + b),
                        125 * (j / 24 - 0.5),
                        11.98 * cos(a) + 2.08 * cos(a + b),
                    )
                )
                if j:
                    v = j * 8 + i
                    w = j * 8 + (i + 1) % 8
                    faces.append((v - 8, w - 8, w, v))
        shop.skin(points, faces, ash if k in (0, 5) else iron if k in (2, 6, 7) else steel)
    for i in signs:
        y = i * 31.25
        rail((0, y - 3, 0), (0, y + 3, 0), 28.54, iron, n=20)
        rail((0, y + 1.3, 0), (0, y + 2.55, 0), 29.41, enamel, n=20)
        rail((0, y - 2, 0), (0, y - 1.5, 0), 29.49, oxide, n=20)
        for s in signs:
            plate(0, y, s * 14.6, 4.23, 7.63, 1.78, smoke, 0.87)
            plate(0, y, s * 15.68, 2.45, 4.11, 1.33, aluminium, 0.61)
    finish("tendon")


def lock():
    # Pressure jaws around the collar. A walk runs over the entrance,
    # the two lower decks are recessed into the first pair of anchor shoes.
    for s in signs:
        x = s * 23.0
        plate(x, 8, 25, 14.31, 63, 31.13, iron, 2.49, 0.69)
        plate(x, 6, 39.7, 13.91, 61, 8.3, smoke, 2.1, 0.32)
        plate(x, 5, 43.5, 12.37, 55.5, 2.97, ash, 1.42, 0.32)
        plate(x, 18, 44.65, 11.93, 21.0, 2.74, chalk, 1.61, 0.43)
        plate(x, 26.8, 46, 11, 2.51, 1.21, rust, 0.52)
        plate(x, 26.8, 46.76, 8, 0.66, 0.7, amber, mode=2)
        plate(x, -9.3, 45.7, 10.76, 27.4, 2.6, basalt, 1.31, 0.19)
        for k in range(7):
            plate(x, k * 3.53 - 20, 47.21, 9.63, 1.78, 1.26, iron)
            plate(x, k * 3.53 - 19.5, 47.87, 9.18, 0.35, 0.241, aluminium)
        plate(x, 4.3, 45.97, 11.2, 2.82, 3.74, oxide, 0.37)
        plate(x, 4.3, 47.98, 9.61, 0.72, 0.47, lamp, mode=2)
        for t in signs:
            rail((x + s * 5.73, -22, 43 + t * 3), (x + s * 5.73, 29, 43 + t * 3), 1.56, steel, n=8)
            pipe(
                [
                    (s * 24, 13 + t * 3, 45.7),
                    (s * 20, 13 + t * 3, 46.81),
                    (s * 16, 13 + t * 3, 48.21),
                    (s * 14, 12 + t * 3, 48.74),
                    (s * 14, -23, 48.74),
                    (s * 14, -26, 44.0),
                ],
                0.73,
                leather,
                6,
            )
        plate(s * 15.71, -1.6, 27, 1.28, 57.72, 20.92, shadow)
        for y in (-24, -2, 23):
            plate(s * 15.61, y, 34.84, 1.85, 1.89, 22.17, steel)
            plate(s * 15.66, y, 45.76, 1.06, 1.11, 0.69, frost, mode=2)
    plate(0, -13, 44.12, 32.4, 35.69, 5.6, iron, 1.51)
    plate(0, -10, 47.7, 27.1, 19.17, 4.24, smoke, 0.85)
    plate(0, -10, 49.96, 26.29, 14.7, 1.05, enamel, 0.82)
    for s in signs:
        plate(s * 9.26, -10, 50.69, 5.43, 13.66, 0.66, orange)
        plate(s * 9.26, -10, 51.13, 4.29, 10.89, 0.7, oxide, 0.83)
        plate(s * 9.26, -10, 51.61, 2.88, 4.41, 0.51, basalt, 0.43)
        for y in (-11, -9):
            plate(s * 9.26, y, 52, 1.72, 0.64, 0.33, amber, mode=2)
    plate(0, 3.01, 47.9, 30, 5.48, 7.67, basalt, 0.84)
    for i in range(9):
        plate(
            (i - 4) * 2.91,
            3.14,
            51.65,
            2.58,
            1.94,
            1.01,
            iron if i in (1, 6) else lamp,
            mode=0 if i in (1, 6) else 2,
        )
    plate(0, 5.4, 48.1, 30.15, 0.49, 10.03, ash)
    for i in range(13):
        plate((i - 6) * 2.33, 6.07, 52.88, 0.21, 1.38, 0.21, iron)
    for y in (6.11, 6.86):
        plate(0, y, 52.88, 29.43, 0.19, 0.21, brass)
    finish("lock")


def splice():
    # The last pair of guides is a changeover from exposed rails to
    # sealed ways. Socket insulation, side covers, oil lines and two
    # short maintenance balconies sit behind the outer diameter.
    for z, r, h, w, color in [
        (34, 60.9, 11.75, 17.7, iron),
        (26.2, 59.44, 5.81, 14.21, smoke),
        (31, 61.74, 2.1, 4.13, aluminium),
        (37.12, 61.56, 1.38, 3.39, chalk),
        (23.95, 60.6, 1.47, 11.12, rust),
        (9.6, 56.12, 28.57, 8.31, shadow),
        (-6.75, 59.7, 6.81, 13.6, steel),
        (-9.87, 60.04, 1.07, 6.5, iron),
        (-13.51, 54.26, 6.73, 9.33, smoke),
        (-16.0, 57.0, 2.04, 11.0, aluminium),
    ]:
        rim(0, 0, z, r, h, w, color, n=48)
    for i in range(16):
        a = TAU * i / 16

        def pt(x, y, z):
            return (x * cos(a) - y * sin(a), y * cos(a) + x * sin(a), z)

        def layer(x, w, d, y, lo, hi, coat, bevel=0, mode=0):
            profile = [
                pt(x + u * w * 0.5, y + v * d * 0.5, 0)[:2]
                for u, v in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
            ]
            web(profile, lo, hi, coat, bevel, mode)

        layer(0, 17.83, 7.1, 54.48, -3.6, 23.2, basalt, 0.47)
        if i % 4:
            layer(-1.66, 12.34, 6.82, 55.39, -1.33, 21.89, ash if i % 3 else leather, 0.63)
            layer(-1.62, 11.75, 1.23, 58.92, 6.66, 21.13, chalk if i % 3 else oxide, 0.39)
            layer(-1.71, 9.54, 1.33, 59.39, 12.87, 19.0, smoke, 0.32)
            for j in range(4):
                layer(-1.72, 8.71, 0.63, 60.12, 13.18 + 1.41 * j, 13.71 + 1.41 * j, iron)
            layer(-1.41, 7.93, 1.23, 59.61, 1.61, 4.64, basalt)
            layer(-1.41, 5.98, 0.87, 60.36, 2.68, 3.65, lamp, mode=2)
            for k in range(2):
                x = 5.16 + k * 1.71
                pipe(
                    [pt(x, 55, 20.41), pt(x, 59.24, 17.64), pt(x, 59.26, 2.0), pt(x, 54.47, -1.66)],
                    1.19,
                    brass if k else ash,
                    6,
                )
        else:
            layer(0, 16.11, 6.83, 55.37, 1.23, 19.19, iron, 0.61)
            layer(0, 15.27, 4.47, 57.74, 9.13, 16.61, shadow, 0.25)
            for k in range(-2, 3):
                layer(
                    k * 2.58,
                    2.27,
                    1.08,
                    60.06,
                    10.39,
                    14.55,
                    lamp if k != 1 else blue,
                    mode=0 if k == 1 else 2,
                )
            layer(0, 16.24, 4.39, 59.28, 8.77, 9.83, ash)
            for k in range(-4, 5):
                layer(k * 1.88, 0.26, 0.19, 61.13, 9.78, 11.12, iron)
            layer(0, 15.54, 0.21, 61.13, 11.01, 11.27, brass)
        for s in signs:
            layer(s * 6.53, 2.94, 4.21, 55.85, -32.3, -10.34, steel, 0.29)
            layer(s * 6.53, 2.31, 2.12, 58.6, -29.4, -15.24, iron, 0.22)
            layer(s * 6.53, 1.23, 1.04, 59.98, -24.91, -19.18, amber if i % 4 else frost, mode=2)
            rail(pt(0, 59.0, -32), pt(s * 6.54, 56.0, -17.13), 2.22, smoke)
    finish("splice")
    shop.parts[-1].data.transform(Matrix.Rotation(-TAU / 4, 4, "X"))
    shop.parts[-1].data.update()


def silhouettes():
    # Keep both running lanes, couplings and lamp colours at the long
    # lens limit. Reuse exactly the same seat and local origin at both
    # distances, including the inverted tractor at the rear.
    for s in signs:
        plate(0, -1, 0, 17.2, 21.1, 16.2, smoke, 1.74)
        plate(0, 8.6, 0.1, 15.46, 6.68, 14.36, ash, 2.1)
        plate(0, 3.6, 8.52, 13.1, 2.01, 1.16, frost if s > 0 else amber, mode=2)
        finish("far_ascent" if s > 0 else "far_descent")
    for s in signs:
        plate(0, s * 5.84, 0.81, 17.3, 11.16, 15.05, enamel if s > 0 else oxide)
    finish("far_freight")
    plate(0, 0, -3.5, 16.11, 23.9, 7.92, shadow)
    for s in signs:
        x = s * 4.33
        rail((x, -10.6, 3.524), (x, 10.6, 3.524), 7.88, ceramic, n=6)
    finish("far_vessel")

    for s in signs:
        plate(s * 17.15, 0, 0, 5.8, 250, 12, iron)
        for k in range(5):
            rail((0, k * 50 - 100 - 23, 0), (s * 17.26, k * 50 - 100, 0), 3.19, steel)
            rail((0, k * 50 - 100 + 23, 0), (s * 17.26, k * 50 - 100, 0), 3.19, steel)
    finish("far_spine")

    # A single shell of twisted facets. The direction and number of
    # turns per pitch match the eight steel strands at close range.
    steps = 10
    for k in range(8):
        verts, faces = [], []
        for j in range(steps + 1):
            for p in (-0.5, 0.5):
                a = TAU * ((k + p) / 8 + j / steps)
                verts.append((14.01 * sin(a), 125 * (j / steps - 0.5), 14.01 * cos(a)))
            if j:
                i = j * 2
                faces.append((i - 2, i - 1, i + 1, i))
        shop.skin(verts, faces, ash if k in (0, 5) else iron if k in (2, 6, 7) else steel)
    for s in signs:
        y = s * 31.25
        rail((0, y - 2.59, 0), (0, y + 2.59, 0), 29.26, iron, n=12)
    finish("far_tendon")

    for s in signs:
        plate(s * 23.0, 6.0, 27.29, 14.0, 64.0, 38.4, iron)
        plate(s * 23.0, 18.0, 46.6, 10.8, 20.47, 1.22, chalk)
    plate(0, -14.0, 45.7, 32.0, 35.0, 6.0, smoke)
    plate(0, -2.0, 48.83, 28.0, 1.56, 0.94, lamp, mode=2)
    finish("far_lock")

    for z, r, h, w, coat in [
        (31, 61.69, 17.75, 16.0, iron),
        (10, 58.7, 25.0, 14.0, ash),
        (-9.0, 59.5, 13.0, 13.0, smoke),
    ]:
        rim(0, 0, z, r, h, w, coat, n=20)
    finish("far_splice")
    shop.parts[-1].data.transform(Matrix.Rotation(-TAU / 4, 4, "X"))
    shop.parts[-1].data.update()


def gallery():
    # Display the members upright in the .blend. The export itself
    # reads the local vertices, so these instances are editorial only.
    parts = {o.name: o for o in shop.parts}
    bpy.context.view_layer.update()
    for ob in shop.parts:
        ob.hide_set(True)

    def place(name, x, y, z, reverse=False, invert=False):
        ob = parts[name].copy()
        shop.scene.collection.objects.link(ob)
        ob.hide_set(False)
        ob.matrix_world = (
            Matrix.Rotation(0.25 * TAU, 4, "X")
            @ Matrix.Translation((x, y, z))
            @ Matrix.Rotation(0.5 * TAU if reverse else 0, 4, "Y")
            @ Matrix.Rotation(0.5 * TAU if invert else 0, 4, "Z")
        )

    for s in signs:
        place("guide", 0, 0, 0, s < 0)
        place("lock", 0, -172, 0, s < 0)
        for y in (-62.5, 62.5):
            place("tendon", s * 39.0, y, 0.0)
        for i in range(-4, 5):
            name = (
                ("ascent" if s > 0 else "descent")
                if abs(i) == 4
                else ("vessel" if i in (-2, 1) else "freight")
            )
            place(name, 0, 24 * i, s * 27, s < 0, i == -4)
            place("bogie", 0, 24 * i, s * 27, s < 0)
    place("spine", 0, 0, 0)
    place("splice", 0, 152, 0)
    for area in bpy.context.screen.areas:
        if area.type != "VIEW_3D":
            continue
        v = area.spaces.active
        v.overlay.show_overlays = False
        v.shading.color_type = "MATERIAL"
        v.shading.show_cavity = True
        v.shading.cavity_type = "BOTH"
        v.shading.light = "STUDIO"
        v.clip_end = 10000
        v.region_3d.view_rotation = Vector((-0.37, 1, -0.27)).to_track_quat("-Z", "Y")
        v.region_3d.view_distance = 478
        v.region_3d.view_location = (0, 0, -33)
        v.region_3d.view_perspective = "ORTHO"


if __name__ == "__main__":
    yoke()
    tractor(1)
    tractor(-1)
    cassette()
    tank()
    guide()
    exchanger()
    tendon()
    lock()
    splice()
    silhouettes()
    if "--" in sys.argv:
        gallery()
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index("--") + 1]).resolve()))
    shop.pack(shop.root / "web/media/haulers.bin")
