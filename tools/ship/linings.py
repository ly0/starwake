"""Blender 5 --background --factory-startup --python tools/ship/linings.py

Append -- gallery.blend for an editable exploded view. Each tile has
its origin at the centre of the inspection cover, +X down the freight
lane, +Y round the drum, +Z facing traffic. Lamp housings have their
own origin on the inner rim.
These are original designs in metres for the orbital pressure hull.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as shop
from castings import (
    TAU,
    aluminium,
    amber,
    basalt,
    brass,
    ceramic,
    edge,
    enamel,
    finish,
    frost,
    iron,
    lamp,
    orange,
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

# Paint is deliberately broad on the curved roofs. Put the plumbing
# where an engineer can reach it, in the trench between two shields.
slate, grey, foam = 0x505960, 0x878984, 0xC5C7C3
fibre, raw, vermilion, tarnish = 0x34393C, 0x79776A, 0x8D4B36, 0x91734B


def slab(x, y, level, w, h, paint, cut=0, mode=0):
    """End a slab at 'level', referenced to the closed face."""
    a = -32
    plate(x, y, (a+level)*.5, w, h, level-a, paint, cut, mode=mode)


def foot(width=400):
    # Structural backing visible between the tiles. The side of a bay
    # turns back to stop short of the next continuous pressure skin.
    plate(0, 0, -34.5, width, 240, 6, shadow)
    slab(0, -116, -8, width-1, 7, iron)
    slab(0, 116.5, -4.5, width-2, 5, fibre)


def shield():
    foot()
    # Unbroken aft cowl, with two staggered shields across a moving seam.
    web([(-198, 87), (-179, 111), (-88, 111), (-64, 87), (36, 87),
         (36, -22), (-21, -22), (-46, -46), (-198, -46)],
        -32, -5.8, enamel, 1.65, 1)
    web([(-197, -51), (-44, -51), (-21, -28), (36, -28), (36, -102),
         (23, -110), (-158, -110), (-197, -91)],
        -32, -8, grey, mode=1)
    slab(98, 0, -8.1, 115, 220, aluminium, 12, 1)
    slab(105, 1, -2.3, 87, 195, foam, 13, 1)
    slab(94, -73, -.63, 57, 17, vermilion)
    # Heat sink and a black gasket under the opening of the blast hood.
    slab(-129, -54, -2.9, 84, 23, shadow, 4)
    for j in range(3):
        slab(-130, -61+7*j, -1.9, 74, 3.2, slate)
    slab(-122, 66, -3.8, 115, 4.7, iron)
    for x in (-156, -107):
        slab(x, 66, -2.86, 26, 2.1, lamp, mode=2)
    # A through conduit along one edge. The detailed fit-out, when
    # present, sits in this open slot above the return pipe.
    rail((177, -120, -24), (177, 120, -24), 13, aluminium, n=8)
    rail((192, -120, -22), (192, 120, -22), 8, brass, n=6)
    finish('shield')


def gallery():
    foot()
    # A two-storey service dock in the shadow under the transverse deck.
    # Lower cargo opening faces the bore; a warm watch floor is set back
    # behind the drip ledge. The ends remain dark right into the corners.
    slab(-8, 60, -22, 319, 44, iron, 8)
    slab(-6, 53, -18, 309, 22, shadow)
    slab(0, 91, -4, 326, 37, steel, 8, 1)
    slab(0, -88, -5, 328, 45, grey, 8, 1)
    for s in signs:
        slab(s*171, 0, -11, 54, 224, slate, 8)
        slab(s*164, 4, -.9, 41, 151, enamel, 5, 1)
        slab(s*165, -34, -.5, 41, 12, vermilion)
        slab(s*139, -14, -12.8, 15, 85, raw)
        slab(s*136, -16, -9, 4, 51, amber, mode=2)
        slab(s*69, -21, -24, 117, 83, basalt, 7)
        slab(s*69, -19, -23.2, 93, 62, iron)
    slab(-4, 31, -1.1, 309, 13, fibre)
    slab(0, -65, -.8, 298, 8, iron)
    for k in range(6):
        x = -115+46*k
        slab(x, 52, -16.9, 35, 6, lamp if k % 3 else frost, mode=2)
        slab(x-20.5, 52, -8.4, 4, 45, grey)
    finish('gallery')


def bellows():
    foot()
    # Two pressure cans, staggered returns and an exposed hinge channel.
    # Big castings carry very little paint at the exposed ends.
    slab(-156, 0, -4, 78, 224, slate, 13, 1)
    slab(151, 8, -9, 94, 206, slate, 8)
    slab(154, -8, -2, 66, 131, enamel, 11, 1)
    slab(152, -38, -.87, 61, 14, brass)
    for x, tone in [(-84, raw), (55, steel)]:
        rail((x, -91, -19.8), (x, 107, -19.8), 35, tone, n=10)
        for y in (-65, 57):
            slab(x, y, -1, 55, 16, iron)
    slab(-22, -68, -15, 68, 83, grey, 12)
    slab(-22, 88, -4, 93, 48, shadow, 8)
    slab(-23, 81, -3, 66, 4, frost, mode=2)
    slab(-13, 8, -23, 75, 85, iron, 8)
    finish('bellows')


def brake():
    foot(158)
    # Thermal screen between the two main cable runs. The 271 metre
    # piece receives its final length from the chord, not from a pitch.
    slab(-42, 0, -10, 69, 225, steel, 8)
    slab(-44, -31, -2.1, 46, 133, enamel, 6, 1)
    slab(-42, 74, -3, 66, 54, fibre, 9)
    slab(-42, 76, -2, 44, 7, lamp, mode=2)
    slab(56, 0, -8, 38, 218, iron, 5)
    rail((12, -120, -22), (12, 120, -22), 16, raw, n=8)
    for j in range(4):
        slab(27, -77+55*j, -5, 83, 9, slate)
    finish('brake')


def socket():
    foot(158)
    # A heavy abutment hides part of the motor space behind it.
    slab(-8, 2, -15, 132, 219, iron, 19)
    slab(19, -5, -3.1, 106, 207, grey, 15, 1)
    slab(-27, 13, -.75, 13, 138, ceramic, 6)
    slab(36, 39, -2.86, 71, 6.8, oxide)
    slab(30, -50, -1.2, 71, 34, fibre, 6)
    slab(31, -43, -.7, 37, 3, frost, mode=2)
    slab(-53, -5, -5.4, 21, 173, raw)
    finish('socket')


def pumps():
    # A transverse rail and a pair of service drums. All detailed
    # equipment here is an insert in the bellows cassette, not a copy
    # of the whole underlying cavity.
    for j in range(3):
        x = -148-13*j
        z = -3.5
        plate(x, 6, z, 6.8, 137, 2, shadow)
        plate(x, 6, z+1, 3.6, 126, 1.7, aluminium)
    for s in signs:
        for j in range(8):
            x = -100+23*j
            plate(x, s*105, -11, 14, 9, 11, basalt)
            plate(x, s*105.6, -5, 11, 6, 2, grey if j%3 else raw)
        pipe([(115, 77*s, -19), (75, 77*s, -4), (56, 82*s, -4),
              (-83, 82*s, -4), (-125, 91*s, -7)], 4.7, tarnish, 7)
    for j in range(6):
        y = -72+18*j
        plate(154, y, -1.74, 37, 2.3, 1.42, iron)
        plate(99, y, -19.14, 9, 3.22, 22.7, grey)
    for x, y, r in [(-15, 16, 36), (-22, -67, 22)]:
        rail((x, y, -25), (x, y, -7.2), r*1.93, shadow, n=16)
        rim(x, y, -6.6, r, 3.5, 5, steel, 20)
        rim(x, y, -4.8, r-6, 3.1, 1.7, brass, 20)
        rim(x, y, -4, r*.55, 3.5, 2, iron, 16)
        for k in range(8):
            a = k*TAU/8
            u, v = math.cos(a), math.sin(a)
            rail((x+r*.18*u, y+r*.18*v, -6), (x+r*.68*u, y+r*.68*v, -5),
                 r*.13, aluminium)
            rail((x+r*.88*u, y+r*.88*v, -6), (x+r*.88*u, y+r*.88*v, -3.66),
                 2.9, iron, n=6)
        rail((x, y, -13), (x, y, -1.2), .55*r, raw, n=10)
    for x, y in [(-53, -49), (18, -58), (106, 73)]:
        rail((x, y-18, -18), (x, y+16, -16), 7.4, slate, n=8)
        pipe([(x, y-20, -16), (x, y-14, -12), (x, y+12, -11),
              (x+21, y+28, -14)], 4, edge, 6)
    finish('pumps')


def platform():
    # A second fine pass gives the man-sized side of a service opening.
    # Long periods of blank bulkhead separate the occupied light wells.
    for i in range(6):
        for j in (-1, 0, 1):
            x = -115+i*46+j*11.1
            plate(x, 51, -15.6, 1.3, 15, 4, aluminium)
            plate(x, 50, -12.6, 4, 1.1, 3, iron)
    for i in range(14):
        x = (i-6.5)*17.9
        plate(x, 48, -9.1, .76, 21, 3.1, iron)
        plate(x, 18, -15.65, 14.3, 5.84, 13, slate, 1.8)
        if i%4:
            plate(x, 17.2, -8.77, 8.51, 2.4, .93, lamp, mode=2)
        plate(x, -58, -5.4, 8, 2.6, 3.4, steel)
    for s in signs:
        # Ribbed cargo hatch with a partially raised striped curtain.
        for k in range(6):
            y = 4-9*k
            plate(s*70, y, -22.4, 97, 6.7, 2.13, slate)
            plate(s*70, y+1.5, -20.86, 97, .72, 1.2, aluminium)
        for j in range(4):
            x = s*(19+33*j)
            rail((x-8, -44, -18), (x+5, -49, -18), 3.2, brass, 5)
        # Repair pit. Two hanging cabinets and a short utility ladder.
        rail((s*94, 26, -11), (s*94, 8, -13), 3., iron)
        plate(s*94, 7.3, -11.6, 18.6, 11, 7.2, grey, 1.5)
        plate(s*94, 7.3, -7.55, 9, 3, 2.27, basalt)
        plate(s*106, 6.6, -10.64, .69, 17.8, 2.3, edge)
        plate(s*102, 6.6, -10.64, .69, 17.8, 2.3, edge)
        for i in range(7):
            plate(s*104, i*2.59-.79, -9.53, 4.2, .56, .77, grey)
        plate(s*158, 68, -1.3, 32, 4, 2.1, fibre)
        plate(s*162, 68, -.18, 17, 2.1, .31, frost, mode=2)
        for j in range(3):
            plate(s*172, -4.14*j, -.75, 14, 1.9, .83, basalt)
    plate(0, 42, -6, 251, 1.73, 3.5, edge)
    plate(0, 38, -6.7, 266, 1.91, 5.2, iron)
    plate(0, -53.3, -13.12, 242, 2.16, 10.9, raw)
    finish('platform')


def cable_rack():
    for i in range(3):
        x = 166.8+i*10.6
        pipe([(x, -118, -12), (x, -107, -9), (x, 71-4*i, -9),
              (x+7, 92-4*i, -12), (x+7, 119.5, -13)],
             5.4 if i == 0 else 3.44, [steel, tarnish, aluminium][i], 7)
    for y in (-94, -21, 38, 96):
        plate(177, y, -8, 40, 5.31, 9, slate)
        plate(177, y-.25, -3, 29, 2.13, 2, edge)
    # Painted repairs across a few seams on the broad panels.
    plate(-95, 2, -5.3, 136, 2.65, 1.61, steel)
    plate(-151, -83, -7.7, 46, 7.6, 2.41, iron)
    for y in (-2, 43):
        for x in (-177, -84, 24):
            plate(x, y, -5.5, 14.5, 8.5, 3.73, slate, 2)
            plate(x, y, -3.17, 7.3, 4.6, 1.48, aluminium)
    for x in (-15, 10):
        for j in range(5):
            plate(x, -55.5-7.5*j, -7.4, 20.3, 4.41, 2.1, fibre)
    for s in signs:
        for j in range(4):
            x = 108+28*s
            y = -29+j*34
            rail((x, y, -2.8), (x, y, -.85), 4, iron, n=6)
    finish('rack')


def switches():
    # Equipment columns on the near shoulder of the transfer drum.
    for i in range(3):
        x, d = [(4, 3), (14, 5), (27, 2.7)][i]
        pipe([(x, -118, -14), (x, -51, -14), (x+3, -24, -12),
              (x+3, 104, -12), (x-4, 118, -13)],
             d, [orange, edge, aluminium][i], 6)
    for j in range(7):
        plate(55, 92-27*j, -8, 24, 13.63, 7.7, slate)
        plate(56, 91-27*j, -4, 17.65, 6.5, 1.12, fibre)
        if j%3:
            plate(58, 91-27*j, -3, 10, 2.2, 1.1, frost, mode=2)
    for s in signs:
        plate(-45, -31+s*26, -2, 46, 4.94, 1, raw)
        for x in (-62, -27):
            rail((x, -31+s*26, -2), (x, -31+s*26, -.76), 2.93, fibre, n=6)
    finish('switches')



def deflector():
    # A broad ceramic shoe sits across a folded steel yoke. The hoses
    # disappear behind both ends. Leave a quiet run in the middle to
    # break up the smaller hatch clusters and the busier parts of a lock.
    foot()
    slab(-91, 12, -15, 205, 178, slate, 12)
    for y in (66, 84, 94):
        rail((-184, y, -24), (188, y, -24), 10, raw, n=7)
    web([(-199, 49), (-149, 49), (-93, 90), (35, 90), (77, 57),
         (77, -28), (109, -54), (109, -85), (-156, -85), (-199, -58)],
        -31, -7, steel, 1.38, 1)
    web([(-109, 42), (-72, 75), (30, 75), (64, 50), (64, -32),
         (98, -60), (98, -68), (-69, -68), (-109, -32)],
        -9, -3.43, enamel, 1.1, 1)
    web([(84, 66), (126, 102), (188, 102), (188, -77),
         (148, -77), (84, -20)], -29, -9, grey, 1.64, 1)
    slab(171, 55, -7.85, 11, 93, tarnish)
    slab(115, 14, -5, 44, 73, basalt, 6)
    slab(115, 16, -4.24, 14, 67, fibre, 4)
    for s in signs:
        slab(115+14*s, 11, -2.7, 8, 43, raw)
    # One long radiator in the cross shadow of the shoulder.
    slab(-2, -99, -21, 302, 19, shadow)
    for y in (-104, -99, -94):
        slab(-2, y, -12, 285, 2.53, iron)
    slab(-152, -6, -5, 61, 67, fibre, 6)
    slab(-152, -7, -2, 15, 48, slate, 3)
    slab(-169, -11, -3.41, 3, 26, lamp, mode=2)
    finish('deflector')


def yoke():
    for k in range(10):
        x = -140+31*k
        plate(x, -99, -12.4, 2.56, 22, 16, steel)
        if k in (1, 2, 7):
            plate(x, -99.3, -4.7, 13, 4.5, 2.43, basalt)
    for j in range(4):
        x = 53-19*j
        plate(x, 31, -3.6, 12.5, 39.5, 2, aluminium)
        plate(x, 31, -2.7, 3.63, 34, .9, iron)
        for s in signs:
            plate(x, 31+s*10, -2.2, 1.18, 7, .8, edge)
    for j in range(12):
        plate(152, 64-10*j, -8.62, 19, 3.13, 3, steel)
    for x in (-86, 105):
        for y in (58, 88):
            plate(x, y, -16, 11, 23, 11, slate)
    pipe([(-188, 81, -26), (-145, 81, -9), (-119, 81, -9),
          (-88, 95, -13), (25, 95, -13), (119, 101, -17)], 4.6, aluminium, 7)
    pipe([(-188, 64, -26), (-145, 64, -9), (-119, 64, -9),
          (-88, 85, -13), (23, 85, -13), (119, 94, -17)], 3.8, tarnish, 7)
    for x in (-116, -105, 61, 75):
        plate(x, -59, -6.42, 5, 26.1, 2, iron)
    for x in (-62, -50):
        plate(x, -29, -3.07, 7.3, 30.1, 1.01, grey)
        plate(x, -21, -2.46, 6.42, 14.4, .68, oxide)
    finish('yoke')


def beacon():
    # One of five independently cooled optical wells. Depths are
    # relative to the old lamp housing. Its small projecting face is
    # the only part allowed into the last eight metres of clearance.
    plate(0, 0, -156, 176.8, 53, 310, basalt, 5)
    plate(0, 0, -286, 178.73, 87.96, 51.6, fibre)
    plate(0, 0, -48, 177.67, 76, 96, iron, 5)
    plate(0, 0, 2.6, 175, 79, 15, slate, 7, 1.1)
    # Guides for the shielding shutters. Behind them the lamps
    # are well below the front edges of the hoods.
    plate(0, 0, 9.7, 116, 64, 5.36, steel, 10, .8)
    plate(0, 0, 11.13, 109.1, 59.2, 3.43, shadow, 9)
    plate(0, 0, 12.2, 94, 48, 1.42, iron, 4)
    for s in signs:
        plate(0, s*22.85, 16, 94, 5.6, 9.68, fibre, 1.1, .62)
        plate(s*48, 0, 15, 4.9, 43, 10, grey, 1)
        plate(s*69, 0, 9, 19, 45, 5.8, basalt, 3)
        plate(s*74, 7, 11.5, 4, 26, 2.5, raw)
        plate(s*67, -7, 11.55, 1.8, 16, 2.23, lamp, mode=2)
        for i in range(3):
            plate(-28+28*i, s*8.11, 12.72, 25.3, 13.8, 1.3, edge, 1.21, mode=3)
        # Deep steel webs carry the reaction load to a buttress on the
        # lock wall. Slivers of the wall can be seen through the gap.
        plate(0, s*37, -36, 162, 11.6, 62, grey, 5, .8, 1)
        plate(0, s*32, -228, 164, 16, 68, slate, 3)
        plate(0, s*36, -125, 119, 11, 113, steel, 3, .83, 1)
        plate(-19, s*40, -126, 52, 6, 106, grey, 2, .67, 1)
        plate(38, s*42, -119, 13, 2.3, 71, tarnish)
        plate(50, s*40, -217, 21, 6, 23, fibre)
        for x in (-70, 70):
            rail((x, s*34, -57), (x, s*34, -213), 14, raw, n=9)
    finish('beacon')


def shutters():
    # Slats, armoured conduit and a 1.24 m rail below the lookout.
    for i in range(12):
        x = (i-5.5)*7
        plate(x, 0, 15.42, 1.13, 36, 5.1, fibre)
    for s in signs:
        plate(0, s*16.6, 16.9, 87, 1, 3.91, raw)
        for k in range(6):
            x = -71+28*k
            plate(x, 35*s, 8.85, 19.73, 3.27, 5.6, fibre)
            plate(x, 35*s, 11.5, 9.93, 1.18, .81, steel)
            plate(x, s*43, -44, 21.7, 1.21, 18.5, iron)
            plate(x, s*43, -44, 9.2, 1.4, 13.3, slate)
            plate(x, s*43.52, -45, 5.87, .64, 7.66, edge)
        for j in range(7):
            plate(s*73, 20-j*6.2, 11.42, 9, 2.32, 2.6, steel)
            plate(s*69, 20-j*6.2, 12.26, 4.24, 1.42, 1.17, grey)
        plate(0, s*38, -252, 148, 10, 8, steel)
        plate(0, s*42.47, -254, 136, 2, 2.1, basalt)
        for k in range(16):
            plate(-68+9*k, s*42.16, -236, 4.33, 3.1, 24, grey)
        for z in (-84, -115, -169):
            plate(70, s*39, z, 24, 6.76, 6.42, slate)
    plate(-5, -18, 16, 79, .66, 5.66, iron)
    plate(-5, -16.77, 18.69, 79, .18, .21, steel)
    for j in range(21):
        plate(-44+j*3.9, -17.4, 18.64, .24, 1.28, .38, iron)
    for i in range(-1, 2):
        for s in signs:
            x = (i*28+7*s)
            plate(x, -18.39, 18.3, 4.13, .42, 1.05, lamp, mode=2)
    finish('shutters')


def bookend():
    # Outward-facing tender bay above the axis of the lock. Build with
    # the floor horizontal. U is radius from the inner ledge and the
    # gantry hangs from the outermost 132.5 metres of the housing.
    web([(.5, -40), (22, -43), (270, -43), (311.5, -36),
         (311.5, 36), (284, 43), (20, 43), (.5, 39)], -65.95, 17,
        basalt, 1.24)
    plate(89, 0, 27, 91, 83, 29, iron, 6)
    # The ramp, side posts and corner pieces carry the bevel of the
    # original housing all the way back to the wall.
    web([(98, 43.76), (134, 43.76), (150, 28), (150, -36),
         (100, -36)], 7, 60, slate, 1.42, 1)
    web([(106, 37), (165, 37), (165, 24), (128, 24)],
        46, 64, aluminium, 1.27, 1)
    web([(114, -41), (177, -41), (153, -25), (114, -25)],
        15, 58, steel, 1, 1)
    plate(200, -17, 35, 128, 7.6, 57, iron, 2, 1.03)
    plate(193, -20, 40, 114, 7.3, 51.3, edge, 1.4, 1.13)
    plate(196, 7.5, 32, 121, 7, 53.5, slate, 1, .72)
    plate(196, 6.6, 58, 113, 3.6, 14, raw, 1, .59)
    # The pressurised window band sits under the massive lintel, well
    # behind the overhanging service bridge.
    plate(196, 17, 27, 126, 14.4, 24, shadow)
    plate(197, 17, 39, 112, 6.12, 1.8, fibre)
    for k in range(10):
        u = 147+11*k
        plate(u, 17.3, 39.8, 8.65, 4.35, 1.44,
              [0xD28E54, 0x779FB3, 0xDBAE89, 0x292C32, 0xB09275][k%5], mode=2 if k%5 != 3 else 0)
        plate(u-5.46, 17, 43, 1.97, 18.7, 24, steel)
    web([(137, 39), (159, 43), (237, 43), (266, 30),
         (248, 23), (144, 23)], 10, 59, iron, 1.51)
    plate(182, 31, 60.2, 66, 13, 8.4, enamel, 3.2, 1., 1)
    plate(230, 32, 59.4, 27.4, 14.4, 7.4, grey, 2.87, .8, 1)
    plate(222, 32, 62.9, 3.3, 13.4, 1.4, tarnish)
    # Below the overhang most of the floor is empty. The two loading
    # doors are set 40 metres back from the welder's platform.
    for u in (171, 221):
        plate(u, -4.3, 19.1, 44, 18, 7.6, shadow)
        plate(u, -4.6, 22.76, 38, 16, 1.51, iron)
        plate(u, 4.41, 29.6, 28, 1.02, 4.28, lamp, mode=2)
        plate(u, 3.4, 51, 19, 1.93, 5.24, lamp, mode=2)
    for u in (146, 196, 246):
        plate(u, -4, 33, 6, 23, 35, slate, 2)
        plate(u, -5, 50.3, 4, 14.8, 3.7, steel)
        plate(u, -6, 52, 1.67, 10.1, 1.27, amber, mode=2)
    # Stepped toe of the outer bearing. A diagonal seam runs from
    # one end of the runway up to the rear strut.
    web([(251, -40), (251, 31), (268, 40), (269, -16)],
        8, 65, grey, 1.50, 1)
    plate(259, 5, 64, 12, 32, 3.6, fibre, 4)
    plate(277, 0, 25, 16, 73, 50, slate, 6, 1.7)
    plate(296, -4, 11, 16.8, 72, 39, iron, 5, 1.6)
    for s in signs:
        rail((272, s*17, 40), (307, s*26, 13), 7, tarnish, n=10)
    # Long return pipe and the lower deck below the pressure floor.
    plate(197, -34, 26, 113, 16, 21, fibre)
    for y in (-29, -38):
        rail((127, y, 41), (255, y, 41), 6.62, raw, n=10)
    plate(216, -32, 52, 42, 16, 21, steel, 3, .61, 1)
    plate(214, -29, 62, 34.5, 4.78, 4, shadow)
    plate(211, -28, 63.87, 21.3, 1.54, 1.3, frost, mode=2)
    face_out('bookend')


def face_out(name):
    # U cross V points out through the mouth of the gantry.
    for vertex in shop.bm.verts:
        x, y, z = vertex.co
        vertex.co = (z, y, -x)
    finish(name)


def flatbed(u, long_load):
    # Low pressure tug with armoured windscreen and aft skid.
    z = 51.1
    plate(u, -11.79, z, 16.3, 1.67, 5.04, iron, .51, .16)
    plate(u, -11.01, z, 15.65, .51, 5.18, raw, .19)
    plate(u-3.15, -10.56, z, 9.2, .53, 4.96, slate, .2)
    plate(u+4.7, -10.1, z, 6.8, 2.6, 4.85, oxide, .79, .23)
    web([(u+1.51, -10), (u+1.58, -7.21), (u+2.43, -6.72),
         (u+5.84, -6.72), (u+7.51, -9.81)], 48.84, 53.36, grey, .16, 1)
    web([(u+2.1, -9.33), (u+2.1, -7.39), (u+5.6, -7.39),
         (u+6.6, -9.33)], 53.27, 53.48, basalt, .05)
    plate(u+4.2, -8.33, 53.52, .19, 2.1, .22, raw)
    plate(u+4.3, -6.69, 51, 4.2, .43, 5.38, slate, .16)
    plate(u+2.8, -6.32, 51, 1.46, .35, 3.38, fibre)
    plate(u+2.8, -6.11, 51.98, .87, .19, .92, amber, mode=2)
    plate(u+7, -10.1, 51.32, 1.41, 1.37, 5.18, fibre, .4)
    plate(u+7.3, -10, 53.97, .92, .31, .2, lamp, mode=2)
    plate(u-7.6, -11.2, 53.72, .9, .4, .37, amber, mode=2)
    for x in (u-6, u-3, u+5):
        for s in signs:
            w = z+2.54*s
            rail((x, -12.02, w-s*.88), (x, -12.02, w+s*.58), 2.32, shadow, n=12)
            rail((x, -12.02, w+s*.52), (x, -12.02, w+s*.63), 1.73, fibre, n=12)
            rail((x, -12.02, w+s*.59), (x, -12.02, w+s*.7), 1.24, steel, n=8)
            rail((x, -12.02, w+s*.66), (x, -12.02, w+s*.8), .53, iron, n=8)
    for j in range(11):
        plate(u-7.3+j*.72, -10.48, 53.53, .42, .4, .28, steel if j%2 else tarnish)
    for i in range(3):
        plate(u+1.12, -10.28-i*.43, 53.94, 1.4, .14, .83, grey)
    plate(u+1.42, -9.17, 53.79, .18, 3.96, .33, steel)
    if long_load:
        rail((u-7.62, -9, z), (u+.16, -9, z), 2.66, aluminium, n=14)
        for x in (u-6, u-2):
            plate(x, -9.1, z, .84, 3.43, 3.61, iron, .36, .09)
            plate(x, -8.89, 52.87, .67, 1.89, .22, tarnish)
    else:
        for j in range(2):
            x = u-5.34+3.91*j
            plate(x, -9.26, z, 3.61, 2.12, 4.22, fibre, .2)
            plate(x, -9.23, 53.24, 3.31, 1.73, .25, slate)
            for s in signs:
                plate(x+.92*s, -9.21, 53.41, .32, 2.18, .17, iron)
                plate(x+.92*s, -9.66, 53.48, .66, .59, .08, aluminium)


def workshop():
    # The loading dock has two freight dollies, a stack of freight
    # cages, a hoist and people-sized access on the pressure deck.
    for i, u in enumerate((171, 221)):
        for k in range(6):
            plate(u, -10.8+k*2.4, 23.28, 34, 1.7, 1.44, slate)
        for j in range(3):
            plate(u-16+j*16, -4.31, 24.7, 1.9, 14, 2.5, iron)
        plate(u+6, 1.24, 40, 3.7, 3.24, 32, raw, .6)
        plate(u+6, -.2, 52, 4.22, 3.2, 5, oxide, .74)
        plate(u+6, -.63, 54.7, 1.35, 1.86, .6, lamp, mode=2)
        for x in (u+5.62, u+6.37):
            rail((x, -1.3, 53), (x, -6.2+i, 53), .18, steel)
        plate(u+6, -6.1+i, 53, 2.3, .8, 1, tarnish)
        flatbed(u-4.3, i)
        for j in range(3):
            for k in range(1+(j+1)%2):
                x = u+8+5.67*j
                plate(x, -11+k*4.54, 35, 5.21, 4.36, 9., grey if i else oxide, .51)
                plate(x, -11+k*4.54, 39.45, 4.74, 3.31, .5, slate)
                plate(x-.7, -10.4+k*4.54, 39.71, 2, .84, .32, edge)
    for j in range(10):
        x = 147+11*j
        plate(x, 17.3, 42, .53, 6.13, 2.55, iron)
        plate(x, 18.33, 41.1, 9.17, .43, .58, slate)
        plate(x-2.43, 16.11, 41.84, 3.56, 1.81, 2.71, basalt)
        plate(x-2.43, 16.64, 42.59, 2.19, 1.61, 1.5, slate)
        plate(x-2.89, 16.82, 43.39, .46, .42, .23, amber, mode=2)
        if j%3:
            plate(x+2, 16.28, 41.2, .27, 3, .68, iron)
        plate(x+3.28, 15.69, 42.77, .81, 2.63, 1.25, raw)
        plate(x, 13.7, 41, 11.4, 1.3, 6.1, raw)
        plate(x+1, 20, 44, 8.47, .86, 11.6, steel)
    for s in (154, 242):
        plate(s, 13.22, 50, 7, 7, 5.6, slate, 1)
        plate(s, 12.7, 52.9, 3.6, 4.94, .76, fibre)
        plate(s+.3, 14.1, 53.5, 2.63, 1.27, .51, lamp, mode=2)
        for i in range(5):
            plate(s+4.2, 10.3+i, 53, 1.31, .52, .58, raw)
    for i in range(7):
        x = 149+16*i
        plate(x, -34, 46, 3.2, 19.1, 4.67, steel)
        plate(x, -38, 44, 1.8, 4.1, 11, aluminium)
    # Paired rail along the public side of the bridge and its kickplate.
    plate(196, 10.84, 58, 111, 1.2, 13.8, iron)
    for y in (12.14, 12.71):
        plate(196, y, 64.25, 111, .17, .21, edge)
    for i in range(25):
        x = 141+i*4.56
        plate(x, 12.1, 64.25, .21, 1.36, .24, grey)
        if i%4==1:
            plate(x, 10.8, 64.73, 2.78, .61, .81, lamp, mode=2)
            rail((x, -11, 60), (x, -12, 60), .87, oxide)
        if i%4==0:
            rail((x-3.68, -14, 61), (x+1.24, -17, 60), 1.9, amber)
    for j in range(7):
        plate(259, j*4.33-8, 65, 7.29, 2.4, 2., raw)
        plate(229, j*1.33+28, 62.66, 7.11, .77, 1.51, fibre)
    # Access sockets, heat shields and grilles on the eaves. The
    # middle of the upper cladding carries the sector designation.
    plate(162, 30, 64.07, 16.7, 7.3, 1.78, basalt, 1.13)
    for j in range(7):
        plate(155.9+j*2, 29.43, 64.8, .87, 5.83, 1.88, steel)
    plate(176, 31, 64.49, 2.4, 12.7, .66, tarnish)
    plate(179, 31, 64.49, 1.15, 12.7, .66, oxide)
    for u in (151, 172, 210):
        plate(u, 31.7, 64.61, 1.35, 7.14, 1.47, steel)
        for y in (27, 36):
            rail((u, y, 63.88), (u, y, 65.5), 1.62, fibre, n=8)
            rail((u, y, 65), (u, y, 65.84), .91, aluminium, n=6)
    # A perforated skid guard below the landing sill.
    for j in range(18):
        x = 140+6.1*j
        plate(x, -20.62, 65.07, 4.1, 2.26, 1.47, slate, .63)
        plate(x, -20.8, 65.77, 2.42, .8, .49, iron if j%4 else tarnish)
        if j%6==0:
            plate(x-2.6, -20.5, 65, .99, 5.74, .98, aluminium)
    # Flexible service lines cover the seam next to the pressure door.
    for j in range(4):
        x = 127+j*3.6
        pipe([(x-5, -26, 52), (x, -21, 62), (x, 14+j*2, 62),
              (x-9, 22+j*2, 59)], 2.18, raw if j == 1 else steel, 7)
    for y in (-10, 2, 12):
        plate(132, y, 63.35, 16.4, 3.56, 3.39, iron, .7)
        plate(132, y, 64.92, 13.8, 1.06, 1.23, edge)
    plate(142, 12.67, 55.55, 5.19, 5.67, 4.8, iron, 1.2)
    plate(142, 13.1, 57.92, 3.39, 4.31, .54, raw)
    plate(142, 14.31, 58.3, 2.52, .74, .53, frost, mode=2)
    face_out('workshop')


def vane(side, fine):
    # Yaw the two radiator banks around the axis of the lock. This is a
    # rotation about the traffic lane, not about the centre of a vane.
    prior = set(shop.bm.verts)
    if not fine:
        # The lower box holds the headers. An open gap separates the
        # radiant blades from the backing plate, even at a grazing angle.
        plate(-88, 0, -142, 415, 83, 66, basalt, 11, 1.2)
        plate(-99, 0, -162, 390, 119.8, 39, slate, 9, 1.25, 1)
        rail((-295, side*51, -111), (112, side*51, -111), 21.5, raw, n=12)
        for j in range(3):
            x = -229+137*j
            plate(x, side*38, -120, 111, 45, 35, steel, 9, 1.5, 1)
            plate(x, side*47, -112, 91, 21, 21, fibre, 6)
            plate(x, side*47, -100, 77, 13, 5, iron, 3)
            plate(x, side*47, -97.65, 51, 4.8, 2.1, frost if j == 1 else lamp, mode=2)
            # Segmented, bevelled upper shield, overlapping by 3 metres
            # on the return side. Each tier has a shadow gap below it.
            if j < 2:
                u = x - 4
                plate(u, 0, -48, 123, 37.1, 87, iron, 7.1, 1.9)
                plate(u-8, side*12, -44, 96, 10, 63, slate, 4, 1.13)
                plate(u-7, side*17, -41, 81, 4.2, 45, grey, 1.4, .86, 1)
                plate(u, 0, -12, 107, 33, 45, steel, 5, 1.4, 1)
                plate(u-17, 0, 7.1, 58, 24, 10, tarnish, 3, .9)
                plate(u-8, 0, 11, 29, 19, 3, basalt, 2)
        # The exposed return at the end of a baffle.
        rail((-292, side*9, -71), (64, side*9, -71), 15, raw, n=9)
        rail((-294, side*7, -29), (42, side*7, -29), 18, steel, n=10)
        plate(39, 0, -47, 51, 34, 102, iron, 6, 1.24)
        plate(43, 0, -19, 33, 38, 48, grey, 2, 1, 1)
        plate(42, 1, -2, 37, 23, 21, shadow, 5)
        plate(33, 0, 8, 3.1, 17, 1.8, amber, mode=2)
        plate(48, 0, 8, 7.3, 17, 2.7, raw)
    else:
        for j in range(15):
            x = -279+j*26
            plate(x, side*60, -153, 13.4, 12, 37, iron, 2)
            plate(x, side*65, -159, 13.4, 2, 18, aluminium)
            plate(x, side*65.6, -155, 5, 1.2, 8, grey if j%4 else brass)
        for k in range(7):
            x = -270+49*k
            plate(x, side*28, -121, 9, 72, 17, slate, 4)
            plate(x, side*43, -121, 11.2, 45, 12, grey, 3)
            plate(x, side*55, -115, 7.4, 11.8, 7, iron)
        for j in range(2):
            x = -233+j*137
            for k in range(7):
                plate(x-20+k*4., 0, 12.57, 2, 19, 1.2, iron)
                plate(x+34, side*(k*3-9), 9.9, 17, 2, 2, edge)
            plate(x-7, side*18.25, -41, 71, 2, 6, iron)
            for k in range(6):
                plate(x-35+k*11, side*18.65, -41, 2.3, 1.65, 21.3, grey)
        for j in range(8):
            x = -22+j*5.3
            plate(x, 0, -47, 1.79, 37, 103, iron)
            plate(x, 0, 5.6, 1.34, 29, 3, aluminium)
    t = side*.054
    c, s = math.cos(t), math.sin(t)
    for vertex in shop.bm.verts:
        if vertex in prior:
            continue
        v = vertex.co
        y, r = v.y, 2251-v.z
        v.y, v.z = c*y+s*r, 2251-c*r+s*y


def carriage():
    # A pair of 592 m half shells support the narrow beacon spine.
    # The backs of the housings have an open centre for the optics.
    for s in signs:
        plate(-70, s*93, -237, 446, 94, 36, fibre, 6)
        web([(-295, s*46), (182, s*46), (182, s*102), (138, s*148),
             (-114, s*148), (-150, s*120), (-295, s*120)],
            -231, -67, slate, 1.4)
        plate(-58, s*79, -57, 467, 66, 30, shadow, 5)
        plate(-101, s*102, -196, 384, 99, 48, iron, 7, 1.15)
        # Wear shields and spars diverge toward the ends of a lock.
        web([(-295, s*48), (-177, s*48), (-139, s*86), (-163, s*107),
             (-295, s*107)], -52, -34, grey, 1.42, 1)
        web([(-166, s*49), (-28, s*49), (-28, s*93), (-117, s*93)],
            -52, -32.8, enamel, 1.38, 1)
        web([(-19, s*48), (91, s*48), (137, s*84), (118, s*109),
             (-19, s*109)], -52, -37.4, steel, 1.62, 1)
        plate(-213, s*81, -33, 68, 23, 5, fibre, 4)
        plate(-213, s*83, -31.42, 44, 11, 1.68, raw)
        plate(102, s*148, -165, 119, 25, 95, steel, 5, 1.25, 1)
        plate(98, s*159, -156, 81, 4.9, 61, basalt, 2)
        plate(77, s*154, -83, 143, 10, 39, iron, 4)
        for z in (-221, -194):
            rail((-254, s*153, z), (87, s*153, z), 16, raw, n=12)
        for x in (-246, -189, 83, 122):
            plate(x, s*146, -208, 29, 26, 67, grey, 6, .63)
        vane(s, False)

    # Directional beacon at each end, a smaller cluster behind a hood.
    plate(193, 0, -92, 164, 143, 66, slate, 21, 1.9)
    plate(192, 0, -58, 166, 178, 49, iron, 11, 1.9, 1)
    plate(251, 0, -77, 51, 175, 84, fibre, 11, 1.1)
    plate(263, 0, -80, 31, 143, 48, steel, 7, 1.5, 1)
    plate(279, 0, -79, 14, 97, 30, basalt, 2)
    for s in signs:
        plate(290, s*46, -79, 10.5, 10, 33, grey, 2, .94)
        plate(277, s*62, -81, 6.14, 7.7, 27, raw)
        plate(289, 0, -79+s*14, 11, 81, 5.5, tarnish, 1, .45)
    for j in range(3):
        plate(286, -27+j*27, -79, 4, 23, 18, ceramic, 1.9, mode=3)
    finish('carriage')


def balcony():
    # A continuous ladder, relief valves and a pressure deck behind
    # the fore lip. Running lights lead from the niche to the hatch.
    for s in signs:
        vane(s, True)
        plate(-211, s*80, -31.48, 49, 4.3, 1.68, steel)
        for j in range(9):
            x = -121+j*10
            plate(x, s*72, -32.37, 2.7, 34, 2.14, iron)
        for j in range(18):
            plate(-113+j*5, s*101, -37.2, 1.84, 8, 10, grey)
        for j in range(12):
            x = -278+j*27
            plate(x, s*154, -210, 4, 12, 58, iron)
            plate(x, s*159, -210, 5, 4.9, 31, slate)
        for j in range(4):
            y = 64+j*8
            plate(41, s*y, -36.14, 76, 4.23, 5.2, fibre)
            plate(42, s*y, -33.48, 50, 1.2, .78, aluminium)
        for j in range(7):
            x = 70.5+j*9.3
            plate(x, s*160, -155, 5.26, 3.62, 54, iron)
        # A man-sized light every fourth bay, and a kickrail.
        plate(92, s*153, -70, 134, 17, 2.97, basalt)
        for j in range(19):
            x = 37+j*6.23
            plate(x, s*155, -68.3, 5.16, 3.16, 1.84, steel)
            if j%4 != 1:
                plate(x, s*155, -67, 4.43, 1.32, 1.19, lamp if j%5 else frost, mode=2)
        plate(92, s*153, -66, 127, 2, 1.1, iron)
        plate(92, s*159, -64.3, 127, .29, .27, edge)
        for j in range(27):
            plate(31+j*4.7, s*159, -65.16, .29, .39, 2.14, steel)
        for x in (136, 148):
            rail((x, s*77, -35), (x, s*77, -31), 8.2, iron, n=9)
        for j in range(5):
            plate(290, s*(5+j*8), -79, 6.1, 1.23, 20, fibre)
        for j in range(6):
            x = 168+j*11
            plate(x, s*52, -32.15, 5.71, 47, 2.4, slate)
            plate(x, s*61, -31.38, 4.13, 14, .85, raw)
    # Narrow cable glands behind the yaw rack and an LED-lined return.
    # The projecting guide terminates in a blank cap at 591.5 m.
    for s in signs:
        for i in range(2):
            x = 14+15*i
            pipe([(x, s*77, -132), (x+10, s*127, -181),
                  (x+31, s*151, -189), (104, s*148, -189)], 4.8, raw, 8)
        for j in range(9):
            x = 188+j*9
            plate(x, s*87.3, -75, 3.83, 4.1, 48, iron)
            plate(x, s*89, -75, 2.93, .95, 17, grey)
        plate(142, s*64, -34.31, 25, 46, 5, shadow, 4)
        for j in range(3):
            plate(133+j*8, s*64, -32.28, 3.44, 32, 2.64, aluminium)
    finish('balcony')




def show():
    for i, ob in enumerate(shop.parts):
        x = (i%4-1.5)*630
        ob.location = (x, 0, 432*(2-i//4))
    for area in bpy.context.screen.areas:
        if area.type != 'VIEW_3D':
            continue
        v = area.spaces.active
        v.overlay.show_overlays = False
        v.shading.color_type = 'MATERIAL'
        v.shading.show_cavity = True
        v.shading.light = 'STUDIO'
        v.clip_end = 10000
        v.region_3d.view_rotation = Vector((.14, 1, -.18)).to_track_quat('-Z', 'Y')
        v.region_3d.view_distance = 2072
        v.region_3d.view_location = (0, 0, 0)
        v.region_3d.view_perspective = 'ORTHO'


if __name__ == '__main__':
    shield()
    gallery()
    bellows()
    brake()
    socket()
    pumps()
    platform()
    cable_rack()
    switches()
    deflector()
    yoke()
    beacon()
    shutters()
    bookend()
    workshop()
    carriage()
    balcony()
    if '--' in sys.argv:
        show()
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index('--')+1]).resolve()))
    shop.pack(shop.root/'web/media/linings.bin')
