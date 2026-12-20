"""Original yard floor illustration. Render in Blender with -- tools/academy/art."""

import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_cycles import cam, output
from firing_room import (
    align,
    band,
    box,
    bpy,
    carbon,
    cobalt,
    gilt,
    guidance,
    ice,
    navy,
    rod,
    sage,
    scene,
    silver,
    steel,
    steps,
    sun,
    verdant,
)
from mathutils import Vector

# Two assembled tracking heads on parallel service sleds.
for index, (x, y, z) in enumerate(((0.52, -0.1, 0), (-1.28, 0.51, -0.095))):
    with align((x, y, z)):
        if not index:
            guidance(True, cobalt, gilt, verdant)
        else:
            guidance(False, sage, silver, verdant)
        rod((0, 0, -0.608), 0.79, 0.082, navy, n=96)
        band(0.731, -0.55, 0.022, 0.022, silver)
        for j, c, s in steps(24):
            rod(
                (0.754 * c, 0.754 * s, -0.563),
                0.012,
                0.02,
                ice if j % 6 == 0 else steel,
                n=8,
            )
        for side in (-1, 1):
            box((0.635 * side, 0, -0.828), (0.194, 18, 0.35), steel)
            box((0.747 * side, 0, -0.785), (0.026, 18, 0.05), sun)
        for k in range(-6, 22):
            box((0, 0.41 * k, -0.833), (1.02, 0.4, 0.244), navy)
            box((0, 0.41 * k, -0.706), (0.845, 0.326, 0.022), carbon, edge=0.007)
box((0, 0, -1.33), (32, 30, 0.2), carbon)
for x in (-4.08, 2.32):
    for i in range(-8, 14):
        box((x, i * 0.51, -0.936), (2.9, 0.503, 0.395), navy)
        box((x, i * 0.51, -0.738), (2.06, 0.05, 0.036), sun if i % 4 == 0 else steel)
for i in range(-12, 8):
    box((0.66 * i, 6.6, 1.3), (0.64, 0.43, 6.2), navy, edge=0.084)
    box((0.66 * i, 6.38, 0.84), (0.057, 0.05, 3.65), ice if i % 5 else sun)
for lamp in bpy.data.lights:
    lamp.energy *= 0.65
cam.data.type = "PERSP"
cam.location = (1.92, -5.7, 2.72)
target = Vector((-0.23, 0, -0.14))
cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
cam.data.lens = 69
cam.data.dof.use_dof = True
cam.data.dof.focus_distance = (Vector((0.52, -0.34, 0.14)) - cam.location).length
cam.data.dof.aperture_fstop = 0.42
scene.render.film_transparent = False
scene.cycles.samples = 48
scene.render.resolution_x, scene.render.resolution_y = 1480, 884
scene.render.filepath = str(output / "refit.webp")
bpy.ops.render.render(write_still=True)
