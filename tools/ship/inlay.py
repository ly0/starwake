"""Sandpiper close cockpit fittings. Blender 5.2, optional -- cockpit.blend.

blender --background --factory-startup --python tools/ship/inlay.py
All dimensions below are millimetres in the local plane of a fitting.
WebGL seats both sets at the same angle as the working instrument glass.
"""

import math
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as c
from castings import plate, rail, pipe, rim, signs, Vector, bpy

case, seam, key = 0x35414A, 0x181F28, 0x29323A
blue, paint, bevel = 0x455B66, 0x64727C, 0x849099
silver, brass, ivory = 0xA6B1B0, 0xB08959, 0xD6DAD0
water, caution, lamp = 0x6CBCCD, 0xCF612D, 0xFFB65B


def trim(name):
    # Two millimetres per export unit. Fit the occlusion kernel to the
    # shallow relief of a switch guard, without changing the binary codec.
    for v in c.bm.verts:
        v.co *= .5
    c.finish(name)
    ob = c.parts[-1]
    ob.scale = (.002,)*3
    ob.location.x *= .003


def screw(x, y, z, s=1):
    # Countersunk fastener and an inset hex socket.
    rail((x,y,z-1), (x,y,z), 6.7*s, seam, n=10)
    rail((x,y,z), (x,y,z+.71), 4.95*s, silver, n=10)
    rail((x,y,z+.71), (x,y,z+.96), 2.54*s, seam, n=6)


def face(name, width, height):
    # Offset the working face behind the retainer. There is no plate
    # across the middle, even at a grazing incidence from the other seat.
    a, b = width/2, height/2
    wide = width > 200
    for s in signs:
        plate(0, s*(b+8.7), 2.03, width+24, 14.1, 5.3, case, 3.35, .86)
        plate(s*(a+8.5), 0, 2.67, 14.65, height+14.5, 5.47, blue, 3.1, .7)
        plate(s*(a+2.5), 0, 3.46, 2.53, height+3, 4.5, seam)
        plate(0, s*(b+2.1), 2.55, width+1.8, 2.54, 4.24, seam)
        plate(s*(a+14.7), 0, 4.09, 1.3, height-5, 3, bevel)
        for j in signs:
            x, y = s*(a+8), j*(b+8)
            plate(x, y, 4.13, 15.19, 15.6, 4.5, paint, 3.81, .67)
            screw(x, y, 6.5)
        plate(s*(a+8.52), 0, 5.41, 9.7, height-23, 1.74, key, 2.4)
        for k in range(5):
            y = (k-2)*.16*height
            plate(s*(a+8.59), y, 7, 7.5, 12, 3.3, paint if k==0 else case, 1.2, .6)
            plate(s*(a+7), y, 8.74, 3.13, 1.24, .53, ivory if k else water, mode=2 if k==0 else 0)
    # Glare lip and brushed leading edge above each display.
    plate(0, b+14.1, 12.4, width+29.7, 6.96, 9, blue, 3.32, 1)
    plate(0, b+14.23, 17, width+17, 3.01, 1.44, key, 1.05)
    plate(0, b+14.44, 17.4, .64*width, 1.33, 1.4, bevel)
    # Raised keys in separate rubber boots. Most lamps stay unlit.
    count = 9 if wide else 5
    step = (width-15)/count
    plate(0, -b-9.04, 4, width-7, 12.45, 3.54, seam, 2.63)
    for k in range(count):
        x = (k-(count-1)*.5)*step
        tint = k in (1, count-1)
        plate(x, -b-9, 6.59, step-3.9, 9.46, 4.47, paint if not tint else blue, 1.56, .8)
        plate(x, -b-8.5, 8.79, 6.47 if k%3 else 3.5, 1.47, .68,
              lamp if k==1 else water if tint else ivory, mode=2 if tint else 0)
    trim(name)


def crown():
    # The interior strip sits just below the glazing joint. Keep the
    # forward and overhead windows open on either side of the arch.
    plate(0, -2.7, 9.95, 385, 14, 6.21, case, 4, 1.27)
    plate(0, -7.56, 11.73, 381, 2.41, 5.34, paint, 1.1, .4)
    plate(0, -5.68, 13.26, 378, 1.2, .85, seam)
    plate(0, 1.76, 12.73, 368, 1.69, 1.73, bevel)
    for s in signs:
        for k in range(3):
            x = s*(33+62*k)
            plate(x, -2.5, 12.72, 56, 5, 1.35, key, 1.8)
            for j in signs:
                plate(x+j*26, -2.5, 13.37, 1.37, 3.34, .61, paint)
        for x in (52, 113, 177):
            plate(x*s, -2.41, 13.5, 11.16, 12.4, 1.69, blue, 2.93, .45)
            screw(x*s, -2.61, 14.41, .78)
        for x in (73, 76.5):
            rail((s*x-1,-4.2,13.75), (s*x+1,-.72,13.75), 1.46, brass, .75)
    trim("crown")


def mullion():
    # A replaceable heater conduit on the inboard edge of a windscreen.
    plate(0, 0, 0, 394, 22.5, 4.6, blue, 3, .74)
    plate(0, 0, 1.4, 391, 16.2, 3.67, seam, 3)
    for s in signs:
        rail((-194,s*8,3.36), (194,s*8,3.36), 2.27, paint, n=7)
    for x in (-169, -92, 0, 92, 169):
        plate(x, 0, 3.65, 21, 19.27, 3.2, paint, 3.5, .78)
        plate(x, 0, 5.17, 13, 13, 1.33, blue, 3)
        screw(x, 0, 5.97, 1.09)
    rail((-192,-4.41,3.18), (192,-4.41,3.18), 2.15, brass, n=6)
    trim("gasket")

def throttle():
    # Local X goes across the raised switch bank. The extrusion faces
    # the pilot after a -90 degree rotation around X.
    plate(0, 0, 0, 154, 317, 9, case, 9, 1.5)
    plate(0, 0, 4.26, 146, 311, 3, blue, 7, .63)
    for j in signs:
        plate(j*69, 0, 6.21, 2.76, 291, 1.29, bevel)
        for y in (-145, 145):
            screw(61*j, y, 6.27)
        for i in range(6):
            y = 135-i*54
            x = 34*j
            warm = i == 1
            plate(x, y, 6.3, 52, 43.3, 4.1, seam, 4.56, .75)
            plate(x, y, 8.52, 48, 40.24, 2.71, case, 4.12, .55)
            rim(x, y, 10.7, 17.73, 3, 2.38, paint, n=12)
            rim(x, y, 12.45, 15.84, 2.97, 1.75, brass if warm else bevel, n=10)
            # A round cap overlaps the top of each stock toggle.
            dy = y-j*4
            rail((x,dy,24), (x,dy,31.86), 29.68, caution if warm else key, n=12)
            rail((x,dy,31.86), (x,dy,33.97), 26.7, bevel if warm else paint, n=12)
            rail((x,dy,33.97), (x,dy,34.64), 23.7, caution if warm else key, n=12)
            plate(x, dy+3, 35, 3.2, 12.3, 1.2, ivory, 1.4)
            plate(x+j*18.65, y, 10.23, 2.63, 9, 1, water if i in (2,4) else paint,
                  mode=2 if i in (2,4) else 0)
            if warm:
                pipe([(x+20*j, y-17, 8), (x+20*j, y-17, 39),
                      (x+20*j, y-13, 44), (x+20*j, y+13, 44),
                      (x+20*j, y+17, 39), (x+20*j, y+17, 8)], 5, caution)
        for y in (-108, 0, 108):
            plate(34*j, y, 6.4, 53, 1.16, 1, bevel)
    trim("throttle")


def dial():
    # Serrations on the rotary selector, with a recessed pointer.
    rail((0,0,-4), (0,0,1), 47, seam, n=18)
    rim(0,0,2.5,22.9,4.5,2.3,bevel,n=20)
    rail((0,0,1), (0,0,4), 41.3, key, n=18)
    for k in range(18):
        u = c.TAU*k/18
        x,y = 23*math.cos(u),23*math.sin(u)
        rail((x,y,-5.83),(x,y,2.41), 2.75, paint, n=5)
    plate(0,9,4.1,4.7,19.6,1.48,brass,1.5)
    plate(0,9,4.9,1.86,17,1.31,lamp,mode=2)
    trim("dial")



def lower():
    # A shared centre mullion on the lower pair. Only eight millimetres
    # separate the two LCDs. Full side lugs would cover the adjacent glass.
    for s in signs:
        plate(s*41.32, 0, 2.39, 3.12, 76.25, 3.79, blue, .77, .53)
        plate(s*41.22, 0, 4.21, .84, 73.25, .41, bevel)
        plate(0, s*45.54, 2.64, 85.78, 14.26, 5.51, case, 3.08, .75)
        plate(0, s*39.06, 3.06, 78.15, 2.1, 4.12, seam)
        plate(0, s*46.62, 5.2, 41.7, 5.5, 1.45, seam, 2.02)
        for u in signs:
            screw(u*32.3, s*45.58, 5.53, .93)
        for i in range(-2,3):
            plate(i*6.4, s*46.62, 6.1, 1.39, 3.24, .57, bevel)
    # The stock glare lip is deeper than the main bezel.
    plate(0, 51.63, 13.54, 84.3, 6.31, 5.81, case, 2.7, .91)
    plate(0, 51.85, 16.6, 70.51, 1, 1.21, bevel)
    trim("lower")


def lever():
    # Parallel throttle grips. The two removable halves meet on the
    # diagonal and clamp around the existing orange drive lever.
    plate(0, -.38, 0, 60.46, 48.37, 74.54, blue, 4.1, 1.59)
    plate(0, 17.56, 0, 62.89, 19.25, 76.79, key, 6.76, 2.46)
    for i in range(-4,5):
        z = i*7.26+1.6
        rail((-27,26.5,z),(27,26.5,z),3.26,case,n=7)
    plate(0, 1, 37.7, 55.62, 40.58, 4.46, paint, 5.38, 1.3)
    plate(0, .35, 40.39, 52.72, 34.73, 4.82, key, 5.3, 1.23)
    for s in signs:
        for k in signs:
            screw(s*20.18, k*11.52, 42.95, .87)
        plate(s*30.04,-7.71,.71,3.53,25.4,70.12,caution,1.36,.93)
        plate(s*29.94,-13.27,.71,4.15,4.71,66.32,key,1.23)
    plate(0, 1, 42.36, 20.52, 20.52, 4.13, seam, 5)
    rail((0,.42,43.3),(0,.42,46.61),16.48,caution,n=16)
    rail((0,.42,46.61),(0,.42,47.34),11.75,brass,n=16)
    plate(0, .4, 47.54, 6.4, 1.74, .51, lamp, mode=2)
    # Split locking collar under each grip.
    plate(0, -29.43, 1.5, 36, 17.73, 42.71, case, 7.03, 1)
    plate(0, -29.66, 1.5, 37, 5.37, 45.74, bevel, 2.64, 1)
    plate(0, -52.38, -.66, 30.45, 31.02, 42.2, seam, 6.62, 1.01)
    for j in range(5):
        h = -64.43+5.32*j
        plate(0,h,-.53,40.25-.97*j,3.28,51.8-.61*j,case,1.42,.91)
    trim("lever")


def handle():
    # Two-sided yoke, recessed thumb controls and a centre lock.
    plate(0, -2.6, 1.5, 150, 40.36, 56, key, 9.21, 2.53)
    plate(0, 19.24, 4, 136.74, 20.55, 61, blue, 7.08, 2.35)
    plate(0, 19.45, 34.81, 113.24, 3.82, 2.52, bevel, 1.43)
    plate(0, 26.79, 4.27, 73.08, 6.53, 55.08, seam, 2.71)
    for j in range(6):
        z=-11.83+j*6.33
        rail((-27,30.1,z),(27,30.1,z),2.74,case,n=6)
    for s in signs:
        x=54.18*s
        plate(x, 2.41, 32.95, 38.76, 34.62, 11, paint, 6.44, 2.52)
        rim(x,3.94,39.48,13.6,4,3.3,case,n=15)
        rail((x,3.94,38.42),(x,3.94,43.8),19.1,caution if s<0 else key,n=14)
        plate(x,4.78,43.82,8,1.71,1.08,ivory)
        plate(76.34*s, -4, .5, 7.93, 33.16, 53.7, case, 3.6, 1.19)
        screw(28.51*s, 0, 29.68)
        for j in range(3):
            plate(16.82*s, 11.54-3.56*j, 29.76, 4.64, 1.52, .7, bevel)
    plate(0,-43.72,-1.13,43.6,52.24,48.8,case,9.76,2.12)
    for i in range(4):
        h=-60.33+10.82*i
        plate(0,h,-1.04,49.7,5.06,51.7,key,2.37,.93)
    rim(0, -4.34, 30.1, 13, 6, 2.33, bevel, n=17)
    rail((0,-4.34,29.2),(0,-4.34,32.51),22.17, seam, n=17)
    plate(0,-4.32,32.45,9.32,2.12,.77,water,mode=2)
    # A single hand on this grip must still leave the inner edges of
    # the pitch and gear repeaters visible from the fixed eye point.
    for v in c.bm.verts:
        v.co.x *= .645
    trim("handle")


def rocker():
    # Leave two narrow slots over the existing blue and amber telltales.
    plate(0,0,-.42,85.71,46.62,7.56,blue,4.3,1.41)
    plate(0,0,3.51,79.81,40.6,4.18,seam,3.81,1)
    for s in signs:
        x=18.28*s
        plate(x,0,6.62,31.68,32.48,6,key,3,1.22)
        plate(x,-6,9.41,29.07,17.12,6.37,paint,3.19,1.33)
        plate(x,8.4,9.21,22.11,5.11,3.35,seam,2.4)
        plate(x,8.38,11.57,16.8,2.5,1.66,water if s>0 else lamp,mode=2 if s>0 else 0)
        plate(x,-6.7,12.61,7.34,1.49,1.23,ivory)
    trim("rocker")


face("primary", 291, 165)
face("wing", 130, 145)
lower()
rocker()
handle()
lever()
crown()
mullion()
throttle()
dial()

if '--' in sys.argv:
    # Spread the individual subassemblies out on a single workbench.
    for j, ob in enumerate(c.parts):
        x, y = divmod(j, 3)
        ob.location = (x*.48, 0, y*.39)
    bpy.ops.object.select_all(action='SELECT')
    c.scene.unit_settings.length_unit = 'MILLIMETERS'
    for area in bpy.context.screen.areas:
        if area.type != 'VIEW_3D':
            continue
        space = area.spaces.active
        space.shading.color_type = 'MATERIAL'
        space.shading.show_cavity = True
        space.overlay.show_overlays = False
        view = space.region_3d
        view.view_location = (.676, 0, .38)
        view.view_distance = 1.89
        view.view_rotation = Vector((0,1,-.13)).to_track_quat('-Z','Y')
        view.view_perspective = 'ORTHO'
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index('--')+1]).resolve()))

c.pack(c.root/'web/media/descent/inlay.bin')
