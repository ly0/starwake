"""Blend the coat and muscles of a quadruped across the moving joints.

Use Blender in background with a single thread and the project's node_modules.
Only the selected sections are fused. The face, antlers and hooves retain
their fine analytic profiles and separate articulations.
"""

import json
import subprocess
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform
from naturalist import Animal, V, X, Y, Z


def continuous(name, points, faces, step, target):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    mesh.update()
    edit = bmesh.new()
    edit.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(edit, faces=edit.faces[:])
    edit.to_mesh(mesh)
    edit.free()
    part = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(part)
    bpy.context.view_layer.objects.active = part
    mesh.remesh_voxel_size = step
    mesh.use_remesh_preserve_volume = True
    bpy.ops.object.voxel_remesh()

    def apply(mod):
        bpy.ops.object.modifier_apply(modifier=mod.name)

    muscle = part.modifiers.new("Blend the scapula and hip", "SMOOTH")
    muscle.factor = 0.71
    muscle.iterations = 7
    apply(muscle)
    tri = part.modifiers.new("Join the new coat", "TRIANGULATE")
    tri.quad_method = "BEAUTY"
    apply(tri)
    if len(part.data.polygons) > target:
        reduction = part.modifiers.new("Conserve contours", "DECIMATE")
        reduction.ratio = target / len(part.data.polygons)
        reduction.use_collapse_triangulate = True
        apply(reduction)
    front = [v.co.copy() for v in part.data.vertices]
    index = [list(f.vertices) for f in part.data.polygons]
    assert len(index) == 2 * len(front) - 4, (len(front), len(index))
    bpy.data.objects.remove(part, do_unlink=True)
    return front, index


def transfer(points, faces, tags, rig, front, index):
    # Project from the old lofts, then diffuse over the new connected
    # surface. The links are averaged in joint space, not by index.
    tree = BVHTree.FromPolygons(points, faces, all_triangles=True)
    n = 9 + len(rig)
    src = np.zeros((len(points), n))
    for j, ((tint, *finish), skin, uv) in enumerate(tags):
        src[j, :9] = [*tint, *finish, *uv]
        for b, w in skin:
            src[j, 9 + b] += w
    table = np.zeros((len(front), n))
    for j, p in enumerate(front):
        point, _, triangle, _ = tree.find_nearest(p)
        a, b, c = faces[triangle]
        u, v, w = barycentric_transform(point, points[a], points[b], points[c], X, Y, Z)
        table[j] = src[a] * u + src[b] * v + src[c] * w
    # Every edge occurs in both directions. Smooth the join without
    # smudging the lighter fetlock or stretching a foot into a calf.
    edges = np.array(index, dtype=np.int32)
    a = edges.ravel()
    b = edges[:, [1, 2, 0]].ravel()
    degree = np.bincount(a)[:, None]
    strength = np.minimum(1.0, np.maximum(0.0, (np.array(front)[:, 1:2] - 0.72) / 1.45))
    mask = 0.138 + 0.74 * strength
    for _ in range(12):
        near = np.zeros_like(table)
        np.add.at(near, a, table[b])
        table += (near / degree - table) * mask
    for row in table:
        ids = np.argsort(-row[9:], kind="stable")[:4]
        weights = [(int(k), float(row[9 + k])) for k in ids if row[9 + k] > 0.0001]
        total = sum(w for _, w in weights)
        assert total > 0.948, total
        yield (
            (V(row[:3]), *row[3:7]),
            [(i, w / total) for i, w in weights],
            tuple(row[7:9]),
        )


def reduce_pelt(vertices, faces, sizes):
    data = json.dumps(
        {
            "vertices": np.asarray(vertices).ravel().tolist(),
            "indices": np.array(faces).ravel().tolist(),
            "sizes": sizes,
        }
    )
    encoded = subprocess.check_output(
        ["node", str(Path(__file__).with_suffix(".mjs"))], input=data.encode()
    )
    return json.loads(encoded)


class Coated(Animal):
    def __init__(self, name):
        super().__init__(name)
        self.muscles = set()

    def coat(self):
        self.muscles.add(len(self.strips) - 1)

    def fuse(self, step=0.027, target=63200, sizes=(9420, 3456)):
        assert self.muscles
        base, separate = Animal("undercoat"), Animal("rest")
        for i, (start, first, rings, n, *options) in enumerate(self.strips):
            builder = base if i in self.muscles else separate
            count = (rings + 1) * n
            delta = len(builder.points) - start
            builder.strips.append(
                (len(builder.points), len(builder.faces), rings, n, *options)
            )
            builder.points.extend(self.points[start : start + count + 2])
            builder.labels.extend(self.labels[start : start + count + 2])
            for tri in self.faces[first : first + 2 * count]:
                builder.faces.append(tuple(j + delta for j in tri))
        front, idx = continuous(self.name, base.points, base.faces, step, target)
        labels = transfer(base.points, base.faces, base.labels, self.joints, front, idx)
        start = len(separate.points)
        self.points = separate.points + front
        self.labels = separate.labels + list(labels)
        self.faces = separate.faces + [tuple(j + start for j in t) for t in idx]
        self.strips = separate.strips
        self.shells = len(self.strips) + 1
        self.distance = [
            (np.array(level, dtype="<u2") + start).tobytes()
            for level in reduce_pelt(front, idx, sizes)
        ]
        print("Fused surface", len(front), "vertices", len(idx), "facets")

        return start

    def levels(self, mesh, skip, threshold):
        return super().levels(mesh, skip, threshold) + self.distance[int(skip > 2.5)]
