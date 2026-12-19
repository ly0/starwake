"""Geometry, material and coordinate conventions used by both ship builders."""
import math
import bpy
from mathutils import Vector as V

cos, sin, tau = math.cos, math.sin, math.tau
ice, pearl, bronze = 0xD2FFFF, 0xBAC6CC, 0xBF8644
AX, AY, AZ = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))


def bvec(p):
    return V((p[0], -p[2], p[1]))


def game(p):
    return V((p[0], p[2], -p[1]))


def rgb(c):
    return ((c >> 16) & 255, (c >> 8) & 255, c & 255)


materials = {}


def material(col, lit):
    key = col, lit
    if key in materials:
        return materials[key]
    mat = bpy.data.materials.new(("Beacon " if lit else "Alloy ") + f"{col:06X}")
    color = tuple((c / 255) ** 2.2 for c in rgb(col)) + (1,)
    mat.diffuse_color = color
    if bpy.app.version < (5, 0, 0):
        mat.use_nodes = True
    bs = mat.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = color
    bs.inputs["Metallic"].default_value = 0 if lit else 0.42
    bs.inputs["Roughness"].default_value = 0.46 if col != bronze else 0.32
    if lit:
        bs.inputs["Emission Color"].default_value = color
        bs.inputs["Emission Strength"].default_value = 2.8
    materials[key] = mat
    return mat


batches = []


class Batch:
    def __init__(self, name, bevel=0, lit=False, base=False):
        self.name, self.bevel, self.lit, self.base = name, bevel, lit, base
        self.verts, self.faces, self.mats = [], [], []
        batches.append(self)

    def shape(self, points, faces, col):
        offset = len(self.verts)
        self.verts.extend(points)
        for face in faces:
            self.faces.append(tuple(offset + i for i in face))
            self.mats.append(col)

    def create(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata([bvec(v) for v in self.verts], [], self.faces)
        ids = {c: i for i, c in enumerate(dict.fromkeys(self.mats))}
        self.palette = list(ids)
        for color in self.palette:
            mesh.materials.append(material(color, self.lit))
        mesh.polygons.foreach_set("material_index", [ids[c] for c in self.mats])
        mesh.update()
        if getattr(self, 'faired', False):
            from streamform import smooth_metal
            smooth_metal(mesh)
        self.obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(self.obj)
        if self.bevel:
            mod = self.obj.modifiers.new("Machined edges", "BEVEL")
            mod.width = self.bevel
            mod.segments = 1
            mod.limit_method = "ANGLE"
            mod.angle_limit = 0.56
            mod.use_clamp_overlap = True

    def block(self, col, center, size, axis=(AX, AY, AZ)):
        if getattr(self, "faired", False) and not self.lit:
            from forming import square_to_chine
            if square_to_chine(self, col, center, size, axis):
                return
        p = V(center)
        a, b, c = [v * (d * 0.5) for v, d in zip(axis, size)]
        self.shape(
            [
                p - a - b - c,
                p + a - b - c,
                p + a + b - c,
                p - a + b - c,
                p - a - b + c,
                p + a - b + c,
                p + a + b + c,
                p - a + b + c,
            ],
            [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 5), (3, 0, 4, 7)],
            col,
        )

    def beam(self, col, start, end, width, depth=None):
        p, q = V(start), V(end)
        u = (q - p).normalized()
        v = u.cross(AX if abs(u.z) > 0.9 else AZ).normalized()
        self.block(col, (p + q) * 0.5, ((q - p).length, width, depth or width), (u, v, u.cross(v)))

    def barrel(self, col, center, x0, x1, ri, ro, start=0, end=tau, n=32):
        y, z = center
        pts, faces = [], []
        for j in range(n + 1):
            a = start + (end - start) * j / n
            for x, r in ((x0, ri), (x0, ro), (x1, ro), (x1, ri)):
                pts.append(V((x, y + cos(a) * r, z + sin(a) * r)))
            if j < n:
                for k in range(4):
                    t = j * 4
                    faces.append((t + k, t + 4 + k, t + 4 + (k + 1) % 4, t + (k + 1) % 4))
        if end - start < tau - 0.0001:
            faces.extend([(0, 1, 2, 3), tuple(n * 4 + i for i in (3, 2, 1, 0))])
        self.shape(pts, faces, col)


def paint(mat, lit):
    if not mat:
        return ice if lit else pearl
    bs = mat.node_tree.nodes.get("Principled BSDF") if mat.node_tree else None
    channel = (
        "Emission Color" if lit and bs and bs.inputs["Emission Strength"].default_value else "Base Color"
    )
    color = bs.inputs[channel].default_value if bs else mat.diffuse_color
    r, g, b = (round(min(1, max(0, n)) ** (1 / 2.2) * 255) for n in color[:3])
    return (r << 16) | (g << 8) | b


