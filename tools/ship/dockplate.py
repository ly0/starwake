"""Bake continuous highlights across neighbouring structural panels.

The fabrication batches split a sweep by plate and material. Geometry
sharing across such boundaries is unsafe on a station with moving parts.
Work with corner normals on each rigid assembly, matching reversed edges
by position. Never change positions, face order, UVs or motion metadata.
"""

from math import cos, radians


def brush(objects):
    # A die-formed bend is continuous. A sharp edge only inherits the
    # short highlight of its rolled lip. Thin grilles and glazing stay flat.
    smooth = cos(radians(32))
    edges = {}
    work = []
    for obj in objects:
        mesh = obj.data
        surface = mesh.materials[0].node_tree.nodes['Principled BSDF'].inputs
        if surface['Emission Strength'].default_value > 0.0:
            continue
        coords = [tuple(round(x * 8192) for x in v.co) for v in mesh.vertices]
        normals = [None] * len(mesh.loops)
        work.append((mesh, normals))
        for face in mesh.polygons:
            normal = face.normal.copy()
            first = face.loop_start
            end = first + face.loop_total
            a = coords[mesh.loops[end - 1].vertex_index]
            j = end - 1
            for k in range(first, end):
                normals[k] = normal.copy()
                b = coords[mesh.loops[k].vertex_index]
                if a != b:
                    key = (a, b) if a < b else (b, a)
                    edges.setdefault(key, []).append((a < b, normals, j, k, normal))
                j, a = k, b
    for sides in edges.values():
        # Ambiguous seams can result from a door leaf resting against
        # the wall. Do not weld two touching buildings or loose sheets.
        if len(sides) != 2 or sides[0][0] == sides[1][0]:
            continue
        (_, na, a, b, left), (_, nb, c, d, right) = sides
        angle = left.dot(right)
        if not -0.29 < angle < 0.999999:
            continue
        if angle > smooth:
            # Interpolate the two face directions, including across paint.
            x = right
            y = left
        else:
            # Keep a crease. Match the shallow roll of the edge pressing,
            # projecting into the tangent plane on either side.
            s = 0.057
            x = (right - angle * left) * s
            y = (left - angle * right) * s
        na[a] += x
        na[b] += x
        nb[c] += y
        nb[d] += y
    for mesh, normals in work:
        mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
        mesh.set_sharp_from_angle(angle=radians(32))
        mesh.normals_split_custom_set([n.normalized() for n in normals])
        mesh.update()
