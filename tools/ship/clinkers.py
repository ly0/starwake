"""Build four volcanic outcrops for Starwake. Blender 5.2, single thread.

blender -b -t 1 --factory-startup --python-exit-code 1 \
  -P tools/ship/clinkers.py -- web/clinkers.js
"""
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from hoodoos import encode, join, save, simplify, surface

larger = np.maximum
smaller = np.minimum
sin, cos = np.sin, np.cos


def spine(x, y, radius):
    # Three different pairs of cooling faces. Leave a thin gap at
    # the surface even where the buried parts of the prisms meet.
    return larger(
        np.abs(y) * 0.991,
        larger(np.abs(0.866 * x + 0.5 * y), np.abs(0.866 * x - 0.5 * y) * 1.052),
    ) - radius


def colonnade(x, y, z):
    u = x * (1 - 0.31 * z * z) + 0.036 * sin(4.3 * z) - 0.068 * z
    v = y + 0.171 * z * z + 0.049 * sin(6.71 * x)
    bed = np.sqrt((x * 0.83) ** 2 + (y * 1.42) ** 2 + ((z + 0.354) * 0.943) ** 2) - 0.788
    bed += 0.057 * sin(x * 9.11 + y * 3.7)
    # Half of a curved cooling front with a stepped vertical joint face
    # meeting a broken lower terrace.
    for row, lengths in enumerate(
        ((0.44, 0.62, 0.89, 0.83, 0.68), (0.634, 0.95, 1.067, 0.803), (0.38, 0.72, 0.839, 0.494, 0.352))
    ):
        for col, height in enumerate(lengths):
            phase = row * 4.238 + col * 3.732
            sx = u - (col - 0.5 * (len(lengths) - 1)) * 0.336
            sy = v - 0.29 * (row - 1)
            joint = spine(sx, sy, 0.153 + 0.009 * cos(phase))
            sweep = z - 0.128 * sy + 0.37 * sx * cos(phase + 0.973)
            joint += 0.004 * sin(28.7 * sweep + phase)
            shear = larger(0, cos(21.37 * sweep + phase) - 0.724)
            joint += 0.088 * shear
            tip = z - height + (0.367 * sx + 0.52 * sy) * sin(phase + 0.877)
            tip = larger(tip, z - height + 0.876 * sx - 0.114)
            bed = join(bed, larger(joint, tip), 0.032)
    return bed


def overturned(x, y, z):
    # Angular, overlapping clinker plates. The rear ends of the plates
    # are still buried in one contorted lava tongue.
    bed = np.sqrt((x * 0.91) ** 2 + (y * 1.17) ** 2 + ((z + 0.201) * 1.56) ** 2) - 0.847
    bed += 0.029 * sin(17.91 * x - 13.37 * y) + 0.049 * cos(17.13 * y + z * 8.18)
    for i, (a, b, width, thick, height, lean, turn) in enumerate(
        (
            (-0.54, -0.09, 0.306, 0.145, 0.624, 0.267, 0.634),
            (-0.32, 0.104, 0.478, 0.134, 0.921, 0.582, -0.329),
            (0.046, -0.12, 0.496, 0.137, 0.893, 0.346, -0.293),
            (0.168, -0.331, 0.408, 0.111, 0.638, 0.284, -0.136),
            (0.046, 0.361, 0.416, 0.158, 0.583, 0.651, 0.164),
            (0.422, 0.208, 0.342, 0.135, 0.773, 0.193, -0.717),
            (0.592, -0.173, 0.295, 0.119, 0.402, 0.539, -0.341),
        )
    ):
        u = (x - a) * cos(turn) + (y - b) * sin(turn) - z * 0.144
        v = (y - b) * cos(turn) - (x - a) * sin(turn) - (z - 0.316) * lean
        h = z - height + 0.097 * sin(4.916 * u + i * 4.57)
        v += 0.029 * sin(6.1 * u + 4.72 * z + i)
        shoulder = np.abs(u) - width
        outer = larger(np.abs(v) - thick, shoulder)
        tip = larger(h, h + shoulder * 1.18 + 0.205)
        toe = larger(outer, 0.083 + np.abs(v) - thick + 0.563 * shoulder)
        bed = join(bed, larger(toe, tip), 0.067)
    return bed


def hornito(x, y, z):
    # A broken spatter rampart. The lip rises out of an aggregate base.
    # The inner wall is visible all the way to the plug in the throat.
    k = x + z * 0.121
    radius = np.sqrt((k * 0.896) ** 2 + y * y)
    theta = np.arctan2(y, k)
    crest = 0.81 + 0.15 * sin(theta * 3 - 2.14) + 0.061 * cos(theta * 8 + 0.73)
    crest -= 0.492 * larger(0, cos(theta - 0.731)) ** 5
    r = radius + 0.048 * cos(3 * theta) + 0.032 * sin(7 * theta + 5.38 * z)
    r += 0.034 * sin(20.42 * z + 3.7 * x) + 0.017 * cos(37.33 * z - 5.28 * y)
    shell = larger(r + 0.46 * z - 0.81, z - crest)
    shell = larger(shell, 0.128 + z * 0.204 - r)
    plug = np.sqrt((x * 0.72) ** 2 + (y * 0.816) ** 2 + ((z + 0.442) * 0.913) ** 2) - 0.661
    return join(shell, plug, 0.105)


def pressure(x, y, z):
    # Twin ropes burst apart along a curved ridge. The lips buckle out
    # toward the flanks and leave a shadow down the length of the split.
    v = y + 0.121 * sin(x * 4.13) - z * 0.027
    u = x + 0.061 * sin(y * 7.21 + z)
    bed = np.sqrt((u * 0.782) ** 2 + v * v + ((z + 0.277) * 1.27) ** 2) - 0.782
    for sign in (-1, 1):
        f = v * sign + z * 0.162
        outer = larger(np.abs(f - 0.448) * 1.1, 0.031 + np.abs(u + sign * 0.107) * 0.41)
        split = 0.062 * sin(8.33 * u + z * 2.47)
        outer += 0.049 * cos(28.1 * z - 7.18 * u + sign)
        seam = 0.096 + 0.146 * z + 0.12 * z ** 2 - f + split
        ceiling = z + u * u * 0.63 + f * 0.74 + 0.12 * sign * u - 1.151
        edge = larger(larger(outer - 0.406, ceiling), seam)
        bed = join(bed, edge, 0.089)
    return bed


def pool(style, x, y, z):
    shape = (colonnade, overturned, hornito, pressure)[style]
    rock = shape(x, y, z)
    rock += 0.011 * sin(29.71 * x + 23.1 * y) * cos(18.89 * z + 7.3 * y)
    rock += 0.007 * cos(36.6 * x - 11.3 * z) * sin(31.76 * y + z * 16.27)
    skirt = larger(np.abs(x) - 1.163, np.abs(y) - 1.062)
    return larger(larger(larger(rock, -z - 0.491), z - 1.107), skirt)


def connected(bm):
    # Voxel remeshing can seal off tiny pockets at the ends of cooling
    # joints. Reject any detached slab and remove only sub-voxel debris.
    for vertex in bm.verts:
        vertex.tag = False
    root = max(bm.verts, key=lambda v: v.co.z)
    part = [root]
    root.tag = True
    for vertex in part:
        for edge in vertex.link_edges:
            other = edge.other_vert(vertex)
            if not other.tag:
                other.tag = True
                part.append(other)
    debris = [v for v in bm.verts if not v.tag]
    assert len(debris) < 16
    bmesh.ops.delete(bm, geom=debris, context="VERTS")
    bm.normal_update()
    assert all(e.is_manifold for e in bm.edges)
    print("Exposed shell", len(bm.verts), len(bm.faces), "Euler", len(bm.verts) - len(bm.edges) + len(bm.faces))


def main():
    args = sys.argv[sys.argv.index("--") + 1 :]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    blocks = []
    for i, (ratio, faces) in enumerate(((1.823, 2926), (0.94, 2334), (0.915, 2108), (0.684, 1948))):
        obj = surface(i, pool, ratio, 3, "Flow front")
        bm = simplify(obj, faces, 0.034)
        connected(bm)
        bm.to_mesh(obj.data)
        blocks.append(encode(bm))
        obj.location.x = i * 2.89
        bm.free()
    save(args, "clinkers", blocks)


if __name__ == "__main__":
    main()
