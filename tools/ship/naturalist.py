"""Closed, smooth surfaces and four-weight skeletons for the planetary fauna.

Work in metres, with +Y up and the face towards -Z as on the flight deck.
The exported mesh stores the bind shape, including its own normals and
linear pigment, and a small table of joint centres. No texture coordinates
need to move independently of the animal.
"""

import itertools
import json
import struct
from math import cos, pi, sin, tau
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector as V

X, Y, Z = (V(axis) for axis in ((1, 0, 0), (0, 1, 0), (0, 0, 1)))


def unit(u):
    return min(1.0, max(0.0, u))


def ease(a, b, x):
    s = unit((x - a) / (b - a))
    return s * s * (3 - 2 * s)


def hue(key):
    return V(tuple((((key >> i) & 255) / 255) ** 2.2 for i in (16, 8, 0)))


def spline(rows, x):
    """Shape-preserving cubic interpolation through irregular sections."""
    i = 0
    while i + 2 < len(rows) and x > rows[i + 1][0]:
        i += 1
    a, b, c, d = (
        rows[max(0, i - 1)],
        rows[i],
        rows[i + 1],
        rows[min(i + 2, len(rows) - 1)],
    )
    h = c[0] - b[0]
    s = unit((x - b[0]) / h)

    def step(j, r, u):
        return (u[j] - r[j]) / (u[0] - r[0])

    def slope(f, g):
        return 2 * f * g / (f + g) if f * g > 0 else 0

    def value(j):
        q = step(j, b, c)
        m0 = q if a is b else slope(step(j, a, b), q)
        m1 = q if c is d else slope(q, step(j, c, d))
        return (
            b[j]
            + (c[j] - b[j]) * (3 - 2 * s) * s * s
            + h * s * (1 - s) * ((1 - s) * m0 - s * m1)
        )

    return tuple(value(j) for j in range(1, len(b)))


def skin(a, b, t):
    return [(a, 1 - t), (b, t)]


def chain(links, t):
    x = unit(t) * (len(links) - 1)
    j = min(len(links) - 2, int(x))
    return skin(links[j], links[j + 1], x - j)


def dye(tone, rough=0.63, light=0, silk=0, pore=1):
    if isinstance(tone, int):
        tone = hue(tone)
    return (tone, rough, light, silk, pore)


class Animal:
    def __init__(self, name):
        self.name = name
        self.joints = []
        self.points = []
        self.labels = []
        self.faces = []
        self.shells = 0
        self.strips = []
        self.bone("heart", V((0, 0, 0)), None)

    def bone(self, name, p, parent=0):
        if parent is not None:
            assert parent < len(self.joints)
        i = len(self.joints)
        self.joints.append([name, parent, [round(f, 6) for f in p]])
        return i

    def vertex(self, p, color, rig, mark):
        if isinstance(rig, int):
            rig = [(rig, 1)]
        if isinstance(color, int):
            color = dye(color)
        self.points.append(V(p))
        self.labels.append((color, rig, mark))
        return len(self.points) - 1

    def loft(
        self, rings, n, section, *, max_stride=None, tip_rings=0, keep_section=False
    ):
        # Continuous circumferential seam. Keep two proper pole verts
        # instead of duplicating a collapsed ring into zero-area faces.
        self.strips.append(
            (
                len(self.points),
                len(self.faces),
                rings,
                n,
                max_stride,
                tip_rings,
                keep_section,
            )
        )
        sides = []
        for j in range(rings + 1):
            u = j / rings
            sides.append([self.vertex(*section(u, tau * k / n)) for k in range(n)])
        for j in range(rings):
            a, b = sides[j], sides[j + 1]
            for k in range(n):
                h = (k + 1) % n
                self.faces.extend(((a[k], a[h], b[h]), (a[k], b[h], b[k])))
        for loop in [sides[0], sides[-1]]:
            centre = sum((self.points[i] for i in loop), V((0, 0, 0))) / len(loop)
            tip = self.vertex(centre, *self.labels[loop[0]])
            for i, k in enumerate(loop):
                self.faces.append((tip, k, loop[(i + 1) % n]))
        self.shells += 1

    def egg(
        self,
        centre,
        radii,
        color,
        bone,
        rings=10,
        n=16,
        axes=None,
        mark=(0, 0),
        *,
        max_stride=None,
    ):
        x, y, z = axes if axes is not None else (X, Y, Z)
        centre = V(centre)

        def section(u, a):
            p = (u - 0.5) * (pi - 0.154)
            v = (
                centre
                + z * (sin(p) * radii[2])
                + x * (cos(p) * cos(a) * radii[0])
                + y * (cos(p) * sin(a) * radii[1])
            )
            return v, color, bone, mark

        self.loft(rings, n, section, max_stride=max_stride)

    def filament(self, count, n, axis, paint, rig, up=Y, *, max_stride=None):
        """Swept ellipse with a parallel-transport frame along its spine."""
        sections = []
        tangent = up.copy()
        for j in range(count + 1):
            t = j / count
            p, rx, ry = axis(t)
            forward = (
                axis(unit(t + 0.0005))[0] - axis(unit(t - 0.0005))[0]
            ).normalized()
            horizontal = tangent.cross(forward)
            if horizontal.length < 0.0001:
                horizontal = forward.orthogonal()
            horizontal.normalize()
            tangent = forward.cross(horizontal).normalized()
            sections.append((p, rx * horizontal, ry * tangent))

        def sample(t, a):
            p, x, y = sections[round(t * count)]
            color = paint(t, a) if callable(paint) else paint
            return (
                p + x * cos(a) + y * sin(a),
                color,
                rig(t) if callable(rig) else rig,
                (0, 0),
            )

        self.loft(count, n, sample, max_stride=max_stride)

    def levels(self, mesh, skip, threshold):
        # Both distant meshes reference the *same* centres, bind
        # coordinates, normals and joints as the close mesh. Thin ribs
        # may fall below a pixel but the wing tips never change phase.
        result = bytearray()
        for start, first, rings, n, max_stride, tip_rings, keep_section in self.strips:
            i = start + (rings // 2) * n
            width = max((self.points[i] - p).length for p in self.points[i : i + n])
            # A narrow filament may still span dozens of pixels. Keep the
            # full curve at both distance levels when it is long enough.
            length = (self.points[start] - self.points[start + rings * n]).length
            if max_stride is None and width < threshold and length < threshold * 7:
                continue
            face = list(mesh.polygons[first].vertices)
            assert set(face) == {start, start + 1, start + 1 + n}
            reverse = face[(face.index(start) + 1) % 3] != start + 1

            def triangle(a, b, c, flip=reverse):
                result.extend(struct.pack("<3H", a, c if flip else b, b if flip else c))

            stride = (
                min(max_stride, skip)
                if max_stride
                else min(2.5, skip)
                if length > 30 * width
                else skip
            )
            around = n if keep_section else max(4, round(n / stride))
            steps = max(3, round(rings / stride))
            long = [start + round(rings * j / steps) * n for j in range(steps + 1)]
            if tip_rings:
                # Long vanes taper rapidly in the last few percent.
                # Add the missing sections at that end only.
                long = sorted(
                    set(long).union(
                        start + i * n for i in range(max(0, rings - tip_rings), rings)
                    )
                )
            short = [round(n * k / around) for k in range(around)] + [0]
            centre = start + (rings + 1) * n
            for k, h in itertools.pairwise(short):
                triangle(centre, start + h, start + k)
                for a, b in itertools.pairwise(long):
                    triangle(a + k, a + h, b + h)
                    triangle(a + k, b + h, b + k)
                triangle(centre + 1, long[-1] + k, long[-1] + h)
        return result

    def write(self, dest, *, far=(4.5, 0.256)):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.update()
        edit = bmesh.new()
        edit.from_mesh(mesh)
        assert all(e.is_manifold for e in edit.edges)
        bmesh.ops.recalc_face_normals(edit, faces=edit.faces[:])
        assert all(e.is_contiguous for e in edit.edges)
        for f in edit.faces:
            f.smooth = True
        edit.to_mesh(mesh)
        edit.free()
        mesh.update()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        assert len(mesh.vertices) == len(self.points) < 65536
        assert len(self.joints) < 256
        assert len(mesh.polygons) == 2 * len(mesh.vertices) - 4 * self.shells
        lo = [min(p[i] for p in self.points) for i in range(3)]
        span = [max(p[i] for p in self.points) - lo[i] for i in range(3)]
        lods = [self.levels(mesh, 2.5, 0.077), self.levels(mesh, *far)]
        header = json.dumps(
            {
                "joints": self.joints,
                "lo": lo,
                "span": span,
                "name": self.name,
                "shells": self.shells,
                "facets": [len(layer) // 6 for layer in lods],
            },
            separators=(",", ":"),
        ).encode()
        header += b" " * (-len(header) % 4)
        records = bytearray(
            struct.pack(
                "<8sIII",
                b"SWFAUN01",
                len(mesh.vertices),
                len(mesh.polygons),
                len(header),
            )
        )
        records += header
        for i, v in enumerate(mesh.vertices):
            assert (v.co - self.points[i]).length < 0.00001
            assert v.normal.length > 0.999
            (col, rough, light, silk, pore), links, mark = self.labels[i]
            albedo = [round(unit(k) ** (1 / 2.2) * 255) for k in col] + [
                round(rough * 255)
            ]
            pos = [round(65535 * unit((v.co[k] - lo[k]) / span[k])) for k in range(3)]
            normal = [round(f * 32767) for f in v.normal]
            assert len(links) <= 4 and abs(sum(w for _, w in links) - 1) < 0.000001
            ids = [bone for bone, _ in links]
            w = [round(weight * 255) for _, weight in links]
            w[w.index(max(w))] += 255 - sum(w)
            ids.extend([0] * (4 - len(ids)))
            w.extend([0] * (4 - len(w)))
            optics = [round(255 * unit(f)) for f in (light, silk, pore, 1)]
            uv = [round(unit(f) * 65535) for f in mark]
            records += struct.pack(
                "<3H3h4B4B4B4B2H", *pos, *normal, *ids, *w, *albedo, *optics, *uv
            )
        for f in mesh.polygons:
            records += struct.pack("<3H", *f.vertices)
        for layer in lods:
            print("Distance mesh", len(layer) // 6, "triangles")
            records += layer
        dest = Path(dest)
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(records)
        print(
            self.name,
            len(self.points),
            "vertices",
            len(mesh.polygons),
            "triangles",
            self.shells,
            "shells",
            len(self.joints),
            "bones",
            span,
            len(records),
            "bytes",
        )
