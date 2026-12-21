"""Survey port facilities, metres, +Y up, +Z south.
blender -b --factory-startup -P tools/ship/rangeport.py -- web/media/descent

The five footprints are the same coordinates and clearance cylinders
used in touchdown.go. The deck surface datum is 4.4 m above the shore.
"""

import itertools
import json
import sys
from math import cos, pi, sin, tau
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector as V

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import sandpiper as craft
from shipworks import AX, AY, AZ, Batch, batches
from shipyard import export

scale = 22
carbon = 0x141D24
night = 0x223039
ash = 0x36414B
plate = 0x4D5963
fog = 0x79848A
pearl = 0xCCCCBE
porcelain = 0xE5E3DB
salt = 0xA4AEAA
orange = 0xC7612D
bronze = 0x826547
blue = 0x226576
window = 0x193B4F
iris = 0x6BCFE7
neon = 0xBCFBFF
light = 0xFFEFBF
amber = 0xFFC36F
red = 0xFF532C
groups = {}
pivots = {}


def unit(name, p):
    global metal, trim, cast, lit, center
    center = V(p)
    pivots[name] = list(p)
    metal = Batch("01 " + name, 0.084)
    trim = Batch("02 " + name, 0.029)
    cast = Batch("03 " + name)
    lit = Batch("10 " + name, 0, True)
    for obj in (metal, trim, cast, lit):
        groups[obj.name] = {"group": name}


def ring(y, r, col, d=0.14, w=0.23, n=48, layer=None, x=0, z=0):
    craft.ferrule(center + V((x, y, z)), AY, r, d, w, col, layer or cast, n)


def spool(p, profile, colors, n=32, layer=None):
    craft.revolve(center + V(p), AY, profile, colors, n, layer or cast)


def box(col, p, size, layer=None, axis=(AX, AY, AZ)):
    (layer or metal).block(col, center + V(p), size, axis)


def pipe(a, b, r, col, layer=None, n=8):
    craft.rod(center + V(a), center + V(b), r, col, n, layer or cast)


def beam(a, b, w, col, d=None, layer=None):
    (layer or trim).beam(col, center + V(a), center + V(b), w, d)


def radial(a, r, y, t=0):
    u = AX * cos(a) + AZ * sin(a)
    v = AZ * cos(a) - AX * sin(a)
    return r * u + t * v + AY * y, (u, AY, v)


def rim(a, r, h, x, y, z, c, layer=None, t=0):
    p, axis = radial(a, r, h, t)
    box(c, p, (x, y, z), layer or cast, axis)


def taper(stations, cols, n=12, width=0.68, layer=None):
    contour = craft.section(n, width, pi / n)
    rows = [craft.loop(center + V((x, y, z)), AX * w, -AZ * d, contour) for x, y, z, w, d in stations]
    craft.loft(rows, cols if isinstance(cols, int) else lambda k, j: cols[k % len(cols)], layer or cast)


def deck():
    unit("deck", (0, 0, 0))
    # A load-bearing steel ring, suspended joints and an inset carbon
    # landing disk. All warning beacons stay within the shoulder.
    spool(
        (0, 0, 0),
        [
            (-1, 0.01),
            (-1, 30),
            (1, 30),
            (1.5, 35.4),
            (3.1, 36.6),
            (4.08, 36.55),
            (4.30, 36.2),
            (4.37, 35.8),
            (4.37, 0.01),
        ],
        [night, carbon, ash, night, plate, ash, night, ash],
        80,
    )
    for i in range(36):
        a = i * tau / 36
        u, axis = radial(a, 1, 0)
        box(ash, 33.62 * u + AY * 0.93, (4.7, 2.86, 3.75), metal, axis)
        rim(a, 36.12, 1.26, 0.39, 1.96, 3.42, night)
        rim(a, 36.34, 1.27, 0.22, 0.41, 2.67, orange if i % 3 == 0 else fog)
        for j in (-1, 1):
            v = axis[2] * j
            beam(u * 33 + v * 1.74 + AY * 2.4, u * 29 + v * 2.75 + AY * 0.29, 0.42, plate, 0.35, cast)
            rim(a, 36.62, 3.26, 0.25, 0.22, 1.31, amber if i % 3 == 0 else iris, lit, 1.29 * j)
            rim(a, 35.66, 4.38, 0.31, 0.027, 0.46, neon if i % 3 == 0 else amber, lit, 1.8 * j)
        rim(a, 35.52, 4.273, 2.34, 0.24, 2.51, plate if i % 3 else orange, trim)
        if i % 2 == 0:
            for j in range(4):
                rim(a, 36.51, 3.7, 0.22, 0.36, 0.28, night, cast, j * 0.66 - 0.95)
    ring(4.382, 34.09, carbon, 0.015, 0.71, 96)
    ring(4.385, 33.24, bronze, 0.012, 0.22, 96)
    ring(4.383, 29.73, night, 0.016, 0.46, 96)


# The building axes use the same metres and centres as the air chart.
# Small fittings do not need a machined edge on all twelve corners.
brass = 0xC48D4F
chalk = 0xE5E0CE
clay = 0xAD4928
saffron = 0xF5AC46
lagoon = 0x236175
smoke = 0x303B43
teal = 0x328696
glass = window
ocean = 0x294358
cream = 0xE2B875
ice = 0x8EC6CA
tar = 0x0F1922
rail = 0xD0CABD
oxide = 0x763C2D


def casing(p, spans, color=ash, axis=(AX, AY, AZ)):
    box(color, p, spans, cast, axis)


def bar(a, b, thickness, color=salt, depth=None):
    beam(a, b, thickness, color, depth, cast)


def wheel(p, axis, r, d, t, col, n=20, layer=None):
    craft.ferrule(center + V(p), axis, r, d, t, col, layer or cast, n)


def duct(path, r, col, n=8):
    for start, end in itertools.pairwise(path):
        pipe(start, end, r, col, n=n)


def fences(points, top=1.03, barWidth=0.051, posts=True, base=plate):
    pts = [V(p) for p in points]
    if posts:
        for p in pts:
            bar(p, p + top * AY, barWidth * 1.29, base)
    for a, b in itertools.pairwise(pts):
        bar(a + top * AY, b + top * AY, barWidth, rail)
        bar(a + top * AY * 0.53, b + top * AY * 0.53, barWidth * 0.76, fog)


def curb(radius, y, n=40, a0=0, arc=tau, h=1.05):
    fences([radial(a0 + i * arc / n, radius, y)[0] for i in range(n + 1)], h)


def airlock(pos, bearing, double=False):
    # Frame, split doors, illuminated occupancy indicator and card reader.
    n = V((cos(bearing), 0, sin(bearing)))
    t = n.cross(AY)
    frame = (n, AY, t)
    w = 1.79 if double else 1.16

    def face(col, d, y, s, x, h, z, layer=None):
        box(col, V(pos) + n * d + AY * y + t * s, (x, h, z), layer or cast, frame)

    face(tar, 0, 1.38, 0, 0.62, 2.84, w + 0.67)
    face(ash, 0.33, 1.31, 0, 0.07, 2.5, w)
    face(plate, 0.46, 0.08, 0, 0.76, 0.15, w + 0.43)
    for j in [-1, 1]:
        face(pearl, 0.41, 1.3, (w / 2 + 0.095) * j, 0.31, 2.52, 0.2)
        face(salt, 0.37, 1.23, w * 0.25 * j, 0.05, 2.12, w * 0.46)
        face(window, 0.41, 1.72, w * 0.25 * j, 0.064, 0.48, w * 0.33)
    face(orange, 0.52, 2.56, 0, 0.83, 0.21, w + 0.75)
    face(light, 0.74, 2.42, 0, 0.18, 0.073, w, lit)
    face(tar, 0.61, 1.29, -w * 0.5 - 0.123, 0.12, 0.35, 0.17)
    face(iris, 0.686, 1.33, -w * 0.5 - 0.123, 0.045, 0.095, 0.113, lit)


def cylinder(x, z, y, r, h, col, n=24):
    pipe((x, y, z), (x, y + h, z), r, col, cast, n)


def flues(p, width, height, a=0, col=carbon, n=7):
    v = V((cos(a), 0, sin(a)))
    axis = (v, AY, v.cross(AY))
    casing(V(p), (0.28, height, width), col, axis)
    for k in range(n):
        pt = V(p) + v * 0.148 + AY * height * ((k + 0.5) / n - 0.5)
        casing(pt, (0.31, height * 0.38 / n, width * 0.958), fog, axis)


def steps(origin, bearing, height, width=2.2, count=7):
    # Lower end at the approach road. Riser and tread dimensions in metres.
    u = V((cos(bearing), 0, sin(bearing)))
    v = u.cross(AY)
    axis = (u, AY, v)
    p = V(origin)
    end = p + u * (0.305 * count) + height * AY
    for i in range(count):
        z = (i + 1) * height / count
        point = p + u * (0.305 * (i + 0.5))
        casing(point + AY * (z - 0.09), (0.317, 0.18, width), plate, axis)
        casing(point - u * 0.139 + AY * (z - 0.021), (0.051, 0.055, width), saffron, axis)
    for sign in (-1, 1):
        side = v * sign * (width / 2 - 0.06)
        bar(p + side - AY * 0.22, end + side - AY * 0.22, 0.167, ash, 0.24)
        fences([p + side, end + side], 1, 0.057)


signs = []


def marker(point, yaw, width):
    # Flush plate on an extrusion. Store the normal and face in metres so
    # the flight renderer can letter the field code when changing sites.
    n, axes = radial(yaw, 1, 0)
    p = V(point)
    height = width * 0.178
    box(ash, p, (0.212, height + 0.125, width + 0.132), cast, axes)
    signs.append(
        {
            "group": groups[cast.name]["group"],
            "at": list(p + center + n * 0.131),
            "yaw": yaw,
            "width": width,
        }
    )


def orient(name, theta):
    # Rotate once at bake time. All bearing-dependent moving parts keep
    # the same pivot, so the runtime only needs their travel along a rail.
    x, z = cos(theta), sin(theta)

    def turn(p):
        dx, dy, dz = p - center
        return center + V((x * dx - z * dz, dy, z * dx + x * dz))

    for sign in signs:
        if sign["group"] == name:
            sign["yaw"] += theta
            sign["at"] = list(turn(V(sign["at"])))
    for b in batches:
        if groups[b.name]["group"] != name:
            continue
        b.verts = [turn(p) for p in b.verts]


def freight(p, length=3.95, width=2.15, height=2.24, color=teal):
    p = V(p)
    casing(p + AY * height * 0.5, (length, height, width), color)
    for side in (-1, 1):
        end = p + AX * side * length * 0.5
        for other in (-1, 1):
            corner = end + AZ * other * width * 0.5
            casing(corner + AY * height * 0.5, (0.136, height + 0.027, 0.136), plate)
            casing(corner + AY * (height - 0.205), (0.162, 0.21, 0.163), saffron)
            casing(p + AY * (height * 0.5) + AZ * (width * 0.5 * other), (length, 0.171, 0.045), fog)
            casing(
                end + AY * (height * 0.5) + AZ * (width * 0.32 * other), (0.147, height * 0.85, 0.09), salt
            )
        for j in range(6):
            casing(
                p + V((length * (j - 2.5) / 6, height * 0.5, side * width * 0.5)),
                (0.158, height * 0.9, 0.117),
                fog,
            )
        casing(end + AY * height * 0.71, (0.053, height * 0.13, width * 0.57), pearl)
        for h in (0.12, height - 0.12):
            casing(p + AY * h + AZ * side * width * 0.5, (length, 0.15, 0.136), ash)


def conduit(path, r, color, n=8):
    # Round the mitres, then sweep an orthogonal ring along the route.
    points = [V(x) for x in path]
    route = [points[0]]
    for a, b, c in zip(points, points[1:], points[2:]):
        reach = min((a - b).length * 0.44, (c - b).length * 0.44, r * 3.2)
        p = b + (a - b).normalized() * reach
        q = b + (c - b).normalized() * reach
        for u in [0, 0.26, 0.5, 0.74, 1]:
            route.append(p * (1 - u) ** 2 + 2 * u * (1 - u) * b + q * u * u)
    route.append(points[-1])
    profile = craft.section(n)
    rows = []
    normal = (route[1] - route[0]).normalized()
    side = normal.cross(AX if abs(normal.x) < 0.81 else AZ).normalized()
    for i, p in enumerate(route):
        normal = (route[min(i + 1, len(route) - 1)] - route[max(i - 1, 0)]).normalized()
        side = (side - normal * side.dot(normal)).normalized()
        rows.append(craft.loop(center + p, side * r, normal.cross(side) * r, profile))
    craft.loft(rows, color, cast)


def tower():
    unit("tower", (-76, 0, -38))
    # A double-height public gallery below the flight control level.
    # The lift core stops under the radar's sweep. The walkways follow
    # the edge of the overhang and the entrance faces the approach road.
    spool(
        (0, 0, 0),
        [(-1.3, 0.01), (-1.3, 13.24), (0.61, 13.24), (0.78, 13.0), (0.78, 0.01)],
        [night, ash, plate, salt],
        48,
    )
    spool(
        (0, 0, 0),
        [
            (0.45, 0.01),
            (0.45, 11.22),
            (1.04, 11.22),
            (1.29, 10.87),
            (1.45, 10.5),
            (4.59, 10.04),
            (4.78, 10.73),
            (5.36, 10.73),
            (5.77, 10.01),
            (5.81, 0.01),
        ],
        [night, plate, carbon, ash, glass, carbon, porcelain, pearl, plate],
        42,
    )
    for j in range(24):
        a = j * tau / 24 + 0.203
        rim(a, 10.34, 2.98, 0.54, 3.51, 0.245, pearl)
        rim(a, 10.47, 3.98, 0.095, 0.058, 1.92, light if j % 4 else iris, lit)
        if j % 6 in (2, 4):
            rim(a, 11.1, 2.83, 1.53, 4.45, 1.43, plate, metal)
            rim(a, 11.98, 2.6, 0.14, 2.71, 0.78, orange)
    entry = 0.464
    airlock(radial(entry, 10.57, 0.8)[0], entry, True)
    rim(entry, 12.1, 3.84, 3.6, 0.23, 5.1, salt, metal)
    rim(entry, 13.74, 3.65, 0.15, 0.11, 4.22, light, lit)
    for k in (-2.29, 2.29):
        rim(entry, 12.48, 2.22, 0.16, 3, 0.15, plate, t=k)
    marker(radial(entry, 13.87, 4.25)[0], entry, 4.67)
    steps(radial(entry, 14.54, 0)[0], entry + pi, 0.78, 3.62, 5)
    for k in (1.2, 2.12, 3.09, 4.25, 5.49):
        curb(12.93, 0.8, 5, k, 0.58, 0.99)

    # Service spine, two access galleries and external data conduits.
    taper(
        [
            (0, 5.69, 0, 7.98, 7.3),
            (0, 7.24, 0, 7.86, 7.27),
            (-1, 8.5, 0, 5.37, 5.4),
            (-1, 21.42, 0, 5.0, 5.1),
            (0, 24.98, 0, 5.6, 5.8),
            (0, 28.0, 0, 6.53, 6.76),
        ],
        [ash, salt, night, ash, plate],
        22,
        0.76,
    )
    for j in range(8):
        a = tau * j / 8 + 0.16
        rim(a, 5.31, 16.21, 1.12, 18.5, 1.82, plate, metal)
        for k in (-0.81, 0.81):
            rim(a, 5.939, 16.2, 0.18, 18.4, 0.18, salt, t=k)
        for k in range(6):
            rim(a, 5.936, 9.2 + k * 2.52, 0.13, 1.98, 1.44, window)
            rim(a, 6.022, 9.73 + k * 2.52, 0.086, 0.167, 0.97, cream if (k + j) % 4 else iris, lit)
    for j in range(4):
        a = 0.84 + pi * j / 2
        p0 = radial(a, 8.84, 5.42)[0]
        p1 = radial(a, 6.74, 12.05)[0]
        p2 = radial(a, 6.74, 23.26)[0]
        p3 = radial(a, 10.0, 28.49)[0]
        for k, (p, q) in enumerate(zip([p0, p1, p2], [p1, p2, p3])):
            beam(p, q, 1.52, pearl, 1.54, metal)
            t = radial(a, 1, 0)[0]
            bar(p + t * 0.82, q + t * 0.82, 0.32, orange if k == 0 else fog, 0.26)
        for side in (-0.97, 0.97):
            path = [
                radial(a, r, y, side)[0]
                for r, y in [(8.24, 5.15), (6.26, 12.11), (6.26, 23.72), (9.4, 28.71)]
            ]
            duct(path, 0.19, brass, 7)
    for y in [11.5, 19.15]:
        ring(y, 7.43, ash, 0.48, 3.52, 36)
        ring(y + 0.22, 7.48, salt, 0.137, 0.165, 36)
        for j in range(4):
            curb(7.37, y + 0.25, 7, 0.993 + j * pi / 2, 1.21)
    flues((-6.14, 15.52, 0), 2.78, 4.12, pi, n=12)
    for j in range(3):
        x = -3.8 + j * 1.96
        pipe((x, 5.8, -6.5), (x, 26.75, -6.5), 0.368, bronze, n=10)
        for k in range(5):
            ring(8.32 + 3.94 * k, 0.447, plate, 0.23, 0.14, 10, x=x, z=-6.5)

    # Two floors separated by a cantilevered visor, with individually
    # framed inclined glass. Keep the roof clear of the moving antenna.
    spool(
        (0, 0, 0),
        [
            (24.92, 0.01),
            (24.92, 5.57),
            (26.4, 8.74),
            (27.22, 9.74),
            (28.02, 11.78),
            (28.31, 11.84),
            (29.12, 11.35),
            (29.43, 10.26),
            (32.1, 10.59),
            (32.47, 12.07),
            (32.77, 12.22),
            (33.3, 11.31),
            (36.4, 12.61),
            (36.67, 13.55),
            (37.34, 13.58),
            (38.38, 11.46),
            (38.58, 9.48),
            (39.18, 8.7),
            (39.18, 0.01),
        ],
        [
            ash,
            fog,
            pearl,
            plate,
            orange,
            salt,
            tar,
            glass,
            carbon,
            pearl,
            plate,
            window,
            tar,
            porcelain,
            pearl,
            fog,
            salt,
            night,
        ],
        56,
    )
    for j in range(32):
        a = tau * j / 32
        u = radial(a, 1, 0)[0]
        bar(u * 10.3 + AY * 29.31, u * 10.78 + AY * 32.22, 0.184, ash)
        bar(u * 11.22 + AY * 33.17, u * 12.82 + AY * 36.56, 0.226, fog)
        rim(a + 0.097, 12.64, 36.28, 0.1, 0.063, 1.85, light if j % 7 in (0, 1, 2) else iris, lit)
        if j % 3 != 2:
            rim(a + 0.097, 10.55, 31.32, 0.092, 0.22, 1.56, cream if j % 11 else ice, lit)
        if j % 2:
            rim(a, 12.39, 29.1, 0.22, 0.088, 0.81, neon if j % 4 == 1 else amber, lit)
            bar(u * 7.86 + AY * 25.82, u * 11.83 + AY * 28.91, 0.31, ash)
        if j % 4 == 0:
            bar(u * 11.06 + AY * 32.38, u * 13.56 + AY * 36.94, 0.49, porcelain, 0.46)
    ring(29.14, 12.58, ash, 0.26, 2.37, 54)
    ring(29.34, 12.61, fog, 0.186, 0.29, 54)
    curb(12.4, 29.4, 46)
    ring(37.11, 13.61, bronze, 0.12, 0.131, 60)
    ring(38.87, 8.95, ash, 0.43, 1.14, 36)
    curb(8.84, 39.18, 25)
    for j in range(8):
        a = j * tau / 8
        rim(a, 6.42, 39.68, 1.92, 1.18, 2.32, pearl, metal)
        rim(a, 6.42, 40.347, 1.71, 0.27, 1.96, plate)
        for k in range(4):
            rim(a, 7.373, 39.43 + k * 0.187, 0.135, 0.092, 1.85, night)
    cylinder(-2, 0, 39.08, 3.37, 1.05, fog)
    cylinder(-2, 0, 40.04, 2.12, 1.17, night)
    for j, (a, m) in enumerate([(2.54, 53.65), (0.37, 48.53), (4.88, 46.62)]):
        p = radial(a, 10.29 if not j else 10.48, 38.02)[0]
        for height, rad, col in [
            (m, 0.085, ash),
            (m - 2.6, 0.155, salt),
            (max(m - 6, 39.25), 0.27, plate),
            (39.94, 0.42, orange),
        ]:
            pipe(p, p + AY * (height - p.y), rad, col, n=8)
        pipe(p + AY * (m - 38.3), p + AY * (m - 37.9), 0.181, red, lit)
        if j == 0:
            for i in range(4):
                bar(p + AY * (5 + i * 1.36) - AX * 1.48, p + AY * (5 + i * 1.36) + AX * 1.48, 0.178, fog)
            for theta in (0, 1.9, 3.95):
                u = radial(theta, 1, 0)[0]
                bar(p + AY * 7.21, p + u * 2.17, 0.105, ash)
    unit("radar", (-78, 41.7, -38))
    pipe((0, -1.14, 0), (0, 2.12, 0), 0.5, salt)
    ring(0.72, 1.46, orange, 0.38, 1.15, 24)
    for j in (-1, 1):
        box(ocean, (j * 3.6, 2.31, 0.36 * j), (6.93, 2.05, 0.49))
        for i in range(8):
            x = j * (0.59 + i * 0.81)
            casing((x, 2.31, 0.07 * j), (0.096, 1.98, 0.25), fog)
            box(iris, (x, 2.92, j * 0.65), (0.54, 0.088, 0.092), lit)
        bar((0, 1.22, 0), (j * 6.97, 1.22, 0.36 * j), 0.29, salt)
        box(chalk, (j * 7.12, 2.3, 0.39 * j), (0.32, 2.13, 0.88))
        box(red, (j * 7.27, 2.99, 0.39 * j), (0.18, 0.34, 0.59), lit)


def hangar():
    # Service hall for the field crews. A deep bay between two thin
    # structural arches, a roof lantern, covered sides and real rail travel.
    unit("hangar", (74, 0, -42))
    casing((0, -0.22, 0), (26.5, 1.09, 23.27), ash)
    casing((-1.3, 0.34, 0), (23.3, 0.082, 18.45), plate)
    for s in (-1, 1):
        casing((-0.58, 0.4, s * 5.4), (24.7, 0.03, 0.154), saffron)
        casing((-0.58, 0.396, s * 6.45), (24.67, 0.025, 0.84), night)
        for i in range(15):
            casing((-12.1 + i * 1.57, 0.415, s * 6.45), (0.16, 0.038, 0.46), fog)
    # The rising threshold leads to a recessed cargo floor.
    points = [
        V((-x, y, -z)) + center
        for x, y, z in [
            (13, 0.38, -9.4),
            (13, 0.38, 9.4),
            (15.3, -0.21, 9.4),
            (15.3, -0.21, -9.4),
            (13, -0.62, -9.4),
            (13, -0.62, 9.4),
            (15.3, -0.62, 9.4),
            (15.3, -0.62, -9.4),
        ]
    ]
    cast.shape(
        points, [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], fog
    )

    def arch(x, depth, lift, thick, color):
        profile = [
            (-10.36, -0.51),
            (-10.36, 10.6),
            (-10.09, 12.34),
            (-9.24, 13.99),
            (-7.45, 15.52),
            (-5.06, 16.38),
            (-2.0, 16.88),
        ]
        profile += [(-z, y) for z, y in reversed(profile)]
        rows = []
        for z, y in profile:
            direction = V((0, max(0, y - 9.4) * 1.53, z if abs(z) > 7 else z * 0.4)).normalized()
            rows.append(
                [
                    center + V((x + dx, y, z)) + direction * (lift + h)
                    for dx, h in (
                        (-depth * 0.5, 0),
                        (depth * 0.5, 0),
                        (depth * 0.5, thick),
                        (-depth * 0.5, thick),
                    )
                ]
            )
        craft.loft(rows, color, cast)

    arch(0.11, 21.97, 0.06, 0.75, pearl)
    for j in range(8):
        x = -11.35 + j * 3.21
        arch(x, 0.47, -0.47, 1.51, ash)
        arch(x - 0.018, 0.3, 1, 0.206, porcelain if j not in (1, 6) else orange)
        for s in (-1, 1):
            bar((x, 7.6, s * 9.96), (x, 12.66, s * 8.13), 0.32, fog)
            casing((x, 5.6, s * 10.81), (1.0, 11.2, 1.2), plate)
            casing((x, 7.27, s * 11.54), (0.59, 4.91, 0.49), chalk)
            box(iris, (x, 9.27, s * 11.86), (0.36, 0.35, 0.16), lit)
            if j < 7:
                casing((x + 1.67, 6.36, s * 11.04), (2.35, 9.3, 0.73), salt)
                casing((x + 1.57, 7.12, s * 11.54), (2.67, 2.71, 0.33), window)
                casing((x + 1.65, 5.86, s * 11.78), (2.33, 0.31, 0.22), bronze)
                box(light, (x + 1.66, 8.11, s * 11.73), (2.28, 0.087, 0.16), lit)
                for k in range(2):
                    casing((x + 1.06 + k, 7.07, s * 11.74), (0.11, 2.5, 0.19), ash)
                casing((x + 1.74, 2.85, s * 10.92), (2.62, 5.75, 1.3), plate)
            # An underhung rail and an upper walkway inside the hall.
            bar((x, 4.46, s * 9.62), (x, 6.12, s * 8.01), 0.2, ash)
            casing((x, 5.88, s * 9.56), (0.33, 6.23, 0.26), bronze)
    casing((10.6, 6.32, 0), (1.41, 13.97, 21.49), night)
    casing((10.63, 14.37, 0), (1.53, 4.21, 14.45), plate)
    casing((10.56, 16.23, 0), (1.49, 2.11, 6.36), fog)
    casing((9.83, 4.09, 0.26), (0.46, 8.22, 16.21), ash)
    for i in range(9):
        casing((9.47, 0.76 + i * 0.83, 0.26), (0.26, 0.67, 14.72), plate)
    airlock((9.09, 0.39, 3.45), pi, True)
    for s in (-1, 1):
        casing((-0.34, 10.57, s * 8.77), (20.6, 0.56, 0.82), orange)
        casing((-0.34, 10.96, s * 8.77), (20.69, 0.25, 0.34), salt)
        casing((-0.34, 6.16, s * 8.85), (20.7, 0.24, 1.83), plate)
        fences([(-10.35 + 2.52 * k, 6.29, 7.92 * s) for k in range(9)], 0.98)
        for i in range(5):
            x = -8.6 + i * 3.79
            casing((x, 9.98, 8.77 * s), (2.31, 0.34, 0.56), ash)
            box(light, (x, 9.8, 8.47 * s), (2.09, 0.24, 0.18), lit)
            box(iris, (x, 6.04, 7.91 * s), (2.61, 0.075, 0.16), lit)
    # Ribbed inner door rolled up above the opening. The exterior lintel
    # is separated from the shutter and casts a shadow over the interior.
    arch(-11.76, 1.26, -0.74, 2.09, plate)
    arch(-12.28, 0.48, -0.66, 1.93, orange)
    casing((-11.47, 12.75, 0), (1.04, 3.98, 18.87), ash)
    casing((-11.58, 15.19, 0), (1.01, 2.39, 13.56), night)
    casing((-11.48, 16.32, 0), (1.31, 1.85, 8.6), fog)
    for i in range(7):
        casing((-12.22, 8.08 + i * 0.51, 0), (0.45, 0.531, 18.56), plate if i != 1 else clay)
    for s in (-1, 1):
        casing((-12.16, 10.27, s * 9.16), (0.43, 4.19, 0.86), ash)
        box(pearl, (-11.91, 4.57, s * 9.36), (1.57, 9.52, 1.49))
        casing((-12.87, 5.14, s * 9.36), (0.51, 8.82, 1.38), night)
        for i in range(7):
            casing((-13.17, 2.21 + i * 0.64, s * 9.36), (0.138, 0.4, 1.23), orange)
        box(amber, (-13.19, 7.9, s * 9.36), (0.18, 2.57, 0.23), lit)
        casing((-11.62, 4.06, s * 11.17), (2.2, 8.56, 1.11), fog)
        casing((-12.93, 11.65, s * 8.1), (1.17, 1.65, 1.07), plate)
        box(red, (-13.58, 12.41, s * 8.1), (0.27, 0.28, 0.56), lit)
    box(ash, (-12.39, 11.21, 0), (3.82, 0.82, 17.63))
    casing((-14.35, 11.38, 0), (0.11, 0.28, 17.56), bronze)
    for i in range(7):
        box(light, (-14.037, 10.77, -7.09 + i * 2.36), (0.67, 0.17, 1.8), lit)
    casing((-12.41, 13.13, 0), (0.64, 2.52, 15.86), window)
    for j in range(-4, 5):
        casing((-12.77, 13.08, j * 1.91), (0.154, 2.41, 0.13), salt)
    for j in range(8):
        box(iris if j % 3 == 1 else light, (-12.81, 14.16, (j - 3.5) * 1.91), (0.14, 0.084, 1.58), lit)

    marker((-12.76, 15.28, 0), pi, 8.18)
    marker((11.82, 11.95, 0), 0, 5.44)

    # Rear machine room. A separate service entrance is elevated above
    # the cooling pipes with the stairs turned clear of the door sweep.
    casing((11.47, 6.4, 0), (0.41, 12.27, 17.76), fog)
    casing((11.82, 7.14, 0), (0.63, 1.47, 18.18), ash)
    for j in (-1, 1):
        casing((11.99, 6.71, j * 8.96), (1.35, 13.55, 1.27), pearl)
        box(red, (12.53, 13.46, 9 * j), (0.33, 0.3, 0.63), lit)
        casing((11.83, 9.38, j * 5.49), (0.59, 2.96, 5.26), window)
        box(iris, (12.168, 10.59, j * 5.49), (0.117, 0.147, 4.85), lit)
        flues((11.87, 4.0, j * 5.36), 5.53, 3.78, 0, n=9)
        for t in (0, 1):
            x = 12.83
            z = j * (2.03 + t * 0.51)
            duct([(x, 0.42, z), (x, 10.66, z), (x - 1.7, 11.59, z)], 0.18, bronze, 8)
            for y in (1.2, 5.0, 8.6):
                ring(y, 0.26, plate, 0.2, 0.12, 10, x=x, z=z)
        casing((12.51, 1.0, j * 5.61), (2.0, 1.16, 5.08), plate)
        fences([(13.52, 1.63, (2.81 + i * 1.35) * j) for i in range(5)])
        box(amber, (13.61, 1.05, 5.5 * j), (0.14, 0.084, 3.88), lit)
    airlock((11.91, 1.11, 0), 0, True)
    casing((12.23, 0.63, 0), (2.45, 0.92, 3.7), plate)
    steps((15.37, 0, 0), pi, 1.1, 2.89)
    casing((12.97, 4.43, 0), (2.82, 0.31, 3.86), salt)
    box(light, (14.19, 4.27, 0), (0.17, 0.16, 2.51), lit)
    casing((11.55, 13.95, 0), (1.11, 3.22, 11.93), ash)
    for i in range(3):
        flues((12.25, 14.03, (i - 1) * 3.77), 3.35, 2.42, 0, n=7)

    # Exhaust stack and skylight. The raised central skylight is flanked
    # by maintenance railings and air handling packs.
    casing((-0.59, 17.91, 0), (19.59, 1.05, 5.21), ash)
    for i in range(8):
        box(window, (-8.98 + 2.41 * i, 18.54, 0), (2.23, 0.49, 4.56), metal)
        for j in (-1, 1):
            casing((-8.85 + 2.41 * i, 18.831, 1.426 * j), (2.13, 0.127, 0.074), fog)
    for j in (-1, 1):
        casing((-1, 16.85, 5.27 * j), (19.15, 0.32, 1.6), plate)
        fences([(-10.17 + i * 2.64, 17.1, 5.95 * j) for i in range(8)])
        duct([(-9.68, 16.65, 6.21 * j), (10.12, 16.65, 6.21 * j)], 0.157, brass)
        for k in range(2):
            z = j * (4.24 + k * 2.098)
            x = 6.97 + k * 0.64
            box(ash, (x, 17.46, z), (4.66, 1.96, 1.93))
            cylinder(x, z, 18.41, 0.87, 1.56, plate, 18)
            ring(19.97, 0.91, salt, 0.29, 0.13, 18, x=x, z=z)
            cylinder(x, z, 19.97, 0.769, 0.01, carbon, 18)
            for i in range(3):
                d = V((cos(i * pi / 3), 0, sin(i * pi / 3))) * 0.76
                p = V((x, 20.12, z))
                bar(p + d, p - d, 0.077, fog)
            flues((x - 2.35, 17.83, z), 1.62, 1.07, pi, n=5)
    for j in range(2):
        x = 10.91
        z = -6.98 + j * 1.53
        cylinder(x, z, 3.84, 0.559, 15.45, ash)
        cylinder(x, z, 19.3, 0.42, 3.4 + j, plate)
        ring(22.24 + j, 0.59, orange, 0.78, 0.23, 18, x=x, z=z)
        ring(22.74 + j, 0.58, night, 0.32, 0.24, 18, x=x, z=z)
    # Loading rack, survey cases and machinery tucked into the shade.
    for x, z, c in [
        (6.2, -6.08, orange),
        (0.82, -6.18, salt),
        (-4.08, -6.33, teal),
        (-6.74, 6.1, ash),
        (4.26, 6.26, lagoon),
    ]:
        freight((x, 0.43, z), color=c)
    freight((6.2, 2.695, -6.08), color=teal)
    freight((1.34, 0.41, 2.32), width=1.78, length=2.8, height=1.53, color=orange)
    # The tractor is about the size of a conventional electric tug.
    casing((-4.28, 0.98, -1.98), (4.4, 0.83, 2.67), orange)
    box(saffron, (-4.41, 1.55, -1.98), (3.41, 0.84, 2.48))
    box(window, (-4.98, 2.14, -2.23), (1.72, 1.15, 1.91))
    casing((-5.03, 2.84, -2.23), (2.06, 0.32, 2.23), chalk)
    # Cab seals, windscreen braces, two work mirrors, unpowered hitch.
    casing((-4.86, 2.03, -2.21), (2.1, 0.12, 2.3), plate)
    casing((-5.896, 2.32, -2.2), (0.09, 0.79, 0.057), ash)
    casing((-6.51, 0.69, -1.98), (0.28, 0.24, 2.47), plate)
    casing((-6.55, 1.09, -1.98), (0.09, 0.49, 1.26), night)
    for j in range(4):
        casing((-6.61, 0.92 + 0.109 * j, -1.98), (0.057, 0.052, 1.15), fog)
    casing((-4.89, 3.11, -2.21), (0.53, 0.23, 1.37), night)
    box(amber, (-4.92, 3.232, -2.21), (0.39, 0.17, 1.29), lit)
    casing((-1.98, 0.88, -1.98), (0.32, 0.42, 0.36), ash)
    wheel((-1.77, 0.83, -1.98), AY, 0.188, 0.129, 0.053, fog, 12)
    for side in (-1, 1):
        for x in (-5.82, -4.12):
            casing((x, 2.33, -2.22 + 0.939 * side), (0.092, 0.89, 0.092), chalk)
        bar((-5.81, 2.56, -2.21 + 0.98 * side), (-5.99, 2.45, -2.21 + 1.28 * side), 0.047, ash)
        casing((-5.99, 2.38, -2.21 + 1.31 * side), (0.107, 0.28, 0.173), smoke)
        casing((-4.33, 1.82, -1.98 + 1.263 * side), (0.27, 0.063, 0.044), tar)
        casing((-4.34, 0.82, -1.98 + 1.44 * side), (1.08, 0.15, 0.42), plate)
        for x in (-5.63, -3.06):
            p = V((x, 0.92, -1.98))
            a = AZ * side
            pipe(p + 0.99 * a, p + a * 1.63, 0.57, carbon, n=12)
            pipe(p + a * 1.64, p + a * 1.72, 0.29, fog, n=12)
            wheel(p + a * 1.616, a, 0.449, 0.098, 0.091, smoke, 16)
            pipe(p + a * 1.72, p + a * 1.76, 0.176, brass, n=10)
            for j in range(12):
                v = V((cos(j * tau / 12), sin(j * tau / 12), 0))
                casing(p + v * 0.551 + a * 1.32, (0.091, 0.107, 0.609), tar, (v, AZ.cross(v), AZ))
        box(light, (-6.53, 1.1, -1.98 + side * 0.96), (0.11, 0.23, 0.34), lit)
    # Align the entire building with the road coming from the apron.
    angle = -0.2234766
    orient("hangar", angle)
    unit("hoist", (74, 0, -42))
    for j in (-1, 1):
        casing((0.694 * j, 11.65, 0), (0.49, 1.21, 18.47), saffron)
        casing((0, 11.36, j * 8.74), (2.73, 0.77, 0.76), plate)
        casing((0, 11.72, 0.41 + j * 1.35), (1.93, 1.49, 0.4), orange)
    casing((0, 11.71, 0.41), (1.93, 1.49, 2.62), ash)
    for j in (-1, 1):
        duct([(j * 0.47, 11.26, 0.41), (j * 0.47, 8.41, 0.41)], 0.038, carbon, 5)
        bar((j * 0.47, 8.56, 0.41), (0, 8.07, 0.41), 0.139, saffron)
    wheel((0, 7.81, 0.41), AX, 0.41, 0.186, 0.106, orange, 14)
    orient("hoist", angle)


def cylinders():
    unit("fuel", (83, 0, 29))
    # Three double-wall vessels on a bunded plinth. Each has its own
    # expansion bands, inspection ladder, top access and fill line.
    cylinder(0, 0, -1.1, 15.4, 1.62, ash, 56)
    ring(0.53, 15.44, salt, 0.27, 0.47, 56)
    for j, (x, z, r, h, c) in enumerate(
        [(2, 5, 5.73, 16.1, orange), (4, -5.95, 4.58, 14.2, lagoon), (-6, -6.21, 3.92, 11.75, bronze)]
    ):
        crown = h - 0.22
        spool(
            (x, 0, z),
            [
                (0.31, 0.02),
                (0.31, r + 0.4),
                (0.97, r + 0.42),
                (1.16, r + 0.36),
                (1.46, r - 0.25),
                (1.98, r - 0.06),
                (2.44, r),
                (h - 3.02, r),
                (h - 2.28, r - 0.13),
                (h - 1.48, r * 0.85),
                (h - 0.83, r * 0.64),
                (h - 0.39, r * 0.41),
                (crown, r * 0.31),
                (crown, 0.01),
            ],
            [ash, plate, salt, night, plate, fog, pearl, salt, porcelain, pearl, salt, plate, ash, ash],
            36,
        )
        for y in (2.81, h - 3.68):
            ring(y, r + 0.158, night, 0.207, 0.342, 36, x=x, z=z)
            ring(y + 0.34, r + 0.097, c, 0.494, 0.153, 36, x=x, z=z)
        ring(h - 2.64, r + 0.67, plate, 0.31, 1.12, 36, x=x, z=z)
        ring(h - 2.42, r + 0.7, salt, 0.124, 0.2, 36, x=x, z=z)
        ring(3.84, r + 0.12, fog, 0.093, 0.23, 36, x=x, z=z)
        ring(h * 0.55, r + 0.08, salt, 0.108, 0.23, 36, x=x, z=z)
        cylinder(x, z, crown, 1.1, 0.47, ash)
        ring(crown + 0.57, 0.91, c, 0.17, 0.89, 24, x=x, z=z)
        p = V((x, 0, z))
        guard = [p + radial(i * tau / 24, r + 0.53, h - 2.34)[0] for i in range(25)]
        fences(guard, 1.08, 0.052)
        for i in range(12):
            angle = tau * (i + 0.5) / 12
            d, axis = radial(angle, 1, 0)
            bar(p + (r + 0.16) * d + AY * 2.71, p + (r + 0.16) * d + AY * (h - 2.68), 0.141, fog, 0.089)
            if i % 4 == 0:
                box(red, p + d * (r + 0.62) + AY * (h - 1.11), (0.167, 0.37, 0.224), lit, axis)
                box(amber, p + d * (r + 0.176) + AY * 3.41, (0.17, 0.14, 0.67), lit, axis)
        for i in range(4):
            d, axis = radial(i * tau / 4, 1, 0)
            box(ash, p + d * (r + 0.47) + AY * (h - 2.87), (0.51, 0.22, 0.69), cast, axis)
            box(light, p + d * (r + 0.44) + AY * (h - 2.99), (0.35, 0.091, 0.562), lit, axis)
        # Ladder outside the bands, with hoops high enough for a worker.
        a = [2.3, -1.6, 3.16][j]
        u, v = radial(a, 1, 0)
        side = v[2]
        foot = p + u * (r + 0.71)
        for s in (-1, 1):
            bar(foot + side * s * 0.36 + AY * 0.39, foot + side * s * 0.36 + AY * (h - 1.29), 0.091, night)
        for k in range(int((h - 3) * 3.1)):
            point = foot + AY * (0.72 + k * 0.322)
            bar(point - side * 0.34, point + side * 0.34, 0.057, salt)
        for y in range(4, int(h - 2), 2):
            wheel(foot + u * 0.18 + AY * y, AY, 0.593, 0.092, 0.059, saffron, 12)
        casing((x, 2.41, z - r - 0.09), (1.44, 1.47, 0.51), plate)
        # Meter strips at the transfer face.
        u, v = radial([pi, pi * 0.39, 0.36][j], 1, 0)
        p1 = p + u * (r + 0.26)
        box(night, p1 + AY * (h * 0.5), (0.39, h * 0.53, 0.84), cast, v)
        for k in range(10):
            lamp = iris if k + j < 8 else bronze
            box(
                lamp,
                p1 + u * 0.21 + AY * (h * (0.285 + k * 0.045)),
                (0.123, h * 0.021, 0.51),
                lit if k + j < 8 else cast,
                v,
            )
    for i, (r, col) in enumerate([(0.245, bronze), (0.141, plate), (0.189, lagoon)]):
        x = -3.7 - i * 0.46
        z = -1.09 + i * 0.53
        conduit(
            [
                (2, 15.9, 5 + i * 0.64),
                (x, 15.87, 5 + i * 0.64),
                (x, 10.6, 5 + i * 0.64),
                (x, 10.6, z),
                (x, 2.44, z),
                (-9.81, 2.44, z),
                (-9.81, 0.51, z),
            ],
            r,
            col,
        )
        ring(4.16, r + 0.072, salt, 0.18, 0.11, 10, x=x, z=z)
        ring(9.61, r + 0.072, salt, 0.18, 0.11, 10, x=x, z=z)
        x += 4.83
        conduit(
            [
                (4, 14.12, -6.58 + i * 0.58),
                (x, 14.17, -6.58 + i * 0.58),
                (x, 14.17, z - 1.2),
                (x, 5, z - 1.2),
                (-6.28, 5, z - 1.2),
                (-6.28, 0.49, z - 1.2),
            ],
            r,
            col,
        )
    # A small apron-facing filling station under its own canopy.
    box(fog, (-9.31, 2.48, 4.65), (4.96, 4.12, 6.68))
    box(window, (-11.7, 3.16, 4.65), (0.51, 1.63, 5.82))
    casing((-12.02, 2.26, 4.67), (0.52, 0.26, 6.42), pearl)
    airlock((-9.96, 0.52, 1.23), -pi / 2)
    casing((-10.76, 4.97, 4.63), (7.25, 0.71, 7.12), night)
    casing((-10.77, 5.38, 4.63), (7.3, 0.21, 7.14), orange)
    for i in range(4):
        casing((-12.07, 3.14, 2.53 + 1.42 * i), (0.11, 1.68, 0.128), plate)
        box(light, (-13.64, 4.56, 2.42 + 1.52 * i), (0.34, 0.09, 1.07), lit)
    for i in range(3):
        x, z = -12.1, -3.02 + i * 1.49
        cylinder(x, z, 0.54, 0.46, 1.68, orange, 16)
        ring(1.9, 0.496, tar, 0.39, 0.21, 16, x=x, z=z)
        conduit([(x, 0.54, z), (x, 2.48, z), (-10, 2.48, z), (-10, 0.54, z)], 0.136, ash)
    marker((-14.41, 5.0, 4.63), pi, 5.84)
    steps((-16.69, 0, 0), 0, 0.53, 2.33, 5)
    orient("fuel", -0.07533)


def reef():
    unit("reef", (-68, 0, 47))
    # The greenhouse sits in a pressurised oval plinth. Its production
    # aisles, irrigation trunk and the airlock share the orientation
    # of the laboratory access road.
    taper(
        [
            (0, -1.69, 0, 13.48, 11.5),
            (0, 0.41, 0, 13.48, 11.5),
            (0, 1.09, 0, 13.17, 11.24),
            (0, 1.22, 0, 12.25, 10.72),
            (0, 2.91, 0, 12.17, 10.68),
            (0, 3.08, 0, 12.68, 10.99),
            (0, 3.72, 0, 12.68, 10.99),
            (0, 4.24, 0, 11.55, 10.55),
        ],
        [night, plate, ash, glass, tar, porcelain, salt],
        40,
        0.63,
    )
    yaw = -0.41822433
    taper(
        [
            (9.3, 0.32, 0, 3.86, 4.1),
            (9.3, 3.69, 0, 3.86, 4.1),
            (9.3, 4.58, 0, 3.81, 3.54),
            (9.3, 5.0, 0, 3.23, 3.16),
        ],
        [pearl, salt, cream],
        16,
        0.43,
    )
    airlock((13.03, 0.86, 0), 0, True)
    casing((13.26, 0.45, 0), (2.87, 0.9, 5.71), ash)
    casing((13.64, 4.03, 0), (3.61, 0.34, 5.43), fog)
    for s in (-1, 1):
        casing((12.91, 2.54, 2.76 * s), (0.65, 3.82, 1.05), teal)
        box(iris, (13.31, 2.81, 2.74 * s), (0.24, 2.06, 0.075), lit)
        for j in range(5):
            z = (4.34 + j * 1.46) * s
            a = (0.192 + j * 0.145) * s
            x = 12.6 * cos(a)
            casing((x, 2.32, z), (0.37, 2.78, 0.23), ash)
    marker((15.43, 4.29, 0), 0, 5.31)
    steps((16.52, 0, 0), pi, 0.87, 3.77, 6)
    # Two catwalks give access to the ridge vents and the pumps.
    for s in (-1, 1):
        casing((-0.66, 4.31, 9.35 * s), (17.97, 0.32, 1.58), plate)
        fences([(-9.64 + i * 2.23, 4.48, 10.07 * s) for i in range(9)])
        pipe((-9.75, 3.02, 9.65 * s), (9.77, 3.02, 9.65 * s), 0.207, bronze)
        for j in range(7):
            x = -8.8 + j * 2.65
            casing((x, 2.11, 10.58 * s), (0.36, 3.42, 0.46), plate)
            box(ice, (x, 3.21, 10.87 * s), (0.61, 0.11, 0.11), lit)
        for x in (-9.0, 5.84):
            flues((x, 4.98, 8.61 * s), 2.34, 1.39, s * pi * 0.5, n=5)
            cylinder(x, 7.4 * s, 4.3, 0.866, 2.15, plate, 14)
            ring(6.46, 0.86, teal, 0.23, 0.26, 14, x=x, z=7.4 * s)
    # Aluminium arches over two aisles of growing racks.
    profile = [
        (-8.24, 4.18),
        (-8.24, 7.27),
        (-7.92, 8.72),
        (-7.36, 9.68),
        (-6.48, 10.43),
        (-5.23, 11.16),
        (-3.69, 11.83),
        (-2.05, 12.27),
        (0, 12.41),
    ]
    profile += [(-z, y) for z, y in reversed(profile[:-1])]
    xa, xb = -9.51, 7.51

    def hood(x, r, w, d, mat):
        rows = []
        for z, y in profile:
            normal = V((0, max(0, y - 7.26), z * 0.59 if abs(z) > 3 else z * 0.34)).normalized()
            rows.append(
                [
                    center + V((x + x1, y, z)) + normal * (r + th)
                    for x1, th in [(-w * 0.5, 0), (w * 0.5, 0), (w * 0.5, d), (-w * 0.5, d)]
                ]
            )
        craft.loft(rows, mat, cast)

    for k in range(9):
        x = xa + k * (xb - xa) / 8
        hood(x, -0.2, 0.26 if k % 4 else 0.48, 0.46, ash if k % 4 else pearl)
        if not k % 4:
            hood(x, 0.28, 0.15, 0.082, teal)
    for z, y in profile[1:-1:2]:
        bar((xa, y, z), (xb, y, z), 0.17, salt)
    casing((-1, 12.74, 0), (17.71, 0.31, 1.55), chalk)
    for k in range(7):
        casing((-8.54 + k * 2.51, 12.958, 0), (1.89, 0.18, 1.11), night)
    for x in (xa, xb):
        for z in [-6, -4, -2, 0, 2, 4, 6]:
            u = 11.94 - 1.83 * (z / 6) ** 2
            bar((x, 4.21, z), (x, u + 0.49, z), 0.156, pearl)
        for s in (-1, 1):
            bar((x, 5.02, s * 7.95), (x, 10.63, s * 3.67), 0.16, fog)
        for y in [4.71, 6.95, 9.28]:
            bar((x, y, -7.47), (x, y, 7.47), 0.164, ash)
    # Living plants sit under the glass, never projected onto it.
    for side in (-1, 1):
        for j in range(2):
            z = (2.21 + j * 3.76) * side
            casing((-0.61, 4.796, z), (15.86, 1.12, 2.12), ash)
            casing((-0.61, 5.17, z), (15.9, 0.19, 2.44), pearl)
            bar((-9, 8.94, z), (7.54, 8.94, z), 0.16, plate)
            for i in range(6):
                box(light, (-7.71 + 2.53 * i, 8.78, z), (1.92, 0.082, 0.33), lit)
            for i in range(11):
                x = -7.98 + i * 1.46
                h = 1.13 + 0.41 * sin(i * 2.65 + z) + 0.62 * (j == 0)
                p = V((x, 5.21, z))
                pipe(p, p + AY * (h * 0.92), 0.087, 0x455439, n=5)
                for k in range(6):
                    a = k * 2.39 + x * 9 + z
                    u = V((cos(a), 0, sin(a)))
                    t = V((-sin(a), 0, cos(a))) * 0.31
                    b = p + AY * (0.113 + h * k * 0.092)
                    c = b + u * 0.74 + AY * h * 0.38
                    e = b + u * 1.095 + AY * h * (0.24 + k * 0.057)
                    cast.shape(
                        [center + v for v in (b, c + t, c + AY * 0.14, c - t, e, c - AY * 0.036)],
                        [
                            (0, 1, 2),
                            (1, 4, 2),
                            (0, 2, 3),
                            (2, 4, 3),
                            (1, 0, 5),
                            (4, 1, 5),
                            (5, 0, 3),
                            (4, 5, 3),
                        ],
                        [0x5B833B, 0x9CA752, 0x697D37, 0xAE8745, 0x638540][(k + i + j) % 5],
                    )
    # Solar awning, air handling and water recovery beside the dome.
    for z in (-5.56, 0, 5.56):
        box(fog, (-11.34, 4.71, z), (2.62, 2.67, 4.78))
        flues((-12.78, 5.04, z), 4.36, 1.62, pi, n=6)
        casing((-11.26, 6.21, z), (3.24, 0.23, 4.92), lagoon)
        for j in range(5):
            casing((-11.29, 6.37, z - 0.46 * 4 + j * 0.92), (2.93, 0.12, 0.86), ocean)
    orient("reef", yaw)

    # Draw after opaque leaves; the real mullions separate adjacent panes.
    unit("cloche", (-68, 0, 47))
    hood(-1.0, -0.056, 16.84, 0.103, window)
    for x in (xa, xb):
        rows = [[center + V((x + dx, y, z)) for z, y in profile] for dx in (-0.046, 0.046)]
        craft.loft(rows, window, cast)
    orient("cloche", yaw)


def array():
    unit("array", (0, 0, -91))
    # Receiver rooms under the azimuth bearing, with the fibre trunk,
    # stairs and ground cooling loops clear of the mechanical sweep.
    taper(
        [
            (0, -1.7, 0, 13.54, 11.55),
            (0, 0.46, 0, 13.54, 11.55),
            (0, 0.91, 0, 13.18, 11.32),
            (0, 1.22, 0, 12.75, 10.88),
            (0, 3.04, 0, 12.72, 10.87),
            (0, 3.24, 0, 13.11, 11.3),
            (0, 3.94, 0, 13.1, 11.3),
            (0, 4.05, 0, 12.4, 10.8),
        ],
        [ash, fog, plate, window, night, salt, plate],
        32,
        0.52,
    )
    for s in (-1, 1):
        casing((9.03 * s, 2.45, 0), (7.73, 4.88, 16.8), plate)
        for j in range(5):
            z = -6.27 + 3.12 * j
            casing((12.91 * s, 2.5, z), (1.26, 5.12, 2.67), pearl if j != 2 else teal)
            flues((13.61 * s, 3.36, z), 2.28, 1.91, 0 if s > 0 else pi, n=6)
            box(iris, (13.634 * s, 1.36, z), (0.24, 0.122, 1.62), lit)
        for j in range(2):
            z = j * 5.81 - 5.89
            casing((10.13 * s, 4.98, z), (4.93, 0.6, 4.94), ash)
            cylinder(10.13 * s, z, 5.2, 2.07, 0.39, night, 20)
            ring(5.62, 2.09, fog, 0.35, 0.23, 28, x=10.13 * s, z=z)
            for i in range(7):
                a = i * tau / 7
                t = V((cos(a), 0, sin(a)))
                p = V((10.13 * s, 5.67, z))
                bar(p, p + t * 1.83, 0.34, salt, 0.123)
            cylinder(10.13 * s, z, 5.46, 0.34, 0.36, ash, 10)
        casing((10.13 * s, 2.71, 8.68), (4.72, 5.44, 1.06), lagoon)
        flues((9.46 * s, 3.21, 9.39), 2.71, 2.48, pi / 2, n=7)
        fences([(s * (6.46 + k * 1.83), 5.27, 7.85) for k in range(4)])
        for j in range(3):
            p = (s * (8.6 + j * 1.07), 0.42, 9.87)
            conduit([p, (p[0], 0.42, 11.43), (p[0], 1.42, 11.43), (p[0], 1.42, 8.96)], 0.205, bronze, 7)
            casing((s * (3.46 + j * 1.23), 2.25, 10.96), (0.14, 3.17, 0.38), pearl)
            box(light, (s * (3.46 + j * 1.23), 3.11, 11.12), (0.76, 0.14, 0.15), lit)
        # Rear switchboard and cable runs.
        casing((7.4 * s, 2.54, -10.31), (7.32, 4.95, 2.17), fog)
        flues((7.1 * s, 2.63, -11.47), 6.0, 3.18, -pi / 2, n=8)
        for j in range(2):
            x = (6.45 + j * 1.51) * s
            conduit([(x, 4.74, -10.28), (x, 6.39, -10.28), (x, 6.39, -3.2), (x, 4.11, -3.2)], 0.39, fog)
    airlock((0, 0.92, 11.23), pi / 2, True)
    casing((0, 0.45, 12.0), (5.91, 0.96, 2.36), plate)
    casing((0, 4.15, 11.78), (6.21, 0.49, 3.97), bronze)
    for s in (-1, 1):
        casing((2.59 * s, 2.44, 11.95), (0.54, 3.36, 1.91), pearl)
        box(amber, (2.59 * s, 2.41, 12.95), (0.13, 2.44, 0.12), lit)
    marker((0, 4.48, 13.77), pi / 2, 5.74)
    steps((0, 0, 15.15), -pi / 2, 0.93, 3.7, 7)
    spool(
        (0, 0, 0),
        [
            (3.81, 0.01),
            (3.81, 8.43),
            (4.73, 8.27),
            (5.68, 7.22),
            (6.02, 7.19),
            (6.11, 6.43),
            (6.72, 6.39),
            (6.84, 6.23),
            (6.85, 0.01),
        ],
        [plate, ash, salt, plate, bronze, night, pearl, ash],
        48,
    )
    curb(8.62, 4.04, 32)
    ring(5.61, 7.34, orange, 0.25, 0.31, 48)
    for i in range(24):
        a = i * tau / 24
        rim(a, 7.13, 5.85, 0.44, 0.34, 0.262, fog)
        if i % 3 == 0:
            rim(a, 7.11, 6.03, 0.25, 0.12, 0.57, iris, lit)

    unit("tracking", (0, 0, -91))
    for s in (-1, 1):
        x = s * 3.86
        beam((x, 6.43, 2.27), (x, 15.24, -1.2), 2.26, ash, 1.74)
        beam((x, 6.21, -3.14), (x, 14.99, -1.12), 2.11, pearl, 1.93)
        beam((x, 6.0, -0.41), (x, 15.21, -1.08), 1.37, plate, 2.17)
        pipe((x - 1.42, 15.12, -0.94), (x + 1.42, 15.12, -0.94), 1.77, plate, n=24)
        wheel((x + s * 1.49, 15.12, -0.94), AX, 1.69, 0.35, 0.38, orange, 24)
        wheel((x + s * 1.51, 15.12, -0.94), AX, 0.84, 0.56, 0.64, salt)
        for i in range(7):
            a = i * tau / 7
            casing((x + s * 1.79, 15.12 + cos(a), -0.94 + sin(a)), (0.19, 0.19, 0.21), fog)
        conduit(
            [
                (s * 3.19, 6.13, -1.18),
                (s * 2.71, 10.23, -2.7),
                (s * 2.49, 14.18, -2.73),
                (s * 1.6, 15.07, -1.09),
            ],
            0.174,
            bronze,
        )
    # A segmented parabolic reflector. The panel seams are narrow reveal
    # joints showing the dark continuous backing between the skins.
    axis = V((0, 0.747, 0.665)).normalized()
    pivot = V((0, 15.12, -0.94))
    origin = pivot + axis * 1.91
    pipe(pivot - AX * 3.42, pivot + AX * 3.42, 0.987, plate, n=24)
    pipe(pivot, origin + axis * 0.43, 1.36, ash, n=24)
    wheel(pivot + axis * 0.94, axis, 1.52, 0.28, 0.28, bronze, 32)
    wheel(pivot + axis * 1.61, axis, 1.79, 0.47, 0.55, fog, 32)
    for s in (-1, 1):
        for k in (-1, 1):
            bar(
                pivot + AX * s * 2.57,
                origin + 1.06 * axis + AX * s * 4.6 + axis.cross(AX) * k * 3.17,
                0.26,
                plate,
            )
        bar(pivot + AX * s * 2.73, origin + axis * 0.32 + AX * s * 3.42, 0.35, salt)
    focus = 11.47

    def depth(r):
        return 0.79 + r * r / (4 * focus)

    craft.revolve(
        center + origin,
        axis,
        [
            (0, 0.024),
            (0.34, 3.42),
            (1.41, 7.07),
            (3.18, 11.42),
            (3.49, 11.78),
            (3.65, 11.76),
            (3.57, 11.46),
            (1.65, 7.07),
            (0.58, 3.27),
            (0.43, 0.021),
        ],
        [plate, ash, fog, salt, pearl, plate, ash, ash, ash, plate],
        56,
        cast,
    )
    side = axis.cross(AX)

    def surface(theta, r, lift=0):
        u = AX * cos(theta) + side * sin(theta)
        return origin + axis * (depth(r) + lift) + u * r

    for k, (start, end, n) in enumerate(
        [(1.09, 3.28, 12), (3.36, 5.86, 18), (5.96, 8.85, 28), (8.94, 11.58, 36)]
    ):
        for i in range(n):
            rows = []
            for j in range(4):
                a = (i + 0.016 + j * 0.969 / 3) * tau / n
                rows.append(
                    [
                        center + surface(a, r, y)
                        for r, y in [
                            (start, -0.115),
                            (end, -0.115),
                            (end, 0),
                            ((start + end) * 0.5, 0),
                            (start, 0),
                        ]
                    ]
                )
            color = [chalk, porcelain, pearl, 0xDEE1DA, 0xD4D6D2][(k * 12 + i * 7) % 5]
            craft.loft(rows, lambda step, edge, color=color: color if edge in (2, 3) else fog, cast)
    for r in [3.4, 7.11, 11.69]:
        wheel(origin + axis * (depth(r) - 0.69), axis, r, 0.5, 0.26, plate, 40)
    wheel(origin + axis * 3.64, axis, 11.77, 0.31, 0.142, pearl, 56)
    wheel(origin + axis * 0.88, axis, 1.04, 0.35, 0.89, bronze, 24)
    for i in range(24):
        a = tau * i / 24
        for r, w in [(3.51, 7.21), (7.21, 11.52)]:
            bar(surface(a, r, -1.19), surface(a, w, -0.57), 0.209, ash, 0.135)
            bar(surface(a, r, -1.19), surface(a + tau / 24, w, -0.64), 0.087, fog)
        if i % 6 == 0:
            end = origin + axis * (focus + 0.6)
            bar(surface(a - 0.03, 11.54, 0.18), end, 0.174, ash, 0.12)
            bar(surface(a + 0.03, 11.54, 0.17), end, 0.111, salt, 0.11)
        if i % 8 == 0:
            box(red, surface(a, 11.75, 0.073), (0.181, 0.235, 0.231), lit)
    craft.revolve(
        center + origin,
        axis,
        [
            (10.39, 0.012),
            (10.39, 0.91),
            (10.66, 0.977),
            (11.57, 0.677),
            (12.28, 0.676),
            (12.38, 0.38),
            (13.53, 0.37),
            (13.71, 0.016),
        ],
        [ash, bronze, orange, plate, salt, night, ash, night],
        24,
        cast,
    )
    wheel(origin + axis * 12.56, axis, 0.48, 0.27, 0.33, red, 20, lit)


def bake(path):
    scene = bpy.context.scene
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    deck()
    tower()
    hangar()
    cylinders()
    reef()
    array()
    for b in batches:
        if not b.faces:
            del groups[b.name]
            continue
        b.verts = [V(v) / scale for v in b.verts]
        b.bevel /= scale
        b.create()
        mesh = b.obj.data
        edit = bmesh.new()
        edit.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(edit, faces=edit.faces[:])
        if b.name.startswith("03"):
            for f in edit.faces:
                f.smooth = True
            for e in edit.edges:
                e.smooth = e.is_manifold and e.calc_face_angle() < 0.53
        edit.to_mesh(mesh)
        edit.free()
        mesh.update()
    bpy.context.view_layer.update()
    path.mkdir(exist_ok=True, parents=True)
    # The single-channel mask distinguishes architectural glass from painted panels.
    n = export(scene, path / "rangeport.bin", window, False, groups)
    meta = {"triangles": n, "scale": scale, "units": pivots, "parts": list(groups.values()), "signs": signs}
    (path / "rangeport.json").write_text(json.dumps(meta, separators=(",", ":")) + "\n")
    print("Survey port", n, "triangles")


if __name__ == "__main__":
    bake(Path(sys.argv[sys.argv.index("--") + 1]))
