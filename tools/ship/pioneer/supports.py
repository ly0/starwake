"""Check drive mountings on a reopened Blender carrier.
The motor group contains a separate vertex group per nozzle. Intersect
each group with the rigid structure, excluding all other thrusters,
navigation lights and rotating parts. A shaft touching only its own
glow or another nozzle is not a valid engine mounting.
"""

from mathutils.bvhtree import BVHTree


def attached(scene, n):
    drive = scene.objects["04  Drives"]
    assert len(drive.vertex_groups) == n
    vertices = []
    support = []
    ducts = [[] for _ in range(n)]
    for obj in scene.objects:
        if obj.type != "MESH" or obj.hide_render or obj.parent or obj.name.startswith("10 "):
            continue
        mesh = obj.data
        start = len(vertices)
        mat = obj.matrix_world.copy()
        vertices.extend(mat @ v.co for v in mesh.vertices)
        mesh.calc_loop_triangles()
        if obj != drive:
            support.extend(tuple(start + i for i in tri.vertices) for tri in mesh.loop_triangles)
            continue
        groups = [v.groups[0].group if v.groups else -1 for v in mesh.vertices]
        for tri in mesh.loop_triangles:
            owner = {groups[i] for i in tri.vertices}
            assert len(owner) == 1
            no = next(iter(owner))
            table = support if no == -1 else ducts[no]
            table.append(tuple(start + i for i in tri.vertices))

    def shape(faces):
        # Compact per motor to avoid replicating the whole ship.
        keys = {v for f in faces for v in f}
        lookup = {key: i for i, key in enumerate(keys)}
        return BVHTree.FromPolygons(
            [vertices[i] for i in lookup], [tuple(lookup[i] for i in f) for f in faces], all_triangles=True
        )

    fixed = shape(support)
    counts = []
    for no, faces in enumerate(ducts):
        assert drive.vertex_groups[no].name == "Engine seat %02d" % no and len(faces) > 100
        counts.append(len(fixed.overlap(shape(faces))))
    assert min(counts) > 0, (scene.name, counts)
    return counts


if __name__ == "__main__":
    from pathlib import Path
    import bpy
    import sys

    for file in sys.argv[sys.argv.index("--") + 1 :]:
        bpy.ops.wm.open_mainfile(filepath=str(Path(file).resolve()), load_ui=False, use_scripts=False)
        scene = bpy.context.scene
        print(
            "Mounts",
            Path(file).stem,
            attached(scene, sum(o.name.startswith("Exhaust ") for o in scene.objects)),
            flush=True,
        )
