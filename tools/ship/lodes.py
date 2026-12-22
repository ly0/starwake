"""Survey catalogue, in metres, with Z up.

blender -b --factory-startup --python-exit-code 1 -P tools/ship/lodes.py -- web/media/descent

The optional second argument is a Blender file for inspecting all formations.
The server owns both the sample product and the obstacle, 21 m tall and
13 m in radius. The mineral and living parts share a single indexed mesh.
Small pieces have separate index ranges so distance never swaps a silhouette.
"""

import gzip
import random
import struct
import sys
from math import cos, floor, pi, sin, sqrt, tau
from pathlib import Path

import bpy
from mathutils import Vector as V
from mathutils import noise

up = V((0, 0, 1))
east = V((1, 0, 0))
north = V((0, 1, 0))
rng = random.Random()
rnd = rng.uniform
pick = rng.choice


def clamp(x):
    return min(1, max(0, x))


def paint(colour, rough=0.74, metal=0.01, light=0):
    return (
        colour >> 16,
        colour >> 8 & 255,
        colour & 255,
        round(rough * 255),
        round(metal * 255),
        round(light * 255),
    )


def shade(tone, gain):
    return tuple(min(255, max(0, round(x * gain))) for x in tone[:3]) + tone[3:]


def mix(a, b, amount):
    x = clamp(amount)
    return tuple(round(m + (n - m) * x) for m, n in zip(a, b))


def unit(a):
    return V((cos(a), sin(a), 0))


def around(r, z=0, a=None):
    if a is None:
        a = rnd(0, tau)
    return unit(a) * r + up * z


def ramp(keys, t):
    i = max(0, min(len(keys) - 2, floor(t)))
    return mix(keys[i], keys[i + 1], t - i)


def cross(dir):
    return (east if abs(dir.x) < 0.79 else north).cross(dir).normalized()


def axis(center, pitch=0, yaw=0):
    w = unit(yaw) * sin(pitch) + up * cos(pitch)
    a = unit(yaw) * cos(pitch) - up * sin(pitch)
    b = unit(yaw + 0.5 * pi)
    return lambda x, y, z: V(center) + x * a + y * b + z * w


def linear(x):
    x /= 255
    return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4


class Survey:
    def __init__(self):
        self.point = []
        self.finish = []
        self.triangles = []
        self.band = []
        self.smooth = []

    def put(self, v, tone):
        self.point.append(V(v))
        self.finish.append(tone)
        return len(self.point) - 1

    def triangle(self, a, b, c, level, smooth):
        p, q, r = self.point[a], self.point[b], self.point[c]
        if (q - p).cross(r - p).length_squared < 1e-12:
            return
        self.triangles.append((a, b, c))
        self.band.append(level)
        self.smooth.append(smooth)

    def strip(self, rows, level=0, smooth=True, cap=True, loop=True, reverse=False):
        last = None
        for row in rows:
            indices = [self.put(p, c) for p, c in row]
            if last is None:
                first = indices
            else:
                for j, a in enumerate(last):
                    k = (j + 1) % len(last)
                    if not loop and k == 0:
                        continue
                    b, c, d = last[k], indices[k], indices[j]
                    if reverse:
                        b, d = d, b
                    self.triangle(a, b, c, level, smooth)
                    self.triangle(a, c, d, level, smooth)
            last = indices
        if cap:
            for edge, top in [(first, False), (last, True)]:
                mid = sum((self.point[i] for i in edge), V()) / len(edge)
                mean = self.put(mid, self.finish[edge[0]])
                for a, b in zip(edge, edge[1:] + edge[:1]):
                    if top == reverse:
                        a, b = b, a
                    self.triangle(a, b, mean, level, False)

    def mesh(self, code, name, slot):
        obj = bpy.data.meshes.new(name)
        r = max(p.xy.length for p in self.point)
        h = max(p.z for p in self.point)
        scale = min(12.92 / r, 1.27)
        # Normalize in physical space before asking Blender for corner normals.
        points = [(p.x * scale, p.y * scale, p.z * 21 / h) for p in self.point]
        obj.from_pydata(points, [], self.triangles)
        obj.polygons.foreach_set("use_smooth", self.smooth)
        obj.update()
        assert not obj.validate()
        normals = [n.vector.copy() for n in obj.corner_normals]
        col = obj.color_attributes.new(name="Albedo", type="FLOAT_COLOR", domain="POINT")
        col.data.foreach_set(
            "color", [v for c in self.finish for v in (*[linear(i) for i in c[:3]], 1.0)]
        )
        prop = obj.attributes.new(name="RoughnessMetalnessGlow", type="FLOAT_VECTOR", domain="POINT")
        prop.data.foreach_set("vector", [k / 255 for c in self.finish for k in c[3:6]])
        leaf = obj.attributes.new(name="Detail", type="INT", domain="FACE")
        leaf.data.foreach_set("value", self.band)
        show = bpy.data.objects.new(name, obj)
        bpy.context.collection.objects.link(show)
        show.location = (slot % 4 * 32, slot // 4 * 32, 0)
        show["product"] = code
        quantized = [V(tuple(round(v * 32767) for v in (x / 13, z / 21, -y / 13))) for x, y, z in points]
        compact = {}
        indices = []
        result = bytearray()
        cut = []
        for level in range(3):
            for i, tri in enumerate(self.triangles):
                if self.band[i] != level:
                    continue
                p0, p1, p2 = (quantized[k] for k in tri)
                face = (p1 - p0).cross(p2 - p0).normalized()
                assert face.length > 0.999
                corners = []
                for j, idx in enumerate(tri):
                    x, y, z = points[idx]
                    norm = normals[3 * i + j]
                    n = V((13 * norm.x, 21 * norm.z, -13 * norm.y)).normalized()
                    # Very thin folds and chips may share an averaged normal
                    # facing into the mesh. Clamp at the geometric silhouette.
                    if n.dot(face) < 0.001:
                        n = face
                    assert n.length > 0.9999 and z >= -21
                    q = tuple(round(k * 32767) for k in (x / 13, z / 21, -y / 13, *n))
                    color = self.finish[idx]
                    value = struct.pack(
                        "<6h8B", *q, *color[:3], level, *color[3:6], color[6] if len(color) > 6 else 0
                    )
                    if value not in compact:
                        compact[value] = len(compact)
                        result.extend(value)
                    corners.append(compact[value])
                indices.extend(corners)
            cut.append(len(indices))
        assert len(compact) < 65536 and len(indices) % 3 == 0
        result.extend(struct.pack(f"<{len(indices)}H", *indices))
        pack = gzip.compress(bytes(result), compresslevel=7, mtime=0)
        print(code, name, round(r * scale, 3), len(compact), [k // 3 for k in cut], len(pack), flush=True)
        return struct.pack("<6I", code, len(compact), *cut, len(pack)), pack


def profile(
    pos,
    steps,
    n=16,
    level=0,
    *,
    tilt=0,
    yaw=0,
    ellipse=1,
    tiling=0.06,
    crease=0.07,
    smooth=True,
    twist=0,
    cap=True,
):
    # Sections are (height, radius, finish). The same angular faults
    # run through consecutive rings, including the overhangs of caps.
    change = axis(pos, tilt, yaw)
    offset = rnd(-3, 3)
    phase = rnd(0, tau)
    freq = pick((3, 4, 5))
    arc = [tau * (j + rnd(-0.116, 0.116)) / n for j in range(n)]
    factor = [rnd(-0.2, 0.2) for j in range(n)]
    rows = []
    for i, (z, r, c) in enumerate(steps):
        row = []
        f = i / (len(steps) - 1)
        for j, a in enumerate(arc):
            t = a + twist * f
            radial = 1 + tiling * (
                0.44 * sin(2 * a + phase)
                + 0.37 * sin(freq * a + offset)
                + 0.27 * cos(7 * a + phase + f * 1.6)
                + factor[j]
            )
            dz = (
                crease
                * r
                * (0.48 * cos(freq * a + offset) + 0.32 * sin(2 * a + phase + f) + 0.2 * sin(9 * a))
            )
            p = change(r * radial * cos(t), r * radial * sin(t) * ellipse, z + dz)
            row.append((p, shade(c, 1 + 0.04 * sin(a * freq + offset) + rnd(-0.028, 0.028))))
        rows.append(row)
    body.strip(rows, level, smooth, cap)


def tube(points, radii, colours, n=9, level=0, ribs=0, flat=False, ratio=1, twist=0):
    pts = list(map(V, points))
    rows = []
    u = cross((pts[1] - pts[0]).normalized())
    for i, p in enumerate(pts):
        direction = (pts[min(len(pts) - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
        u = (u - direction * u.dot(direction)).normalized()
        v = direction.cross(u)
        r = radii[i]
        ring = []
        for j in range(n):
            a = tau * j / n + i * twist
            bulge = cos(a * 3 + i * 0.29)
            point = p + r * (1 + ribs * bulge) * (u * cos(a) + v * (ratio * sin(a)))
            ring.append((point, shade(colours[i], 1 + 0.67 * ribs * bulge)))
        rows.append(ring)
    body.strip(rows, level, not flat)


def striae(x, y, z):
    p = V((x, y, z))
    return noise.noise(p, noise_basis="PERLIN_ORIGINAL")


def veins(x, y, z):
    return (
        striae(x, y, z)
        + 0.42 * striae(x * 2.66 + 51, y * 2.21, z * 2.77)
        + 0.154 * striae(x * 6.35 + 71, y * 5.27, z * 7.34)
    )


def lens(pos, rad, col, n=10, bands=6, level=1, tilt=0, yaw=0, smooth=True, flute=0.018):
    steps = []
    for j in range(bands + 1):
        t = pi * (j / bands - 0.5) * 0.963
        steps.append((rad[2] * sin(t), rad[0] * cos(t), shade(col, 0.9 + 0.1 * sin(t))))
    profile(
        pos,
        steps,
        n,
        level,
        tilt=tilt,
        yaw=yaw,
        ellipse=rad[1] / rad[0],
        smooth=smooth,
        tiling=flute,
        crease=0.016,
    )


def crag(pos, r, h, col, n=7, level=1, yaw=None, smooth=False):
    if yaw is None:
        yaw = rnd(0, tau)
    sections = [
        (-0.47 * h, 0.64 * r, 0.47),
        (-0.12 * h, r, 0.72),
        (0.24 * h, 0.94 * r, 1),
        (0.5 * h, 0.52 * r, 1.14),
    ]
    profile(
        pos,
        [(z, s, shade(col, f)) for z, s, f in sections],
        n,
        level,
        tilt=rnd(-0.32, 0.32),
        yaw=yaw,
        ellipse=rnd(0.56, 1.12),
        tiling=0.28,
        crease=0.22,
        smooth=smooth,
        twist=0.13,
    )


def debris(col, r=10.55, h=1, blocks=19, chips=36, water=False):
    profile(
        (0, 0, 0),
        [
            (-3.6, r * 0.79, shade(col, 0.36)),
            (-0.64, r, shade(col, 0.57)),
            (0.537 * h, 0.87 * r, col),
            (1.27 * h, 0.632 * r, shade(col, 1.1)),
            (1.36 * h, 0.16 * r, shade(col, 0.87)),
        ],
        24,
        0,
        tiling=0.176,
        crease=0.044,
        smooth=water,
    )
    for i in range(blocks + chips):
        big = i < blocks
        d = rnd(0.47 * r, 1.02 * r) if big else rnd(0.58 * r, 1.18 * r)
        scale = rnd(1.16, 2.4) if big else rnd(0.13, 0.87)
        z = max(0.023, 1.28 * (0.95 - (d / r) ** 2) * h)
        crag(
            around(d, z, i * 2.39996),
            scale,
            scale * rnd(0.54, 1.86),
            shade(col, rnd(0.68, 1.36)),
            level=1 if big else 2,
            smooth=water,
            n=pick((5, 6, 7)),
        )


def prismatic(start, end, width, base, tip, n=6, level=1, cap=0.14):
    p = V(start)
    d = V(end) - p
    f = max(0.41, min(0.87, 1 - width / d.length * 0.58))
    tube(
        [p, p + 0.18 * d, p + f * d, p + (0.017 + 0.98 * f) * d, p + d],
        [width * 0.71, width, width, 0.92 * width, width * cap],
        [shade(base, 0.44), base, mix(base, tip, 0.53), tip, shade(tip, 1.09)],
        n,
        level,
        flat=True,
    )


def path(a, b, c, d, t):
    u = 1 - t
    return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d


# Iridescent bladder kelp. Two staggered whorls lean with the same current.
def algae():
    root = paint(0x524842, 0.84)
    jade = paint(0x125650, 0.45)
    kelp = paint(0x2D9591, 0.29, 0.108)
    edge = paint(0xACCE88, 0.37, 0.06, 0.097)
    vein = paint(0xECB15C, 0.245, 0.098, 0.189)
    bulb = paint(0xFE9638, 0.204, 0.14, 0.267)
    debris(root, 9.42, 0.931, water=True)
    for j in range(19):
        tier = 0 if j < 7 else 1 if j < 13 else 2
        a = j * 2.39996 + 0.67
        d = unit(a)
        l = unit(a + pi / 2)
        length = rnd(15.2, 20) if tier == 0 else rnd(8.7, 13.4) if tier == 1 else rnd(4.6, 7.1)
        spread = rnd(2.7, 5.63) if tier == 0 else rnd(5.9, 8.64) if tier == 1 else rnd(3.51, 4.92)
        start = d * rnd(0.2, 2.26) if tier < 2 else d * 5.23
        end = start + up * length + d * spread + north * (length * 0.113)
        if tier == 2:
            end -= 1.39 * up
        b = start + up * (length * 0.29) + d * (spread * 0.162)
        c = end - up * (length * 0.16) - l * rnd(-2.24, 2.24) - d * spread * 0.38
        k = rnd(0.65, 1.34)

        def stalk(t, start=start, b=b, c=c, end=end, l=l, k=k, a=a):
            return path(start, b, c, end, t) + l * (k * 0.43 * sin(t * 5.41 + a))

        f = [0, 0.076, 0.134, 0.176, 0.25, 0.51, 0.74, 0.93, 0.994]
        tube(
            [stalk(t) for t in f],
            [r * k for r in [0.65, 0.6, 0.78, 0.51, 0.38, 0.237, 0.196, 0.103, 0.02]],
            [root, jade, kelp, kelp, jade, jade, kelp, edge, vein],
            9,
            min(1, tier),
            0.085,
        )
        lens(stalk(0.18), (0.39 * k, 0.54 * k, 0.89 * k), mix(kelp, edge, 0.63), 10, 6, 1, 0.29, a)
        width = k * (1.274 if tier == 0 else 1.06 if tier == 1 else 0.76)
        chirality = 1 if j % 3 else -1
        for side in [-1, 1]:
            rows = []
            for m in range(25):
                t = 0.189 + 0.809 * m / 24
                along = m / 24
                p = stalk(t)
                delta = (stalk(t + 0.004) - stalk(t - 0.004)).normalized()
                face = delta.cross(d).normalized()
                toward = delta.cross(face)
                twist = chirality * (along * 1.91 - 0.4) + 0.432 * sin(6 * t + j)
                u = face * cos(twist) + toward * sin(twist)
                v = toward * cos(twist) - face * sin(twist)
                lateral = (0.063 + sin(pi * along) ** 0.707) * width
                lateral *= 1 + 0.093 * sin(m * 1.91 + side) + 0.052 * cos(m * 3.07 - j)
                pigment = mix(jade, kelp, 0.19 + 0.71 * along)
                pigment = shade(pigment, rnd(0.92, 1.12))
                ribbon = []
                # Closed folded blades. A small luminous line follows the edge.
                for x, z in [
                    (0, -1),
                    (0.39, -1),
                    (0.85, -1),
                    (0.96, -1),
                    (1, 0),
                    (0.96, 1),
                    (0.85, 1),
                    (0.42, 1),
                    (0, 1),
                ]:
                    fold = 0.119 * sin(along * 13.6 + j) + 0.153 * sin(m * 1.72 + side)
                    depth = lateral * (x * x * (0.347 + fold) - 0.21 * sin(x * pi))
                    pnt = p + u * (lateral * x * side) + v * (depth + 0.039 * z * (1.4 - 0.87 * x))
                    tone = mix(pigment, edge, clamp((x - 0.832) * 5.52))
                    if x == 0:
                        tone = mix(tone, vein, 0.64)
                    ribbon.append((pnt, shade(tone, 1 + 0.038 * z) + (1 + round(x * 126),)))
                if side < 0:
                    ribbon.reverse()
                rows.append(ribbon)
            body.strip(rows, min(tier, 1))
        for t in [0.21, 0.29, 0.395, 0.51, 0.612, 0.716, 0.812, 0.91]:
            size = k * (1.09 - t) * rnd(0.107, 0.289) + 0.047
            lens(stalk(t) - d * 0.216 * k, (size, size, 0.172 + 1.67 * size), bulb, 7, 4, 2, 0.37, a)
    for j in range(27):
        a = j * 2.39996
        pos = around(rnd(4.2, 8.71), -0.18, a)
        w = rnd(0.31, 0.82)
        tube(
            [pos, pos + up * 0.91, pos + up * 1.89 + unit(a) * 0.44],
            [w, w * 0.62, w * 0.197],
            [root, jade, kelp],
            6,
            1,
            0.117,
        )
        lens(
            pos + up * 1.92 + unit(a) * 0.44,
            (w * 0.31, w * 0.31, w * 0.651),
            mix(bulb, vein, rnd(0, 0.24)),
            8,
            5,
            2,
            0.43,
            a,
        )

    # Small folded blades of a different age rise in separate tufts
    # between the bladders. Their brown bases shadow the damp substrate.
    for j in range(152):
        a = j * 2.39996
        r = rnd(1.43, 9.45)
        p = around(r, max(-0.05, 1.084 - r * 0.102), a)
        h = rnd(1.22, 3.82) * (1.19 - 0.074 * r)
        side = unit(a + rnd(-1.6, 1.6))
        d = side.cross(up)
        k = side * rnd(0.483, 1.63) + north * 0.55
        w = rnd(0.126, 0.36)
        mid = mix(jade, paint(0x79985A, 0.58), rnd(0.1, 0.92))
        rows = []
        for t in [0, 0.233, 0.524, 0.719, 0.98]:
            at = p + k * t * t + up * h * (1.23 * t - 0.23 * t * t)
            tone = mix(shade(root, 0.47), mid, t * 1.69)
            s = d * (0.07 + sin(t * pi) ** 0.7) * w
            rows.append(
                [
                    (at - s, shade(tone, 1.22)),
                    (at - side * w * 0.33, tone),
                    (at + s, shade(tone, 1.22)),
                    (at + side * w * 0.17, shade(tone, 0.78)),
                ]
            )
        body.strip(rows, 1 if j < 86 else 2)


# Iron: tabular ore in a gossan cut by long metal-rich ledges.


def ridge(
    origin,
    radius,
    height,
    stretch,
    azimuth,
    face,
    repose=0.98,
    width=63,
    bands=53,
    *,
    level=0,
    lean=0.17,
    bent=0.17,
    shelf=0,
):
    # Each vertical section follows the same tilted seam, with a fault
    # cutting through the strike. Radius retreats faster on the lee side.
    cols = []
    d = unit(azimuth)
    n = d.cross(up)
    phase = rnd(-4, 6)
    for i in range(width):
        u = tau * (i + 0.042 * sin(i)) / width
        dx = cos(u)
        dy = sin(u)
        v = d * dx + unit(azimuth + 0.5 * pi) * dy * stretch
        cols.append(
            (
                dx,
                dy,
                v,
                0.89
                + 0.143 * cos(3 * u + phase)
                + 0.084 * sin(6 * u - 0.25)
                + 0.042 * sin(15 * u + phase),
            )
        )
    rows = []
    for i in range(bands):
        t = i / (bands - 1)
        q = 1 - abs(2 * t - 1)
        row = []
        for j, (x, y, v, factor) in enumerate(cols):
            u = tau * j / width
            layer = veins(x * 2.27 + phase, y * 2.27, t * 4.34)
            m = veins(x + phase, y, t)
            warp = sin(phase + u * 2.17 + 3 * t) * 0.018 + 0.04 * layer
            z = t + q * warp
            edge = 0.78 + 0.22 * max(0.02, 1 - x * x * 0.689 - y * 0.21)
            retreat = pow(max(0.000001, 1 - t**3), repose * 0.5) * max(0.05, (1.0 - 0.62 * z))
            if shelf:
                cut = t ** (4.1 + shelf * 7.2)
                retreat = pow(max(0.001, 1 - cut), 0.344) * (1 - shelf * z * 0.36) * (0.9 + 0.18 * layer)
            radial = radius * (retreat + 0.004) * factor
            radial *= 1 + 0.24 * layer + 0.39 * m + 0.075 * sin(47 * z + layer * 3 + phase)
            p = V(origin) + v * radial + up * ((height + 1.95) * z - 1.95)
            p += d * (height * lean * z) + n * (height * bent * z * sin(1.133 * z + phase))
            p.z += min(3, radial) * (0.38 * m + 0.23 * x - 0.139 * y) - (1 - edge) * q * 0.26 * height
            # Irregular bedding and a shear across the exposed face.
            k = p.z - 0.087 * p.x + 0.24 * p.y - 0.62 * sin(p.x * 0.43) + 0.32 * layer
            fault = 0.5 + 0.5 * clamp(0.54 + 1.57 * x - 0.71 * y - 0.8 * z)
            band = sin(k * 3.17) + 0.42 * sin(k * 9.47 + 1.2) + 0.32 * cos(k * 19.9 + 5.11)
            p += v * (radial * 0.051 * (band + 2.53 * (fault - 0.75)))
            p.z += layer * 0.39 * min(1, radial * 0.322)
            if shelf:
                run = 0.72 * x + y * 0.52
                slip = 1 if (x - 0.322 * y > 0.1 and t < 0.814) else -0.42
                p += d * (0.13 * slip) + v * (radius * 0.026 * cos(39 * z + phase) * run)
                p.z += (radial * 0.274 * run + slip * 0.67 + radial * 0.133 * layer) * t * t
                p.z -= 1.13 * abs(x + 0.17 * y) * (t > 0.789) * min(1.0, radial)
                k += 0.74 * run - 0.626 * p.y + 0.227 * p.x - 0.431 * t * slip
            tone = face(p, k, layer, m, band, t)
            row.append(
                (
                    p,
                    shade(
                        tone,
                        (0.74 + 0.227 * fault + 0.114 * band + 0.122 * layer)
                        * (0.69 + 0.31 * min(1, t * 4)),
                    ),
                )
            )
        rows.append(row)
    body.strip(rows, level)


def iron():
    rind = paint(0x713E2C, 0.837)
    rust = paint(0xBC5731, 0.711, 0.139)
    core = paint(0x3E4047, 0.563, 0.331)
    steel = paint(0xA6A39C, 0.273, 0.69)
    blue = paint(0x696372, 0.446, 0.415)

    def face(p, k, a, b, w, t):
        seam = sin(k * 1.17 + b * 2.9) + 0.73 * cos(k * 2.21 + t * 1.34) + a * 0.83
        ore = mix(core, blue, a * 0.6 + 0.35 * w + 0.32)
        ore = mix(ore, steel, (w - 1.12) * 2.42)
        return mix(ore, mix(rind, rust, a + 0.53), (seam - 0.51) * 1.89)

    debris(rind, 10.62, 1.28)
    ridge(
        (-0.12, 0.64, 0),
        7.77,
        20,
        0.612,
        -0.326,
        face,
        1.37,
        78,
        68,
        lean=-0.186,
        bent=-0.115,
        shelf=0.98,
    )
    for j in range(8):
        a = j * 2.41
        s = around(rnd(4.3, 7.2), 0, a)
        h = [12.6, 6.7, 15.4, 7.4, 12.66, 16.6, 5.13, 9.65][j]
        ridge(
            s, rnd(3.26, 4.23), h, 0.613, -0.326, face, 0.68, 33, 32, lean=-0.19, bent=0.149, shelf=0.721
        )
    for j in range(24):
        a = tau * (j + 0.37) / 24
        pos = around(rnd(4.1, 7.68), -0.81, a)
        r = rnd(1.04, 2.15)
        h = rnd(4.76, 11.4)
        profile(
            pos,
            [
                (0, r, core),
                (0.23 * h, 1.12 * r, rust),
                (0.61 * h, 0.97 * r, core),
                (0.641 * h, r, steel),
                (0.674 * h, 1.01 * r, blue),
                (0.937 * h, 0.83 * r, core),
                (h, 0.77 * r, rind),
            ],
            6,
            1,
            yaw=-0.326,
            ellipse=0.417,
            tilt=-0.387,
            tiling=0.216,
            crease=0.193,
            smooth=False,
        )
    for j in range(51):
        p = around(rnd(3.91, 9.27), rnd(0.2, 2.84))
        v = unit(0.12) * rnd(1.22, 2.38) + up * rnd(0.32, 2.13)
        prismatic(
            p - v * 0.78 - up * 2,
            p + v,
            rnd(0.159, 0.691),
            core,
            pick((steel, blue)),
            5,
            1 if j < 17 else 2,
        )


def brine():
    ocre = paint(0xBD8249, 0.722)
    base = paint(0x91664E, 0.76)
    chalk = paint(0xD9C999, 0.811)
    calcite = paint(0xF5E9D3, 0.65)
    wet = paint(0x6ED8BE, 0.25, 0.053)
    lake = paint(0x106F80, 0.123, 0.12, 0.056)
    rim = paint(0x9DE6D8, 0.194, 0.065)

    def vent(p, k, a, b, w, t):
        warm = 0.29 + 0.21 * sin(k * 0.87) + 0.36 * w + 0.51 * a
        pale = mix(ocre, calcite, warm + 0.22 + 0.15 * b)
        return mix(pale, base, clamp(b - 0.38) * 1.25)

    debris(base, 11.14, 1.1, water=True)
    ridge(
        (-1, 3.65, 0), 4.64, 19.42, 0.571, 0.13, vent, 0.948, 62, 76, lean=-0.084, bent=0.082, shelf=0.83
    )
    ridge((0.3, 3.14, 0), 6.16, 12.23, 0.662, -0.261, vent, 1.41, 41, 31, lean=0.27, bent=0.114)
    # Shelves have shallow turquoise basins and calcite rims. Their
    # back wall buries itself in the hillside, exposing only the lip.
    tiers = [
        (0, -2.88, 2.49, 8.67, -0.042),
        (0.6, -3.48, 3.96, 6.71, -0.11),
        (1.48, -3.17, 5.26, 4.74, -0.104),
        (1.01, -2.19, 6.76, 4.371, 0.161),
        (0.31, -1.81, 8.023, 3.29, 0.076),
        (-1, -1.24, 9.24, 3.17, 0.36),
        (-2.42, -0.032, 10.53, 2.01, 0.021),
        (-3.816, -0.81, 7.38, 2.23, 0.478),
        (-5.91, -1.6, 5.89, 3.43, 0.297),
        (-7.07, 1.48, 4.51, 3.95, 1.2),
        (-7.05, 3.837, 2.91, 4.66, 1.37),
        (6.54, 0.63, 3.864, 4.55, -0.941),
        (4.871, -0.004, 5.899, 3.642, -0.92),
        (5.48, 3.64, 2.64, 5.556, 0.085),
    ]
    for j, (x, y, h, r, turn) in enumerate(tiers):
        u = unit(turn)
        v = unit(turn + pi / 2)
        pos = V((x, y, h))
        steps = [
            (-h - 0.42, 1.18, base),
            (-min(1.8, h * 0.77), 0.89, ocre),
            (-0.613, 0.954, base),
            (-0.432, 1.0, chalk),
            (-0.24, 1.034, calcite),
            (-0.174, 1.011, chalk),
            (-0.077, 1.012, calcite),
            (-0.02, 0.978, calcite),
            (0.06, 0.96, calcite),
            (0.04, 0.934, calcite),
            (-0.16, 0.85, wet),
            (-0.24, 0.72, lake),
        ]
        rows = [[] for _ in steps]
        pool = [[] for _ in range(4)]
        pins = []
        n = 50 if j > 3 else 76
        for k in range(n):
            a = tau * k / n
            q = u * cos(a) + v * (0.633 * sin(a))
            f = veins(q.x * 3.22, q.y * 3.22, 2.25 * j + 0.17)
            g = veins(q.x * 6.41, q.y * 6.41, j * 1.07)
            s = 1 + 0.126 * cos(3 * a + 0.93 * j) + 0.173 * f + 0.093 * g
            d = q * r * s
            for i, (z, extent, colour) in enumerate(steps):
                dz = 0.119 * (1.17 * f + 0.73 * g) * max(0.33, abs(z * 0.7))
                point = pos + d * (extent + 0.069 * f * min(1, -z)) + up * (z + dz)
                rows[i].append((point, shade(colour, 1 + min(0.18, 0.214 * g) + 0.116 * f)))
                if i == 5:
                    pins.append(point)
            for i, (extent, colour) in enumerate(
                [(0.937, rim), (0.81, wet), (0.517, lake), (0.09, lake)]
            ):
                pool[i].append((pos + d * extent - up * 0.134, colour + (200,)))
        body.strip(rows, 0, True, False)
        body.strip(pool, 0, True, False)
        top = []
        for row in pool[-1]:
            top.append(body.put(*row))
        centre = body.put(pos - up * 0.134, lake + (200,))
        for a, b in zip(top, top[1:] + top[:1]):
            body.triangle(a, b, centre, 0, False)
        for k, p in enumerate(pins):
            if k % 3:
                continue
            d = (p - pos).normalized()
            drop = rnd(0.32, 1.84)
            w = rnd(0.072, 0.183)
            tube(
                [p - up * drop - d * 0.17, p - up * 0.29 + d * 0.04, p + up * 0.062],
                [0.022, w, 0.089],
                [ocre, chalk, calcite],
                5,
                1,
                0.153,
            )
    for j in range(12):
        s = around(rnd(0.58, 3.84), 0, j * 2.4) + V((-2.64, 3.64, 0))
        ridge(
            s,
            rnd(1.09, 2.17),
            rnd(10, 20.9),
            0.85,
            j * 0.91,
            vent,
            1.34,
            13,
            14,
            level=1,
            lean=-0.056,
            bent=0.113,
        )
    for j in range(53):
        p = around(rnd(6.86, 10.57), 0.36)
        crag(
            p,
            0.166 + rnd(0, 0.723),
            rnd(0.47, 2.47),
            pick((calcite, chalk, ocre)),
            n=6,
            level=2,
            smooth=True,
        )


# Tabular silver habit with cleaved faces. Similar strike for flakes
# of the same vein. Thin, stepped inclusions cross the larger twins.
def flake(pos, w, h, depth, base, tip, yaw, inclination, level=1):
    tr = axis(pos, inclination, yaw)
    rows = []
    outline = [
        (1, 0.29),
        (0.59, 1),
        (-0.34, 0.92),
        (-0.91, 0.43),
        (-0.87, -0.35),
        (-0.35, -0.83),
        (0.48, -1),
        (0.98, -0.477),
    ]
    strokes = [(x * rnd(0.93, 1.12), y * rnd(0.84, 1.09), rnd(-0.162, 0.167)) for x, y in outline]
    for z, s, col in [
        (-0.58, 0.59, shade(base, 0.62)),
        (-0.29, 1, base),
        (0.34, 0.83, mix(base, tip, 0.52)),
        (0.42, 0.893, mix(base, tip, 0.39)),
        (0.467, 0.83, tip),
        (0.58, 0.4, tip),
    ]:
        row = []
        for a, b, d in strokes:
            offs = sin(7.33 * a + 0.916 * b) + 1.04 * d
            orient = 1 + 0.139 * offs + 0.119 * z
            y = b * s * depth * 0.364
            x = (a * 0.49 * s + z * 0.077) * w
            row.append((tr(x + 0.26 * y, y, (z + d) * h), shade(col, orient)))
        rows.append(row)
    body.strip(rows, level, False)


def silver():
    shale = paint(0x4D4649, 0.739)
    charcoal = paint(0x292638, 0.588, 0.224)
    pewter = paint(0x737C8A, 0.261, 0.56)
    mirror = paint(0xBEDEDF, 0.133, 0.816)
    gold = paint(0xD09B48, 0.247, 0.529)
    white = paint(0xDBD5C1, 0.231, 0.321)
    debris(shale, 10.67, 1.21, blocks=18, chips=41)

    def face(p, k, u, v, band, t):
        return mix(
            mix(shale, charcoal, 0.63 + 0.711 * v), pewter, sin(k * 0.71) + 0.62 * band + 0.47 * u - 0.53
        )

    ridge((1.267, 0.73, 0), 7.58, 16.21, 0.753, 0.81, face, 0.72, 47, 42, lean=0.31, shelf=0.574)
    ridge((-2.3, -0.74, 0), 6.9, 12.32, 0.657, 0.42, face, 0.72, 31, 31, lean=-0.21, shelf=0.631)
    for j in range(26):
        x, y, h = (
            (2.52, 0.39, 16.12)
            if j == 0
            else (1.09, 1.52, 14.81)
            if j == 1
            else (rnd(-6.47, 6.04), rnd(-6.48, 6.1), rnd(2.15, 8.76))
        )
        s = rnd(2.51, 4.61) if j > 1 else 5.136
        start = V((x, y, h))
        a = rnd(0.49, 0.86) + pi * (j % 2)
        tilt = rnd(0.29, 0.71) if j % 4 else -0.6
        lensColor = pick((pewter, mirror, mirror, white))
        flake(start, s * 0.78, s * 1.859, s * 0.743, pewter, lensColor, a, tilt, 0)
        frame = axis(start, tilt, a)
        for i in range(3):
            w = s * rnd(0.16, 0.472)
            at = frame(rnd(-0.312, 0.312) * s, (-1 if i % 2 else 1) * s * 0.113, rnd(-0.361, 0.41) * s)
            flake(
                at,
                w,
                w * rnd(1.23, 1.97),
                w * 0.813,
                pewter,
                pick([white, mirror, mirror, gold]),
                a,
                tilt,
                1,
            )
        for k in range(3):
            mid = frame(rnd(-0.31, 0.31) * s, rnd(-0.12, 0.13) * s, s * rnd(0.19, 0.68))
            bright = pick([gold, mirror, white])
            prismatic(
                mid - up * 0.98, mid + up * 0.57 + unit(a) * 0.76, rnd(0.072, 0.214), pewter, bright, 5, 2
            )
    for j in range(64):
        p = around(rnd(6.04, 10.77), rnd(0.19, 1.268))
        crag(p, rnd(0.17, 0.63), rnd(0.17, 1.29), pick((gold, white, pewter)), 5, 2)


# Ore seam exposed by an erosional window. The opening runs through the
# solid wall. Quartz and gold stringers follow the same warped host bed.
def placers():
    dark = paint(0x704231, 0.87)
    sand = paint(0xBA7542, 0.77)
    pale = paint(0xD2A171, 0.675)
    gold = paint(0xE5A83A, 0.267, 0.676, 0.036)
    sun = paint(0xFFE694, 0.197, 0.768)
    quartz = paint(0xF2DEA9, 0.46)
    debris(dark, 10.452, 0.616)

    def section(u, v):
        s = cos(u)
        h = sin(u)
        l = cos(v)
        k = sin(v)
        x = s * (7.59 + l * (3.284 + 0.43 * h)) - 0.94 * h
        z = 5.2 + (10.263 + 3.816 * l) * h + 0.114 * s
        y = k * (3.46 + 1.152 * cos(2 * u + 0.47)) + 1.05 * sin(u * 3 + 0.32)
        f = veins(x * 0.183, z * 0.174, y * 0.272)
        a = striae(z * 0.93, x * 0.715, y * 0.691)
        splay = 1 + 0.12 * f + 0.124 * a
        line = z + 0.29 * x - 0.127 * y + 0.91 * f
        surface = sin(line * 1.373) + 0.44 * sin(line * 4.153 + 0.67) + 0.217 * sin(line * 11.28 + f)
        extent = splay + 0.049 * surface
        p = V((x * extent + 0.184 * f, y * extent + 0.37 * a, z + 0.87 * f + 0.127 * a))
        tone = mix(dark, sand, 0.58 + 0.51 * surface + 0.47 * a)
        tone = mix(tone, pale, clamp((surface - 1.0) * 1.67))
        weight = abs(sin(line * 0.76 + 0.55)) + 0.073 * abs(f)
        if weight < 0.271:
            tone = mix(gold, quartz, clamp((weight - 0.184) * 11.3))
        return p, shade(tone, (0.812 + 0.229 * l + 0.083 * a) * (1 - 0.116 * abs(f)))

    rows = []
    for j in range(56 + 1):
        rows.append([section(i * tau / 101, tau * j / 56) for i in range(101)])
    body.strip(rows, 0, True, False, True, True)

    def face(p, k, u, v, b, t):
        return mix(dark, pale, 0.13 + 0.219 * abs(b) + 0.47 * u + 0.2 * sin(k * 2.2))

    for j in range(8):
        a = pi * (j % 2)
        pos = around(rnd(6.06, 8.52), 0, a + rnd(-0.56, 0.56))
        ridge(
            pos,
            rnd(2.219, 4.34),
            rnd(6.8, 15.17),
            0.61,
            0.33,
            face,
            0.73,
            23,
            24,
            level=0,
            lean=-0.19,
            bent=0.096,
        )
    for j in range(62):
        u = rnd(-0.19, pi + 0.17)
        v = pick([1.04, 1.63, 1.86, 4.76, 5.38]) + rnd(-0.47, 0.37)
        points = [section(u + i * 0.044, v + 0.061 * sin(i + j))[0] for i in range(6)]
        w = rnd(0.068, 0.217)
        tube(
            points,
            [w * 0.86, w * 1.22, w, w * 1.37, w * 0.754, w * 0.29],
            [sand, gold, gold, sun, gold, quartz],
            6,
            1,
            flat=True,
        )
        for p in points[1:3]:
            crag(p, w * rnd(0.81, 1.88), w * 2.13, pick([gold, gold, sun]), 6, 2)
    for j in range(44):
        p = around(rnd(5.43, 11.51), 0.222)
        crag(p, rnd(0.16, 0.63), rnd(0.37, 1.73), pick((gold, quartz, dark)), 6, 2)


# Gas-filled floats over a microbial vent, with filaments linked back
# to a thin blue microbial mat. Each bladder has a longitudinal keel.
def flotilla():
    basalt = paint(0x41454D, 0.736)
    leaf = paint(0x236765, 0.47, 0.082)
    deep = paint(0x293858, 0.52, 0.097)
    skin = paint(0x826C76, 0.37, 0.063)
    blue = paint(0x449BB8, 0.248, 0.182, 0.039)
    glow = paint(0x98E6BC, 0.194, 0.036, 0.218)
    red = paint(0xE57242, 0.35, 0.092, 0.091)
    debris(basalt, 9.372, 0.91, water=True)

    def rim(p, k, u, v, b, t):
        return mix(deep, leaf, 0.54 + 0.32 * sin(k * 2.1) + 0.29 * u)

    for i in range(7):
        a = i * 2.4
        pos = around(4.16, 0, a)
        ridge(pos, 3.63, rnd(2.18, 5.534), 0.811, a, rim, 1.31, 18, 11)
    for i in range(17):
        a = i * 2.39996
        u = unit(a)
        v = unit(a + 0.5 * pi)
        d = 9.07 * sqrt(i / 17)
        height = 16.77 - d * 1.196 + rnd(-2.14, 2.97)
        radius = (11.9 - d) * rnd(0.159, 0.244)
        top = around(d, height, a) + north * 1.32
        bottom = around(d * 0.811, 0.23, a)
        tr = axis(top, 0.517, a)
        p0 = bottom
        p1 = bottom + up * height * 0.426 + u * 0.934
        p2 = top - up * height * 0.446 - v * 1.452
        p3 = tr(0, 0, -radius * 0.716)
        for k in range(4):
            coords = []
            for j in range(13):
                t = j / 12
                p = path(p0, p1, p2, p3, t)
                p += unit(1.028 * k + t * 4.934) * radius * 0.17 * sin(pi * t)
                coords.append(p)
            tube(
                coords,
                [radius * (0.056 if k == 0 else 0.024)] * 13,
                [mix(leaf, blue, t / 12) for t in range(13)],
                6,
                0 if k == 0 else 1,
            )
        rows = []
        for j in range(19):
            theta = pi * (0.963 * j / 18 - 0.489)
            z = sin(theta)
            r = radius * cos(theta) * (0.81 + 0.39 * z)
            tone = ramp([deep, blue, skin, red, blue], (z + 1) * 1.98)
            loop = []
            for k in range(27):
                a1 = tau * k / 27 + 0.546 * z
                pinch = 0.94 + 0.087 * cos(9 * a1 - 4 * z)
                p = tr(cos(a1) * r * pinch, 0.73 * sin(a1) * r * pinch, z * radius * 1.36)
                loop.append((p, mix(tone, glow, (0.931 - pinch) * 5)))
            rows.append(loop)
        body.strip(rows, 0 if i < 10 else 1)
        for j in range(6):
            a1 = tau * j / 6
            p = tr(cos(a1) * 0.67 * radius, 0.58 * radius * sin(a1), radius * 0.53)
            lens(p, (radius * 0.179, radius * 0.159, radius * 0.3), glow, 6, 4, 2, 0.43, a)
        for k in range(4):
            curl = []
            for l in range(14):
                f = l / 13
                turn = k * pi * 0.5 + 2.37 * f
                s = (0.366 + 0.776 * sin(2.29 * f)) * (1 + 0.263 * sin(f * 8 + i))
                center = tr(
                    radius * s * cos(turn), radius * s * 0.73 * sin(turn), radius * (0.691 - 2.61 * f)
                )
                tangent = V((-sin(turn), cos(turn), 0)) * radius * (0.042 + 0.176 * sin(f * pi))
                tone = mix(mix(blue, skin, 0.43), leaf, f)
                bulge = up * (radius * 0.147 * sin(f * pi * 2))
                curl.append(
                    [
                        (center - tangent, mix(tone, glow, 0.48)),
                        (center + bulge, tone),
                        (center + tangent, mix(tone, glow, 0.76)),
                        (center - up * 0.026, tone),
                    ]
                )
            body.strip(curl, 1 if k % 2 == 0 else 2)
    for j in range(39):
        a = j * 2.41
        p = around(rnd(6.82, 9.43), rnd(0.37, 0.74), a)
        profile(
            p,
            [(-0.71, 0.35, deep), (0.49, 0.38, leaf), (0.78, 0.17, blue), (0.9, 0.11, glow)],
            7,
            2,
            yaw=a,
            tilt=0.31,
        )


def mycelium():
    umber = paint(0x503431, 0.811)
    pale = paint(0xDFBC85, 0.581)
    pearl = paint(0xFFF2C0, 0.392, 0.017, 0.187)
    gill = paint(0xDF9957, 0.44, 0.015, 0.111)
    crest = paint(0xAC3823, 0.389, 0.02)
    shadow = paint(0x66322E, 0.712)
    debris(umber, 10.8, 0.687, water=True)
    group = [
        (-1, 1.432, 17.43, 6.811, -0.177, 2.43),
        (3.872, -2.514, 12.41, 5.17, 0.326, 0.88),
        (-4.437, -2.22, 8.22, 3.864, 0.237, 3.42),
        (-5.68, 3.223, 9.21, 3.84, 0.512, 2.23),
        (3.84, 4.61, 6.317, 3.447, 0.34, 0.716),
        (1.3, -5.647, 4.91, 2.78, 0.29, 4.2),
    ]
    for j in range(19):
        yaw = 2.39996 * j
        p = around(rnd(6.721, 9.916), 0.0, yaw)
        r = rnd(0.464, 1.753)
        group.append((p.x, p.y, rnd(1.39, 2.82) * r, r, rnd(0.031, 0.511), yaw))
    for j, (x, y, h, r, tilt, yaw) in enumerate(group):
        n = 48 if j < 2 else 32 if j < 6 else 14
        p = V((x, y, h))
        center = axis(p, tilt, yaw)
        lo = 0 if j < 6 else 1
        tone = shade(crest, rnd(0.754, 1.25))
        root = V((x * 0.77, y * 0.786, -0.34))
        a = root + up * h * 0.466
        b = p - up * h * 0.423 - unit(yaw) * 1.865 * tilt
        pts = [path(root, a, b, p, t) for t in [0, 0.114, 0.264, 0.493, 0.74, 0.77, 0.819, 0.928, 1.03]]
        tube(
            pts,
            [k * r for k in [0.644, 0.431, 0.245, 0.16, 0.137, 0.193, 0.158, 0.191, 0.364]],
            [umber, shadow, pale, mix(umber, pale, 0.78), pale, pearl, pale, shadow, gill],
            16 if j < 6 else 9,
            lo,
            0.102,
            twist=-0.038,
        )
        # Rolled annulus and its ragged, downward-facing veil.
        if j < 6:
            profile(
                pts[4],
                [
                    (r * z, r * s, t)
                    for z, s, t in [
                        (-0.091, 0.35, gill),
                        (-0.088, 0.314, pearl),
                        (0.012, 0.224, pale),
                        (0.063, 0.141, shadow),
                    ]
                ],
                33,
                1,
                tilt=tilt,
                yaw=yaw,
                tiling=0.111,
                crease=0.192,
            )
        curl = rnd(0.361, 0.517)
        arc = [
            (0.02, 0.08, shadow),
            (-0.038, 0.313, gill),
            (-0.09, 0.71, pearl),
            (-0.084, 0.949, gill),
            (-0.038, 1.0, pearl),
            (0.014, 0.991, pale),
            (0.031, 0.982, tone),
            (0.077, 0.874, tone),
            (0.09, 0.807, shade(tone, 0.722)),
            (0.145, 0.77, shade(tone, 1.138)),
            (curl * 0.813, 0.42, shade(tone, 1.046)),
            (curl, 0.09, shadow),
        ]

        def cap(a, extent, z, j=j, r=r, center=center):
            warp = extent * (
                1 + 0.061 * sin(3 * a + j) + 0.039 * cos(7 * a - 1.2 * j) + 0.016 * cos(18 * a)
            )
            lift = extent**2 * (
                0.062 * cos(5 * a + j) + 0.032 * sin(8 * a) + 0.021 * sin(16 * a + 0.33 * j)
            )
            return center(r * warp * cos(a), 0.884 * r * warp * sin(a), r * (z + lift))

        rows = []
        for z, d, colour in arc:
            slots = []
            for i in range(n):
                a1 = tau * i / n
                slots.append((cap(a1, d, z), shade(colour, 0.948 + 0.167 * sin(21 * a1 + z) * d)))
            rows.append(slots)
        body.strip(rows, lo)
        if j < 6:
            for k in range(n):
                a1 = tau * k / n
                rd = [0.22 if k % 2 == 0 else 0.524, 0.66, 0.94]
                line = [cap(a1, t, v) for t, v in zip(rd, [-0.044, -0.108, -0.085])]
                tube(line, [r * 0.018, r * 0.021, r * 0.011], [gill, pearl, pale], 4, 1, ratio=1.87)
            for k in range(17 if j < 2 else 9):
                a = tau * k / 17
                d = rnd(0.38, 0.836)
                f = (d - 0.42) / 0.35
                z = (1 - f) * curl * 0.813 + f * 0.145
                spot = cap(a, d, z - 0.01)
                w = r * rnd(0.014, 0.062)
                lens(spot, (w, 0.792 * w, 0.53 * w), pale, 6, 4, 2, tilt + 0.54, a + yaw)
    for j in range(85):
        a = j * 2.4
        s = around(rnd(5.277, 10.268), -0.4, a)
        w = rnd(0.37, 1.934)
        profile(
            s,
            [
                (0, w * 0.244, shadow),
                (w * 0.948, w * 0.182, pale),
                (w * 1.083, w * 0.322, pearl),
                (w * 1.279, w * 0.276, crest),
                (w * 1.465, w * 0.088, shadow),
            ],
            6,
            2,
            tilt=0.341,
            yaw=a,
        )


def pitchstone():
    jet = paint(0x211F29, 0.244, 0.263)
    coal = paint(0x3A3532, 0.647, 0.08)
    copper = paint(0x8F471D, 0.269, 0.272)
    amber = paint(0xEF7518, 0.121, 0.05, 0.169)
    pitch = paint(0x441C0B, 0.207, 0.021)
    ochre = paint(0xFFC755, 0.173, 0.073, 0.241)
    debris(coal, 10.47, 1.672, blocks=18, chips=51)

    def face(p, k, u, v, b, t):
        pore = clamp(0.7 - abs(sin(1.797 * k) + u) * 1.22 + 0.166 * v + 0.214 * b)
        rock = mix(coal, jet, 0.5 + 0.43 * u + 0.36 * b)
        return mix(rock, mix(pitch, amber, 2.6 * pore - 1.18), pore)

    ridge((-0.97, -0.44, 0), 7.844, 18.674, 0.698, 0.616, face, 0.937, 65, 69, shelf=0.523, lean=0.311)
    for j in range(7):
        p = around(5.438, 0, j * 2.4)
        ridge(
            p,
            rnd(2.92, 4.8),
            rnd(7.27, 14.71),
            0.755,
            0.892,
            face,
            1.492,
            21,
            26,
            lean=0.27,
            bent=0.03,
            shelf=0.557,
        )
    # Black plates with seams of pitch. The oldest cracks contain
    # glassy, teardrop-shaped resin inclusions.
    for j in range(31):
        a = j * 2.39996
        at = around(rnd(3.88, 7.78), rnd(0.62, 8.47), a)
        w = rnd(1.341, 2.27)
        tx = 0.733 + sin(a) * 0.31
        flake(at, w * 1.412, w * 1.83, w * 0.69, coal, jet, 0.92, tx, 1 if j > 13 else 0)
        p = axis(at, tx, 0.92)
        for k in range(2):
            y = (-1 if k else 1) * 0.193 * w
            x = rnd(-0.36, 0.41) * w
            z = rnd(-0.694, 0.43) * w
            w1 = w * rnd(0.083, 0.208)
            line = [p(x, y, z + t * w1) for t in [-2.41, -2.16, -1.2, 0.23, 2.061]]
            tube(
                line,
                [w1 * g for g in [0.22, 0.81, 1.0, 0.64, 0.21]],
                [pitch, copper, amber, ochre, pitch],
                10,
                2,
                0.052,
                ratio=0.814,
            )
    for i in range(20):
        p = around(rnd(6.53, 9.84), rnd(0.1, 0.65))
        u = p.normalized()
        prismatic(p - up * 0.81, p + u * 1.226 + up * rnd(2.13, 4.43), rnd(0.51, 1.2), jet, copper, 6, 1)


def cushions():
    moss = paint(0x678642, 0.832)
    umber = paint(0x42352D, 0.843)
    brown = paint(0x835332, 0.778)
    dark = paint(0x304632, 0.877)
    lush = paint(0x8CAB48, 0.756)
    citrus = paint(0xD0ED6F, 0.44, 0.031, 0.124)
    heart = paint(0xA5E38A, 0.287, 0.012, 0.342)
    debris(dark, 10.17, 0.88, water=True)

    def lichen(p, k, u, v, b, t):
        stain = sin(k * 0.8) + 0.5 * u - 0.284 * b
        return mix(mix(umber, brown, u + 0.427), dark, stain)

    ridge((0.113, 0, 0), 7.629, 11.22, 0.824, 0.016, lichen, 1.835, 44, 41, shelf=0.241, lean=0.024)
    # Cushion moss swells over a framework of weathered stone. The
    # fruiting bodies emerge along bright ridges facing out of the shade.
    for j in range(47):
        a = j * 2.39996
        u = unit(a)
        d = 8.93 * sqrt(j / 47)
        h = 11.32 - 0.126 * d * d + rnd(-0.917, 0.84)
        s = rnd(1.36, 2.67)
        p = around(d, h - 0.107, a)
        col = mix(dark, lush, rnd(0.28, 0.951))
        lens(p, (s, s * 0.814, s * 0.826), col, 13, 8, 0, tilt=0.173 * d, yaw=a, flute=0.133)
        bulb = p + up * s * 0.592 + u * 0.343
        if j % 3 != 2:
            ht = rnd(2.43, 6.52) * (1.12 - 0.044 * d)
            q = p + up * ht + u * 1.713
            k = 0.36 if j < 12 else 0.269
            tube(
                [p, bulb, p + up * ht * 0.72 + u * 0.87, q],
                [k, k * 0.78, k * 0.312, k * 0.128],
                [dark, moss, brown, citrus],
                8,
                0,
                0.09,
            )
            profile(
                q,
                [
                    (-1.16 * k, 0.127 * k, brown),
                    (0, 0.718 * k, dark),
                    (1.62 * k, 1.13 * k, moss),
                    (2.17 * k, 1.073 * k, citrus),
                    (2.32 * k, 0.671 * k, heart),
                    (2.853 * k, 0.352 * k, heart),
                ],
                11,
                1,
                tilt=0.471,
                yaw=a,
                tiling=0.071,
            )
        for i in range(18):
            b = tau * i / 18
            x = rnd(0.48, 0.933) * s
            y = s * 0.65 * sqrt(max(0.01, 1 - (x / s) ** 2))
            n = up * y + unit(b) * x
            q = p + n
            z = n.normalized()
            w = s * rnd(0.083, 0.206)
            tip = mix(moss, citrus, rnd(0.01, 0.741))
            tube(
                [q - 0.511 * n, q, q + z * w * 2.14],
                [w * 0.761, w, w * 0.17],
                [dark, col, tip],
                5,
                1 if i % 3 == 0 else 2,
                ribs=0.117,
                ratio=0.523,
            )
    for j in range(6):
        a = 2.4 * j
        d = unit(a)
        start = d * 4 + up * 7.31
        stop = d * 2.312 + up * rnd(8.76, 12.94)
        control = d * 13.47 + up * 12.61
        points = [path(start, control, control + up * 2.831, stop, t / 14) for t in range(15)]
        tube(
            points,
            [0.384 + 0.476 * abs((t - 7) / 7) for t in range(15)],
            [mix(umber, dark, t / 12) for t in range(15)],
            11,
            0,
            0.109,
        )
        for p in points[4:11]:
            lens(p + up * 0.347, (0.87, 0.71, 0.615), moss, 9, 5, 1, 0.376, a, flute=0.21)


# Perforated chimneys. Each vent is open at the crown with a rim,
# inward-facing throat and gas- or magma-lit floor.
def chimney(pos, r, h, ring, palette, inner, n, courses, level, fill=0.74):
    tone, dark, bright = palette
    phase = rnd(0, 6.28)
    lip = []
    base = around(0.179 * r, 0, phase)
    rows = []
    for j in range(courses):
        t = j / (courses - 1)
        row = []
        for i in range(n):
            a = tau * i / n
            u = unit(a)
            q = veins(u.x * 1.54 + phase, u.y * 1.54, t * 2.77)
            radius = 1 + 0.16 * sin(4 * a + phase) + 0.097 * cos(3 * a) + 0.219 * q
            w = radius * (1 + 0.64 * (1 - t) ** 3 + 0.121 * sin(11.4 * t + a) + 0.041 * sin(a * 13))
            z = t * h - 0.72 + (0.164 * q + sin(3 * a + phase) * 0.048) * r * (0.6 + t)
            p = V(pos) + up * z + u * (r * w) + base * t * 0.783
            c = mix(dark, tone, clamp(q * 0.96 + 0.5))
            c = mix(c, bright, max(0.0, sin(29 * t + a + q) * 0.531 + 0.15 * q))
            if j == courses - 1:
                lip.append((p, c))
                c = ring
            row.append((p, c))
        rows.append(row)
    cap = V(pos) + up * (h - 0.72) + base * 0.783
    for z, k, tone in [
        (0.003, 0.891, ring),
        (-0.036, 0.683, bright),
        (-0.122, 0.605, dark),
        (-0.327, 0.59, inner),
    ]:
        capring = []
        for v, c in lip:
            p = cap + (v - cap) * k
            p.z = max(p.z + r * z, cap.z - (1 - fill) * h)
            capring.append((p, tone))
        rows.append(capring)
    end = []
    for v, c in lip:
        p = cap + (v - cap) * 0.519
        p.z = cap.z - (1 - fill) * h
        end.append((p, inner))
    rows.append(end)
    body.strip(rows, level, True, True)


def ghost():
    matrix = paint(0x534A5C, 0.716)
    coal = paint(0x373141, 0.741)
    stone = paint(0x6F7593, 0.391, 0.154)
    ice = paint(0xA9CEE1, 0.128, 0.249, 0.078)
    dawn = paint(0xEFBDAD, 0.213, 0.27, 0.086)
    purp = paint(0x6F6899, 0.16, 0.312)
    light = paint(0xDAF4EB, 0.11, 0.29, 0.11)
    debris(matrix, 11.12, 1.443, blocks=16, chips=42)

    def seam(p, k, u, v, b, t):
        return mix(coal, stone, 0.463 + 0.371 * u + 0.245 * b - 0.214 * t)

    ridge((-0.214, -0.612, 0), 8.91, 10.323, 0.667, -0.227, seam, 1.282, 46, 43, shelf=0.362)
    # Radial habit. The inner and outer growth stages have different
    # terminations. Thin alternating ridges trap specks of pink quartz.
    for j in range(87):
        a = j * 2.39996
        d = 9.863 * sqrt(j / 87)
        start = around(d, rnd(0.23, 1.023), a)
        size = rnd(0.13, 0.288) * (10.947 - d)
        length = (21 - d * 1.711) * rnd(0.754, 1.05)
        tilt = rnd(0.071, 0.327) + 0.29 * d / 10
        direction = unit(a) * sin(tilt) + up * cos(tilt)
        tip = pick([light, ice, dawn])
        level = 0 if j < 22 else 1 if j < 62 else 2
        inset = min(length * 0.33, 1.441 * size) / length
        z = 1 - inset
        t = [0, 0.261, z * 0.747, z * 0.763, z * 0.811, z, z + 0.026, 1.0]
        tube(
            [start + direction * length * u for u in t],
            [size * k for k in [0.84, 1, 0.924, 0.955, 0.944, 0.899, 0.838, 0.087]],
            [coal, purp, stone, ice, purp, ice, tip, light],
            6,
            level,
            flat=True,
            ratio=0.712,
        )
        if j < 28:
            edge = direction.cross(unit(a)).normalized()
            p = start + direction * length * rnd(0.352, 0.756)
            for k in [-1, 1]:
                v = p + k * size * edge * 0.69
                prismatic(
                    v - direction * size * 0.77,
                    v + direction * size * 0.88 + edge * size * 0.241 * k,
                    size * 0.28,
                    stone,
                    light,
                    5,
                    2,
                )
    for j in range(18):
        p = around(rnd(3, 10.2), 0.147)
        lens(p, (0.384, 0.543, 0.75), stone, 6, 4, 2, smooth=False)


def lava():
    cinder = paint(0x302929, 0.792)
    dark = paint(0x1F1D24, 0.821)
    clast = paint(0x52423B, 0.69)
    red = paint(0xA93212, 0.498, 0.019, 0.14)
    crust = paint(0x641E11, 0.51, 0.026, 0.093)
    amber = paint(0xFA5D11, 0.41, 0.028, 0.836)
    heat = paint(0xFFBC49, 0.282, 0.066, 0.984)
    debris(dark, 9.74, 1.38, blocks=22, chips=59)
    # A spatter cone with three channels from the broken rim.
    rift = [-0.367, 2.33, 4.02]

    def flank(a, t):
        x = cos(a)
        y = sin(a)
        u = veins(x * 2.43, y * 2.43, t * 5.42)
        w = veins(x * 3.177 + 0.5, y * 3.138, t * 3.79)
        fault = min(abs(sin((a - turn - 0.157 * sin(t * 8.3 + turn)) * 0.5)) for turn in rift)
        radius = (10.41 - t * 7.088) * (
            1 + 0.17 * u + 0.097 * cos(5 * a + t * 2.8) + 0.061 * w + 0.026 * sin(19 * a)
        )
        z = 18.61 * t - 1.117 + 0.419 * u + 0.877 * w + 2.47 * sin(2 * a + 0.527) * t**5
        d = V((x, y, 0))
        p = d * radius + up * z + east * (t * t * 2.138)
        hot = clamp((0.058 - fault) * 15 + 0.16 * u)
        c = mix(dark, clast, 0.388 + 0.632 * u + 0.243 * sin(71 * t + a) + 0.23 * w)
        return p, mix(c, red, hot)

    shell = []
    for j in range(67):
        shell.append([flank(i * tau / 109, j / 66) for i in range(109)])
    cap = V((2.138, 0, 16.89))
    for r, h, col in [
        (0.886, 0.774, cinder),
        (0.79, 0.653, crust),
        (0.599, 0.247, amber),
        (0.48, 0, heat),
        (0.18, 0, heat),
    ]:
        row = []
        for v, c in shell[66]:
            q = cap + (v - cap) * r
            q.z = 14.731 + h * (v.z - 14.731)
            row.append((q, col))
        shell.append(row)
    body.strip(shell, 0)
    for turn in rift:
        pts = []
        width = []
        for i in range(54):
            t = i / 53
            a = turn + 0.157 * sin(t * 8.3 + turn)
            v, _ = flank(a, t)
            pts.append(v + unit(a) * 0.025)
            width.append((0.827 - 0.52 * t) * rnd(0.686, 1.294))
        tube(pts, width, [mix(amber, heat, rnd(0.04, 0.85)) + (219,) for p in pts], 8, 0, 0.021)
        for sign in [-1, 1]:
            edge = [p + unit(turn + pi * 0.5) * w * sign * 0.983 for p, w in zip(pts, width)]
            tube(edge, [w * 0.46 for w in width], [crust] * 54, 6, 1, 0.21)
    for i in range(33):
        a = i * 2.39996
        p = around(rnd(5.426, 8.113), -0.33, a)
        w = rnd(0.622, 1.264)
        h = rnd(3.613, 8.92)
        profile(
            p,
            [
                (-0.54, w, cinder),
                (h * 0.54, w, dark),
                (0.851 * h, w, clast),
                (0.867 * h, w * 0.953, red),
                (h, 0.826 * w, cinder),
            ],
            6,
            1 if i < 17 else 2,
            yaw=a,
            tilt=0.25,
            crease=0.143,
            smooth=False,
        )
    for j in range(28):
        a = j * 2.39996
        p = around(rnd(8.192, 10.781), 0.262, a)
        crag(p, rnd(0.263, 0.781), rnd(0.759, 2.746), pick([red, clast, dark]), 6, 2)


def lightning():
    soot = paint(0x4C433D, 0.788)
    oil = paint(0x3F4D4F, 0.327, 0.35)
    glass = paint(0x406370, 0.203, 0.461)
    sand = paint(0xC7895B, 0.769)
    oxide = paint(0x497C76, 0.391, 0.195)
    charged = paint(0x99CBFF, 0.267, 0.21, 0.496)
    arc = paint(0x85A9F8, 0.396, 0.156, 0.702)
    debris(sand, 10.89, 1.39, blocks=18, chips=71)

    def face(p, k, u, v, b, t):
        return mix(mix(soot, oil, 0.33 + 0.58 * b), oxide, v + 0.19 + t * 0.174)

    ridge((-0.957, 0.341, 0), 7.94, 8.06, 0.697, 0.11, face, 0.83, 36, 27)
    # Fulgurites merge underground and split high on the glassy crest.
    for j in range(9):
        a = j * 2.39996
        u = unit(a)
        p = around(rnd(1.11, 4.214), 0.51, a)
        h = 19.21 - j * 0.967
        side = unit(a + 0.5 * pi)
        q = p + up * h + u * rnd(2.265, 5.78)
        s = p + up * h * 0.61 - u * 2.13
        r = q - up * h * 0.33 + side * 4.82
        w = rnd(0.547, 1.01)
        stem = []
        scale = []
        tones = []
        for i in range(23):
            t = i / 22
            stem.append(path(p, s, r, q, t) + unit(a + t * 21) * rnd(0.081, 0.443))
            scale.append(w * ((1 - t) ** 1.25 + 0.073) * rnd(0.768, 1.43))
            tones.append(mix(soot, glass, 1.19 * t))
        tube(stem, scale, tones, 13, 0, 0.144, twist=0.171)
        for k in range(5):
            m = 3 + 3 * k
            turn = a + 0.88 * k
            d = unit(turn) * (-1 if k % 2 else 1)
            spread = rnd(2.1, 4.8)
            start = stem[m]
            # Bent glass, with the bright side facing the hollow.
            pts = [
                start,
                start + d * 0.946 + up * 0.47,
                start + d * spread * 0.437 + up * 2.923,
                start + d * spread * 0.86 + up * 2.779,
                start + d * spread + up * 4.68,
            ]
            f = scale[m] * 0.661
            tube(
                pts,
                [f, f * 0.88, f * 0.463, f * 0.25, 0.073],
                [oil, oil, oxide, glass, charged],
                7,
                0,
                0.161,
            )
            prismatic(pts[-2] + up * 0.28, pts[-1] + up * 0.83, 0.123, oxide, charged, 6, 2)
            for b in range(3):
                v = pts[b + 1]
                prismatic(
                    v - 0.19 * d,
                    v + up * rnd(0.746, 1.872) + side * rnd(-0.869, 1.067),
                    0.209,
                    soot,
                    pick([glass, oxide, charged]),
                    5,
                    1,
                )
        chain = [pos - unit(a) * scale[k] * 0.864 + side * 0.094 for k, pos in enumerate(stem[5:], 5)]
        tube(chain, [0.063] * len(chain), [shade(arc, rnd(0.67, 1)) + (236,) for p in chain], 5, 2)
    for j in range(49):
        p = around(rnd(4.723, 10.744), 0.27)
        crag(p, rnd(0.26, 0.71), rnd(1.12, 2.67), pick([glass, oxide, oil]), 5, 1)


def krypton():
    rock = paint(0x4E5060, 0.76)
    dark = paint(0x303642, 0.662)
    frost = paint(0xABC3CC, 0.617)
    ice = paint(0xBEE1F6, 0.203, 0.143)
    teal = paint(0x328EAA, 0.413)
    mist = paint(0x759AB1, 0.257, 0.039, 0.13)
    throat = paint(0x6E8AFF, 0.214, 0.037, 0.39)
    debris(frost, 10.47, 1.37, water=True)

    def face(p, k, u, v, b, t):
        return mix(mix(rock, dark, 0.42 + b * 0.45), frost, 0.6 * t + v * 0.66 - 0.31 * b)

    ridge((0.21, 0, 0), 7.53, 8.16, 0.842, -0.86, face, 1.12, 46, 38, shelf=0.88)
    for j in range(17):
        a = j * 2.39996
        d = 8.469 * sqrt(j / 17)
        pos = around(d, 0, a)
        h = (20.4 - d * 1.667) * rnd(0.748, 1.113)
        r = rnd(1.234, 1.944) + 0.063 * h
        rim = pick([ice, frost])
        chimney(
            pos,
            r,
            h,
            rim,
            (mist, rock, frost),
            throat,
            21 if j > 3 else 39,
            16 if j > 5 else 29,
            0 if j < 11 else 1,
            fill=0.848,
        )
        for i in range(5):
            k = a + tau * i / 5
            p = pos + unit(k) * r * 0.91
            q = p + up * h * rnd(0.64, 0.941) + unit(k) * 0.267
            prismatic(p, q, r * rnd(0.093, 0.252), teal, ice, 6, 1)
    for j in range(52):
        a = j * 2.4
        p = around(rnd(6.6, 10.76), rnd(0.1, 0.6), a)
        end = p + up * rnd(1.31, 4.187) + unit(a) * 1.12
        prismatic(p - up * 0.66, end, rnd(0.273, 0.719), rock, ice, 6, 2)


def publish(models):
    args = sys.argv[sys.argv.index("--") + 1 :]
    out = Path(args[0]) / "lodes.bin"
    bpy.ops.wm.read_factory_settings(use_empty=True)
    table = []
    chunks = []
    for i, (code, name, draw) in enumerate(models):
        global body
        rng.seed(12838 * code + 71)
        body = Survey()
        draw()
        meta, chunk = body.mesh(code, name, i)
        table.append(meta)
        chunks.append(chunk)
    out.write_bytes(b"SWLODE01" + struct.pack("<I", len(table)) + b"".join(table + chunks))
    if len(args) > 1:
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(args[1]).resolve()))


if __name__ == "__main__":
    publish(
        [
            (6934, "光藻簇", algae),
            (6935, "地幔铁", iron),
            (6936, "盐水", brine),
            (6937, "镜银矿", silver),
            (6938, "沉金砂", placers),
            (6939, "漂浮微群", flotilla),
            (6940, "伞菌毯", mycelium),
            (6941, "黑碳酯", pitchstone),
            (6942, "绿核苔", cushions),
            (6943, "隐形晶粒", ghost),
            (6944, "硅酸岩浆", lava),
            (6945, "带电尘埃", lightning),
            (6947, "灰氪气", krypton),
        ]
    )
