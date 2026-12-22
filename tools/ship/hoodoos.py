"""Weathered sandstone. Rebuild with Blender and its bundled NumPy.

blender -b -t 1 --factory-startup --python-exit-code 1 -P tools/ship/hoodoos.py -- web/hoodoos.js

One Blender thread keeps voxel remeshing deterministic. The optional second argument saves the four models as a Blender scene.
X and Y are fractions of survey radius and Z is measured in feature heights.
"""

import base64
import math
import struct
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

min2 = np.minimum
max2 = np.maximum
sin, cos = np.sin, np.cos


def join(a, b, bevel=0.09):
    return min2(a, b) - 0.25 / bevel * max2(bevel - np.abs(a - b), 0) ** 2


def bed(style, x, y, z):
    # One folded bedding plane erodes through all pillars, so adjacent
    # fins line up even across the air gap. Lean before cutting alcoves.
    s = style * 4.27
    t = z + (0.042 * cos(s) + 0.011) * x + 0.026 * y
    t += 0.019 * sin(3.2 * x + s) * cos(2.7 * y + 3.9 * z)
    t += 0.005 * cos(11 * x - 6 * y + 5 * z) + 0.003 * sin(13 * y + 1.9 * x + 6 * z)
    u = x - 0.172 * z * sin(s + 1) + 0.051 * sin(7 * y + s + 3 * z)
    v = y + 0.102 * z * cos(s + 0.4) - 0.041 * sin(6 * x + 3 * z - s)

    # Sloping sides, uneven plan, worn corners and a buried foot.
    def course(cx, cy, a, b, bottom, top, taper=0.0, angle=0, lean=0, curve=3.6):
        dx = u - cx - lean * t
        dy = v - cy
        p = np.abs((dx * cos(angle) + dy * sin(angle)) / a) ** curve
        q = np.abs((dy * cos(angle) - dx * sin(angle)) / b) ** curve
        lateral = ((p + q) ** (1 / curve) - 1 + taper * t) * min(a, b)
        cap = 2.4 * max2(bottom - t, t - top)
        return -join(-lateral, -cap, min(0.123, (top - bottom) * 0.4))

    if style == 0:
        # A hard, off-centre cap over softer narrow red beds.
        d = course(-0.09, 0, 0.53, 0.49, -0.39, 0.84, 0.686, -0.65, -0.04)
        d = join(d, course(-0.03, 0, 0.527, 0.45, 0.767, 0.96, -0.022, -0.38), 0.05)
        d = join(d, course(0.016, 0, 0.39, 0.31, 0.848, 1.014, 0.03, -0.39))
        d = join(d, course(-0.08, 0, 0.435, 0.358, 0.49, 0.579, angle=0.3))
        d = join(d, course(-0.59, -0.17, 0.165, 0.195, -0.37, 0.492, 0.66, lean=0.067))
        d = join(d, course(0.414, 0.203, 0.286, 0.34, -0.4, 0.239, 1.06, -0.4))
    elif style == 1:
        # Oblique joint sets. The ridges step down like a broken blade.
        d = course(0.037, 0, 0.62, 0.314, -0.4, 0.645, 0.22, -0.417, 0.045)
        d = join(
            d, course(-0.143, 0.103, 0.348, 0.21, 0.211, 1.02, 0.44, -0.417, 0.036)
        )
        d = join(
            d,
            course(-0.569, 0.218, 0.175, 0.274, -0.39, 0.77, 0.489, -0.42, 0.194),
            0.024,
        )
        d = join(
            d,
            course(0.448, -0.225, 0.268, 0.254, -0.39, 0.842, 0.644, -0.3, -0.069),
            0.024,
        )
        d = join(
            d, course(0.172, 0.386, 0.221, 0.202, -0.39, 0.578, 0.671, 0.31, -0.185)
        )
        d = join(d, course(-0.039, -0.399, 0.371, 0.185, -0.39, 0.313, 0.639, -0.49))
    elif style == 2:
        # A window hollowed out of a tilted fin. Keep a continuous arch
        # above the hole and a sill below it, independent of detail level.
        d = course(0.006, 0, 0.869, 0.348, -0.39, 0.913, 0.123, -0.08, -0.043)
        d = join(
            d, course(0.055, 0.02, 0.544, 0.253, 0.791, 0.993, 0.19, 0.019, -0.216)
        )
        d = join(
            d, course(-0.514, -0.152, 0.239, 0.31, -0.399, 0.737, 0.376, 0.22, -0.11)
        )
        d = join(d, course(0.628, 0.148, 0.211, 0.359, -0.39, 0.489, 0.247, -0.19))
        cut = ((u + 0.098 - 0.191 * t) / 0.429) ** 2 + ((t - 0.571) / 0.242) ** 2
        tunnel = 0.369 * (np.sqrt(cut) - 1) - 0.307 * v**2
        d = -join(-d, tunnel, 0.124)
    else:
        # Split pinnacle, with a second cap on a lower, narrower stack.
        d = course(0.249, -0.09, 0.453, 0.435, -0.4, 0.68, 0.728, 0.44, -0.009)
        d = join(d, course(0.369, -0.061, 0.36, 0.31, 0.361, 1, 0.716, 0.13, -0.093))
        d = join(d, course(0.276, -0.132, 0.221, 0.217, 0.683, 0.791, 0.18, -0.221))
        d = join(
            d, course(-0.425, 0.057, 0.296, 0.254, -0.39, 0.802, 0.68, -0.721, -0.11)
        )
        d = join(d, course(-0.468, 0.079, 0.203, 0.15, 0.72, 0.837, 0.07, -0.31))
        d = join(d, course(-0.071, 0.271, 0.529, 0.386, -0.33, 0.366, 0.812, -0.5))
        d = join(
            d, course(0.384, -0.391, 0.276, 0.211, -0.39, 0.47, 0.69, 0.654, 0.006)
        )
    sole = course(0, 0, 0.727, 0.591, -0.421, 0.206, 0.524, 0.19)
    d = join(d, sole, 0.246)
    # Resistant seams and darker flutes running down from the bedding.
    undercut = sin(29 * t + s) * 0.036 + 0.021 * cos(81 * t + 3 * x)
    flute = max2(0, cos(16 * u - 12 * v + 2.5 * t) - 0.41) ** 2
    chips = sin(22 * x + 8 * z) * sin(17 * y - 15 * x + 7 * z) * cos(26 * z - 3 * y)
    grit = 0.008 * sin(43 * x - 11 * y) * sin(32 * y + 14 * x) * cos(61 * t + s)
    wear = (0.829, 0.86, 0.516, 0.694)[style]
    return d + 0.073 * flute + wear * undercut + 0.027 * chips + grit


def surface(style, sampler=bed, ratio=2.61, smoothing=7, label="Caprock"):
    # Surface nets. The vertex of each crossing cell is the centroid
    # of its edge intersections. Traverse faces in consistent XYZ order.
    x, y, z = (
        np.linspace(a, b, steps, dtype=np.float32)
        for a, b, steps in ((-1.26, 1.26, 127), (-1.16, 1.16, 117), (-0.59, 1.21, 181))
    )
    field = sampler(style, x[:, None, None], y[None, :, None], z[None, None, :])
    assert np.isfinite(field).all()
    for dim in range(3):
        assert np.take(field, [0, -1], axis=dim).min() > 0
    for _ in range(smoothing):
        for d in range(3):
            field = (
                field * 0.52
                + (np.roll(field, 1, axis=d) + np.roll(field, -1, axis=d)) * 0.24
            )
    inner = field < 0
    ids = np.arange(field.size).reshape(field.shape)
    total = np.zeros((field.size, 4), dtype=np.float64)
    quads = []
    position = [x, y, z]
    step = ids.strides
    for d in range(3):
        flip = inner ^ np.roll(inner, -1, axis=d)
        where = np.nonzero(flip)
        start = ids[flip]
        end = start + step[d] // ids.itemsize
        first = field.ravel()[start]
        frac = first / (first - field.ravel()[end])
        xyz = np.stack([axis[k] for axis, k in zip(position, where)], axis=1)
        xyz[:, d] += frac * (position[d][1] - position[d][0])
        a = step[(d + 1) % 3] // ids.itemsize
        b = step[(d + 2) % 3] // ids.itemsize
        quad = np.stack([start - a - b, start - b, start, start - a], axis=1)
        quad[first > 0] = quad[first > 0, ::-1]
        quads.append(quad)
        for offset in (0, a, b, a + b):
            total[start - offset, :3] += xyz
            total[start - offset, 3] += 1
    active = total[:, 3] > 0
    verts = total[active, :3] / total[active, 3:4]
    faces = (np.cumsum(active) - 1)[np.vstack(quads)]
    # Work at typical proportions while simplifying and baking the AO.
    verts[:, 2] *= ratio
    mesh = bpy.data.meshes.new(f"{label} {style + 1}")
    mesh.from_pydata(verts.tolist(), [], faces.tolist())
    mesh.update()
    obj = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    return obj


def simplify(obj, target, voxel=0.047):
    # Retain the largest bed. Exclude occasional isolated, floating chips.
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    pending = set(bm.verts)
    parts = []
    while pending:
        first = pending.pop()
        seen = [first]
        for v in seen:
            for edge in v.link_edges:
                q = edge.other_vert(v)
                if q in pending:
                    seen.append(q)
                    pending.remove(q)
        parts.append(seen)
    pieces = sorted(parts, key=len, reverse=True)
    for island in pieces[1:]:
        bmesh.ops.delete(bm, geom=island, context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.remesh_voxel_size = voxel
    obj.data.use_remesh_preserve_volume = True
    bpy.ops.object.voxel_remesh()
    weld = obj.modifiers.new("Smooth worn corners", "SMOOTH")
    weld.factor = 0.68
    weld.iterations = 2
    bpy.ops.object.modifier_apply(modifier=weld.name)
    tri = obj.modifiers.new("Triangles", "TRIANGULATE")
    tri.quad_method = "FIXED"
    bpy.ops.object.modifier_apply(modifier=tri.name)
    reduce = obj.modifiers.new("Visible at the horizon", "DECIMATE")
    reduce.ratio = target / len(obj.data.polygons)
    reduce.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=reduce.name)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.normal_update()
    print(
        obj.name,
        len(bm.verts),
        len(bm.faces),
        "faces, components",
        len(parts),
        "bad edges",
        sum(not edge.is_manifold for edge in bm.edges),
        "Euler",
        len(bm.verts) - len(bm.edges) + len(bm.faces),
    )
    assert all(edge.is_manifold for edge in bm.edges)
    assert bm.calc_volume(signed=True) > 0
    return bm


def encode(bm):
    bm.verts.index_update()
    bvh = BVHTree.FromBMesh(bm)
    directions = []
    for i in range(144):
        t = (i + 0.5) / 72 - 1
        r = math.sqrt(1 - t * t)
        a = i * 2.3999632297
        directions.append(Vector((r * math.cos(a), r * math.sin(a), t)))
    radius = max(math.hypot(v.co.x, v.co.y) for v in bm.verts) * 1.002
    peak = max(v.co.z for v in bm.verts)
    payload = [struct.pack("<HH", len(bm.verts), len(bm.faces))]
    for v in bm.verts:
        x, y, z = v.co
        offset = v.co + v.normal * 0.009
        total, dark = 0, 0
        for d in directions:
            weight = v.normal.dot(d)
            if weight > 0:
                total += weight
                hit = bvh.ray_cast(offset, d, 1.1)[3]
                if hit is not None:
                    dark += weight * (1 - hit / 1.15)
        occlusion = max(0, min(1, 1 - dark / total))
        # Extend the buried skirt to meet sloping ground. Export the
        # right-handed X,Z,-Y frame used on the planet.
        h = z / peak if z >= 0 else z * 1.043
        record = [round(a * 16384) for a in (x / radius, h, -y / radius)]
        payload.append(struct.pack("<hhhB", *record, round(255 * occlusion)))
    for f in bm.faces:
        payload.append(struct.pack("<HHH", *(v.index for v in f.verts)))
    return base64.b64encode(b"".join(payload)).decode("ascii")


def main():
    args = sys.argv[sys.argv.index("--") + 1 :]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    payloads = []
    for i, target in enumerate((1584, 1788, 1892, 1782)):
        obj = surface(i)
        bm = simplify(obj, target)
        payloads.append(encode(bm))
        obj.location.x = i * 2.84
        bm.free()
    save(args, "hoodoos", payloads)


def save(args, name, payloads):
    text = f"// Generated by tools/ship/{name}.py. XYZ in 1/16384 units, sky visibility, triangles.\n"
    text += f"export const {name} = [\n"
    for blob in payloads:
        text += " +\n".join(
            "  '" + blob[i : i + 4096] + "'" for i in range(0, len(blob), 4096)
        )
        text += ",\n"
    Path(args[0]).write_text(text + "]\n")
    if len(args) > 1:
        bpy.ops.wm.save_as_mainfile(filepath=args[1])


if __name__ == "__main__":
    main()
