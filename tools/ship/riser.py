"""Transfer stations, compression shores and rack lifts for A-01.

blender -b --factory-startup -P tools/ship/riser.py -- web/media/riser.bin [riser.blend]
lightwell web/media/riser.bin landing web/media/riserlight.bin 192

One linked 100 m storey in the frame of a fin. X along the wide face,
Y vertical, Z out from the 54.55 m web. The landing deck is 33.32 m
below the storey datum. Keep the whole central carriageway open.
"""
import math
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as stock
from castings import (aluminium, amber, basalt, brass, edge, finish,
                      frost, iron, lamp, orange, oxide, pipe, plate,
                      rail, rim, shadow, signs, steel)

slate, blue, glass, old = 0x303946, 0x526674, 0x466485, 0xA59C85
yellow, red, dark = 0xC99148, 0x982F19, 0x242A2C


def bolt(x, y, z, size, paint=aluminium):
    rail((x, y, z - size * .26), (x, y, z + size * .25), size, paint, n=6)


def strip(x, y, z, w, tint, far=False, h=.376):
    plate(x, y, z, w + h * .8, h * 2.12, h * 1.71, iron)
    plate(x, y, z + h * .88, w, h, h * .46, tint, mode=3 if tint == amber else 2)
    if not far:
        plate(x, y + h * .85, z + h * 1.03, w + .51, .142, .483, steel)
        for i in range(1, int(w / 1.52)):
            u = x + w * (i / int(w / 1.52) - .5)
            plate(u, y, z + h * 1.18, .074, h * 1.46, .089, basalt)


def shoulder(s, far):
    # A box girder in compression between two forked shoes. The
    # projecting flanges have slips and splices at the lifting points.
    ax, ay, bx, by = 16.5, -18.04, 57.13, 32.93
    length = math.hypot(bx-ax, by-ay)
    nx, ny = (by-ay) / length, -(bx-ax) / length

    def pos(t, a=0, z=4.65):
        return s * (ax + (bx-ax)*t + nx*a), ay + (by-ay)*t + ny*a, z

    rail(pos(0, 0, 2.039), pos(1, 0, 2.039), 8.612, basalt, 5.1)
    rail(pos(.026, 0, 4.26), pos(.976, 0, 4.26), 7.32, slate, 1.55)
    for sign in signs:
        rail(pos(.013, 4.34*sign, 3.23), pos(.986, 4.34*sign, 3.23), 1.02, steel, 5.672)
    for t in (0, 1):
        x, y, _ = pos(t)
        plate(x, y, 2.793, 16.12, 15.87, 7.362, steel, 2.486)
        plate(x, y, 6.098, 13.513, 12.511, 1.97, old if t else oxide, 2.136)
        if far:
            rail((x, y, 6.56), (x, y, 7.435), 10.071, shadow, n=12)
            rail((x, y, 7.25), (x, y, 7.71), 6.539, steel, n=10)
        else:
            rim(x, y, 7.09, 5.118, .891, .687, iron, 24)
            rail((x, y, 6.45), (x, y, 7.32), 8.13, slate, n=20)
            rim(x, y, 7.34, 3.235, .33, .327, aluminium, 20)
            rail((x, y, 7.18), (x, y, 7.71), 5.578, steel, n=16)
            for j in range(10):
                a = math.tau * j / 10
                bolt(x + 4.74 * math.cos(a), y + 4.74 * math.sin(a), 7.61, .52)
            for k in signs:
                plate(x + k * 7.09, y, 6.111, .859, 9.141, 1.019, basalt, .35)
                for v in (-1, 0, 1):
                    bolt(x + k * 7.067, y + 3.359*v, 6.702, .689)
    if far:
        for j in signs:
            t = .5 + j*.179
            rail(pos(t-.032, 0, 5.65), pos(t+.032, 0, 5.65), 9.86, old, 1.012)
        rail((s*17.332,-1.654,2.82), (s*38.219,33.17,2.82), 3.591, steel, 3.243)
        plate(s*17.3, -1.704, 2.672, 6.342, 6.107, 6.84, slate)
        plate(s*38.12, 31.951, 2.772, 7.99, 6.749, 7.15, iron)
        return
    for k in signs:
        rail(pos(.135, k * 3.36, 5.12), pos(.864, k * 3.36, 5.12), .493, old, n=6)
        rail(pos(.126, k * 4.82, 5.43), pos(.875, k * 4.82, 5.43), .524, iron, 1.422)
    for i in range(6):
        t = .138 + i * .121
        rail(pos(t, 0, 5.096), pos(t + .116, 0, 5.096), 5.894, blue if i % 3 else iron, .249)
        rail(pos(t, -2.89, 5.204), pos(t + .115, 2.89, 5.204), .683, steel, .65)
    for j in (-1, 1):
        t = .5 + j*.179
        rail(pos(t-.032, 0, 5.65), pos(t+.032, 0, 5.65), 9.86, old, 1.012)
        for a in (-3.85, -1.181, 1.181, 3.85):
            for v in signs:
                bolt(*pos(t + v*.017, a, 6.273), .593)
    # Hydraulic tie on a separate plane above the diagonal. The polished
    # rod is inserted into a manifold instead of ending at the brace.
    start = (s * 17.332, -1.654, 2.82)
    end = (s * 38.219, 33.17, 2.82)
    def at(t):
        return tuple(x + (y-x)*t for x, y in zip(start, end))

    rail(at(0), at(1), 2.44, aluminium, n=12)
    rail(at(.41), at(1), 3.861, yellow if s == 1 else steel, n=12)
    for v in (.42, .51, .84, .925):
        rail(at(v-.011), at(v+.013), 4.72, iron, n=12)
    plate(s*17.3, -1.704, 2.672, 6.342, 6.107, 6.84, slate, 1.127)
    plate(s*38.12, 31.951, 2.772, 7.99, 6.749, 7.15, iron, 1.292)
    for x, y in [(s*17.3, -1.9), (s*38.12, 31.67)]:
        bolt(x, y, 6.327, 2.926, steel)


def landing(s, far):
    # Fire door at the vertical guide. A run of two-storey switch rooms
    # joins the door to the insulated mains. Open railings make the
    # depth at the outside edge visible even at grazing incidence.
    plate(s*34.106, -30.411, 1.086, 54.134, 15.933, 4.653, basalt)
    plate(s*38.96, -30.95, 3.305, 33.848, 5.942, .516, glass, mode=1)
    plate(s*15.81, -30.03, 3.202, 11.56, 7.02, .933, iron)
    plate(s*34.461, -33.81, 3.898, 55.551, .985, 7.177, steel)
    plate(s*35.134, -24.42, 4.451, 55.29, 2.114, 5.397, steel)
    plate(s*36.74, -38.632, 2.003, 59.146, 5.911, 4.317, slate)
    strip(s*15.31, -25.97, 4.76, 8.274, lamp, far, .58)
    for j in range(3):
        strip(s*(26.233+11.96*j), -25.748, 4.768, 7.088, frost, far, .47)
    if far:
        plate(s*33.9, -31.91, 7.073, 53.354, .243, .261, brass)
        for j in range(4):
            plate(s*(22.23+j*11.136), -29.573, 4.523, .87, 8.326, 2.271, iron)
        for j in range(3):
            plate(s*36.74, -39.919+j*1.307, 4.432, 51.39, .656, 1.041, iron)
        return
    for i in range(13):
        x = s * (22.232 + 2.784*i)
        plate(x, -30.256, 3.659, .239, 6.117, .496, steel)
        if i % 4 == 0:
            plate(x, -29.573, 4.523, .87, 8.326, 2.271, iron)
            plate(x, -25.784, 5.962, .78, .692, 2.102, aluminium)
    plate(s*38.96, -29.442, 3.756, 33.989, .237, .475, old)
    plate(s*38.96, -32.56, 3.806, 33.989, 1.162, .761, blue)
    for k in signs:
        plate(s*(15.79 + k*2.003), -30.52, 3.651, 3.962, 5.873, .562, blue, .209)
        plate(s*(15.79 + k*2.003), -29.19, 3.99, 1.799, 1.091, .18, glass, mode=1)
        plate(s*(15.79 + k*4.301), -30.247, 4.218, .781, 6.349, 1.357, oxide)
        plate(s*(15.79 + k*4.301), -29.438, 4.927, .452, 3.417, .143, yellow)
    for j in range(20):
        x = s*(11.159 + j*2.531)
        plate(x, -32.485, 7.156, .141, 1.72, .13, old)
        if j % 2:
            plate(x, -34.46, 5.853, .61, 1.211, 3.082, iron)
    for k in (0, 1):
        plate(s*35.184, -32.535+k*.871, 7.159, 48.62, .143, .157, brass)
    for j in range(5):
        x = s*(14.847+j*10.617)
        plate(x, -38.451, 4.296, 9.263, 4.334, 1.321, iron, .39)
        for k in range(4):
            plate(x, -39.531+k*.721, 5.016, 8.451, .394, .476, aluminium)
        plate(x, -34.023, 7.303, 2.114, .344, .471, amber, mode=3)
    # Service ladder on each side.
    for k in signs:
        plate(s*(59.05+k*.773),-31.529,6.949,.223,21.941,.41,steel)
    for j in range(37):
        plate(s*59.05, -41.884+j*.56, 6.978, 1.568, .11, .117, old)
    # Split doors with manual releases and a grated downpipe hatch.
    for k in signs:
        x=s*(15.79 + k*2.003)
        plate(x,-30.77,3.996,3.429,.23,.319,iron)
        plate(x,-28.407,3.973,2.548,.216,.24,aluminium)
        plate(x,-29.175,3.954,2.301,1.417,.137,basalt,.187)
        for j in range(3):
            plate(x,-32.61+j*.33,3.973,2.753,.157,.264,slate)
        rail((x-k*s*1.49,-30.627,4.127),(x-k*s*1.49,-31.969,4.127),.176,steel,n=6)
        if k==1:
            y=-31.299
            rail((x,y,3.83),(x,y,4.327),.386,aluminium,n=6)
            rim(x,y,4.31,.628,.164,.093,yellow,14)
            for j in range(3):
                a=math.tau*j/3
                rail((x,y,4.29),(x+.582*math.cos(a),y+.582*math.sin(a),4.29),.079,brass)
        for j in range(3):
            plate(s*(15.787+k*3.882),-32.264+j*1.844,4.039,.454,.43,.386,steel,.08)
    plate(s*59.142, -20.314, 4.246, 4.583, 5.727, 2.571, iron, .49)
    plate(s*59.142, -20.337, 5.628, 3.048, 4.881, .336, blue, .227)
    strip(s*59.142, -17.831, 5.879, 2.319, lamp, False, .261)
    for y in (-21.083,-29.431,-39.446):
        for k in signs:
            plate(s*(59.05+k*.773), y, 5.626, .302, .403, 3.021, iron)
    # The warning lamps are hooded in the direction of travel.
    for j in range(7):
        x = s*(10.492+j*7.863)
        plate(x,-24.187,7.165,6.363,1.046,.277,slate,.18)
        for k in signs:
            bolt(x+2.773*k,-24.183,7.353,.343)
    for j in range(11):
        plate(s*(12.249+j*4.53),-33.775,7.526,1.628,.457,.141,iron)
        plate(s*(12.249+j*4.53),-33.82,7.611,1.103,.257,.052,old)



def facade(far):
    # Recessed runners. Both teeth and the brakes stay behind the two
    # flanges. The service ladder and lighting strip stay on the left.
    plate(0, 0, -.783, 142.178, 99.965, 2.02, dark)
    plate(0, 0, .265, 14.9, 99.93, .331, shadow)
    for s in signs:
        x = s * 6.816
        plate(x, 0, 1.752, 1.319, 100, 3.948, slate)
        plate(x, 0, 3.891, 1.562, 100, 1.322, steel)
        plate(x, 0, 4.592, .599, 100, .142, edge)
        plate(s*9.391, 0, 2.115, 2.463, 100, 5.747, iron)
        plate(s*21.503, 12.637, 1.14, 17.126, 39.039, 2.054, slate)
        for j in range(7 if far else 20):
            y = -5.394 + (j+.5) * 1.776 if not far else -5+j*5.119
            plate(s*21.522, y, 2.42, 15.722, 1.123 if not far else 2.83, .693, iron)
        plate(s*63.323, 0, 1.728, 15.932, 100, 4.536, steel)
        plate(s*61.839, 4.731, 3.992, 12.293, 28.922, 1.508, old, .886)
        # Dark green-black painted panel. Level and hoist number are
        # stencilled at the individual station, not baked into the mesh.
        plate(s*61.796, 4.73, 4.84, 10.993, 24.844, .601, slate, .472)
        plate(s*67.023, 4.732, 5.24, .701, 23.629, .421, yellow)
        plate(s*51.038, 1.319, 1.461, 6.989, 45.713, 2.927, iron)
        for j in range(4):
            u = s * (44.058+j*2.864)
            rail((u,-22.85,3.31), (u,21.135,3.31), 2.193, oxide if j==2 else steel, n=6)
        plate(s*38.795, 40.111, 1.629, 60.927, 9.578, 5.33, slate)
        plate(s*37.034, 40.241, 4.188, 36.542, 6.264, 1.591, iron)
        strip(s*61.283, 18.345, 5.16, 7.087, lamp if s>0 else frost, far, .645)
        shoulder(s, far)
        landing(s, far)
        if far:
            for y in (-18.11, -8.979, .718, 8.822):
                plate(s*48.043, y, 3.177, 12.375, 1.691, 4.387, slate)
            plate(s*9.451, -36.454, 4.976, 2.374, 19.431, .875, oxide)
            plate(s*2.191, 0, .559, 1.472, 100, .191, iron)
            continue
        for j in range(4):
            u = s*(1.63+.445*j)
            rail((u, -50, .583), (u, 50, .583), .242, steel, n=5)
        for i in range(10):
            y = i*10-45
            plate(s*9.453, y, 4.941, 2.461, 9.731, .982, oxide if i%5 == 0 else slate)
            plate(s*7.874, y, 2.887, 3.738, 1.336, 2.71, iron)
            plate(s*69.561, y, 3.904, 3.689, 9.537, 3.438, blue if i%4 else iron, .215)
            plate(s*69.39, y+4.41, 5.561, 3.357, .557, .632, steel)
            if i%3==0:
                strip(s*9.301, y, 5.654, 1.32, amber, False, .416)
            else:
                plate(s*9.302, y, 5.429, .834, 5.19, .244, old)
        # Split flange, external lube hoses and collar clamps.
        for y in (-18.221, -9.11, 0.592, 8.663):
            for k in range(2):
                plate(s*48.043, y+k*1.642, 3.177, 12.375, 1.013, 4.387, slate, .478)
        for j in range(2):
            x = s*(12.194+j*1.372)
            pipe([(x,-18.3,5.649), (x,19.85,5.649), (x+s*4.665,24.515,4.726),
                  (x+s*4.665,37.872,4.726), (x+s*9.741,42.937,4.726),
                  (x+s*23.254,42.937,4.726)], 1.133, brass if j else iron, 8)
        for j in range(7):
            x = s*(21.632+j*4.318)
            plate(x,39.71,5.079,3.982,5.039,.448,blue)
            plate(x,39.431,5.42,2.258,2.116,.562,basalt,.315)
            bolt(x,41.538,5.38,.584)
        for y in (-7.777, 17.281):
            for k in signs:
                bolt(s*61.983 + k*4.681, y, 5.217, .618)


def work_lamp(s):
    # Cast shroud bolted to the nose. The leading edge and drip
    # guards sit past the glass, inside the 8.2 m carriage envelope.
    x = s * 3.442
    plate(x, 7.291, 7.649, 2.436, 1.106, .293, slate, .119, .021)
    for k in signs:
        plate(x, 7.291 + k * .386, 7.889, 2.202, .094, .202, steel, .024, .009)
        plate(x + k * 1.061, 7.291, 7.871, .081, .693, .201, iron)
        for j in signs:
            bolt(x + 1.133*k, 7.291 + j*.428, 7.818, .082)
    plate(x, 7.291, 7.956, 2.048, .028, .041, basalt)
    for k in (-2, 0, 2):
        plate(x + k*.3371, 7.291, 7.965, .038, .689, .063, basalt)
    for k in range(5):
        plate(x + 1.314*s, 6.863 + k*.192, 7.457, .218, .074, .322, iron, .012)


def cab_window(s):
    # Two flush windows share a centre post. The metal retainer laps
    # the rubber gasket and the wiper pivots just below the glass.
    plate(s*2.921, 4.831, 6.681, .192, 3.479, .346, basalt)
    plate(s*2.921, 4.831, 6.851, .092, 3.196, .056, old)
    for k in signs:
        y = 4.816 + k*1.546
        plate(s*2.549, y, 6.592, 4.967, .169, .231, basalt)
        plate(s*2.549, y + k*.089, 6.692, 4.942, .083, .112, iron)
        for j in range(7):
            bolt(s*(.294 + j*.733), y + k*.089, 6.758, .064)
    for j in range(4):
        bolt(s*2.921, 3.458 + j*.91, 6.895, .069)
    plate(s*1.498, 2.698, 6.515, 2.794, .722, .197, oxide, .127, .019)
    for y in (2.512, 2.859):
        plate(s*1.838, y, 6.622, 1.697, .068, .119, orange, .028)
    x = s*.603
    plate(x, 2.944, 6.668, .639, .434, .242, iron, .077)
    rail((x, 2.944, 6.701), (x, 2.944, 6.926), .356, basalt, n=12)
    bolt(x, 2.944, 6.952, .171)
    arm = s*2.489
    rail((x, 2.944, 6.892), (arm, 4.748, 6.892), .091, shadow, .118)
    rail((x+s*.193, 2.982, 6.839), (arm, 4.557, 6.839), .047, iron, .067)
    plate(arm, 4.745, 6.674, .068, 2.394, .109, shadow)
    plate(arm, 4.745, 6.726, .092, 1.916, .041, iron)
    plate(arm, 4.647, 6.803, .185, .426, .196, basalt, .043)
    bolt(arm, 4.747, 6.94, .12)

    # Hinged, weatherproof switch enclosure on the outer pillar.
    x = 4.11*s
    for y in (3.636, 4.533):
        plate(4.788*s, y, 7.139, 1.069, .16, .453, iron)
        rail((4.861*s, y-.191, 7.258), (4.861*s, y+.191, 7.258), .219, steel, n=8)
    plate(x, 4.089, 7.381, 1.187, 1.525, .264, blue, .15, .031)
    plate(x, 4.096, 7.528, 1.043, 1.325, .102, basalt, .102)
    plate(x, 4.096, 7.581, .922, 1.199, .114, iron, .061, .018)
    for k in range(4):
        plate(x, 4.131 + k*.118, 7.635, .644, .067, .065, shadow)
        plate(x, 4.17 + k*.118, 7.664, .65, .035, .098, steel)
    plate(x, 3.797, 7.642, .481, .182, .053, brass, .018)
    for k in signs:
        bolt(x+k*.351, 3.671, 7.651, .072)
        bolt(x+k*.351, 4.554, 7.651, .072)


def lift(far):
    # A twin-level hoist, a warm enclosed upper cab and open rails on
    # the lower cargo deck. The guides travel past each stop at x=6.8.
    plate(0, .194, 3.004, 10.362, 13.441, 3.948, basalt, .78)
    plate(0, 4.304, 3.813, 10.756, 6.861, 4.854, yellow, .764)
    plate(0, 4.816, 5.091, 10.137, 3.144, 3.054, glass, mode=1)
    plate(0, 2.62, 6.023, 10.664, 1.261, .968, orange)
    plate(0, 7.188, 4.106, 10.757, 1.427, 6.213, iron, .356)
    plate(0, -7.19, 4.241, 11.454, .986, 6.123, oxide, .242)
    plate(0, -6.445, 4.241, 8.248, .515, 6.122, iron)
    for k in signs:
        plate(k*4.846, -6.44, 3.139, 1.33, .492, 3.874, basalt)
    plate(0, -2.844, 4.838, 9.39, 5.893, .712, iron)
    plate(0, -.291, 5.207, 10.157, 1.139, 3.688, steel, .24)
    if not far:
        plate(0,-.291,7.069,9.611,.804,.209,slate,.21)
        for j in range(-6,7):
            rail((.733*j-.127,-.581,7.216),(.733*j+.127,-.055,7.216),.276,yellow,.127)
    for s in signs:
        x=s*5.211
        plate(x, -.166, 3.998, .991, 13.766, 2.043, steel)
        plate(x, 3.442, 5.77, .991, 7.789, 2.242, steel)
        strip(s*3.442, 7.291, 7.176, 2.023, frost, far, .68)
        strip(s*3.931, -7.251, 7.161, 1.328, amber, far, .382)
        if far:
            continue
        for j in range(4):
            y = 5.516-3.69*j
            plate(s*5.402,y,3.118,.894,2.079,3.557,iron)
            bolt(s*5.47, y,5.166,.676)
        work_lamp(s)
        cab_window(s)
        plate(x, 4.932, 6.897, .61, 4.168, .349, red, .124, .032)
        plate(s*4.519,1.417,6.411,.638,1.571,.517,basalt)
        strip(s*3.081, -.798, 6.141, 2.644, lamp, False, .316)
        plate(s*2.381, -3.718, 5.764, 3.004, 4.683, 1.633, blue if s<0 else orange, .193)
        for k in range(5):
            x = s*(1.305 + k*.534)
            plate(x,-3.651,6.631,.147,4.131,.207,aluminium)
        for y in (-5.734,-2.184):
            plate(s*2.375,y,6.746,3.11,.251,.203,basalt)
        for j in range(4):
            plate(s*(.692+j*1.307),-5.354,7.151,.122,1.694,.154,brass)
    if not far:
        for y in (-6.138,-5.318,-4.553):
            plate(0,y,7.118,9.752,.134,.149,brass)
        plate(0, 4.794, 6.684, .254, 3.514, .226, basalt)
        plate(0, 4.794, 6.812, .136, 3.496, .071, steel, .029)
        for i in range(5):
            bolt(0, 3.361+i*.724, 6.856, .063)
        for s in signs:
            plate(s*1.081, 7.182, 7.221, 1.796, .956, .236, shadow, .103)
            for i in range(4):
                plate(s*1.081, 6.881+i*.207, 7.368, 1.639, .118, .131, iron, .042)
            plate(s*4.433, 2.71, 6.539, 1.139, .37, .16, basalt)
            for i in range(5):
                plate(s*(4.041+.195*i), 2.71, 6.632, .093, .321, .059, steel)
        plate(0,1.347,6.343,7.473,1.259,.681,basalt,.11)
        for j in range(-3,4):
            plate(j*.987,1.347,6.805,.77,.29,.247,lamp,mode=2)
            plate(j*.987,7.871,3.139,.831,.824,2.561,slate)


def apron():
    # The drawer retracts under the centre sill. At full throw its nose
    # stops about 39 mm short and 23 mm below the landing tread.
    plate(0, 0, 6.204, 3.17, .338, 2.181, steel)
    for i in range(-5, 6):
        plate(i*.271, .177, 6.181, .098, .014, 1.83, iron)
    plate(0, -.071, 7.301, 3.17, .302, .089, yellow)
    for k in signs:
        plate(k*1.121, -.065, 7.368, .673, .137, .066, lamp, mode=4)


def hoist():
    # Seat the rope returns in the space between the highest cab roof
    # and the underside of the crown. Move the top stop's signs down
    # next to the door since the normal mounts are inside the cap.
    plate(0, 7.377, 2.619, 16.371, 8.479, 5.115, basalt, .553)
    plate(0, 9.782, 3.537, 16.583, 2.563, 7.245, iron)
    for k in signs:
        x = k*3.671
        rail((x,4.284,.739), (x,4.284,5.473), 6.204, iron, n=24)
        rim(x,4.284,5.336,3.278,1.213,.369,old,24)
        rim(x,4.284,5.519,2.657,.767,.332,oxide,24)
        for i in range(8):
            a = math.tau*i/8
            rail((x,4.284,5.472), (x+math.cos(a)*2.93,4.284+math.sin(a)*2.93,5.472),
                 .441, steel, .598)
        plate(x,6.631,6.555,2.443,8.592,1.579,slate,.556)
        bolt(x,4.284,7.426,2.146,aluminium)
        plate(k*7.128, 5.184, 5.441, 1.624, 9.867, 2.247, oxide, .626)
        for j in range(5):
            bolt(k*7.131,1.472+j*1.853,6.626,.519)
        strip(k*3.74,8.726,7.238,4.517,lamp,False,.573)
        x = k*65.334
        plate(x,-12.473,4.604,9.871,16.424,1.823,iron,.718)
        plate(x,-12.473,5.475,8.912,15.394,.583,slate,.519)
        strip(x,-4.431,5.543,7.431,lamp if k>0 else frost,True,.498)
        for u in signs:
            for y in (-19.46,-5.489):
                bolt(x+3.899*u,y,5.843,.438)


def buffer():
    # The buffer stands on a load spreader inside the upper drum.
    plate(0, -12.84, -.479, 73.384, 28.464, 2.162, basalt, 2.244)
    plate(0, -25.36, 2.627, 82.934, 3.864, 6.292, steel, .93)
    plate(0, -27.47, 3.79, 81.638, 1.231, 6.81, iron)
    plate(0, -25.58, 5.991, 73.553, 1.623, .835, blue)
    for k in signs:
        plate(k*6.816, -5.144, 2.364, 2.122, 10.288, 4.757, steel)
        plate(k*31.38, -11.994, 2.721, 3.692, 24.881, 6.226, iron)
        rail((k*10.59,-2.38,2.121), (k*29.14,-22.286,2.121), 3.57, steel, 5.096)
        rail((k*10.59,-2.38,4.691), (k*29.14,-22.286,4.691), 2.372, slate, .666)
        plate(k*22.42, -5.117, 2.914, 12.135, 9.633, 5.484, blue, .737)
        for j in range(6):
            plate(k*22.45, -1.573-j*1.393, 5.71, 10.864, .786, .984, iron)
        strip(k*33.94, -25.37, 6.399, 6.363, amber, True, .664)
        x = k*3.546
        rail((x,-23.526,4.045),(x,-3.351,4.045),2.392,aluminium,n=10)
        rail((x,-23.526,4.045),(x,-9.586,4.045),4.117,oxide,n=12)
        for j in (2.927,9.784,19.352,22.439):
            rail((x,-j-.54,4.045),(x,-j+.54,4.045),4.812,iron,n=12)
        plate(k*6.814,-12.717,1.711,2.814,22.617,4.123,slate)
    plate(0,-1.926,4.241,11.84,2.773,6.774,iron,.61)
    for i in range(-2,3):
        rail((i*2.158-.581,-2.934,7.672),(i*2.158+.581,-.96,7.672),.812,yellow,.376)


def assembly():
    for far in (False, True):
        prefix = 'far_' if far else ''
        facade(far)
        finish(prefix + 'landing')
        lift(far)
        finish(prefix + 'cage')
    apron()
    finish('apron')
    hoist()
    finish('hoist')
    buffer()
    finish('buffer')
    output, *display = sys.argv[sys.argv.index('--') + 1:]
    stock.pack(Path(output), ray_scale=.226)
    if display:
        stock.display_parts()
        for p in stock.parts:
            p.location = 0, 0, -27.13 if p.name.endswith('cage') else 0
            if p.name.startswith('far_'):
                p.location.z -= 100
            if p.name == 'apron':
                p.location = 5.062, 0, -33.524
                twin = p.copy()
                stock.scene.collection.objects.link(twin)
                twin.location.x = -5.062
            if p.name in ('hoist', 'buffer'):
                p.location.z = -17.1 if p.name == 'hoist' else -150
        for area in bpy.context.screen.areas:
            if area.type == 'VIEW_3D':
                view = area.spaces.active.region_3d
                view.view_distance = 79
                view.view_location = 0, -5, -9
                view.view_perspective = 'PERSP'
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(display[0]).resolve()), compress=True)


assembly()
