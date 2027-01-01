"""Bake diffuse light on an assembled command deck, with no window image.

node tools/ship/watchlayout.mjs 3 deck.json
blender -b --factory-startup -P tools/ship/watchlight.py -- deck.json deck.png
cwebp -m 6 -q 94 -metadata none deck.png -o web/media/bridge/watch24.webp
cwebp -m 6 -q 91 -resize 2048 1024 -metadata none deck.png -o web/media/bridge/watch24-low.webp
Each deck keeps the optical centre of its own pilot seat.
"""

import json
import math
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import watchfloor as parts
from castings import bpy, scene, Matrix, Vector, palette, parts as racks


def tint(rgb):
    return tuple(((rgb >> channel & 255) / 255) ** 2.2 for channel in [16, 8, 0])


def diffuse(name, light=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    g = m.node_tree
    g.nodes.clear()
    end = g.nodes.new("ShaderNodeOutputMaterial")
    if light:
        shader = g.nodes.new("ShaderNodeEmission")
        shader.inputs["Color"].default_value = (*tint(light), 1)
        shader.inputs["Strength"].default_value = 6.0
    else:
        shader = g.nodes.new("ShaderNodeBsdfDiffuse")
        shader.inputs["Color"].default_value = (0.56, 0.56, 0.56, 1)
    g.links.new(shader.outputs[0], end.inputs[0])
    return m


def assemble(plan):
    block = []
    faces = []
    ids = []
    for b in plan["blocks"]:
        t = b["placement"]["elements"]
        matrix = Matrix([t[k : k + 4] for k in range(0, 16, 4)]).transposed()
        base = len(block)
        for x in (-0.5, 0.5):
            for y in (-0.5, 0.5):
                for z in (-0.5, 0.5):
                    block.append(matrix @ Vector((x, y, z)))
        for quad in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
            faces.append([base + v for v in quad])
            ids.append(b["paint"] if b["mode"] >= 2 else 0)
    # Rolled handrails and cable runs must occlude the same rays in
    # the light field as they do on the deck.
    sides = 16
    for part in plan["tubes"]:
        t = part["placement"]["elements"]
        matrix = Matrix([t[k : k + 4] for k in range(0, 16, 4)]).transposed()
        base = len(block)
        light = part["paint"] if part["mode"] >= 2 else 0
        for y in (-0.5, 0.5):
            for i in range(sides):
                a = math.tau * i / sides
                block.append(matrix @ Vector((0.5 * math.sin(a), y, 0.5 * math.cos(a))))
        faces.append([base + i for i in reversed(range(sides))])
        faces.append([base + sides + i for i in range(sides)])
        ids.extend([light, light])
        for i in range(sides):
            a, b = base + i, base + (i + 1) % sides
            faces.append([a, b, b + sides, a + sides])
            ids.append(light)
    mesh = bpy.data.meshes.new("Galleries")
    mesh.from_pydata(block, [], faces)
    materials = {key: diffuse("Irradiance", key) for key in sorted(set(ids))}
    for mat in materials.values():
        mesh.materials.append(mat)
    indices = {key: i for i, key in enumerate(materials)}
    for p, i in zip(mesh.polygons, ids):
        p.material_index = indices[i]
    structure = bpy.data.objects.new("Command bridge", mesh)
    structure.rotation_euler.x = math.pi / 2
    scene.collection.objects.link(structure)

    parts.seat()
    parts.console()
    parts.compartment()
    kit = {ob.name: ob for ob in racks}
    panel = diffuse("Display", 0x479AC7)
    for ob in racks:
        ob.hide_render = True
        for i, (_, mode) in enumerate(palette):
            if i >= len(ob.data.materials):
                break
            ob.data.materials[i] = panel if (mode & 7) >= 2 else materials[0]
    turn = Matrix.Rotation(math.pi / 2, 4, "X")

    def install(name, placement):
        copy = kit[name].copy()
        copy.hide_render = False
        copy.matrix_world = turn @ placement
        scene.collection.objects.link(copy)

    for post in plan["stations"]:
        root = Matrix.Translation((post["x"], post["y"], post["z"])) @ Matrix.Rotation(post["yaw"], 4, "Y")
        # The crew move. Only the fixed structures can be present
        # in a projection indexed by the pilot's view ray.
        if post["kind"] in kit:
            install(post["kind"], root)


def fixtures(plan):
    def fill(position, target, radius, watts, rgb):
        light = bpy.data.lights.new("Light well", "AREA")
        light.shape = "DISK"
        light.size = radius
        light.energy = watts
        light.color = tint(rgb)
        source = bpy.data.objects.new(light.name, light)
        scene.collection.objects.link(source)
        lift = Matrix.Rotation(math.pi / 2, 4, "X")
        source.location = lift @ Vector(position)
        axis = lift @ (Vector(target) - Vector(position))
        source.rotation_euler = axis.to_track_quat("-Z", "Y").to_euler()

    d = plan["depth"]
    ceiling = plan["top"]
    source = plan["table"]
    for light in plan["wells"]:
        x, y, z = light["x"], light["y"], light["z"]
        fill((x, y - 0.045, z), (x, y - 1, z), 0.63, 41, light["tint"])
    # Spill from a cold forward window, the map and distance lights.
    fill((0, ceiling * 0.42, -d - 0.32), (0, -2, 1), d * 0.81, d * d * 4.7, 0xA7CCFF)
    fill((0, plan["floor"] + 0.85, -source), (0, -4, -source), 1.83, 77, 0x4FCEFF)
    for s in (-1, 1):
        # Practical service lights on the upper trunk, with a warm
        # edge through the catwalk below the cool command gallery.
        fill((s * 1.08, 1.88, -0.888), (s * 2.93, -0.18, -1.682), 1.084, 46, 0xD2E5FD)
        fill((s * 2.21, 0.716, -2.396), (s * 3.86, 0.178, -4.063), 0.75, 26, 0xFFAD56)
        if d > 12:
            fill((s * 2.95, 2.64, -8.387), (s * 2.1, -2.52, -5.83), 1.071, 188, 0xCEEDFF)
            fill((s * 4.884, 0.448, -5.855), (s * 3.16, -2.47, -6.493), 0.662, 54, 0xFFBB63)
            fill(
                (s * (plan["radius"] + 0.78), -1.84, -source),
                (s * 4.1, -2.78, -source + 3.5),
                1.5,
                85,
                0x5ABEFF,
            )
        if d > 40:
            # Cool spots wash down the transverse gallery. Warm side
            # light catches the edges of the operators and railing.
            for i in range(3):
                x = s * (1.24 + 3.097 * i)
                fill((x, 9.645, -17.588), (x, 7.128, -19.372), 1.042, 134, 0x9EDAFF)
                fill((x + s * 1.411, 7.694, -17.641), (x - s * 0.84, 7.81, -19.1), 0.713, 69, 0xFFA54A)
            fill((s * 7.625, 5.633, -17.68), (s * 2.368, 6.411, -19.18), 1.172, 58, 0x84B7F6)
            for i in range(4):
                z = -13.72 - 5.19 * i
                x = s * (5.51 - 0.364 * z)
                fill(
                    (x - s * 1.28, 1.811, z),
                    (x, -4.01, z - 2.07),
                    1.803,
                    251,
                    0x79B4FF if i % 2 else 0xE9CC9B,
                )
        elif 15 < d < 21:
            fill((s * 2.69, 2.979, -9.427), (s * 4.317, 3.051, -11.8), 0.947, 93, 0xFDD4AA)
            fill((s * 5.011, 1.354, -13.559), (s * 3.34, -1.813, -15.22), 1.22, 161, 0xC2DBFF)
        elif d > 30:
            # Cross light and soft backlight on each flight control wing.
            for i in range(3):
                x = s * (6.664 + i * 0.891)
                z = -12.79 - 5.113 * i
                y = 1.782 + 0.382 * i
                fill(
                    (x - s * 1.58, y + 2.195, z + 0.392),
                    (x + s * 1.74, y + 1.02, z),
                    1.467,
                    197,
                    0xBDEBFF,
                )
                fill((x + s * 3.41, y + 1.93, z - 1.22), (x, y + 1.33, z + 1.2), 0.73, 85, 0xFFAD67)
                fill((x - s * 1.8, y - 1.3, z - 1.922), (x, -3.78, z + 1.0), 1.52, 177, 0x8CB1FF)
            fill((s * 5.372, 0.057, -19.16), (s * 4.36, -3.314, -20.815), 1.689, 192, 0xB3DEFF)
    for s in (-1, 1):
        fill((s * 1.39, 0.29, -2.984), (s * 3.28, -2.43, -7.6), 1.53, 16, 0xF99E51)
        fill((s * 2.4, 2.117, -7.51), (s * 4.706, -2.53, -7.14), 1.491, 148, 0xA2D9FF)
        for i in range(max(1, round(d / 5))):
            z = -(i + 0.61) * 5.0
            x = s * (3.0 - z * 0.63)
            fill((x - s * 1.37, 0.37, z), (x, -1.888, z), 0.97, 34, 0xFFB875 if i % 2 == 0 else 0x94CCFF)
            if i > 0:
                fill((x - s * 1.4, 3.9, z), (x, 1, z), 1.37, 56, 0xC1CDFF)
        for post in plan["stations"]:
            if post["kind"] == "console" and s * post["x"] > 0:
                x, y, z = post["x"], post["y"], post["z"]
                dx, dz = math.sin(post["yaw"]), math.cos(post["yaw"])
                fill(
                    (x - dx * 0.492, y + 1.18, z - dz * 0.492),
                    (x + dx * 0.357, y + 1.1, z + dz * 0.357),
                    0.584,
                    6,
                    0x61CEFF,
                )


def expose(path, width, samples):
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.044
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 2
    scene.cycles.diffuse_bounces = 2
    scene.cycles.sample_clamp_indirect = 1.3
    scene.cycles.seed = 9763
    scene.render.resolution_percentage = 100
    scene.render.resolution_x = width
    scene.render.resolution_y = width // 2
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "8"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = -0.52
    scene.render.dither_intensity = 0
    world = bpy.data.worlds.new("Skylight")
    world.color = (0.014, 0.033, 0.076)
    scene.world = world
    camera = bpy.data.cameras.new("Command")
    camera.type = "PANO"
    camera.panorama_type = "EQUIRECTANGULAR"
    camera.clip_start = 0.025
    eye = bpy.data.objects.new("Command", camera)
    eye.rotation_euler.x = math.pi / 2
    scene.collection.objects.link(eye)
    scene.camera = eye
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :]
    plan = json.loads(Path(args[0]).read_text())
    assemble(plan)
    fixtures(plan)
    expose(
        Path(args[1]).resolve(),
        int(args[2]) if len(args) > 2 else 6144,
        int(args[3]) if len(args) > 3 else 48,
    )
