"""Blender regression test. Load a dreadnought or auxiliary master, then run this script.
It checks the actual keyed assembly, including both luminous and solid faces.
"""

from collections import Counter
from math import isfinite

import bpy
from mathutils.bvhtree import BVHTree

scene = bpy.context.scene
objects = [o for o in scene.objects if o.type == "MESH" and not o.hide_render]
stroke = "focus_stroke" if any("focus_stroke" in o for o in scene.objects) else "siege_stroke"
journals = [o for o in scene.objects if stroke in o]
assert len(journals) in (4, 6)
scene.frame_set(1)
assert scene.frame_start == 1 and scene.frame_end == 385 and scene.render.fps == 30
statics = [m for m in objects if m.parent is None]
moving = {hub: [m for m in objects if m.parent == hub] for hub in journals}
assert len(statics) + len(journals) * 2 == len(objects)
for k, children in moving.items():
    assert len(children) == 2 and sum(o.name.startswith("10 ") for o in children) == 1
    assert max(o.matrix_world.translation.length for o in children) < 0.00001
    assert 0.56 < k[stroke] < 1.791

meshes = {
    m: ([v.co.copy() for v in m.data.vertices], [tuple(p.vertices) for p in m.data.polygons]) for m in objects
}


def tree(mesh):
    vertices, faces = meshes[mesh]
    matrix = mesh.matrix_world.copy()
    return BVHTree.FromPolygons([matrix @ v for v in vertices], faces)


fixed = [(m.name, tree(m)) for m in statics]
collisions = Counter()
first = {}
count = 0
last = {}
samples = [*range(1, 146, 3), *range(241, 385, 6), 385]
for t in samples:
    scene.frame_set(t)
    seen = []
    for hub in journals:
        a = hub.rotation_axis_angle[0]
        # The in-game heat cycle uses cubic interpolation and the exact
        # same phase offset on the return trip.
        stage = (t - 1) / 144 if t <= 145 else (385 - t) / 144
        u = max(0, min(1, (stage - hub["stagger"]) / 0.775))
        assert abs(a - hub[stroke] * u * u * (3 - 2 * u)) < 0.00002, (t, a, stage)
        assert isfinite(a) and -0.00001 <= a <= hub[stroke] + 0.00001
        if hub in last:
            assert (a - last[hub]) * (1 if t < 241 else -1) > -0.0001
        if t in (145, 241):
            assert abs(a - hub[stroke]) < 0.0001
        if t in (1, 385):
            assert abs(a) < 0.00001
        last[hub] = a
        parts = [(m.name, tree(m)) for m in moving[hub]]
        for name, wing in parts:
            for static, mesh in fixed + seen:
                intersections = wing.overlap(mesh)
                count += 1
                if intersections:
                    collisions[name, static] += len(intersections)
                    first.setdefault((name, static), t)
        seen.extend(parts)
for pair, faces in collisions.most_common(12):
    print("CONTACT", *pair, "faces", faces, "first", first[pair], flush=True)
assert not collisions, scene.name
print("PASS", scene.name, len(journals), "journals", len(samples), "frames", count, "mesh pairs without contact")
