"""Blender -b --factory-startup -P tools/ship/shift_stage.py -- tools/academy/art salvage|furnace|slipway"""

import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_cycles import box, cam, ice, mat, output, rod, scene, strip
from bench_module import lead, mint, pipe
from breakwater import (
    align,
    band,
    bpy,
    carbon,
    cobalt,
    copper,
    gilt,
    navy,
    porcelain,
    silver,
    steel,
    sun,
)
from deckworks import atrium, cell, keel
from mathutils import Vector
from reclaimer import wafer


# Each scene uses the same physical assemblies as the production browser.
# Perspective and depth of field change with the scale of the subject.
def salvage():
    with align((0.07, -0.03, 0), 0.16):
        wafer(0, False, cobalt, gilt, ice)
        for s in (-1, 1):
            box((0.525 * s, 0, -0.124), (0.086, 1.27, 0.18), steel)
            for y in (-0.44, 0.32):
                box((s * 0.51, y, 0.04), (0.19, 0.105, 0.092), porcelain, edge=0.012)
                rod((s * 0.545, y, 0.086), 0.021, 0.036, gilt)
        box((0, 0, -0.224), (0.99, 1.4, 0.163), navy)
    with align((-1.08, -0.07, -0.146), 0.16):
        wafer(0, True, lead, copper, sun)
    for x in (0.54, -0.58, -1.7):
        box((x, 0, -0.374), (0.201, 14, 0.21), navy)
        box((x, 0, -0.27), (0.027, 14, 0.03), ice)
    # Active probe on a two-axis slide with feed hose and copper jaws.
    with align((0.218, -0.161, 0.073)):
        for r, z, h, p in (
            (0.168, 0.91, 0.59, porcelain),
            (0.147, 0.617, 0.096, copper),
            (0.13, 0.555, 0.067, lead),
            (0.121, 0.53, 0.042, mint),
            (0.102, 0.45, 0.113, steel),
            (0.067, 0.36, 0.141, copper),
            (0.033, 0.254, 0.093, silver),
            (0.017, 0.183, 0.067, sun),
        ):
            rod((0, 0, z), r, h, p, n=48)
        for k in range(4):
            band(0.169, 0.671 + 0.039 * k, 0.013, 0.024, lead)
        for s in (-1, 1):
            pipe(
                [
                    (0.24 * s, 0.04, 0.83),
                    (0.198 * s, 0.04, 0.5),
                    (0.122 * s, 0.0, 0.29),
                    (0.099 * s, 0, 0.15),
                ],
                0.026,
                copper,
            )
            rod((0.099 * s, 0, 0.139), 0.015, 0.055, steel)
    box((0, 0.006, -0.543), (20, 27, 0.17), carbon)
    for j in range(-7, 10):
        box((1.475, j * 0.529, -0.356), (1.38, 0.508, 0.244), lead)
        box(
            (1.05, j * 0.529, -0.23), (0.082, 0.31, 0.008), sun if j % 3 == 0 else steel
        )
    return (1.84, -3.18, 3.07), (-0.052, -0.17, 0.073), (0.095, -0.175, 0.137), 73, 0.62


def furnace():
    for i, (x, y, z, k) in enumerate(
        (
            (0, -0.25, 0.166, 0),
            (-1.14, 0.03, 0.12, 3),
            (0.96, 0.48, 0.108, 1),
            (-0.43, 1.31, 0.18, 2),
        )
    ):
        with align((x, y, z)):
            cell(k)
            # Split support clamps avoid occluding the mixing key.
            rod((0, 0.06, -0.622), 0.422, 0.121, steel)
            rod((0, 0.06, -0.676), 0.506, 0.073, lead)
            for side in [-1, 1]:
                box((side * 0.383, 0.06, -0.502), (0.14, 0.38, 0.25), steel)
                box((side * 0.383, 0.06, -0.414), (0.159, 0.254, 0.063), gilt)
    for y in (-1.32, 1.99, 3.4):
        box((0, y, -0.49), (17, 0.087, 0.16), cobalt)
        box((0, y, -0.42), (17, 0.036, 0.06), ice)
    for j in range(-9, 14):
        p = 0.234 * j
        rod((p, 0.2, -0.62), 0.113, 3.51, navy, (1.5708, 0, 0))
        rod((p, -1.54, -0.62), 0.077, 0.138, silver, (1.5708, 0, 0))
        for y in (0.84, 0.92, -0.94):
            rod((p, y, -0.62), 0.116, 0.031, copper, (1.5708, 0, 0))
    box((0, 0, -1.046), (21, 23, 0.49), carbon)
    return (2.34, -4.4, 1.78), (-0.157, 0.042, 0.127), (0.05, -0.48, 0.43), 73, 0.42


def slipway():
    with align((0, -0.06, 0.043)):
        atrium(0)
    for i in (0, 1, 2):
        with align((-0.045, 1.48 + i * 1.34, -0.028)):
            keel()
    light = mat("Airlock tungsten", (1, 0.5, 0.19), 0.36, 0.2, 8)
    box((0, 0, -0.748), (18, 38, 0.09), navy)
    for s in (-1, 1):
        x = s * 0.65
        box((0.27 * s, 0, -0.469), (0.14, 17, 0.254), lead)
        box((0.328 * s, 0, -0.352), (0.012, 17, 0.026), sun)
        box((x, 0.92, -0.36), (0.111, 10, 0.304), steel)
        box((s * 0.593, 0, -0.257), (0.037, 14, 0.009), ice)
        for i in range(-5, 12):
            y = i * 0.377
            box((x, y, -0.19), (0.134, 0.19, 0.044), lead)
            box((x, y, -0.166), (0.037, 0.048, 0.012), sun)
            if i >= -1:
                strip((x, y, -0.32), (s * 0.79, y - 0.144, 0.27), 0.036, lead)
                strip((x, y, -0.32), (s * 0.79, y + 0.144, 0.27), 0.036, steel)
                box((s * 0.79, y, 0.293), (0.092, 0.323, 0.059), carbon)
                box((s * 0.736, y, 0.306), (0.019, 0.284, 0.012), light)
        for i in range(5):
            y = i * 0.883 + 0.48
            strip((s * 0.984, y, -0.62), (s * 0.845, y, 0.661), 0.099, navy)
            strip((s * 0.849, y, 0.618), (s * 0.475, y, 0.903), 0.091, steel)
            strip((s * 0.472, y, 0.901), (0, y, 0.901), 0.077, lead)
            strip((s * 0.82, y - 0.03, 0.571), (s * 0.44, y - 0.03, 0.847), 0.015, ice)
    for y in [-2.2, -1.68, -1.16, -0.64]:
        box((0, y, -0.629), (2.8, 0.487, 0.115), lead)
        for j in range(-6, 7):
            box((0.097 * j, y, -0.563), (0.035, 0.017, 0.018), light if j % 4 else ice)
    return (0.63, -3.38, 1.04), (0, 0.156, 0.09), (0.02, -0.24, 0.086), 61, 1.35


name = sys.argv[sys.argv.index("--") + 2]
eye, target, focus, lens, stop = {
    "slipway": slipway,
    "furnace": furnace,
    "salvage": salvage,
}[name]()
for j in range(-11, 11):
    box((j * 0.57, 6.77, 0.41), (0.532, 0.32, 8.6), navy)
    box((j * 0.57, 6.51, 0.34), (0.086, 0.183, 3.55), ice if j % 3 else sun)
for lamp in bpy.data.lights:
    lamp.energy *= 0.52 if name == "slipway" else 0.7
cam.data.type = "PERSP"
cam.location = eye
cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
cam.data.lens = lens
cam.data.dof.use_dof = True
cam.data.dof.focus_distance = (Vector(focus) - cam.location).length
cam.data.dof.aperture_fstop = stop
scene.render.film_transparent = False
scene.cycles.samples = 48
scene.render.resolution_x, scene.render.resolution_y = 1480, 884
scene.render.filepath = str(output / (name + ".webp"))
bpy.ops.render.render(write_still=True)
