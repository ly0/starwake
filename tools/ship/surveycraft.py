"""K-8 inspection craft flying through the tidal port.

blender -b --factory-startup -P tools/ship/surveycraft.py -- web/media/surveycraft.bin [surveycraft.blend]

Local metres. The nose points along -Z. Keep the exhaust centres and
wingtip envelope of the original formation, including in the far mesh.
"""
import math
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as stock
from castings import (TAU, aluminium, amber, basalt, brass, cos, edge,
                      finish, frost, hose, iron, lamp, pipe, plate,
                      rail, rim, shadow, signs, sin, skin, steel)

ivory = 0xC5C2AE
mist = 0x9CABA8
flame = 0xD45120
rust = 0x84311D
pane = 0x345061
graphite = 0x343D42
slate = 0x596671
seal = 0x101820
gold = 0xEBA44C
red = 0xFF3616
green = 0x43F1AA
# Only the cockpit panes, lamps, recessed jets and number panels
# need a surface type. The rest carries vertex-baked self shadow.
GLASS, LIGHT, JET, MARK = 1, 2, 3, 4

section = ((1, .17), (.84, .70), (.57, .964), (.35, 1), (-.35, 1),
           (-.57, .964), (-.84, .70), (-1, .17), (-.953, -.49),
           (-.62, -.93), (-.35, -1), (.35, -1), (.62, -.93), (.953, -.49))
chine = ((1, .38), (.64, 1), (-.64, 1), (-1, .38), (-.9, -.57),
         (-.42, -1), (.42, -1), (.9, -.57))


def join(rings, paint, cut=0, mode=0, reverse=False, cap=True):
    n = len(rings[0])
    count = len(rings) * n
    faces = []
    for k in range(n, count, n):
        for i in range(n):
            a, b = k+i, k+(i+1) % n
            faces.append([a-n, b-n, b, a])
    if cap:
        faces.extend([list(reversed(range(n))), list(range(count-n, count))])
    if reverse:
        faces = [f[::-1] for f in faces]
    skin([p for ring in rings for p in ring], faces, paint, cut, mode)


def hull(rows, paint, cut=0, mode=0, profile=chine):
    join([[(x+u*w, y+v*h, z) for u, v in profile]
          for z, x, y, w, h in rows], paint, cut, mode)


def foil(rows, paint, mode=0):
    profile = ((0, 0), (.63, .062), (1, .31), (.75, .63),
               (.14, .98), (-.12, 1), (-.47, .67), (-.73, .2), (-.51, .05))
    join([[(x, y+u*h, a+(b-a)*v) for u, v in profile]
          for x, y, a, b, h in rows], paint, mode=mode,
         reverse=rows[-1][0] < rows[0][0])


def disc(x, y, z, r, depth, paint, n=20, mode=0):
    rail((x, y, z-depth/2), (x, y, z+depth/2), 2*r, paint, mode=mode, n=n)


def shroud(x, walls, paint, n=28, mode=0):
    # A continuous annulus. The inside of the duct is a receiver too.
    rings = [[(x+r*cos(i*TAU/n), r*sin(i*TAU/n), z)
              for i in range(n)] for z, r in walls]
    join(rings+[rings[0]], paint, mode=mode, cap=False)


def crew(x):
    # The external camera can cross the cockpit at window height.
    # Headrests, helmets and the two consoles sit behind real panes.
    plate(x, 2.057, -5.599, 2.581, 1.063, .113, seal, .228)
    for s in signs:
        u = x+s*.587
        plate(u, 2.148, -6.451+s*.116, .862, 1.049, .326, graphite, .152)
        plate(u, 2.478, -6.582+s*.116, .601, .459, .216, seal, .066)
        rail((u-.338, 2.319, -6.64), (u-.338, 2.548, -6.64), .059, brass)
        plate(u, 2.148, -7.047, .647, .634, .667, rust, .116)
        # A pressure helmet with a single continuous dark shield.
        hull([(-7.513,u,2.514,.145,.191),(-7.396,u,2.542,.212,.222),
              (-7.08,u,2.543,.222,.247),(-6.984,u,2.55,.173,.191)],
             edge, profile=section)
        hull([(-7.563,u,2.563,.139,.086),(-7.485,u,2.565,.205,.127),
              (-7.295,u,2.572,.244,.114)], seal, profile=section)
        for sign in signs:
            rail((u+sign*.183,2.502,-7.22),(u+sign*.255,2.502,-7.22),.16,steel,n=10)
            rail((u+sign*.294,2.311,-7.048),(u+sign*.368,2.042,-7.409),.207,flame,n=8)
            rail((u+sign*.368,2.042,-7.409),(u+sign*.21,2.178,-7.736),.17,graphite,n=8)
            rail((u+sign*.19,2.353,-7.21),(u+sign*.13,2.045,-7.428),.065,brass)
        plate(u,1.897,-8.527,1.132,.794,.871,seal,.126)
        plate(u,2.306,-8.402,.932,.082,.544,iron,.035)
        plate(u,2.152,-8.062,.626,.182,.064,0x539096,mode=LIGHT)
        for j in range(4):
            plate(u-.327+j*.216,2.261,-8.016,.087,.022,.077,lamp if j==3 else frost,mode=LIGHT)
    rail((x,2.207,-8.76),(x,2.079,-5.86),.423,basalt)
    plate(x,2.299,-7.837,.238,.167,.49,iron,.052)


def cabin(fine):
    # Raked armoured glazing under a raised spine. Match the mullions
    # to the actual corners so that they meet the sill in side view.
    seats = [(-11.83, .63, .76, 1.06), (-10.98, 1.12, 1.02, 1.67),
             (-9.21, 1.68, 1.42, 2.65), (-7.81, 1.78, 1.67, 2.89),
             (-5.44, 1.77, 1.94, 2.98), (-4.34, 1.69, 2.04, 2.90)]
    x = -.17
    def ring(row):
        z, w, sill, roof = row
        return [(x+w*a, sill+(roof-sill)*b, z) for a, b in
                ((1, 0), (.769, .812), (.54, 1), (-.54, 1), (-.769, .812), (-1, 0))]
    glass = [ring(k) for k in seats]
    join(glass, pane, mode=GLASS)
    if fine:
        crew(x)
    for i in [0, 2, 3, 5]:
        pipe([r[i] for r in glass], .089 if i in (2, 3) else .129, iron, 5)
    for i in [0, 2, 4, 5]:
        pipe(glass[i], .107 if i == 2 else .144, aluminium if i == 4 else basalt, 5)
    hull([(z, x, v-.082, w+.085, .112) for z, w, v, _ in seats], slate)
    hull([(-5.51, x, 2.68, 1.18, .361), (-4.44, x, 2.56, 1.74, .488),
          (-2.2, x, 2.31, 1.794, .364), (.21, x, 2.17, 1.43, .27)], ivory)
    if not fine:
        return
    pipe([(x, roof+.022, z) for z, _, _, roof in seats[:4]], .075, steel, 6)
    for s in signs:
        pipe([(x+s*w, sill+.035, z) for z, w, sill, _ in seats[1:]],
             .049, brass, 5)
        rail((x+s*1.17, 1.45, -9.65), (x+s*1.35, 1.65, -9.28), .055, iron)
        plate(x+s*1.334, 1.63, -9.33, .18, .142, .173, graphite, .037)
        rail((x+.93*s, 2.98, -5.13), (x+.86*s, 3.24, -4.15), .102, basalt)
        for j in range(3):
            plate(x+s*.62, 3.03-j*.043, -4.46+j*.237, .714, .049, .14, iron)
    plate(x, 2.928, -4.11, .393, .297, 1.774, flame, .12)
    plate(x, 3.128, -4.23, .183, .119, .346, amber, .048, mode=LIGHT)


def fuselage(fine):
    # Double keel and a broad, salt-stained pressure shell. The rear
    # bulkhead stays recessed within the insulated back of the spine.
    hull([(-14.68, 0, -.285, .632, .402), (-13.1, 0, -.196, 1.579, .902),
          (-10.14, 0, -.061, 2.338, 1.351), (-8.03, 0, .05, 2.661, 1.714),
          (-4.7, 0, .13, 3.141, 1.896), (-2.3, 0, .117, 3.34, 2.142),
          (3.079, 0, .164, 3.366, 2.08), (6.241, 0, .311, 3.04, 1.872),
          (8.746, 0, .54, 2.32, 1.549), (10.33, 0, .668, 1.68, 1.275)],
         ivory, .037 if fine else 0, profile=section)
    hull([(-14.63, 0, -.414, .651, .319), (-10.33, 0, -.832, 2.141, .872),
          (-6.2, 0, -.861, 2.776, 1.243), (-1.9, 0, -.72, 3.281, 1.721),
          (4.63, 0, -.669, 3.087, 1.791), (9.73, 0, -.233, 1.82, .902)], graphite)
    hull([(-14.87, 0, -.253, .61, .34), (-14.55, 0, -.279, .796, .515),
          (-13.627, 0, -.224, 1.355, .829)], slate, profile=section)
    disc(0, -.277, -14.844, .24, .198, basalt, 12)
    disc(0, -.277, -15.253, .116, .736, steel, 10)
    disc(0, -.277, -16.018, .053, 1.54, brass, 8)
    cabin(fine)
    # A pair of air brakes sit either side of a removable service hatch.
    hull([(-3.14, 0, 2.21, 1.31, .372), (-1, 0, 2.25, 1.62, .45),
          (5.28, 0, 2.27, 1.28, .381), (9.14, 0, 1.98, .68, .219)], slate)
    plate(0, .656, 10.37, 3.26, 2.441, .319, basalt, .697, .03 if fine else 0)
    plate(0, .693, 10.54, 2.832, 2.04, .18, steel, .498)
    plate(0, .7, 10.637, 2.62, 1.827, .093, seal, .447)
    plate(0, 1.279, 10.736, 1.628, .19, .21, flame, .038)
    plate(0, 1.254, 10.867, .722, .07, .102, red, mode=LIGHT)
    plate(0, 2.625, 1.64, .981, .135, 4.57, iron)
    for j in range(7 if fine else 3):
        z = -.38+j*(.57 if fine else 1.46)
        plate(0, 2.724, z, .878, .097, .329, aluminium)
    for s in signs:
        hull([(-11.42, s*1.81, .018, .314, .286),
              (-9.04, s*2.51, .13, .389, .515),
              (-3.52, s*2.983, .435, .732, .82),
              (3.69, s*3.04, .378, .501, .746)], slate)
        hull([(-10.631,s*2.17,.15,.244,.188),
              (-10.231,s*2.19,.151,.334,.292),
              (-8.048,s*2.591,.18,.414,.364)], iron)
        plate(s*2.178,.146,-10.643,.368,.177,.094,seal,.043)
        for k in signs:
            disc(s*2.176+k*.082,.146,-10.703,.065,.061,lamp,8,LIGHT)
        rail((s*1.43, 2.539, -.87), (s*1.13, 2.491, 5.04), .107, flame)
        if not fine:
            continue
        plate(s*.515, .501, 10.681, .94, 1.032, .107, graphite, .105)
        for k in range(5):
            plate(s*.506, .108+k*.193, 10.775, .812, .102, .18,
                  steel if k%2 else slate, .032)
        plate(s*1.361, .726, 10.598, .138, .961, .124, brass)
        for j in range(3):
            disc(s*1.332, .438+j*.283, 10.681, .06, .093, iron, 6)
        rail((s*.576, 2.438, 6.62), (s*.386, 3.491, 7.046), .109, steel)
        rail((s*1.59, -.878, -12.03), (s*1.832, -.982, -11.77), .101, ivory)
        plate(s*1.547, -.72, -12.213, .11, .515, .69, flame, .046)
        for j in range(4):
            z = -9.58+j*.68
            plate(s*(2.538+j*.113), -.57, z, .117, .372, .385, basalt)
            plate(s*(2.573+j*.113), -.482, z, .118, .094, .295, steel)
    if fine:
        hull([(-13.56, 0, -.761, .67, .357), (-11.72, 0, -1.198, 1.094, .512),
              (-9.91, 0, -1.515, .74, .361)], iron)
        disc(0, -1.304, -12.428, .348, .94, basalt)
        disc(0, -1.304, -12.96, .251, .267, pane, 12, GLASS)



def nacelle(s, fine):
    x = s*7.7
    steps = 32 if fine else 14
    # Outer cowling, a hollow bell mouth and a recessed rotor. Both
    # lips turn back along the duct. No luminous cap on either end.
    shroud(x, [(-4.98, 1.68), (-3.08, 1.89), (2.18, 2.03), (5.11, 1.97),
               (8.04, 1.71), (9.16, 1.553), (9.16, 1.23), (-5.0, 1.26)], graphite, steps)
    shroud(x, [(-5.241, 1.601), (-5.142, 1.661), (-4.713, 1.737),
               (-4.556, 1.63), (-4.79, 1.312), (-5.154, 1.361),
               (-5.241, 1.416)], aluminium, steps)
    shroud(x, [(-4.382, 1.789), (-2.173, 2.044), (.09, 2.134),
               (.08, 1.887), (-4.382, 1.722)], ivory, steps)
    shroud(x, [(.19, 2.132), (2.017, 2.184), (2.91, 2.163),
               (2.91, 1.96), (.19, 1.9)], flame, steps)
    shroud(x, [(3.007, 2.146), (5.001, 2.051), (6.97, 1.842),
               (6.972, 1.77), (3.007, 1.928)], mist, steps)
    disc(x, 0, -3.506, 1.35, .13, seal, steps)
    disc(x, 0, -3.924, .331, .712, steel, 16 if fine else 8)
    disc(x, 0, -4.305, .213, .107, graphite, 12 if fine else 6)
    rim(x, 0, 7.04, 1.903, .248, .119, iron, steps)
    rim(x, 0, 7.455, 1.885, .478, .172, steel, steps)
    rim(x, 0, 8.378, 1.739, .336, .178, graphite, steps)
    shroud(x, [(8.154, 1.634), (9.18, 1.612), (11.029, 1.361),
               (11.034, 1.224), (9.27, 1.158), (8.206, 1.196)], iron, steps)
    disc(x, 0, 9.21, 1.198, .122, frost, steps, JET)
    rim(x, 0, 10.451, 1.22, .208, .095, frost, steps, LIGHT)
    rim(x, 0, 10.906, 1.432, .166, .125, graphite, steps)
    if not fine:
        return
    for z, r, col in [(-4.323, 1.811, steel), (-4.184, 1.82, amber),
                      (-1.541, 2.082, graphite), (.054, 2.149, iron),
                      (3.015, 2.169, slate), (5.941, 2.009, steel),
                      (6.291, 1.966, rust), (8.597, 1.812, aluminium)]:
        rim(x, 0, z, r, .081, .108, col, steps)
    for i in range(21):
        a = i*TAU/21
        def polar(r, z, angle=a):
            return x+r*cos(angle), r*sin(angle), z
        # Fixed inlet guide vanes, pitched towards the central spinner.
        p = [polar(r, z, a+q) for r, z, q in
             ((.304, -4.176, -.2), (1.269, -4.085, .04),
              (1.26, -3.762, .266), (.36, -3.88, .06))]
        join([p, [(u, v, w+.048) for u, v, w in p]], steel)
    # Staggered heat shields and actuator rods between the inner
    # and outer flaps. Vary the temper colour along the circumference.
    for i in range(18):
        t = i*TAU/18
        def flap(z, r, a):
            return x+r*cos(t+a), r*sin(t+a), z
        join([[flap(z, r+a, b) for a, b in
               ((0, -.151), (.058, -.129), (.058, .129), (0, .151), (-.046, .146), (-.046, -.146))]
              for z,r in ((8.685,1.746), (9.283,1.795), (10.976,1.406))],
             [slate, steel, iron, iron, aluminium, slate][i%6])
        rail(flap(7.621, 1.826, 0), flap(8.575, 1.732, 0), .113, brass, n=6)
        rail(flap(9.25, 1.848, 0), flap(10.647, 1.531, 0), .064, iron)
        rail(flap(10.65, 1.534, .086), flap(10.752, 1.526, .086), .063, steel, n=6)
    # Projecting dorsal vents. Seat the frames into the curved shell.
    plate(x, 2.081, .323, 1.417, .26, 2.876, graphite, .101)
    for i in range(8):
        plate(x, 2.218, -.823+i*.318, 1.157, .094, .173, steel, .039)
    for i in range(3):
        plate(x+s*2.13, -.136, .799+.582*i, .315, 1.201, .42, rust, .111)
        plate(x+s*2.28, -.136, .808+.582*i, .144, .979, .249, iron, .054)
    for j in signs:
        pipe([(x+j*1.26, 1.132, -4.374), (x+j*1.49, 1.39, -1.248),
              (x+j*1.61, 1.379, .067), (x+j*1.587, 1.43, 2.972),
              (x+j*1.21, 1.303, 6.935)], .093, iron, 6)
        rail((x+j*.54, 1.57, -4.911), (x+j*.811, 1.82, -2.151), .146, slate)


def boom(s, fine):
    # The two canted fins carry large unit numbers and an anti-collision
    # stripe. The radio mast and tail light sit clear of the heat shields.
    hull([(-8.391,s*3.537,-.16,.319,.42), (-5.913,s*3.75,.038,.833,.968),
          (-2.92,s*3.97,.31,1.121,1.167), (3.163,s*4.04,.373,1.187,1.324),
          (9.04,s*4.041,.682,.768,.841), (14.137,s*4.024,.916,.273,.295)], graphite)
    hull([(-7.511,s*3.546,-.078,.621,.763), (-4.787,s*3.925,.118,1.036,1.146),
          (.247,s*4.004,.205,1.173,1.442)], mist)
    hull([(1.288,s*4.027,.44,1.232,1.327), (4.12,s*4.029,.372,1.192,1.377),
          (7.04,s*4.036,.623,.992,1.059)], steel)
    foil([(s*3.995, .992, 4.37, 13.32, .42),
          (s*4.454, 2.544, 6.48, 13.82, .401),
          (s*5.456, 5.547, 9.41, 14.787, .249),
          (s*5.665, 6.033, 9.942, 14.883, .12)], ivory, MARK)
    # Carry the tailplane above the jet. Its spar runs behind the
    # serial number, not through the hot exit of the annular nozzle.
    foil([(s*4.625, 3.014, 10.036, 13.766, .261),
          (s*8.944, 3.347, 12.182, 14.711, .146),
          (s*10.532, 3.656, 12.958, 14.858, .095)], slate)
    disc(s*4.026,.936,14.119,.174,.168,iron,10)
    disc(s*4.026,.936,14.228,.093,.11,amber,8,LIGHT)
    if not fine:
        return
    rail((s*4.121, 1.233, 12.915), (s*5.529, 5.53, 14.512), .155, iron, n=6)
    for x,y,z in [(4.25,1.68,13.128),(4.57,2.631,13.494),(5.124,4.356,14.023)]:
        rail((s*x-.181,y,z),(s*x+.181,y,z),.188,aluminium,n=8)
    rail((s*4.139,1.501,5.391),(s*5.617,5.973,9.946),.104,steel)
    rail((s*4.704,3.053,10.044),(s*8.901,3.329,12.197),.116,aluminium)
    rail((s*8.901,3.329,12.197),(s*10.49,3.646,12.994),.081,aluminium)
    plate(s*3.704,.27,-7.078,.83,.942,1.063,graphite,.203)
    disc(s*3.704,.271,-7.649,.288,.11,brass,12)
    disc(s*3.704,.271,-7.723,.206,.081,pane,12,GLASS)
    rail((s*3.616,.319,-7.336),(s*3.511,.436,-9.491),.074,steel,n=6)
    for j in range(4):
        plate(s*4.325,.643,6.37+j*.532,1.426,1.157,.31,iron,.184)
    for sign in signs:
        pipe([(s*4.03+sign*.957,1.056,-4.45),
              (s*4.03+sign*.944,1.244,1.566),
              (s*4.03+sign*.872,1.128,5.801),
              (s*4.03+sign*.46,1.026,9.964)], .109, basalt, 6)



def wing(s, fine):
    foil([(s*2.11, .36, -6.887, 6.071, .816),
          (s*6.257, .271, -2.843, 7.173, .637),
          (s*8.347, .194, -.02, 8.099, .56)], graphite)
    foil([(s*8.33, .168, -.161, 7.971, .577),
          (s*12.291, .082, 2.679, 8.687, .359),
          (s*14.614, .126, 4.462, 9.153, .271),
          (s*16.089, .263, 5.658, 9.643, .209)], ivory)
    foil([(s*15.967, .234, 5.556, 9.571, .261),
          (s*17.382, 1.381, 6.947, 10.251, .156)], flame)
    hull([(6.451,s*17.342,1.372,.08,.099),
          (6.742,s*17.326,1.342,.168,.178),
          (10.347,s*17.326,1.357,.151,.175),
          (10.641,s*17.319,1.371,.132,.136)], basalt)
    plate(s*17.462,1.361,7.953,.178,.219,1.652,aluminium,.062)
    for j in range(4):
        plate(s*17.541,1.361,7.369+j*.389,.066,.152,.323,
              red if s < 0 else green,.03,mode=LIGHT)
    disc(s*17.319, 1.371, 10.642, .124, .104, steel, 10)
    disc(s*17.319, 1.371, 10.717, .091, .061, lamp, 10, LIGHT)
    rail((s*9.486,.179,.675),(s*16.029,.245,5.638),.128,steel)
    # Underslung flap canoes and anti-ice runs.
    for j in range(3 if fine else 1):
        x = s*(10.454+j*1.526)
        hull([(4.341+j*.975,x,-.114,.092,.145),
              (6.802+j*.449,x,-.151,.209,.241),
              (8.3+j*.29,x,-.092,.153,.153),
              (9.003+j*.25,x,-.111,.099,.084)], slate)
    if not fine:
        return
    for i in range(3):
        a = 9.052+i*2.083
        x = a+.937
        rail((s*x, .408-i*.037, 5.039+i*.854),
             (s*x, .216-i*.028, 7.66+i*.416), .103, iron)
    pipe([(s*3.114,.503,-5.793),(s*5.349,.424,-3.697),
          (s*6.583,.384,-2.539)], .187, aluminium, 7)
    for j in range(4):
        plate(s*5.613,.895-j*.023,-.997+j*.518,.941,.174,.343,iron,.072)
    rail((s*9.746,.452,1.734),(s*13.279,.379,3.951),.181,graphite)
    for j in signs:
        rail((s*(12.112+j*.171),.419,3.609),
             (s*(12.112+j*.171),.448,5.375),.069,rust)


def assembly():
    output, *display = sys.argv[sys.argv.index('--') + 1:]
    for fine in (True, False):
        fuselage(fine)
        for s in signs:
            wing(s, fine)
            boom(s, fine)
            nacelle(s, fine)
        finish('inspection' if fine else 'patrol')
    stock.pack(Path(output), ray_scale=.064)
    if display:
        stock.display_parts()
        for i, part in enumerate(stock.parts):
            part.location = (i*44, 0, 0)
        for area in bpy.context.screen.areas:
            if area.type == 'VIEW_3D':
                view = area.spaces.active.region_3d
                view.view_distance = 38
                view.view_location = 0, 0, 0
                view.view_perspective = 'PERSP'
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(display[0]).resolve()))


if __name__ == '__main__':
    assembly()
