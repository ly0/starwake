"""West yard machinery from the A-01 field survey. SI units, Y is up.

blender -b --factory-startup --python tools/ship/camshaft.py
Append -- path/to/works.blend for a level-three equipment display.
"""

from math import atan2, cos, sin, sqrt
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as mill
from castings import (
    TAU,
    aluminium,
    basalt,
    brass,
    enamel,
    finish,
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
    skin,
    edge,
)

red, coat, ochre = 0xA44525, 0x355867, 0xC88632


def pin(x, y, z0, z1, d, paint, n=8, mode=0):
    rail((x, y, z0), (x, y, z1), d, paint, n=n, mode=mode)


def rivets(x, y, z, r, s, d=0.074, n=10, paint=steel):
    for i in range(n):
        a = (i + 0.5) * TAU / n
        pin(x + r * cos(a), y + r * sin(a), z, z + 0.59 * d * s, d, paint, 6, 1)


def shaft():
    # Bearing pedestals sit clear of both cheeks of the oscillating girder.
    for s in signs:
        z = 2.48 * s
        plate(0, -1.28, z, 2.82, 0.176, 0.57, basalt, 0.052, 0.008)
        plate(0, -1.184, z, 2.72, 0.074, 0.548, steel)
        foot = [(-1.23, -1.17), (-0.67, 0.25), (-0.39, 0.6), (0.39, 0.6), (0.67, 0.25), (1.23, -1.17)]
        web(foot, z - 0.194, z + 0.194, iron, 0.034)
        for side in signs:
            rail(
                (side * 1.16, -1.17, z + 0.219 * s),
                (side * 0.58, 0.19, z + 0.219 * s),
                0.129,
                aluminium,
                0.116,
            )
            plate(side * 0.901, -1.112, z, 0.48, 0.089, 0.61, oxide, 0.024)
            plate(side * 0.74, -1.06, z, 0.116, 0.197, 0.439, steel)
        for r, w, h, t, c in [
            (0.77, 0.104, 0.18, 0.228, basalt),
            (0.691, 0.116, 0.202, 0.29, red),
            (0.58, 0.063, 0.163, 0.34, enamel),
            (0.519, 0.13, 0.076, 0.36, iron),
            (0.4, 0.073, 0.114, 0.4, brass),
        ]:
            rim(0, 0, z + s * t, r, h, w, c, 36, 1 if c in (brass, enamel) else 0)
        rivets(0, 0, z + s * 0.38, 0.628, s, 0.078, 14, edge)
        pin(0, 0, z + 0.32 * s, z + 0.472 * s, 0.672, basalt, 28)
        pin(0, 0, z + 0.46 * s, z + 0.504 * s, 0.445, aluminium, 12, 1)
        pin(0, 0, z + 0.502 * s, z + 0.531 * s, 0.231, iron, 6)
        plate(0, 0, z + 0.548 * s, 0.043, 0.163, 0.037, brass)
        pipe(
            [
                (-1.27, -1.28, z + 0.302 * s),
                (-1.26, -0.89, z + 0.305 * s),
                (-1.1, -0.73, z + 0.301 * s),
                (-0.94, -0.73, z + 0.301 * s),
                (-0.77, -0.56, z + 0.301 * s),
                (-0.64, -0.16, z + 0.301 * s),
            ],
            0.051,
            ochre,
        )
    finish("pedestal")


def beam():
    # Paired open webs. The return weights are laminated plates, not a
    # single solid, and can be removed separately at the back of the beam.
    for s in signs:
        z = s * 0.51
        for k in signs:
            rail((k * 0.04, 0.573, z), (k * 3.86, 0.237, z), 0.116, red, 0.21)
            rail((k * 0.04, -0.488, z), (k * 3.86, -0.238, z), 0.118, oxide, 0.21)
            rail((k * 0.06, 0.637, z), (k * 3.88, 0.302, z), 0.026, enamel, 0.209)
            for j in range(7):
                a, b = 0.46 + j * 0.46, 0.92 + j * 0.46
                h = 1 if j % 2 else -1
                rail(
                    (k * a, h * (0.53 - 0.073 * a), z),
                    (k * b, -h * (0.53 - 0.073 * b), z),
                    0.102,
                    red if j % 3 else iron,
                    0.158,
                )
            for dx in [0.56, 1.84, 3.05]:
                t = 0.48 - 0.066 * dx
                plate(k * dx, 0, z, 0.114, 2 * t + 0.12, 0.198, red, 0.029)
                for v in signs:
                    pin(k * dx, v * t, z + 0.104 * s, z + 0.139 * s, 0.078, edge, 6, 1)
        plate(0, 0.04, z, 1.31, 1.14, 0.304, iron, 0.25, 0.038)
        rim(0, 0, z + s * 0.16, 0.563, 0.144, 0.162, red, 32)
        rim(0, 0, z + s * 0.231, 0.479, 0.066, 0.084, aluminium, 30, 1)
        rivets(0, 0, z + s * 0.23, 0.519, s, 0.061, 12)
        for x in [-3.85, 3.87]:
            plate(x, 0, z, 0.76, 0.79, 0.268, red, 0.26, 0.024)
            pin(x, 0, z + 0.107 * s, z + 0.248 * s, 0.634, basalt, 20)
            rim(x, 0, z + 0.239 * s, 0.286, 0.138, 0.08, brass, 22, 1)
            pin(x, 0, z + 0.21 * s, z + 0.326 * s, 0.376, iron, 8)
        pipe(
            [
                (-3.81, 0.30, z - 0.23 * s),
                (-2.98, 0.486, z - 0.23 * s),
                (-0.12, 0.733, z - 0.23 * s),
                (0.76, 0.679, z - 0.23 * s),
                (3.64, 0.415, z - 0.23 * s),
                (3.87, 0.213, z - 0.23 * s),
            ],
            0.065,
            iron,
        )
    for dx in [-2.46, -0.82, 0.82, 2.46]:
        h = 0.542 - 0.073 * abs(dx)
        plate(dx, h - 0.06, 0, 0.277, 0.117, 1.14, steel, 0.03)
        plate(dx, -h + 0.073, 0, 0.191, 0.074, 1.14, iron, 0.017)
    # Seven removable slabs on a keyed tie shaft.
    pin(-3.85, 0, -0.89, 0.89, 0.353, steel, 16, 1)
    plate(-3.93, -0.434, 0, 0.664, 0.785, 0.661, iron, 0.102)
    for j in range(7):
        z = 0.249 * (j - 3)
        plate(-3.972, -0.99, z, 1.29, 1.11, 0.225, basalt if j % 2 else iron, 0.242, 0.031)
    for s in signs:
        plate(-3.972, -0.991, 0.875 * s, 1.22, 0.943, 0.093, oxide, 0.173, 0.012)
        for y in [-1.233, -0.77]:
            for x in [-4.321, -3.63]:
                pin(x, y, 0.912 * s, 0.988 * s, 0.162, steel, 6, 1)
        plate(-3.972, -1, 0.93 * s, 1.096, 0.103, 0.04, ochre)
    plate(-4.38, -0.593, 0, 0.265, 0.987, 1.36, iron, 0.109, 0.012)
    pin(3.87, 0, -0.866, 0.866, 0.283, steel, 18, 1)
    finish("girder")


def ram():
    # A clevis at each end of the pull rod. The piston slides vertically
    # in the base while the short rocker link takes the horizontal throw.
    for s in signs:
        z = 0.239 * s
        rim(0, 0, z, 0.285, 0.171, 0.141, oxide, 24)
        rim(0, 0, z + 0.092 * s, 0.237, 0.054, 0.089, aluminium, 18, 1)
        plate(0, -0.338, z, 0.319, 0.43, 0.181, oxide, 0.079, 0.015)
    rail((0, -0.367, 0), (0, -3.91, 0), 0.206, edge, n=14, mode=1)
    plate(0, -0.56, 0, 0.441, 0.37, 0.762, basalt, 0.085, 0.023)
    for y in [-0.793, -3.427, -3.599]:
        rail((0, y, 0), (0, y + 0.102, 0), 0.323, brass, n=12, mode=1)
    rim(0, -3.95, 0, 0.244, 0.519, 0.135, iron, 20)
    finish("link")
    for s in signs:
        z = 0.325 * s
        rim(0, 0, z, 0.284, 0.112, 0.158, steel, 20)
        plate(0, -0.317, z, 0.355, 0.416, 0.117, iron, 0.067)
    pin(0, 0, -0.437, 0.437, 0.234, ochre, 14)
    plate(0, -0.56, 0, 0.68, 0.31, 0.79, red, 0.061, 0.014)
    for x in [-0.178, 0.178]:
        rail((x, -0.637, 0), (x, -5.23, 0), 0.206, aluminium, mode=1, n=14)
    for y in [-0.93, -1.16]:
        plate(0, y, 0, 0.749, 0.111, 0.497, basalt, 0.028)
    finish("piston")
    for y, h, d, c in [
        (1.343, 1.65, 1.46, basalt),
        (2.81, 2.11, 1.103, iron),
        (3.14, 1.014, 1.15, red),
        (4.03, 0.86, 0.951, steel),
    ]:
        rail((0, y - 0.5 * h, 0), (0, y + 0.5 * h, 0), d, c, n=20)
    for y in [1.044, 2.014, 2.29, 3.734, 4.216, 4.381]:
        rail((0, y, 0), (0, y + 0.102, 0), 1.295 if y < 4 else 1.081, aluminium, n=20, mode=1)
    for s in signs:
        rail((0.608 * s, 1.332, 0), (0.608 * s, 4.884, 0), 0.122, iron, n=10)
        pipe(
            [
                (0.42 * s, 4.172, 0.136),
                (0.711 * s, 4.036, 0.113),
                (0.762 * s, 3.836, 0.072),
                (0.762 * s, 1.486, 0.072),
                (0.518 * s, 1.201, 0.05),
            ],
            0.076,
            brass,
        )
    finish("pump")


def skip():
    # The tray and load have separate origins so a cart can be turned
    # around without mirroring relief, trim or the irregular ore.
    plate(0, 0.013, 0, 0.923, 0.078, 0.544, iron, 0.022, 0.009)
    for s in signs:
        z = 0.269 * s
        rail((-0.399, 0.069, z), (0.399, 0.069, z), 0.054, steel, 0.041)
        plate(0, 0.108, z, 0.824, 0.073, 0.035, oxide, 0.021)
        for x in [-0.271, 0.274]:
            plate(x, 0.122, z, 0.052, 0.182, 0.052, basalt)
            pin(x, 0.117, 0.286 * s, 0.306 * s, 0.043, edge, 6, 1)
        rail((-0.417 * s, 0.034, 0), (-0.493 * s, 0.244, 0), 0.047, iron, 0.56)
        plate(-0.486 * s, 0.229, 0, 0.066, 0.061, 0.58, ochre, 0.014)
    finish("skip")


def chip(rng, centre, radii, c):
    # Fractured ore. Two offset cleavage planes leave facets to reflect
    # the light of the inspection lamps and oven, even at low sun angles.
    pos = []
    n = rng.randint(5, 7)
    tilt = rng.uniform(-0.4, 0.4)
    ca, sa = cos(tilt), sin(tilt)
    t = rng.random()
    for j, (r, y) in enumerate([(0.77, -0.85), (1.0, -0.044), (0.591, 0.707)]):
        for i in range(n):
            a = t + TAU * (i + rng.uniform(-0.17, 0.17)) / n
            radius = r * rng.uniform(0.847, 1.159)
            x, z = cos(a) * radius * radii[0], sin(a) * radius * radii[2]
            v = (y + rng.uniform(-0.199, 0.193)) * radii[1]
            pos.append((centre[0] + x * ca - v * sa, centre[1] + v * ca + x * sa, centre[2] + z))
    f = [list(range(n)), list(reversed(range(n * 2, n * 3)))]
    for k in [0, n]:
        for a in range(n):
            x, z = a + k, k + (a + 1) % n
            f.extend([(x, x + n, z), (z, x + n, z + n)])
    # Break up each broad planar side at shared midpoints. Keep the
    # fractures watertight across the next triangle's common edge.
    origin = Vector(centre)
    splits = {}

    def mid(a, b):
        key = tuple(sorted((a, b)))
        if key not in splits:
            splits[key] = len(pos)
            delta = (Vector(pos[a]) + Vector(pos[b])) * 0.5 - origin
            pos.append(tuple(origin + delta * rng.uniform(0.742, 1.132)))
        return splits[key]

    facets = []
    for face in f:
        if len(face) != 3:
            facets.append(face)
            continue
        a, b, d = face
        i, j, k = mid(a, b), mid(b, d), mid(d, a)
        facets.extend([(a, i, k), (b, j, i), (d, k, j), (i, j, k)])
    skin(pos, facets, c)


def ore():
    colors = [0x3C3431, 0x776457, 0x905334, 0x574C46, 0xA9764D, 0x605148, 0x9A805E, 0x3D4044]
    for i in range(6):
        r = Random(9157 + i)
        for j in range(3):
            x = (j - 1) * 0.274
            for s in signs:
                chip(r, (x, 0.155, 0.111 * s), (0.149, r.uniform(0.095, 0.126), 0.117), r.choice(colors))
        if i:
            chip(
                r,
                (0.105 if i == 1 else -0.129, 0.29, 0.013),
                (0.214, r.uniform(0.141, 0.203), 0.176),
                colors[2 * i % len(colors)],
            )
        if i != 1:
            chip(r, (0.223, 0.246, -0.064), (0.131, 0.1, 0.124), r.choice(colors))
        finish("ore" + str(i))


def rotor():
    # Eight cambered vanes, balanced on the motor behind the grille.
    for i in range(8):
        v = []
        for r, a, w, d in [
            (0.171, 0.16, 0.29, 0.052),
            (0.485, 0.033, 0.17, 0.067),
            (0.895, -0.21, 0.136, 0.034),
        ]:
            t = i * TAU / 8 + a
            for f, h in [(-1, -d), (1, d), (1, d + 0.026), (-1, 0.026 - d)]:
                v.append((r * cos(t + w * f), r * sin(t + w * f), h))
        skin(
            v,
            [[3, 2, 1, 0], [8, 9, 10, 11]]
            + [
                [j + k, j + (k + 1) % 4, j + 4 + (k + 1) % 4, j + 4 + k]
                for j in [0, 4]
                for k in range(4)
            ],
            aluminium if i else ochre,
        )
    pin(0, 0, -0.105, 0.114, 0.491, iron, 24)
    pin(0, 0, 0.093, 0.144, 0.321, enamel, 18)
    pin(0, 0, 0.121, 0.168, 0.16, iron, 8)
    rivets(0, 0, 0.108, 0.201, 1, 0.043, 8)
    finish("impeller")
    rim(0, 0, 0, 1.047, 0.352, 0.093, basalt, 44)
    rim(0, 0, 0.167, 1.063, 0.071, 0.129, steel, 44)
    rim(0, 0, 0.209, 0.987, 0.042, 0.054, enamel, 40)
    for r in [0.286, 0.513, 0.744, 0.883]:
        rim(0, 0, 0.229, r, 0.029, 0.025, iron, 34)
    for i in range(6):
        a = TAU * i / 6 + 0.136
        rail(
            (0.141 * cos(a), 0.141 * sin(a), 0.257), (1.054 * cos(a), 1.054 * sin(a), 0.228), 0.044, iron
        )
    pin(0, 0, 0.223, 0.283, 0.34, basalt, 20)
    pin(0, 0, 0.281, 0.294, 0.228, steel, 8)
    rivets(0, 0, 0.209, 1.012, 1, 0.044, 12)
    finish("guard")
    for ob in mill.parts[-2:]:
        ob.data.transform(Matrix.Rotation(-TAU / 4, 4, "X"))
        ob.data.update()


def terminal():
    # A dark return under each housing hides the turnaround of the skips.
    # The roofs are set from the same survey as the small distant shells.
    for k in signs:
        x = k * 0.909
        plate(x, 0, 0, 0.093, 0.21, 2.66, basalt, 0.026)
        for z in [-1.273, 1.273]:
            plate(x, -0.72, z, 0.163, 1.49, 0.213, iron, 0.052, 0.012)
            plate(x, -0.242, z, 0.184, 0.364, 0.249, ochre, 0.043)
            plate(x, -0.79, z, 0.183, 0.236, 0.254, steel, 0.021)
            plate(x, -1.41, z, 0.282, 0.184, 0.331, iron, 0.061)
            rail((x, -1.356, z), (0.535 * k, -1.94, z), 0.109, iron, 0.133)
        for j in range(3):
            z = (j - 1) * 0.82
            plate(0.956 * k, -0.34, z, 0.143, 0.51, 0.767, iron, 0.033)
            for i in range(5):
                plate(1.022 * k, -0.444 + 0.07 * i, z, 0.066, 0.031, 0.636, aluminium)
        plate(1.003 * k, -0.662, 0, 0.122, 0.09, 2.46, basalt)
        plate(1.044 * k, -0.712, 0, 0.094, 0.032, 1.78, lamp, mode=2)
        for z in [-1.309, 1.309]:
            plate(0, -1.155, z, 1.844, 0.122, 0.084, basalt)
    for i in range(9):
        plate(0, 0.096, -0.988 + i * 0.247, 1.646, 0.096, 0.145, iron, 0.036)
    for s in signs:
        plate(0.776 * s, 0.203, 0, 0.082, 0.127, 2.169, steel)
    finish("chute")


def furnace():
    # Split throat, firebrick reveals and small bleed tubes around an
    # unobstructed hot slit. All emission follows the refining cycle.
    for s in signs:
        for k in range(6):
            x = (k - 2.5) * 0.318
            plate(x, s * 0.36, 0.147, 0.305, 0.157, 0.196, 0x755647, 0.034, 0.009)
            plate(x, s * 0.303, 0.226, 0.263, 0.041, 0.047, 0xEB7533, mode=3)
        plate(s * 0.991, 0, 0.144, 0.131, 0.782, 0.234, iron, 0.039, 0.012)
        for y in [-0.298, 0, 0.298]:
            pin(s * 0.991, y, 0.26, 0.312, 0.083, aluminium, 6, 1)
        pipe(
            [
                (1.102 * s, -0.634, 0.031),
                (1.172 * s, -0.568, 0.219),
                (1.172 * s, 0.385, 0.237),
                (1.124 * s, 0.449, 0.237),
                (0.855 * s, 0.449, 0.207),
            ],
            0.074,
            basalt,
        )
        plate(1.17 * s, 0.169, 0.23, 0.138, 0.177, 0.136, brass, 0.027)
    plate(0, -0.496, 0.12, 2.128, 0.122, 0.49, basalt, 0.045, 0.012)
    for k in range(13):
        plate((k - 6) * 0.157, -0.57, 0.197, 0.094, 0.139, 0.219, steel, 0.029)
    finish("jamb")


def stack():
    # Inspection bands and a recessed vent cap. Each segment is reused on
    # only those stacks a pilot has actually built.
    for r, y, h, w, col in [
        (1.293, 11.46, 0.228, 0.072, iron),
        (1.251, 10.91, 0.074, 0.058, steel),
        (1.329, 10.463, 0.092, 0.051, basalt),
        (1.338, 9.416, 0.08, 0.051, iron),
        (1.313, 8.817, 0.033, 0.04, enamel),
        (1.322, 8.699, 0.074, 0.055, ochre),
        (1.326, 8.18, 0.082, 0.043, basalt),
        (0.727, 12.606, 0.158, 0.073, steel),
        (0.742, 13.239, 0.052, 0.08, oxide),
        (0.743, 14.53, 0.079, 0.072, aluminium),
        (0.805, 15.007, 0.23, 0.118, iron),
        (0.887, 15.449, 0.109, 0.088, basalt),
        (0.755, 15.619, 0.27, 0.085, basalt),
        (0.79, 15.751, 0.069, 0.142, steel),
    ]:
        # Ring in XZ, around a vertical flue.
        rim(0, 0, y, r, h, w, col, 32)
    for i in range(14):
        a = TAU * i / 14 + 0.038
        x, y = cos(a), sin(a)
        pin(1.257 * x, 1.257 * y, 10.395, 11.531, 0.096, steel if i % 3 else oxide, 6)
        pin(0.689 * x, 0.689 * y, 12.52, 15.046, 0.054, iron, 6)
        pin(0.757 * x, 0.757 * y, 15.31, 15.693, 0.079, aluminium, 6, 1)
        if i % 2 == 0:
            rail((1.155 * x, 1.155 * y, 12.334), (0.736 * x, 0.736 * y, 12.957), 0.135, iron, 0.102)
            pin(0.718 * x, 0.718 * y, 12.798, 12.945, 0.144, brass)
    # Return steam along the cool side, leaving space at the walkway.
    for j in range(3):
        x = 0.316 + j * 0.281
        h = 11.289 - j * 0.227
        pipe(
            [
                (x, 0.989, 11.49),
                (x, 1.38, 11.49),
                (x, 1.576, h),
                (x, 1.576, 8.24),
                (x, 1.401, 7.962),
                (x, 1.095, 7.962),
            ],
            0.141,
            [iron, oxide, aluminium][j],
        )
        for z in [8.36, 9.44, 10.49]:
            pin(x, 1.576, z, z + 0.098, 0.203, brass if z == 9.44 else iron)
    # The counterweight on the relief damper is anchored to the rim.
    for t in [0.92, 2.26, 4.976]:
        x, y = cos(t), sin(t)
        rail((0.681 * x, 0.681 * y, 13.582), (0.866 * x, 0.866 * y, 13.888), 0.077, basalt)
        pin(0.888 * x, 0.888 * y, 13.876, 15.437, 0.067, iron, 8)
        pin(0.888 * x, 0.888 * y, 14.894, 15.321, 0.139, red, 8)
        pin(0.888 * x, 0.888 * y, 15.316, 15.418, 0.173, steel, 8)
    # A spider carries the obstruction light above the live exhaust.
    pin(0, 0, 15.548, 15.723, 0.46, basalt, 20)
    for j in range(4):
        a = (j + 0.5) * TAU / 4
        rail(
            (0.18 * cos(a), 0.18 * sin(a), 15.657),
            (0.716 * cos(a), 0.716 * sin(a), 15.698),
            0.092,
            iron,
            0.082,
        )
    finish("flue")
    ob = mill.parts[-1]
    ob.data.transform(Matrix.Rotation(-TAU / 4, 4, "X"))
    ob.data.update()


def clasp():
    # ISO corner castings and over-centre catches on the visible face.
    for s in signs:
        for v in signs:
            x, y = 2.058 * s, 0.523 * v
            plate(x, y, 0, 0.202, 0.202, 0.149, basalt, 0.043, 0.007)
            plate(x, y, 0.085, 0.166, 0.151, 0.036, aluminium, 0.033)
            plate(x, y, 0.112, 0.092, 0.058, 0.023, shadow, 0.022)
        plate(0, s * 0.537, 0.054, 3.977, 0.073, 0.101, steel)
        plate(1.891 * s, 0, 0.042, 0.074, 0.996, 0.086, iron)
        plate(0.96 * s, 0, 0.052, 1.623, 0.876, 0.056, basalt, 0.063, 0.009)
        for j in range(7):
            b = (0.259 + j * 0.226) * s
            plate(b, 0, 0.099, 0.141, 0.801, 0.076, iron if not j % 2 else coat, 0.045)
        for a in [0.275, 1.614]:
            x = s * a
            rail((x, -0.52, 0.181), (x, 0.52, 0.181), 0.044, steel, n=8, mode=1)
            for y in [-0.312, 0.308]:
                plate(x, y, 0.174, 0.179, 0.076, 0.057, aluminium, 0.012)
                plate(x, y, 0.196, 0.067, 0.091, 0.04, basalt)
            plate(x + s * 0.129, -0.165, 0.209, 0.319, 0.051, 0.061, ochre, 0.021)
        plate(1.154 * s, 0.168, 0.149, 0.557, 0.245, 0.032, enamel, 0.026)
        for y in [0.107, 0.161, 0.209]:
            plate(1.189 * s, y, 0.172, 0.336, 0.027, 0.015, iron)
    finish("latch")


def beacon():
    # Stacked lens with alternating reflectors, capped by a wire cage.
    # The small marker inside is retained as the light-volume source.
    for a, b, d, c in [
        (-0.329, -0.181, 0.361, basalt),
        (-0.201, -0.145, 0.433, iron),
        (-0.147, -0.107, 0.322, steel),
        (0.133, 0.174, 0.381, iron),
        (0.171, 0.211, 0.309, aluminium),
        (0.208, 0.241, 0.184, basalt),
    ]:
        pin(0, 0, a, b, d, c, 18)
    for j in range(4):
        z = -0.108 + j * 0.061
        pin(0, 0, z, z + 0.054, 0.251 if j % 2 else 0.237, 0xFF8E24, 20, 2)
        pin(0, 0, z + 0.052, z + 0.066, 0.246, oxide, 18)
    for i in range(6):
        a = i * TAU / 6 + 0.264
        pin(0.171 * cos(a), 0.171 * sin(a), -0.178, 0.181, 0.023, iron, 6)
    finish("beacon")
    ob = mill.parts[-1]
    ob.data.transform(Matrix.Rotation(-TAU / 4, 4, "X"))
    ob.data.update()


def idler():
    # Oil cap and removable bearing race at the roller end.
    rim(0, 0, 0, 0.193, 0.073, 0.061, iron, 14)
    pin(0, 0, -0.021, 0.048, 0.273, basalt, 14)
    pin(0, 0, 0.045, 0.077, 0.183, aluminium, 8, 1)
    pin(0, 0, 0.076, 0.099, 0.117, iron, 6)
    for i in range(4):
        a = TAU * i / 4 + 0.531
        pin(0.163 * cos(a), 0.163 * sin(a), 0.033, 0.061, 0.034, steel, 6)
    finish("idler")


def gallery():
    tools = {o.name: o for o in mill.parts}
    bpy.context.view_layer.update()
    for ob in tools.values():
        ob.hide_set(True)

    def place(name, x, y, z, az=0, ay=0):
        ob = tools[name].copy()
        mill.scene.collection.objects.link(ob)
        ob.hide_set(False)
        ob.matrix_world = (
            Matrix.Rotation(TAU / 4, 4, "X")
            @ Matrix.Translation((x, y, z))
            @ Matrix.Rotation(az, 4, "Z")
            @ Matrix.Rotation(ay, 4, "Y")
        )

    a = 0.194
    x, y = 3.87 * cos(a), 3.87 * sin(a)
    tip = 11.94 + y
    dx = 3.87 - x
    dy = sqrt(3.95**2 - dx**2)
    place("pedestal", -16, 11.94, 0.4)
    place("girder", -16, 11.94, 0.4, a)
    place("link", -16 + x, tip, 0.4, atan2(dx, dy))
    place("piston", -12.13, tip - dy, 0.4)
    place("pump", -12.13, 0, 0.4)
    for s in signs:
        place("beacon", -13.44, 10.91, 0.4 + s * 2.42)
        place("beacon", 3.5 * s, 1.91, 5.12)
    for i in range(26):
        place("idler", -10.862 + i * 0.91, 1.71, 4.35 + 0.429)
    for i in range(3):
        x, z = -2.43 + 2.75 * i, 2.71 + i * 0.82
        place("jamb", x, 3.42, 2.27)
        place("flue", x, 0, -0.83)
        place("beacon", x, 16.008, -0.83)
        place("latch", 15.94, 1.31 + 1.32 * i, 4.811)
        for k in ("impeller", "guard"):
            place(k, -10.8 + i * 2.2, 5.236, -2.94)
        for n in range(13):
            u = -11.5 + (24 * n / 13 + 0.61 * i) % 24
            place("skip", u, 2.062, z)
            place("ore" + str((i + n) % 6), u, 2.062, z, 0, TAU / 2 if n % 2 else 0)
    for x in [-11.5, 12.5]:
        place("chute", x, 3.604, 3.53)
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            v = area.spaces.active
            v.overlay.show_overlays = False
            v.shading.color_type = "MATERIAL"
            v.shading.show_cavity = True
            v.shading.cavity_type = "BOTH"
            v.shading.light = "STUDIO"
            v.clip_start = 0.005
            v.clip_end = 450
            v.region_3d.view_rotation = Vector((0.27, 1, -0.389)).to_track_quat("-Z", "Y")
            v.region_3d.view_distance = 43
            v.region_3d.view_location = (-2, 0, 7.2)
            v.region_3d.view_perspective = "ORTHO"


if __name__ == "__main__":
    shaft()
    beam()
    ram()
    skip()
    ore()
    rotor()
    terminal()
    furnace()
    stack()
    clasp()
    beacon()
    idler()
    if "--" in sys.argv:
        gallery()
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index("--") + 1]).resolve()))
    mill.pack(mill.root / "web/media/camshaft.bin", ray_scale=0.04)
