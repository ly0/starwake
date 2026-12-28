"""Interior kit for the sea lift. Each of eight rooms has a rear wall,
a middle equipment bank and a foreground rail. The last eight cells are
the six side bulkheads plus steel ceiling and deck. Native units are metres.

blender -b --factory-startup --python tools/ship/shiftroom.py -- shiftroom.png
cwebp -q 93 -alpha_q 98 -m 6 -metadata none shiftroom.png -o web/media/yards/shiftroom.webp
Append a second path after the PNG to save the assembled rooms for editing.
"""

from math import pi
from pathlib import Path
from random import Random
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as shop
from castings import bpy, Vector, finish, plate, rail, pipe, signs

ink = 0x141A20
iron = 0x354049
steel = 0x63717A
zinc = 0x9DA5A9
white = 0xD9D8CD
cream = 0xB5A993
oxide = 0x974730
safety = 0xE19746
blue = 0x3D6A81
ivory = 0xF4E9C7
lamp = 0xFFD895
tube = 0xCDFAFF
dawn = 0xFF722B
screen = 0x66C9E7
night = 0x1F526B
lit = {lamp: 4.5, tube: 5.6, dawn: 2.7, screen: 2.1, night: 0.64}
rng = Random(4031)
scene = shop.scene


def rod(a, b, size, material):
    rail(a, b, size, material, n=12)


def vent(x, y, z, w, h):
    plate(x, y, z, w, h, 0.05, ink, 0.046)
    n = max(3, round(h / 0.084))
    for i in range(n):
        plate(x, y + h * ((i + 0.45) / n - 0.5), z + 0.029, w - 0.051, 0.023, 0.069, steel)


def locker(x, y, z, w, h, col):
    plate(x, y + h / 2, z, w, h, 0.42, iron, 0.04, 0.012)
    plate(x, y + 0.52 * h, z + 0.219, w - 0.078, h * 0.893, 0.038, col, 0.052)
    if w > 0.48:
        vent(x, y + h * 0.802, z + 0.247, w * 0.66, 0.24)
    plate(x + w * 0.31, y + h * 0.488, z + 0.27, 0.062, 0.238, 0.072, ink)
    plate(x + w * 0.24, y + h * 0.519, z + 0.311, 0.169, 0.023, 0.036, zinc)
    plate(x - w * 0.197, y + h * 0.67, z + 0.245, w * 0.303, 0.108, 0.03, white)
    plate(x - w * 0.232, y + h * 0.666, z + 0.264, w * 0.192, 0.048, 0.012, steel)


def panel(x, y, z, w, h, on):
    plate(x, y, z, w, h, 0.14, ink, 0.04, 0.012)
    plate(x, y, z + 0.078, w - 0.067, h - 0.077, 0.021, night if on else iron)
    if on:
        plate(x, y + h * 0.315, z + 0.096, w * 0.862, 0.029, 0.013, screen)
        for j in range(6):
            length = rng.uniform(0.08, 0.44) * w
            plate(
                x - 0.411 * w + length / 2,
                y + (0.141 - 0.081 * j) * h,
                z + 0.1,
                length,
                0.021,
                0.015,
                tube if j == 1 else screen,
            )
        for j in range(4):
            height = rng.uniform(0.09, 0.52) * h
            plate(
                x + (0.179 + 0.071 * j) * w,
                y - 0.315 * h + height / 2,
                z + 0.097,
                w * 0.036,
                height,
                0.01,
                dawn if j == 2 else screen,
            )


def passage(x, z, wide=2.1):
    plate(x, 1.383, z, wide + 0.34, 2.766, 0.21, steel, 0.196, 0.031)
    plate(x, 1.315, z + 0.105, wide + 0.14, 2.63, 0.09, ink, 0.162)
    for s in signs:
        q = x + s * wide * 0.251
        plate(q, 1.271, z + 0.149, wide * 0.487, 2.532, 0.083, cream, 0.131, 0.023)
        plate(x + s * wide * 0.328, 1.341, z + 0.203, 0.033, 2.15, 0.026, steel)
        plate(q, 1.687, z + 0.19, wide * 0.292, 0.47, 0.04, ink, 0.08)
        plate(q, 1.694, z + 0.214, wide * 0.245, 0.409, 0.031, night, 0.053)
        plate(q, 0.934, z + 0.211, wide * 0.454, 0.174, 0.037, oxide)
        plate(x + s * wide * 0.491, 2.193, z + 0.206, 0.037, 0.527, 0.062, screen)
    plate(x, 2.914, z + 0.04, 1.07, 0.16, 0.2, iron, 0.023)
    plate(x, 2.911, z + 0.153, 0.915, 0.085, 0.055, lamp)


def vessel(x, y, z, r, h, col):
    rod((x, y, z), (x, y + h, z), r * 2, col)
    for j in (0.09, 0.199, 0.78, 0.88):
        rod((x, y + h * j - 0.06, z), (x, y + h * j + 0.06, z), r * 2 + 0.048, steel if j > 0.2 else iron)
    rod((x, y + h, z), (x, y + h + 0.213, z), r * 0.69, iron)
    plate(x, y + h * 0.545, z + r, r * 0.864, 0.196, 0.022, white)
    plate(x, y + h * 0.573, z + r + 0.015, r * 0.727, 0.056, 0.015, oxide)


def back(k):
    # Generous overscan keeps the mortar between cells out of the atlas.
    plate(0, 2.02, -0.38, 8.74, 4.29, 0.154, iron)
    col = [cream, white, zinc, cream, steel, white, zinc, cream][k % 8]
    for i in range(8):
        x = (i - 3.5) * 1.06
        plate(x, 1.918, -0.291, 1.047, 3.713, 0.049, col, 0.03, 0.009)
        plate(x, 0.78, -0.252, 1.048, 0.163, 0.036, oxide if k % 3 else blue)
        plate(x, 0.51, -0.25, 1.046, 0.074, 0.029, steel)
        plate(x, 0.236, -0.233, 1.042, 0.445, 0.058, iron)
        if (i + k) % 3 == 0:
            vent(x, 2.827, -0.229, 0.922, 0.51)
        if i % 2:
            plate(x - 0.53, 1.873, -0.187, 0.075, 3.741, 0.112, zinc)
    plate(0, 3.59, -0.178, 8.52, 0.429, 0.28, iron, 0.034, 0.012)
    for j in range(4):
        rod(
            (-4.24, 3.49 + j * 0.123, 0.036),
            (4.24, 3.49 + j * 0.123, 0.036),
            0.089,
            steel if j != 2 else oxide,
        )
    for x in (-3.48, -1.09, 0.393, 2.928):
        plate(x, 3.693, 0.096, 0.08, 0.573, 0.091, zinc)
    for x in [-2.63, 0.7] if k % 2 else [-1.53, 2.95]:
        plate(x, 3.321, -0.046, 1.98, 0.138, 0.274, steel)
        plate(x, 3.305, 0.084, 1.825, 0.079, 0.052, lamp if k % 3 else tube)
    if k % 4 == 0:
        passage(-2.124, -0.106)
        for j in range(4):
            locker(0.278 + 0.864 * j, 0.033, -0.022, 0.853, 2.491, white if j != 2 else oxide)
    elif k % 4 == 1:
        for j in range(7):
            x = (j - 3) * 1.075
            panel(x, 1.944, -0.044, 1.018, 0.704, (j + 2 * k) % 4)
            locker(x, 0.013, 0.088, 1.037, 1.174, steel)
            for i in range(3):
                plate(x + 0.124 * i - 0.164, 1.396, -0.123, 0.073, 0.041, 0.034, screen if j % 3 else dawn)
    elif k % 4 == 2:
        for j in range(11):
            x = (j - 5) * 0.721
            z = 0.03 if j % 2 else 0.14
            rod((x, 0, z), (x, 3.694, z), 0.416 if j % 4 else 0.253, [zinc, blue, cream, oxide][j % 4])
            for h in (0.56, 2.626):
                rod((x, h, z), (x, h + 0.101, z), 0.507, iron)
        plate(0, 1.28, 0.443, 8.25, 0.206, 0.088, zinc)
    else:
        passage(1.689, -0.12, 2.438)
        plate(-2.561, 1.751, -0.096, 2.173, 1.328, 0.17, iron, 0.097)
        for i in range(5):
            x = -3.321 + i * 0.377
            for j in range(4):
                y = 1.397 + j * 0.219
                plate(x, y, 0.016, 0.314, 0.146, 0.078, zinc)
                plate(x - 0.088, y, 0.068, 0.047, 0.061, 0.032, dawn if rng.random() < 0.26 else ink)
        pipe(
            [(-1.03, 0, -0.05), (-1.03, 2.43, -0.05), (-1.439, 2.961, -0.05), (-4, 2.961, -0.05)],
            0.205,
            oxide,
        )


def worker(x, z, position):
    # Helmet at 1.81 m. Left hand on the console, elbow out from the
    # ribs. Offset boots and shoulders so a silhouette reads at distance.
    for s in signs:
        foot = x + 0.139 * s
        waist = (x + 0.083 * s, 0.899, z)
        knee = (x + 0.144 * s, 0.49, z + 0.049 * s)
        ankle = (foot, 0.147, z + 0.103 * s)
        rod(waist, knee, 0.194, iron)
        rod(knee, ankle, 0.154, ink)
        plate(foot + 0.019, 0.078, ankle[2], 0.195, 0.156, 0.282, ink, 0.04)
        plate(foot, 0.261, ankle[2], 0.151, 0.044, 0.154, safety)
    plate(x, 0.953, z, 0.373, 0.263, 0.287, iron, 0.057, 0.019)
    plate(x + 0.021, 1.237, z, 0.438, 0.491, 0.324, oxide, 0.075, 0.021)
    plate(x + 0.021, 1.139, z, 0.451, 0.055, 0.332, safety)
    plate(x + 0.03, 1.481, z, 0.195, 0.136, 0.164, ink)
    for s in signs:
        shoulder = (x + 0.028 + 0.203 * s, 1.391, z)
        elbow = (x + 0.336 * s, 1.145, z + 0.09 * s)
        hand = (x + 0.34 * s + 0.074, 1.252 if s > 0 and position else 0.958, z + 0.274)
        rod(shoulder, elbow, 0.141, oxide)
        rod(elbow, hand, 0.128, iron)
        plate(*hand, 0.106, 0.13, 0.099, ink, 0.03)
    plate(x + 0.034, 1.618, z, 0.26, 0.297, 0.256, iron, 0.062, 0.026)
    plate(x + 0.034, 1.697, z, 0.309, 0.154, 0.299, ivory, 0.052, 0.021)
    plate(x + 0.051, 1.647, z + 0.039, 0.32, 0.037, 0.343, safety, 0.012)
    plate(x + 0.078, 1.594, z + 0.139, 0.194, 0.083, 0.055, ink, 0.02)


def rack(k):
    if k in (1, 5):
        start = -3.7 if k == 1 else -2.3
        for j in range(4):
            x = start + 0.596 + j * 1.244
            plate(x, 0.482, 0, 1.223, 0.954, 0.77, steel, 0.04)
            plate(x, 0.953, 0.012, 1.235, 0.081, 0.892, zinc)
            for y in (0.32, 0.67):
                plate(x, y, 0.391, 1.092, 0.281, 0.044, iron)
                plate(x, y + 0.083, 0.416, 0.22, 0.042, 0.039, zinc)
            plate(x, 1.168, 0.12, 0.116, 0.369, 0.101, iron)
            panel(x, 1.459, 0.11, 1.122, 0.568, (j + k) % 3)
        if k == 1:
            worker(2.082, 0.056, True)
        else:
            for x in (-3.651, 3.48):
                locker(x, 0, 0, 0.799, 2.162, blue)
    elif k in (2, 4, 6):
        side = 1 if k == 4 else -1
        for j in range(3):
            x = side * (3.03 - j * 1.102)
            h = 2.531 - j * 0.366
            vessel(x, 0.093, 0.059, 0.446, h, [zinc, iron, cream][j])
            pipe(
                [
                    (x, h + 0.259, 0.059),
                    (x, h + 0.58, 0.059),
                    (x + side * 0.27, h + 0.835, 0.059),
                    (x + side * 0.27, 4, 0.059),
                ],
                0.143,
                safety,
            )
        for i in range(4):
            right = -side * (3.7 - i * 0.501)
            rod((right, 0.123, 0.098), (right, 4.02, 0.098), 0.226, steel if i != 1 else oxide)
        for y in (0.454, 0.952):
            rod((-4.08, y, 0.681), (4.08, y, 0.681), 0.052, safety)
        for i in range(6):
            x = (i - 2.5) * 1.34
            rod((x, 0.03, 0.681), (x, 0.965, 0.681), 0.069, iron)
    else:
        side = 1 if k == 0 else -1
        for j in range(4):
            x = side * (0.456 + j * 0.966)
            locker(x, 0.025, 0, 0.932, 1.311 + j % 2 * 0.698, steel if j % 2 else oxide)
        if k == 3:
            worker(0.523, 0, False)
        if k == 7:
            for j in range(3):
                x = 1.16 + j * 0.842
                plate(x, 0.372, 0, 0.739, 0.744, 0.551, oxide, 0.035, 0.029)
                for s in signs:
                    plate(x + s * 0.22, 0.37, 0.282, 0.067, 0.741, 0.043, ink)
    # Cable supports project from the ceiling and the end pillars.
    for s in signs:
        x = s * (3.13 + 0.128 * ((k + 2 * s) % 4))
        plate(x, 2.017, 0.083, 0.18, 4.089, 0.341, steel, 0.027, 0.012)
        plate(x, 2.898, 0.076, 0.53, 0.324, 0.346, iron, 0.073)
        rod((x, 2.835, 0.277), (x - s * 0.987, 3.911, 0.277), 0.104, iron)
    for i in range(3):
        y = 3.105 + i * 0.137
        rod((-4.103, y, 0.311), (4.103, y, 0.311), 0.103, steel if i % 2 else ink)
    x = 0.892 if k % 2 else -0.946
    plate(x, 3.079, 0.373, 2.924, 0.198, 0.359, iron, 0.039)
    plate(x, 3.012, 0.559, 2.746, 0.057, 0.081, lamp if k in (0, 3, 5, 7) else tube)


def foreground(k):
    if k in (0, 3, 7):
        x = -2.1 if k == 3 else 1.086
        panel(x, 1.44, 0.133, 1.118, 0.619, k != 7)
        plate(x, 1.149, 0.081, 0.164, 0.581, 0.189, iron)
        plate(x, 0.993, 0.224, 2.414, 0.085, 0.76, cream)
        for s in signs:
            locker(x + s * 0.802, 0.0, 0.14, 0.754, 0.94, steel)
    if k in (1, 6):
        at = -1.786 if k == 1 else 1.293
        worker(at, 0.164, k == 1)
        plate(at + 0.488, 0.692, 0.644, 0.771, 1.342, 0.264, steel, 0.036)
        plate(at + 0.488, 1.082, 0.783, 0.706, 0.329, 0.035, ink)
        for j in range(5):
            plate(at + 0.275 + j * 0.104, 1.065, 0.801, 0.073, 0.066, 0.039, screen if j % 2 else zinc)
    if k in (2, 3, 5):
        x = 1.737 if k != 2 else -2.063
        for y in (0.27, 0.697, 1.068):
            rod((x - 0.93, y, 0.26), (x + 0.93, y, 0.26), 0.093, steel)
        for s in signs:
            rod((x + s * 0.88, 0, 0.267), (x + s * 0.88, 3.96, 0.267), 0.124, ink)
        if k == 5:
            for j in range(3):
                vessel(x + (j - 1) * 0.517, 0.117, 0.037, 0.219, 1.28, oxide if j == 2 else blue)
        else:
            for j in range(3, 10):
                y = 0.351 + 0.341 * j
                rod((x - 0.88, y, 0.26), (x + 0.88, y, 0.26), 0.05, iron)
    if k in (4, 7):
        x = 1.423 if k == 7 else -2.136
        pipe([(x, 0, 0), (x, 2.2, 0), (x + 0.47, 2.66, 0), (3.941, 2.66, 0)], 0.188, iron)
        rod((x - 0.48, 1.617, 0), (x + 0.231, 1.617, 0), 0.111, steel)
        for y in (0.261, 1.293, 1.926):
            rod((x, y, 0), (x, y + 0.097, 0), 0.275, safety)
    # A balustrade sits a little below eye level. A hand's width of
    # unpainted steel shows on the cap.
    for i in range(6):
        x = (i - 2.5) * 1.594
        rod((x, 0, 0.84), (x, 1.038, 0.84), 0.069, ink)
    rod((-4.16, 1.013, 0.84), (4.16, 1.013, 0.84), 0.065, zinc if k % 2 else safety)
    rod((-4.16, 0.575, 0.84), (4.16, 0.575, 0.84), 0.046, iron)
    if k % 3 == 0:
        for i in range(3):
            x = -3.812 + i * 0.182
            rod((x, 0, 0.843), (x, 4, 0.843), 0.118, steel if i else oxide)
    plate(0, 3.846, 0.027, 8.133, 0.414, 0.281, ink)
    for x in (-3.19, 2.364):
        direction = 1 if x < 0 else -1
        rod((x, 3.8, 0.072), (x + 0.63 * direction, 3.198, 0.072), 0.118, steel)


def endcap(k):
    if k < 6:
        back(11 + k)
        if k % 2 == 0:
            rod((-4.206, 1.027, 0.473), (4.206, 1.027, 0.473), 0.078, steel)
    else:
        plate(0, 2.05, -0.306, 8.69, 4.252, 0.133, iron)
        for i in range(14):
            x = (i - 6.5) * 0.621
            for j in range(4):
                plate(x, 0.535 + j * 1.009, -0.218, 0.604, 0.992, 0.071, steel, 0.042)
            if k == 7:
                vent(x, 1.286, -0.163, 0.485, 0.551)
        for s in signs:
            y = 2.036 + s * 1.314
            if k == 6:
                plate(0, y, -0.132, 8.694, 0.462, 0.19, ink)
                for x in (-2.887, 0, 2.887):
                    plate(x, y, -0.011, 2.149, 0.191, 0.121, tube)
            else:
                plate(0, y, -0.127, 8.537, 0.062, 0.039, safety)


def exposure():
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 19
    scene.cycles.max_bounces = 3
    scene.cycles.use_denoising = True
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.seed = 74
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 9
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = 2048
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.view_settings.view_transform = "AgX"
    scene.world = bpy.data.worlds.new("Blue workshop skylight")
    scene.world.color = (0.107, 0.159, 0.242)
    for (key, _), material in shop.palette.items():
        material.use_nodes = True
        shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        shader.inputs["Base Color"].default_value = material.diffuse_color
        shader.inputs["Roughness"].default_value = 0.43
        shader.inputs["Metallic"].default_value = 0.42 if key in (iron, steel, zinc) else 0.13
        if key in lit:
            shader.inputs["Emission Color"].default_value = material.diffuse_color
            shader.inputs["Emission Strength"].default_value = lit[key]
        else:
            tree = material.node_tree

            # The sheet is small enough that grime and contact darkening
            # must survive a three-pixel footprint. Use object metres.
            def node(kind, x, y):
                b = tree.nodes.new("ShaderNode" + kind)
                b.location = (x, y)
                return b

            tc = node("TexCoord", -1170, -40)
            noise = node("TexNoise", -967, -40)
            noise.inputs["Scale"].default_value = 5.8
            noise.inputs["Detail"].default_value = 4.5
            tree.links.new(tc.outputs["Object"], noise.inputs["Vector"])
            wear = node("MapRange", -714, -70)
            wear.inputs["From Min"].default_value = 0.27
            wear.inputs["From Max"].default_value = 0.729
            wear.inputs["To Min"].default_value = 0.328
            wear.inputs["To Max"].default_value = 1.24
            tree.links.new(noise.outputs["Fac"], wear.inputs["Value"])
            ao = node("AmbientOcclusion", -716, 204)
            ao.inputs["Color"].default_value = material.diffuse_color
            ao.inputs["Distance"].default_value = 0.43
            ao.samples = 4
            stain = node("MixRGB", -447, 151)
            stain.blend_type = "MULTIPLY"
            stain.inputs[0].default_value = 1
            tree.links.new(ao.outputs["Color"], stain.inputs[1])
            tree.links.new(wear.outputs["Result"], stain.inputs[2])
            tree.links.new(stain.outputs[0], shader.inputs["Base Color"])
            bump = node("Bump", -457, -167)
            bump.inputs["Strength"].default_value = 0.381
            bump.inputs["Distance"].default_value = 0.039
            tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
            tree.links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    for i, part in enumerate(shop.parts):
        k = i % 8
        x = (k % 4 - 1.5) * 8.8
        z = (3 - i // 4) * 4.4 + 0.133
        part.location = (x, 0, z)
        key = bpy.data.lights.new("Canopy %02d" % i, "AREA")
        key.energy = 164 if i < 8 else 122
        key.shape = "RECTANGLE"
        key.size = 3.8
        key.size_y = 0.473
        key.color = (1.0, 0.727, 0.46) if k % 3 else (0.55, 0.823, 1.0)
        spot = bpy.data.objects.new(key.name, key)
        scene.collection.objects.link(spot)
        spot.location = (x + (1 if k % 2 else -1) * 0.978, -1.643, z + 3.768)
        spot.rotation_euler = (0.809, 0, 0)
    eye = bpy.data.cameras.new("Elevation")
    eye.type = "ORTHO"
    eye.ortho_scale = 35.2
    camera = bpy.data.objects.new("Lamproom contact sheet", eye)
    scene.collection.objects.link(camera)
    camera.location = (0, -20, 0)
    camera.rotation_euler = (pi / 2, 0, 0)
    scene.camera = camera


def arrange():
    # Two banks of four assembled rooms, side walls below.
    for i, ob in enumerate(shop.parts):
        k = i % 8
        layer = i // 8
        ob.location = (
            (k % 4 - 1.5) * 9.421,
            [3.87, 1.946, 0, 4][layer],
            (1 - k // 4 - (2 if layer == 3 else 0)) * 4.781,
        )
    for ob in scene.objects:
        if ob.type in ("CAMERA", "LIGHT"):
            ob.hide_set(True)
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.shading.color_type = "MATERIAL"
            space.shading.light = "STUDIO"
            space.overlay.show_overlays = False
            view = space.region_3d
            view.view_rotation = Vector((0.11, 1, -0.137)).to_track_quat("-Z", "Y")
            view.view_location = (0, 1.8, -0.211)
            view.view_distance = 27
            view.view_perspective = "PERSP"


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :]
    for group, build in enumerate((back, rack, foreground, endcap)):
        for room in range(8):
            build(room)
            finish("%s %02d" % (("Bulkhead", "Machines", "Rail", "Liner")[group], room + 1))
    exposure()
    scene.render.filepath = str(Path(args[0]).resolve())
    bpy.ops.render.render(write_still=True)
    if len(args) > 1:
        arrange()
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(args[1]).resolve()))
