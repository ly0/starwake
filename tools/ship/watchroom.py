"""Two occupied rings for the survey port. One sixteenth per casting.

blender --background --factory-startup --python tools/ship/watchroom.py
Optionally append -- path/to/watchroom.blend to save both fitted floors.
"""

import math
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as c
from castings import X, Y, Z, Vector, Matrix, bpy, plate, rail, pipe, signs

arc = math.pi / 16
ice, lamp, amber = 0xACE4F8, 0xFFE2AD, 0xED9D41
carbon, frame, ash, quartz = 0x172229, 0x334650, 0x879092, 0xDAD2B9
walnut, cloth, enamel, oxide = 0x95694C, 0x566C70, 0xD0CABA, 0xB76435


def polar(angle, y, r):
    return Vector((r * math.sin(angle), y, r * math.cos(angle)))


def sweep(a, b, inside, outside, bottom, top, color, mode=0, count=4):
    """Annular strips. Separate chords keep the sill inside the window."""
    for i in range(count):
        d, e = a + (b - a) * i / count, a + (b - a) * (i + 1) / count
        v = [
            polar(theta, y, r)
            for y in (bottom, top)
            for theta, r in ((d, inside), (e, inside), (e, outside), (d, outside))
        ]
        c.skin(
            v,
            [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]],
            color,
            mode=mode,
        )


def turn(a, y, r, w, h, d, color, mode=0):
    m = Matrix.Rotation(a, 3, 'Y')
    p = polar(a, y, r)
    v = [
        p + m @ Vector((u * w / 2, v * h / 2, z * d / 2))
        for z in signs
        for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))
    ]
    c.skin(
        v,
        [[3, 2, 1, 0], [4, 5, 6, 7], [1, 5, 4, 0], [2, 6, 5, 1], [3, 7, 6, 2], [0, 4, 7, 3]],
        color,
        mode=mode,
    )


def pedestal(x, z, y):
    # The operator faces the apron. The chair's frame and head restraint
    # read as separate silhouettes through the gap under the console.
    for j in range(5):
        a = math.tau * j / 5
        rail((x, y + 0.16, z), polar(a, y + 0.057, 0.313) + Vector((x, 0, z)), 0.052, ash, 0.058)
    rail((x, y + 0.03, z), (x, y + 0.483, z), 0.127, frame, n=8)
    plate(x, y + 0.504, z, 0.59, 0.137, 0.555, carbon, 0.044)
    plate(x, y + 0.602, z, 0.574, 0.103, 0.528, cloth, 0.043, 0.02, 1)
    tilt = Vector((0, 0.781, -0.122))
    for s in signs:
        a = Vector((x + s * 0.223, y + 0.51, z - 0.174))
        rail(a, a + tilt, 0.059, ash, 0.064)
        rail((x + s * 0.325, y + 0.511, z), (x + s * 0.325, y + 0.775, z), 0.045, frame)
        plate(x + s * 0.325, y + 0.786, z + 0.053, 0.071, 0.039, 0.366, carbon, 0.015)
    rail((x, y + 0.55, z - 0.213), Vector((x, y + 0.55, z - 0.213)) + tilt, 0.461, cloth, 0.121, 1)
    plate(x, y + 1.399, z - 0.337, 0.391, 0.208, 0.152, carbon, 0.071, 0.018, 1)
    plate(x, y + 1.405, z - 0.252, 0.369, 0.168, 0.045, cloth, 0.049, 0, 1)


def bench(y, r, side):
    """Sloped metal chart desk and the backs of paired pivoting monitors."""
    z = r - 1.056
    x = side * 0.866
    plate(x, y + 0.781, z, 1.735, 0.088, 0.835, ash, 0.028, 0.011)
    plate(x, y + 0.848, z, 1.768, 0.056, 0.843, walnut, 0.022)
    for s in signs:
        u = x + s * 0.678
        plate(u, y + 0.392, z, 0.2, 0.719, 0.739, frame, 0.054)
        plate(u, y + 0.116, z, 0.264, 0.15, 0.754, carbon, 0.038)
        plate(u, y + 0.53, z + 0.381, 0.073, 0.377, 0.021, quartz, 0.009)
        u = x + s * 0.349
        plate(u, y + 1.094, z + 0.124, 0.074, 0.447, 0.068, carbon)
        plate(u, y + 1.33, z + 0.035, 0.648, 0.392, 0.077, frame, 0.033, 0.011)
        plate(u, y + 1.329, z - 0.008, 0.593, 0.336, 0.012, ice, 0.024, 0, 3)
        plate(u, y + 1.296, z + 0.104, 0.315, 0.216, 0.109, carbon, 0.032)
        for k in (-1, 0, 1):
            plate(u, y + 1.305 + k * 0.044, z + 0.162, 0.201, 0.017, 0.009, ash)
        plate(u - 0.266, y + 1.177, z + 0.079, 0.046, 0.015, 0.01, amber, mode=2)
        # Articulated arm and a visible U-shaped service loop.
        rail((u, y + 1.25, z + 0.147), (u, y + 1.035, z + 0.254), 0.064, ash)
        pipe(
            [
                (u + 0.08, y + 1.245, z + 0.163),
                (u + 0.08, y + 1.187, z + 0.232),
                (u + 0.036, y + 0.962, z + 0.252),
                (u - 0.068, y + 0.862, z + 0.163),
            ],
            0.018,
            carbon,
            5,
        )
    plate(x, y + 0.493, z + 0.23, 1.064, 0.528, 0.141, enamel, 0.073)
    plate(x, y + 0.43, z + 0.305, 0.817, 0.196, 0.018, frame, 0.024)
    for i in range(4):
        plate(x, y + 0.386 + i * 0.035, z + 0.322, 0.733, 0.013, 0.021, ash)
    plate(x, y + 0.7, z + 0.311, 0.912, 0.026, 0.036, lamp, mode=2)
    plate(x, y + 0.882, z - 0.213, 0.499, 0.03, 0.193, carbon)
    tag(x + 0.411, y + 0.61, z + 0.304, 0.147)
    tag(x - 0.377, y + 0.61, z + 0.304, 0.137)
    pedestal(x, z - 0.832, y)


def backplane(y, ceiling, r, upper):
    # Equipment wall facing the glazing. A radar repeater on the upper
    # level, movement board downstairs, cable cabinets at either jamb.
    half = r * math.tan(arc)
    height = ceiling - y
    plate(0, y + height * 0.5, r - 0.19, 2 * half, height + 0.11, 0.38, frame)
    plate(0, y + 0.484, r + 0.035, half * 1.12, 0.961, 0.187, ash, 0.076)
    for x in signs:
        plate(x * 0.333, y + 0.517, r + 0.16, 0.645, 0.687, 0.112, enamel, 0.045)
        plate(x * 0.512, y + 0.548, r + 0.222, 0.026, 0.178, 0.022, carbon)
        tag(x * 0.267, y + 0.783, r + 0.218, 0.181)
    plate(0, y + 1.601, r + 0.102, 1.554, 1.151, 0.242, carbon, 0.073, 0.024)
    plate(
        0,
        y + 1.601,
        r + 0.238,
        1.439,
        1.026,
        0.043,
        ice if upper else lamp,
        0.033,
        0,
        3 if upper else 4,
    )
    plate(0, y + 2.13, r + 0.335, 1.501, 0.067, 0.246, ash, 0.021)
    for s in signs:
        x = s * (half - 0.257)
        plate(x, y + 1.265, r + 0.14, 0.429, 2.519, 0.314, carbon, 0.043)
        plate(x, y + 0.315, r + 0.31, 0.388, 0.436, 0.045, oxide, 0.042)
        for j in range(7):
            h = y + 0.713 + j * 0.249
            plate(x, h, r + 0.297, 0.401, 0.213, 0.078, frame if j % 3 else ash, 0.018)
            plate(x - 0.05, h, r + 0.341, 0.218, 0.074, 0.012, carbon)
            plate(x + 0.133, h, r + 0.342, 0.027, 0.024, 0.019, amber if j % 3 == 0 else ice, mode=2)
            plate(x + 0.133, h - 0.041, r + 0.342, 0.029, 0.014, 0.021, quartz if j % 3 else oxide)
            for k in range(3):
                plate(x - 0.109 + k * 0.051, h - 0.024, r + 0.349, 0.022, 0.036, 0.007, ash)
            if j % 2 == 0:
                tag(x + 0.03, h + 0.061, r + 0.343, 0.137)
        tag(x, y + 0.36, r + 0.336, 0.16)
        turn(s * (arc - 0.018), y + height * 0.5, r + 0.28, 0.077, height, 0.068, ash)
    if upper:
        plate(0, ceiling - 0.465, r + 0.112, 1.575, 0.344, 0.161, walnut)
        for i in range(5):
            plate(0, ceiling - 0.576 + i * 0.059, r + 0.199, 1.482, 0.022, 0.037, carbon)
    plate(0, y + 0.096, r + 0.258, 1.478, 0.048, 0.076, lamp, mode=2)


def overhead(y, cap, r, lip, upper):
    # A narrow visor caps the canted glass, with cable trays and an
    # exposed light shelf between the deep radial ribs.
    inner = r - 4.136
    sweep(-arc, arc, inner, lip - 0.078, cap - 0.056, cap + 0.03, frame)
    sweep(-arc, arc, lip - 0.457, lip - 0.133, cap - 0.166, cap - 0.077, ash)
    sweep(-arc, arc, lip - 0.586, lip - 0.447, cap - 0.126, cap - 0.065, walnut)
    sweep(-arc, arc, r - 1.367, r - 1.221, cap - 0.227, cap - 0.053, carbon)
    sweep(-arc, arc, r - 1.344, r - 1.251, cap - 0.236, cap - 0.225, oxide)
    sweep(-arc, arc, r - 2.512, r - 2.419, cap - 0.173, cap - 0.074, ash)
    for s in signs:
        for j in range(2):
            a = s * (0.047 + j * 0.097)
            turn(a, cap - 0.097, r - 0.86, 0.859, 0.072, 1.63, quartz)
            turn(a, cap - 0.101, r - 2.407, 0.673, 0.089, 1.341, ash)
        for j in range(3):
            turn(s * 0.093, cap - 0.161, r - 2.821 + 0.117 * j, 1.21, 0.051, 0.061, frame)
        a = s * 0.097
        turn(a, cap - 0.207, r - 0.707, 1.685, 0.145, 0.448, carbon)
        turn(a, cap - 0.282, r - 0.707, 1.576, 0.055, 0.353, enamel)
        for k in signs:
            d = s * 0.097 + k * 0.041
            turn(d, cap - 0.314, r - 0.716, 0.685, 0.039, 0.221, lamp if upper else ice, 2)
        # Exposed air duct ending at the facade.
        for k in range(2):
            t = s * (arc - 0.017 - k * 0.0094)
            rail(
                polar(t, cap - 0.19, r - 3.534),
                polar(t, cap - 0.222, lip - 0.398),
                0.07,
                ash if k else oxide,
                n=6,
            )
        for rad in (r - 3.22, r - 1.859, r - 0.281):
            turn(s * (arc - 0.026), cap - 0.249, rad, 0.221, 0.053, 0.121, carbon)
    for a in (0, arc):
        turn(a, cap - 0.181, (inner + lip) * 0.5, 0.137, 0.241, lip - inner - 0.297, frame)
        turn(a, cap - 0.306, (inner + lip) * 0.5, 0.146, 0.041, lip - inner - 0.395, quartz)
        rail(polar(a, y, r - 0.212), polar(a, cap - 0.138, lip - 0.277), 0.145, frame, 0.189)
        rail(polar(a, y, r - 0.287), polar(a, cap - 0.128, lip - 0.357), 0.067, walnut, 0.102)
        turn(a, y + 0.461, r - 0.291, 0.318, 0.791, 0.281, ash)
        turn(a, y + 0.526, r - 0.454, 0.103, 0.634, 0.073, carbon)


def tag(x, y, z, w=0.127):
    plate(x, y, z, w, 0.061, 0.006, walnut, 0.005)
    for i, d in enumerate((0.36, 0.27, 0.32)):
        plate(x - 0.015, y + 0.014 - i * 0.014, z + 0.005, w * d, 0.006, 0.005, quartz)


def access(f, cap, r, upper):
    # Two sliding doors, a deeply recessed jamb and an illuminated
    # release switch. Leave the path to the corridor free of consoles.
    h = cap - f
    z = r - 3.71
    half = (z - 0.092) * math.tan(arc)
    plate(0, f + h / 2, z - 0.218, half * 2, h + 0.092, 0.221, carbon)
    for s in signs:
        x = s * 0.343
        plate(x, f + 1.106, z, 0.662, 2.187, 0.137, ash, 0.087, 0.014)
        plate(x, f + 1.583, z + 0.073, 0.389, 0.916, 0.03, carbon, 0.092)
        plate(x, f + 1.583, z + 0.093, 0.324, 0.836, 0.028, 0x243B4B, 0.074, 0, 1)
        plate(x, f + 1.886, z + 0.112, 0.294, 0.023, 0.012, ice, mode=2)
        plate(x, f + 0.765, z + 0.085, 0.621, 0.109, 0.035, oxide, 0.019)
        plate(x, f + 0.316, z + 0.085, 0.491, 0.503, 0.043, frame, 0.047)
        for j in range(4):
            plate(x, f + 0.219 + j * 0.045, z + 0.118, 0.401, 0.014, 0.032, carbon)
        plate(s * 0.109, f + 1.068, z + 0.102, 0.044, 0.325, 0.071, carbon, 0.015)
        plate(s * 0.788, f + 1.114, z, 0.21, 2.24, 0.492, ash, 0.061)
        plate(s * 0.769, f + 1.057, z + 0.254, 0.051, 1.927, 0.032, carbon)
        plate(s * 0.769, f + 1.057, z + 0.271, 0.016, 1.716, 0.019, lamp, mode=2)
        plate(s * 0.826, f + 1.283, z + 0.296, 0.149, 0.267, 0.074, frame, 0.043)
        plate(s * 0.827, f + 1.32, z + 0.336, 0.118, 0.063, 0.014, ice if upper else amber, mode=2)
        plate(s * (half + 0.921) / 2, f + h / 2, z + 0.016, half - 0.912, h, 0.387, frame)
        for k in range(4):
            plate(
                s * (half + 0.919) / 2,
                f + 0.351 + 0.592 * k,
                z + 0.238,
                half - 0.945,
                0.524,
                0.062,
                ash,
                0.037,
            )
            plate(
                s * (half + 0.923) / 2,
                f + 0.391 + 0.592 * k,
                z + 0.274,
                half - 0.991,
                0.313,
                0.019,
                carbon,
                0.041,
            )
            for i in range(6):
                plate(
                    s * (half + 0.924) / 2,
                    f + 0.285 + 0.592 * k + 0.043 * i,
                    z + 0.292,
                    half - 1.05,
                    0.015,
                    0.029,
                    frame,
                )
            tag(s * 1.068, f + 0.193 + 0.592 * k, z + 0.273)
        # Vertical risers at the wall return, with saddles at each flange.
        for j in range(2):
            x = s * (half - 0.088 - 0.1 * j)
            rail(
                (x, f + 0.083, z + 0.494),
                (x, cap - 0.195, z + 0.494),
                0.071,
                walnut if j else carbon,
                n=8,
            )
        for j in range(4):
            plate(s * (half - 0.145), f + 0.21 + 0.691 * j, z + 0.493, 0.248, 0.057, 0.138, ash, 0.018)
    plate(0, f + 2.293, z + 0.108, 1.716, 0.248, 0.314, carbon, 0.063)
    plate(0, f + 2.294, z + 0.284, 1.061, 0.186, 0.041, frame, 0.019)
    plate(0, f + 2.299, z + 0.315, 0.665, 0.137, 0.024, ice, mode=4)
    plate(0, f + 2.164, z + 0.177, 1.341, 0.036, 0.119, lamp, mode=2)
    plate(0, f + 0.045, z + 0.159, 1.268, 0.043, 0.488, ash)
    if upper:
        for j in range(3):
            plate(0, f + 2.501 + j * 0.081, z + 0.016, 1.801, 0.044, 0.36, walnut)
    for s in signs:
        rail((s * 0.628, f + 0.036, z + 0.638), (s * 0.628, f + 0.036, z + 1.52), 0.039, oxide)
    # Racks face the centre aisle. The lower deck carries a hose and
    # two compressed bottles. The upper has a pair of equipment bays.
    for s in signs:
        a = arc * s * 0.831
        u = r - 1.296
        turn(a, f + 0.826, u, 0.371, 1.605, 1.806, frame)
        turn(a, f + 0.144, u, 0.431, 0.171, 1.866, carbon)
        turn(a, f + 1.635, u, 0.486, 0.093, 1.952, ash)
        for j in range(3):
            rad = u - 0.607 + 0.613 * j
            turn(a, f + 0.892, rad, 0.386, 1.272, 0.56, ash)
            turn(a * 0.853, f + 1.141, rad, 0.023, 0.154, 0.447, carbon)
            turn(a * 0.846, f + 1.166, rad, 0.024, 0.039, 0.196, lamp, 2)
            for k in range(4):
                turn(a * 0.856, f + 0.47 + k * 0.047, rad, 0.033, 0.018, 0.35, carbon)
        if s == 1 or upper:
            turn(a, f + 1.826, u, 0.367, 0.304, 1.273, carbon)
            for j in range(4):
                turn(
                    a * 0.877,
                    f + 1.825,
                    u - 0.401 + 0.213 * j,
                    0.044,
                    0.134,
                    0.122,
                    walnut if j == 2 else frame,
                )
        else:
            for j, x in enumerate((-0.731, -1.068)):
                zc = r - 0.914
                rail((x, f + 0.115, zc), (x, f + 1.053, zc), 0.283, oxide if j else ash, n=12)
                for h0, d in ((0.131, 0.307), (0.722, 0.309), (1.04, 0.269), (1.119, 0.131)):
                    rail((x, f + h0 - 0.043, zc), (x, f + h0 + 0.043, zc), d, carbon, n=10)
                pipe(
                    [
                        (x, f + 1.142, zc),
                        (x, f + 1.266, zc - 0.113),
                        (x, f + 1.27, zc - 0.25),
                        (x, f + 0.843, zc - 0.475),
                    ],
                    0.033,
                    frame,
                    6,
                )
    # Mesh shade stopped partway down over the service hatch.
    a = -0.097 if upper else 0.097
    for j in range(11 if upper else 6):
        v = cap - 0.28 - 0.065 * j
        q = r + (v - f) / (cap - f) * (1.3 if upper else 0.33) - 0.315
        turn(a, v, q, 1.98 if upper else 1.748, 0.022, 0.102, ash)
    for s in signs:
        rail(
            polar(a + s * 0.073, cap - 0.163, r + 0.002),
            polar(a + s * 0.071, cap - 1.0, r - 0.152),
            0.014,
            carbon,
        )


# Sectors count clockwise from the local +Z meridian.
service = ((1, 2, 6, 9, 12, 14), (0, 3, 7, 10, 14))


def watch(upper, aisle):
    floor, cap, r, lip = (33.293, 36.406, 11.31, 12.61) if upper else (29.421, 32.109, 10.26, 10.59)
    sweep(-arc, arc, r - 4.156, r - 0.049, floor - 0.064, floor, carbon)
    sweep(-arc, arc, r - 3.607, r - 1.992, floor, floor + 0.026, ash)
    sweep(-arc, arc, r - 0.257, r - 0.032, floor, floor + 0.215, frame)
    sweep(-arc, arc, r - 0.313, r - 0.046, floor + 0.215, floor + 0.258, walnut)
    sweep(-arc, arc, r - 0.414, r - 0.222, floor + 0.026, floor + 0.134, carbon)
    sweep(-arc, arc, r - 0.317, r - 0.254, floor + 0.227, floor + 0.243, amber, 2)
    if aisle:
        access(floor, cap, r, upper)
    else:
        backplane(floor, cap, r - 3.864, upper)
        bench(floor + 0.025, r, 1 if upper else -1)
    overhead(floor, cap, r, lip, upper)
    # Leave the second window open for the sight line to the displays.
    for a in (-arc, 0, arc):
        turn(a, floor + 0.48, r - 0.421, 0.056, 0.864, 0.061, carbon)
    for y in (0.465, 0.911):
        sweep(-arc, arc, r - 0.456, r - 0.399, floor + y, floor + y + 0.046, quartz)
    c.finish(("tracon" if upper else "dispatch") + ("-lift" if aisle else ""))


def desk_view():
    for ob in c.parts:
        sectors = service[int(ob.name.startswith("tracon"))]
        select = [i for i in range(16) if (i in sectors) == ob.name.endswith("-lift")]
        for j, i in enumerate(select):
            twin = ob.copy() if j else ob
            twin.rotation_euler.z = math.tau * i / 16
            if j:
                c.scene.collection.objects.link(twin)
    for area in bpy.context.screen.areas:
        if area.type != 'VIEW_3D':
            continue
        view = area.spaces.active
        view.shading.color_type = 'MATERIAL'
        view.shading.show_cavity = True
        view.overlay.show_overlays = False
        view.region_3d.view_location = (0, 0, 32.95)
        view.region_3d.view_distance = 26.4
        view.region_3d.view_rotation = Vector((0.53, 1, -0.24)).to_track_quat('-Z', 'Y')
        view.region_3d.view_perspective = 'PERSP'
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index('--') + 1]).resolve()))


if __name__ == '__main__':
    for upper in (False, True):
        watch(upper, False)
        watch(upper, True)
    if '--' in sys.argv:
        desk_view()
    c.pack(c.root / 'web/media/descent/watchroom.bin')
