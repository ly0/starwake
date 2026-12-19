"""Moving shipyard components for the original Starwake propulsion range.

Run Blender in the background. The bake works on anonymous mesh data, then
saves one new editable collection per assembly and the indexed draw packets.
Distances inside the catalogue view are model units, not physical ship scale.
"""

import argparse
import json
import math as m
import struct
import sys
import time
import zlib
from collections import defaultdict
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

if not bpy.app.background:
    raise RuntimeError("Run the component bake in a dedicated background process.")
parser = argparse.ArgumentParser()
parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[2])
parser.add_argument("--only", type=int)
parser.add_argument("--audit", type=int, default=0, help="Check animated neighbors in this many poses")
parser.add_argument("--posters", action="store_true", help="Also render static low-power views")
parser.add_argument("--samples", type=int, default=12)
parser.add_argument("--study", action="store_true", help="Draw data only, leave the Blender file alone.")
cfg = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
out = cfg.root / "web/media/drive"
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.edit.use_global_undo = False
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 32
scene.render.resolution_percentage = 100
scene.render.resolution_x = 1760
scene.render.resolution_y = 1000
scene.world = bpy.data.worlds.new("Midnight berth")
scene.world.color = (0.056, 0.08, 0.135)
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"

# Same engineering palette as the yard's Cycles portraits (mobility.py).
materials = []
palette = []


def metal(name, rgb, reflect=0.72, roughness=0.28, emission=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    if bpy.app.version < (5, 0, 0):
        mat.use_nodes = True
    settings = mat.node_tree.nodes.get("Principled BSDF").inputs
    settings["Base Color"].default_value = (*rgb, 1.0)
    settings["Metallic"].default_value = reflect
    settings["Roughness"].default_value = roughness
    if emission:
        settings["Emission Color"].default_value = (*rgb, 1)
        settings["Emission Strength"].default_value = emission
    palette.append([*rgb, reflect, roughness, emission])
    materials.append(mat)
    return len(materials) - 1


C = metal("Black ceramic", (0.024, 0.037, 0.053), 0.53, 0.40)
S = metal("Blasted steel", (0.17, 0.225, 0.285), 0.72, 0.35)
N = metal("Nickel", (0.64, 0.735, 0.775), 0.89, 0.22)
B = metal("Burnished copper", (0.74, 0.34, 0.082), 0.82, 0.24)
O = metal("Caution orange", (0.83, 0.19, 0.027), 0.4, 0.34)
A = metal("Anodised navy", (0.015, 0.12, 0.245), 0.62, 0.31)
G = metal("Marine enamel", (0.05, 0.42, 0.37), 0.45, 0.29)
W = metal("Shell porcelain", (0.64, 0.684, 0.674), 0.29, 0.31)
I = metal("Cyan register", (0.018, 0.754, 1.0), 0.16, 0.18, 3.0)
Y = metal("Amber beacon", (1.0, 0.237, 0.023), 0.13, 0.3, 3.0)
V = metal("Violet phase lamp", (0.32, 0.09, 1.0), 0.13, 0.2, 4.0)
D = metal("Polymer", (0.007, 0.011, 0.017), 0.19, 0.67)
M = metal("Satin grey", (0.312, 0.367, 0.408), 0.6, 0.25)
L = metal("Titanium gold", (0.735, 0.55, 0.28), 0.64, 0.3)
Z = (0.0, 0.0, 0.0)
RX = (0.0, m.pi / 2, 0.0)
RY = (m.pi / 2, 0.0, 0.0)


def sweep(n, start=0):
    for i in range(n):
        a = start + m.tau * i / n
        yield i, a, m.cos(a), m.sin(a)


class Assembly:
    def __init__(self, role, delta=Z, pivot=Z, axis=(0, 0, 1), motion=0, spin=0, travel=Z, parent=None):
        self.meta = {
            "role": role,
            "pull": delta,
            "pivot": pivot,
            "axis": axis,
            "parent": parent,
            "motion": motion,
            "spin": spin,
            "travel": travel,
        }
        self.verts = []
        self.faces = []
        self.colors = []
        self.smooth = []
        self.normal = []
        groups.append(self)

    def patch(self, coords, faces, color, center=Z, rot=Z, normals=None):
        mat = Euler(rot).to_matrix() if not isinstance(rot, Matrix) else rot
        at = Vector(center)
        start = len(self.verts)
        self.verts.extend(mat @ Vector(x) + at for x in coords)
        for i, indices in enumerate(faces):
            self.faces.append(tuple(start + j for j in indices))
            self.colors.append(color)
            self.smooth.append(normals is not None)
            self.normal.append(None if normals is None else [tuple(mat @ Vector(n)) for n in normals[i]])

    def box(self, pos, dims, col, rot=Z, bevel=0.014):
        # 26 faces with planar chamfers, including the eight trihedral corners.
        ext = Vector(dims) * 0.5
        e = min(bevel, min(dims) * 0.205)
        points = []
        links = defaultdict(list)
        for i in range(8):
            sign = tuple(1 if i & (1 << k) else -1 for k in range(3))
            for axis in range(3):
                point = Vector(tuple(sign[k] * (ext[k] - (0 if axis == k else e)) for k in range(3)))
                idx = len(points)
                points.append(point)
                links[("point", i)].append(idx)
                links[("side", axis, sign[axis])].append(idx)
                for j in range(3):
                    if j != axis:
                        links[("edge", j, i & ~(1 << j))].append(idx)
        faces = []
        for key, indices in links.items():
            p = sum((points[i] for i in indices), Vector()) / len(indices)
            if key[0] == "point":
                normal = Vector(tuple(1 if key[1] & (1 << k) else -1 for k in range(3)))
            else:
                normal = Vector(tuple(0 if abs(p[k]) < 1e-6 else m.copysign(1, p[k]) for k in range(3)))
            normal.normalize()
            u = (points[indices[0]] - p).normalized()
            v = normal.cross(u)
            faces.append(sorted(indices, key=lambda i: m.atan2((points[i] - p).dot(v), (points[i] - p).dot(u))))
        self.patch(points, faces, col, pos, rot)

    def ring(self, pos, outer, inner, width, col, rot=Z, n=40, bevel=0.012):
        r, s, w = outer, inner, width * 0.5
        assert 0 <= s < r and w > 0
        e = min(bevel, 0.22 * (r - s), w * 0.42)
        profile = [(r - e, -w), (r, -w + e), (r, w - e), (r - e, w)]
        profile += [(s + e, w), (s, w - e), (s, -w + e), (s + e, -w)] if s else [(0, w), (0, -w)]
        self.lathe(pos, profile, col, rot, n)

    def lathe(self, pos, profile, col, rot=Z, n=40):
        circle = list(sweep(n))
        verts, faces, normals = [], [], []
        for r, z in profile:
            verts.extend((r * x, r * y, z) for i, a, x, y in circle)
        for k, (r, z) in enumerate(profile):
            j = (k + 1) % len(profile)
            u, v = profile[j]
            if not u and not r:
                continue
            dr, dz = u - r, v - z
            length = m.hypot(dr, dz)
            ns = [(c * dz / length, s * dz / length, -dr / length) for _, _, c, s in circle]
            for i in range(n):
                h = (i + 1) % n
                ids = [(k, i), (k, h), (j, h), (j, i)]
                if not u:
                    ids.pop()
                if not r:
                    ids.pop(0)
                faces.append([a * n + b for a, b in ids])
                normals.append([ns[b] for a, b in ids])
        self.patch(verts, faces, col, pos, rot, normals if n > 12 else None)

    def bar(self, a, b, w, col, h=None):
        u, v = Vector(a), Vector(b)
        line = v - u
        self.box(
            (u + v) * 0.5, (w, h or w, line.length), col, line.to_track_quat("Z", "Y").to_matrix(), w * 0.14
        )

    def line(self, a, b, r, col, n=12):
        u, v = Vector(a), Vector(b)
        line = v - u
        self.ring((u + v) * 0.5, r, 0, line.length, col, line.to_track_quat("Z", "Y").to_matrix(), n, r * 0.2)

    def stud(self, p, r=0.035, rot=Z, col=N):
        self.ring(p, r, 0, r * 0.8, col, rot, 6, r * 0.155)
        self.ring(
            Vector(p) + Euler(rot).to_matrix() @ Vector((0, 0, r * 0.395)),
            r * 0.53,
            0,
            r * 0.11,
            C,
            rot,
            6,
            r * 0.045,
        )

    def stamp(self, pos, shape, depth, col, bevel=0.021):
        # Plate plan in CCW order, star shaped around the origin.
        h = depth / 2
        f = 1 - bevel
        layers = [(f, -h), (1, -h + bevel), (1, h - bevel), (f, h)]
        n = len(shape)
        verts = [(s * x, s * y, z) for s, z in layers for x, y in shape]
        verts.extend([(0, 0, -h), (0, 0, h)])
        faces = []
        for i in range(n):
            j = (i + 1) % n
            for k in range(3):
                faces.append((k * n + i, k * n + j, k * n + j + n, k * n + i + n))
            faces.extend([(4 * n, j, i), (4 * n + 1, 3 * n + i, 3 * n + j)])
        self.patch(verts, faces, col, pos)

    def radial(self, a, r, z, dims, col, bevel=0.014):
        self.box((r * m.cos(a), r * m.sin(a), z), dims, col, (0, 0, a), bevel)

    def axial(self, a, x, r, dims, col, bevel=0.014):
        self.box((x, r * m.cos(a), r * m.sin(a)), dims, col, (a, 0, 0), bevel)


def core(g, rows):
    for x, r, s, w, col in rows:
        g.ring((x, 0, 0), r, s, w, col, RX, 48)


def magrail():
    dock = Assembly("coupler", (-0.93, 0, 0))
    core(
        dock,
        [
            (-0.69, 0.55, 0.22, 0.4, C),
            (-0.94, 0.635, 0.215, 0.096, S),
            (-1.0, 0.501, 0.309, 0.046, L),
            (-0.98, 0.272, 0.216, 0.1, N),
            (-0.51, 0.72, 0.28, 0.16, M),
        ],
    )
    for i, a, c, s in sweep(8):
        dock.axial(a, -0.708, 0.558, (0.28, 0.143, 0.19), B)
        dock.axial(a, -0.705, 0.634, (0.178, 0.023, 0.148), C)
        dock.stud((-0.421, 0.617 * c, 0.617 * s), 0.048, RX)
    collar = Assembly("shell")
    core(
        collar,
        [
            (-0.1, 0.832, 0.73, 0.764, C),
            (-0.34, 0.888, 0.763, 0.083, N),
            (-0.21, 0.864, 0.806, 0.13, S),
            (-0.144, 0.856, 0.79, 0.023, L),
            (0.175, 0.881, 0.755, 0.298, M),
            (0.267, 0.896, 0.804, 0.046, N),
            (0.348, 0.883, 0.738, 0.038, N),
            (0.319, 0.847, 0.742, 0.036, D),
            (0.018, 0.866, 0.759, 0.037, B),
        ],
    )
    for i, a, c, s in sweep(12):
        collar.axial(a, -0.226, 0.869, (0.422, 0.124, 0.137), S if i % 3 else L)
        collar.axial(a, -0.253, 0.938, (0.199, 0.02, 0.071), C)
        collar.axial(a, -0.242, 0.952, (0.128, 0.019, 0.026), I if i % 3 else Y)
        collar.axial(a, 0.128, 0.883, (0.118, 0.019, 0.209), C)
        for j in range(-2, 3):
            collar.axial(a + j * 0.037, 0.128, 0.893, (0.102, 0.015, 0.016), N if j != -2 else B, 0.003)
        collar.stud((0.374, 0.809 * c, 0.809 * s), 0.024, RX)
        collar.line((-0.559, 0.741 * c, 0.741 * s), (-0.383, 0.886 * c, 0.886 * s), 0.042, B)
        collar.axial(a, -0.563, 0.759, (0.145, 0.13, 0.168), C)
    hub = Assembly("runner", (1.184, 0, 0), axis=(1, 0, 0), spin=-2.1)
    core(
        hub,
        [
            (-0.145, 0.67, 0.528, 0.455, S),
            (0.109, 0.68, 0.56, 0.036, B),
            (0.04, 0.702, 0.669, 0.186, C),
            (0.12, 0.683, 0.622, 0.032, I),
            (0.308, 0.328, 0.211, 0.104, N),
            (0.29, 0.354, 0.332, 0.069, C),
        ],
    )
    for i, a, c, s in sweep(18):
        r = a + 0.237
        # Swept vanes from the bearing to the inside wall.
        hub.bar(
            (0.276, 0.343 * c, 0.343 * s),
            (0.035, 0.653 * m.cos(r), 0.653 * m.sin(r)),
            0.06,
            N if i % 3 else L,
            0.111,
        )
        hub.axial(a, -0.214, 0.675, (0.246, 0.045, 0.074), G if i % 3 else L)
    light = Assembly("field", (2.081, 0, 0), axis=(1, 0, 0), spin=1.45)
    core(
        light,
        [
            (-0.13, 0.187, 0, 0.685, C),
            (-0.225, 0.19, 0, 0.03, I),
            (0.164, 0.2, 0.12, 0.237, A),
            (0.3, 0.199, 0.12, 0.043, I),
            (0.348, 0.201, 0.108, 0.049, N),
            (0.379, 0.168, 0.081, 0.027, I),
            (0.398, 0.103, 0.051, 0.021, I),
            (0.413, 0.063, 0, 0.018, W),
        ],
    )
    for i, a, c, s in sweep(8):
        light.axial(a, -0.08, 0.182, (0.367, 0.047, 0.05), B)
        light.axial(a, 0.181, 0.196, (0.166, 0.019, 0.036), I)
    guard = Assembly("crown", (2.842, 0, 0))
    core(
        guard,
        [
            (0.455, 0.813, 0.737, 0.237, S),
            (0.39, 0.866, 0.795, 0.043, L),
            (0.539, 0.853, 0.763, 0.101, M),
            (0.593, 0.852, 0.733, 0.022, N),
            (0.562, 0.746, 0.713, 0.023, I),
        ],
    )
    for i, a, c, s in sweep(12, m.pi / 12):
        guard.axial(a, 0.457, 0.805, (0.104, 0.042, 0.099), C)
        guard.axial(a, 0.617, 0.785, (0.037, 0.068, 0.09), B if i % 3 == 0 else C)
        guard.stud((0.644, 0.786 * c, 0.786 * s), 0.025, RX)


def plating():
    mat = [
        (-1.18, -0.37),
        (-0.945, -0.67),
        (-0.49, -0.67),
        (-0.33, -0.568),
        (0.48, -0.568),
        (0.67, -0.664),
        (0.955, -0.664),
        (1.18, -0.372),
        (1.18, 0.37),
        (0.945, 0.67),
        (0.49, 0.67),
        (0.33, 0.568),
        (-0.48, 0.568),
        (-0.67, 0.664),
        (-0.955, 0.664),
        (-1.18, 0.372),
    ]
    shell = Assembly("bracket", (0.23, 0.18, -0.88))
    shell.stamp((0, 0, -0.521), mat, 0.113, C)
    for i, x in enumerate([-0.885, 0, 0.885]):
        shell.box((x, 0, -0.605), (0.28, 1.21, 0.076), S)
        for t in (-1, 1):
            shell.box((x, t * 0.58, -0.638), (0.201, 0.13, 0.077), L)
            shell.stud((x, t * 0.58, -0.686), 0.052, (m.pi, 0, 0))
    for a in [-1, 1]:
        shell.box((0, 0.425 * a, -0.629), (1.843, 0.063, 0.053), B)
    for k in range(4):
        z = 0.264 * (k - 1.5)
        col = [S, C, S, M][k]
        pad = Assembly(
            ["frame", "cell", "buffer", "cap"][k], (0.1 * (1.5 - k), 0.12 * (1.5 - k), 0.595 * k - 0.397)
        )
        pad.stamp((0, 0, z), mat, 0.17, col)
        pad.stamp((0, 0, z - 0.098), [(x * 0.89, y * 0.89) for x, y in mat], 0.068, D, 0.009)
        pad.stamp((0, 0, z + 0.082), [(x * 0.972, y * 0.949) for x, y in mat], 0.03, C if k < 3 else S, 0.008)
        for j, x in enumerate([-0.86, -0.42, 0, 0.42, 0.86]):
            for t in [-1, 1]:
                at = 0.4 if abs(x) < 0.83 else 0.448
                pad.stud((x, at * t, z + 0.105), 0.043, Z, L if not j % 2 else N)
            if j in [1, 2, 3]:
                pad.box((x, 0.0, z + 0.101), (0.378, 0.573, 0.018), S if k != 3 else C)
                pad.box((x, 0.0, z + 0.112), (0.348, 0.54, 0.011), M if k != 3 else S)
                if k in (1, 2):
                    for seg in range(7):
                        pad.box((x, 0.065 * (seg - 3), z + 0.121), (0.29, 0.028, 0.014), B if seg % 2 else C)
                else:
                    pad.box((x, 0.215, z + 0.12), (0.259, 0.013, 0.009), C)
        for t in [-1, 1]:
            pad.box((1.176 * t, 0, z), (0.063, 0.535, 0.149), S)
            pad.box((1.211 * t, 0, z), (0.021, 0.384, 0.079), D)
            for j in range(-2, 3):
                pad.box((1.225 * t, j * 0.065, z), (0.018, 0.033, 0.062), B if j else Y)
            pad.box((0.12 * t, -0.566 * t, z), (0.617, 0.035, 0.089), D)
            pad.box((0.12 * t, -0.593 * t, z), (0.5, 0.024, 0.038), L if k % 2 else N)
            pad.box((-0.806 * t, 0.008 * t, z + 0.104), (0.343, 0.762, 0.021), C)
            for j in range(-1, 2):
                pad.box(
                    ((-0.814 + 0.079 * j) * t, 0, z + 0.12),
                    (0.033, 0.685, 0.016),
                    W if j != -1 else O,
                    (0, 0, -0.121),
                )
            pad.box((0.897 * t, -0.675 * t, z), (0.215, 0.028, 0.098), S)
            for r in [-1, 1]:
                pad.box(((0.897 + 0.04 * r) * t, -0.69 * t, z), (0.033, 0.016, 0.092), W)


def gimbal():
    mount = Assembly("base", (0, 0, -0.847))
    mount.ring((0, 0, -0.185), 0.889, 0.238, 0.218, C, Z, 64)
    for z, r, i, w, c in [
        (-0.292, 0.909, 0.813, 0.055, N),
        (-0.127, 0.908, 0.81, 0.028, I),
        (-0.112, 0.76, 0.592, 0.167, B),
        (-0.28, 0.428, 0.285, 0.104, M),
        (-0.118, 0.462, 0.268, 0.139, S),
        (-0.164, 0.26, 0.214, 0.215, A),
    ]:
        mount.ring((0, 0, z), r, i, w, c)
    for i, a, x, y in sweep(8, m.pi / 8):
        mount.radial(a, 0.902, -0.215, (0.22, 0.267, 0.215), S)
        mount.radial(a, 1.02, -0.216, (0.024, 0.203, 0.138), C)
        mount.radial(a, 1.04, -0.211, (0.018, 0.156, 0.056), O)
        mount.stud((0.924 * x, 0.924 * y, -0.095), 0.038)
        mount.radial(a, 0.554, -0.126, (0.227, 0.067, 0.116), N)

    rails = Assembly("vanes")
    for z, r, s, w, c in [
        (0.083, 0.882, 0.606, 0.319, A),
        (0.028, 0.904, 0.836, 0.041, N),
        (0.184, 0.901, 0.826, 0.028, L),
        (0.22, 0.854, 0.71, 0.08, S),
        (0.27, 0.759, 0.707, 0.086, B),
        (0.283, 0.677, 0.614, 0.053, I),
        (0.287, 0.613, 0.551, 0.09, M),
        (0.01, 0.734, 0.51, 0.194, C),
    ]:
        rails.ring((0, 0, z), r, s, w, c, Z, 64)
    for i, a, x, y in sweep(8, m.pi / 8):
        rails.radial(a, 0.894, 0.095, (0.23, 0.279, 0.33), M)
        rails.radial(a, 1.015, 0.087, (0.038, 0.228, 0.215), O)
        rails.radial(a, 1.037, 0.11, (0.017, 0.147, 0.049), D)
        rails.radial(a, 0.907, 0.267, (0.169, 0.221, 0.053), C)
        for j in [-1, 1]:
            rails.stud((0.915 * x - j * 0.063 * y, 0.915 * y + j * 0.063 * x, 0.296), 0.026)
    for i, a, x, y in sweep(4):
        rails.radial(a, 0.998, -0.019, (0.49, 0.251, 0.182), C)
        for j, col in enumerate([A, W, B]):
            r = 0.765 + 0.152 * j
            rails.bar((r * x, r * y, -0.061), ((r + 0.228) * x, (r + 0.228) * y, 0.316), 0.088, col, 0.18)
            rails.bar(
                ((r + 0.015) * x, (r + 0.015) * y, -0.06), ((r + 0.233) * x, (r + 0.233) * y, 0.042), 0.062, N
            )
        rails.radial(a, 1.192, -0.147, (0.209, 0.149, 0.1), L)
    for i, a, x, y in sweep(32):
        rails.stud((0.81 * x, 0.81 * y, 0.261), 0.019)
    for t in (-1, 1):
        rails.box((t * 0.661, 0, 0.34), (0.109, 0.179, 0.198), S)
        rails.ring((t * 0.625, 0, 0.392), 0.068, 0.044, 0.036, L, RX)
    seat = (0, 0, 0.392)
    equator = Assembly("pitch", (0, 0, 0.743), seat, (1, 0, 0), 0.893)
    equator.ring(seat, 0.494, 0.412, 0.081, N, Z, 56)
    for sign in (-1, 1):
        equator.ring((0.529 * sign, 0, 0.392), 0.048, 0, 0.147, L, RX, 16)
        equator.ring((0.519 * sign, 0, 0.392), 0.066, 0.047, 0.022, C, RX, 24)
        equator.ring((0, 0.421 * sign, 0.392), 0.049, 0, 0.063, C, RY, 16)
    for i, a, x, y in sweep(12):
        if i % 3:
            equator.radial(a, 0.457, 0.432, (0.069, 0.121, 0.027), A if i % 2 else I)
    meridian = Assembly("roll", (0, 0, 1.593), seat, (0, 1, 0), -1.464, parent="pitch")
    meridian.ring(seat, 0.375, 0.319, 0.07, L, Z, 56)
    for sign in (-1, 1):
        meridian.ring((0, 0.348 * sign, 0.392), 0.037, 0, 0.073, N, RY)
        meridian.ring((0.332 * sign, 0, 0.392), 0.066, 0, 0.087, C, RX, 16)
    for i, a, x, y in sweep(8):
        if i % 2:
            meridian.radial(a, 0.353, 0.419, (0.052, 0.151, 0.034), B)
    rotor = Assembly("ball", (0, 0, 2.466), seat, (1, 0, 0), spin=3.389, parent="roll")
    for x, r, w, col in [
        (0, 0.176, 0.479, B),
        (0, 0.222, 0.076, S),
        (0, 0.225, 0.031, I),
        (-0.09, 0.199, 0.071, A),
        (0.09, 0.199, 0.071, A),
    ]:
        rotor.ring((x, 0, 0.392), r, 0, w, col, RX, 32)
    for i, a, x, y in sweep(12):
        for sign in (-1, 1):
            rotor.box(
                (sign * 0.159, 0.167 * x, 0.392 + 0.167 * y),
                (0.121, 0.053, 0.052),
                N if i % 2 else B,
                (a, 0, 0),
            )
    for sign in (-1, 1):
        rotor.ring((0.247 * sign, 0, 0.392), 0.06, 0, 0.07, N, RX, 16)


def truss():
    lattice = Assembly("truss")
    for i, a, c, s in sweep(6, m.pi / 6):
        lattice.ring((0, 0.583 * c, 0.583 * s), 0.049, 0, 2.269, N, RX, 8)
        for j, (x1, x2) in enumerate([(-1.057, -0.454), (-0.427, 0.427), (0.454, 1.057)]):
            b = a + (-1) ** j * m.pi / 3
            lattice.bar((x1, 0.598 * c, 0.598 * s), (x2, 0.598 * m.cos(b), 0.598 * m.sin(b)), 0.083, W, 0.064)
            lattice.line((x1, 0.511 * c, 0.511 * s), (x2, 0.511 * m.cos(b), 0.511 * m.sin(b)), 0.021, L, 8)
        for x in [-0.442, 0.442]:
            lattice.axial(a, x, 0.575, (0.178, 0.14, 0.132), C)
            lattice.axial(a, x, 0.644, (0.126, 0.031, 0.115), B)
            lattice.axial(a, x, 0.665, (0.104, 0.029, 0.024), I)
    for x in [-1.043, -0.442, 0.442, 1.043]:
        lattice.ring((x, 0, 0), 0.589, 0.398, 0.13, C, RX, 6)
        for w in [-0.083, 0.083]:
            lattice.ring((x + w, 0, 0), 0.607, 0.437, 0.033, N, RX, 6)
            lattice.ring((x + w, 0, 0), 0.425, 0.387, 0.02, L, RX, 24)
    stem = Assembly("shaft", (-3.035, 0, 0), axis=(1, 0, 0), spin=0.614)
    core(stem, [(0, 0.278, 0, 2.543, S), (-1.249, 0.237, 0.134, 0.048, L), (1.249, 0.237, 0.134, 0.048, L)])
    for x in [-0.78, 0, 0.78]:
        stem.ring((x, 0, 0), 0.325, 0, 0.444, G, RX, 32)
        for j in range(-2, 3):
            stem.ring((x + 0.082 * j, 0, 0), 0.337, 0.31, 0.032, N if j else I, RX, 32)
    for i, a, c, s in sweep(8):
        for x in [-1.12, -0.392, 0.392, 1.12]:
            stem.axial(a, x, 0.271, (0.138, 0.022, 0.064), L)
    for t in (-1, 1):
        cheek = Assembly("foot" if t < 0 else "plate", (t * (3.828 if t < 0 else 0.873), 0, 0))
        core(
            cheek,
            [
                (t * 1.18, 0.582, 0.302, 0.109, S),
                (t * 1.25, 0.453, 0.305, 0.094, N),
                (t * 1.309, 0.334, 0.228, 0.062, B),
                (t * 1.34, 0.256, 0.096, 0.032, C),
            ],
        )
        if t == 1:
            cheek.ring((1.362, 0, 0), 0.173, 0.12, 0.021, I, RX)
        for i, a, c, s in sweep(6, m.pi / 6):
            cheek.axial(a, t * 1.174, 0.577, (0.246, 0.206, 0.214), G)
            cheek.axial(a, t * 1.188, 0.683, (0.128, 0.034, 0.176), S)
            cheek.ring((1.298 * t, 0.577 * c, 0.577 * s), 0.08, 0, 0.038, L, RX, 12)
            cheek.stud((t * 1.327, 0.577 * c, 0.577 * s), 0.048, (0, t * m.pi / 2, 0))
            cheek.axial(a + m.pi / 6, t * 1.232, 0.496, (0.034, 0.05, 0.148), W)


def injector():
    end = Assembly("supply", (-1.78, 0, 0))
    core(
        end,
        [
            (-1.049, 0.479, 0.131, 0.331, S),
            (-0.977, 0.539, 0.236, 0.041, N),
            (-1.205, 0.438, 0.136, 0.07, C),
            (-0.88, 0.681, 0.176, 0.111, C),
            (-0.787, 0.717, 0.133, 0.098, B),
        ],
    )
    for i, a, c, s in sweep(6):
        end.axial(a, -1.101, 0.48, (0.175, 0.083, 0.198), C)
        end.axial(a, -1.103, 0.529, (0.082, 0.031, 0.101), L)
        end.stud((-0.755, 0.593 * c, 0.593 * s), 0.05, RX)
    pump = Assembly("coil", (-1.016, 0, 0))
    core(
        pump,
        [
            (-0.28, 0.558, 0.419, 0.869, C),
            (-0.046, 0.604, 0.394, 0.037, N),
            (-0.604, 0.609, 0.431, 0.043, B),
            (-0.653, 0.638, 0.387, 0.033, L),
        ],
    )
    for i, a, c, s in sweep(12):
        pump.axial(a, -0.288, 0.579, (0.724, 0.132, 0.179), A if i % 3 else S)
        pump.axial(a, -0.333, 0.65, (0.546, 0.026, 0.112), C)
        pump.axial(a, -0.318, 0.667, (0.468, 0.021, 0.042), V)
        if i % 2:
            pump.axial(a, 0.034, 0.643, (0.098, 0.037, 0.132), B)
            pump.axial(a, -0.609, 0.643, (0.068, 0.049, 0.145), M)
    clamp = Assembly("yoke")
    core(
        clamp,
        [
            (0.119, 0.747, 0.44, 0.139, S),
            (0.177, 0.747, 0.575, 0.045, N),
            (0.25, 0.672, 0.416, 0.084, L),
            (0.339, 0.701, 0.541, 0.089, M),
        ],
    )
    for i, a, c, s in sweep(6, m.pi / 6):
        clamp.ring((-0.21, 0.73 * c, 0.73 * s), 0.041, 0, 1.202, B, RX, 16)
        for x in [-0.779, -0.532, 0.314]:
            clamp.axial(a, x, 0.732, (0.081, 0.128, 0.121), N)
        clamp.axial(a, 0.057, 0.738, (0.238, 0.162, 0.248), O)
        clamp.axial(a, 0.081, 0.819, (0.146, 0.031, 0.149), S)
        clamp.axial(a, 0.078, 0.835, (0.066, 0.028, 0.073), D)
        clamp.axial(a + m.pi / 6, 0.116, 0.756, (0.088, 0.069, 0.224), C)
        clamp.axial(a + m.pi / 6, 0.124, 0.794, (0.031, 0.013, 0.153), V)
    center = Assembly("shuttle", (0.971, 0, 0), axis=(1, 0, 0), travel=(0.135, 0, 0))
    core(
        center,
        [
            (0.162, 0.384, 0.143, 1.032, C),
            (0.383, 0.397, 0.352, 0.116, A),
            (0.7, 0.361, 0.219, 0.128, N),
            (0.718, 0.289, 0, 0.434, C),
            (0.911, 0.266, 0.137, 0.037, V),
            (0.939, 0.191, 0.061, 0.033, I),
            (0.95, 0.096, 0, 0.041, V),
        ],
    )
    for j in range(8):
        center.ring((j * 0.102 - 0.307, 0, 0), 0.393, 0.348, 0.053, V if j % 2 else B, RX, 32)
    for i, a, c, s in sweep(12):
        center.axial(a, 0.568, 0.372, (0.232, 0.044, 0.101), N)
        center.axial(a, 0.82, 0.278, (0.132, 0.029, 0.066), B)
    nozzle = Assembly("filter", (2.039, 0, 0))
    core(
        nozzle,
        [
            (0.644, 0.649, 0.461, 0.518, C),
            (0.759, 0.692, 0.436, 0.188, B),
            (0.912, 0.704, 0.418, 0.128, M),
            (0.958, 0.614, 0.324, 0.116, C),
            (1.008, 0.594, 0.523, 0.052, N),
            (1.011, 0.516, 0.46, 0.064, V),
            (1.021, 0.443, 0.381, 0.056, M),
            (0.987, 0.366, 0.32, 0.079, A),
            (1.03, 0.35, 0.299, 0.028, I),
        ],
    )
    for i, a, c, s in sweep(12):
        nozzle.axial(a, 0.702, 0.704, (0.546, 0.129, 0.15), S if i % 2 else C)
        nozzle.axial(a, 0.721, 0.774, (0.263, 0.029, 0.04), L)
        nozzle.stud((0.988, 0.703 * c, 0.703 * s), 0.044, RX)
        nozzle.axial(a + 0.25, 0.582, 0.649, (0.117, 0.023, 0.101), V)
        nozzle.ring((1.012, 0.652 * c, 0.652 * s), 0.03, 0, 0.034, B, RX, 8)


def fins():
    beam = Assembly("cradle", (0, 0, -0.972))
    beam.box((0, 0, -0.05), (0.54, 1.884, 0.263), C)
    for j, y in enumerate([-0.879, -0.537, 0.537, 0.879]):
        beam.ring((0, y, 0.004), 0.232, 0.169, 0.107, S, RY, 10)
        beam.ring((0, y, 0.004), 0.239, 0.203, 0.042, L if j % 2 else N, RY, 10)
    for t in [-1, 1]:
        beam.box((0.201 * t, 0, 0.09), (0.086, 1.257, 0.096), B)
        beam.box((0.185 * t, 0, -0.19), (0.099, 1.518, 0.057), M)
        for i in range(12):
            beam.box((0.273 * t, 0.063 * (i - 5.5), -0.014), (0.031, 0.044, 0.181), N)
        beam.bar((t * 0.173, 0.685, -0.12), (t * 1.081, -0.243, -0.083), 0.107, B)
        beam.bar((t * 0.203, -0.538, -0.128), (t * 1.246, -0.595, -0.103), 0.137, S)
        beam.box((0.299 * t, 0.366, 0.105), (0.184, 0.123, 0.167), S)
        beam.box((0.299 * t, -0.51, 0.105), (0.184, 0.123, 0.167), S)
        for y in [-0.879, 0.879]:
            beam.box((t * 0.264, y, 0.235), (0.043, 0.076, 0.445), N)
            beam.box((t * 0.231, y, 0.034), (0.106, 0.141, 0.109), B)
        for x, y in [(1.086, -0.243), (1.243, -0.595)]:
            beam.box((t * x, y, -0.088), (0.157, 0.167, 0.154), C)
            beam.ring((t * x, y, -0.031), 0.066, 0.025, 0.063, L, Z, 12)
            beam.stud((t * x, y, -0.006), 0.034)
        beam.bar((t * 1.087, -0.242, -0.081), (t * 1.243, -0.592, -0.096), 0.065, C)
        for y in [-0.51, 0.366]:
            beam.box((0.356 * t, y, 0.182), (0.067, 0.098, 0.049), B)
    drive = Assembly("spool", (0, -0.063, 0.621), pivot=(0, 0, 0.491), axis=(0, 1, 0), spin=-1.474)
    drive.ring((0, 0, 0.491), 0.21, 0.057, 1.854, S, RY)
    for i in range(10):
        drive.ring((0, -0.71 + i * 0.157, 0.491), 0.236, 0.205, 0.063, B if i % 2 else C, RY)
    for i, a, c, s in sweep(8):
        drive.box((0.197 * c, 0, 0.491 + 0.197 * s), (0.021, 1.69, 0.034), L, (0, -a, 0))
    for y in [-0.93, 0.93]:
        drive.ring((0, y, 0.491), 0.221, 0.071, 0.052, N, RY)
        drive.ring((0, y * 1.059, 0.491), 0.181, 0.067, 0.093, C, RY)
        drive.ring((0, y * 1.117, 0.491), 0.141, 0.103, 0.037, I, RY)
    for t in [-1, 1]:
        side = Assembly(
            "right" if t == 1 else "left", (0.806 * t, 0, 0.493), (0.381 * t, 0, 0.256), (0, 1, 0), -0.203 * t
        )
        for i in range(5):
            x = t * (0.623 + 0.204 * i)
            y = 0.25 - 0.135 * i
            length = 1.887 - 0.234 * i
            z = 0.294 + 0.061 * i
            col = [O, W, W, S, O][i]
            rot = (0, t * -0.15, t * 0.213)
            pos = Vector((x, y, z))
            frame = Euler(rot).to_matrix()
            side.box(pos, (0.166, length, 0.113), col, rot, 0.023)
            for j in [-1, 1]:
                p = pos + frame @ Vector((0, j * (length * 0.5 - 0.115), 0))
                side.box(p, (0.18, 0.229, 0.131), C, rot)
                side.box(
                    p + frame @ Vector((0, 0.021 * j, 0.073)), (0.123, 0.103, 0.032), M if i % 2 else L, rot
                )
                side.stud(p + frame @ Vector((0, 0.021 * j, 0.094)), 0.031, rot)
                for d in [0.158, 0.21]:
                    side.box(
                        p + frame @ Vector((0, -j * d, 0.061)), (0.166, 0.024, 0.012), S if i == 2 else C, rot
                    )
            side.box(pos + frame @ Vector((0, 0, -0.079)), (0.093, length - 0.21, 0.088), S, rot)
            for j in [-1, 1]:
                side.box(
                    pos + frame @ Vector((0.056 * j, 0, 0.059)),
                    (0.011, length - 0.697, 0.012),
                    L if i == 3 else C,
                    rot,
                )
        side.box((t * 0.401, -0.14, 0.292), (0.153, 1.34, 0.108), S)
        side.box((t * 0.401, -0.35, 0.361), (0.063, 0.711, 0.028), Y)
        side.bar((t * 0.417, -0.512, 0.274), (t * 1.484, -0.603, 0.49), 0.073, N)
        side.bar((t * 0.427, 0.322, 0.274), (t * 1.439, 0.037, 0.498), 0.079, B)
        for y in [-0.51, 0.366]:
            side.ring((t * 0.392, y, 0.287), 0.067, 0.019, 0.171, N, RY, 16)
        for i in range(5):
            side.box((t * (0.737 + 0.188 * i), -0.55, 0.295 + 0.061 * i), (0.084, 0.106, 0.114), S)
            side.box((t * (0.609 + 0.192 * i), 0.283 - 0.062 * i, 0.289 + 0.061 * i), (0.139, 0.087, 0.133), S)


# Quantized indexed packet. One contiguous draw range per independent part.
# Attributes in each 12-byte vertex: i16x3 position, i8x3 normal,
# u8 material index, u8 ambient visibility, one reserved byte.
def visibility(tree, count):
    if not count:
        return lambda p, n: 255
    rays = []
    for j in range(count):
        r = m.sqrt((j + 0.5) / count)
        a = j * 2.39996322972865
        rays.append((r * m.cos(a), r * m.sin(a), m.sqrt(1 - r * r)))

    def sample(p, n):
        p = p + n * 0.00126
        u = n.orthogonal().normalized()
        v = n.cross(u)
        loss = 0.0
        for a, b, c in rays:
            hit = tree.ray_cast(p, u * a + v * b + n * c, 0.34)[3]
            if hit is not None:
                loss += 1 / (1 + hit * 8)
        return min(255, round(255 * (1 - 0.85 * loss / count)))

    return sample


def compile_mesh(g, collection, coord, idx, tree, packet):
    unique = {}
    indices = []
    ao = visibility(tree, cfg.samples)
    offset = len(packet)
    mesh = bpy.data.meshes.new(g.meta["role"])
    mesh.from_pydata(g.verts, [], g.faces)
    mesh.update()
    for material in materials:
        mesh.materials.append(material)
    cn = []
    for j, face in enumerate(mesh.polygons):
        face.material_index = c = g.colors[j]
        face.use_smooth = g.smooth[j]
        normal = g.normal[j]
        nf = face.normal.copy()
        ids = []
        if nf.length < 0.98:
            raise ValueError("Degenerate patch", g.meta["role"], j)
        for k, vi in enumerate(g.faces[j]):
            p = g.verts[vi]
            n = Vector(normal[k]).normalized() if normal else nf
            if n.dot(nf) < 0.8:
                raise ValueError("Inverted face", g.meta["role"], j, n, nf)
            cn.append(tuple(n))
            key = (*[round(q * 8192) for q in p], *[round(q * 127) for q in n], c)
            if key not in unique:
                unique[key] = len(unique)
                value = 255 if palette[c][-1] else ao(p, n)
                packet.extend(struct.pack("<3h3b3B", *key, value, 0))
            ids.append(unique[key])
        for k in range(1, len(ids) - 1):
            indices.extend((ids[0], ids[k], ids[k + 1]))
    mesh.normals_split_custom_set(cn)
    if len(unique) > 65535:
        raise ValueError("Split part", g.meta["role"])
    packet.extend(struct.pack(f"<{len(indices)}H", *indices))
    while len(packet) % 4:
        packet.append(0)
    obj = bpy.data.objects.new(f"{idx:02d} · " + g.meta["role"], mesh)
    collection.objects.link(obj)
    obj.location = coord
    obj["inspection"] = json.dumps(g.meta, separators=(",", ":"))
    return {**g.meta, "offset": offset, "vertices": len(unique), "indices": len(indices)}


# Camera and transforms mirror partsweep.js. Euler-free nested bearings share
# a pivot, with the inner bearing rotating in the frame of the outer one.
def pose(b, t, apart, axes):
    pivot = Vector(b["pivot"])
    # Return the two-axis trim mount to neutral before lifting the rings.
    ratio = 1 - apart
    if b["role"] in ("pitch", "roll", "ball"):
        ratio = max(0, 1 - apart * 4)
        apart = max(0, (apart - 0.25) / 0.75)
    angle = t * b["spin"] + b["motion"] * m.cos(t * (1.13 if b["parent"] else 0.815)) * ratio
    rel = Matrix.Rotation(angle, 3, b["axis"])
    if b["parent"]:
        rel = axes[b["parent"]] @ rel
    axes[b["role"]] = rel
    shift = Vector(b["travel"]) * (0.5 + 0.5 * m.cos(t * 3.1)) + Vector(b["pull"]) * apart
    return rel, pivot - rel @ pivot + shift


def audit(idx, steps):
    # Test the positions that the browser actually decodes, not the more
    # precise source silhouettes. Fixed subassemblies are press fits.
    verts = [[Vector(tuple(round(q * 8192) / 8192 for q in p)) for p in g.verts] for g in groups]
    moved = [b["spin"] or b["motion"] or any(b["travel"]) or b["parent"] for b in (g.meta for g in groups)]
    pairs = 0
    conflicts = {}
    if any(moved):
        for i in range(steps):
            t = 31 * i / steps
            apart = 0 if i < steps * 0.75 else (1 + m.cos(8 * m.pi * i / steps)) * 0.5
            bvh = []
            axes = {}
            for k, g in enumerate(groups):
                mat, offset = pose(g.meta, t, apart, axes)
                tree = BVHTree.FromPolygons([mat @ u + offset for u in verts[k]], g.faces)
                for j, other in enumerate(bvh):
                    if not moved[k] and not moved[j]:
                        continue
                    pairs += 1
                    hits = tree.overlap(other)
                    if hits:
                        conflicts.setdefault((g.meta["role"], groups[j].meta["role"]), (i, len(hits), hits[0]))
                bvh.append(tree)
    print("SWEEP", idx, steps, pairs, conflicts, flush=True)
    if conflicts:
        failed.append((idx, conflicts))


def posters():
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.quality = 94
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 896
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.sample_clamp_indirect = 3
    scene.render.use_persistent_data = True
    camera = scene.camera
    for col in scene.collection.children:
        if col != studio:
            col.hide_render = True
    for idx, col, eye in entries:
        col.hide_render = False
        for i in (0, 1):
            axes = {}
            points = []
            direction = Vector(eye if not i else spread[idx]).normalized()
            facing = (-direction).to_track_quat("-Z", "Y")
            camera.rotation_euler = facing.to_euler()
            for obj in col.objects:
                b = json.loads(obj["inspection"])
                mat, offset = pose(b, 0, i, axes)
                obj.matrix_world = Matrix.Translation(offset) @ mat.to_4x4()
                points.extend([facing.inverted() @ (mat @ v.co + offset) for v in obj.data.vertices])
            left, right = min(p.x for p in points), max(p.x for p in points)
            bottom, top = min(p.y for p in points), max(p.y for p in points)
            camera.location = facing @ Vector(((left + right) * 0.5, (bottom + top) * 0.5, 11))
            camera.data.ortho_scale = max(right - left, (top - bottom) * 1280 / 896) * 1.095
            scene.render.filepath = str(out / f"{idx}-{'open' if i else 'whole'}.webp")
            bpy.ops.render.render(write_still=True)
        col.hide_render = True


entries = []
failed = []
spread = {
    3: (0.205, -1, 0.236),
    5: (-0.57, -1, 0.255),
    17: (0.49, -1, 0.41),
    18: (0.29, -1, 0.31),
    19: (0.352, -1, 0.32),
    20: (0.315, -1, 1.117),
}


def bake(idx, label, coord, eye, make):
    start = time.perf_counter()
    groups.clear()
    make()
    if cfg.audit:
        audit(idx, cfg.audit)
    verts, faces = [], []
    for g in groups:
        num = len(verts)
        verts.extend(g.verts)
        faces.extend(tuple(num + v for v in face) for face in g.faces)
    tree = BVHTree.FromPolygons(verts, faces, epsilon=0)
    collection = bpy.data.collections.new(f"{idx:02d} {label}")
    scene.collection.children.link(collection)
    entries.append((idx, collection, eye))
    packet = bytearray()
    parts = [compile_mesh(g, collection, coord, idx, tree, packet) for g in groups]
    metadata = {
        "module": idx,
        "eye": eye,
        "spread": spread[idx],
        "parts": parts,
        "materials": palette,
        "crc": zlib.crc32(packet),
    }
    head = json.dumps(metadata, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    data = struct.pack("<4sI", b"SWD1", len(head)) + head + packet
    (out / f"{idx}.bin").write_bytes(data)
    print(
        "PACK",
        idx,
        label,
        len(parts),
        sum(p["vertices"] for p in parts),
        "verts",
        sum(p["indices"] for p in parts) // 3,
        "tris",
        len(data),
        "bytes",
        round(time.perf_counter() - start, 2),
        "sec",
        flush=True,
    )


groups = []
for idx, label, coord, eye, make in [
    (3, "Flux collar", (-3.7, 1.9, 0), (4.3, -4.3, 2.08), magrail),
    (5, "Scale plates", (0, 1.9, 0), (-2.91, -5.2, 3.22), plating),
    (17, "Trim bearings", (3.7, 1.9, 0), (3.2, -4.3, 4.4), gimbal),
    (18, "Light truss", (-3.7, -1.9, 0), (2.8, -4.6, 3.21), truss),
    (19, "Pulse rail", (0, -1.9, 0), (5, -4, 2.85), injector),
    (20, "Cruise stator", (3.7, -1.9, 0), (1.9, -4.25, 5.7), fins),
]:
    if cfg.only is None or cfg.only == idx:
        bake(idx, label, coord, eye, make)
if failed:
    raise ValueError("Moving interference", failed)
if not cfg.study and cfg.only is None:
    studio = bpy.data.collections.new("Museum hangar")
    scene.collection.children.link(studio)

    def fixture(data, pos):
        obj = bpy.data.objects.new(data.name, data)
        studio.objects.link(obj)
        obj.location = pos
        obj.rotation_euler = (-Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        return obj

    camera = bpy.data.cameras.new("Catalogue")
    camera.type = "ORTHO"
    camera.ortho_scale = 13.95
    scene.camera = fixture(camera, (2.5, -7.7, 25.4))
    for name, energy, col, size, pos in [
        ("Arc", 872, (1, 0.881, 0.702), 6, (-2.6, -2, 6.6)),
        ("Bounce", 464, (0.471, 0.704, 1), 4, (6.6, -1.3, 3)),
        ("Edge", 1290, (0.521, 0.747, 1), 4, (-4, 6, 3.6)),
        ("Sodium", 379, (1, 0.38, 0.17), 3, (4.1, 4.1, -3)),
    ]:
        light = bpy.data.lights.new(name, "AREA")
        light.energy = energy
        light.color = col
        light.shape = "RECTANGLE"
        light.size = size
        light.size_y = size * 0.37
        fixture(light, pos)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                space = area.spaces.active
                space.overlay.show_overlays = False
                space.shading.color_type = "MATERIAL"
                space.region_3d.view_perspective = "CAMERA"
    dest = cfg.root / "tools/ship/hangar/DriveWorks.blend"
    dest.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(dest), compress=True)
    if cfg.posters:
        posters()
