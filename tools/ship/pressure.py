"""Industrial equipment shared by the six surface districts. Metres, +Z out.

blender --background --factory-startup --python tools/ship/pressure.py
Optionally append -- path/to/equipment.blend for an editable exploded view.
"""
import sys
from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as mill
from castings import (aluminium, amber, basalt, brass, enamel, frost, gallery,
                      iron, lamp, orange, oxide, pipe, plate, rail, rim,
                      shadow, signs, steel, web)

seal, chrome, copper = 0x191f25, 0xbdb9b1, 0xb87550


def dial(a, r, z):
    return (r*cos(a), r*sin(a), z)


def casing():
    # Machined receiver and blade guard. Its annular opening is empty all
    # the way to the damper behind the runner.
    for z, radius, width, depth, paint in [
        (0, 101, 23, 19, basalt), (8, 96, 24, 14, iron), (12, 91, 16, 21, steel),
        (20, 86, 6, 19, chrome), (27, 84, 2.4, 7, copper), (21, 80, 4, 11, seal),
        (10, 76, 4, 21, aluminium), (4, 72, 3, 36, shadow),
        (7, 69, 2, 23, iron), (-9, 73, 72.96, 3, seal)
    ]:
        rim(0, 0, z, radius, depth, width, paint, n=64, mode=1)
    for i in range(24):
        a = i*tau/24
        rim(0, 0, 27, 99, 18, 10, oxide if i % 4 == 0 else iron,
            n=4, start=a+.018, arc=tau/24-.036)
        rail(dial(a, 88, 31), dial(a, 107, 21), 4.9, steel, 7)
        rail(dial(a, 94, 28), dial(a, 94, 38), 4.1, chrome, n=6, mode=1)
        if i % 3 == 1:
            rim(0, 0, 23.1, 76, 1.2, 1.3, frost if i % 2 else lamp,
                n=4, mode=2, start=a, arc=tau/30)
        if i % 4 == 0:
            pipe([dial(a+.024, 107, 7), dial(a+.036, 108, 31),
                  dial(a+.066, 98, 42), dial(a+.159, 98, 42),
                  dial(a+.19, 111, 21), dial(a+.215, 112, 2)], 3.9, copper, mode=1)
    for a in signs:
        for b in signs:
            x, y = a*78, b*78
            plate(x, y, -2, 52, 44, 15, basalt, 6.5, .83)
            plate(x, y, 7, 43, 36, 6, iron, 3.5, .56)
            for n in range(4):
                plate(x+a*5, y+b*(n*4-2), 14, 23, 1.8, 9, aluminium)
            plate(x, y+b*17, 12, 26, 1.8, 5, orange)
    mill.finish('pressure')


def runner():
    for i in range(22):
        a = i*tau/22
        points = [dial(a-.084, 16, 4), dial(a+.086, 16, 11),
                  dial(a+.344, 44, 13), dial(a+.391, 65, 7),
                  dial(a+.17, 65, 3), dial(a+.117, 45, 2)]
        rear = [(x, y, z-3.4) for x, y, z in points]
        faces = [[0, 1, 2, 5], [5, 2, 3, 4], [6, 11, 8, 7], [11, 10, 9, 8]]
        faces.extend((j, j+6, (j+1) % 6+6, (j+1) % 6) for j in range(6))
        mill.skin(points+rear, [list(reversed(f)) for f in faces], steel, .41, mode=1)
        rail(points[1], points[2], 1.1, chrome, mode=1)
        rail(points[2], points[3], 1.1, chrome, mode=1)
    for z, radius, width, depth, paint in [
        (8, 23, 22.99, 17, iron), (13, 22, 3, 14, aluminium),
        (19, 18, 6, 5, oxide), (22, 11, 10.99, 8, steel), (26, 7, 6.99, 3, brass)
    ]:
        rim(0, 0, z, radius, depth, width, paint, n=32, mode=1)
    for i in range(12):
        a = tau*i/12
        rail(dial(a, 15, 21), dial(a, 15, 23), 1.6, chrome, n=6)
    mill.finish('runner')


def exchanger():
    # Back cut for service access, five serpentine alloy loops. The walk
    # has a real two-height railing and a narrow maintenance ladder.
    plate(0, 0, 0, 121, 218, 23, basalt, 12, .92)
    for a in signs:
        x = a*56
        plate(x, 0, 13, 8, 202, 17, iron, 2, .61)
        plate(x, 0, 21, 4, 179, 5, steel)
        plate(a*39, 0, 12, 18, 197, 3, shadow, 2)
        for i in range(14):
            plate(a*39, i*12-84, 14.3, 16, 2.7, 6, aluminium)
    for i in range(5):
        x = 14*(i-2)
        z = 24+3*(i % 2)
        side = -1 if i % 2 else 1
        pipe([(x, 94, 2), (x, 94, 16), (x, 86, z), (x, 32, z),
              (x, 19, z+5), (x, -53, z+5), (x+side*6, -74, z+5),
              (x+side*6, -87, 17), (x+side*6, -87, 10)],
             9.9, copper if i % 2 else steel, n=12, mode=1)
        for yy in [-51, -42, -26, -7, 7, 35, 44, 69]:
            v = z+5 if yy < 18 else z
            rail((x, yy-1.21, v), (x, yy+1.21, v), 12.9,
                 iron if yy != -7 else oxide, n=10, mode=1)
    for y in [-61, -24, 26, 75]:
        plate(0, y, 37, 106, 5, 7, iron, 1, .3)
        for a in signs:
            x = a*48
            rail((x, y, 9), (x, y, 40), 6, aluminium)
            plate(x, y, 41, 6, 3.4, 2, orange)
    for y in [-96, -30, 72]:
        gallery(0, y, 44, 104, 6, (43,), 14)
    for i in signs:
        plate(43+i*1.4, -36, 45, .36, 139, .42, brass)
    for i in range(53):
        plate(43, -96+i*1.34, 45, 2.67, .31, .36, steel)
    mill.finish('bundle')


def housing():
    # A radiator hut with an inset, glazed control floor and separately
    # slotted shutters. Roof supports are visible in the gap below the fins.
    web([(-99, -40), (-89, -55), (89, -55), (99, -40), (99, 45),
         (69, 60), (-71, 60), (-99, 45)], -35, 4, iron, 1.05)
    plate(0, 5, 6, 161, 81, 17, basalt, 6.4, .77)
    for i in range(3):
        x = 53*(i-1)
        plate(x, 12, 10, 49.2, 55, 18, shadow, 4.2, .72)
        for j in range(11):
            y = -11+j*4.62
            plate(x, y, 21, 44.7, 2.1, 9, steel, 1.2)
            if j % 4 == 2:
                plate(x, y+1.35, 19, 42, 1.2, 1, oxide if i else amber, mode=2 if not i else 0)
        for a in signs:
            plate(x+a*24.05, 11, 18, 2.57, 53, 16, aluminium, 1, .31)
    plate(0, -24, 13, 198, 12, 37, seal, 5.1, .94)
    for i in range(36):
        x = (i-17.5)*5.09
        plate(x, -23, 32, 4.36, 4.27, 2.1, (frost, lamp, seal, lamp, seal, seal, frost)[i % 7],
              .4, 0, mode=2 if i % 7 not in (2, 4, 5) else 0)
    gallery(0, -31, 39, 195, 6.5, (), 10)
    for a in signs:
        x = a*86
        plate(x, 12, 8, 12, 61, 23, oxide, 2, .42)
        rail((x, 43, 6), (x, 8, 37), 5, iron)
        rail((x, -14, 6), (x, 8, 37), 5, iron)
        for n in range(3):
            y = n*4-51
            pipe([(x, y, 3), (x, y, 17), (x*.91, y, 25), (-x*.08, y, 25),
                  (-x*.24, y, 14), (-x*.24, y, 3)], 3.51, aluminium if n else copper)
    for i in range(-4, 5):
        x = i*18
        plate(x, 46, 9, 14, 13, 15, iron, 3, .6)
        plate(x, 47, 17, 9, 6, 3, enamel, 1)
    mill.finish('shutters')


if __name__ == '__main__':
    casing()
    runner()
    exchanger()
    housing()
    if '--' in sys.argv:
        for i, ob in enumerate(mill.parts):
            ob.matrix_world = (Matrix.Rotation(tau/4, 4, 'X')
                               @ Matrix.Translation(((i % 2)*260-130, (i // 2)*260-120, 0)))
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index('--')+1]).resolve()))
    mill.pack(mill.root/'web/media/pressure.bin')
