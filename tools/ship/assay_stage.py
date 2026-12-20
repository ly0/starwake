"""Cycles illustrations for the Bluebird district.
blender -b --factory-startup -P tools/ship/assay_stage.py -- tools/academy/art dew|cordon|cask|retort
"""

import sys
from pathlib import Path
from random import Random

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_cycles import box, cam, ice, mat, output, rod, scene, strip
from bench_module import lead, mint, orb, pipe
from breakwater import (
    align,
    band,
    bpy,
    carbon,
    copper,
    gilt,
    navy,
    porcelain,
    silver,
    steel,
    sun,
)
from dewglass import polar, skins, light
from laboratories import Batch, lock, works, hull, iron, opal, brass, frost, enamel
from mathutils import Vector
from retorts import tincture, wheel

glass = mat("Harbour edge", (0.28, 0.81, 1.0), 0.32, 0.36, 6.8)
ember = mat("Pylon", (1.0, 0.27, 0.09), 0.24, 0.22, 10)
zinc = mat("Machined zinc", (0.24, 0.31, 0.4), 0.86, 0.25)
blue = mat("Optical gauge", (0.04, 0.16, 0.25), 0.33, 0.34)


def housing():
    box((0, 0, -1.22), (14, 24, 0.36), navy)
    for j in range(-8, 9):
        x = j * 0.632
        box((x, 4.97, 0.95), (0.6, 0.411, 10), lead)
        box((x + 0.124, 4.726, 1.2), (0.056, 0.095, 7.35), glass if j % 4 else ember)
        for k in range(2):
            box(
                (x + 0.08 * k, 4.66, 0.214 + k * 0.285),
                (0.378, 0.097, 0.034),
                porcelain,
            )
        with align((x, 4.42, 0.831)):
            rod((-0.186, 0, 0), 0.078, 8, copper)
    for i in range(-5, 5):
        y = 0.543 * i
        for s in (-1, 1):
            if s > 0 and y < -0.1:
                continue
            x = s * 1.751
            strip((x, y, -1.11), (x * 1.32, y + 0.104, 1.67), 0.141, steel)
            strip((x, y, -0.411), (x * 1.236, y + 0.051, 1.17), 0.029, ice)
            box((x, y, -0.821), (0.282, 0.47, 0.59), zinc)
            box((x, y, -0.518), (0.084, 0.281, 0.017), sun if i % 3 else mint)


def dew():
    housing()
    for j in range(-1, 4):
        with align((j * 0.188, j * 1.16, -0.018)):
            polar(2, skins[2], light[2], False)
            rod((0, 0, -0.776), 0.52, 0.214, steel, n=12)
            band(0.508, -0.722, 0.048, 0.052, mint)
            for s in [-1, 1]:
                with align((0.558 * s, 0, -0.105)):
                    box((0, 0, -0.362), (0.099, 0.293, 0.523), lead)
                    box((0, 0, -0.101), (0.113, 0.25, 0.06), silver)
                    box((-s * 0.028, 0, -0.054), (0.038, 0.201, 0.053), gilt)
    for s in [-1, 1]:
        x = 0.819 * s
        strip((x - 0.72, -4.44, -0.847), (x + 0.72, 4.44, -0.847), 0.126, carbon)
        strip((x - 0.72, -4.44, -0.772), (x + 0.72, 4.44, -0.772), 0.024, ice)
        pipe(
            [
                (x * 1.978, 1.31, 2.261),
                (x, 1.482, 1.37),
                (s * 0.372, 0.282, 1.23),
                (s * 0.029, 0.018, 1.13),
            ],
            0.083,
            copper,
        )
    for z, r, h, c in [
        (1.37, 0.367, 0.682, porcelain),
        (1.16, 0.425, 0.102, lead),
        (1.093, 0.402, 0.023, glass),
        (1, 0.369, 0.09, steel),
        (0.914, 0.301, 0.073, gilt),
        (0.826, 0.177, 0.137, zinc),
    ]:
        rod((0, 0, z), r, h, c, n=48)
    return (3.523, -2.261, 1.381), (0.084, 0.05, 0.003), (0.272, -0.24, 0.148), 59, 1


def retort():
    housing()
    box((0, 1.043, -0.332), (6.26, 7.21, 0.288), carbon)
    for i in range(-3, 6):
        box((i * 0.486, 0.807, -0.177), (0.469, 5.085, 0.06), blue if i % 2 else zinc)
        box((i * 0.486 + 0.212, 0.807, -0.134), (0.02, 5.085, 0.035), ice)
    with align((-0.198, -0.143, 0.049)):
        wheel(8692, 8581)
        for j in range(3):
            band(
                0.806 + j * 0.068,
                -0.024 - j * 0.035,
                0.053,
                0.056,
                gilt if j == 1 else lead,
            )
    for i in range(-1, 5):
        with align((i * 0.972, 1.33, 0.52), 0.03):
            tincture(3, skins[3], light[3], 0)
    with align((1.024, -0.172, 0.546)):
        tincture(3, skins[3], light[3], 0)
        for s in [-1, 1]:
            rod((0, 0.461 * s, 0), 0.047, 1.44, steel)
            pipe(
                [
                    (0.411, 0.389 * s, 1.165),
                    (0.192, 0.399 * s, 0.828),
                    (0.086, 0.455 * s, 0.427),
                    (0.012, 0.311 * s, -0.141),
                ],
                0.025,
                copper,
            )
    return (
        (2.109, -3.144, 4.565),
        (0.078, -0.044, 0.13),
        (-0.114, -0.136, 0.108),
        75,
        0.97,
    )


def firmament(eye, target, offset, fall, colors):
    # Gas giant and distant stars in camera coordinates. Both angles and
    # curvature come from the physical scale of a sphere behind the plant.
    out = (Vector(target) - Vector(eye)).normalized()
    side = out.cross(Vector((0, 0, 1))).normalized()
    up = side.cross(out)
    sky = Vector(eye) + out * 50
    world = mat("Twilight at the terminator", colors[0], 0, 0.95)
    tree = world.node_tree
    p = tree.nodes.get("Principled BSDF")
    tex = tree.nodes.new("ShaderNodeTexCoord")
    stretch = tree.nodes.new("ShaderNodeVectorMath")
    stretch.operation = "MULTIPLY"
    stretch.inputs[1].default_value = (1, 1, 9)
    tree.links.new(tex.outputs["Generated"], stretch.inputs[0])
    noise = tree.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 8
    noise.inputs["Detail"].default_value = 6
    noise.inputs["Distortion"].default_value = 0.39
    tree.links.new(stretch.outputs[0], noise.inputs["Vector"])
    grad = tree.nodes.new("ShaderNodeValToRGB")
    a, b = grad.color_ramp.elements
    a.position = 0.28
    b.position = 0.704
    a.color = (*colors[0], 1)
    b.color = (*colors[1], 1)
    tree.links.new(noise.outputs["Fac"], grad.inputs[0])
    tree.links.new(grad.outputs[0], p.inputs["Emission Color"])
    tree.links.new(grad.outputs[0], p.inputs["Base Color"])
    p.inputs["Emission Strength"].default_value = 0.58
    layer = tree.nodes.new("ShaderNodeLayerWeight")
    edge = tree.nodes.new("ShaderNodeMath")
    edge.operation = "POWER"
    edge.inputs[1].default_value = 14
    tree.links.new(layer.outputs["Facing"], edge.inputs[0])
    level = tree.nodes.new("ShaderNodeMath")
    level.operation = "MULTIPLY_ADD"
    level.inputs[1].default_value = 38
    level.inputs[2].default_value = 0.41
    tree.links.new(edge.outputs[0], level.inputs[0])
    tree.links.new(level.outputs[0], p.inputs["Emission Strength"])
    gas = orb(sky + side * offset + up * fall, (18,) * 3, world, 6)
    gas.rotation_euler = (0.712, -0.355, 0.13)
    grain = Random(9012)
    stars = Batch("Watch beacons")
    for _ in range(600):
        d = (
            Vector(eye)
            + out * 102
            + side * grain.uniform(-29, 29)
            + up * grain.uniform(-17, 17)
        )
        r = 0.009 + grain.random() ** 10 * 0.064
        stars.push(
            glass if grain.random() < 0.85 else sun,
            [d + side * r, d + up * r, d - side * r, d - up * r],
            [(0, 1, 2, 3)],
        )
    stars.commit()
    bg = (
        scene.world.node_tree.nodes.get("Background") if scene.world.node_tree else None
    )
    if bg:
        bg.inputs["Color"].default_value = (0.0023, 0.004, 0.011, 1)
    scene.world.color = (0.0018, 0.0035, 0.0084)


def cordon():
    works()
    eye = (2.121, -6.61, 2.713)
    target = (-0.163, 0.124, 0.084)
    firmament(eye, target, 12, -13, [(0.002, 0.009, 0.03), (0.193, 0.424, 0.651)])
    craft = Batch("Sentinel flight")
    for x, y, z, s in [
        (-0.08, -2.58, 0.173, 0.128),
        (-0.69, -2.176, -0.023, 0.054),
        (-0.62, -2.412, 0.49, 0.071),
        (0.684, -1.647, 0.024, 0.041),
        (0.851, -1.631, 0.111, 0.031),
    ]:
        hull(
            craft,
            [
                (x + t * s, y, z, w * s, h * s)
                for t, w, h in [
                    (-2, 0.44, 0.26),
                    (-1, 0.565, 0.31),
                    (1.612, 0.354, 0.211),
                    (2.238, 0.18, 0.122),
                ]
            ],
            enamel,
        )
        for i in range(-3, 4):
            craft.pan(
                0,
                x + i * 0.46 * s,
                z + 0.21 * s,
                0.41 * s,
                0.56 * s,
                0.104 * s,
                iron if i % 3 else opal,
                y,
                cut=0.26,
                taper=0.85,
            )
            for d in (-1, 1):
                craft.pan(
                    0,
                    x + i * 0.46 * s,
                    z + 0.136 * s,
                    0.33 * s,
                    0.08 * s,
                    0.058 * s,
                    sun,
                    y + d * 0.371 * s,
                )
                craft.pan(
                    0,
                    x + i * 0.46 * s,
                    z - 0.018 * s,
                    0.431 * s,
                    0.12 * s,
                    0.165 * s,
                    zinc,
                    y + d * 0.394 * s,
                )
        for d in [-1, 1]:
            craft.pan(
                0,
                x - 0.64 * s,
                z,
                0.93 * s,
                0.294 * s,
                0.179 * s,
                opal,
                y + d * 0.559 * s,
            )
            craft.pan(
                0,
                x - 1.941 * s,
                z,
                0.325 * s,
                0.311 * s,
                0.219 * s,
                glass,
                y + d * 0.21 * s,
            )
            craft.pan(
                -0.05,
                x - 3.3 * s,
                z,
                2.618 * s,
                0.014 * s,
                0.014 * s,
                frost,
                y + d * 0.16 * s + 0.05 * x,
            )
    craft.commit()
    for start, stop in [
        ((0.523, -2.197, 0.621), (0.79, -2.166, 0.695)),
        ((0.324, -2.212, 0.521), (0.65, -2.2, 0.609)),
        ((0.66, -2.22, 0.695), (0.77, -2.221, 0.718)),
    ]:
        strip(start, stop, 0.006, ember)
    return eye, target, (0, -0.225, 0.124), 43, 19


def cask():
    lock(0)
    gantry = Batch("Lock survey team")
    # Personnel galleries, interlocks and the service boat mark the size of
    # the sealed reader. Plates follow the curved flanks of the in-game mesh.
    for end in [-1, 1]:
        for j in range(14):
            x = end * (0.608 + j * 0.084)
            y = -0.734 + 0.0093 * j
            gantry.pan(0, x, -0.004, 0.083, 0.061, 0.111, iron, y, cut=0.12)
            gantry.pan(0, x, 0.093, 0.079, 0.058, 0.069, opal, y, cut=0.19)
            for q in range(3):
                gantry.pan(
                    0,
                    x,
                    -0.038 + q * 0.033,
                    0.058,
                    0.012,
                    0.014,
                    glass if j % 5 else sun,
                    y - 0.033,
                )
        for k in range(4):
            gantry.pan(
                0, end * (0.892 + 0.162 * k), 0.398, 0.131, 0.066, 0.049, zinc, -0.388
            )
            gantry.pan(
                0, end * (0.892 + 0.162 * k), 0.429, 0.096, 0.021, 0.021, sun, -0.406
            )
    hull(
        gantry,
        [
            (-1.061, -1.09, 0.208, 0.036, 0.021),
            (-0.941, -1.09, 0.208, 0.067, 0.034),
            (-0.812, -1.09, 0.208, 0.071, 0.038),
            (-0.602, -1.09, 0.208, 0.035, 0.026),
            (-0.524, -1.09, 0.221, 0.029, 0.011),
        ],
        zinc,
    )
    for s in (-1, 1):
        for i in range(6):
            gantry.pan(
                0,
                -0.978 + i * 0.046,
                0.24,
                0.039,
                0.022,
                0.018,
                enamel,
                -1.09 + s * 0.041,
            )
            gantry.pan(
                0,
                -0.978 + i * 0.046,
                0.207,
                0.029,
                0.019,
                0.011,
                glass if i % 3 else sun,
                -1.09 + s * 0.064,
            )
        gantry.pan(0, -1.085, 0.208, 0.069, 0.024, 0.033, glass, -1.09 + s * 0.036)
        gantry.pan(0, -1.251, 0.208, 0.296, 0.003, 0.004, glass, -1.09 + s * 0.036)
    gantry.commit()
    eye = (2.431, -4.02, 2.34)
    target = (-0.316, 0, 0.121)
    firmament(eye, target, -17, 4, [(0.017, 0.007, 0.027), (0.32, 0.119, 0.061)])
    for s in (-1, 1):
        with align((0, s * 1.313, -0.818)):
            box((0, 0, -0.09), (7.76, 0.32, 0.271), lead)
            for j in range(-9, 9):
                x = j * 0.43
                box((x, 0, 0.053), (0.38, 0.293, 0.077), zinc)
                box((x, 0.029, 0.106), (0.2, 0.048, 0.042), glass if j % 3 else sun)
                strip((x, 0, -0.01), (x + 0.13, -s * 1.333, -0.235), 0.071, brass)
    return eye, target, (0.023, -0.551, 0.178), 44, 4.28


args = sys.argv[sys.argv.index("--") + 2 :]
name = args[0]
eye, target, focus, lens, stop = {
    "dew": dew,
    "cask": cask,
    "cordon": cordon,
    "retort": retort,
}[name]()
for lamp in bpy.data.lights:
    lamp.energy *= {"cordon": 0.228, "cask": 0.44, "retort": 0.61, "dew": 0.53}[name]
cam.data.type = "PERSP"
cam.location = eye
cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
cam.data.lens = lens
cam.data.dof.use_dof = True
cam.data.dof.focus_distance = (Vector(focus) - cam.location).length
cam.data.dof.aperture_fstop = stop
scene.render.film_transparent = False
scene.cycles.samples = 6 if "proof" in args else 54
scene.render.resolution_x, scene.render.resolution_y = (
    (714, 426) if "proof" in args else (1480, 884)
)
scene.render.filepath = str(output / (name + ".webp"))
bpy.ops.render.render(write_still=True)
