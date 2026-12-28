"""Blender 5 --background --factory-startup --python tools/ship/arrestors.py

Optional -- assembly.blend saves the assembled parts in an editable scene.
Local metres. Each 432 x 280 m unit sits entirely behind the end of a
mooring arm. Positive Z looks down the pilot approach. The front edge of
a fairing is zero. All parts of a flywheel share their own axis.
"""

import sys
from math import cos, sin
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as shop
from castings import (
    TAU,
    aluminium,
    amber,
    basalt,
    edge,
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

cream, zinc, copper, red = 0xA4A59F, 0x767D7E, 0x80664C, 0x8C4534
orange, brass = 0xA45732, 0x9F7D52
pitch, steelblue, rubber, sand = 0x10161B, 0x3D4957, 0x292C2E, 0x9D8562


def bed():
    """Cast shell, common outside dimensions for all four appliances."""
    plate(0, 0, -46, 432, 280, 4, pitch)
    for s in signs:
        plate(s * 212, 0, -25, 8, 280, 43, basalt)
        plate(0, s * 136, -26, 416, 8, 42, iron)
        plate(s * 211, 0, -3, 8, 221, 5, steel, 1)
        plate(-34, s * 135, -5.3, 279, 5, 6, aluminium)
        plate(141, s * 135, -10, 53, 4.6, 12, copper)


def slab(x, y, z, w, h, color, cut=0, bevel=0, mode=0):
    floor = -45
    plate(x, y, (z + floor) / 2, w, h, z - floor, color, cut, bevel, mode)


def cylinder(x, y, z, r, d, color, n=24):
    rail((x, y, z - d / 2), (x, y, z + d / 2), r * 2, color, n=n)


def hoist():
    # Shore power and a rising counterweight run in the straight spine.
    # A replaceable ring surrounds the recessed magnetic capture drum.
    bed()
    slab(-72, 0, -37, 258, 248, rubber, 32)
    rim(-72, 0, -23, 116, 27, 23, steelblue, 32)
    rim(-72, 0, -8.7, 109, 11, 14, zinc, 32)
    rim(-72, 0, -14.7, 95.3, 13.1, 4.6, brass, 32)
    for i in range(4):
        phi = TAU * (i + 0.5) / 4
        rim(-72, 0, -4, 104.5, 7.3, 6, cream if i != 1 else red, n=7, start=phi - 0.643, arc=1.286)
    for s in signs:
        slab(-189, s * 105, -8, 26, 36, steel, 6)
        slab(36, s * 104, -7, 39, 42, iron, 8)
        slab(110, s * 71, -14, 98, 114, steelblue, 9)
        slab(113, s * 72, -5, 75, 83, cream if s > 0 else aluminium, 8, 1.3)
        plate(174, s * 84, -21, 15, 52, 35, shadow, 2)
        slab(192, s * 92, -6.4, 21, 65, aluminium, 4)
    slab(111, 0, -31, 97, 31, pitch, 3)
    for i in range(4):
        slab(77 + i * 21, 0, -16, 15, 4.1, lamp if i < 3 else amber, 1, mode=2)
    slab(182, 0, -22, 40, 108, basalt, 3)
    slab(181, 0, -16, 24, 84, rubber, 2)
    finish("hoist")


def rigging():
    # Three hydraulic jacks on each side of the track. The vertical
    # lock dogs sit further out than the wheel's swept cylinder.
    for i in range(12):
        a = i * TAU / 12
        x, y = -72 + 114 * cos(a), 114 * sin(a)
        cylinder(x, y, -7, 7.5, 9, iron, 10)
        cylinder(x, y, -2.8, 4.2, 4.3, steel, 8)
        if i % 3:
            rim(-72, 0, -10.2, 119, 8.6, 3, steel, 4, start=a + 0.107, arc=0.31)
        else:
            rim(-72, 0, -5.7, 116, 6, 5.2, amber if i == 9 else lamp, 3, 2, a + 0.151, 0.091)
    for s in signs:
        for k in range(3):
            x = 89 + 23 * k
            plate(x, 72 * s, -5, 17, 59, 3, basalt, 1.4)
            plate(x, 75 * s, -3.2, 10, 42, 2.3, iron, 0.71)
            for y in (59, 84):
                plate(x, s * y, -2.5, 10.5, 4.6, 3, edge)
        plate(193, 92 * s, -5, 6.2, 31, 5, red, 1)
        for i in range(3):
            x = -199 + 8 * i
            end = -115 - 7 * i
            pipe(
                [
                    (x, s * 11, -35),
                    (x, s * 63, -15),
                    (x + 28, s * 93, -15),
                    (x + 41, s * 117, -15),
                    (end, s * 124, -15),
                    (end + 39, s * 124, -33),
                ],
                4.3,
                copper if i == 1 else zinc,
                6,
            )
    for i in range(13):
        plate(181, 36 - 6 * i, -12, 23, 2.9, 6, aluminium if i in (2, 3, 9) else iron)
    for i in range(6):
        x = 54 + 4 * i
        pipe(
            [
                (x, -124, -31),
                (x, -99, -20),
                (x, -41, -20),
                (x - 9, -18, -23),
                (x - 9, 88, -20),
                (x, 121, -20),
            ],
            2.18,
            copper if i == 3 else steel,
            6,
        )
    finish("rigging")


def drum():
    # Local (0,0) here is the bearing axis. There is a clear radial
    # gap to the stationary ring, even when the shaft is turning.
    cylinder(0, 0, -29, 88.7, 13, basalt, 56)
    rim(0, 0, -19, 87, 14, 11, steel, 56)
    rim(0, 0, -15.6, 76.7, 12, 3.3, rubber, 56)
    for i in range(9):
        a = TAU * i / 9

        def p(r, t, base=a):
            return r * cos(base + t), r * sin(base + t)

        web(
            [p(34, -0.16), p(67, -0.05), p(73, 0.018), p(71, 0.18), p(53, 0.31), p(32, 0.23)],
            -23,
            -9,
            zinc if i != 2 else red,
        )
        if i % 3 == 0:
            rim(0, 0, -10.5, 85, 5, 8, cream, 4, start=a - 0.19, arc=0.56)
    cylinder(0, 0, -14, 39, 22, iron, 36)
    rim(0, 0, -6, 37, 5, 6, zinc, 36)
    cylinder(0, 0, -6.2, 22, 11.6, copper, 32)
    cylinder(0, 0, -2.4, 11, 4, pitch, 24)
    finish("drum")


def winding():
    for i in range(18):
        a = TAU * i / 18
        x, y = 78 * cos(a), 78 * sin(a)
        cylinder(x, y, -10, 2.6, 6, basalt, 6)
        if i % 2:
            continue
        rim(0, 0, -8, 69, 5.8, 3.9, brass, 4, start=a + 0.129, arc=0.315)
        x, y = 29 * cos(a), 29 * sin(a)
        cylinder(x, y, -4.2, 3.8, 5, rubber, 6)
        cylinder(x, y, -2.8, 2.4, 4.3, steel, 6)
    finish("winding")


def shunt():
    # A pair of rack slides and four opposing jaws. Space between
    # the slides is open all the way down to the cable feed.
    bed()
    slab(0, 0, -32, 414, 94, shadow, 6)
    for s in signs:
        slab(0, s * 82, -22, 410, 94, iron, 12)
        plate(0, 49 * s, -17, 390, 11, 19, aluminium, 3)
        slab(-47, s * 117, -7, 273, 18, cream if s > 0 else zinc, 3)
        slab(146, s * 116, -10, 91, 19, oxide, 3)
        for t in signs:
            x = t * 127
            rail((x - 64, s * 80, -18), (x + 64, s * 80, -18), 22, zinc, n=10)
            rail((x - 22, s * 80, -18), (x + 29, s * 80, -18), 35, rubber, n=10)
            rail((x - 16, s * 80, -18), (x + 18, s * 80, -18), 34, steel, n=10)
            slab(62 * t, 76 * s, -5, 31, 73, steelblue, 5)
            plate(61 * t, s * 74, -3.8, 24, 37, 5, orange, 4)
            slab(187 * t, 73 * s, -2, 33, 63, cream if t > 0 else steel, 4, 1)
    slab(0, 0, -12, 75, 222, steelblue, 7)
    plate(0, 67, -8, 57, 76, 12, cream, 7)
    plate(0, -67, -9, 57, 76, 12, zinc, 7)
    slab(0, 0, -5, 41, 48, copper, 8)
    for s in signs:
        slab(119 * s, 0, -27, 135, 52, iron, 5)
        plate(110 * s, 0, -23, 93, 16, 12, shadow, 3)
        plate(111 * s, 0, -21, 72, 3.8, 14, amber, mode=2)
    finish("shunt")


def teeth():
    for s in signs:
        for j in range(20):
            x = 12 + 9.1 * j
            for y in (-37, 37):
                plate(s * x, y, -16, 6.3, 9, 13, steel if j % 4 else copper)
        for k in range(5):
            x = 24 + 31 * k
            plate((s * (x + 4)), s * 118, -5.4, 19, 6.53, 5.3, iron, 2)
        for t in signs:
            for dx in (-23, 27):
                x = s * 127 + dx
                rail((x - 3, t * 80, -18), (x + 3, t * 80, -18), 35, brass, n=10)
            for y in (72, 89):
                cylinder(62 * s, y * t, -3, 5.7, 4, iron, 8)
                plate(187 * s, t * y, -2, 15, 2.08, 2.4, red)
            pipe(
                [
                    (s * 203, 4 * t, -26),
                    (s * 205, 35 * t, -13),
                    (s * 183, 61 * t, -13),
                    (s * 88, 61 * t, -13),
                    (s * 69, 31 * t, -17),
                    (s * 36, 31 * t, -17),
                ],
                4.8,
                aluminium,
                6,
            )
        for x in (-16, 16):
            for y in (44, 89):
                plate(x, y * s, -4.9, 14, 7, 7, rubber)
        for j in range(3):
            plate(-9 + 9 * j, 71 * s, -4.6, 4.2, 20, 6.3, steel)
        plate(s * 132, 11, -19, 69, 4.2, 4.6, steel, mode=4)
    for i in range(8):
        x, y = 14 * cos(TAU * i / 8), 14 * sin(TAU * i / 8)
        cylinder(x, y, -5, 3.3, 6, basalt, 6)
    cylinder(0, 0, -3.6, 9.34, 6, aluminium, 12)
    finish("teeth")


def office():
    # The pressure lock is behind a row of inhabited galleries. The
    # broad ceramic sheet stays mostly clear for the sector call sign.
    bed()
    slab(-107, 73, -10, 191, 111, steelblue, 9)
    slab(-109, 72, -7, 170, 93, cream, 6, 1.4)
    plate(-109, 72, -7, 161, 84, 1.48, enamel, mode=3)
    slab(-107, -93, -14, 192, 67, iron, 8)
    slab(-118, -92, -10, 158, 57, aluminium, 8, 1)
    slab(-17, -93, -6, 25, 48, oxide, 3)
    slab(99, 46, -38, 204, 147, basalt)
    slab(97, 67, -37, 170, 112, pitch, 9)
    slab(100, 62, -40, 118, 63, rubber, 6)
    # Top and bottom of the transfer deck. Double skin over the door
    # tracks. Fit the machinery below the original end of the arm.
    for s in signs:
        slab(101 + 88 * s, 69, -9, 26, 124, steelblue, 5)
        plate(101 + 88 * s, 61, -7, 14, 79, 6, orange if s == 1 else zinc, 3)
        slab(101 + 75 * s, 66, -17, 9, 80, zinc, 2)
        slab(95 + 58 * s, 83, -29, 23, 46, iron, 4)
    slab(101, 115, -7, 149, 28, zinc, 4, 1)
    plate(101, 109, -7, 124, 6, 7, iron, mode=4)
    slab(104, 24, -9, 149, 8, steel, 1)
    plate(103, 32, -19, 111, 2.2, 11, amber, mode=2)
    plate(101, 14, -14, 173, 3, 20, iron)
    slab(0, -27, -25, 412, 65, basalt, 7)
    for k in range(3):
        x = -140 + 139 * k
        slab(x, -28, -20, 127, 40, steelblue, 6)
        for j in (-1, 1):
            y = -28 + j * 9
            plate(x, y, -18, 117, 13, 12, pitch, 3)
            plate(x - 6, y, -14, 93, 4.9, 8, [lamp, amber, frost][(k + j) % 3], mode=2)
    for y in (-5, -28, -51):
        plate(0, y, -15, 412, 6, 20, zinc if y == -5 else steel, 1)
    slab(29, -96, -4, 55, 66, orange, 4)
    slab(126, -93, -17, 135, 69, steelblue, 5)
    for i in range(4):
        slab(81 + 32 * i, -96, -10, 26, 56, zinc, 2)
    finish("office")


def recess():
    for k in range(3):
        x = -140 + 139 * k
        plate(x + 51, -28, -11, 4, 38, 9, brass)
        for i in range(11):
            plate(x - 53 + 9.51 * i, -28, -10, 1.6, 38, 6, iron)
        for s in signs:
            y = s * 9 - 28
            plate(x + 43, y, -11, 4, 8, 4.7, lamp, mode=2)
            plate(x + 46, y, -11, 1.9, 8, 4.7, rubber)
            plate(x + (s * 31 if k != 1 else -s * 10), y, -11, 11.2, 9, 6, basalt)
            plate(x - 4, y - 1.45, -9.71, 96, 1, 6, steel)
        shop.gallery(x, -52, -3, 126, 7.46)
    for s in signs:
        for i in range(4):
            plate(101 + 60 * s, 56 + 11 * i, -24, 16, 4, 23, brass if i == 2 else steel)
        pipe(
            [
                (s * 173 + 22, -96, -12),
                (s * 173 + 22, -80, -8),
                (s * 158 + 22, -76, -7),
                (s * 137 + 22, -76, -7),
            ],
            3.5,
            brass,
        )
        for j in range(3):
            x = 88 + 22 * j + 51 * s
            plate(x, 96, -26, 13.76, 5, 29, steel, 1)
            plate(x, 95, -13, 9.43, 3.1, 10, lamp, mode=2)
    # A narrow transfer deck, four rungs below the workboat.
    rail((28, 48, -11), (175, 48, -11), 4, steel, 9)
    plate(101, 47, -22, 147, 4.1, 27, steelblue, 2)
    plate(101, 44, -9.5, 151, 2.6, 4, iron)
    for i in range(10):
        x = 39 + 13.63 * i
        plate(x, 48, -9.3, 6.74, 0.59, 2.22, oxide if i % 2 else sand)
        if i % 3 == 0:
            plate(x, 45, -7.4, 2.34, 0.91, 1.6, lamp, mode=2)
    shop.gallery(119, 46, -6.1, 102, 5.4)
    for s in signs:
        plate(78 + 6 * s, 50, -20, 3.4, 3, 18, iron, 0.53)
        rail((78 + 9 * s, 50, -19), (78 + 5 * s, 53.14, -18), 1.57, brass)
        # Lower service track with a removable rail section at the ramp.
        for y in (60, 64):
            pipe(
                [
                    (102 + 57 * s, y, -27),
                    (102 + 60 * s, y, -33),
                    (102 + 54 * s, y + 3, -34),
                    (102 + 22 * s, y + 3, -34),
                ],
                1.27,
                copper if y == 60 else steel,
            )
    # Overhead launch cradle and a suspended hook.
    for y in (83, 88):
        plate(101, y, -19, 128, 1.2, 14, steelblue)
        plate(101, y, -11, 131, 1.7, 3, zinc)
    for i in range(15):
        x = 39 + 8.1 * i
        rail((x, 83, -11), (x + 8, 88, -11), 0.65, iron)
    plate(88, 84, -17, 17, 8, 16, steel, 1.13)
    plate(88, 84, -9.4, 12, 6, 3.4, orange, 1.12)
    plate(91, 83, -7.7, 2.83, 2.5, 1.32, amber, mode=2)
    for x in (80, 85):
        rail((x, 83, -19), (x, 71, -19), 0.71, copper, n=6)
    plate(82.5, 71, -19, 8.2, 4.1, 4, iron, 1.6)
    plate(82.5, 69, -19, 2.27, 4.2, 2, brass, 1.03)
    # Transfer pallet with ribbed cargo boxes, farther back in shadow.
    for j in range(4):
        x = 110 + 11.3 * j
        for i in range(1 + int(j >= 1) + int(j == 2)):
            y = 53.21 + 8.3 * i
            plate(x, y, -24, 10.3, 7.88, 17.45, [steel, oxide, zinc][(j + i) % 3], 0.83, 0.34)
            plate(x, y, -15.51, 9.73, 6.84, 1.33, steelblue, 1.02)
            for k in range(3):
                plate(x - 2.9 + 2.9 * k, y, -14.9, 1.83, 4.95, 1.1, zinc if i % 2 else iron)
            plate(x - 2.88, y + 1.23, -14.4, 1.64, 1.26, 0.79, cream)
    for j in range(4):
        x = 65 + 21 * j
        for k in range(3):
            plate(x - 6 + k * 3, 76, -35, 2.01, 3.1, 5.3, amber if j == 2 else lamp, mode=2)
    for j in range(5):
        plate(-120, -109 + j * 8.3, -10, 114, 4, 5, iron)
        plate(-120, -108 + j * 8.3, -7, 112, 2.2, 4, steel)
    for j in range(4):
        x = 77 + 32 * j
        plate(x, -94, -9, 11, 27, 7, rubber, 1)
        plate(x, -98, -8, 7, 17, 9, steel, 1)
    plate(29, -81, -4, 32, 4, 3, edge)
    plate(29, -89, -4, 32, 2, 3, edge)
    plate(29, -102, -4, 20, 11, 3, iron, 2)
    finish("recess")


def buffer():
    # A quieter expanse of ablative cladding. The shadow channel in the
    # centre has room for shock absorbers and the lines that drive them.
    bed()
    slab(-29, 0, -36, 345, 243, iron, 12)
    for s in signs:
        slab(-32, s * 85, -15, 342, 88, steelblue, 6)
        slab(-61, s * 82, -8, 265, 76, cream if s > 0 else zinc, 7, 1.9)
        slab(108, s * 84, -10, 57, 79, aluminium, 6, 1)
        slab(-84, s * 41, -13, 232, 8, oxide, 2)
        plate(-140, s * 21, -28, 98, 11, 17, pitch, 3)
    slab(176, 0, -8, 55, 251, copper, 5)
    slab(176, -18, -6, 41, 169, steel, 4, 1)
    slab(174, 93, -6, 32, 36, cream, 4)
    for k in range(3):
        x = -45 + 65 * k
        slab(x, 0, -27, 61, 66, basalt, 6)
        rail((x, -30, -17), (x, 30, -17), 29, iron, n=10)
        rail((x, -18, -17), (x, 16, -17), 30, aluminium, n=10)
        plate(x, -17, -7, 47, 13, 11, steel, 2)
        plate(x, 15, -8, 47, 9, 14, copper, 2)
    finish("buffer")


def hoses():
    for s in signs:
        for i in range(3):
            y = (13 + 7 * i) * s
            pipe(
                [
                    (-195, y, -24),
                    (-167, y, -13),
                    (-84, y, -13),
                    (-61, y + 10 * s, -20),
                    (-42, y + 9 * s, -20),
                ],
                5.2,
                zinc if i != 1 else copper,
            )
        for i in range(2):
            x = -153 + 179 * i
            plate(x, s * 70, -8, 46, 23, 4, steelblue, 4)
            plate(x + 3, s * 70, -7, 36, 12, 6, basalt, 2)
            for j in range(4):
                plate(x - 10 + 9 * j, s * 70, -5, 4.7, 5, 4, brass if j % 2 else iron)
        for i in range(9):
            x = -151 + i * 18.2
            plate(x, 106 * s, -8, 13.4, 4, 6, zinc, 1)
        for i in range(5):
            x = 107 + 4 * s
            plate(x, s * (57 + 12 * i), -10, 29, 6, 8, iron, 1)
        for k in range(3):
            x = 65 * k - 45
            pipe(
                [
                    (x - 24, 46 * s, -6),
                    (x - 24, 23 * s, -6),
                    (x - 25, 16 * s, -10),
                    (x - 27, 8 * s, -19),
                    (x - 6, 6 * s, -25),
                ],
                3.2,
                steel,
            )
        plate(175, 100 * s, -5, 17, 5, 7, basalt)
        plate(175, 100 * s, -2.69, 10, 2.5, 3, amber, mode=2)
    plate(170, -20, -5, 13, 122, 8, basalt, 3)
    for j in range(19):
        plate(170, -73 + j * 6, -4.1, 11, 2.88, 7, aluminium)
    finish("hoses")


def gantry():
    # This traverse crosses the seam between two pieces. Its handrail,
    # hatch spacing and access deck stay near human scale on the drum.
    plate(0, -118, -8, 432, 24, 11, basalt)
    plate(0, -103, -7, 432, 5, 8, steelblue)
    plate(0, -131, -7.2, 432, 3.4, 8, iron)
    for i in range(7):
        x = -176 + 56 * i
        plate(x, -116, -6, 53, 15.4, 8.7, zinc if i % 3 else iron, 2)
        plate(x, -118, -5, 47, 7, 7, shadow)
        plate(
            x - 3,
            -117,
            -4,
            38.2,
            3.6,
            5,
            (amber if i == 4 else lamp) if i in (0, 1, 4, 5) else iron,
            mode=2 if i in (0, 1, 4, 5) else 0,
        )
        for j in range(5):
            plate(x - 17 + 7.42 * j, -116, -3.5, 1.43, 11.91, 6, basalt)
        plate(x + 24, -119, -3.4, 7.63, 17.27, 6, steelblue, 1.3)
        plate(x + 24, -123, -3, 4.75, 2.43, 5.1, aluminium)
        if i % 3 == 1:
            plate(x - 7, -116, -3.11, 33.61, 18.17, 5.78, steel, 2.1)
            plate(x - 13, -119, -2.66, 9, 6, 4.9, rubber, 0.6)
            plate(x - 14, -118, -2, 4.34, 2.35, 3.67, oxide)
    shop.gallery(-12, -123, -0.74, 396, 7.3)
    for i in range(5):
        x = -202 + i * 99
        plate(x, -101, -5.4, 7, 13, 9, iron)
        plate(x - 1.9, -102, -5.1, 1.88, 11, 9.11, aluminium)
    for j in range(3):
        y = 129 - 3.38 * j
        pipe(
            [
                (-216, y, -6),
                (-189, y, -6),
                (-173, y - 9, -4),
                (-46, y - 9, -4),
                (-14, y, -7),
                (69, y, -7),
                (83, y - 11, -4),
                (143, y - 11, -4),
                (159, y, -6),
                (216, y, -6),
            ],
            2.29 if j == 0 else 1.52,
            (copper, steel, basalt)[j],
            6,
        )
    for x, y in ((-145, 117), (-55, 116), (50, 124), (117, 115), (190, 125)):
        plate(x, y, -5.3, 8, 14.6, 7.7, iron, 1)
        for s in signs:
            plate(x + 2.9 * s, y, -4.81, 1.03, 16, 8.61, zinc)
    finish("gantry")


def throat():
    # Cable ladder at the right of the clutch. An articulated service
    # bridge carries a small winch and cantilevered lamp heads.
    for k in range(3):
        x = 51 + k * 4
        pipe(
            [
                (x, 122, -26),
                (x, 101, -6),
                (x, 35, -6),
                (x + 15, 24, -6),
                (x + 52, 24, -6),
                (x + 73, 39, -9),
                (x + 97, 39, -9),
                (x + 111, 58, -6),
                (x + 111, 117, -6),
            ],
            2.77 if k == 0 else 1.47,
            (brass, basalt, aluminium)[k],
            6,
        )
    for s in signs:
        for i in range(3):
            x = -181 + i * 18
            y = s * (72.5 + 18 * i)
            plate(x, y, -14, 15, 13, 20, iron, 2)
            plate(x - 2, y, -7, 7.3, 11, 8, zinc, 1.5)
            cylinder(x - 2, y - 1, -3, 1.94, 4, brass, 6)
        for i in range(6):
            x = 77 + 13 * i
            plate(x, s * 14, -9, 9.37, 12, 9, iron)
            plate(x + 2, s * 17, -6, 12.2, 3.1, 4, zinc)
        pipe(
            [
                (205, 75 * s, -7),
                (194, 75 * s, -7),
                (187, 62 * s, -5),
                (166, 61 * s, -6),
                (155, 48 * s, -9),
                (152, 43 * s, -13),
            ],
            2.3,
            copper,
        )
        for j in range(5):
            plate(193, 106 * s - 6 * j * s, -3.7, 7.2, 4, 5, iron, 1)
    for k in range(5):
        x = -175 + k * 53
        y = 105 - abs(2 - k) * 11
        plate(x, y, -7, 12.6, 13.8, 9.4, steelblue, 1.3)
        cylinder(x - 2, y - 1, -4, 3.8, 5, iron, 8)
        cylinder(x - 2, y - 1, -3, 1.3, 5, sand, 6)
        if k < 4:
            a = (x, y, -2.6)
            b = (x + 53, 105 - abs(1 - k) * 11, -2.6)
            # diagonal top beam never enters the rotating disk
            # where the two inner supports meet the guard.
            if k in (0, 3):
                rail(a, b, 2.27, iron, 3.83)
    for j in range(12):
        x = 77 + j * 5.8
        plate(x, 0.5, -7, 1.38, 14, 8, basalt)
    for i in range(8):
        a = TAU * (i + 0.5) / 8
        rim(-72, 0, -3, 102, 4.6, 2.88, iron, 3, start=a + 0.056, arc=0.18)
        for j in range(3):
            u = a + 0.04 + j * 0.074
            cylinder(-72 + 102 * cos(u), 102 * sin(u), -2.56, 1.91, 4.37, zinc, 6)
    finish("throat")


def ratchet():
    # Two races of real lock pins. A removable section leaves the root
    # of each blade accessible without unseating the main bearing.
    for j in range(9):
        a = TAU * j / 9
        for k in range(2):
            t = a + 0.051 + 0.132 * k

            def point(r, v, base=t):
                return r * cos(base + v), r * sin(base + v)

            x, y = point(48, -0.064)
            u, v = point(65, 0.041)
            rail((x, y, -9), (u, v, -9), 1.77 if k else 3.3, steelblue if k else aluminium, 3.22)
            cylinder(u, v, -7, 1.49, 3, iron, 6)
        rim(0, 0, -6.3, 58.3, 3.8, 1.73, iron, 5, start=a - 0.072, arc=0.283)
        rim(0, 0, -6.5, 80.2, 3.23, 2.33, zinc if j % 4 else iron, 6, start=a - 0.17, arc=0.563)
        for k in range(3):
            u = a - 0.047 + k * 0.15
            cylinder(82 * cos(u), 82 * sin(u), -5, 1.69, 4.82, iron, 6)
        rim(0, 0, -2.7, 21, 3.3, 4.2, iron, 4, start=a + 0.047, arc=0.59)
        cylinder(17 * cos(a), 17 * sin(a), -2.4, 1.21, 3.9, sand, 6)
    rim(0, 0, -1.99, 12.1, 3.73, 1.93, iron, 24)
    finish("ratchet")


def chase():
    # A rim runway for the mobile service cage. The telescope and
    # floodlights are above the whole front skin, inside the end stops.
    plate(0, 123, -6.9, 390, 7.4, 2.45, iron, 1)
    for s in signs:
        plate(0, 123 + s * 3.57, -5.7, 389, 1.4, 1.8, zinc)
        plate(189 * s, 124, -4, 7.2, 12, 6, oxide, 2)
        plate(188 * s, 122, -2.8, 4.34, 7, 4.6, basalt)
        plate(188 * s, 121, -1, 2.62, 3, 1.28, amber, mode=2)
    for i in range(28):
        x = -179 + 13.3 * i
        plate(x, 124, -7, 1.7, 13, 4.3, steelblue)
        if i % 7 == 2:
            plate(x, 115, -6, 8.2, 4, 4.3, iron, 1)
            plate(x, 114, -4.5, 5.1, 1.8, 3.4, lamp, mode=2)
    for q in range(4):
        a = TAU * (q + 0.5) / 4
        # Inspection spot between the two curved runs of protective
        # glass. The cap in front leaves a slit facing into the drum.
        c, s = cos(a), sin(a)
        x, y = -72 + 105 * c, 105 * s
        width = 12 if q % 2 else 18
        rail((x - s * width, y + c * width, -6), (x + s * width, y - c * width, -6), 9, iron, 6)
        for r in (-1, 1):
            u, v = x + r * width * 0.56 * s, y - r * width * 0.56 * c
            rail((u + c * 5, v + s * 5, -5), (u - c * 7, v - s * 7, -5), 8, steelblue, 6.42)
            rail(
                (u - c * 5, v - s * 5, -3.78),
                (u - c * 8, v - s * 8, -3.78),
                5.27,
                amber if q == 1 else frost,
                3,
                2,
            )
            cylinder(u + c * 3, v + s * 3, -2.3, 1.64, 2.47, copper, 6)
    finish("chase")


def cradle():
    # A 39 m inspection carriage. Retaining the two separate load
    # wheels keeps its suspension above the carrying beam at all times.
    for s in signs:
        cylinder(10 * s, 124, -3.62, 4.6, 3, shadow, 12)
        cylinder(10 * s, 124, -3.1, 3.35, 4.3, zinc, 12)
        plate(s * 10, 119, -3.66, 4.6, 15, 4, steel, 1)
        plate(s * 9, 119, -2.46, 3.41, 7.6, 2.63, oxide)
    plate(0, 112, -3.86, 37, 12, 4.13, iron, 2)
    plate(3.5, 111, -2.85, 23, 13, 4.27, orange, 2)
    plate(7, 111, -1.56, 11, 6, 2.2, basalt, 1)
    plate(7, 111.6, -1.28, 8.5, 3.26, 1.82, lamp, mode=2)
    plate(-3, 108, -1.7, 4.04, 6, 1.43, rubber)
    plate(-3, 110, -1.17, 3.1, 1.42, 1.37, lamp, mode=2)
    plate(-13, 112, -2.06, 8, 7, 2.98, zinc, 1)
    for i in range(3):
        plate(-15 + i * 2, 111, -0.77, 0.88, 3.28, 0.93, iron)
    plate(-1, 104, -3.72, 39, 2.1, 4.62, brass)
    for s in signs:
        plate(s * 16, 104, -2.67, 4, 1.38, 3.97, basalt)
        plate(12 * s, 101, -4, 5.47, 6.02, 4.83, steelblue, 1)
        plate(12 * s, 98, -2.04, 3.48, 2.78, 2.47, frost, mode=2)
        pipe(
            [(s * 14, 116, -2.77), (s * 19, 112, -2.77), (s * 19, 107, -2.77), (s * 16, 105, -2.77)],
            0.87,
            steel,
            6,
        )
    # Storm shutters, a side entry with a short external walk,
    # suspended hose and a pair of running lights.
    plate(7, 114.4, -1.32, 13.11, 1.2, 1.26, steelblue, 0.48)
    plate(1.4, 111, -0.79, 0.93, 6.82, 1.02, basalt)
    plate(5.62, 111, -0.69, 0.54, 6.36, 1.02, basalt)
    plate(8.83, 111, -0.69, 0.54, 6.12, 1.02, basalt)
    plate(7, 110, -0.62, 9.72, 0.59, 0.77, zinc)
    plate(-3.02, 112.77, -0.89, 5.42, 0.47, 0.82, cream)
    plate(-2.97, 108.31, -0.66, 3.74, 0.47, 0.61, iron)
    plate(-2.46, 106.02, -0.62, 5.48, 0.61, 0.93, steel)
    plate(-11.01, 104.46, -1.21, 13.01, 0.37, 1.78, steelblue)
    for x in (-17, -14, -9, -5):
        plate(x, 105.71, -0.42, 0.22, 2.44, 0.3, zinc)
    for y in (105.66, 106.67):
        plate(-11, y, -0.42, 12.24, 0.21, 0.3, brass)
    for s in signs:
        cylinder(10 * s, 124, -1.04, 2.6, 1.6, iron, 16)
        cylinder(10 * s, 124, -0.68, 1.48, 1.12, copper, 10)
        plate(10 * s, 118, -1.47, 3, 3.4, 1.94, iron, 0.7)
        plate(10 * s, 118, -0.48, 1.2, 2.2, 0.72, zinc)
        for x in (-1, 1):
            cylinder(12 * s + 1.91 * x, 101.74, -1.22, 0.69, 1.17, iron, 6)
        plate(12 * s, 98, -0.876, 0.62, 3.85, 1.33, iron)
        plate(s * 17.5, 115, -1.11, 1.27, 1.23, 1.35, amber if s < 0 else frost, mode=2)
    for j in range(3):
        y = 116.81 + j * 0.74
        pipe(
            [
                (-17.8, y, -3.02),
                (-11.1, y + 2.11, -2.19),
                (-6.64, y + 2.38, -1.34),
                (0.3, y + 0.24, -1.34),
                (11, y + 0.78, -1.87),
                (13, y + 0.7, -4.72),
            ],
            0.49,
            copper if j == 2 else steel,
            6,
        )
    pipe(
        [(-8, 103, -3), (-6, 100, -2), (-2, 98, -2), (2.7, 98, -2), (6.5, 101, -2), (7, 104, -3)],
        0.7,
        iron,
        6,
    )
    for j in range(6):
        plate(4.1 + j * 1.43, 106.72, -0.67, 0.79, 1.41, 0.69, steelblue)
    finish("cradle")


def show():
    offsets = {
        "hoist": (-265, 190),
        "rigging": (-265, 190),
        "cradle": (-251, 190),
        "chase": (-265, 190),
        "gantry": (-265, 190),
        "throat": (-265, 190),
        "ratchet": (-337, 190),
        "drum": (-337, 190),
        "winding": (-337, 190),
        "shunt": (265, 190),
        "teeth": (265, 190),
        "office": (-265, -190),
        "recess": (-265, -190),
        "tender": (-265, -190),
        "buffer": (265, -190),
        "hoses": (265, -190),
    }
    for ob in shop.parts:
        x, z = offsets[ob.name]
        ob.location = (x, 0, z)
    bpy.context.view_layer.objects.active = shop.parts[0]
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
        v.region_3d.view_rotation = Vector((0.14, 1, -0.17)).to_track_quat("-Z", "Y")
        v.region_3d.view_distance = 1045
        v.region_3d.view_location = (0, 0, 0)
        v.region_3d.view_perspective = "ORTHO"


if __name__ == "__main__":
    hoist()
    rigging()
    drum()
    winding()
    shunt()
    teeth()
    office()
    recess()
    buffer()
    hoses()
    gantry()
    throat()
    ratchet()
    # The same K-8 that clears the apron on the ground. Its span and
    # lifting fins fit between the transfer track and the lifting hook.
    shop.tender()
    craft = shop.parts[-1]
    craft.data.transform(
        Matrix.Translation((78.0, 54.0, -20.0))
        @ Matrix.Diagonal((1.23, 1.23, 0.764, 1.0))
        @ Matrix.Rotation(-2.74, 4, "Y")
    )
    craft.data.update()
    # Lower all stationary and rotating machinery behind the rail.
    # The rear of each casting remains on its original bed.
    for ob in shop.parts:
        for v in ob.data.vertices:
            v.co.z = -7.6 + v.co.z * (40.4 / 48)
        ob.data.update()
    chase()
    cradle()
    if "--" in sys.argv:
        show()
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index("--") + 1]).resolve()))
    shop.pack(shop.root / "web/media/arrestors.bin")
