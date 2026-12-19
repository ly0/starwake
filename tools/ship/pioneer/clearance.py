"""Check animated bearing clearances in a generated Blender master.
Run with Blender in background mode after loading the generated .blend.
"""

import bpy
from math import tau
from mathutils.bvhtree import BVHTree


scene = bpy.context.scene
objects = [o for o in scene.objects if o.type == "MESH" and not o.hide_render]
shafts = [o for o in scene.objects if "period_seconds" in o]
assert len(shafts) >= 2
scene.frame_set(scene.frame_start)
fps = scene.render.fps
parts = {h: [o for o in objects if o.parent == h] for h in shafts}
for hub, items in parts.items():
    assert len(items) == 2 and sum(o.name.startswith("10 ") for o in items) == 1
    assert max((o.matrix_world.translation.length for o in items)) < 0.0001
fixed = [o for o in objects if o.parent is None]


def tree(mesh):
    # Local triangles with handles for alternate object transforms.
    return ([v.co.copy() for v in mesh.data.vertices], [tuple(f.vertices) for f in mesh.data.polygons])


geo = {m: tree(m) for m in objects}


def form(m):
    points, faces = geo[m]
    mat = m.matrix_world.copy()
    return BVHTree.FromPolygons([mat @ p for p in points], faces)


stators = [(o.name, form(o)) for o in fixed]
total = 0
for i in range(145):
    scene.frame_set(round(1 + scene.frame_end * i / 144))
    rotating = []
    for hub in shafts:
        theta = tau * (scene.frame_current - 1) / (fps * hub["period_seconds"])
        actual = hub.rotation_axis_angle[0]
        assert abs((actual - theta + tau * 0.5) % tau - tau * 0.5) < 0.0001, (theta, actual)
        moving = [(m.name, form(m)) for m in parts[hub]]
        for name, section in moving:
            for other, prior in stators + rotating:
                paired = prior.overlap(section)
                assert not paired, (name, other, len(paired), scene.frame_current)
                total += 1
        rotating.extend(moving)
print("PASS", len(shafts), "shafts, 145 samples, no contact across", total, "mesh pairs")
