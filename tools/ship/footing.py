"""Removable walk boards, guard cages and fasteners, in casting metres.

blender -b --factory-startup -P tools/ship/footing.py -- footing.raw
Append the path of a .blend to inspect the assembly. Bake footing.raw with
lightwell.cpp, in place against the parent clevis, before shipping it.
"""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as mill
from castings import (
    basalt,
    brass,
    edge,
    iron,
    lamp,
    orange,
    oxide,
    pipe,
    plate,
    rail,
    shadow,
    signs,
    skin,
    steel,
)

lead, galv, zinc = 0x505861, 0x93999C, 0xA6A8A1
sulphur, paint, ochre, primer = 0xE2AD52, 0xB9823B, 0x99744C, 0x9D4525


def rivet(x, y, z, size=0.075, shade=zinc):
    rail((x, y, z - 0.02), (x, y, z + size * 0.53), size, shade, n=6)


def backstrap(x, y):
    # Roll flat bar over a brake, keeping the centre wide enough to
    # pass the back of a climber. Ends bolt to the two ladder stiles.
    outside = [
        (0.401, 24.605),
        (0.55, 24.703),
        (0.621, 24.851),
        (0.621, 25.139),
        (0.583, 25.279),
        (0.484, 25.402),
        (0.356, 25.466),
    ]
    ring = outside + [(-u, v) for u, v in reversed(outside)]
    inside = [(u * 0.941, 24.61 + (v - 24.61) * 0.963) for u, v in ring]
    n = len(ring)
    pts = [(x + u, y + dy, v) for dy in (-0.052, 0.052) for u, v in ring + inside]
    faces = []
    for i in range(n - 1):
        j = i + 1
        faces.extend(
            [
                [i, j, j + 2 * n, i + 2 * n],
                [i + n, i + 3 * n, j + 3 * n, j + n],
                [i, i + n, j + n, j],
                [i + 2 * n, j + 2 * n, j + 3 * n, i + 3 * n],
            ]
        )
    for i in (0, n - 1):
        end = [i, i + 2 * n, i + 3 * n, i + n]
        faces.append(end if not i else end[::-1])
    skin(pts, [f[::-1] for f in faces], paint)
    for side in signs:
        plate(x + side * 0.42, y, 24.628, 0.143, 0.196, 0.149, lead, 0.018)
        rivet(x + side * 0.42, y, 24.701)


def cage(x):
    # The lowest hoop starts above normal headroom. Carry the four
    # runners up into the gate, with a white enamel marker at eye level.
    for k in range(6):
        backstrap(x, -62.87 + 1.185 * k)
    for s in signs:
        for u, v in ((0.617, 25.005), (0.313, 25.452)):
            plate(x + s * u, -59.905, v, 0.052, 6.055, 0.045, galv)
        for j in range(9):
            u = x + s * 0.391
            y = -65.67 + 1.02 * j
            plate(u, y, 24.62, 0.139, 0.123, 0.163, steel, 0.016)
        # A long paint-free grip at the step-off. The curved return
        # connects to the side rail, short of the opening.
        for y, span, hue in ((-55.968, 0.854, zinc), (-55.46, 0.177, oxide)):
            plate(x + s * 0.39, y, 24.62, 0.136, span, 0.147, hue)
        rail((x + s * 0.39, -55.241, 24.62), (x + s * 0.78, -55.241, 24.68), 0.119, paint, n=8)
        for y in (-56.943, -65.902):
            plate(x + s * 0.784, y, 24.683, 0.237, 0.416, 0.194, iron, 0.038)
            rivet(x + s * 0.784, y + 0.036, 24.776, 0.101)
        plate(x + s * 0.764, -55.86, 24.681, 0.177, 0.316, 0.172, sulphur)
        # Two steel stringers transfer the ladder load into both decks.
        post = x + s * 0.947
        plate(post, -61.5, 23.373, 0.183, 8.48, 0.181, iron)
        for yy in (-65.443, -57.586):
            plate(post, yy, 23.37, 0.358, 0.429, 0.287, lead, 0.031)
            rivet(post, yy, 23.514, 0.125)
        plate(post, -60.921, 23.451, 0.142, 5.798, 0.042, oxide)
        for y in (-63.12, -59.95, -57.76):
            rail((x + s * 0.408, y, 24.611), (post, y, 23.372), 0.1, lead)
            plate(post, y, 23.373, 0.247, 0.216, 0.244, steel, 0.031)
    for j in range(26):
        y = -65.67 + 0.34 * j
        plate(x, y + 0.034, 24.618, 0.63, 0.022, 0.084, edge if j % 5 else ochre)


def toe(a, b, y):
    if b <= a:
        return
    # A full-length toe board stops a dropped tool at deck level.
    plate((a + b) / 2, y + 0.506, 23.359, b - a, 0.196, 0.089, ochre)
    plate((a + b) / 2, y + 0.425, 23.523, b - a, 0.119, 0.146, iron)


def board(x, y, w, count, gates):
    # Continuous beams carry separate deck panels. A 34 mm stainless
    # nosing caps the upper flange. Drain slots run behind it.
    dx = w / count
    a, b = x - w / 2, x + w / 2
    plate(x, y - 0.373, 23.695, w, 0.136, 0.146, lead)
    plate(x, y + 0.366, 23.679, w, 0.083, 0.08, galv)
    plate(x, y - 0.949, 23.469, w, 0.126, 0.246, lead)
    for i in range(count):
        c = a + (i + 0.5) * dx
        # The electrical tray under the fascia has a separate lid.
        plate(c, y - 0.679, 23.465, dx - 0.038, 0.226, 0.136, lead if i % 5 else steel)
        for j in (-1, 0, 1):
            k = c + j * (dx * 0.456)
            plate(k, y - 0.652, 23.548, 0.073, 0.329, 0.061, galv)
        if i % 4 == 1:
            plate(c, y - 0.664, 23.561, 1.36, 0.392, 0.298, basalt, 0.076)
            plate(c, y - 0.664, 23.72, 1.19, 0.305, 0.046, steel, 0.042)
    for g in gates:
        toe(a, g - 0.774, y)
        a = g + 0.774
    toe(a, b, y)
    a = x - w / 2
    for i in range(count + 1):
        k = a + i * dx
        # An expansion joint at each column. The washer retains its
        # zinc edge after the head has darkened.
        if 0 < i < count and all(abs(k - g) > 1.14 for g in gates):
            plate(k, y, 23.688, 0.319, 0.774, 0.092, lead, 0.046)
            for up in (-0.241, 0.232):
                rivet(k, y + up, 23.74, 0.137)
        if all(abs(k - g) > 0.82 for g in gates):
            plate(k, y + 0.65, 23.364, 0.292, 0.454, 0.257, lead, 0.026)
            rivet(k, y + 0.673, 23.498, 0.113)
            for h in (1.0, 1.82):
                plate(k, y + h, 23.365, 0.29, 0.234, 0.201, galv if h > 1 else steel, 0.029)
                rivet(k, y + h, 23.466, 0.092, iron)
            if i in (0, count):
                # Turn the fence around the open end of the platform.
                l = k + (0.087 if i == 0 else -0.087)
                for rise in (1.0, 1.82):
                    rail((l, y + rise, 23.37), (l, y + rise, 19.52), 0.109, brass)
                for z in (19.52, 21.42):
                    plate(l, y + 1.088, z, 0.149, 1.582, 0.151, iron)
        if i % 4 == 2:
            plate(k, y - 0.612, 23.49, 2.32, 0.55, 0.312, basalt, 0.052)
            plate(k, y - 0.58, 23.698, 1.887, 0.239, 0.132, lamp, mode=2)
            plate(k, y - 0.323, 23.763, 2.362, 0.096, 0.633, steel)
            for gap in (-0.86, -0.41, 0.41, 0.86):
                plate(k + gap, y - 0.597, 23.774, 0.041, 0.451, 0.056, iron)


def ends(s):
    # The short end of the lower crossing faces the open sea. Stiffen
    # the cut end of the channel and turn the kick plate around the foot.
    x = s * 31.501

    def cap(t, y, z, d, h, w, coating):
        plate(x + s * t, y, z, d, h, w, coating)

    def shaft(t, y, z, length, size, coating, n=12):
        rail((x + s * t, y, z), (x + s * (t + length), y, z), size, coating, n=n)

    cap(0.019, -66.0, 21.417, 0.079, 0.616, 4.447, iron)
    cap(0.058, -66.361, 21.417, 0.128, 0.105, 4.47, lead)
    cap(0.058, -65.656, 21.417, 0.129, 0.089, 4.47, galv)
    cap(-0.12, -65.473, 21.39, 0.11, 0.242, 3.782, ochre)
    for z in (19.42, 20.57, 21.421, 22.27, 23.387):
        cap(0.082, -66.0, z, 0.076, 0.612, 0.229, lead)
        for y in (-65.81, -66.19):
            shaft(0.119, y, z, 0.064, 0.118, zinc, 6)
    # Isolated red fire hose reel. The centre bearing, bracket and
    # external clamp are independent of the turns of rubber hose.
    y, z = -64.888, 20.733
    cap(-0.054, y, z, 0.098, 1.46, 0.42, lead)
    cap(0.027, y, z, 0.146, 0.57, 0.54, iron)
    shaft(0.058, y, z, 0.372, 0.323, zinc)
    shaft(0.111, y, z, 0.071, 1.048, basalt, 24)
    shaft(0.124, y, z, 0.061, 0.971, primer, 24)
    shaft(0.186, y, z, 0.239, 0.851, 0x52251D, 20)
    shaft(0.409, y, z, 0.049, 0.924, 0xAB321F, 24)
    shaft(0.415, y, z, 0.04, 1.002, primer, 24)
    shaft(0.457, y, z, 0.021, 0.721, 0x511D19, 20)
    shaft(0.477, y, z, 0.018, 0.637, 0x972A1A, 20)
    shaft(0.494, y, z, 0.079, 0.316, iron)
    shaft(0.56, y, z, 0.05, 0.221, steel, 8)
    shaft(0.61, y, z, 0.029, 0.143, zinc, 6)
    for i in range(6):
        a = i * math.pi / 3
        shaft(0.49, y + math.cos(a) * 0.229, z + math.sin(a) * 0.229, 0.04, 0.052, zinc, 6)
    # A hanging leader curves back up to the shutoff valve.
    pipe(
        [
            (x + s * t, y + h, z + k)
            for t, h, k in (
                (0.29, 0.34, 0.19),
                (0.31, 0.16, 0.4),
                (0.32, -0.42, 0.571),
                (0.32, -0.529, 0.637),
                (0.307, -0.575, 0.749),
                (0.29, -0.55, 0.899),
                (0.281, -0.425, 0.991),
                (0.28, -0.224, 1.05),
                (0.28, 0.12, 1.068),
            )
        ],
        0.082,
        0xA0331D,
        8,
    )
    cap(0.013, -64.96, 21.82, 0.157, 1.34, 0.141, iron)
    for h in (-0.24, 0.11):
        cap(0.136, y + h, 21.812, 0.37, 0.091, 0.173, galv)
    for dy, length, width, tone in (
        (-0.13, 0.33, 0.143, iron),
        (0.04, 0.109, 0.17, orange),
        (0.19, 0.21, 0.112, brass),
        (0.34, 0.197, 0.141, lead),
    ):
        rail((x + s * 0.282, y + dy, 21.80), (x + s * 0.282, y + dy + length, 21.80), width, tone, n=10)


def feeder():
    # The lower span has a drop on both sides. Its inboard fence also
    # carries the two feeders. Pull boxes terminate them at the risers.
    for y in (-65.0, -64.18):
        rail((-31.417, y, 19.52), (31.417, y, 19.52), 0.108, paint, n=8)
    plate(0, -65.47, 19.49, 62.83, 0.233, 0.115, ochre)
    for k in range(-9, 10):
        x = k * 3.15
        plate(x, -64.87, 19.52, 0.133, 1.61, 0.127, iron)
        plate(x, -65.435, 19.52, 0.369, 0.35, 0.312, lead, 0.029)
        rivet(x, -65.432, 19.68, 0.111)
        for y in (-64.988, -64.18):
            plate(x, y, 19.524, 0.247, 0.175, 0.189, steel, 0.036)
        if k % 3 == 0:
            plate(x, -64.62, 19.581, 0.364, 0.576, 0.298, basalt, 0.058)
            plate(x, -64.62, 19.738, 0.315, 0.521, 0.069, oxide, 0.048)
            for dz in (-0.192, 0.192):
                for dx in signs:
                    rivet(x + dx * 0.095, -64.62 + dz, 19.779, 0.043, galv)
            plate(x, -64.581, 19.782, 0.173, 0.115, 0.049, zinc)
        else:
            plate(x, -64.696, 19.556, 0.209, 0.263, 0.201, galv, 0.031)
    for hand in signs:
        for circuit in range(2):
            y = -64.629 - 0.131 * circuit
            z = 19.582 + 0.043 * circuit
            # The cable only sags between supports.
            points = [(0, y, z)]
            for j in range(9):
                x = j * 3.15
                for t in (0.25, 0.5, 0.75, 1.0):
                    points.append((hand * (x + 3.15 * t), y - 0.42 * t * (1.0 - t), z))
            points.extend(
                [
                    (hand * 29.42, y - 0.071, z),
                    (hand * 29.94, y - 0.276, z),
                    (hand * 30.13, y - 0.711, z - 0.04),
                    (hand * 30.13, -65.68, z - 0.058),
                ]
            )
            pipe(points, 0.077 if circuit else 0.093, iron if circuit else oxide, 8)
        # Anchor the end posts beside the cable returns.
        x = hand * 31.363
        for z in (19.52, 21.42, 23.37):
            plate(x, -65.436, z, 0.281, 0.369, 0.312, lead)
            plate(x, -64.184, z, 0.223, 0.249, 0.245, steel, 0.03)


def terminal(x, hand, y):
    # Grip and gate returns are separate pieces of pipe in the drawing.
    for s in signs:
        u = x + s * 0.781
        plate(u, y + 1.276, 23.362, 0.143, 1.149, 0.133, iron)
        for rise in (1.0, 1.79):
            plate(u, y + rise, 23.37, 0.219, 0.247, 0.243, galv, 0.022)
            rivet(u, y + rise, 23.481, 0.087, iron)
        plate(x + s * 0.571, y + 1.754, 24.648, 0.122, 0.146, 0.135, galv)
    # Kilometres below the masthead the deck and door designation is
    # more useful than the serial number on a single nut.
    u = x + hand * 2.257
    plate(u, y + 1.434, 23.483, 1.461, 0.538, 0.119, basalt, 0.061)
    plate(u, y + 1.434, 23.556, 1.392, 0.471, 0.047, primer, 0.042)
    for s in signs:
        plate(u + s * 0.542, y + 1.397, 23.403, 0.091, 0.823, 0.11, iron)
        for rise in (1.275, 1.589):
            rivet(u + s * 0.609, y + rise, 23.586, 0.055)
    # One armoured call box per landing and a folded top visor.
    k = x - hand * 1.588
    plate(k, y + 1.342, 23.502, 0.519, 0.96, 0.324, iron, 0.069)
    plate(k, y + 1.326, 23.671, 0.434, 0.812, 0.053, orange, 0.04)
    plate(k, y + 1.54, 23.709, 0.261, 0.272, 0.041, basalt, 0.03)
    plate(k, y + 1.555, 23.733, 0.156, 0.116, 0.036, lamp, mode=2)
    plate(k, y + 1.778, 23.643, 0.582, 0.064, 0.51, lead)
    plate(k, y + 0.762, 23.367, 0.218, 0.693, 0.205, iron)
    for i in range(4):
        plate(k, y + 1.04 + i * 0.071, 23.71, 0.278, 0.029, 0.037, shadow)
    pipe(
        [
            (k + 0.116 * hand, y + 1.062, 23.721),
            (k + 0.24 * hand, y + 0.817, 23.711),
            (k + 0.242 * hand, y + 0.706, 23.678),
            (k + 0.214 * hand, y + 0.608, 23.572),
            (k + 0.076 * hand, y + 0.53, 23.467),
            (k, y + 0.526, 23.399),
        ],
        0.052,
        basalt,
        6,
    )


def inboard(hand):
    # The upper gallery is wider. Continue behind the ladder, returning
    # to the wall on either side of the pressure door.
    for lo, hi in ((17.11, 52.98), (56.3, 86.89)):
        for y in (-56.0, -55.18):
            rail((hand * lo, y, 15.42), (hand * hi, y, 15.42), 0.105, brass, n=8)
        plate(hand * (lo + hi) / 2, -56.488, 15.412, hi - lo, 0.227, 0.137, lead)
        for k in range(9):
            x = hand * (lo + (hi - lo) * k / 8)
            plate(x, -55.875, 15.417, 0.139, 1.569, 0.151, iron)
            plate(x, -56.42, 15.433, 0.278, 0.387, 0.251, steel)
        x = hand * (lo if lo < 22 else hi)
        for y in (-56.0, -55.18):
            rail((x, y, 15.42), (x, y, 19.53), 0.109, brass)
        plate(x, -55.867, 17.48, 0.14, 1.57, 0.14, iron)


def step_off(x, y):
    # A removable nosing over the landing. Do not bridge the gap
    # between ladder rails. Leave room for boots on the top rung.
    plate(x, y + 0.247, 24.097, 1.613, 0.072, 0.961, basalt, 0.026)
    plate(x, y + 0.283, 24.067, 1.493, 0.062, 0.826, steel, 0.046)
    for i in range(5):
        plate(x, y + 0.319, 23.728 + i * 0.143, 1.251, 0.017, 0.038, galv)
    plate(x, y + 0.209, 24.663, 0.593, 0.151, 0.074, ochre)
    for side in signs:
        u = x + side * 0.742
        plate(u, y - 0.006, 24.688, 0.167, 0.397, 0.131, lead, 0.029)
        for rise in (-0.097, 0.087):
            rivet(u, y + rise, 24.758, 0.067)
        plate(x + side * 0.391, y + 0.447, 24.621, 0.157, 0.186, 0.163, iron, 0.034)
        rivet(x + side * 0.391, y + 0.451, 24.707, 0.06)


def run():
    feeder()
    for hand in signs:
        inboard(hand)
        ends(hand)
        cage(hand * 27.23)
        for y in (-66.0, -57.0):
            step_off(hand * 27.23, y)
            terminal(hand * 27.23, hand, y)
        board(hand * 52, -57, 70, 16, (hand * 27.23,))
    board(0, -66, 63, 14, (-27.23, 27.23))
    mill.finish("footing")
    output, *display = sys.argv[sys.argv.index("--") + 1 :]
    mill.pack(Path(output), ray_scale=0.064)
    if display:
        # The adjacent carrier is only a reference in the Blender file.
        mill.knuckle()
        mill.display_parts()
        for ob in mill.parts:
            ob.location.x = 0
        for area in bpy.context.screen.areas:
            if area.type == "VIEW_3D":
                region = area.spaces.active.region_3d
                region.view_distance = 18.0
                region.view_location = (27.0, -24.0, -61.0)
                region.view_rotation = Vector((0.42, 1.0, -0.22)).to_track_quat("-Z", "Y")
                region.view_perspective = "PERSP"
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(display[0]).resolve()))


if __name__ == "__main__":
    run()
