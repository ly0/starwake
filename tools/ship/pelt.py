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


def muscle_weights(points, triangles, rig, links, steps=960):
    """Relax attachment to the moving shoulder and thigh over the joined hide."""
    p = np.asarray(points, dtype=np.float64)
    height = {name: point[1] for name, _, point in rig}
    elbow = 0.5 * (height["leg0.1"] + height["leg2.1"])

    def fade(a, b, x):
        t = np.clip((x - a) / (b - a), 0, 1)
        return t * t * (3 - 2 * t)

    # Preserve the muzzle, high collar and the contacts around each hoof.
    # The joint layout and the two limb lengths differ between species.
    y = p[:, 1] / elbow
    band = fade(0.50, 0.94, y) * fade(1.82, 1.54, y) * fade(-2.32, -1.64, p[:, 2])
    if "neck.3" in height:
        # The long neck flexes down to the grass. Keep the attachment
        # to the skull while diffusing across the top of the shoulders.
        collar = fade(2.36, 3.06, p[:, 1]) * fade(-0.26, -0.95, p[:, 2])
        crown = fade(5.24, 4.79, p[:, 1]) * fade(-3.0, -2.65, p[:, 2])
        band = np.maximum(band, collar * crown)
    active = np.flatnonzero(band > 0.001)

    # On the thin triangles near a joint, equal neighbour weights pull
    # the middle of a long edge away from the line between its endpoints.
    # Use the two opposite cotangents for each edge of the closed mesh.
    a, b, c = np.asarray(triangles, dtype=np.int64).T
    u, v, w = (np.concatenate(triple) for triple in ((a, b, c), (b, c, a), (c, a, b)))
    area = np.linalg.norm(np.cross(p[b] - p[a], p[c] - p[a]), axis=1)
    assert np.all(area > 0)
    cot = np.einsum("ij,ij->i", p[u] - p[w], p[v] - p[w]) / np.tile(area, 3)
    key = np.concatenate([u, v]) * len(p) + np.concatenate([v, u])
    order = np.argsort(key)
    pair = key[order].reshape(-1, 2)
    assert np.all(pair[:, 0] == pair[:, 1])
    i, j = np.divmod(pair[:, 0], len(p))
    degree = np.bincount(i)
    slot = np.arange(len(i)) - np.repeat(np.cumsum(degree) - degree, degree)
    neighbours = np.zeros((len(p), degree.max()), dtype=np.int32)
    weights = np.zeros_like(neighbours, dtype=np.float64)
    neighbours[i, slot] = j
    weights[i, slot] = np.tile(cot, 2)[order].reshape(-1, 2).sum(axis=1)
    neighbours, weights = neighbours[active], weights[active]
    weights /= weights.sum(axis=1, keepdims=True)

    # Offline diffusion. The underlying faces, pigment, rig and run-time
    # vertex format stay fixed. Clamp negative lobes at obtuse corners.
    used = np.flatnonzero(links[neighbours].max(axis=(0, 1)) > 0)
    values = links[:, used].copy(order="C")
    take = 0.60 * band[active, None]
    for _ in range(steps):
        mean = np.einsum("ij,ijk->ik", weights, values[neighbours])
        result = (1 - take) * values[active] + take * mean
        np.maximum(result, 0, out=result)
        values[active] = result / result.sum(axis=1, keepdims=True)

    # As the knee flexes the flank stays anchored to the torso. Return
    # most of the lower limb's pull to the chest or haunch and the rest
    # to the shoulder or thigh. Avoid dragging the belly across the
    # midline when the two feet are moving in opposite directions.
    reduced = values[active]
    names = {rig[j][0]: i for i, j in enumerate(used)}
    height_ratio = y[active]
    upper = 0.8 * fade(0.58, 1.12, height_ratio)
    inner = 0.84 * fade(0.53, 0.91, height_ratio)
    for i in range(4):
        start = names[f"leg{i}.0"]
        knee = names[f"leg{i}.1"]
        anchor = names["heart" if i < 2 else "haunch"]
        pull = reduced[:, knee] * upper
        reduced[:, knee] -= pull
        reduced[:, start] += 0.33 * pull
        reduced[:, anchor] += 0.67 * pull
        lateral = p[active, 0] * (1 if i % 2 else -1)
        centre = inner * fade(0.406, 0.04, lateral)
        for joint in (start, knee):
            return_to_body = reduced[:, joint] * centre
            reduced[:, joint] -= return_to_body
            reduced[:, anchor] += return_to_body

    # Fade through zero where the fourth and fifth joints trade places.
    # Dropping only the fifth link would leave a ridge under the skin.
    cutoff = np.partition(reduced, -5, axis=1)[:, -5, None]
    reduced = np.maximum(0, reduced - cutoff)
    sums = reduced.sum(axis=1, keepdims=True)
    assert np.all(sums > 0)
    links[np.ix_(active, used)] = reduced / sums

    if "withers" in height:
        # The short wrist meets the paw at a wide angle. Weight the
        # joined coat by height through that bend. The separate palm,
        # claws and toe pads still travel rigidly with the foot.
        joints = {name: i for i, (name, _, _) in enumerate(rig)}
        for i in range(4):
            wrist = joints[f"leg{i}.2"]
            heel = joints[f"leg{i}.3"]
            tuft = (p[:, 1] < 0.62) & (links[:, wrist] + links[:, heel] > 0.999)
            blend = fade(0.17, 0.53, p[tuft, 1])
            links[tuft, wrist] = blend
            links[tuft, heel] = 1 - blend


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
    muscle_weights(front, edges, rig, table[:, 9:])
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
