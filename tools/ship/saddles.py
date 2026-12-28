"""Blender 5 --background --factory-startup --python tools/ship/saddles.py
Append -- saddles.blend for the source assembly. Metres, Y up until finish().
The casting families are original, independent of the route layout.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as m
from castings import (plate, pipe, web, rim, rail, signs, TAU, finish, gallery, steel,
                      basalt, iron, shadow, enamel, edge, aluminium, ceramic, oxide,
                      brass, hose, lamp, frost, amber)

# Low saturation on load-bearing metal. Reserve cut aluminium for the
# freshly turned bearing surface, zinc for the exposed maritime jacket.
charcoal, zinc, cut, oil, green = 0x393E41, 0xAAA89D, 0xBFC2BB, 0x302F29, 0x546663
salt, ochre, amber_grey = 0xD0D0C6, 0xB18A53, 0x887A62


def post(x, y, z, d, span, colour, sides=8):
    rail((x, y, z-.1), (x, y, z+span), d, colour, n=sides)


def bracket():
    # Slotted cheek strap. The actual pivot floats inside the keeper
    # instead of sitting on the face of a coloured disk.
    outline = [(-24, 4), (-18, 8), (-9, 8), (-4, 12), (4, 12),
               (11, 7), (19, 7), (24, 3), (24, -3), (15, -4),
               (4, -14), (-5, -14), (-16, -4), (-24, -3)]
    web(outline, -2.7, 1.12, iron, .34)
    for s in signs:
        a = [(s*x, y) for x, y in [(5, 11), (11, 6.3), (19, 6.3),
             (23.8, 3), (23, -3), (14, -3), (5, -12), (8.3, -4), (8.3, 3.7)]]
        web(a, -.2, 1.65, zinc, .33)
        for j in range(3):
            post(s*(12.5+j*3.44), 2.76, 1.5, 1.17, .49, basalt, 6)
            post(s*(12.5+j*3.44), -.94, 1.5, 1.14, .38, cut, 6)
        plate(s*25, 7.1, -1.1, 29, .71, 2, steel, .2)
        plate(s*38, 1.5, -1, 9, 5.8, 2.7, shadow, .56)
        plate(s*38, .9, .31, 7.2, 3.1, .71, steel, .63)
        for k in range(4):
            plate(s*(35.12+1.84*k), .86, .84, .71, 2.48, .41, iron)
        pipe([(s*5, -6.6, 1.3), (s*8, -6.6, 1.7), (s*13, -2.4, 1.91),
              (s*29, -2.4, 1.91), (s*35, 2, 1.2), (s*35, 3, -1.6)], .69, amber_grey, 6)
        pipe([(s*16, 5, 1.35), (s*27, 5, 1.45), (s*35, 3.9, 1.21),
              (s*44, 3.9, 1.21), (s*51, 3.9, -2.1)], .41, charcoal, 6)
        for k in [21, 27, 46]:
            plate(s*k, 4.93, .49, 1.13, 2, 3.09, steel)
    post(0, 0, .84, 18.91, 1.08, shadow, 24)
    rim(0, 0, 1.86, 9.78, 1.11, 1.38, steel, 24)
    rim(0, 0, 2.42, 8.95, .37, .47, cut, 24)
    rim(0, 0, 2.33, 7.36, 1.09, 1.38, oil, 24)
    rim(0, 0, 2.81, 7.04, .35, .37, aluminium, 24)
    post(0, 0, 1.34, 10.44, 1.39, iron, 16)
    plate(0, 0, 2.76, 6.04, 8, .59, zinc, 1.06, .17)
    plate(0, -.41, 3.09, 5.74, 2.44, .26, ochre, .13)
    for k in range(12):
        a = k*TAU/12
        post(8.04*math.cos(a), 8.04*math.sin(a), 1.84, .79, .761, cut, 6)
    plate(0, -9.4, 2, 15.9, 1.61, 2.63, charcoal, .48, .13)
    for k in signs:
        plate(k*4, -9.54, 3.38, 2.45, .364, .18, lamp, mode=2)
    gallery(-4, 9.84, 1.37, 57, 4.6)
    finish('strap')


def shield():
    # The mould turns around two faces of a caisson. Both wings are
    # measured from the outside corner so the kit rotates without mirroring.
    # Positive X and Z end at 0. The head is at +165, skirt at -165.
    for side in (0, 1):
        start = len(m.bm.verts)
        # Thin overlapping armour, falling away to a recessed lift track.
        for i, (bottom, top, lip) in enumerate([(7, 122, -6), (-126, -8, -5.2)]):
            x1 = -68 if i == 0 else -71
            web([(x1, top-6), (-54, top), (-19, top), (-12, top-11),
                 (-13, bottom+22), (-27, bottom), (-53, bottom),
                 (x1, bottom+18)], -23, lip-2, charcoal, .94)
            for j, (a, w, colour) in enumerate([(-32, 20, enamel), (-48, 10, zinc), (-57, 6, iron)]):
                u, v = bottom+7*j+4, top-2-j
                web([(a-w*.5, u+6), (a-w*.5+5, u), (a+w*.5, u+3), (a+w*.5, v-5),
                     (a+w*.5-3, v), (a-w*.5, v)], -16, lip-.66*j, colour, .48)
                if j < 2:
                    for k in range(3):
                        y = u+(v-u)*(.25+.236*k)
                        plate(a, y, lip-.52*j, w, .37, .29, oil)
                        for t in signs:
                            post(a+t*(w*.5-1.533), y-1.26, lip-.66*j, .67, .19, aluminium, 6)
            plate(-31, top-14, lip+.02, 14.1, 6.1, 1.4, charcoal, 1.31, .32)
            for q in range(4):
                plate(-35.5+q*2.89, top-14, lip+.751, 1.36, 5.11, .41, steel)
            plate(-45, bottom+22, lip+.5, 5.71, 12.92, 2.83, iron, .91)
            plate(-45, bottom+23, lip+1.91, 4.36, 6.19, .47, ochre)
        # Recessed utilities and cable combs between the jackets.
        for k, (x, rad, tone) in enumerate([(-63, 2.1, oxide), (-67.4, 1.39, aluminium),
                                             (-70.9, .83, iron), (-74, .71, hose)]):
            pipe([(x-3, -148, -18), (x, -142, -5), (x, 106, -4.2),
                  (x+3, 111, -6), (x+3, 124, -16)], rad*2, tone, 8)
            for y in [-76, -27, 61, 84]:
                rail((x, y-1.2, -4.51), (x, y+1.2, -4.51), rad*2.53, charcoal, n=8)
        for y in (-111, -84, -21, 12, 55, 99):
            plate(-69, y, -6.5, 21, 3.77, 10.67, steel, .92, .3)
            plate(-69, y, -1, 13.18, .74, .71, iron)
            post(-77, y, -1.4, 1.73, .641, cut, 6)
        # Wind breaks, high inspection walkway, valve deck, and a small
        # personnel carriage offset between the two corners.
        for y in (131, -2, -136):
            plate(-44, y, -14.3, 73, 11.73, 19, basalt, 3.12, .791)
            plate(-44, y+4.61, -9, 69.8, 3.9, 9.54, steel, 1.3, .26)
            gallery(-48, y-.19, -2.02, 56, 4.89)
            for p in [-69, -41, -24]:
                plate(p, y-1.59, -4.91, 7.7, 2.58, 2.87, oil, .34)
                plate(p, y-1.56, -3.46, 5.31, .716, .41, frost if p == -69 else lamp, mode=2)
        y = -56 if side else 64
        plate(-65, y, -6.14, 17.2, 22, 10.21, basalt, 3.09, .681)
        plate(-65, y+2, -3.36, 15, 11.7, 4.79, steel, 1.21)
        plate(-65, y+4, -1.03, 14.97, 4.143, .918, shadow, .996)
        plate(-65, y+4, -.51, 11.23, 1.97, .26, lamp, mode=2)
        for x in [-68, -65, -62]:
            plate(x, y+3.91, -.41, .48, 2.28, .4, iron)
        if side:
            m.bm.verts.ensure_lookup_table()
            # Rotate the second wing to +X. Keep face windings intact.
            for n in range(start,len(m.bm.verts)):
                v = m.bm.verts[n]
                x, y, z = v.co
                v.co = (z, y, -85-x)
    # The diagonal corner rib, casting a second shadow on the bevel.
    for k in range(4):
        y = (k-1.5)*78
        for s in signs:
            x = -11.4+4.3*s
            z = -11.4-4.3*s
            rail((x, y-38, z), (x, y+38, z), 8.52, zinc if k == 2 else aluminium, n=8)
            rail((x, y+18, z), (x, y+26, z), 9.63, iron, n=8)
        plate(-11.58, y+37.5, -11.58, 19, 4.8, 19, iron, 1.2, .63)
    for k in signs:
        rail((-17, 139*k, -9), (-9, 158*k, -13), 4, charcoal, n=6)
    finish('ferrule')

def ram():
    # Radial arrestor. Through cut in each cheek plate, a long piston in
    # the gap, exposed cable loops and a two-deck service bunker below.
    # Origin: collar centre height on the .979 radius. Local X is the arc.
    for s in signs:
        def face(points, a, b, c, r=.55):
            web([(x*s,y) for x,y in points], a, b, c, r)
        face([(14, 124), (23, 144), (48, 144), (59, 126), (55, 53),
              (47, 33), (53, -14), (35, -25), (13, -16)],
             -27, 3.4, basalt, 1.18)
        face([(19, 119), (29, 137), (39, 137), (29, 112), (29, 53), (41, 23),
              (38, 11), (25, 27), (19, 69)], -5, 8.6, enamel, .92)
        face([(46, 132), (55, 128), (52, 48), (37, 29), (32, 44), (42, 63)],
             1.8, 7.69, zinc, .6)
        face([(30, 113), (42, 123), (39, 65), (34, 58), (30, 63)], 3.1, 4.2, shadow)
        for i in range(12):
            plate(s*35.32, 63+i*3.881, 5, 8.3, 1.631, 2.25, steel)
        face([(13, 8), (25, 17), (50, 12), (57, 5), (49, -14), (44, -20), (16, -22)],
             1.17, 6.23, iron)
        for y in (47, 101, 123):
            plate(s*23, y, 9.43, 11.8, 4, 3.1, iron, .71)
            post(s*23,y,10.29,2,1.34,cut,6)
        for i in [0, 1, 2]:
            x = (61.1+i*3.8)*s
            pipe([(x+s*6, -33, -14), (x+s*6, 12, -11), (x, 31, 1),
                  (x, 113, 1), (x-7*s, 122, 1), (x-12*s, 137, -14)],
                 [3.7, 2.48, 1.61][i], [aluminium, brass, charcoal][i])
        for y in [36, 88, 108]:
            plate(s*64, y, -3.7, 19, 5.49, 15, iron, 1.3)
            post(s*59, y, 3.8, 2.49, 1.36, zinc, 6)
        for i in range(2):
            x = s*(7.1+i*4)
            pipe([(x, -14, -19), (x, 36, 8.75), (x, 110, 8.75),
                  (x, 119, 3), (x, 129, -11)], 2.74, [zinc, steel][i],8)
        plate(s*45, -7.5, 6.83, 17, 13.17, 3.28, steel, 1.71, .61)
        plate(s*45, -6, 8.51, 14, 5, 1.13, charcoal, .84)
        for i in [-1,0,1]:
            plate(s*(45+i*3.8), -5.7, 9.24, 3.26, 1.93, .5, lamp, mode=2)
        for i in range(4):
            plate(s*45, 25+i*3, 4, 24, 1.7, 3, iron)
    # Thermal bellows, interrupted by three wide retaining bands.
    rail((0,-19,1.67),(0,126,1.67), 11.3, basalt, n=12)
    for k in range(19):
        y = 22 + k*4.37
        rail((0,y,1.67), (0,y+2.46,1.67), 13.1, steel if k%3==2 else iron, n=12)
    for y in [19, 52, 109]:
        plate(0, y, 7, 39, 8, 7, charcoal, 2, .35)
        plate(0, y+.89, 10.7, 28, 3.87, 1.1, aluminium, .77)
        for s in signs:
            post(s*17, y, 10.36, 2.47, 1.47, enamel, 6)
    plate(0, -6, .3, 53, 26.41, 18, shadow, 4)
    plate(0, -4, 9.3, 44, 18, 3.1, charcoal, 3.62)
    plate(0, -4, 10.87, 39, 6, 1.71, iron, 2.1)
    for k in range(8):
        plate(-16.1+4.6*k, -3.1, 11.87, 3.8, 1.7, .54, frost, mode=2)
    gallery(0,-16.7,11.08,70,5)
    gallery(0,129,5.89,87,5.18)
    for i in [-2,0,2]:
        plate(i*14,136,1.37,17,9,5.91,iron,2)
        for k in [-1,1]:
            plate(i*14+3.29*k,135,4.72,4.7,3.87,1.39,basalt)
    finish('arrestor')


def inspection():
    # Access reaches the back of the stencil from both ends. An external
    # hoist hangs from two trolleys, clear of the public flight volume.
    # The walk is +0.0 m;  the outside of the letters is at Z=-3.37 m.
    # Keep the staff doors, railings and escape lighting at person scale.
    plate(0, -.41, -3.13, 203.6, .82, 5.72, iron, .19)
    plate(0, -.69, -.39, 203.2, .57, .4, steel, .12)
    plate(0, -.155, -.31, 202.6, .31, .31, ochre)
    for y in (.54, 1.13):
        plate(0, y, -.29, 202.2, .084, .082, brass)
    for k in range(-36, 37):
        x = k*2.8
        plate(x, .56, -.29, .086, 1.145, .094, brass)
        if k % 4 == 0:
            plate(x, -.34, -.34, .25, .91, .41, charcoal)
            plate(x, .013, -2.97, .32, .024, 4.9, basalt)
            rail((x, -.79, -.9), (x, -5.64, -5.51), .385, steel)
            plate(x, -1.619, -1.98, .49, .55, 1.92, iron)
        if k % 2 == 0:
            plate(x, -.822, -.395, .12, .142, .561, edge)
    for k in range(-8, 9):
        x = k*11.2 + 1.529
        plate(x, .31, -1.01, 1.59, .63, .76, iron, .12)
        plate(x, .63, -.97, 1.46, .059, .56, frost, mode=2)
        plate(x, -.98, -.87, 2.93, .38, 1.13, basalt, .056)
        if k not in [-6, -3, 4, 5]:
            plate(x, -1.03, -.261, 2.15, .171, .15, lamp, mode=2)
    for k in range(3):
        z = -1.33 - .581*k
        rail((-98, -1.17, z), (98, -1.17, z), .264 if k else .42, [zinc, oil, brass][k], n=8)

    # The two pressure lobbies have 2.3 m doors, bump rails, a look-out
    # slit, door controls, a vent stack and a small emergency light.
    for s in signs:
        x = 83*s
        plate(x, 2.32, -4.82, 17.28, 4.64, 3.49, basalt, .39, .07)
        plate(x, 2.21, -3.02, 16.69, 4.15, .426, steel, .39)
        plate(x, 2.25, -2.771, 16.19, 3.67, .27, charcoal, .287)
        plate(x, 3.94, -2.59, 17.08, .43, .84, enamel)
        plate(x, 4.391, -3.69, 17.91, .41, 3.9, zinc)
        plate(x, 3.599, -2.341, 4.21, .19, .386, lamp, mode=2)
        plate(x, 1.43, -2.61, 3.04, 2.86, .39, aluminium, .32)
        plate(x, 1.32, -2.379, 2.511, 2.64, .22, shadow, .28)
        for hand in signs:
            q = x + hand*.532
            plate(q, 1.154, -2.225, 1., 2.302, .158, oxide, .126)
            plate(q, 1.638, -2.13, .654, .507, .093, shadow, .084)
            plate(q, 1.627, -2.069, .59, .395, .051, lamp, mode=2)
            for yy in [.51, .763]:
                plate(q, yy, -2.123, .76, .128, .093, charcoal)
            plate(q - hand*.354, 1.13, -2.081, .082, .219, .112, ceramic)
        plate(x + 2, 1.68, -2.399, .511, .94, .699, oil, .07)
        plate(x + 2, 1.86, -2.027, .347, .338, .079, frost, mode=2)
        plate(x - 4.9, 2.11, -2.582, 5., 1.97, .62, shadow, .275)
        for i in range(4):
            plate(x - 6.65 + i*1.13, 2.11, -2.231, .995, 1.193, .238,
                  lamp if i != 1 else amber_grey, .137, mode=2 if i != 1 else 0)
        for i in range(7):
            plate(x + 5.33, .993+i*.381, -2.303, 4., .227, .892, steel)
        plate(x, 5.137, -4.459, 12.71, 1.288, 2.45, iron, .291)
        plate(x, 5.684, -4.326, 13.18, .28, 2.91, steel)
        for u in signs:
            pipe([(x+7.7*u, .26, -2.4), (x+7.7*u, 4.83, -2.4),
                  (x+7.7*u, 5.3, -2.9), (x+7.7*u, 5.3, -5.53)], .23, zinc)
    # Alighting points for the suspended cradle.
    for s in signs:
        x = 72.31*s
        plate(x, 122.75, -3.65, 6.11, 2.01, 5.38, iron, .21)
        plate(x, 121.52, -2.19, 4.51, .93, 3.72, brass, .36)
        for k in signs:
            x0 = x+1.618*k
            rail((x0, 121.14, -.86), (x0, 4.9, -.86), .086, oil, n=5)
            plate(x0, 4.681, -.86, .219, 1.02, .32, charcoal)
            plate(x0, 2.26, -.86, .159, 4.52, .18, steel)
            plate(x0, 119.31, -.83, .493, 2.198, .587, brass)
        plate(x, 3.8, -1.25, 4.16, 1.421, 1.24, iron, .22)
        for j in range(9):
            rail((x-1.58+j*.36, 3.32, -.461), (x-1.3+j*.36, 4.269, -.46), .21,
                 brass if (j%2) else charcoal)
    finish('walk')


def cradle():
    # The two falls pass through the return sheaves. Translate only the
    # carrier and gear in scene space, leaving the pilot wires in place.
    plate(0, .15, -1.94, 5.61, .309, 2.829, brass, .128)
    plate(0, -.049, -1.97, 5.01, .248, 2.674, charcoal)
    for k in range(6):
        plate(-2+k*.8, .21, -1.891, .106, .21, 2.462, iron)
    for y in (.52, 1.3):
        plate(0, y, -.589, 5.5, .097, .098, ochre)
        for s in signs:
            plate(s*2.68, y, -1.985, .097, .098, 2.812, ochre)
    for k in range(-3,4):
        plate(.89*k,.69,-.58,.106,1.297,.114,brass)
    for s in signs:
        x=1.618*s
        plate(x, 1.055, -1.067, .85, 1.561, .71, iron, .295)
        plate(x, 1.72, -1.09, 1.06, .31, .79, brass)
        plate(x, .79, -.716, .7, .89, .19, brass, .18)
        rim(x, 1.35, -.589, .461, .281, .165, zinc, 16)
        post(x, 1.35, -.449, .412, .266, charcoal)
        plate(x, 2.076, -1.03, .22, .469, .37, steel, .091)
        plate(s*2.718, .745, -2.927, .104, 1.41, .106, brass)
        plate(s*1.924, -.153, -.81, .61, .156, .39, lamp, mode=2)
    plate(-2, .69,-2.21,1.11,.85,.681,basalt,.126)
    plate(-2,1.215,-2.236,1.213,.36,.716,zinc,.052)
    plate(.51,.7,-1.941,.731,.8,.564,steel,.045)
    plate(.51,1.16,-1.941,.581,.107,.609,brass)
    pipe([(-2.671,1.26,-2.61),(-2.671,2.46,-2.61),(-2.671,2.68,-2.819),(-2.671,2.68,-3.073)],.117,iron)
    plate(-2.671,2.669,-3.093,.627,.253,.481,zinc,.053)
    plate(-2.671,2.495,-3.15,.521,.097,.421,lamp,mode=2)
    finish('cradle')


def crown_run():
    # A thirty-degree maintenance sector, drawn face up. The radial
    # drains on both sides of the piston are deliberately left open.
    web([(-9, -61), (-22, -97), (-38, -204), (-35, -253), (-27, -265),
         (25, -265), (38, -253), (38, -204), (22, -97), (9, -61)], -1.81, .87, charcoal, .32)
    web([(-11, -66), (-18, -132), (-9, -151), (9, -151),
         (18, -132), (11, -66)], .63, 2.13, zinc, .47)
    web([(-15, -82), (-8, -98), (8, -98), (15, -82),
         (12, -62), (8, -56), (-8, -56), (-12, -62)], .71, 4.83, enamel, .617)
    post(0, -79, 4.81, 18.35, .36, charcoal, 18)
    rim(0, -79, 5.18, 8.25, .63, .748, brass, 24)
    post(0, -79, 5.02, 11.25, .28, iron, 18)
    post(0, -79, 5.21, 7.25, .37, steel, 8)
    for s in signs:
        web([(s*x, -y) for x,y in [(9,102),(20,109),(35,195),(30,203),(20,193)]],
            .76, 3.13, aluminium, .449)
        web([(s*x, -y) for x,y in [(19,202),(33,206),(32,252),
              (17,263),(16,243)]], .73, 2.64, zinc, .39)
        # Paired tracks with expansion joints, running in the trough.
        for j in range(3):
            rail((s*(5+4*j), -96, 2.1), (s*(5+4*j), -248, 2.3), 2.65,
                 (iron, cut, oil)[j], n=8)
        for k in range(7):
            plate(9*s, -112-19*k, 3.1, 13, 2.12, 2.02, steel, .41)
        rail((s*16, -117, 3.14),(s*29.8,-190,3.14),1.08,oil,n=6)
        rail((s*17, -134, 3.19),(s*27.2,-188,3.19),.71,brass,n=6)
        plate(25.3*s, -228, 2.41, 9.6, 31, 2.01, shadow, 2.)
        for k in range(10):
            plate(25.3*s, -216-2.65*k, 3.7, 8, 1.38, 1.48, steel, .21)
        for j in range(4):
            x=(20.7+3.25*j)*s
            plate(x,-248,3.1,2.43,4.13,1.53,ochre if j<3 else oxide, .31)
        # Isolated cable trays in the space between the main rams.
        plate(45.7*s,-228,.89, 10.7, 67., 3.49, steel, 1.74)
        for k in range(4):
            plate(45.7*s,-202-16*k, 3, 10.984, 12., 1.02, [iron, charcoal, zinc, iron][k], .84)
        for j in range(14):
            plate(45.7*s,-226-j*1.621, 3.71, 8.47, .43, .41, iron)
        for j in range(3):
            plate(44*s, -206-2.69*j, 3.706, 5.13, 1.172, .598, frost if j!=1 else steel, mode=2 if j!=1 else 0)
        # Service tube on stanchions. Leave its shadow visible in the gap.
        pipe([(21*s,-173,2.1),(31*s,-174,2.6),(39*s,-184,2.6),
              (39*s,-247,2.21),(40*s,-257,1.63),(43*s,-260,.43)],1.63,oxide if s>0 else iron)
        for k in range(5):
            plate(39*s,-192-k*13.1,2.2,3.99,1.23,3.09,zinc)
    plate(0,-169,1.33,5.,132.,2.84,shadow)
    for k in range(11):
        plate(0,-129-8.3*k,2.85,4.72,6.43,.517,steel if k%3 else oxide,.82)
    plate(0,-245.,2.76,34.31,27.,3.47,iron,2.42,.24)
    for x in (-12,-8.4,8.4,12):
        plate(x,-246.,4.412,2.9,19.12,1.361,steel,.38)
    plate(0,-245.,4.693,10.,22.,1.27,ceramic,1.39)
    plate(0,-244.,5.39,3.171,14.,.32,oil,.61)
    # A separated hydraulic service rail. The leeward catwalk is
    # perforated, with the return lines visible below the handrail.
    for s in signs:
        for k in range(3):
            post(s*(5+k*2.671),-114.,3.17,1.48,1.617,oil if k==0 else zinc,8)
        for j in range(5):
            t=math.pi * (.12 + .19*j)
            post(s*(9.56*math.cos(t)),-79+9.56*math.sin(t),4.74,.807,.497,iron,6)
        pipe([(s*8,-69,4.79),(s*12,-63,4.9),(s*13.6,-60,4.49),
              (s*13.71,-59.61,1.71)], .516, basalt,6)
        plate(s*51,-222,2.575,1.03,46.,1.02,iron)
        for x in (50,52.7):
            rail((s*x,-200,4.32),(s*x,-240,4.32),.107,brass)
            for i in range(11):
                rail((s*x,-200-4*i,2.81),(s*x,-200-4*i,4.432),.14,steel)
        for j in range(18):
            plate(s*51,-201-j*2.18,2.971,3.81,1.827,.41,oil if j%3 else iron)
        post(s*43,-189,1.117,4.519,2.491,iron)
        post(s*43,-189,3.461,4.021,.861,aluminium,12)
        post(s*43,-189,4.25,2.732,.884,amber,12)
        pipe([(s*43,-185,1.),(s*43,-185,4.199),(s*43,-186.4,4.79),(s*43,-188,4.79)],
             .15,basalt,6)
    finish('bearing')


def collet():
    # Sectional jaws, teeth and return collars grip the main tether.
    # The negative Z face seats against the pressure head of the tower.
    for z,r,h,w,col in [(-12,54,32,5.8,iron),(8,55.5,16,4.6,basalt),
                        (-24,56,2.6,4,zinc),(-25.8,55,.97,4,oil),
                        (16,58.4,7,7.1,steel),(13,60,1.32,6.3,aluminium),
                        (20,59,1.81,6.3,charcoal),(25,57.5,9.8,5.5,steel),
                        (30,59.1,1.91,6.4,ceramic)]:
        rim(0,0,z,r,h,w,col,n=48)
    for k in range(16):
        a=TAU*k/16
        turn=math.cos(a)
        across=math.sin(a)
        def point(x,y,z):
            return (turn*x-across*y, across*x+turn*y, z)
        def jaw(row,z0,z1,col,bv=0):
            web([point(x,y,0)[:2] for x,y in row],z0,z1,col,bv)
        jaw([(-9,50),(-9,56),(-6,60.71),(6,60.71),(9,56),(9,50)],
            -17,11, zinc if k%4 else ochre,.53)
        jaw([(-4.81,60),(-3.79,61.48),(3.79,61.48),(4.81,60)],-13.,11.,charcoal)
        for s in signs:
            rail(point(s*2.61,60.27,-14),point(s*2.61,60.27,9),2.26,cut,n=8)
            post(*point(s*4.83,55.63,29.6),2.8,2.53,iron,8)
        rail(point(-4.2,60.71,6),point(4.2,60.71,6),2.58,iron,2.2)
        rim(0,0,24.,58.3,1.613,1.183,amber if k%4 else frost,n=5,mode=2,start=a+.032,arc=.299)
        rim(0,0,-20.3,57.9,3.69,4.18,basalt,n=5,start=a+.04,arc=.313)
        # Exposed lines and pressure pads. The guides are a second,
        # smaller scale on the large dark jaws.
        for s in signs:
            x=5.21*s
            for z in [-6.,7.6]:
                rail(point(x,60.17,z),point(x,61.67,z),1.12,iron,n=6)
                rail(point(x,61.61,z),point(x,61.89,z),.712,aluminium,n=6)
            rail(point(s*1.78,61.67,-10),point(s*1.78,61.67,3),.593,aluminium,n=6)
            pipe([point(s*6.72,59.1,-11.81),point(s*6.72,59.85,-10.36),
                  point(s*6.72,59.85,3.09),point(s*6.72,58.06,4.91)],
                 .68,brass if k%3 else oxide,6)
            for z in [-4.39, 2.49]:
                rail(point(s*6.53,58.1,z),point(s*6.53,60.62,z),1.26,steel)
        jaw([(-3.71,60),(-3.71,61.8),(3.71,61.8),(3.71,60)],-12.58,-8.49,iron,.221)
        for t in range(4):
            x=-2.04+t*1.369
            rail(point(x,61.82,-12),point(x,61.82,-9.61),.681,
                 lamp if t==1 else aluminium, .44, mode=2 if t==1 else 0)
        rail(point(-4.2,61.68,-7.36),point(4.2,61.68,-7.36),.83,steel,.961)
        # Walkway under the status ribbon, with independent posts.
        rim(0,0,18.06,61.67,1.2,4.53,iron,n=5,start=a,arc=.39155)
        for j in range(6):
            angle=a+j*.066
            post(math.cos(angle)*61.21,math.sin(angle)*61.21,18.32,.114,1.86,steel,6)
        rim(0,0,20.121,61.29,.147,.157,brass,n=5,start=a,arc=.39155)
    finish('collet')


def display():
    # Exploded layout only, retain each block's local pivot on disk.
    for ob, x, z in zip(m.parts, (-271, 26, 283, -161, -13, 147, 278), (0, 0, -75, 61, 61, 174, 137)):
        ob.location = (x, 0, z)
        if ob.name == 'cradle':
            ob.scale=(7,7,7)
    for area in bpy.context.screen.areas:
        if area.type != 'VIEW_3D':
            continue
        v=area.spaces.active
        v.shading.color_type='MATERIAL'
        v.shading.show_cavity=True
        v.shading.light='STUDIO'
        v.clip_end=10000
        v.region_3d.view_rotation=Vector((-.39,1,-.22)).to_track_quat('-Z','Y')
        v.region_3d.view_distance=695
        v.region_3d.view_location=(-22,0,0)
        v.region_3d.view_perspective='ORTHO'


if __name__ == '__main__':
    bracket()
    shield()
    ram()
    inspection()
    cradle()
    crown_run()
    collet()
    if '--' in sys.argv:
        display()
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index('--')+1]).resolve()))
    m.pack(m.root/'web/media/saddles.bin')
