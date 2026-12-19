"""Evaluate the keyed rigid assemblies in a saved industrial master.

Check both ramp directions in Blender. For steady rotation also drive each
spindle through a whole turn, including angles beyond the timeline clip.
"""

from collections import Counter
from math import tau

import bpy
from mathutils.bvhtree import BVHTree

scene = bpy.context.scene
arms = [o for o in scene.objects if "intake_sweep" in o]
wheels = [o for o in scene.objects if "kiln_period" in o]
journals = arms + wheels
assert len(arms) in (4, 6) and len(wheels) == 2
assert wheels[0]["kiln_period"] * wheels[1]["kiln_period"] < 0
assert scene.frame_start == 1 and scene.frame_end == 385 and scene.render.fps == 30
scene.frame_set(1)
meshes = {
    o: ([v.co.copy() for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])
    for o in scene.objects
    if o.type == "MESH" and not o.hide_render
}
fixed = [o for o in meshes if o.parent is None]
children = {p: [o for o in meshes if o.parent == p] for p in journals}
assert len(fixed) + 2 * len(journals) == len(meshes)
for pair in children.values():
    assert len(pair) == 2 and sum(m.name.startswith("10 ") for m in pair) == 1
    assert max(m.matrix_world.translation.length for m in pair) < 0.00001


def tree(obj):
    vertices, faces = meshes[obj]
    mat = obj.matrix_world.copy()
    return obj.name, BVHTree.FromPolygons([mat @ v for v in vertices], faces)


collisions = Counter()
first = {}
checks = 0


def test(hubs, static, t):
    global checks
    seen = list(static)
    for hub in hubs:
        moving = [tree(m) for m in children[hub]]
        for name, a in moving:
            for other, b in seen:
                checks += 1
                contacts = a.overlap(b)
                if contacts:
                    first.setdefault((name, other), t)
                    collisions[name, other] += len(contacts)
        seen.extend(moving)


rest = [tree(o) for o in fixed]
samples = [*range(1, 146, 3), *range(151, 241, 6), *range(241, 386, 6)]
for t in samples:
    scene.frame_set(t)
    progress = min(1, (t - 1) / 144, (385 - t) / 144)
    seconds = (t - 1) / 30
    phase = seconds**2 / 9.6 if t <= 145 else seconds - 2.4 - max(0, seconds - 8) ** 2 / 9.6
    for h in arms:
        u = max(0, min(1, (progress - h["stagger"]) / 0.775))
        angle = h["intake_sweep"] * u * u * (3 - 2 * u)
        assert abs(angle - h.rotation_axis_angle[0]) < 0.00002, (t, h.name, angle, h.rotation_axis_angle[0])
    for h in wheels:
        angle = tau * phase / h["kiln_period"]
        assert abs(angle - h.rotation_axis_angle[0]) < 0.00002, (t, h.name, angle, h.rotation_axis_angle[0])
    test(journals, rest, t)

scene.frame_set(145)
static = rest + [tree(o) for p in arms for o in children[p]]
# Continue the dwell independently, spanning both full periods.
for h in wheels:
    h.animation_data_clear()
for t in range(96):
    for h in wheels:
        h.rotation_axis_angle[0] = tau * t * max(abs(w["kiln_period"]) for w in wheels) / (96 * h["kiln_period"])
    bpy.context.view_layer.update()
    test(wheels, static, "turn %d" % t)
for pair, count in collisions.most_common(18):
    print("CONTACT", *pair, "faces", count, "first", first[pair], flush=True)
assert not collisions, scene.name
print(
    "PASS",
    scene.name,
    len(arms),
    "arms",
    len(wheels),
    "spindle pairs of meshes",
    len(samples),
    "frames and 96 rotation samples",
    checks,
    "pairs clear",
)
