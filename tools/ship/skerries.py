"""Reproject the high-resolution shore scans onto two new UV layouts."""

import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def unwrap(parts, width, panel):
    # Reserve most of the texels for the full-size rock. Pack the
    # smaller chips into the same square without sharing any UVs.
    vertices, triangles = [], []
    for i, part in enumerate(parts):
        pos, ids = np.unique(part.reshape(-1, 3), axis=0, return_inverse=True)
        faces = ids.reshape(-1, 3)
        triangles.extend((faces + len(vertices)).tolist())
        vertices.extend((pos * (0.31 if i else 1) + 10 * i).tolist())
    model = bpy.data.meshes.new("Shoreline")
    model.from_pydata(vertices, [], triangles)
    model.update()
    assert len(model.polygons) == len(triangles) and not model.validate(verbose=True)
    obj = bpy.data.objects.new(model.name, model)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    model.uv_layers.new()
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(
        angle_limit=0.998,
        margin_method="FRACTION",
        island_margin=3.75 / width,
        correct_aspect=False,
    )
    bpy.ops.object.mode_set(mode="OBJECT")
    output = np.empty(len(triangles) * 6, np.float32)
    xyz = np.asarray(vertices)[np.asarray(triangles)]
    leg = xyz[:, 1] - xyz[:, 0]
    arm = xyz[:, 2] - xyz[:, 0]
    area = np.linalg.norm(np.cross(leg, arm), axis=1)
    for turn in range(5):
        # Check exactly the texel centres and quantised coordinates
        # sampled by the runtime. Detach any folded faces, flatten
        # in the face's own plane and repack with a filtering margin.
        model.uv_layers.active.data.foreach_get("uv", output)
        uv = output.reshape(-1, 3, 2).astype(np.float64)
        step = (2 * width) / 65535
        chart = (uv * (width - 12) + 6 + panel) / step
        chart = chart.round() * step - panel
        cells, ids, _ = grid(chart, width)
        order = np.argsort(cells, kind="stable")
        pairs = np.nonzero(np.diff(cells[order]) == 0)[0]
        if len(pairs) == 0:
            return chart
        a, b = ids[order[pairs]], ids[order[pairs + 1]]
        bad = np.unique(np.where(area[a] < area[b], a, b))
        flat = uv[:, 1:] - uv[:, 0:1]
        density = np.sqrt(np.median(abs(np.linalg.det(flat)) / np.maximum(area, 1e-14)))
        side = unit(leg[bad])
        along = np.linalg.norm(leg[bad], axis=1)
        offset = dot(arm[bad], side).ravel()
        uv[bad] = 0
        uv[bad, 1, 0] = along
        uv[bad, 2, 0] = offset
        uv[bad, 2, 1] = area[bad] / np.maximum(along, 1e-14)
        uv[bad] *= density
        uv[bad] += (0.4 + 0.11 * bad / len(uv))[:, None, None]
        model.uv_layers.active.data.foreach_set("uv", uv.ravel().astype(np.float32))
        model.update()
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.uv.select_all(action="SELECT")
        bpy.ops.uv.pack_islands(
            shape_method="CONVEX", margin_method="FRACTION", margin=4 / width
        )
        bpy.ops.object.mode_set(mode="OBJECT")
    raise RuntimeError("Overlapping shore charts")


def grid(uv, width):
    # Rasterise at texel centres. Keep the barycentric weights for
    # positions, normals and source atlas coordinates.
    rows = []
    for face, tri in enumerate(uv):
        a, b, c = tri
        dx, dy = b - a
        ex, ey = c - a
        det = dx * ey - ex * dy
        if abs(det) < 1e-10:
            continue
        x, y = np.floor(tri.min(axis=0)).astype(int)
        r, t = np.ceil(tri.max(axis=0)).astype(int)
        yy, xx = np.mgrid[y:t, x:r]
        u, v = xx + 0.5 - a[0], yy + 0.5 - a[1]
        i, j = (u * ey - v * ex) / det, (v * dx - u * dy) / det
        inside = (i >= 0) & (j >= 0) & (i + j <= 1)
        cell = (yy * width + xx)[inside]
        rows.append(
            np.column_stack((cell, np.full(len(cell), face), i[inside], j[inside]))
        )
    cells, ids, i, j = np.concatenate(rows).T
    addresses = cells.astype(int)
    clashes = len(cells) - len(np.unique(addresses))
    print("paint", len(cells), "overlap", clashes, flush=True)
    return addresses, ids.astype(int), np.column_stack((1 - i - j, i, j))


def dot(a, b):
    return np.einsum("ij,ij->i", a, b)[:, None]


def unit(v):
    return v / np.maximum(1e-15, np.sqrt(dot(v, v)))


def interpolate(values, w):
    return np.einsum("ijk,ij->ik", values, w)


def frame(p, uv, n):
    # Tangent and bitangent of the actual surface. In particular,
    # honour mirrored charts instead of assuming all UVs are right-handed.
    a, b = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]
    du, dv = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    hand = np.sign(du[:, :1] * dv[:, 1:] - du[:, 1:] * dv[:, :1])
    tangent = (a * dv[:, 1:] - b * du[:, 1:]) * hand
    u = unit(tangent - n * dot(tangent, n))
    # Actual derivative of V, including charts with a flipped winding.
    bitangent = (b * du[:, :1] - a * dv[:, :1]) * hand
    v = np.cross(n, u)
    return u, v * np.sign(dot(v, bitangent))


def trace(tree, p, n, reach):
    # Shoot both ways. On an undercut, take the nearest hit rather
    # than the outermost layer of the overhang.
    def shoot(q, axis):
        o, d = Vector(q), Vector(axis)
        k = tree.ray_cast(o, d, reach)
        m = tree.ray_cast(o, -d, reach if k[0] is None else k[3])
        best = m if m[0] is not None else k
        if best[0] is None:
            best = tree.find_nearest(o)
        return (*best[0], best[2])

    results = np.array([shoot(q, d) for q, d in zip(p, n)])
    return results[:, :3], results[:, 3].astype(int)


def coordinates(p, hit):
    u, v, q = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0], hit - p[:, 0]
    a, b, c = dot(u, u), dot(u, v), dot(v, v)
    d, e = dot(q, u), dot(q, v)
    inv = 1 / np.maximum(a * c - b * b, 1e-28)
    i, j = (d * c - e * b) * inv, (a * e - b * d) * inv
    return np.hstack((1 - i - j, i, j)).clip(0.0, 1.0)


def bilinear(image, uv):
    s = len(image)
    xy = np.clip(uv * s - 0.5, 0, s - 1.001)
    ij = xy.astype(np.int32)
    x, y = ij.T
    u, v = np.hsplit(xy - ij, 2)
    return ((1 - u) * image[y, x] + u * image[y, x + 1]) * (1 - v) + (
        (1 - u) * image[y + 1, x] + u * image[y + 1, x + 1]
    ) * v


def bake(tree, image, raw, full, low, charts):
    width = len(image)
    cells, ids, weights = grid(charts, width)
    assert len(np.unique(cells)) == len(cells)
    position, normal, uv = raw
    reach = np.linalg.norm(np.ptp(position, axis=0)) * 0.092
    result = np.zeros_like(image)
    valid = np.zeros((width, width), bool)
    for i in range(0, len(ids), 32768):
        batch = slice(i, i + 32768)
        idx, w = ids[batch], weights[batch]
        points = position[low[idx]]
        n = unit(interpolate(normal[low[idx]], w))
        start = interpolate(points, w)
        hit, source = trace(tree, start, n, reach)
        tri = full[source]
        p = position[tri].astype(np.float64)
        b = coordinates(p, hit)
        b /= b.sum(axis=1, keepdims=True)
        m = unit(interpolate(normal[tri], b))
        src = uv[tri]
        value = bilinear(image, interpolate(src, b))
        # The original images are OpenGL normals in a top-left glTF
        # atlas. Decode in the high-res frame, re-encode in the new one.
        u, v = frame(p, src, m)
        x, y = np.hsplit(value[:, 4:6] * (2 / 255) - 1, 2)
        z = np.sqrt(np.clip(1 - x * x - y * y, 0, 1))
        detail = unit(m * z + u * x - v * y)
        tx, ty = frame(points, charts[idx], n)
        slopes = np.hstack((dot(detail, tx), dot(detail, ty)))
        value[:, 4:6] = (slopes + 1) * 127.5
        result.reshape(-1, 6)[cells[batch]] = value.round().clip(0, 255)
        valid.flat[cells[batch]] = True
    # Colour and normal dilation for trilinear filtering. Stop once
    # the nearest chart reaches a pixel, even in narrow channels.
    for _ in range(16):
        mask = valid.copy()
        for dy, dx in ((-1, 0), (1, 0), (0, 1), (0, -1)):
            target = np.roll(mask, (dy, dx), axis=(0, 1)) & ~valid
            y, x = np.nonzero(target)
            result[y, x] = result[(y - dy) % width, (x - dx) % width]
            valid[target] = True
    # Keep unused texels neutral in the smallest mip levels.
    result[~valid] = result.reshape(-1, 6)[cells].mean(axis=0).round()
    return result


def save(file, position, normal, uv, panel, width):
    # On the two cropped scans, pull the outermost cut down to the
    # buried sole. A full boulder has no boundary and is left alone.
    _, vertices = np.unique(position.reshape(-1, 3), axis=0, return_inverse=True)
    vertices = vertices.reshape(-1, 3)
    edges = np.stack([vertices, np.roll(vertices, 1, axis=1)], axis=-1)
    edges, counts = np.unique(
        np.sort(edges.reshape(-1, 2), axis=1), axis=0, return_counts=True
    )
    border = np.isin(vertices, edges[counts == 1])
    if border.any():
        top = position[:, :, 1]
        assert top[border].max() < top.max() * 0.42
        top[border] = 0
    coords = (uv + panel) * (65535 / (2 * width))
    values = np.concatenate((position * 8192, normal * 32767, coords), axis=2).round()
    assert np.abs(values[:, :, :6]).max() < 32768
    assert coords.max() < 65535 and coords.min() > 0
    data, idx = np.unique(values.reshape(-1, 8), axis=0, return_inverse=True)
    assert len(data) <= 4096 and idx.size <= 12288
    with file.open("wb") as f:
        np.array([len(data), idx.size], dtype="<u2").tofile(f)
        data.astype("<i4").astype("<u2").tofile(f)
        idx.astype("<u2").tofile(f)


def clean(p, faces):
    # A collapse can leave a zero-volume fin with the same three
    # coordinates in opposite order. Drop both sides before unwrapping.
    _, vertices = np.unique(p[faces].reshape(-1, 3), axis=0, return_inverse=True)
    vertices = vertices.reshape(-1, 3)
    ordered = np.sort(vertices, axis=1)
    _, inverse, counts = np.unique(
        ordered, axis=0, return_inverse=True, return_counts=True
    )
    keep = (counts[inverse.reshape(-1)] == 1) & (np.diff(ordered, axis=1) > 0).all(
        axis=1
    )
    assert keep.mean() > 0.97
    return faces[keep]


def main(root):
    with (root / "source").open("rb") as f:

        def get(kind, count, stride):
            return np.fromfile(f, dtype=kind, count=int(count)).reshape(-1, stride)

        total, indexes, main, chips, x, y, size = map(int, get("<u4", 7, 7)[0])
        p = get("<f4", 3 * total, 3)
        n = get("<f4", 3 * total, 3)
        uv = get("<f4", 2 * total, 2)
        full = get("<u4", indexes, 3)
        low = get("<u4", main + chips, 3)
        image = get("u1", size * size * 6, 6).reshape(size, size, 6)
        assert not f.read()
    parts = [low[: main // 3], low[main // 3 :]]
    parts = [clean(p, q) for q in parts]
    low = np.concatenate(parts)
    charts = unwrap([p[q] for q in parts], size, np.array([x, y]))
    # Only the acceleration tree needs the original 770k+ triangles.
    tree = BVHTree.FromPolygons(p.tolist(), full.tolist(), all_triangles=True)
    pixels = bake(tree, image, (p, n, uv), full, low, charts)
    pixels.tofile(root / "plate")
    for i, (faces, atlas) in enumerate(zip(parts, np.split(charts, [len(parts[0])]))):
        save(root / str(i), p[faces], n[faces], atlas, np.array([x, y]), size)


if __name__ == "__main__":
    main(Path(sys.argv[-1]))
