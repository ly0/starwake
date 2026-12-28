"""Service bays under the shoulder of the lift, in metres.

blender -b --factory-startup -P tools/ship/downlights.py -- web/media/plenum.bin [inspection.blend]
lightwell web/media/plenum.bin plenum web/media/flux.bin 192

Each sector is tangent to the radius at 394 m. The two local axes run
clockwise and radially outward. Depth increases DOWN from the 1987 m
fitting plane. The vane cassette has its own origin on the fan shaft.
"""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as mill
from castings import (
    aluminium,
    amber,
    basalt,
    brass,
    ceramic,
    edge,
    enamel,
    finish,
    frost,
    hose,
    iron,
    orange,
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

smalt, nickel, raw = 0x536578, 0xBDB1A0, 0x847C75
gunmetal, red, zinc = 0x313942, 0x9F3923, 0x888E8D
navy, hot, silk = 0x202C38, 0xFF7221, 0xFFE7CA
hub = -75.0
tau = math.tau


def point(r, a, h, y=hub):
    return (math.sin(a) * r, y + math.cos(a) * r, h)


def bearing(x, y, z, dia, depth, colour, n=12, mode=0):
    rail((x, y, z - depth), (x, y, z), dia, colour, n=n, mode=mode)


def buttress(s):
    # The spar flares towards the outer ring. Open web between the
    # rolled flanges, with a maintenance winch bolted to the lower chord.
    sections = [(-120, 26, 7), (-69, 31.6, 12.4), (-29, 36, 13), (30, 40, 11), (89, 43, 7.5)]
    for (y0, a, d), (y1, b, e) in zip(sections, sections[1:]):
        rail((s * a, y0, 0), (s * b, y1, 0), 4.8, iron, 4.8)
        rail((s * a, y0, d), (s * b, y1, e), 3.7, steel, 2.4)
        rail((s * a, y0, d + 1.2), (s * b, y1, e + 1.2), 4.3, smalt, 0.68)
        for i in range(3):
            x, y, z = a + (b - a) * i / 3, y0 + (y1 - y0) * i / 3, d + (e - d) * i / 3
            j = (s * x, y, z)
            rail((s * x, y, -3.3), j, 1.3, iron, 1.6)
            rail(j, (s * (x + (b - a) / 6), y + (y1 - y0) / 6, 0), 1.15, aluminium, 1.25)
            rail((s * (x + (b - a) / 6), y + (y1 - y0) / 6, 0),
                 (s * (x + (b - a) / 3), y + (y1 - y0) / 3, z + (e - d) / 3),
                 1.15, iron, 1.25)
            plate(s * x, y, z + 1.6, 5.2, 2.6, 1.3, raw if i else oxide, 0.45)
        plate(s * a, y0, d / 2 - 2, 6.4, 5.7, d + 10.5, gunmetal, 0.9, 0.21)
        plate(s * a, y0, d + 2.9, 5.2, 4.6, 0.96, aluminium, 0.63)
    # Two runs of different diameter with removable flanges at the
    # manifold. Kinks in the run leave room for the fan access panel.
    for i, (width, colour) in enumerate([(3.72, orange if s == -1 else raw), (2.39, steel)]):
        a = s * (19.76 + 3.83 * i)
        b = s * (27.65 + 3.55 * i)
        pipe([(s * 12, -117, -7), (s * 12, -111, 4), (s * 14, -105, 6.6),
              (s * (25 + 3.68 * i), -93, 8), (s * (26 + 3.83 * i), -56, 8),
              (a, -39, 7.8), (a, -28, 7.8), (a, 39, 7.8), (b, 53, 7.8),
              (b, 76, 7.8), (b, 83, 4.1), (b, 86, -7.6)], width, colour, n=10)
        for y in (-25, 7.4, 34, 66):
            x = a if y < 50 else b
            rail((x, y - 0.9, 7.8), (x, y + 0.9, 7.8), width + 1.02, gunmetal, n=10)
            rail((x, y + 0.1, 7.8), (x, y + 0.72, 7.8), width + 1.53, nickel, n=10)
    for y in (-113, -35, -14, 24, 53, 79):
        x = s * (22 if y <= 24 else 29)
        plate(x, y, 1, 17, 2.1, 12.4, basalt)
        plate(x, y, 9.9, 16.9, 2.6, 1.5, iron, 0.6, 0.3)
        plate(x, y, 10.87, 9.72, 0.71, 0.54, brass)


def shroud():
    # The well has a real throat and a fixed motor yoke. It remains
    # legible from the far side of the shaft, even between the lamps.
    plate(0, hub, -3, 52, 55, 9.8, basalt, 9.5, 0.42)
    rim(0, hub, 3.78, 25, 10.5, 5.44, iron, 40)
    rim(0, hub, 8.5, 24.18, 3.53, 3.92, oxide, 48)
    rim(0, hub, 11.98, 22.04, 5.11, 2.45, gunmetal, 48)
    rim(0, hub, 14.23, 22.5, 0.95, 3.744, steel, 48)
    rim(0, hub, 14.75, 21.7, 0.34, 0.54, nickel, 48, mode=1)
    rim(0, hub, 14.72, 19.46, 0.38, 0.54, brass, 48, mode=1)
    bearing(0, hub, 2.26, 39.38, 2.03, shadow, 48)
    rim(0, hub, 2.69, 18.9, 1.0, 8.7, hot, 38, mode=3)
    bearing(0, hub, 2.66, 17.9, 2, iron, 32)
    bearing(0, hub, 15.3, 6.7, 4.39, basalt, 24)
    bearing(0, hub, 15.72, 8.4, 2.3, iron, 24)
    bearing(0, hub, 16.3, 7.5, 1.2, aluminium, 24, mode=1)
    bearing(0, hub, 16.92, 4.4, 0.8, navy, 16)
    for j in range(16):
        a = j / 16 * tau
        x, y, z = point(20.51, a, 15.38)
        bearing(x, y, z, 0.83, 1.01, gunmetal, 6)
        if j % 2 == 0:
            rail(point(3.13, a + 0.17, 13.4), point(20.48, a, 13.75), 1.286, steel, 1.61)
            rail(point(3.11, a + 0.17, 14.321), point(19.88, a, 14.7), 0.42, iron, 0.592)
            rail(point(21.7, a, 11.05), point(26.8, a, 1.35), 2.4, zinc, 3.8)
            rail(point(4.24, a, 2.91), point(18.92, a, 3.64), 0.86, gunmetal, 1.1)
    for i in range(4):
        a = i * tau / 4 + 0.3
        rim(0, hub, 15.17, 22.3, 1.11, 2.66, red if i % 2 else enamel, 5, start=a, arc=0.482)
    # Twin housings for the sliding shutters behind the fan casing.
    for s in signs:
        x = s * 10.07
        plate(x, -110, 2.31, 17.84, 14.84, 17.7, iron, 2.63, 0.57)
        plate(x, -110, 10.44, 15.75, 11.79, 3.15, basalt, 1.04)
        for j in range(7):
            plate(x + (j - 3) * 1.96, -110, 12.41, 1.21, 10.55, 2.08, raw)
        plate(x, -120, 2.53, 17.31, 4.6, 12.45, smalt, 0.94)
        plate(x, -120, 8.85, 11.66, 2.31, 0.75, silk, mode=2)
    plate(0, -100.2, 8.5, 52.84, 3.46, 1.88, iron)
    plate(0, -49.5, 7.4, 53.6, 5.19, 3.81, iron)
    plate(0, -49.5, 9.6, 31.71, 2.42, 0.78, oxide)


def fan():
    bearing(0, 0, 10.05, 15.72, 5.2, steel, 32, mode=1)
    rim(0, 0, 10.1, 8.3, 1.2, 2.23, zinc, 32)
    for i in range(13):
        # Sweep and flatten the tip. Sections on the suction side and
        # pressure side have a different slope, all in the moving frame.
        verts, faces = [], []
        a = tau * i / 13
        for r, lead, trail, pitch in ((6.69, 0.08, 0.49, 2.13), (11.2, 0.012, 0.447, 1.81),
                                      (16, -0.122, 0.266, 1.32), (19.024, -0.194, 0.121, 0.92)):
            b = len(verts)
            for offset in (0.29, -0.25):
                for t, z in ((0, pitch), (0.41, pitch * 0.37), (1, -pitch)):
                    verts.append(point(r, a + lead + (trail - lead) * t, 7.68 + z + offset, 0))
            if b:
                # Clockwise around the section.
                loop = [0, 1, 2, 5, 4, 3, 0]
                for u, v in zip(loop, loop[1:]):
                    faces.append((b - 6 + u, b + u, b + v, b - 6 + v))
        faces += [(0, 1, 2, 5, 4, 3), (21, 22, 23, 20, 19, 18)]
        skin(verts, [face[::-1] for face in faces], zinc if i % 4 else raw)
    finish("extractor")


def projector(x, y, tint):
    # Four steps from the contactor to the cut-off edge of the reflector.
    # The bright tile is set back from the fins so it is self-occluding.
    plate(x, y, 3.42, 11.55, 12.02, 13.06, iron, 1.51, 0.26)
    plate(x, y, 9.61, 10.79, 11.66, 2.72, zinc, 1.28)
    plate(x, y, 11.662, 9.362, 11, 2.52, shadow, 0.81)
    plate(x, y, 13.053, 7.7, 9.18, 0.66, tint, 0.59, mode=2)
    for s in signs:
        a = x + 4.22 * s
        rail((a, y - 5.16, 12.91), (a, y + 5.16, 12.91), 0.747, nickel, 1.42, mode=1)
        rail((a + s * 0.6, y - 5.4, 13.41), (a + s * 0.6, y + 5.4, 13.41), 0.573, iron, 2.37)
        plate(x, y + s * 4.79, 13.25, 9.26, 0.416, 2.41, steel)
        for b in (1.54, 3.05):
            plate(x, y + s * b, 13.58, 8.37, 0.185, 0.581, basalt)
    plate(x, y, 13.618, 0.274, 10.12, 1.019, aluminium)
    plate(x, y, 13.59, 9.23, 0.231, 0.77, iron)


def rack():
    plate(0, 20, -2.18, 36.2, 120, 6.99, gunmetal, 3.82, 0.74)
    plate(0, 19.8, 3.1, 29.82, 108, 5.34, navy, 1.91)
    plate(0, 19.8, 6.9, 2.71, 83.42, 15.28, smalt, 0.62, 0.285)
    plate(0, 19.8, 14.63, 1.68, 82.97, 0.56, nickel)
    for s in signs:
        x = s * 14.87
        plate(x, 19.8, 6.45, 2.61, 108, 17, aluminium, 0.61, 0.27)
        plate(x, 19.8, 15.04, 1.667, 102.3, 0.53, gunmetal)
        for j in range(6):
            y = -14 + 13.6 * j
            projector(7.59 * s, y, 0xB5DCF6)
            # Cables enter above the reflector. A fork crosses the trough
            # between adjacent units. Nothing crosses a lamp aperture.
            plate(x, y, 14.56, 4.02, 6.11, 2.644, raw, 0.542, 0.17)
            for b in signs:
                bearing(x, y + b * 1.895, 16.394, 1.11, 0.82, basalt, 6)
            plate(x, y, 15.92, 2.1, 0.59, 0.36, orange)
            plate(7.59 * s, y + 6.81, 11.47, 12.533, 1.43, 2.66, iron)
            plate(7.59 * s, y + 6.81, 12.98, 8.91, 0.59, 0.53, nickel)
        for y in (-36, 75):
            plate(x, y, 7.311, 5.27, 8.57, 15.44, steel, 1.05, 0.38)
            bearing(x, y, 16.31, 3.7, 2, brass, 12)
            bearing(x, y, 16.77, 2.36, 1, iron, 6)
        for j in range(3):
            y = -15 + j * 36
            plate(s * 29.5, y, 3.3, 7.66, 28, 9.5, navy, 1.84)
            for i in range(5):
                plate(s * 29.5, y + 5.12 * (i - 2), 8.2, 6.89, 3.94, 2.91, steel, 0.61)
            plate(s * 29.5, y, 9.7, 1.21, 27.9, 1.93, iron)
    for y in (-36.4, 76.1):
        plate(0, y, 12, 28.05, 3.1, 3.17, basalt)
        plate(0, y, 13.74, 20, 1.45, 0.73, raw)
    for y in (-27.42, 67.45):
        plate(0, y, 9.21, 26.47, 11.08, 10.38, smalt, 1.27, 0.37)
        for s in signs:
            plate(s * 7.53, y + 0.72, 14.62, 6.52, 2.2, 0.624, shadow, 0.31)
            plate(s * 7.53, y + 0.72, 14.96, 5.26, 1.17, 0.35, amber, mode=4)
            # Each lift point has an insulating washer and a smaller
            # recessed head. Leave the door clear for the lock-out mark.
            for b in signs:
                x, v = s * 3.09, y + b * 3.81
                bearing(x, v, 14.566, 0.56, 0.293, gunmetal, 10)
                bearing(x, v, 14.773, 0.327, 0.271, nickel, 6)
                plate(s * 3.88, y + b * 2.31, 14.77, 0.88, 0.53, 0.87, steel, 0.109)
            for b in signs:
                plate(s * 7.53, y + 0.72 + b * 1.29, 14.611, 7.49, 0.19, 0.67, raw)
                plate(s * 7.53, y + 0.72 + b * 1.29, 14.964, 5.17, 0.141, 0.138, iron)
            plate(s * 7.53, y - 2.48, 14.65, 6.17, 2.56, 0.777, gunmetal, 0.177)
            for b in range(12):
                plate(s * 7.53 + (b - 5.5) * 0.45, y - 2.48, 15.206, 0.27, 2.06, 0.472, steel)


def platforms():
    # An offset travelling beam on one side. A narrow grating with
    # returning handrails on the other, and a sheltered crossover.
    x = 35.04
    for s in signs:
        u = x + 1.51 * s
        plate(u, 29.43, 9.6, 0.32, 101, 0.62, iron)
        plate(u, 29.43, 8.25, 0.15, 101, 0.173, orange)
        plate(u, 29.43, 8.88, 0.123, 101, 0.146, aluminium)
        for j in range(24):
            plate(u, -20.47 + j * 4.34, 8.92, 0.173, 0.194, 1.631, steel)
        plate(-34.63 + s * 1.18, 29.4, 12.74, 0.52, 112.42, 3.25, iron)
        plate(-34.63 + s * 1.18, 29.4, 14.35, 1.52, 112.42, 0.417, zinc)
    for j in range(20):
        y = -18.48 + j * 5.032
        plate(x, y, 9.74, 3.07, 4.956, 0.25, gunmetal)
        plate(x, y + 2.41, 9.918, 3.26, 0.225, 0.319, steel)
        if j % 4 == 1:
            plate(x, y, 9.98, 2.95, 1.93, 0.316, iron)
            plate(x, y, 10.23, 1.832, 0.591, 0.336, silk, mode=2)
    for j in range(4):
        y = 1 + j * 24
        plate(-34.63, y, 10.99, 8.53, 1.83, 2.45, iron)
        plate(-34.63, y, 6.88, 1.66, 1.71, 14.2, steel)
        rail((36, y, 11.8), (x - 5.66, y, 4.2), 1.25, gunmetal)
    for y in (-14, 41):
        plate(-34.63, y, 15.5, 7.02, 12.17, 3.3, oxide, 1.36, 0.26)
        plate(-34.63, y, 17.1, 5.61, 10.99, 0.911, steel, 0.86)
        bearing(-34.63, y, 17.72, 4.02, 0.69, iron)
        bearing(-34.63, y, 17.76, 2.08, 0.57, brass)
        for s in signs:
            plate(-34.63, y + s * 3.46, 17.53, 3.46, 0.766, 0.39, amber, mode=4)


def spine():
    # The return line has a flanged joint at each sector. Stop short
    # of the plane of the opposite flange, leaving an expansion gap.
    for y, high in ((-40.9, 5.2), (86.72, 9.2)):
        half = (y + 394) * math.tan(tau / 48)
        for s in signs:
            x = half - 0.76
            rail((s * 6, y, high), (s * x, y, high), 4.81, zinc, n=12)
            for offset in (-9.6, -3.8, -1.36):
                rail((s * (x + offset - 0.79), y, high), (s * (x + offset + 0.47), y, high),
                     6.12, brass if offset == -3.8 else gunmetal, n=12)
            plate(s * (x - 6.98), y, high / 2 - 3.1, 3.88, 5.88, high + 8.5, steel, 0.49)
            plate(s * (x - 7.02), y, high + 2.46, 4.91, 7.37, 1.85, iron, 0.44)
            plate(s * (x - 7.02), y, high + 3.64, 1.13, 4.22, 0.7, amber, mode=4)

    # Bridge sign, recessed between two enamelled end plates.
    plate(0, 87, 2.64, 42, 15.1, 18.71, basalt, 3.1, 0.58)
    plate(0, 87, 11.88, 37.96, 14.7, 3.94, iron, 1.98, 0.39)
    plate(0, 87, 14.05, 27.26, 12.9, 1.87, smalt, 1.53, 0.42)
    for s in signs:
        x = s * 15.78
        plate(x, 87, 14.53, 3.54, 12.98, 3.17, oxide, 0.66)
        plate(x, 87, 16.12, 2.27, 8.44, 0.64, basalt, 0.41)
        plate(x, 87, 16.55, 1.22, 7.65, 0.48, silk, 0.37, mode=2)
        for end in signs:
            y = 87 + end * 4.46
            bearing(s * 11.03, y, 15.45, 1.399, 1.0, iron, 12)
            bearing(s * 11.03, y, 15.94, 1.07, 0.617, nickel, 6)
            plate(s * 10.82, 87 + end * 2.47, 15.03, 1.17, 0.37, 0.27, edge)

    # Concentric tubes in front of the hot recuperator. Their dark
    # bars break up the emissive annulus seen through the moving vanes.
    for j, r in enumerate((11.4, 13.31, 15.96, 17.5)):
        rim(0, hub, 3.54, r, 0.762, 0.772 if j % 2 else 0.536, gunmetal, 36)
    for j in range(32):
        a = j * tau / 32
        if j % 4:
            rail(point(9.91, a, 3.91), point(19, a + 0.053, 3.98), 0.37, steel, 0.682)
        r = 18.06
        x, y, _ = point(r, a, 0)
        bearing(x, y, 15.27, 0.716, 1.25, iron, 6)
    # Retaining ring with a protective web; the oil line enters at
    # the join of the two upper stays.
    rim(0, hub, 14.427, 18.44, 1.092, 0.919, iron, 48)
    rim(0, hub, 14.509, 17.832, 0.572, 0.437, nickel, 48, mode=1)
    rim(0, hub, 16.3, 3.553, 0.53, 0.171, brass, 36, mode=1)
    rim(0, hub, 16.985, 1.941, 0.676, 0.267, steel, 32)
    bearing(0, hub, 17.228, 2.91, 0.75, aluminium, 12, mode=1)
    bearing(0, hub, 17.53, 2.28, 0.65, iron, 6)
    for j in range(12):
        a = j * tau / 12
        x, y, _ = point(2.851, a, 0)
        bearing(x, y, 16.594, 0.518, 0.523, basalt, 12)
        bearing(x, y, 16.72, 0.342, 0.347, nickel, 6)
    for j in range(8):
        a = j * tau / 8
        rail(point(4.28, a + 0.149, 14.2), point(17.88, a, 14.51), 0.165, edge, 0.53)
        rail(point(4.08, a + 0.157, 14.348), point(6.9, a + 0.094, 14.399), 1.37, smalt, 0.635)
        x, y, _ = point(5.431, a + 0.116, 0)
        bearing(x, y, 14.916, 0.731, 0.766, gunmetal, 6)


def cradle():
    # Pad at the end of the traversing beam. The lift hangs from four
    # pins, alongside the trolley rather than across the live rail.
    ochre, black = 0xCB9547, 0x232326
    x, y = -25.74, 3.7
    for s in signs:
        for u in (x - 1.27, x + 1.27):
            v = y + s * 4.31
            rail((u, v, 12.86), (u, v, 17.51), 0.209, steel, 0.227)
            plate(u, v, 14.1, 0.32, 0.37, 1.96, ochre)
            plate(u, v, 16.63, 0.31, 0.28, 0.53, basalt)
        plate(x - 4.64, v, 12.85, 12.38, 0.55, 0.721, iron)
        plate(x - 3.42, v, 13.21, 10.11, 0.83, 0.232, raw)
        rail((x - 2.27, v, 13.2), (x - 6.9, v, 9.96), 0.43, steel, 0.5)
        plate(x, v, 17.34, 2.81, 0.26, 0.51, black)
        plate(x, v, 16.22, 2.66, 0.1, 0.09, ochre)
        u = x + s * 1.269
        plate(u, y, 17.39, 0.23, 8.87, 0.34, iron)
        plate(u, y, 17.2, 0.175, 8.57, 0.239, ochre)
        for j in range(-3, 4):
            plate(u, y + j * 1.079, 16.69, 0.089, 0.092, 1.11, steel)
        for z in (16.2, 16.72):
            plate(u, y, z, 0.092, 8.67, 0.097, ochre if z < 16.5 else zinc)
        plate(x + s * 0.42, y - 4.21, 15.4, 0.099, 0.086, 3.84, aluminium)
        plate(u, y + s * 2.13, 17.48, 0.386, 1.25, 0.42, smalt)
        plate(u, y + s * 2.13, 17.73, 0.224, 0.86, 0.12, silk, mode=2)
    for j in range(12):
        plate(x, y - 4.21, 13.69 + j * 0.303, 0.78, 0.077, 0.058, nickel)
    for j in range(32):
        plate(x, y + (j - 15.5) * 0.266, 17.43, 2.59, 0.198, 0.133, zinc)
    for u in (x - 0.53, x + 0.53):
        plate(u, y, 17.57, 0.143, 8.76, 0.114, steel)
    # Two hydraulic lines and their loops of slack below the rail.
    for j, paint in enumerate((black, brass)):
        for v in (y - 4.35, y + 4.31):
            pipe([(-34.5, v, 14.34), (-33.1, v - j * 0.34, 15.66),
                  (-31.79, v - j * 0.34, 15.99), (-30.72, v, 15.83), (-27.33, v, 13.)],
                 0.219 if j == 0 else 0.173, paint, n=6)
    plate(x - 0.46, y + 3.27, 16.71, 1.17, 1.36, 1.38, steel, 0.164)
    plate(x - 0.46, y + 3.27, 15.954, 1.053, 1.14, 0.181, ochre, 0.136)
    # Retaining keys and a second ring of small bolts at the flange.
    for j in range(32):
        a = (j + 0.5) / 32 * tau
        for r, top in ((20.55, 16.061), (18.11, 15.373)):
            u, v, _ = point(r, a, 0)
            bearing(u, v, top, 0.338, 1.29, nickel if r > 20 else steel, 6)
        if (j + 2) % 4 == 0:
            for z, d, colour in ((15.99, 0.733, iron), (16.32, 0.267, raw)):
                rail(point(18.03, a, z), point(22.49, a, z), 0.83, colour, d)


def distant():
    # At a kilometre the cut-off fins are subpixel. Retain the bays,
    # the negative space through the fan and the same luminous area.
    plate(0, -22, -2.8, 37, 179, 9.42, basalt)
    plate(0, 19.8, 4.83, 33, 107, 15.1, navy)
    for s in signs:
        x = 14.87 * s
        plate(x, 19.8, 9.56, 2.724, 108, 11.06, zinc)
        rail((s * 25, -120, 6.2), (s * 43, 89, 10.9), 6.1, iron, 7.8)
        rail((s * 26, -120, 9), (s * 43, 89, 13.72), 3.76, raw, 1.78)
        rail((s * 26, -106, 6), (s * 22, 82, 8), 6.1, zinc if s > 0 else oxide, n=6)
        for j in range(6):
            y = -14 + 13.6 * j
            plate(7.59 * s, y, 12.843, 7.7, 9.18, 1.08, 0xB5DCF6, 0.59, mode=2)
            plate(7.59 * s, y, 13.59, 9.23, 0.231, 0.77, iron)
            plate(7.59 * s, y, 13.62, 0.274, 10.12, 1.02, aluminium)
            plate(7.59 * s, y + 6.82, 12.78, 12.48, 1.54, 0.903, steel)
            plate(x, y, 14.56, 4.12, 6.11, 2.644, raw)
        # Break up the silhouette of the rails at the same points as
        # the close hardware. The outer plate carries the access numbers.
        for y, a, d in ((-120, 26, 7), (-69, 31.6, 12.4), (-29, 36, 13), (30, 40, 11)):
            plate(s * a, y, d * 0.49, 6.47, 5.77, d + 6.13, iron)
            plate(s * a, y, d + 2.9, 5.23, 4.63, 1.01, aluminium)
        for y in (-110, -35, -14, 24, 53, 78):
            x = s * (22 if y <= 24 else 29)
            plate(x, y, 7.1, 16.92, 2.5, 6.1, iron)
            plate(x, y, 10.34, 9.71, 0.77, 1.43, brass)
        for y in (-25, 7.4, 34, 66):
            x = s * (21.74 if y < 50 else 29.65)
            plate(x, y, 8.22, 9.22, 1.73, 4.81, raw)
        for y in (-15, 21, 57):
            plate(s * 29.5, y, 4.54, 7.21, 28, 10.14, iron)
            for j in (-1, 0, 1):
                plate(s * 29.5, y + j * 10.24, 9.41, 6.71, 4, 1, steel)
        for y, h in ((-40.9, 5.2), (86.72, 9.2)):
            x = s * ((y + 394) * math.tan(tau / 48) - 7.7)
            plate(x, y, h, 5.6, 6.27, 5.88, iron)
            plate(x, y, h + 3.64, 1.15, 4.24, 0.726, amber, mode=4)
        for y in (-27.42, 67.45):
            plate(s * 7.53, y, 12.93, 11.87, 10.66, 3.33, smalt)
            plate(s * 7.53, y + 0.72, 14.96, 5.26, 1.17, 0.35, amber, mode=4)
        plate(s * 10, -110, 5.31, 17.84, 14.84, 11.7, iron)
        plate(s * 10, -120, 3.32, 16.1, 4.1, 9.85, smalt)
        plate(s * 10, -120, 8.85, 11.66, 2.31, 0.75, silk, mode=2)
        plate(15.78 * s, 87, 14.53, 3.54, 12.98, 3.17, oxide)
        plate(15.78 * s, 87, 16.55, 1.22, 7.65, 0.48, silk, mode=2)
    plate(-25.74, 3.7, 17.41, 2.77, 8.67, 0.46, zinc)
    for y in (-0.61, 8.01):
        plate(-30.38, y, 12.85, 12.38, 0.76, 0.82, iron)
        plate(-25.74, y, 15.32, 2.6, 0.37, 4.37, steel)
    plate(-34.63, 29.4, 12.4, 3.9, 112.4, 4.22, iron)
    plate(35.04, 29.4, 9.7, 3.42, 100, 0.64, gunmetal)
    for y in (-14, 41):
        plate(-34.63, y, 15.5, 7.02, 12.17, 3.3, oxide)
        plate(-34.63, y, 17.13, 5.61, 10.98, 1, steel)
        for s in signs:
            plate(-34.63, y + s * 3.46, 17.53, 3.46, 0.766, 0.39, amber, mode=4)
    for j in range(5):
        plate(35.04, -13.4 + 20.13 * j, 10.2, 1.92, 0.71, 0.4, silk, mode=2)
    plate(0, 19.8, 13.1, 2.81, 83.42, 2.97, steel)
    plate(0, 87, 4.82, 42, 15.1, 18.71, basalt, 3)
    plate(0, 87, 14.05, 27.26, 12.9, 1.87, smalt)
    for y, d, span in ((-40.9, 5.2, 91), (86.72, 9.2, 124.68)):
        plate(0, y, d, span, 4.85, 4.96, zinc)
    plate(0, hub, -3, 52, 55, 9.8, basalt, 7)
    bearing(0, hub, 2.6, 38.4, 2, hot, 20, mode=3)
    rim(0, hub, 6.61, 24.31, 10.5, 4.72, oxide, 24)
    rim(0, hub, 12.97, 22.5, 3.47, 3.13, steel, 28)
    bearing(0, hub, 16.2, 9.41, 5.23, iron)
    bearing(0, hub, 16.96, 6.13, 1.21, navy)
    rim(0, hub, 14.63, 20.14, 1.03, 1.18, brass, 28, mode=1)
    for i in range(2):
        rim(0, hub, 3.48, 11.56 + i * 4.7, 0.94, 1.34, gunmetal, 22)
    for i in range(8):
        a = i * tau / 8
        rail(point(3.31, a + 0.17, 13.4), point(20.68, a, 13.75), 1.46, steel, 1.7)
    for i in range(4):
        a = i * tau / 4 + 0.3
        rim(0, hub, 15.17, 22.3, 1.11, 2.66, red if i % 2 else enamel, 4, start=a, arc=0.482)
    finish("far_plenum")


def assembly():
    for s in signs:
        buttress(s)
    shroud()
    rack()
    platforms()
    spine()
    cradle()
    finish("plenum")
    fan()
    distant()
    output, *display = sys.argv[sys.argv.index("--") + 1 :]
    mill.pack(Path(output), ray_scale=0.32)
    if display:
        mill.display_parts()
        for ob in mill.parts:
            ob.rotation_euler.x = math.pi
        mill.parts[1].location = (0, -hub, 0)
        mill.parts[2].location.x = 130
        for area in bpy.context.screen.areas:
            if area.type == "VIEW_3D":
                view = area.spaces.active.region_3d
                view.view_location = (0, 0, -5)
                view.view_distance = 178
                view.view_rotation = Vector((0.35, 0.58, 0.74)).to_track_quat("-Z", "Y")
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(display[0]).resolve()))


if __name__ == "__main__":
    assembly()
